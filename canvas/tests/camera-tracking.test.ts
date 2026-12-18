import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CameraDeskController, type DeskHost, type TargetKind } from "../src/desk/cameraTracking/controller";
import { GestureDetector, isOpenPalm, type Hand } from "../src/desk/cameraTracking/gestures";
import { distance3D, mapDistanceToScale, midpoint3D, type Point2 } from "../src/desk/cameraTracking/math";
import { EulerSmoother, ScalarSmoother, Vector3Smoother } from "../src/desk/cameraTracking/smoothing";
import { cameraErrorMessage, MEDIAPIPE_VERSION } from "../src/desk/cameraTracking/tracker";

/**
 * A synthetic 21-landmark hand whose thumb/index midpoint shows up at screen fraction (x, y).
 * The camera image is unmirrored, so landmark x is 1 - x. `gap` is the thumb-index distance.
 */
function hand(x: number, y: number, { gap = 0.12, open = true } = {}): Hand {
  const cx = 1 - x;
  const landmarks = Array.from({ length: 21 }, () => ({ x: cx, y: y + 0.2, z: 0 }));
  const at = (i: number, px: number, py: number) => (landmarks[i] = { x: px, y: py, z: 0 });
  at(0, cx, y + 0.3); // wrist
  for (const mcp of [5, 9, 13, 17]) at(mcp, cx, y + 0.15);
  for (const pip of [6, 10, 14, 18]) at(pip, cx, y + 0.08);
  for (const tip of [12, 16, 20]) at(tip, cx, open ? y : y + 0.12);
  at(8, cx + gap / 2, y); // index tip
  at(4, cx - gap / 2, y); // thumb tip
  return { landmarks, handedness: "right" };
}
const pinch = (x: number, y: number) => hand(x, y, { gap: 0.02 });

describe("math", () => {
  it("distance, midpoint and eased distance-to-scale", () => {
    expect(distance3D({ x: 0, y: 0, z: 0 }, { x: 2, y: 3, z: 6 })).toBe(7);
    expect(midpoint3D({ x: 0, y: 2, z: 4 }, { x: 2, y: 4, z: 8 })).toEqual({ x: 1, y: 3, z: 6 });
    expect(mapDistanceToScale(0)).toBe(0);
    expect(mapDistanceToScale(0.175)).toBeCloseTo(0.5);
    expect(mapDistanceToScale(1)).toBe(1);
  });
});

describe("smoothers", () => {
  it("ScalarSmoother converges monotonically without overshoot", () => {
    const s = new ScalarSmoother(0, 0.2);
    let last = 0;
    for (let i = 0; i < 60; i++) {
      const v = s.update(10);
      expect(v).toBeGreaterThanOrEqual(last);
      expect(v).toBeLessThanOrEqual(10);
      last = v;
    }
    expect(s.value).toBeCloseTo(10, 4);
    s.reset(3);
    expect(s.value).toBe(3);
  });

  it("ScalarSmoother damps jitter", () => {
    const s = new ScalarSmoother(5, 0.15);
    for (let i = 0; i < 100; i++) expect(Math.abs(s.update(i % 2 ? 6 : 4) - 5)).toBeLessThan(0.2);
  });

  it("Vector3Smoother converges on every axis and hands out copies", () => {
    const s = new Vector3Smoother({ x: 0, y: 0, z: 0 }, 0.3);
    for (let i = 0; i < 60; i++) s.update({ x: 1, y: -2, z: 3 });
    const v = s.value;
    expect([v.x, v.y, v.z].map((n) => +n.toFixed(5))).toEqual([1, -2, 3]);
    v.x = 99;
    expect(s.value.x).toBeCloseTo(1);
  });

  it("EulerSmoother converges", () => {
    const s = new EulerSmoother({ x: 0, y: 0, z: 0 }, 0.3);
    for (let i = 0; i < 80; i++) s.update({ x: 0.4, y: -0.7, z: 1.1 });
    expect(s.value.x).toBeCloseTo(0.4, 5);
    expect(s.value.y).toBeCloseTo(-0.7, 5);
    expect(s.value.z).toBeCloseTo(1.1, 5);
  });

  it("EulerSmoother takes the short way across ±π", () => {
    const s = new EulerSmoother({ x: 0, y: 0, z: 3.1 }, 0.5);
    const z = s.update({ x: 0, y: 0, z: -3.1 }).z;
    expect(Math.abs(z)).toBeGreaterThan(3.1);
  });
});

describe("GestureDetector", () => {
  const run = (d: GestureDetector, gaps: number[], step = 33, from = 0) => gaps.map((gap, i) => d.update([hand(0.5, 0.5, { gap })], from + i * step)[0]!.pinch);

  it("uses the 0.035 / 0.055 thresholds", () => {
    const { threshold, releaseThreshold } = new GestureDetector().config;
    expect([threshold, releaseThreshold]).toEqual([0.035, 0.055]);
  });

  it("starts after sustained frames, stays active, then releases", () => {
    expect(run(new GestureDetector(), [0.1, 0.02, 0.02, 0.02, 0.02, 0.08, 0.08])).toEqual(["IDLE", "IDLE", "IDLE", "STARTED", "ACTIVE", "ENDED", "IDLE"]);
  });

  it("does not flicker while the distance wanders between the two thresholds", () => {
    const d = new GestureDetector();
    run(d, [0.02, 0.02, 0.02]);
    const wander = Array.from({ length: 40 }, (_, i) => (i % 2 ? 0.054 : 0.036));
    expect(new Set(run(d, wander, 33, 99))).toEqual(new Set(["ACTIVE"]));
  });

  it("never starts from inside the hysteresis band", () => {
    expect(new Set(run(new GestureDetector(), Array(20).fill(0.045)))).toEqual(new Set(["IDLE"]));
  });

  it("waits out the cooldown before a second pinch", () => {
    const d = new GestureDetector({ cooldownMs: 500 });
    run(d, [0.02, 0.02, 0.02, 0.08]); // started at t=66, released at t=99
    expect(run(d, [0.02, 0.02, 0.02], 33, 132)).toEqual(["IDLE", "IDLE", "IDLE"]);
    expect(run(d, [0.02], 33, 600)).toEqual(["STARTED"]);
  });

  it("keeps a hand's identity through a short dropout and forgets it after the grace period", () => {
    const d = new GestureDetector();
    const first = d.update([hand(0.5, 0.5)], 0)[0]!.id;
    d.update([], 100);
    expect(d.update([hand(0.52, 0.5)], 200)[0]!.id).toBe(first);
    d.update([], 900);
    expect(d.update([hand(0.52, 0.5)], 950)[0]!.id).not.toBe(first);
  });

  it("tells an open palm from a curled hand, and mirrors the pointer", () => {
    expect(isOpenPalm(hand(0.5, 0.5).landmarks)).toBe(true);
    expect(isOpenPalm(hand(0.5, 0.5, { open: false }).landmarks)).toBe(false);
    const s = new GestureDetector().update([hand(0.8, 0.4)], 0)[0]!;
    expect(s.point.x).toBeCloseTo(0.8);
    expect(s.point.y).toBeCloseTo(0.4);
  });

  it("ignores incomplete hands", () => {
    expect(new GestureDetector().update([{ landmarks: [], handedness: "unknown" }], 0)).toEqual([]);
  });
});

function rig(kind: TargetKind = "canvas") {
  const log = {
    pan: [] as [number, number][], zoom: [] as [number, number, number][], orbit: [] as [number, number][],
    dolly: [] as number[], click: [] as [number, number][], hover: [] as (Point2 | null)[], presence: [] as (Point2 | null)[],
  };
  const host: DeskHost = {
    viewport: () => ({ width: 1000, height: 1000 }),
    hitTest: () => ({ kind }),
    pan: (dx, dy) => void log.pan.push([Math.round(dx), Math.round(dy)]),
    zoom: (f, x, y) => void log.zoom.push([f, x, y]),
    orbit: (_t, yaw, pitch) => void log.orbit.push([yaw, pitch]),
    dolly: (_t, f) => void log.dolly.push(f),
    click: (x, y) => void log.click.push([Math.round(x), Math.round(y)]),
    hover: (at) => void log.hover.push(at),
    presence: (at) => void log.presence.push(at),
  };
  // No margin and no smoothing: screen px = hand fraction * 1000.
  const c = new CameraDeskController(host, { margin: 0, pointerSmoothing: 1, spreadSmoothing: 1 });
  let t = 0;
  const step = (...hands: Hand[]) => c.update(hands, (t += 33));
  /** Three frames: what it takes to start a pinch. */
  const hold = (...hands: Hand[]) => { step(...hands); step(...hands); return step(...hands); };
  return { c, log, step, hold };
}

describe("CameraDeskController", () => {
  it("open palm: hovers and broadcasts presence, touches nothing", () => {
    const { log, step } = rig();
    const view = step(hand(0.3, 0.6));
    expect(view.badge).toBe("PALM");
    expect(log.hover.at(-1)!.x).toBeCloseTo(300);
    expect(log.presence.at(-1)).toEqual({ x: 0.3, y: 0.6 });
    expect([log.pan, log.zoom, log.click]).toEqual([[], [], []]);
  });

  it("one-hand pinch drag pans the canvas by the hand's movement", () => {
    const { log, step, hold } = rig();
    expect(hold(pinch(0.5, 0.5)).badge).toBe("PINCH");
    step(pinch(0.55, 0.5)); // leaves the click slop
    step(pinch(0.6, 0.52));
    step(pinch(0.58, 0.52));
    expect(log.pan).toEqual([[50, 20], [-20, 0]]);
    step(hand(0.58, 0.52));
    expect(log.click).toEqual([]);
  });

  it("pinch and let go without moving clicks", () => {
    const { log, step, hold } = rig("ui");
    hold(pinch(0.4, 0.4));
    step(pinch(0.405, 0.4));
    step(hand(0.405, 0.4));
    expect(log.click).toEqual([[400, 400]]);
    expect(log.pan).toEqual([]);
  });

  it("a long pinch is not a click", () => {
    const { c, log, hold } = rig();
    hold(pinch(0.4, 0.4));
    c.update([pinch(0.4, 0.4)], 400);
    c.update([hand(0.4, 0.4)], 850);
    expect(log.click).toEqual([]);
  });

  it("pinch drag over a 3D window orbits it instead of panning", () => {
    const { log, step, hold } = rig("glb");
    expect(hold(pinch(0.5, 0.5)).badge).toBe("3D-ORBIT");
    step(pinch(0.55, 0.5));
    step(pinch(0.65, 0.45));
    const [yaw, pitch] = log.orbit[0]!;
    expect(yaw).toBeCloseTo(-0.1 * Math.PI * 2);
    expect(pitch).toBeCloseTo(0.05 * Math.PI * 2);
    expect(log.pan).toEqual([]);
  });

  it("two-hand spread zooms by the distance ratio around the midpoint", () => {
    const { log, step, hold } = rig();
    expect(hold(pinch(0.3, 0.5), pinch(0.7, 0.5)).badge).toBe("2H-ZOOM");
    step(pinch(0.26, 0.5), pinch(0.74, 0.5)); // 400px -> 480px
    const [factor, x, y] = log.zoom.at(-1)!;
    expect(factor).toBeCloseTo(1.2);
    expect(x).toBeCloseTo(500);
    expect(y).toBeCloseTo(500);
    step(pinch(0.3, 0.5), pinch(0.7, 0.5));
    expect(log.zoom.at(-1)![0]).toBeCloseTo(1 / 1.2);
  });

  it("two-hand spread over a 3D window dollies the model", () => {
    const { log, step, hold } = rig("glb");
    hold(pinch(0.3, 0.5), pinch(0.7, 0.5));
    step(pinch(0.28, 0.5), pinch(0.72, 0.5));
    expect(log.dolly.at(-1)).toBeCloseTo(1.1);
    expect(log.zoom).toEqual([]);
  });

  it("after a two-hand zoom, the hand still pinching neither pans nor clicks", () => {
    const { log, step, hold } = rig();
    hold(pinch(0.3, 0.5), pinch(0.7, 0.5));
    step(pinch(0.3, 0.5), hand(0.7, 0.5));
    const pans = log.pan.length;
    step(pinch(0.4, 0.5), hand(0.7, 0.5));
    step(pinch(0.5, 0.5), hand(0.7, 0.5));
    step(hand(0.5, 0.5), hand(0.7, 0.5));
    expect(log.pan.length).toBe(pans);
    expect(log.click).toEqual([]);
  });

  it("a short dropout does not jump the view", () => {
    const { log, step, hold } = rig();
    hold(pinch(0.5, 0.5));
    step(pinch(0.55, 0.5));
    step();
    step(pinch(0.7, 0.5)); // re-appears elsewhere: new baseline
    expect(log.pan).toEqual([]);
    step(pinch(0.72, 0.5));
    expect(log.pan).toEqual([[20, 0]]);
  });

  it("losing the hand past the grace period clears the pointer without clicking", () => {
    const { c, log, hold } = rig();
    hold(pinch(0.5, 0.5));
    c.update([], 200);
    expect(c.update([], 800).badge).toBe("NO HAND");
    expect(log.presence.at(-1)).toBeNull();
    expect(log.hover.at(-1)).toBeNull();
    expect(log.click).toEqual([]);
  });

  it("stop() takes the pointer out of the room", () => {
    const { c, log, step } = rig();
    step(hand(0.5, 0.5));
    c.stop();
    expect(log.presence.at(-1)).toBeNull();
  });
});

describe("lazy loading and packaging", () => {
  const src = join(import.meta.dirname, "..", "src");
  const files = (readdirSync(src, { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f));
  const read = (f: string) => readFileSync(join(src, f), "utf8");

  it("MediaPipe is only ever imported dynamically", () => {
    expect(files.filter((f) => /(from|^\s*import)\s*["']@mediapipe\//m.test(read(f)))).toEqual([]);
    expect(files.filter((f) => /import\(["']@mediapipe\/tasks-vision["']\)/.test(read(f)))).toEqual([join("desk", "cameraTracking", "tracker.ts")]);
  });

  it("the desk reaches the camera code only through a lazy import (events and types aside)", () => {
    const desk = read(join("desk", "Desk.tsx"));
    expect(desk).toContain('lazy(() => import("./cameraTracking/CameraOverlay"))');
    const eager = [...desk.matchAll(/^import (?!type ).*["']\.\/cameraTracking\/([^"']+)["']/gm)].map((m) => m[1]);
    expect(eager).toEqual(["events"]);
  });

  it("the CDN WASM version matches the installed package", () => {
    const pkg = JSON.parse(readFileSync(join(src, "..", "package.json"), "utf8"));
    expect(pkg.dependencies["@mediapipe/tasks-vision"]).toBe(MEDIAPIPE_VERSION);
  });

  it("explains camera failures", () => {
    expect(cameraErrorMessage({ name: "NotAllowedError" })).toBe("Camera permission denied");
    expect(cameraErrorMessage({ name: "NotFoundError" })).toBe("No webcam found");
    expect(cameraErrorMessage(new Error("boom"))).toBe("Hand tracking failed: boom");
  });
});
