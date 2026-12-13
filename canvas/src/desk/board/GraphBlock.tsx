import { useMemo, useState } from "react";
import type { GraphBlock, GraphEdge, GraphNode, GraphTone } from "./contract";
import { buzz } from "./AtlasControls";

/**
 * Layered node/edge graph: columns left to right, cubic connectors between nodes, focus pills that light a subgraph,
 * an inline inspector for the selected node and its connected path, ranking bars and a quarantined strip below.
 * Everything it shows (labels, statuses, columns, focus names) arrives in the payload.
 */

const COL_W = 196, GAP_X = 64, NODE_H = 70, GAP_Y = 14, HEAD_H = 46, PAD = 8;

export interface Reach { up: Set<string>; down: Set<string> }

/** Every ancestor and descendant of `seeds` (the seeds themselves included in both). Cycle safe. */
export function graphReach(edges: GraphEdge[], seeds: Iterable<string>): Reach {
  const fwd = new Map<string, string[]>(), back = new Map<string, string[]>();
  for (const e of edges) {
    (fwd.get(e.from) ?? fwd.set(e.from, []).get(e.from)!).push(e.to);
    (back.get(e.to) ?? back.set(e.to, []).get(e.to)!).push(e.from);
  }
  const walk = (adj: Map<string, string[]>) => {
    const seen = new Set<string>(seeds), q = [...seen];
    for (let i = 0; i < q.length; i++) for (const n of adj.get(q[i]!) ?? []) if (!seen.has(n)) { seen.add(n); q.push(n); }
    return seen;
  };
  return { up: walk(back), down: walk(fwd) };
}

/** The nodes a focus pill lights: its tagged nodes, the ends of its tagged edges, and everything upstream and downstream of those. */
export function focusSeeds(b: GraphBlock, focus: string): Set<string> {
  const s = new Set<string>();
  for (const n of b.nodes) if (n.focuses?.includes(focus)) s.add(n.id);
  for (const e of b.edges) if (e.focuses?.includes(focus)) { s.add(e.from); s.add(e.to); }
  return s;
}

export interface Lit { nodes: Set<string> | null; edges: (e: GraphEdge) => boolean }

/** What is lit for the current focus/selection; `nodes: null` means nothing is dimmed. Selection wins over focus. */
export function litFor(b: GraphBlock, focus: string | null, sel: string | null): Lit {
  if (sel) {
    const { up, down } = graphReach(b.edges, [sel]);
    return { nodes: new Set([...up, ...down]), edges: (e) => (up.has(e.from) && up.has(e.to)) || (down.has(e.from) && down.has(e.to)) };
  }
  if (focus) {
    const seeds = focusSeeds(b, focus), { up, down } = graphReach(b.edges, seeds);
    const all = new Set([...up, ...down]);
    return { nodes: all, edges: (e) => all.has(e.from) && all.has(e.to) && (e.focuses?.includes(focus) || up.has(e.to) || down.has(e.from)) };
  }
  return { nodes: null, edges: () => true };
}

interface Place { n: GraphNode; x: number; y: number }
export function layoutGraph(b: GraphBlock) {
  const cols = b.columns.length ? b.columns : [{ id: "_", title: "" }];
  const idx = new Map(cols.map((c, i) => [c.id, i]));
  const rows = cols.map(() => 0);
  const places = new Map<string, Place>();
  for (const n of b.nodes) {
    const ci = idx.get(n.col) ?? 0;
    places.set(n.id, { n, x: PAD + ci * (COL_W + GAP_X), y: HEAD_H + PAD + rows[ci]! * (NODE_H + GAP_Y) });
    rows[ci]!++;
  }
  const width = PAD * 2 + cols.length * COL_W + (cols.length - 1) * GAP_X;
  const height = HEAD_H + PAD * 2 + Math.max(1, ...rows) * (NODE_H + GAP_Y) - GAP_Y;
  return { cols, places, width, height };
}

export function edgePath(a: Place, z: Place): string {
  if (z.x === a.x) { // same layer: leave from the facing edge and arrive on the facing edge, never loop around the node
    const down = z.y >= a.y, cx = a.x + COL_W / 2, y1 = down ? a.y + NODE_H : a.y, y2 = down ? z.y : z.y + NODE_H, c = Math.max(12, Math.abs(y2 - y1) / 2);
    return `M${cx} ${y1} C${cx} ${y1 + (down ? c : -c)} ${cx} ${y2 - (down ? c : -c)} ${cx} ${y2}`;
  }
  const forward = z.x > a.x;
  const x1 = forward ? a.x + COL_W : a.x, y1 = a.y + NODE_H / 2, x2 = forward ? z.x : z.x + COL_W, y2 = z.y + NODE_H / 2;
  const c = Math.max(36, Math.abs(x2 - x1) / 2);
  const s = forward ? 1 : -1;
  return `M${x1} ${y1} C${x1 + s * c} ${y1} ${x2 - s * c} ${y2} ${x2} ${y2}`;
}

const TONE_NAME: Record<GraphTone, string> = { ok: "ok", warn: "warn", bad: "bad", pilot: "pilot", pending: "pending", neutral: "neutral" };

export function Graph({ b, initialSelected = null, initialFocus = null, onNode }: { b: GraphBlock; initialSelected?: string | null; initialFocus?: string | null; onNode?: (id: string) => void }) {
  const [focus, setFocus] = useState<string | null>(initialFocus);
  const [sel, setSel] = useState<string | null>(initialSelected);
  const L = useMemo(() => layoutGraph(b), [b]);
  const lit = useMemo(() => litFor(b, focus, sel), [b, focus, sel]);
  const selNode = sel ? b.nodes.find((n) => n.id === sel) ?? null : null;
  const pick = (id: string) => { buzz("touch"); setSel((s) => (s === id ? null : id)); onNode?.(id); };

  if (b.nodes.length === 0) return <section className="bd-card gx" data-testid={`graph-${b.id}`}><h2>{b.title}</h2><p className="bd-none">No graph data yet.</p></section>;

  const edges = b.edges.filter((e) => L.places.has(e.from) && L.places.has(e.to));
  const inE = selNode ? edges.filter((e) => e.to === selNode.id) : [], outE = selNode ? edges.filter((e) => e.from === selNode.id) : [];
  const nameOf = (id: string) => L.places.get(id)?.n.label ?? id;

  return (
    <section className="bd-card gx" data-testid={`graph-${b.id}`} aria-label={b.title}>
      <h2>{b.title}{b.updated && <small className="mono">{b.updated}</small>}</h2>
      {b.sub && <p className="bd-sub">{b.sub}</p>}
      {b.focuses && b.focuses.length > 0 && (
        <div className="gx-focus" role="group" aria-label="Highlight a path">
          <button type="button" className={`chip${focus === null ? " on" : ""}`} aria-pressed={focus === null} data-testid="graph-focus-all" onClick={() => { setFocus(null); setSel(null); }}>All</button>
          {b.focuses.map((f) => (
            <button key={f.id} type="button" className={`chip${focus === f.id ? " on" : ""}`} aria-pressed={focus === f.id} data-testid={`graph-focus-${f.id}`} onClick={() => { buzz("touch"); setSel(null); setFocus((c) => (c === f.id ? null : f.id)); }}>{f.label}</button>
          ))}
        </div>
      )}
      <div className="gx-scroll" data-testid="graph-scroll">
        <div className="gx-stage" style={{ width: L.width, height: L.height }}>
          <svg className="gx-edges" width={L.width} height={L.height} viewBox={`0 0 ${L.width} ${L.height}`} aria-hidden="true">
            {L.cols.map((c, i) => <text key={c.id} className={`gx-colhead c${i % 6}`} x={PAD + i * (COL_W + GAP_X)} y={18}>{c.title}{c.subtitle ? <tspan className="gx-colsub" x={PAD + i * (COL_W + GAP_X)} dy={15}>{c.subtitle}</tspan> : null}</text>)}
            {edges.map((e, i) => {
              const on = lit.nodes === null || lit.edges(e);
              const w = 1.2 + Math.max(0, Math.min(1, e.weight ?? 0.3)) * 3.2;
              return <path key={i} d={edgePath(L.places.get(e.from)!, L.places.get(e.to)!)} className={`gx-edge t-${TONE_NAME[e.tone]}${on ? "" : " dim"}${lit.nodes && on ? " lit" : ""}`} strokeWidth={w} fill="none" data-testid="graph-edge" data-lit={on ? "1" : "0"} />;
            })}
          </svg>
          {[...L.places.values()].map(({ n, x, y }) => {
            const on = lit.nodes === null || lit.nodes.has(n.id);
            return (
              <button key={n.id} type="button" data-c={Math.max(0, L.cols.findIndex((c) => c.id === n.col)) % 6} className={`gx-node t-${TONE_NAME[n.status]}${sel === n.id ? " sel" : ""}${on ? "" : " dim"}`} style={{ left: x, top: y, width: COL_W, height: NODE_H }}
                aria-pressed={sel === n.id} data-testid={`graph-node-${n.id}`} data-lit={on ? "1" : "0"} onClick={() => pick(n.id)}>
                <span className="gx-n1"><i className="gx-pip" aria-hidden="true" /><b>{n.label}</b></span>
                {n.sub && <span className="gx-n2">{n.sub}</span>}
                <span className="gx-n3"><span className="gx-st">{n.statusLabel}</span>{n.metric && <span className="gx-m">{n.metric}</span>}</span>
              </button>
            );
          })}
        </div>
      </div>

      {selNode ? (
        <aside className={`gx-insp t-${TONE_NAME[selNode.status]}`} data-testid="graph-inspector" aria-live="polite">
          <header>
            <h3>{selNode.label}</h3>
            <span className="gx-badge">{selNode.statusLabel}</span>
            <button type="button" className="gx-x" aria-label="Close details" onClick={() => setSel(null)}>×</button>
          </header>
          {selNode.metric && <p className="gx-metric">{selNode.metric}</p>}
          <p>{selNode.summary}</p>
          {selNode.evidence && selNode.evidence.length > 0 && <ul className="gx-evid">{selNode.evidence.map((x, i) => <li key={i}>{x}</li>)}</ul>}
          {(inE.length > 0 || outE.length > 0) && (
            <div className="gx-links">
              {[{ k: "From", es: inE, other: (e: GraphEdge) => e.from }, { k: "To", es: outE, other: (e: GraphEdge) => e.to }].filter((g) => g.es.length > 0).map((g) => (
                <div key={g.k}><small>{g.k}</small>
                  <ul>{g.es.map((e, i) => <li key={i} className={`t-${TONE_NAME[e.tone]}`}><button type="button" onClick={() => setSel(g.other(e))}>{nameOf(g.other(e))}</button>{e.note && <span> {e.note}</span>}</li>)}</ul>
                </div>
              ))}
            </div>
          )}
        </aside>
      ) : <p className="gx-hint">Tap a node to trace everything that feeds it and everything it feeds.</p>}

      {b.rankings && b.rankings.length > 0 && (
        <div className="gx-ranks">
          {b.rankings.map((r) => (
            <div key={r.id} className="gx-rank" data-testid={`graph-rank-${r.id}`}>
              <h4>{r.title}</h4>
              <ul>{r.items.map((it, i) => {
                const pct = Math.max(0, Math.min(100, it.pct));
                const inner = <><span className="gx-rl">{it.label}</span><span className="gx-rv">{it.value}</span><span className="gx-bar"><i className={`t-${TONE_NAME[it.tone]}`} style={{ width: `${pct}%` }} /></span></>;
                return <li key={i}>{it.nodeId && L.places.has(it.nodeId)
                  ? <button type="button" className={sel === it.nodeId ? "on" : ""} onClick={() => pick(it.nodeId!)}>{inner}</button>
                  : <div>{inner}</div>}</li>;
              })}</ul>
            </div>
          ))}
        </div>
      )}

      {b.excluded && b.excluded.length > 0 && (
        <div className="gx-excl" data-testid="graph-excluded">
          <h4>Set aside <small className="mono">{b.excluded.length}</small></h4>
          <ul>{b.excluded.map((x) => <li key={x.id}><b>{x.title}</b><span>{x.reason}</span><em>{x.impact}</em></li>)}</ul>
        </div>
      )}
    </section>
  );
}
