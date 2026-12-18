"""``hermes ripple``: open a room, join one, open the dock, list apps.

- ``open``: serve the built canvas and its app sandbox on loopback (``web.py``) and open a browser. The page
  creates a P2P room (sync/: this tab is its authoritative host) and reports its invite link, which ``open``
  prints for the friend. The bridge itself runs inside your Hermes agent (any ``room_*``/``ripple_*`` tool
  starts it); the page forwards calls to your apps there.
- ``join <link>``: the same on the friend's machine, opened at the link's room: their own canvas origin,
  their own sandbox, their own Hermes. Only the link's relays and invite secret are used, never its host.
  ``--transport stdio`` keeps #15's headless join. A hosted desk link (``https://<host>/?mode=desk&board=<id>``,
  the Invite sheet's "Hermes" tab) joins headless over the ``room`` transport: Hermes hears the desk
  transcript and proposes ghosts with a scoped bot token. ``--setup`` first allows the link's origin and
  sets ``owner_only`` (asks once; ``--yes`` skips the question), so the one-liner works in under 30s.
- ``dock``: ``open`` at dock size (``?mode=dock&role=dock``), the size Dash docks.
- ``apps``: the owner's MCP App servers, the catalog, and what is shared.
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
import time
import webbrowser
from pathlib import Path
from typing import Any, Callable

from .bridge import headless
from .bridge.consent import ConsoleApprover

LINK_ENV = "HERMES_ROOM_LINK"
HERE = Path(__file__).resolve().parent


def setup(parser) -> None:
    commands = parser.add_subparsers(dest="ripple_command")
    for name, help_text in (("open", "Serve the Ripple canvas on this machine and open it"),
                            ("dock", "Serve Ripple and open it at dock size")):
        sub = commands.add_parser(name, help=help_text)
        sub.add_argument("--port", type=int, default=None, help="canvas port (default: ripple_canvas_port, 8798)")
        sub.add_argument("--sandbox-port", type=int, default=None,
                         help="app sandbox port, a different origin (default: ripple_sandbox_port, 8799)")
    join = commands.add_parser("join", help="Open a friend's Room link on this machine's canvas")
    join.add_argument("link", help=f"Room link, or - to read it from ${LINK_ENV} (keeps the secret out of ps)")
    join.add_argument("--transport", choices=sorted(headless.TRANSPORTS), default=None,
                      help="headless join instead of a canvas: stdio (one protocol message per line), "
                           "room (a hosted desk link; the default for ?board= links)")
    join.add_argument("--headless", action="store_true", help="join without opening a canvas (implied by desk links)")
    join.add_argument("--setup", action="store_true",
                      help="first allow the link's origin in room_origins and set owner_only (asks once)")
    join.add_argument("--yes", action="store_true", help="with --setup: do not ask")
    join.add_argument("--peer-id", default="", help="headless: 16-character base64url peer id (random if omitted)")
    for sub in (*(commands.choices[n] for n in ("open", "dock")), join):
        sub.add_argument("--canvas-dir", default=None,
                         help="built canvas directory (default: ripple_canvas_dir, else the bundled harness)")
        sub.add_argument("--room", default="", help="room name for the local relay (harness only)")
        sub.add_argument("--relay", action="append", default=None,
                         help="Nostr relay for signalling, repeatable (default: ripple_relays, else Trystero's public list)")
        sub.add_argument("--no-browser", action="store_true", help="print the URL instead of opening a browser")
        if sub is join:
            sub.add_argument("--port", type=int, default=None, help="canvas port")
            sub.add_argument("--sandbox-port", type=int, default=None, help="app sandbox port")
    apps = commands.add_parser("apps", help="List your MCP App servers, the catalog and what is shared")
    apps.add_argument("--refresh", action="store_true")
    apps.add_argument("--json", action="store_true")


def page_url(site, mode: str, room: str, relays=(), secret: str = "") -> str:
    from urllib.parse import urlencode
    query = [("mode", mode), ("role", "dock" if mode == "dock" else "room")]
    if room:
        query.append(("room", room))
    query += [("relay", r) for r in relays]
    return f"{site.canvas_origin}/?{urlencode(query)}" + (f"#{secret}" if secret else "")


def parse_link(link: str) -> tuple[list[str], str]:
    """A Room link's relays and invite secret. The link's host is ignored: each machine opens its own canvas."""
    from urllib.parse import parse_qs, urlsplit
    parts = urlsplit(link.strip())
    secret = parts.fragment
    if not secret or not all(c.isalnum() or c in "-_" for c in secret):
        raise ValueError("not a Room link: it needs the invite secret after #")
    relays = [r for r in parse_qs(parts.query).get("relay", []) if r.startswith(("ws://", "wss://"))]
    return relays, secret


def relays_of(config, args) -> list[str]:
    return list(args.relay or config("ripple_relays", []) or [])


def start_site(config: Callable[[str, Any], Any], args, mode: str, out=sys.stdout, relays=(), secret: str = ""):
    """Start the canvas + sandbox servers; ``(site, url)``, or ``(None, error)``.

    Without a ``secret`` the page creates a room and reports its link: printed once, for the friend.
    """
    from .web import DEFAULT_CANVAS, Site
    canvas_dir = Path(args.canvas_dir or config("ripple_canvas_dir", "") or DEFAULT_CANVAS).expanduser()
    if not (canvas_dir / "index.html").is_file():
        return None, f"no built canvas at {canvas_dir} (index.html missing)"
    site = Site(canvas_dir, DEFAULT_CANVAS / "sandbox", int(args.port or config("ripple_canvas_port", 8798)),
                int(args.sandbox_port or config("ripple_sandbox_port", 8799)),
                machine=str(config("ripple_machine_name", "") or ""),
                relay=canvas_dir.resolve() == DEFAULT_CANVAS.resolve())  # the loopback relay is the harness's only
    if not secret:
        printed: list[str] = []

        def announce(link: str) -> None:
            if not printed:
                printed.append(link)
                print(f"Room link (send it to your friend; anyone with it can join):\n"
                      f"    hermes ripple join '{link}'", file=out, flush=True)

        site.on_room_link = announce
    try:
        site.start()
    except OSError as exc:
        site.stop()
        return None, f"cannot listen ({exc.strerror or exc}); is another hermes ripple open running?"
    url = page_url(site, mode, args.room, relays, secret)
    origins = config("room_origins", []) or []
    print(f"Ripple {mode}: {url.split('#')[0]}", file=out)  # the secret stays out of logs and scrollback
    print(f"  app sandbox origin: {site.sandbox_origin} (different origin, CSP from each app's metadata)", file=out)
    if site.canvas_origin not in origins:
        print("  To let this page reach your Hermes, allow its origin once:\n"
              f"    hermes config set plugins.entries.ripple.settings.room_origins "
              f"'{json.dumps(sorted({*origins, site.canvas_origin}))}'", file=out)
    out.flush()
    return site, url


def run_open(config: Callable[[str, Any], Any], args, mode: str, out=sys.stdout, link: str = "") -> int:
    relays, secret = parse_link(link) if link else ([], "")
    site, url = start_site(config, args, mode, out, relays or relays_of(config, args), secret)
    if site is None:
        print(f"hermes ripple: {url}", file=sys.stderr)
        return 2
    if not args.no_browser:
        webbrowser.open(url)
    try:
        while True:
            time.sleep(3600)
    except KeyboardInterrupt:
        pass
    finally:
        site.stop()
    return 0


def run_apps(config, args, out=sys.stdout) -> int:
    from .service import RippleService
    service = RippleService(config, ConsoleApprover(), state_dir=lambda: Path(os.environ.get(
        "HERMES_HOME", Path.home() / ".hermes")) / "plugin-data" / "ripple")
    try:
        listing = service.ripple_apps({"refresh": args.refresh})
    finally:
        service.pool.close()
    if args.json:
        print(json.dumps(listing, indent=2), file=out)
        return 0
    print(f"This machine: {listing['machine']}", file=out)
    print("Shared to rooms: " + (", ".join(s["app"] for s in listing["shared"]) or "nothing (ripple_shared_apps)"),
          file=out)
    for server in listing.get("servers", []):
        if "error" in server:
            print(f"  {server['app']:<28} ({server['source']}) unavailable: {server['error']}", file=out)
            continue
        tools = ", ".join(f"{t['name']}{'' if 'model' in t['visibility'] else ' [app]'}{' ro' if t['readOnly'] else ''}"
                          for t in server["tools"])
        print(f"  {server['app']:<28} ({server['source']}) {tools}", file=out)
    if "catalog" in listing:
        print(f"ephemeral-ui catalog: {len(listing['catalog'])} kinds (eui:<kind>)", file=out)
    elif listing.get("catalog_error"):
        print(f"ephemeral-ui catalog: {listing['catalog_error']}", file=out)
    return 0


def hermes_config_set(key: str, value) -> None:
    """``hermes config set plugins.entries.ripple.settings.<key> <json>``."""
    subprocess.run(["hermes", "config", "set", f"plugins.entries.ripple.settings.{key}", json.dumps(value)],
                   check=True, stdout=subprocess.DEVNULL)


def link_origin(link: str) -> str:
    from urllib.parse import urlsplit
    from .bridge.server import normalize_origin
    parts = urlsplit(link.strip())
    return normalize_origin(f"{parts.scheme}://{parts.netloc}")


def setup_join(config: Callable[[str, Any], Any], link: str, *, yes: bool = False, out=sys.stdout,
               ask: Callable[[str], str] = input, config_set: Callable[[str, Any], None] = hermes_config_set):
    """Allow the link's origin and set owner_only, once. Returns a config view with the changes applied
    (so this run sees them before Hermes reloads), or ``None`` if declined. Never prints the link."""
    try:
        origin = link_origin(link)
    except ValueError:
        raise ValueError("the link's origin is not an https (or loopback http) origin") from None
    origins = list(config("room_origins", []) or [])
    changes: dict[str, Any] = {}
    if origin not in origins:
        changes["room_origins"] = sorted({*origins, origin})
    if config("owner_only", False) is not True:
        changes["owner_only"] = True
    if changes:
        print("hermes ripple: setup will set", file=out)
        for key, value in changes.items():
            print(f"    plugins.entries.ripple.settings.{key} = {json.dumps(value)}", file=out)
        out.flush()
        if not yes and ask("Trust this Room and apply? [y/N] ").strip().lower() not in ("y", "yes"):
            return None
        for key, value in changes.items():
            config_set(key, value)

    def view(key: str, default=None):
        return changes[key] if key in changes else config(key, default)

    return view


def run_join(config: Callable[[str, Any], Any], args, out=sys.stdout, transports=None, **setup_kw) -> int:
    transports = transports or headless.TRANSPORTS
    link = os.environ.get(LINK_ENV, "") if args.link == "-" else args.link
    transport = args.transport or ("room" if headless.is_hosted_link(link) or getattr(args, "headless", False)
                                   else None)
    if getattr(args, "setup", False):
        try:
            view = setup_join(config, link, yes=getattr(args, "yes", False), out=out, **setup_kw)
        except (ValueError, OSError, subprocess.CalledProcessError) as exc:
            print(f"hermes ripple: setup failed: {exc}", file=sys.stderr)
            return 2
        if view is None:
            print("hermes ripple: setup declined", file=sys.stderr)
            return 1
        config = view
    if transport is None:
        try:
            return run_open(config, args, "canvas", link=link)
        except ValueError as exc:
            print(f"hermes ripple: {exc}", file=sys.stderr)
            return 2
    if config("owner_only", False) is not True:
        print("hermes ripple: set owner_only only on an authenticated owner-only profile "
              "(or rerun with --setup).", file=sys.stderr)
        return 2
    return headless.join(link, origins=config("room_origins", []) or [], approver=ConsoleApprover(),
                         transport=transports[transport](), peer_id=args.peer_id, version=2)


def handler(config: Callable[[str, Any], Any]) -> Callable:
    def run(args) -> None:
        sub = getattr(args, "ripple_command", None)
        if sub in ("open", "dock"):
            status = run_open(config, args, "dock" if sub == "dock" else "canvas")
        elif sub == "apps":
            status = run_apps(config, args)
        elif sub == "join":
            status = run_join(config, args)
        else:
            print("Usage: hermes ripple open|dock|join|apps", file=sys.stderr)
            status = 2
        if status:
            raise SystemExit(status)

    return run
