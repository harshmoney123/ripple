import { copyText } from "../app/copyInvite";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { HqSnapshot, StreamId, TranscriptMessage } from "./hqTypes";
import "./hq.css";

export type HqViewKind = "finish-line" | "pulse" | "streams" | "inbox" | "reader" | "shipyard" | "boards";

interface SelectedChat {
  harness: "t3" | "hermes";
  id: string;
  profile?: string;
  title: string;
  url?: string;
  stream: StreamId;
}

interface HqContextValue {
  snap: HqSnapshot | null;
  error: string | null;
  busy: boolean;
  stream: StreamId | "all";
  setStream: (s: StreamId | "all") => void;
  selectedChat: SelectedChat | null;
  transcript: { loading: boolean; error?: string; messages: TranscriptMessage[] };
  selectChat: (c: SelectedChat) => void;
  toast: { kind: "ok" | "err"; text: string } | null;
  clearToast: () => void;
  refresh: () => Promise<void>;
  runAction: (body: Record<string, unknown>) => Promise<boolean>;
  openBoard: (id: string) => void;
  gotoWorkspace?: (wsId: string) => void;
}

const HqCtx = createContext<HqContextValue | null>(null);

const STREAM_LABELS: Record<StreamId | "all", string> = {
  all: "All streams",
  elements: "Elements",
  ripple: "Ripple",
  z0live: "z0live & Atlases",
  limitless: "Limitless & Flow",
  director: "Director & Worlds",
  fleet: "Zer0 Fleet & OSS",
};

function fmtAge(min: number): string {
  if (!Number.isFinite(min) || min >= 99999) return "unknown";
  if (min < 1) return "just now";
  if (min < 60) return `${min}m`;
  const h = Math.round(min / 60);
  if (h < 48) return `${h}h`;
  return `${Math.round(h / 24)}d`;
}

export function boardHref(boardId: string): string {
  const u = new URL(location.href);
  u.searchParams.set("mode", "desk");
  u.searchParams.set("board", boardId);
  return u.toString();
}

export function HqProvider({ active, gotoWorkspace, children }: { active: boolean; gotoWorkspace?: (wsId: string) => void; children: ReactNode }) {
  const [snap, setSnap] = useState<HqSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [stream, setStream] = useState<StreamId | "all">("all");
  const [selectedChat, setSelectedChat] = useState<SelectedChat | null>(null);
  const [transcript, setTranscript] = useState<{ loading: boolean; error?: string; messages: TranscriptMessage[] }>({ loading: false, messages: [] });
  const [toast, setToast] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const refresh = useCallback(async () => {
    if (!active) return;
    try {
      const r = await fetch("/api/hq/snapshot");
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const data = (await r.json()) as HqSnapshot;
      setSnap(data);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load live HQ snapshot");
    }
  }, [active]);

  useEffect(() => {
    if (!active) return;
    void refresh();
    const id = window.setInterval(() => void refresh(), 15_000);
    return () => window.clearInterval(id);
  }, [active, refresh]);

  const selectChat = useCallback((c: SelectedChat) => {
    setSelectedChat(c);
    setTranscript({ loading: true, messages: [] });
    const q = new URLSearchParams({ harness: c.harness, id: c.id, ...(c.profile ? { profile: c.profile } : {}) });
    fetch(`/api/hq/transcript?${q.toString()}`)
      .then(async (r) => {
        const body = (await r.json()) as { messages?: TranscriptMessage[]; error?: string };
        if (!r.ok) throw new Error(body.error ?? `HTTP ${r.status}`);
        setTranscript({ loading: false, messages: body.messages ?? [] });
      })
      .catch((e) => setTranscript({ loading: false, error: e instanceof Error ? e.message : "Failed", messages: [] }));
  }, []);

  const runAction = useCallback(
    async (body: Record<string, unknown>): Promise<boolean> => {
      setBusy(true);
      try {
        const r = await fetch("/api/hq/action", {
          method: "POST",
          headers: { "content-type": "application/json", "x-ripple": "1" },
          body: JSON.stringify(body),
        });
        const j = (await r.json().catch(() => ({}))) as { ok?: boolean; message?: string; error?: string };
        if (!r.ok || !j.ok) {
          setToast({ kind: "err", text: j.error ?? `Action failed (${r.status})` });
          return false;
        }
        setToast({ kind: "ok", text: j.message ?? "Done" });
        void refresh();
        return true;
      } catch (e) {
        setToast({ kind: "err", text: e instanceof Error ? e.message : "Network error" });
        return false;
      } finally {
        setBusy(false);
      }
    },
    [refresh],
  );

  const openBoard = useCallback((id: string) => {
    location.href = boardHref(id);
  }, []);

  const value = useMemo<HqContextValue>(
    () => ({
      snap,
      error,
      busy,
      stream,
      setStream,
      selectedChat,
      transcript,
      selectChat,
      toast,
      clearToast: () => setToast(null),
      refresh,
      runAction,
      openBoard,
      gotoWorkspace,
    }),
    [snap, error, busy, stream, selectedChat, transcript, selectChat, toast, refresh, runAction, openBoard, gotoWorkspace],
  );

  return <HqCtx.Provider value={value}>{children}</HqCtx.Provider>;
}

function useHq(): HqContextValue {
  const c = useContext(HqCtx);
  if (!c) throw new Error("HqView used outside HqProvider");
  return c;
}

function StreamBar() {
  const { stream, setStream, snap } = useHq();
  const keys: (StreamId | "all")[] = ["all", "elements", "ripple", "z0live", "limitless", "director", "fleet"];
  return (
    <div className="hq-row" role="group" aria-label="Filter product stream">
      {keys.map((k) => {
        const s = snap?.streams.find((x) => x.id === k);
        const badge = s && s.running > 0 ? ` · ${s.running}` : "";
        return (
          <button key={k} type="button" className={`hq-chip${stream === k ? " is-on" : ""}`} onClick={() => setStream(k)}>
            {STREAM_LABELS[k]}{badge}
          </button>
        );
      })}
    </div>
  );
}

function ToastBar() {
  const { toast, clearToast } = useHq();
  if (!toast) return null;
  return (
    <div className={`hq-toast${toast.kind === "err" ? " is-err" : ""}`} role="status">
      <span>{toast.text}</span>
      <button type="button" className="hq-btn" onClick={clearToast}>Dismiss</button>
    </div>
  );
}

function QuickCapture({ defaultStream }: { defaultStream?: StreamId | "all" }) {
  const { runAction, busy } = useHq();
  const [line, setLine] = useState("");
  const [target, setTarget] = useState<"kanban" | "queue">("kanban");
  const [board, setBoard] = useState("default");
  const [assignee, setAssignee] = useState("tek");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!line.trim()) return;
    const ok = await runAction({
      kind: "capture",
      line: line.trim(),
      target,
      board,
      assignee,
      stream: defaultStream && defaultStream !== "all" ? defaultStream : undefined,
    });
    if (ok) setLine("");
  };

  return (
    <form className="hq-compose" onSubmit={submit}>
      <div className="hq-row">
        <input
          className="hq-input"
          placeholder="Capture a request, ship task, or unblock note…"
          value={line}
          onChange={(e) => setLine(e.target.value)}
          disabled={busy}
        />
        <button type="submit" className="hq-btn is-primary" disabled={busy || !line.trim()}>
          {target === "kanban" ? "Create Card" : "Queue Note"}
        </button>
      </div>
      <div className="hq-row">
        <select className="hq-select" aria-label="Target" value={target} onChange={(e) => setTarget(e.target.value as "kanban" | "queue")}>
          <option value="kanban">Hermes Kanban Card</option>
          <option value="queue">Ripple Agent Queue</option>
        </select>
        {target === "kanban" && (
          <>
            <select className="hq-select" aria-label="Board" value={board} onChange={(e) => setBoard(e.target.value)}>
              <option value="default">board: default</option>
              <option value="z0live">board: z0live</option>
              <option value="rsi">board: rsi</option>
              <option value="upstream">board: upstream</option>
              <option value="gev">board: gev</option>
            </select>
            <select className="hq-select" aria-label="Assignee" value={assignee} onChange={(e) => setAssignee(e.target.value)}>
              <option value="tek">@tek</option>
              <option value="poteto">@poteto</option>
              <option value="director">@director</option>
              <option value="matt">@matt</option>
              <option value="pc">@pc</option>
            </select>
          </>
        )}
      </div>
    </form>
  );
}

// ---------- 1. Finish Line (Master) ----------
function FinishLineView() {
  const { snap, error, busy, stream, runAction, selectChat, gotoWorkspace, refresh } = useHq();
  const [replyFor, setReplyFor] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");

  if (error) return <div className="hq-pane" data-chrome data-scroll><div className="hq-toast is-err">{error}</div></div>;
  if (!snap) return <div className="hq-pane" data-chrome data-scroll><div className="hq-empty">Loading live Studio state…</div></div>;

  const d = snap.decidedAction;
  const readyPrs = snap.prs.filter((p) => !p.isDraft && (stream === "all" || p.stream === stream)).slice(0, 6);
  const ownerBlocked = snap.kanban.blocked.filter((c) => c.ownerAction && (stream === "all" || c.stream === stream)).slice(0, 8);
  const waitingChats = snap.hermes.filter((h) => h.waitingOnKevin && (stream === "all" || h.stream === stream)).slice(0, 5);

  return (
    <div className="hq-pane" data-chrome data-scroll data-testid="hq-finish-line">
      <ToastBar />
      <section className="hq-hero">
        <div className="hq-between">
          <span className="hq-kicker">One Decided Next Move · {STREAM_LABELS[d.stream]}</span>
          <button type="button" className="hq-chip" onClick={() => void refresh()}>Refresh · {fmtAge(0)}</button>
        </div>
        <h2>{d.title}</h2>
        <p>{d.why}</p>
        <div className="hq-row">
          {d.kind === "pr" && d.url && (
            <a className="hq-btn is-primary" href={d.url} target="_blank" rel="noreferrer">{d.actionLabel} ↗</a>
          )}
          {d.kind === "kanban" && d.taskId && (
            <button type="button" className="hq-btn is-primary" disabled={busy}
              onClick={() => void runAction({ kind: "kanban_unblock", taskId: d.taskId, board: d.board ?? "default" })}>
              {d.actionLabel}
            </button>
          )}
          {d.kind === "chat" && d.sessionId && (
            <button type="button" className="hq-btn is-primary" onClick={() => {
              selectChat({ harness: "hermes", id: d.sessionId!, profile: d.profile, title: d.title, stream: d.stream });
              gotoWorkspace?.("ws-chats");
            }}>
              {d.actionLabel}
            </button>
          )}
          <a className="hq-btn" href={snap.t3BaseUrl} target="_blank" rel="noreferrer">Open T3 Code ↗</a>
        </div>
      </section>

      <div className="hq-kpis">
        <div className={`hq-kpi${snap.summary.runningThreads + snap.summary.runningWorkers > 0 ? " is-ok" : ""}`}>
          <strong>{snap.summary.runningThreads + snap.summary.runningWorkers}</strong>
          <span>Running now ({snap.summary.runningThreads} T3 · {snap.summary.runningWorkers} Hermes)</span>
        </div>
        <div className={`hq-kpi${snap.summary.readyPrs > 0 ? " is-hot" : ""}`}>
          <strong>{snap.prsFreshness === "unknown" ? "…" : snap.summary.readyPrs}</strong>
          <span>Ready PRs ({snap.summary.openPrs} open)</span>
        </div>
        <div className={`hq-kpi${snap.summary.ownerBlockedCards > 0 ? " is-warn" : ""}`}>
          <strong>{snap.summary.ownerBlockedCards}</strong>
          <span>Blocked on you ({snap.summary.blockedCards} total)</span>
        </div>
        <div className="hq-kpi">
          <strong>{snap.summary.waitingChats}</strong>
          <span>Chats waiting on reply</span>
        </div>
      </div>

      <QuickCapture defaultStream={stream} />
      <StreamBar />

      <section className="hq-sec">
        <div className="hq-sec-head">
          <h3>Ready PRs to Ship</h3>
          <span>{snap.prsFreshness === "unknown" ? "polling GitHub…" : `${readyPrs.length} shown`}</span>
        </div>
        {readyPrs.length === 0 ? (
          <div className="hq-empty">
            {snap.prsFreshness === "unknown" ? "Fetching open PRs from GitHub (refreshes automatically)…" : "No ready PRs in this stream."}
          </div>
        ) : (
          <div className="hq-list">
            {readyPrs.map((p) => (
              <div key={p.url} className="hq-item">
                <div className="hq-between">
                  <span className="hq-tag is-gold">{p.repo}#{p.number}</span>
                  <span className="hq-mono">{STREAM_LABELS[p.stream]} · {fmtAge(p.ageMin)}</span>
                </div>
                <div className="hq-item-title">{p.title}</div>
                <div className="hq-row">
                  <a className="hq-btn is-primary" href={p.url} target="_blank" rel="noreferrer">Review &amp; Merge ↗</a>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="hq-sec">
        <div className="hq-sec-head">
          <h3>Blocked Cards Needing Your OK</h3>
          <span>{ownerBlocked.length} shown</span>
        </div>
        {ownerBlocked.length === 0 ? (
          <div className="hq-empty">No owner-blocked cards in this stream.</div>
        ) : (
          <div className="hq-list">
            {ownerBlocked.map((c) => (
              <div key={`${c.board}:${c.id}`} className="hq-item">
                <div className="hq-between">
                  <div className="hq-row">
                    <span className="hq-tag is-warn">{c.id}</span>
                    <span className="hq-tag">@{c.assignee}</span>
                    <span className="hq-tag">{c.board}</span>
                    {c.priority > 0 && <span className="hq-tag is-gold">P{c.priority}</span>}
                  </div>
                  <span className="hq-mono">{fmtAge(c.ageMin)}</span>
                </div>
                <div className="hq-item-title">{c.title}</div>
                {c.reason && <div className="hq-item-sub">{c.reason}</div>}
                <div className="hq-row">
                  <button type="button" className="hq-btn is-primary" disabled={busy}
                    onClick={() => void runAction({ kind: "kanban_unblock", taskId: c.id, board: c.board })}>
                    Approve &amp; Unblock
                  </button>
                  <button type="button" className="hq-btn" onClick={() => setReplyFor(replyFor === c.id ? null : c.id)}>
                    Comment
                  </button>
                </div>
                {replyFor === c.id && (
                  <div className="hq-row">
                    <input className="hq-input" placeholder={`Reply on ${c.id}…`} value={replyText} onChange={(e) => setReplyText(e.target.value)} />
                    <button type="button" className="hq-btn is-primary" disabled={busy || !replyText.trim()}
                      onClick={async () => {
                        const ok = await runAction({ kind: "kanban_comment", taskId: c.id, board: c.board, text: replyText.trim() });
                        if (ok) { setReplyText(""); setReplyFor(null); }
                      }}>
                      Post
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {waitingChats.length > 0 && (
        <section className="hq-sec">
          <div className="hq-sec-head">
            <h3>Resurfaced Chats Waiting on You</h3>
            <span>{waitingChats.length}</span>
          </div>
          <div className="hq-list">
            {waitingChats.map((h) => (
              <div key={`${h.profile}:${h.id}`} className="hq-item">
                <div className="hq-between">
                  <span className="hq-tag is-gold">@{h.profile} · {h.messageCount} msgs</span>
                  <span className="hq-mono">{fmtAge(h.ageMin)}</span>
                </div>
                <div className="hq-item-title">{h.title}</div>
                <div className="hq-item-sub">{h.lastReply}</div>
                <div className="hq-row">
                  <button type="button" className="hq-btn" onClick={() => {
                    selectChat({ harness: "hermes", id: h.id, profile: h.profile, title: h.title, stream: h.stream });
                    gotoWorkspace?.("ws-chats");
                  }}>
                    Read Transcript
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

// ---------- 2. Live Pulse (Stack) ----------
function PulseView() {
  const { snap, selectChat, gotoWorkspace } = useHq();
  if (!snap) return <div className="hq-pane" data-chrome data-scroll><div className="hq-empty">Connecting to live pulse…</div></div>;

  const runningT3 = snap.threads.filter((t) => t.status === "running");
  const liveHermes = snap.hermes.filter((h) => h.live);

  return (
    <div className="hq-pane" data-chrome data-scroll data-testid="hq-pulse">
      <section className="hq-sec">
        <div className="hq-sec-head">
          <h3>Running T3 Code Threads</h3>
          <span>{runningT3.length} active</span>
        </div>
        {runningT3.length === 0 ? (
          <div className="hq-empty">No T3 Code threads currently running.</div>
        ) : (
          <div className="hq-list">
            {runningT3.map((t) => (
              <div key={t.id} className="hq-item">
                <div className="hq-between">
                  <span className="hq-tag is-live"><i className="hq-dot" />running · {t.model}</span>
                  <span className="hq-mono">{STREAM_LABELS[t.stream]}</span>
                </div>
                <div className="hq-item-title">{t.title}</div>
                {t.lastPreview && <div className="hq-item-sub">{t.lastPreview}</div>}
                <div className="hq-row">
                  <a className="hq-btn is-primary" href={t.url} target="_blank" rel="noreferrer">Open in T3 ↗</a>
                  <button type="button" className="hq-btn" onClick={() => {
                    selectChat({ harness: "t3", id: t.id, title: t.title, url: t.url, stream: t.stream });
                    gotoWorkspace?.("ws-chats");
                  }}>Inspect</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="hq-sec">
        <div className="hq-sec-head">
          <h3>Running Hermes Workers &amp; Live Sessions</h3>
          <span>{snap.kanban.running.length} cards · {liveHermes.length} sessions</span>
        </div>
        {snap.kanban.running.length === 0 && liveHermes.length === 0 ? (
          <div className="hq-empty">No Hermes workers running right now.</div>
        ) : (
          <div className="hq-list">
            {snap.kanban.running.map((c) => (
              <div key={`${c.board}:${c.id}`} className="hq-item">
                <div className="hq-between">
                  <span className="hq-tag is-live"><i className="hq-dot" />@{c.assignee} · {c.id}</span>
                  <span className="hq-mono">{c.board} · {fmtAge(c.ageMin)}</span>
                </div>
                <div className="hq-item-title">{c.title}</div>
              </div>
            ))}
            {liveHermes.map((h) => (
              <div key={`${h.profile}:${h.id}`} className="hq-item">
                <div className="hq-between">
                  <span className="hq-tag is-live"><i className="hq-dot" />@{h.profile} · {h.messageCount} msgs</span>
                  <span className="hq-mono">{fmtAge(h.ageMin)}</span>
                </div>
                <div className="hq-item-title">{h.title}</div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="hq-sec">
        <div className="hq-sec-head">
          <h3>Studio Services &amp; Apps</h3>
          <span>{snap.summary.servicesUp}/{snap.summary.servicesTotal} up</span>
        </div>
        <div className="hq-svcs">
          {snap.services.map((s) => {
            const dot = s.status === "up" ? "hq-dot" : s.status === "down" ? "hq-dot is-down" : "hq-dot is-unk";
            const inner = (
              <>
                <i className={dot} />
                <div>
                  <strong>{s.name}</strong>
                  <small>{s.detail}</small>
                </div>
              </>
            );
            return s.url ? (
              <a key={s.id} className="hq-svc" href={s.url} target="_blank" rel="noreferrer">{inner}</a>
            ) : (
              <div key={s.id} className="hq-svc">{inner}</div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

// ---------- 3. Product Streams Matrix ----------
function StreamsView() {
  const { snap, stream, setStream, openBoard, gotoWorkspace } = useHq();
  if (!snap) return <div className="hq-pane" data-chrome data-scroll><div className="hq-empty">Loading product streams…</div></div>;

  return (
    <div className="hq-pane" data-chrome data-scroll data-testid="hq-streams">
      <div className="hq-between">
        <span className="hq-kicker">6 Product Streams · Click any stream to cross-filter your desk</span>
        {stream !== "all" && <button type="button" className="hq-chip is-on" onClick={() => setStream("all")}>Clear filter ({STREAM_LABELS[stream]}) ×</button>}
      </div>
      <div className="hq-grid-3">
        {snap.streams.map((s) => (
          <article key={s.id} className={`hq-stream-card${stream === s.id ? " is-active" : ""}`}>
            <div className="hq-between">
              <h4>{s.name}</h4>
              {s.running > 0 ? (
                <span className="hq-tag is-live"><i className="hq-dot" />{s.running} live</span>
              ) : s.waiting > 0 ? (
                <span className="hq-tag is-warn">{s.waiting} waiting</span>
              ) : (
                <span className="hq-tag">idle</span>
              )}
            </div>
            <div className="hq-item-sub">{s.tagline}</div>
            <div className="hq-stream-stats">
              <div><b>{s.threads}</b><small>T3 Chats</small></div>
              <div><b>{s.readyPrs}/{s.openPrs}</b><small>Ready PRs</small></div>
              <div><b>{s.ready}</b><small>Ready</small></div>
              <div><b>{s.blocked}</b><small>Blocked</small></div>
            </div>
            <div className="hq-item-sub"><strong>Latest:</strong> {s.topItem}</div>
            <div className="hq-row">
              <button type="button" className="hq-btn is-primary" onClick={() => { setStream(s.id); gotoWorkspace?.("ws-chats"); }}>
                Inspect Stream
              </button>
              {s.boards.map((b) => (
                <button key={b.id} type="button" className="hq-chip" onClick={() => openBoard(b.id)}>
                  Board: {b.id} ↗
                </button>
              ))}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

// ---------- 4. Unified Inbox (T3 Code + Hermes) ----------
function InboxView() {
  const { snap, stream, selectedChat, selectChat } = useHq();
  const [harness, setHarness] = useState<"all" | "t3" | "hermes">("all");
  const [onlyWaiting, setOnlyWaiting] = useState(false);
  const [query, setQuery] = useState("");

  if (!snap) return <div className="hq-pane" data-chrome data-scroll><div className="hq-empty">Loading chats…</div></div>;

  const q = query.trim().toLowerCase();
  type Row = {
    key: string;
    harness: "t3" | "hermes";
    id: string;
    profile?: string;
    title: string;
    preview: string;
    live: boolean;
    waiting: boolean;
    settled: boolean;
    badge: string;
    ageMin: number;
    stream: StreamId;
    url?: string;
  };

  const rows: Row[] = [];
  if (harness === "all" || harness === "t3") {
    for (const t of snap.threads) {
      rows.push({
        key: `t3:${t.id}`,
        harness: "t3",
        id: t.id,
        title: t.title,
        preview: t.lastPreview,
        live: t.status === "running",
        waiting: !t.settled && t.status === "completed",
        settled: t.settled,
        badge: `T3 · ${t.status}${t.openPrCount ? ` · ${t.openPrCount} PR` : ""}`,
        ageMin: t.ageMin,
        stream: t.stream,
        url: t.url,
      });
    }
  }
  if (harness === "all" || harness === "hermes") {
    for (const h of snap.hermes) {
      rows.push({
        key: `hermes:${h.profile}:${h.id}`,
        harness: "hermes",
        id: h.id,
        profile: h.profile,
        title: h.title,
        preview: h.lastReply || h.lastAsk,
        live: h.live,
        waiting: h.waitingOnKevin,
        settled: false,
        badge: `Hermes · @${h.profile} · ${h.messageCount}m`,
        ageMin: h.ageMin,
        stream: h.stream,
      });
    }
  }

  const filtered = rows
    .filter((r) => (stream === "all" || r.stream === stream))
    .filter((r) => (!onlyWaiting || r.waiting || r.live))
    .filter((r) => (!q || `${r.title} ${r.preview} ${r.badge}`.toLowerCase().includes(q)))
    .sort((a, b) => Number(b.live) - Number(a.live) || a.ageMin - b.ageMin);

  return (
    <div className="hq-pane" data-chrome data-scroll data-testid="hq-inbox">
      <div className="hq-row">
        <input className="hq-input" placeholder="Search T3 threads & Hermes chats…" value={query} onChange={(e) => setQuery(e.target.value)} />
        <button type="button" className={`hq-chip${harness === "all" ? " is-on" : ""}`} onClick={() => setHarness("all")}>All</button>
        <button type="button" className={`hq-chip${harness === "t3" ? " is-on" : ""}`} onClick={() => setHarness("t3")}>T3 Code</button>
        <button type="button" className={`hq-chip${harness === "hermes" ? " is-on" : ""}`} onClick={() => setHarness("hermes")}>Hermes</button>
        <button type="button" className={`hq-chip${onlyWaiting ? " is-on" : ""}`} onClick={() => setOnlyWaiting((v) => !v)}>Live / Needs You</button>
      </div>
      <StreamBar />
      <div className="hq-list">
        {filtered.length === 0 ? (
          <div className="hq-empty">No matching threads or sessions.</div>
        ) : (
          filtered.slice(0, 45).map((r) => {
            const isSel = selectedChat?.id === r.id && selectedChat?.harness === r.harness;
            return (
              <div
                key={r.key}
                className={`hq-item${isSel ? " is-selected" : ""}`}
                onClick={() => selectChat({ harness: r.harness, id: r.id, profile: r.profile, title: r.title, url: r.url, stream: r.stream })}
              >
                <div className="hq-between">
                  <div className="hq-row">
                    <span className={`hq-tag${r.live ? " is-live" : r.waiting ? " is-gold" : ""}`}>
                      {r.live && <i className="hq-dot" />}{r.badge}
                    </span>
                    <span className="hq-tag">{STREAM_LABELS[r.stream]}</span>
                  </div>
                  <span className="hq-mono">{fmtAge(r.ageMin)}</span>
                </div>
                <div className="hq-item-title">{r.title}</div>
                {r.preview && <div className="hq-item-sub">{r.preview}</div>}
                <div className="hq-row">
                  {r.url && <a className="hq-btn" href={r.url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>Open in T3 ↗</a>}
                  <button type="button" className="hq-btn" onClick={(e) => {
                    e.stopPropagation();
                    selectChat({ harness: r.harness, id: r.id, profile: r.profile, title: r.title, url: r.url, stream: r.stream });
                  }}>Read</button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

// ---------- 5. Live Transcript Reader ----------
function ReaderView() {
  const { selectedChat, transcript, runAction, busy } = useHq();
  const [followUp, setFollowUp] = useState("");

  if (!selectedChat) {
    return (
      <div className="hq-pane" data-chrome data-scroll data-testid="hq-reader">
        <div className="hq-empty">Select any T3 Code thread or Hermes chat on the left to inspect its live transcript and send a follow-up.</div>
      </div>
    );
  }

  return (
    <div className="hq-pane" data-chrome data-scroll data-testid="hq-reader">
      <div className="hq-between">
        <div>
          <span className="hq-kicker">{selectedChat.harness === "t3" ? "T3 Code Thread" : `Hermes · @${selectedChat.profile}`} · {STREAM_LABELS[selectedChat.stream]}</span>
          <div className="hq-item-title">{selectedChat.title}</div>
        </div>
        {selectedChat.url && <a className="hq-btn is-primary" href={selectedChat.url} target="_blank" rel="noreferrer">Open in T3 ↗</a>}
      </div>

      {transcript.loading && <div className="hq-empty">Reading live messages…</div>}
      {transcript.error && <div className="hq-toast is-err">{transcript.error}</div>}
      {!transcript.loading && !transcript.error && transcript.messages.length === 0 && (
        <div className="hq-empty">No text turns stored for this session yet.</div>
      )}

      <div className="hq-msgs">
        {transcript.messages.map((m, i) => (
          <div key={i} className={`hq-msg${m.role === "user" ? " is-user" : ""}`}>
            <div className="hq-between">
              <span className="hq-tag">{m.role === "user" ? "Kevin" : "Agent"}</span>
              <span className="hq-mono">{m.timestamp ? m.timestamp.slice(11, 19) : ""}</span>
            </div>
            <pre>{m.text}</pre>
          </div>
        ))}
      </div>

      <form
        className="hq-compose"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!followUp.trim()) return;
          const ok = await runAction({
            kind: "capture",
            target: "kanban",
            board: "default",
            assignee: selectedChat.profile ?? "tek",
            stream: selectedChat.stream,
            line: `Follow-up on "${selectedChat.title}": ${followUp.trim()}`,
          });
          if (ok) setFollowUp("");
        }}
      >
        <div className="hq-row">
          <input className="hq-input" placeholder="Spawn a follow-up Kanban card for this thread…" value={followUp} onChange={(e) => setFollowUp(e.target.value)} />
          <button type="submit" className="hq-btn is-primary" disabled={busy || !followUp.trim()}>Dispatch</button>
        </div>
      </form>
    </div>
  );
}

// ---------- 6. PR Shipyard ----------
function ShipyardView() {
  const { snap, stream, runAction, busy } = useHq();
  const [draftMode, setDraftMode] = useState<"all" | "ready" | "draft">("all");
  const [copied, setCopied] = useState<string | null>(null);

  if (!snap) return <div className="hq-pane" data-chrome data-scroll><div className="hq-empty">Loading PR shipyard…</div></div>;

  const list = snap.prs
    .filter((p) => (stream === "all" || p.stream === stream))
    .filter((p) => (draftMode === "all" ? true : draftMode === "ready" ? !p.isDraft : p.isDraft));

  return (
    <div className="hq-pane" data-chrome data-scroll data-testid="hq-shipyard">
      <div className="hq-between">
        <div className="hq-row">
          <button type="button" className={`hq-chip${draftMode === "all" ? " is-on" : ""}`} onClick={() => setDraftMode("all")}>All ({snap.prs.length})</button>
          <button type="button" className={`hq-chip${draftMode === "ready" ? " is-on" : ""}`} onClick={() => setDraftMode("ready")}>Ready ({snap.summary.readyPrs})</button>
          <button type="button" className={`hq-chip${draftMode === "draft" ? " is-on" : ""}`} onClick={() => setDraftMode("draft")}>Drafts ({snap.prs.length - snap.summary.readyPrs})</button>
        </div>
        <button type="button" className="hq-btn" disabled={busy} onClick={() => void runAction({ kind: "refresh_prs" })}>
          Refresh PRs ({snap.prsFreshness})
        </button>
      </div>
      <StreamBar />
      {list.length === 0 ? (
        <div className="hq-empty">{snap.prsFreshness === "unknown" ? "Polling GitHub PRs in background…" : "No PRs match this filter."}</div>
      ) : (
        <div className="hq-list">
          {list.map((p) => {
            const cmd = `gh pr merge ${p.number} -R ${p.repo} --squash`;
            return (
              <div key={p.url} className="hq-item">
                <div className="hq-between">
                  <div className="hq-row">
                    <span className={`hq-tag${p.isDraft ? "" : " is-gold"}`}>{p.isDraft ? "DRAFT" : "READY"} · {p.repo}#{p.number}</span>
                    <span className="hq-tag">{STREAM_LABELS[p.stream]}</span>
                  </div>
                  <span className="hq-mono">{fmtAge(p.ageMin)}</span>
                </div>
                <div className="hq-item-title">{p.title}</div>
                <div className="hq-row">
                  <a className="hq-btn is-primary" href={p.url} target="_blank" rel="noreferrer">Open PR ↗</a>
                  <button
                    type="button"
                    className="hq-btn"
                    onClick={async () => {
                      if (!(await copyText(cmd, "Copy this merge command:"))) return;
                      setCopied(p.url);
                      setTimeout(() => setCopied(null), 1800);
                    }}
                  >
                    {copied === p.url ? "Copied merge cmd ✓" : "Copy merge cmd"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ---------- 7. Spatial Boards & Live Apps Portal ----------
function BoardsPortalView() {
  const { snap, openBoard } = useHq();
  if (!snap) return <div className="hq-pane" data-chrome data-scroll><div className="hq-empty">Loading spatial boards…</div></div>;

  return (
    <div className="hq-pane" data-chrome data-scroll data-testid="hq-boards">
      <section className="hq-sec">
        <div className="hq-sec-head">
          <h3>Saved Spatial Boards on This Server</h3>
          <span>{snap.boards.length} boards</span>
        </div>
        <div className="hq-grid-3">
          {snap.boards.map((b) => (
            <div key={b.id} className="hq-stream-card">
              <div className="hq-between">
                <span className="hq-tag is-gold">{b.id}</span>
                <span className="hq-mono">{STREAM_LABELS[b.stream]}</span>
              </div>
              <h4>{b.name}</h4>
              <div className="hq-item-sub">{b.workspaces} workspaces · {b.windows} windows</div>
              <div className="hq-row">
                <button type="button" className="hq-btn is-primary" onClick={() => openBoard(b.id)}>Open Board →</button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="hq-sec">
        <div className="hq-sec-head">
          <h3>Recent Captures &amp; Queue</h3>
          <span>{snap.recentCaptures.length}</span>
        </div>
        {snap.recentCaptures.length === 0 ? (
          <div className="hq-empty">No recent Ripple HQ captures yet.</div>
        ) : (
          <div className="hq-list">
            {snap.recentCaptures.map((c, i) => (
              <div key={i} className="hq-item">
                <div className="hq-between">
                  <span className="hq-tag">{c.target}{c.result ? ` · ${c.result}` : ""}</span>
                  <span className="hq-mono">{c.queuedAt ? c.queuedAt.slice(0, 16).replace("T", " ") : ""}</span>
                </div>
                <div className="hq-item-title">{c.line}</div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export function HqWindowBody({ view }: { view: HqViewKind }) {
  switch (view) {
    case "finish-line":
      return <FinishLineView />;
    case "pulse":
      return <PulseView />;
    case "streams":
      return <StreamsView />;
    case "inbox":
      return <InboxView />;
    case "reader":
      return <ReaderView />;
    case "shipyard":
      return <ShipyardView />;
    case "boards":
      return <BoardsPortalView />;
  }
}
