/**
 * Bridge to the native Android shell (android/, app.zer0.ripple). Everything here is a no-op in a plain browser:
 * the shell injects `window.__rippleAndroid` (a @JavascriptInterface object; every method takes/returns strings)
 * and pushes events through `window.__rippleStylus` / `window.__rippleIncomingShare`.
 *
 * Taku calls are guarded natively too (TakuGuard.kt): this client-side `ripple.` check only fails fast.
 */

export interface AndroidBridge {
  /** Native TakuBridge returns JSON `{"available":bool,"homeFeed":bool,"openAccess":bool}`; booleans accepted in mocks. */
  isTakuAvailable(): string | boolean;
  callFeed(method: string, payloadJson: string): string;
  callWorkspace(method: string, payloadJson: string): string;
  shareRoomLink(url: string, title: string): string | void;
  setServerUrl?(url: string): string | boolean;
  getServerUrl?(): string;
  openMode?(mode: string): string | void;
  openSettings?(): string | void;
  getHostInfo?(): string;
}

export interface StylusSample {
  kind: "hover" | "down" | "move" | "up" | "erase";
  x: number;
  y: number;
  pressure: number;
  tiltX: number;
  tiltY: number;
  buttonPrimary: boolean;
  pointerId: number;
  timestampMs: number;
}

export interface IncomingShare {
  text: string;
  url?: string | null;
  title?: string | null;
}

export type TakuResult<T = unknown> = { ok: true; result: T } | { ok: false; error: string };

export const ANDROID_SHARE_EVENT = "ripple:android-share";
export const ANDROID_STYLUS_EVENT = "ripple:android-stylus";
export const RIPPLE_ID_PREFIX = "ripple.";

interface AndroidWindow extends EventTarget {
  __rippleAndroid?: AndroidBridge;
  __rippleStylus?: (sample: StylusSample) => void;
  __rippleIncomingShare?: (share: IncomingShare) => void;
  __rippleShareQueue?: IncomingShare[];
}

const win = (): AndroidWindow | undefined => (globalThis as { window?: AndroidWindow }).window;

export function getAndroidBridge(): AndroidBridge | null {
  return win()?.__rippleAndroid ?? null;
}

export const isAndroidApp = (): boolean => getAndroidBridge() !== null;

export function isTakuHost(): boolean {
  try {
    const raw = getAndroidBridge()?.isTakuAvailable();
    if (typeof raw === "boolean") return raw;
    if (typeof raw === "string") {
      const parsed = JSON.parse(raw) as { available?: unknown };
      return parsed?.available === true;
    }
    return false;
  } catch {
    return false;
  }
}

function parse<T>(raw: unknown): TakuResult<T> {
  if (typeof raw !== "string") return { ok: false, error: "bad_response" };
  try {
    const v = JSON.parse(raw) as { ok?: unknown; result?: T; error?: unknown };
    if (v && v.ok === true) return { ok: true, result: v.result as T };
    return { ok: false, error: typeof v?.error === "string" ? v.error : "unknown_error" };
  } catch {
    return { ok: false, error: "bad_response" };
  }
}

function call<T>(kind: "callFeed" | "callWorkspace", method: string, payload: unknown): TakuResult<T> {
  const b = getAndroidBridge();
  if (!b) return { ok: false, error: "not_android" };
  try {
    return parse<T>(b[kind](method, JSON.stringify(payload ?? {})));
  } catch {
    return { ok: false, error: "bridge_error" };
  }
}

/** feed/publish for a Ripple card. Ids must start with `ripple.`; the native side rejects anything else too. */
export function takuPublishFeedCard<T = unknown>(card: { id: string } & Record<string, unknown>): TakuResult<T> {
  if (typeof card.id !== "string" || !card.id.startsWith(RIPPLE_ID_PREFIX) || card.id.length === RIPPLE_ID_PREFIX.length) {
    return { ok: false, error: "ripple_id_prefix_required" };
  }
  return call<T>("callFeed", "feed/publish", card);
}

export function takuCallFeed<T = unknown>(method: string, payload: unknown = {}): TakuResult<T> {
  return call<T>("callFeed", method, payload);
}

export function takuCallWorkspace<T = unknown>(method: string, payload: unknown = {}): TakuResult<T> {
  return call<T>("callWorkspace", method, payload);
}

export function shareRoomLink(url: string, title = "Ripple room"): boolean {
  const b = getAndroidBridge();
  if (!b) return false;
  try {
    const raw = b.shareRoomLink(url, title);
    if (typeof raw === "string") return parse(raw).ok;
    return true;
  } catch {
    return false;
  }
}

const emit = (w: AndroidWindow, type: string, detail: unknown) => {
  w.dispatchEvent(new CustomEvent(type, { detail }));
};

/**
 * Wire the native push channels to DOM events. Idempotent per window; returns a cleanup. No-op (and returns a
 * no-op cleanup) without the bridge. Shares that arrived before this ran are drained from `__rippleShareQueue`.
 */
export function installAndroidBridgeListeners(): () => void {
  const w = win();
  if (!w || !w.__rippleAndroid) return () => {};
  // native batches samples into one evaluateJavascript call but invokes this once per sample
  const onStylus = (sample: StylusSample) => {
    if (sample && typeof sample.kind === "string") emit(w, ANDROID_STYLUS_EVENT, sample);
  };
  const onShare = (share: IncomingShare) => {
    if (share && typeof share.text === "string") emit(w, ANDROID_SHARE_EVENT, share);
  };
  w.__rippleStylus = onStylus;
  w.__rippleIncomingShare = onShare;
  const queued = w.__rippleShareQueue;
  w.__rippleShareQueue = [];
  if (Array.isArray(queued)) for (const s of queued) onShare(s);
  return () => {
    if (w.__rippleStylus === onStylus) delete w.__rippleStylus;
    if (w.__rippleIncomingShare === onShare) delete w.__rippleIncomingShare;
  };
}
