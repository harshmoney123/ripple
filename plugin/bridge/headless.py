"""``hermes room join <link>``: the §5 protocol without a browser tab.

A :class:`Transport` stands where the tab's WebSocket would: it delivers page→agent frames and takes
agent→page messages. ``stdio`` (one JSON message per line) is complete. ``room`` joins a hosted Spatial
Desk room (``https://<host>/?mode=desk&board=<id>#t=<token>``) over its HTTP room API with a scoped bot
token: desk transcripts arrive as frames, and proposals/artifacts go back as ghosts (CONTRACT §2: the
server keeps the 3-ghost cap and the done gate). ``p2p``, which would join the P2P room itself, is a
stub: it needs lane L2's transport in Python (see :data:`P2P_MISSING`).
"""
from __future__ import annotations

import abc
import base64
import binascii
import hashlib
import hmac
import http.client
import json
import re
import secrets
import socket
import sys
import threading
import time
import urllib.error
import urllib.request
from dataclasses import dataclass, field
from typing import Callable, Iterable, Iterator, Optional, TextIO, Union
from urllib.parse import parse_qs, quote, urlsplit

from . import protocol
from .consent import Approver
from .rooms import LinkClosed, RoomHub, Tab
from .server import normalize_origin

P2P_MISSING = (
    "The p2p transport is not implemented. It needs lane L2 in Python: (1) Trystero-compatible Nostr signalling "
    "(appId hermes-room, password HKDF(secret, 'hermes-room/pw')) and WebRTC data channels with the TURN "
    "worker's ICE servers; (2) a Loro document mapping 'doc'/'presence' actions to context and peer_content, "
    "and applying propose/artifact/echo/status/run_request; (3) an Ed25519 peer identity and signed agent "
    "sub-identity; (4) 64 KiB chunked blob transfer; (5) a source of the owner's own transcript."
)


class TransportUnavailable(RuntimeError):
    pass


def hkdf(secret: bytes, info: str, length: int = 32, salt: bytes = b"") -> bytes:
    """RFC 5869 HKDF-SHA256."""
    prk = hmac.new(salt or bytes(32), secret, hashlib.sha256).digest()
    block, out = b"", b""
    for counter in range(1, (length + 31) // 32 + 1):
        block = hmac.new(prk, block + info.encode() + bytes([counter]), hashlib.sha256).digest()
        out += block
    return out[:length]


def _b64url(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


@dataclass(frozen=True)
class RoomLink:
    origin: str
    secret: bytes = field(repr=False)  # never logged, never sent anywhere

    @property
    def room_id(self) -> str:
        return _b64url(hkdf(self.secret, "hermes-room/id"))[:22]

    @property
    def password(self) -> bytes:
        return hkdf(self.secret, "hermes-room/pw")


def parse_link(text: str, origins: Iterable[str]) -> RoomLink:
    """``https://<room-origin>/r#<secret>``. Errors never repeat the link: it contains the secret."""
    base, marker, fragment = (text or "").strip().partition("#")
    if not marker or not base.endswith("/r"):
        raise ValueError("An invite link looks like https://<room-origin>/r#<secret>.")
    try:
        origin = normalize_origin(base[:-2])
    except ValueError:
        raise ValueError("The invite link's origin is not an https (or loopback http) origin.") from None
    if origin not in {normalize_origin(o) for o in origins}:
        raise ValueError(f"{origin} is not in room_origins; add it if you trust that Room.")
    try:
        secret = base64.b64decode(fragment + "=", altchars=b"-_", validate=True) if len(fragment) == 43 else b""
    except (binascii.Error, ValueError):
        secret = b""
    if len(secret) != 32:
        raise ValueError("The invite secret must be 32 bytes, base64url.")
    return RoomLink(origin, secret)


BOARD_RE = re.compile(r"^[A-Za-z0-9_-]{1,64}$")
TOKEN_RE = re.compile(r"^[A-Za-z0-9_.~-]{0,512}$")
PRIVATE_BOARDS = frozenset({"hq"})
TEXT_MAX = 20000  # protocol.py: transcript text maxLength
# A desk ghost's kind -> the CONTRACT card type it is shown as.
DESK_CARD_TYPES = {"note": "sticky", "link": "link", "metric": "text", "code": "code", "proposal": "sticky",
                   "artifact": "artifact"}


@dataclass(frozen=True)
class HostedLink:
    """A hosted Spatial Desk room. ``token`` (a session or ``rpb_`` bot token) is never logged."""
    origin: str
    board: str
    token: str = field(default="", repr=False)

    @property
    def room_id(self) -> str:
        return _b64url(hashlib.sha256(f"{self.origin}|{self.board}".encode()).digest())[:22]


def is_hosted_link(text: str) -> bool:
    try:
        return "board" in parse_qs(urlsplit((text or "").strip()).query)
    except ValueError:
        return False


def parse_hosted_link(text: str, origins: Iterable[str]) -> HostedLink:
    """``https://<host>/?mode=desk&board=<id>[#t=<token>]``. Errors never repeat the link or the token."""
    try:
        parts = urlsplit((text or "").strip())
        origin = normalize_origin(f"{parts.scheme}://{parts.netloc}")
    except ValueError:
        raise ValueError("The desk link's origin is not an https (or loopback http) origin.") from None
    if origin not in {normalize_origin(o) for o in origins}:
        raise ValueError(f"{origin} is not in room_origins; add it if you trust that Room.")
    boards = parse_qs(parts.query).get("board", [])
    board = boards[0] if len(boards) == 1 else ""
    if not BOARD_RE.match(board):
        raise ValueError("The desk link's board must be 1-64 letters, digits, - or _.")
    if board.lower() in PRIVATE_BOARDS:
        raise ValueError("That board is private and cannot be joined.")
    tokens = parse_qs(parts.fragment, keep_blank_values=True).get("t", [""]) if parts.fragment else [""]
    token = tokens[0] if len(tokens) == 1 else None
    if token is None or not TOKEN_RE.match(token):
        raise ValueError("The desk link's #t= token is malformed.")
    return HostedLink(origin, board, token)


AnyLink = Union[RoomLink, HostedLink]


class Transport(abc.ABC):
    """A link (see ``rooms.Link``) that is also the source of page→agent frames."""

    @abc.abstractmethod
    def open(self, link: AnyLink) -> None: ...

    @abc.abstractmethod
    def frames(self) -> Iterator[str]: ...

    @abc.abstractmethod
    def send(self, message: dict) -> None: ...

    @abc.abstractmethod
    def close(self, code: int, reason: str) -> None: ...


class StdioTransport(Transport):
    def __init__(self, source: Optional[TextIO] = None, sink: Optional[TextIO] = None):
        self.source, self.sink = source or sys.stdin, sink or sys.stdout
        self.closed: Optional[tuple[int, str]] = None

    def open(self, link: AnyLink) -> None:
        self.closed = None

    def frames(self) -> Iterator[str]:
        while self.closed is None:
            line = self.source.readline(protocol.MAX_INBOUND_BYTES + 2)
            if not line:
                return
            if line.strip():
                yield line.rstrip("\r\n")

    def send(self, message: dict) -> None:
        if self.closed:
            raise LinkClosed("transport closed")
        try:
            print(protocol.encode(message), file=self.sink, flush=True)
        except (OSError, ValueError):
            raise LinkClosed("output closed") from None

    def close(self, code: int, reason: str) -> None:
        self.closed = (code, reason)


class P2PTransport(Transport):
    def open(self, link: AnyLink) -> None:
        raise TransportUnavailable(P2P_MISSING)

    def frames(self) -> Iterator[str]:
        raise TransportUnavailable(P2P_MISSING)

    def send(self, message: dict) -> None:
        raise TransportUnavailable(P2P_MISSING)

    def close(self, code: int, reason: str) -> None:
        pass


class HttpRoomTransport(Transport):
    """A hosted desk room over ``/api/room/<board>/{bots,state,ingest,events}``.

    A session token from the link is used once, to mint a scoped ``rpb_`` bot token; every later call
    carries only the bot token. Updates come from the ``events`` stream (SSE); a server that refuses it to
    bots, or has none, is polled on ``state`` instead. Final desk transcripts become ``transcript`` frames
    from ``meet:<speaker>`` (never the owner, always untrusted); the board and its cards become ``context``
    and ``peer_content`` frames; ``propose``/``artifact`` become ghost ingests; everything else is local.
    Failures log the HTTP status only, never a URL, header or body.
    """
    SEEN_MAX = 2048
    CARDS_MAX = 200  # rooms.py keeps this many peer cards
    BODY_MAX = 500  # per card, so a full board does not crowd speech out of the agent's envelope
    EVENT_MAX = 1 << 20
    STREAM_TIMEOUT = 45  # the server sends a heartbeat every 15 s

    def __init__(self, opener: Optional[Callable] = None, interval: float = 2.0, log: Optional[TextIO] = None,
                 bot: str = "hermes", sleep: Callable[[float], None] = time.sleep, version: int = 2):
        self.version = version  # the frame version join() was asked to speak (command.py joins as v2)
        self.opener = opener or urllib.request.urlopen
        self.interval, self.log, self.bot, self.sleep = interval, log or sys.stderr, bot, sleep
        self.link: Optional[HostedLink] = None
        self._token = ""
        self._seen: dict[str, None] = {}
        self.closed: Optional[tuple[int, str]] = None
        self._wake = threading.Event()
        self._stream_lock = threading.Lock()
        self._stream = None
        self._reset_board()

    def _reset_board(self) -> None:
        self._seq: Optional[int] = None
        self._board: Optional[dict] = None  # {layer, focusedNodeId, decisions}; None until the server sends one
        self._dropped: dict[str, dict] = {}
        self._ghosts: dict[str, dict] = {}
        self._sent_cards: dict[str, str] = {}
        self._sent_context = ""
        self._initial_context: Optional[dict] = None
        self._initial_cards: list[str] = []

    def __repr__(self) -> str:
        return f"HttpRoomTransport(board={self.link.board if self.link else None!r})"

    def _call(self, method: str, path: str, body: Optional[dict] = None, token: str = "") -> tuple[int, dict]:
        assert self.link is not None
        headers = {"accept": "application/json"}
        if method != "GET":
            headers.update({"x-ripple": "1", "content-type": "application/json"})
        if token:
            headers["authorization"] = f"Bearer {token}"
        url = f"{self.link.origin}/api/room/{quote(self.link.board, safe='')}/{path}"
        data = json.dumps(body).encode() if body is not None else None
        request = urllib.request.Request(url, data=data, headers=headers, method=method)
        try:
            with self.opener(request, timeout=15) as response:
                status, raw = response.status, response.read(1 << 20)
        except urllib.error.HTTPError as exc:
            status, raw = exc.code, b""
            exc.close()
        except (urllib.error.URLError, OSError, ValueError):
            return 0, {}
        try:
            parsed = json.loads(raw or b"{}")
        except ValueError:
            parsed = {}
        return status, parsed if isinstance(parsed, dict) else {}

    def open(self, link: AnyLink) -> None:
        if not isinstance(link, HostedLink):
            raise TransportUnavailable("the room transport needs a desk link (https://<host>/?mode=desk&board=<id>)")
        self.link, self.closed, self._seen = link, None, {}
        self._wake.clear()
        self._reset_board()
        self._token = link.token
        if not self._token.startswith("rpb_"):
            status, minted = self._call("POST", "bots", {"name": self.bot}, link.token)
            token = minted.get("token") if status == 200 else None
            if not isinstance(token, str) or not token.startswith("rpb_"):
                raise TransportUnavailable(f"cannot mint a scoped bot token (HTTP {status or 'unreachable'})")
            self._token = token
        status, state = self._call("GET", "state", token=self._token)
        if status != 200:
            raise TransportUnavailable(f"cannot read the room (HTTP {status or 'unreachable'})")
        self._take(state)  # what was said before we joined is not replayed
        if self._load(state):
            context, *cards = self._updates()
            self._initial_context, self._initial_cards = json.loads(context), cards

    def _take(self, state: dict) -> list[dict]:
        fresh = []
        for line in state.get("transcripts") or []:
            if not isinstance(line, dict) or not isinstance(line.get("id"), str) or line["id"] in self._seen:
                continue
            if line.get("final") is not True:
                continue
            self._seen[line["id"]] = None
            fresh.append(line)
        while len(self._seen) > self.SEEN_MAX:
            self._seen.pop(next(iter(self._seen)))
        return fresh

    @staticmethod
    def _speaker(name) -> str:
        cleaned = re.sub(r"[^A-Za-z0-9_.:-]+", "-", str(name or "")).strip("-")[:120]
        return f"meet:{cleaned or 'anon'}"

    def frames(self) -> Iterator[str]:
        if self._initial_context is not None and self.closed is None:
            context, cards = self._initial_context, self._initial_cards
            self._initial_context, self._initial_cards = None, []
            yield json.dumps(context)
            yield from cards
        yield from self._live()
        yield from self._poll()

    def _poll(self) -> Iterator[str]:
        while self.closed is None:
            self._pause()
            if self.closed is not None:
                return
            status, state = self._call("GET", "state", token=self._token)
            if self.closed is not None:
                return
            if status in (401, 403, 404):
                print(f"hermes room: the room refused this bot (HTTP {status})", file=self.log)
                return
            if status != 200:
                continue
            yield from self._transcripts(self._take(state))
            if self._load(state):
                yield from self._updates()

    def _pause(self) -> None:
        if self.sleep is time.sleep:
            self._wake.wait(self.interval)  # close() ends the wait at once
        else:
            self.sleep(self.interval)

    def _transcripts(self, lines: list[dict]) -> Iterator[str]:
        for line in lines:
            text = str(line.get("text") or "")[:TEXT_MAX]
            if not text.strip():
                continue
            ts = line.get("ts") if isinstance(line.get("ts"), (int, float)) else int(time.time() * 1000)
            yield json.dumps({"v": self.version, "type": "transcript", "speakerPeerId": self._speaker(line.get("speaker")),
                              "isOwner": False, "text": text, "final": True, "ts": ts})

    # ── live events (SSE) ────────────────────────────────────────────────

    def _live(self) -> Iterator[str]:
        """Frames from the event stream, reconnecting while it works. Returns when it is time to poll."""
        while self.closed is None:
            response = self._open_stream()
            if response is None:
                return
            received = False
            try:
                for name, data in self._events(response):
                    received = True
                    yield from self._on_event(name, data)
            except (OSError, ValueError, AttributeError, http.client.HTTPException):
                pass  # dropped, or closed under us
            finally:
                self._end_stream()
            if not received or self.closed is not None:
                return
            self._pause()

    def _open_stream(self):
        assert self.link is not None
        url = f"{self.link.origin}/api/room/{quote(self.link.board, safe='')}/events"
        if self._seq is not None:
            url += f"?after={self._seq}"
        request = urllib.request.Request(url, method="GET", headers={
            "accept": "text/event-stream", "authorization": f"Bearer {self._token}"})
        try:
            response = self.opener(request, timeout=self.STREAM_TIMEOUT)
        except urllib.error.HTTPError as exc:
            exc.close()  # 401/403/404/405: this server does not stream to bots
            return None
        except (urllib.error.URLError, OSError, ValueError, http.client.HTTPException):
            return None
        with self._stream_lock:
            if self.closed is None and response.status == 200 and hasattr(response, "readline"):
                self._stream = response
                return response
        _close_quietly(response)
        return None

    def _end_stream(self) -> None:
        with self._stream_lock:
            response, self._stream = self._stream, None
        if response is not None:
            _close_quietly(response)

    def _events(self, response) -> Iterator[tuple[str, dict]]:
        name, data, size, last_id = "message", [], 0, ""
        while self.closed is None:
            raw = response.readline(self.EVENT_MAX + 1)
            if not raw:
                return
            line = raw.decode("utf-8", "replace").rstrip("\r\n")
            if not line:
                if data and size <= self.EVENT_MAX:
                    try:
                        parsed = json.loads("\n".join(data))
                    except (ValueError, RecursionError):
                        parsed = None
                    if isinstance(parsed, dict):
                        yield name, parsed
                if last_id.isdigit() and len(last_id) <= 18:
                    self._seq = int(last_id)
                name, data, size, last_id = "message", [], 0, ""
                continue
            key, _, value = line.partition(":")  # a comment (heartbeat) has an empty key
            value = value[1:] if value.startswith(" ") else value
            if key == "event":
                name = value
            elif key == "id":
                last_id = value
            elif key == "data":
                size += len(value)
                if size <= self.EVENT_MAX:
                    data.append(value)

    def _on_event(self, name: str, data: dict) -> Iterator[str]:
        if name == "transcript":
            yield from self._transcripts(self._take({"transcripts": [data]}))
            return
        if name == "init":
            yield from self._transcripts(self._take(data))
            if not self._load(data):
                return
        elif self._board is None:
            return
        elif name == "ghost" and isinstance(data.get("id"), str):
            (self._dropped if data["id"] in self._dropped else self._ghosts)[data["id"]] = data
        elif name == "ghost_drop" and isinstance(data.get("ghostId"), str):
            previous = self._ghosts.pop(data["ghostId"], None)
            card = data.get("card") if isinstance(data.get("card"), dict) else previous
            if card is not None:
                self._dropped[data["ghostId"]] = {**card, "id": data["ghostId"]}
        elif name == "ghost_dismiss" and isinstance(data.get("ghostId"), str):
            self._ghosts.pop(data["ghostId"], None)
        elif name == "sync" and isinstance(data.get("board"), dict):
            self._board.update({k: data["board"][k] for k in ("layer", "focusedNodeId") if k in data["board"]})
        elif name == "decision" and isinstance(data.get("decisionId"), str):
            self._board["decisions"][data["decisionId"]] = data
        else:
            return  # presence, cursors and document updates are not board state the agent reads
        yield from self._updates()

    # ── board state -> context frames ────────────────────────────────────

    def _load(self, state: dict) -> bool:
        board = state.get("board")
        if not isinstance(board, dict):
            return False

        def by_id(cards) -> dict[str, dict]:
            return {c["id"]: c for c in (cards if isinstance(cards, list) else [])
                    if isinstance(c, dict) and isinstance(c.get("id"), str)}

        decisions = board.get("decisions")
        self._board = {"layer": board.get("layer"), "focusedNodeId": board.get("focusedNodeId"),
                       "decisions": dict(decisions) if isinstance(decisions, dict) else {}}
        self._dropped = by_id(board.get("droppedCards"))
        self._ghosts = {k: v for k, v in by_id(state.get("ghosts")).items() if k not in self._dropped}
        return True

    def _desk_card(self, ghost: dict, state: str) -> dict:
        kind = str(ghost.get("kind") or "note")
        bot = _clean_id(ghost.get("bot"), "desk")
        data = {"title": str(ghost.get("title") or "")[:200], "kind": kind[:32], "bot": bot,
                "done": ghost.get("done") is True}
        if ghost.get("body"):
            data["text"] = str(ghost["body"])[:self.BODY_MAX]
        if isinstance(ghost.get("url"), str):
            data["url"] = ghost["url"][:2000]
        return {"id": _clean_id(ghost["id"], "card"), "type": DESK_CARD_TYPES.get(kind, "sticky"),
                "x": 0, "y": 0, "w": 240, "h": 160,  # the desk has no canvas geometry
                "author": {"peerId": f"agent:{bot}"[:128], "kind": "agent", "name": bot},
                "createdAt": _number(ghost.get("ts")), "rev": 0, "state": state, "data": data}

    def _updates(self) -> Iterator[str]:
        """A ``context`` frame if the board changed, then ``peer_content`` for new or changed cards."""
        if self._board is None:
            return
        cards = [self._desk_card(g, "live") for g in list(self._dropped.values())[-self.CARDS_MAX // 2:]]
        cards += [self._desk_card(g, "ghost") for g in list(self._ghosts.values())[-self.CARDS_MAX // 2:]]
        decisions = [{"id": _clean_id(key, "decision"), "text": str(d.get("pick") or "")[:500],
                      "by": str(d.get("by") or "")[:200], "at": _number(d.get("ts")), "cardIds": []}
                     for key, d in list(self._board["decisions"].items())[-100:] if isinstance(d, dict)]
        viewport = {key: None if self._board[key] is None else str(self._board[key])[:200]
                    for key in ("layer", "focusedNodeId")}
        viewport.update(board=self.link.board if self.link else "", droppedCards=len(self._dropped),
                        ghosts=len(self._ghosts))
        context = {"v": self.version, "type": "context", "selection": [], "viewport": viewport,
                   "offscreen": [{"id": c["id"], "type": c["type"], "bounds": {}} for c in cards],
                   "finishLine": None, "phase": "diverge", "decisions": decisions}
        fingerprint = json.dumps(context, sort_keys=True)
        changed: dict[str, list[dict]] = {}
        sent = {}
        for card in cards:
            sent[card["id"]] = json.dumps(card, sort_keys=True)
            if self._sent_cards.get(card["id"]) != sent[card["id"]]:
                changed.setdefault(card["author"]["peerId"], []).append(card)
        if fingerprint == self._sent_context and not changed:
            return
        self._sent_context, self._sent_cards = fingerprint, sent
        yield json.dumps(context)
        for source, group in changed.items():
            yield json.dumps({"v": self.version, "type": "peer_content",
                              "envelope": {"untrusted": True, "source": source, "cards": group}})

    @staticmethod
    def _ghost(card: dict, bot: str) -> dict:
        data = card.get("data") if isinstance(card.get("data"), dict) else {}
        kind_of = str(card.get("type") or "note")
        title = next((str(data[k]) for k in ("title", "text", "name", "label") if data.get(k)), kind_of)
        body = next((str(data[k]) for k in ("text", "body", "code", "markdown") if data.get(k)), "")
        url = data.get("url") if isinstance(data.get("url"), str) and data["url"].startswith(("https://", "http://")) \
            else None
        kind = "link" if (kind_of == "link" or url) else "code" if kind_of == "code" else "note"
        ghost = {"type": "ghost", "title": title.strip()[:200] or kind_of, "kind": kind, "bot": bot}
        if isinstance(card.get("id"), str):
            ghost["id"] = card["id"]
        if body and body != title:
            ghost["body"] = body[:8000]
        if url:
            ghost["url"] = url[:2000]
        return ghost

    def _artifact(self, card: dict, blobs: dict) -> dict:
        data = card.get("data") if isinstance(card.get("data"), dict) else {}
        bundle = data.get("bundle") if isinstance(data.get("bundle"), dict) else {}
        html = ""
        encoded = (blobs or {}).get(bundle.get("sha256")) if bundle.get("sha256") else None
        if isinstance(encoded, str):
            try:
                html = base64.b64decode(encoded, validate=True).decode("utf-8", "replace")
            except (binascii.Error, ValueError):
                html = ""
        if not html.strip():
            return self._ghost(card, self.bot)
        out = {"type": "artifact", "title": str(data.get("title") or "Artifact").strip()[:200] or "Artifact",
               "html": html, "bot": self.bot}
        if isinstance(card.get("id"), str):
            out["id"] = card["id"]
        checks = card.get("checks")
        if isinstance(checks, dict) and isinstance(checks.get("passed"), int) and isinstance(checks.get("total"), int):
            out["checks"] = {"passed": checks["passed"], "total": checks["total"]}  # the server derives done
        return out

    def send(self, message: dict) -> None:
        if self.closed is not None or self.link is None:
            raise LinkClosed("transport closed")
        kind, card = message.get("type"), message.get("card")
        if kind == "propose" and isinstance(card, dict):
            body = self._ghost(card, self.bot)
        elif kind == "artifact" and isinstance(card, dict):
            body = self._artifact(card, message.get("blobs") or {})
        else:
            return  # consent, echo, status, run_request and patches have no desk counterpart
        status, _ = self._call("POST", "ingest", body, self._token)
        if status != 200:
            print(f"hermes room: ingest refused (HTTP {status or 'unreachable'})", file=self.log)

    def close(self, code: int, reason: str) -> None:
        """Safe from any thread: wakes a poll wait and unblocks a stream read."""
        with self._stream_lock:
            self.closed = (code, reason)
            response = self._stream
            sock = getattr(getattr(getattr(response, "fp", None), "raw", None), "_sock", None)
            if sock is not None:
                # Closing the response here would wait for the reader's buffer lock; shutting the socket
                # down gives the reader EOF, and it closes the response itself.
                try:
                    sock.shutdown(socket.SHUT_RDWR)
                except OSError:
                    pass
            elif response is not None:
                _close_quietly(response)
        self._wake.set()


def _close_quietly(response) -> None:
    try:
        response.close()
    except (AttributeError, OSError, ValueError):
        pass


def _clean_id(value, fallback: str) -> str:
    return re.sub(r"[^A-Za-z0-9_.:-]+", "-", str(value or "")).strip("-")[:120] or fallback


def _number(value) -> float:
    ok = isinstance(value, (int, float)) and not isinstance(value, bool) and abs(value) < 1e15
    return value if ok else 0


TRANSPORTS = {"p2p": P2PTransport, "room": HttpRoomTransport, "stdio": StdioTransport}


def join(link_text: str, *, origins: Iterable[str], approver: Approver, transport: Transport,
         peer_id: str = "", hub: Optional[RoomHub] = None, log: Optional[TextIO] = None, version: int = 0) -> int:
    """Exit status: 0 ended cleanly, 1 not approved, 2 cannot join, 3 protocol violation.
    ``version`` >= 1 joins as CONTRACT v1 ``role: "headless"`` (one session with the owner's pages).
    ``link_text`` is a P2P invite (``/r#<secret>``) or a hosted desk link (``?board=<id>``); both must be
    from an origin in ``origins``."""
    log = log or sys.stderr
    hub = hub or RoomHub()
    try:
        link: AnyLink = parse_hosted_link(link_text, origins) if is_hosted_link(link_text) \
            else parse_link(link_text, origins)
        hello = {"v": version, "type": "hello", "roomId": link.room_id,
                 "peerId": peer_id or _b64url(secrets.token_bytes(12)), "origin": link.origin, "shell": "own"}
        if version >= 1:
            hello["role"] = "headless"
        hello = protocol.validate(hello, "page", version)
        transport.open(link)
    except (ValueError, TransportUnavailable) as exc:
        print(f"hermes room: {exc}", file=log)
        return 2
    tab = Tab(transport, hello, require_token=False)  # in-process: there is no other tab to tell apart
    try:
        hub.hello(tab)
        results = hub.process_pending(approver)
        if not tab.token or not all(r["granted"] for r in results):
            print("hermes room: not approved", file=log)
            return 1
        print(f"hermes room: joined {link.room_id}", file=log)
        for raw in transport.frames():
            hub.receive(tab, protocol.decode(raw, tab.version))
    except protocol.ProtocolError as exc:
        transport.close(exc.code, str(exc))
        print(f"hermes room: protocol violation ({exc.code}): {exc}", file=log)
        return 3
    except KeyboardInterrupt:
        pass
    finally:
        room = hub.rooms.get(tab.key)
        if room is not None:
            print(f"hermes room: left; received {room.seq} utterances, {len(room.peer_cards)} peer cards, "
                  f"context {'yes' if room.context else 'no'}", file=log)
        hub.drop(tab)
    return 0
