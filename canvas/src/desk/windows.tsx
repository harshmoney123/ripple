import { lazy, Suspense, useCallback, useEffect, useState, type ReactNode } from "react";
import type { Win } from "@kvnloo/canvas-wm";
import { withT } from "@ripple/web/auth";
import type { DemoBus } from "./demo";
import { Code, langOf, Markdown } from "./md";
import { HqWindowBody, type HqViewKind } from "./hq";
import { TakuWindowBody, type TakuViewKind } from "./takuViews";
import { AppWindow } from "./appwin";

const GlbView = lazy(() => import("./glb").then((m) => ({ default: m.GlbView })));

/**
 * What a window shows, by kind. `dzi` draws nothing here: its pixels come from the desk's one tile canvas,
 * which sits under the window chrome. Everything heavy is lazy or attribute-driven: `<video>` is played and
 * paused by the desk's frame loop (only on-screen video plays), iframes load lazily, three.js loads with the first GLB.
 * Iframes always take pointer events: a click inside one plays it and, via the window blur the desk listens for,
 * focuses its window. A pan or window drag in progress (`.is-dragging` on the desk) shields them.
 */
export function WindowBody({ win, src, bus, compact }: { win: Win; src?: string; bus: DemoBus; compact?: boolean }) {
  const p = win.props ?? {};
  switch (win.kind) {
    case "dzi":
      return <div className="dk-dzi" data-testid={`dzi-${win.id}`} />;
    case "video":
      // preload=metadata + poster: an off-screen 8K video costs one tiny request, not a decode
      return <video data-win={win.id} data-testid={`video-${win.id}`} src={src} poster={typeof p.poster === "string" ? withT(p.poster) : undefined} muted loop playsInline preload="metadata" disablePictureInPicture />;
    case "image":
      return <img src={src} alt={win.title} loading="lazy" decoding="async" draggable={false} />;
    case "audio":
      return <audio src={src} controls preload="none" />;
    case "pdf":
    case "web":
      if (typeof p.app === "string") return <AppWindow app={p.app} title={win.title} />;
      return <Frame win={win} src={src} bus={p.demo ? bus : undefined} />;
    case "glb":
      return <Suspense fallback={<div className="dk-note">loading 3D…</div>}><GlbView src={src} title={win.title} spin={typeof p.spin === "number" ? p.spin : undefined} /></Suspense>;
    case "code":
      return <TextBody src={src} text={typeof p.text === "string" ? p.text : undefined} render={(t) => <pre className="dk-text dk-code" data-scroll><Code text={t} lang={langOf(win.src, p.lang)} /></pre>} />;
    case "markdown":
      return <TextBody src={src} text={typeof p.text === "string" ? p.text : undefined} render={(t) => <div className="dk-text" data-scroll><Markdown text={t} /></div>} />;
    case "repo":
      return (
        <div className="dk-repo">
          <b>{win.src}</b>
          <a href={`https://github.com/${win.src}`} target="_blank" rel="noreferrer">open on GitHub</a>
          <a href={`https://github.com/${win.src}/pulls`} target="_blank" rel="noreferrer">pull requests</a>
          <a href={`https://github.com/${win.src}/actions`} target="_blank" rel="noreferrer">actions</a>
        </div>
      );
    case "note":
      if (typeof p.hqView === "string") return <HqWindowBody view={p.hqView as HqViewKind} />;
      if (typeof p.takuView === "string") {
        return <TakuWindowBody view={p.takuView as TakuViewKind} slotKey={typeof p.slotKey === "string" ? p.slotKey : undefined} compact={compact} />;
      }
      return <div className="dk-note">{typeof p.text === "string" ? p.text : ""}</div>;
  }
}

function TextBody({ src, text, render }: { src?: string; text?: string; render: (t: string) => ReactNode }) {
  const [body, setBody] = useState("loading…");
  useEffect(() => {
    if (text !== undefined || !src) return;
    let live = true;
    fetch(src).then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status))))).then((t) => live && setBody(t.slice(0, 200_000)), (e) => live && setBody(`could not load: ${e.message}`));
    return () => { live = false; };
  }, [src, text]);
  return <>{render(text ?? body)}</>;
}

/** A stable ref callback: an inline one would unregister and re-register the frame on every render of the desk. */
function Frame({ win, src, bus }: { win: Win; src?: string; bus?: DemoBus }) {
  const ref = useCallback((el: HTMLIFrameElement | null) => { if (bus) bus.register(win.id, el); }, [bus, win.id]);
  return <iframe ref={ref} src={src} title={win.title} loading="lazy" sandbox="allow-scripts allow-same-origin allow-popups" data-testid={`frame-${win.id}`} />;
}
