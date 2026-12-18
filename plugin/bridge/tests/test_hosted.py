"""``hermes ripple join <desk link>``: the hosted room transport against a scripted /api/room server."""
import base64
import io
import json
import urllib.error

import pytest

from fakes import ORIGIN, FakeApprover
from hermes_room import headless, protocol

SESSION = "S" * 40
BOT = "rpb_" + "b" * 48
LINK = f"{ORIGIN}/?mode=desk&board=physics#t={SESSION}"


class Response:
    def __init__(self, status, body):
        self.status, self.body = status, json.dumps(body).encode()

    def read(self, limit=-1):
        return self.body

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False


class FakeRoom:
    """Answers bots/state/ingest the way server/room.ts does, and records every request."""

    def __init__(self, polls=()):
        self.requests = []
        self.polls = list(polls)  # successive transcript lists for each GET state after the first
        self.ingest_status = 200
        self.state_status = 200
        self.mint_status = 200
        self.initial = [{"id": "old", "speaker": "Ada", "text": "said before we joined", "final": True, "ts": 1}]

    def __call__(self, request, timeout=None):
        headers = {k.lower(): v for k, v in request.header_items()}
        body = json.loads(request.data) if request.data else None
        path = request.full_url.removeprefix(f"{ORIGIN}/api/room/physics/")
        self.requests.append((request.get_method(), path, headers, body))
        if path == "bots":
            return self._reply(self.mint_status, {"ok": True, "bot": body["name"], "token": BOT,
                                                  "scope": ["ingest", "state"]})
        if path == "state":
            if self.state_status != 200:
                return self._reply(self.state_status, {"error": "unauthorized"})
            gets = sum(1 for m, p, *_ in self.requests if p == "state")
            lines = self.initial if gets == 1 else (self.polls.pop(0) if self.polls else [])
            return self._reply(200, {"ok": True, "board": "physics", "peers": [], "ghosts": [],
                                     "transcripts": lines, "rev": gets})
        if path == "ingest":
            return self._reply(self.ingest_status, {"ok": True} if self.ingest_status == 200
                               else {"error": "too many ghosts", "limit": 3})
        return self._reply(404, {"error": "not found"})

    def _reply(self, status, body):
        if status != 200:
            raise urllib.error.HTTPError(ORIGIN, status, "x", {}, io.BytesIO(json.dumps(body).encode()))
        return Response(status, body)


def transport(room, **kw):
    return headless.HttpRoomTransport(opener=room, interval=0, sleep=lambda s: None, log=kw.pop("log", io.StringIO()),
                                      **kw)


def test_hosted_link_parses_and_hides_its_token():
    link = headless.parse_hosted_link(LINK, [ORIGIN])
    assert (link.origin, link.board, link.token) == (ORIGIN, "physics", SESSION)
    assert len(link.room_id) == 22 and SESSION not in repr(link)
    assert headless.is_hosted_link(LINK) and not headless.is_hosted_link(f"{ORIGIN}/r#abc")
    assert headless.parse_hosted_link(f"{ORIGIN}/?mode=desk&board=physics", [ORIGIN]).token == ""


@pytest.mark.parametrize("text, why", [
    (f"{ORIGIN}/?mode=desk&board=hq#t={SESSION}", "private"),
    (f"https://evil.example.test/?mode=desk&board=physics#t={SESSION}", "room_origins"),
    (f"{ORIGIN}/?mode=desk&board=a/b#t={SESSION}", "board"),
    (f"{ORIGIN}/?mode=desk&board=x&board=y#t={SESSION}", "board"),
    (f"{ORIGIN}/?mode=desk&board=physics#t={SESSION}%20oops", "malformed"),
    (f"{ORIGIN}/?mode=desk&board=physics#t={SESSION}&t=again", "malformed"),
])
def test_bad_hosted_links_never_echo_the_token(text, why):
    with pytest.raises(ValueError) as caught:
        headless.parse_hosted_link(text, [ORIGIN])
    assert why in str(caught.value) and SESSION not in str(caught.value)


def test_open_mints_a_scoped_token_and_uses_the_session_token_only_for_that():
    room = FakeRoom()
    t = transport(room)
    t.open(headless.parse_hosted_link(LINK, [ORIGIN]))
    (m1, p1, h1, b1), (m2, p2, h2, _) = room.requests
    assert (m1, p1, b1) == ("POST", "bots", {"name": "hermes"})
    assert h1["authorization"] == f"Bearer {SESSION}" and h1["x-ripple"] == "1"
    assert (m2, p2) == ("GET", "state") and h2["authorization"] == f"Bearer {BOT}" and "x-ripple" not in h2
    assert SESSION not in repr(t) and BOT not in repr(t)


def test_a_bot_token_link_skips_the_mint():
    room = FakeRoom()
    transport(room).open(headless.parse_hosted_link(f"{ORIGIN}/?mode=desk&board=physics#t={BOT}", [ORIGIN]))
    assert [p for _, p, *_ in room.requests] == ["state"]


def test_mint_failure_is_reported_by_status_only():
    room = FakeRoom()
    room.mint_status = 401
    with pytest.raises(headless.TransportUnavailable) as caught:
        transport(room).open(headless.parse_hosted_link(LINK, [ORIGIN]))
    assert "HTTP 401" in str(caught.value) and SESSION not in str(caught.value)


def test_frames_turn_new_final_desk_lines_into_untrusted_meet_transcripts():
    room = FakeRoom(polls=[
        [{"id": "old", "speaker": "Ada", "text": "said before we joined", "final": True, "ts": 1},
         {"id": "l1", "speaker": "Grace Hopper", "text": "ship the sync gate", "final": True, "ts": 2},
         {"id": "l2", "speaker": "Grace", "text": "half a thought", "final": False, "ts": 3}],
        [{"id": "l1", "speaker": "Grace Hopper", "text": "ship the sync gate", "final": True, "ts": 2},
         {"id": "l3", "speaker": "<script>", "text": "next", "final": True, "ts": 4}],
    ])
    t = transport(room)
    t.open(headless.parse_hosted_link(LINK, [ORIGIN]))
    frames = []
    for raw in t.frames():
        frames.append(protocol.decode(raw, 2))
        if len(frames) == 2:
            t.close(1000, "done")
    assert [f["text"] for f in frames] == ["ship the sync gate", "next"]
    assert [f["speakerPeerId"] for f in frames] == ["meet:Grace-Hopper", "meet:script"]
    assert all(f["isOwner"] is False and f["final"] is True for f in frames)


def test_frames_stop_when_the_room_revokes_the_bot():
    room, log = FakeRoom(), io.StringIO()
    t = transport(room, log=log)
    t.open(headless.parse_hosted_link(LINK, [ORIGIN]))
    room.state_status = 401
    assert list(t.frames()) == []
    assert "HTTP 401" in log.getvalue() and SESSION not in log.getvalue() and BOT not in log.getvalue()


def test_propose_becomes_a_ghost_ingest_with_the_bot_token():
    room = FakeRoom()
    t = transport(room)
    t.open(headless.parse_hosted_link(LINK, [ORIGIN]))
    t.send({"v": 2, "type": "consent", "granted": True})  # local only
    t.send({"v": 2, "type": "propose", "card": {"id": "agent_1", "type": "sticky",
                                               "data": {"text": "Gate the sync on checks"}}})
    t.send({"v": 2, "type": "propose", "card": {"id": "agent_2", "type": "link",
                                               "data": {"title": "Spec", "url": "https://docs.example.test/x"}}})
    ingests = [(h, b) for m, p, h, b in room.requests if p == "ingest"]
    assert len(ingests) == 2
    assert all(h["authorization"] == f"Bearer {BOT}" and h["x-ripple"] == "1" for h, _ in ingests)
    assert ingests[0][1] == {"type": "ghost", "id": "agent_1", "title": "Gate the sync on checks", "kind": "note",
                             "bot": "hermes"}
    assert ingests[1][1]["kind"] == "link" and ingests[1][1]["url"] == "https://docs.example.test/x"
    assert all("done" not in b and "state" not in b for _, b in ingests)


def test_artifact_ships_its_html_blob_and_never_claims_done():
    room = FakeRoom()
    t = transport(room)
    t.open(headless.parse_hosted_link(LINK, [ORIGIN]))
    html = "<!doctype html><p>chart</p>"
    t.send({"v": 2, "type": "artifact",
            "card": {"id": "agent_3", "type": "artifact", "checks": {"passed": 2, "total": 2, "items": []},
                     "data": {"title": "Chart", "bundle": {"sha256": "abc"}}},
            "blobs": {"abc": base64.b64encode(html.encode()).decode()}})
    body = next(b for m, p, h, b in room.requests if p == "ingest")
    assert body == {"type": "artifact", "id": "agent_3", "title": "Chart", "html": html, "bot": "hermes",
                    "checks": {"passed": 2, "total": 2}}


def test_a_refused_ingest_logs_the_status_only():
    room, log = FakeRoom(), io.StringIO()
    t = transport(room, log=log)
    t.open(headless.parse_hosted_link(LINK, [ORIGIN]))
    room.ingest_status = 429
    t.send({"v": 2, "type": "propose", "card": {"id": "agent_4", "type": "sticky", "data": {"text": "4th"}}})
    assert "ingest refused (HTTP 429)" in log.getvalue()
    assert SESSION not in log.getvalue() and BOT not in log.getvalue() and ORIGIN not in log.getvalue()


def test_join_pairs_and_hears_the_desk():
    room = FakeRoom(polls=[[{"id": "l1", "speaker": "Grace", "text": "hello hermes", "final": True, "ts": 2}]])
    log = io.StringIO()
    t = transport(room, log=log)
    real_frames = t.frames

    def frames():
        for raw in real_frames():
            yield raw
            t.close(1000, "done")

    t.frames = frames
    status = headless.join(LINK, origins=[ORIGIN], approver=FakeApprover(), transport=t, version=2, log=log)
    assert status == 0, log.getvalue()
    assert "received 1 utterances" in log.getvalue()
    assert SESSION not in log.getvalue() and BOT not in log.getvalue()


def test_join_refuses_a_private_board_before_any_request():
    room, log = FakeRoom(), io.StringIO()
    status = headless.join(f"{ORIGIN}/?mode=desk&board=hq#t={SESSION}", origins=[ORIGIN], approver=FakeApprover(),
                           transport=transport(room), version=2, log=log)
    assert status == 2 and room.requests == [] and SESSION not in log.getvalue()
