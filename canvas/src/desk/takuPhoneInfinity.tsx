import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { strokePath } from "../cards/ink";
import { MIRROR_SLOTS } from "./takuMirror";
import { RippleTakuAppIcon, RippleTakuLockup } from "./takuBrand";
import {
  describePhoneOrbitalsAt,
  registerJarvisWebGLOrb,
  TAKU_PHONE_ORBITALS_MOMENTS,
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
  x: number;
  y: number;
  w: number;
  h: number;
  defaultZoom: number;
  defaultMood: number;
  accent: string;
}

export const INFINITY_WORLD_BOUNDS = { width: 4200, height: 3800 } as const;

const DEFAULT_POSE_LAYOUT = computePoseLayout({ headingDeg: 0, pitchDeg: 0 });

export const INFINITY_ISLANDS: readonly InfinityIslandSpec[] = [
  {
    id: "home",
    label: "Feed",
    shortLabel: "Feed",
    x: 0,
    y: 0,
    w: 390,
    h: 844,
    defaultZoom: 1,
    defaultMood: 0,
    accent: "#d94f24",
  },
  ...CONNECTED_SURFACES.map((surface) => {
    const pos = DEFAULT_POSE_LAYOUT.positions[surface.id];
    return {
      id: surface.id,
      label: surface.label,
      shortLabel: surface.shortLabel,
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

/** Intentionally empty: zero decorative wallpaper boxes sitting around the spatial room. */
export const PERIPHERAL_ISLANDS: readonly PeripheralIslandSpec[] = [];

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

export function computeBezierArc(from: { x: number; y: number }, to: { x: number; y: number }): BezierArcGeometry {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy) || 1;
  const bend = Math.min(280, Math.max(96, dist * 0.22));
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
// Shared Real Artifact S-Pen Strokes (`320 × 236` architectural inspection board)
// ============================================================================

const ARTIFACT_STAGE_W = 320;
const ARTIFACT_STAGE_H = 236;

const ARTIFACT_OVAL_PTS: [number, number, number][] = Array.from({ length: 36 }, (_, i) => {
  const a = (i / 35) * Math.PI * 2 - 0.25;
  const wobbleX = Math.sin(i * 0.65) * 0.005;
  const wobbleY = Math.cos(i * 0.85) * 0.004;
  return [
    0.50 + Math.cos(a) * 0.448 + wobbleX,
    0.842 + Math.sin(a) * 0.126 + wobbleY,
    0.45 + 0.28 * Math.sin(i * 0.34),
  ];
});

/** Single source of truth for EXACT WORDS — identical verbatim on Phone AND 85" Living Room TV! */
const ARTIFACT_VOICE_PIN_COPY = "Bottom bar clips into the feed on tall phones.";
const ARTIFACT_TRANSCRIPT =
  "Look right here — the bottom bar clips into the feed on tall phones. Check if fixing the padding breaks our screen lock, and test it off-screen.";

const CARRY_BACK_RECEIPTS = [
  { id: "floor", label: "✓ +24 px floor" },
  { id: "lock", label: "✓ Screen untouched" },
  { id: "cold", label: "✓ 0 px cold flash" },
  { id: "tv", label: '✓ Checked on 85" TV' },
] as const;

// ============================================================================
// Public Deterministic Capture & Inspection API (`window.__phoneInfinity`)
// ============================================================================

export type FlickTargetId = "tv" | "tablet" | "screens" | "orbitals" | "elements";

export interface PhoneInfinityApi {
  setCamera(x: number, y: number, zoom: number): void;
  setWorldMood(mood01: number): void;
  seekOrbitals(sec: number): void;
  setSceneTime(sec: number): void;
  setInkProgress(p01: number): void;
  setCarryBack(p01: number): void;
  setReceiptStagger(p01: number): void;
  setNavArc(fromId: string | null, toId: string | null, p01: number, label?: string): void;
  setEndCard(p01: number): void;
  setUserPose(headingDeg: number, pitchDeg?: number): void;
  setArtifactFocus(p01: number): void;
  setAnnotationProgress(p01: number): void;
  setFlickTransfer(p01: number, targetId?: "tv" | "tablet" | "screens"): void;
  setSparkleDockOpacity(a01: number): void;
  setReceiptCollapse(p01: number): void;
  setMergeHold(p01: number): void;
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

/** Animated subtle architectural voice-bar wave driven deterministically by `sceneTime`. */
function VoiceWave({ timeSec, active = true }: { timeSec: number; active?: boolean }) {
  const base = [7, 13, 10, 6];
  return (
    <span className="pi-sparkle-wave" aria-hidden>
      {base.map((b, i) => {
        const amp = active ? Math.sin(timeSec * 4.2 + i * 1.45) * 3.4 : 0;
        return <i key={i} style={{ height: `${Math.max(4, b + amp).toFixed(1)}px` }} />;
      })}
    </span>
  );
}

/**
 * Shared real, rich architectural mobile Feed preview (uniformly scaled `320×236` artboard
 * so the vermilion S-Pen circle hits the exact pixel on Phone, Flying Sheet, and 85" Living Room TV).
 */
function AnnotatedFeedPreview({
  ovalD,
  userInk,
  activeStroke,
  annotationProgress,
  sceneTime = 0,
  compact = false,
  hideCallout = false,
  interactive = false,
  onInkDown,
  onInkMove,
  onInkUp,
}: {
  ovalD: string;
  userInk: Array<{ id: string; points: [number, number, number][] }>;
  activeStroke: [number, number, number][] | null;
  annotationProgress: number;
  sceneTime?: number;
  compact?: boolean;
  hideCallout?: boolean;
  interactive?: boolean;
  onInkDown?: (e: React.PointerEvent<HTMLDivElement>) => void;
  onInkMove?: (e: React.PointerEvent<HTMLDivElement>) => void;
  onInkUp?: (e: React.PointerEvent<HTMLDivElement>) => void;
}) {
  const pinReveal = easeOutCubic(clamp01(annotationProgress));
  const showPin = !hideCallout && pinReveal > 0.02;
  const stageRef = useRef<HTMLDivElement>(null);
  const [stageScale, setStageScale] = useState(1);

  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const update = () => {
      const w = el.clientWidth;
      if (w > 20) setStageScale(w / ARTIFACT_STAGE_W);
    };
    update();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, []);

  const hatchShift = ((sceneTime * 14) % 18).toFixed(2);

  return (
    <div
      ref={stageRef}
      className={`pi-art-stage${compact ? " is-compact" : ""}${interactive ? " is-interactive" : ""}`}
      data-ink-surface={interactive ? "1" : undefined}
      data-testid={interactive ? "artifact-ink-surface" : undefined}
      onPointerDown={interactive ? onInkDown : undefined}
      onPointerMove={interactive ? onInkMove : undefined}
      onPointerUp={interactive ? onInkUp : undefined}
    >
      <div
        className="pi-art-canvas"
        style={{
          width: ARTIFACT_STAGE_W,
          height: ARTIFACT_STAGE_H,
          transform: `scale(${stageScale.toFixed(5)})`,
        }}
      >
        <div className="pi-art-screen" aria-hidden>
          <div className="pi-art-screen-bar">
            <span className="pi-art-screen-time">9:41</span>
            <span className="pi-art-screen-meta">Taku Feed · 390 × 844</span>
          </div>

          <div className="pi-art-mini-card">
            <div className="pi-art-mini-kicker">
              <span>HEADER SPACING · 16 PX RHYTHM</span>
              <span className="pi-art-mini-ok">Verified</span>
            </div>
            <div className="pi-art-mini-body">Top safe inset clears camera notch cleanly.</div>
          </div>

          <div className="pi-art-mini-card is-clipped">
            <div className="pi-art-mini-kicker">
              <span>FEED COMPOSER</span>
              <span className="pi-art-mini-err">inset: 0px</span>
            </div>
            <div className="pi-art-mini-actions">
              <span className="pi-art-mini-btn">Save draft</span>
              <span className="pi-art-mini-btn is-dark">Publish note</span>
            </div>
            <div className="pi-art-clip-zone">
              <div
                className="pi-art-clip-hatch"
                style={{ backgroundPosition: `${hatchShift}px 0px` }}
              />
              <div className="pi-art-clip-ruler">
                <span className="pi-art-clip-tag">24 px overlap</span>
                <i className="pi-art-home-indicator" />
              </div>
            </div>
          </div>
        </div>

        {/* Ephemeral EXACT WORDS wired callout (100% verbatim to Line 1!) */}
        {showPin && (
          <div
            className="pi-exact-pin"
            data-testid={interactive ? "artifact-voice-pin" : undefined}
            style={{
              opacity: pinReveal.toFixed(3),
              transform: `translate3d(0, ${((1 - pinReveal) * 8).toFixed(1)}px, 0)`,
            }}
          >
            <div className="pi-exact-head">
              <span className="pi-exact-wave" aria-hidden>
                {[5, 10, 7, 4].map((h, i) => (
                  <i key={i} style={{ height: `${Math.max(3, h + Math.sin(sceneTime * 5 + i * 1.4) * 2.2).toFixed(1)}px` }} />
                ))}
              </span>
              <span>EXACT WORDS</span>
            </div>
            <div className="pi-exact-quote">“{ARTIFACT_VOICE_PIN_COPY}”</div>
          </div>
        )}

        <svg
          className="pi-art-svg"
          viewBox={`0 0 ${ARTIFACT_STAGE_W} ${ARTIFACT_STAGE_H}`}
          preserveAspectRatio="none"
          aria-label="S-Pen annotation strokes"
        >
          {ovalD && <path d={ovalD} fill="#d94f24" fillOpacity={0.94} />}
          {showPin && (
            <g opacity={pinReveal.toFixed(3)}>
              <path
                d="M 244 170 C 254 152, 250 138, 238 128"
                fill="none"
                stroke="#111c24"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeDasharray="3 3"
              />
              <circle cx="244" cy="170" r="3.4" fill="#d94f24" />
              <circle cx="238" cy="128" r="2.8" fill="#111c24" />
            </g>
          )}
          {userInk.map((s) => (
            <path key={s.id} d={strokePath(s.points, 5.2)} fill="#d94f24" fillOpacity={0.92} />
          ))}
          {activeStroke && activeStroke.length >= 2 && (
            <path d={strokePath(activeStroke, 5.2)} fill="#d94f24" fillOpacity={0.92} />
          )}
        </svg>
      </div>
    </div>
  );
}

/**
 * Bespoke Architectural Ephemeral Canvas (Slate-Pine Obsidian × Warm Alabaster × Single Taku Vermilion × Sage).
 * Zero rainbow/purple blobs, zero "lanes" / "council" / "panel" jargon, zero unlabelled percentages,
 * zero duplicate transcript text, and 100% clean in-place physical card collapse into 1-line receipts!
 */
function EphemeralCanvasSurface({
  orbitalsT,
  sceneTime,
  receiptCollapse,
  isFullbleed,
}: {
  orbitalsT: number;
  sceneTime: number;
  receiptCollapse: number;
  isFullbleed: boolean;
}) {
  const phase: "checking" | "caught" | "settled" | "folded" =
    receiptCollapse >= 0.55
      ? "folded"
      : orbitalsT >= 25.0
        ? "settled"
        : orbitalsT >= 18.2
          ? "caught"
          : "checking";

  const collapseP = easeInOutCubic(clamp01(receiptCollapse));
  // Detail bodies collapse cleanly to 0 FIRST (0..0.62); summary note glides in ONLY AFTER (0.68..1.0)!
  const detailKeep = 1 - clamp01(collapseP / 0.62);
  const detailOpacity = Math.max(0, 1 - collapseP / 0.48);
  const summaryReveal = easeOutCubic(clamp01((collapseP - 0.68) / 0.32));

  // Smooth deterministic orbital kinematics driven by continuous `sceneTime` (zero static frames!)
  const ringDeg = (sceneTime * 28) % 360;
  const counterDeg = (-sceneTime * 19) % 360;
  const breathe = 1 + Math.sin(sceneTime * 2.4) * 0.055;
  const checkScanPct = Math.round(12 + clamp01((sceneTime - 10.9) / 5.75) * 82);

  const moteColor = (idx: number) => {
    if (phase === "folded" || phase === "settled") return "#49a67d";
    if (phase === "caught" && idx === 2) return "#d94f24";
    return idx === 0 ? "#f3f1eb" : "#89a4b2";
  };

  const motes = [
    { r: 44, angle: sceneTime * 0.72 + 0.4, size: 4.4 },
    { r: 58, angle: -sceneTime * 0.54 + 2.3, size: 3.8 },
    { r: 70, angle: sceneTime * 0.44 + 4.4, size: phase === "caught" ? 5.2 : 4.0 },
  ];

  const headerPill =
    phase === "folded"
      ? "Folded to 3 receipts"
      : phase === "settled"
        ? "0 px flash · verified"
        : phase === "caught"
          ? "Cold-launch edge caught"
          : "Only cards for this ask";

  const orbSubline =
    phase === "folded"
      ? "TEMPORARY DETAILS FOLDED AWAY"
      : phase === "settled"
        ? "OFF-SCREEN TEST CLEAN"
        : phase === "caught"
          ? "SECOND OPINION · COLD-LAUNCH CHECK"
          : "CHECKING SCREEN LOCK & OFF-SCREEN";

  return (
    <div
      className={`pi-ephemeral-canvas${isFullbleed ? " is-fullbleed" : ""}`}
      data-orbitals-mode={phase === "caught" ? "dissent" : phase === "settled" || phase === "folded" ? "verified" : "active"}
      data-testid="ephemeral-canvas-surface"
    >
      {/* Clean Editorial Header */}
      <div className="pi-canvas-head">
        <span className="pi-canvas-kicker">EPHEMERAL CANVAS</span>
        <span
          className={`pi-canvas-pill${phase === "caught" ? " is-alert" : phase === "settled" || phase === "folded" ? " is-ok" : ""}`}
        >
          {headerPill}
        </span>
      </div>

      {/* Bespoke `kf-canvas`-style Alabaster Star Orb (ZERO pink/violet/cyan neon!) */}
      <div className="pi-star-stage" aria-hidden>
        <svg className="pi-star-svg" viewBox="-96 -96 192 192">
          <defs>
            <radialGradient id="pi-alabaster-core" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#faf8f3" stopOpacity="0.98" />
              <stop offset="28%" stopColor="#e6e2d8" stopOpacity="0.42" />
              <stop offset="62%" stopColor={phase === "caught" ? "#d94f24" : "#4e7a8c"} stopOpacity="0.12" />
              <stop offset="100%" stopColor="#0d151b" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Soft architectural core halo */}
          <circle cx="0" cy="0" r={(42 * breathe).toFixed(2)} fill="url(#pi-alabaster-core)" />

          {/* Outer hairline drafting ring */}
          <g transform={`rotate(${counterDeg.toFixed(2)})`}>
            <circle
              cx="0"
              cy="0"
              r="70"
              fill="none"
              stroke={
                phase === "caught"
                  ? "rgba(217, 79, 36, 0.42)"
                  : phase === "settled" || phase === "folded"
                    ? "rgba(73, 166, 125, 0.36)"
                    : "rgba(243, 241, 235, 0.14)"
              }
              strokeWidth="1"
              strokeDasharray="3 7"
            />
          </g>

          {/* Mid precision compass ring */}
          <g transform={`rotate(${ringDeg.toFixed(2)})`}>
            <circle
              cx="0"
              cy="0"
              r="58"
              fill="none"
              stroke={
                phase === "caught"
                  ? "rgba(217, 79, 36, 0.65)"
                  : phase === "settled" || phase === "folded"
                    ? "rgba(73, 166, 125, 0.56)"
                    : "rgba(137, 164, 178, 0.34)"
              }
              strokeWidth="1.25"
            />
            <line x1="0" y1="-63" x2="0" y2="-53" stroke={phase === "caught" ? "#d94f24" : "#f3f1eb"} strokeWidth="1.5" />
            <line x1="0" y1="53" x2="0" y2="63" stroke="rgba(243, 241, 235, 0.32)" strokeWidth="1.2" />
          </g>

          {/* Inner subtle ring */}
          <circle cx="0" cy="0" r="44" fill="none" stroke="rgba(243, 241, 235, 0.12)" strokeWidth="1" />

          {/* Four-point architectural alabaster star core (inspired by kf-canvas!) */}
          <g transform={`scale(${breathe.toFixed(3)})`}>
            <path
              d="M 0 -17 C 1.8 -4.5, 4.5 -1.8, 17 0 C 4.5 1.8, 1.8 4.5, 0 17 C -1.8 4.5, -4.5 1.8, -17 0 C -4.5 -1.8, -1.8 -4.5, 0 -17 Z"
              fill="#faf8f3"
            />
            <circle cx="0" cy="0" r="3.2" fill={phase === "caught" ? "#d94f24" : "#ffffff"} />
          </g>

          {/* Three calm orbiting check motes (pure alabaster / slate / vermilion / sage) */}
          {motes.map((m, idx) => {
            const mx = Math.cos(m.angle) * m.r;
            const my = Math.sin(m.angle) * m.r;
            const col = moteColor(idx);
            return (
              <g key={idx}>
                {phase === "caught" && idx === 2 && (
                  <circle cx={mx.toFixed(2)} cy={my.toFixed(2)} r="10" fill="none" stroke="#d94f24" strokeWidth="1.2" opacity="0.65" />
                )}
                <circle cx={mx.toFixed(2)} cy={my.toFixed(2)} r={m.size} fill={col} />
              </g>
            );
          })}
        </svg>

        <div className="pi-star-status">
          <i className={`pi-star-dot${phase === "caught" ? " is-alert" : phase === "settled" || phase === "folded" ? " is-ok" : ""}`} />
          <span>{orbSubline}</span>
        </div>
      </div>

      {/* Three Contextual Ephemeral Cards — In-Place Physical Collapse (ZERO Text-Over-Text!) */}
      <div className="pi-ctx-stack" data-testid="ephemeral-ctx-stack">
        {/* Card 1: Off-Screen Render Check (catches 8px cold-launch flash -> settles 24px fallback floor) */}
        <article
          className={`pi-ctx-card${phase === "caught" ? " is-alert" : phase === "settled" || phase === "folded" ? " is-verified" : ""}${collapseP > 0.5 ? " is-collapsed" : ""}`}
        >
          <div className="pi-ctx-top">
            <span className="pi-ctx-lead">
              <i className={`pi-ctx-mark${phase === "caught" ? " is-alert" : phase === "settled" || phase === "folded" ? " is-ok" : ""}`}>
                {phase === "caught" ? "!" : phase === "settled" || phase === "folded" ? "✓" : "·"}
              </i>
              <strong className="pi-ctx-title">
                {phase === "folded"
                  ? "0 px cold-launch flash"
                  : phase === "settled"
                    ? "Added 24 px fallback floor · 0 px flash"
                    : phase === "caught"
                      ? "8 px flash caught on cold launch"
                      : "Off-screen render · 0 px clip"}
              </strong>
            </span>
            <span className={`pi-ctx-role${phase === "caught" ? " is-alert" : phase === "settled" ? " is-updated" : ""}`}>
              {phase === "folded"
                ? "Receipt"
                : phase === "caught"
                  ? "Edge case"
                  : phase === "settled"
                    ? "Updated"
                    : "Off-screen"}
            </span>
          </div>

          {detailKeep > 0.01 && (
            <div
              className="pi-ctx-body"
              style={{
                maxHeight: `${Math.round(detailKeep * 124)}px`,
                opacity: detailOpacity.toFixed(3),
              }}
            >
              {phase === "settled" && (
                <div className="pi-ctx-was">
                  <span>WAS</span> <s>Warm scroll only · 8 px flash before insets settle</s>
                </div>
              )}
              {phase === "caught" && (
                <p className="pi-ctx-detail">
                  First frame paints 8 px short before system insets resolve. Adding a 24 px minimum floor fixes cold launch.
                </p>
              )}
              {phase === "checking" && (
                <>
                  <p className="pi-ctx-detail">
                    Testing full tall-screen scroll &amp; cold launch on an off-screen display.
                  </p>
                  <div className="pi-ctx-scan-track" aria-hidden>
                    <div className="pi-ctx-scan-fill" style={{ width: `${checkScanPct}%` }} />
                  </div>
                </>
              )}
              <div className="pi-ctx-why">
                <span>Why it&apos;s here:</span>{" "}
                {phase === "caught" || phase === "settled"
                  ? "Second opinion caught a cold-launch edge case"
                  : "You asked to test it off-screen"}
              </div>
            </div>
          )}
        </article>

        {/* Card 2: Main-Screen Lock */}
        <article className={`pi-ctx-card is-verified${collapseP > 0.5 ? " is-collapsed" : ""}`}>
          <div className="pi-ctx-top">
            <span className="pi-ctx-lead">
              <i className="pi-ctx-mark is-ok">✓</i>
              <strong className="pi-ctx-title">Main screen stays untouched</strong>
            </span>
            <span className="pi-ctx-role">{phase === "folded" ? "Receipt" : "Screen lock"}</span>
          </div>

          {detailKeep > 0.01 && (
            <div
              className="pi-ctx-body"
              style={{
                maxHeight: `${Math.round(detailKeep * 84)}px`,
                opacity: detailOpacity.toFixed(3),
              }}
            >
              <p className="pi-ctx-detail">
                Padding change never requests focus or alters your active display.
              </p>
              <div className="pi-ctx-why">
                <span>Why it&apos;s here:</span> You asked if padding breaks the screen lock
              </div>
            </div>
          )}
        </article>

        {/* Card 3: Circled Clip Inset */}
        <article className={`pi-ctx-card is-verified${collapseP > 0.5 ? " is-collapsed" : ""}`}>
          <div className="pi-ctx-top">
            <span className="pi-ctx-lead">
              <i className="pi-ctx-mark is-ok">✓</i>
              <strong className="pi-ctx-title">+24 px inset floor clears bar</strong>
            </span>
            <span className="pi-ctx-role">{phase === "folded" ? "Receipt" : "Circled clip"}</span>
          </div>

          {detailKeep > 0.01 && (
            <div
              className="pi-ctx-body"
              style={{
                maxHeight: `${Math.round(detailKeep * 84)}px`,
                opacity: detailOpacity.toFixed(3),
              }}
            >
              <p className="pi-ctx-detail">
                Matches gesture bar height on tall phones with zero layout shift.
              </p>
              <div className="pi-ctx-why">
                <span>Why it&apos;s here:</span> You circled the bottom-bar overlap
              </div>
            </div>
          )}
        </article>

        {/* Clean Ephemeral Summary Footer — appears ONLY AFTER detail bodies finish collapsing (ZERO overlap!) */}
        {summaryReveal > 0.01 && (
          <div
            className="pi-fold-summary"
            data-testid="orbitals-receipt-fold"
            style={{
              opacity: summaryReveal.toFixed(3),
              transform: `translate3d(0, ${((1 - summaryReveal) * 10).toFixed(1)}px, 0)`,
            }}
          >
            <div className="pi-fold-summary-kicker">3 VERIFIED RECEIPTS · READY</div>
            <p className="pi-fold-summary-note">
              Temporary working cards fold away when you leave — only your answer, proof, and these receipts return to Feed.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// Main Component: `<TakuPhoneInfinity />`
// ============================================================================

export function TakuPhoneInfinity({ film = false }: { film?: boolean }) {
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
  const [sceneTime, setSceneTime] = useState<number>(0);
  const [artifactFocus, setArtifactFocus] = useState<number>(0);
  const [inkProgress, setInkProgress] = useState<number>(0.92);
  const [annotationProgress, setAnnotationProgress] = useState<number>(0.95);
  const [flickTransfer, setFlickTransfer] = useState<number>(0);
  const [flickTarget, setFlickTarget] = useState<ConnectedSurfaceId>("tv");
  const [tvDispatch, setTvDispatch] = useState<TvDispatchResult | null>(null);
  const [carryBack, setCarryBack] = useState<number>(0);
  const [receiptStagger, setReceiptStagger] = useState<number>(1);
  const [receiptCollapse, setReceiptCollapse] = useState<number>(0);
  const [mergeHold, setMergeHold] = useState<number>(0);
  const [navArc, setNavArc] = useState<NavArcState>({ fromId: null, toId: null, p01: 0, label: "" });
  const [endCard, setEndCard] = useState<number>(0);
  const [sparkleDockOpacity, setSparkleDockOpacity] = useState<number>(1);
  const [userInk, setUserInk] = useState<Array<{ id: string; points: [number, number, number][] }>>([]);
  const [activeStroke, setActiveStroke] = useState<[number, number, number][] | null>(null);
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

  const flightRafRef = useRef<number>(0);
  const flickRafRef = useRef<number>(0);
  const holdRafRef = useRef<number>(0);
  const imuBaselineRef = useRef<number | null>(null);

  useEffect(() => {
    const onResize = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Gentle real-time clock in interactive mode (`!film`)
  useEffect(() => {
    if (film) return;
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      setSceneTime((now - t0) / 1000);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [film]);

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

  const inkPaths = useMemo(() => {
    const count = Math.round(ARTIFACT_OVAL_PTS.length * inkProgress);
    const ovalD =
      count >= 2
        ? strokePath(
            ARTIFACT_OVAL_PTS.slice(0, count).map(([nx, ny, pr]) => [
              nx * ARTIFACT_STAGE_W,
              ny * ARTIFACT_STAGE_H,
              pr,
            ]),
            5.0,
          )
        : "";
    return { ovalD };
  }, [inkProgress]);

  const serializedInkSvg = useMemo(() => {
    const parts: string[] = [];
    if (inkPaths.ovalD) parts.push(`<path d="${inkPaths.ovalD}" fill="#D94F24"/>`);
    for (const s of userInk) {
      parts.push(`<path d="${strokePath(s.points, 5.2)}" fill="#D94F24"/>`);
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ARTIFACT_STAGE_W} ${ARTIFACT_STAGE_H}">${parts.join("")}</svg>`;
  }, [inkPaths.ovalD, userInk]);

  const triggerFlickTransfer = useCallback(
    (targetId: ConnectedSurfaceId, zoomToWatch = false) => {
      if (flickRafRef.current) cancelAnimationFrame(flickRafRef.current);
      setFlickTarget(targetId);
      setDragLiftPx(0);

      const payload = buildVoiceArtifactPayload({
        title: "Feed Safe-Area Clipping",
        summary: "Added 24 px cold-launch fallback floor",
        repo: "kvnloo/ripple",
        prNumber: 89,
        inkSvg: serializedInkSvg,
        annotations: [
          {
            id: "inset-24px",
            label: ARTIFACT_VOICE_PIN_COPY,
            x: 0.5,
            y: 0.84,
            color: "#D94F24",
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
        x: targetPos.x * 0.44,
        y: targetPos.y * 0.46,
        zoom: 0.5,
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
    const durationMs = fromId === targetId ? 460 : 880;
    const t0 = performance.now();
    const midZoom =
      fromId === targetId ? Math.min(startCam.zoom, endCam.zoom) : Math.min(startCam.zoom, endCam.zoom, 0.44);

    const step = (now: number) => {
      const p = clamp01((now - t0) / durationMs);
      const e = easeInOutCubic(p);
      const zoomDip = Math.sin(Math.PI * p);
      const linearZoom = startCam.zoom + (endCam.zoom - startCam.zoom) * e;
      const zoom = linearZoom * (1 - 0.55 * zoomDip) + midZoom * (0.55 * zoomDip);
      const nextCam = {
        x: startCam.x + (endCam.x - startCam.x) * e,
        y: startCam.y + (endCam.y - startCam.y) * e,
        zoom: Math.max(0.22, Math.min(2.2, zoom)),
      };
      camRef.current = nextCam;
      setCam(nextCam);
      const nextMood = startMood + (endMood - startMood) * e;
      moodRef.current = nextMood;
      setMood(nextMood);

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
      if (holdRafRef.current) cancelAnimationFrame(holdRafRef.current);
    };
  }, []);

  const startMergeHold = useCallback(() => {
    if (film) return;
    if (holdRafRef.current) cancelAnimationFrame(holdRafRef.current);
    const t0 = performance.now();
    const step = (now: number) => {
      const p = clamp01((now - t0) / 850);
      setMergeHold(p);
      if (p < 1) {
        holdRafRef.current = requestAnimationFrame(step);
      } else {
        holdRafRef.current = 0;
      }
    };
    holdRafRef.current = requestAnimationFrame(step);
  }, [film]);

  const cancelMergeHold = useCallback(() => {
    if (film) return;
    if (holdRafRef.current) {
      cancelAnimationFrame(holdRafRef.current);
      holdRafRef.current = 0;
    }
    setMergeHold((prev) => (prev >= 0.96 ? 1 : 0));
  }, [film]);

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
          zoom: Math.max(0.12, Math.min(4, Number.isFinite(zoom) ? zoom : 1)),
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
        setOrbitalsT(Math.max(0, Math.min(40, Number.isFinite(sec) ? sec : 0)));
      },
      setSceneTime(sec: number) {
        setSceneTime(Number.isFinite(sec) ? sec : 0);
      },
      setInkProgress(p01: number) {
        setInkProgress(clamp01(p01));
      },
      setCarryBack(p01: number) {
        setCarryBack(clamp01(p01));
      },
      setReceiptStagger(p01: number) {
        setReceiptStagger(clamp01(p01));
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
          label: label ?? `Moving to ${dest?.label ?? toId}`,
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
      setReceiptCollapse(p01: number) {
        setReceiptCollapse(clamp01(p01));
      },
      setMergeHold(p01: number) {
        setMergeHold(clamp01(p01));
      },
      renderer() {
        return registerJarvisWebGLOrb();
      },
      ready() {
        return true;
      },
    };
    window.__phoneInfinity = api;
    return () => {
      if (window.__phoneInfinity === api) delete window.__phoneInfinity;
    };
  }, []);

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
          const updated = { ...c, zoom: Math.max(0.22, Math.min(2.2, c.zoom * factor)) };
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
      const updated = { ...c, zoom: Math.max(0.22, Math.min(2.2, c.zoom * factor)) };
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

  const onInkDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (film) return;
    e.stopPropagation();
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * ARTIFACT_STAGE_W;
    const y = ((e.clientY - r.top) / r.height) * ARTIFACT_STAGE_H;
    e.currentTarget.setPointerCapture(e.pointerId);
    setActiveStroke([[x, y, Math.max(0.35, e.pressure || 0.6)]]);
  };
  const onInkMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activeStroke) return;
    e.stopPropagation();
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * ARTIFACT_STAGE_W;
    const y = ((e.clientY - r.top) / r.height) * ARTIFACT_STAGE_H;
    setActiveStroke((prev) => (prev ? [...prev, [x, y, Math.max(0.35, e.pressure || 0.6)]] : null));
  };
  const onInkUp = () => {
    if (!activeStroke) return;
    if (activeStroke.length >= 2) {
      setUserInk((prev) => [...prev, { id: `u-${Date.now()}`, points: activeStroke }]);
    }
    setActiveStroke(null);
  };

  const flickGestureRef = useRef<{ id: number; startX: number; startY: number; startT: number } | null>(null);
  const onArtifactFlickDown = (e: React.PointerEvent<HTMLElement>) => {
    if (film) return;
    if ((e.target as HTMLElement).closest("[data-ink-surface],button")) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    flickGestureRef.current = { id: e.pointerId, startX: e.clientX, startY: e.clientY, startT: performance.now() };
  };
  const onArtifactFlickMove = (e: React.PointerEvent<HTMLElement>) => {
    const g = flickGestureRef.current;
    if (!g || g.id !== e.pointerId) return;
    e.stopPropagation();
    const dy = g.startY - e.clientY;
    setDragLiftPx(Math.max(0, Math.min(90, dy)));
  };
  const onArtifactFlickUp = (e: React.PointerEvent<HTMLElement>) => {
    const g = flickGestureRef.current;
    if (!g || g.id !== e.pointerId) return;
    e.stopPropagation();
    flickGestureRef.current = null;
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    const dt = Math.max(16, performance.now() - g.startT);
    const vy = (dy / dt) * 1000;
    setDragLiftPx(0);
    if (dy < -65 || (dy < -28 && vy < -320)) {
      const target = resolveFlickTarget(dx, dy, poseRef.current) ?? poseLayoutRef.current.facingSurfaceId ?? "tv";
      triggerFlickTransfer(target, true);
    }
  };

  const worldTransform = `translate3d(${(vp.w / 2 - cam.x * cam.zoom).toFixed(2)}px, ${(vp.h / 2 - cam.y * cam.zoom).toFixed(2)}px, 0) scale(${cam.zoom.toFixed(5)})`;

  const gridStep = Math.max(22, Math.min(100, 48 * (0.68 + 0.32 * cam.zoom)));
  const gridPosX = vp.w / 2 - cam.x * cam.zoom * 0.85;
  const gridPosY = vp.h / 2 - cam.y * cam.zoom * 0.85;

  const posHome = poseLayout.positions.home;
  const posTv = poseLayout.positions.tv;
  const posOrbitals = poseLayout.positions.orbitals;
  const posScreens = poseLayout.positions.screens;
  const posElements = poseLayout.positions.elements;
  const posTablet = poseLayout.positions.tablet;

  // Keep `describePhoneOrbitalsAt` synced cleanly for telemetry attributes
  const orbitalsSummary = useMemo(() => describePhoneOrbitalsAt(orbitalsT), [orbitalsT]);

  const activeArc = useMemo(() => {
    if (!navArc.fromId || !navArc.toId || navArc.p01 <= 0.001) return null;
    const fromSpec = findInfinityIsland(navArc.fromId);
    const toSpec = findInfinityIsland(navArc.toId);
    if (!fromSpec || !toSpec) return null;
    const from = poseLayout.positions[fromSpec.id];
    const to = poseLayout.positions[toSpec.id];
    const geom = computeBezierArc(from, to);
    return {
      from,
      to,
      geom,
      partialD: sampleBezierPartialPath(geom, navArc.p01),
      comet: geom.pointAt(navArc.p01),
    };
  }, [navArc, poseLayout]);

  const showIslandTags = !film && cam.zoom < 0.72;
  const tagScale = Math.min(2.0, Math.max(1, 0.72 / Math.max(cam.zoom, 0.3)));
  const isHomeFullbleed = Math.hypot(cam.x - posHome.x, cam.y - posHome.y) < 12 && cam.zoom > 0.94;
  const isOrbitalsFullbleed = Math.hypot(cam.x - posOrbitals.x, cam.y - posOrbitals.y) < 12 && cam.zoom > 0.94;
  const roomLineOpacity = Math.max(0, Math.min(1, (0.94 - cam.zoom) / 0.25));

  const focusReveal = easeInOutCubic(artifactFocus);
  // Disjoint sequential dissolve (`[0, 0.45]` vs `[0.55, 1.0]`): Feed header & Artifact header NEVER double-expose!
  const briefLayerOpacity = 1 - easeOutCubic(clamp01(focusReveal / 0.45));
  const artifactLayerOpacity = easeOutCubic(clamp01((focusReveal - 0.55) / 0.45));
  const carryReveal = easeOutCubic(carryBack);
  const holdReveal = clamp01(mergeHold);

  const flickLift = clamp01(flickTransfer / 0.20);
  // Pre-simulated 4-phase physical handoff (ZERO pops, ZERO overlapping text/graphics, max <=17%/frame!):
  // 1) TV ambient copy clears completely BEFORE card starts shrinking (`0.05 -> 0.14`)
  // 2) Phone sheet smoothly shrinks & dissolves into the empty card slot (`0.10 -> 0.195`, ~10 frames)
  // 3) Compact flying card blooms evenly (`+16.3%/frame` across 7 frames `0.205 -> 0.325`) INSIDE the empty slot (below header),
  //    then glides 100% solid-opaque across the phone header into the empty dark TV (`0.30 -> 0.66`),
  //    dissolving cleanly (`0.59 -> 0.66`) as the TV radar clears (`0.52 -> 0.62`, gone 4 frames before TV bloom!)
  // 4) TV received layout blooms smoothly (`0.67 -> 1.00`, easeInOutCubic) AFTER card & radar have exited!
  const tvAmbientCopyOpacity =
    flickTarget === "tv" ? 1 - easeOutCubic(clamp01((flickTransfer - 0.05) / 0.09)) : 1;
  const artCardKeep = 1 - easeInOutCubic(clamp01((flickTransfer - 0.10) / 0.095));
  const tvRadarOpacity =
    flickTarget === "tv" ? 1 - easeOutCubic(clamp01((flickTransfer - 0.52) / 0.10)) : 1;
  const flickArrive = clamp01((flickTransfer - 0.67) / 0.33);
  const flickTargetPos = poseLayout.positions[flickTarget];
  const flickTargetSpec = CONNECTED_SURFACE_MAP[flickTarget];
  const showFlyingCard = flickTransfer >= 0.205 && flickTransfer < 0.665;

  // Launch inside the empty card slot (`posHome.y - 50`, well below the phone header!),
  // smoothly blooming linearly across 7 even frames (`0.205 -> 0.325`) BEFORE rising across the phone header at full `1.0` opacity,
  // then dissolving evenly across 6 frames (`0.550 -> 0.665`, -17.0%/frame!) inside the empty dark TV!
  const flightStart = { x: posHome.x, y: posHome.y - 50 };
  const flightEnd = { x: flickTargetPos.x, y: flickTargetPos.y };
  const flightTravel = clamp01((flickTransfer - 0.30) / 0.36);
  const flightEased = easeInOutCubic(flightTravel);
  const flyingX = flightStart.x + (flightEnd.x - flightStart.x) * flightEased;
  const flyingY = flightStart.y + (flightEnd.y - flightStart.y) * flightEased;
  const flyingEnter = clamp01((flickTransfer - 0.205) / 0.12);
  const flyingScale = 0.86 + flyingEnter * 0.08 + Math.sin(Math.PI * flightTravel) * 0.10;
  const flyingCardOpacity =
    flickTransfer < 0.325 ? flyingEnter : flickTransfer > 0.550 ? Math.max(0, (0.665 - flickTransfer) / 0.115) : 1;

  const tvReceived = flickTarget === "tv" && flickTransfer >= 0.67;
  // Continuous 7-frame fade (`+17%/frame` max) for TV orange border, emerald LED & Synced pill (ZERO frame-920 pop!)
  const tvSyncGlow = flickTarget === "tv" ? clamp01((flickTransfer - 0.67) / 0.22) : 0;
  const tvBorderColor = `rgba(${Math.round(232 + (217 - 232) * tvSyncGlow)}, ${Math.round(238 + (79 - 238) * tvSyncGlow)}, ${Math.round(240 + (36 - 240) * tvSyncGlow)}, ${(0.22 + (0.58 - 0.22) * tvSyncGlow).toFixed(3)})`;
  const tvLedColor = `rgba(${Math.round(232 + (73 - 232) * tvSyncGlow)}, ${Math.round(238 + (166 - 238) * tvSyncGlow)}, ${Math.round(240 + (125 - 240) * tvSyncGlow)}, ${(0.35 + (1 - 0.35) * tvSyncGlow).toFixed(3)})`;
  const tvReveal = flickTarget === "tv" ? easeInOutCubic(flickArrive) : 0;
  const tabletReceived = flickTarget === "tablet" && flickTransfer >= 0.67;

  const tvSyncLatencyMs = tvDispatch?.latencyMs ?? 18;
  const tvIsLive = tvDispatch?.mode === "live" && tvDispatch.ok;

  const facingSurfaceId = poseLayout.facingSurfaceId ?? "tv";
  const facingSurfaceSpec = CONNECTED_SURFACE_MAP[facingSurfaceId];

  // Subtle stately closing-card drift (`47.05 -> 49.23s`) so the bright closing lockup feels alive to the final frame
  const endDriftT = Math.min(1, Math.max(0, (sceneTime - 47.05) / 2.2));
  const endDriftScale = endCard > 0.005 ? 0.980 + endDriftT * 0.032 : 1;
  const endDriftY = endCard > 0.005 ? (1 - endCard) * 10 - endDriftT * 6 : 0;

  // Smoothly fade the top room-orientation pill linearly across `cam.zoom 0.51 -> 0.69` (12 even frames, <=11.8%/frame!)
  // and keep it hidden during the return sweep back to Feed (`flickTransfer >= 0.90 && artifactFocus < 0.99`)
  const zoomPillFade = clamp01((0.69 - cam.zoom) / 0.18);
  const roomPillOpacity = film && flickTransfer >= 0.90 && artifactFocus < 0.99 ? 0 : zoomPillFade;

  // In film mode, render ONLY the surfaces participating in this story (ZERO cropped side tablet/dummy cards!)
  const showNonStorySurfaces = !film;
  // Hide Ephemeral Canvas cleanly once we are focused on the vertical Phone -> TV flick corridor (`x ≈ 0, y < -180`)
  const hideOrbitalsInVerticalCorridor = film && Math.abs(cam.x) < 40 && cam.y < -150;

  // Breathing hatch drift for opening Feed thumbnail (`0..1.5s` alive motion!)
  const thumbHatchShift = ((sceneTime * 16) % 18).toFixed(2);
  // Subtle alive pulse on Hold-to-Merge border before pressing (`41..44.5s`)
  const holdBreathe = carryBack > 0.8 && holdReveal < 0.02 ? 0.5 + 0.5 * Math.sin(sceneTime * 3.4) : 0;

  const toggleImu = async () => {
    if (imuEnabled) {
      setImuEnabled(false);
      return;
    }
    const devOri =
      typeof DeviceOrientationEvent !== "undefined"
        ? (DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> })
        : null;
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
      data-ready="1"
      data-facing={poseLayout.facingSurfaceId ?? "none"}
      data-orbitals-state={orbitalsSummary.callState}
      style={{ ["--pi-mood" as string]: mood.toFixed(4) }}
    >
      {/* Calm Architectural Ground: Warm Stone Paper (mood=0) <-> Deep Slate-Pine Obsidian (mood=1) */}
      <div className="pi-bg-day" aria-hidden />
      <div className="pi-bg-night" aria-hidden />
      <div className="pi-bg-grain" aria-hidden />

      {/* Whisper-fine Architectural Drafting Hairline Grid */}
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

      {/* Continuous Spatial Surface Plane */}
      <div className="pi-world" data-testid="phone-infinity-world" style={{ transform: worldTransform }}>
        {/* Restrained Vertical Tether Between Phone & 85" Living Room TV */}
        {roomLineOpacity > 0.01 && (
          <svg
            className="pi-world-svg is-back"
            viewBox="-2200 -2000 4400 4000"
            style={{ opacity: roomLineOpacity.toFixed(3) }}
            aria-hidden
          >
            <line
              x1={posHome.x}
              y1={posHome.y - 422}
              x2={posTv.x}
              y2={posTv.y + posTv.h / 2}
              stroke="rgba(217, 79, 36, 0.56)"
              strokeWidth="2.2"
              strokeDasharray="6 6"
            />
            {!hideOrbitalsInVerticalCorridor && (
              <line
                x1={posHome.x + 195}
                y1={posHome.y}
                x2={posOrbitals.x - 195}
                y2={posOrbitals.y}
                stroke="rgba(232, 238, 240, 0.16)"
                strokeWidth="1.4"
                strokeDasharray="4 8"
              />
            )}
          </svg>
        )}

        {/* ================================================================
            ISLAND 1: PHONE FEED + LIVE LAYOUT INSPECTOR at (0, 0), 390×844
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
          <div className={`pi-home${isHomeFullbleed ? " is-fullbleed" : ""}`}>
            <div className="pi-status-bar">
              <span>9:41</span>
              <span className="pi-status-pill" data-testid="home-d0-pill">
                <i
                  className="pi-status-dot"
                  style={{ opacity: (0.72 + 0.28 * Math.sin(sceneTime * 2.8)).toFixed(3) }}
                />
                Main screen · protected
              </span>
            </div>

            {/* Sunlit Warm Stone-Paper Feed (disjoint from Artifact layer — zero double exposure!) */}
            {briefLayerOpacity > 0.005 && (
              <div
                className="pi-home-brief-layer"
                style={{
                  opacity: briefLayerOpacity.toFixed(3),
                  transform: `scale(${(1 - 0.025 * (1 - briefLayerOpacity)).toFixed(3)})`,
                  pointerEvents: briefLayerOpacity > 0.5 ? "auto" : "none",
                }}
              >
                <div className="pi-home-head">
                  <div className="pi-home-brand-row">
                    <RippleTakuLockup variant="compact" />
                    <span className="pi-concept-tag" data-testid="home-concept-pill">Concept</span>
                  </div>
                  <div className="pi-home-date">
                    {carryBack > 0.5 ? "Monday · Ready for decision" : "Monday · 1 open review"}
                  </div>
                  <h1 className="pi-home-title">Feed</h1>
                </div>

                <div className="pi-home-stack">
                  {/* ONE Calm Carried-Back Verdict Card + Staggered Receipt Chips + Tactile Hold-to-Merge */}
                  {carryBack > 0.005 && (
                    <div
                      className="pi-carry-wrap"
                      data-testid="home-carryback-card"
                      style={{
                        opacity: carryReveal,
                        transform: `translateY(${((1 - carryReveal) * 14).toFixed(1)}px)`,
                      }}
                    >
                      <article className="pi-carry-card">
                        <div className="pi-carry-top">
                          <span className="pi-carry-badge">✓ VERIFIED OFF-SCREEN</span>
                          <span className="pi-carry-origin">Carried from canvas</span>
                        </div>

                        <h2 className="pi-carry-title">Bottom safe-area clipping fixed</h2>
                        <p className="pi-carry-sub">
                          Added a 24 px cold-launch fallback floor. Verified off-screen with zero flash while your main screen stayed untouched.
                        </p>

                        {/* Staggered Carried-Back Receipt Chips (smooth purposeful arrival during 37.8–41.2s!) */}
                        <div className="pi-receipt-chips" data-testid="home-carryback-receipts">
                          {CARRY_BACK_RECEIPTS.map((chip, idx) => {
                            const localP = easeOutCubic(clamp01((receiptStagger - idx * 0.22) / 0.34));
                            return (
                              <span
                                key={chip.id}
                                className="pi-receipt-chip"
                                style={{
                                  opacity: localP.toFixed(3),
                                  transform: `translate3d(0, ${((1 - localP) * 7).toFixed(1)}px, 0) scale(${(0.95 + 0.05 * localP).toFixed(3)})`,
                                }}
                              >
                                {chip.label}
                              </span>
                            );
                          })}
                        </div>

                        <div className="pi-hold-block" data-testid="home-carryback-needs">
                          <button
                            type="button"
                            className={`pi-hold-btn${holdReveal >= 0.96 ? " is-done" : ""}`}
                            style={{
                              boxShadow:
                                holdBreathe > 0.01
                                  ? `0 0 0 ${(2 + holdBreathe * 3.5).toFixed(1)}px rgba(217, 79, 36, ${(0.12 + holdBreathe * 0.22).toFixed(3)})`
                                  : undefined,
                            }}
                            onPointerDown={startMergeHold}
                            onPointerUp={cancelMergeHold}
                            onPointerLeave={cancelMergeHold}
                            onPointerCancel={cancelMergeHold}
                          >
                            <span
                              className="pi-hold-fill"
                              style={{ width: `${Math.round(holdReveal * 100)}%` }}
                              aria-hidden
                            />
                            <span className="pi-hold-label">
                              {holdReveal >= 0.96
                                ? "✓ Queued to merge"
                                : holdReveal > 0.03
                                  ? `Holding to merge… ${Math.round(holdReveal * 100)}%`
                                  : "Hold to merge"}
                            </span>
                          </button>
                          <div className="pi-hold-caption">
                            {holdReveal >= 0.96
                              ? "Queued cleanly · your receipts stay attached"
                              : "Queued · nothing pushes until you hold"}
                          </div>
                        </div>
                      </article>
                    </div>
                  )}

                  {/* ONE Intentional Open Review Card */}
                  {carryReveal < 0.96 && (
                    <div
                      style={{
                        opacity: (1 - carryReveal).toFixed(3),
                        transform: `translateY(${(-10 * carryReveal).toFixed(1)}px)`,
                        maxHeight: `${Math.round((1 - carryReveal) * 420)}px`,
                        overflow: "hidden",
                      }}
                    >
                      <article
                        className={`pi-paper-card${!film ? " is-tappable" : ""}`}
                        data-testid="home-card-pr89"
                        onClick={(e) => {
                          if (film || cam.zoom < 0.85) return;
                          e.stopPropagation();
                          setArtifactFocus(1);
                          setFlickTransfer(0);
                        }}
                      >
                        <div className="pi-paper-row">
                          <span className="pi-tag-pill is-vermilion">Layout review</span>
                          <span className="pi-tag-pill">Tall screens</span>
                        </div>
                        <h2 className="pi-card-h">Bottom bar clips into feed</h2>
                        <p className="pi-card-p">
                          Gesture bar overlaps the composer actions by 24 px on 390×844 displays.
                        </p>

                        <div className="pi-card-thumb" aria-hidden>
                          <div className="pi-card-thumb-row">
                            <span>Save draft</span>
                            <span className="is-dark">Publish note</span>
                          </div>
                          <div
                            className="pi-card-thumb-clip"
                            style={{ backgroundPosition: `${thumbHatchShift}px 0px` }}
                          >
                            <span>24 px overlap</span>
                            <i />
                          </div>
                        </div>

                        <div className="pi-card-why">
                          <span>Why it&apos;s here:</span> Open UI regression flagged on tall phones
                        </div>
                      </article>

                      <div className="pi-feed-quiet">
                        <span className="pi-feed-quiet-dot" aria-hidden />
                        <span>Nothing else pinned. Temporary checks live in the canvas and fold away when done.</span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Calm Bottom Voice Dock */}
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
                    <span className="pi-sparkle-dot" aria-hidden />
                    <span className="pi-sparkle-copy">
                      {holdReveal >= 0.96
                        ? "Queued cleanly · receipts stay attached"
                        : carryBack > 0.5
                          ? "All checks folded · hold above to merge"
                          : "Tap card to mark up or speak…"}
                    </span>
                    <VoiceWave timeSec={sceneTime} active={sparkleDockOpacity > 0.1} />
                  </button>
                </div>
              </div>
            )}

            {/* ============================================================
                LIVE LAYOUT INSPECTOR: Real Feed Artboard + Vermilion S-Pen + EXACT WORDS + Flick UP
               ============================================================ */}
            {artifactLayerOpacity > 0.005 && (
              <div
                className="pi-artifact-layer"
                data-testid="home-artifact-studio"
                style={{
                  opacity: artifactLayerOpacity.toFixed(3),
                  transform: `translate3d(0, ${((1 - artifactLayerOpacity) * 14).toFixed(1)}px, 0)`,
                  pointerEvents: artifactLayerOpacity > 0.5 ? "auto" : "none",
                }}
              >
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
                        ← Feed
                      </button>
                    )}
                    <span className="pi-art-spen-pill">S-Pen · Live</span>
                  </div>
                </div>

                {/* Clean Plain-English Flick Affordance Bar (ZERO cryptic `(0°)`!) */}
                <div
                  className={`pi-throw-bar${flickTransfer > 0.01 ? " is-throwing" : ""}`}
                  data-testid="artifact-throw-bar"
                >
                  <span className="pi-throw-chevron" aria-hidden>
                    {inkProgress < 0.85 || annotationProgress < 0.85 ? "✎" : "↑"}
                  </span>
                  <span className="pi-throw-copy">
                    {flickTransfer > 0.01 && flickTransfer < 0.72
                      ? `Sending to ${flickTargetSpec.label}…`
                      : flickTransfer >= 0.72
                        ? `On ${flickTargetSpec.label} · ${tvSyncLatencyMs} ms`
                        : inkProgress < 0.85 || annotationProgress < 0.85
                          ? "Circle the clipping zone & speak"
                          : `Flick up → ${facingSurfaceSpec.label}`}
                  </span>
                </div>

                <article
                  className={`pi-art-card${flickTransfer > 0.01 && flickTransfer < 0.28 ? " is-lifting" : ""}`}
                  data-flick-handle="1"
                  data-testid="artifact-pr89-card"
                  onPointerDown={onArtifactFlickDown}
                  onPointerMove={onArtifactFlickMove}
                  onPointerUp={onArtifactFlickUp}
                  onPointerCancel={onArtifactFlickUp}
                  style={{
                    opacity: artCardKeep.toFixed(3),
                    transform:
                      flickTransfer > 0.005
                        ? `perspective(900px) translate3d(0, ${(-14 * flickLift - (1 - artCardKeep) * 14 - dragLiftPx * 0.25).toFixed(1)}px, 0) scale(${(1 - 0.04 * flickLift - (1 - artCardKeep) * 0.10).toFixed(3)}) rotateX(${(4.5 * flickLift).toFixed(2)}deg)`
                        : undefined,
                  }}
                >
                  <div className="pi-art-grip" aria-hidden />
                  <div className="pi-paper-row">
                    <span className="pi-tag-pill is-vermilion">Feed Layout</span>
                    <span className="pi-tag-pill">390 × 844</span>
                  </div>
                  <h2 className="pi-art-title">Bottom safe-area clipping</h2>

                  <AnnotatedFeedPreview
                    ovalD={inkPaths.ovalD}
                    userInk={userInk}
                    activeStroke={activeStroke}
                    annotationProgress={annotationProgress}
                    sceneTime={sceneTime}
                    interactive={!film}
                    onInkDown={onInkDown}
                    onInkMove={onInkMove}
                    onInkUp={onInkUp}
                  />

                  <div className="pi-art-diff" data-testid="artifact-code-diff">
                    <div className="pi-art-diff-head">
                      <span>feed.css</span>
                      <span className="pi-art-diff-stat">+2 −1</span>
                    </div>
                    <div className="pi-art-diff-line is-del">− padding-bottom: 0px;</div>
                    <div className="pi-art-diff-line is-add">+ padding-bottom: max(24px,</div>
                    <div className="pi-art-diff-line is-add">    env(safe-area-inset-bottom));</div>
                    <div className="pi-art-diff-line is-add">+ scroll-padding-bottom: 24px;</div>
                  </div>
                </article>

                <div className="pi-art-dock">
                  <div className="pi-sparkle-pill is-artifact-dock">
                    <span className="pi-sparkle-dot" aria-hidden />
                    <span className="pi-sparkle-copy">
                      {flickTransfer >= 0.65
                        ? `Live on ${flickTargetSpec.label} · ${tvSyncLatencyMs} ms`
                        : annotationProgress >= 0.55
                          ? "Circled · exact words attached"
                          : inkProgress >= 0.25
                            ? "Circling bottom-bar overlap…"
                            : "Inspecting feed layout…"}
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
                      <VoiceWave timeSec={sceneTime} active />
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* ================================================================
            ISLAND 2: 85" LIVING ROOM TV (`440 × 560` @ `zoom 0.85` = TACK-SHARP FULL-WIDTH!)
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
              <i style={{ background: "#d94f24" }} />
              {formatBearingDeg(posTv.relDeg)} {bearingArrow(posTv.relDeg)} 85&quot; Living Room TV
            </div>
          )}

          {flickTarget === "tv" && flickArrive > 0.01 && flickArrive < 0.99 && (
            <div
              className="pi-tv-shockwave"
              aria-hidden
              style={{
                opacity: (Math.sin(Math.PI * flickArrive) * 0.42).toFixed(3),
                transform: `scale(${(0.96 + flickArrive * 0.08).toFixed(3)})`,
              }}
            />
          )}

          {/* Stacked Architectural Gallery 85" Living Room TV Frame (continuous border/LED/chip glow — zero 1-frame pop!) */}
          <div
            className={`pi-tv-frame${tvReceived ? " is-received" : ""}`}
            style={{ borderColor: tvBorderColor }}
          >
            <header className="pi-tv-topbar">
              <div className="pi-tv-brand">
                <i
                  className={`pi-tv-led${tvReceived ? " is-synced" : ""}`}
                  style={{ background: tvLedColor }}
                  aria-hidden
                />
                <span className="pi-tv-kicker">85&quot; LIVING ROOM TV</span>
              </div>
              <div className="pi-tv-badges">
                {tvSyncGlow > 0.01 && (
                  <span
                    className="pi-tv-sync-pill"
                    data-testid="tv-synced-pill"
                    style={{ opacity: tvSyncGlow.toFixed(3) }}
                  >
                    Synced · {tvSyncLatencyMs} ms
                  </span>
                )}
                <span className="pi-tv-mode-pill" data-testid="tv-standin-pill">
                  {tvIsLive ? "Live :8793" : "Stand-in"}
                </span>
              </div>
            </header>

            <div className="pi-tv-screen">
              {tvRadarOpacity > 0.01 && (
                <div className="pi-tv-ambient" style={{ opacity: tvRadarOpacity.toFixed(3) }}>
                  <svg className="pi-tv-radar-svg" viewBox="0 0 400 400" aria-hidden>
                    <circle cx="200" cy="200" r="64" fill="none" stroke="rgba(232,238,240,0.16)" strokeWidth="1" />
                    <circle cx="200" cy="200" r="118" fill="none" stroke="rgba(232,238,240,0.10)" strokeWidth="1" strokeDasharray="4 8" />
                    <circle cx="200" cy="200" r="5" fill="#d94f24" />
                  </svg>
                  {tvAmbientCopyOpacity > 0.01 && (
                    <div
                      className="pi-tv-ambient-copy"
                      style={{ opacity: tvAmbientCopyOpacity.toFixed(3) }}
                    >
                      <div className="pi-tv-ambient-kicker">CONNECTED WALL SURFACE</div>
                      <div className="pi-tv-ambient-title">Living Room TV · Ready</div>
                      <div className="pi-tv-ambient-sub">
                        Flick the marked-up layout up from your phone to inspect full-size.
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Stacked Full-Width Tack-Sharp Artifact Canvas (BOTH thumbnail & diff razor-sharp on phone!) */}
              {tvReveal > 0.02 && (
                <div
                  className="pi-tv-artifact-stacked"
                  data-testid="tv-received-artifact"
                  style={{
                    opacity: tvReveal.toFixed(3),
                    transform: `scale(${(0.97 + 0.03 * tvReveal).toFixed(3)})`,
                  }}
                >
                  {/* Full-Width Marked-Up Feed Layout (404px native -> 344px on phone = 2.2x sharper!) */}
                  <div className="pi-tv-hero-preview">
                    <AnnotatedFeedPreview
                      ovalD={inkPaths.ovalD}
                      userInk={userInk}
                      activeStroke={activeStroke}
                      annotationProgress={annotationProgress}
                      sceneTime={sceneTime}
                      compact
                      hideCallout
                    />
                  </div>

                  {/* Editorial Verbatim Quote + Diff + Proof */}
                  <div className="pi-tv-details">
                    <div className="pi-tv-quote">
                      <span className="pi-tv-quote-tag">EXACT WORDS</span>
                      <p>“{ARTIFACT_VOICE_PIN_COPY}”</p>
                    </div>

                    <div className="pi-tv-diff">
                      <div className="pi-tv-diff-head">
                        <span>feed.css</span>
                        <span>+24 px cold-launch floor</span>
                      </div>
                      <div className="pi-tv-diff-line is-del">− padding-bottom: 0px;</div>
                      <div className="pi-tv-diff-line is-add">+ padding-bottom: max(24px, env(safe-area-inset-bottom));</div>
                    </div>

                    <div className="pi-tv-verify-bar" data-testid="tv-display2-verified">
                      <i className="pi-tv-verify-dot" aria-hidden />
                      <span>
                        <strong>24 px clip → 0 px clean</strong> · Off-screen verified · 0 px cold flash
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* ================================================================
            ISLAND 3: BESPOKE ARCHITECTURAL EPHEMERAL CANVAS (ZERO rainbow/purple/jargon!)
           ================================================================ */}
        {!hideOrbitalsInVerticalCorridor && (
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
                <i style={{ background: "#4e7a8c" }} />
                Ephemeral Canvas
              </div>
            )}

            <EphemeralCanvasSurface
              orbitalsT={orbitalsT}
              sceneTime={sceneTime}
              receiptCollapse={receiptCollapse}
              isFullbleed={isOrbitalsFullbleed}
            />
          </section>
        )}

        {/* Interactive-only physical & utility surfaces (strictly hidden in film mode = ZERO cropped edge clutter!) */}
        {showNonStorySurfaces && (
          <>
            <section
              className={`pi-island pi-pose-island${cam.zoom < 0.85 ? " is-clickable" : ""}${posTablet.facing ? " is-facing" : ""}`}
              data-island="tablet"
              data-testid="island-tablet"
              onClick={() => {
                if (cam.zoom < 0.85) flyToIsland("tablet");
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
                  <i style={{ background: "#5b7d87" }} />
                  {formatBearingDeg(posTablet.relDeg)} {bearingArrow(posTablet.relDeg)} Desk Tablet
                </div>
              )}
              <div className={`pi-desk-tablet${tabletReceived ? " is-received-panel" : ""}`}>
                <div className="pi-tablet-top">
                  <span className="pi-tablet-kicker">DESK TABLET · {formatBearingDeg(posTablet.relDeg)}</span>
                  <span className="pi-tablet-state">{tabletReceived ? "Synced" : "Standby"}</span>
                </div>
                <div className="pi-tablet-body">
                  <div className="pi-tablet-title">Tabletop Surface</div>
                  <p className="pi-tablet-sub">
                    {tabletReceived
                      ? "Receiving marked-up feed layout from phone."
                      : "Quiet until you face left or flick a card here."}
                  </p>
                </div>
              </div>
            </section>

            <section
              className={`pi-island pi-pose-island${cam.zoom < 0.85 ? " is-clickable" : ""}${posScreens.facing ? " is-facing" : ""}`}
              data-island="screens"
              data-testid="island-screens"
              onClick={() => {
                if (cam.zoom < 0.85) flyToIsland("screens");
              }}
              style={{
                left: posScreens.x - posScreens.w / 2,
                top: posScreens.y - posScreens.h / 2,
                width: posScreens.w,
                height: posScreens.h,
              }}
            >
              <div className="pi-desk-tablet">
                <div className="pi-tablet-top">
                  <span className="pi-tablet-kicker">OFF-SCREEN TEST DISPLAYS</span>
                  <span className="pi-tablet-state" data-testid="screens-standin-pill">Stand-in</span>
                </div>
                <div className="pi-offscreen-grid">
                  {MIRROR_SLOTS.slice(0, 4).map((slot) => (
                    <div key={slot.key} className="pi-offscreen-cell">
                      <strong>Display {slot.displayId}</strong>
                      <span>{slot.statusLine}</span>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            <section
              className={`pi-island pi-pose-island${cam.zoom < 0.85 ? " is-clickable" : ""}${posElements.facing ? " is-facing" : ""}`}
              data-island="elements"
              data-testid="island-elements"
              onClick={() => {
                if (cam.zoom < 0.85) flyToIsland("elements");
              }}
              style={{
                left: posElements.x - posElements.w / 2,
                top: posElements.y - posElements.h / 2,
                width: posElements.w,
                height: posElements.h,
              }}
            >
              <div className="pi-desk-tablet">
                <div className="pi-tablet-top">
                  <span className="pi-tablet-kicker">SAVED RECEIPTS</span>
                  <span className="pi-tablet-state">4 verified</span>
                </div>
                <div className="pi-receipt-chips" style={{ marginTop: 18 }}>
                  {CARRY_BACK_RECEIPTS.map((r) => (
                    <span key={r.id} className="pi-receipt-chip">{r.label}</span>
                  ))}
                </div>
              </div>
            </section>
          </>
        )}

        {/* ================================================================
            PHYSICAL BALLISTIC FLICK-UP SHEET (`flickTransfer ∈ (0.18, 0.74)`)
           ================================================================ */}
        {showFlyingCard && (
          <>
            <svg
              className="pi-world-svg is-back"
              viewBox="-2200 -2000 4400 4000"
              style={{ opacity: (flyingCardOpacity * tvRadarOpacity).toFixed(3) }}
              aria-hidden
            >
              <line
                x1={flightStart.x}
                y1={flightStart.y}
                x2={flightEnd.x}
                y2={flightEnd.y}
                stroke="rgba(232, 238, 240, 0.22)"
                strokeWidth="2"
                strokeDasharray="6 8"
              />
              <line
                x1={flightStart.x}
                y1={flightStart.y}
                x2={flyingX}
                y2={flyingY}
                stroke="#d94f24"
                strokeWidth="3.5"
                strokeLinecap="round"
                opacity={(flyingCardOpacity * 0.85).toFixed(3)}
              />
              <circle cx={flightStart.x} cy={flightStart.y} r="7" fill="#d94f24" opacity="0.85" />
            </svg>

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
                <span className="pi-flying-badge">FEED LAYOUT · MARKED UP</span>
                <span className="pi-flying-arrow">↑ {flickTargetSpec.shortLabel}</span>
              </div>
              <div className="pi-flying-preview">
                <AnnotatedFeedPreview
                  ovalD={inkPaths.ovalD}
                  userInk={userInk}
                  activeStroke={activeStroke}
                  annotationProgress={annotationProgress}
                  sceneTime={sceneTime}
                  compact
                  hideCallout
                />
              </div>
              <div className="pi-flying-foot">
                Sending to 85&quot; Living Room TV · {tvSyncLatencyMs} ms
              </div>
            </div>
          </>
        )}

        {activeArc && (
          <svg className="pi-world-svg is-front" viewBox="-2200 -2000 4400 4000" aria-hidden>
            <path
              d={activeArc.geom.pathD}
              fill="none"
              stroke="rgba(232, 238, 240, 0.18)"
              strokeWidth="2"
              strokeDasharray="6 8"
            />
            {activeArc.partialD && (
              <path d={activeArc.partialD} fill="none" stroke="#d94f24" strokeWidth="3" strokeLinecap="round" />
            )}
            <circle cx={activeArc.comet.x} cy={activeArc.comet.y} r="7" fill="#faf9f6" stroke="#d94f24" strokeWidth="2.5" />
          </svg>
        )}
      </div>

      {/* Interactive Pose Compass Pill (hidden in ?film=1 capture mode) */}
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
              Canvas +78°
            </button>
          </div>
        </div>
      )}

      {/* Interactive Quick-Jump Bar (strictly hidden in ?film=1) */}
      {!film && !activeArc && (
        <nav className="pi-quickbar" aria-label="Connected surfaces">
          {INFINITY_ISLANDS.filter((i) => i.id === "home" || i.id === "tv" || i.id === "orbitals" || i.id === "tablet").map((isl) => {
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
            className={`pi-quickbtn${cam.zoom < 0.6 ? " is-active" : ""}`}
            onClick={() => {
              if (flightRafRef.current) cancelAnimationFrame(flightRafRef.current);
              const next = { x: 0, y: -340, zoom: 0.56 };
              camRef.current = next;
              setCam(next);
              moodRef.current = 1;
              setMood(1);
            }}
          >
            Room
          </button>
        </nav>
      )}

      {/* Clean Plain-English Orientation Header when viewing the connected Phone → TV surface (smooth 10-frame zoom fade!) */}
      {roomPillOpacity > 0.01 && (
        <div
          className={`pi-infinity-brand${!film ? " is-below-pose" : ""}`}
          data-testid="infinity-brand-pill"
          style={{ opacity: roomPillOpacity.toFixed(3) }}
          aria-hidden
        >
          <RippleTakuLockup variant="glass" />
          {film && (
            <div className="pi-infinity-pose-sub" data-testid="infinity-facing-label">
              <i />
              {Math.abs(pose.headingDeg) < 2.5
                ? 'Facing 85" Living Room TV · Straight ahead'
                : 'Aligning with 85" Living Room TV…'}
            </div>
          )}
        </div>
      )}

      {/* Bright Warm Stone-Paper Editorial Closing Lockup (gentle living scale/drift — zero freeze!) */}
      {endCard > 0.005 && (
        <div className="pi-endcard" style={{ opacity: endCard.toFixed(3) }} data-testid="infinity-endcard">
          <div
            className="pi-endcard-box"
            style={{
              transform: `translate3d(0, ${endDriftY.toFixed(2)}px, 0) scale(${endDriftScale.toFixed(4)})`,
            }}
          >
            <div className="pi-endcard-icon">
              <RippleTakuAppIcon size={56} />
            </div>
            <div className="pi-endcard-kicker">RIPPLE × TAKU OS</div>
            <h2 className="pi-endcard-title">
              Ephemeral canvas.<br />Calm Feed.
            </h2>
            <p className="pi-endcard-sub">
              Circle what matters. Check it off-screen. Flick to your TV — carry only the answer and receipts back home.
            </p>
            <div className="pi-endcard-foot">Concept · Scripted voice</div>
          </div>
        </div>
      )}
    </div>
  );
}
