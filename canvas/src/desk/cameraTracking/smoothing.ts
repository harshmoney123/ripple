/**
 * Exponential smoothers for jittery landmarks. `factor` is the share of the remaining distance covered per
 * update: 1 = no smoothing, near 0 = very smooth and slow.
 *
 * Adapted from kvnloo/gesture-lab-copy (`src/utils/smoothing.ts`), itself from quiet-node/mediapipe-for-fun.
 * MIT License, Copyright (c) 2024 quiet-node. The three.js types were replaced with plain objects.
 */
import { clamp, lerp, type Point3 } from "./math";

export class ScalarSmoother {
  private current: number;
  private factor: number;
  constructor(initial = 0, factor = 0.15) { this.current = initial; this.factor = clamp(factor, 0, 1); }
  update(target: number): number { this.current = lerp(this.current, target, this.factor); return this.current; }
  get value(): number { return this.current; }
  reset(v = 0): void { this.current = v; }
  setSmoothingFactor(f: number): void { this.factor = clamp(f, 0, 1); }
}

export class Vector3Smoother {
  private current: Point3;
  private factor: number;
  constructor(initial: Point3 = { x: 0, y: 0, z: 0 }, factor = 0.15) { this.current = { ...initial }; this.factor = clamp(factor, 0, 1); }
  update(t: Point3): Point3 {
    this.current = { x: lerp(this.current.x, t.x, this.factor), y: lerp(this.current.y, t.y, this.factor), z: lerp(this.current.z, t.z, this.factor) };
    return this.value;
  }
  get value(): Point3 { return { ...this.current }; }
  reset(v: Point3 = { x: 0, y: 0, z: 0 }): void { this.current = { ...v }; }
  setSmoothingFactor(f: number): void { this.factor = clamp(f, 0, 1); }
}

/** Euler angles in radians, XYZ order (three.js's default). */
export interface Euler3 { x: number; y: number; z: number }
type Quat = [x: number, y: number, z: number, w: number];

function toQuat({ x, y, z }: Euler3): Quat {
  const c1 = Math.cos(x / 2), c2 = Math.cos(y / 2), c3 = Math.cos(z / 2);
  const s1 = Math.sin(x / 2), s2 = Math.sin(y / 2), s3 = Math.sin(z / 2);
  return [s1 * c2 * c3 + c1 * s2 * s3, c1 * s2 * c3 - s1 * c2 * s3, c1 * c2 * s3 + s1 * s2 * c3, c1 * c2 * c3 - s1 * s2 * s3];
}

function toEuler([x, y, z, w]: Quat): Euler3 {
  const m11 = 1 - 2 * (y * y + z * z), m12 = 2 * (x * y - w * z), m13 = 2 * (x * z + w * y);
  const m22 = 1 - 2 * (x * x + z * z), m23 = 2 * (y * z - w * x);
  const m32 = 2 * (y * z + w * x), m33 = 1 - 2 * (x * x + y * y);
  const ey = Math.asin(clamp(m13, -1, 1));
  return Math.abs(m13) < 0.9999999
    ? { x: Math.atan2(-m23, m33), y: ey, z: Math.atan2(-m12, m11) }
    : { x: Math.atan2(m32, m22), y: ey, z: 0 };
}

function slerp(a: Quat, b: Quat, t: number): Quat {
  let dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  // q and -q are the same rotation: take the short way round.
  if (dot < 0) { b = [-b[0], -b[1], -b[2], -b[3]]; dot = -dot; }
  let wa = 1 - t, wb = t;
  if (dot < 0.9995) {
    const th = Math.acos(dot), s = Math.sin(th);
    wa = Math.sin((1 - t) * th) / s; wb = Math.sin(t * th) / s;
  }
  const q: Quat = [a[0] * wa + b[0] * wb, a[1] * wa + b[1] * wb, a[2] * wa + b[2] * wb, a[3] * wa + b[3] * wb];
  const n = Math.hypot(...q) || 1;
  return [q[0] / n, q[1] / n, q[2] / n, q[3] / n];
}

/** Smooths a rotation by spherical interpolation, so it never spins the long way across ±π. */
export class EulerSmoother {
  private current: Quat;
  private factor: number;
  constructor(initial: Euler3 = { x: 0, y: 0, z: 0 }, factor = 0.15) { this.current = toQuat(initial); this.factor = clamp(factor, 0, 1); }
  update(target: Euler3): Euler3 { this.current = slerp(this.current, toQuat(target), this.factor); return this.value; }
  get value(): Euler3 { return toEuler(this.current); }
  reset(v: Euler3 = { x: 0, y: 0, z: 0 }): void { this.current = toQuat(v); }
  setSmoothingFactor(f: number): void { this.factor = clamp(f, 0, 1); }
}
