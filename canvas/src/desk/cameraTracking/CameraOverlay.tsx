/**
 * The corner preview while "Cam 3D" is on: mirrored webcam, hand skeleton, current gesture, and the hand pointer.
 * Mounting starts the camera; unmounting releases it.
 */
import { useEffect, useRef, useState } from "react";
import { CameraDeskController, type ControllerView } from "./controller";
import { createDomHost, type DeskActions } from "./domHost";
import type { HandState } from "./gestures";
import { cameraErrorMessage, startTracker, type Tracker } from "./tracker";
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
    g.lineWidth = 2;
    g.beginPath();
    for (const [a, b] of BONES) { g.moveTo(...at(a)); g.lineTo(...at(b)); }
    g.stroke();
    for (let i = 0; i < 21; i++) { g.beginPath(); g.arc(...at(i), i === 4 || i === 8 ? 3.5 : 2, 0, Math.PI * 2); g.fill(); }
  }
}

export default function CameraOverlay({ desk, onClose }: { desk: DeskActions; onClose: () => void }) {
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
  }, [desk]);

  return (
    <>
      <span ref={pointer} className="dk-cam-pointer" data-testid="cam-pointer" aria-hidden hidden />
      <aside className={`dk-cam is-${status}`} data-chrome data-testid="cam-overlay" data-state={status} aria-label="Camera hand tracking">
        <div className="dk-cam-view" hidden={status === "error"}>
          <video ref={video} muted playsInline />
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
