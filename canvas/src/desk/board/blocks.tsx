import { useMemo, useState } from "react";
import { fmtCell, numOf, provOf, raw, sortRows, srcOf, type BannerBlock, type BarsBlock, type Cell, type ChartBlock, type Column, type DecisionsBlock, type Fmt, type KpiBlock, type NoteBlock, type Row, type TableBlock } from "./contract";
import { Sheet, useNarrow, buzz } from "./AtlasControls";

export function Kpis({ b, onGoto }: { b: KpiBlock; onGoto: (id: string) => void }) {
  return (
    <div className="bd-kpis" aria-label="Key figures">
      {b.items.map((k) => {
        const hollow = raw(k.value) == null;
        return (
          <button key={k.id} type="button" className={`bd-kpi${k.tone ? ` t-${k.tone}` : ""}${hollow ? " hollow" : ""}`} data-testid="kpi" data-kpi={k.id} disabled={!k.goto} onClick={() => k.goto && onGoto(k.goto)}>
            <span className="sk">{k.label}</span><b>{fmtCell(k.value, k.fmt)}</b>{k.sub && <small>{k.sub}</small>}
          </button>
        );
      })}
    </div>
  );
}

const dot = (t?: string) => <i className={`bd-dot${t ? ` t-${t}` : ""}`} aria-hidden="true" />;

function RowSheet({ b, row, onClose }: { b: TableBlock; row: Row | null; onClose: () => void }) {
  return (
    <Sheet open={!!row} title={row ? fmtCell(row.cells[b.columns[0]!.id]) : ""} kicker={b.title} onClose={onClose} testid="row-sheet">
      {row && <dl className="bd-facts">
        {b.columns.slice(1).map((c) => (
          <div key={c.id} className="bd-fact" data-prov={provOf(row.cells[c.id])}><dt>{c.label}</dt><dd><span className="mono">{fmtCell(row.cells[c.id], c.fmt)}</span>{raw(row.cells[c.id]) == null ? <em> unknown</em> : srcOf(row.cells[c.id]) ? <small> {provOf(row.cells[c.id])} · {srcOf(row.cells[c.id])}</small> : null}</dd></div>
        ))}
        {row.detail?.map((d) => <div key={d.label} className="bd-fact"><dt>{d.label}</dt><dd>{d.value}</dd></div>)}
      </dl>}
    </Sheet>
  );
}

/** Desktop (>=900): full sortable dense table. Phone: two-line tap-to-inspect rows, tap -> bottom sheet with every figure. */
export function DataTable({ b, sort, onSort }: { b: TableBlock; sort: { col: string; dir: "asc" | "desc" }; onSort: (col: string) => void }) {
  const narrow = useNarrow(760);
  const [open, setOpen] = useState<string | null>(null);
  const rows = useMemo(() => sortRows(b.rows, sort.col, sort.dir), [b.rows, sort]);
  const row = open ? b.rows.find((r) => r.id === open) ?? null : null;
  const first = b.columns[0]!;
  const phoneCols = b.columns.filter((c) => c.phone && c.id !== first.id).slice(0, 3);
  return (
    <section className="bd-card" data-testid={`table-${b.id}`} aria-label={b.title ?? b.id}>
      {b.title && <h2>{b.title}<small className="mono">{b.rows.length}</small></h2>}
      {rows.length === 0 ? <p className="bd-none">Nothing here yet.</p> : narrow ? (
        <ul className="bd-rows">
          {rows.map((r) => (
            <li key={r.id}><button type="button" data-testid="data-row" onClick={() => { buzz("touch"); setOpen(r.id); }}>
              <span className="l1">{dot(r.tone)}<b>{fmtCell(r.cells[first.id])}</b></span>
              <span className="l2">{phoneCols.map((c: Column) => <span key={c.id}><small>{c.label}</small><span className={`mono${raw(r.cells[c.id]) == null ? " hollow" : ""}`}>{fmtCell(r.cells[c.id], c.fmt)}</span></span>)}</span>
            </button></li>
          ))}
        </ul>
      ) : (
        <div className="bd-scroll"><table className="bd-tbl">
          <thead><tr>{b.columns.map((c) => <th key={c.id} className={c.num ? "num" : ""} aria-sort={sort.col === c.id ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}><button type="button" onClick={() => onSort(c.id)}>{c.label}{sort.col === c.id ? (sort.dir === "asc" ? " ↑" : " ↓") : ""}</button></th>)}</tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id} data-testid="data-row" className={r.tone ? `t-${r.tone}` : ""} onClick={() => setOpen(r.id)}>
              {b.columns.map((c, i) => <td key={c.id} className={`${c.num ? "num mono" : ""}${raw(r.cells[c.id]) == null ? " hollow" : ""}`} data-prov={provOf(r.cells[c.id])}>{i === 0 && dot(r.tone)}{fmtCell(r.cells[c.id], c.fmt)}</td>)}
            </tr>
          ))}</tbody>
        </table></div>
      )}
      <RowSheet b={b} row={row} onClose={() => setOpen(null)} />
    </section>
  );
}

export function Chart({ b }: { b: ChartBlock }) {
  const W = 360, H = 200, P = { l: 38, r: 10, t: 10, b: 28 };
  const pts = b.series.flatMap((s, si) => s.points.map((p) => ({ ...p, si })));
  const ok = pts.filter((p) => p.x != null && p.y != null && (!b.x.log || (p.x as number) > 0)) as { x: number; y: number; label?: string; r?: number; si: number }[];
  const hollow = pts.filter((p) => !ok.includes(p as never)).map((p) => p.label ?? "?");
  if (ok.length === 0) return <section className="bd-card" data-testid={`chart-${b.id}`}><h2>{b.title}</h2><p className="bd-none">No measured points yet{hollow.length ? ` (${hollow.length} unknown)` : ""}.</p></section>;
  const T = (v: number) => (b.x.log ? Math.log10(v) : v);
  const xs = ok.map((p) => T(p.x)), lo = Math.min(...xs), hi = Math.max(...xs);
  // Log axes snap outward to whole decades so the axis always grows to hold the largest point; linear axes hug the data.
  const x0 = b.x.log ? Math.floor(lo - 0.05) : lo;
  const x1 = b.x.log ? Math.max(Math.ceil(hi + 0.05), x0 + 1) : hi === lo ? lo + 1 : hi;
  const ys = ok.map((p) => p.y), y0 = b.y.min ?? Math.min(...ys), y1 = b.y.max ?? Math.max(...ys);
  const X = (v: number) => P.l + ((T(v) - x0) / (x1 - x0 || 1)) * (W - P.l - P.r), Y = (v: number) => H - P.b - ((v - y0) / (y1 - y0 || 1)) * (H - P.t - P.b);
  const step = Math.max(1, Math.ceil((x1 - x0) / 6));
  const xt = b.x.log ? Array.from({ length: Math.floor((x1 - x0) / step) + 1 }, (_, i) => 10 ** (x0 + i * step)) : [x0, (x0 + x1) / 2, x1];
  const tickLabel = (t: number) => (b.x.log ? (t >= 1 ? String(Math.round(t)) : String(+t.toPrecision(2))) : String(+t.toFixed(2)));
  const maxR = Math.max(0, ...ok.map((p) => p.r ?? 0));
  return (
    <section className="bd-card" data-testid={`chart-${b.id}`}>
      <h2>{b.title}</h2>{b.sub && <p className="bd-sub">{b.sub}</p>}
      <svg viewBox={`0 0 ${W} ${H}`} className="bd-chart" role="img" aria-label={b.title}>
        {[0, 0.5, 1].map((f) => <g key={f}><line x1={P.l} x2={W - P.r} y1={Y(y0 + f * (y1 - y0))} y2={Y(y0 + f * (y1 - y0))} className="grid" /><text x={P.l - 5} y={Y(y0 + f * (y1 - y0)) + 3} textAnchor="end">{+(y0 + f * (y1 - y0)).toFixed(2)}</text></g>)}
        {xt.map((t) => <g key={t}><line x1={X(t)} x2={X(t)} y1={P.t} y2={H - P.b} className="grid v" /><text x={X(t)} y={H - 14} textAnchor="middle">{tickLabel(t)}</text></g>)}
        {b.kind === "line" && b.series.map((_, si) => { const sp = ok.filter((p) => p.si === si).sort((a, c) => a.x - c.x); return sp.length > 1 ? <polyline key={si} className={`ln s${si % 6}`} points={sp.map((p) => `${X(p.x)},${Y(p.y)}`).join(" ")} /> : null; })}
        {ok.map((p, i) => <g key={i}>{p.r ? <circle cx={X(p.x)} cy={Y(p.y)} r={4 + 8 * Math.sqrt(p.r / (maxR || 1))} className="halo" /> : null}<circle cx={X(p.x)} cy={Y(p.y)} r="3.4" className={`pt s${p.si % 6}`}><title>{`${p.label ?? ""} · ${b.x.label} ${numOf(p.x)} · ${b.y.label} ${numOf(p.y)}`}</title></circle></g>)}
        <text x={W / 2} y={H - 1} textAnchor="middle" className="ax">{b.x.label}</text>
        <text x="9" y={H / 2} textAnchor="middle" transform={`rotate(-90 9 ${H / 2})`} className="ax">{b.y.label}</text>
      </svg>
      {hollow.length > 0 && <p className="bd-sub">Not plotted (unknown): {hollow.join(", ")}</p>}
    </section>
  );
}

export function Decisions({ b, picks, onPick }: { b: DecisionsBlock; picks: Record<string, { pick: string; by: string } | undefined>; onPick: (id: string, kind: string) => void }) {
  return (
    <section className="bd-deck" aria-label="Decisions">
      {b.items.map((d) => { const live = picks[d.id]; return (
        <article key={d.id} className={`bd-dec${d.tone ? ` t-${d.tone}` : ""}`} data-testid="decision">
          <header><span className="bd-badge">{d.status}</span><small className="mono">{d.id.replace(/^dec:/, "")} · {d.owner ?? "owner"}</small></header>
          <h3>{d.title}</h3><p>{d.why}</p>
          <div className="bd-acts">{d.actions.map((a) => <button key={a.kind} type="button" className={`chip${live?.pick === a.kind ? " on" : ""}`} aria-pressed={live?.pick === a.kind} onClick={() => onPick(d.id, a.kind)}>{a.kind.replace(/_/g, " ")}</button>)}</div>
          {live && <small className="bd-pick mono" data-testid="decision-pick">Picked {live.pick.replace(/_/g, " ")} · {live.by}</small>}
        </article>
      ); })}
    </section>
  );
}

const FACT = (f: { label: string; value: Cell; fmt?: Fmt }) => (
  <div key={f.label} className={`bd-fact${raw(f.value) == null ? " hollow" : ""}`} data-prov={provOf(f.value)}><dt>{f.label}</dt><dd className="mono">{fmtCell(f.value, f.fmt)}</dd></div>
);

/** A headline sentence with optional facts: the one thing the board wants read first. */
export function Banner({ b }: { b: BannerBlock }) {
  return (
    <section className={`bd-banner${b.tone ? ` t-${b.tone}` : ""}`} data-testid={`banner-${b.id}`} aria-label={b.kicker ?? b.title}>
      {b.kicker && <small className="bd-kick">{b.kicker}</small>}
      <h2>{b.title}</h2>
      {b.sub && <p>{b.sub}</p>}
      {b.facts && b.facts.length > 0 && <dl className="bd-bfacts">{b.facts.map(FACT)}</dl>}
    </section>
  );
}

export function Bars({ b }: { b: BarsBlock }) {
  return (
    <section className="bd-card bd-bars" data-testid={`bars-${b.id}`} aria-label={b.title}>
      <h2>{b.title}</h2>{b.sub && <p className="bd-sub">{b.sub}</p>}
      {b.items.length === 0 ? <p className="bd-none">Nothing here yet.</p> : (
        <ul>{b.items.map((i) => (
          <li key={i.id} className={`${i.tone ? `t-${i.tone}` : ""}${i.pct == null ? " hollow" : ""}`} data-testid="bar-row" data-prov={provOf(i.value)}>
            <span className="bl">{i.label}</span><span className="bv mono">{fmtCell(i.value, i.fmt)}{i.pct != null && <small> {Math.round(i.pct)}%</small>}</span>
            <span className="bt"><i style={{ width: `${Math.max(0, Math.min(100, i.pct ?? 0))}%` }} /></span>
          </li>
        ))}</ul>
      )}
    </section>
  );
}

/** A reference card, kept visually apart from the data cards so its figures are never read against their axes. */
export function Note({ b }: { b: NoteBlock }) {
  return (
    <aside className={`bd-card bd-note${b.tone ? ` t-${b.tone}` : ""}`} data-testid={`note-${b.id}`} aria-label={b.title}>
      <h2>{b.title}</h2>{b.sub && <p className="bd-sub">{b.sub}</p>}
      <dl className="bd-bfacts">{b.facts.map(FACT)}</dl>
    </aside>
  );
}
