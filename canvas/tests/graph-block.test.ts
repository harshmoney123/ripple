import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { GraphBlock } from "../src/desk/board/contract";
import { Graph, edgePath, focusSeeds, graphReach, layoutGraph, litFor } from "../src/desk/board/GraphBlock";
import { toBoard } from "../src/desk/board/compat";

const live = JSON.parse(readFileSync(join(import.meta.dirname, "..", "e2e", "fixtures", "physics-live-snapshot.json"), "utf8"));
const graphOf = (): GraphBlock => {
  const b = toBoard(live, "physics")!;
  const v = b.views.find((x) => x.id === "causal-graph")!;
  return v.blocks[0] as GraphBlock;
};
const html = (b: GraphBlock, p: { initialSelected?: string | null; initialFocus?: string | null } = {}) => renderToStaticMarkup(createElement(Graph, { b, ...p }));

const chain: GraphBlock = {
  t: "graph", id: "g", title: "G", columns: [{ id: "a", title: "A" }, { id: "b", title: "B" }, { id: "c", title: "C" }],
  nodes: ["a1", "b1", "c1", "x1"].map((id, i) => ({ id, col: ["a", "b", "c", "a"][i]!, label: id, status: "ok" as const, statusLabel: "ok", summary: `summary ${id}` })),
  edges: [{ from: "a1", to: "b1", tone: "ok" }, { from: "b1", to: "c1", tone: "ok" }], focuses: [{ id: "f", label: "F" }],
};

describe("graph reach / focus / lit", () => {
  it("walks ancestors and descendants, cycle safe", () => {
    const r = graphReach([...chain.edges, { from: "c1", to: "a1", tone: "bad" }], ["b1"]);
    expect([...r.up].sort()).toEqual(["a1", "b1", "c1"]);
    expect([...r.down].sort()).toEqual(["a1", "b1", "c1"]);
  });
  it("selection lights its own path and dims the rest", () => {
    const l = litFor(chain, null, "b1");
    expect([...l.nodes!].sort()).toEqual(["a1", "b1", "c1"]);
    expect(l.nodes!.has("x1")).toBe(false);
  });
  it("no focus and no selection dims nothing", () => expect(litFor(chain, null, null).nodes).toBeNull());
  it("a focus seeds from tagged nodes and tagged edge ends", () => {
    const b: GraphBlock = { ...chain, nodes: chain.nodes.map((n) => (n.id === "x1" ? { ...n, focuses: ["f"] } : n)), edges: [{ from: "a1", to: "b1", tone: "ok", focuses: ["f"] }] };
    expect([...focusSeeds(b, "f")].sort()).toEqual(["a1", "b1", "x1"]);
  });
  it("lays nodes out by column and draws forward and backward cubic curves", () => {
    const L = layoutGraph(chain);
    expect(L.places.get("a1")!.x).toBeLessThan(L.places.get("b1")!.x);
    expect(L.places.get("a1")!.y).not.toBe(L.places.get("x1")!.y);
    expect(edgePath(L.places.get("a1")!, L.places.get("b1")!)).toMatch(/^M[\d.]+ [\d.]+ C/);
    expect(edgePath(L.places.get("b1")!, L.places.get("a1")!)).toMatch(/^M[\d.]+ [\d.]+ C/);
  });
  it("a same-layer edge runs straight down the node centres instead of looping around", () => {
    const a = { n: chain.nodes[0]!, x: 100, y: 0 }, z = { n: chain.nodes[1]!, x: 100, y: 120 };
    const nums = (d: string) => d.match(/-?\d+(\.\d+)?/g)!.map(Number);
    const xs = nums(edgePath(a, z)).filter((_, i) => i % 2 === 0);
    expect(new Set(xs).size).toBe(1); // every control point shares one x: no sideways bulge
  });
});

describe("<Graph>", () => {
  it("renders columns, nodes, edges, focus pills, rankings and the excluded strip", () => {
    const out = html(graphOf());
    expect(out).toContain('data-testid="graph-causal-graph"');
    for (const id of ["cache", "model", "spend", "score", "lb"]) expect(out).toContain(`data-testid="graph-node-${id}"`);
    expect(out).toContain('data-testid="graph-focus-all"');
    expect(out).toContain('data-testid="graph-focus-cost"');
    expect(out).toContain('data-testid="graph-rank-impact"');
    expect(out).toContain('data-testid="graph-excluded"');
    expect(out).toContain("Prompt length");
    expect((out.match(/data-testid="graph-edge"/g) ?? []).length).toBe(4); // the edge to the unknown node is dropped
    expect(out).not.toContain('data-testid="graph-inspector"');
  });
  it("a selected node opens the inline inspector and dims unrelated nodes", () => {
    const out = html(graphOf(), { initialSelected: "spend" });
    expect(out).toContain('data-testid="graph-inspector"');
    expect(out).toContain("Burning at 46% of target.");
    expect(out).toMatch(/data-testid="graph-node-model"[^>]*data-lit="0"|data-lit="0"[^>]*data-testid="graph-node-model"/);
  });
  it("a focus pill is marked pressed", () => {
    const out = html(graphOf(), { initialFocus: "cost" });
    expect(out).toMatch(/aria-pressed="true"[^>]*data-testid="graph-focus-cost"/);
  });
  it("an empty graph says so instead of drawing nothing", () => {
    expect(html({ ...chain, nodes: [], edges: [] })).toContain("No graph data yet.");
  });
});

describe("live.causal_graph -> graph block", () => {
  it("is mapped by the physics adapter into a Causal Graph view", () => {
    const b = toBoard(live, "physics")!;
    expect(b.views.map((v) => v.id)).toContain("causal-graph");
    const g = graphOf();
    expect(g.columns.map((c) => c.id)).toEqual(["inputs", "mechanisms", "outcomes"]);
    expect(g.nodes).toHaveLength(5);
    expect(g.nodes.find((n) => n.id === "cache")!.status).toBe("warn");
  });
  it("drops edges to nodes that do not exist", () => expect(graphOf().edges.some((e) => e.from === "ghost")).toBe(false));
  it("omits the view entirely when the snapshot has no graph", () => {
    const { causal_graph: _g, ...rest } = live.live; // eslint-disable-line @typescript-eslint/no-unused-vars
    expect(toBoard({ ...live, live: rest }, "physics")!.views.map((v) => v.id)).not.toContain("causal-graph");
  });
});
