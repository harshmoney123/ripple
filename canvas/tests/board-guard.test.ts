import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

// The board engine renders `board/1` and nothing else. Domain knowledge lives ONLY in board/compat/.
const ROOT = join(import.meta.dirname, "..", "src", "desk", "board");
const FORBIDDEN = /physics|\bple\b|kaggle|vqcc|santa|squares|cairn|stage-?1|\$90k|dec(ember)? 20|neon|hydrogen|gemma|google|harsha|cliff|pareto|crm\b|climb|falsifier|antibody|opportunity|sci-?fi/i;

function walk(d: string): string[] {
  return readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? (n === "compat" ? [] : walk(p)) : [p]; });
}

describe("board engine is domain-free", () => {
  const files = walk(ROOT).filter((f) => /\.(tsx?|css)$/.test(f));
  it("scans the engine", () => expect(files.length).toBeGreaterThan(8));
  for (const f of files) {
    it(`${relative(ROOT, f)} names no domain`, () => {
      const hits = readFileSync(f, "utf8").split("\n").map((l, i) => [i + 1, l] as const).filter(([, l]) => FORBIDDEN.test(l));
      expect(hits.map(([i, l]) => `${i}: ${l.trim().slice(0, 100)}`)).toEqual([]);
    });
  }
  it("the compat shim is the only place that may", () => {
    expect(readFileSync(join(ROOT, "compat", "physicsSnapshot.ts"), "utf8")).toMatch(/Physics Control Center/);
  });
});
