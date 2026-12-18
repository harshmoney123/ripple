/**
 * `board/1`: the one payload the generic board engine renders. A board is a titled set of views; each view is a
 * stack of blocks (kpis, table, chart, atlas, decisions). The engine knows nothing about what a board is *about*:
 * every title, label, column, unit and status word arrives in this payload. Adapters for older payload shapes live
 * in ./compat and are the only place a domain may be named.
 *
 * Rule: a figure is a Cell. `{v: null}` (prov "unknown") is HOLLOW: rendered "—", never 0, never plotted.
 */
export type Prov = "measured" | "estimated" | "projected" | "unknown";
export interface Leaf { v: number | string | null; prov?: Prov; src?: string }
export type Cell = Leaf | number | string | null | undefined;
export type Tone = "ok" | "bad" | "warn";
export type Fmt = "int" | "num" | "num2" | "num4" | "pct" | "usd" | "usd2" | "text";

export interface Kpi { id: string; label: string; value: Cell; fmt?: Fmt; sub?: string; tone?: Tone; goto?: string }
export interface Column { id: string; label: string; fmt?: Fmt; num?: boolean; /** shown on the second line of a phone row */ phone?: boolean }
export interface Row { id: string; cells: Record<string, Cell>; tone?: Tone; detail?: { label: string; value: string }[] }
export interface TableBlock { t: "table"; id: string; title?: string; columns: Column[]; rows: Row[]; sort?: { col: string; dir: "asc" | "desc" } }
export interface KpiBlock { t: "kpis"; items: Kpi[] }
export interface Point { x: number | null; y: number | null; label?: string; r?: number }
export interface ChartBlock {
  t: "chart"; id: string; kind: "scatter" | "line"; title: string; sub?: string;
  x: { label: string; log?: boolean }; y: { label: string; min?: number; max?: number };
  series: { name: string; points: Point[] }[];
}
export interface AtlasItem { id: string; name: string; kind: string; group: string; cluster?: string; status?: string; tone?: Tone; desc?: string; src?: string; owner?: string; next?: string }
export interface AtlasLink { from: string; to: string; relation: string }
export interface AtlasBlock { t: "atlas"; id: string; groups: { id: string; name: string }[]; items: AtlasItem[]; links: AtlasLink[] }
export interface DecisionItem { id: string; title: string; status: string; why: string; owner?: string; tone?: Tone; actions: { kind: string }[] }
export interface DecisionsBlock { t: "decisions"; id: string; items: DecisionItem[] }

/** A headline sentence: kicker, title, optional facts. Generic "what is decided right now" strip. */
export interface BannerFact { label: string; value: Cell; fmt?: Fmt }
export interface BannerBlock { t: "banner"; id: string; kicker?: string; title: string; sub?: string; tone?: Tone; facts?: BannerFact[] }
/** Horizontal share bars; `pct` null = hollow (unknown). */
export interface BarItem { id: string; label: string; value: Cell; fmt?: Fmt; pct: number | null; tone?: Tone }
export interface BarsBlock { t: "bars"; id: string; title: string; sub?: string; items: BarItem[] }
/** A note card, optionally separated (e.g. a reference figure that must not share an axis with local scores). */
export interface NoteBlock { t: "note"; id: string; title: string; facts: BannerFact[]; sub?: string; tone?: Tone }

export type GraphTone = "ok" | "warn" | "bad" | "pilot" | "pending" | "neutral";
export interface GraphColumn { id: string; title: string; subtitle?: string }
export interface GraphNode {
  id: string; col: string; group?: string; label: string; sub?: string; metric?: string;
  status: GraphTone; statusLabel: string; summary: string; evidence?: string[]; focuses?: string[];
}
export interface GraphEdge { from: string; to: string; tone: GraphTone; weight?: number; note?: string; focuses?: string[]; }
export interface GraphFocus { id: string; label: string }
export interface GraphRanking {
  id: string; title: string;
  items: { nodeId?: string; label: string; value: string; pct: number; tone: GraphTone }[];
}
export interface GraphExcluded { id: string; title: string; reason: string; impact: string; }
export interface GraphBlock {
  t: "graph"; id: string; title: string; sub?: string; updated?: string;
  columns: GraphColumn[]; nodes: GraphNode[]; edges: GraphEdge[];
  focuses?: GraphFocus[]; rankings?: GraphRanking[]; excluded?: GraphExcluded[];
}
export type Block = KpiBlock | TableBlock | ChartBlock | AtlasBlock | DecisionsBlock | BannerBlock | BarsBlock | NoteBlock | GraphBlock;
export interface View { id: string; title: string; blocks: Block[] }
export interface Board { schema: "board/1"; id: string; title: string; as_of?: string; views: View[] }

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
export const isBoard = (v: unknown): v is Board =>
  isObj(v) && v.schema === "board/1" && typeof v.title === "string" && Array.isArray(v.views) &&
  v.views.every((w) => isObj(w) && typeof w.id === "string" && typeof w.title === "string" && Array.isArray(w.blocks));

const isLeaf = (x: unknown): x is Leaf => isObj(x) && "v" in x;
/** The raw value of a cell, or null when hollow. */
export const raw = (c: Cell): number | string | null => (isLeaf(c) ? c.v ?? null : c ?? null);
export const numOf = (c: Cell): number | null => { const r = raw(c); return typeof r === "number" && Number.isFinite(r) ? r : null; };
export const provOf = (c: Cell): Prov => (isLeaf(c) ? (c.v == null ? "unknown" : c.prov ?? "measured") : c == null ? "unknown" : "measured");
export const srcOf = (c: Cell): string | null => (isLeaf(c) && c.src ? c.src : null);

const grp = (n: number, d: number) => n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
export function fmtCell(c: Cell, f: Fmt = "text"): string {
  const r = raw(c);
  if (r == null || r === "") return "—";
  if (typeof r === "string") return r;
  switch (f) {
    case "int": return grp(Math.round(r), 0);
    case "num": return grp(r, 1);
    case "num2": return grp(r, 2);
    case "num4": return r.toFixed(4);
    case "pct": return `${grp(r, 1)}%`;
    case "usd": return `$${grp(r, 0)}`;
    case "usd2": return `$${grp(r, 2)}`;
    default: return Number.isInteger(r) ? grp(r, 0) : grp(r, 2);
  }
}

export function sortRows(rows: Row[], col: string, dir: "asc" | "desc"): Row[] {
  const s = dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const x = raw(a.cells[col]), y = raw(b.cells[col]);
    if (x == null && y == null) return a.id.localeCompare(b.id);
    if (x == null) return 1; // hollow always last, whichever way we sort
    if (y == null) return -1;
    return typeof x === "number" && typeof y === "number" ? s * (x - y) : s * String(x).localeCompare(String(y));
  });
}

/** Every figure of a view with its provenance: the Evidence sheet. */
export function evidenceOf(v: View): { label: string; value: string; prov: Prov; src: string }[] {
  const out: { label: string; value: string; prov: Prov; src: string }[] = [];
  for (const b of v.blocks) {
    if (b.t === "kpis") for (const k of b.items) out.push({ label: k.label, value: fmtCell(k.value, k.fmt), prov: provOf(k.value), src: srcOf(k.value) ?? "" });
    if (b.t === "banner" || b.t === "note") for (const f of b.facts ?? []) out.push({ label: f.label, value: fmtCell(f.value, f.fmt), prov: provOf(f.value), src: srcOf(f.value) ?? "" });
    if (b.t === "bars") for (const i of b.items) out.push({ label: `${b.title} · ${i.label}`, value: fmtCell(i.value, i.fmt), prov: provOf(i.value), src: srcOf(i.value) ?? "" });
    if (b.t === "graph") for (const n of b.nodes) out.push({ label: n.label, value: n.metric ?? n.statusLabel, prov: "measured", src: n.evidence?.[0] ?? "" });
    if (b.t === "table") for (const r of b.rows) for (const c of b.columns) if (isLeaf(r.cells[c.id])) out.push({ label: `${fmtCell(r.cells[b.columns[0]!.id])} · ${c.label}`, value: fmtCell(r.cells[c.id], c.fmt), prov: provOf(r.cells[c.id]), src: srcOf(r.cells[c.id]) ?? "" });
  }
  return out;
}
