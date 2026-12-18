import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  activeWorkspace, bind, keymap, LAYOUTS, onScreen, reduce, resolve, screenToWorld, TITLEBAR, worldToScreen, zoomAt,
  type Board, type Camera, type Command, type Placement, type Win,
} from "@kvnloo/canvas-wm";
import { withT } from "@ripple/web/auth";
import { loadPyramid, paint, TileCache } from "./tiles";
import type { Pyramid } from "./pyramid";
import { restoredIds, type Store } from "./store";
import { WindowBody } from "./windows";
import { DemoBus, useDemo } from "./demo";
import { DemoDock, WinTelemetry } from "./ui/dock";
import { boardHref, HqProvider } from "./hq";
import { useVoiceBridge } from "./voiceBridge";
import { VoiceRibbon } from "./VoiceRibbon";
import { takuOrbitalsBus, type OrbFamily } from "./takuOrbitals";
import { takuInkBus, TakuProvider } from "./takuViews";
import { TakuWidget } from "./takuWidget";
import { Button, IconButton, Kbd, Menu, Segmented, Sheet, StatusPill } from "./ui/kit";
import { useRoom } from "./multiplayer";
import { InviteSheet, PresenceBar, RemoteCursors, RoomStrip, useFollow } from "./RoomUI";
import { HAND_POINTER_ID } from "./cameraTracking/events";
import type { DeskActions } from "./cameraTracking/domHost";
import "./desk.css";

const Rift = lazy(() => import("./cameraTracking/Rift"));
/** Webcam hand tracking (experimental): its code, and MediaPipe, load only once "Cam 3D" is switched on. */
const CameraOverlay = lazy(() => import("./cameraTracking/CameraOverlay"));

/** A camera move longer than this many ms is a tween; panning and wheel zoom set the camera directly. */
const TWEEN_MS = 800;
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2); // cubic in-out: the desk is driving
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const isView = (c: Command) => c.t === "view" || c.t === "camera";

export type Theme = "a" | "b" | "c" | "taku";
export const THEMES: { id: Theme; name: string; note: string }[] = [
  { id: "a", name: "Night Atlas", note: "warm black, gold light" },
  { id: "b", name: "Paper Studio", note: "cream paper, ink blue" },
  { id: "c", name: "Console", note: "graphite, mint signal" },
  { id: "taku", name: "Taku Pearl", note: "pearl glass, warm coral" },
];
const isTheme = (v: string | null): v is Theme => v === "a" || v === "b" || v === "c" || v === "taku";
export const pickTheme = (boardId = ""): Theme => {
  const q = new URLSearchParams(location.search).get("theme");
  if (isTheme(q)) return q;
  if (boardId === "taku") return "taku";
  try { const s = localStorage.getItem("ripple.desk.theme"); if (isTheme(s)) return s; } catch { /* private mode */ }
  return "a";
};

export interface TakuFilmApi {
  gotoWorkspace(wsIndex1Based: number): void;
  setView(to: "workspace" | "overview" | "window"): void;
  focusWindow(id: string): void;
  setTheme(t: Theme): void;
  setWidget(open: boolean): void;
  setOrbFamily(family: OrbFamily): void;
  seekOrbitals(sec: number | null): void;
  setInkProgress(p01: number): void;
  setCamera(x: number, y: number, zoom: number): void;
  ready(): boolean;
}

export interface DeskApi {
  board(): Board;
  camera(): Camera;
  dispatch(c: Command): void;
  cache: TileCache;
  stats(): { drawn: number; missing: number; frames: number };
}

const PHONE_Q = "(max-width: 700px)";

export function Desk({ initial, store, test, film = false }: { initial: Board; store: Store; test: boolean; film?: boolean }) {
  const [board, setBoard] = useState(initial);
  const boardRef = useRef(initial);
  const cam = useRef<Camera>(initial.camera);
  const host = useRef<HTMLDivElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const topEl = useRef<HTMLElement>(null);
  const botEl = useRef<HTMLDivElement>(null);
  const vp = useRef({ w: 1440, h: 900 });
  const inset = useRef({ top: 0, bottom: 0 });
  const dirty = useRef(true);
  const tween = useRef<{ from: Camera; to: Camera; t0: number } | null>(null);
  const pyramids = useRef(new Map<string, Pyramid | "loading" | "error">());
  const cache = useMemo(() => new TileCache(), []);
  const frames = useRef({ drawn: 0, missing: 0, frames: 0 });
  const km = useMemo(() => keymap(), []);
  const saveTimer = useRef(0);
  const fitted = useRef(false);
  const [saveState, setSaveState] = useState<"saved" | "saving" | "error">("saved");
  const [help, setHelp] = useState(false);
  const [ready, setReady] = useState(0); // bumps when a pyramid descriptor arrives (the canvas repaints)
  const [theme, setTheme] = useState<Theme>(() => pickTheme(initial.id));
  const [widget, setWidget] = useState<boolean>(() => new URLSearchParams(location.search).get("widget") === "1");
  const [phone, setPhone] = useState(() => matchMedia(PHONE_Q).matches);
  const [leaving, setLeaving] = useState<Set<string>>(new Set());
  const [hint, setHint] = useState<string | null>(null);
  const [boardList, setBoardList] = useState<{ id: string; name: string }[]>([]);

  const hasHq = useMemo(() => Object.values(board.windows).some((w) => typeof w.props?.hqView === "string"), [board.windows]);
  const hasTaku = useMemo(() => Object.values(board.windows).some((w) => typeof w.props?.takuView === "string"), [board.windows]);

  useEffect(() => {
    let alive = true;
    store.list().then((xs) => {
      if (!alive) return;
      const seen = new Set(xs.map((x) => x.id));
      let merged = xs;
      if (!seen.has("hq")) merged = [{ id: "hq", name: "Kevin · Command HQ" }, ...merged];
      if (!seen.has("taku")) merged = [{ id: "taku", name: "Taku × Ripple · Orbitals" }, ...merged];
      setBoardList(merged);
    }).catch(() => {});
    return () => { alive = false; };
  }, [store, board.id]);

  const bus = useMemo(() => new DemoBus(), []);
  const placements = useMemo(() => resolve(board), [board]);
  const ws = activeWorkspace(board);
  // the windows of the active workspace that speak ripple.demo/v1: the dock drives exactly these
  const demoIds = useMemo(() => ws.order.filter((id) => board.windows[id]?.props?.demo), [ws, board.windows]);
  const { states } = useDemo(bus);
  const wsPlacements = placements.find((p) => p.ws.id === board.active)?.placements ?? [];
  const pager = wsPlacements.filter((p) => p.visible && !p.titlebarOnly).map((p) => p.id);

  useEffect(() => { try { localStorage.setItem("ripple.desk.theme", theme); } catch { /* private mode */ } }, [theme]);
  useEffect(() => {
    const m = matchMedia(PHONE_Q), on = () => setPhone(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);

  const persist = useCallback(() => {
    setSaveState("saving");
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      store.save({ ...boardRef.current, camera: cam.current }).then(() => setSaveState("saved"), () => setSaveState("error"));
    }, 400);
  }, [store]);

  /** Every view command fits into the space between the header and the dock, not under them. */
  const dispatch = useCallback((c: Command, instant = false) => {
    const cur = { ...boardRef.current, camera: cam.current };
    const i = inset.current, v = vp.current;
    const view = c.t === "view";
    let next = reduce(cur, c, { viewport: view ? { w: v.w, h: Math.max(160, v.h - i.top - i.bottom) } : v });
    if (view) next = { ...next, camera: { ...next.camera, y: next.camera.y - i.top / next.camera.zoom } };
    if (isView(c) && !reduced() && !instant) {
      tween.current = { from: cam.current, to: next.camera, t0: performance.now() };
    } else {
      tween.current = null;
      cam.current = next.camera;
    }
    const keep = tween.current ? { ...next, camera: cam.current } : next;
    boardRef.current = keep;
    setBoard(keep);
    dirty.current = true;
    persist();
  }, [persist]);
  const dispatchRef = useRef(dispatch);
  dispatchRef.current = dispatch;
  // z0live voice drives this desk and its call state rides the bottom edge (voiceBridge.ts, server/voice.ts)
  const boardListRef = useRef(boardList);
  boardListRef.current = boardList;
  const voice = useVoiceBridge({ enabled: !test, board: () => ({ ...boardRef.current, camera: cam.current }), dispatch: (c) => dispatchRef.current(c), boards: () => boardListRef.current });

  /** First paint: if the saved camera leaves the active workspace tiny (or off screen), fit it. Phones fit the focused window. */
  const autofit = useCallback(() => {
    const b = boardRef.current, c = cam.current, v = vp.current;
    const w = activeWorkspace(b);
    const f = w.frame, z = c.zoom;
    const sx = (f.x - c.x) * z, sy = (f.y - c.y) * z;
    const iw = Math.max(0, Math.min(sx + f.w * z, v.w) - Math.max(sx, 0)), ih = Math.max(0, Math.min(sy + f.h * z, v.h) - Math.max(sy, 0));
    const used = (iw * ih) / (v.w * v.h);
    const phoneNow = matchMedia(PHONE_Q).matches;
    // a restored board keeps its saved camera on desktop, unless that camera shows (almost) nothing of the workspace;
    // phones always fit the focused window so a desktop-saved camera never lands off-screen on 390px viewports
    if (restoredIds.has(b.id) && used >= 0.05 && !phoneNow) return;
    if (used < 0.35 || phoneNow) dispatchRef.current({ t: "view", to: matchMedia(PHONE_Q).matches && w.focus ? "window" : "workspace" }, true);
  }, []);

  // descriptors: tiny, so every dzi window's is loaded up front; tiles are not
  useEffect(() => {
    for (const w of Object.values(board.windows)) {
      if (w.kind !== "dzi" || !w.src || pyramids.current.has(w.src)) continue;
      const src = w.src;
      pyramids.current.set(src, "loading");
      loadPyramid(src).then(
        (p) => { pyramids.current.set(src, p); setReady((n) => n + 1); dirty.current = true; },
        () => { pyramids.current.set(src, "error"); setReady((n) => n + 1); },
      );
    }
  }, [board.windows]);

  // the frame loop: camera -> world transform, tile canvas, play/pause. React is not in this path.
  useEffect(() => {
    cache.onTile = () => { dirty.current = true; };
    const el = host.current!;
    const measure = () => {
      const r = el.getBoundingClientRect();
      vp.current = { w: r.width, h: r.height };
      const t = topEl.current?.getBoundingClientRect(), b = botEl.current?.getBoundingClientRect();
      inset.current = { top: t ? Math.max(0, t.bottom - r.top) + 8 : 0, bottom: b && b.height ? Math.max(0, r.bottom - b.top) + 8 : 16 };
      dirty.current = true;
      if (!fitted.current && r.width > 0 && t) { fitted.current = true; autofit(); }
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    if (topEl.current) ro.observe(topEl.current);
    if (botEl.current) ro.observe(botEl.current);
    let raf = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const t = tween.current;
      if (t) {
        const k = Math.min(1, (now - t.t0) / TWEEN_MS), e = ease(k);
        // zoom interpolates in log space so the move feels even
        const z = Math.exp(Math.log(t.from.zoom) + (Math.log(t.to.zoom) - Math.log(t.from.zoom)) * e);
        cam.current = { zoom: z, x: t.from.x + (t.to.x - t.from.x) * e, y: t.from.y + (t.to.y - t.from.y) * e };
        if (k >= 1) { cam.current = t.to; tween.current = null; boardRef.current = { ...boardRef.current, camera: t.to }; persist(); }
        dirty.current = true;
      }
      if (!dirty.current) return;
      dirty.current = false;
      const c = cam.current, v = vp.current, dpr = Math.min(2, window.devicePixelRatio || 1);
      const wd = world.current;
      if (wd) {
        wd.style.transform = `scale(${c.zoom}) translate(${-c.x}px, ${-c.y}px)`;
        // chrome keeps a readable size at any zoom: below 1x the bar/labels are scaled up by 1/zoom (bounded)
        wd.style.setProperty("--inv", String(Math.min(8, Math.max(1, 1 / c.zoom))));
      }
      // the dot grid travels with the camera: it is what makes pan and zoom feel like a place
      let s = 40 * c.zoom; while (s < 18) s *= 4;
      el.style.backgroundSize = `${s}px ${s}px`;
      el.style.backgroundPosition = `${((-c.x * c.zoom) % s + s) % s}px ${((-c.y * c.zoom) % s + s) % s}px`;
      const cv = canvas.current!;
      if (cv.width !== Math.round(v.w * dpr) || cv.height !== Math.round(v.h * dpr)) { cv.width = Math.round(v.w * dpr); cv.height = Math.round(v.h * dpr); }
      const ctx = cv.getContext("2d")!;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, v.w, v.h);
      const jobs = [];
      for (const { placements } of resolve(boardRef.current)) {
        for (const p of placements) {
          const w = boardRef.current.windows[p.id];
          if (!w || w.kind !== "dzi" || !w.src || !p.visible) continue;
          const py = pyramids.current.get(w.src);
          if (!py || typeof py === "string" || !onScreen(c, v, p.rect)) continue;
          const a = worldToScreen(c, p.rect.x, p.rect.y);
          jobs.push({ pyramid: py, rect: { x: a.x, y: a.y + TITLEBAR * c.zoom, w: p.rect.w * c.zoom, h: (p.rect.h - TITLEBAR) * c.zoom }, clip: { x: 0, y: 0, w: v.w, h: v.h } });
        }
      }
      const r = paint(ctx, cache, jobs, dpr);
      cache.want(r.want);
      frames.current = { drawn: r.drawn, missing: r.missing, frames: frames.current.frames + 1 };
      // only on-screen video plays; the rest sit on their poster
      for (const vid of el.querySelectorAll<HTMLVideoElement>("video[data-win]")) {
        const p = findPlacement(boardRef.current, vid.dataset.win!);
        const show = !!p && p.visible && onScreen(c, v, p.rect);
        if (show && vid.paused && vid.dataset.want !== "0") vid.play().catch(() => {});
        else if (!show && !vid.paused) vid.pause();
      }
    };
    measure();
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [cache, persist, autofit]);

  // repaint when the layout changes
  useEffect(() => { dirty.current = true; }, [board, ready]);

  // phones: after a layout change the focused window is what the screen shows
  const focusOn = (id: string) => { dispatch({ t: "focus", to: { id } }); if (phone) dispatch({ t: "view", to: "window" }); };
  const step = (by: 1 | -1) => {
    if (pager.length < 2) return;
    const i = Math.max(0, pager.indexOf(ws.focus ?? pager[0]!));
    focusOn(pager[(i + by + pager.length) % pager.length]!);
  };

  // keyboard
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest("input,textarea,[contenteditable]")) return;
      if (e.key === "?") { setHelp((h) => !h); return; }
      const c = bind(km, { code: e.code, alt: e.altKey, ctrl: e.ctrlKey, shift: e.shiftKey, meta: e.metaKey });
      if (!c) return;
      e.preventDefault();
      dispatch(c);
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [km, dispatch]);

  // pointer: drag pans, wheel zooms (or pans on a trackpad), two fingers pinch
  useEffect(() => {
    const el = host.current!;
    const pts = new Map<number, { x: number; y: number }>();
    let moved = 0, pinch = 0, downAt = { x: 0, y: 0 };
    const rel = (e: { clientX: number; clientY: number }) => { const r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const set = (c: Camera) => { tween.current = null; cam.current = c; boardRef.current = { ...boardRef.current, camera: c }; dirty.current = true; persist(); };
    const down = (e: PointerEvent) => {
      if (e.pointerId === HAND_POINTER_ID) return; // synthetic hand click: nothing to capture or drag
      if ((e.target as HTMLElement).closest("[data-chrome]")) return;
      el.setPointerCapture(e.pointerId);
      el.classList.add("is-dragging"); // shields iframes so a pan that crosses one keeps its pointer
      pts.set(e.pointerId, rel(e));
      downAt = rel(e); moved = 0;
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a!.x - b!.x, a!.y - b!.y); }
    };
    const move = (e: PointerEvent) => {
      const p = pts.get(e.pointerId);
      if (!p) return;
      const n = rel(e);
      if (pts.size === 1) {
        moved += Math.abs(n.x - p.x) + Math.abs(n.y - p.y);
        const c = cam.current;
        set({ ...c, x: c.x - (n.x - p.x) / c.zoom, y: c.y - (n.y - p.y) / c.zoom });
      } else if (pts.size === 2) {
        const other = [...pts.entries()].find(([id]) => id !== e.pointerId)![1];
        pts.set(e.pointerId, n);
        const d = Math.hypot(n.x - other.x, n.y - other.y);
        if (pinch > 0) set(zoomAt(cam.current, d / pinch, (n.x + other.x) / 2, (n.y + other.y) / 2));
        pinch = d;
        return;
      }
      pts.set(e.pointerId, n);
    };
    const up = (e: PointerEvent) => {
      if (pts.size === 1 && moved < 5) {
        // a click: focus the window under the pointer
        const w = screenToWorld(cam.current, downAt.x, downAt.y);
        const hit = [...resolve(boardRef.current)].flatMap((r) => r.placements).reverse().find((p) => p.visible && w.x >= p.rect.x && w.x <= p.rect.x + p.rect.w && w.y >= p.rect.y && w.y <= p.rect.y + p.rect.h);
        if (hit) dispatch({ t: "focus", to: { id: hit.id } });
      }
      pts.delete(e.pointerId); pinch = 0;
      if (pts.size === 0) el.classList.remove("is-dragging");
    };
    const wheel = (e: WheelEvent) => {
      if ((e.target as HTMLElement).closest("[data-scroll]")) return;
      e.preventDefault();
      const r = rel(e), c = cam.current;
      const mouseWheel = e.deltaMode === 1 || (e.deltaX === 0 && Number.isInteger(e.deltaY) && Math.abs(e.deltaY) >= 40);
      if (e.ctrlKey || e.metaKey || mouseWheel) set(zoomAt(c, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), r.x, r.y));
      else set({ ...c, x: c.x + e.deltaX / c.zoom, y: c.y + e.deltaY / c.zoom });
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      el.removeEventListener("pointerdown", down); el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); el.removeEventListener("wheel", wheel);
    };
  }, [dispatch, persist]);

  // a click inside an iframe never reaches the desk, but the desk window blurs and the iframe becomes the active element:
  // that is the focus event for embedded pages
  useEffect(() => {
    const onBlur = () => requestAnimationFrame(() => {
      const a = document.activeElement;
      const id = a instanceof HTMLIFrameElement ? a.closest<HTMLElement>("[data-win]")?.dataset.win : undefined;
      if (id && activeWorkspace(boardRef.current).focus !== id) dispatch({ t: "focus", to: { id } });
    });
    window.addEventListener("blur", onBlur);
    return () => window.removeEventListener("blur", onBlur);
  }, [dispatch]);

  useEffect(() => {
    if (!test && !film) return;
    const api: DeskApi = { board: () => ({ ...boardRef.current, camera: cam.current }), camera: () => cam.current, dispatch, cache, stats: () => frames.current };
    (window as unknown as { __desk: DeskApi }).__desk = api;

    const takuFilm: TakuFilmApi = {
      gotoWorkspace(wsIndex1Based: number) {
        dispatchRef.current({ t: "goto", ws: wsIndex1Based }, true);
        dispatchRef.current({ t: "view", to: matchMedia(PHONE_Q).matches ? "window" : "workspace" }, true);
      },
      setView(to: "workspace" | "overview" | "window") {
        dispatchRef.current({ t: "view", to }, true);
      },
      focusWindow(id: string) {
        const wsIdx = boardRef.current.workspaces.findIndex((w) => w.order.includes(id));
        if (wsIdx >= 0 && boardRef.current.workspaces[wsIdx]!.id !== boardRef.current.active) {
          dispatchRef.current({ t: "goto", ws: wsIdx + 1 }, true);
        }
        dispatchRef.current({ t: "focus", to: { id } }, true);
        if (matchMedia(PHONE_Q).matches) dispatchRef.current({ t: "view", to: "window" }, true);
      },
      setTheme(t: Theme) {
        if (isTheme(t)) setTheme(t);
      },
      setWidget(open: boolean) {
        setWidget(Boolean(open));
      },
      setOrbFamily(family: OrbFamily) {
        takuOrbitalsBus.setOrbFamily(family);
      },
      seekOrbitals(sec: number | null) {
        takuOrbitalsBus.seek(sec);
      },
      setInkProgress(p01: number) {
        takuInkBus.set(p01);
      },
      setCamera(x: number, y: number, zoom: number) {
        tween.current = null;
        const c: Camera = { x, y, zoom };
        cam.current = c;
        boardRef.current = { ...boardRef.current, camera: c };
        dirty.current = true;
      },
      ready() {
        return fitted.current && frames.current.frames > 0;
      },
    };
    (window as unknown as { __takuFilm: TakuFilmApi }).__takuFilm = takuFilm;
  }, [test, film, dispatch, cache]);

  // flush a pending save before the page goes away
  useEffect(() => {
    const flush = () => { if (saveTimer.current) { window.clearTimeout(saveTimer.current); void store.save({ ...boardRef.current, camera: cam.current }); } };
    window.addEventListener("pagehide", flush);
    return () => window.removeEventListener("pagehide", flush);
  }, [store]);

  // one-time hint: says what this is and what to do, then leaves on its own
  useEffect(() => {
    if (test || film) return;
    let seen = false;
    try { seen = localStorage.getItem("ripple.desk.hinted") === "1"; } catch { /* private mode */ }
    if (seen) return;
    const t1 = window.setTimeout(() => setHint(phone ? "Swipe the bar below or tap ‹ › to move between games" : "Drag to pan · scroll to zoom · press ? for every shortcut"), 1400);
    const t2 = window.setTimeout(() => { setHint(null); try { localStorage.setItem("ripple.desk.hinted", "1"); } catch { /* private mode */ } }, 7000);
    return () => { window.clearTimeout(t1); window.clearTimeout(t2); };
  }, [phone, test, film]);

  const close = (id: string) => {
    setLeaving((s) => new Set(s).add(id));
    window.setTimeout(() => {
      dispatch({ t: "close", id });
      setLeaving((s) => { const n = new Set(s); n.delete(id); return n; });
    }, reduced() ? 0 : 240);
  };

  const gotoWs = (i: number) => { dispatch({ t: "goto", ws: i + 1 }); dispatch({ t: "view", to: phone ? "window" : "workspace" }); };
  const gotoWsById = useCallback((wsId: string) => {
    const idx = boardRef.current.workspaces.findIndex((w) => w.id === wsId);
    if (idx >= 0) { dispatch({ t: "goto", ws: idx + 1 }); dispatch({ t: "view", to: phone ? "window" : "workspace" }); }
  }, [dispatch, phone]);
  const switchBoard = (id: string) => { if (id !== board.id) location.href = boardHref(id); };
  const nWin = Object.keys(board.windows).length;
  const idx = Math.max(0, pager.indexOf(ws.focus ?? ""));
  const swipe = useSwipe((d) => step(d));
  const focusTitle = ws.focus ? board.windows[ws.focus]?.title ?? "" : "";
  const themeName = THEMES.find((t) => t.id === theme)!.name;

  const focusWin = ws.focus ? board.windows[ws.focus] : Object.values(board.windows).find((w) => ws.order.includes(w.id));
  // multiplayer room: presence, follow, ghost cards and transcripts (never on the private hq board)
  const { room, state: rs } = useRoom(board.id, { hq: hasHq || board.id === "hq" });
  const [invite, setInvite] = useState(false);
  const [jarvis, connect] = useState("");
  const [camOn, setCamOn] = useState(false);
  // stable identity: the overlay restarts the webcam whenever this object changes
  const camActions = useMemo<DeskActions>(() => {
    const set = (c: Camera) => { tween.current = null; cam.current = c; boardRef.current = { ...boardRef.current, camera: c }; dirty.current = true; persist(); };
    return {
      pan: (dx, dy) => { const c = cam.current; set({ ...c, x: c.x - dx / c.zoom, y: c.y - dy / c.zoom }); },
      zoom: (factor, clientX, clientY) => { const r = host.current!.getBoundingClientRect(); set(zoomAt(cam.current, factor, clientX - r.left, clientY - r.top)); },
      focus: (id) => dispatch({ t: "focus", to: { id } }),
      presence: (at) => room.cursor(at),
    };
  }, [dispatch, persist, room]);
  useEffect(() => { room.where({ focusedNodeId: ws.focus ?? null }); }, [room, ws.focus]);
  const followWin = useCallback((w: { focusedNodeId?: string | null }) => {
    const id = w.focusedNodeId;
    if (id && boardRef.current.windows[id] && activeWorkspace(boardRef.current).focus !== id) dispatch({ t: "focus", to: { id } });
  }, [dispatch]);
  const [following, setFollowing] = useFollow(rs, followWin);
  const phoneHqView = phone && hasHq && typeof focusWin?.props?.hqView === "string" ? (focusWin.props.hqView as string) : null;
  const phoneTakuView = phone && hasTaku && typeof focusWin?.props?.takuView === "string" ? (focusWin.props.takuView as string) : null;
  const wsWindows = ws.order.map((id) => board.windows[id]).filter((w): w is Win => Boolean(w));

  const expandCanvas = useCallback(() => {
    setWidget(false);
    dispatch({ t: "view", to: "overview" });
  }, [dispatch]);
  const summonOrbitals = useCallback(() => {
    setWidget(false);
    dispatch({ t: "goto", ws: 1 });
    dispatch({ t: "focus", to: { id: "taku-orbitals" } });
    dispatch({ t: "view", to: phone ? "window" : "workspace" });
  }, [dispatch, phone]);

  return (
    <HqProvider active={hasHq} gotoWorkspace={gotoWsById}>
    <TakuProvider expandCanvas={expandCanvas} summonOrbitals={summonOrbitals} gotoWorkspace={gotoWsById} openWidget={() => setWidget(true)}>
    <div className="dk" ref={host} data-testid="desk" data-board={board.id} data-theme={theme} data-phone={phone ? "1" : "0"}>
      {widget && hasTaku && <TakuWidget onExpand={() => setWidget(false)} />}
      <canvas className="dk-tiles" ref={canvas} data-testid="desk-tiles" />
      {phoneHqView && focusWin ? (
        <main className="hq-phone-stage" data-chrome data-scroll>
          <div className="hq-phone-tabs" role="tablist" aria-label="HQ workspaces">
            {board.workspaces.map((w, i) => (
              <button key={w.id} type="button" role="tab" aria-selected={w.id === board.active} className={`hq-chip${w.id === board.active ? " is-on" : ""}`} onClick={() => gotoWs(i)}>
                {w.name}
              </button>
            ))}
          </div>
          <div className="hq-phone-body">
            <WindowBody win={focusWin} bus={bus} />
          </div>
        </main>
      ) : phoneTakuView && focusWin ? (
        <main className="hq-phone-stage is-taku-mobile" data-chrome data-scroll data-testid="taku-phone-stage">
          <div className="hq-phone-tabs" role="tablist" aria-label="Taku workspaces">
            {board.workspaces.map((w, i) => (
              <button key={w.id} type="button" role="tab" aria-selected={w.id === board.active} className={`hq-chip${w.id === board.active ? " is-on" : ""}`} onClick={() => gotoWs(i)}>
                {w.name}
              </button>
            ))}
          </div>
          {wsWindows.length > 1 && (
            <div className="tk-phone-win-bar" role="tablist" aria-label="Workspace windows">
              {wsWindows.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  role="tab"
                  aria-selected={w.id === focusWin.id}
                  className={`tk-pill-btn${w.id === focusWin.id ? " is-on" : ""}`}
                  onClick={() => focusOn(w.id)}
                >
                  {w.title.split(" · ")[0]}
                </button>
              ))}
            </div>
          )}
          <div className="hq-phone-body">
            <WindowBody win={focusWin} bus={bus} compact />
          </div>
        </main>
      ) : (
        <div className="dk-world" ref={world}>
          {placements.map(({ ws: w, placements: ps }) => (
            <section key={w.id} className={`dk-ws${w.id === board.active ? " is-active" : ""}`} data-ws={w.id} data-kind={w.kind}
              style={{ left: w.frame.x, top: w.frame.y, width: w.frame.w, height: w.frame.h }}>
              <header className="dk-ws-title"><b>{w.name}</b><i>{w.kind}</i><span>{w.layout}</span></header>
              {ps.map((p, n) => (
                <WindowView key={p.id} bus={bus} p={p} n={n} win={board.windows[p.id]!} telemetry={states.get(p.id)} leaving={leaving.has(p.id)}
                  focused={w.id === board.active && w.focus === p.id} offset={w.frame} onClose={() => close(p.id)} onFocus={() => dispatch({ t: "focus", to: { id: p.id } })} />
              ))}
            </section>
          ))}
        </div>
      )}

      <header className="dk-top" ref={topEl} data-chrome>
        <div className="dk-brand">
          <i className="dk-orb" aria-hidden />
          <div className="dk-brand-t">
            <h1 title={board.id}>{board.name}</h1>
            <p>{nWin} windows · {board.workspaces.length} workspaces · live, nothing is a recording</p>
          </div>
        </div>
        {!phone && board.workspaces.length > 1 && (
          <Segmented label="Workspace" value={board.active} onChange={(id) => gotoWs(board.workspaces.findIndex((w) => w.id === id))}
            options={board.workspaces.map((w) => ({ id: w.id, label: w.name, testid: `ws-${w.id}` }))} />
        )}
        <div className="dk-top-r">
          {!phone && boardList.length > 1 && (
            <Menu label="Boards" align="end" width={hasTaku ? 94 : 140} head="Switch board" trigger="Boards" items={boardList.map((b) => ({ id: b.id, label: b.name, hint: b.id, active: b.id === board.id }))} onPick={switchBoard} />
          )}
          {!phone && hasTaku && (
            <Button data-testid="toggle-widget" title="Standalone Taku Home Widget" onClick={() => setWidget((v) => !v)}>
              {widget ? "Canvas" : "Widget"}
            </Button>
          )}
          {!phone && (
            <>
              <Menu label="Layout" align="end" width={hasTaku ? 116 : 150} head="Tiling layout" trigger={hasTaku ? ws.layout : <>Layout · {ws.layout}</>} items={LAYOUTS.map((l) => ({ id: l, label: l, active: l === ws.layout }))} onPick={(l) => dispatch({ t: "layout", to: l as (typeof LAYOUTS)[number] })} />
              <Button data-testid="overview" title="Alt+O" onClick={() => dispatch({ t: "view", to: "overview" })}>Overview</Button>
              <Button title="Alt+F" onClick={() => dispatch({ t: "view", to: "window" })}>{hasTaku ? "Fit" : "Fit window"}</Button>
            </>
          )}
          {!phone && (
            <Button data-testid="toggle-cam3d" on={camOn} aria-pressed={camOn} title="Hand tracking with your webcam (experimental)" onClick={() => setCamOn((v) => !v)}>Cam 3D</Button>
          )}
          {!phone && location.hostname === '127.0.0.1' && !jarvis && window.top === window &&
            <Button onClick={() => {
              const key = prompt('Local Jarvis token');
              if (key && /^[a-f0-9]{64}$/.test(key)) connect(key);
            }}>Rift</Button>}
          <StatusPill state={saveState} testid="save" />
          {!phone && (
            <Menu label="Look" align="end" width={hasTaku ? 116 : 136} head="Look" trigger={themeName} items={THEMES.map((t) => ({ id: t.id, label: t.name, hint: t.id.toUpperCase(), active: t.id === theme }))} onPick={(t) => setTheme(t as Theme)} />
          )}
          {!phone && <IconButton label="Shortcuts" onClick={() => setHelp(true)}>?</IconButton>}
          {phone && (
            <Menu<string> label="More" bare align="end" trigger="⋯" width={40} items={[
              ...(board.workspaces.length > 1 ? board.workspaces.map((w, i) => ({ id: `ws${i}`, label: `Go to ${w.name}`, hint: w.kind, active: w.id === board.active })) : []),
              ...(boardList.length > 1 ? boardList.filter((b) => b.id !== board.id).slice(0, 6).map((b) => ({ id: `bd:${b.id}`, label: `Board · ${b.name}`, hint: b.id })) : []),
              { id: "fit", label: "Fit this window" }, { id: "overview", label: "See everything" }, { id: "layout", label: "Next layout", hint: ws.layout },
              ...(hasTaku ? [{ id: "widget", label: "Home Widget Mode" }] : []),
              { id: "cam", label: camOn ? "Turn Cam 3D off" : "Cam 3D", hint: "webcam" },
              { id: "look", label: `Look · ${themeName}`, hint: "A B C T" }, { id: "help", label: "Help" },
            ]} onPick={(id) => {
              if (id.startsWith("ws")) gotoWs(Number(id.slice(2)));
              else if (id.startsWith("bd:")) switchBoard(id.slice(3));
              else if (id === "fit") dispatch({ t: "view", to: "window" });
              else if (id === "overview") dispatch({ t: "view", to: "overview" });
              else if (id === "layout") dispatch({ t: "layout", to: "next" });
              else if (id === "widget") setWidget(true);
              else if (id === "cam") setCamOn((v) => !v);
              else if (id === "look") setTheme(THEMES[(THEMES.findIndex((t) => t.id === theme) + 1) % THEMES.length]!.id);
              else setHelp(true);
            }} />
          )}
        </div>
      </header>

      <div className="dk-bottom" ref={botEl}>
        {hint && !phoneTakuView && <div className="dk-hint" role="status" data-chrome>{hint}</div>}
        <VoiceRibbon s={voice} />
        {phone && !phoneTakuView && pager.length > 1 && (
          <nav className="dk-pager" data-chrome aria-label="Windows" {...swipe}>
            <IconButton label="Previous window" onClick={() => step(-1)}>‹</IconButton>
            <div className="dk-pager-mid">
              <b key={focusTitle}>{focusTitle.replace(/^Pretotype \W*\s*/i, "")}</b>
              <span aria-hidden>{pager.map((id, i) => <i key={id} className={i === idx ? "is-on" : ""} />)}</span>
            </div>
            <IconButton label="Next window" onClick={() => step(1)}>›</IconButton>
          </nav>
        )}
        {demoIds.length > 0 && <DemoDock bus={bus} ids={demoIds} />}
        {rs.enabled && !phoneTakuView && (
          <section className="dk-room" data-chrome data-scroll aria-label="Room">
            <PresenceBar room={room} state={rs} following={following} onFollow={setFollowing} onInvite={() => setInvite(true)} />
            <RoomStrip room={room} state={rs} />
          </section>
        )}
      </div>
      {rs.enabled && <RemoteCursors room={room} state={rs} />}
      {jarvis && <Suspense fallback={null}><Rift world={world.current} left={ws.frame.x}
        top={Math.max(...board.workspaces.map(w => w.frame.y + w.frame.h)) + 48} token={jarvis} disconnect={() => { setCamOn(false); connect(''); }} /></Suspense>}
      {camOn && (
        <Suspense fallback={null}>
          <CameraOverlay token={jarvis} desk={camActions} onClose={() => setCamOn(false)} />
        </Suspense>
      )}
      <div data-chrome><InviteSheet room={room} open={invite} onClose={() => setInvite(false)} /></div>

      <Sheet open={help} onClose={() => setHelp(false)} title="Move around the desk">
        <HelpBody phone={phone} />
      </Sheet>
    </div>
    </TakuProvider>
    </HqProvider>
  );
}

function HelpBody({ phone }: { phone: boolean }) {
  const rows: [string, string[][]][] = phone
    ? [
      ["Touch", [["Drag", "pan the canvas"], ["Pinch", "zoom"], ["‹ ›", "next / previous game"], ["⋯ → See everything", "zoom out to all windows"]]],
      ["The dock", [["Play / Pause", "all games together"], ["1× 5× 25×", "game speed"], ["More", "jump era, unlock, reset"]]],
    ]
    : [
      ["Look around", [["Drag", "pan"], ["Scroll / pinch", "zoom"], ["Alt+O", "overview"], ["Alt+F", "fit window"], ["Alt+W", "fit workspace"]]],
      ["Windows", [["Alt+H J K L", "focus"], ["Alt+Shift+H J K L", "move"], ["Alt+Ctrl+H J K L", "resize"], ["Alt+Enter", "make master"], ["Alt+Shift+Q", "close"]]],
      ["Workspaces", [["Alt+1…9", "go to"], ["Alt+Shift+1…9", "send window to"], ["Alt+[  Alt+]", "previous / next"], ["Alt+T", "next layout"]]],
    ];
  return (
    <div className="dk-help">
      <p className="dk-help-lede">A desk is a board of windows you can tile, zoom and save. Everything here is live and every change is saved to the board.</p>
      {rows.map(([h, items]) => (
        <section key={h}>
          <h3>{h}</h3>
          <dl>{items.map(([k, v]) => <div key={k}><dt>{k.includes("+") ? k.split("+").map((x) => <Kbd key={x}>{x}</Kbd>) : <Kbd>{k}</Kbd>}</dt><dd>{v}</dd></div>)}</dl>
        </section>
      ))}
    </div>
  );
}

/** Horizontal swipe on an element: a quick sideways flick steps by ±1. */
function useSwipe(on: (d: 1 | -1) => void) {
  const s = useRef<{ x: number; y: number } | null>(null);
  return {
    onPointerDown: (e: React.PointerEvent) => { s.current = { x: e.clientX, y: e.clientY }; },
    onPointerUp: (e: React.PointerEvent) => {
      const a = s.current; s.current = null;
      if (!a) return;
      const dx = e.clientX - a.x, dy = e.clientY - a.y;
      if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 1.4) on(dx < 0 ? 1 : -1);
    },
  };
}

function findPlacement(b: Board, id: string): Placement | undefined {
  for (const { placements } of resolve(b)) { const p = placements.find((x) => x.id === id); if (p) return p; }
  return undefined;
}

const GLYPH: Record<string, string> = { web: "◈", note: "✎", markdown: "¶", code: "{ }", repo: "⑂", dzi: "◩", video: "▶", image: "▣", audio: "♪", glb: "⬡", pdf: "❏" };

function WindowView({ p, n, win, bus, telemetry, leaving, focused, offset, onClose, onFocus }: { bus: DemoBus; p: Placement; n: number; win: Win; telemetry?: Parameters<typeof WinTelemetry>[0]["s"]; leaving: boolean; focused: boolean; offset: { x: number; y: number }; onClose: () => void; onFocus: () => void }) {
  const r = p.rect;
  const demo = !!win.props?.demo;
  return (
    <article className={`dk-win${focused ? " is-focus" : ""}${p.visible ? "" : " is-hidden"}${p.titlebarOnly ? " is-bar" : ""}${leaving ? " is-leaving" : ""}`} data-win={win.id} data-kind={win.kind}
      style={{ left: r.x - offset.x, top: r.y - offset.y, width: r.w, height: r.h, ["--i" as string]: n }}>
      <header className="dk-win-bar" onPointerDown={onFocus} data-chrome>
        <span className="dk-win-glyph" aria-hidden>{GLYPH[win.kind] ?? "◇"}</span>
        <span className="dk-win-title">{p.tab ? `${p.tab.index + 1}/${p.tab.count} ` : ""}{win.title}</span>
        {demo && <WinTelemetry s={telemetry} />}
        <button type="button" className="dk-win-x" aria-label={`close ${win.title}`} onPointerDown={(e) => e.stopPropagation()} onClick={onClose}>×</button>
      </header>
      {!p.titlebarOnly && <div className="dk-win-body"><WindowBody win={win} bus={bus} src={win.src ? srcOf(win.src) : undefined} /></div>}
    </article>
  );
}

/** Same-origin media cannot carry a header (video/img/iframe): they take the token in the query. */
const srcOf = (s: string) => withT(s);
