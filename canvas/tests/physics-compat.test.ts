import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { BarsBlock, Block, Board, KpiBlock, NoteBlock, TableBlock } from "../src/desk/board/contract";
import { fmtCell } from "../src/desk/board/contract";
import { toBoard } from "../src/desk/board/compat";
import { Bars, Note } from "../src/desk/board/blocks";

const fixture = JSON.parse(readFileSync(join(import.meta.dirname, "..", "e2e", "fixtures", "physics-live-snapshot.json"), "utf8"));
const board = (s = fixture): Board => toBoard(s, "physics")!;
const view = (b: Board, id: string) => b.views.find((v) => v.id === id)!;
const blk = <T extends Block>(b: Board, v: string, t: string, id?: string) => view(b, v).blocks.find((x) => x.t === t && (id == null || (x as { id?: string }).id === id)) as T;
const withBurn = (burn: Record<string, unknown>) => ({ ...fixture, telemetry: { ...fixture.telemetry, burn: { ...fixture.telemetry.burn, ...burn } } });

describe("physics adapter: views", () => {
  it("builds every view of the north-star board", () => {
    expect(board().views.map((v) => v.id)).toEqual(["overview", "leaderboard", "fleet", "standings", "causal-graph", "atlas", "decisions"]);
    expect(board().title).toBe("Physics Control Center");
  });
  it("without live data only atlas and decisions remain, nothing is invented", () => {
    const { live: _l, ...rest } = fixture; // eslint-disable-line @typescript-eslint/no-unused-vars
    const ids = board(rest).views.map((v) => v.id);
    expect(ids).toEqual(expect.arrayContaining(["atlas", "decisions"]));
    expect(ids).not.toContain("leaderboard");
    expect(ids).not.toContain("causal-graph");
  });
});

describe("overview: runway is its own budget and never green", () => {
  const kpis = () => blk<KpiBlock>(board(), "overview", "kpis").items;
  it("shows the $90k runway KPIs in warn tone when under-burning", () => {
    const k = Object.fromEntries(kpis().map((x) => [x.id, x]));
    for (const id of ["credit", "daily", "pace"]) expect(k[id]!.tone).toBe("warn");
    expect(k.credit!.sub).toContain("$90k");
    expect(k.credit!.sub).toContain("separate from the $5k Stage-1 cap");
    expect(kpis().some((x) => x.tone === "ok")).toBe(false);
  });
  it("counts tasks at or above the threshold and links the leaderboard gap", () => {
    const k = Object.fromEntries(kpis().map((x) => [x.id, x]));
    expect(k.quality).toMatchObject({ value: { v: 1 }, sub: "of 3" });
    expect(k.lbgap!.goto).toBe("leaderboard");
    expect(k.lbgap!.sub).toContain("no submission yet");
  });
  it("opens with the decided action as a banner", () => {
    const b = blk<Block & { t: "banner"; title: string }>(board(), "overview", "banner");
    expect(b.title).toContain("Hold the next sweep");
  });
});

describe("overview: #49 actual spend by track", () => {
  const out = (b = board()) => renderToStaticMarkup(createElement(Bars, { b: blk<BarsBlock>(b, "overview", "bars", "spend") }));
  it("renders actual spend by track and never the stale planned numbers", () => {
    const html = out();
    expect(html).toContain("Actual spend by track");
    expect(html).toContain("PLE (Vertex LLM)");
    expect(html).toContain("$2,692");
    expect(html).toContain("VQCC");
    expect(html).toContain("$23");
    expect(html).toContain("superseded");
    expect(html).not.toContain("$1,897");
    expect(html).not.toContain("1897");
    expect(html).not.toContain("planned");
  });
  it("keeps the credit runway and the Stage-1 cap as separate budgets", () => {
    expect(blk<BarsBlock>(board(), "overview", "bars", "spend").sub).toContain("separate budget from the $5k Stage-1 cap");
  });
  it("falls back to a clearly labelled planned view without actual_by_track", () => {
    const b = blk<BarsBlock>(board(withBurn({ actual_by_track: undefined })), "overview", "bars", "spend");
    expect(b.title).toContain("Planned Stage-1 cap (not actual spend)");
    expect(b.items.every((i) => (i.value as { prov?: string }).prov === "projected")).toBe(true);
  });
});

describe("leaderboard: reference is never on the local axis", () => {
  it("plots only local arms, hollow arms are plotted nowhere", () => {
    const c = blk<Block & { t: "chart"; series: { points: { x: number | null; y: number | null }[] }[]; sub: string }>(board(), "leaderboard", "chart");
    expect(c.sub).toContain("never on this axis");
    expect(c.series).toHaveLength(1);
    expect(c.series[0]!.points).toHaveLength(3);
    expect(c.series[0]!.points[2]).toMatchObject({ x: null, y: null });
  });
  it("shows the leaderboard reference as a separate note, with 'not comparable' and a hollow 'ours'", () => {
    const n = blk<NoteBlock>(board(), "leaderboard", "note", "leaderboard-ref");
    expect(n.sub).toContain("Not comparable");
    expect(n.facts.map((f) => f.label)).toEqual(["#1 on the leaderboard", "Ours (submitted)", "Best local dev · profile-x"]);
    const html = renderToStaticMarkup(createElement(Note, { b: n }));
    expect(html).toContain("0.9421");
    expect(html).toContain("—");
  });
});

describe("hollow cells stay hollow", () => {
  it("tasks and arms tables carry null, never 0", () => {
    const tasks = blk<TableBlock>(board(), "overview", "table", "tasks");
    const t3 = tasks.rows.find((r) => r.id === "task-3")!;
    expect(fmtCell(t3.cells.current!, "num4")).toBe("—");
    const arms = blk<TableBlock>(board(), "leaderboard", "table", "arms");
    expect(fmtCell(arms.rows.find((r) => r.id === "arm-c")!.cells.mean!, "num4")).toBe("—");
  });
  it("a competition with unknown standing shows a dash, not a gap of 0%", () => {
    const k = blk<TableBlock>(board(), "standings", "table", "kaggle");
    expect(fmtCell(k.rows.find((r) => r.id === "comp-b")!.cells.gap!, "pct")).toBe("—");
  });
});
