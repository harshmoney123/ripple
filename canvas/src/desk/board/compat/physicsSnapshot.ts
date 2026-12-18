/**
 * Compat shim: `physics-snapshot/1` (what sci-fi publishes to /api/boards/physics) -> `board/1`.
 * This file and ./index.ts are the ONLY place in the frontend allowed to know a board's domain; the engine in ../
 * renders whatever `board/1` it is handed (tests/board-guard.test.ts enforces that).
 */
import type { AtlasItem, BannerFact, Block, Board, Cell, Column, GraphBlock, GraphColumn, GraphEdge, GraphNode, GraphRanking, GraphTone, Kpi, Leaf, Point, Row, Tone } from "../contract";

type O = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const obj = (v: unknown): v is O => typeof v === "object" && v !== null && !Array.isArray(v);
const arr = (v: unknown): O[] => (Array.isArray(v) ? (v.filter(obj) as O[]) : []);
const leaf = (v: unknown): Leaf | null => (obj(v) && "v" in v ? (v as Leaf) : null);
const num = (v: unknown): number | null => { const l = leaf(v); const x = l ? l.v : v; return typeof x === "number" && Number.isFinite(x) ? x : null; };
const cellOf = (v: unknown): Cell => (leaf(v) ?? (typeof v === "number" || typeof v === "string" ? v : null));

export const isPhysicsSnapshot = (v: unknown): v is O => obj(v) && v.schema === "physics-snapshot/1" && obj(v.atlas) && Array.isArray(v.decisions);

const GROUP_NAME: Record<string, string> = { crm: "CRM", project: "Project architecture", cross: "Cross" };
const FLAGGED = /block|quota|stuck|fail|retire/i;

const usd0 = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
const usd2 = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const cap = (n: number) => (n % 1000 === 0 ? `$${n / 1000}k` : usd0(n));
const str = (v: unknown): string => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");

/** The decided action: `live.now`, else the first blocked decision. */
function nowBanner(live: O | null, s: O): Block | null {
  const now = live && obj(live.now) ? live.now : null;
  if (now && str(now.sentence) && str(now.verb)) {
    const facts: BannerFact[] = [
      { label: "Action", value: str(now.verb) },
      ...(str(now.owner) ? [{ label: "Owner", value: str(now.owner) }] : []),
      { label: "At stake", value: cellOf(now.usd_at_stake), fmt: "usd" as const },
    ];
    return { t: "banner", id: "now", kicker: "Decided action", title: str(now.sentence), sub: str(now.rule) ? `Rule: ${str(now.rule).replace(/_/g, " ")}` : undefined, tone: "warn", facts };
  }
  const d = arr(s.decisions).find((x) => /block/i.test(String(x.status)));
  if (!d) return null;
  return { t: "banner", id: "now", kicker: "Next decision", title: String(d.title ?? d.id), sub: str(d.why) || undefined, tone: "warn", facts: str(d.owner) ? [{ label: "Owner", value: str(d.owner) }] : [] };
}

/** #49: actual spend by track; the planned cap only as a clearly labelled fallback. Never mixed with the credit runway. */
function spendBlock(s: O, hasRunway: boolean): Block | null {
  const burn = obj(s.telemetry) && obj(s.telemetry.burn) ? s.telemetry.burn : null;
  if (!burn) return null;
  const budget = num(burn.budget_usd) ?? 5000, spent = num(burn.spent_usd), remaining = num(burn.remaining_usd);
  const sep = hasRunway ? "The $90k credit runway above is a separate budget from the $5k Stage-1 cap." : "The credit balance and freeze date are not in this snapshot, so no runway is drawn.";
  const actual = arr(burn.actual_by_track).filter((t) => (num(t.usd) ?? 0) > 0);
  if (actual.length) {
    const total = actual.reduce((a, t) => a + (num(t.usd) ?? 0), 0);
    const sub = [
      spent != null ? `spent ${usd2(spent)}${remaining != null ? ` · remaining ${usd0(remaining)} of ${cap(budget)}` : ""}` : "",
      burn.allocations_superseded ? "The Dec 8 $5k Stage-1 plan was superseded once PLE Vertex sweeps began." : "", sep,
    ].filter(Boolean).join(" · ");
    return { t: "bars", id: "spend", title: `Actual spend by track · ${usd0(total)} total`, sub, items: actual.map((t) => ({ id: String(t.track ?? t.label), label: String(t.label ?? t.track), value: { v: num(t.usd), prov: "measured" as const, src: str(t.source) || undefined }, fmt: "usd" as const, pct: num(t.share_pct) })) };
  }
  const alloc = arr(burn.allocations);
  const hard = num(burn.llm_hard_cap_usd);
  return { t: "bars", id: "spend", title: `Planned Stage-1 cap (not actual spend) · ${cap(budget)}`, sub: [spent != null ? `spent ${usd2(spent)}` : "", hard != null ? `LLM hard cap ${usd0(hard)}` : "", "Allocation bars are the committed Stage-1 plan, not actual spend.", sep].filter(Boolean).join(" · "), items: alloc.map((a) => ({ id: String(a.problem), label: `${String(a.problem)} planned`, value: { v: num(a.usd), prov: "projected" as const }, fmt: "usd" as const, pct: num(a.share_pct) })) };
}

const TONES: Record<string, GraphTone> = { ok: "ok", good: "ok", pass: "ok", green: "ok", teal: "ok", warn: "warn", warning: "warn", amber: "warn", bad: "bad", fail: "bad", coral: "bad", red: "bad", pilot: "pilot", gold: "pilot", pending: "pending", unknown: "pending", neutral: "neutral" };
const tone = (v: unknown, d: GraphTone = "neutral"): GraphTone => TONES[String(v ?? "").toLowerCase()] ?? d;
const strs = (v: unknown): string[] | undefined => (Array.isArray(v) ? v.map((x) => (obj(x) ? str(x.text ?? x.label ?? x.id) : String(x))).filter(Boolean) : undefined);

/** Tolerant mapper: whatever the publisher sends as a layered causal graph becomes a generic `graph` block. */
function graphBlock(src: unknown): Block | null {
  if (!obj(src)) return null;
  const nodesIn = arr(src.nodes), edgesIn = arr(src.edges ?? src.links);
  if (!nodesIn.length) return null;
  let colsIn = arr(src.columns ?? src.layers);
  if (!colsIn.length) colsIn = [...new Set(nodesIn.map((n) => String(n.col ?? n.layer ?? n.column ?? "1")))].map((id) => ({ id }));
  const columns: GraphColumn[] = colsIn.map((c) => ({ id: String(c.id), title: String(c.title ?? c.label ?? c.id), subtitle: str(c.subtitle ?? c.sub) || undefined }));
  const first = columns[0]!.id;
  const nodes: GraphNode[] = nodesIn.map((n) => ({
    id: String(n.id), col: String(n.col ?? n.layer ?? n.column ?? first), group: str(n.group) || undefined, label: String(n.label ?? n.name ?? n.id), sub: str(n.sub ?? n.subtitle) || undefined,
    metric: n.metric != null ? String(obj(n.metric) ? n.metric.v ?? "" : n.metric) || undefined : undefined, status: tone(n.status ?? n.tone), statusLabel: String(n.statusLabel ?? n.status_label ?? n.status ?? ""),
    summary: String(n.summary ?? n.desc ?? ""), evidence: strs(n.evidence), focuses: strs(n.focuses),
  }));
  const ids = new Set(nodes.map((n) => n.id));
  const edges: GraphEdge[] = edgesIn.filter((e) => ids.has(String(e.from ?? e.source)) && ids.has(String(e.to ?? e.target))).map((e) => ({
    from: String(e.from ?? e.source), to: String(e.to ?? e.target), tone: tone(e.tone ?? e.status), weight: num(e.weight) ?? undefined, note: str(e.note ?? e.label) || undefined, focuses: strs(e.focuses),
  }));
  const rankings: GraphRanking[] = arr(src.rankings).map((r) => ({ id: String(r.id), title: String(r.title ?? r.id), items: arr(r.items).map((i) => ({ nodeId: i.nodeId != null ? String(i.nodeId) : i.node_id != null ? String(i.node_id) : undefined, label: String(i.label ?? i.nodeId ?? ""), value: String(obj(i.value) ? i.value.v ?? "" : i.value ?? ""), pct: Math.max(0, Math.min(100, num(i.pct) ?? 0)), tone: tone(i.tone) })) }));
  const focuses = arr(src.focuses ?? src.focus_filters).map((f) => ({ id: String(f.id), label: String(f.label ?? f.id) }));
  const excluded = arr(src.excluded).map((x) => ({ id: String(x.id), title: String(x.title ?? x.id), reason: String(x.reason ?? ""), impact: String(x.impact ?? "") }));
  const g: GraphBlock = { t: "graph", id: "causal-graph", title: "Causal Graph", sub: str(src.sub ?? src.subtitle) || undefined, updated: str(src.updated ?? src.as_of) || undefined, columns, nodes, edges, focuses: focuses.length ? focuses : undefined, rankings: rankings.length ? rankings : undefined, excluded: excluded.length ? excluded : undefined };
  return g;
}

function atlasBlock(s: O): Block {
  const items: AtlasItem[] = arr(s.atlas.items).map((i) => ({
    id: String(i.id), name: String(i.name ?? i.id), kind: String(i.kind ?? "node"), group: String(i.layer ?? "cross"), cluster: i.lane ? String(i.lane) : undefined,
    status: i.status != null ? String(i.status) : undefined, tone: FLAGGED.test(String(i.status ?? "")) && !/^DONE/i.test(String(i.status ?? "")) ? "bad" : undefined,
    desc: i.desc, src: i.src, owner: i.owner, next: i.next,
  }));
  const ids = [...new Set(items.map((i) => i.group))];
  return { t: "atlas", id: "atlas", groups: ids.map((id) => ({ id, name: GROUP_NAME[id] ?? id })), items, links: arr(s.atlas.links).map((l) => ({ from: String(l.from), to: String(l.to), relation: String(l.relation ?? "related") })) };
}

type Views = Board["views"];

function runwayKpis(live: O | null, burn: O | null): Kpi[] {
  const rw = live && obj(live.cost) && obj(live.cost.runway) ? live.cost.runway : null;
  const remaining = rw ? cellOf(rw.credit_remaining) : burn ? { v: num(burn.credit_remaining_usd), prov: "estimated" as const } : null;
  const daily = rw ? cellOf(rw.daily_burn) : burn ? { v: num(burn.daily_burn_rate_usd), prov: "measured" as const } : null;
  const days = rw ? cellOf(rw.days_to_freeze) : burn ? { v: num(burn.days_to_freeze), prov: "measured" as const } : null;
  if (remaining == null && daily == null && days == null) return [];
  const target = rw ? num(rw.target_daily) : burn ? num(burn.target_daily_pace_usd) : null;
  const d = num(daily), pace = d != null && target ? (d / target) * 100 : rw ? num(rw.pace_pct) : burn ? num(burn.credit_utilization_pace_pct) : null;
  const under = pace != null && pace < 100 ? "warn" as const : undefined; // underburning is never green
  const sub = "of the $90k credit grant · separate from the $5k Stage-1 cap";
  return [
    { id: "credit", label: "Credit remaining", value: remaining ?? null, fmt: "usd", sub, tone: under },
    { id: "daily", label: "Burn / day", value: daily ?? null, fmt: "usd2", sub: target != null ? `target ${usd0(target)} / day` : undefined, tone: under },
    { id: "freeze", label: "Days to freeze", value: days ?? null, fmt: "num", sub: "at the current burn" },
    { id: "pace", label: "Pace vs target", value: pace != null ? { v: Number(pace.toFixed(2)), prov: "projected" as const } : null, fmt: "pct", sub: under ? "under-using the credit" : undefined, tone: under },
  ];
}

function liveViews(live: O | null, s: O): Views {
  const views: Views = [];
  const burn = obj(s.telemetry) && obj(s.telemetry.burn) ? s.telemetry.burn : null;
  const cost = live && obj(live.cost) ? live.cost : {}, ple = live && obj(live.ple) ? live.ple : {};
  const tasks = arr(ple.tasks), th = typeof ple.threshold === "number" ? ple.threshold : 0.9;
  const atTarget = tasks.filter((t) => (num(t.current) ?? -1) >= th).length;
  const kag = arr(cost.kaggle)[0];
  const lb = obj(ple.leaderboard) ? ple.leaderboard : null;

  const blocks: Block[] = [];
  const banner = nowBanner(live, s);
  if (banner) blocks.push(banner);
  const rk = runwayKpis(live, burn);
  const kpis: Kpi[] = [...rk];
  if (live) {
    kpis.push({ id: "burn", label: "Burn / hr", value: cellOf(cost.burn_hr), fmt: "usd2" });
    kpis.push({ id: "quality", label: `Tasks ≥ ${th}`, value: { v: atTarget, prov: "measured" }, fmt: "int", sub: `of ${tasks.length}` });
    if (lb) {
      const lead = num(lb.leader), ours = num(lb.ours) ?? num(lb.best_dev_mean);
      kpis.push({ id: "lbgap", label: "Gap to #1", value: lead != null && ours != null ? { v: Number((lead - ours).toFixed(4)), prov: "measured" as const } : null, fmt: "num4", sub: num(lb.ours) == null && ours != null ? "best dev mean vs #1 (no submission yet)" : undefined, goto: "leaderboard" });
    }
    if (kag) kpis.push({ id: "gap", label: String(kag.name ?? "Standing") + " gap", value: cellOf(kag.gap_pct), fmt: "pct", goto: "standings" });
  }
  if (kpis.length) blocks.push({ t: "kpis", items: kpis });
  const spend = spendBlock(s, rk.length > 0);
  if (spend) blocks.push(spend);

  const taskCols: Column[] = [
    { id: "id", label: "Task" }, { id: "status", label: "Status" }, { id: "current", label: "Current", fmt: "num4", num: true, phone: true },
    { id: "baseline", label: "Baseline", fmt: "num4", num: true, phone: true }, { id: "trap", label: "Trap" },
  ];
  if (live) {
    const taskRows: Row[] = tasks.map((t) => {
      const cur = num(t.current);
      return { id: String(t.id), tone: cur != null && cur >= th ? "ok" : undefined, cells: { id: String(t.id), status: String(t.status_code ?? "unknown"), current: cellOf(t.current), baseline: cellOf(t.baseline), trap: cellOf(t.trap) } };
    });
    blocks.push({ t: "table", id: "tasks", title: "Tasks", columns: taskCols, rows: taskRows, sort: { col: "current", dir: "desc" } });
  }
  if (blocks.length) views.push({ id: "overview", title: "Overview", blocks });
  if (!live) return views;

  const arms = arr(ple.arms);
  const pts: Point[] = arms.map((a) => ({ x: num(a.usd_per_task), y: num(a.mean), label: String(a.label ?? a.id), r: num(a.cliff_calls) ?? 0 }));
  const lbBlocks: Block[] = [
    { t: "chart", id: "pareto", kind: "scatter", title: "Accuracy vs cost per task", sub: "Local dev scores only. The leaderboard is shown separately and never on this axis.", x: { label: "$ / task", log: true }, y: { label: "mean score", min: 0, max: 1 }, series: [{ name: "arms", points: pts }] },
  ];
  if (lb) {
    const facts: BannerFact[] = [
      { label: "#1 on the leaderboard", value: cellOf(lb.leader), fmt: "num4" },
      { label: "Ours (submitted)", value: cellOf(lb.ours), fmt: "num4" },
      { label: str(lb.best_dev_profile) ? `Best local dev · ${str(lb.best_dev_profile)}` : "Best local dev", value: cellOf(lb.best_dev_mean), fmt: "num4" },
    ];
    lbBlocks.push({ t: "note", id: "leaderboard-ref", title: "Leaderboard reference", sub: "A different scorer from the local scores plotted above. Not comparable on the same axis.", facts });
  }
  lbBlocks.push({ t: "table", id: "arms", title: "Profiles", columns: [
    { id: "label", label: "Profile" }, { id: "mean", label: "Mean", fmt: "num4", num: true, phone: true }, { id: "n", label: "n", fmt: "int", num: true, phone: true },
    { id: "usd", label: "$/task", fmt: "usd2", num: true, phone: true }, { id: "cache", label: "Cache", fmt: "pct", num: true }, { id: "cliff", label: "Cliff calls", fmt: "int", num: true },
  ], rows: arms.map((a) => ({ id: String(a.id), cells: { label: String(a.label ?? a.id), mean: cellOf(a.mean), n: typeof a.n === "number" ? a.n : null, usd: cellOf(a.usd_per_task), cache: cellOf(a.cache_pct), cliff: cellOf(a.cliff_calls) } })), sort: { col: "mean", dir: "desc" } });
  views.push({ id: "leaderboard", title: "Leaderboard", blocks: lbBlocks });

  const vms = arr(cost.vms);
  views.push({
    id: "fleet", title: "Runs / Fleet", blocks: [
      { t: "table", id: "vms", title: "Machines", columns: [
        { id: "name", label: "Machine" }, { id: "tier", label: "Tier" }, { id: "usd_hr", label: "$/hr", fmt: "usd2", num: true, phone: true }, { id: "sc", label: "Score/$", fmt: "num", num: true, phone: true },
        { id: "cache", label: "Cache", fmt: "pct", num: true }, { id: "cliff", label: "Cliff calls", fmt: "int", num: true }, { id: "action", label: "Action", phone: true },
      ], rows: vms.map((m) => ({ id: String(m.name), tone: ((num(m.cliff_calls) ?? 0) > 0 ? "warn" : undefined) as Tone | undefined, cells: { name: String(m.name), tier: String(m.tier ?? ""), usd_hr: cellOf(m.usd_hr), sc: cellOf(m.sc_per_usd), cache: cellOf(m.cache_pct), cliff: cellOf(m.cliff_calls), action: String(m.action ?? "") } })), sort: { col: "usd_hr", dir: "desc" } },
    ],
  });

  views.push({
    id: "standings", title: "Standings", blocks: [
      { t: "table", id: "kaggle", title: "Competitions", columns: [
        { id: "name", label: "Competition" }, { id: "ours", label: "Ours", fmt: "int", num: true, phone: true }, { id: "leader", label: "Leader", fmt: "int", num: true, phone: true },
        { id: "gap", label: "Gap", fmt: "pct", num: true, phone: true }, { id: "subs", label: "Subs", fmt: "int", num: true }, { id: "prize", label: "Prize", fmt: "usd", num: true },
      ], rows: arr(cost.kaggle).map((k) => ({ id: String(k.slug ?? k.name), cells: { name: String(k.name), ours: cellOf(k.ours), leader: cellOf(k.leader), gap: cellOf(k.gap_pct), subs: cellOf(k.subs), prize: typeof k.prize_usd === "number" ? k.prize_usd : null } })), sort: { col: "gap", dir: "asc" } },
    ],
  });
  return views;
}

export function physicsToBoard(s: O): Board {
  const live = obj(s.live) && obj(s.live.cost) && obj(s.live.ple) ? s.live : null;
  const gsrc = (obj(s.live) && s.live.causal_graph) || s.featureGraph;
  const graph = graphBlock(gsrc);
  return {
    schema: "board/1", id: String(s.board ?? "board"), title: "Physics Control Center", as_of: live?.as_of,
    views: [
      ...liveViews(live, s),
      ...(graph ? [{ id: "causal-graph", title: "Causal Graph", blocks: [graph] }] : []),
      { id: "atlas", title: "Atlas", blocks: [atlasBlock(s)] },
      { id: "decisions", title: "Decisions", blocks: [{ t: "decisions", id: "decisions", items: arr(s.decisions).map((d) => ({
        id: String(d.id), title: String(d.title ?? d.id), status: String(d.status ?? ""), why: String(d.why ?? ""), owner: d.owner, tone: /block/i.test(String(d.status)) ? "bad" as const : undefined,
        actions: arr(d.actions).map((a) => ({ kind: String(a.kind) })),
      })) }] },
    ],
  };
}
