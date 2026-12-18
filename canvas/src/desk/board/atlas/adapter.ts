/**
 * Pure adapter builder for the atlas block: turns generic `AtlasItem`s into an atlas-engine `createAtlasApp`
 * adapter (command menu, Radial/Tree/Wall, metro card, Similar-with-why, Portfolio, Dissect). No DOM, so vitest
 * covers it. Only the engine's public adapter contract is used.
 */
import type { AtlasItem, AtlasLink } from "../contract";

export type Sel = { group: string; filter: string }; // filter: "all" | "flagged" | a cluster id
export const ALL: Sel = { group: "all", filter: "all" };

export const visible = (items: AtlasItem[], s: Sel): AtlasItem[] => items.filter((i) =>
  (s.group === "all" || i.group === s.group) && (s.filter === "all" ? true : s.filter === "flagged" ? i.tone === "bad" : i.cluster === s.filter));
export const visibleLinks = (links: AtlasLink[], shown: AtlasItem[]) => { const ids = new Set(shown.map((i) => i.id)); return links.filter((l) => ids.has(l.from) && ids.has(l.to)); };

export function neighbourhood(id: string, links: AtlasLink[]): string[] {
  const out = new Set([id]);
  for (const l of links) { if (l.from === id) out.add(l.to); else if (l.to === id) out.add(l.from); }
  return [...out];
}
export function sharedNeighbours(ids: string[], links: AtlasLink[]): string[] {
  const hits = new Map<string, Set<string>>();
  for (const l of links) for (const [a, b] of [[l.from, l.to], [l.to, l.from]] as const) if (ids.includes(a) && !ids.includes(b)) (hits.get(b) ?? hits.set(b, new Set()).get(b)!).add(a);
  return [...hits].filter(([, s]) => s.size >= 2).map(([id]) => id);
}

/** One colour per relation so a thread's meaning is readable before any node is tapped. */
export const relationColor = (r: string): string => { const k = [...r].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7); return ["#d7b986", "#9fc5b8", "#c98f86", "#a8a3d6", "#d9c27a", "#86b3d1"][k % 6]!; };

const RUNNING = /running|live|active|in.?progress|wip/i;
export const healthOf = (i: Pick<AtlasItem, "status" | "tone">): "flagged" | "running" | "done" | "idle" =>
  /^DONE/i.test(i.status ?? "") ? "done" : i.tone === "bad" ? "flagged" : RUNNING.test(i.status ?? "") ? "running" : "idle";
export const activityOf = (i: Pick<AtlasItem, "status" | "tone">): number => { const h = healthOf(i); return h === "flagged" ? 0.55 : h === "running" ? 0.75 : 0; };

const PALETTE: [string, string][] = [["#c27c0e", "#ffbf4d"], ["#2b8a93", "#5fd3dc"], ["#c2457a", "#ff86b8"], ["#2f6fd6", "#6ea8ff"], ["#d6453d", "#ff6b5f"], ["#5a9a3a", "#9be36b"], ["#7a5ad6", "#b79cff"], ["#8a8a8a", "#c8c8c8"]];
export interface LensInput { items: (AtlasItem & { path: [string, string][]; sort: number })[]; groups: { id: string; name: string; color: string; night: string; ask: string }[]; levels: string[] }

/** Ring layout: all groups -> group > cluster > kind; one group -> cluster > kind > status. */
export function lensInput(shown: AtlasItem[], groupNames: Record<string, string>, single: boolean): LensInput {
  const nm = (g: string) => groupNames[g] ?? g;
  const items = shown.map((i) => {
    const c: [string, string] = [i.cluster || "—", i.cluster || "Ungrouped"], k: [string, string] = [i.kind, i.kind];
    const st: [string, string] = [(i.status ?? "none").toLowerCase().replace(/\W+/g, "-"), i.status ?? "—"];
    return { ...i, path: single ? [c, k, st] : [[i.group, nm(i.group)], c, k] as [string, string][], sort: 0 };
  });
  const seen = new Map<string, string>();
  for (const i of items) seen.set(i.path[0]![0], i.path[0]![1]);
  const groups = [...seen].sort(([a], [b]) => a.localeCompare(b)).map(([id, name], n) => ({ id, name, color: PALETTE[n % PALETTE.length]![0], night: PALETTE[n % PALETTE.length]![1], ask: name }));
  return { items, groups, levels: single ? ["Cluster", "Kind", "Status", "Node"] : ["Group", "Cluster", "Kind", "Node"] };
}

export type LensItem = LensInput["items"][number] & { sub: string; text: string; m: Record<string, number>; receipt?: string };
export function buildLensItems(input: LensInput, links: AtlasLink[]): LensItem[] {
  const deg = new Map<string, number>();
  for (const l of links) { deg.set(l.from, (deg.get(l.from) ?? 0) + 1); deg.set(l.to, (deg.get(l.to) ?? 0) + 1); }
  return input.items.map((i) => ({ ...i, src: undefined, receipt: i.src, sub: `${i.kind}${i.status ? ` · ${i.status}` : ""}`, text: i.desc ?? "", m: { degree: deg.get(i.id) ?? 0 } }));
}

const escHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export interface LensOpts { input: LensInput; all: AtlasItem[]; links: AtlasLink[]; groups: { id: string; name: string }[]; title: string; haptic?: (k: string) => void }

export function buildLensAdapter(o: LensOpts) {
  const { input, all, links } = o;
  const byId = new Map(all.map((i) => [i.id, i]));
  const adj = new Map<string, Map<string, string>>();
  for (const l of links) {
    (adj.get(l.from) ?? adj.set(l.from, new Map()).get(l.from)!).set(l.to, l.relation);
    (adj.get(l.to) ?? adj.set(l.to, new Map()).get(l.to)!).set(l.from, l.relation);
  }
  const sharedN = (a: AtlasItem, b: AtlasItem) => { const A = adj.get(a.id), B = adj.get(b.id); if (!A || !B) return 0; let n = 0; for (const k of A.keys()) if (B.has(k)) n++; return n; };
  return {
    id: "board-atlas", title: o.title, noun: ["node", "nodes"] as [string, string], caps: false, pretty: "node",
    levels: input.levels, groups: input.groups,
    media: false, panel: "wide", api: null, embedMissing: false, defaultTheme: "dark",
    searchPlaceholder: "Search nodes, clusters, receipts…",
    commandMenu: true, menuPillLabel: "Atlas",
    layouts: ["radial", "tree", "wall"], defaultLayout: "radial", layout: { share: "sqrt" },
    metroCard: true, themes: false,
    tabs: ["track", "similar", "library", "dissect", "portfolio"],
    views: { track: "Node" }, emptyTitle: "No node selected", tapHint: "Tap a node to zoom in on it and its neighbours.",
    lenses: [
      { id: "path", name: "Group" },
      { id: "health", name: "Health", legend: "flagged · running · done · idle", groups: [
        { id: "flagged", name: "Flagged", color: "#d6453d", night: "#ff6b5f", ask: "flagged" },
        { id: "running", name: "Running", color: "#c27c0e", night: "#ffbf4d", ask: "in flight" },
        { id: "done", name: "Done", color: "#5a9a3a", night: "#9be36b", ask: "finished" },
        { id: "idle", name: "Idle", color: "#8a8a8a", night: "#c8c8c8", ask: "waiting" },
      ], of: (t: AtlasItem) => healthOf(t) },
      { id: "degree", name: "Connections", legend: "isolated → hub", key: "degree", bands: ["Isolated", "Linked", "Connected", "Hub"], stops: [[64, 120, 220], [95, 211, 220], [236, 232, 223], [244, 178, 90]] },
    ],
    facets: [
      { id: "flagged", name: "Flagged", group: "Health", test: (t: AtlasItem) => t.tone === "bad" },
      { id: "running", name: "Running", group: "Health", test: (t: AtlasItem) => healthOf(t) === "running" },
      { id: "linked", name: "Has links", group: "Shape", test: (t: AtlasItem) => (adj.get(t.id)?.size ?? 0) > 0 },
    ],
    pins: o.groups.slice(0, 4).map((g) => ({ id: g.id, label: g.name, title: `Only ${g.name}`, test: (t: AtlasItem) => t.group === g.id })),
    radius: () => null, activity: (t: AtlasItem) => activityOf(t),
    hay: (t: LensItem) => ({ title: t.name, author: t.sub, meta: `${t.cluster ?? ""} ${t.kind} ${t.status ?? ""} ${t.owner ?? ""} ${t.receipt ?? ""}`, desc: t.text }),
    scorers: [
      { id: "link", w: 3, score: (a: AtlasItem, b: AtlasItem) => (adj.get(a.id)?.has(b.id) ? 1 : 0), why: (a: AtlasItem, b: AtlasItem) => `linked · ${adj.get(a.id)?.get(b.id) ?? "related"}` },
      { id: "shared", w: 2, score: (a: AtlasItem, b: AtlasItem) => { const n = sharedN(a, b); return n ? Math.min(1, n / 3) : 0; }, why: (a: AtlasItem, b: AtlasItem) => `${sharedN(a, b)} shared neighbour${sharedN(a, b) === 1 ? "" : "s"}` },
      { id: "cluster", w: 1, score: (a: AtlasItem, b: AtlasItem) => (a.cluster && a.cluster === b.cluster ? 1 : 0), why: (a: AtlasItem) => `same cluster · ${a.cluster}` },
      { id: "kind", w: 0.6, score: (a: AtlasItem, b: AtlasItem) => (a.kind === b.kind ? 1 : 0), why: (a: AtlasItem) => `same kind · ${a.kind}` },
      { id: "status", w: 0.6, score: (a: AtlasItem, b: AtlasItem) => (a.status && a.status === b.status ? 1 : 0), why: (a: AtlasItem) => `same status · ${a.status}` },
    ],
    similarFallback: "same neighbourhood", teaseLabel: "Neighbours",
    portfolio: {
      columns: [
        { id: "name", name: "Node", value: (t: AtlasItem) => t.name, sort: (t: AtlasItem) => t.name.toLowerCase() },
        { id: "kind", name: "Kind", value: (t: AtlasItem) => t.kind }, { id: "status", name: "Status", value: (t: AtlasItem) => t.status ?? "" },
        { id: "cluster", name: "Cluster", value: (t: AtlasItem) => t.cluster ?? "" },
        { id: "links", name: "Links", num: true, mono: true, value: (t: AtlasItem & { m?: { degree?: number } }) => t.m?.degree ?? 0 },
        { id: "owner", name: "Owner", value: (t: AtlasItem) => t.owner ?? "" },
      ],
      sort: { col: "links", dir: "desc" },
    },
    dissect: {
      sharedNodes: (items: AtlasItem[]) => sharedNeighbours(items.map((i) => i.id), links),
      crossLinks: (items: AtlasItem[]) => {
        const ids = items.map((i) => i.id), shared = new Set(sharedNeighbours(ids, links));
        return links.filter((l) => (ids.includes(l.from) && shared.has(l.to)) || (ids.includes(l.to) && shared.has(l.from))).map((l) => ({ from: l.from, to: l.to, alpha: 0.9, w: 2, color: "#ffbf4d", relation: l.relation }));
      },
      render: (items: AtlasItem[], { esc = escHtml }: { esc?: (s: string) => string } = {}) => {
        if (!items.length) return `<div class="bd-dx"><h3>Compare nodes</h3><p>Shift-click nodes or tap <b>+ Dissect</b> on a card. Neighbours they share light up.</p></div>`;
        const shared = sharedNeighbours(items.map((i) => i.id), links).map((id) => byId.get(id)).filter((x): x is AtlasItem => !!x);
        const btn = (i: AtlasItem) => `<button type="button" class="bd-go" data-act="go" data-id="${esc(i.id)}">${esc(i.name)}</button>`;
        return `<div class="bd-dx"><h3>${items.length} node${items.length === 1 ? "" : "s"} compared</h3><ul>${items.map((i) => `<li>${btn(i)}<small>${esc(i.kind)} · ${esc(i.status ?? "—")}</small></li>`).join("")}</ul><h4>Shared neighbours <small>${shared.length}</small></h4>${shared.length ? `<ul>${shared.map((s) => `<li>${btn(s)}<small>${esc(s.kind)}</small></li>`).join("")}</ul>` : "<p>Nothing links two of these.</p>"}</div>`;
      },
    },
    itemLinks: (t: AtlasItem) => links.filter((l) => l.from === t.id || l.to === t.id).map((l) => ({ from: l.from, to: l.to, alpha: 0.85, w: 1.8, color: relationColor(l.relation), relation: l.relation })),
    card: (t: AtlasItem, { esc = escHtml }: { esc?: (s: string) => string } = {}) => {
      const it = byId.get(t.id); if (!it) return "";
      const near = neighbourhood(t.id, links).filter((x) => x !== t.id).map((x) => byId.get(x)).filter((x): x is AtlasItem => !!x);
      const f = (label: string, v?: string) => (v ? `<div class="bd-fact"><dt>${esc(label)}</dt><dd>${esc(v)}</dd></div>` : "");
      const rows = f("Status", it.status) + f("Kind", it.kind) + f("Cluster", it.cluster) + f("Owner", it.owner) + f("Next", it.next) + f("Receipt / source", it.src)
        + (near.length ? `<div class="bd-fact"><dt>Linked</dt><dd>${near.map((n, k) => `${k ? " · " : ""}<button type="button" class="bd-go" data-testid="neighbour-link" data-act="go" data-id="${esc(n.id)}">${esc(n.name)}</button>`).join("")}</dd></div>` : "");
      const rel = [...(adj.get(t.id) ?? [])].map(([id, r]) => `<span class="bd-rel" style="--c:${relationColor(r)}">${esc(r)}${byId.get(id) ? ` → ${esc(byId.get(id)!.name)}` : ""}</span>`).join("");
      return `<div class="bd-facts" data-testid="drawer"><dl>${rows}</dl>${rel ? `<div class="bd-rels" aria-label="Relations">${rel}</div>` : ""}<small class="bd-foot">${near.length} linked node${near.length === 1 ? "" : "s"} in focus${it.tone === "bad" ? " · flagged" : ""}</small></div>`;
    },
    rowSub: (t: LensItem) => t.sub,
    onAction: (act: string, el: HTMLElement, ctx: { select(id: string, o?: object): void }) => {
      if (act !== "go" || !el.dataset.id) return false;
      o.haptic?.("touch"); ctx.select(el.dataset.id, { fly: true, view: "track" }); return true;
    },
  };
}
