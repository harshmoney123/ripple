/**
 * Desk side of z0live's cross-surface attention sync ("Cast / Follow Me").
 *
 *   z0live  GET /v1/surface/stream?surface=ripple  (SSE)  ->  window "ripple:voice-command" {verb:"focus_card", target}
 *   window  "ripple:stage-focus" {id, kind, title, url?}  ->  z0live POST /v1/surface/focus {surface:"ripple", ...}
 *
 * So "throw this on Ripple" (voice) or one tap on Elements lands on the Desk's stage, and what the Desk spotlights
 * grounds the next voice question. The Attention-First HQ stage (desk/attention/*) owns both window events; this
 * module only bridges them, so neither side edits the other.
 *
 * Auth: the z0live device bearer. EventSource cannot send headers, so the stream is a fetch() body read as SSE.
 * The token comes from `#z0token=` once (then stripped from the URL) or localStorage; it never goes in a query string.
 */

export type Surface = "elements" | "ripple" | "taku" | "phone";

export interface AttentionState {
  surface: Surface;
  thread_id?: string;
  pr_url?: string;
  repo?: string;
  artifact_url?: string;
  board?: string;
  title?: string;
  updated_at?: number;
  actor?: string;
}

export interface SurfaceEvent {
  id: number;
  kind: "focus" | "cast";
  target: Surface;
  from?: Surface;
  state: AttentionState;
}

/** What the HQ stage publishes on `ripple:stage-focus`. */
export interface StageFocus {
  id: string;
  kind: string;
  title?: string;
  url?: string;
  tier?: unknown;
}

const PR_URL = /^https:\/\/github\.com\/([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)\/pull\/(\d+)(?:[/?#]\S*)?$/;
const PR_ID = /^pr:([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)#(\d+)$/;
const SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9_:.-]{0,199}$/;
const CARD = /^t_[0-9a-f]{4,32}$/;
const HTTP_URL = /^https?:\/\/[^\s<>"'\\]{1,1990}$/;

/** z0live focus -> the HQ stage's `focus_card` target, most specific first. */
export function stageTarget(state: AttentionState): string | null {
  const pr = state.pr_url ? PR_URL.exec(state.pr_url) : null;
  if (pr) return `pr:${pr[1]}#${pr[2]}`;
  if (state.thread_id && SAFE_ID.test(state.thread_id))
    return CARD.test(state.thread_id) ? `card:${state.thread_id}` : `thread:${state.thread_id}`;
  if (state.artifact_url && HTTP_URL.test(state.artifact_url)) return `artifact:${state.artifact_url}`;
  if (state.board && CARD.test(state.board)) return `card:${state.board}`;
  return null;
}

/** HQ stage spotlight -> canonical attention fields (no surface/updated_at/actor: z0live stamps those). */
export function focusFromStage(detail: unknown): Omit<AttentionState, "surface"> | null {
  if (typeof detail !== "object" || detail === null) return null;
  const d = detail as Partial<StageFocus>;
  if (typeof d.id !== "string") return null;
  const out: Omit<AttentionState, "surface"> = {};
  const [prefix, ...rest] = d.id.split(":");
  const value = rest.join(":");
  const pr = PR_ID.exec(d.id);
  if (pr) {
    out.pr_url = `https://github.com/${pr[1]}/pull/${pr[2]}`;
    out.repo = pr[1];
  } else if (typeof d.url === "string" && PR_URL.test(d.url)) {
    out.pr_url = d.url;
    out.repo = PR_URL.exec(d.url)![1];
  } else if ((prefix === "card" || prefix === "thread") && SAFE_ID.test(value)) {
    out.thread_id = value;
  } else if (prefix === "artifact" && HTTP_URL.test(value)) {
    out.artifact_url = value;
  }
  if (!out.artifact_url && !out.pr_url && typeof d.url === "string" && HTTP_URL.test(d.url)) out.artifact_url = d.url;
  if (Object.keys(out).length === 0) return null;
  if (typeof d.title === "string" && d.title.trim()) out.title = d.title.trim().replace(/\s+/g, " ").slice(0, 200);
  return out;
}

/** Incremental SSE parser: feed text chunks, get whole frames. */
export function sseParser(onFrame: (frame: { id?: string; event: string; data: string }) => void) {
  let buffer = "";
  return (chunk: string) => {
    buffer += chunk.replace(/\r\n?/g, "\n");
    let cut: number;
    while ((cut = buffer.indexOf("\n\n")) >= 0) {
      const block = buffer.slice(0, cut);
      buffer = buffer.slice(cut + 2);
      let event = "message";
      let id: string | undefined;
      const data: string[] = [];
      for (const line of block.split("\n")) {
        if (!line || line.startsWith(":")) continue;
        const colon = line.indexOf(":");
        const field = colon < 0 ? line : line.slice(0, colon);
        const value = colon < 0 ? "" : line.slice(colon + 1).replace(/^ /, "");
        if (field === "event") event = value;
        else if (field === "data") data.push(value);
        else if (field === "id") id = value;
      }
      if (data.length) onFrame({ ...(id !== undefined ? { id } : {}), event, data: data.join("\n") });
    }
  };
}

function isEvent(v: unknown): v is SurfaceEvent {
  if (typeof v !== "object" || v === null) return false;
  const e = v as SurfaceEvent;
  return typeof e.id === "number" && (e.kind === "cast" || e.kind === "focus")
    && typeof e.state === "object" && e.state !== null && e.state.surface === e.target;
}

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

export interface SurfaceSyncOptions {
  origin: string;
  token: string;
  win?: Pick<Window, "addEventListener" | "removeEventListener" | "dispatchEvent">;
  fetcher?: Fetch;
  debounceMs?: number;
  /** Called after every cast is dispatched to the stage (tests, telemetry). */
  onCast?: (target: string, event: SurfaceEvent) => void;
}

export interface SurfaceSyncHandle {
  stop(): void;
  /** Resolves once the stream is connected (the snapshot frame arrived). */
  ready: Promise<void>;
}

/** Start the bridge. Reconnects with backoff and resumes from the last event id; stops on 401/403. */
export function startSurfaceSync(o: SurfaceSyncOptions): SurfaceSyncHandle {
  const win = o.win ?? window;
  const fetcher = o.fetcher ?? ((input, init) => fetch(input, init));
  const headers = { authorization: `Bearer ${o.token}` };
  let stopped = false;
  let controller: AbortController | null = null;
  let last: number | null = null;
  let published = "";
  let pending: ReturnType<typeof setTimeout> | null = null;
  let markReady: () => void = () => {};
  const ready = new Promise<void>((r) => { markReady = r; });

  const publish = (focus: Omit<AttentionState, "surface">) => {
    const body = JSON.stringify({ surface: "ripple", ...focus });
    if (body === published) return;
    published = body;
    fetcher(`${o.origin}/v1/surface/focus`, { method: "POST", headers: { ...headers, "content-type": "application/json" }, body })
      .then((r) => { if (!r.ok) published = ""; })
      .catch(() => { published = ""; });
  };

  const onStage = (e: Event) => {
    const focus = focusFromStage((e as CustomEvent).detail);
    if (!focus || stopped) return;
    if (pending) clearTimeout(pending);
    pending = setTimeout(() => { pending = null; publish(focus); }, o.debounceMs ?? 150);
  };
  win.addEventListener("ripple:stage-focus", onStage);

  const apply = (event: SurfaceEvent) => {
    // Only casts move the stage: a plain focus on ripple is the Desk's own echo.
    if (event.kind !== "cast" || event.target !== "ripple") return;
    const target = stageTarget(event.state);
    if (!target) return;
    // The stage will republish this spotlight; remember it so the echo is not sent back as news.
    const echo = focusFromStage({ id: target, kind: target.split(":")[0], title: event.state.title, url: event.state.pr_url });
    if (echo) published = JSON.stringify({ surface: "ripple", ...echo });
    win.dispatchEvent(new CustomEvent("ripple:voice-command", { detail: { verb: "focus_card", target, source: "z0live" } }));
    o.onCast?.(target, event);
  };

  void (async () => {
    let backoff = 500;
    while (!stopped) {
      controller = new AbortController();
      try {
        const res = await fetcher(`${o.origin}/v1/surface/stream?surface=ripple`, {
          headers: { ...headers, ...(last !== null ? { "last-event-id": String(last) } : {}) },
          signal: controller.signal,
        });
        if (res.status === 401 || res.status === 403) break;
        if (!res.ok || !res.body) throw new Error(`stream ${res.status}`);
        backoff = 500;
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        const feed = sseParser((frame) => {
          if (frame.id && /^\d+$/.test(frame.id)) last = Number(frame.id);
          let data: unknown;
          try { data = JSON.parse(frame.data); } catch { return; }
          if (frame.event === "focus" && !isEvent(data)) { markReady(); return; } // snapshot
          if (isEvent(data)) apply(data);
        });
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          const text = decoder.decode(value, { stream: true });
          if (text.includes(": z0live surface connected")) markReady();
          feed(text);
        }
      } catch {
        if (stopped) break;
      }
      if (stopped) break;
      await new Promise((r) => setTimeout(r, backoff));
      backoff = Math.min(backoff * 2, 15_000);
    }
  })();

  return {
    ready,
    stop() {
      stopped = true;
      controller?.abort();
      if (pending) clearTimeout(pending);
      win.removeEventListener("ripple:stage-focus", onStage);
    },
  };
}

const TOKEN_KEY = "ripple.z0live.token";
const ORIGIN_KEY = "ripple.z0live.origin";

/**
 * Bridge config: `?z0live=<https origin>` and `#z0token=<device token>` (stored once, then removed from the URL),
 * else what an earlier visit stored. Null when unpaired: the Desk works exactly as before.
 */
export function readConfig(loc: Pick<Location, "search" | "hash">, storage: Pick<Storage, "getItem" | "setItem">,
  strip?: (hashWithoutToken: string) => void): { origin: string; token: string } | null {
  const q = new URLSearchParams(loc.search);
  const hash = new URLSearchParams(loc.hash.replace(/^#/, ""));
  const fromHash = hash.get("z0token");
  try {
    const originParam = q.get("z0live");
    if (originParam) {
      const u = new URL(originParam);
      if (u.protocol === "https:" || u.hostname === "127.0.0.1" || u.hostname === "localhost") storage.setItem(ORIGIN_KEY, u.origin);
    }
    if (fromHash && /^[\x21-\x7e]{8,512}$/.test(fromHash)) {
      storage.setItem(TOKEN_KEY, fromHash);
      hash.delete("z0token");
      strip?.(hash.toString());
    }
    const origin = storage.getItem(ORIGIN_KEY);
    const token = storage.getItem(TOKEN_KEY);
    return origin && token ? { origin, token } : null;
  } catch {
    return null;
  }
}

/** Desk boot hook: start the bridge when paired. Returns the handle (or null) so tests can stop it. */
export function installSurfaceSync(): SurfaceSyncHandle | null {
  const config = readConfig(location, localStorage, (rest) =>
    history.replaceState(history.state, "", location.pathname + location.search + (rest ? `#${rest}` : "")));
  return config ? startSurfaceSync(config) : null;
}
