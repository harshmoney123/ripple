import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { restore, serialize } from "@kvnloo/canvas-wm";
import { SEEDS, taku } from "../src/desk/seeds";
import {
  RIPPLE_TAKU_BRAND,
  RIPPLE_TAKU_FAVICON_DATA_URI,
  RippleTakuAppIcon,
  RippleTakuLockup,
} from "../src/desk/takuBrand";
import {
  describeOrbitalsAt,
  describePhoneOrbitalsAt,
  registerJarvisWebGLOrb,
  TAKU_ORBITALS_LANES,
  TAKU_ORBITALS_MOMENTS,
  TAKU_ORBITALS_THEME,
  TAKU_PHONE_MODEL_COUNT,
  TAKU_PHONE_ORBITALS_LANES,
  TAKU_PHONE_ORBITALS_MOMENTS,
  takuOrbitalsScenario,
  takuPhoneOrbitalsScenario,
  takuThemeForOrb,
} from "../src/desk/takuOrbitals";
import {
  computeBezierArc,
  findInfinityIsland,
  INFINITY_ISLANDS,
  PERIPHERAL_ISLANDS,
} from "../src/desk/takuPhoneInfinity";
import {
  buildVoiceArtifactPayload,
  computePoseLayout,
  CONNECTED_SURFACES,
  dispatchArtifactToTv,
  normalizeDeg,
  resolveFlickTarget,
  resolveTvBase,
} from "../src/desk/takuSpatialSurface";
import {
  fetchMirrorSlot,
  MIRROR_SLOTS,
  mirrorStatusUrl,
  mirrorStreamUrl,
  resolveMirrorBase,
  validateMirrorStatus,
} from "../src/desk/takuMirror";
import { ELEMENT_FAMILIES, renderElementsTable } from "../src/desk/vendor/orbitals/elements.js";
import { renderLanesPanel } from "../src/desk/vendor/orbitals/orbitals.js";

describe("Ripple × Taku seed board", () => {
  it("registers taku in SEEDS with 5 workspaces, 12 windows, and round-trips cleanly", () => {
    expect(SEEDS.taku).toBeTypeOf("function");
    const board = taku();
    expect(board.id).toBe("taku");
    expect(board.workspaces.map((w) => w.name)).toEqual([
      "Feed & Orbitals",
      "Virtual Monitors",
      "Elements Brain & AODL",
      "S-Pen & Voice",
      "Tailnet Mesh",
    ]);
    expect(board.workspaces.map((w) => w.layout)).toEqual([
      "master-stack",
      "grid",
      "master-stack",
      "master-stack",
      "grid",
    ]);

    const views = Object.values(board.windows).map((w) => w.props?.takuView);
    expect(views).toEqual([
      "feed",
      "orbitals",
      "mirror",
      "mirror",
      "mirror",
      "mirror",
      "mirror",
      "mirror",
      "elements",
      "aodl",
      "ink",
      "tailnet",
    ]);

    const rt = restore(serialize(board));
    expect(rt.id).toBe("taku");
    expect(rt.workspaces.length).toBe(5);
    expect(Object.keys(rt.windows).length).toBe(12);
  });
});

describe("takuMirror z0live-bridge contract & Display-0 guard", () => {
  it("defines 6 virtual monitor slots strictly on displayId > 0", () => {
    expect(MIRROR_SLOTS).toHaveLength(6);
    for (const slot of MIRROR_SLOTS) {
      expect(slot.displayId).toBeGreaterThan(0);
    }
    expect(mirrorStatusUrl("http://127.0.0.1:8797/", "display-2")).toBe(
      "http://127.0.0.1:8797/v1/mirror/display-2/status",
    );
    expect(mirrorStreamUrl("http://127.0.0.1:8797/", "display-2")).toBe(
      "http://127.0.0.1:8797/v1/mirror/display-2/stream",
    );
  });

  it("refuses any slot reporting displayId === 0 fail-closed with DISPLAY_0_GUARDED", () => {
    const r1 = validateMirrorStatus({ ok: true, result: { displayId: 0, width: 1080, height: 2400 } });
    expect(r1.ok).toBe(false);
    if (!r1.ok) expect(r1.code).toBe("DISPLAY_0_GUARDED");

    const r2 = validateMirrorStatus({ displayId: 0 });
    expect(r2.ok).toBe(false);
    if (!r2.ok) expect(r2.code).toBe("DISPLAY_0_GUARDED");

    const r3 = validateMirrorStatus({ ok: false, error: { code: "DISPLAY_0_REFUSED", message: "Refused" } });
    expect(r3.ok).toBe(false);
    if (!r3.ok) expect(r3.code).toBe("DISPLAY_0_GUARDED");
  });

  it("refuses missing or invalid displayId with DISPLAY_UNKNOWN and accepts displayId > 0", () => {
    const missing = validateMirrorStatus({ ok: true, result: {} });
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.code).toBe("DISPLAY_UNKNOWN");

    const valid = validateMirrorStatus({ ok: true, result: { displayId: 2, width: 1080, height: 2400, fps: 4 } });
    expect(valid).toEqual({ ok: true, displayId: 2, width: 1080, height: 2400, fps: 4 });
  });

  it("fetchMirrorSlot refuses Display 0 without exposing streamUrl, and streams valid background display", async () => {
    const refuseFetch = (async () =>
      new Response(JSON.stringify({ ok: true, result: { displayId: 0 } }), {
        status: 200,
        headers: { "content-type": "application/json" },
      })) as unknown as typeof fetch;

    const refused = await fetchMirrorSlot("http://127.0.0.1:8797", "display-2", refuseFetch);
    expect(refused.mode).toBe("refused");
    expect(refused.errorCode).toBe("DISPLAY_0_GUARDED");
    expect(refused.streamUrl).toBeNull();

    const okFetch = (async () =>
      new Response(JSON.stringify({ ok: true, result: { displayId: 3, width: 1080, height: 2400 } }), {
        status: 200,
        headers: { "content-type": "application/json" },
      })) as unknown as typeof fetch;

    const live = await fetchMirrorSlot("http://127.0.0.1:8797", "display-3", okFetch);
    expect(live.mode).toBe("live");
    expect(live.displayId).toBe(3);
    expect(live.errorCode).toBeNull();
    expect(live.streamUrl).toBe("http://127.0.0.1:8797/v1/mirror/display-3/stream");

    const offline = await fetchMirrorSlot(null, "display-2");
    expect(offline.mode).toBe("offline");
    expect(offline.errorCode).toBe("MIRROR_UNAVAILABLE");
  });

  it("resolveMirrorBase accepts http/https and rejects unsafe protocols", () => {
    expect(resolveMirrorBase("?mode=desk&board=taku&mirrorBase=http://127.0.0.1:8797/")).toBe("http://127.0.0.1:8797");
    expect(resolveMirrorBase("?mirrorBase=javascript:alert(1)")).toBeNull();
    expect(resolveMirrorBase("?board=taku")).toBeNull();
  });
});

describe("TAKU_ORBITALS_THEME & real @kvnloo/orbitals scenario", () => {
  it("defines authentic Taku Pearl theme tokens and distinct provider hues", () => {
    expect(TAKU_ORBITALS_THEME.name).toBe("taku");
    expect(TAKU_ORBITALS_THEME.bg).toBe("#f4f6f9");
    expect(TAKU_ORBITALS_THEME.panel).toBe("#ffffff");
    expect(TAKU_ORBITALS_THEME.fg).toBe("#1b1b1b");
    expect(TAKU_ORBITALS_THEME.accent).toBe("#ff713e");
    expect(TAKU_ORBITALS_THEME.info).toBe("#005fb9");
    expect(TAKU_ORBITALS_THEME.orbNear).toBe("#1b1b1b");
    expect(TAKU_ORBITALS_THEME.orbFar).toBe("#dce3ec");

    const providerHues = [
      TAKU_ORBITALS_THEME.providers.local,
      TAKU_ORBITALS_THEME.providers.anthropic,
      TAKU_ORBITALS_THEME.providers.openai,
      TAKU_ORBITALS_THEME.providers.google,
      TAKU_ORBITALS_THEME.providers.hermes,
      TAKU_ORBITALS_THEME.providers.multi,
    ];
    expect(new Set(providerHues).size).toBe(providerHues.length);

    expect(takuThemeForOrb("thinking-orbs").orbBackdrop).toBeNull();
    expect(takuThemeForOrb("ice-orb").orbBackdrop?.a).toBeGreaterThan(0.5);
    expect(takuThemeForOrb("jarvis-orb").orbBackdrop?.a).toBeGreaterThan(0.3);
  });

  it("populates all 5 concentric role rings with 7 BYO models + Council + UIAutomator2", () => {
    expect(TAKU_ORBITALS_LANES).toHaveLength(9);
    const roles = new Set(TAKU_ORBITALS_LANES.map((l) => l.role));
    expect([...roles].sort()).toEqual(["agent", "council", "fast", "large", "small"]);
  });

  it("produces deterministic scenario state across all 6 narrative beats (0..40s)", () => {
    // Beat 1: Listening (0-4s)
    const sListen = describeOrbitalsAt(TAKU_ORBITALS_MOMENTS.listen);
    expect(sListen.callState).toBe("listening");
    expect(sListen.activeLaneIds).toEqual([]);

    // Beat 2: Fan-out (4-10s) — 7 BYO model lanes peel off
    const sPeel = describeOrbitalsAt(TAKU_ORBITALS_MOMENTS.peel);
    expect(sPeel.activeLaneIds).toHaveLength(7);
    expect(sPeel.activeLaneIds).toContain("fast-npu");
    expect(sPeel.activeLaneIds).toContain("fast-jev");
    expect(sPeel.activeLaneIds).toContain("large-opus");

    // Beat 3: Context Board v2 conclusions (10-18s)
    const sConc = describeOrbitalsAt(TAKU_ORBITALS_MOMENTS.conclusions);
    const flight = sConc.cards.find((c) => c.id === "flight");
    const pr89 = sConc.cards.find((c) => c.id === "pr89");
    expect(flight?.kind).toBe("conclusion");
    expect(flight?.verified).toBe(true);
    expect(flight?.backers).toBe(3);
    expect(pr89?.kind).toBe("conclusion");
    expect(pr89?.verified).toBe(true);
    expect(pr89?.backers).toBe(3);

    // Beat 4: Socratic Council & CHANGED card (18-26s)
    const sDebate = describeOrbitalsAt(22.2);
    expect(sDebate.councilStatus).toBe("debating");
    expect(sDebate.activeLaneIds).toContain("council-socratic");

    const sChanged = describeOrbitalsAt(TAKU_ORBITALS_MOMENTS.council);
    const bridge = sChanged.cards.find((c) => c.id === "bridge");
    expect(bridge?.kind).toBe("changed");
    expect(bridge?.verified).toBe(true);
    expect(bridge?.text).toContain("DISPLAY_0_GUARDED");

    // Beat 5: NEEDS YOU decision pinned at top + UIAutomator2 active (26-34s)
    const sNeeds = describeOrbitalsAt(TAKU_ORBITALS_MOMENTS.needsYou);
    expect(sNeeds.cards[0]?.id).toBe("pad-fix");
    expect(sNeeds.cards[0]?.kind).toBe("needs");
    expect(sNeeds.activeLaneIds).toContain("agent-uia2");

    // Beat 6: Verified receipt & clean resolution (34-40s)
    const sDone = describeOrbitalsAt(TAKU_ORBITALS_MOMENTS.resolved);
    const receipt = sDone.cards.find((c) => c.id === "receipt");
    expect(receipt?.kind).toBe("conclusion");
    expect(receipt?.verified).toBe(true);
    expect(receipt?.text).toContain("Display 0 untouched");

    // Frame-exact determinism check on real HTML renderer
    const htmlA = renderLanesPanel(takuOrbitalsScenario.viewAt(24.4), 24.4, {
      theme: TAKU_ORBITALS_THEME,
      board: "v2",
      orb: "thinking-orbs",
    });
    const htmlB = renderLanesPanel(takuOrbitalsScenario.viewAt(24.4), 24.4, {
      theme: TAKU_ORBITALS_THEME,
      board: "v2",
      orb: "thinking-orbs",
    });
    expect(htmlA).toBe(htmlB);
    expect(htmlA).toContain("DISPLAY_0_GUARDED");
  });

  it("renders the real @kvnloo/orbitals/elements 15-topology + C(RAID) AODL periodic table", () => {
    const allIds = ELEMENT_FAMILIES.flatMap((f) => f.ids);
    expect(allIds.length).toBeGreaterThanOrEqual(15);
    const html = renderElementsTable(allIds, 3.2, { theme: TAKU_ORBITALS_THEME });
    expect(html).toContain('data-element="council"');
    expect(html).toContain('data-element="blackboard"');
    expect(html).toContain('data-element="craid"');
    expect(html).toContain('data-lk-theme="taku"');
  });
});

describe("TakuPhoneInfinity V5 contextual checks & pose-aware spatial geometry", () => {
  it("uses 5 plain-English contextual helpers + Panel with zero unrelated flight cards", () => {
    const modelLanes = TAKU_PHONE_ORBITALS_LANES.filter((l) => l.role !== "council");
    const councilLanes = TAKU_PHONE_ORBITALS_LANES.filter((l) => l.role === "council");
    expect(TAKU_PHONE_MODEL_COUNT).toBe(5);
    expect(modelLanes).toHaveLength(5);
    expect(modelLanes.map((l) => l.label)).toEqual([
      "Quick check",
      "Layout check",
      "Lock check",
      "Deep check",
      "Second opinion",
    ]);
    expect(councilLanes).toHaveLength(1);
    expect(councilLanes[0]?.label).toBe("Cross-check");

    // During fan-out, strictly 5 plain-English helpers orbit with zero unrelated cards
    const sFive = describePhoneOrbitalsAt(TAKU_PHONE_ORBITALS_MOMENTS.fiveModels);
    expect(sFive.activeModelCount).toBe(5);
    expect(sFive.hasCouncil).toBe(false);
    expect(sFive.cards.some((c) => /flight|ua 1842/i.test(c.text ?? ""))).toBe(false);

    // At changed beat, Panel has joined alongside the 5 helpers, Second opinion is flagged as dissent, and offscreen card is CHANGED
    const sChanged = describePhoneOrbitalsAt(TAKU_PHONE_ORBITALS_MOMENTS.changed);
    expect(sChanged.activeModelCount).toBe(5);
    expect(sChanged.hasCouncil).toBe(true);
    expect(sChanged.dissentLaneId).toBe("large-second");
    expect(sChanged.hasChangedCard).toBe(true);
    const offscreen = sChanged.cards.find((c) => c.id === "offscreen");
    expect(offscreen?.kind).toBe("changed");
    expect(offscreen?.text).toBe("Added 24 px fallback floor · 0 px flash");

    const viewEarly = takuPhoneOrbitalsScenario.viewAt(10.0);
    expect(viewEarly.call.said).toBe(
      "Checking both now — your main screen stays untouched while we test off-screen.",
    );
    const viewCouncil = takuPhoneOrbitalsScenario.viewAt(20.0);
    expect(viewCouncil.call.said).toBe(
      "Hold on — second opinion caught an eight-pixel flash on cold launch.",
    );

    const viewChanged = takuPhoneOrbitalsScenario.viewAt(TAKU_PHONE_ORBITALS_MOMENTS.changed);
    expect(viewChanged.call.heard).toBe(
      "Check if fixing the padding breaks our screen lock, and test it off-screen.",
    );
    expect(viewChanged.call.said).toBe(
      "Second opinion caught an 8px cold-launch flash. Added a 24px fallback floor — off-screen test is clean.",
    );

    // At needsYou beat, decision is pinned on top and capped at 3 cards
    const sNeeds = describePhoneOrbitalsAt(TAKU_PHONE_ORBITALS_MOMENTS.needsYou);
    expect(sNeeds.cards.length).toBeLessThanOrEqual(3);
    expect(sNeeds.cards[0]?.id).toBe("pad-fix");
    expect(sNeeds.cards[0]?.kind).toBe("needs");

    // Registering Jarvis orb gracefully falls back to vector in headless Node (WebGL in browser)
    const renderer = registerJarvisWebGLOrb();
    expect(["webgl", "vector"]).toContain(renderer);

    const html = renderLanesPanel(
      takuPhoneOrbitalsScenario.viewAt(TAKU_PHONE_ORBITALS_MOMENTS.changed),
      TAKU_PHONE_ORBITALS_MOMENTS.changed,
      { theme: "jarvis", orb: "jarvis-orb", layout: "phone", board: "v2" },
    );
    expect(html).toContain('data-lk-theme="jarvis"');
    expect(html).toContain("Added 24 px fallback floor");
    expect(html).not.toContain("UA 1842");
  });

  it("places all 6 pose-aware surfaces (including sharp 440x560 85\" TV) cleanly with zero peripheral dummy boxes", () => {
    expect(INFINITY_ISLANDS.map((i) => [i.id, i.x, i.y, i.w, i.h])).toEqual([
      ["home", 0, 0, 390, 844],
      ["tv", 0, -790, 440, 560],
      ["orbitals", 528, -112, 390, 844],
      ["screens", 528, 754, 580, 560],
      ["elements", -566, 725, 520, 540],
      ["tablet", -636, -135, 440, 480],
    ]);
    expect(PERIPHERAL_ISLANDS).toHaveLength(0);
    expect(findInfinityIsland("tv")).toMatchObject({ id: "tv", x: 0, y: -790, defaultZoom: 0.85 });
    expect(findInfinityIsland("orbitals")?.x).toBe(528);
    expect(findInfinityIsland("tailnet")?.id).toBe("tablet");
    expect(findInfinityIsland("nonexistent")).toBeNull();

    // Verify pairwise non-overlap across every surface at headingDeg = 0
    const boxes = INFINITY_ISLANDS.map((i) => ({
      id: i.id,
      l: i.x - i.w / 2,
      r: i.x + i.w / 2,
      t: i.y - i.h / 2,
      b: i.y + i.h / 2,
    }));
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i]!;
        const b = boxes[j]!;
        const overlapX = a.l < b.r && a.r > b.l;
        const overlapY = a.t < b.b && a.b > b.t;
        expect(overlapX && overlapY, `${a.id} overlaps ${b.id}`).toBe(false);
      }
    }

    // Verify Bezier auto-nav trajectory endpoints
    const arc = computeBezierArc(findInfinityIsland("home")!, findInfinityIsland("tv")!);
    expect(arc.pointAt(0)).toEqual({ x: 0, y: 0 });
    expect(arc.pointAt(1)).toEqual({ x: 0, y: -790 });
    expect(arc.pathD.startsWith("M 0.0 0.0 Q ")).toBe(true);
  });

  it("computes pose-aware room surface topology, flick sector resolution, and z0live-tv handoff cleanly", async () => {
    expect(CONNECTED_SURFACES.map((s) => s.id)).toEqual(["tv", "orbitals", "screens", "elements", "tablet"]);
    expect(normalizeDeg(360)).toBe(0);
    expect(normalizeDeg(-270)).toBe(90);

    // Default heading = 0°: 85" Living Room TV directly at 12 o'clock UP (0, -790)
    const north = computePoseLayout({ headingDeg: 0 });
    expect(north.facingSurfaceId).toBe("tv");
    expect(north.facingLabel).toBe('Facing 85" TV · 0° · 2.4 m');
    expect(north.positions.tv).toMatchObject({ x: 0, y: -790, relDeg: 0, facing: true });
    expect(north.positions.tablet).toMatchObject({ relDeg: -78, facing: false });
    expect(north.positions.orbitals).toMatchObject({ relDeg: 78, facing: false });

    // Rotating West (-78°) swings Desk Tablet directly to 12 o'clock UP above the phone
    const west = computePoseLayout({ headingDeg: -78 });
    expect(west.facingSurfaceId).toBe("tablet");
    expect(west.facingLabel).toBe("Facing Desk Tab · 0° · 0.7 m");
    expect(west.positions.tablet).toMatchObject({ x: 0, y: -650, relDeg: 0, facing: true });
    expect(west.positions.tv.relDeg).toBe(78);

    // Rotating East (+78°) swings Ephemeral Canvas directly to 12 o'clock UP
    const east = computePoseLayout({ headingDeg: 78 });
    expect(east.facingSurfaceId).toBe("orbitals");
    expect(east.positions.orbitals).toMatchObject({ x: 0, y: -540, relDeg: 0, facing: true });

    // Free space heading outside ±38° facing cone of any surface
    const free = computePoseLayout({ headingDeg: 39 });
    expect(free.facingSurfaceId).toBeNull();
    expect(free.facingLabel).toContain("Free Space");

    // Flick target resolution relative to user heading
    expect(resolveFlickTarget(0, -120, { headingDeg: 0 })).toBe("tv");
    expect(resolveFlickTarget(-100, -20, { headingDeg: 0 })).toBe("tablet");
    expect(resolveFlickTarget(100, -20, { headingDeg: 0 })).toBe("orbitals");
    expect(resolveFlickTarget(60, 85, { headingDeg: 0 })).toBe("screens");
    expect(resolveFlickTarget(-65, 85, { headingDeg: 0 })).toBe("elements");
    expect(resolveFlickTarget(0, 0, { headingDeg: 0 })).toBeNull();

    // When facing Lenovo Tab (-78°), flicking straight UP targets tablet, flicking RIGHT targets TV!
    expect(resolveFlickTarget(0, -120, { headingDeg: -78 })).toBe("tablet");
    expect(resolveFlickTarget(100, -20, { headingDeg: -78 })).toBe("tv");

    // Real z0live-tv :8793 handoff client
    expect(resolveTvBase("?mode=desk&board=taku&tvBase=http://127.0.0.1:8793/")).toBe("http://127.0.0.1:8793");
    expect(resolveTvBase("?tvBase=javascript:alert(1)")).toBeNull();
    expect(resolveTvBase("?board=taku")).toBeNull();

    const payload = buildVoiceArtifactPayload({
      title: "PR #89 · Display-0 Bridge Guard",
      summary: "Safe-Area Inset +24px",
      repo: "kvnloo/ripple",
      prNumber: 89,
      inkSvg: '<svg viewBox="0 0 320 220"><path d="M0 0" fill="#FF5A1F"/></svg>',
      annotations: [{ id: "a1", label: "Fix 24px bottom inset · keep Display 0 clear", x: 0.5, y: 0.82 }],
      transcript: "Circle that inset, ask 5 models if the bridge is safe, and fix it in the background.",
      targetSurface: "tv",
      userPose: { headingDeg: 0, pitchDeg: 0 },
      timestamp: "2026-12-07T15:45:00.000Z",
    });
    expect(payload).toMatchObject({
      kind: "ripple.artifact/v1",
      prNumber: 89,
      repo: "kvnloo/ripple",
      targetSurface: "tv",
      userPose: { headingDeg: 0, pitchDeg: 0 },
      timestamp: "2026-12-07T15:45:00.000Z",
    });

    // Standalone local-canvas dispatch never throws
    const offline = await dispatchArtifactToTv(null, payload);
    expect(offline.mode).toBe("local-canvas");
    expect(offline.ok).toBe(true);
    expect(offline.latencyMs).toBeGreaterThan(0);

    // Live dispatch POSTs to <tvBase>/api/voice-artifact
    let postedUrl = "";
    let postedBody = "";
    const okFetcher = (async (url: string | URL | Request, init?: RequestInit) => {
      postedUrl = String(url);
      postedBody = String(init?.body ?? "");
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as unknown as typeof fetch;
    const live = await dispatchArtifactToTv("http://127.0.0.1:8793/", payload, okFetcher);
    expect(live.mode).toBe("live");
    expect(live.ok).toBe(true);
    expect(live.endpoint).toBe("http://127.0.0.1:8793/api/voice-artifact");
    expect(postedUrl).toBe("http://127.0.0.1:8793/api/voice-artifact");
    expect(JSON.parse(postedBody)).toMatchObject({ kind: "ripple.artifact/v1", prNumber: 89 });

    // Network failure degrades cleanly to local-canvas without throwing
    const failFetcher = (async () => {
      throw new Error("ECONNREFUSED");
    }) as unknown as typeof fetch;
    const fallback = await dispatchArtifactToTv("http://127.0.0.1:8793", payload, failFetcher);
    expect(fallback.mode).toBe("local-canvas");
    expect(fallback.ok).toBe(false);
    expect(fallback.error).toContain("ECONNREFUSED");
  });

  it("renders authentic Ripple × Taku OS co-brand marks and favicon", () => {
    expect(RIPPLE_TAKU_BRAND.name).toBe("Ripple × Taku OS");
    expect(RIPPLE_TAKU_BRAND.takuCoral).toBe("#FF5A1F");
    expect(RIPPLE_TAKU_BRAND.takuObsidian).toBe("#16140F");
    expect(RIPPLE_TAKU_FAVICON_DATA_URI.startsWith("data:image/svg+xml,")).toBe(true);
    expect(decodeURIComponent(RIPPLE_TAKU_FAVICON_DATA_URI)).toContain("#FF5A1F");

    const lockupHtml = renderToStaticMarkup(RippleTakuLockup({ variant: "pearl", showTag: true }));
    expect(lockupHtml).toContain("Ripple");
    expect(lockupHtml).toContain("Taku OS");
    expect(lockupHtml).toContain('data-brand-mark="ripple"');
    expect(lockupHtml).toContain('data-brand-mark="taku-os"');
    expect(lockupHtml).toContain("#FF5A1F");

    const iconHtml = renderToStaticMarkup(RippleTakuAppIcon({ size: 48 }));
    expect(iconHtml).toContain('data-brand-mark="ripple-taku-icon"');
    expect(iconHtml).toContain("#FF5A1F");
  });
});
