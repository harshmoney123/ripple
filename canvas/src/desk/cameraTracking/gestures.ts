/**
 * 21-landmark hands in, per-hand gesture state out: pinch (with hysteresis and cooldown) and open palm.
 *
 * The pinch state machine is adapted from kvnloo/gesture-lab-copy (`src/shared/GestureDetector.ts`,
 * `GestureTypes.ts`, `HandTypes.ts`), itself from quiet-node/mediapipe-for-fun.
 * MIT License, Copyright (c) 2024 quiet-node.
 */
import { clamp, distance3D, midpoint3D, type Point2, type Point3 } from "./math";

export const LM = {
  WRIST: 0, THUMB_TIP: 4,
  INDEX_MCP: 5, INDEX_PIP: 6, INDEX_TIP: 8,
  MIDDLE_MCP: 9, MIDDLE_PIP: 10, MIDDLE_TIP: 12,
  RING_MCP: 13, RING_PIP: 14, RING_TIP: 16,
  PINKY_MCP: 17, PINKY_PIP: 18, PINKY_TIP: 20,
} as const;

export type Handedness = "left" | "right" | "unknown";
export interface Hand { landmarks: Point3[]; handedness: Handedness }
export type PinchPhase = "IDLE" | "STARTED" | "ACTIVE" | "ENDED";

export interface HandState {
  /** Stable while the hand stays in view (matched frame to frame by position, not by the left/right label). */
  id: number;
  handedness: Handedness;
  landmarks: Point3[];
  pinch: PinchPhase;
  pinching: boolean;
  openPalm: boolean;
  /** Midpoint of thumb tip and index tip, 0..1, mirrored so it moves the way the user sees themself. */
  point: Point2;
  /** 0 open .. 1 closed. */
  strength: number;
}

export interface GestureConfig {
  /** Thumb-index distance (normalized) below which a pinch starts. */
  threshold: number;
  /** Distance above which an active pinch ends. Between the two nothing changes, so it cannot flicker. */
  releaseThreshold: number;
  /** Minimum time between two pinch starts of one hand. */
  cooldownMs: number;
  /** Consecutive frames under `threshold` before a pinch starts. */
  sustainFrames: number;
  /** How long a hand may drop out of view before it is forgotten. */
  graceMs: number;
}

// cooldownMs is 800 upstream (it fires a particle burst there); a grab needs to be re-usable sooner.
export const DEFAULT_GESTURE_CONFIG: GestureConfig = { threshold: 0.035, releaseThreshold: 0.055, cooldownMs: 250, sustainFrames: 3, graceMs: 500 };

/** A hand that moved further than this between frames is treated as a different hand. */
const MATCH_RADIUS = 0.3;

interface Track { id: number; at: Point2; seenAt: number; active: boolean; startedAt: number; frames: number }

export function palmCenter(lm: Point3[]): Point2 {
  const ids = [LM.INDEX_MCP, LM.MIDDLE_MCP, LM.RING_MCP, LM.PINKY_MCP];
  return { x: ids.reduce((s, i) => s + lm[i]!.x, 0) / 4, y: ids.reduce((s, i) => s + lm[i]!.y, 0) / 4 };
}

/** All four fingers extended: each tip is clearly further from the wrist than its middle joint. */
export function isOpenPalm(lm: Point3[]): boolean {
  const w = lm[LM.WRIST]!;
  return ([[LM.INDEX_TIP, LM.INDEX_PIP], [LM.MIDDLE_TIP, LM.MIDDLE_PIP], [LM.RING_TIP, LM.RING_PIP], [LM.PINKY_TIP, LM.PINKY_PIP]] as const)
    .every(([tip, pip]) => distance3D(w, lm[tip]!) > distance3D(w, lm[pip]!) * 1.15);
}

export class GestureDetector {
  readonly config: GestureConfig;
  private tracks: Track[] = [];
  private nextId = 1;

  constructor(config: Partial<GestureConfig> = {}) { this.config = { ...DEFAULT_GESTURE_CONFIG, ...config }; }

  /** Is this hand still remembered (in view, or gone for less than the grace period)? */
  isTracked(id: number): boolean { return this.tracks.some((t) => t.id === id); }

  update(hands: Hand[], now: number): HandState[] {
    this.tracks = this.tracks.filter((t) => now - t.seenAt <= this.config.graceMs);
    const free = new Set(this.tracks);
    const out: HandState[] = [];
    for (const hand of hands) {
      if (hand.landmarks.length < 21) continue;
      const at = palmCenter(hand.landmarks);
      let track: Track | undefined, best = MATCH_RADIUS;
      for (const t of free) {
        const d = Math.hypot(t.at.x - at.x, t.at.y - at.y);
        if (d < best) { best = d; track = t; }
      }
      if (track) free.delete(track);
      else { track = { id: this.nextId++, at, seenAt: now, active: false, startedAt: -Infinity, frames: 0 }; this.tracks.push(track); }
      track.at = at; track.seenAt = now;
      out.push(this.step(track, hand, now));
    }
    return out;
  }

  reset(): void { this.tracks = []; }

  private step(t: Track, hand: Hand, now: number): HandState {
    const { threshold, releaseThreshold, cooldownMs, sustainFrames } = this.config;
    const thumb = hand.landmarks[LM.THUMB_TIP]!, index = hand.landmarks[LM.INDEX_TIP]!;
    const d = distance3D(thumb, index);
    let pinch: PinchPhase = "IDLE";
    if (t.active) {
      if (d > releaseThreshold) { t.active = false; t.frames = 0; pinch = "ENDED"; }
      else pinch = "ACTIVE";
    } else {
      t.frames = d < threshold ? t.frames + 1 : 0;
      if (t.frames >= sustainFrames && now - t.startedAt > cooldownMs) { t.active = true; t.startedAt = now; pinch = "STARTED"; }
    }
    const mid = midpoint3D(thumb, index);
    return {
      id: t.id, handedness: hand.handedness, landmarks: hand.landmarks,
      pinch, pinching: t.active, openPalm: !t.active && isOpenPalm(hand.landmarks),
      point: { x: 1 - mid.x, y: mid.y }, strength: clamp(1 - d / releaseThreshold, 0, 1),
    };
  }
}
