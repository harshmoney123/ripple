import { describe, expect, it } from "vitest";
import { crystal, parseCommand, parseInput, parseStatus, verbFromText } from "../src/desk/attention/bus";
import { arrange, diffBars, prTier, rank, resolveTarget, step, verdict } from "../src/desk/attention/score";
import type { HqPr, HqSnapshot } from "../src/desk/hqTypes";

const pr = (n: number, over: Partial<HqPr> = {}): HqPr => ({
  repo: "kvnloo/ripple", number: n, title: `PR ${n}`, url: `https://github.com/kvnloo/ripple/pull/${n}`, isDraft: false,
  updatedAt: "2026-12-06T00:00:00Z", ageMin: 30, stream: "ripple", ...over,
});

function snap(over: Partial<HqSnapshot> = {}): HqSnapshot {
  return {
    v: 1, generatedAt: "2026-12-06T00:00:00Z", streams: [],
    summary: { runningThreads: 0, runningWorkers: 0, openPrs: 0, needsKevin: 0, servicesUp: 0, servicesTotal: 0 },
    decidedAction: { kind: "none", title: "", why: "" },
    threads: [], hermes: [], prs: [],
    kanban: { running: [], blocked: [], boards: [] },
    services: [], boards: [], recentCaptures: [], artifacts: [],
    ...over,
  } as unknown as HqSnapshot;
}

const card = (id: string, over: Record<string, unknown> = {}) => ({
  id, title: `card ${id}`, board: "z0live", assignee: "director", status: "running", priority: 0, ageMin: 5, stream: "ripple",
  blockKind: "", reason: "", ownerAction: false, ...over,
});

describe("attention ranking", () => {
  it("stale blocked cards never flood the top; live PRs, agents and artifacts surface above them", () => {
    const stale = Array.from({ length: 35 }, (_, i) => card(`t_stale${String(i).padStart(2, "0")}`, { status: "blocked", ownerAction: true, ageMin: 3000 + i * 60, reason: "Paused: stop all tasks" }));
    const staleErr = Array.from({ length: 10 }, (_, i) => card(`t_err${String(i).padStart(3, "0")}`, { status: "blocked", blockKind: "transient_error", ageMin: 2000 + i, reason: "rate-limited" }));
    const live = card("t_live01", { status: "running", ageMin: 2, pulse: { pulse: "editing hq.ts", milestones: [{ label: "plan", done: true }, { label: "edit", done: false }] } });
    const r = rank(snap({
      prs: [pr(7, { ageMin: 10, visual: { additions: 20, deletions: 4, changedFiles: 1, files: [{ path: "a/b.ts", additions: 20, deletions: 4 }], ci: "pass", reviewDecision: "", mergeable: "" } })],
      kanban: { running: [live], blocked: [...stale, ...staleErr], boards: [] },
      artifacts: [{ id: "artifact:a", kind: "render", title: "shot", source: "x.png", thumb: "data:", w: 10, h: 10, ageMin: 5, updatedAt: "" }],
    } as never));
    expect(r.some((i) => i.id.startsWith("card:t_stale") || i.id.startsWith("card:t_err"))).toBe(false);
    expect(r.map((i) => i.id)).toEqual(expect.arrayContaining(["pr:kvnloo/ripple#7", "card:t_live01", "artifact:a"]));
    expect(r.every((i) => i.tier !== 1)).toBe(true);
  });

  it("a genuinely current owner decision still ranks first; a day-old errored card drops out of tier 2", () => {
    const r = rank(snap({
      kanban: { running: [], boards: [], blocked: [
        card("t_now001", { status: "blocked", ownerAction: true, ageMin: 30, reason: "approve deploy" }),
        card("t_err_new", { status: "blocked", blockKind: "capability", ageMin: 120, reason: "tool error" }),
        card("t_err_old", { status: "blocked", blockKind: "capability", ageMin: 25 * 60, reason: "tool error" }),
      ] },
    } as never));
    expect(r.map((i) => [i.id, i.tier])).toEqual([["card:t_now001", 1], ["card:t_err_new", 2]]);
  });

  it("orders the five tiers: needs-you > failed > fresh > live > quiet", () => {
    const s = snap({
      prs: [
        pr(1, { ageMin: 4000 }), // quiet
        pr(2, { visual: { additions: 3, deletions: 1, changedFiles: 1, files: [], ci: "fail", reviewDecision: "", mergeable: "" } }), // failed
        pr(3, { visual: { additions: 30, deletions: 2, changedFiles: 2, files: [], ci: "pass", reviewDecision: "", mergeable: "" } }), // fresh
        pr(4, { visual: { additions: 3, deletions: 1, changedFiles: 1, files: [], ci: "pending", reviewDecision: "", mergeable: "" } }), // live
      ],
      kanban: { running: [], blocked: [card("t_aaaaaa", { status: "blocked", ownerAction: true, reason: "approve deploy" })], boards: [] },
    } as never);
    const r = rank(s);
    expect(r.map((i) => i.tier)).toEqual([1, 2, 3, 4, 5]);
    expect(r[0]!.id).toBe("card:t_aaaaaa");
    expect(r.map((i) => i.id).slice(1)).toEqual(["pr:kvnloo/ripple#2", "pr:kvnloo/ripple#3", "pr:kvnloo/ripple#4", "pr:kvnloo/ripple#1"]);
  });

  it("is deterministic and a tier can never be outranked by freshness or bonuses", () => {
    const s = snap({
      prs: [pr(9, { ageMin: 0, visual: { additions: 99999, deletions: 99999, changedFiles: 900, files: [], ci: "pass", reviewDecision: "", mergeable: "" } })],
      services: [{ id: "x", name: "X", status: "down", detail: "", url: "" }],
    } as never);
    const a = rank(s), b = rank(structuredClone(s));
    expect(a).toEqual(b);
    expect(a[0]!.id).toBe("svc:x");
  });

  it("puts fresh artifacts and the S22 live frame in tier 3; stale renders go quiet", () => {
    const art = (id: string, kind: string, ageMin: number) => ({ id, kind, title: id, source: "x.png", thumb: "data:", w: 10, h: 10, ageMin, updatedAt: "" });
    const r = rank(snap({ artifacts: [art("artifact:a", "render", 5), art("device:s22", "device", 0), art("artifact:b", "render", 600)] } as never));
    expect(r.map((i) => [i.id, i.tier])).toEqual([["device:s22", 3], ["artifact:a", 3], ["artifact:b", 5]]);
  });

  it("prTier reads review decisions, conflicts and drafts", () => {
    expect(prTier(pr(1, { visual: { additions: 0, deletions: 0, changedFiles: 0, files: [], ci: "pass", reviewDecision: "CHANGES_REQUESTED", mergeable: "" } })).tier).toBe(1);
    expect(prTier(pr(1, { visual: { additions: 0, deletions: 0, changedFiles: 0, files: [], ci: "pass", reviewDecision: "", mergeable: "CONFLICTING" } })).tier).toBe(2);
    expect(prTier(pr(1, { isDraft: true, ageMin: 10 })).tier).toBe(4);
    expect(prTier(pr(1, { isDraft: true, ageMin: 9000 })).tier).toBe(5);
  });

  it("arrange/step: focus, pins and dismissals shape the stage", () => {
    const items = rank(snap({ prs: [pr(1), pr(2, { ageMin: 60 }), pr(3, { ageMin: 90 })] } as never));
    const ids = items.map((i) => i.id);
    expect(arrange(items).spotlight!.id).toBe(ids[0]);
    const a = arrange(items, { focusId: ids[2], pinned: [ids[0]!], dismissed: new Set([ids[1]!]) });
    expect(a.spotlight!.id).toBe(ids[2]);
    expect(a.pinned.map((i) => i.id)).toEqual([ids[0]]);
    expect(a.rest).toEqual([]);
    expect(step(items, ids[2], 1)).toBe(ids[0]);
    expect(step(items, ids[0], -1)).toBe(ids[2]);
  });

  it("resolveTarget understands spoken references", () => {
    const items = rank(snap({ prs: [pr(26, { title: "Command HQ" }), pr(7, { repo: "kvnloo/elements", title: "Mobile shell" })], kanban: { running: [card("t_9ef2a912")], blocked: [], boards: [] } } as never));
    expect(resolveTarget(items, "PR 26")).toBe("pr:kvnloo/ripple#26");
    expect(resolveTarget(items, "elements #7")).toBe("pr:kvnloo/elements#7");
    expect(resolveTarget(items, "show t_9ef2a912")).toBe("card:t_9ef2a912");
    expect(resolveTarget(items, "the mobile shell")).toBe("pr:kvnloo/elements#7");
    expect(resolveTarget(items, "zzz")).toBeNull();
  });
});

describe("glanceable visuals", () => {
  it("diffBars uses a log scale and splits add/del share", () => {
    const b = diffBars([{ path: "a/big.ts", additions: 4000, deletions: 0 }, { path: "b/small.ts", additions: 5, deletions: 5 }]);
    expect(b[0]!.name).toBe("big.ts");
    expect(b[0]!.addH).toBe(1);
    expect(b[1]!.addH).toBeCloseTo(b[1]!.delH, 3);
    expect(b[1]!.addH + b[1]!.delH).toBeGreaterThan(0.2); // not flattened by the giant file
  });

  it("verdict is one glance", () => {
    expect(verdict(pr(1, { visual: { additions: 1, deletions: 0, changedFiles: 1, files: [], ci: "pass", reviewDecision: "", mergeable: "MERGEABLE" } })).text).toBe("ship it");
    expect(verdict(pr(1, { visual: { additions: 1, deletions: 0, changedFiles: 1, files: [], ci: "fail", reviewDecision: "", mergeable: "" } })).tone).toBe("bad");
    expect(verdict(pr(1)).text).toBe("…");
  });
});

describe("input bus", () => {
  it("validates untrusted details", () => {
    expect(parseInput({ source: "t3", text: "show pr 26" })).toMatchObject({ source: "t3", text: "show pr 26", final: false });
    expect(parseInput({ text: "  " })).toBeNull();
    expect(parseInput({ source: "evil", text: "x" })!.source).toBe("typed");
    expect(parseStatus({ phase: "hearing", level: 7 })!.level).toBe(1);
    expect(parseStatus({ phase: "nope" })).toBeNull();
    expect(parseCommand({ verb: "zoom", level: "detail" })).toEqual({ verb: "zoom", level: "detail", target: undefined, board: undefined });
    expect(parseCommand({ verb: "rm -rf" })).toBeNull();
  });

  it("crystallizes ghost → translucent → solid as confidence rises", () => {
    expect(crystal({ final: false })).toBe("ghost");
    expect(crystal({ final: false, confidence: 0.6 })).toBe("translucent");
    expect(crystal({ final: true, confidence: 0.9 })).toBe("solid");
    expect(crystal({ final: true, confidence: 0.5 })).toBe("ghost");
    expect(crystal({}, true)).toBe("solid");
  });

  it("maps free utterances to verbs", () => {
    expect(verbFromText("what's next")).toEqual({ verb: "spotlight_next_attention" });
    const d = verbFromText("show me the diff for PR 26")!;
    expect(d.verb).toBe("open_diff");
    expect(d.target).toMatch(/pr 26$/);
    expect(verbFromText("focus on ripple 26")).toEqual({ verb: "focus_card", target: "ripple 26" });
    expect(verbFromText("dismiss the render")).toEqual({ verb: "dismiss_card", target: "the render" });
    expect(verbFromText("zoom out")).toEqual({ verb: "zoom", level: "overview" });
    expect(verbFromText("hello there")).toBeNull();
  });
});
