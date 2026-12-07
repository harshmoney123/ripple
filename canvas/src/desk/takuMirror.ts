/**
 * Real `z0live-bridge` virtual-monitor client contract (`adapters/z0live-bridge/preview-server.mjs` + `mirror.mjs`).
 *
 * Endpoints:
 *   GET <mirrorBase>/v1/mirror/<key>/status   -> { ok: true, result: { displayId, width, height, ... } }
 *   GET <mirrorBase>/v1/mirror/<key>/stream   -> multipart/x-mixed-replace MJPEG stream
 *
 * Security invariant (Display-0 guard):
 *   Display 0 belongs strictly to the human on Galaxy S25 Ultra. Any slot reporting `displayId === 0`
 *   is refused fail-closed with `DISPLAY_0_GUARDED` — never rendered, never streamed.
 */

export type MirrorErrorCode =
  | "DISPLAY_0_GUARDED"
  | "DISPLAY_UNKNOWN"
  | "MIRROR_UNAVAILABLE"
  | "UNAUTHORIZED"
  | "INVALID_RESPONSE";

export interface MirrorSlotSpec {
  key: string;
  displayId: number;
  title: string;
  appName: string;
  packageName: string;
  taskSummary: string;
  statusLine: string;
  accent: string;
}

export interface MirrorStatusPayload {
  displayId?: unknown;
  width?: number;
  height?: number;
  fps?: number;
  running?: boolean;
  screenKey?: string;
}

export type MirrorGuardResult =
  | { ok: true; displayId: number; width?: number; height?: number; fps?: number }
  | { ok: false; code: MirrorErrorCode; message: string };

export interface MirrorConnectionState {
  mode: "live" | "refused" | "offline";
  slotKey: string;
  displayId: number | null;
  streamUrl: string | null;
  statusUrl: string | null;
  errorCode: MirrorErrorCode | null;
  message: string;
}

export const MIRROR_SLOTS: readonly MirrorSlotSpec[] = [
  {
    key: "display-2",
    displayId: 2,
    title: "Display 2 · X DM Draft",
    appName: "X (Draft Composer)",
    packageName: "com.twitter.android",
    taskSummary: "Drafting reply to @alex: 'Pushed PR #89 Display-0 guard — ready for review.'",
    statusLine: "Hold before send · awaiting owner tap",
    accent: "#1b1b1b",
  },
  {
    key: "display-3",
    displayId: 3,
    title: "Display 3 · PR #89 CI",
    appName: "GitHub Actions Monitor",
    packageName: "com.github.android",
    taskSummary: "kvnloo/taku-os #89 · 14/14 checks passed · build-plugin clean",
    statusLine: "Head 72087e2 · green",
    accent: "#2a9d5c",
  },
  {
    key: "display-4",
    displayId: 4,
    title: "Display 4 · Flight + Calendar",
    appName: "United · Calendar Split",
    packageName: "com.united.mobile.android",
    taskSummary: "UA 1842 SFO → NRT · Gate B14 · Boarding 10:15 · 2pm Design Sync shifted",
    statusLine: "On time · TSA 9 min",
    accent: "#005fb9",
  },
  {
    key: "display-5",
    displayId: 5,
    title: "Display 5 · UIAutomator2 Action",
    appName: "UIAutomator2 Inspector",
    packageName: "dev.taku.uiautomator2",
    taskSummary: "Verifying 390×844 mobile feed safe-area inset & 0px horizontal overflow",
    statusLine: "Receipt #uia2-89 verified",
    accent: "#ff713e",
  },
  {
    key: "display-6",
    displayId: 6,
    title: "Display 6 · Elements Build",
    appName: "Elements Remote Runner",
    packageName: "dev.kvnloo.elements",
    taskSummary: "Running vite build + vitest on feat/taku-ripple-orbitals via Tailscale",
    statusLine: "All checks green · 0 errors",
    accent: "#7c3aed",
  },
  {
    key: "display-7",
    displayId: 7,
    title: "Display 7 · Warp TV Ad-Mute",
    appName: "z0live TV + Warp",
    packageName: "dev.kvnloo.z0live.tv",
    taskSummary: "85\" Tizen TV board synced · commercial break auto-muted via Denon AVR",
    statusLine: "Tailnet sync · 60 fps",
    accent: "#0f766e",
  },
];

export const MIRROR_SLOT_BY_KEY: Record<string, MirrorSlotSpec> = Object.fromEntries(
  MIRROR_SLOTS.map((s) => [s.key, s]),
);

/** Normalize a `?mirrorBase=` URL; returns null if missing or non-http(s). */
export function resolveMirrorBase(search?: string): string | null {
  const qs = search ?? (typeof location !== "undefined" ? location.search : "");
  const raw = new URLSearchParams(qs).get("mirrorBase");
  if (!raw) return null;
  try {
    const u = new URL(raw);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    return u.origin + u.pathname.replace(/\/+$/, "");
  } catch {
    return null;
  }
}

export function mirrorStatusUrl(base: string, key: string): string {
  const clean = base.replace(/\/+$/, "");
  return `${clean}/v1/mirror/${encodeURIComponent(key)}/status`;
}

export function mirrorStreamUrl(base: string, key: string): string {
  const clean = base.replace(/\/+$/, "");
  return `${clean}/v1/mirror/${encodeURIComponent(key)}/stream`;
}

/**
 * Strict Display-0 guard: refuses any slot reporting `displayId === 0` with `DISPLAY_0_GUARDED`,
 * and refuses missing/invalid display IDs fail-closed with `DISPLAY_UNKNOWN`.
 */
export function validateMirrorStatus(raw: unknown): MirrorGuardResult {
  if (!raw || typeof raw !== "object") {
    return { ok: false, code: "INVALID_RESPONSE", message: "Mirror status payload is not an object." };
  }
  const obj = raw as Record<string, unknown>;
  // Unwrap z0live-bridge envelope `{ ok: true, result: { displayId, ... } }` if present.
  if (obj.ok === false && obj.error && typeof obj.error === "object") {
    const err = obj.error as Record<string, unknown>;
    const code = typeof err.code === "string" ? err.code : "MIRROR_UNAVAILABLE";
    if (code === "DISPLAY_0_REFUSED" || code === "DISPLAY_0_GUARDED") {
      return {
        ok: false,
        code: "DISPLAY_0_GUARDED",
        message: "Display 0 is reserved for the owner; bridge refused streaming.",
      };
    }
    return {
      ok: false,
      code: code === "UNAUTHORIZED" ? "UNAUTHORIZED" : "MIRROR_UNAVAILABLE",
      message: typeof err.message === "string" ? err.message : "Mirror bridge unavailable.",
    };
  }
  const payload = (obj.result && typeof obj.result === "object" ? obj.result : obj) as MirrorStatusPayload;
  const id = payload.displayId;
  if (id === 0) {
    return {
      ok: false,
      code: "DISPLAY_0_GUARDED",
      message: "Refused slot reporting displayId === 0. Display 0 stays protected for the user.",
    };
  }
  if (typeof id !== "number" || !Number.isInteger(id) || id < 1) {
    return {
      ok: false,
      code: "DISPLAY_UNKNOWN",
      message: "Mirror status did not declare a valid background displayId (> 0).",
    };
  }
  return {
    ok: true,
    displayId: id,
    width: typeof payload.width === "number" ? payload.width : undefined,
    height: typeof payload.height === "number" ? payload.height : undefined,
    fps: typeof payload.fps === "number" ? payload.fps : undefined,
  };
}

/**
 * Poll `GET /v1/mirror/<key>/status` and validate Display-0 isolation before exposing `/stream`.
 */
export async function fetchMirrorSlot(
  base: string | null,
  key: string,
  fetcher: typeof fetch = fetch,
): Promise<MirrorConnectionState> {
  if (!base) {
    return {
      mode: "offline",
      slotKey: key,
      displayId: MIRROR_SLOT_BY_KEY[key]?.displayId ?? null,
      streamUrl: null,
      statusUrl: null,
      errorCode: "MIRROR_UNAVAILABLE",
      message: "Stand-in · Offline Preview (connect ?mirrorBase=http://127.0.0.1:8797 for live MJPEG)",
    };
  }
  const statusUrl = mirrorStatusUrl(base, key);
  const streamUrl = mirrorStreamUrl(base, key);
  try {
    const res = await fetcher(statusUrl, { headers: { accept: "application/json" } });
    if (res.status === 401 || res.status === 403) {
      return {
        mode: "refused",
        slotKey: key,
        displayId: null,
        streamUrl: null,
        statusUrl,
        errorCode: "UNAUTHORIZED",
        message: "Bridge requires TAKU_MIRROR_TOKEN bearer authentication.",
      };
    }
    const body: unknown = await res.json();
    const check = validateMirrorStatus(body);
    if (!check.ok) {
      return {
        mode: check.code === "DISPLAY_0_GUARDED" ? "refused" : "offline",
        slotKey: key,
        displayId: check.code === "DISPLAY_0_GUARDED" ? 0 : null,
        streamUrl: null,
        statusUrl,
        errorCode: check.code,
        message: check.message,
      };
    }
    return {
      mode: "live",
      slotKey: key,
      displayId: check.displayId,
      streamUrl,
      statusUrl,
      errorCode: null,
      message: `Live MJPEG · Display ${check.displayId} (Display 0 protected)`,
    };
  } catch (e) {
    return {
      mode: "offline",
      slotKey: key,
      displayId: MIRROR_SLOT_BY_KEY[key]?.displayId ?? null,
      streamUrl: null,
      statusUrl,
      errorCode: "MIRROR_UNAVAILABLE",
      message: `Bridge unreachable (${e instanceof Error ? e.message : "offline"}) · Stand-in preview active`,
    };
  }
}
