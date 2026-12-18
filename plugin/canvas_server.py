"""The Ripple canvas server inside Hermes: one built canvas (``plugin/canvas``), one token, one room.

The desktop panes, a browser tab and Dash's stage all load the URL this prints. It speaks the
canvas's served mode (``canvas/src/ripple/served.ts``, the same routes as ``server/serve.ts``)
plus two routes for talking to Hermes (``canvas/src/ripple/hermes.ts``):

  GET  /, /assets/*         the canvas shell, marked ``ripple-review`` + ``ripple-host=hermes``; public
                            (each ``.wasm`` in ``wasm.json`` comes from its pinned npm tarball, cached)
  GET  /app.html            the web app host (widgets, split, fullscreen) around that canvas; public
  GET  /manifest.json       {session_id}
  GET  /api/room            {secret, relay}: the room every pane joins (first POST wins)
  POST /api/host/claim      {peerId} → {granted, hostPeerId, epoch, leaseUntil}: hold the room's host lease
  POST /api/host/beat       {peerId, epoch} → the same: renew it; refused once another pane took over
  GET  /api/snapshot        the host's latest Loro snapshot (204 when none); PUT (host only,
                            ``?peerId=&epoch=``): replace it. A new host starts from it.
  GET  /api/events          stored Ripple envelopes;   POST: append (deduped by device/generation/sequence)
  POST /api/turn            {id, text}: the owner's typed or spoken turn → the active Hermes session
  GET  /api/agent?after=N   the agent's replies, ``{items: [{seq, text, turn}]}``

``/api/*`` needs ``Authorization: Bearer <token>`` (the page takes it from ``#t=``); writes also
need ``x-ripple: 1``. The token is new per launch and lives in ``<state>/launch.json`` (0600).
Any pane holding the token may host the room. The host lease (``host.json``, HOST_LEASE seconds,
renewed by beats, fenced by ``epoch``) lets a later pane take over once the hosting pane is gone,
starting from the snapshot the host kept uploading (``snapshot.bin``).
State is files under ``$HERMES_HOME/ripple/`` so the agent's tools and hooks, which may run in
another process, read and write the same room.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import io
import json
import mimetypes
import os
import secrets
import ssl
import tarfile
import threading
import time
import urllib.request
from collections.abc import Callable
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

HERE = Path(__file__).resolve().parent
MAX_BODY = 1 << 20
MAX_SNAPSHOT = 64 << 20
HOST_LEASE = 15.0
MAX_TEXT = 8000
EVENT_KEYS = ("session_id", "source_device", "generation", "sequence", "event_type")


def state_dir() -> Path:
    home = os.environ.get("HERMES_HOME") or str(Path.home() / ".hermes")
    d = Path(home) / "ripple"
    d.mkdir(parents=True, exist_ok=True)
    return d


def canvas_dir(configured: str = "") -> Path:
    """The built canvas: the setting, else the committed build beside this file, else a checkout's dev build."""
    for c in (configured, HERE / "canvas", HERE.parent / "canvas" / "dist"):
        if c and (Path(c).expanduser() / "index.html").is_file():
            return Path(c).expanduser()
    raise FileNotFoundError("no built canvas: run `npm run build:plugin` in canvas/")


# ------------------------------------------------------------------ WebAssembly, fetched not committed
# Hermes's plugin catalog admits no compiled binary (catalog rule 17), so the canvas build
# (canvas/build-plugin.mjs) drops each .wasm it emits and writes canvas/wasm.json instead: the npm
# tarball it came from (the lockfile's resolved URL and integrity), the member inside it, and its
# sha256. The first request for one downloads that exact tarball from the npm registry, checks both
# hashes and caches the member under <state>/vendor/. The plugin directory is never written.
NPM_REGISTRY = "https://registry.npmjs.org/"
MAX_TARBALL = 64 << 20
_vendor_lock = threading.Lock()


class VendorError(Exception):
    """A pinned file could not be fetched, or it did not verify."""


def wasm_pins(canvas: Path) -> dict[str, dict]:
    """``/assets/… → pin`` from ``wasm.json`` beside the built canvas (empty for a dev build)."""
    f = canvas / "wasm.json"
    if not f.is_file():
        return {}
    pins = {}
    for p in json.loads(f.read_text()):
        if not str(p.get("tarball", "")).startswith(NPM_REGISTRY):
            raise VendorError(f"{p.get('asset')}: tarball is not on {NPM_REGISTRY}")
        pins["/" + p["asset"]] = p
    return pins


def _integrity_ok(data: bytes, integrity: str) -> bool:
    algo, _, want = integrity.partition("-")
    return algo in ("sha512", "sha384", "sha256") and \
        base64.b64encode(hashlib.new(algo, data).digest()).decode() == want


def fetch_pinned(pin: dict, cache: Path, opener: Callable = urllib.request.urlopen) -> bytes:
    """The verified bytes for ``pin``, downloading its tarball into ``cache`` once."""
    out = cache / f"{pin['package'].replace('/', '+')}-{pin['version']}" / Path(pin["member"]).name
    with _vendor_lock:
        if out.is_file() and hashlib.sha256(body := out.read_bytes()).hexdigest() == pin["sha256"]:
            return body
        try:
            with opener(pin["tarball"], timeout=60) as r:
                data = r.read(MAX_TARBALL + 1)
        except OSError as e:
            raise VendorError(f"download {pin['tarball']}: {e}") from e
        if len(data) > MAX_TARBALL or not _integrity_ok(data, pin["integrity"]):
            raise VendorError(f"{pin['tarball']}: integrity mismatch")
        with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as tar:
            try:
                member = tar.extractfile(pin["member"])
            except KeyError:
                member = None
            body = member.read() if member else b""
        if hashlib.sha256(body).hexdigest() != pin["sha256"]:
            raise VendorError(f"{pin['member']}: sha256 mismatch")
        out.parent.mkdir(parents=True, exist_ok=True)
        tmp = out.with_name(out.name + ".part")
        tmp.write_bytes(body)
        os.replace(tmp, out)
        return body


# ------------------------------------------------------------------ state shared with tools/hooks
CANVAS_TURN = "[Said on the Ripple canvas; your reply is put on the canvas for you, no tool needed] "


def as_user_turn(text: str) -> str:
    """How a canvas turn reads in the chat transcript when Hermes injects it."""
    return CANVAS_TURN + text.strip()


class Store:
    """Append-only JSONL files plus small JSON docs; one lock per process, appends are line-atomic."""

    def __init__(self, root: Path):
        self.root = root
        self.lock = threading.Lock()

    def _read_jsonl(self, name: str) -> list[dict]:
        p = self.root / name
        if not p.exists():
            return []
        out = []
        for line in p.read_text().splitlines():
            try:
                out.append(json.loads(line))
            except json.JSONDecodeError:
                continue  # a torn last line from a crashed writer
        return out

    def _append(self, name: str, row: dict) -> None:
        with open(self.root / name, "a") as f:
            f.write(json.dumps(row, separators=(",", ":")) + "\n")

    def read(self, name: str, default):
        try:
            return json.loads((self.root / name).read_text())
        except (OSError, json.JSONDecodeError):
            return default

    def write(self, name: str, value) -> None:
        tmp = self.root / f".{name}.tmp"
        tmp.write_text(json.dumps(value))
        os.chmod(tmp, 0o600)
        tmp.replace(self.root / name)

    # room ---------------------------------------------------------------
    def room_secret(self) -> str | None:
        return self.read("room.json", {}).get("secret")

    def register_room(self, secret: str) -> str:
        with self.lock:
            current = self.room_secret()
            if current:
                return current
            self.write("room.json", {"secret": secret, "at": time.time()})
            return secret

    # host lease ---------------------------------------------------------
    def host(self) -> dict:
        """``{hostPeerId, epoch, leaseUntil}``: who hosts the room, which term, until when (unix s)."""
        return {"hostPeerId": None, "epoch": 0, "leaseUntil": 0.0, **self.read("host.json", {})}

    def claim_host(self, peer_id: str, now: float | None = None) -> dict:
        """Grant the lease when nobody holds it, it lapsed, or ``peer_id`` already holds it. A new
        holder bumps ``epoch``, which fences the previous holder's beats and snapshot uploads."""
        now = time.time() if now is None else now
        with self.lock:
            h = self.host()
            granted = h["hostPeerId"] in (None, peer_id) or h["leaseUntil"] <= now
            if granted:
                if h["hostPeerId"] != peer_id:
                    h = {"hostPeerId": peer_id, "epoch": h["epoch"] + 1}
                h["leaseUntil"] = now + HOST_LEASE
                self.write("host.json", h)
            return {"granted": granted, **h}

    def beat_host(self, peer_id: str, epoch: int, now: float | None = None) -> dict:
        """Renew the lease for its holder in this epoch only (also after it lapsed, if nobody took over)."""
        now = time.time() if now is None else now
        with self.lock:
            h = self.host()
            granted = h["hostPeerId"] == peer_id and h["epoch"] == epoch
            if granted:
                h["leaseUntil"] = now + HOST_LEASE
                self.write("host.json", h)
            return {"granted": granted, **h}

    def snapshot(self) -> bytes | None:
        try:
            return (self.root / "snapshot.bin").read_bytes() or None
        except OSError:
            return None

    def put_snapshot(self, peer_id: str, epoch: int, data: bytes) -> bool:
        """Replace the room's snapshot, for the current lease holder only."""
        with self.lock:
            h = self.host()
            if h["hostPeerId"] != peer_id or h["epoch"] != epoch:
                return False
            tmp = self.root / ".snapshot.bin.tmp"
            tmp.write_bytes(data)
            os.chmod(tmp, 0o600)
            tmp.replace(self.root / "snapshot.bin")
            return True

    # events -------------------------------------------------------------
    def events(self) -> list[dict]:
        return self._read_jsonl("events.jsonl")

    def add_events(self, batch: list) -> tuple[int, list[dict]]:
        """Store new envelopes; return (inserted, the inserted ones)."""
        with self.lock:
            seen = {tuple(e.get(k) for k in EVENT_KEYS[:4]) for e in self.events()}
            fresh = []
            for e in batch:
                key = tuple(e.get(k) for k in EVENT_KEYS[:4])
                if key in seen:
                    continue
                seen.add(key)
                self._append("events.jsonl", e)
                fresh.append(e)
            return len(fresh), fresh

    # talk ---------------------------------------------------------------
    def add_turn(self, turn_id: str, text: str, channel: str) -> dict:
        row = {"id": turn_id, "text": text, "channel": channel, "at": time.time()}
        with self.lock:
            self._append("turns.jsonl", row)
            self.write("pending.json", row)
        return row

    def replies(self, after: int) -> list[dict]:
        return [r for r in self._read_jsonl("agent.jsonl") if r.get("seq", -1) > after]

    def add_reply(self, text: str, turn: str | None = None) -> dict:
        with self.lock:
            seq = len(self._read_jsonl("agent.jsonl"))
            row = {"seq": seq, "text": text[:MAX_TEXT], "turn": turn, "at": time.time()}
            self._append("agent.jsonl", row)
            return row

    def take_pending(self, user_message: str) -> dict | None:
        """The canvas turn this user message answers, once (the post_llm_call hook)."""
        with self.lock:
            p = self.read("pending.json", None)
            text = (p or {}).get("text", "").strip()
            # Injected turns arrive framed (as_user_turn, plus any wrapper Hermes adds): match the tail.
            if not text or not (user_message or "").strip().endswith(text):
                return None
            (self.root / "pending.json").unlink(missing_ok=True)
            return p


# ------------------------------------------------------------------ HTTP
def _valid_envelope(e) -> bool:
    return (isinstance(e, dict) and isinstance(e.get("session_id"), str) and isinstance(e.get("source_device"), str)
            and isinstance(e.get("generation"), int) and isinstance(e.get("sequence"), int)
            and isinstance(e.get("event_type"), str))


def utterance_text(e: dict) -> str | None:
    """A confirmed declare from the dock is a turn too (CONTRACT: ``utterance`` with text)."""
    if e.get("event_type") != "utterance" or e.get("origin", "user") != "user":
        return None
    text = (e.get("payload") or {}).get("text")
    return text.strip() if isinstance(text, str) and text.strip() else None


class CanvasServer:
    def __init__(self, dist: Path, store: Store, *, host: str = "127.0.0.1", port: int = 0,
                 on_turn: Callable[[dict], None] = lambda t: None,
                 tls: tuple[str, str] | None = None, token: str | None = None, relay: list[str] | None = None):
        self.dist, self.store, self.on_turn = dist.resolve(), store, on_turn
        self.wasm = wasm_pins(self.dist)
        self.relay = [r for r in (relay or []) if r.startswith(("ws://", "wss://"))]
        self.token = token or secrets.token_hex(16)
        self.session_id = store.read("session.json", {}).get("session_id") or f"ripple-{secrets.token_hex(4)}"
        store.write("session.json", {"session_id": self.session_id})
        handler = type("Handler", (_Handler,), {"app": self})
        self.httpd = ThreadingHTTPServer((host, port), handler)
        self.httpd.daemon_threads = True
        self.scheme = "http"
        if tls:
            ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
            ctx.load_cert_chain(*tls)
            self.httpd.socket = ctx.wrap_socket(self.httpd.socket, server_side=True)
            self.scheme = "https"
        self.host = host
        self.port = self.httpd.server_address[1]
        self.thread: threading.Thread | None = None

    @property
    def origin(self) -> str:
        return f"{self.scheme}://{self.host}:{self.port}"

    def url(self, mode: str = "canvas", channel: str = "web", focus: str = "") -> str:
        q = f"mode={mode}&channel={channel}" + (f"&focus={focus}" if focus else "")
        return f"{self.origin}/?{q}#t={self.token}"

    @property
    def app_url(self) -> str:
        """The web app: widgets, split and fullscreen around the canvas, in any browser tab."""
        return f"{self.origin}/app.html#t={self.token}"

    def start(self) -> CanvasServer:
        self.thread = threading.Thread(target=self.httpd.serve_forever, name="ripple-canvas", daemon=True)
        self.thread.start()
        if self.wasm:  # warm the cache so the first canvas load doesn't wait on the download
            threading.Thread(target=self._prefetch, name="ripple-wasm", daemon=True).start()
        return self

    def _prefetch(self) -> None:
        for pin in self.wasm.values():
            try:
                fetch_pinned(pin, self.store.root / "vendor")
            except VendorError:
                pass  # the request that needs it retries and reports the error

    def wasm_bytes(self, path: str) -> bytes:
        return fetch_pinned(self.wasm[path], self.store.root / "vendor")

    def stop(self) -> None:
        self.httpd.shutdown()
        self.httpd.server_close()


class _Handler(BaseHTTPRequestHandler):
    app: CanvasServer
    server_version = "ripple"

    def log_message(self, format, *args):
        pass

    def _send(self, code: int, body: bytes, ctype: str, extra: dict | None = None):
        self.send_response(code)
        self.send_header("content-type", ctype)
        self.send_header("content-length", str(len(body)))
        self.send_header("cache-control", "no-store")
        self.send_header("x-content-type-options", "nosniff")
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def _json(self, value, code: int = 200):
        self._send(code, json.dumps(value).encode(), "application/json")

    def _authed(self) -> bool:
        got = self.headers.get("authorization", "")
        return hmac.compare_digest(got, f"Bearer {self.app.token}")

    def _body(self):
        n = int(self.headers.get("content-length") or 0)
        if n > MAX_BODY:
            raise ValueError("body too large")
        return json.loads(self.rfile.read(n) or b"null")

    # static ----------------------------------------------------------------
    def _static(self, path: str):
        if path in ("/", "/index.html"):
            html = (self.app.dist / "index.html").read_text().replace(
                "<head>", '<head>\n    <meta name="ripple-review" content="1" />\n'
                          '    <meta name="ripple-host" content="hermes" />', 1)
            return self._send(200, html.encode(), "text/html; charset=utf-8")
        if path in self.app.wasm:
            try:
                body = self.app.wasm_bytes(path)
            except VendorError as e:
                return self._send(502, str(e).encode(), "text/plain")
            return self._send(200, body, "application/wasm", {"cache-control": "public, max-age=3600"})
        f = (self.app.dist / path.lstrip("/")).resolve()
        if not f.is_relative_to(self.app.dist) or not f.is_file():
            return self._send(404, b"not found", "text/plain")
        ctype = "application/wasm" if f.suffix == ".wasm" else (mimetypes.guess_type(f.name)[0] or "application/octet-stream")
        self._send(200, f.read_bytes(), ctype, {"cache-control": "public, max-age=3600"} if "/assets/" in path else None)

    def do_GET(self):
        u = urlparse(self.path)
        if u.path == "/manifest.json":
            return self._json({"session_id": self.app.session_id})
        if not u.path.startswith("/api/"):
            return self._static(u.path)
        if not self._authed():
            return self._json({"error": "token"}, 401)
        if u.path == "/api/room":
            return self._json({"secret": self.app.store.room_secret(), "relay": self.app.relay})
        if u.path == "/api/events":
            return self._json(self.app.store.events())
        if u.path == "/api/agent":
            after = int((parse_qs(u.query).get("after") or ["-1"])[0])
            return self._json({"items": self.app.store.replies(after)})
        if u.path == "/api/snapshot":
            snap = self.app.store.snapshot()
            return self._send(200, snap, "application/octet-stream") if snap else self._send(204, b"", "text/plain")
        return self._json({"error": "not found"}, 404)

    def do_PUT(self):
        """``PUT /api/snapshot?peerId=&epoch=``: the lease holder's latest snapshot (409 once fenced)."""
        u = urlparse(self.path)
        if not self._authed():
            return self._json({"error": "token"}, 401)
        if self.headers.get("x-ripple") != "1":
            return self._json({"error": "x-ripple header required"}, 403)
        if u.path != "/api/snapshot":
            return self._json({"error": "not found"}, 404)
        q = parse_qs(u.query)
        peer, epoch = (q.get("peerId") or [""])[0], (q.get("epoch") or [""])[0]
        n = int(self.headers.get("content-length") or 0)
        if not peer or not epoch.isdigit() or not 0 < n <= MAX_SNAPSHOT:
            return self._json({"error": "bad snapshot"}, 400)
        stored = self.app.store.put_snapshot(peer, int(epoch), self.rfile.read(n))
        return self._json({"stored": stored}, 200 if stored else 409)

    def do_POST(self):
        u = urlparse(self.path)
        if not self._authed():
            return self._json({"error": "token"}, 401)
        if self.headers.get("x-ripple") != "1":
            return self._json({"error": "x-ripple header required"}, 403)
        try:
            body = self._body()
        except (ValueError, json.JSONDecodeError):
            return self._json({"error": "bad body"}, 400)
        store = self.app.store
        if u.path == "/api/room":
            secret = (body or {}).get("secret") if isinstance(body, dict) else None
            if not isinstance(secret, str) or not 8 <= len(secret) <= 128:
                return self._json({"error": "secret"}, 400)
            won = store.register_room(secret)
            return self._json({"secret": won, "relay": self.app.relay, "registered": won == secret})
        if u.path == "/api/events":
            batch = body if isinstance(body, list) else [body]
            if len(batch) > 500:
                return self._json({"error": "batch too large"}, 413)
            good = [e for e in batch if _valid_envelope(e)]
            inserted, fresh = store.add_events(good)
            for e in fresh:
                text = utterance_text(e)
                if text:
                    self.app.on_turn(store.add_turn(f"ev-{e['source_device']}-{e['generation']}-{e['sequence']}", text, "dock"))
            return self._json({"inserted": inserted, "duplicates": len(good) - inserted, "errors": len(batch) - len(good)})
        if u.path in ("/api/host/claim", "/api/host/beat"):
            b = body if isinstance(body, dict) else {}
            peer, epoch = b.get("peerId"), b.get("epoch")
            if not isinstance(peer, str) or not 1 <= len(peer) <= 128:
                return self._json({"error": "peerId"}, 400)
            if u.path == "/api/host/claim":
                return self._json(store.claim_host(peer))
            if not isinstance(epoch, int):
                return self._json({"error": "epoch"}, 400)
            return self._json(store.beat_host(peer, epoch))
        if u.path == "/api/turn":
            text = (body or {}).get("text") if isinstance(body, dict) else None
            turn_id = str((body or {}).get("id") or secrets.token_hex(4))[:64]
            if not isinstance(text, str) or not text.strip() or len(text) > MAX_TEXT:
                return self._json({"error": "text"}, 400)
            turn = store.add_turn(turn_id, text.strip(), str(body.get("channel") or "web")[:16])
            self.app.on_turn(turn)
            return self._json({"ok": True, "turn": turn})
        return self._json({"error": "not found"}, 404)


# ------------------------------------------------------------------ one server per process
_lock = threading.Lock()
_server: CanvasServer | None = None
# Set by the agent half (__init__.register): sends a canvas turn to Ripple's bound session.
deliver_turn: Callable[[dict], bool] | None = None


def ensure_server(settings: dict | None = None, on_turn: Callable[[dict], None] = lambda t: None) -> CanvasServer:
    """Start the canvas server once in this process and record its URL for the agent's tools."""
    global _server
    with _lock:
        if _server is None:
            s = settings or {}
            tls = (s["tls_cert"], s["tls_key"]) if s.get("tls_cert") and s.get("tls_key") else None
            store = Store(state_dir())
            _server = CanvasServer(canvas_dir(s.get("canvas_dir", "")), store, host=s.get("host") or "127.0.0.1",
                                   port=int(s.get("port") or 43260), on_turn=on_turn, tls=tls,
                                   relay=list(s.get("relay") or [])).start()
            store.write("launch.json", {"origin": _server.origin, "token": _server.token, "pid": os.getpid(),
                                        "app": _server.app_url, "canvas": _server.url("canvas"), "dock": _server.url("dock"),
                                        "dash": _server.url("dock", "dash")})
        return _server


def main(argv: list[str] | None = None) -> int:
    """``python3 canvas_server.py [--host H] [--port N] [--tls-cert C --tls-key K]``: the web app alone."""
    import argparse
    ap = argparse.ArgumentParser(description=main.__doc__)
    ap.add_argument("--host", default="127.0.0.1")
    ap.add_argument("--port", type=int, default=43260)
    ap.add_argument("--canvas-dir", default="")
    ap.add_argument("--tls-cert", default="")
    ap.add_argument("--tls-key", default="")
    ap.add_argument("--relay", action="append", default=[], help="Nostr relay for signalling (default: Trystero's public list)")
    a = ap.parse_args(argv)
    srv = ensure_server({"host": a.host, "port": a.port, "canvas_dir": a.canvas_dir, "tls_cert": a.tls_cert,
                         "tls_key": a.tls_key, "relay": a.relay})
    print(f"Ripple app:  {srv.app_url}\nRipple web:  {srv.url('canvas')}\nRipple dock: {srv.url('dock')}\nDash:        dash://stage?url={srv.url('dock', 'dash')}", flush=True)
    try:
        while True:
            time.sleep(3600)
    except KeyboardInterrupt:
        srv.stop()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
