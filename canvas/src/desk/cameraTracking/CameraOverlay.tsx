/**
 * The corner preview while "Cam 3D" is on: mirrored webcam, hand skeleton, current gesture, and the hand pointer.
 * Mounting starts the camera; unmounting releases it.
 */
import { useEffect, useRef, useState } from "react";
import { CameraDeskController, type ControllerView } from "./controller";
import { createDomHost, type DeskActions } from "./domHost";
import type { HandState } from "./gestures";
import { cameraErrorMessage, startTracker, type Tracker } from "./tracker";
import { deskHands, request, frames } from './jarvis';
import "./cameraTracking.css";

const BONES = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
] as const;

function drawHands(canvas: HTMLCanvasElement, hands: HandState[]) {
  const g = canvas.getContext("2d");
  if (!g) return;
  const { width: w, height: h } = canvas;
  g.clearRect(0, 0, w, h);
  for (const hand of hands) {
    const at = (i: number) => [(1 - hand.landmarks[i]!.x) * w, hand.landmarks[i]!.y * h] as const;
    g.strokeStyle = g.fillStyle = hand.pinching ? "#ffb020" : "#37e0c8";
    g.shadowColor = hand.pinching ? '#ffe9aa' : '#92edff';
    g.shadowBlur = 7;
    g.lineWidth = 2;
    g.beginPath();
    for (const [a, b] of BONES) { g.moveTo(...at(a)); g.lineTo(...at(b)); }
    g.stroke();
    for (let i = 0; i < 21; i++) { g.beginPath(); g.arc(...at(i), i === 4 || i === 8 ? 3.5 : 2, 0, Math.PI * 2); g.fill(); }
  }
}

export default function CameraOverlay({ desk, onClose, token }: { token: string; desk: DeskActions; onClose: () => void }) {
  const preview = useRef<HTMLImageElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const pointer = useRef<HTMLSpanElement>(null);
  const [status, setStatus] = useState<"starting" | "live" | "error">("starting");
  const [error, setError] = useState("");
  const [badge, setBadge] = useState<ControllerView["badge"]>("NO HAND");

  useEffect(() => {
    const abort = new AbortController();
    const controller = new CameraDeskController(createDomHost(desk));
    let tracker: Tracker | null = null, raf = 0, frame = -1;
    const fail = (message: string) => {
      cancelAnimationFrame(raf);
      tracker?.stop();
      controller.stop();
      if (pointer.current) pointer.current.hidden = true;
      setError(message);
      setStatus("error");
    };
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const v = video.current;
      if (!tracker || !v || v.currentTime === frame) return;
      frame = v.currentTime;
      try {
        const now = performance.now();
        const view = controller.update(tracker.detect(now), now);
        if (canvas.current) drawHands(canvas.current, view.hands);
        const dot = pointer.current;
        if (dot) {
          dot.hidden = !view.pointer;
          if (view.pointer) dot.style.transform = `translate(${view.pointer.x}px, ${view.pointer.y}px)`;
          dot.classList.toggle("is-pinch", view.pinching);
        }
        setBadge(view.badge);
      } catch (e) {
        fail(cameraErrorMessage(e));
      }
    };
    if (token) {
      const owner = crypto.randomUUID().replaceAll('-', '');
      const active = () => document.hasFocus() && !document.hidden &&
        !!document.querySelector('.dk:hover') && !document.querySelector('.dk [data-chrome]:hover');
      let timer = 0, previewTimer = 0, url = '';
      const reset = () => {
        controller.stop();
        if (pointer.current) pointer.current.hidden = true;
        if (canvas.current) drawHands(canvas.current, []);
        setBadge('NO HAND');
      };
      async function poll() {
        const start = performance.now();
        try {
          if (!active()) return reset();
          const res = await request(token,'hands',AbortSignal.any([abort.signal,AbortSignal.timeout(200)]),undefined,owner);
          const raw = await res.json();
          if (abort.signal.aborted) return;
          setStatus('live');
          const hands = deskHands(raw,owner,Date.now()/1000);
          if (!active() || !hands) return reset();
          if (raw.frames === frame) return;
          frame = raw.frames;
          const view = controller.update(hands,performance.now());
          if (canvas.current) drawHands(canvas.current,view.hands);
          const dot = pointer.current;
          if (dot) {
            dot.hidden = !view.pointer;
            if (view.pointer) dot.style.transform = `translate(${view.pointer.x}px, ${view.pointer.y}px)`;
            dot.classList.toggle('is-pinch',view.pinching);
          }
          setBadge(view.badge);
        } catch {
          if (!abort.signal.aborted) { reset(); setStatus('error'); setError('Tracker offline'); }
        } finally {
          if (!abort.signal.aborted) timer = window.setTimeout(poll,Math.max(0,33-performance.now()+start));
        }
      }
      async function picture() {
        try {
          if (!document.hidden) {
            const res = await request(token,'s22',abort.signal);
            if (res.body) await frames(res.body,blob => {
              if (!abort.signal.aborted && preview.current && !document.hidden) {
                URL.revokeObjectURL(url);
                preview.current.src = url = URL.createObjectURL(blob);
              }
            });
          }
        } catch { preview.current?.removeAttribute('src'); }
        if (!abort.signal.aborted) previewTimer = window.setTimeout(picture,1000);
      }
      void poll(); void picture();
      return () => {
        abort.abort(); clearTimeout(timer); clearTimeout(previewTimer);
        URL.revokeObjectURL(url); controller.stop();
      };
    }
    startTracker(video.current!, abort.signal, () => fail("Camera disconnected")).then(
      (t) => { tracker = t; setStatus("live"); tick(); },
      (e) => { if (!abort.signal.aborted) fail(cameraErrorMessage(e)); },
    );
    return () => {
      abort.abort();
      cancelAnimationFrame(raf);
      tracker?.stop();
      controller.stop();
    };
  }, [desk, token]);

  return (
    <>
      <span ref={pointer} className="dk-cam-pointer" data-testid="cam-pointer" aria-hidden hidden />
      <aside className={`dk-cam is-${status}`} data-chrome data-testid="cam-overlay" data-state={status} aria-label="Camera hand tracking">
        <div className="dk-cam-view" hidden={status === "error"}>
          {token ? <img alt="S22" ref={preview} style={{width:'100%',height:'100%',transform:'scaleX(-1)'}}/> : <video ref={video} muted playsInline />}
          <canvas ref={canvas} width={320} height={240} />
        </div>
        <div className="dk-cam-bar">
          {status === "error" ? <span className="dk-cam-error" role="alert">{error}</span>
            : <span className="dk-cam-badge" data-testid="cam-badge">{status === "starting" ? "starting camera…" : badge}</span>}
          <button type="button" className="dk-cam-x" aria-label="Turn camera tracking off" onClick={onClose}>×</button>
        </div>
      </aside>
    </>
  );
}
