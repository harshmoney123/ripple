# Ripple

**Ripple is the canvas app.** It is one ephemeral canvas at two sizes:

- **Dock**: the small surface Dash mounts on the chat/composer path. Its job is to get **declared intent** out of a person quickly. The IntentSurface is Ripple's smallest size.
- **Canvas**: the infinite multiplayer canvas (the Room). 2–6 people each bring their own Hermes agent. Agents run code on their owner's machine and put only artifacts on the board.

Zooming out from the docked node lands you on the full canvas. Zooming into a canvas card brings you back to the dock. There is one codebase, one card model (`sync/src/model`) and one doc (a Loro doc per room) behind both sizes.

AODL ([kvnloo/aodl](https://github.com/kvnloo/aodl)) owns the language and the intent/participation contract. This repo owns the interaction. It consumes AODL as data (declared text, visual ids, harness catalog ids). It does not own the HOTL schema or `tests/validate.py`.

## Why this exists

A ChatGPT thread proposed an **ephemeral intent surface**: a live projection of unresolved intent that disappears as context arrives, with multimodal input (type, draw, talk). Kevin course-corrected: that UI does **not** belong in AODL. AODL stays IR. Dash is the phone. This package is the object in between. The Room (kvnloo/hermes-meetings#11) is the same object seen from farther out, so it lives here too.

It is not:

- a 16-topology gallery
- spinning orbs / OpenAvatar
- a catalog of $\mathcal{O}_t$
- a scheduler
- a whiteboard clone (no tldraw SDK; cards show their checks, agents never re-layout, ghosts wait for Drop)

## First-class export

```ts
import { Ripple } from "@kvnloo/aodl-ui/canvas";   // = canvas/src/index.ts
import "@xyflow/react/dist/style.css";
import "@kvnloo/aodl-ui/canvas/styles.css";

<Ripple mode="dock" roomLink={invite} onModeChange={(m) => resizeHost(m)} onRippleEvent={(e) => queue(e)} />
```

`mode` is `"dock" | "canvas"`. `roomLink` is an invite (`…#<secret>`); without one, Ripple creates a room and this tab hosts it. Both sizes render the same session, doc and `Room`. Changing `mode` animates between them.

Dash (`kvnloo/dash`) opens Ripple in its **stage**: a chat reply carrying a stage link shows "Open in stage", and `dash://stage?url=…` deep-links to it (see #8). `bin/ripple-review` serves the visual review and the built canvas from one server with one review token, and writes the links: `DASH-LINK.txt` (review), `DASH-DOCK.txt` (`/?mode=dock#t=…`) and `DASH-CANVAS.txt` (`/?mode=canvas#t=…`). Dash adds `?channel=dash`; the canvas then starts docked, fills the stage, and records its Ripple events on the server from a `dash-…` device, like the review page does. The canvas needs https off loopback (WebCrypto), so on the tailnet start it with `--tls-cert/--tls-key` (e.g. `tailscale cert`). Mounting the dock on Dash's chat composer was tried in Dash PR #48 (closed). Ripple also posts `{ripple: "mode"|"event", …}` to `window.ReactNativeWebView` when a native host listens; Dash's stage does not today. React Native stays an optional peer; nothing in `canvas/` imports it.

The native React Native IntentSurface (`IntentSurface` / `Ripple` in `src/Ripple.tsx`) is still on the unmerged branch `incomplete/cursor/intent-surface-e30f`. The dock is a DOM port of its strip, documented in [docs/canvas.md](docs/canvas.md).

## Zoom language

One node. Three depths, same object, and then the room it sits in:

| Level | What you see |
|---|---|
| unit | Large declared-intent unit (the sentence) |
| pattern | Dots and wires **inside** that node |
| node | Still a node (not a new orb, not a silhouette picker) |
| room | Zoom out of the node: the full canvas, with the node's card where it was |
| card | Zoom into one canvas card: back to the dock, focused on that card |

The dock ↔ canvas transition is one continuous zoom with no page swap and no reload: the stage clip and the canvas viewport move on one clock. Trigger it with pinch or the ⤢ button, and go back with ⤓ Dock or by pinching past max zoom on a card.

Visual topology ids (`solo`, `mesh`, …) are opaque data from AODL `encodings/visual.json`. They are not a picker in this UI.

## Ripple events on the canvas

The canvas does not get a second UI protocol. Ripple's own events (`annotation`, `gate`, `declare`, carried by the `ripple.review/v1` envelope in `src/review/events.ts`) are applied to cards:

| Ripple action | Event | On the canvas |
|---|---|---|
| `annotation` | `annotation_delta` (owner) | ink on the target card (`data.ink`) |
| `annotation` | `annotation_delta` (agent, `suggested`) | an ink **patch proposal** beside the target (host-checked); owner Applies |
| `gate` | `decision_pick` | approve/decline the agent's `run_request` (logs `hand_outcome`); or mark a variant / vote a poll |
| `declare` | `utterance` (confirmed) | the **Finish Line** (`capture_id: "finish-line"`) or a **decision** (card + shared decision log) |

Agent-origin `gate` and `declare` are refused. Code: `canvas/src/ripple/events.ts`.

## Layout

```
src/          intent-surface core: visual review (src/review), fast controls, native views
web/ server/  visual-review desktop surface + loopback server
canvas/       the Room canvas (Vite + React 19 + @xyflow/react 13) and <Ripple mode="dock"|"canvas">   own package.json + lockfile
sync/         Loro doc over Trystero P2P, Ed25519 identities, host authority, blobs; the one model, rules and RoomTransport
turn-worker/  Cloudflare Worker minting TURN credentials (not deployed)
docs/CONTRACT.md  the Room contract (v1), plus CONTRACT-QUESTIONS-{L1,L2,RIPPLE}.md
```

Moved from kvnloo/hermes-meetings with history: `room/web` @ `fc45a66` (#14), `room/sync` + `room/turn-worker` @ `19239ee` (#13), `room/CONTRACT.md` @ `653f493`.

## S-Pen (Galaxy S25 Ultra)

First-class input. Typed events: `hover` · `down` · `move` · `up` · `erase` · `handwriting`. Actions the intent object can record: `annotation` · `gate` · `declare`.

Finger + IME still work. Samsung Keyboard handwriting-to-text still lands in the host `TextInput`.

Expo Go cannot see `MotionEvent.TOOL_TYPE_STYLUS`. The JS contract is closed; web/debug uses Pointer Events. Native gap: [docs/s-pen.md](docs/s-pen.md).

## Keyboard

This package does **not** dock itself. On the S25, Expo Go ignores `softwareKeyboardLayoutMode: resize`. Host in Dash `KeyboardDock`. Do not add `paddingBottom: insets.bottom` here.

## Visual review (desktop / Dash WebView)

Pick between candidate images, draw on them and talk; the surface tracks which object you mean through per-image object-ID masks and emits Ripple events (`annotation`, `gate`, `declare`) to a local store. Ideas credited to Kit Langton's Scrawl. See [docs/visual-review.md](docs/visual-review.md).

```bash
bin/ripple-review /abs/session-dir   # 127.0.0.1 only
bin/ripple-review /abs/session-dir --host $(tailscale ip -4)   # Dash: open DASH-LINK.txt's link in Dash's stage (token-gated)
bin/ripple-review /abs/session-dir --host $(tailscale ip -4) --tls-cert box.crt --tls-key box.key --public-host box.tailnet.ts.net   # + the canvas: DASH-DOCK.txt, DASH-CANVAS.txt
bin/ripple-cards /abs/session-dir ask --cards gmail:inbox   # agent: show ephemeral-ui cards inside Ripple
```

Agent-sent [ephemeral-ui](https://kvnloo.github.io/ephemeral-ui/) cards run sandboxed in a drawer beside the review; what the owner does in them is queued for the agent as `card_intent` with the review context. See [docs/visual-review.md#agent-cards-ephemeral-ui-inside-ripple](docs/visual-review.md#agent-cards-ephemeral-ui-inside-ripple).

## Fast controls

Small questions an agent asks while it works (a choice, a slider, a confirm, a pick from candidates) share one schema and one interaction model across Dash, the web surface and Tern: [docs/fast-controls.md](docs/fast-controls.md), code in `src/fast-controls/`.

## Develop

```bash
bun test src                                              # intent-surface core (visual review, fast controls)
bun test tests/room.test.ts tests/ingest.test.ts           # multiplayer room: presence, ghosts, scoped bot tokens
bun test tests/sync.test.ts                               # cloud host + Studio mirror (public mode, ripple-sync, infra dry runs)
(cd sync && npm ci && npx vitest run && npx playwright test)        # sync: unit + 3-browser P2P e2e (local Nostr relay)
(cd turn-worker && npm ci && npx vitest run)                        # TURN credential worker (Miniflare)
(cd canvas && npm ci && npx vitest run && npx playwright test)      # canvas + dock: unit + e2e (needs sync's npm ci for the relay)
(cd canvas && npm run dev)                                          # http://<host>:5173/?mode=dock   (P2P; ?t=bc&room=x for one machine)
```

No CI: run the commands above. Workers never merge `main`.

Hosting on GCP with a two-way Studio mirror (Terraform or gcloud, dry run by default): [docs/GCP-HOSTING.md](docs/GCP-HOSTING.md).

Join a hosted desk (collaborators, a Meet bot, Hermes) in under 30 s: [docs/JOIN.md](docs/JOIN.md).
