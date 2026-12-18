/**
 * Webcam + MediaPipe HandLandmarker. `@mediapipe/tasks-vision` (Apache-2.0) is imported only when `startTracker`
 * runs, so the desk neither downloads it nor asks for the camera until the user turns tracking on. Video frames
 * are processed in the page; the WASM runtime and the model are fetched from the URLs below.
 *
 * Adapted from kvnloo/gesture-lab-copy (`src/shared/HandTracker.ts`, `HandTypes.ts`), itself from
 * quiet-node/mediapipe-for-fun. MIT License, Copyright (c) 2024 quiet-node.
 */
import type { Hand, Handedness } from "./gestures";

/** Must match the version in package.json (a test checks). 0.10.x: the 1.x bundles send usage logs to Google. */
export const MEDIAPIPE_VERSION = "0.10.35";
export const WASM_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/wasm`;
export const MODEL_URL = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

export interface Tracker {
  /** Hands in the current video frame. `now` must increase between calls. */
  detect(now: number): Hand[];
  /** Releases the camera and the model. Safe to call twice. */
  stop(): void;
}

export function cameraErrorMessage(e: unknown): string {
  const name = (e as { name?: string } | null)?.name;
  if (name === "NotAllowedError" || name === "SecurityError") return "Camera permission denied";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "No webcam found";
  if (name === "NotReadableError") return "Camera is in use by another app";
  return `Hand tracking failed: ${(e as { message?: string } | null)?.message ?? String(e)}`;
}

class Aborted extends Error { override name = "AbortError"; }

export async function startTracker(video: HTMLVideoElement, signal: AbortSignal, onLost: () => void): Promise<Tracker> {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("this page cannot use a camera (needs https or localhost)");
  // Camera first: a denied prompt then costs no download.
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user", frameRate: { ideal: 30 } },
    audio: false,
  });
  let landmarker: { close(): void } | null = null;
  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    signal.removeEventListener("abort", stop);
    stream.getTracks().forEach((t) => t.stop());
    video.srcObject = null;
    landmarker?.close();
    landmarker = null;
  };
  const alive = () => { if (stopped || signal.aborted) throw new Aborted("stopped"); };
  signal.addEventListener("abort", stop);
  try {
    alive();
    stream.getVideoTracks()[0]?.addEventListener("ended", () => { if (!stopped) onLost(); });
    video.srcObject = stream;
    await video.play();
    alive();
    const { FilesetResolver, HandLandmarker } = await import("@mediapipe/tasks-vision");
    const fileset = await FilesetResolver.forVisionTasks(WASM_URL);
    alive();
    const create = (delegate: "GPU" | "CPU") => HandLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: MODEL_URL, delegate },
      runningMode: "VIDEO",
      numHands: 2,
      minHandDetectionConfidence: 0.5,
      minHandPresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
    const model = await create("GPU").catch(() => create("CPU"));
    if (stopped || signal.aborted) { model.close(); throw new Aborted("stopped"); }
    landmarker = model;
    return {
      detect(now) {
        if (stopped || video.readyState < 2) return [];
        const r = model.detectForVideo(video, now);
        return r.landmarks.map((landmarks, i) => ({
          landmarks,
          handedness: (r.handedness[i]?.[0]?.categoryName.toLowerCase() ?? "unknown") as Handedness,
        }));
      },
      stop,
    };
  } catch (e) {
    stop();
    throw e;
  }
}
