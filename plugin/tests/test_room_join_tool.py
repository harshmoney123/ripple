"""In-session Hermes room_join / room_leave + SSE HttpRoomTransport tests."""
from __future__ import annotations

import http.server
import json
import socketserver
import threading
import time
from pathlib import Path
from typing import Any

import pytest

from hermes_ripple.bridge import headless, tools
from hermes_ripple.bridge.consent import Approver, Decision


class AutoApprover(Approver):
    def approve(self, tool: str, summary: str, key: str) -> Decision:
        return Decision(True, "auto")


class _MockDeskServer:
    """Real loopback HTTP server simulating /api/room/<board>/{bots,state,events,ingest}."""

    def __init__(self, *, allow_sse: bool = True):
        self.allow_sse = allow_sse
        self.room_token = "a" * 32
        self.bot_token = "rpb_" + "b" * 32
        self.ingested: list[dict[str, Any]] = []
        self.state_calls = 0
        self.sse_calls = 0
        self.sse_queue: list[tuple[str, dict[str, Any]]] = []
        self.sse_cond = threading.Condition()
        self.stop_sse = False
        self.state_doc: dict[str, Any] = {
            "board": {
                "layer": "atlas",
                "focusedNodeId": "exp-01",
                "decisions": {"d1": {"pick": "ship", "by": "Kevin", "ts": 1000}},
                "droppedCards": [
                    {"id": "gh_old", "kind": "note", "title": "Dropped spec", "body": "Ready", "bot": "meet", "ts": 1000}
                ],
            },
            "ghosts": [
                {"id": "gh_1", "kind": "metric", "title": "Score 0.91", "body": "Verified", "bot": "ripple", "ts": 1001}
            ],
            "transcripts": [],
            "rev": 1,
        }
        outer = self

        class Handler(http.server.BaseHTTPRequestHandler):
            protocol_version = "HTTP/1.1"

            def log_message(self, fmt, *args):
                pass

            def _auth(self) -> str:
                h = self.headers.get("Authorization", "")
                return h[7:].strip() if h.startswith("Bearer ") else ""

            def _send_json(self, code: int, payload: dict):
                raw = json.dumps(payload).encode()
                self.send_response(code)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(raw)))
                self.end_headers()
                self.wfile.write(raw)

            def do_POST(self):
                length = int(self.headers.get("Content-Length", "0"))
                body = json.loads(self.rfile.read(length) or b"{}")
                tok = self._auth()
                if self.path == "/api/room/physics/bots":
                    if tok != outer.room_token:
                        return self._send_json(401, {"error": "token"})
                    return self._send_json(200, {"ok": True, "bot": body.get("name", "hermes"), "token": outer.bot_token})
                if self.path == "/api/room/physics/ingest":
                    if tok != outer.bot_token:
                        return self._send_json(401, {"error": "bot token required"})
                    outer.ingested.append(body)
                    return self._send_json(200, {"ok": True, "id": body.get("id", "gh_new"), "state": "ghost", "done": False})
                return self._send_json(404, {"error": "not found"})

            def do_GET(self):
                tok = self._auth()
                if tok != outer.bot_token:
                    return self._send_json(401, {"error": "token"})
                if self.path.startswith("/api/room/physics/state"):
                    outer.state_calls += 1
                    return self._send_json(200, outer.state_doc)
                if self.path.startswith("/api/room/physics/events"):
                    outer.sse_calls += 1
                    if not outer.allow_sse:
                        return self._send_json(404, {"error": "no sse"})
                    self.send_response(200)
                    self.send_header("Content-Type", "text/event-stream")
                    self.send_header("Cache-Control", "no-store")
                    self.end_headers()
                    seq = 1
                    self.wfile.write(f"id: {seq}\nevent: init\ndata: {json.dumps(outer.state_doc)}\n\n".encode())
                    self.wfile.flush()
                    idx = 0
                    while not outer.stop_sse:
                        with outer.sse_cond:
                            if idx >= len(outer.sse_queue):
                                outer.sse_cond.wait(timeout=0.1)
                            batch = outer.sse_queue[idx:]
                            idx = len(outer.sse_queue)
                        for ev_name, payload in batch:
                            seq += 1
                            try:
                                self.wfile.write(f"id: {seq}\nevent: {ev_name}\ndata: {json.dumps(payload)}\n\n".encode())
                                self.wfile.flush()
                            except OSError:
                                return
                    return
                return self._send_json(404, {"error": "not found"})

        class ThreadedServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
            daemon_threads = True
            allow_reuse_address = True

        self.srv = ThreadedServer(("127.0.0.1", 0), Handler)
        self.port = self.srv.server_address[1]
        self.origin = f"http://127.0.0.1:{self.port}"
        self.thread = threading.Thread(target=self.srv.serve_forever, daemon=True)

    def start(self):
        self.thread.start()
        return self

    def push_sse(self, event: str, payload: dict[str, Any]):
        with self.sse_cond:
            self.sse_queue.append((event, payload))
            self.sse_cond.notify_all()

    def close(self):
        self.stop_sse = True
        with self.sse_cond:
            self.sse_cond.notify_all()
        self.srv.shutdown()
        self.srv.server_close()


def _make_service(tmp_path: Path, *, origins: list[str], owner_only: bool = True, interval: float = 0.05):
    cfg = {"owner_only": owner_only, "room_origins": origins}
    return tools.RoomService(
        lambda k, d=None: cfg.get(k, d),
        AutoApprover(),
        state_dir=lambda: tmp_path,
        port=0,
        transport_factory=lambda **kw: headless.HttpRoomTransport(interval=interval, **kw),
    )


def test_room_join_sse_context_propose_and_leave(tmp_path: Path):
    srv = _MockDeskServer(allow_sse=True).start()
    svc = _make_service(tmp_path, origins=[srv.origin])
    try:
        link = f"{srv.origin}/?mode=desk&board=physics#t={srv.room_token}"
        joined = svc.room_join({"url": link, "bot_name": "hermes-test"})
        assert joined["ok"] is True
        assert joined["board"] == "physics"
        assert joined["connected"] is True
        assert srv.room_token not in json.dumps(joined)
        assert srv.bot_token not in json.dumps(joined)

        # Initial board snapshot is immediately readable via room_context
        ctx_raw = svc.room_context({})
        assert "Dropped spec" in ctx_raw
        assert "Score 0.91" in ctx_raw

        # Live SSE transcript arrives in-session without polling delay
        srv.push_sse("transcript", {
            "id": "tr_1", "speaker": "Harsha", "text": "Let's check the Santa packing score", "final": True, "ts": 2000
        })
        deadline = time.monotonic() + 3.0
        ctx2 = ""
        while time.monotonic() < deadline:
            ctx2 = svc.room_context({"wait_seconds": 1})
            if "Santa packing score" in ctx2:
                break
        assert "Santa packing score" in ctx2
        assert "meet:Harsha" in ctx2
        assert srv.sse_calls >= 1

        # Propose a ghost card directly to the joined hosted room over scoped rpb_ token
        prop = svc.room_propose_card({"type": "sticky", "data": {"text": "Check n=131 packing"}})
        assert prop["ok"] is True
        assert prop["state"] == "ghost"
        assert len(srv.ingested) == 1
        assert srv.ingested[0]["type"] == "ghost"
        assert srv.ingested[0]["bot"] == "hermes-test"
        assert "Check n=131 packing" in srv.ingested[0]["title"]

        # Clean leave drops room and stops daemon thread
        left = svc.room_leave({})
        assert left == {"ok": True, "left": [joined["roomId"]]}
        assert not svc._joined
    finally:
        svc.stop()
        srv.close()


def test_room_join_falls_back_to_state_polling_when_sse_unavailable(tmp_path: Path):
    srv = _MockDeskServer(allow_sse=False).start()
    svc = _make_service(tmp_path, origins=[srv.origin], interval=0.05)
    try:
        link = f"{srv.origin}/?mode=desk&board=physics#t={srv.room_token}"
        joined = svc.room_join({"url": link})
        assert joined["ok"] is True
        srv.state_doc["transcripts"].append({
            "id": "tr_poll_1", "speaker": "John", "text": "Fallback poll works", "final": True, "ts": 3000
        })
        deadline = time.monotonic() + 3.0
        seen = ""
        while time.monotonic() < deadline:
            seen = svc.room_context({"wait_seconds": 1})
            if "Fallback poll works" in seen:
                break
        assert "Fallback poll works" in seen
        assert srv.state_calls >= 2
    finally:
        svc.stop()
        srv.close()


def test_room_join_security_refusals_and_token_redaction(tmp_path: Path):
    secret = "s" * 40
    svc_off = _make_service(tmp_path, origins=["https://ripple.example"], owner_only=False)
    handler_off = tools.make_handler(svc_off, "room_join")
    res_off = json.loads(handler_off({"url": f"https://ripple.example/?mode=desk&board=physics#t={secret}"}))
    assert res_off["ok"] is False and secret not in json.dumps(res_off)

    svc = _make_service(tmp_path, origins=["https://ripple.example"], owner_only=True)
    try:
        # Private board hq is unconditionally refused
        with pytest.raises(ValueError) as exc_hq:
            svc.room_join({"url": f"https://ripple.example/?mode=desk&board=hq#t={secret}"})
        assert "private" in str(exc_hq.value).lower()
        assert secret not in str(exc_hq.value)

        # Untrusted origin is refused without leaking secret
        with pytest.raises(ValueError) as exc_origin:
            svc.room_join({"url": f"https://evil.example/?mode=desk&board=physics#t={secret}"})
        assert "room_origins" in str(exc_origin.value)
        assert secret not in str(exc_origin.value)
    finally:
        svc.stop()
