/**
 * Pure math for camera hand tracking. No three.js, no DOM.
 *
 * Adapted from kvnloo/gesture-lab-copy (`src/utils/math.ts`), itself from quiet-node/mediapipe-for-fun.
 * MIT License, Copyright (c) 2024 quiet-node.
 */
export interface Point3 { x: number; y: number; z: number }
export interface Point2 { x: number; y: number }

export function distance3D(a: Point3, b: Point3): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

export function midpoint3D(a: Point3, b: Point3): Point3 {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 };
}

/** A normalized landmark (0..1, y down) to a centred world position (y up). */
export function normalizedToWorld(p: Point3, scale = 10): Point3 {
  return { x: (p.x - 0.5) * scale, y: -(p.y - 0.5) * scale, z: -p.z * scale };
}

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothStep(x: number): number {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
}

export function mapRange(v: number, inMin: number, inMax: number, outMin: number, outMax: number): number {
  return outMin + ((v - inMin) / (inMax - inMin)) * (outMax - outMin);
}

/** Distance between two hands (normalized units) to an eased 0..1 scale. */
export function mapDistanceToScale(distance: number, minDist = 0.05, maxDist = 0.3): number {
  return smoothStep((clamp(distance, minDist, maxDist) - minDist) / (maxDist - minDist));
}
