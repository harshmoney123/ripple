/**
 * The stage's input bus. Producers (z0live voiceBridge, T3/typed messages, gaze, taps) only ever
 * `window.dispatchEvent(new CustomEvent(...))` — no imports, so the voice bridge (owned elsewhere) and
 * surface sync never touch these files.
 *
 *   in   "ripple:input"          { source, text, final?, confidence? }      universal trigger (voice partial / typed / T3 / gaze)
 *   in   "ripple:voice-status"   { phase, level?, heard?, said?, delegation? }  live call state; `heard` is also routed onto the input bus
 *   in   "ripple:voice-command"  { verb, target?, level?, board? }          resolved verbs
 *   out  "ripple:voice-ack"      { verb, ok, said }                         one sentence the voice can speak back
 *   out  "ripple:stage-focus"    { id, kind, title, url?, tier }            spotlight changed
 */
export type InputSource = "voice" | "typed" | "t3" | "gaze" | "tap";
export type VoicePhase = "idle" | "listening" | "hearing" | "thinking" | "speaking" | "offline";
export type Verb =
  | "focus_card" | "open_diff" | "open_pr" | "switch_board" | "zoom" | "pin_artifact"
  | "dismiss_card" | "spotlight_next_attention" | "show_controls";
export type Zoom = "overview" | "focus" | "detail";

export interface InputEvent { source: InputSource; text: string; final?: boolean; confidence?: number; at?: number }
export interface VoiceStatus { phase: VoicePhase; level?: number; heard?: string; said?: string; delegation?: { id: string; title: string; status?: string } | null; at?: number }
export interface VoiceCommand { verb: Verb; target?: string; level?: Zoom; board?: string; url?: string }

export const VERBS: readonly Verb[] = ["focus_card", "open_diff", "open_pr", "switch_board", "zoom", "pin_artifact", "dismiss_card", "spotlight_next_attention", "show_controls"];
const PHASES: readonly VoicePhase[] = ["idle", "listening", "hearing", "thinking", "speaking", "offline"];
const SOURCES: readonly InputSource[] = ["voice", "typed", "t3", "gaze", "tap"];

const str = (v: unknown, n = 400) => (typeof v === "string" ? v.slice(0, n) : undefined);
const num01 = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : undefined);

/** Validate untrusted event details; anything malformed is dropped, never thrown. */
export function parseInput(d: unknown): InputEvent | null {
  if (!d || typeof d !== "object") return null;
  const o = d as Record<string, unknown>;
  const text = str(o.text);
  if (!text?.trim()) return null;
  const source = SOURCES.includes(o.source as InputSource) ? (o.source as InputSource) : "typed";
  return { source, text, final: o.final === true, confidence: num01(o.confidence), at: typeof o.at === "number" ? o.at : undefined };
}

export function parseStatus(d: unknown): VoiceStatus | null {
  if (!d || typeof d !== "object") return null;
  const o = d as Record<string, unknown>;
  if (!PHASES.includes(o.phase as VoicePhase)) return null;
  const del = o.delegation && typeof o.delegation === "object" ? (o.delegation as Record<string, unknown>) : null;
  return {
    phase: o.phase as VoicePhase, level: num01(o.level), heard: str(o.heard), said: str(o.said),
    delegation: del && str(del.id) && str(del.title) ? { id: str(del.id)!, title: str(del.title)!, status: str(del.status) } : null,
    at: typeof o.at === "number" ? o.at : undefined,
  };
}

export function parseCommand(d: unknown): VoiceCommand | null {
  if (!d || typeof d !== "object") return null;
  const o = d as Record<string, unknown>;
  if (!VERBS.includes(o.verb as Verb)) return null;
  const level = (["overview", "focus", "detail"] as const).find((z) => z === o.level);
  return { verb: o.verb as Verb, target: str(o.target, 200), level, board: str(o.board, 80), url: str(o.url, 300) };
}

/** Crystallization stage for an intent: ghost while partial, translucent as confidence rises, solid when locked. */
export type Crystal = "ghost" | "translucent" | "solid";
export function crystal(e: Pick<InputEvent, "final" | "confidence">, locked = false): Crystal {
  if (locked) return "solid";
  const c = e.confidence ?? (e.final ? 0.85 : 0.3);
  if (e.final && c >= 0.8) return "solid";
  return c >= 0.55 ? "translucent" : "ghost";
}

/** Map a free utterance to a verb when no bridge resolved it (spoken or typed straight at the desk). */
export function verbFromText(text: string): VoiceCommand | null {
  const t = text.toLowerCase().trim();
  if (/\b(next|what'?s next|skip)\b/.test(t)) return { verb: "spotlight_next_attention" };
  if (/\b(overview|zoom out|everything)\b/.test(t)) return { verb: "zoom", level: "overview" };
  if (/\b(detail|zoom in|closer)\b/.test(t)) return { verb: "zoom", level: "detail" };
  if (/\b(controls|menu|settings)\b/.test(t)) return { verb: "show_controls" };
  const target = t.replace(/^(please\s+)?(show( me)?|open|focus( on)?|pin|dismiss|hide|go to)\s+/, "");
  if (/^(open|show)\b.*\bdiff\b/.test(t)) return { verb: "open_diff", target: target.replace(/\bdiff\b/, "").trim() };
  if (/^open\b/.test(t)) return { verb: "open_pr", target };
  if (/^pin\b/.test(t)) return { verb: "pin_artifact", target };
  if (/^(dismiss|hide)\b/.test(t)) return { verb: "dismiss_card", target };
  if (/^(show|focus|go to)\b/.test(t)) return { verb: "focus_card", target };
  return null;
}

export function emit<T>(name: "ripple:voice-ack" | "ripple:stage-focus", detail: T) {
  window.dispatchEvent(new CustomEvent(name, { detail }));
}
