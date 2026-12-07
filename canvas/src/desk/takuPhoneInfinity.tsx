import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { strokePath } from "../cards/ink";
import {
  ELEMENT_FAMILIES,
  elementMeta,
  renderElement,
  type ElementSpec,
} from "./vendor/orbitals/elements.js";
import { mountLanesPanel, type MountedLanesPanel } from "./vendor/orbitals/orbitals.js";
import "./vendor/orbitals/orbitals.base.css";
import "./vendor/orbitals/jarvis.css";
import "./vendor/orbitals/glass.css";
import { MIRROR_SLOTS } from "./takuMirror";
import { RIPPLE_TAKU_BRAND, RippleTakuAppIcon, RippleTakuLockup } from "./takuBrand";
import {
  registerJarvisWebGLOrb,
  TAKU_PHONE_ORBITALS_MOMENTS,
  takuPhoneOrbitalsScenario,
} from "./takuOrbitals";
import "./takuPhoneInfinity.css";

// ============================================================================
// Pure Spatial World Geometry (exported for tests & deterministic auto-nav)
// ============================================================================

export type InfinityIslandId = "home" | "orbitals" | "ink" | "screens" | "elements" | "tailnet";

export interface InfinityIslandSpec {
  id: InfinityIslandId;
  label: string;
  shortLabel: string;
  x: number; // world center X
  y: number; // world center Y
  w: number;
  h: number;
  defaultZoom: number;
  defaultMood: number;
  accent: string;
}

export const INFINITY_WORLD_BOUNDS = { width: 4400, height: 4000 } as const;

export const INFINITY_ISLANDS: readonly InfinityIslandSpec[] = [
  { id: "home", label: "Home Feed", shortLabel: "Feed", x: 0, y: 0, w: 390, h: 844, defaultZoom: 1, defaultMood: 0, accent: "#ff713e" },
  { id: "orbitals", label: "Orbitals · WebGL", shortLabel: "Orbitals", x: 540, y: 0, w: 390, h: 844, defaultZoom: 1, defaultMood: 1, accent: "#5bb8d4" },
  { id: "ink", label: "S-Pen Ink Studio", shortLabel: "S-Pen", x: 1060, y: 680, w: 390, h: 700, defaultZoom: 1, defaultMood: 0.85, accent: "#ff713e" },
  { id: "screens", label: "6× Virtual Phone Screens", shortLabel: "Screens", x: 260, y: -820, w: 640, h: 680, defaultZoom: 0.58, defaultMood: 1, accent: "#7fe8c8" },
  { id: "elements", label: "Elements BYO · 15 AODL", shortLabel: "Elements", x: -620, y: 600, w: 560, h: 640, defaultZoom: 0.66, defaultMood: 1, accent: "#a48bff" },
  { id: "tailnet", label: "Tailnet Multi-Canvas Mesh", shortLabel: "Tailnet", x: -640, y: -240, w: 540, h: 620, defaultZoom: 0.68, defaultMood: 1, accent: "#35c9c1" },
];

export const INFINITY_ISLAND_MAP: Record<InfinityIslandId, InfinityIslandSpec> = Object.fromEntries(
  INFINITY_ISLANDS.map((i) => [i.id, i]),
) as Record<InfinityIslandId, InfinityIslandSpec>;

export interface PeripheralIslandSpec {
  id: string;
  title: string;
  kicker: string;
  x: number;
  y: number;
  w: number;
  h: number;
  motif: "bars" | "lines" | "wave" | "grid";
  accent: string;
}

/** 12 atmospheric spatial context islands straddling all 4 perimeter edges at 0.20x–0.35x zoom. */
export const PERIPHERAL_ISLANDS: readonly PeripheralIslandSpec[] = [
  { id: "sound-atlas", title: "Sound Atlas", kicker: "Ambient · Spatial", x: 180, y: -1460, w: 420, h: 250, motif: "bars", accent: "#8ee4ff" },
  { id: "calendar-week", title: "Calendar Week", kicker: "SFO → NRT · Shifted", x: -460, y: -1420, w: 390, h: 270, motif: "lines", accent: "#ff9e7a" },
  { id: "pr-diffs", title: "PR #89 Diffs", kicker: "+142 −18 · Guard", x: 860, y: -1400, w: 400, h: 270, motif: "lines", accent: "#7fe8c8" },
  { id: "voice-notes", title: "Voice Notes", kicker: "Whisper · Local", x: 1080, y: -740, w: 370, h: 290, motif: "wave", accent: "#a48bff" },
  { id: "design-board", title: "Design Board", kicker: "Liquid Glass · Tokens", x: 1060, y: -120, w: 360, h: 320, motif: "grid", accent: "#ffcf6e" },
  { id: "terminal", title: "Terminal", kicker: "z0live-bridge · 8797", x: -1160, y: -860, w: 380, h: 270, motif: "lines", accent: "#7fe8c8" },
  { id: "health-trend", title: "Health Trend", kicker: "Oura 4 · WHOOP 5.0", x: -1180, y: 180, w: 380, h: 300, motif: "bars", accent: "#35c9c1" },
  { id: "docs", title: "Architecture Docs", kicker: "AODL · Contract", x: 160, y: 1180, w: 460, h: 270, motif: "lines", accent: "#8ee4ff" },
  { id: "receipts", title: "Verified Receipts", kicker: "ripple.review/v1", x: -460, y: 1260, w: 400, h: 270, motif: "grid", accent: "#7fe8c8" },
  { id: "research-graph", title: "Research Graph", kicker: "48 Linked Claims", x: 860, y: 1320, w: 420, h: 270, motif: "wave", accent: "#ff9e7a" },
  { id: "spatial-memory", title: "Recall Memory", kicker: "1,420 Threads", x: 180, y: 1620, w: 440, h: 250, motif: "bars", accent: "#a48bff" },
  { id: "tv-stage", title: "85\" Radial Atlas", kicker: "Living Room · Sync", x: 200, y: -1820, w: 440, h: 230, motif: "wave", accent: "#35c9c1" },
];

export function findInfinityIsland(id: string | null | undefined): InfinityIslandSpec | null {
  if (!id) return null;
  return (INFINITY_ISLAND_MAP as Record<string, InfinityIslandSpec | undefined>)[id] ?? null;
}

export interface BezierArcGeometry {
  sx: number;
  sy: number;
  cx: number;
  cy: number;
  ex: number;
  ey: number;
  pathD: string;
  pointAt(t: number): { x: number; y: number };
}

/** Deterministic quadratic Bezier flight path connecting two spatial islands across infinity. */
export function computeBezierArc(from: { x: number; y: number }, to: { x: number; y: number }): BezierArcGeometry {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy) || 1;
  const bend = Math.min(340, Math.max(120, dist * 0.28));
  const nx = -dy / dist;
  const ny = dx / dist;
  const cx = (from.x + to.x) * 0.5 + nx * bend;
  const cy = (from.y + to.y) * 0.5 + ny * bend;
  const pathD = `M ${from.x.toFixed(1)} ${from.y.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${to.x.toFixed(1)} ${to.y.toFixed(1)}`;
  const pointAt = (tRaw: number) => {
    const t = Math.max(0, Math.min(1, tRaw));
    const mt = 1 - t;
    return {
      x: mt * mt * from.x + 2 * mt * t * cx + t * t * to.x,
      y: mt * mt * from.y + 2 * mt * t * cy + t * t * to.y,
    };
  };
  return { sx: from.x, sy: from.y, cx, cy, ex: to.x, ey: to.y, pathD, pointAt };
}

function sampleBezierPartialPath(arc: BezierArcGeometry, p01: number, steps = 28): string {
  const clamped = Math.max(0, Math.min(1, p01));
  if (clamped <= 0.002) return "";
  const pts: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const pt = arc.pointAt((i / steps) * clamped);
    pts.push(`${i === 0 ? "M" : "L"} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`);
  }
  return pts.join(" ");
}

// ============================================================================
// Deterministic Seeded Starfield & S-Pen Strokes
// ============================================================================

const STARS = Array.from({ length: 56 }, (_, i) => {
  const s1 = Math.sin(i * 12.9898 + 4.1414) * 43758.5453;
  const s2 = Math.sin(i * 78.233 + 1.9191) * 24634.6345;
  const s3 = Math.sin(i * 39.425 + 8.17) * 19283.123;
  const r1 = s1 - Math.floor(s1);
  const r2 = s2 - Math.floor(s2);
  const r3 = s3 - Math.floor(s3);
  const colors = ["#8ee4ff", "#a48bff", "#ff9e7a", "#7fe8c8", "#ffffff"];
  return {
    id: i,
    x: (r1 - 0.5) * 2200,
    y: (r2 - 0.5) * 2600,
    size: 1.4 + r3 * 2.4,
    alpha: 0.25 + r3 * 0.55,
    color: colors[i % colors.length]!,
  };
});

// Normalized S-Pen strokes targeting the centered PR #89 liquid-glass card inside Island 3 (354x368 stage)
const SPEN_OVAL_PTS: [number, number, number][] = Array.from({ length: 30 }, (_, i) => {
  const a = (i / 29) * Math.PI * 2 - 0.25;
  return [0.365 + Math.cos(a) * 0.275, 0.648 + Math.sin(a) * 0.068, 0.48 + 0.30 * Math.sin(i * 0.35)];
});

const SPEN_UNDERLINE_PTS: [number, number, number][] = [
  [0.685, 0.692, 0.42],
  [0.735, 0.688, 0.65],
  [0.785, 0.684, 0.74],
  [0.835, 0.680, 0.68],
  [0.880, 0.668, 0.50],
];

const BYO_PILLS = [
  { name: "Claude", tier: "SUB", color: "#ff9e7a" },
  { name: "Codex", tier: "SUB", color: "#7fe8c8" },
  { name: "Gemini", tier: "SUB", color: "#6fb2ff" },
  { name: "Hermes", tier: "LOCAL", color: "#ffd68a" },
  { name: "S25 NPU", tier: "LFM3", color: "#35c9c1" },
  { name: "groot", tier: "JEPA", color: "#b68cff" },
] as const;

const HERO_AODL_SPECS: readonly ElementSpec[] = [
  { id: "solo", state: "running", provider: "local", effort: "min" },
  { id: "parallel", state: "running", provider: "anthropic", effort: "high" },
  { id: "council", state: "running", provider: "multi", effort: "max" },
  { id: "blackboard", state: "running", provider: "multi", effort: "high" },
  { id: "swarm", state: "running", provider: "google", effort: "high" },
  { id: "craid", state: "running", provider: "multi", effort: "max" },
];

const ALL_AODL_METAS = ELEMENT_FAMILIES.flatMap((f) => f.ids).slice(0, 15).map((id) => elementMeta(id));

// Background constellation links shown when zoomed out
const CONSTELLATION_LINKS: readonly [InfinityIslandId, InfinityIslandId][] = [
  ["home", "orbitals"],
  ["orbitals", "ink"],
  ["home", "screens"],
  ["orbitals", "screens"],
  ["home", "tailnet"],
  ["tailnet", "elements"],
  ["home", "elements"],
];

// ============================================================================
// Public Deterministic Capture & Inspection API (`window.__phoneInfinity`)
// ============================================================================

export interface PhoneInfinityApi {
  setCamera(x: number, y: number, zoom: number): void;
  setWorldMood(mood01: number): void;
  seekOrbitals(sec: number): void;
  setInkProgress(p01: number): void;
  setCarryBack(p01: number): void;
  setNavArc(fromId: string | null, toId: string | null, p01: number, label?: string): void;
  setEndCard(p01: number): void;
  renderer(): "webgl" | "vector";
  ready(): boolean;
}

declare global {
  interface Window {
    __phoneInfinity?: PhoneInfinityApi;
  }
}

interface CameraState {
  x: number;
  y: number;
  zoom: number;
}

interface NavArcState {
  fromId: string | null;
  toId: string | null;
  p01: number;
  label: string;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

// ============================================================================
// Main Component: `<TakuPhoneInfinity />`
// ============================================================================

export function TakuPhoneInfinity({ film = false }: { film?: boolean }) {
  // Ensure real Three.js WebGL `jarvis-orb` is registered before first render.
  const rendererKind = useMemo(() => registerJarvisWebGLOrb(), []);

  const [vp, setVp] = useState<{ w: number; h: number }>(() => ({
    w: typeof window !== "undefined" ? window.innerWidth : 390,
    h: typeof window !== "undefined" ? window.innerHeight : 844,
  }));

  const [cam, setCam] = useState<CameraState>({ x: 0, y: 0, zoom: 1 });
  const [mood, setMood] = useState<number>(0);
  const [orbitalsT, setOrbitalsT] = useState<number>(TAKU_PHONE_ORBITALS_MOMENTS.changed);
  const [inkProgress, setInkProgress] = useState<number>(0.88);
  const [carryBack, setCarryBack] = useState<number>(0);
  const [navArc, setNavArc] = useState<NavArcState>({ fromId: null, toId: null, p01: 0, label: "" });
  const [endCard, setEndCard] = useState<number>(0);
  const [userInk, setUserInk] = useState<Array<{ id: string; points: [number, number, number][] }>>([]);
  const [activeStroke, setActiveStroke] = useState<[number, number, number][] | null>(null);
  const [panelMounted, setPanelMounted] = useState(false);

  const camRef = useRef<CameraState>(cam);
  camRef.current = cam;
  const moodRef = useRef<number>(mood);
  moodRef.current = mood;
  const orbitalsHostRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<MountedLanesPanel | null>(null);
  const orbitalsTRef = useRef<number>(orbitalsT);
  orbitalsTRef.current = orbitalsT;
  const filmPausedRef = useRef<boolean>(film);
  const flightRafRef = useRef<number>(0);

  // Track viewport size crisply (handles 390x844 phone & any orientation)
  useEffect(() => {
    const onResize = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Mount PURE OG Orbitals Phone Layout (`theme: 'jarvis'`, `orb: 'jarvis-orb'`, `layout: 'phone'`, `board: 'v2'`, `max: 5`)
  useEffect(() => {
    const el = orbitalsHostRef.current;
    if (!el) return;
    registerJarvisWebGLOrb();
    el.innerHTML = "";
    const panel = mountLanesPanel(el, {
      theme: "jarvis",
      orb: "jarvis-orb",
      layout: "phone",
      board: "v2",
      max: 5,
      phoneSize: 176,
      fps: 30,
      dev: false,
    });
    panelRef.current = panel;
    const t0 = orbitalsTRef.current;
    panel.render(takuPhoneOrbitalsScenario.viewAt(t0), t0);
    setPanelMounted(true);
    return () => {
      panel.destroy();
      panelRef.current = null;
      setPanelMounted(false);
    };
  }, []);

  // Interactive playback loop for WebGL Jarvis orb (strictly disabled in `?film=1` mode or after seek)
  useEffect(() => {
    if (film) return;
    let raf = 0;
    let last = performance.now();
    const dur = takuPhoneOrbitalsScenario.duration;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (filmPausedRef.current) return;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const next = (orbitalsTRef.current + dt) % dur;
      orbitalsTRef.current = next;
      panelRef.current?.render(takuPhoneOrbitalsScenario.viewAt(next), next);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [film]);

  // Smooth spring-damped automatic navigation flight between islands (interactive mode)
  const flyToIsland = useCallback((targetId: InfinityIslandId) => {
    const target = INFINITY_ISLAND_MAP[targetId];
    if (!target) return;
    if (flightRafRef.current) cancelAnimationFrame(flightRafRef.current);

    // Find closest starting island for the Jev Auto-Nav Bezier comet arc
    const cur = camRef.current;
    let fromId: InfinityIslandId = "home";
    let bestD = Infinity;
    for (const isl of INFINITY_ISLANDS) {
      const d = Math.hypot(isl.x - cur.x, isl.y - cur.y);
      if (d < bestD) {
        bestD = d;
        fromId = isl.id;
      }
    }

    const startCam = { ...cur };
    const startMood = moodRef.current;
    const endCam = { x: target.x, y: target.y, zoom: target.defaultZoom };
    const endMood = target.defaultMood;
    const arcLabel = `Jev Auto-Nav · 267ms → ${target.label}`;
    const durationMs = fromId === targetId ? 480 : 920;
    const t0 = performance.now();
    const midZoom = fromId === targetId ? Math.min(startCam.zoom, endCam.zoom) : Math.min(startCam.zoom, endCam.zoom, 0.36);

    const step = (now: number) => {
      const p = clamp01((now - t0) / durationMs);
      const e = easeInOutCubic(p);
      // Graceful parabolic zoom arc out through infinity and back in
      const zoomDip = Math.sin(Math.PI * p);
      const linearZoom = startCam.zoom + (endCam.zoom - startCam.zoom) * e;
      const zoom = linearZoom * (1 - 0.65 * zoomDip) + midZoom * (0.65 * zoomDip);
      const nextCam = {
        x: startCam.x + (endCam.x - startCam.x) * e,
        y: startCam.y + (endCam.y - startCam.y) * e,
        zoom: Math.max(0.16, Math.min(2.2, zoom)),
      };
      camRef.current = nextCam;
      setCam(nextCam);
      const nextMood = startMood + (endMood - startMood) * e;
      moodRef.current = nextMood;
      setMood(nextMood);

      if (fromId !== targetId && p < 0.98) {
        setNavArc({ fromId, toId: targetId, p01: e, label: arcLabel });
      } else {
        setNavArc({ fromId: null, toId: null, p01: 0, label: "" });
      }

      if (p < 1) {
        flightRafRef.current = requestAnimationFrame(step);
      } else {
        flightRafRef.current = 0;
      }
    };
    flightRafRef.current = requestAnimationFrame(step);
  }, []);

  useEffect(() => {
    return () => {
      if (flightRafRef.current) cancelAnimationFrame(flightRafRef.current);
    };
  }, []);

  // Expose deterministic film & inspection API (`window.__phoneInfinity`)
  useEffect(() => {
    const api: PhoneInfinityApi = {
      setCamera(x: number, y: number, zoom: number) {
        if (flightRafRef.current) {
          cancelAnimationFrame(flightRafRef.current);
          flightRafRef.current = 0;
        }
        const next: CameraState = {
          x: Number.isFinite(x) ? x : 0,
          y: Number.isFinite(y) ? y : 0,
          zoom: Math.max(0.1, Math.min(4, Number.isFinite(zoom) ? zoom : 1)),
        };
        camRef.current = next;
        setCam(next);
      },
      setWorldMood(mood01: number) {
        const m = clamp01(mood01);
        moodRef.current = m;
        setMood(m);
      },
      seekOrbitals(sec: number) {
        filmPausedRef.current = true;
        const clamped = Math.max(0, Math.min(takuPhoneOrbitalsScenario.duration, Number.isFinite(sec) ? sec : 0));
        orbitalsTRef.current = clamped;
        setOrbitalsT(clamped);
        panelRef.current?.render(takuPhoneOrbitalsScenario.viewAt(clamped), clamped);
      },
      setInkProgress(p01: number) {
        setInkProgress(clamp01(p01));
      },
      setCarryBack(p01: number) {
        setCarryBack(clamp01(p01));
      },
      setNavArc(fromId: string | null, toId: string | null, p01: number, label?: string) {
        if (!fromId || !toId) {
          setNavArc({ fromId: null, toId: null, p01: 0, label: "" });
          return;
        }
        const dest = findInfinityIsland(toId);
        setNavArc({
          fromId,
          toId,
          p01: clamp01(p01),
          label: label ?? `Jev Auto-Nav · 267ms → ${dest?.label ?? toId}`,
        });
      },
      setEndCard(p01: number) {
        setEndCard(clamp01(p01));
      },
      renderer() {
        return registerJarvisWebGLOrb();
      },
      ready() {
        return panelRef.current != null;
      },
    };
    window.__phoneInfinity = api;
    return () => {
      if (window.__phoneInfinity === api) delete window.__phoneInfinity;
    };
  }, []);

  // Interactive pan & pinch/wheel zoom across infinity
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = rootRef.current;
    if (!el || film) return;
    const pts = new Map<number, { x: number; y: number }>();
    let pinchDist = 0;

    const onDown = (e: PointerEvent) => {
      if ((e.target as HTMLElement).closest("button,[data-ink-surface]")) return;
      if (flightRafRef.current) {
        cancelAnimationFrame(flightRafRef.current);
        flightRafRef.current = 0;
      }
      el.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        pinchDist = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      }
    };

    const onMove = (e: PointerEvent) => {
      const prev = pts.get(e.pointerId);
      if (!prev) return;
      const next = { x: e.clientX, y: e.clientY };
      if (pts.size === 1) {
        const dx = next.x - prev.x;
        const dy = next.y - prev.y;
        const c = camRef.current;
        const updated = { x: c.x - dx / c.zoom, y: c.y - dy / c.zoom, zoom: c.zoom };
        camRef.current = updated;
        setCam(updated);
      } else if (pts.size === 2) {
        const other = [...pts.entries()].find(([id]) => id !== e.pointerId)?.[1];
        pts.set(e.pointerId, next);
        if (other && pinchDist > 0) {
          const d = Math.hypot(next.x - other.x, next.y - other.y);
          const factor = d / pinchDist;
          const c = camRef.current;
          const updated = { ...c, zoom: Math.max(0.16, Math.min(2.2, c.zoom * factor)) };
          camRef.current = updated;
          setCam(updated);
          pinchDist = d;
        }
        return;
      }
      pts.set(e.pointerId, next);
    };

    const onUp = (e: PointerEvent) => {
      pts.delete(e.pointerId);
      pinchDist = 0;
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (flightRafRef.current) {
        cancelAnimationFrame(flightRafRef.current);
        flightRafRef.current = 0;
      }
      const c = camRef.current;
      const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002));
      const updated = { ...c, zoom: Math.max(0.16, Math.min(2.2, c.zoom * factor)) };
      camRef.current = updated;
      setCam(updated);
    };

    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
      el.removeEventListener("wheel", onWheel);
    };
  }, [film]);

  // S-Pen scripted + interactive freehand paths (rendered via real `perfect-freehand` `strokePath`)
  const inkPaths = useMemo(() => {
    const W = 354;
    const H = 368;
    const total = SPEN_OVAL_PTS.length + SPEN_UNDERLINE_PTS.length;
    const take = Math.round(total * inkProgress);
    const ovalCount = Math.min(SPEN_OVAL_PTS.length, take);
    const underCount = Math.max(0, Math.min(SPEN_UNDERLINE_PTS.length, take - SPEN_OVAL_PTS.length));
    const ovalD =
      ovalCount >= 2
        ? strokePath(
            SPEN_OVAL_PTS.slice(0, ovalCount).map(([nx, ny, pr]) => [nx * W, ny * H, pr]),
            6.2,
          )
        : "";
    const underD =
      underCount >= 2
        ? strokePath(
            SPEN_UNDERLINE_PTS.slice(0, underCount).map(([nx, ny, pr]) => [nx * W, ny * H, pr]),
            5.2,
          )
        : "";
    return { ovalD, underD };
  }, [inkProgress]);

  // Real `@kvnloo/orbitals/elements` SVGs for Island 5 (`jarvis` theme so they glow on liquid glass!)
  const heroAodlSvgs = useMemo(
    () =>
      HERO_AODL_SPECS.map((spec) => ({
        spec,
        meta: elementMeta(spec.id),
        svg: renderElement(spec, 3.2 + orbitalsT * 0.25, {
          theme: "jarvis",
          size: 78,
          labels: false,
          showOrbits: true,
          showStatusBadge: false,
        }),
      })),
    [orbitalsT],
  );

  // World-space camera transform: places world `(cam.x, cam.y)` directly at viewport center `(vp.w/2, vp.h/2)`
  const tx = vp.w / 2 - cam.x * cam.zoom;
  const ty = vp.h / 2 - cam.y * cam.zoom;
  const worldTransform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${cam.zoom.toFixed(5)})`;

  // Parallax Layer 1 (0.55x) & Layer 2 (0.85x) transforms
  const starScale = 0.72 + cam.zoom * 0.28;
  const starTx = vp.w / 2 - cam.x * 0.55 * cam.zoom;
  const starTy = vp.h / 2 - cam.y * 0.55 * cam.zoom;
  const gridStep = Math.max(22, Math.min(84, 48 * (0.45 + cam.zoom * 0.55)));
  const gridPosX = vp.w / 2 - cam.x * 0.85 * cam.zoom;
  const gridPosY = vp.h / 2 - cam.y * 0.85 * cam.zoom;

  // Full-bleed detection so 1.0x Home Feed & Orbitals sit seamlessly edge-to-edge with ZERO box border
  const isHomeFullbleed = cam.zoom >= 0.96 && Math.hypot(cam.x - 0, cam.y - 0) < 22;
  const isOrbitalsFullbleed = cam.zoom >= 0.96 && Math.hypot(cam.x - 540, cam.y - 0) < 22;
  const showIslandTags = cam.zoom < 0.78;
  const tagScale = Math.max(1, Math.min(1.75, 0.44 / Math.max(0.18, cam.zoom)));

  // Active Jev Auto-Nav Bezier trajectory geometry
  const activeArc = useMemo(() => {
    const from = findInfinityIsland(navArc.fromId);
    const to = findInfinityIsland(navArc.toId);
    if (!from || !to || navArc.p01 <= 0.005) return null;
    const geom = computeBezierArc(from, to);
    const partialD = sampleBezierPartialPath(geom, navArc.p01);
    const comet = geom.pointAt(navArc.p01);
    return { from, to, geom, partialD, comet };
  }, [navArc.fromId, navArc.toId, navArc.p01]);

  // Subtle edge-of-screen directional spatial ticks when zoomed in (hints at the infinite world beyond glass)
  const compassDots = useMemo(() => {
    if (cam.zoom < 0.72) return [];
    const margin = 4;
    const hw = vp.w / 2 - margin;
    const hh = vp.h / 2 - margin;
    const dots: Array<{ id: string; sx: number; sy: number; horizontal: boolean; opacity: number }> = [];
    for (const isl of INFINITY_ISLANDS) {
      const dx = (isl.x - cam.x) * cam.zoom;
      const dy = (isl.y - cam.y) * cam.zoom;
      if (Math.abs(dx) < vp.w * 0.45 && Math.abs(dy) < vp.h * 0.45) continue;
      const scaleX = hw / Math.max(1, Math.abs(dx));
      const scaleY = hh / Math.max(1, Math.abs(dy));
      const horizontal = scaleY < scaleX;
      const scale = Math.min(scaleX, scaleY);
      dots.push({
        id: isl.id,
        sx: vp.w / 2 + dx * scale,
        sy: vp.h / 2 + dy * scale,
        horizontal,
        opacity: 0.28,
      });
    }
    return dots;
  }, [cam.x, cam.y, cam.zoom, vp.w, vp.h]);

  // Carry-back animation curves (`carryBack: 0..1`)
  const carryReveal = easeInOutCubic(clamp01((carryBack - 0.14) / 0.72));
  const carryMoteOpacity = carryBack > 0.01 && carryBack < 0.62 ? Math.sin(clamp01(carryBack / 0.62) * Math.PI) : 0;
  const carryMoteY = -28 + clamp01(carryBack / 0.58) * 62;

  // Interactive S-Pen handlers on Island 3
  const onInkDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const r = e.currentTarget.getBoundingClientRect();
    const sx = ((e.clientX - r.left) / r.width) * 354;
    const sy = ((e.clientY - r.top) / r.height) * 368;
    e.currentTarget.setPointerCapture(e.pointerId);
    setActiveStroke([[sx, sy, e.pressure > 0 ? e.pressure : 0.6]]);
  };
  const onInkMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activeStroke) return;
    e.stopPropagation();
    const r = e.currentTarget.getBoundingClientRect();
    const sx = ((e.clientX - r.left) / r.width) * 354;
    const sy = ((e.clientY - r.top) / r.height) * 368;
    setActiveStroke((cur) => (cur ? [...cur, [sx, sy, e.pressure > 0 ? e.pressure : 0.6]] : null));
  };
  const onInkUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activeStroke) return;
    e.stopPropagation();
    if (activeStroke.length >= 2) {
      setUserInk((prev) => [...prev, { id: `u-${Date.now()}`, points: activeStroke }]);
    }
    setActiveStroke(null);
  };

  return (
    <div
      ref={rootRef}
      className={`pi-root${film ? " is-film" : ""}`}
      data-testid="phone-infinity"
      data-renderer={rendererKind}
      data-ready={panelMounted ? "1" : "0"}
      style={{ ["--pi-mood" as string]: mood.toFixed(4) }}
    >
      {/* Dynamic Breathing Luminous World Backdrop */}
      <div className="pi-bg-day" aria-hidden />
      <div className="pi-bg-night" aria-hidden />
      <div className="pi-bg-grain" aria-hidden />

      {/* Parallax Layer 1 (0.55x): Infinite Spatial Nebula Starfield */}
      <div
        className="pi-parallax-stars"
        aria-hidden
        style={{
          transform: `translate3d(${starTx.toFixed(1)}px, ${starTy.toFixed(1)}px, 0) scale(${starScale.toFixed(4)})`,
          opacity: (0.14 + mood * 0.82).toFixed(3),
        }}
      >
        <svg width="1" height="1" style={{ overflow: "visible" }}>
          <circle cx="0" cy="0" r="640" fill="none" stroke="rgba(142,228,255,0.08)" strokeWidth="1" strokeDasharray="4 10" />
          <circle cx="0" cy="0" r="1180" fill="none" stroke="rgba(164,139,255,0.06)" strokeWidth="1" strokeDasharray="3 14" />
          {STARS.map((s) => (
            <circle key={s.id} cx={s.x} cy={s.y} r={s.size} fill={s.color} opacity={s.alpha} />
          ))}
        </svg>
      </div>

      {/* Parallax Layer 2 (0.85x): Mathematically Infinite Coordinate Mote Grid */}
      <div
        className="pi-parallax-grid"
        aria-hidden
        style={{
          backgroundSize: `${gridStep.toFixed(1)}px ${gridStep.toFixed(1)}px`,
          backgroundPosition: `${gridPosX.toFixed(1)}px ${gridPosY.toFixed(1)}px`,
        }}
      />
      <div
        className="pi-parallax-grid-day"
        aria-hidden
        style={{
          backgroundSize: `${gridStep.toFixed(1)}px ${gridStep.toFixed(1)}px`,
          backgroundPosition: `${gridPosX.toFixed(1)}px ${gridPosY.toFixed(1)}px`,
        }}
      />

      {/* Continuous Infinite 2D Spatial World (`4400 x 4000 px`) */}
      <div className="pi-world" data-testid="phone-infinity-world" style={{ transform: worldTransform }}>
        {/* Back World SVG: Subtle Constellation Filaments connecting the spatial universe */}
        <svg className="pi-world-svg is-back" viewBox="-2400 -2200 4800 4400" aria-hidden>
          <defs>
            <linearGradient id="pi-constellation-grad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#8ee4ff" stopOpacity="0.34" />
              <stop offset="50%" stopColor="#a48bff" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#ff9e7a" stopOpacity="0.32" />
            </linearGradient>
          </defs>
          {CONSTELLATION_LINKS.map(([aId, bId]) => {
            const a = INFINITY_ISLAND_MAP[aId];
            const b = INFINITY_ISLAND_MAP[bId];
            const g = computeBezierArc(a, b);
            return (
              <path
                key={`${aId}-${bId}`}
                d={g.pathD}
                fill="none"
                stroke="url(#pi-constellation-grad)"
                strokeWidth="2.4"
                strokeDasharray="6 10"
                opacity={0.58}
              />
            );
          })}
        </svg>

        {/* Peripheral Infinite Overscan Ring (12 atmospheric glass context tiles) */}
        {PERIPHERAL_ISLANDS.map((p) => (
          <div
            key={p.id}
            className="pi-peripheral"
            data-peripheral={p.id}
            style={{ left: p.x - p.w / 2, top: p.y - p.h / 2, width: p.w, height: p.h }}
          >
            <div className="pi-periph-top">
              <div>
                <div className="pi-periph-kicker" style={{ color: p.accent }}>{p.kicker}</div>
                <div className="pi-periph-title">{p.title}</div>
              </div>
              <span
                style={{
                  width: 11,
                  height: 11,
                  borderRadius: "50%",
                  background: p.accent,
                  boxShadow: `0 0 14px ${p.accent}`,
                }}
              />
            </div>

            {p.motif === "bars" && (
              <div className="pi-periph-bars">
                {[36, 62, 48, 84, 70, 92, 54, 76, 42].map((h, i) => (
                  <i key={i} style={{ height: `${h}%` }} />
                ))}
              </div>
            )}
            {p.motif === "lines" && (
              <div className="pi-periph-lines">
                <i style={{ width: "92%" }} />
                <i style={{ width: "74%", background: `${p.accent}55` }} />
                <i style={{ width: "86%" }} />
                <i style={{ width: "58%" }} />
              </div>
            )}
            {p.motif === "wave" && (
              <svg viewBox="0 0 320 74" width="100%" height="74" aria-hidden>
                <path
                  d="M 0 42 Q 40 8 80 38 T 160 36 T 240 40 T 320 28"
                  fill="none"
                  stroke={p.accent}
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  opacity="0.82"
                />
                <path
                  d="M 0 54 Q 44 26 88 52 T 176 48 T 264 52 T 320 44"
                  fill="none"
                  stroke="rgba(255,255,255,0.34)"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
            )}
            {p.motif === "grid" && (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10, flex: 1 }}>
                {[0.24, 0.16, 0.22, 0.14, 0.28, 0.18].map((a, i) => (
                  <div
                    key={i}
                    style={{
                      borderRadius: 14,
                      background: `rgba(255,255,255,${a})`,
                      border: "1px solid rgba(255,255,255,0.22)",
                    }}
                  />
                ))}
              </div>
            )}
          </div>
        ))}

        {/* ================================================================
            ISLAND 1: HOME FEED at (0, 0), 390x844 — Sunlit Taku Pearl Glass
           ================================================================ */}
        <section
          className={`pi-island${!film && cam.zoom < 0.85 ? " is-clickable" : ""}`}
          data-island="home"
          data-testid="island-home"
          onClick={() => {
            if (!film && cam.zoom < 0.85) flyToIsland("home");
          }}
          style={{ left: -195, top: -422, width: 390, height: 844 }}
        >
          {showIslandTags && (
            <div className="pi-island-tag" style={{ transform: `scale(${tagScale.toFixed(2)})` }}>
              <i style={{ background: "#ff9e7a", boxShadow: "0 0 10px #ff9e7a" }} />
              Home Feed
            </div>
          )}

          <div className={`pi-home${isHomeFullbleed ? " is-fullbleed" : ""}`}>
            <div className="pi-status-bar">
              <span>9:41</span>
              <span className="pi-status-pill" data-testid="home-d0-pill">
                <i className="pi-status-dot" />
                Display 0 · Protected
              </span>
            </div>

            <div className="pi-home-head">
              <div className="pi-home-brand-row">
                <RippleTakuLockup variant="compact" />
                <span className="pi-concept-tag" data-testid="home-concept-pill">Concept</span>
              </div>
              <div className="pi-home-date">Monday · San Francisco · 62°</div>
              <h1 className="pi-home-title">Morning Brief</h1>
            </div>

            <div className="pi-home-stack">
              {/* ONE Calm Carry-Back Card: Answer + Proof + What Still Needs You (folds PR #89 card into itself!) */}
              {carryBack > 0.005 && (
                <div
                  className="pi-carry-wrap"
                  data-testid="home-carryback-card"
                  style={{
                    maxHeight: `${Math.round(carryReveal * 224)}px`,
                    overflow: carryBack >= 0.96 ? "visible" : "hidden",
                    opacity: carryReveal,
                    transform: `translateY(${((1 - carryReveal) * -14).toFixed(1)}px) scale(${(0.95 + 0.05 * carryReveal).toFixed(3)})`,
                  }}
                >
                  {carryMoteOpacity > 0.01 && (
                    <div
                      className="pi-carry-mote"
                      style={{
                        opacity: carryMoteOpacity.toFixed(3),
                        transform: `translate3d(0, ${carryMoteY.toFixed(1)}px, 0)`,
                      }}
                    />
                  )}
                  <article className="pi-carry-card">
                    <div className="pi-carry-top">
                      <span className="pi-carry-badge">✓ VERIFIED</span>
                      <span className="pi-carry-origin">✦ Returned from Infinite Canvas</span>
                    </div>
                    <h2 className="pi-carry-title">Display-0 Guard Fail-Closed</h2>
                    <p className="pi-carry-sub">
                      Proof: 14/14 checks green · Display 2 padding verified · Display 0 untouched.
                    </p>
                    <div className="pi-carry-needs" data-testid="home-carryback-needs">
                      <div className="pi-carry-needs-copy">
                        <span className="pi-carry-needs-kicker">NEEDS YOU</span>
                        <span className="pi-carry-needs-q">Merge PR #89?</span>
                      </div>
                      <div className="pi-carry-actions">
                        <span className="pi-carry-btn is-primary">Merge</span>
                        <span className="pi-carry-btn">Later</span>
                      </div>
                    </div>
                  </article>
                </div>
              )}

              {/* Card 1: Morning Flight UA 1842 */}
              <article className="pi-pearl-card" data-testid="home-card-flight">
                <div className="pi-pearl-row">
                  <span className="pi-tag-pill is-blue">UA 1842 · Gate B14</span>
                  <span className="pi-tag-pill is-green">On Time</span>
                </div>
                <div className="pi-flight-grid">
                  <div>
                    <div className="pi-iata">SFO</div>
                    <div className="pi-iata-sub">10:45 PDT</div>
                  </div>
                  <div className="pi-flight-arc">
                    <span className="pi-flight-meta">Boarding 10:15</span>
                    <div className="pi-flight-line" />
                    <span className="pi-flight-meta">TSA 9 min</span>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div className="pi-iata">NRT</div>
                    <div className="pi-iata-sub">+1 14:20</div>
                  </div>
                </div>
              </article>

              {/* Card 2: PR #89 Review — smoothly folds INTO the ONE Carry-Back card when carryBack lands */}
              {carryReveal < 0.98 && (
                <div
                  style={{
                    maxHeight: `${Math.round((1 - carryReveal) * 140)}px`,
                    opacity: (1 - carryReveal).toFixed(3),
                    overflow: "hidden",
                    marginBottom: carryReveal > 0.05 ? `${Math.round(-10 * carryReveal)}px` : undefined,
                  }}
                >
                  <article className="pi-pearl-card" data-testid="home-card-pr89">
                    <div className="pi-pearl-row">
                      <span className="pi-tag-pill is-coral">PR #89 · Open</span>
                      <span className="pi-tag-pill">Awaiting Review</span>
                    </div>
                    <h2 className="pi-card-h">Display-0 Bridge Guard + Feed Layout</h2>
                    <p className="pi-card-p">
                      kvnloo/ripple · Queued for multi-model check before merge.
                    </p>
                  </article>
                </div>
              )}

              {/* Card 3: Oura / WHOOP Recovery 88 */}
              <article className="pi-pearl-card" data-testid="home-card-recovery">
                <div className="pi-pearl-row">
                  <span className="pi-tag-pill">Oura 4 · WHOOP 5.0 MG</span>
                  <span className="pi-tag-pill is-green">Recovery 88</span>
                </div>
                <div className="pi-bio-row">
                  <div className="pi-bio-cell">
                    <strong>88</strong>
                    <span>Readiness</span>
                  </div>
                  <div className="pi-bio-cell">
                    <strong style={{ color: "#136d40" }}>84%</strong>
                    <span>Recovery</span>
                  </div>
                  <div className="pi-bio-cell">
                    <strong>71 ms</strong>
                    <span>HRV · Deep</span>
                  </div>
                </div>
              </article>
            </div>

            {/* Bottom Sleek #1b1b1b Sparkle Voice Pill */}
            <div className="pi-sparkle-dock">
              <button
                type="button"
                className="pi-sparkle-pill"
                data-testid="home-sparkle-pill"
                onClick={(e) => {
                  e.stopPropagation();
                  if (!film) flyToIsland("orbitals");
                }}
              >
                <span className="pi-sparkle-orb" aria-hidden>✦</span>
                <span className="pi-sparkle-copy">
                  {carryBack > 0.5 ? "PR #89 ready for your tap — ask anything…" : "Ask Taku Orbitals anything…"}
                </span>
                <span className="pi-sparkle-wave" aria-hidden>
                  <i style={{ height: 10 }} />
                  <i style={{ height: 18 }} />
                  <i style={{ height: 13 }} />
                  <i style={{ height: 8 }} />
                </span>
              </button>
            </div>
          </div>
        </section>

        {/* ================================================================
            ISLAND 2: ORBITALS at (540, 0), 390x844 — REAL WEBGL JARVIS ORB
           ================================================================ */}
        <section
          className={`pi-island${!film && cam.zoom < 0.85 ? " is-clickable" : ""}`}
          data-island="orbitals"
          data-testid="island-orbitals"
          onClick={() => {
            if (!film && cam.zoom < 0.85) flyToIsland("orbitals");
          }}
          style={{ left: 540 - 195, top: -422, width: 390, height: 844 }}
        >
          {showIslandTags && (
            <div className="pi-island-tag" style={{ transform: `scale(${tagScale.toFixed(2)})` }}>
              <i style={{ background: "#8ee4ff", boxShadow: "0 0 10px #8ee4ff" }} />
              Orbitals · WebGL
            </div>
          )}

          <div className={`pi-orbitals-island${isOrbitalsFullbleed ? " is-fullbleed" : ""}`}>
            <div ref={orbitalsHostRef} className="pi-orbitals-host" data-testid="infinity-orbitals-host" />
          </div>
        </section>

        {/* ================================================================
            ISLAND 3: S-PEN INK STUDIO at (1060, 680), 390x700
           ================================================================ */}
        <section
          className={`pi-island${!film && cam.zoom < 0.85 ? " is-clickable" : ""}`}
          data-island="ink"
          data-testid="island-ink"
          onClick={() => {
            if (!film && cam.zoom < 0.85) flyToIsland("ink");
          }}
          style={{ left: 1060 - 195, top: 680 - 350, width: 390, height: 700 }}
        >
          {showIslandTags && (
            <div className="pi-island-tag" style={{ transform: `scale(${tagScale.toFixed(2)})` }}>
              <i style={{ background: "#ff713e", boxShadow: "0 0 10px #ff713e" }} />
              S-Pen Ink
            </div>
          )}

          <div className="pi-glass-panel pi-ink-studio">
            <div className="pi-ink-head">
              <div>
                <div className="pi-glass-kicker">S-Pen · perfect-freehand</div>
                <h2 className="pi-glass-title">Circle &amp; Route Intent</h2>
              </div>
              <span className="pi-glass-pill is-coral">Display 2</span>
            </div>

            <div
              className="pi-ink-canvas-wrap"
              data-ink-surface
              data-testid="infinity-ink-surface"
              onPointerDown={onInkDown}
              onPointerMove={onInkMove}
              onPointerUp={onInkUp}
            >
              <article className="pi-ink-taku-card">
                <div className="pi-pearl-row">
                  <span className="pi-tag-pill is-coral">PR #89 · Mobile Feed</span>
                  <span className="pi-tag-pill is-green">14/14 Green</span>
                </div>
                <h3 className="pi-card-h">Safe-Area Padding &amp; Display-0 Guard</h3>
                <p className="pi-card-p">
                  Circle any element with S-Pen to dispatch an isolated UIAutomator2 verification run without touching Display 0.
                </p>
                <div className="pi-ink-card-spec">
                  <span style={{ whiteSpace: "nowrap" }}>390×844 bottom inset</span>
                  <span className="pi-tag-pill is-blue" style={{ whiteSpace: "nowrap", flex: "none" }}>Display 2</span>
                </div>
              </article>

              <svg className="pi-ink-overlay" viewBox="0 0 354 368" preserveAspectRatio="none" aria-label="S-Pen strokes">
                <defs>
                  <filter id="pi-coral-glow" x="-30%" y="-30%" width="160%" height="160%">
                    <feDropShadow dx="0" dy="0" stdDeviation="4.5" floodColor="#ff713e" floodOpacity="0.85" />
                  </filter>
                  <filter id="pi-blue-glow" x="-30%" y="-30%" width="160%" height="160%">
                    <feDropShadow dx="0" dy="0" stdDeviation="3.8" floodColor="#38bdf8" floodOpacity="0.85" />
                  </filter>
                </defs>
                {inkPaths.ovalD && (
                  <path d={inkPaths.ovalD} fill="#ff713e" fillOpacity={0.94} filter="url(#pi-coral-glow)" />
                )}
                {inkPaths.underD && (
                  <path d={inkPaths.underD} fill="#38bdf8" fillOpacity={0.95} filter="url(#pi-blue-glow)" />
                )}
                {userInk.map((s) => (
                  <path key={s.id} d={strokePath(s.points, 6)} fill="#ff713e" fillOpacity={0.92} filter="url(#pi-coral-glow)" />
                ))}
                {activeStroke && activeStroke.length >= 2 && (
                  <path d={strokePath(activeStroke, 6)} fill="#ff713e" fillOpacity={0.92} filter="url(#pi-coral-glow)" />
                )}
              </svg>
            </div>

            {/* Translucent `ripple.review/v1` receipt pills */}
            <div className="pi-ink-receipts">
              <div
                className="pi-receipt-pill"
                style={{
                  opacity: clamp01((inkProgress - 0.15) / 0.35),
                  transform: `translateY(${((1 - clamp01((inkProgress - 0.15) / 0.35)) * 10).toFixed(1)}px)`,
                }}
              >
                <div className="pi-receipt-left">
                  <span className="pi-receipt-idx">#1</span>
                  <span className="pi-receipt-text">S-Pen coral lasso · 30 pts</span>
                </div>
                <span className="pi-receipt-schema">ripple.review/v1</span>
              </div>

              <div
                className="pi-receipt-pill"
                style={{
                  opacity: clamp01((inkProgress - 0.55) / 0.35),
                  transform: `translateY(${((1 - clamp01((inkProgress - 0.55) / 0.35)) * 10).toFixed(1)}px)`,
                }}
              >
                <div className="pi-receipt-left">
                  <span className="pi-receipt-idx is-cyan">#2</span>
                  <span className="pi-receipt-text">route → Display 2 · UIA2</span>
                </div>
                <span className="pi-receipt-schema">ripple.review/v1</span>
              </div>
            </div>
          </div>
        </section>

        {/* ================================================================
            ISLAND 4: 6x VIRTUAL PHONE SCREENS at (260, -820), 640x680
           ================================================================ */}
        <section
          className={`pi-island${!film && cam.zoom < 0.85 ? " is-clickable" : ""}`}
          data-island="screens"
          data-testid="island-screens"
          onClick={() => {
            if (!film && cam.zoom < 0.85) flyToIsland("screens");
          }}
          style={{ left: 260 - 320, top: -820 - 340, width: 640, height: 680 }}
        >
          {showIslandTags && (
            <div className="pi-island-tag" style={{ transform: `scale(${tagScale.toFixed(2)})` }}>
              <i style={{ background: "#7fe8c8", boxShadow: "0 0 10px #7fe8c8" }} />
              6× Virtual Phone Screens
            </div>
          )}

          <div className="pi-glass-panel pi-screens-panel">
            {/* Emerald Display-0 Protective Halo + clean Stand-in pill */}
            <div className="pi-d0-halo">
              <div className="pi-d0-left">
                <i className="pi-d0-beacon" aria-hidden />
                <div>
                  <div className="pi-d0-title">Display 0 · Protected (Fail-Closed)</div>
                  <div className="pi-d0-sub">Agents run exclusively on Virtual Displays 2–7 · DISPLAY_0_GUARDED</div>
                </div>
              </div>
              <span className="pi-glass-pill is-standin" data-testid="screens-standin-pill">Stand-in</span>
            </div>

            {/* 3x2 Spatial Constellation of 6 Floating Glass Mini-Phones */}
            <div className="pi-phones-grid">
              {MIRROR_SLOTS.map((slot) => (
                <article key={slot.key} className="pi-mini-phone" data-slot={slot.key}>
                  <div className="pi-mini-notch" aria-hidden />
                  <div className="pi-mini-head">
                    <span className="pi-mini-did">Display {slot.displayId}</span>
                    <i
                      className="pi-mini-dot"
                      style={{
                        background: slot.accent === "#1b1b1b" ? "#8ee4ff" : slot.accent,
                        boxShadow: `0 0 10px ${slot.accent === "#1b1b1b" ? "#8ee4ff" : slot.accent}`,
                      }}
                    />
                  </div>
                  <div className="pi-mini-app">{slot.title.replace(/^Display \d+\s*·\s*/, "")}</div>
                  <div className="pi-mini-body">
                    <span>{slot.taskSummary}</span>
                    <div className="pi-mini-status">{slot.statusLine}</div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* ================================================================
            ISLAND 5: ELEMENTS BYO & 15 AODL TOPOLOGIES at (-620, 600), 560x640
           ================================================================ */}
        <section
          className={`pi-island${!film && cam.zoom < 0.85 ? " is-clickable" : ""}`}
          data-island="elements"
          data-testid="island-elements"
          onClick={() => {
            if (!film && cam.zoom < 0.85) flyToIsland("elements");
          }}
          style={{ left: -620 - 280, top: 600 - 320, width: 560, height: 640 }}
        >
          {showIslandTags && (
            <div className="pi-island-tag" style={{ transform: `scale(${tagScale.toFixed(2)})` }}>
              <i style={{ background: "#a48bff", boxShadow: "0 0 10px #a48bff" }} />
              Elements · 15 AODL
            </div>
          )}

          <div className="pi-glass-panel pi-elements-panel">
            <div className="pi-pearl-row">
              <div>
                <div className="pi-glass-kicker">Elements BYO · Zero API Markup</div>
                <h2 className="pi-glass-title">Personal Model Mesh &amp; AODL</h2>
              </div>
              <span className="pi-glass-pill is-coral">TypeSafe Jev · 267.6 ms</span>
            </div>

            {/* Translucent Liquid-Glass BYO Provider Pills */}
            <div className="pi-byo-grid">
              {BYO_PILLS.map((p) => (
                <div key={p.name} className="pi-byo-pill">
                  <span className="pi-byo-name">
                    <i className="pi-byo-orb" style={{ background: p.color, color: p.color }} />
                    {p.name}
                  </span>
                  <span className="pi-byo-tier">{p.tier}</span>
                </div>
              ))}
            </div>

            {/* 6 Live Animated `@kvnloo/orbitals/elements` Hero SVGs */}
            <div className="pi-aodl-hero-grid">
              {heroAodlSvgs.map(({ spec, meta, svg }) => (
                <div key={spec.id} className="pi-aodl-hero-tile" data-aodl={spec.id}>
                  <div className="pi-aodl-svg-box" dangerouslySetInnerHTML={{ __html: svg }} />
                  <span className="pi-aodl-label">{meta.symbol} · {meta.label}</span>
                </div>
              ))}
            </div>

            {/* Full 15-Topology Periodic Strip */}
            <div className="pi-aodl-strip">
              {ALL_AODL_METAS.map((m) => (
                <div key={m.id} className="pi-aodl-mini">
                  <b>{m.symbol}</b>
                  <span>{m.label}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ================================================================
            ISLAND 6: TAILNET MULTI-CANVAS MESH at (-640, -240), 540x620
           ================================================================ */}
        <section
          className={`pi-island${!film && cam.zoom < 0.85 ? " is-clickable" : ""}`}
          data-island="tailnet"
          data-testid="island-tailnet"
          onClick={() => {
            if (!film && cam.zoom < 0.85) flyToIsland("tailnet");
          }}
          style={{ left: -640 - 270, top: -240 - 310, width: 540, height: 620 }}
        >
          {showIslandTags && (
            <div className="pi-island-tag" style={{ transform: `scale(${tagScale.toFixed(2)})` }}>
              <i style={{ background: "#35c9c1", boxShadow: "0 0 10px #35c9c1" }} />
              Tailnet Mesh
            </div>
          )}

          <div className="pi-glass-panel pi-tailnet-panel">
            <div className="pi-pearl-row">
              <div>
                <div className="pi-glass-kicker">Encrypted WireGuard · Loro CRDT</div>
                <h2 className="pi-glass-title">One Surface Across Every Screen</h2>
              </div>
              <span className="pi-glass-pill is-emerald">P2P Mesh</span>
            </div>

            <div className="pi-mesh-stage">
              {/* Animated WireGuard Energy Filaments behind device tiles */}
              <svg className="pi-mesh-svg" viewBox="0 0 500 500" preserveAspectRatio="none" aria-hidden>
                <defs>
                  <linearGradient id="pi-wg-cyan" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#8ee4ff" />
                    <stop offset="100%" stopColor="#35c9c1" />
                  </linearGradient>
                  <linearGradient id="pi-wg-coral" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#ff9e7a" />
                    <stop offset="100%" stopColor="#a48bff" />
                  </linearGradient>
                </defs>
                <path d="M 250 105 C 160 155, 130 185, 125 235" fill="none" stroke="url(#pi-wg-cyan)" strokeWidth="2.5" opacity="0.72" />
                <path d="M 250 105 C 340 155, 370 185, 375 235" fill="none" stroke="url(#pi-wg-coral)" strokeWidth="2.5" opacity="0.72" />
                <path d="M 125 280 C 175 330, 325 330, 375 280" fill="none" stroke="url(#pi-wg-cyan)" strokeWidth="2" opacity="0.45" />
                <path d="M 250 110 L 250 390" fill="none" stroke="#bb80ff" strokeWidth="2" strokeDasharray="6 7" opacity="0.62" />
              </svg>

              <div className="pi-mesh-cards">
                <article className="pi-device-tile is-hub">
                  <div className="pi-pearl-row">
                    <span className="pi-device-name">Galaxy S25 Ultra</span>
                    <span className="pi-glass-pill is-emerald">Active Hub</span>
                  </div>
                  <div className="pi-device-role">Taku OS · Display 0 + Virtual 2..7 · LFM3 NPU</div>
                  <div className="pi-device-note">Primary handset running TypeSafe Jev and isolated virtual monitors.</div>
                </article>

                <article className="pi-device-tile">
                  <div className="pi-pearl-row">
                    <span className="pi-device-name">85&quot; Samsung Tizen TV</span>
                  </div>
                  <div className="pi-device-role">z0live-tv + radial-atlas</div>
                  <div className="pi-device-note">Living room spatial canvas synced at 60 fps over WireGuard.</div>
                </article>

                <article className="pi-device-tile">
                  <div className="pi-pearl-row">
                    <span className="pi-device-name">Lenovo Tab TB350FU</span>
                  </div>
                  <div className="pi-device-role">Ripple Desk + S-Pen</div>
                  <div className="pi-device-note">Tabletop tiling review surface for PR triage &amp; freehand ink.</div>
                </article>

                <article className="pi-device-tile">
                  <div className="pi-pearl-row">
                    <span className="pi-device-name">Oura 4 / WHOOP 5.0 MG</span>
                  </div>
                  <div className="pi-device-role">Biometrics · 88 / 84%</div>
                  <div className="pi-device-note">Streams recovery &amp; HRV straight into Morning Brief pacing.</div>
                </article>

                <article className="pi-device-tile">
                  <div className="pi-pearl-row">
                    <span className="pi-device-name">Elements Local Mesh</span>
                  </div>
                  <div className="pi-device-role">groot JEPA · Zero Cloud Hop</div>
                  <div className="pi-device-note">Deterministic encrypted peer sync — zero private IPs exposed.</div>
                </article>

                <article className="pi-device-tile is-concept">
                  <div className="pi-pearl-row">
                    <span className="pi-device-name">Car Driving Mode</span>
                    <span className="pi-glass-pill is-concept">Concept</span>
                  </div>
                  <div className="pi-device-role">Eyes-Free Voice-Only Orbitals</div>
                  <div className="pi-device-note">Spoken summaries with barge-in; visual decisions deferred until parked.</div>
                </article>
              </div>
            </div>
          </div>
        </section>

        {/* Front World SVG: Automatic Navigation Glowing Bezier Arc + Travelling Comet Mote */}
        {activeArc && (
          <svg className="pi-world-svg is-front" viewBox="-2400 -2200 4800 4400" aria-hidden>
            <defs>
              <linearGradient id="pi-nav-arc-grad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#ff9e7a" />
                <stop offset="50%" stopColor="#8ee4ff" />
                <stop offset="100%" stopColor="#7fe8c8" />
              </linearGradient>
              <filter id="pi-comet-glow" x="-60%" y="-60%" width="220%" height="220%">
                <feGaussianBlur stdDeviation="12" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Full preview trajectory guide */}
            <path
              d={activeArc.geom.pathD}
              fill="none"
              stroke="rgba(142, 228, 255, 0.28)"
              strokeWidth="4"
              strokeDasharray="10 12"
            />

            {/* Glowing drawn flight beam up to progress p01 */}
            {activeArc.partialD && (
              <path
                d={activeArc.partialD}
                fill="none"
                stroke="url(#pi-nav-arc-grad)"
                strokeWidth="7"
                strokeLinecap="round"
                filter="url(#pi-comet-glow)"
              />
            )}

            {/* Origin anchor ring */}
            <circle cx={activeArc.from.x} cy={activeArc.from.y} r="14" fill="#ff9e7a" opacity="0.85" />
            <circle cx={activeArc.from.x} cy={activeArc.from.y} r="28" fill="none" stroke="#ff9e7a" strokeWidth="3" opacity="0.5" />

            {/* Travelling comet mote */}
            <circle cx={activeArc.comet.x} cy={activeArc.comet.y} r="26" fill="#8ee4ff" opacity="0.32" filter="url(#pi-comet-glow)" />
            <circle cx={activeArc.comet.x} cy={activeArc.comet.y} r="13" fill="#ffffff" filter="url(#pi-comet-glow)" />

            {/* Destination arrival pulse ring */}
            {navArc.p01 > 0.65 && (
              <circle
                cx={activeArc.to.x}
                cy={activeArc.to.y}
                r={24 + ((navArc.p01 - 0.65) / 0.35) * 64}
                fill="none"
                stroke="#7fe8c8"
                strokeWidth="4"
                opacity={((1 - (navArc.p01 - 0.65) / 0.35) * 0.85).toFixed(2)}
              />
            )}
          </svg>
        )}
      </div>

      {/* Subtle Edge-of-Screen Directional Spatial Ticks (hints at infinite world when zoomed in) */}
      {compassDots.map((d) => (
        <span
          key={d.id}
          className={`pi-compass-dot${d.horizontal ? " is-h" : " is-v"}${mood < 0.4 ? " is-day" : ""}`}
          style={{ left: `${d.sx.toFixed(1)}px`, top: `${d.sy.toFixed(1)}px`, opacity: d.opacity }}
          aria-hidden
        />
      ))}

      {/* Ultra-minimal Auto-Nav Floating Pill (fades in ONLY during active flights) */}
      {activeArc && navArc.p01 > 0.01 && navArc.p01 < 0.99 && navArc.label && (
        <div className="pi-autonav-pill" data-testid="autonav-pill">
          <i className="pi-autonav-dot" aria-hidden />
          <span>{navArc.label}</span>
        </div>
      )}

      {/* Interactive Quick-Jump Bar (strictly hidden in ?film=1 capture mode and during active nav pill) */}
      {!film && !activeArc && (
        <nav className="pi-quickbar" aria-label="Infinite phone islands">
          {INFINITY_ISLANDS.map((isl) => {
            const active = Math.hypot(cam.x - isl.x, cam.y - isl.y) < 160 && cam.zoom > 0.45;
            return (
              <button
                key={isl.id}
                type="button"
                className={`pi-quickbtn${active ? " is-active" : ""}`}
                onClick={() => flyToIsland(isl.id)}
              >
                {isl.shortLabel}
              </button>
            );
          })}
          <button
            type="button"
            className={`pi-quickbtn${cam.zoom < 0.4 ? " is-active" : ""}`}
            onClick={() => {
              if (flightRafRef.current) cancelAnimationFrame(flightRafRef.current);
              const next = { x: 180, y: -40, zoom: 0.25 };
              camRef.current = next;
              setCam(next);
              moodRef.current = 1;
              setMood(1);
            }}
          >
            ∞
          </button>
        </nav>
      )}

      {/* Subtle Top Co-Brand Glass Pill when zoomed out across Infinity */}
      {cam.zoom < 0.45 && (
        <div className="pi-infinity-brand" data-testid="infinity-brand-pill" aria-hidden>
          <RippleTakuLockup variant="glass" />
        </div>
      )}

      {/* Optional Clean Glass End-Card Overlay */}
      {endCard > 0.005 && (
        <div className="pi-endcard" style={{ opacity: endCard.toFixed(3) }} data-testid="infinity-endcard">
          <div
            className="pi-endcard-box"
            style={{ transform: `scale(${(0.95 + 0.05 * endCard).toFixed(3)})` }}
          >
            <div style={{ display: "flex", justifyContent: "center", marginBottom: 14 }}>
              <RippleTakuAppIcon size={52} />
            </div>
            <div className="pi-endcard-kicker">{RIPPLE_TAKU_BRAND.tagline}</div>
            <h2 className="pi-endcard-title">{RIPPLE_TAKU_BRAND.name}</h2>
            <p className="pi-endcard-sub">
              Five BYO models orbiting. Six virtual phone screens. One calm card back in your Feed.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
