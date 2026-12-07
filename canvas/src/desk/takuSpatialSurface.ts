/**
 * Pose-aware multi-screen spatial topology & `z0live-tv` (`:8793`) artifact handoff client
 * for `Ripple × Taku OS`.
 *
 * Coordinate frame:
 *  - User's phone (`home`) sits at world origin `(0, 0)`.
 *  - Azimuth `0°` is North / straight UP (`-y`), `+90°` is East / RIGHT (`+x`),
 *    `-90°` is West / LEFT (`-x`), and `±180°` is South / DOWN (`+y`).
 *  - Rotating `pose.headingDeg` rotates every connected surface by
 *    `relDeg = normalizeDeg(surface.roomAzimuthDeg - pose.headingDeg)` around `(0, 0)`,
 *    so whichever display the user physically faces (`|relDeg| < 38°`) sits directly at
 *    12 o'clock (`UP`) above the phone screen.
 */

export type ConnectedSurfaceId = "tv" | "orbitals" | "screens" | "elements" | "tablet";
export type SpatialSurfaceId = "home" | ConnectedSurfaceId;

export interface ConnectedSurfaceSpec {
  id: ConnectedSurfaceId;
  label: string;
  shortLabel: string;
  subtitle: string;
  kind: "physical" | "virtual";
  roomAzimuthDeg: number;
  distanceM: number | null;
  elevationDeg: number;
  worldRadius: number;
  w: number;
  h: number;
  defaultZoom: number;
  defaultMood: number;
  accent: string;
  port?: number;
}

export const CONNECTED_SURFACES: readonly ConnectedSurfaceSpec[] = [
  {
    id: "tv",
    label: '85" Samsung Tizen TV',
    shortLabel: '85" Samsung TV',
    subtitle: "z0live-tv · radial-atlas",
    kind: "physical",
    roomAzimuthDeg: 0,
    distanceM: 2.4,
    elevationDeg: 14,
    worldRadius: 780,
    w: 680,
    h: 410,
    defaultZoom: 0.54,
    defaultMood: 1,
    accent: "#38bdf8",
    port: 8793,
  },
  {
    id: "orbitals",
    label: "Orbitals · 5 BYO Models",
    shortLabel: "Orbitals",
    subtitle: "WebGL Jarvis Orb",
    kind: "virtual",
    roomAzimuthDeg: 78,
    distanceM: null,
    elevationDeg: 0,
    worldRadius: 540,
    w: 390,
    h: 844,
    defaultZoom: 1,
    defaultMood: 1,
    accent: "#5bb8d4",
  },
  {
    id: "screens",
    label: "6× Virtual Phone Screens",
    shortLabel: "Screens",
    subtitle: "VirtualDisplayHost Displays 2–7",
    kind: "virtual",
    roomAzimuthDeg: 145,
    distanceM: null,
    elevationDeg: -6,
    worldRadius: 920,
    w: 640,
    h: 680,
    defaultZoom: 0.56,
    defaultMood: 1,
    accent: "#7fe8c8",
  },
  {
    id: "elements",
    label: "Elements BYO · 15 AODL",
    shortLabel: "Elements",
    subtitle: "Personal Model Mesh & AODL",
    kind: "virtual",
    roomAzimuthDeg: -142,
    distanceM: null,
    elevationDeg: -6,
    worldRadius: 920,
    w: 560,
    h: 640,
    defaultZoom: 0.62,
    defaultMood: 1,
    accent: "#a48bff",
  },
  {
    id: "tablet",
    label: "Lenovo Tab TB350FU · Desk Surface",
    shortLabel: "Lenovo Tab",
    subtitle: "Ripple Desk + S-Pen · Tailnet Mesh",
    kind: "physical",
    roomAzimuthDeg: -78,
    distanceM: 0.7,
    elevationDeg: -18,
    worldRadius: 660,
    w: 520,
    h: 600,
    defaultZoom: 0.66,
    defaultMood: 1,
    accent: "#35c9c1",
  },
];

export const CONNECTED_SURFACE_MAP: Record<ConnectedSurfaceId, ConnectedSurfaceSpec> = Object.fromEntries(
  CONNECTED_SURFACES.map((s) => [s.id, s]),
) as Record<ConnectedSurfaceId, ConnectedSurfaceSpec>;

export interface UserPose {
  headingDeg: number;
  pitchDeg?: number;
}

export interface SurfacePosePosition {
  id: SpatialSurfaceId;
  x: number;
  y: number;
  w: number;
  h: number;
  relDeg: number;
  facing: boolean;
  distanceM: number | null;
  elevationDeg: number;
}

export interface PoseLayout {
  headingDeg: number;
  pitchDeg: number;
  positions: Record<SpatialSurfaceId, SurfacePosePosition>;
  facingSurfaceId: ConnectedSurfaceId | null;
  facingLabel: string;
}

export const FACING_CONE_HALF_DEG = 38;

/** Normalize an angle in degrees into `(-180, 180]`. */
export function normalizeDeg(deg: number): number {
  if (!Number.isFinite(deg)) return 0;
  let d = (((deg + 180) % 360) + 360) % 360 - 180;
  if (d <= -180) d = 180;
  return Object.is(d, -0) ? 0 : d;
}

/** Format a signed integer degree string (`0°`, `+78°`, `-78°`). */
export function formatBearingDeg(deg: number): string {
  const r = Math.round(normalizeDeg(deg));
  if (r === 0) return "0°";
  return r > 0 ? `+${r}°` : `${r}°`;
}

/**
 * Compute world positions of all connected surfaces around the user's phone `(0, 0)`
 * given the user's current compass heading & pitch.
 */
export function computePoseLayout(pose: UserPose): PoseLayout {
  const headingDeg = normalizeDeg(pose.headingDeg);
  const pitchDeg = Number.isFinite(pose.pitchDeg) ? Math.max(-45, Math.min(45, pose.pitchDeg ?? 0)) : 0;
  const pitchShiftY = Math.round(pitchDeg * 1.4);

  const positions = {
    home: {
      id: "home",
      x: 0,
      y: 0,
      w: 390,
      h: 844,
      relDeg: 0,
      facing: false,
      distanceM: 0,
      elevationDeg: 0,
    },
  } as Record<SpatialSurfaceId, SurfacePosePosition>;

  let facingSurface: ConnectedSurfaceSpec | null = null;
  let facingRelDeg = Infinity;

  for (const surface of CONNECTED_SURFACES) {
    const relDeg = normalizeDeg(surface.roomAzimuthDeg - headingDeg);
    const rad = (relDeg * Math.PI) / 180;
    const x = Math.round(Math.sin(rad) * surface.worldRadius);
    const y = Math.round(-Math.cos(rad) * surface.worldRadius) + pitchShiftY;
    const absRel = Math.abs(relDeg);
    const facing = absRel < FACING_CONE_HALF_DEG;
    if (facing && absRel < Math.abs(facingRelDeg)) {
      facingSurface = surface;
      facingRelDeg = relDeg;
    }
    positions[surface.id] = {
      id: surface.id,
      x: Object.is(x, -0) ? 0 : x,
      y: Object.is(y, -0) ? 0 : y,
      w: surface.w,
      h: surface.h,
      relDeg,
      facing,
      distanceM: surface.distanceM,
      elevationDeg: surface.elevationDeg,
    };
  }

  // Ensure only the single closest surface inside the facing cone has `facing: true`
  for (const surface of CONNECTED_SURFACES) {
    positions[surface.id].facing = facingSurface?.id === surface.id;
  }

  const facingLabel = facingSurface
    ? [
        `Facing ${facingSurface.shortLabel}`,
        formatBearingDeg(facingRelDeg),
        facingSurface.distanceM != null ? `${facingSurface.distanceM.toFixed(1)} m` : "Virtual",
      ].join(" · ")
    : `Free Space · ${formatBearingDeg(headingDeg)}`;

  return {
    headingDeg,
    pitchDeg,
    positions,
    facingSurfaceId: facingSurface?.id ?? null,
    facingLabel,
  };
}

/**
 * Map a 2D swipe/flick velocity vector `(vx, vy)` on the phone screen
 * (`vy < 0` is UP = `0°` relative to the user's current heading) to the
 * exact connected surface in that angular sector.
 */
export function resolveFlickTarget(
  vx: number,
  vy: number,
  pose: { headingDeg: number },
): ConnectedSurfaceId | null {
  if (!Number.isFinite(vx) || !Number.isFinite(vy)) return null;
  const speed = Math.hypot(vx, vy);
  if (speed < 1e-3) return null;

  // Screen space: +x = right (+90°), -y = up (0°), -x = left (-90°), +y = down (180°)
  const flickRelDeg = normalizeDeg((Math.atan2(vx, -vy) * 180) / Math.PI);
  const headingDeg = normalizeDeg(pose.headingDeg);

  let bestId: ConnectedSurfaceId | null = null;
  let bestDelta = Infinity;

  for (const surface of CONNECTED_SURFACES) {
    const surfaceRelDeg = normalizeDeg(surface.roomAzimuthDeg - headingDeg);
    const delta = Math.abs(normalizeDeg(surfaceRelDeg - flickRelDeg));
    if (delta < bestDelta) {
      bestDelta = delta;
      bestId = surface.id;
    }
  }

  return bestId;
}

// ============================================================================
// Real `z0live-tv` (`:8793`) Handoff Client (`POST <tvBase>/api/voice-artifact`)
// ============================================================================

export interface VoiceArtifactAnnotation {
  id: string;
  label: string;
  x: number;
  y: number;
  color?: string;
}

export interface VoiceArtifactPayload {
  kind: "ripple.artifact/v1";
  title: string;
  summary: string;
  repo: string;
  prNumber: number;
  inkSvg: string;
  annotations: VoiceArtifactAnnotation[];
  transcript: string;
  targetSurface: ConnectedSurfaceId;
  userPose: { headingDeg: number; pitchDeg: number };
  timestamp: string;
}

export interface VoiceArtifactInput {
  title: string;
  summary: string;
  repo: string;
  prNumber: number;
  inkSvg: string;
  annotations: VoiceArtifactAnnotation[];
  transcript: string;
  targetSurface?: ConnectedSurfaceId;
  userPose?: UserPose;
  timestamp?: string;
}

export interface TvDispatchResult {
  mode: "live" | "local-canvas";
  ok: boolean;
  latencyMs: number;
  endpoint: string;
  status?: number;
  error?: string;
}

/** Normalize a `?tvBase=` query parameter; returns null when absent or non-http(s). */
export function resolveTvBase(search?: string): string | null {
  const qs = search ?? (typeof location !== "undefined" ? location.search : "");
  const raw = new URLSearchParams(qs).get("tvBase");
  if (!raw) return null;
  try {
    const u = new URL(raw);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    return u.origin + u.pathname.replace(/\/+$/, "");
  } catch {
    return null;
  }
}

/** Build the canonical `ripple.artifact/v1` payload for `POST <tvBase>/api/voice-artifact`. */
export function buildVoiceArtifactPayload(input: VoiceArtifactInput): VoiceArtifactPayload {
  const headingDeg = normalizeDeg(input.userPose?.headingDeg ?? 0);
  const pitchDeg = Number.isFinite(input.userPose?.pitchDeg) ? (input.userPose?.pitchDeg ?? 0) : 0;
  return {
    kind: "ripple.artifact/v1",
    title: input.title,
    summary: input.summary,
    repo: input.repo,
    prNumber: input.prNumber,
    inkSvg: input.inkSvg,
    annotations: input.annotations.map((a) => ({ ...a })),
    transcript: input.transcript,
    targetSurface: input.targetSurface ?? "tv",
    userPose: { headingDeg, pitchDeg },
    timestamp: input.timestamp ?? new Date().toISOString(),
  };
}

/**
 * Dispatch an annotated voice artifact to a live `z0live-tv` (`:8793`) server when `tvBase` is configured,
 * or resolve cleanly in standalone `"local-canvas"` mode without ever throwing.
 */
export async function dispatchArtifactToTv(
  tvBase: string | null | undefined,
  payload: VoiceArtifactPayload,
  fetcher: typeof fetch = fetch,
): Promise<TvDispatchResult> {
  if (!tvBase) {
    return {
      mode: "local-canvas",
      ok: true,
      latencyMs: 18,
      endpoint: "local://z0live-tv:8793/api/voice-artifact",
    };
  }

  const endpoint = `${tvBase.replace(/\/+$/, "")}/api/voice-artifact`;
  const started = typeof performance !== "undefined" ? performance.now() : Date.now();
  const elapsed = () =>
    Math.max(1, Math.round((typeof performance !== "undefined" ? performance.now() : Date.now()) - started));

  try {
    const res = await fetcher(endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      return {
        mode: "live",
        ok: true,
        latencyMs: elapsed(),
        endpoint,
        status: res.status,
      };
    }
    return {
      mode: "local-canvas",
      ok: false,
      latencyMs: elapsed(),
      endpoint,
      status: res.status,
      error: `HTTP ${res.status}`,
    };
  } catch (err) {
    return {
      mode: "local-canvas",
      ok: false,
      latencyMs: elapsed(),
      endpoint,
      error: err instanceof Error ? err.message : "Network unavailable",
    };
  }
}
