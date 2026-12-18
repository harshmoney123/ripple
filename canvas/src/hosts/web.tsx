/**
 * Ripple's web app host (`/app.html#t=<token>` on the canvas server): the same widget → split →
 * fullscreen modes as the Hermes Desktop half, in a plain browser tab, phone included.
 *
 * It is the `Host` (../host/core.ts) on the DOM: a header and a left rail as its own chrome, the main
 * area, and a column of docked widgets on the right (a row at the bottom on narrow screens). Every
 * pane frames the same canvas page, so they share one room. The mic is the browser's speech
 * recognition, run here in the top page; frames never get it.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { createCore, type Core, type Host, type Pane } from "../host/core";
import { frameUrl } from "../host/protocol";
import { extractToken } from "@ripple/web/auth";

const q = new URLSearchParams(location.search);
const found = extractToken(location.href); // #t= #token= ?t= ?token=; the rest of the address stays
const token = found.token || sessionStorage.getItem("ripple-token") || "";
if (found.token) { sessionStorage.setItem("ripple-token", found.token); history.replaceState(null, "", found.clean); }
const test = q.has("test");

// ------------------------------------------------------------------ the Host
type Rec = { start(): void; stop(): void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null; interimResults: boolean; continuous: boolean };
let rec: { r: Rec; said: string[]; ended: Promise<void> } | null = null;

const chrome = { hidden: false, listeners: new Set<() => void>() };
const setChrome = (hidden: boolean) => { chrome.hidden = hidden; for (const f of chrome.listeners) f(); };
const frames = new Map<string, HTMLIFrameElement>();
const toasts: string[] = [];
const toastListeners = new Set<() => void>();

export const webHost: Host = {
  open: () => {}, // the shell renders core.panes(); opening one is the render
  close: () => {},
  fullscreen: setChrome,
  mic: {
    async start() {
      const W = window as unknown as Record<string, (new () => Rec) | undefined>;
      const SR = W.SpeechRecognition ?? W.webkitSpeechRecognition;
      if (!SR) throw new Error("this browser has no speech recognition; type instead");
      const r = new SR();
      r.interimResults = false;
      r.continuous = true;
      const said: string[] = [];
      let end!: () => void;
      const ended = new Promise<void>((res) => (end = res));
      r.onresult = (e) => { said.length = 0; for (const res of Array.from(e.results)) said.push(res[0].transcript); };
      r.onerror = () => end();
      r.onend = () => end();
      rec = { r, said, ended };
      r.start();
    },
    async stop() {
      const cur = rec;
      rec = null;
      if (!cur) throw new Error("not listening");
      cur.r.stop();
      await cur.ended;
      const text = cur.said.join(" ").trim();
      if (!text) throw new Error("nothing was heard");
      return text;
    },
  },
  files: {
    async save(name, text) {
      const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([text])), download: name });
      a.click();
      URL.revokeObjectURL(a.href);
      return true;
    },
  },
  notify(text) { toasts.push(text); for (const f of toastListeners) f(); setTimeout(() => { toasts.shift(); for (const f of toastListeners) f(); }, 4000); },
  post(id, msg) { frames.get(id)?.contentWindow?.postMessage(msg, location.origin); },
};

// ------------------------------------------------------------------ views
const S = {
  app: { display: "grid", height: "100dvh", gridTemplateRows: "auto 1fr", gridTemplateColumns: "auto 1fr auto", background: "var(--bg, #0e0f12)", color: "var(--fg, #e6e6e6)", font: "14px system-ui, sans-serif" },
  header: { gridColumn: "1 / -1", display: "flex", alignItems: "center", gap: 8, padding: "6px 10px", borderBottom: "1px solid #ffffff1a" },
  rail: { width: 160, padding: 10, borderRight: "1px solid #ffffff1a", fontSize: 12, opacity: 0.8 },
  main: { minWidth: 0, minHeight: 0, display: "flex", flexDirection: "column" },
  dock: { display: "flex", flexDirection: "column", width: "min(380px, 40vw)", borderLeft: "1px solid #ffffff1a", minHeight: 0 },
  pane: { flex: 1, display: "flex", flexDirection: "column", minHeight: 160, borderBottom: "1px solid #ffffff1a" },
  bar: { display: "flex", gap: 4, alignItems: "center", padding: "2px 6px", fontSize: 12 },
  frame: { flex: 1, width: "100%", border: 0, minHeight: 0, display: "block" },
  btn: { font: "inherit", fontSize: 12, padding: "2px 8px", background: "transparent", color: "inherit", border: "1px solid #ffffff33", borderRadius: 4, cursor: "pointer" },
  toast: { position: "fixed", bottom: 12, left: "50%", transform: "translateX(-50%)", background: "#222", padding: "6px 12px", borderRadius: 6, fontSize: 12 },
} as const;

function useTick(subscribe: (f: () => void) => () => void, snap: () => unknown) { useSyncExternalStore(subscribe, snap); }

function Frame({ core, pane }: { core: Core; pane: Pane }) {
  const ref = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const el = ref.current!;
    frames.set(pane.id, el);
    const onMsg = (ev: MessageEvent) => { if (ev.source === el.contentWindow) void core.receive(pane.id, ev.data); };
    addEventListener("message", onMsg);
    const ro = new ResizeObserver(([e]) => core.visible(pane.id, e.contentRect.width > 0 && e.contentRect.height > 0 && !document.hidden));
    ro.observe(el);
    const onVis = () => core.visible(pane.id, !document.hidden);
    document.addEventListener("visibilitychange", onVis);
    return () => { frames.delete(pane.id); removeEventListener("message", onMsg); ro.disconnect(); document.removeEventListener("visibilitychange", onVis); };
  }, [core, pane.id]);
  const src = frameUrl(location.origin, token, pane.mode, { focus: pane.focus, channel: "web", test });
  return <iframe ref={ref} src={src} title={pane.mode === "canvas" ? "Ripple canvas" : `Ripple widget ${pane.id}`} style={S.frame} data-ripple-pane={pane.id} />;
}

function PaneBox({ core, pane }: { core: Core; pane: Pane }) {
  return (
    <section style={pane.mode === "canvas" ? { ...S.pane, borderBottom: 0 } : S.pane} data-testid="ripple-pane" data-pane={pane.id} data-mode={pane.mode}>
      <div style={S.bar}>
        <span style={{ flex: 1, opacity: 0.7 }}>{pane.mode === "canvas" ? "Ripple · talk below" : pane.focus ? `card ${pane.focus}` : pane.id}</span>
        {pane.mode === "widget" && <button style={S.btn} onClick={() => core.split()}>Split</button>}
        <button style={S.btn} onClick={() => core.setFullscreen(pane.mode !== "canvas")}>{pane.mode === "canvas" ? "Exit fullscreen" : "Fullscreen"}</button>
        <button style={S.btn} onClick={() => core.close(pane.id)}>Close</button>
      </div>
      <Frame core={core} pane={pane} />
    </section>
  );
}

function Shell({ core }: { core: Core }) {
  useTick(core.subscribe, () => core.panes().map((p) => p.id).join());
  useTick((f) => { chrome.listeners.add(f); return () => chrome.listeners.delete(f); }, () => chrome.hidden);
  useTick((f) => { toastListeners.add(f); return () => toastListeners.delete(f); }, () => toasts.join("\n"));
  const panes = core.panes();
  const canvas = panes.find((p) => p.mode === "canvas");
  const widgets = panes.filter((p) => p.mode === "widget");
  return (
    <div style={S.app}>
      {!chrome.hidden && (
        <header style={S.header} data-testid="web-chrome-header">
          <strong style={{ flex: 1 }}>Ripple</strong>
          <button style={S.btn} onClick={() => core.openWidget()}>Open widget</button>
          <button style={S.btn} onClick={() => core.setFullscreen(true)}>Fullscreen</button>
        </header>
      )}
      {!chrome.hidden ? <nav style={S.rail} data-testid="web-chrome-rail">Doc {core.doc}<br />{widgets.length} widget(s)</nav> : <span />}
      <main style={S.main}>
        {canvas ? <PaneBox core={core} pane={canvas} /> : <p style={{ padding: 16, opacity: 0.6 }}>Open a widget beside this page, split it, or go fullscreen to talk to Hermes.</p>}
      </main>
      {widgets.length > 0 && !canvas ? (
        <aside style={S.dock} data-testid="web-dock">{widgets.map((p) => <PaneBox key={p.id} core={core} pane={p} />)}</aside>
      ) : <span />}
      {toasts.length > 0 && <div style={S.toast} role="status">{toasts.at(-1)}</div>}
    </div>
  );
}

function Boot() {
  const [core, setCore] = useState<Core | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    fetch("/manifest.json").then((r) => r.json()).then((m: { session_id: string }) => {
      const c = createCore(webHost, m.session_id);
      if (test) (window as unknown as Record<string, unknown>).__shell = c;
      setCore(c);
    }, (e) => setErr(String(e)));
  }, []);
  if (!token) return <p style={{ padding: 16 }}>Open the link Ripple printed (it carries the token after #t=).</p>;
  if (err) return <p style={{ padding: 16 }}>Ripple's server is not answering: {err}</p>;
  return core ? <Shell core={core} /> : null;
}

createRoot(document.getElementById("root")!).render(<Boot />);
