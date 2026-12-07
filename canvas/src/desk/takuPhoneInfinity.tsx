import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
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
  describePhoneOrbitalsAt,
  registerJarvisWebGLOrb,
  TAKU_PHONE_ORBITALS_MOMENTS,
  takuPhoneOrbitalsScenario,
} from "./takuOrbitals";
import {
  buildVoiceArtifactPayload,
  computePoseLayout,
  CONNECTED_SURFACE_MAP,
  CONNECTED_SURFACES,
  dispatchArtifactToTv,
  formatBearingDeg,
  normalizeDeg,
  resolveFlickTarget,
  resolveTvBase,
  type ConnectedSurfaceId,
  type SpatialSurfaceId,
  type TvDispatchResult,
  type UserPose,
} from "./takuSpatialSurface";
import "./takuPhoneInfinity.css";

// ============================================================================
// Pure Spatial World Geometry (exported for tests & deterministic auto-nav)
// ============================================================================

export type InfinityIslandId = SpatialSurfaceId;

export interface InfinityIslandSpec {
  id: InfinityIslandId;
  label: string;
  shortLabel: string;
  x: number; // default world center X at headingDeg = 0
  y: number; // default world center Y at headingDeg = 0
  w: number;
  h: number;
  defaultZoom: number;
  defaultMood: number;
  accent: string;
}

export const INFINITY_WORLD_BOUNDS = { width: 4600, height: 4200 } as const;

const DEFAULT_POSE_LAYOUT = computePoseLayout({ headingDeg: 0, pitchDeg: 0 });

export const INFINITY_ISLANDS: readonly InfinityIslandSpec[] = [
  {
    id: "home",
    label: "Home Feed",
    shortLabel: "Feed",
    x: 0,
    y: 0,
    w: 390,
    h: 844,
    defaultZoom: 1,
    defaultMood: 0,
    accent: "#ff5a1f",
  },
  ...CONNECTED_SURFACES.map((surface) => {
    const pos = DEFAULT_POSE_LAYOUT.positions[surface.id];
    return {
      id: surface.id,
      label: surface.label,
      shortLabel: surface.id === "tv" ? '85" TV' : surface.id === "tablet" ? "Tab" : surface.shortLabel,
      x: pos.x,
      y: pos.y,
      w: surface.w,
      h: surface.h,
      defaultZoom: surface.defaultZoom,
      defaultMood: surface.defaultMood,
      accent: surface.accent,
    };
  }),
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

/** 12 atmospheric spatial context islands straddling all 4 perimeter edges with zero overlap at headingDeg = 0. */
export const PERIPHERAL_ISLANDS: readonly PeripheralIslandSpec[] = [
  { id: "sound-atlas", title: "Sound Atlas", kicker: "Ambient · Spatial", x: 0, y: -1380, w: 420, h: 230, motif: "bars", accent: "#8ee4ff" },
  { id: "calendar-week", title: "Calendar Week", kicker: "SFO → NRT · Shifted", x: -680, y: -1300, w: 390, h: 250, motif: "lines", accent: "#ff9e7a" },
  { id: "pr-diffs", title: "PR #89 Diffs", kicker: "+142 −18 · Guard", x: 680, y: -1300, w: 400, h: 250, motif: "lines", accent: "#7fe8c8" },
  { id: "voice-notes", title: "Voice Notes", kicker: "Whisper · Local", x: 1140, y: -680, w: 370, h: 280, motif: "wave", accent: "#a48bff" },
  { id: "design-board", title: "Design Board", kicker: "Liquid Glass · Tokens", x: 1140, y: -60, w: 360, h: 300, motif: "grid", accent: "#ffcf6e" },
  { id: "research-graph", title: "Research Graph", kicker: "48 Linked Claims", x: 1200, y: 660, w: 400, h: 280, motif: "wave", accent: "#ff9e7a" },
  { id: "terminal", title: "Terminal", kicker: "z0live-bridge · 8797", x: -1240, y: -680, w: 380, h: 270, motif: "lines", accent: "#7fe8c8" },
  { id: "health-trend", title: "Health Trend", kicker: "Oura 4 · WHOOP 5.0", x: -1260, y: -20, w: 380, h: 300, motif: "bars", accent: "#35c9c1" },
  { id: "spatial-memory", title: "Recall Memory", kicker: "1,420 Threads", x: -1220, y: 680, w: 390, h: 270, motif: "bars", accent: "#a48bff" },
  { id: "docs", title: "Architecture Docs", kicker: "AODL · Contract", x: 0, y: 1380, w: 440, h: 240, motif: "lines", accent: "#8ee4ff" },
  { id: "receipts", title: "Verified Receipts", kicker: "ripple.review/v1", x: -640, y: 1360, w: 400, h: 250, motif: "grid", accent: "#7fe8c8" },
  { id: "warp-audio", title: "Denon AVR · Warp", kicker: "Room Audio · Ad-Mute", x: 680, y: 1380, w: 420, h: 250, motif: "wave", accent: "#35c9c1" },
];

const LEGACY_ISLAND_ALIASES: Record<string, InfinityIslandId> = {
  tailnet: "tablet",
  ink: "home",
};

export function findInfinityIsland(id: string | null | undefined): InfinityIslandSpec | null {
  if (!id) return null;
  const resolved = (LEGACY_ISLAND_ALIASES[id] ?? id) as InfinityIslandId;
  return (INFINITY_ISLAND_MAP as Record<string, InfinityIslandSpec | undefined>)[resolved] ?? null;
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
// Deterministic Seeded Starfield & Shared Artifact S-Pen Strokes (`320 × 220`)
// ============================================================================

const ARTIFACT_STAGE_W = 320;
const ARTIFACT_STAGE_H = 220;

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
    x: (r1 - 0.5) * 2400,
    y: (r2 - 0.5) * 2600,
    size: 1.4 + r3 * 2.4,
    alpha: 0.25 + r3 * 0.55,
    color: colors[i % colors.length]!,
  };
});

/** Hand-drawn S-Pen Vermilion oval encircling the broken 24px bottom inset (`y ≈ 186` in `320×220`) cleanly outside the text. */
const ARTIFACT_OVAL_PTS: [number, number, number][] = Array.from({ length: 36 }, (_, i) => {
  const a = (i / 35) * Math.PI * 2 - 0.28;
  const wobbleX = Math.sin(i * 0.7) * 0.006;
  const wobbleY = Math.cos(i * 0.9) * 0.005;
  return [
    0.50 + Math.cos(a) * 0.452 + wobbleX,
    0.848 + Math.sin(a) * 0.132 + wobbleY,
    0.46 + 0.30 * Math.sin(i * 0.32),
  ];
});

/** Hand-drawn Cyan callout leader sweeping cleanly from the coral oval right into the bottom border of the voice pin. */
const ARTIFACT_CALLOUT_PTS: [number, number, number][] = [
  [0.74, 0.72, 0.45],
  [0.758, 0.685, 0.64],
  [0.77, 0.648, 0.72],
  [0.775, 0.618, 0.64],
  [0.775, 0.595, 0.52],
];

const ARTIFACT_VOICE_PIN_COPY = "Fix 24px bottom inset · keep Display 0 clear";
const ARTIFACT_TRANSCRIPT =
  "Look at this inset bug. Circle it, ask 5 models if the bridge is safe, and fix it in the background.";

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

// Background constellation links connecting connected room surfaces dynamically
const CONSTELLATION_LINKS: readonly [InfinityIslandId, InfinityIslandId][] = [
  ["home", "tv"],
  ["home", "orbitals"],
  ["home", "tablet"],
  ["home", "screens"],
  ["home", "elements"],
  ["tv", "orbitals"],
  ["tv", "tablet"],
  ["orbitals", "screens"],
  ["tablet", "elements"],
];

// ============================================================================
// Public Deterministic Capture & Inspection API (`window.__phoneInfinity`)
// ============================================================================

export type FlickTargetId = "tv" | "tablet" | "screens" | "orbitals" | "elements";

export interface PhoneInfinityApi {
  setCamera(x: number, y: number, zoom: number): void;
  setWorldMood(mood01: number): void;
  seekOrbitals(sec: number): void;
  setInkProgress(p01: number): void;
  setCarryBack(p01: number): void;
  setNavArc(fromId: string | null, toId: string | null, p01: number, label?: string): void;
  setEndCard(p01: number): void;
  setUserPose(headingDeg: number, pitchDeg?: number): void;
  setArtifactFocus(p01: number): void;
  setAnnotationProgress(p01: number): void;
  setFlickTransfer(p01: number, targetId?: "tv" | "tablet" | "screens"): void;
  setSparkleDockOpacity(a01: number): void;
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
const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;

function bearingArrow(relDeg: number): string {
  const r = normalizeDeg(relDeg);
  if (Math.abs(r) <= 38) return "↑";
  if (r > 38 && r <= 125) return "→";
  if (r < -38 && r >= -125) return "←";
  return r > 0 ? "↘" : "↙";
}

/** Shared annotated PR #89 mobile layout preview (rendered on Phone Artifact Studio, Flying Card, AND 85" Samsung TV). */
function AnnotatedPr89Preview({
  ovalD,
  calloutD,
  userInk,
  activeStroke,
  annotationProgress,
  svgIdPrefix,
  compact = false,
  interactive = false,
  onInkDown,
  onInkMove,
  onInkUp,
}: {
  ovalD: string;
  calloutD: string;
  userInk: Array<{ id: string; points: [number, number, number][] }>;
  activeStroke: [number, number, number][] | null;
  annotationProgress: number;
  svgIdPrefix: string;
  compact?: boolean;
  interactive?: boolean;
  onInkDown?: (e: React.PointerEvent<HTMLDivElement>) => void;
  onInkMove?: (e: React.PointerEvent<HTMLDivElement>) => void;
  onInkUp?: (e: React.PointerEvent<HTMLDivElement>) => void;
}) {
  const pinReveal = easeOutCubic(clamp01(annotationProgress));
  return (
    <div
      className={`pi-art-stage${compact ? " is-compact" : ""}${interactive ? " is-interactive" : ""}`}
      data-ink-surface={interactive ? "1" : undefined}
      data-testid={interactive ? "artifact-ink-surface" : undefined}
      onPointerDown={interactive ? onInkDown : undefined}
      onPointerMove={interactive ? onInkMove : undefined}
      onPointerUp={interactive ? onInkUp : undefined}
    >
      {/* Realistic 390×844 Mobile Feed Preview inside the Artifact Stage */}
      <div className="pi-art-mock" aria-hidden>
        <div className="pi-art-mock-top">
          <span>9:41 · Mobile Feed</span>
          <span className="pi-art-mock-dim">390×844</span>
        </div>
        <div className="pi-art-mock-card">
          <div className="pi-art-mock-line is-short" />
          <div className="pi-art-mock-row">
            <span className="pi-art-mock-iata">SFO</span>
            <i className="pi-art-mock-bar" />
            <span className="pi-art-mock-iata">NRT</span>
          </div>
        </div>
        <div className="pi-art-mock-card is-mid">
          <div className="pi-art-mock-line is-med" />
          <div className="pi-art-mock-pills">
            <i />
            <i />
            <i />
          </div>
        </div>
        {/* Highlighted broken bottom safe-area inset zone */}
        <div className="pi-art-inset-zone">
          <div className="pi-art-inset-hatch" />
          <div className="pi-art-inset-meta">
            <span className="pi-art-inset-label">Safe-Area Inset · 390×844</span>
            <span className="pi-art-inset-badge">bottom padding +24px</span>
          </div>
        </div>
      </div>

      {/* Live spoken voice annotation callout pin attached above-right of the circled inset */}
      {pinReveal > 0.02 && (
        <div
          className="pi-voice-pin"
          data-testid={interactive ? "artifact-voice-pin" : undefined}
          style={{
            opacity: pinReveal.toFixed(3),
            transform: `translate3d(0, ${((1 - pinReveal) * 8).toFixed(1)}px, 0) scale(${(0.92 + 0.08 * pinReveal).toFixed(3)})`,
          }}
        >
          <div className="pi-voice-pin-head">
            <span className="pi-voice-wave" aria-hidden>
              <i style={{ height: 6 }} />
              <i style={{ height: 12 }} />
              <i style={{ height: 9 }} />
              <i style={{ height: 5 }} />
            </span>
            <span className="pi-voice-pin-tag">VOICE ANNOTATION</span>
          </div>
          <div className="pi-voice-pin-copy">“{ARTIFACT_VOICE_PIN_COPY}”</div>
        </div>
      )}

      {/* Real `perfect-freehand` glowing #FF5A1F S-Pen circle + #38BDF8 cyan callout leader */}
      <svg
        className="pi-art-svg"
        viewBox={`0 0 ${ARTIFACT_STAGE_W} ${ARTIFACT_STAGE_H}`}
        preserveAspectRatio="none"
        aria-label="S-Pen annotation strokes"
      >
        <defs>
          <filter id={`${svgIdPrefix}-coral`} x="-30%" y="-30%" width="160%" height="160%">
            <feDropShadow dx="0" dy="0" stdDeviation="4.5" floodColor="#ff5a1f" floodOpacity="0.92" />
          </filter>
          <filter id={`${svgIdPrefix}-cyan`} x="-30%" y="-30%" width="160%" height="160%">
            <feDropShadow dx="0" dy="0" stdDeviation="3.6" floodColor="#38bdf8" floodOpacity="0.9" />
          </filter>
        </defs>
        {ovalD && <path d={ovalD} fill="#ff5a1f" fillOpacity={0.96} filter={`url(#${svgIdPrefix}-coral)`} />}
        {calloutD && (
          <path d={calloutD} fill="#38bdf8" fillOpacity={0.96} filter={`url(#${svgIdPrefix}-cyan)`} />
        )}
        {calloutD && pinReveal > 0.2 && (
          <circle cx="248" cy="131" r="4.5" fill="#38bdf8" filter={`url(#${svgIdPrefix}-cyan)`} />
        )}
        {userInk.map((s) => (
          <path
            key={s.id}
            d={strokePath(s.points, 5.6)}
            fill="#ff5a1f"
            fillOpacity={0.94}
            filter={`url(#${svgIdPrefix}-coral)`}
          />
        ))}
        {activeStroke && activeStroke.length >= 2 && (
          <path
            d={strokePath(activeStroke, 5.6)}
            fill="#ff5a1f"
            fillOpacity={0.94}
            filter={`url(#${svgIdPrefix}-coral)`}
          />
        )}
      </svg>
    </div>
  );
}

// ============================================================================
// Main Component: `<TakuPhoneInfinity />`
// ============================================================================

export function TakuPhoneInfinity({ film = false }: { film?: boolean }) {
  // Ensure real Three.js WebGL `jarvis-orb` is registered before first render.
  const rendererKind = useMemo(() => registerJarvisWebGLOrb(), []);
  const tvBase = useMemo(() => resolveTvBase(), []);

  const [vp, setVp] = useState<{ w: number; h: number }>(() => ({
    w: typeof window !== "undefined" ? window.innerWidth : 390,
    h: typeof window !== "undefined" ? window.innerHeight : 844,
  }));

  const [cam, setCam] = useState<CameraState>({ x: 0, y: 0, zoom: 1 });
  const [mood, setMood] = useState<number>(0);
  const [pose, setPose] = useState<UserPose>({ headingDeg: 0, pitchDeg: 0 });
  const [imuEnabled, setImuEnabled] = useState<boolean>(false);
  const [orbitalsT, setOrbitalsT] = useState<number>(TAKU_PHONE_ORBITALS_MOMENTS.changed);
  const [artifactFocus, setArtifactFocus] = useState<number>(0);
  const [inkProgress, setInkProgress] = useState<number>(0.92);
  const [annotationProgress, setAnnotationProgress] = useState<number>(0.95);
  const [flickTransfer, setFlickTransfer] = useState<number>(0);
  const [flickTarget, setFlickTarget] = useState<ConnectedSurfaceId>("tv");
  const [tvDispatch, setTvDispatch] = useState<TvDispatchResult | null>(null);
  const [carryBack, setCarryBack] = useState<number>(0);
  const [navArc, setNavArc] = useState<NavArcState>({ fromId: null, toId: null, p01: 0, label: "" });
  const [endCard, setEndCard] = useState<number>(0);
  const [sparkleDockOpacity, setSparkleDockOpacity] = useState<number>(1);
  const [userInk, setUserInk] = useState<Array<{ id: string; points: [number, number, number][] }>>([]);
  const [activeStroke, setActiveStroke] = useState<[number, number, number][] | null>(null);
  const [panelMounted, setPanelMounted] = useState(false);
  const [orbCenterY, setOrbCenterY] = useState<number>(130);
  const [dragLiftPx, setDragLiftPx] = useState<number>(0);

  const poseLayout = useMemo(() => computePoseLayout(pose), [pose.headingDeg, pose.pitchDeg]);
  const poseLayoutRef = useRef(poseLayout);
  poseLayoutRef.current = poseLayout;

  const camRef = useRef<CameraState>(cam);
  camRef.current = cam;
  const moodRef = useRef<number>(mood);
  moodRef.current = mood;
  const poseRef = useRef<UserPose>(pose);
  poseRef.current = pose;

  const orbitalsHostRef = useRef<HTMLDivElement>(null);
  const orbitalsIslandRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<MountedLanesPanel | null>(null);
  const orbitalsTRef = useRef<number>(orbitalsT);
  orbitalsTRef.current = orbitalsT;
  const filmPausedRef = useRef<boolean>(film);
  const flightRafRef = useRef<number>(0);
  const flickRafRef = useRef<number>(0);
  const imuBaselineRef = useRef<number | null>(null);

  // Track viewport size crisply (handles 390×844 phone & any orientation)
  useEffect(() => {
    const onResize = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Optional live `deviceorientation` IMU tracking in interactive mode (`!film`)
  useEffect(() => {
    if (film || !imuEnabled || typeof window === "undefined") return;
    imuBaselineRef.current = null;
    const onOrientation = (ev: DeviceOrientationEvent) => {
      if (typeof ev.alpha !== "number") return;
      if (imuBaselineRef.current == null) imuBaselineRef.current = ev.alpha;
      const headingDeg = normalizeDeg(imuBaselineRef.current - ev.alpha);
      const pitchDeg = typeof ev.beta === "number" ? Math.max(-35, Math.min(35, ev.beta - 45)) : 0;
      const next = { headingDeg, pitchDeg };
      poseRef.current = next;
      setPose(next);
    };
    window.addEventListener("deviceorientation", onOrientation);
    return () => window.removeEventListener("deviceorientation", onOrientation);
  }, [film, imuEnabled]);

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

  // Keep concentric SVG halo ring pixel-centered on `.lk-orbit-host` inside Orbitals island
  useLayoutEffect(() => {
    const host = orbitalsHostRef.current;
    if (!host) return;
    const orbitEl = host.querySelector<HTMLElement>(".lk-orbit-host");
    if (!orbitEl) return;
    const measure = () => {
      const top = orbitEl.offsetTop + orbitEl.offsetHeight / 2;
      if (Number.isFinite(top) && top > 40) setOrbCenterY(top);
    };
    measure();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    ro?.observe(orbitEl);
    return () => ro?.disconnect();
  }, [panelMounted, orbitalsT]);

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

  // S-Pen scripted + interactive freehand paths (rendered via real `perfect-freehand` `strokePath`)
  const inkPaths = useMemo(() => {
    const total = ARTIFACT_OVAL_PTS.length + ARTIFACT_CALLOUT_PTS.length;
    const take = Math.round(total * inkProgress);
    const ovalCount = Math.min(ARTIFACT_OVAL_PTS.length, take);
    const calloutCount = Math.max(0, Math.min(ARTIFACT_CALLOUT_PTS.length, take - ARTIFACT_OVAL_PTS.length));
    const ovalD =
      ovalCount >= 2
        ? strokePath(
            ARTIFACT_OVAL_PTS.slice(0, ovalCount).map(([nx, ny, pr]) => [
              nx * ARTIFACT_STAGE_W,
              ny * ARTIFACT_STAGE_H,
              pr,
            ]),
            5.6,
          )
        : "";
    const calloutD =
      calloutCount >= 2
        ? strokePath(
            ARTIFACT_CALLOUT_PTS.slice(0, calloutCount).map(([nx, ny, pr]) => [
              nx * ARTIFACT_STAGE_W,
              ny * ARTIFACT_STAGE_H,
              pr,
            ]),
            4.2,
          )
        : "";
    return { ovalD, calloutD };
  }, [inkProgress]);

  // Serialize current ink strokes into standalone SVG for `ripple.artifact/v1` TV handoff
  const serializedInkSvg = useMemo(() => {
    const parts: string[] = [];
    if (inkPaths.ovalD) parts.push(`<path d="${inkPaths.ovalD}" fill="#FF5A1F"/>`);
    if (inkPaths.calloutD) parts.push(`<path d="${inkPaths.calloutD}" fill="#38BDF8"/>`);
    for (const s of userInk) {
      parts.push(`<path d="${strokePath(s.points, 5.6)}" fill="#FF5A1F"/>`);
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ARTIFACT_STAGE_W} ${ARTIFACT_STAGE_H}">${parts.join("")}</svg>`;
  }, [inkPaths.ovalD, inkPaths.calloutD, userInk]);

  // Trigger real ballistic Flick-to-Surface animation + `z0live-tv` `:8793` handoff
  const triggerFlickTransfer = useCallback(
    (targetId: ConnectedSurfaceId, zoomToWatch = false) => {
      if (flickRafRef.current) cancelAnimationFrame(flickRafRef.current);
      setFlickTarget(targetId);
      setDragLiftPx(0);

      const payload = buildVoiceArtifactPayload({
        title: "PR #89 · Display-0 Bridge Guard + Feed Layout",
        summary: "Safe-Area Inset · 390×844 bottom padding +24px",
        repo: "kvnloo/ripple",
        prNumber: 89,
        inkSvg: serializedInkSvg,
        annotations: [
          {
            id: "inset-24px",
            label: ARTIFACT_VOICE_PIN_COPY,
            x: 0.5,
            y: 0.825,
            color: "#FF5A1F",
          },
        ],
        transcript: ARTIFACT_TRANSCRIPT,
        targetSurface: targetId,
        userPose: poseRef.current,
      });

      void dispatchArtifactToTv(tvBase, payload).then((res) => {
        setTvDispatch(res);
      });

      const targetPos = poseLayoutRef.current.positions[targetId];
      const startCam = { ...camRef.current };
      const startMood = moodRef.current;
      const midCam = {
        x: targetPos.x * 0.45,
        y: targetPos.y * 0.48,
        zoom: 0.42,
      };
      const endCam = {
        x: targetPos.x,
        y: targetPos.y,
        zoom: CONNECTED_SURFACE_MAP[targetId].defaultZoom,
      };

      const t0 = performance.now();
      const durationMs = 1150;
      const step = (now: number) => {
        const p = clamp01((now - t0) / durationMs);
        setFlickTransfer(p);
        if (zoomToWatch && !film) {
          const m = Math.min(1, p * 1.4);
          moodRef.current = startMood + (1 - startMood) * m;
          setMood(moodRef.current);
          if (p < 0.55) {
            const k = easeInOutCubic(p / 0.55);
            const nextCam = {
              x: startCam.x + (midCam.x - startCam.x) * k,
              y: startCam.y + (midCam.y - startCam.y) * k,
              zoom: startCam.zoom + (midCam.zoom - startCam.zoom) * k,
            };
            camRef.current = nextCam;
            setCam(nextCam);
          } else {
            const k = easeInOutCubic((p - 0.55) / 0.45);
            const nextCam = {
              x: midCam.x + (endCam.x - midCam.x) * k,
              y: midCam.y + (endCam.y - midCam.y) * k,
              zoom: midCam.zoom + (endCam.zoom - midCam.zoom) * k,
            };
            camRef.current = nextCam;
            setCam(nextCam);
          }
        }
        if (p < 1) {
          flickRafRef.current = requestAnimationFrame(step);
        } else {
          flickRafRef.current = 0;
        }
      };
      flickRafRef.current = requestAnimationFrame(step);
    },
    [film, serializedInkSvg, tvBase],
  );

  // Smooth spring-damped automatic navigation flight between islands (interactive mode)
  const flyToIsland = useCallback((targetId: InfinityIslandId) => {
    const targetSpec = INFINITY_ISLAND_MAP[targetId];
    const targetPos = poseLayoutRef.current.positions[targetId];
    if (!targetSpec || !targetPos) return;
    if (flightRafRef.current) cancelAnimationFrame(flightRafRef.current);

    const cur = camRef.current;
    let fromId: InfinityIslandId = "home";
    let bestD = Infinity;
    for (const isl of INFINITY_ISLANDS) {
      const p = poseLayoutRef.current.positions[isl.id];
      const d = Math.hypot(p.x - cur.x, p.y - cur.y);
      if (d < bestD) {
        bestD = d;
        fromId = isl.id;
      }
    }

    const startCam = { ...cur };
    const startMood = moodRef.current;
    const endCam = { x: targetPos.x, y: targetPos.y, zoom: targetSpec.defaultZoom };
    const endMood = targetSpec.defaultMood;
    const arcLabel = `Jev Auto-Nav · 267ms → ${targetSpec.label}`;
    const durationMs = fromId === targetId ? 480 : 920;
    const t0 = performance.now();
    const midZoom =
      fromId === targetId ? Math.min(startCam.zoom, endCam.zoom) : Math.min(startCam.zoom, endCam.zoom, 0.34);

    const step = (now: number) => {
      const p = clamp01((now - t0) / durationMs);
      const e = easeInOutCubic(p);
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
      if (flickRafRef.current) cancelAnimationFrame(flickRafRef.current);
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
      setUserPose(headingDeg: number, pitchDeg?: number) {
        const next: UserPose = {
          headingDeg: normalizeDeg(headingDeg),
          pitchDeg: pitchDeg ?? 0,
        };
        poseRef.current = next;
        setPose(next);
      },
      setArtifactFocus(p01: number) {
        setArtifactFocus(clamp01(p01));
      },
      setAnnotationProgress(p01: number) {
        setAnnotationProgress(clamp01(p01));
      },
      setFlickTransfer(p01: number, targetId: "tv" | "tablet" | "screens" = "tv") {
        if (flickRafRef.current) {
          cancelAnimationFrame(flickRafRef.current);
          flickRafRef.current = 0;
        }
        setFlickTarget(targetId);
        setFlickTransfer(clamp01(p01));
      },
      setSparkleDockOpacity(a01: number) {
        setSparkleDockOpacity(clamp01(a01));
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
      if ((e.target as HTMLElement).closest("button,input,[data-ink-surface],[data-flick-handle],[data-pose-ui]")) {
        return;
      }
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

  // Interactive grab-and-flick physics on the PR #89 Artifact Studio card
  const flickGestureRef = useRef<{
    id: number;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    lastT: number;
    vx: number;
    vy: number;
  } | null>(null);

  const onArtifactFlickDown = (e: React.PointerEvent<HTMLElement>) => {
    if (film) return;
    if ((e.target as HTMLElement).closest("[data-ink-surface],button")) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const now = performance.now();
    flickGestureRef.current = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      lastT: now,
      vx: 0,
      vy: 0,
    };
  };

  const onArtifactFlickMove = (e: React.PointerEvent<HTMLElement>) => {
    const g = flickGestureRef.current;
    if (!g || g.id !== e.pointerId) return;
    e.stopPropagation();
    const now = performance.now();
    const dt = Math.max(8, now - g.lastT);
    g.vx = (e.clientX - g.lastX) / dt;
    g.vy = (e.clientY - g.lastY) / dt;
    g.lastX = e.clientX;
    g.lastY = e.clientY;
    g.lastT = now;
    const dy = e.clientY - g.startY;
    if (dy < 0) {
      setDragLiftPx(Math.min(110, -dy));
      setFlickTransfer(clamp01(-dy / 220) * 0.21);
    } else {
      setDragLiftPx(0);
      setFlickTransfer(0);
    }
  };

  const onArtifactFlickUp = (e: React.PointerEvent<HTMLElement>) => {
    const g = flickGestureRef.current;
    if (!g || g.id !== e.pointerId) return;
    e.stopPropagation();
    flickGestureRef.current = null;
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    const isFlick = dy < -48 || (g.vy < -0.35 && dy < -18);
    if (isFlick) {
      const vx = Math.abs(g.vx) > 0.05 ? g.vx : dx / 180;
      const vy = Math.abs(g.vy) > 0.05 ? g.vy : dy / 180;
      const resolved = resolveFlickTarget(vx, vy, poseRef.current) ?? poseLayoutRef.current.facingSurfaceId ?? "tv";
      triggerFlickTransfer(resolved, true);
    } else {
      setDragLiftPx(0);
      setFlickTransfer(0);
    }
  };

  // Interactive S-Pen drawing directly inside the PR #89 Artifact Studio preview
  const onInkDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (film) return;
    e.stopPropagation();
    const r = e.currentTarget.getBoundingClientRect();
    const sx = ((e.clientX - r.left) / r.width) * ARTIFACT_STAGE_W;
    const sy = ((e.clientY - r.top) / r.height) * ARTIFACT_STAGE_H;
    e.currentTarget.setPointerCapture(e.pointerId);
    setActiveStroke([[sx, sy, e.pressure > 0 ? e.pressure : 0.62]]);
  };
  const onInkMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activeStroke) return;
    e.stopPropagation();
    const r = e.currentTarget.getBoundingClientRect();
    const sx = ((e.clientX - r.left) / r.width) * ARTIFACT_STAGE_W;
    const sy = ((e.clientY - r.top) / r.height) * ARTIFACT_STAGE_H;
    setActiveStroke((cur) => (cur ? [...cur, [sx, sy, e.pressure > 0 ? e.pressure : 0.62]] : null));
  };
  const onInkUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activeStroke) return;
    e.stopPropagation();
    if (activeStroke.length >= 2) {
      setUserInk((prev) => [...prev, { id: `u-${Date.now()}`, points: activeStroke }]);
    }
    setActiveStroke(null);
  };

  // Real `@kvnloo/orbitals/elements` SVGs for Elements island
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

  // Orbitals state-reactive rings & Opus dissent highlight
  const orbitalsSummary = useMemo(() => describePhoneOrbitalsAt(orbitalsT), [orbitalsT]);
  const orbitalsRingMode =
    orbitalsSummary.callState === "verified"
      ? "verified"
      : orbitalsSummary.callState === "conflict" ||
          orbitalsSummary.callState === "council" ||
          orbitalsSummary.hasChangedCard
        ? "dissent"
        : "speaking";

  // Dynamic surface positions from current user pose
  const posHome = poseLayout.positions.home;
  const posTv = poseLayout.positions.tv;
  const posOrbitals = poseLayout.positions.orbitals;
  const posScreens = poseLayout.positions.screens;
  const posElements = poseLayout.positions.elements;
  const posTablet = poseLayout.positions.tablet;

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
  const isHomeFullbleed = cam.zoom >= 0.96 && Math.hypot(cam.x - posHome.x, cam.y - posHome.y) < 22;
  const isOrbitalsFullbleed = cam.zoom >= 0.96 && Math.hypot(cam.x - posOrbitals.x, cam.y - posOrbitals.y) < 22;
  const showIslandTags = cam.zoom < 0.78;
  const showPoseCompassArc = cam.zoom < 0.48;
  const constellationOpacity = clamp01((0.86 - cam.zoom) / 0.24);
  const tagScale = Math.max(1, Math.min(1.65, 0.44 / Math.max(0.18, cam.zoom)));

  // Active Jev Auto-Nav Bezier trajectory geometry (pose-aware!)
  const activeArc = useMemo(() => {
    const fromSpec = findInfinityIsland(navArc.fromId);
    const toSpec = findInfinityIsland(navArc.toId);
    if (!fromSpec || !toSpec || navArc.p01 <= 0.005) return null;
    const from = poseLayout.positions[fromSpec.id];
    const to = poseLayout.positions[toSpec.id];
    const geom = computeBezierArc(from, to);
    const partialD = sampleBezierPartialPath(geom, navArc.p01);
    const comet = geom.pointAt(navArc.p01);
    return { from, to, geom, partialD, comet };
  }, [navArc.fromId, navArc.toId, navArc.p01, poseLayout]);

  // Subtle edge-of-screen directional spatial ticks when zoomed in
  const compassDots = useMemo(() => {
    if (cam.zoom < 0.72) return [];
    const margin = 4;
    const hw = vp.w / 2 - margin;
    const hh = vp.h / 2 - margin;
    const dots: Array<{ id: string; sx: number; sy: number; horizontal: boolean; opacity: number }> = [];
    for (const isl of INFINITY_ISLANDS) {
      const p = poseLayout.positions[isl.id];
      const dx = (p.x - cam.x) * cam.zoom;
      const dy = (p.y - cam.y) * cam.zoom;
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
  }, [cam.x, cam.y, cam.zoom, vp.w, vp.h, poseLayout]);

  // Carry-back animation curves (`carryBack: 0..1`)
  const carryReveal = easeInOutCubic(clamp01((carryBack - 0.14) / 0.72));
  const carryMoteOpacity = carryBack > 0.01 && carryBack < 0.62 ? Math.sin(clamp01(carryBack / 0.62) * Math.PI) : 0;
  const carryMoteY = -28 + clamp01(carryBack / 0.58) * 62;

  // Semantic Artifact Studio & Ballistic Flick-to-TV physics curves
  const focusReveal = easeInOutCubic(clamp01(artifactFocus));
  const flickLift = easeOutCubic(clamp01(flickTransfer / 0.22));
  const flickFlightRaw = clamp01((flickTransfer - 0.22) / 0.43);
  const flickFlight = easeInOutCubic(flickFlightRaw);
  const flickArrive = easeOutCubic(clamp01((flickTransfer - 0.65) / 0.35));
  const tvReceived = flickTarget === "tv" && flickTransfer >= 0.65;
  const tvReveal = flickTarget === "tv" ? easeOutCubic(clamp01((flickTransfer - 0.62) / 0.30)) : 0;
  const tabletReceived = flickTarget === "tablet" && flickTransfer >= 0.65;

  const flickTargetSpec = CONNECTED_SURFACE_MAP[flickTarget];
  const flickTargetPos = poseLayout.positions[flickTarget];
  const facingSurfaceSpec = poseLayout.facingSurfaceId
    ? CONNECTED_SURFACE_MAP[poseLayout.facingSurfaceId]
    : CONNECTED_SURFACE_MAP.tv;
  const facingBearingText = poseLayout.facingSurfaceId
    ? formatBearingDeg(poseLayout.positions[poseLayout.facingSurfaceId].relDeg)
    : "0°";

  // Ballistic flying card world coordinates (launches cleanly off the top phone bezel into target surface!)
  const flightStart = { x: 0, y: -420 };
  const flightEnd = { x: flickTargetPos.x, y: flickTargetPos.y };
  const flyingX = flightStart.x + (flightEnd.x - flightStart.x) * flickFlight;
  const flyingY = flightStart.y + (flightEnd.y - flightStart.y) * flickFlight;
  const showFlyingCard = flickTransfer > 0.20 && flickTransfer < 0.74;
  const flyingCardOpacity =
    flickTransfer < 0.25
      ? clamp01((flickTransfer - 0.20) / 0.05)
      : flickTransfer > 0.66
        ? clamp01((0.74 - flickTransfer) / 0.08)
        : 1;
  const flyingScale = 1.06 - 0.22 * flickFlight;

  const tvSyncLatencyMs = tvDispatch?.latencyMs ?? 18;
  const tvIsLive = tvDispatch?.mode === "live" && tvDispatch.ok;

  const toggleImu = async () => {
    if (imuEnabled) {
      setImuEnabled(false);
      return;
    }
    const devOri = window.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> };
    if (typeof devOri?.requestPermission === "function") {
      try {
        const res = await devOri.requestPermission();
        if (res !== "granted") return;
      } catch {
        return;
      }
    }
    setImuEnabled(true);
  };

  return (
    <div
      ref={rootRef}
      className={`pi-root${film ? " is-film" : ""}`}
      data-testid="phone-infinity"
      data-renderer={rendererKind}
      data-ready={panelMounted ? "1" : "0"}
      data-facing={poseLayout.facingSurfaceId ?? "none"}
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

      {/* Continuous Infinite 2D Spatial World (`4600 × 4200 px`) */}
      <div className="pi-world" data-testid="phone-infinity-world" style={{ transform: worldTransform }}>
        {/* Back World SVG: Dynamic Pose-Aware Constellation Filaments + Relative Pose Compass Arc */}
        {constellationOpacity > 0.01 && (
        <svg
          className="pi-world-svg is-back"
          viewBox="-2400 -2200 4800 4400"
          style={{ opacity: constellationOpacity.toFixed(3) }}
          aria-hidden
        >
          <defs>
            <linearGradient id="pi-constellation-grad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#8ee4ff" stopOpacity="0.34" />
              <stop offset="50%" stopColor="#a48bff" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#ff9e7a" stopOpacity="0.34" />
            </linearGradient>
            <linearGradient id="pi-gaze-cone" x1="50%" y1="100%" x2="50%" y2="0%">
              <stop offset="0%" stopColor="#ff5a1f" stopOpacity="0.28" />
              <stop offset="45%" stopColor="#38bdf8" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#8ee4ff" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {CONSTELLATION_LINKS.map(([aId, bId]) => {
            const a = poseLayout.positions[aId];
            const b = poseLayout.positions[bId];
            const g = computeBezierArc(a, b);
            const isHeroNorth = (aId === "home" && bId === poseLayout.facingSurfaceId) || (bId === "home" && aId === poseLayout.facingSurfaceId);
            return (
              <path
                key={`${aId}-${bId}`}
                d={g.pathD}
                fill="none"
                stroke={isHeroNorth ? "#8ee4ff" : "url(#pi-constellation-grad)"}
                strokeWidth={isHeroNorth ? "3.2" : "2.2"}
                strokeDasharray={isHeroNorth ? "8 8" : "6 10"}
                opacity={isHeroNorth ? 0.68 : 0.48}
              />
            );
          })}

          {/* Relative Pose Compass Arc around User's Phone (visible when zoomed out < 0.55) */}
          {showPoseCompassArc && (
            <g className="pi-compass-arc-svg" data-testid="pose-compass-arc">
              {/* Forward ±38° User Gaze Spotlight Cone pointing 12 o'clock UP */}
              <path d="M 0 0 L -468 -600 A 760 760 0 0 1 468 -600 Z" fill="url(#pi-gaze-cone)" />
              {/* Primary Pose Azimuth Ring around Phone */}
              <circle
                cx="0"
                cy="0"
                r="492"
                fill="none"
                stroke="rgba(142, 228, 255, 0.34)"
                strokeWidth="2.4"
                strokeDasharray="10 10"
              />
              {/* Outer Room Horizon Ring */}
              <circle
                cx="0"
                cy="0"
                r="780"
                fill="none"
                stroke="rgba(142, 228, 255, 0.14)"
                strokeWidth="2"
                strokeDasharray="4 14"
              />
              {/* 24 Compass Ticks around 360° */}
              {Array.from({ length: 24 }, (_, idx) => {
                const deg = idx * 15;
                const rad = (deg * Math.PI) / 180;
                const major = deg % 90 === 0;
                const r1 = major ? 470 : 482;
                const r2 = major ? 514 : 502;
                return (
                  <line
                    key={deg}
                    x1={(Math.sin(rad) * r1).toFixed(1)}
                    y1={(-Math.cos(rad) * r1).toFixed(1)}
                    x2={(Math.sin(rad) * r2).toFixed(1)}
                    y2={(-Math.cos(rad) * r2).toFixed(1)}
                    stroke={deg === 0 ? "#ff5a1f" : major ? "rgba(142, 228, 255, 0.72)" : "rgba(142, 228, 255, 0.28)"}
                    strokeWidth={deg === 0 ? "5" : major ? "3" : "1.8"}
                    strokeLinecap="round"
                  />
                );
              })}
              {/* Radial vector line straight UP to 12 o'clock facing display */}
              <line
                x1="0"
                y1="-422"
                x2="0"
                y2="-574"
                stroke="#ff5a1f"
                strokeWidth="3.5"
                strokeDasharray="8 6"
                opacity="0.85"
              />
            </g>
          )}
        </svg>
        )}

        {/* World-space Relative Pose Compass Callout Pill right in the 12 o'clock corridor between Phone & Faced Display */}
        {showPoseCompassArc && !showFlyingCard && (
          <div
            className="pi-compass-north-pill"
            data-testid="pose-compass-north-pill"
            style={{ left: 0, top: -498 }}
          >
            <i className="pi-compass-north-dot" />
            <span>
              {facingBearingText} ↑ {facingSurfaceSpec.shortLabel}
              {facingSurfaceSpec.distanceM != null ? ` · ${facingSurfaceSpec.distanceM.toFixed(1)}m` : ""}
            </span>
          </div>
        )}

        {/* Peripheral Infinite Overscan Ring (12 atmospheric glass context tiles — zero overlap) */}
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
            ISLAND 1: HOME FEED + PR #89 ARTIFACT STUDIO at (0, 0), 390×844
           ================================================================ */}
        <section
          className={`pi-island${!film && cam.zoom < 0.85 ? " is-clickable" : ""}`}
          data-island="home"
          data-testid="island-home"
          onClick={() => {
            if (!film && cam.zoom < 0.85) flyToIsland("home");
          }}
          style={{ left: posHome.x - 195, top: posHome.y - 422, width: 390, height: 844 }}
        >
          {showIslandTags && !showPoseCompassArc && (
            <div className="pi-island-tag" style={{ transform: `scale(${tagScale.toFixed(2)})` }}>
              <i style={{ background: "#ff5a1f", boxShadow: "0 0 10px #ff5a1f" }} />
              S25 Ultra · Origin (0,0)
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

            {/* Sunlit Morning Brief Layer (recedes smoothly as `artifactFocus: 0 -> 1`) */}
            {focusReveal < 0.99 && (
              <div
                className="pi-home-brief-layer"
                style={{
                  opacity: (1 - focusReveal).toFixed(3),
                  transform: `scale(${(1 - 0.04 * focusReveal).toFixed(3)})`,
                  pointerEvents: focusReveal > 0.35 ? "none" : "auto",
                }}
              >
                <div className="pi-home-head">
                  <div className="pi-home-brand-row">
                    <RippleTakuLockup variant="compact" />
                    <span className="pi-concept-tag" data-testid="home-concept-pill">Concept</span>
                  </div>
                  <div className="pi-home-date">Monday · San Francisco · 62°</div>
                  <h1 className="pi-home-title">Morning Brief</h1>
                </div>

                <div className="pi-home-stack">
                  {/* ONE Calm Carry-Back Card: Answer + Proof + What Still Needs You (folds PR #89 into itself!) */}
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

                  {/* Card 2: PR #89 Review (neutral at 0s; clickable to open PR #89 Artifact Studio; folds into Carry-Back) */}
                  {carryReveal < 0.98 && (
                    <div
                      style={{
                        maxHeight: `${Math.round((1 - carryReveal) * 144)}px`,
                        opacity: (1 - carryReveal).toFixed(3),
                        overflow: "hidden",
                        marginBottom: carryReveal > 0.05 ? `${Math.round(-10 * carryReveal)}px` : undefined,
                      }}
                    >
                      <article
                        className={`pi-pearl-card${!film ? " is-tappable" : ""}`}
                        data-testid="home-card-pr89"
                        onClick={(e) => {
                          if (film || cam.zoom < 0.85) return;
                          e.stopPropagation();
                          setArtifactFocus(1);
                          setFlickTransfer(0);
                        }}
                      >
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

                {/* Bottom Sleek #1b1b1b Sparkle Voice Pill (fades cleanly to 0 before closing lockup!) */}
                <div className="pi-sparkle-dock" style={{ opacity: sparkleDockOpacity.toFixed(3) }}>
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
                      {carryBack > 0.5 ? "PR #89 ready — tap Merge or ask…" : "Ask Taku Orbitals anything…"}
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
            )}

            {/* ============================================================
                SEMANTIC ARTIFACT INSPECTOR: PR #89 Studio + S-Pen + Voice + Flick-Up-to-TV
                Morphs seamlessly right inside the Home Feed phone glass (`artifactFocus: 0 -> 1`)
               ============================================================ */}
            {focusReveal > 0.005 && (
              <div
                className="pi-artifact-layer"
                data-testid="home-artifact-studio"
                style={{
                  opacity: focusReveal.toFixed(3),
                  transform: `translate3d(0, ${((1 - focusReveal) * 20).toFixed(1)}px, 0) scale(${(0.94 + 0.06 * focusReveal).toFixed(3)})`,
                  pointerEvents: focusReveal > 0.35 ? "auto" : "none",
                }}
              >
                {/* Co-branded header row (keeps exact Ripple × Taku OS branding, zero hard cut) */}
                <div className="pi-art-brand-row">
                  <RippleTakuLockup variant="compact" />
                  <div className="pi-art-brand-right">
                    {!film && (
                      <button
                        type="button"
                        className="pi-art-back-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          setArtifactFocus(0);
                          setFlickTransfer(0);
                        }}
                      >
                        ← Brief
                      </button>
                    )}
                    <span className="pi-art-spen-pill">S-Pen · Live</span>
                  </div>
                </div>

                {/* Top Magnetic Throw Affordance Bar (truthful progression: annotate first -> flick up once pinned!) */}
                <div
                  className={`pi-throw-bar${flickTransfer > 0.01 ? " is-throwing" : ""}`}
                  data-testid="artifact-throw-bar"
                >
                  <span className="pi-throw-chevron" aria-hidden>
                    {inkProgress < 0.85 || annotationProgress < 0.85 ? "✎" : "↑"}
                  </span>
                  <span className="pi-throw-copy">
                    {flickTransfer > 0.01 && flickTransfer < 0.72
                      ? `Throwing to ${flickTargetSpec.shortLabel}…`
                      : flickTransfer >= 0.72
                        ? `Appeared on ${flickTargetSpec.shortLabel} · ${tvSyncLatencyMs} ms`
                        : inkProgress < 0.85 || annotationProgress < 0.85
                          ? "Circle the inset & speak · PR #89"
                          : `Grab & flick up → ${facingSurfaceSpec.shortLabel} (${facingBearingText})`}
                  </span>
                </div>

                {/* Grabbable PR #89 Artifact Card (lifts off phone glass on `flickTransfer 0..0.22`) */}
                <article
                  className={`pi-art-card${flickTransfer > 0.01 && flickTransfer < 0.28 ? " is-lifting" : ""}`}
                  data-flick-handle="1"
                  data-testid="artifact-pr89-card"
                  onPointerDown={onArtifactFlickDown}
                  onPointerMove={onArtifactFlickMove}
                  onPointerUp={onArtifactFlickUp}
                  onPointerCancel={onArtifactFlickUp}
                  style={{
                    opacity: flickTransfer > 0.22 ? Math.max(0.14, 1 - (flickTransfer - 0.22) * 3.8).toFixed(3) : "1",
                    transform:
                      flickTransfer > 0.005
                        ? `perspective(900px) translate3d(0, ${(-18 * flickLift - dragLiftPx * 0.25).toFixed(1)}px, 0) scale(${(1 - 0.08 * flickLift).toFixed(3)}) rotateX(${(6.5 * flickLift).toFixed(2)}deg)`
                        : undefined,
                  }}
                >
                  <div className="pi-art-grip" aria-hidden />
                  <div className="pi-pearl-row">
                    <span className="pi-tag-pill is-coral">PR #89 · kvnloo/ripple</span>
                    <span className="pi-tag-pill is-blue">Display 2 · UIA2</span>
                  </div>
                  <h2 className="pi-art-title">Safe-Area Inset · 390×844</h2>

                  <AnnotatedPr89Preview
                    ovalD={inkPaths.ovalD}
                    calloutD={inkPaths.calloutD}
                    userInk={userInk}
                    activeStroke={activeStroke}
                    annotationProgress={annotationProgress}
                    svgIdPrefix="pi-phone-art"
                    interactive={!film}
                    onInkDown={onInkDown}
                    onInkMove={onInkMove}
                    onInkUp={onInkUp}
                  />

                  {/* Compact Syntax-Highlighted Code Diff */}
                  <div className="pi-art-diff" data-testid="artifact-code-diff">
                    <div className="pi-art-diff-head">
                      <span>canvas/src/desk/feed.css</span>
                      <span className="pi-art-diff-stat">+2 −1</span>
                    </div>
                    <div className="pi-art-diff-line is-del">− paddingBottom: 0px;</div>
                    <div className="pi-art-diff-line is-add">+ paddingBottom: env(safe-area-inset-bottom);</div>
                    <div className="pi-art-diff-line is-add">+ minHeight: calc(54px + 24px);</div>
                  </div>
                </article>

                {/* Bottom Voice + Spatial Throw Dock */}
                <div className="pi-art-dock">
                  <div className="pi-sparkle-pill is-artifact-dock">
                    <span className="pi-sparkle-orb" aria-hidden>✦</span>
                    <span className="pi-sparkle-copy">
                      {flickTransfer >= 0.65
                        ? `Synced to ${flickTargetSpec.shortLabel} · WireGuard ${tvSyncLatencyMs} ms`
                        : annotationProgress >= 0.55
                          ? "S-Pen circled · Voice note pinned"
                          : inkProgress >= 0.25
                            ? "Circling safe-area inset with S-Pen…"
                            : "Inspecting PR #89 · Circle with S-Pen"}
                    </span>
                    {!film ? (
                      <button
                        type="button"
                        className="pi-flick-now-btn"
                        data-testid="artifact-flick-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          triggerFlickTransfer(poseLayout.facingSurfaceId ?? "tv", true);
                        }}
                      >
                        Flick ↑
                      </button>
                    ) : (
                      <span className="pi-sparkle-wave" aria-hidden>
                        <i style={{ height: 9 }} />
                        <i style={{ height: 17 }} />
                        <i style={{ height: 12 }} />
                        <i style={{ height: 7 }} />
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* ================================================================
            ISLAND 2: 85" SAMSUNG TIZEN TV (`z0live-tv · radial-atlas`)
            Positioned directly North `(0, -780)` when user faces `0°`!
           ================================================================ */}
        <section
          className={`pi-island pi-pose-island${!film && cam.zoom < 0.85 ? " is-clickable" : ""}${posTv.facing ? " is-facing" : ""}`}
          data-island="tv"
          data-testid="island-tv"
          data-received={tvReceived ? "1" : "0"}
          onClick={() => {
            if (!film && cam.zoom < 0.85) flyToIsland("tv");
          }}
          style={{ left: posTv.x - posTv.w / 2, top: posTv.y - posTv.h / 2, width: posTv.w, height: posTv.h }}
        >
          {showIslandTags && (
            <div className={`pi-island-tag${posTv.facing ? " is-facing" : ""}`} style={{ transform: `scale(${tagScale.toFixed(2)})` }}>
              <i style={{ background: "#38bdf8", boxShadow: "0 0 10px #38bdf8" }} />
              {showPoseCompassArc && posTv.facing
                ? "z0live-tv :8793 · Radial Atlas"
                : `${formatBearingDeg(posTv.relDeg)} ${bearingArrow(posTv.relDeg)} 85" Samsung TV · 2.4m`}
            </div>
          )}

          {/* Ambient living-room coral/cyan wall backlight halo */}
          <div
            className="pi-tv-backlight"
            aria-hidden
            style={{ opacity: (0.48 + 0.52 * tvReveal).toFixed(3) }}
          />

          {/* Expanding Shockwave Ripple Ring when flicked artifact lands (`flickTransfer 0.65..1.0`) */}
          {flickTarget === "tv" && flickTransfer >= 0.64 && flickTransfer < 0.99 && (
            <div
              className="pi-tv-shockwave"
              aria-hidden
              style={{
                opacity: ((1 - flickArrive) * 0.95).toFixed(3),
                transform: `scale(${(0.55 + flickArrive * 0.72).toFixed(3)})`,
              }}
            />
          )}

          {/* Ultra-thin obsidian 16:9 Samsung Tizen TV Frame */}
          <div className={`pi-tv-frame${tvReceived ? " is-received" : ""}`}>
            <header className="pi-tv-topbar">
              <div className="pi-tv-brand">
                <i className={`pi-tv-led${tvReceived ? " is-synced" : ""}`} aria-hidden />
                <span className="pi-tv-kicker">z0live-tv · radial-atlas</span>
                <span className="pi-tv-sep">·</span>
                <span className="pi-tv-meta">
                  85&quot; TV · {formatBearingDeg(posTv.relDeg)} · 2.4 m
                </span>
              </div>
              <div className="pi-tv-badges">
                {tvReceived && (
                  <span className="pi-tv-sync-pill" data-testid="tv-synced-pill">
                    Synced from S25 Ultra · {tvSyncLatencyMs} ms
                  </span>
                )}
                <span className="pi-tv-mode-pill" data-testid="tv-standin-pill">
                  {tvIsLive ? "Live :8793" : "Stand-in"}
                </span>
              </div>
            </header>

            <div className="pi-tv-screen">
              {/* Calm Living-Room Radial Atlas Ambient State (before flick) */}
              {tvReveal < 0.98 && (
                <div
                  className="pi-tv-ambient"
                  style={{
                    opacity: (1 - tvReveal).toFixed(3),
                    transform: `scale(${(1 - 0.04 * tvReveal).toFixed(3)})`,
                  }}
                >
                  <svg className="pi-tv-radar-svg" viewBox="0 0 640 330" aria-hidden>
                    <defs>
                      <radialGradient id="pi-tv-core" cx="50%" cy="50%" r="50%">
                        <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.28" />
                        <stop offset="55%" stopColor="#9b60ff" stopOpacity="0.10" />
                        <stop offset="100%" stopColor="#070a14" stopOpacity="0" />
                      </radialGradient>
                    </defs>
                    <circle cx="320" cy="165" r="145" fill="url(#pi-tv-core)" />
                    <circle cx="320" cy="165" r="56" fill="none" stroke="rgba(142,228,255,0.28)" strokeWidth="1.2" />
                    <circle cx="320" cy="165" r="102" fill="none" stroke="rgba(142,228,255,0.2)" strokeWidth="1.2" strokeDasharray="6 8" />
                    <circle cx="320" cy="165" r="144" fill="none" stroke="rgba(164,139,255,0.16)" strokeWidth="1" strokeDasharray="3 10" />
                    <circle cx="320" cy="165" r="9" fill="#8ee4ff" />
                    <circle cx="422" cy="165" r="5" fill="#ff9e7a" />
                    <circle cx="238" cy="112" r="5" fill="#7fe8c8" />
                    <circle cx="256" cy="236" r="4.5" fill="#a48bff" />
                    <circle cx="384" cy="96" r="4.5" fill="#38bdf8" />
                  </svg>
                  <div className="pi-tv-ambient-copy">
                    <div className="pi-tv-ambient-kicker">RADIAL ATLAS · PORT :8793</div>
                    <div className="pi-tv-ambient-title">Connected Spatial Wall Surface</div>
                    <div className="pi-tv-ambient-sub">
                      Listening for flick handoff from Galaxy S25 Ultra · WireGuard Loro CRDT
                    </div>
                  </div>
                </div>
              )}

              {/* Full-Bleed Annotated PR #89 Artifact (magically materializes on flickTransfer >= 0.65!) */}
              {tvReveal > 0.02 && (
                <div
                  className="pi-tv-artifact"
                  data-testid="tv-received-artifact"
                  style={{
                    opacity: tvReveal.toFixed(3),
                    transform: `scale(${(0.92 + 0.08 * tvReveal).toFixed(3)})`,
                  }}
                >
                  <div className="pi-tv-art-left">
                    <AnnotatedPr89Preview
                      ovalD={inkPaths.ovalD}
                      calloutD={inkPaths.calloutD}
                      userInk={userInk}
                      activeStroke={activeStroke}
                      annotationProgress={annotationProgress}
                      svgIdPrefix="pi-tv-art"
                      compact
                    />
                  </div>

                  <div className="pi-tv-art-right">
                    <div className="pi-tv-art-tags">
                      <span className="pi-glass-pill is-coral">PR #89 · Annotated</span>
                      <span className="pi-glass-pill">ripple.artifact/v1</span>
                    </div>
                    <h3 className="pi-tv-art-title">Safe-Area Inset + Display-0 Guard</h3>

                    <div className="pi-tv-diff">
                      <div className="pi-tv-diff-head">
                        <span>canvas/src/desk/feed.css</span>
                        <span>kvnloo/ripple</span>
                      </div>
                      <div className="pi-art-diff-line is-del">− paddingBottom: 0px;</div>
                      <div className="pi-art-diff-line is-add">+ paddingBottom: env(safe-area-inset-bottom);</div>
                      <div className="pi-art-diff-line is-add">+ minHeight: calc(54px + 24px);</div>
                    </div>

                    <div className="pi-tv-verify-box" data-testid="tv-display2-verified">
                      <i className="pi-tv-verify-dot" aria-hidden />
                      <div>
                        <div className="pi-tv-verify-title">Display 2 · UIAutomator2 Verified</div>
                        <div className="pi-tv-verify-sub">
                          0px overflow · Display 0 untouched · 14/14 checks green
                        </div>
                      </div>
                    </div>

                    <div className="pi-tv-transcript">
                      <span className="pi-tv-tr-tag">VOICE</span>
                      <span>“{ARTIFACT_VOICE_PIN_COPY}”</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* ================================================================
            ISLAND 3: ORBITALS · 5 BYO MODELS (WebGL Jarvis Orb + State Rings + Opus Dissent)
           ================================================================ */}
        <section
          className={`pi-island pi-pose-island${!film && cam.zoom < 0.85 ? " is-clickable" : ""}${posOrbitals.facing ? " is-facing" : ""}`}
          data-island="orbitals"
          data-testid="island-orbitals"
          onClick={() => {
            if (!film && cam.zoom < 0.85) flyToIsland("orbitals");
          }}
          style={{
            left: posOrbitals.x - posOrbitals.w / 2,
            top: posOrbitals.y - posOrbitals.h / 2,
            width: posOrbitals.w,
            height: posOrbitals.h,
          }}
        >
          {showIslandTags && (
            <div className={`pi-island-tag${posOrbitals.facing ? " is-facing" : ""}`} style={{ transform: `scale(${tagScale.toFixed(2)})` }}>
              <i style={{ background: "#8ee4ff", boxShadow: "0 0 10px #8ee4ff" }} />
              {formatBearingDeg(posOrbitals.relDeg)} {bearingArrow(posOrbitals.relDeg)} Orbitals
            </div>
          )}

          <div
            ref={orbitalsIslandRef}
            className={`pi-orbitals-island${isOrbitalsFullbleed ? " is-fullbleed" : ""}`}
            data-orbitals-mode={orbitalsRingMode}
            data-orbitals-state={orbitalsSummary.callState}
            data-orbitals-dissent={orbitalsSummary.dissentLaneId ?? ""}
            data-orbitals-settled={orbitalsSummary.hasChangedCard ? "1" : "0"}
          >
            {/* Concentric Color-Coded SVG Orbital Halo Rings, Comet Trails & Council Triangle Lattice */}
            <svg
              className="pi-orb-halo-svg"
              viewBox="-140 -140 280 280"
              style={{ top: `${orbCenterY.toFixed(1)}px` }}
              aria-hidden
              data-testid="orbitals-halo-svg"
            >
              <defs>
                <linearGradient id="pi-orb-cyan-arc" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#8ee4ff" stopOpacity="0.92" />
                  <stop offset="55%" stopColor="#9b60ff" stopOpacity="0.52" />
                  <stop offset="100%" stopColor="#5bb8d4" stopOpacity="0" />
                </linearGradient>
                <linearGradient id="pi-orb-rose-arc" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#ff6b8f" stopOpacity="0.95" />
                  <stop offset="60%" stopColor="#cc4466" stopOpacity="0.55" />
                  <stop offset="100%" stopColor="#cc4466" stopOpacity="0" />
                </linearGradient>
                <linearGradient id="pi-orb-emerald-arc" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#4ade80" stopOpacity="0.95" />
                  <stop offset="60%" stopColor="#22c55e" stopOpacity="0.5" />
                  <stop offset="100%" stopColor="#22c55e" stopOpacity="0" />
                </linearGradient>
              </defs>

              {/* Outer atmospheric guide rings (strictly bounded inside 176px orb lane — clears COUNCIL & YOU!) */}
              <circle
                cx="0"
                cy="0"
                r="88"
                fill="none"
                stroke={
                  orbitalsRingMode === "verified"
                    ? "rgba(34, 197, 94, 0.34)"
                    : orbitalsRingMode === "dissent"
                      ? "rgba(204, 68, 102, 0.34)"
                      : "rgba(91, 184, 212, 0.28)"
                }
                strokeWidth="1.2"
                strokeDasharray="3 7"
              />
              <circle
                cx="0"
                cy="0"
                r="72"
                fill="none"
                stroke={
                  orbitalsRingMode === "verified"
                    ? "rgba(74, 222, 128, 0.5)"
                    : orbitalsRingMode === "dissent"
                      ? "rgba(255, 107, 143, 0.45)"
                      : "rgba(155, 96, 255, 0.36)"
                }
                strokeWidth="1.4"
              />

              {/* Glowing orbital comet trail arcs */}
              <path
                d="M -66 -41 A 78 78 0 0 1 70 -31"
                fill="none"
                stroke={
                  orbitalsRingMode === "verified"
                    ? "url(#pi-orb-emerald-arc)"
                    : orbitalsRingMode === "dissent"
                      ? "url(#pi-orb-rose-arc)"
                      : "url(#pi-orb-cyan-arc)"
                }
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              <path
                d="M 69 36 A 78 78 0 0 1 -67 39"
                fill="none"
                stroke={orbitalsSummary.hasChangedCard ? "url(#pi-orb-emerald-arc)" : "url(#pi-orb-cyan-arc)"}
                strokeWidth="2.0"
                strokeLinecap="round"
                opacity="0.85"
              />

              {/* Subtle geometric 3-seat Socratic Council triangle lattice + pulsing rose dissent ring */}
              {orbitalsRingMode === "dissent" && (
                <g className="pi-orb-council-lattice" data-testid="orbitals-dissent-ring">
                  <polygon
                    points="0,-80 69,40 -69,40"
                    fill="rgba(204, 68, 102, 0.06)"
                    stroke="rgba(255, 138, 166, 0.46)"
                    strokeWidth="1.3"
                    strokeDasharray="5 5"
                  />
                  <circle
                    cx="0"
                    cy="0"
                    r="80"
                    fill="none"
                    stroke="#cc4466"
                    strokeWidth="1.9"
                    strokeOpacity="0.65"
                  />
                  <circle cx="0" cy="-80" r="3.8" fill="#ff8aa6" />
                  <circle cx="69" cy="40" r="3.2" fill="#8ee4ff" />
                  <circle cx="-69" cy="40" r="3.2" fill="#a48bff" />
                </g>
              )}

              {/* Emerald confirmation pulse ring when Council settles or call reaches verified */}
              {(orbitalsRingMode === "verified" || orbitalsSummary.hasChangedCard) && (
                <circle
                  cx="0"
                  cy="0"
                  r="94"
                  fill="none"
                  stroke="#22c55e"
                  strokeWidth={orbitalsRingMode === "verified" ? "2.2" : "1.6"}
                  strokeDasharray={orbitalsRingMode === "verified" ? undefined : "15 10"}
                  strokeOpacity={orbitalsRingMode === "verified" ? "0.78" : "0.62"}
                  data-testid="orbitals-confirm-ring"
                />
              )}
            </svg>

            <div ref={orbitalsHostRef} className="pi-orbitals-host" data-testid="infinity-orbitals-host" />
          </div>
        </section>

        {/* ================================================================
            ISLAND 4: 6× VIRTUAL PHONE SCREENS (VirtualDisplayHost Displays 2–7)
           ================================================================ */}
        <section
          className={`pi-island pi-pose-island${!film && cam.zoom < 0.85 ? " is-clickable" : ""}${posScreens.facing ? " is-facing" : ""}`}
          data-island="screens"
          data-testid="island-screens"
          onClick={() => {
            if (!film && cam.zoom < 0.85) flyToIsland("screens");
          }}
          style={{
            left: posScreens.x - posScreens.w / 2,
            top: posScreens.y - posScreens.h / 2,
            width: posScreens.w,
            height: posScreens.h,
          }}
        >
          {showIslandTags && (
            <div className={`pi-island-tag${posScreens.facing ? " is-facing" : ""}`} style={{ transform: `scale(${tagScale.toFixed(2)})` }}>
              <i style={{ background: "#7fe8c8", boxShadow: "0 0 10px #7fe8c8" }} />
              {formatBearingDeg(posScreens.relDeg)} {bearingArrow(posScreens.relDeg)} 6× Screens
            </div>
          )}

          <div className="pi-glass-panel pi-screens-panel">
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
            ISLAND 5: ELEMENTS BYO & 15 AODL TOPOLOGIES
           ================================================================ */}
        <section
          className={`pi-island pi-pose-island${!film && cam.zoom < 0.85 ? " is-clickable" : ""}${posElements.facing ? " is-facing" : ""}`}
          data-island="elements"
          data-testid="island-elements"
          onClick={() => {
            if (!film && cam.zoom < 0.85) flyToIsland("elements");
          }}
          style={{
            left: posElements.x - posElements.w / 2,
            top: posElements.y - posElements.h / 2,
            width: posElements.w,
            height: posElements.h,
          }}
        >
          {showIslandTags && (
            <div className={`pi-island-tag is-align-right${posElements.facing ? " is-facing" : ""}`} style={{ transform: `scale(${tagScale.toFixed(2)})` }}>
              <i style={{ background: "#a48bff", boxShadow: "0 0 10px #a48bff" }} />
              {formatBearingDeg(posElements.relDeg)} {bearingArrow(posElements.relDeg)} Elements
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

            <div className="pi-aodl-hero-grid">
              {heroAodlSvgs.map(({ spec, meta, svg }) => (
                <div key={spec.id} className="pi-aodl-hero-tile" data-aodl={spec.id}>
                  <div className="pi-aodl-svg-box" dangerouslySetInnerHTML={{ __html: svg }} />
                  <span className="pi-aodl-label">{meta.symbol} · {meta.label}</span>
                </div>
              ))}
            </div>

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
            ISLAND 6: LENOVO TAB TB350FU · DESK SURFACE + TAILNET MESH
           ================================================================ */}
        <section
          className={`pi-island pi-pose-island${!film && cam.zoom < 0.85 ? " is-clickable" : ""}${posTablet.facing ? " is-facing" : ""}`}
          data-island="tablet"
          data-testid="island-tablet"
          onClick={() => {
            if (!film && cam.zoom < 0.85) flyToIsland("tablet");
          }}
          style={{
            left: posTablet.x - posTablet.w / 2,
            top: posTablet.y - posTablet.h / 2,
            width: posTablet.w,
            height: posTablet.h,
          }}
        >
          {showIslandTags && (
            <div className={`pi-island-tag is-align-right${posTablet.facing ? " is-facing" : ""}`} style={{ transform: `scale(${tagScale.toFixed(2)})` }}>
              <i style={{ background: "#35c9c1", boxShadow: "0 0 10px #35c9c1" }} />
              {formatBearingDeg(posTablet.relDeg)} {bearingArrow(posTablet.relDeg)} Lenovo Tab
            </div>
          )}

          <div className={`pi-glass-panel pi-tailnet-panel${tabletReceived ? " is-received-panel" : ""}`}>
            <div className="pi-pearl-row">
              <div>
                <div className="pi-glass-kicker">
                  Lenovo Tab TB350FU · {formatBearingDeg(posTablet.relDeg)} · 0.7 m
                </div>
                <h2 className="pi-glass-title">Desk Surface &amp; Tailnet Mesh</h2>
              </div>
              <span className="pi-glass-pill is-emerald">
                {tabletReceived ? "Synced · 18 ms" : "WireGuard"}
              </span>
            </div>

            <div className="pi-mesh-stage">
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
                    <span className="pi-device-name">Lenovo Tab TB350FU</span>
                    <span className="pi-glass-pill is-emerald">Ripple Desk + S-Pen</span>
                  </div>
                  <div className="pi-device-role">Desk Surface · −18° Elevation · Loro CRDT</div>
                  <div className="pi-device-note">
                    Tabletop tiling review surface for PR #89 triage &amp; freehand S-Pen ink.
                  </div>
                </article>

                <article className="pi-device-tile">
                  <div className="pi-pearl-row">
                    <span className="pi-device-name">Galaxy S25 Ultra</span>
                  </div>
                  <div className="pi-device-role">Active Hub · Display 0 + 2..7</div>
                  <div className="pi-device-note">Primary handset running TypeSafe Jev &amp; IMU pose tracking.</div>
                </article>

                <article className="pi-device-tile">
                  <div className="pi-pearl-row">
                    <span className="pi-device-name">85&quot; Samsung Tizen TV</span>
                  </div>
                  <div className="pi-device-role">z0live-tv · :8793</div>
                  <div className="pi-device-note">Living room spatial canvas synced at 60 fps over WireGuard.</div>
                </article>

                <article className="pi-device-tile">
                  <div className="pi-pearl-row">
                    <span className="pi-device-name">Oura 4 / WHOOP 5.0</span>
                  </div>
                  <div className="pi-device-role">Biometrics · 88 / 84%</div>
                  <div className="pi-device-note">Streams recovery &amp; HRV into Morning Brief pacing.</div>
                </article>

                <article className="pi-device-tile">
                  <div className="pi-pearl-row">
                    <span className="pi-device-name">Elements Local Mesh</span>
                  </div>
                  <div className="pi-device-role">groot JEPA · Zero Hop</div>
                  <div className="pi-device-note">Deterministic encrypted peer sync — zero private IPs.</div>
                </article>

                <article className="pi-device-tile is-concept">
                  <div className="pi-pearl-row">
                    <span className="pi-device-name">Car Driving Mode</span>
                    <span className="pi-glass-pill is-concept">Concept</span>
                  </div>
                  <div className="pi-device-role">Eyes-Free Voice-Only Orbitals</div>
                  <div className="pi-device-note">
                    Spoken summaries with barge-in; visual decisions deferred until parked.
                  </div>
                </article>
              </div>
            </div>
          </div>
        </section>

        {/* ================================================================
            BALLISTIC FLICK-UP-TO-TV COMET TRAIL & FLYING ANNOTATED ARTIFACT CARD
            Visible during `flickTransfer ∈ (0.20, 0.74)` in connected world space!
           ================================================================ */}
        {showFlyingCard && (
          <>
            <svg className="pi-world-svg is-front" viewBox="-2400 -2200 4800 4400" aria-hidden>
              <defs>
                <linearGradient
                  id="pi-flick-beam-grad"
                  gradientUnits="userSpaceOnUse"
                  x1={flightStart.x}
                  y1={flightStart.y}
                  x2={flyingX}
                  y2={flyingY}
                >
                  <stop offset="0%" stopColor="#ff5a1f" stopOpacity="0.1" />
                  <stop offset="50%" stopColor="#ff5a1f" stopOpacity="0.88" />
                  <stop offset="100%" stopColor="#8ee4ff" stopOpacity="1" />
                </linearGradient>
                <filter id="pi-flick-glow" x="-60%" y="-60%" width="220%" height="220%">
                  <feGaussianBlur stdDeviation="14" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              {/* Dotted ballistic aim guide from phone bezel to target display */}
              <line
                x1={flightStart.x}
                y1={flightStart.y}
                x2={flightEnd.x}
                y2={flightEnd.y}
                stroke="rgba(142, 228, 255, 0.34)"
                strokeWidth="4"
                strokeDasharray="10 12"
              />

              {/* Radiant Vermilion -> Cyan Comet Trail */}
              <line
                x1={flightStart.x}
                y1={flightStart.y}
                x2={flyingX}
                y2={flyingY}
                stroke="url(#pi-flick-beam-grad)"
                strokeWidth="16"
                strokeLinecap="round"
                filter="url(#pi-flick-glow)"
                opacity={flyingCardOpacity.toFixed(3)}
              />
              <line
                x1={flightStart.x}
                y1={flightStart.y}
                x2={flyingX}
                y2={flyingY}
                stroke="#ffffff"
                strokeWidth="4"
                strokeLinecap="round"
                opacity={(flyingCardOpacity * 0.85).toFixed(3)}
              />

              {/* Launch origin ring on phone top bezel */}
              <circle cx={flightStart.x} cy={flightStart.y} r="14" fill="#ff5a1f" opacity="0.85" />
              <circle
                cx={flightStart.x}
                cy={flightStart.y}
                r={20 + flickFlight * 34}
                fill="none"
                stroke="#ff5a1f"
                strokeWidth="3"
                opacity={((1 - flickFlight) * 0.7).toFixed(2)}
              />
            </svg>

            {/* Glowing Miniature Flying PR #89 Artifact Card shooting UP into the 85" Samsung TV */}
            <div
              className="pi-flying-card"
              data-testid="flick-flying-card"
              style={{
                left: flyingX,
                top: flyingY,
                opacity: flyingCardOpacity.toFixed(3),
                transform: `translate(-50%, -50%) scale(${flyingScale.toFixed(3)})`,
              }}
            >
              <div className="pi-flying-card-head">
                <span className="pi-flying-badge">PR #89 · S-PEN + VOICE</span>
                <span className="pi-flying-arrow">↑ {flickTarget === "tv" ? '85" TV' : flickTargetSpec.shortLabel}</span>
              </div>
              <div className="pi-flying-preview">
                <AnnotatedPr89Preview
                  ovalD={inkPaths.ovalD}
                  calloutD={inkPaths.calloutD}
                  userInk={userInk}
                  activeStroke={activeStroke}
                  annotationProgress={annotationProgress}
                  svgIdPrefix="pi-fly-art"
                  compact
                />
              </div>
              <div className="pi-flying-crdt-pill">
                <i />
                WireGuard Loro CRDT · {tvSyncLatencyMs} ms
              </div>
            </div>
          </>
        )}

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

            <path
              d={activeArc.geom.pathD}
              fill="none"
              stroke="rgba(142, 228, 255, 0.28)"
              strokeWidth="4"
              strokeDasharray="10 12"
            />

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

            <circle cx={activeArc.from.x} cy={activeArc.from.y} r="14" fill="#ff9e7a" opacity="0.85" />
            <circle cx={activeArc.from.x} cy={activeArc.from.y} r="28" fill="none" stroke="#ff9e7a" strokeWidth="3" opacity="0.5" />

            <circle cx={activeArc.comet.x} cy={activeArc.comet.y} r="26" fill="#8ee4ff" opacity="0.32" filter="url(#pi-comet-glow)" />
            <circle cx={activeArc.comet.x} cy={activeArc.comet.y} r="13" fill="#ffffff" filter="url(#pi-comet-glow)" />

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

      {/* Interactive Pose Compass Pill (hidden in ?film=1 mode — lets user rotate heading -90°..+90° live!) */}
      {!film && (
        <div className="pi-pose-pill" data-pose-ui="1" data-testid="pose-compass-pill">
          <div className="pi-pose-pill-top">
            <span className="pi-pose-facing">
              <i className="pi-pose-dot" />
              {poseLayout.facingLabel}
            </span>
            <button
              type="button"
              className={`pi-pose-imu-btn${imuEnabled ? " is-on" : ""}`}
              onClick={() => void toggleImu()}
            >
              {imuEnabled ? "IMU On" : "IMU"}
            </button>
          </div>
          <div className="pi-pose-controls">
            <button
              type="button"
              className={`pi-pose-snap${Math.abs(pose.headingDeg + 78) < 12 ? " is-active" : ""}`}
              onClick={() => setPose((p) => ({ ...p, headingDeg: -78 }))}
            >
              Tab −78°
            </button>
            <input
              type="range"
              min={-90}
              max={90}
              step={1}
              value={Math.round(pose.headingDeg)}
              aria-label="User compass heading"
              className="pi-pose-slider"
              onChange={(e) => setPose((p) => ({ ...p, headingDeg: Number(e.target.value) }))}
            />
            <button
              type="button"
              className={`pi-pose-snap${Math.abs(pose.headingDeg) < 12 ? " is-active" : ""}`}
              onClick={() => setPose((p) => ({ ...p, headingDeg: 0 }))}
            >
              TV 0°
            </button>
            <button
              type="button"
              className={`pi-pose-snap${Math.abs(pose.headingDeg - 78) < 12 ? " is-active" : ""}`}
              onClick={() => setPose((p) => ({ ...p, headingDeg: 78 }))}
            >
              Orb +78°
            </button>
          </div>
        </div>
      )}

      {/* Interactive Quick-Jump Bar (strictly hidden in ?film=1 capture mode and during active nav pill) */}
      {!film && !activeArc && (
        <nav className="pi-quickbar" aria-label="Infinite phone islands">
          {INFINITY_ISLANDS.map((isl) => {
            const p = poseLayout.positions[isl.id];
            const active = Math.hypot(cam.x - p.x, cam.y - p.y) < 160 && cam.zoom > 0.45;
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
              const next = { x: 0, y: -120, zoom: 0.30 };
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

      {/* Subtle Top Co-Brand + Live Pose Readout Glass Pill when zoomed out across Infinity */}
      {cam.zoom < 0.48 && (
        <div className={`pi-infinity-brand${!film ? " is-below-pose" : ""}`} data-testid="infinity-brand-pill" aria-hidden>
          <RippleTakuLockup variant="glass" />
          {film && (
            <div className="pi-infinity-pose-sub" data-testid="infinity-facing-label">
              <i />
              {poseLayout.facingLabel}
            </div>
          )}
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
              One connected spatial surface. Circle, talk, flick straight to your 85&quot; TV — one calm card back in your Feed.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
