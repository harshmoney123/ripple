/**
 * Multiplayer Room UI: presence bar, invite / connect-a-bot sheet, remote cursors, Ghost Tray, dropped cards and
 * the live transcript. Pure views over `RoomClient` (multiplayer.ts); every value comes from tokens.css.
 *
 * Safety: bot cards arrive as untrusted ghosts. Their text renders as text; their HTML only ever renders inside
 * `<iframe sandbox="allow-scripts">` (no allow-same-origin, so an opaque origin with no cookies, storage or
 * parent access) behind the same no-network CSP the review cards use. Only a human can Drop or Dismiss.
 */
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { CARD_CSP } from "@ripple/review/cards";
import type { Ghost, Peer, RoomClient, RoomState } from "./multiplayer";
import "./ui/tokens.css";
import "./room.css";

const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";
const sh = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

// ---------------------------------------------------------------- presence

export function PresenceBar({ room, state, following, onFollow, onInvite }: {
  room: RoomClient; state: RoomState; following: string | null; onFollow: (peerId: string | null) => void; onInvite: () => void;
}) {
  const others = state.peers.filter((p) => p.peerId !== state.self.peerId);
  return (
    <div className="rm-presence rm-scope" data-testid="room-presence" data-connected={state.connected ? "1" : "0"} aria-label="People in this room">
      <span className="rm-live" title={state.connected ? "Connected" : "Reconnecting"} aria-hidden><i /></span>
      <SelfPill room={room} state={state} />
      <span className="rm-peers" data-testid="room-peers" data-count={others.length}>
        {others.map((p) => <PeerPill key={p.peerId} p={p} following={following === p.peerId} onFollow={onFollow} />)}
      </span>
      <button type="button" className={`rm-btn${state.askOpen ? " is-active" : ""}`} aria-pressed={state.askOpen}
        data-testid="room-ask-toggle" onClick={() => room.toggleAsk()}>@ripple</button>
      <button type="button" className="rm-btn rm-primary" data-testid="room-invite" onClick={onInvite}>Invite</button>
    </div>
  );
}

function SelfPill({ room, state }: { room: RoomClient; state: RoomState }) {
  const [edit, setEdit] = useState(false);
  const [v, setV] = useState(state.self.name);
  useEffect(() => { if (!edit) setV(state.self.name); }, [state.self.name, edit]);
  const done = () => { room.setName(v); setEdit(false); };
  return (
    <span className="rm-pill is-self" style={{ "--rm-c": state.self.color } as CSSProperties} data-testid="room-self">
      <b className="rm-av" aria-hidden>{initials(state.self.name)}</b>
      {edit ? (
        <input autoFocus aria-label="Your name" data-testid="room-name-input" value={v} maxLength={40}
          onChange={(e) => setV(e.target.value)} onBlur={done}
          onKeyDown={(e) => { if (e.key === "Enter") done(); if (e.key === "Escape") { setV(state.self.name); setEdit(false); } }} />
      ) : (
        <button type="button" className="rm-name" title="Change your name" data-testid="room-name" onClick={() => setEdit(true)}>{state.self.name} <small>(you)</small></button>
      )}
    </span>
  );
}

function PeerPill({ p, following, onFollow }: { p: Peer; following: boolean; onFollow: (id: string | null) => void }) {
  const bot = p.role === "agent";
  return (
    <span className={`rm-pill${following ? " is-following" : ""}`} style={{ "--rm-c": p.color } as CSSProperties} data-testid="room-peer" data-role={p.role}>
      <b className="rm-av" aria-hidden>{bot ? "◇" : initials(p.name)}</b>
      <span className="rm-pname">{p.name}</span>
      {bot && <span className="rm-badge" data-testid="room-bot-badge">bot</span>}
      {!bot && (
        <button type="button" className="rm-follow" aria-pressed={following} title={following ? `Stop following ${p.name}` : `Follow ${p.name}`}
          data-testid="room-follow" onClick={() => onFollow(following ? null : p.peerId)}>{following ? "Following" : "Follow"}</button>
      )}
    </span>
  );
}

/** Mirror a followed peer's layer and focused node into this view. Stops if they leave. */
export function useFollow(state: RoomState, apply: (w: { layer?: string; focusedNodeId?: string | null; lens?: string; zoom?: number }) => void) {
  const [following, setFollowing] = useState<string | null>(null);
  const target = following ? state.peers.find((p) => p.peerId === following) : undefined;
  const last = useRef("");
  useEffect(() => { if (following && !target) setFollowing(null); }, [following, target]);
  useEffect(() => {
    if (!target) { last.current = ""; return; }
    const key = `${target.layer ?? ""}|${target.focusedNodeId ?? ""}|${target.lens ?? ""}|${target.zoom ?? ""}`;
    if (key === last.current) return;
    last.current = key;
    apply({ layer: target.layer, focusedNodeId: target.focusedNodeId ?? null, lens: target.lens, zoom: target.zoom });
  }, [target, apply]);
  return [following, setFollowing] as const;
}

// ---------------------------------------------------------------- cursors

/** Shares this pointer (viewport fractions) and draws everyone else's. The overlay never takes a click. */
export function RemoteCursors({ room, state }: { room: RoomClient; state: RoomState }) {
  useEffect(() => {
    if (!state.enabled) return;
    const move = (e: PointerEvent) => room.cursor({ x: +(e.clientX / innerWidth).toFixed(4), y: +(e.clientY / innerHeight).toFixed(4) });
    const out = (e: PointerEvent) => { if (!e.relatedTarget) room.cursor(null); };
    window.addEventListener("pointermove", move, { passive: true });
    document.documentElement.addEventListener("pointerleave", out);
    return () => { window.removeEventListener("pointermove", move); document.documentElement.removeEventListener("pointerleave", out); };
  }, [room, state.enabled]);
  const others = state.peers.filter((p) => p.peerId !== state.self.peerId && p.cursor);
  return (
    <div className="rm-cursors rm-scope" aria-hidden data-testid="room-cursors">
      {others.map((p) => (
        <span key={p.peerId} className="rm-cursor" data-testid="room-cursor" style={{ left: `${p.cursor!.x * 100}%`, top: `${p.cursor!.y * 100}%`, "--rm-c": p.color } as CSSProperties}>
          <svg width="16" height="16" viewBox="0 0 16 16"><path d="M1 1l5.5 13 2-5.5L14 6.5z" /></svg>
          <b>{p.name}</b>
        </span>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- invite / connect a bot

type Tab = "share" | "bot" | "hermes";

export function InviteSheet({ room, open, onClose }: { room: RoomClient; open: boolean; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>("share");
  const [bot, setBot] = useState("meet");
  const [token, setToken] = useState("");
  const [note, setNote] = useState("");
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    box.current?.querySelector<HTMLElement>("[role=tab][aria-selected=true]")?.focus();
    return () => window.removeEventListener("keydown", k);
  }, [open, onClose]);
  useEffect(() => { if (!open) { setToken(""); setNote(""); } }, [open]);
  if (!open) return null;

  const link = room.shareLink();
  const ingest = room.ingestUrl();
  const auth = token ? ` \\\n  -H ${sh(`Authorization: Bearer ${token}`)}` : room.hasToken() ? ` \\\n  -H 'Authorization: Bearer <bot token>'` : "";
  const curlT = `curl -X POST ${sh(ingest)} \\\n  -H 'content-type: application/json' -H 'x-ripple: 1'${auth} \\\n  -d '{"type":"transcript","speaker":"Ada","text":"Hello room","final":true}'`;
  const curlG = `curl -X POST ${sh(ingest)} \\\n  -H 'content-type: application/json' -H 'x-ripple: 1'${auth} \\\n  -d '{"type":"ghost","kind":"note","title":"Idea from the meeting","bot":"meet"}'`;
  const hermes = `hermes plugins install kvnloo/ripple#plugin --enable && hermes ripple join ${sh(link)} --setup`;

  const mint = async () => {
    setNote("");
    const r = await room.mintBot(bot.trim().toLowerCase());
    if (r.token) { setToken(r.token); setNote("Copy it now: it is shown once. It can only post to this board's ingest and read its state."); }
    else setNote(r.error ?? "Could not mint a token.");
  };
  const test = async () => {
    const r = await room.testGhost();
    setNote(r?.ok ? "Test ghost sent: it is in the Ghost Tray for everyone in the room." : `Not sent: ${r?.error ?? "unknown error"}`);
  };

  return (
    <div className="rm-modal rm-scope" data-testid="room-invite-sheet" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="rm-invite-h" ref={box}>
        <header>
          <h2 id="rm-invite-h">Invite to this desk</h2>
          <button type="button" className="rm-x" aria-label="Close" data-testid="room-invite-close" onClick={onClose}>×</button>
        </header>
        <div className="rm-tabs" role="tablist" aria-label="Invite">
          {([["share", "Share link"], ["bot", "Meet bot / webhook"], ["hermes", "Hermes"]] as const).map(([id, l]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? "is-on" : ""} data-testid={`room-tab-${id}`} onClick={() => setTab(id)}>{l}</button>
          ))}
        </div>
        <div className="rm-body" role="tabpanel">
          {tab === "share" && <>
            <p>Anyone with this link joins this desk live: presence, cursors, decisions and the Ghost Tray.{room.hasToken() ? " It carries this room's token, so share it only with people you trust." : ""}</p>
            <Copy label="Room link" value={link} testid="room-share-link" />
          </>}
          {tab === "bot" && <>
            <p>Point a Google Meet bot or any webhook at this board. It can post live transcript lines and propose <b>ghost</b> cards; a person drops or dismisses them. Bots never edit people's cards or decisions.</p>
            <Copy label="Ingest URL" value={ingest} testid="room-ingest-url" />
            <div className="rm-row">
              <label className="rm-field"><span>Bot name</span><input value={bot} maxLength={32} onChange={(e) => setBot(e.target.value)} data-testid="room-bot-name" /></label>
              <button type="button" className="rm-btn" data-testid="room-mint" onClick={() => void mint()}>Mint bot token</button>
              <button type="button" className="rm-btn rm-primary" data-testid="room-test-ghost" onClick={() => void test()}>Send test ghost</button>
            </div>
            {token && <Copy label="Bot token (shown once)" value={token} testid="room-bot-token" secret />}
            {note && <p className="rm-note" role="status" data-testid="room-note">{note}</p>}
            <Copy label="Transcript line" value={curlT} testid="room-curl" multiline />
            <Copy label="Ghost card" value={curlG} multiline />
          </>}
          {tab === "hermes" && <>
            <p>Bring a Hermes agent into this desk. It joins as a bot, reads the room over live SSE, and proposes ghost cards. In an active Hermes chat, paste the desk link and ask Hermes to call <code>room_join</code>, or run the CLI one-liner below (<code>--setup</code> turns on owner-only mode after you confirm).</p>
            <Copy label="In-chat prompt (room_join)" value={`Join this Ripple room: ${link}`} testid="room-hermes-chat" />
            <Copy label="CLI one-liner" value={hermes} testid="room-hermes-cmd" multiline />
            <p className="rm-muted">Details: docs/JOIN.md in the ripple repo.</p>
          </>}
        </div>
      </section>
    </div>
  );
}

function Copy({ label, value, testid, multiline, secret }: { label: string; value: string; testid?: string; multiline?: boolean; secret?: boolean }) {
  const [ok, setOk] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(value); setOk(true); setTimeout(() => setOk(false), 1400); } catch { /* no clipboard permission: the text is selectable */ }
  };
  return (
    <div className={`rm-copy${secret ? " is-secret" : ""}`}>
      <span className="rm-copy-l">{label}</span>
      <div>
        {multiline ? <pre data-testid={testid} tabIndex={0}>{value}</pre> : <input readOnly value={value} data-testid={testid} onFocus={(e) => e.currentTarget.select()} />}
        <button type="button" className="rm-btn" onClick={() => void copy()}>{ok ? "Copied" : "Copy"}</button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- ghost tray, dropped cards, transcript

function srcdoc(html: string) {
  return `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${CARD_CSP}"><style>body{margin:8px;font:13px system-ui;color:#ece8df;background:#16150f}</style>${html}`;
}

function CardBody({ g }: { g: Ghost }) {
  return (
    <>
      {g.body && <p className="rm-gbody">{g.body}</p>}
      {g.url && /^https?:\/\//i.test(g.url) && <a className="rm-glink" href={g.url} target="_blank" rel="noopener noreferrer nofollow">{g.url}</a>}
      {g.html && <iframe className="rm-frame" title={`${g.title} preview`} sandbox="allow-scripts" referrerPolicy="no-referrer" srcDoc={srcdoc(g.html)} data-testid="room-ghost-frame" />}
    </>
  );
}

function Checks({ g }: { g: Ghost }) {
  if (!g.checks) return null;
  const all = g.checks.total > 0 && g.checks.passed === g.checks.total;
  return <span className={`rm-checks${all ? " is-ok" : ""}`} data-testid="room-ghost-checks">checks {g.checks.passed}/{g.checks.total}</span>;
}

export function GhostTray({ room, state }: { room: RoomClient; state: RoomState }) {
  const [openDropped, setOpenDropped] = useState(false);
  if (!state.ghosts.length && !state.dropped.length) return null;
  return (
    <div className="rm-tray" data-testid="room-ghost-tray">
      {state.ghosts.length > 0 && <span className="rm-tray-h">Ghost Tray <small>{state.ghosts.length}</small></span>}
      <div className="rm-ghosts">
        {state.ghosts.map((g) => (
          <article key={g.id} className="rm-ghost" data-testid="room-ghost" data-kind={g.kind}>
            <header>
              <span className="rm-badge" title={g.source}>bot · {g.bot}</span>
              <small>{g.kind}</small>
              <Checks g={g} />
              {g.done && <span className="rm-done">done</span>}
            </header>
            <h4>{g.title}</h4>
            <CardBody g={g} />
            <footer>
              <button type="button" className="rm-btn rm-primary" data-testid="room-ghost-drop" onClick={() => void room.drop(g.id)}>Drop</button>
              <button type="button" className="rm-btn" data-testid="room-ghost-dismiss" onClick={() => void room.dismiss(g.id)}>Dismiss</button>
            </footer>
          </article>
        ))}
      </div>
      {state.dropped.length > 0 && (
        <div className="rm-dropped" data-testid="room-dropped">
          <button type="button" className="rm-btn" aria-expanded={openDropped} onClick={() => setOpenDropped((o) => !o)} data-testid="room-dropped-toggle">
            On the desk <small data-testid="room-dropped-count">{state.dropped.length}</small>
          </button>
          {openDropped && (
            <ul>
              {state.dropped.slice().reverse().map((c) => (
                <li key={c.id} data-testid="room-dropped-card"><b>{c.title}</b> <small>{c.bot}{c.revealedBy ? ` · dropped by ${c.revealedBy}` : ""}</small><CardBody g={c} /></li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export function TranscriptStrip({ state }: { state: RoomState }) {
  const [open, setOpen] = useState(false);
  const end = useRef<HTMLOListElement>(null);
  const lines = state.transcripts;
  useEffect(() => { if (open) end.current?.lastElementChild?.scrollIntoView({ block: "nearest" }); }, [open, lines.length]);
  if (!lines.length) return null;
  const last = lines[lines.length - 1]!;
  return (
    <div className={`rm-transcript${open ? " is-open" : ""}`} data-testid="room-transcript">
      <button type="button" className="rm-tline" aria-expanded={open} onClick={() => setOpen((o) => !o)} data-testid="room-transcript-toggle">
        <span className="rm-tdot" aria-hidden />
        <span className="rm-tlast"><b>{last.speaker}</b> {last.text}</span>
        <small>{open ? "Hide" : `Transcript · ${lines.length}`}</small>
      </button>
      {open && (
        <ol ref={end}>
          {lines.map((t) => <li key={t.id} className={t.final ? "" : "is-partial"}><b>{t.speaker}</b> {t.text}</li>)}
        </ol>
      )}
    </div>
  );
}

export function AskRippleBar({ room, state }: { room: RoomClient; state: RoomState }) {
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const st = state.agentStatus;
  const thinking = busy || st?.state === "thinking";
  useEffect(() => { if (state.askOpen) inputRef.current?.focus(); }, [state.askOpen]);
  const showStatus = st && (st.state === "thinking" || st.state === "capped" || st.state === "error");
  if (!state.askOpen && !showStatus && !err) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = prompt.trim();
    if (!text || thinking) return;
    setBusy(true);
    setErr("");
    const r = await room.ask(text);
    setBusy(false);
    if (r?.error) setErr(r.error);
    else setPrompt("");
  };

  return (
    <div className="rm-ask" data-testid="room-ask">
      {state.askOpen && (
        <form className="rm-ask-form" onSubmit={(e) => void submit(e)}>
          <span className="rm-badge">@ripple</span>
          <input ref={inputRef} value={prompt} maxLength={2000} disabled={thinking}
            placeholder="Ask the shared room agent (canvas ghost card only, never audio)…"
            aria-label="Ask @ripple" data-testid="room-ask-input"
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Escape") room.setAskOpen(false); }} />
          <button type="submit" className="rm-btn rm-primary" disabled={thinking || !prompt.trim()} data-testid="room-ask-send">
            {thinking ? "Thinking…" : "Ask"}
          </button>
        </form>
      )}
      {(showStatus || err) && (
        <p className={`rm-ask-status is-${err ? "error" : st?.state ?? "idle"}`} role="status" data-testid="room-agent-status">
          {err || (st?.state === "thinking" ? "Ripple is drafting a ghost card…" : st?.detail || "")}
        </p>
      )}
    </div>
  );
}

/** The room strip below a board's header: Ask @ripple, Ghost Tray, dropped cards, transcript. Renders nothing when empty. */
export function RoomStrip({ room, state, children }: { room: RoomClient; state: RoomState; children?: ReactNode }) {
  if (!state.enabled) return null;
  const hasAgentUi = state.askOpen || (state.agentStatus && state.agentStatus.state !== "idle");
  if (!hasAgentUi && !state.ghosts.length && !state.dropped.length && !state.transcripts.length && !children) return null;
  return (
    <section className="rm-strip rm-scope" aria-label="Room" data-testid="room-strip">
      <AskRippleBar room={room} state={state} />
      <TranscriptStrip state={state} />
      <GhostTray room={room} state={state} />
      {children}
    </section>
  );
}
