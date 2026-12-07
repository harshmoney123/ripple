/**
 * Type declarations for vendored `@kvnloo/orbitals` v0.3.0.
 * Provenance: copied verbatim from `kvnloo/orbitals@v0.3.0` (commit `72e6d19`, dist/orbitals.js, MIT License).
 */

export type OrbFamilyName = "thinking-orbs" | "ice-orb" | "jarvis-orb";
export type LaneRole = "fast" | "small" | "large" | "council" | "agent";
export type LaneState =
  | "idle"
  | "thinking"
  | "answered"
  | "verified"
  | "corrected"
  | "superseded"
  | "failed"
  | "timeout"
  | "retrying"
  | "blocked"
  | "retired";

export interface OrbitalsMotion {
  split?: number;
  decay?: number;
  freq?: number;
  trail?: number;
  trailDt?: number;
  pulse?: number;
  ease?: number;
  mass?: boolean;
  sagAfter?: number;
}

export interface OrbitalsTheme {
  name: string;
  label?: string;
  blurb?: string;
  orb?: OrbFamilyName;
  bg: string;
  panel: string;
  fg: string;
  muted: string;
  faint?: string;
  border: string;
  accent: string;
  ok: string;
  warn: string;
  bad: string;
  info: string;
  lock?: string;
  orbNear: string;
  orbFar: string;
  orbStyle?: "lines" | "braille";
  orbBackdrop?: { color: string; a: number } | null;
  glow?: { outer: string; inner: string; a: number } | null;
  roles: Partial<Record<LaneRole, string>>;
  providers: Record<string, string>;
  planet?: "sphere" | "gem" | "glass" | "glyph" | "ink" | "neon";
  trackDash?: string;
  trailStyle?: "dots" | "pixels" | "arc" | "streak";
  track?: number;
  motion?: OrbitalsMotion;
  jarvis?: { look?: string; native?: boolean; loops?: boolean; alert?: string; alertText?: string };
}

export interface LaneConfig {
  id: string;
  role: LaneRole;
  model?: string;
  label?: string;
  provider?: string;
  billing?: "free" | "subscription" | "paid" | string;
  effort?: "min" | "standard" | "high" | "max";
  since?: number;
  away?: boolean;
  hue?: string;
}

export interface BlackboardHandle {
  readonly epoch: number;
  bump(why?: string): number;
  write(entry: {
    author: string;
    text: string;
    epoch: number;
    confidence?: number | null;
    status?: "draft" | "verified" | "corrected";
    kind?: "answer" | "meta" | "progress" | "verdict";
    supersedes?: number | null;
    to?: string;
    progress?: number;
    disputes?: number;
    seats?: string[];
    rounds?: number;
  }): number;
  verify(id: number, opts: { author: string }): boolean;
  correct(
    id: number,
    opts: {
      author: string;
      text: string;
      confidence?: number | null;
      kind?: "answer" | "meta" | "progress" | "verdict";
    },
  ): number;
  setLane(author: string, state: LaneState, opts: { epoch: number }): boolean;
  rebind(author: string, model: string): void;
  block(author: string, reason: string, opts: { epoch: number }): boolean;
  convene(opts: { id?: string; topic: string; seats: string[]; rounds?: number }): void;
  round(n: number): void;
  verdict(): void;
  closeCouncil(): void;
  read(): Record<string, unknown>;
}

export type ScenarioOp = [number, (board: BlackboardHandle, ids: Record<string, number>) => void];

export type CallTrackEntry = [
  number,
  string,
  {
    heard?: string;
    heardAt?: number;
    said?: string;
    saidAt?: number;
    cps?: number;
  }?,
];

export interface ContextEvent {
  at: number;
  type:
    | "topic"
    | "ask"
    | "slot"
    | "work"
    | "evidence"
    | "decision"
    | "resolve"
    | "speak"
    | "heard"
    | "read"
    | "bump"
    | "end";
  id?: string;
  title?: string;
  text?: string;
  question?: string;
  label?: string;
  tag?: string;
  slot?: string;
  lane?: string;
  role?: LaneRole;
  claim?: string;
  detail?: string;
  confidence?: number;
  verified?: boolean;
  corrects?: string;
  say?: string;
  actions?: string[];
  choice?: string;
  ids?: string[];
  keep?: boolean;
  epoch?: number;
  reason?: string;
}

export interface ContextCard {
  id: string;
  topic: string | null;
  question: string | null;
  label: string | null;
  tag?: string | null;
  claim: string | null;
  text: string | null;
  detail: string | null;
  confidence: number | null;
  support: Array<{ lane: string; role: LaneRole; label?: string | null; at: number; confidence: number; verified: boolean }>;
  verified: boolean;
  history: Array<{ claim: string; text: string; until: number }>;
  working: Array<{ lane: string; role: LaneRole; label?: string | null; at: number }>;
  needs: { actions: string[]; resolved: string | null; resolvedAt: number | null } | null;
  changedAt: number | null;
  heardAt: number | null;
  version: number;
}

export interface ContextState {
  cap: number;
  epoch: number;
  at: number;
  topic: string | null;
  topics: Array<{ id: string; title: string; at: number }>;
  question: string | null;
  cards: ContextCard[];
  interrupts: Array<{ card: string; at: number; from: string; to: string; say: string }>;
  ended: number | null;
  kept: unknown;
}

export interface ContextTimeline {
  opts: Record<string, unknown>;
  snaps: Array<{ at: number; state: ContextState }>;
  events: ContextEvent[];
  append(ev: ContextEvent): ContextTimeline;
  index(t: number): number;
  at(t: number): ContextState;
}

export interface OrbitalsView {
  call: { state: string; at: number; prev?: string | null; heard?: string; said?: string };
  lanes: Array<LaneConfig & { state: LaneState; text?: string | null; progress?: number | null }>;
  epoch: number;
  feed: { epoch: number; items: unknown[]; bumps: unknown[] };
  fx: unknown[];
  council: { id: string; topic: string; seats: string[]; round: number; rounds: number; status: string } | null;
  context?: ContextTimeline;
}

export interface OrbitalsScenario {
  id: string;
  title: string;
  blurb: string;
  duration: number;
  theme: string | OrbitalsTheme;
  lanes: LaneConfig[];
  moments: Record<string, number>;
  captions: Array<[number, string]>;
  viewAt(t: number): OrbitalsView;
  captionAt(t: number): { text: string; at: number; prev: string };
}

export interface MountedLanesPanel {
  update(json: Record<string, unknown>, config?: LaneConfig[]): void;
  setCall(state: string, extra?: Record<string, unknown>): void;
  seek(t: number | null): void;
  render(view: OrbitalsView, t: number): void;
  sheet(open: boolean, focus?: string | null): void;
  readonly layout: "wide" | "phone";
  readonly view: OrbitalsView;
  destroy(): void;
}

export interface MountedVoiceOrb {
  setState(state: string): void;
  setLevel?(v: number): void;
  seek(t: number | null): void;
  destroy(): void;
}

export const THEMES: Record<string, OrbitalsTheme>;
export const THEME_NAMES: readonly string[];
export function theme(t?: string | Partial<OrbitalsTheme>): OrbitalsTheme;
export function registerOrbAdapter(name: string, adapter: unknown): void;

export function createScenario(spec: {
  id: string;
  title: string;
  blurb?: string;
  duration: number;
  lanes: LaneConfig[];
  call: CallTrackEntry[];
  ops: ScenarioOp[];
  captions?: Array<[number, string]>;
  moments?: Record<string, number>;
  theme?: string | OrbitalsTheme;
  limit?: number;
}): OrbitalsScenario;

export function contextTimeline(events?: ContextEvent[], opts?: { cap?: number; fadeAfter?: number }): ContextTimeline;
export function cardKind(c: ContextCard): "needs" | "conclusion" | "open" | "changed" | "resolved";
export function contextBoard(
  state: ContextState,
  t?: number,
  opts?: { cap?: number },
): {
  topic: { id: string; title: string; at: number } | null;
  visible: ContextCard[];
  shelf: unknown[];
  ended: number | null;
  kept: unknown;
};

export function renderVoiceOrb(
  state: string,
  t: number,
  opts?: { theme?: string | Partial<OrbitalsTheme>; size?: number; reduce?: boolean; orb?: OrbFamilyName; prev?: string; since?: number; level?: number },
): string;

export function renderLanesPanel(
  view: OrbitalsView,
  t: number,
  opts?: {
    theme?: string | Partial<OrbitalsTheme>;
    size?: number;
    reduce?: boolean;
    orbitT?: number;
    orb?: OrbFamilyName;
    layout?: "wide" | "phone";
    board?: "v1" | "v2";
  },
): string;

export function mountLanesPanel(
  el: HTMLElement,
  opts?: {
    theme?: string | Partial<OrbitalsTheme>;
    config?: LaneConfig[];
    size?: number;
    reduce?: "auto" | boolean;
    fps?: number;
    max?: number;
    orb?: OrbFamilyName;
    layout?: "auto" | "phone" | "wide";
    phoneSize?: number;
    board?: "v1" | "v2";
    dev?: boolean;
  },
): MountedLanesPanel;

export function mountVoiceOrb(
  el: HTMLElement,
  opts?: {
    theme?: string | Partial<OrbitalsTheme>;
    state?: string;
    size?: number;
    reduce?: "auto" | boolean;
    fps?: number;
    orb?: OrbFamilyName;
    level?: number;
  },
): MountedVoiceOrb;
