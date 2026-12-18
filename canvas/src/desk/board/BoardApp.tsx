import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { setToken, withT } from "@ripple/web/auth";
import { gateEvent, rippleSequencer } from "../../ripple/events";
import { connectStageVoice, type VoiceCommand } from "../voiceBridge";
import { useRoom } from "../multiplayer";
import { InviteSheet, PresenceBar, RemoteCursors, RoomStrip, useFollow } from "../RoomUI";
import { toBoard } from "./compat";
import { evidenceOf, type AtlasBlock, type Board, type TableBlock, type View } from "./contract";
import { Chip, Sheet, SortBtn, buzz, useNarrow, type Opt } from "./AtlasControls";
import { Banner, Bars, Chart, DataTable, Decisions, Kpis, Note } from "./blocks";
import { Graph } from "./GraphBlock";
import { AtlasPane } from "./atlas/AtlasPane";
import { ALL, lensInput, visible, visibleLinks, type Sel } from "./atlas/adapter";
import "../../../node_modules/atlas-engine/src/ui/fonts.css";
import "./board.css";

type Where = { layer?: string; focusedNodeId?: string | null; lens?: string; zoom?: number };
declare global { interface Window { __board?: { run(c: Partial<VoiceCommand> & { verb: string }): string; state(): unknown } } }

const countOf = (v: View): number => v.blocks.reduce((n, b) => n + (b.t === "table" ? b.rows.length : b.t === "atlas" ? b.items.length : b.t === "decisions" ? b.items.length : b.t === "kpis" ? b.items.length : b.t === "graph" ? b.nodes.length : b.t === "bars" ? b.items.length : b.t === "banner" ? 1 : b.t === "note" ? b.facts.length : b.series.reduce((m, s) => m + s.points.length, 0)), 0);
const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w.length > 2);

type Loaded = { board: Board | null; err: string | null; auth: boolean };
async function loadBoard(id: string): Promise<Loaded> {
  const r = await fetch(withT(`/api/boards/${encodeURIComponent(id)}`), { cache: "no-store" });
  const j = await r.json().catch(() => null);
  if (r.status === 401 || j?.error === "token") return { board: null, err: "token", auth: true };
  if (!r.ok) return { board: null, err: j?.error ?? `HTTP ${r.status}`, auth: false };
  const board = toBoard(j?.snapshot ?? j, id, typeof j?.name === "string" ? j.name : undefined);
  return board ? { board, err: null, auth: false } : { board: null, err: "This board holds data the viewer does not know how to draw.", auth: false };
}

/** Shown when the room wants a token: a masked field, one button, a crisp error if the token is refused. */
export function RoomAccess({ boardId, onUnlock, rejected, busy }: { boardId: string; onUnlock: (token: string) => void; rejected: boolean; busy: boolean }) {
  const [tok, setTok] = useState("");
  const submit = (e: React.FormEvent) => { e.preventDefault(); if (tok.trim()) onUnlock(tok.trim()); };
  return (
    <div className="bd bd-empty" data-testid="room-access">
      <form className="bd-access" onSubmit={submit} autoComplete="off">
        <small className="bd-kick">Room access</small>
        <h1>{boardId}</h1>
        <p>This board is private. Enter the room token to open it.</p>
        <label htmlFor="room-token">Room token</label>
        <input id="room-token" data-testid="room-token" type="password" autoComplete="off" autoCapitalize="off" spellCheck={false} value={tok} onChange={(e) => setTok(e.target.value)} aria-invalid={rejected} aria-describedby={rejected ? "room-token-err" : "room-token-note"} />
        {rejected && <p id="room-token-err" className="bd-access-err" role="alert" data-testid="room-error">That token was not accepted. Check it and try again.</p>}
        <button type="submit" data-testid="room-unlock" disabled={busy || !tok.trim()}>{busy ? "Checking…" : "Unlock board"}</button>
        <p id="room-token-note" className="bd-access-note">Invite links that end in <code>#t=&lt;token&gt;</code> sign in automatically.</p>
      </form>
    </div>
  );
}

export function BoardApp({ boardId, test = false }: { boardId: string; test?: boolean }) {
  const [board, setBoard] = useState<Board | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [auth, setAuth] = useState(false);
  const [tries, setTries] = useState(0); // bumped by Room Access to retry with the token it just stored
  const [checking, setChecking] = useState(false);
  const [viewId, setViewId] = useState<string | null>(() => { try { return new URLSearchParams(location.search).get("view"); } catch { return null; } });
  const [sorts, setSorts] = useState<Record<string, { col: string; dir: "asc" | "desc" }>>({});
  const [sel, setSel] = useState<string | null>(null);
  const [atlasSel, setAtlasSel] = useState<Sel>(ALL);
  const [ev, setEv] = useState(false);
  const [toast, setToast] = useState("");
  const [said, setSaid] = useState("");
  const [invite, setInvite] = useState(false);
  const [fetchedAt, setFetchedAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const [pending, setPending] = useState(false);
  const { room, state: rs } = useRoom(boardId);
  const seqAtTap = useRef(0);
  const wide = !useNarrow(960); // from 960px up the Evidence drawer sits beside the content; below it, a bottom sheet
  const tried = useRef(false); // true once a typed token has been sent, so a second 401 means "rejected"
  const unlock = (t: string) => { tried.current = true; setToken(t); setChecking(true); setTries((n) => n + 1); };

  useEffect(() => {
    let live = true;
    loadBoard(boardId).then((r) => { if (!live) return; if (r.board) { setBoard(r.board); setErr(null); setAuth(false); setFetchedAt(Date.now()); } else { setErr(r.err); setAuth(r.auth); } setPending(false); setChecking(false); }).catch((e) => { if (live) { setErr(String(e)); setChecking(false); } });
    return () => { live = false; };
  }, [boardId, rs.snapshotSeq, tries]); // snapshot_updated from the room reloads the board in place
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(t); }, []);
  useEffect(() => { if (pending && rs.snapshotSeq > seqAtTap.current) setPending(false); }, [pending, rs.snapshotSeq]);
  useEffect(() => { if (!pending) return; const t = window.setTimeout(() => setPending(false), 20000); return () => window.clearTimeout(t); }, [pending]);

  const view = board ? board.views.find((v) => v.id === viewId) ?? board.views[0]! : null;
  const atlas = view?.blocks.find((b): b is AtlasBlock => b.t === "atlas") ?? null;
  const tables = (view?.blocks.filter((b) => b.t === "table") ?? []) as TableBlock[];
  const sortOf = (t: TableBlock) => sorts[t.id] ?? t.sort ?? { col: t.columns[0]!.id, dir: "asc" as const };
  const tone = (m: string) => { setToast(m); window.setTimeout(() => setToast((t) => (t === m ? "" : t)), 3200); };

  const shown = useMemo(() => (atlas ? visible(atlas.items, atlasSel) : []), [atlas, atlasSel]);
  const links = useMemo(() => (atlas ? visibleLinks(atlas.links, shown) : []), [atlas, shown]);
  const groupNames = useMemo(() => Object.fromEntries((atlas?.groups ?? []).map((g) => [g.id, g.name])), [atlas]);
  const input = useMemo(() => lensInput(shown, groupNames, atlasSel.group !== "all"), [shown, groupNames, atlasSel.group]);
  useEffect(() => { if (sel && atlas && !shown.some((i) => i.id === sel)) setSel(null); }, [shown, sel, atlas]);

  const go = useCallback((id: string) => { setViewId(id); setEv(false); setSel(null); }, []);
  const reset = useCallback(() => { setAtlasSel(ALL); setSel(null); }, []);
  const state = useRef({ viewId: view?.id, sel, atlasSel, board }); state.current = { viewId: view?.id, sel, atlasSel, board };

  // Esc closes the evidence sheet (row sheets and menus own their own Esc)
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape" && ev) setEv(false); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [ev]);

  // ---- voice: a view named in the utterance, a node named in an atlas, or "reset"
  const run = useCallback((c: Partial<VoiceCommand> & { verb: string }): { ok: boolean; said: string } => {
    const b = state.current.board; if (!b) return { ok: false, said: "The board is still loading." };
    const text = [c.board, c.target, c.utterance].filter(Boolean).join(" ").toLowerCase();
    const ws = words(text);
    if (c.verb === "switch_board" && ws.includes(boardId.toLowerCase())) { setSaid("Already on this board."); return { ok: true, said: "Already on this board." }; }
    if (/\b(clear|reset|back|overview|show all)\b/.test(text)) { reset(); go(b.views[0]!.id); const s = "Back to the overview."; setSaid(s); return { ok: true, said: s }; }
    const v = b.views.find((x) => words(x.title).some((w) => ws.includes(w)) || ws.includes(x.id.toLowerCase()));
    if (v) { go(v.id); const s = `Showing ${v.title}.`; setSaid(s); return { ok: true, said: s }; }
    for (const x of b.views) for (const blk of x.blocks) if (blk.t === "atlas") {
      const it = blk.items.find((i) => i.name.length > 2 && text.includes(i.name.toLowerCase()) || ws.includes(i.id.toLowerCase()));
      if (it) { setAtlasSel(ALL); setViewId(x.id); setSel(it.id); const s = `Focused ${it.name}.`; setSaid(s); return { ok: true, said: s }; }
    }
    return { ok: false, said: `I couldn't find ${c.target ?? c.board ?? "that"} on this board.` };
  }, [boardId, go, reset]);
  useEffect(() => connectStageVoice((c) => run(c)), [run]);
  useEffect(() => { const on = (e: Event) => { const d = (e as CustomEvent).detail; if (d?.verb) run(d); }; window.addEventListener("ripple:voice-command", on); return () => window.removeEventListener("ripple:voice-command", on); }, [run]);
  useEffect(() => { window.__board = { run: (c) => run(c).said, state: () => ({ view: state.current.viewId, sel: state.current.sel, atlasSel: state.current.atlasSel }) }; return () => { delete window.__board; }; }, [run]);

  // ---- multiplayer: share where this human is looking; following mirrors it
  useEffect(() => { room.where({ layer: atlasSel.group, focusedNodeId: sel, lens: view?.id, zoom: sel ? 2 : 1 }); }, [room, atlasSel.group, sel, view?.id]);
  const follow = useCallback((w: Where) => {
    const b = state.current.board; if (!b) return;
    if (w.lens && b.views.some((v) => v.id === w.lens)) setViewId(w.lens);
    if (w.layer) setAtlasSel((s) => (s.group === w.layer ? s : { group: w.layer!, filter: "all" }));
    setSel(w.focusedNodeId ?? null);
  }, []);
  const [following, setFollowing] = useFollow(rs, follow);

  const seq = useMemo(() => rippleSequencer(boardId, `desk-${Math.random().toString(36).slice(2, 6)}`), [boardId]);
  const pick = async (id: string, kind: string) => {
    const r = await fetch(withT("/api/events"), { method: "POST", headers: { "content-type": "application/json", "x-ripple": "1" }, body: JSON.stringify(gateEvent(seq, id, kind)) }).then((x) => x.json()).catch(() => null);
    if (r && r.inserted) void room.pick(id, kind);
    tone(r && r.inserted ? `Recorded ${kind.replace(/_/g, " ")} for ${id.replace("dec:", "")}. Nothing ran; it waits for the owner.` : r?.errors?.length ? `Not recorded: ${r.errors[0]}` : "Could not record that pick.");
  };

  const refresh = async () => {
    buzz("press"); seqAtTap.current = rs.snapshotSeq; setPending(true);
    const r = await fetch(withT(`/api/boards/${encodeURIComponent(boardId)}/refresh`), { method: "POST", headers: { "x-ripple": "1" } }).catch(() => null);
    if (!r || !r.ok) { setPending(false); tone("Could not ask for a refresh."); }
  };

  if (auth && !board) return <RoomAccess boardId={boardId} onUnlock={unlock} rejected={tried.current && !checking} busy={checking} />;
  if (err && !board) return <div className="bd bd-empty" data-testid="board-error"><h1>{boardId}</h1><p>{err}</p></div>;
  if (!board || !view) return <div className="bd bd-empty"><h1>{boardId}</h1><p>Loading…</p></div>;

  const asOf = board.as_of ? Date.parse(board.as_of) : NaN;
  const age = Math.max(0, Math.round((now - (Number.isFinite(asOf) ? Math.min(asOf, now) : fetchedAt)) / 1000));
  const ageText = age < 90 ? `${age}s` : age < 5400 ? `${Math.round(age / 60)}m` : `${Math.round(age / 3600)}h`;
  const viewOpts: Opt[] = board.views.map((v) => ({ id: v.id, label: v.title, count: countOf(v) }));
  const filtered = atlasSel.group !== "all" || atlasSel.filter !== "all";
  const clusters = atlas ? [...new Set(atlas.items.map((i) => i.cluster).filter((c): c is string => !!c))].sort() : [];
  const layerOpts: Opt[] = atlas ? [{ id: "all", label: "All", count: atlas.items.length }, ...atlas.groups.map((g) => ({ id: g.id, label: g.name, count: atlas.items.filter((i) => i.group === g.id).length }))] : [];
  const filterOpts: Opt[] = atlas ? [{ id: "all", label: "Everything", count: atlas.items.length }, { id: "flagged", label: "Flagged only", count: atlas.items.filter((i) => i.tone === "bad").length }, ...clusters.map((c) => ({ id: c, label: c, count: atlas.items.filter((i) => i.cluster === c).length }))] : [];
  const t0 = tables[0];
  const sortOpts: Opt[] = t0 ? t0.columns.map((c) => ({ id: c.id, label: c.label })) : [];
  const evidence = evidenceOf(view);
  const full = !!atlas && view.blocks.length === 1;

  return (
    <div className="bd" data-testid="board" data-board={boardId} data-view={view.id} data-testmode={test ? "1" : undefined}>
      <header className="bd-top">
        <h1 className="bd-title" data-testid="board-title">{board.title}</h1>
        <button type="button" className={`bd-live${pending ? " pulse" : ""}`} data-testid="live-pill" onClick={() => void refresh()} aria-label={`Live, updated ${ageText} ago. Tap to refresh`}><i />LIVE · {ageText} ago</button>
        {rs.enabled && <PresenceBar room={room} state={rs} following={following} onFollow={setFollowing} onInvite={() => setInvite(true)} />}
        {said && <span className="bd-said" role="status" aria-live="polite">{said}</span>}
      </header>
      <RoomStrip room={room} state={rs} />

      <div className={`bd-body${wide && ev ? " drawer" : ""}`}>
      <main className={`bd-main${full ? " full" : ""}`}>
        {view.blocks.map((b, i) => {
          switch (b.t) {
            case "kpis": return <Kpis key={i} b={b} onGoto={go} />;
            case "table": return <DataTable key={b.id} b={b} sort={sortOf(b)} onSort={(col) => setSorts((s) => { const cur = sortOf(b); return { ...s, [b.id]: { col, dir: cur.col === col && cur.dir === "desc" ? "asc" : cur.col === col ? "desc" : b.columns.find((c) => c.id === col)?.num ? "desc" : "asc" } }; })} />;
            case "chart": return <Chart key={b.id} b={b} />;
            case "graph": return <Graph key={b.id} b={b} />;
            case "banner": return <Banner key={b.id} b={b} />;
            case "bars": return <Bars key={b.id} b={b} />;
            case "note": return <Note key={b.id} b={b} />;
            case "decisions": return <Decisions key={b.id} b={b} picks={rs.decisions} onPick={(id, k) => void pick(id, k)} />;
            case "atlas": return (
              <div key={b.id} className="bd-stage" data-testid="atlas-stage">
                <AtlasPane input={input} all={shown} links={links} groups={b.groups} title={board.title} selected={sel} onSelect={setSel} />
              </div>
            );
          }
        })}
      </main>
      {wide && ev && (
        <aside className="bd-drawer" role="complementary" aria-label="Evidence" data-testid="evidence">
          <header><div><small className="sk">{view.title}</small><h3>Evidence</h3></div><button type="button" className="bd-x" aria-label="Close" data-testid="evidence-close" onClick={() => setEv(false)}>×</button></header>
          <ul className="bd-ev">{evidence.map((r, i) => <li key={i} data-prov={r.prov}><span>{r.label}</span><b className="mono">{r.value}</b><small className="mono">{r.prov}{r.src ? ` · ${r.src}` : ""}</small></li>)}</ul>
        </aside>
      )}
      </div>

      <nav className="bd-rail" aria-label="Board controls">
        <SortBtn testid="view-btn" kicker="View" value={view.title} options={viewOpts} active={view.id} onPick={go} />
        {atlas && <>
          <SortBtn testid="layers-btn" kicker="Layers" value={layerOpts.find((o) => o.id === atlasSel.group)?.label ?? "All"} options={layerOpts} active={atlasSel.group} onPick={(g) => { setAtlasSel({ group: g, filter: "all" }); setSel(null); }} />
          {(clusters.length > 0 || atlas.items.some((i) => i.tone === "bad")) && <SortBtn testid="filter-btn" kicker="Filter" value={filterOpts.find((o) => o.id === atlasSel.filter)?.label ?? "Everything"} options={filterOpts} active={atlasSel.filter} onPick={(f) => setAtlasSel((s) => ({ ...s, filter: f }))} />}
          {filtered && <Chip accent testid="reset-chip" onClick={reset}>Reset</Chip>}
        </>}
        {t0 && sortOpts.length > 1 && <SortBtn testid="sort-btn" kicker="Sort" value={`${t0.columns.find((c) => c.id === sortOf(t0).col)?.label ?? ""} ${sortOf(t0).dir === "asc" ? "↑" : "↓"}`} options={sortOpts} active={sortOf(t0).col} onPick={(col) => setSorts((s) => { const cur = sortOf(t0); return { ...s, [t0.id]: { col, dir: cur.col === col ? (cur.dir === "asc" ? "desc" : "asc") : t0.columns.find((c) => c.id === col)?.num ? "desc" : "asc" } }; })} />}
        {evidence.length > 0 && <Chip testid="evidence-btn" onClick={() => setEv(true)}>Evidence</Chip>}
      </nav>

      <Sheet open={ev && !wide} title="Evidence" kicker={view.title} onClose={() => setEv(false)} testid="evidence">
        <ul className="bd-ev">{evidence.map((r, i) => <li key={i} data-prov={r.prov}><span>{r.label}</span><b className="mono">{r.value}</b><small className="mono">{r.prov}{r.src ? ` · ${r.src}` : ""}</small></li>)}</ul>
      </Sheet>
      {toast && <div className="bd-toast" role="status">{toast}</div>}
      {rs.enabled && <RemoteCursors room={room} state={rs} />}
      <InviteSheet room={room} open={invite} onClose={() => setInvite(false)} />
      {test && <i data-testid="board-ready" hidden />}
    </div>
  );
}
