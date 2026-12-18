"""``hermes ripple join <link> --setup``: the <30s collaborator path. Setup allows the link's origin and sets
owner_only (asking once), a desk link picks the hosted room transport, and the link's token is never printed."""
import io
import types

import pytest

from hermes_ripple import command

ORIGIN = "https://ripple.example"
TOKEN = "T" * 40
DESK = f"{ORIGIN}/?mode=desk&board=physics#t={TOKEN}"


def config(values):
    return lambda key, default=None: values.get(key, default)


def join_args(link=DESK, **kw):
    base = dict(link=link, transport=None, headless=False, setup=True, yes=False, peer_id=None)
    return types.SimpleNamespace(**{**base, **kw})


def test_setup_lists_the_changes_asks_once_and_applies_them():
    out, applied, asked = io.StringIO(), [], []
    view = command.setup_join(config({"room_origins": ["https://other.example"]}), DESK, out=out,
                              ask=lambda q: asked.append(q) or "y", config_set=lambda k, v: applied.append((k, v)))
    assert len(asked) == 1
    assert applied == [("room_origins", ["https://other.example", ORIGIN]), ("owner_only", True)]
    assert view("owner_only") is True and view("room_origins") == ["https://other.example", ORIGIN]
    assert "plugins.entries.ripple.settings.owner_only = true" in out.getvalue()
    assert TOKEN not in out.getvalue() and "board=" not in out.getvalue()


def test_setup_declined_changes_nothing():
    applied = []
    view = command.setup_join(config({}), DESK, out=io.StringIO(), ask=lambda q: "n",
                              config_set=lambda k, v: applied.append((k, v)))
    assert view is None and applied == []


def test_setup_yes_skips_the_question_and_a_configured_profile_needs_no_changes():
    applied = []
    command.setup_join(config({}), DESK, yes=True, out=io.StringIO(), ask=pytest.fail,
                       config_set=lambda k, v: applied.append((k, v)))
    assert [k for k, _ in applied] == ["room_origins", "owner_only"]
    view = command.setup_join(config({"room_origins": [ORIGIN], "owner_only": True}), DESK, out=io.StringIO(),
                              ask=pytest.fail, config_set=pytest.fail)
    assert view("owner_only") is True


def test_setup_refuses_a_plain_http_origin_without_echoing_the_link():
    with pytest.raises(ValueError) as caught:
        command.setup_join(config({}), f"http://ripple.example/?board=physics#t={TOKEN}", yes=True,
                           out=io.StringIO(), config_set=pytest.fail)
    assert TOKEN not in str(caught.value)


def test_a_desk_link_auto_selects_the_room_transport(monkeypatch):
    seen = {}

    def fake_join(link, *, origins, approver, transport, peer_id, version):
        seen.update(link=link, origins=origins, transport=transport, version=version)
        return 0

    monkeypatch.setattr(command.headless, "join", fake_join)
    monkeypatch.setenv(command.LINK_ENV, DESK)
    status = command.run_join(config({}), join_args(link="-", yes=True), out=io.StringIO(),
                              transports={"room": lambda: "ROOM"}, config_set=lambda k, v: None)
    assert status == 0
    assert seen == {"link": DESK, "origins": [ORIGIN], "transport": "ROOM", "version": 2}


def test_without_setup_an_unconfigured_profile_is_refused(monkeypatch, capsys):
    monkeypatch.setattr(command.headless, "join", pytest.fail)
    status = command.run_join(config({"room_origins": [ORIGIN]}), join_args(setup=False), out=io.StringIO(),
                              transports={"room": lambda: "ROOM"})
    err = capsys.readouterr().err
    assert status == 2 and "--setup" in err and TOKEN not in err


def test_declined_setup_exits_1(monkeypatch):
    monkeypatch.setattr(command.headless, "join", pytest.fail)
    status = command.run_join(config({}), join_args(), out=io.StringIO(), transports={"room": lambda: "ROOM"},
                              ask=lambda q: "", config_set=pytest.fail)
    assert status == 1
