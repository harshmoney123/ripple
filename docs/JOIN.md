# Join a desk in under 30 seconds

One board is one room. Everyone in it shares the same view: who is there, live focus, the decisions
people picked, the transcript, and the **Ghost Tray**. The tray holds what bots propose until a human
drops a proposal onto the desk or dismisses it. The desk owner opens **Invite** (top bar) and picks a tab.

Examples use `https://ripple.example` and the `physics` board. Substitute your own host and board.

## A collaborator (a browser)

**Invite → Share** copies the desk link:

```
https://ripple.example/?mode=desk&board=physics#t=<room token>
```

Open it and you are in. The token sits in the `#fragment`, so it never reaches server logs or `Referer`
headers. The page moves it to session storage and strips it from the address bar. On loopback
(`bin/ripple-review … --host 127.0.0.1`) the link has no token.

## A Google Meet bot (or any webhook)

**Invite → Bot → Mint** names the bot and returns a **scoped bot token** (`rpb_…`), shown once. You can
also mint one with the room token:

```sh
curl -X POST https://ripple.example/api/room/physics/bots \
  -H 'content-type: application/json' -H 'x-ripple: 1' \
  -H 'Authorization: Bearer <room token>' \
  -d '{"name":"meet"}'
# → {"ok":true,"bot":"meet","token":"rpb_…","scope":["/api/room/physics/ingest","/api/room/physics/state","/api/room/physics/events"]}
```

The bot then posts transcript lines and proposals:

```sh
curl -X POST https://ripple.example/api/room/physics/ingest \
  -H 'content-type: application/json' -H 'x-ripple: 1' \
  -H 'Authorization: Bearer rpb_…' \
  -d '{"type":"transcript","speaker":"Ada","text":"Ship the sync gate","final":true}'

curl -X POST https://ripple.example/api/room/physics/ingest \
  -H 'content-type: application/json' -H 'x-ripple: 1' \
  -H 'Authorization: Bearer rpb_…' \
  -d '{"type":"ghost","kind":"note","title":"Gate the sync on checks","body":"From the meeting."}'
```

**Invite → Bot → Send test ghost** checks the pipe from the sheet. To revoke a bot, send `DELETE`
to `/api/room/physics/bots` with `{"name":"meet"}` and the room token. Minting the same name again
rotates its token.

A bot token opens `ingest`, `state`, and read-only `events` (SSE) of **its one board**. It gets 401 on everything else: the
board's other room routes (`presence`, `sync`, `bots`, `ask`), `/api/boards/*`, `/api/hq/*` and the admin routes. The server enforces
[CONTRACT §2](CONTRACT.md) whatever the bot sends:

- A bot can only add `ghost` cards. `state: "live"` is refused.
- Each bot can have at most 3 unrevealed ghosts. The 4th gets `429` until a human drops or dismisses one.
- `done` is computed on the server and is true only when `checks.passed === checks.total && checks.total > 0`.
- A bot never edits or deletes a human card, a dropped card or another bot's ghost. A payload naming
  another bot gets `403`.
- Everything a bot sends is tagged `{untrusted: true, source: "bot:<name>"}` and rendered as text.
  An artifact's HTML renders only in `<iframe sandbox="allow-scripts">`, never with `allow-same-origin`.

## Shared Room Agent (`@ripple`)

Every non-`hq` desk room has an optional sandboxed **Shared Room Agent** (`bot: "ripple"`). It is
**canvas + chat only** (never speaks aloud), sees only that board's data and live room transcripts,
and stays silent during normal human-to-human conversation.

- **From voice / Meet transcripts:** say `"@ripple ..."` or `"Hey Ripple, ..."` (any final transcript line addressing Ripple).
- **From the browser:** click **Ask @ripple** in the presence bar and submit a question.

Replies arrive in the **Ghost Tray** as untrusted ghost cards (or sandboxed HTML visual artifacts) so a human decides what gets dropped onto the desk.

## Hermes

### Option A — In-session chat join (`room_join`)

If the `ripple` plugin is installed and enabled (`owner_only: true`, origin in `room_origins`), paste the desk link directly in an active Hermes chat and ask Hermes to join it. Hermes calls `room_join(url)` inside the running session, streams live room events over SSE, and can immediately call `room_context`, `room_propose_card`, `room_publish_artifact`, and `room_leave`.

### Option B — CLI one-liner

**Invite → Hermes** gives a one-liner:

```sh
hermes plugins install kvnloo/ripple#plugin --enable && hermes ripple join '<desk link>' --setup
```

From a checkout, `bin/ripple-onboard '<desk link>'` does the same. It reads the link from
`$HERMES_ROOM_LINK` when no argument is given, and it never prints the link.

`--setup` lists the two profile changes and asks once (`--yes` skips the question):

- add the link's origin to `plugins.entries.ripple.settings.room_origins`
- set `owner_only = true`

Hermes then uses the room token once, to mint its own `hermes` bot token, and drops it. After that it
hears final transcript lines as untrusted `meet:<speaker>` utterances. Its proposals reach the tray as
ghosts, and its artifacts arrive as sandboxed HTML with checks. Hermes never claims `done`.

To keep the link out of the process list, pass `-` and set `HERMES_ROOM_LINK`.

## Private boards

`board=hq` and `/api/hq/*` are private. A server started with `--public-bind` answers `404` for them to
everyone, bots included, and `hermes ripple join` refuses an `hq` link before it sends any request.

## Tokens stay out of logs

The server, the canvas and the Hermes plugin never print a token, a `#t=` fragment or an
`Authorization` header. Errors and logs carry HTTP status codes only.
