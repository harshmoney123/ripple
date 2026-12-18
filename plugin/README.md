# ripple (Hermes plugin)

One package, id `ripple`. Guide: [`docs/HERMES.md`](../docs/HERMES.md). Hosts: [`docs/HOSTS.md`](../docs/HOSTS.md).

```sh
hermes plugins install kvnloo/ripple#plugin --enable   # or bin/ripple-plugin-install from a checkout
```

The Desktop half is off until you turn it on in Desktop's Plugins page. Talking from the fullscreen
canvas, where no chat is on screen, also needs Hermes's injection grant (off by default):
`hermes config set plugins.entries.ripple.allow_gateway_injection true`. Without it the canvas says so
and a chat beside the canvas still works.

| Path | What | Built from |
| --- | --- | --- |
| `__init__.py` | entry point: registers everything below | |
| `canvas_tools.py`, `canvas_server.py` | `ripple_open/split/close/put`, the canvas server (web app, panes, Dash) | |
| `dashboard/plugin_api.py` | `/api/plugins/ripple/launch`, `/transcribe` | |
| `desktop/plugin.js` | Hermes Desktop half (widget, split, fullscreen, `::ripple` card); opt-in | `canvas/src/hosts/desktop.tsx` |
| `canvas/` | the canvas (`index.html`) and the web app (`app.html`) | `canvas/` |
| `skills/canvas/` | tells the model the `::ripple` directive exists | |
| `bridge/`, `apps.py`, `command.py`, `service.py` | Room bridge and MCP Apps ([`docs/APPS.md`](../docs/APPS.md)) | |
| `web/` | `hermes ripple open`'s app sandbox | `apps-host/` |

`canvas/`, `desktop/plugin.js` and `web/` are committed builds, not minified; CI fails when they differ
from a fresh `npm run build:plugin` (in `canvas/`) or `npm run build` (in `apps-host/`). Never edit them.

Room and app settings:

```yaml
plugins:
  entries:
    ripple:
      settings:
        owner_only: true                                  # owner-only profile
        ripple_shared_apps:
          - {app: "mcp:counter", auto_read_only: true}   # read-only tools run without asking
          - "mcp:notes"                                  # every call asks you once per tool per room
          - "eui:*"                                      # ephemeral-ui catalog cards
        ripple_eui_path: ~/src/ephemeral-ui
        ripple_machine_name: "Kevin's Studio"
```

Tests: `tests/` and `bridge/tests/` (`pip install -r tests/requirements.txt`).
