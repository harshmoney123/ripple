import { describe, expect, it } from "vitest";
import { focusFromStage, readConfig, sseParser, stageTarget, startSurfaceSync, type SurfaceEvent } from "../src/desk/surfaceSync";

const PR = "https://github.com/kvnloo/ripple/pull/26";

describe("schema mapping", () => {
  it("z0live focus -> HQ stage target, most specific first", () => {
    expect(stageTarget({ surface: "ripple", pr_url: PR, thread_id: "t-1" })).toBe("pr:kvnloo/ripple#26");
    expect(stageTarget({ surface: "ripple", thread_id: "t_84bef4eb" })).toBe("card:t_84bef4eb");
    expect(stageTarget({ surface: "ripple", thread_id: "919cb724-3d89" })).toBe("thread:919cb724-3d89");
    expect(stageTarget({ surface: "ripple", artifact_url: "https://x.dev/a.png" })).toBe("artifact:https://x.dev/a.png");
    expect(stageTarget({ surface: "ripple", board: "t_9ef2a912" })).toBe("card:t_9ef2a912");
    expect(stageTarget({ surface: "ripple", board: "z0live", repo: "kvnloo/ripple" })).toBeNull();
    expect(stageTarget({ surface: "ripple", thread_id: "../evil" })).toBeNull();
  });

  it("HQ stage spotlight -> canonical focus", () => {
    expect(focusFromStage({ id: "pr:kvnloo/ripple#26", kind: "pr", title: " Desk  v2 ", tier: 1 }))
      .toEqual({ pr_url: PR, repo: "kvnloo/ripple", title: "Desk v2" });
    expect(focusFromStage({ id: "card:t_84bef4eb", kind: "card" })).toEqual({ thread_id: "t_84bef4eb" });
    expect(focusFromStage({ id: "thread:abc-1", kind: "thread", url: "https://x.dev/t" }))
      .toEqual({ thread_id: "abc-1", artifact_url: "https://x.dev/t" });
    expect(focusFromStage({ id: "x1", kind: "pr", url: PR })).toEqual({ pr_url: PR, repo: "kvnloo/ripple" });
    for (const bad of [null, "x", {}, { id: 3 }, { id: "thread:../x" }, { id: "artifact:javascript:alert(1)" }])
      expect(focusFromStage(bad)).toBeNull();
  });
});

describe("sseParser", () => {
  it("handles split chunks, comments, CRLF and multi-line data", () => {
    const frames: unknown[] = [];
    const feed = sseParser((f) => frames.push(f));
    feed(": hi\n\nid: 3\nevent: ca");
    feed("st\r\ndata: {\"a\":\ndata: 1}\r\n\r\nevent: focus\ndata: x\n\n: heartbeat\n\n");
    expect(frames).toEqual([{ id: "3", event: "cast", data: "{\"a\":\n1}" }, { event: "focus", data: "x" }]);
  });
});

describe("readConfig", () => {
  const storage = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
  };

  it("pairs from ?z0live + #z0token once, strips the token, then reads storage", () => {
    const s = storage();
    let stripped: string | null = null;
    expect(readConfig({ search: "?z0live=https://studio.tail.ts.net:8791/x", hash: "#t=abc&z0token=device-token-1" }, s,
      (rest) => { stripped = rest; })).toEqual({ origin: "https://studio.tail.ts.net:8791", token: "device-token-1" });
    expect(stripped).toBe("t=abc");
    expect(readConfig({ search: "", hash: "" }, s)).toEqual({ origin: "https://studio.tail.ts.net:8791", token: "device-token-1" });
  });

  it("refuses plain-http remote origins and stays off when unpaired", () => {
    const s = storage();
    expect(readConfig({ search: "?z0live=http://evil.example", hash: "#z0token=device-token-1" }, s)).toBeNull();
    expect(readConfig({ search: "", hash: "" }, storage())).toBeNull();
  });
});

/** A fetch double: the stream is a ReadableStream we push SSE text into. */
function fakeZ0live() {
  const enc = new TextEncoder();
  let push: (s: string) => void = () => {};
  const posts: { url: string; body: unknown; auth: string | null }[] = [];
  const streams: { url: string; auth: string | null; lastId: string | null; signal?: AbortSignal | null }[] = [];
  const fetcher = async (url: string, init?: RequestInit) => {
    const h = new Headers(init?.headers);
    if (init?.method === "POST") {
      posts.push({ url, body: JSON.parse(String(init.body)), auth: h.get("authorization") });
      return new Response("{}", { status: 200 });
    }
    streams.push({ url, auth: h.get("authorization"), lastId: h.get("last-event-id"), signal: init?.signal });
    const body = new ReadableStream<Uint8Array>({ start(c) { push = (s) => c.enqueue(enc.encode(s)); } });
    return new Response(body, { status: 200, headers: { "content-type": "text/event-stream" } });
  };
  return { fetcher, posts, streams, push: (s: string) => push(s) };
}

const castFrame = (e: SurfaceEvent) => `id: ${e.id}\nevent: ${e.kind}\ndata: ${JSON.stringify(e)}\n\n`;
const tick = () => new Promise<void>((r) => setTimeout(r, 0));

describe("startSurfaceSync", () => {
  it("dispatches casts to the stage and publishes the stage spotlight back, without echoing", async () => {
    const z = fakeZ0live();
    const win = new EventTarget();
    const commands: unknown[] = [];
    win.addEventListener("ripple:voice-command", (e) => commands.push((e as CustomEvent).detail));
    const handle = startSurfaceSync({ origin: "https://z0.test", token: "device-token-1", win: win as never, fetcher: z.fetcher, debounceMs: 0 });
    await tick();
    expect(z.streams[0]).toMatchObject({ url: "https://z0.test/v1/surface/stream?surface=ripple", auth: "Bearer device-token-1", lastId: null });
    z.push(`id: 4\nevent: focus\ndata: ${JSON.stringify({ version: 4, surface: "ripple", focus: null })}\n\n: z0live surface connected\n\n`);
    await handle.ready;
    // a plain focus on ripple (the Desk's own echo) does not move the stage
    z.push(castFrame({ id: 5, kind: "focus", target: "ripple", state: { surface: "ripple", thread_id: "mine" } }));
    z.push(castFrame({ id: 6, kind: "cast", target: "ripple", from: "elements", state: { surface: "ripple", pr_url: PR, title: "Desk v2" } }));
    await tick();
    expect(commands).toEqual([{ verb: "focus_card", target: "pr:kvnloo/ripple#26", source: "z0live" }]);
    // the stage republishes the cast spotlight: that echo is not news
    win.dispatchEvent(new CustomEvent("ripple:stage-focus", { detail: { id: "pr:kvnloo/ripple#26", kind: "pr", title: "Desk v2", tier: 1 } }));
    await new Promise((r) => setTimeout(r, 5));
    expect(z.posts).toEqual([]);
    // Kevin looks at something else on the Desk: published to z0live with the bearer
    win.dispatchEvent(new CustomEvent("ripple:stage-focus", { detail: { id: "card:t_84bef4eb", kind: "card", title: "Cast" } }));
    await new Promise((r) => setTimeout(r, 5));
    expect(z.posts).toEqual([{ url: "https://z0.test/v1/surface/focus", auth: "Bearer device-token-1",
      body: { surface: "ripple", thread_id: "t_84bef4eb", title: "Cast" } }]);
    handle.stop();
    expect(z.streams[0]!.signal?.aborted).toBe(true);
    win.dispatchEvent(new CustomEvent("ripple:stage-focus", { detail: { id: "card:t_00000000", kind: "card" } }));
    await new Promise((r) => setTimeout(r, 5));
    expect(z.posts).toHaveLength(1);
  });

  it("stops for good on 401", async () => {
    let calls = 0;
    const handle = startSurfaceSync({ origin: "https://z0.test", token: "bad-token-1", win: new EventTarget() as never,
      fetcher: async () => { calls++; return new Response("{}", { status: 401 }); } });
    await new Promise((r) => setTimeout(r, 20));
    expect(calls).toBe(1);
    handle.stop();
  });
});

/**
 * Live integration against a real z0live broker (Z0LIVE_E2E_ORIGIN) with two paired device tokens.
 * With Z0LIVE_E2E_WAIT=1 the cast comes from elsewhere (the Elements client's own e2e); latency is then measured
 * from z0live's `updated_at` stamp to the stage dispatch (same host clock). Otherwise this test casts itself.
 */
const E2E = process.env.Z0LIVE_E2E_ORIGIN;
describe.skipIf(!E2E)("live z0live round trip (Elements -> z0live -> Ripple)", () => {
  it("a cast from the phone reaches the Desk stage in < 150 ms, and the Desk spotlight grounds z0live", async () => {
    const origin = E2E!;
    const desk = process.env.Z0LIVE_E2E_DESK_TOKEN!;
    const phone = process.env.Z0LIVE_E2E_PHONE_TOKEN!;
    const external = process.env.Z0LIVE_E2E_WAIT === "1";
    const win = new EventTarget();
    let resolveCast: (v: { target: string; at: number; wall: number; event: SurfaceEvent }) => void = () => {};
    const landed = new Promise<{ target: string; at: number; wall: number; event: SurfaceEvent }>((r) => { resolveCast = r; });
    const handle = startSurfaceSync({ origin, token: desk, win: win as never, debounceMs: 0,
      onCast: (target, event) => {
        const at = performance.now();
        resolveCast({ target, at, wall: performance.timeOrigin + at, event });
      } });
    await handle.ready;
    const post = (path: string, body: unknown) => fetch(origin + path, { method: "POST",
      headers: { authorization: `Bearer ${phone}`, "content-type": "application/json" }, body: JSON.stringify(body) });
    let sent = 0;
    if (external) {
      console.log("[surface-e2e] ripple subscribed; waiting for the Elements cast");
    } else {
      // Elements publishes what the phone shows, then one tap casts it
      expect((await post("/v1/surface/focus", { surface: "elements", pr_url: PR, thread_id: "t-live" })).status).toBe(200);
      sent = performance.now();
      expect((await post("/v1/surface/cast", { target: "ripple", from: "elements" })).status).toBe(200);
    }
    const { target, at, wall, event } = await landed;
    expect(target).toBe("pr:kvnloo/ripple#26");
    expect(event.from).toBe("elements");
    const ms = external ? wall - event.state.updated_at! * 1000 : at - sent;
    console.log(`[surface-e2e] cast Elements -> z0live -> Ripple stage: ${ms.toFixed(1)} ms (${external ? "z0live stamp -> stage" : "POST -> stage"}) landed_wall_ms=${wall.toFixed(3)}`);
    expect(ms).toBeLessThan(150);
    // the Desk spotlights a card; z0live's current focus follows
    win.dispatchEvent(new CustomEvent("ripple:stage-focus", { detail: { id: "card:t_84bef4eb", kind: "card", title: "Cast" } }));
    let current: { surface?: string; thread_id?: string } | null = null;
    for (let i = 0; i < 50 && current?.thread_id !== "t_84bef4eb"; i++) {
      await new Promise((r) => setTimeout(r, 20));
      const r = await fetch(`${origin}/v1/surface/focus`, { headers: { authorization: `Bearer ${phone}` } });
      current = (await r.json()).current;
    }
    expect(current).toMatchObject({ surface: "ripple", thread_id: "t_84bef4eb" });
    handle.stop();
  });
});
