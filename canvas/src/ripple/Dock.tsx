/**
 * Ripple at its smallest size: the docked intent surface Dash mounts, plus a
 * live view of the room it belongs to.
 *
 * Strip (DOM port of the IntentSurface, incomplete/cursor/intent-surface-e30f
 * src/Ripple.tsx @ 4579bd9): unresolved-intent chips · the intent node (tap:
 * unit → pattern → node) · declare field · expand. Below it: Finish Line, phase
 * chip, the last 3 cards, agent halos with `checks p/t`, and pending run
 * requests the owner can gate from here.
 *
 * Everything the dock does is a Ripple event (`declare`, `gate`), applied to the
 * same room the canvas shows. Pinch (two fingers closing, or ctrl+wheel out) or
 * the ⤢ button expands to the canvas.
 */
import { appLine, useAppCards } from "../apps";
import { useEffect, useMemo, useRef, useState } from "react";
import { checksLabel, receiptLine, type Card, type Presence } from "@kvnloo/ripple-sync/model";
import { roomWarning } from "../app/roomWarning";
import type { RoomStatus } from "@kvnloo/ripple-sync/transport";
import { useCardsVersion, useMeta } from "../app/ctx";
import { useUi } from "../app/ui";
import { canvasCards } from "../canvas/nodes";
import type { RoomBoot } from "./boot";
import { FINISH_LINE_CAPTURE } from "./events";
import { depthLabel, nextDepth, pinchedOut, ZOOM_NODE, ZOOM_PATTERN, type NodeDepth } from "./zoom";

export type DockProps = {
  boot: RoomBoot;
  /** card shown first (the one "zoom into card" landed on) */
  focusId?: string | null;
  onExpand: () => void;
  onDeclare: (captureId: string, text: string) => void;
  onGate: (cardId: string, pick: string) => void;
  status?: string | null;
};

/** What the dock lists: the newest cards the canvas shows (focus first), at most 3. */
export function dockCards(cards: ReadonlyMap<string, Card>, phase: Parameters<typeof canvasCards>[1], focusId?: string | null): Card[] {
  const list = canvasCards(cards, phase).filter((c) => c.type !== "stroke" && c.state !== "folded" && !c.data.patchOf);
  list.sort((a, b) => b.createdAt - a.createdAt || (a.id < b.id ? 1 : -1));
  const focus = focusId ? list.find((c) => c.id === focusId) : undefined;
  return (focus ? [focus, ...list.filter((c) => c !== focus)] : list).slice(0, 3);
}

function cardLine(c: Card): string {
  return receiptLine(c).replace(/^[a-z_]+ · /, "");
}

export function Dock({ boot, focusId, onExpand, onDeclare, onGate, status }: DockProps) {
  const { room, transport } = boot;
  const meta = useMeta(room);
  const ver = useCardsVersion(room);
  const [presences, setPresences] = useState<Presence[]>([]);
  useEffect(() => transport.onPresence(setPresences), [transport]);
  const [roomStatus, setRoomStatus] = useState<RoomStatus | null>(null);
  useEffect(() => transport.onStatus?.(setRoomStatus), [transport]);
  const runs = useUi((s) => s.runRequests);
  const outcomes = useUi((s) => s.runOutcomes);
  const phase = meta.phase ?? "diverge";
  const cards = useMemo(() => dockCards(room.cards(), phase, focusId), [room, ver, phase, focusId]);
  const appCards = useAppCards(boot.apps?.room);
  const agents = presences.filter((p) => p.kind === "agent");
  const fl = meta.finishLine;

  // IntentSurface: unresolved intent is what the room still lacks
  const chips: { id: string; text: string; target: "question" | "doneWhen" }[] = [];
  if (!fl?.question) chips.push({ id: "fl", text: "finish line?", target: "question" });
  else if (!fl.doneWhen) chips.push({ id: "dw", text: "done when?", target: "doneWhen" });
  const [target, setTarget] = useState<"question" | "doneWhen" | "decision">(!fl?.question ? "question" : "decision");
  // the Finish Line can arrive after mount (a dock joining a room syncs it from the host): then the
  // default "question" target must not stay, or the next declaration would overwrite that Finish Line
  useEffect(() => { setTarget((t) => (!fl?.question ? "question" : t === "question" ? "decision" : t)); }, [fl?.question]);
  const [depth, setDepth] = useState<NodeDepth>(ZOOM_NODE);
  const [draft, setDraft] = useState("");
  const input = useRef<HTMLInputElement>(null);

  const declare = () => {
    const text = draft.trim();
    if (!text) return;
    if (target === "question") onDeclare(FINISH_LINE_CAPTURE, text);
    else if (target === "doneWhen") onDeclare(FINISH_LINE_CAPTURE, `${fl?.question ?? ""} done when ${text}`);
    else onDeclare(cards[0]?.id ?? "room", text);
    setDraft("");
    setTarget("decision");
  };

  // pinch: two pointers closing = zoom out = expand; ctrl+wheel (trackpad pinch) likewise
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const pinchStart = useRef(0);
  const dist = () => {
    const [a, b] = [...touches.current.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  const placeholder = target === "question" ? "What is the one question? (Finish Line)"
    : target === "doneWhen" ? "Done when… (observable)" : "Declare intent (logs a decision)";
  const preview = fl?.question ? fl.question : "Declare intent";
  const ro = roomStatus?.readOnly;

  return (
    <section className="ripple-dock-body" data-testid="ripple-dock" aria-label="Ripple"
      onPointerDown={(e) => {
        if (e.pointerType !== "touch") return;
        touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (touches.current.size === 2) pinchStart.current = dist();
      }}
      onPointerMove={(e) => {
        if (!touches.current.has(e.pointerId)) return;
        touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (touches.current.size === 2 && pinchedOut(pinchStart.current, dist())) { touches.current.clear(); pinchStart.current = 0; onExpand(); }
      }}
      onPointerUp={(e) => { touches.current.delete(e.pointerId); }}
      onPointerCancel={(e) => { touches.current.delete(e.pointerId); }}
      onWheel={(e) => { if (e.ctrlKey && e.deltaY > 0) onExpand(); }}>
      <div className="ripple-strip">
        <button className="ripple-node" data-testid="ripple-node" data-depth={depthLabel(depth)}
          aria-label={`Intent node ${depthLabel(depth)}`} onClick={() => setDepth(nextDepth)}>
          {depth === ZOOM_PATTERN
            ? <span className="pattern">{[0, 1, 2].map((i) => <span key={i} className="dot" />)}</span>
            : <span className={`unit ${depth === ZOOM_NODE ? "node" : ""}`} />}
        </button>
        <div className="ripple-declare">
          {chips.length > 0 && (
            <div className="ripple-chips" aria-label="Unresolved intent">
              {chips.map((c) => (
                <button key={c.id} className={`ripple-chip ${target === c.target ? "on" : ""}`} data-testid={`chip-${c.id}`}
                  onClick={() => { setTarget(c.target); input.current?.focus(); }}>{c.text}</button>
              ))}
            </div>
          )}
          <input ref={input} data-testid="ripple-declare" aria-label="Declare intent" placeholder={placeholder} value={draft}
            disabled={!!ro} onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") declare(); }} />
          <div className="ripple-preview" title={preview}>{preview}</div>
        </div>
        <button className="ripple-expand" data-testid="ripple-expand" aria-label="Open the canvas" title="Open the canvas (pinch out)" onClick={onExpand}>⤢</button>
      </div>
      <div className="ripple-live">
        <div className="ripple-fl" data-testid="dock-finish-line">
          <span className="fl-label">Finish line</span>
          <b>{fl?.question || "—"}</b>
          {fl?.doneWhen ? <span className="dw"> · done when {fl.doneWhen}</span> : null}
        </div>
        <div className="ripple-row">
          <span className="chip on ripple-phase" data-testid="dock-phase">{phase}</span>
          {ro && <span className="ripple-ro" role="status" data-testid="dock-readonly">{roomWarning(roomStatus)}</span>}
          {status && <span className="ripple-status" data-testid="dock-status">{status}</span>}
          <span className="ripple-halos">
            {agents.map((a) => (
              <span key={a.peerId} className={`ripple-halo ${a.headsDown ? "heads-down" : a.status?.text ? "working" : "idle"}`} data-testid="dock-halo" data-peer={a.peerId}>
                <span className="avatar">◆</span>
                <span className="pname">{a.name}</span>
                {a.status?.text ? <span className="pstatus"> {a.status.text}</span> : null}
                {a.status?.checks ? <span className="checks" data-testid="dock-checks"> {checksLabel(a.status.checks)}</span> : null}
              </span>
            ))}
          </span>
        </div>
        <ol className="ripple-cards" aria-label="Latest cards">
          {cards.map((c) => (
            <li key={c.id} data-testid="dock-card" data-card-id={c.id} data-card-type={c.type} className={c.id === focusId ? "focus" : undefined}>
              <span className="type">{c.type}</span> <span className="line">{cardLine(c)}</span>
              {c.checks ? <span className="checks"> · {checksLabel(c.checks)}</span> : null}
            </li>
          ))}
          {appCards.map((c) => (
            <li key={c.id} data-testid="dock-card" data-card-id={c.id} data-card-type="app" className="app">
              <span className="type">app</span> <span className="line" data-testid="dock-app-line">{appLine(c)}</span>
            </li>
          ))}
          {cards.length + appCards.length === 0 && <li className="empty">No cards yet</li>}
        </ol>
        {runs.map((r) => (
          <div key={r.id} className="ripple-run" data-testid="dock-run" data-run-id={r.id}>
            <span>Run: {r.summary} (~{r.estSec}s)</span>
            <button data-testid="dock-run-approve" onClick={() => onGate(r.id, "approve")}>Approve</button>
            <button data-testid="dock-run-decline" onClick={() => onGate(r.id, "decline")}>Not now</button>
          </div>
        ))}
        {outcomes.slice(-1).map((o) => (
          <div key={o.id} className="ripple-run-outcome" data-testid="dock-run-outcome">run {o.id}: {o.approved ? "approved" : "not approved"}</div>
        ))}
      </div>
    </section>
  );
}
