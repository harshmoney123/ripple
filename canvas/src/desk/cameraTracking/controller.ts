/**
 * Maps tracked hands onto the Spatial Desk. All DOM work is behind `DeskHost`, so this runs in tests.
 *
 *   open palm                    move a pointer, highlight what is under it
 *   pinch and let go             click it
 *   pinch and drag, on canvas    pan the camera
 *   pinch and drag, on 3D        orbit the model
 *   pinch both hands, spread     zoom around the midpoint (or dolly the 3D model)
 *
 * The two-hand spread and the lost-hand grace period follow `HandGalaxyController.ts` in
 * kvnloo/gesture-lab-copy (from quiet-node/mediapipe-for-fun). MIT License, Copyright (c) 2024 quiet-node.
 */
import { GestureDetector, type Hand, type HandState } from "./gestures";
import { clamp, mapRange, type Point2 } from "./math";
import { ScalarSmoother, Vector3Smoother } from "./smoothing";

export type TargetKind = "glb" | "ui" | "canvas";
export interface Target { kind: TargetKind; el?: unknown }

export interface DeskHost {
  viewport(): { width: number; height: number };
  hitTest(x: number, y: number): Target;
  /** Move the content by this many screen pixels. */
  pan(dx: number, dy: number): void;
  /** Scale the canvas by `factor`, keeping the client point (x, y) still. */
  zoom(factor: number, x: number, y: number): void;
  orbit(target: Target, yaw: number, pitch: number): void;
  dolly(target: Target, factor: number): void;
  click(x: number, y: number): void;
  hover(at: Point2 | null): void;
  /** The hand pointer as viewport fractions, for everyone else in the room. */
  presence(at: Point2 | null): void;
}

export type GestureBadge = "NO HAND" | "HAND" | "PALM" | "PINCH" | "2H-ZOOM" | "3D-ORBIT";
export interface ControllerView { badge: GestureBadge; pointer: Point2 | null; pinching: boolean; hands: HandState[] }

export interface ControllerConfig {
  /** The part of the camera frame that maps to the full screen; hands rarely reach the true edges. */
  margin: number;
  pointerSmoothing: number;
  spreadSmoothing: number;
  /** A pinch that moves less than this (px) and is shorter than `clickMs` is a click. */
  slopPx: number;
  clickMs: number;
  /** Radians of orbit per screen height dragged. */
  orbitGain: number;
}
export const DEFAULT_CONTROLLER_CONFIG: ControllerConfig = { margin: 0.15, pointerSmoothing: 0.45, spreadSmoothing: 0.35, slopPx: 24, clickMs: 700, orbitGain: Math.PI * 2 };

interface Drag { id: number; target: Target; start: Point2; last: Point2; startedAt: number; moved: boolean; rebase: boolean }
interface Spread { ids: [number, number]; target: Target; smoother: ScalarSmoother; dist: number; mid: Point2; rebase: boolean }
type Mode = { t: "idle" } | { t: "drag"; drag: Drag } | { t: "two"; two: Spread } | { t: "locked" };

const MIN_SPREAD_PX = 40;

export class CameraDeskController {
  private host: DeskHost;
  private config: ControllerConfig;
  private detector: GestureDetector;
  private mode: Mode = { t: "idle" };
  private smoothers = new Map<number, Vector3Smoother>();
  private lostSince: number | null = null;
  private view: ControllerView = { badge: "NO HAND", pointer: null, pinching: false, hands: [] };

  constructor(host: DeskHost, config: Partial<ControllerConfig> = {}, detector = new GestureDetector()) {
    this.host = host;
    this.config = { ...DEFAULT_CONTROLLER_CONFIG, ...config };
    this.detector = detector;
  }

  update(hands: Hand[], now: number): ControllerView {
    const states = this.detector.update(hands, now);
    if (!states.length) {
      this.lostSince ??= now;
      this.holdForMissing();
      if (now - this.lostSince >= this.detector.config.graceMs) {
        if (this.view.pointer) this.release();
        return this.view;
      }
      return (this.view = { ...this.view, hands: [] });
    }
    this.lostSince = null;

    for (const id of this.smoothers.keys()) if (!this.detector.isTracked(id)) this.smoothers.delete(id);
    const points = new Map(states.map((h) => [h.id, this.screenPoint(h)]));
    const pinching = states.filter((h) => h.pinching);

    if (pinching.length >= 2) this.spread(pinching[0]!, pinching[1]!, points);
    else this.single(states, pinching, points, now);

    const mode = this.mode;
    const lead = (mode.t === "drag" ? states.find((h) => h.id === mode.drag.id) : undefined) ?? pinching[0] ?? states.find((h) => h.openPalm) ?? states[0]!;
    const pointer = mode.t === "two" && pinching.length >= 2 ? mode.two.mid : points.get(lead.id)!;
    const badge: GestureBadge =
      mode.t === "two" ? "2H-ZOOM"
      : mode.t === "drag" ? (mode.drag.target.kind === "glb" ? "3D-ORBIT" : "PINCH")
      : pinching.length ? "PINCH"
      : lead.openPalm ? "PALM" : "HAND";

    this.host.hover(mode.t === "idle" && !pinching.length ? pointer : null);
    const { width, height } = this.host.viewport();
    this.host.presence({ x: +(pointer.x / width).toFixed(4), y: +(pointer.y / height).toFixed(4) });
    return (this.view = { badge, pointer, pinching: pinching.length > 0, hands: states });
  }

  /** Forget everything and take the pointer off the screen (and out of the room). */
  stop(): void {
    this.detector.reset();
    this.release();
  }

  private release() {
    this.mode = { t: "idle" };
    this.smoothers.clear();
    this.lostSince = null;
    this.host.hover(null);
    this.host.presence(null);
    this.view = { badge: "NO HAND", pointer: null, pinching: false, hands: [] };
  }

  /** A hand blinked out mid-gesture: when it comes back, start measuring from where it is, not where it was. */
  private holdForMissing() {
    if (this.mode.t === "drag") this.mode.drag.rebase = true;
    if (this.mode.t === "two") this.mode.two.rebase = true;
  }

  private screenPoint(h: HandState): Point2 {
    const { margin, pointerSmoothing } = this.config;
    const { width, height } = this.host.viewport();
    const raw = {
      x: clamp(mapRange(h.point.x, margin, 1 - margin, 0, width), 0, width - 1),
      y: clamp(mapRange(h.point.y, margin, 1 - margin, 0, height), 0, height - 1),
      z: 0,
    };
    let s = this.smoothers.get(h.id);
    if (!s) this.smoothers.set(h.id, (s = new Vector3Smoother(raw, pointerSmoothing)));
    const p = s.update(raw);
    return { x: p.x, y: p.y };
  }

  private spread(a: HandState, b: HandState, points: Map<number, Point2>) {
    const pa = points.get(a.id)!, pb = points.get(b.id)!;
    const dist = Math.max(MIN_SPREAD_PX, Math.hypot(pa.x - pb.x, pa.y - pb.y));
    const mid = { x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2 };
    const mode = this.mode;
    if (mode.t !== "two" || !mode.two.ids.includes(a.id) || !mode.two.ids.includes(b.id)) {
      // A one-hand grab of a model that gains a second hand keeps hold of that model.
      const target = mode.t === "drag" && mode.drag.target.kind === "glb" ? mode.drag.target : this.host.hitTest(mid.x, mid.y);
      this.mode = { t: "two", two: { ids: [a.id, b.id], target, smoother: new ScalarSmoother(dist, this.config.spreadSmoothing), dist, mid, rebase: false } };
      return;
    }
    const two = mode.two;
    if (two.rebase) { two.smoother.reset(dist); two.dist = dist; two.mid = mid; two.rebase = false; return; }
    const next = two.smoother.update(dist);
    const factor = clamp(next / two.dist, 0.8, 1.25);
    if (two.target.kind === "glb") this.host.dolly(two.target, factor);
    else {
      this.host.pan(mid.x - two.mid.x, mid.y - two.mid.y);
      this.host.zoom(factor, mid.x, mid.y);
    }
    two.dist = next;
    two.mid = mid;
  }

  private single(states: HandState[], pinching: HandState[], points: Map<number, Point2>, now: number) {
    const mode = this.mode;
    if (mode.t === "two") {
      const missing = mode.two.ids.some((id) => !states.some((h) => h.id === id) && this.detector.isTracked(id));
      if (missing) { mode.two.rebase = true; return; }
      // One hand let go: the other must open before it can grab or click, so the view does not jump.
      this.mode = pinching.length ? { t: "locked" } : { t: "idle" };
      return;
    }
    if (mode.t === "locked") {
      if (!pinching.length) this.mode = { t: "idle" };
      return;
    }
    if (mode.t === "drag") {
      const drag = mode.drag;
      const hand = states.find((h) => h.id === drag.id);
      if (!hand) {
        if (this.detector.isTracked(drag.id)) drag.rebase = true;
        else this.mode = { t: "idle" }; // gone for good: never a click
        return;
      }
      if (!hand.pinching) {
        if (!drag.moved && now - drag.startedAt <= this.config.clickMs) this.host.click(drag.start.x, drag.start.y);
        this.mode = { t: "idle" };
        return;
      }
      const p = points.get(hand.id)!;
      if (drag.rebase) { drag.last = p; drag.rebase = false; return; }
      if (!drag.moved) {
        if (Math.hypot(p.x - drag.start.x, p.y - drag.start.y) <= this.config.slopPx) return;
        drag.moved = true;
        drag.last = p; // start from here so the view does not lurch by the slop distance
        return;
      }
      const dx = p.x - drag.last.x, dy = p.y - drag.last.y;
      drag.last = p;
      if (drag.target.kind === "canvas") this.host.pan(dx, dy);
      else if (drag.target.kind === "glb") {
        const k = this.config.orbitGain / this.host.viewport().height;
        this.host.orbit(drag.target, -dx * k, -dy * k);
      }
      return;
    }
    const hand = pinching.find((h) => h.pinch === "STARTED");
    if (!hand) return;
    const p = points.get(hand.id)!;
    this.mode = { t: "drag", drag: { id: hand.id, target: this.host.hitTest(p.x, p.y), start: p, last: p, startedAt: now, moved: false, rebase: false } };
  }
}
