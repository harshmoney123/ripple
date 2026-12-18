import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { evidenceOf, fmtCell, isBoard, numOf, sortRows, type Board, type Row } from "../src/desk/board/contract";
import { toBoard } from "../src/desk/board/compat";
import { ALL, lensInput, visible, visibleLinks, sharedNeighbours } from "../src/desk/board/atlas/adapter";

const fixture = JSON.parse(readFileSync(join(import.meta.dirname, "..", "e2e", "fixtures", "physics-snapshot.json"), "utf8"));
const REAL = join(homedir(), ".local/state/research-network-kb/live_physics_snapshot.json");

describe("board/1 contract", () => {
  it("a hollow leaf is a dash, never 0", () => {
    expect(fmtCell({ v: null, prov: "unknown" }, "num")).toBe("—");
    expect(fmtCell(null)).toBe("—");
    expect(numOf({ v: null })).toBeNull();
    expect(fmtCell({ v: 0, prov: "measured" }, "int")).toBe("0");
  });
  it("hollow rows always sort last, either direction", () => {
    const rows: Row[] = [{ id: "a", cells: { x: 3 } }, { id: "b", cells: { x: { v: null } } }, { id: "c", cells: { x: 9 } }];
    expect(sortRows(rows, "x", "desc").map((r) => r.id)).toEqual(["c", "a", "b"]);
    expect(sortRows(rows, "x", "asc").map((r) => r.id)).toEqual(["a", "c", "b"]);
  });
  it("any board/1 passes through the shim untouched, and non-boards are refused", () => {
    const b: Board = { schema: "board/1", id: "x", title: "Anything", views: [{ id: "v", title: "V", blocks: [{ t: "kpis", items: [{ id: "k", label: "L", value: 4 }] }] }] };
    expect(isBoard(b)).toBe(true);
    expect(toBoard(b, "x")).toBe(b);
    expect(toBoard({ hello: 1 }, "x")).toBeNull();
    expect(evidenceOf(b.views[0]!)[0]).toMatchObject({ label: "L", value: "4" });
  });
});

describe("physics-snapshot/1 -> board/1 shim", () => {
  it("adapts the committed fixture to atlas + decisions views", () => {
    const b = toBoard(fixture, "physics")!;
    expect(isBoard(b)).toBe(true);
    expect(b.views.map((v) => v.id)).toEqual(expect.arrayContaining(["atlas", "decisions"]));
    const atlas = b.views.find((v) => v.id === "atlas")!.blocks[0]!;
    expect(atlas.t === "atlas" && atlas.items.length).toBe(fixture.atlas.items.length);
  });
  const real = existsSync(REAL) ? JSON.parse(readFileSync(REAL, "utf8")) : null;
  (real ? it : it.skip)("adapts the live publisher output, keeping the two budgets as separate figures", () => {
    const b = toBoard(real, "physics")!;
    expect(b.views.map((v) => v.id)).toEqual(expect.arrayContaining(["overview", "leaderboard", "fleet", "standings", "atlas", "decisions"]));
    const arms = b.views.find((v) => v.id === "leaderboard")!.blocks.find((x) => x.t === "table")!;
    expect(arms.t === "table" && arms.rows.length).toBe(real.live.ple.arms.length);
    const pareto = b.views.find((v) => v.id === "leaderboard")!.blocks.find((x) => x.t === "chart")!;
    // every point with a hollow mean/cost stays hollow (null), never coerced to 0
    if (pareto.t === "chart") pareto.series[0]!.points.forEach((p, i) => { const a = real.live.ple.arms[i]; if (a.mean.v == null) expect(p.y).toBeNull(); });
    expect(evidenceOf(b.views[0]!).length).toBeGreaterThan(0);
  });
});

describe("atlas adapter", () => {
  const b = toBoard(fixture, "physics")!;
  const a = b.views.find((v) => v.id === "atlas")!.blocks[0]!;
  if (a.t !== "atlas") throw new Error("atlas block");
  it("one group narrows items and drops dangling links", () => {
    const g = a.groups[0]!.id;
    const shown = visible(a.items, { group: g, filter: "all" });
    expect(shown.length).toBeGreaterThan(0); expect(shown.every((i) => i.group === g)).toBe(true);
    const ids = new Set(shown.map((i) => i.id));
    expect(visibleLinks(a.links, shown).every((l) => ids.has(l.from) && ids.has(l.to))).toBe(true);
    expect(visible(a.items, ALL).length).toBe(a.items.length);
  });
  it("ring levels follow the layer choice", () => {
    expect(lensInput(a.items, {}, false).levels[0]).toBe("Group");
    expect(lensInput(a.items, {}, true).levels[0]).toBe("Cluster");
  });
  it("shared neighbours need two parents", () => {
    expect(sharedNeighbours(["a", "b"], [{ from: "a", to: "z", relation: "r" }, { from: "b", to: "z", relation: "r" }, { from: "a", to: "y", relation: "r" }])).toEqual(["z"]);
  });
});
