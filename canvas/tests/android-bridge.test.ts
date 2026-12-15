import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ANDROID_SHARE_EVENT,
  ANDROID_STYLUS_EVENT,
  getAndroidBridge,
  installAndroidBridgeListeners,
  isAndroidApp,
  isTakuHost,
  shareRoomLink,
  takuCallWorkspace,
  takuPublishFeedCard,
  type AndroidBridge,
  type StylusSample,
} from "../src/androidBridge";

type W = EventTarget & Record<string, unknown>;
const g = globalThis as unknown as { window?: W };

const bridge = (over: Partial<AndroidBridge> = {}): AndroidBridge => ({
  isTakuAvailable: () => JSON.stringify({ available: true, homeFeed: true, openAccess: true }),
  callFeed: vi.fn(() => JSON.stringify({ ok: true, result: { published: true } })),
  callWorkspace: vi.fn(() => JSON.stringify({ ok: true, result: [1] })),
  shareRoomLink: vi.fn(() => JSON.stringify({ ok: true, result: { url: "https://r/#s" } })),
  ...over,
});

const sample: StylusSample = { kind: "down", x: 1, y: 2, pressure: 0.5, tiltX: 0, tiltY: 0, buttonPrimary: false, pointerId: 1, timestampMs: 1 };

beforeEach(() => { g.window = new EventTarget() as W; });
afterEach(() => { delete g.window; });

describe("browser fallback", () => {
  it("is inert without the bridge", () => {
    expect(getAndroidBridge()).toBeNull();
    expect(isAndroidApp()).toBe(false);
    expect(isTakuHost()).toBe(false);
    expect(takuCallWorkspace("workspaces/list")).toEqual({ ok: false, error: "not_android" });
    expect(shareRoomLink("https://x")).toBe(false);
    const off = installAndroidBridgeListeners();
    expect(g.window!.__rippleStylus).toBeUndefined();
    expect(() => off()).not.toThrow();
  });

  it("is inert with no window at all", () => {
    delete g.window;
    expect(isAndroidApp()).toBe(false);
    expect(() => installAndroidBridgeListeners()()).not.toThrow();
  });
});

describe("bridge calls", () => {
  it("detects the app and taku (JSON string and boolean)", () => {
    g.window!.__rippleAndroid = bridge();
    expect(isAndroidApp()).toBe(true);
    expect(isTakuHost()).toBe(true);
    g.window!.__rippleAndroid = bridge({ isTakuAvailable: () => JSON.stringify({ available: false, homeFeed: false, openAccess: false }) });
    expect(isTakuHost()).toBe(false);
    g.window!.__rippleAndroid = bridge({ isTakuAvailable: () => false });
    expect(isTakuHost()).toBe(false);
    g.window!.__rippleAndroid = bridge({ isTakuAvailable: () => "not json" });
    expect(isTakuHost()).toBe(false);
    g.window!.__rippleAndroid = bridge({ isTakuAvailable: () => { throw new Error("x"); } });
    expect(isTakuHost()).toBe(false);
  });

  it("publishes ripple.* cards and parses the result", () => {
    const b = bridge();
    g.window!.__rippleAndroid = b;
    expect(takuPublishFeedCard({ id: "ripple.room.1", title: "t" })).toEqual({ ok: true, result: { published: true } });
    expect(b.callFeed).toHaveBeenCalledWith("feed/publish", JSON.stringify({ id: "ripple.room.1", title: "t" }));
  });

  it("rejects non-ripple ids before crossing the bridge", () => {
    const b = bridge();
    g.window!.__rippleAndroid = b;
    expect(takuPublishFeedCard({ id: "weather.today" })).toEqual({ ok: false, error: "ripple_id_prefix_required" });
    expect(takuPublishFeedCard({ id: "ripple." })).toEqual({ ok: false, error: "ripple_id_prefix_required" });
    expect(b.callFeed).not.toHaveBeenCalled();
  });

  it("surfaces native errors, garbage and exceptions", () => {
    g.window!.__rippleAndroid = bridge({ callWorkspace: () => JSON.stringify({ ok: false, error: "display_0_forbidden" }) });
    expect(takuCallWorkspace("workspaces/input", { displayId: 0 })).toEqual({ ok: false, error: "display_0_forbidden" });
    g.window!.__rippleAndroid = bridge({ callWorkspace: () => "not json" });
    expect(takuCallWorkspace("workspaces/list")).toEqual({ ok: false, error: "bad_response" });
    g.window!.__rippleAndroid = bridge({ callWorkspace: () => { throw new Error("boom"); } });
    expect(takuCallWorkspace("workspaces/list")).toEqual({ ok: false, error: "bridge_error" });
  });

  it("shares a room link and respects native rejection", () => {
    const b = bridge();
    g.window!.__rippleAndroid = b;
    expect(shareRoomLink("https://r/#s", "Room")).toBe(true);
    expect(b.shareRoomLink).toHaveBeenCalledWith("https://r/#s", "Room");
    g.window!.__rippleAndroid = bridge({ shareRoomLink: () => JSON.stringify({ ok: false, error: "invalid_url" }) });
    expect(shareRoomLink("javascript:alert(1)")).toBe(false);
  });
});

describe("native events", () => {
  it("turns stylus pushes into DOM events", () => {
    g.window!.__rippleAndroid = bridge();
    installAndroidBridgeListeners();
    const seen: unknown[] = [];
    g.window!.addEventListener(ANDROID_STYLUS_EVENT, (e) => seen.push((e as CustomEvent).detail));
    (g.window!.__rippleStylus as (s: unknown) => void)(sample);
    (g.window!.__rippleStylus as (s: unknown) => void)({ bad: 1 });
    expect(seen).toEqual([sample]);
  });

  it("drains shares queued before install and handles later ones", () => {
    g.window!.__rippleAndroid = bridge();
    g.window!.__rippleShareQueue = [{ text: "early", url: null }];
    const seen: string[] = [];
    g.window!.addEventListener(ANDROID_SHARE_EVENT, (e) => seen.push((e as CustomEvent).detail.text));
    installAndroidBridgeListeners();
    (g.window!.__rippleIncomingShare as (s: unknown) => void)({ text: "late" });
    (g.window!.__rippleIncomingShare as (s: unknown) => void)({ nope: 1 });
    expect(seen).toEqual(["early", "late"]);
    expect(g.window!.__rippleShareQueue).toEqual([]);
  });

  it("cleanup removes only its own handlers", () => {
    g.window!.__rippleAndroid = bridge();
    const off = installAndroidBridgeListeners();
    off();
    expect(g.window!.__rippleStylus).toBeUndefined();
    expect(g.window!.__rippleIncomingShare).toBeUndefined();
  });
});
