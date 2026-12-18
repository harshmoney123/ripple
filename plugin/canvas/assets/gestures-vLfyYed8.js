import { n as __exportAll } from "./rolldown-runtime-nwr4M8im.js";
// node_modules/atlas-engine/src/ui/haptics.js
var ANDROID_CONSTANTS = Object.freeze({
	CLOCK_TICK: 4,
	CONTEXT_CLICK: 6,
	GESTURE_START: 12,
	GESTURE_END: 13,
	CONFIRM: 16,
	REJECT: 17,
	TOGGLE_ON: 21,
	TOGGLE_OFF: 22,
	GESTURE_THRESHOLD_ACTIVATE: 23,
	GESTURE_THRESHOLD_DEACTIVATE: 24,
	DRAG_START: 25,
	SEGMENT_TICK: 26,
	SEGMENT_FREQUENT_TICK: 27
});
var SEM_HINTS = Object.freeze({
	TAP: 50025,
	MICRO: 50062,
	DETENT: 50065,
	SELECTION: 50037,
	PRESS: 50075,
	SETTLE: 50029
});
var HAPTIC_VOCAB = Object.freeze({
	micro: {
		rank: 0,
		minGapMs: 26,
		web: 8,
		androidConstant: ANDROID_CONSTANTS.SEGMENT_FREQUENT_TICK,
		semHint: SEM_HINTS.MICRO,
		composition: [{
			p: "LOW_TICK",
			s: .28,
			d: 0
		}],
		ios: {
			intensity: .3,
			sharpness: .74
		},
		foley: {
			freq: 2450,
			dur: .005,
			q: 12,
			gain: .02
		}
	},
	detent: {
		rank: 1,
		minGapMs: 32,
		web: 11,
		androidConstant: ANDROID_CONSTANTS.SEGMENT_TICK,
		semHint: SEM_HINTS.DETENT,
		composition: [{
			p: "TICK",
			s: .56,
			d: 0
		}],
		ios: {
			intensity: .52,
			sharpness: .84
		},
		foley: {
			freq: 1850,
			dur: .007,
			q: 14,
			gain: .03
		}
	},
	touch: {
		rank: 1,
		minGapMs: 36,
		web: 12,
		androidConstant: ANDROID_CONSTANTS.CLOCK_TICK,
		semHint: SEM_HINTS.TAP,
		composition: [{
			p: "LOW_TICK",
			s: .46,
			d: 0
		}],
		ios: {
			intensity: .44,
			sharpness: .65
		},
		foley: {
			freq: 1420,
			dur: .008,
			q: 10,
			gain: .026
		}
	},
	beat: {
		rank: 2,
		minGapMs: 85,
		web: 10,
		androidConstant: ANDROID_CONSTANTS.CLOCK_TICK,
		semHint: SEM_HINTS.MICRO,
		composition: [{
			p: "LOW_TICK",
			s: .42,
			d: 0
		}],
		ios: {
			intensity: .42,
			sharpness: .38
		},
		foley: null
	},
	arm: {
		rank: 2,
		minGapMs: 120,
		web: [
			8,
			36,
			10
		],
		androidConstant: ANDROID_CONSTANTS.DRAG_START,
		semHint: SEM_HINTS.SELECTION,
		composition: [{
			p: "QUICK_RISE",
			s: .36,
			d: 0
		}],
		ios: {
			intensity: .38,
			sharpness: .34,
			continuous: true,
			durMs: 150
		},
		foley: {
			freq: 380,
			freqTo: 720,
			dur: .05,
			q: 6,
			gain: .022
		}
	},
	bar: {
		rank: 3,
		minGapMs: 140,
		web: 20,
		androidConstant: ANDROID_CONSTANTS.CONTEXT_CLICK,
		semHint: SEM_HINTS.SETTLE,
		composition: [{
			p: "THUD",
			s: .62,
			d: 0
		}],
		ios: {
			intensity: .68,
			sharpness: .24
		},
		foley: null
	},
	boundary: {
		rank: 3,
		minGapMs: 75,
		web: 16,
		androidConstant: ANDROID_CONSTANTS.GESTURE_START,
		semHint: SEM_HINTS.SETTLE,
		composition: [{
			p: "LOW_TICK",
			s: .3,
			d: 0
		}, {
			p: "THUD",
			s: .48,
			d: 12
		}],
		ios: {
			intensity: .58,
			sharpness: .28
		},
		foley: {
			freq: 240,
			dur: .018,
			q: 5,
			gain: .034
		}
	},
	drillIn: {
		rank: 3,
		minGapMs: 55,
		web: [
			10,
			32,
			16
		],
		androidConstant: ANDROID_CONSTANTS.TOGGLE_ON,
		semHint: SEM_HINTS.SELECTION,
		composition: [{
			p: "LOW_TICK",
			s: .34,
			d: 0
		}, {
			p: "TICK",
			s: .62,
			d: 28
		}],
		ios: {
			intensity: .56,
			sharpness: .78
		},
		foley: {
			freq: 1120,
			freqTo: 1680,
			dur: .016,
			q: 11,
			gain: .028
		}
	},
	drillOut: {
		rank: 3,
		minGapMs: 55,
		web: [
			16,
			32,
			10
		],
		androidConstant: ANDROID_CONSTANTS.TOGGLE_OFF,
		semHint: SEM_HINTS.MICRO,
		composition: [{
			p: "TICK",
			s: .52,
			d: 0
		}, {
			p: "LOW_TICK",
			s: .26,
			d: 28
		}],
		ios: {
			intensity: .44,
			sharpness: .52
		},
		foley: {
			freq: 1520,
			freqTo: 980,
			dur: .016,
			q: 10,
			gain: .024
		}
	},
	wave: {
		rank: 3,
		minGapMs: 180,
		web: [
			10,
			40,
			16
		],
		androidConstant: ANDROID_CONSTANTS.GESTURE_START,
		semHint: SEM_HINTS.SETTLE,
		composition: [{
			p: "QUICK_RISE",
			s: .44,
			d: 0
		}, {
			p: "LOW_TICK",
			s: .28,
			d: 18
		}],
		ios: {
			intensity: .48,
			sharpness: .32,
			continuous: true,
			durMs: 180
		},
		foley: {
			freq: 320,
			freqTo: 640,
			dur: .08,
			q: 5,
			gain: .026
		}
	},
	land: {
		rank: 4,
		minGapMs: 90,
		web: 22,
		androidConstant: ANDROID_CONSTANTS.GESTURE_END,
		semHint: SEM_HINTS.SETTLE,
		composition: [{
			p: "TICK",
			s: .5,
			d: 0
		}, {
			p: "THUD",
			s: .62,
			d: 12
		}],
		ios: {
			intensity: .66,
			sharpness: .46
		},
		foley: {
			freq: 520,
			freqTo: 880,
			dur: .024,
			q: 8,
			gain: .032
		}
	},
	release: {
		rank: 4,
		minGapMs: 80,
		web: [
			24,
			60,
			12
		],
		androidConstant: ANDROID_CONSTANTS.GESTURE_THRESHOLD_DEACTIVATE,
		semHint: SEM_HINTS.MICRO,
		composition: [{
			p: "QUICK_FALL",
			s: .56,
			d: 0
		}, {
			p: "LOW_TICK",
			s: .26,
			d: 24
		}],
		ios: {
			intensity: .52,
			sharpness: .36
		},
		foley: {
			freq: 920,
			freqTo: 420,
			dur: .022,
			q: 7,
			gain: .03
		}
	},
	press: {
		rank: 5,
		minGapMs: 100,
		web: 35,
		androidConstant: ANDROID_CONSTANTS.GESTURE_THRESHOLD_ACTIVATE,
		semHint: SEM_HINTS.PRESS,
		composition: [{
			p: "CLICK",
			s: .86,
			d: 0
		}, {
			p: "THUD",
			s: .44,
			d: 14
		}],
		ios: {
			intensity: .82,
			sharpness: .74
		},
		foley: {
			freq: 680,
			freqTo: 1280,
			dur: .02,
			q: 10,
			gain: .04
		}
	},
	keep: {
		rank: 6,
		minGapMs: 100,
		web: [
			16,
			60,
			30
		],
		androidConstant: ANDROID_CONSTANTS.CONFIRM,
		semHint: SEM_HINTS.PRESS,
		composition: [{
			p: "CLICK",
			s: .56,
			d: 0
		}, {
			p: "CLICK",
			s: .92,
			d: 48
		}],
		ios: {
			intensity: .88,
			sharpness: .86
		},
		foley: {
			freq: 880,
			freqTo: 1320,
			dur: .028,
			q: 12,
			gain: .038
		}
	},
	error: {
		rank: 6,
		minGapMs: 120,
		web: [
			12,
			40,
			12,
			40,
			12
		],
		androidConstant: ANDROID_CONSTANTS.REJECT,
		semHint: SEM_HINTS.PRESS,
		composition: [
			{
				p: "CLICK",
				s: .72,
				d: 0
			},
			{
				p: "CLICK",
				s: .72,
				d: 36
			},
			{
				p: "THUD",
				s: .86,
				d: 36
			}
		],
		ios: {
			intensity: .9,
			sharpness: .62
		},
		foley: {
			freq: 210,
			freqTo: 165,
			dur: .045,
			q: 4,
			gain: .042
		}
	}
});
var ALIAS = Object.freeze({
	tick: "micro",
	select: "touch",
	cancel: "release"
});
var PRIM_MS = Object.freeze({
	CLICK: 20,
	TICK: 20,
	LOW_TICK: 20,
	QUICK_FALL: 100,
	SPIN: 130,
	QUICK_RISE: 150,
	THUD: 300,
	SLOW_RISE: 500
});
var clamp = (x, a, b) => x < a ? a : x > b ? b : x;
var spanOf = (p) => (Array.isArray(p) ? p.reduce((a, b) => a + b, 0) : p) + 20;
var nativeSpanOf = (comp) => comp.reduce((t, s) => t + (PRIM_MS[s.primitive] ?? 20) + s.delayMs, 0) + 16;
function buildHapticEvent(kind = "touch", opts = {}) {
	const k = ALIAS[kind] ?? (HAPTIC_VOCAB[kind] ? kind : "touch");
	const spec = HAPTIC_VOCAB[k];
	const velocity = clamp(Number(opts.velocity) || 0, 0, 1);
	const intensity = clamp((Number.isFinite(opts.intensity) ? opts.intensity : 1) * (1 + .18 * velocity), .15, 1.35);
	const pitch = clamp((Number.isFinite(opts.pitch) ? opts.pitch : 1) * (1 + .22 * velocity), .6, 1.8);
	const composition = spec.composition.slice(0, 10).map((step) => ({
		primitive: step.p,
		scale: +clamp(step.s * intensity, .05, 1).toFixed(3),
		delayMs: Math.max(0, Math.min(1e3, Math.round(step.d * (1 - .18 * velocity))))
	}));
	const ios = {
		...spec.ios,
		intensity: +clamp(spec.ios.intensity * intensity, .05, 1).toFixed(3),
		sharpness: +clamp(spec.ios.sharpness * (1 + .14 * velocity), .05, 1).toFixed(3)
	};
	const foley = spec.foley ? {
		...spec.foley,
		freq: Math.round(spec.foley.freq * pitch),
		...spec.foley.freqTo ? { freqTo: Math.round(spec.foley.freqTo * pitch) } : {},
		gain: +(spec.foley.gain * clamp(intensity, .35, 1.2)).toFixed(4)
	} : null;
	return {
		kind: k,
		rank: spec.rank,
		minGapMs: spec.minGapMs,
		spanMs: spanOf(spec.web),
		nativeSpanMs: nativeSpanOf(composition),
		velocity: +velocity.toFixed(3),
		intensity: +clamp(intensity, .05, 1).toFixed(3),
		androidConstant: spec.androidConstant,
		semHint: spec.semHint,
		composition,
		ios,
		web: spec.web,
		foley
	};
}
function stickySnap(raw, notches = [
	0,
	25,
	50,
	75,
	100
], radius = 2.5) {
	for (const n of notches) if (Math.abs(raw - n) <= radius) return {
		value: n,
		snapped: true,
		notch: n
	};
	return {
		value: raw,
		snapped: false,
		notch: null
	};
}
function createFoleySynth(win) {
	let ctx = null;
	if (win?.document?.addEventListener) win.document.addEventListener("visibilitychange", () => {
		if (win.document.hidden && ctx?.state === "running") ctx.suspend().catch(() => {});
	});
	const ensure = () => {
		if (ctx) {
			if (ctx.state === "suspended") ctx.resume().catch(() => {});
			return ctx;
		}
		const AC = win?.AudioContext || win?.webkitAudioContext;
		if (!AC) return null;
		try {
			ctx = new AC({ latencyHint: "interactive" });
		} catch {
			try {
				ctx = new AC();
			} catch {
				return null;
			}
		}
		return ctx;
	};
	return { play(f) {
		if (!f) return false;
		const ac = ensure();
		if (!ac || ac.state !== "running") return false;
		const t0 = ac.currentTime, dur = Math.max(.004, f.dur);
		const osc = ac.createOscillator(), filter = ac.createBiquadFilter(), g = ac.createGain();
		osc.type = "triangle";
		osc.frequency.setValueAtTime(f.freq, t0);
		if (f.freqTo) osc.frequency.exponentialRampToValueAtTime(Math.max(40, f.freqTo), t0 + dur);
		filter.type = "bandpass";
		filter.frequency.setValueAtTime(f.freqTo ? (f.freq + f.freqTo) * .5 : f.freq, t0);
		filter.Q.setValueAtTime(f.q ?? 8, t0);
		g.gain.setValueAtTime(1e-4, t0);
		g.gain.linearRampToValueAtTime(f.gain, t0 + .0012);
		g.gain.exponentialRampToValueAtTime(1e-4, t0 + dur);
		osc.connect(filter);
		filter.connect(g);
		g.connect(ac.destination);
		osc.start(t0);
		osc.stop(t0 + dur + .004);
		return true;
	} };
}
function createHapticEngine({ now = () => typeof performance !== "undefined" ? performance.now() : Date.now(), win = typeof window !== "undefined" ? window : null, nav = typeof navigator !== "undefined" ? navigator : null, iosTick = null, soundFeel = false, isAudioPlaying = () => false, foleySynth = null } = {}) {
	let lastT = -1e9, lastR = -1, lastS = 0;
	const lastByKind = /* @__PURE__ */ new Map();
	let soundOn = !!soundFeel;
	let audioBusy = isAudioPlaying;
	const synth = foleySynth ?? (win ? createFoleySynth(win) : null);
	function dispatchNative(ev) {
		if (!win) return null;
		try {
			if (typeof win.__atlasHaptics?.play === "function") {
				win.__atlasHaptics.play(ev);
				return "atlasBridge";
			}
			if (typeof win.AndroidHaptics?.play === "function") {
				win.AndroidHaptics.play(JSON.stringify(ev));
				return "androidBridge";
			}
			if (typeof win.webkit?.messageHandlers?.haptics?.postMessage === "function") {
				win.webkit.messageHandlers.haptics.postMessage(ev);
				return "iosBridge";
			}
		} catch {}
		return null;
	}
	function trigger(kind = "touch", opts = {}) {
		const ev = buildHapticEvent(kind, opts);
		const t = now();
		if (t - lastT < lastS && ev.rank <= lastR) return {
			played: false,
			reason: "preempted",
			event: ev
		};
		const prevK = lastByKind.get(ev.kind) ?? -1e9;
		const minGap = opts.velocity ? Math.max(18, Math.round(ev.minGapMs * (1 - .28 * ev.velocity))) : ev.minGapMs;
		if (t - prevK < minGap) return {
			played: false,
			reason: "refractory",
			event: ev
		};
		lastT = t;
		lastR = ev.rank;
		lastByKind.set(ev.kind, t);
		let foleyPlayed = false;
		if (soundOn && ev.foley && !audioBusy?.() && (!nav?.userActivation || nav.userActivation.hasBeenActive)) foleyPlayed = !!synth?.play(ev.foley);
		const bridge = dispatchNative(ev);
		lastS = bridge ? ev.nativeSpanMs : ev.spanMs;
		if (bridge) return {
			played: true,
			channel: bridge,
			foley: foleyPlayed,
			event: ev
		};
		if (nav?.userActivation && !nav.userActivation.hasBeenActive) return {
			played: foleyPlayed,
			channel: foleyPlayed ? "foley" : "blocked-activation",
			foley: foleyPlayed,
			event: ev
		};
		if (typeof nav?.vibrate === "function") {
			try {
				nav.vibrate(ev.web);
			} catch {}
			return {
				played: true,
				channel: "web-vibrate",
				foley: foleyPlayed,
				event: ev
			};
		}
		if (iosTick) {
			try {
				iosTick();
			} catch {}
			return {
				played: true,
				channel: "ios-switch",
				foley: foleyPlayed,
				event: ev
			};
		}
		return {
			played: foleyPlayed,
			channel: foleyPlayed ? "foley" : "noop",
			foley: foleyPlayed,
			event: ev
		};
	}
	return {
		trigger,
		setSoundFeel(v) {
			soundOn = !!v;
		},
		get soundFeel() {
			return soundOn;
		},
		setAudioPlayingFn(fn) {
			if (typeof fn === "function") audioBusy = fn;
		},
		reset() {
			lastT = -1e9;
			lastR = -1;
			lastS = 0;
			lastByKind.clear();
		}
	};
}
// node_modules/atlas-engine/src/ui/gestures.js
var gestures_exports = /* @__PURE__ */ __exportAll({ haptic: () => haptic });
var FORCE = .22;
var ios = (() => {
	if (typeof document === "undefined" || typeof navigator !== "undefined" && navigator.vibrate) return null;
	const label = document.createElement("label"), input = document.createElement("input");
	input.type = "checkbox";
	input.setAttribute("switch", "");
	label.append(input);
	label.style.cssText = "position:fixed;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;left:-9px;top:0";
	document.body.append(label);
	return label;
})();
var engine = createHapticEngine({
	iosTick: ios ? () => ios.click() : null,
	soundFeel: false
});
function haptic(kind = "touch", opts) {
	return engine.trigger(kind, opts);
}
function setSoundFeel(on) {
	engine.setSoundFeel(on);
}
function getSoundFeel() {
	return engine.soundFeel;
}
function setHapticAudioGuard(fn) {
	engine.setAudioPlayingFn(fn);
}
var ring = typeof document !== "undefined" ? Object.assign(document.createElement("div"), { className: "press" }) : null;
if (ring) {
	ring.setAttribute("aria-hidden", "true");
	document.body.append(ring);
}
var armHapticT = 0;
var pressRing = {
	arm(x, y, color) {
		if (!ring) return;
		clearTimeout(armHapticT);
		ring.style.translate = `${x}px ${y}px`;
		if (color) ring.style.setProperty("--c", color);
		ring.classList.remove("on", "out");
		ring.offsetWidth;
		ring.classList.add("arm");
		armHapticT = setTimeout(() => {
			armHapticT = 0;
			haptic("arm", { intensity: .72 });
		}, 130);
	},
	fire(color) {
		clearTimeout(armHapticT);
		armHapticT = 0;
		if (!ring) return;
		if (color) ring.style.setProperty("--c", color);
		ring.classList.add("on");
	},
	move(x, y) {
		if (ring) ring.style.translate = `${x}px ${y}px`;
	},
	pulse(k) {
		if (ring) ring.style.scale = (1 + .22 * k).toFixed(3);
	},
	hide() {
		clearTimeout(armHapticT);
		armHapticT = 0;
		if (!ring) return;
		ring.classList.remove("arm", "on");
		ring.classList.add("out");
		ring.style.scale = "";
	}
};
function pressable(root, sel, { onFire, onEnd, color, fireHaptic = "press" }) {
	let p = null, swallow = false;
	const clear = () => {
		clearTimeout(p?.t);
		clearTimeout(p?.a);
	};
	const fire = () => {
		if (!p || p.on) return;
		p.on = true;
		swallow = true;
		haptic(fireHaptic);
		pressRing.fire(color?.(p.el));
		onFire?.(p.el, p.e);
	};
	root.addEventListener("pointerdown", (e) => {
		swallow = false;
		const el = e.target.closest(sel);
		if (!el || e.button > 0 || e.target.closest("[data-heart], input")) return;
		p = {
			el,
			e,
			x: e.clientX,
			y: e.clientY,
			p0: e.pressure,
			on: false
		};
		p.a = setTimeout(() => p && pressRing.arm(p.x, p.y, color?.(el)), 110);
		p.t = setTimeout(fire, 420);
	});
	root.addEventListener("pointermove", (e) => {
		if (!p) return;
		if (p.on) {
			pressRing.move(e.clientX, e.clientY);
			return;
		}
		if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > 8) {
			clear();
			pressRing.hide();
			p = null;
			return;
		}
		if (e.pointerType !== "mouse" && p.p0 > 0 && e.pressure - p.p0 > .22) {
			clear();
			fire();
		}
	});
	const up = (e) => {
		if (!p) return;
		clear();
		const was = p;
		p = null;
		pressRing.hide();
		if (was.on) onEnd?.(was.el, e, e.type === "pointercancel");
	};
	root.addEventListener("pointerup", up);
	root.addEventListener("pointercancel", up);
	root.addEventListener("click", (e) => {
		if (swallow) {
			swallow = false;
			e.stopPropagation();
			e.preventDefault();
		}
	}, true);
	root.addEventListener("contextmenu", (e) => {
		if (e.target.closest(sel)) e.preventDefault();
	});
}
export { pressRing as a, setSoundFeel as c, haptic as i, stickySnap as l, gestures_exports as n, pressable as o, getSoundFeel as r, setHapticAudioGuard as s, FORCE as t };
