import { r as __toESM } from "./rolldown-runtime-nwr4M8im.js";
import { f as require_jsx_runtime, h as require_react } from "./auth-CS1Z3fw7.js";
import { n as HAND_POINTER_ID, t as HAND_3D_EVENT } from "./boot-BlZ0XpSv.js";
import { t as __vitePreload } from "./index-Dt98jng6.js";
import { n as frames, r as request, t as deskHands } from "./jarvis-DrtkHHXa.js";
// src/desk/cameraTracking/math.ts
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
function distance3D(a, b) {
	return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}
function midpoint3D(a, b) {
	return {
		x: (a.x + b.x) / 2,
		y: (a.y + b.y) / 2,
		z: (a.z + b.z) / 2
	};
}
function clamp(v, min, max) {
	return Math.max(min, Math.min(max, v));
}
function lerp(a, b, t) {
	return a + (b - a) * t;
}
function mapRange(v, inMin, inMax, outMin, outMax) {
	return outMin + (v - inMin) / (inMax - inMin) * (outMax - outMin);
}
// src/desk/cameraTracking/gestures.ts
/**
* 21-landmark hands in, per-hand gesture state out: pinch (with hysteresis and cooldown) and open palm.
*
* The pinch state machine is adapted from kvnloo/gesture-lab-copy (`src/shared/GestureDetector.ts`,
* `GestureTypes.ts`, `HandTypes.ts`), itself from quiet-node/mediapipe-for-fun.
* MIT License, Copyright (c) 2024 quiet-node.
*/
var LM = {
	WRIST: 0,
	THUMB_TIP: 4,
	INDEX_MCP: 5,
	INDEX_PIP: 6,
	INDEX_TIP: 8,
	MIDDLE_MCP: 9,
	MIDDLE_PIP: 10,
	MIDDLE_TIP: 12,
	RING_MCP: 13,
	RING_PIP: 14,
	RING_TIP: 16,
	PINKY_MCP: 17,
	PINKY_PIP: 18,
	PINKY_TIP: 20
};
var DEFAULT_GESTURE_CONFIG = {
	threshold: .035,
	releaseThreshold: .055,
	cooldownMs: 250,
	sustainFrames: 3,
	graceMs: 500
};
/** A hand that moved further than this between frames is treated as a different hand. */
var MATCH_RADIUS = .3;
function palmCenter(lm) {
	const ids = [
		LM.INDEX_MCP,
		LM.MIDDLE_MCP,
		LM.RING_MCP,
		LM.PINKY_MCP
	];
	return {
		x: ids.reduce((s, i) => s + lm[i].x, 0) / 4,
		y: ids.reduce((s, i) => s + lm[i].y, 0) / 4
	};
}
/** All four fingers extended: each tip is clearly further from the wrist than its middle joint. */
function isOpenPalm(lm) {
	const w = lm[LM.WRIST];
	return [
		[LM.INDEX_TIP, LM.INDEX_PIP],
		[LM.MIDDLE_TIP, LM.MIDDLE_PIP],
		[LM.RING_TIP, LM.RING_PIP],
		[LM.PINKY_TIP, LM.PINKY_PIP]
	].every(([tip, pip]) => distance3D(w, lm[tip]) > distance3D(w, lm[pip]) * 1.15);
}
var GestureDetector = class {
	config;
	tracks = [];
	nextId = 1;
	constructor(config = {}) {
		this.config = {
			...DEFAULT_GESTURE_CONFIG,
			...config
		};
	}
	/** Is this hand still remembered (in view, or gone for less than the grace period)? */
	isTracked(id) {
		return this.tracks.some((t) => t.id === id);
	}
	update(hands, now) {
		this.tracks = this.tracks.filter((t) => now - t.seenAt <= this.config.graceMs);
		const free = new Set(this.tracks);
		const out = [];
		for (const hand of hands) {
			if (hand.landmarks.length < 21) continue;
			const at = palmCenter(hand.landmarks);
			let track, best = MATCH_RADIUS;
			for (const t of free) {
				const d = Math.hypot(t.at.x - at.x, t.at.y - at.y);
				if (d < best) {
					best = d;
					track = t;
				}
			}
			if (track) free.delete(track);
			else {
				track = {
					id: this.nextId++,
					at,
					seenAt: now,
					active: false,
					startedAt: -1e400,
					frames: 0
				};
				this.tracks.push(track);
			}
			track.at = at;
			track.seenAt = now;
			out.push(this.step(track, hand, now));
		}
		return out;
	}
	reset() {
		this.tracks = [];
	}
	step(t, hand, now) {
		const { threshold, releaseThreshold, cooldownMs, sustainFrames } = this.config;
		const thumb = hand.landmarks[LM.THUMB_TIP], index = hand.landmarks[LM.INDEX_TIP];
		const d = distance3D(thumb, index);
		let pinch = "IDLE";
		if (t.active) {
			if (d > releaseThreshold) {
				t.active = false;
				t.frames = 0;
				pinch = "ENDED";
			} else pinch = "ACTIVE";
		} else {
			t.frames = d < threshold ? t.frames + 1 : 0;
			if (t.frames >= sustainFrames && now - t.startedAt > cooldownMs) {
				t.active = true;
				t.startedAt = now;
				pinch = "STARTED";
			}
		}
		const mid = midpoint3D(thumb, index);
		return {
			id: t.id,
			handedness: hand.handedness,
			landmarks: hand.landmarks,
			pinch,
			pinching: t.active,
			openPalm: !t.active && isOpenPalm(hand.landmarks),
			point: {
				x: 1 - mid.x,
				y: mid.y
			},
			strength: clamp(1 - d / releaseThreshold, 0, 1)
		};
	}
};
// src/desk/cameraTracking/smoothing.ts
/**
* Exponential smoothers for jittery landmarks. `factor` is the share of the remaining distance covered per
* update: 1 = no smoothing, near 0 = very smooth and slow.
*
* Adapted from kvnloo/gesture-lab-copy (`src/utils/smoothing.ts`), itself from quiet-node/mediapipe-for-fun.
* MIT License, Copyright (c) 2024 quiet-node. The three.js types were replaced with plain objects.
*/
var ScalarSmoother = class {
	current;
	factor;
	constructor(initial = 0, factor = .15) {
		this.current = initial;
		this.factor = clamp(factor, 0, 1);
	}
	update(target) {
		this.current = lerp(this.current, target, this.factor);
		return this.current;
	}
	get value() {
		return this.current;
	}
	reset(v = 0) {
		this.current = v;
	}
	setSmoothingFactor(f) {
		this.factor = clamp(f, 0, 1);
	}
};
var Vector3Smoother = class {
	current;
	factor;
	constructor(initial = {
		x: 0,
		y: 0,
		z: 0
	}, factor = .15) {
		this.current = { ...initial };
		this.factor = clamp(factor, 0, 1);
	}
	update(t) {
		this.current = {
			x: lerp(this.current.x, t.x, this.factor),
			y: lerp(this.current.y, t.y, this.factor),
			z: lerp(this.current.z, t.z, this.factor)
		};
		return this.value;
	}
	get value() {
		return { ...this.current };
	}
	reset(v = {
		x: 0,
		y: 0,
		z: 0
	}) {
		this.current = { ...v };
	}
	setSmoothingFactor(f) {
		this.factor = clamp(f, 0, 1);
	}
};
// src/desk/cameraTracking/controller.ts
/**
* Maps tracked hands onto the Spatial Desk. All DOM work is behind `DeskHost`, so this runs in tests.
*
*   open palm                    move a pointer, highlight what is under it
*   pinch and let go             click it
*   pinch and drag, on canvas    pan the camera
*   pinch and drag, on 3D        orbit the model
*   pinch both hands, spread     zoom around the midpoint (or dolly the 3D model)
*
* The two-hand spread and the lost-hand grace period follow `HandGalaxyController.ts` in
* kvnloo/gesture-lab-copy (from quiet-node/mediapipe-for-fun). MIT License, Copyright (c) 2024 quiet-node.
*/
var DEFAULT_CONTROLLER_CONFIG = {
	margin: .15,
	pointerSmoothing: .45,
	spreadSmoothing: .35,
	slopPx: 24,
	clickMs: 700,
	orbitGain: Math.PI * 2
};
var MIN_SPREAD_PX = 40;
var CameraDeskController = class {
	host;
	config;
	detector;
	mode = { t: "idle" };
	smoothers = /* @__PURE__ */ new Map();
	lostSince = null;
	view = {
		badge: "NO HAND",
		pointer: null,
		pinching: false,
		hands: []
	};
	constructor(host, config = {}, detector = new GestureDetector()) {
		this.host = host;
		this.config = {
			...DEFAULT_CONTROLLER_CONFIG,
			...config
		};
		this.detector = detector;
	}
	update(hands, now) {
		const states = this.detector.update(hands, now);
		if (!states.length) {
			this.lostSince ??= now;
			this.holdForMissing();
			if (now - this.lostSince >= this.detector.config.graceMs) {
				if (this.view.pointer) this.release();
				return this.view;
			}
			return this.view = {
				...this.view,
				hands: []
			};
		}
		this.lostSince = null;
		for (const id of this.smoothers.keys()) if (!this.detector.isTracked(id)) this.smoothers.delete(id);
		const points = new Map(states.map((h) => [h.id, this.screenPoint(h)]));
		const pinching = states.filter((h) => h.pinching);
		if (pinching.length >= 2) this.spread(pinching[0], pinching[1], points);
		else this.single(states, pinching, points, now);
		const mode = this.mode;
		const lead = (mode.t === "drag" ? states.find((h) => h.id === mode.drag.id) : void 0) ?? pinching[0] ?? states.find((h) => h.openPalm) ?? states[0];
		const pointer = mode.t === "two" && pinching.length >= 2 ? mode.two.mid : points.get(lead.id);
		const badge = mode.t === "two" ? "2H-ZOOM" : mode.t === "drag" ? mode.drag.target.kind === "glb" ? "3D-ORBIT" : "PINCH" : pinching.length ? "PINCH" : lead.openPalm ? "PALM" : "HAND";
		this.host.hover(mode.t === "idle" && !pinching.length ? pointer : null);
		const { width, height } = this.host.viewport();
		this.host.presence({
			x: +(pointer.x / width).toFixed(4),
			y: +(pointer.y / height).toFixed(4)
		});
		return this.view = {
			badge,
			pointer,
			pinching: pinching.length > 0,
			hands: states
		};
	}
	/** Forget everything and take the pointer off the screen (and out of the room). */
	stop() {
		this.detector.reset();
		this.release();
	}
	release() {
		this.mode = { t: "idle" };
		this.smoothers.clear();
		this.lostSince = null;
		this.host.hover(null);
		this.host.presence(null);
		this.view = {
			badge: "NO HAND",
			pointer: null,
			pinching: false,
			hands: []
		};
	}
	/** A hand blinked out mid-gesture: when it comes back, start measuring from where it is, not where it was. */
	holdForMissing() {
		if (this.mode.t === "drag") this.mode.drag.rebase = true;
		if (this.mode.t === "two") this.mode.two.rebase = true;
	}
	screenPoint(h) {
		const { margin, pointerSmoothing } = this.config;
		const { width, height } = this.host.viewport();
		const raw = {
			x: clamp(mapRange(h.point.x, margin, 1 - margin, 0, width), 0, width - 1),
			y: clamp(mapRange(h.point.y, margin, 1 - margin, 0, height), 0, height - 1),
			z: 0
		};
		let s = this.smoothers.get(h.id);
		if (!s) this.smoothers.set(h.id, s = new Vector3Smoother(raw, pointerSmoothing));
		const p = s.update(raw);
		return {
			x: p.x,
			y: p.y
		};
	}
	spread(a, b, points) {
		const pa = points.get(a.id), pb = points.get(b.id);
		const dist = Math.max(MIN_SPREAD_PX, Math.hypot(pa.x - pb.x, pa.y - pb.y));
		const mid = {
			x: (pa.x + pb.x) / 2,
			y: (pa.y + pb.y) / 2
		};
		const mode = this.mode;
		if (mode.t !== "two" || !mode.two.ids.includes(a.id) || !mode.two.ids.includes(b.id)) {
			const target = mode.t === "drag" && mode.drag.target.kind === "glb" ? mode.drag.target : this.host.hitTest(mid.x, mid.y);
			this.mode = {
				t: "two",
				two: {
					ids: [a.id, b.id],
					target,
					smoother: new ScalarSmoother(dist, this.config.spreadSmoothing),
					dist,
					mid,
					rebase: false
				}
			};
			return;
		}
		const two = mode.two;
		if (two.rebase) {
			two.smoother.reset(dist);
			two.dist = dist;
			two.mid = mid;
			two.rebase = false;
			return;
		}
		const next = two.smoother.update(dist);
		const factor = clamp(next / two.dist, .8, 1.25);
		if (two.target.kind === "glb") this.host.dolly(two.target, factor);
		else {
			this.host.pan(mid.x - two.mid.x, mid.y - two.mid.y);
			this.host.zoom(factor, mid.x, mid.y);
		}
		two.dist = next;
		two.mid = mid;
	}
	single(states, pinching, points, now) {
		const mode = this.mode;
		if (mode.t === "two") {
			if (mode.two.ids.some((id) => !states.some((h) => h.id === id) && this.detector.isTracked(id))) {
				mode.two.rebase = true;
				return;
			}
			this.mode = pinching.length ? { t: "locked" } : { t: "idle" };
			return;
		}
		if (mode.t === "locked") {
			if (!pinching.length) this.mode = { t: "idle" };
			return;
		}
		if (mode.t === "drag") {
			const drag = mode.drag;
			const hand = states.find((h) => h.id === drag.id);
			if (!hand) {
				if (this.detector.isTracked(drag.id)) drag.rebase = true;
				else this.mode = { t: "idle" };
				return;
			}
			if (!hand.pinching) {
				if (!drag.moved && now - drag.startedAt <= this.config.clickMs) this.host.click(drag.start.x, drag.start.y);
				this.mode = { t: "idle" };
				return;
			}
			const p = points.get(hand.id);
			if (drag.rebase) {
				drag.last = p;
				drag.rebase = false;
				return;
			}
			if (!drag.moved) {
				if (Math.hypot(p.x - drag.start.x, p.y - drag.start.y) <= this.config.slopPx) return;
				drag.moved = true;
				drag.last = p;
				return;
			}
			const dx = p.x - drag.last.x, dy = p.y - drag.last.y;
			drag.last = p;
			if (drag.target.kind === "canvas") this.host.pan(dx, dy);
			else if (drag.target.kind === "glb") {
				const k = this.config.orbitGain / this.host.viewport().height;
				this.host.orbit(drag.target, -dx * k, -dy * k);
			}
			return;
		}
		const hand = pinching.find((h) => h.pinch === "STARTED");
		if (!hand) return;
		const p = points.get(hand.id);
		this.mode = {
			t: "drag",
			drag: {
				id: hand.id,
				target: this.host.hitTest(p.x, p.y),
				start: p,
				last: p,
				startedAt: now,
				moved: false,
				rebase: false
			}
		};
	}
};
// src/desk/cameraTracking/domHost.ts
var CLICKABLE = "button,a[href],input,select,textarea,label,summary,[role=button],[role=menuitem],[role=tab]";
var HOVER_CLASS = "dk-cam-hover";
function createDomHost(desk) {
	let hovered = null;
	const send = (t, detail) => t.el?.dispatchEvent(new CustomEvent(HAND_3D_EVENT, { detail }));
	return {
		viewport: () => ({
			width: window.innerWidth,
			height: window.innerHeight
		}),
		hitTest(x, y) {
			const el = document.elementFromPoint(x, y);
			const glb = el?.closest("[data-testid=\"glb\"]");
			if (glb) return {
				kind: "glb",
				el: glb
			};
			if (el?.closest(`${CLICKABLE},[data-chrome]`)) return {
				kind: "ui",
				el
			};
			return { kind: "canvas" };
		},
		pan: desk.pan,
		zoom: desk.zoom,
		orbit: (t, yaw, pitch) => send(t, {
			yaw,
			pitch,
			dolly: 1
		}),
		dolly: (t, dolly) => send(t, {
			yaw: 0,
			pitch: 0,
			dolly
		}),
		click(x, y) {
			const el = document.elementFromPoint(x, y);
			if (!el) return;
			const win = el.closest("[data-win]")?.dataset.win;
			const control = el.closest(CLICKABLE);
			if (win && !control) desk.focus(win);
			const target = control ?? el;
			const at = {
				bubbles: true,
				cancelable: true,
				composed: true,
				clientX: x,
				clientY: y,
				button: 0
			};
			if (!el.closest("[data-testid=\"glb\"]")) {
				const pointer = {
					...at,
					pointerId: HAND_POINTER_ID,
					pointerType: "mouse",
					isPrimary: true
				};
				target.dispatchEvent(new PointerEvent("pointerdown", {
					...pointer,
					buttons: 1
				}));
				target.dispatchEvent(new PointerEvent("pointerup", pointer));
			}
			if (target instanceof HTMLElement && target.matches("input,select,textarea")) target.focus();
			target.dispatchEvent(new MouseEvent("click", at));
		},
		hover(at) {
			const under = at ? document.elementFromPoint(at.x, at.y) : null;
			if (at && under instanceof HTMLCanvasElement) under.dispatchEvent(new PointerEvent("pointermove", {
				bubbles: true,
				clientX: at.x,
				clientY: at.y,
				pointerId: HAND_POINTER_ID,
				pointerType: "mouse"
			}));
			const next = under?.closest(CLICKABLE) ?? null;
			if (next === hovered) return;
			hovered?.classList.remove(HOVER_CLASS);
			next?.classList.add(HOVER_CLASS);
			hovered = next;
		},
		presence: desk.presence
	};
}
var WASM_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/wasm`;
var MODEL_URL = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
function cameraErrorMessage(e) {
	const name = e?.name;
	if (name === "NotAllowedError" || name === "SecurityError") return "Camera permission denied";
	if (name === "NotFoundError" || name === "OverconstrainedError") return "No webcam found";
	if (name === "NotReadableError") return "Camera is in use by another app";
	return `Hand tracking failed: ${e?.message ?? String(e)}`;
}
var Aborted = class extends Error {
	name = "AbortError";
};
async function startTracker(video, signal, onLost) {
	if (!navigator.mediaDevices?.getUserMedia) throw new Error("this page cannot use a camera (needs https or localhost)");
	const stream = await navigator.mediaDevices.getUserMedia({
		video: {
			width: { ideal: 640 },
			height: { ideal: 480 },
			facingMode: "user",
			frameRate: { ideal: 30 }
		},
		audio: false
	});
	let landmarker = null;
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
	const alive = () => {
		if (stopped || signal.aborted) throw new Aborted("stopped");
	};
	signal.addEventListener("abort", stop);
	try {
		alive();
		stream.getVideoTracks()[0]?.addEventListener("ended", () => {
			if (!stopped) onLost();
		});
		video.srcObject = stream;
		await video.play();
		alive();
		const { FilesetResolver, HandLandmarker } = await __vitePreload(async () => {
			const { FilesetResolver, HandLandmarker } = await import("./vision_bundle-D4DXt6jk.js");
			return {
				FilesetResolver,
				HandLandmarker
			};
		}, []);
		const fileset = await FilesetResolver.forVisionTasks(WASM_URL);
		alive();
		const create = (delegate) => HandLandmarker.createFromOptions(fileset, {
			baseOptions: {
				modelAssetPath: MODEL_URL,
				delegate
			},
			runningMode: "VIDEO",
			numHands: 2,
			minHandDetectionConfidence: .5,
			minHandPresenceConfidence: .5,
			minTrackingConfidence: .5
		});
		const model = await create("GPU").catch(() => create("CPU"));
		if (stopped || signal.aborted) {
			model.close();
			throw new Aborted("stopped");
		}
		landmarker = model;
		return {
			detect(now) {
				if (stopped || video.readyState < 2) return [];
				const r = model.detectForVideo(video, now);
				return r.landmarks.map((landmarks, i) => ({
					landmarks,
					handedness: r.handedness[i]?.[0]?.categoryName.toLowerCase() ?? "unknown"
				}));
			},
			stop
		};
	} catch (e) {
		stop();
		throw e;
	}
}
// src/desk/cameraTracking/CameraOverlay.tsx
/**
* The corner preview while "Cam 3D" is on: mirrored webcam, hand skeleton, current gesture, and the hand pointer.
* Mounting starts the camera; unmounting releases it.
*/
var import_jsx_runtime = require_jsx_runtime();
var BONES = [
	[0, 1],
	[1, 2],
	[2, 3],
	[3, 4],
	[0, 5],
	[5, 6],
	[6, 7],
	[7, 8],
	[5, 9],
	[9, 10],
	[10, 11],
	[11, 12],
	[9, 13],
	[13, 14],
	[14, 15],
	[15, 16],
	[13, 17],
	[0, 17],
	[17, 18],
	[18, 19],
	[19, 20]
];
function drawHands(canvas, hands) {
	const g = canvas.getContext("2d");
	if (!g) return;
	const { width: w, height: h } = canvas;
	g.clearRect(0, 0, w, h);
	for (const hand of hands) {
		const at = (i) => [(1 - hand.landmarks[i].x) * w, hand.landmarks[i].y * h];
		g.strokeStyle = g.fillStyle = hand.pinching ? "#ffb020" : "#37e0c8";
		g.shadowColor = hand.pinching ? "#ffe9aa" : "#92edff";
		g.shadowBlur = 7;
		g.lineWidth = 2;
		g.beginPath();
		for (const [a, b] of BONES) {
			g.moveTo(...at(a));
			g.lineTo(...at(b));
		}
		g.stroke();
		for (let i = 0; i < 21; i++) {
			g.beginPath();
			g.arc(...at(i), i === 4 || i === 8 ? 3.5 : 2, 0, Math.PI * 2);
			g.fill();
		}
	}
}
function CameraOverlay({ desk, onClose, token }) {
	const preview = (0, import_react.useRef)(null);
	const video = (0, import_react.useRef)(null);
	const canvas = (0, import_react.useRef)(null);
	const pointer = (0, import_react.useRef)(null);
	const [status, setStatus] = (0, import_react.useState)("starting");
	const [error, setError] = (0, import_react.useState)("");
	const [badge, setBadge] = (0, import_react.useState)("NO HAND");
	(0, import_react.useEffect)(() => {
		const abort = new AbortController();
		const controller = new CameraDeskController(createDomHost(desk));
		let tracker = null, raf = 0, frame = -1;
		const fail = (message) => {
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
			const owner = crypto.randomUUID().replaceAll("-", "");
			const active = () => document.hasFocus() && !document.hidden && !!document.querySelector(".dk:hover") && !document.querySelector(".dk [data-chrome]:hover");
			let timer = 0, previewTimer = 0, url = "";
			const reset = () => {
				controller.stop();
				if (pointer.current) pointer.current.hidden = true;
				if (canvas.current) drawHands(canvas.current, []);
				setBadge("NO HAND");
			};
			async function poll() {
				const start = performance.now();
				try {
					if (!active()) return reset();
					const raw = await (await request(token, "hands", AbortSignal.any([abort.signal, AbortSignal.timeout(200)]), void 0, owner)).json();
					if (abort.signal.aborted) return;
					setStatus("live");
					const hands = deskHands(raw, owner, Date.now() / 1e3);
					if (!active() || !hands) return reset();
					if (raw.frames === frame) return;
					frame = raw.frames;
					const view = controller.update(hands, performance.now());
					if (canvas.current) drawHands(canvas.current, view.hands);
					const dot = pointer.current;
					if (dot) {
						dot.hidden = !view.pointer;
						if (view.pointer) dot.style.transform = `translate(${view.pointer.x}px, ${view.pointer.y}px)`;
						dot.classList.toggle("is-pinch", view.pinching);
					}
					setBadge(view.badge);
				} catch {
					if (!abort.signal.aborted) {
						reset();
						setStatus("error");
						setError("Tracker offline");
					}
				} finally {
					if (!abort.signal.aborted) timer = window.setTimeout(poll, Math.max(0, 33 - performance.now() + start));
				}
			}
			async function picture() {
				try {
					if (!document.hidden) {
						const res = await request(token, "s22", abort.signal);
						if (res.body) await frames(res.body, (blob) => {
							if (!abort.signal.aborted && preview.current && !document.hidden) {
								URL.revokeObjectURL(url);
								preview.current.src = url = URL.createObjectURL(blob);
							}
						});
					}
				} catch {
					preview.current?.removeAttribute("src");
				}
				if (!abort.signal.aborted) previewTimer = window.setTimeout(picture, 1e3);
			}
			poll();
			picture();
			return () => {
				abort.abort();
				clearTimeout(timer);
				clearTimeout(previewTimer);
				URL.revokeObjectURL(url);
				controller.stop();
			};
		}
		startTracker(video.current, abort.signal, () => fail("Camera disconnected")).then((t) => {
			tracker = t;
			setStatus("live");
			tick();
		}, (e) => {
			if (!abort.signal.aborted) fail(cameraErrorMessage(e));
		});
		return () => {
			abort.abort();
			cancelAnimationFrame(raf);
			tracker?.stop();
			controller.stop();
		};
	}, [desk, token]);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
		ref: pointer,
		className: "dk-cam-pointer",
		"data-testid": "cam-pointer",
		"aria-hidden": true,
		hidden: true
	}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("aside", {
		className: `dk-cam is-${status}`,
		"data-chrome": true,
		"data-testid": "cam-overlay",
		"data-state": status,
		"aria-label": "Camera hand tracking",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "dk-cam-view",
			hidden: status === "error",
			children: [token ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
				alt: "S22",
				ref: preview,
				style: {
					width: "100%",
					height: "100%",
					transform: "scaleX(-1)"
				}
			}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("video", {
				ref: video,
				muted: true,
				playsInline: true
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("canvas", {
				ref: canvas,
				width: 320,
				height: 240
			})]
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "dk-cam-bar",
			children: [status === "error" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "dk-cam-error",
				role: "alert",
				children: error
			}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "dk-cam-badge",
				"data-testid": "cam-badge",
				children: status === "starting" ? "starting camera…" : badge
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
				type: "button",
				className: "dk-cam-x",
				"aria-label": "Turn camera tracking off",
				onClick: onClose,
				children: "×"
			})]
		})]
	})] });
}
export { CameraOverlay as default };
