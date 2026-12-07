/**
 * Taku × Orbitals integration powered by real `@kvnloo/orbitals` v0.3.0 (vendored from commit `72e6d19`).
 *
 * Exports:
 *  - `TAKU_ORBITALS_THEME`: authentic Taku Pearl light-glass theme for `@kvnloo/orbitals`
 *  - `TAKU_ORBITALS_LANES`: 7 BYO model lanes + Socratic Council + UIAutomator2 across all 5 role rings
 *  - `takuOrbitalsScenario`: deterministic 40s scripted call driving both v1 blackboard & v2 context board
 *  - `takuOrbitalsBus`: synchronous control channel so `window.__takuFilm` can seek & switch orb families frame-exactly
 *  - `TakuOrbitalsView`: re-exported React view mounting real `mountLanesPanel`
 */
import {
  cardKind,
  contextBoard,
  contextTimeline,
  createScenario,
  registerOrbAdapter,
  theme as resolveOrbitalsTheme,
  type ContextEvent,
  type LaneConfig,
  type OrbitalsScenario,
  type OrbitalsTheme,
  type OrbFamilyName,
  type ScenarioOp,
} from "./vendor/orbitals/orbitals.js";
import { jarvisOrbAdapter, jarvisRenderer } from "./vendor/orbitals/jarvis-orb.js";

let jarvisRegistered = false;

/**
 * Register the real Three.js WebGL `jarvis-orb` adapter from `@kvnloo/orbitals` on boot.
 * Falls back gracefully to the core vector build only when WebGL is unavailable (e.g. Node/Vitest).
 */
export function registerJarvisWebGLOrb(): "webgl" | "vector" {
  if (!jarvisRegistered) {
    registerOrbAdapter("jarvis-orb", jarvisOrbAdapter);
    jarvisRegistered = true;
  }
  return jarvisRenderer();
}

// Register immediately on module load so every `jarvis-orb` mount uses the real WebGL clay-pinching orb.
registerJarvisWebGLOrb();

export type OrbFamily = OrbFamilyName;

export const ORB_FAMILIES: readonly { id: OrbFamily; label: string; blurb: string }[] = [
  { id: "thinking-orbs", label: "Thinking Orbs", blurb: "Ink ribbons on Taku Pearl" },
  { id: "ice-orb", label: "Ice Orb", blurb: "Frosted glass sphere + specks" },
  { id: "jarvis-orb", label: "Jarvis Orb", blurb: "Iridescent morphing sub-orbs" },
];

/** Authentic Taku Pearl light-glass theme for `@kvnloo/orbitals` and `@kvnloo/orbitals/elements`. */
export const TAKU_ORBITALS_THEME: OrbitalsTheme = {
  name: "taku",
  label: "Taku Pearl",
  blurb: "Bright pearl-sky glass, crisp dark ink, Taku coral accent, distinct BYO provider hues.",
  bg: "#f4f6f9",
  panel: "#ffffff",
  fg: "#1b1b1b",
  muted: "#666b74",
  faint: "#e2e6ee",
  border: "rgba(27,27,27,0.12)",
  accent: "#ff713e",
  ok: "#2a9d5c",
  warn: "#d97706",
  bad: "#dc2626",
  info: "#005fb9",
  lock: "#7c3aed",
  orbNear: "#1b1b1b",
  orbFar: "#dce3ec",
  orbStyle: "lines",
  glow: null,
  roles: {
    fast: "#0f9d7a",
    small: "#005fb9",
    large: "#ff713e",
    council: "#7c3aed",
    agent: "#c2410c",
  },
  providers: {
    local: "#0f9d7a",
    anthropic: "#ff713e",
    openai: "#168a53",
    google: "#005fb9",
    hermes: "#b45309",
    groq: "#d97706",
    opencode: "#7c3aed",
    multi: "#7c3aed",
  },
  planet: "sphere",
  trackDash: "2 5",
  trailStyle: "dots",
  track: 0.45,
  motion: {
    split: 1.15,
    decay: 6.4,
    freq: 8.5,
    trail: 7,
    trailDt: 0.055,
    pulse: 5.5,
    ease: 0.44,
  },
};

/** Returns a Taku Pearl theme tuned for the active orb adapter (adds a smoked lens for light-bodied orbs). */
export function takuThemeForOrb(orb: OrbFamily): OrbitalsTheme {
  if (orb === "ice-orb") {
    return resolveOrbitalsTheme({
      ...TAKU_ORBITALS_THEME,
      orb: "ice-orb",
      orbBackdrop: { color: "#101c2e", a: 0.8 },
    });
  }
  if (orb === "jarvis-orb") {
    return resolveOrbitalsTheme({
      ...TAKU_ORBITALS_THEME,
      orb: "jarvis-orb",
      orbBackdrop: { color: "#0b1224", a: 0.52 },
    });
  }
  return resolveOrbitalsTheme({ ...TAKU_ORBITALS_THEME, orb: "thinking-orbs", orbBackdrop: null });
}

/** 7 BYO model lanes + Socratic Council + UIAutomator2 orbiting in concentric role rings. */
export const TAKU_ORBITALS_LANES: readonly LaneConfig[] = [
  { id: "fast-npu", role: "fast", model: "lfm3-1.7b", label: "LFM3-1.7B", provider: "local", billing: "free", effort: "min", since: 4.2 },
  { id: "fast-jev", role: "fast", model: "jev-systemone", label: "Jev 267.6ms", provider: "local", billing: "free", effort: "min", since: 4.5 },
  { id: "small-haiku", role: "small", model: "claude-haiku-4-5", label: "Claude Haiku 4.5", provider: "anthropic", billing: "subscription", effort: "min", since: 4.9 },
  { id: "small-flash", role: "small", model: "gemini-3-flash", label: "Gemini 3 Flash", provider: "google", billing: "free", effort: "min", since: 5.3 },
  { id: "large-codex", role: "large", model: "gpt-5.2", label: "GPT-5.2 Codex", provider: "openai", billing: "subscription", effort: "high", since: 5.8 },
  { id: "large-opus", role: "large", model: "claude-opus-5-5", label: "Claude Opus", provider: "anthropic", billing: "subscription", effort: "high", since: 6.2 },
  { id: "large-gemini", role: "large", model: "gemini-3-pro", label: "Gemini 3 Pro", provider: "google", billing: "subscription", effort: "high", since: 6.6 },
  { id: "council-socratic", role: "council", model: "socratic-council", label: "Socratic Council", provider: "multi", billing: "subscription", effort: "max", since: 18.6 },
  { id: "agent-uia2", role: "agent", model: "uiautomator2", label: "UIAutomator2", provider: "hermes", billing: "free", effort: "max", since: 26.4 },
];

const LANE_MAP = Object.fromEntries(TAKU_ORBITALS_LANES.map((l) => [l.id, l]));

export const TAKU_ORBITALS_MOMENTS = {
  listen: 2.4,
  peel: 7.4,
  conclusions: 14.8,
  council: 24.4,
  needsYou: 29.8,
  resolved: 36.2,
} as const;

export const TAKU_ORBITALS_BEATS: readonly { id: keyof typeof TAKU_ORBITALS_MOMENTS; label: string; t: number }[] = [
  { id: "listen", label: "01 Listen", t: TAKU_ORBITALS_MOMENTS.listen },
  { id: "peel", label: "02 Fan-Out", t: TAKU_ORBITALS_MOMENTS.peel },
  { id: "conclusions", label: "03 Board v2", t: TAKU_ORBITALS_MOMENTS.conclusions },
  { id: "council", label: "04 Council", t: TAKU_ORBITALS_MOMENTS.council },
  { id: "needsYou", label: "05 Needs You", t: TAKU_ORBITALS_MOMENTS.needsYou },
  { id: "resolved", label: "06 Receipt", t: TAKU_ORBITALS_MOMENTS.resolved },
];

function buildTakuOrbitalsScenario(): OrbitalsScenario & {
  events: ContextEvent[];
  timeline: ReturnType<typeof contextTimeline>;
} {
  const ops: ScenarioOp[] = [];
  const events: ContextEvent[] = [];

  const op = (at: number, fn: ScenarioOp[1]) => ops.push([at, fn]);
  const ev = (at: number, e: Omit<ContextEvent, "at">) => events.push({ at, ...e });

  const work = (at: number, laneId: string, slot: string) => {
    const l = LANE_MAP[laneId]!;
    ev(at, { type: "work", slot, lane: laneId, role: l.role, label: l.label });
    op(at, (b) => {
      b.setLane(laneId, "thinking", { epoch: b.epoch });
    });
  };

  const evidence = (
    at: number,
    laneId: string,
    slot: string,
    claim: string,
    text: string,
    confidence: number,
    more: {
      detail?: string;
      verified?: boolean;
      corrects?: string;
      say?: string;
      v1verify?: string;
      v1correct?: string;
      v1disputes?: string;
    } = {},
  ) => {
    const l = LANE_MAP[laneId]!;
    ev(at, {
      type: "evidence",
      slot,
      lane: laneId,
      role: l.role,
      label: l.label,
      claim,
      text,
      detail: more.detail,
      confidence,
      verified: more.verified,
      corrects: more.corrects,
      say: more.say,
    });
    op(at, (b, id) => {
      if (more.v1verify && id[more.v1verify] != null) {
        b.verify(id[more.v1verify]!, { author: laneId });
        b.setLane(laneId, "verified", { epoch: b.epoch });
        return;
      }
      if (more.v1correct && id[more.v1correct] != null) {
        id[`${slot}:${claim}`] = b.correct(id[more.v1correct]!, { author: laneId, text, confidence });
        b.setLane(laneId, "corrected", { epoch: b.epoch });
        return;
      }
      const disputes = more.v1disputes && id[more.v1disputes] != null ? id[more.v1disputes] : undefined;
      id[`${slot}:${claim}:${laneId}`] = b.write({ author: laneId, text, confidence, epoch: b.epoch, disputes });
      b.setLane(laneId, "answered", { epoch: b.epoch });
    });
  };

  // --- Beat 1 (0–4s): Listening ---
  ev(0.6, { type: "topic", id: "morning-brief", title: "Morning Flight · PR #89 · Bridge" });
  ev(0.8, { type: "ask", id: "q1", text: "Check my flight, triage PR #89, and check if the bridge is safe." });

  // --- Beat 2 (4–10s): Models peel off the voice orb into concentric orbital lanes ---
  ev(4.2, { type: "slot", id: "flight", question: "Is flight UA 1842 on time?", label: "Flight UA 1842", tag: "Flight UA 1842" });
  ev(4.5, { type: "slot", id: "pr89", question: "Is PR #89 ready to ship?", label: "PR #89 Triage", tag: "PR #89" });
  ev(4.8, { type: "slot", id: "bridge", question: "Is the z0live Display-0 bridge safe?", label: "Bridge Display-0 Guard", tag: "Bridge Safety" });

  work(4.3, "fast-npu", "flight");
  work(4.6, "fast-jev", "pr89");
  work(5.0, "small-haiku", "flight");
  work(5.4, "small-flash", "bridge");
  work(5.9, "large-codex", "pr89");
  work(6.3, "large-opus", "bridge");
  work(6.7, "large-gemini", "flight");

  // Fast local drafts land first (stay in lane chips until backed/verified)
  evidence(6.8, "fast-npu", "flight", "ua1842-ontime", "UA 1842 on time · Gate B14", 0.58, {
    detail: "SFO → NRT · Boarding 10:15 · On-device calendar + airline cache",
  });
  evidence(7.5, "fast-jev", "pr89", "pr89-green", "PR #89 checks green (14/14); mobile padding tweak queued", 0.61, {
    detail: "System-One router 267.6ms · CI matrix verified",
  });
  evidence(8.6, "small-flash", "bridge", "bridge-v1", "Bridge active; policy flag enables Display-0 guard", 0.54, {
    detail: "Checked /v1/mirror status route",
  });

  // --- Beat 3 (10–18s): Context Board v2 promotes crisp conclusions (1 card per question) ---
  evidence(10.2, "small-haiku", "flight", "ua1842-ontime", "UA 1842 on time · Gate B14", 0.72, {
    detail: "Boarding 10:15 · Security wait 9m",
  });
  evidence(11.4, "large-gemini", "flight", "ua1842-ontime", "UA 1842 on time · Gate B14", 0.94, {
    detail: "Boarding 10:15 · Gate B14 confirmed across 3 lanes",
    verified: true,
    v1verify: "flight:ua1842-ontime:fast-npu",
  });

  work(11.6, "small-haiku", "pr89");
  evidence(12.2, "small-haiku", "pr89", "pr89-green", "PR #89 checks green (14/14); mobile padding tweak queued", 0.74, {
    detail: "Typecheck, unit, and Playwright desktop pass",
  });
  evidence(13.4, "large-codex", "pr89", "pr89-green", "PR #89 checks green (14/14); mobile padding tweak queued", 0.93, {
    detail: "3 backers · Ready once Display 2 padding check lands",
    verified: true,
    v1verify: "pr89:pr89-green:fast-jev",
  });

  work(13.8, "large-codex", "bridge");
  evidence(14.5, "large-codex", "bridge", "bridge-v1", "Bridge active; policy flag enables Display-0 guard", 0.76, {
    detail: "2 backers · Waiting on Opus deep audit",
  });

  // Voice reads board & speaks crisp summary of concluded slots
  ev(14.8, { type: "read" });
  ev(15.0, { type: "speak", ids: ["flight", "pr89", "bridge"] });
  ev(17.8, { type: "heard", ids: ["flight", "pr89", "bridge"] });

  // --- Beat 4 (18–26s): Disagreement & Socratic Council -> CHANGED card ---
  evidence(18.4, "large-opus", "bridge", "bridge-edge", "Cold-boot status omits displayId; must fail closed as DISPLAY_0_GUARDED", 0.84, {
    detail: "Disputes GPT-5.2 Codex policy-only check",
    v1disputes: "bridge:bridge-v1:large-codex",
  });

  op(18.8, (b) => {
    b.convene({ id: "c-d0", topic: "Display-0 fail-closed guard edge case", seats: ["large-codex", "large-opus", "large-gemini"], rounds: 2 });
    b.setLane("council-socratic", "thinking", { epoch: b.epoch });
    b.setLane("large-codex", "thinking", { epoch: b.epoch });
    b.setLane("large-opus", "thinking", { epoch: b.epoch });
    b.setLane("large-gemini", "thinking", { epoch: b.epoch });
  });
  work(19.2, "council-socratic", "bridge");
  op(20.4, (b) => b.round(1));
  op(22.0, (b) => b.round(2));

  // Socratic Council reaches verdict; Opus + Codex + Gemini back the verified fail-closed fix
  op(23.4, (b) => {
    b.verdict();
    b.write({
      author: "council-socratic",
      kind: "verdict",
      text: "Council verdict (3-0): fail closed on displayId === 0 or missing with DISPLAY_0_GUARDED.",
      confidence: 0.97,
      status: "verified",
      epoch: b.epoch,
      seats: ["large-codex", "large-opus", "large-gemini"],
      rounds: 2,
    });
    b.setLane("council-socratic", "verified", { epoch: b.epoch });
  });

  evidence(23.6, "large-opus", "bridge", "bridge-v2", "Fail-closed guard verified: Display 0 refused (DISPLAY_0_GUARDED)", 0.96, {
    detail: "Socratic Council 3-0 · Rejects displayId === 0 & unknown slots",
    verified: true,
    corrects: "bridge-v1",
    say: "Correction on the bridge: Socratic Council caught a cold-boot edge case — Display 0 is now strictly refused fail-closed.",
    v1correct: "bridge:bridge-v1:large-codex",
  });
  evidence(24.2, "large-codex", "bridge", "bridge-v2", "Fail-closed guard verified: Display 0 refused (DISPLAY_0_GUARDED)", 0.94, {
    detail: "Socratic Council 3-0 · Rejects displayId === 0 & unknown slots",
    verified: true,
  });
  evidence(24.6, "large-gemini", "bridge", "bridge-v2", "Fail-closed guard verified: Display 0 refused (DISPLAY_0_GUARDED)", 0.95, {
    detail: "Socratic Council 3-0 · Rejects displayId === 0 & unknown slots",
    verified: true,
  });

  ev(24.8, { type: "read" });
  ev(24.9, { type: "speak", ids: ["bridge"] });
  ev(26.1, { type: "heard", ids: ["bridge"] });

  // --- Beat 5 (26–34s): NEEDS YOU pins on top + UIAutomator2 runs on Display 2 ---
  ev(26.4, {
    type: "decision",
    id: "pad-fix",
    text: "Run mobile padding fix on Display 2?",
    actions: ["Run in Background", "Later"],
    lane: "agent-uia2",
    role: "agent",
  });
  op(26.4, (b) => {
    b.closeCouncil();
    b.setLane("agent-uia2", "thinking", { epoch: b.epoch });
    b.write({
      author: "agent-uia2",
      text: "Ready on Display 2 (Display 0 protected): apply mobile padding fix for PR #89.",
      confidence: 0.88,
      epoch: b.epoch,
    });
  });
  ev(26.6, { type: "read" });
  ev(26.8, { type: "speak", ids: ["pad-fix"] });
  ev(28.8, { type: "heard", ids: ["pad-fix"] });

  // UIAutomator2 background execution telemetry on Display 2
  op(29.4, (b) => {
    b.write({
      author: "agent-uia2",
      kind: "progress",
      progress: 0.38,
      text: "Display 2 · UIAutomator2 inspecting 390×844 safe-area padding",
      confidence: 0.9,
      epoch: b.epoch,
    });
  });
  op(31.6, (b) => {
    b.write({
      author: "agent-uia2",
      kind: "progress",
      progress: 0.78,
      text: "Display 2 · Padding patch applied, running screenshot diff",
      confidence: 0.94,
      epoch: b.epoch,
    });
  });

  // --- Beat 6 (34–40s): Verified receipt & clean resolution ---
  ev(34.2, { type: "resolve", id: "pad-fix", choice: "Run in Background" });
  ev(34.4, { type: "slot", id: "receipt", question: "Display 2 background action receipt", label: "Display 2 Receipt", tag: "Verified Receipt" });
  evidence(34.6, "agent-uia2", "receipt", "d2-done", "Display 2 padding fix verified · Display 0 untouched", 0.97, {
    detail: "UIAutomator2 receipt #uia2-89 · 0px overflow on 390×844",
    verified: true,
  });
  evidence(35.2, "large-opus", "receipt", "d2-done", "Display 2 padding fix verified · Display 0 untouched", 0.98, {
    detail: "UIAutomator2 receipt #uia2-89 · 0px overflow on 390×844",
    verified: true,
  });
  op(34.8, (b) => {
    b.write({
      author: "agent-uia2",
      kind: "progress",
      progress: 1,
      text: "Display 2 verified receipt · mobile padding clean, Display 0 untouched.",
      confidence: 0.98,
      status: "verified",
      epoch: b.epoch,
    });
    b.setLane("agent-uia2", "verified", { epoch: b.epoch });
  });
  ev(35.4, { type: "read" });
  ev(35.6, { type: "speak", ids: ["receipt"] });
  ev(38.0, { type: "heard", ids: ["receipt"] });

  // Cleanly retire helper lanes & keep notes at call end
  op(38.4, (b) => {
    for (const id of ["fast-npu", "fast-jev", "small-haiku", "small-flash", "council-socratic"]) {
      b.setLane(id, "retired", { epoch: b.epoch });
    }
  });
  ev(38.8, { type: "end", keep: true });

  const base = createScenario({
    id: "taku-morning-brief",
    title: "Taku × Orbitals · Multi-Model Voice Call",
    blurb: "7 BYO models + Socratic Council + UIAutomator2 orbiting the Taku voice orb with Context Board v2.",
    duration: 40,
    theme: TAKU_ORBITALS_THEME,
    limit: 12,
    lanes: [...TAKU_ORBITALS_LANES],
    call: [
      [0, "idle"],
      [0.8, "listening", { heard: "Check my flight, triage PR #89, and check if the bridge is safe.", heardAt: 0.9, cps: 20 }],
      [4.1, "dispatching"],
      [5.5, "thinking"],
      [15.0, "answered", { said: "UA 1842 is on time at Gate B14, and PR 89 is green across 14 checks.", saidAt: 15.0 }],
      [18.4, "conflict", { said: "Hold on — Opus spotted a Display-0 cold-boot race. Convening Socratic Council.", saidAt: 18.6 }],
      [20.2, "council", { said: "Socratic Council debating fail-closed Display-0 guard across 3 frontier seats.", saidAt: 20.4 }],
      [24.9, "corrected", { said: "Correction: Display 0 is now strictly refused fail-closed with DISPLAY_0_GUARDED.", saidAt: 24.9 }],
      [26.8, "answered", { said: "Want me to run the mobile padding fix on Display 2 in the background?", saidAt: 26.8 }],
      [29.4, "working", { said: "Running UIAutomator2 on Display 2 while Display 0 stays completely clear.", saidAt: 29.4 }],
      [35.6, "verified", { said: "Done — Display 2 receipt verified, mobile padding clean, Display 0 untouched.", saidAt: 35.6 }],
      [38.8, "idle", { said: "Kept verified brief to your Taku Feed.", saidAt: 38.8 }],
    ],
    ops,
    captions: [
      [0, "Taku voice orb ready"],
      [0.8, "Listening · multi-part brief"],
      [4.2, "7 BYO models peel off into concentric role rings"],
      [10.2, "Context Board v2: agreement adds dots, not clutter"],
      [18.4, "Disagreement detected · Socratic Council convenes"],
      [23.6, "CHANGED card: old draft struck, fail-closed guard verified"],
      [26.4, "NEEDS YOU pins on top · UIAutomator2 launches on Display 2"],
      [34.6, "Verified Display 2 receipt · Display 0 untouched"],
      [38.8, "Session kept to Taku Feed"],
    ],
    moments: { ...TAKU_ORBITALS_MOMENTS },
  });

  const timeline = contextTimeline(events, { cap: 5, fadeAfter: 20 });

  return {
    ...base,
    events,
    timeline,
    viewAt(t: number) {
      return { ...base.viewAt(t), context: timeline };
    },
  };
}

export const takuOrbitalsScenario = buildTakuOrbitalsScenario();

// ============================================================================
// Phone-Infinity V5 Contextual Ephemeral Check Scenario (100% Plain English)
// ============================================================================

export const TAKU_PHONE_MODEL_COUNT = 5 as const;

/** Five plain-English contextual helpers + Panel (zero tech jargon, zero unrelated cards). */
export const TAKU_PHONE_ORBITALS_LANES: readonly LaneConfig[] = [
  { id: "fast-quick", role: "fast", model: "quick-check", label: "Quick check", provider: "local", billing: "free", effort: "min", since: 3.6 },
  { id: "small-layout", role: "small", model: "layout-check", label: "Layout check", provider: "anthropic", billing: "subscription", effort: "min", since: 4.1 },
  { id: "small-lock", role: "small", model: "lock-check", label: "Lock check", provider: "google", billing: "free", effort: "min", since: 4.6 },
  { id: "large-deep", role: "large", model: "deep-check", label: "Deep check", provider: "openai", billing: "subscription", effort: "high", since: 5.1 },
  { id: "large-second", role: "large", model: "second-opinion", label: "Second opinion", provider: "anthropic", billing: "subscription", effort: "high", since: 5.6 },
  { id: "council-panel", role: "council", model: "review", label: "Cross-check", provider: "multi", billing: "subscription", effort: "max", since: 18.8 },
];

const PHONE_LANE_MAP = Object.fromEntries(TAKU_PHONE_ORBITALS_LANES.map((l) => [l.id, l]));

export const TAKU_PHONE_ORBITALS_MOMENTS = {
  listen: 2.0,
  fiveModels: 7.4,
  conclusions: 14.8,
  changed: 26.4,
  needsYou: 31.2,
  resolved: 35.8,
} as const;

function buildTakuPhoneOrbitalsScenario(): OrbitalsScenario & {
  events: ContextEvent[];
  timeline: ReturnType<typeof contextTimeline>;
} {
  const ops: ScenarioOp[] = [];
  const events: ContextEvent[] = [];

  const op = (at: number, fn: ScenarioOp[1]) => ops.push([at, fn]);
  const ev = (at: number, e: Omit<ContextEvent, "at">) => events.push({ at, ...e });

  const work = (at: number, laneId: string, slot: string) => {
    const l = PHONE_LANE_MAP[laneId]!;
    ev(at, { type: "work", slot, lane: laneId, role: l.role, label: l.label });
    op(at, (b) => {
      b.setLane(laneId, "thinking", { epoch: b.epoch });
    });
  };

  const evidence = (
    at: number,
    laneId: string,
    slot: string,
    claim: string,
    text: string,
    confidence: number,
    more: {
      detail?: string;
      verified?: boolean;
      corrects?: string;
      say?: string;
      v1verify?: string;
      v1correct?: string;
      v1disputes?: string;
    } = {},
  ) => {
    const l = PHONE_LANE_MAP[laneId]!;
    ev(at, {
      type: "evidence",
      slot,
      lane: laneId,
      role: l.role,
      label: l.label,
      claim,
      text,
      detail: more.detail,
      confidence,
      verified: more.verified,
      corrects: more.corrects,
      say: more.say,
    });
    op(at, (b, id) => {
      if (more.v1verify && id[more.v1verify] != null) {
        b.verify(id[more.v1verify]!, { author: laneId });
        b.setLane(laneId, "verified", { epoch: b.epoch });
        return;
      }
      if (more.v1correct && id[more.v1correct] != null) {
        id[`${slot}:${claim}`] = b.correct(id[more.v1correct]!, { author: laneId, text, confidence });
        b.setLane(laneId, "corrected", { epoch: b.epoch });
        return;
      }
      const disputes = more.v1disputes && id[more.v1disputes] != null ? id[more.v1disputes] : undefined;
      id[`${slot}:${claim}:${laneId}`] = b.write({ author: laneId, text, confidence, epoch: b.epoch, disputes });
      b.setLane(laneId, "answered", { epoch: b.epoch });
    });
  };

  // Beat 1 (0–3.5s): Listening to the user's circled bottom-bar clipping ask
  ev(0.5, { type: "topic", id: "inset-clip", title: "Feed Safe-Area Clipping" });
  ev(0.7, {
    type: "ask",
    id: "q1",
    text: "Check if fixing the bottom-bar padding breaks our screen lock, and test it off-screen.",
  });

  // Beat 2 (3.6–10s): ONLY 3 contextual cards answering THIS exact ask (zero unrelated items)
  ev(3.6, {
    type: "slot",
    id: "inset",
    question: "How much padding clears the bottom bar?",
    label: "Inset fix · +24 px",
    tag: "Circled clip",
  });
  ev(4.0, {
    type: "slot",
    id: "lock",
    question: "Does padding affect the main-screen lock?",
    label: "Main-screen lock",
    tag: "Screen lock",
  });
  ev(4.4, {
    type: "slot",
    id: "offscreen",
    question: "Does it render cleanly off-screen?",
    label: "Off-screen test",
    tag: "Off-screen check",
  });

  work(3.7, "fast-quick", "inset");
  work(4.2, "small-layout", "inset");
  work(4.7, "small-lock", "lock");
  work(5.2, "large-deep", "offscreen");
  work(5.7, "large-second", "offscreen");

  evidence(6.5, "fast-quick", "inset", "inset-24", "Add 24 px bottom inset clears bar", 0.72, {
    detail: "Why it's here: You circled the bottom-bar overlap",
  });
  evidence(7.2, "small-lock", "lock", "lock-safe", "Main screen stays locked out · untouched", 0.84, {
    detail: "Why it's here: You asked if padding breaks the lock",
  });
  evidence(8.0, "small-layout", "offscreen", "offscreen-v1", "Warm render clears bottom bar (0 px clip)", 0.64, {
    detail: "Why it's here: You asked to test off-screen",
  });

  // Beat 3 (10–18s): Initial contextual answers settle while Second Opinion audits cold launch
  evidence(9.8, "small-layout", "inset", "inset-24", "Add 24 px bottom inset clears bar", 0.88, {
    detail: "Why it's here: You circled the bottom-bar overlap",
    verified: true,
    v1verify: "inset:inset-24:fast-quick",
  });
  evidence(11.4, "large-deep", "lock", "lock-safe", "Main screen stays locked out · untouched", 0.96, {
    detail: "Why it's here: You asked if padding breaks the lock",
    verified: true,
    v1verify: "lock:lock-safe:small-lock",
  });
  evidence(13.2, "large-deep", "offscreen", "offscreen-v1", "Warm render clears bottom bar (0 px clip)", 0.76, {
    detail: "Why it's here: Testing off-screen · auditing cold launch",
  });

  ev(14.5, { type: "read" });
  ev(14.8, { type: "speak", ids: ["inset", "lock", "offscreen"] });
  ev(17.4, { type: "heard", ids: ["inset", "lock", "offscreen"] });

  // Beat 4 (18.6–26s): Second opinion catches 8px cold-launch flash -> Panel settles 24px fallback floor
  evidence(18.6, "large-second", "offscreen", "cold-flash", "Cold launch flashes 8 px short before insets settle", 0.91, {
    detail: "Why it's here: Second opinion caught a cold-launch edge case",
    v1disputes: "offscreen:offscreen-v1:large-deep",
  });
  op(18.8, (b) => {
    b.convene({
      id: "c-cold",
      topic: "Cold-launch fallback floor",
      seats: ["large-deep", "large-second", "small-layout"],
      rounds: 2,
    });
    b.setLane("council-panel", "thinking", { epoch: b.epoch });
    b.setLane("large-deep", "thinking", { epoch: b.epoch });
    b.setLane("large-second", "thinking", { epoch: b.epoch });
    b.setLane("small-layout", "thinking", { epoch: b.epoch });
  });
  work(19.0, "council-panel", "offscreen");
  op(19.9, (b) => b.round(1));
  op(21.2, (b) => b.round(2));

  op(25.2, (b) => {
    b.verdict();
    b.write({
      author: "council-panel",
      kind: "verdict",
      text: "Fallback 24 px floor added · 0 px flash on cold launch.",
      confidence: 0.98,
      status: "verified",
      epoch: b.epoch,
      seats: ["large-deep", "large-second", "small-layout"],
      rounds: 2,
    });
    b.setLane("council-panel", "verified", { epoch: b.epoch });
  });

  evidence(25.4, "large-second", "offscreen", "offscreen-v2", "Added 24 px fallback floor · 0 px flash", 0.98, {
    detail: "Why it's here: Second opinion caught cold launch · Panel settled",
    verified: true,
    corrects: "offscreen-v1",
    say: "Hold on — second opinion caught an eight-pixel flash on cold launch. Added a fallback floor — off-screen test is clean.",
    v1correct: "offscreen:offscreen-v1:large-deep",
  });
  evidence(25.8, "large-deep", "offscreen", "offscreen-v2", "Added 24 px fallback floor · 0 px flash", 0.97, {
    detail: "Why it's here: Re-verified off-screen · 0 px clip",
    verified: true,
  });
  evidence(26.1, "council-panel", "offscreen", "offscreen-v2", "Added 24 px fallback floor · 0 px flash", 0.98, {
    detail: "Why it's here: Settled across all three checks",
    verified: true,
  });

  ev(26.2, { type: "read" });
  ev(26.3, { type: "speak", ids: ["offscreen"] });

  // Beat 5 (30.2–33.5s): Ready for user confirmation / TV review
  ev(30.2, {
    type: "decision",
    id: "pad-fix",
    text: "Carry fix to Feed?",
    actions: ["Hold to merge", "Keep open"],
    lane: "large-deep",
    role: "large",
  });
  op(30.2, (b) => {
    b.closeCouncil();
    b.setLane("large-deep", "thinking", { epoch: b.epoch });
  });
  ev(28.5, { type: "heard", ids: ["offscreen"] });

  // Beat 6 (33.6–40s): Clean verified receipt ready to fold
  ev(33.6, { type: "resolve", id: "pad-fix", choice: "Hold to merge" });
  ev(33.9, { type: "slot", id: "receipt", question: "Verified receipt", label: "Off-screen proof", tag: "Receipt" });
  evidence(34.2, "large-deep", "receipt", "clean-proof", "Off-screen check clean · main screen untouched", 0.99, {
    detail: "Why it's here: Ready to fold back into Feed",
    verified: true,
  });
  evidence(34.8, "large-second", "receipt", "clean-proof", "Off-screen check clean · main screen untouched", 0.99, {
    detail: "Why it's here: Cold launch & warm scroll both 0 px clip",
    verified: true,
  });
  ev(35.2, { type: "read" });
  ev(35.4, { type: "speak", ids: ["receipt"] });
  ev(37.8, { type: "heard", ids: ["receipt"] });
  ev(38.8, { type: "end", keep: true });

  const base = createScenario({
    id: "taku-phone-orbitals",
    title: "Ripple × Taku · Contextual Check",
    blurb: "Only the contextual checks answering the user's circled inset ask, folding cleanly to receipts.",
    duration: 40,
    theme: "jarvis",
    limit: 5,
    lanes: [...TAKU_PHONE_ORBITALS_LANES],
    call: [
      [0, "idle"],
      [
        0.7,
        "listening",
        {
          heard: "Check if fixing the padding breaks our screen lock, and test it off-screen.",
          heardAt: 0.8,
          cps: 32,
        },
      ],
      [3.6, "dispatching"],
      [5.4, "thinking"],
      [
        6.2,
        "speaking",
        {
          said: "Checking both now — your main screen stays untouched while we test off-screen.",
          saidAt: 6.2,
        },
      ],
      [
        18.6,
        "conflict",
        {
          said: "Hold on — second opinion caught an eight-pixel flash on cold launch.",
          saidAt: 14.5,
        },
      ],
      [
        19.6,
        "council",
        {
          said: "Hold on — second opinion caught an eight-pixel flash on cold launch.",
          saidAt: 14.5,
        },
      ],
      [
        25.2,
        "answered",
        {
          said: "Second opinion caught an 8px cold-launch flash. Added a 24px fallback floor — off-screen test is clean.",
          saidAt: 19.0,
        },
      ],
      [30.2, "working"],
      [35.2, "verified", { said: "Off-screen test clean · main screen untouched.", saidAt: 33.8 }],
      [38.8, "idle", { said: "Temporary work folded away — one calm card back in Feed.", saidAt: 38.8 }],
    ],
    ops,
    captions: [
      [0, "Listening"],
      [3.6, "Checking screen lock & off-screen render"],
      [10.0, "Initial checks settled"],
      [18.0, "Second opinion catches cold-launch flash"],
      [25.2, "Added 24 px fallback floor · 0 px flash"],
      [30.2, "Ready to carry back to Feed"],
      [34.2, "Verified off-screen · main screen untouched"],
    ],
    moments: { ...TAKU_PHONE_ORBITALS_MOMENTS },
  });

  const timeline = contextTimeline(events, { cap: 3, fadeAfter: 20 });

  return {
    ...base,
    events,
    timeline,
    viewAt(t: number) {
      return { ...base.viewAt(t), context: timeline };
    },
  };
}

export const takuPhoneOrbitalsScenario = buildTakuPhoneOrbitalsScenario();

/** Summarize the 5-helper Phone-Infinity contextual state at any timestamp `t`. */
export function describePhoneOrbitalsAt(t: number) {
  const view = takuPhoneOrbitalsScenario.viewAt(t);
  const ctxState = takuPhoneOrbitalsScenario.timeline.at(t);
  const board = contextBoard(ctxState, t, { cap: 3 });
  const modelLanes = view.lanes.filter((l) => l.role !== "council");
  const cards = board.visible.map((c) => ({
    id: c.id,
    kind: cardKind(c),
    text: c.text ?? c.label,
    backers: c.support.length,
    verified: c.verified,
  }));
  const hasChangedCard = cards.some((c) => c.kind === "changed");
  const isDissentWindow =
    view.call.state === "conflict" || view.call.state === "council" || hasChangedCard;
  return {
    t,
    callState: view.call.state,
    councilStatus: view.council?.status ?? null,
    dissentLaneId: isDissentWindow ? "large-second" : null,
    hasChangedCard,
    activeLaneIds: view.lanes.map((l) => l.id),
    activeModelCount: modelLanes.length,
    hasCouncil: view.lanes.some((l) => l.role === "council"),
    cards,
  };
}

/** Summarize Context Board v2 state at any timestamp `t` (handy for tests & telemetry). */
export function describeOrbitalsAt(t: number) {
  const view = takuOrbitalsScenario.viewAt(t);
  const ctxState = takuOrbitalsScenario.timeline.at(t);
  const board = contextBoard(ctxState, t);
  return {
    t,
    callState: view.call.state,
    activeLaneIds: view.lanes.map((l) => l.id),
    councilStatus: view.council?.status ?? null,
    cards: board.visible.map((c) => ({
      id: c.id,
      kind: cardKind(c),
      text: c.text ?? c.label,
      backers: c.support.length,
      verified: c.verified,
    })),
    ended: board.ended != null,
  };
}

// --- Synchronous film & UI control bus for deterministic capture (`window.__takuFilm`) ---

export interface OrbitalsControlSnapshot {
  orbFamily: OrbFamily;
  time: number;
  playing: boolean;
}

type Listener = (snap: OrbitalsControlSnapshot) => void;

class TakuOrbitalsBus {
  private snap: OrbitalsControlSnapshot = {
    orbFamily: "thinking-orbs",
    time: TAKU_ORBITALS_MOMENTS.conclusions,
    playing: true,
  };
  private listeners = new Set<Listener>();

  get(): OrbitalsControlSnapshot {
    return this.snap;
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit() {
    for (const fn of this.listeners) fn(this.snap);
  }

  setOrbFamily(orbFamily: OrbFamily) {
    if (this.snap.orbFamily === orbFamily) return;
    this.snap = { ...this.snap, orbFamily };
    this.emit();
  }

  seek(sec: number | null) {
    if (sec === null) {
      this.snap = { ...this.snap, playing: true };
    } else {
      const clamped = Math.max(0, Math.min(takuOrbitalsScenario.duration, sec));
      this.snap = { ...this.snap, time: clamped, playing: false };
    }
    this.emit();
  }

  setPlaying(playing: boolean) {
    if (this.snap.playing === playing) return;
    this.snap = { ...this.snap, playing };
    this.emit();
  }

  setTimeSilent(sec: number) {
    this.snap = { ...this.snap, time: sec };
  }
}

export const takuOrbitalsBus = new TakuOrbitalsBus();

export { TakuOrbitalsView } from "./takuOrbitalsView";
