import "./modulepreload-polyfill-DIeKMq_K.js";
import { a as pressRing, c as setSoundFeel, i as haptic, l as stickySnap, o as pressable, r as getSoundFeel, s as setHapticAudioGuard } from "./gestures-vLfyYed8.js";
import { n as buildLensAdapter, r as buildLensItems } from "./adapter-Dp7LpBPQ.js";
// node_modules/atlas-engine/src/core/layout.js
var TAU$2 = Math.PI * 2;
var LAYOUT = Object.freeze({
	rows: 7,
	spacing: 15,
	gapTop: 5,
	gapMid: 1.4,
	minR: 240,
	share: "count",
	squeeze: .62
});
var nameOf = (t) => t.name ?? t.title ?? t.id;
var byRank = (x, y) => (x[2] ?? 0) - (y[2] ?? 0) || String(x[0]).localeCompare(String(y[0]));
var defaultOrder = (a, b) => (a.sort ?? 999) - (b.sort ?? 999) || String(nameOf(a)).localeCompare(String(nameOf(b)));
function buildHierarchy(items, { pathOf, leafOrder = defaultOrder, title = "Atlas" } = {}) {
	const root = {
		id: "root",
		level: 0,
		name: title,
		children: [],
		a: 0,
		x: 0,
		y: 0
	};
	const byId = /* @__PURE__ */ new Map([["root", root]]);
	const node = (id, level, name, parent, extra) => {
		let n = byId.get(id);
		if (!n) {
			n = {
				id,
				level,
				name,
				parent,
				children: [],
				...extra
			};
			byId.set(id, n);
			parent.children.push(n);
		}
		return n;
	};
	const groups = /* @__PURE__ */ new Map();
	for (const t of items) {
		const p = pathOf(t), k = p.map((s) => s[0]).join("|");
		if (!groups.has(k)) groups.set(k, {
			p,
			list: []
		});
		groups.get(k).list.push(t);
	}
	const ordered = [...groups.values()].sort((x, y) => byRank(x.p[0], y.p[0]) || byRank(x.p[1], y.p[1]) || byRank(x.p[2], y.p[2]));
	const wedges = [];
	for (const { p: [a, b, c], list } of ordered) {
		const top = a[0], tint = b[3];
		const fn = node("f:" + top, 1, a[1], root, { top });
		const fa = node(`a:${top}:${b[0]}`, 2, b[1], fn, {
			top,
			mid: b[0],
			tint
		});
		const st = node(`s:${top}:${b[0]}:${c[0]}`, 3, c[1], fa, {
			top,
			mid: b[0],
			group: c[0],
			tint
		});
		list.sort(leafOrder);
		st.items = list;
		wedges.push(st);
	}
	return {
		root,
		byId,
		wedges
	};
}
function spread1D(xs, gap) {
	const n = xs.length;
	if (n <= 1) return xs.slice();
	const out = xs.slice();
	for (let pass = 0; pass < 8; pass++) for (let i = 1; i < n; i++) if (out[i] - out[i - 1] < gap) {
		const m = (out[i] + out[i - 1]) / 2;
		out[i - 1] = m - gap / 2;
		out[i] = m + gap / 2;
	}
	const mean0 = xs.reduce((a, b) => a + b, 0) / n, mean1 = out.reduce((a, b) => a + b, 0) / n;
	return out.map((v) => v + (mean0 - mean1));
}
function radialLayout(items, { pathOf, leafOrder = defaultOrder, title = "Atlas", ...o } = {}) {
	const { rows: ROWS, spacing: SPACING, gapTop, gapMid, minR, share, squeeze } = {
		...LAYOUT,
		...o
	};
	if (![
		"count",
		"sqrt",
		"equal"
	].includes(share)) throw new Error(`layout.share must be count, sqrt or equal, not ${share}`);
	const { root, byId, wedges } = buildHierarchy(items, {
		pathOf,
		leafOrder,
		title
	});
	const per = /* @__PURE__ */ new Map();
	let last = null;
	for (const st of wedges) {
		st.cols = Math.max(1, Math.ceil(st.items.length / ROWS));
		per.set(st.top, (per.get(st.top) ?? 0) + st.cols + (st.top !== last ? gapTop : gapMid));
		last = st.top;
	}
	const slots = [...per.values()].reduce((a, b) => a + b, 0);
	const weight = (n) => share === "equal" ? 1 : share === "sqrt" ? Math.sqrt(n) : n, W = [...per.values()].reduce((a, n) => a + weight(n), 0) || 1;
	const stepOf = new Map([...per].map(([k, n]) => [k, TAU$2 * weight(n) / W / n]));
	const step = TAU$2 / Math.max(slots, 1), tight = Math.min(step, ...stepOf.values());
	const R4 = Math.max(minR, slots * SPACING / TAU$2, SPACING * squeeze / (tight || step));
	const radii = [
		0,
		R4 * .3,
		R4 * .55,
		R4 * .8,
		R4
	];
	const leaves = [];
	let at = -Math.PI / 2;
	last = null;
	for (const st of wedges) {
		const sp = stepOf.get(st.top) ?? step;
		at += (st.top !== last ? gapTop : gapMid) * sp;
		last = st.top;
		st.step = sp;
		st.a0 = at;
		st.a1 = st.a0 + (st.cols - 1) * sp;
		st.items.forEach((t, k) => {
			const row = Math.floor(k / st.cols), col = k % st.cols, a = st.a0 + col * sp, r = R4 + 14 + row * SPACING * .92;
			const leaf = {
				id: t.id,
				level: 4,
				name: nameOf(t),
				t,
				parent: st,
				children: [],
				top: st.top,
				tint: st.tint,
				a,
				r,
				x: Math.cos(a) * r,
				y: Math.sin(a) * r
			};
			byId.set(t.id, leaf);
			st.children.push(leaf);
			leaves.push(leaf);
		});
		st.rm = R4 + 14 + (Math.ceil(st.items.length / st.cols) - 1) * SPACING * .46;
		at += st.cols * sp;
	}
	const angle = (n) => n.level === 4 ? n.a : n.level === 3 ? (n.a0 + n.a1) / 2 : (angle(n.children[0]) + angle(n.children[n.children.length - 1])) / 2;
	for (const n of byId.values()) if (n.level > 0 && n.level < 4) {
		n.a = angle(n);
		n.x = Math.cos(n.a) * radii[n.level];
		n.y = Math.sin(n.a) * radii[n.level];
	}
	const outer = R4 + 14 + ROWS * SPACING;
	return {
		mode: "radial",
		root,
		byId,
		leaves,
		wedges,
		R4,
		radii,
		step,
		share,
		outer,
		bounds: {
			x0: -outer,
			y0: -outer,
			x1: outer,
			y1: outer
		}
	};
}
function treeLayout(items, { pathOf, leafOrder = defaultOrder, title = "Atlas", cardW = 64, cardH = 80, cardGap = 12 } = {}) {
	const { root, byId, wedges } = buildHierarchy(items, {
		pathOf,
		leafOrder,
		title
	});
	const leaves = [];
	for (const st of wedges) for (const t of st.items) {
		const leaf = {
			id: t.id,
			level: 4,
			name: nameOf(t),
			t,
			parent: st,
			children: [],
			top: st.top,
			tint: st.tint,
			a: Math.PI / 2,
			r: 0,
			x: 0,
			y: 0,
			cardW,
			cardH
		};
		byId.set(t.id, leaf);
		st.children.push(leaf);
		leaves.push(leaf);
	}
	const N = leaves.length;
	const cols = Math.max(4, Math.min(18, Math.ceil(Math.sqrt(Math.max(1, N) * 2.1))));
	const rows = Math.max(1, Math.ceil(N / cols));
	const cellX = cardW + cardGap, cellY = cardH + cardGap;
	const wallW = Math.max(760, (Math.min(N, cols) - 1) * cellX + cardW);
	const staggerWedges = wedges.length > 12;
	const y1 = -300, y2 = -130, y3a = 55, y3b = staggerWedges ? 165 : 55, y4 = staggerWedges ? 330 : 225;
	root.x = 0;
	root.y = -420;
	root.a = -Math.PI / 2;
	leaves.forEach((leaf, i) => {
		const col = Math.floor(i / rows), row = i % rows;
		leaf.x = -((Math.max(1, Math.ceil(N / rows)) - 1) * cellX) / 2 + col * cellX;
		leaf.y = y4 + row * cellY + (col % 2 ? cellY * .14 : 0);
		leaf.r = Math.hypot(leaf.x, leaf.y);
		leaf.a = Math.atan2(leaf.y, leaf.x);
	});
	const wSpan = Math.max(wallW, wedges.length * (staggerWedges ? 64 : 112));
	const wXs = spread1D(wedges.map((st, i) => {
		const avg = st.children.length ? st.children.reduce((s, c) => s + c.x, 0) / st.children.length : 0;
		const even = wedges.length > 1 ? -wSpan / 2 + i / (wedges.length - 1) * wSpan : 0;
		return .45 * avg + .55 * even;
	}), staggerWedges ? 62 : 106);
	wedges.forEach((st, i) => {
		st.x = wXs[i];
		st.y = staggerWedges && i % 2 ? y3b : y3a;
		st.a = Math.PI / 2;
		st.a0 = 0;
		st.a1 = 0;
		st.step = .05;
		st.rm = st.y;
	});
	const doms = root.children.flatMap((op) => op.children);
	const dXs = spread1D(doms.map((d) => d.children.reduce((s, c) => s + c.x, 0) / Math.max(1, d.children.length)), 114);
	doms.forEach((d, i) => {
		d.x = dXs[i];
		d.y = y2;
		d.a = Math.PI / 2;
	});
	const ops = root.children;
	const oXs = spread1D(ops.map((op) => op.children.reduce((s, c) => s + c.x, 0) / Math.max(1, op.children.length)), Math.max(210, wSpan / Math.max(1, ops.length + .5)));
	ops.forEach((op, i) => {
		op.x = oXs[i];
		op.y = y1;
		op.a = -Math.PI / 2;
	});
	let x0 = 1e400, y0 = 1e400, x1 = -1e400, y1b = -1e400;
	for (const n of byId.values()) {
		if (n.level === 0) continue;
		const hw = n.level === 4 ? cardW / 2 + 12 : 64, hh = n.level === 4 ? cardH / 2 + 16 : 44;
		x0 = Math.min(x0, n.x - hw);
		x1 = Math.max(x1, n.x + hw);
		y0 = Math.min(y0, n.y - hh);
		y1b = Math.max(y1b, n.y + hh);
	}
	if (!isFinite(x0)) {
		x0 = -400;
		x1 = 400;
		y0 = -300;
		y1b = 400;
	}
	const outer = Math.max(Math.abs(x0), Math.abs(x1), Math.abs(y0), Math.abs(y1b), 420);
	const bands = [
		{
			level: 1,
			y: y1
		},
		{
			level: 2,
			y: y2
		},
		{
			level: 3,
			y: y3a
		},
		{
			level: 4,
			y: y4 - cardH / 2 - 22
		}
	];
	return {
		mode: "tree",
		root,
		byId,
		leaves,
		wedges,
		R4: outer * .72,
		radii: [
			0,
			200,
			400,
			600,
			outer
		],
		step: .05,
		share: "count",
		outer,
		cardW,
		cardH,
		bands,
		bounds: {
			x0,
			y0,
			x1,
			y1: y1b
		}
	};
}
function wallLayout(items, { pathOf, leafOrder = defaultOrder, title = "Atlas", cardW = 86, cardH = 108, cardGap = 16 } = {}) {
	const { root, byId, wedges } = buildHierarchy(items, {
		pathOf,
		leafOrder,
		title
	});
	const leaves = [];
	for (const st of wedges) for (const t of st.items) {
		const leaf = {
			id: t.id,
			level: 4,
			name: nameOf(t),
			t,
			parent: st,
			children: [],
			top: st.top,
			tint: st.tint,
			a: 0,
			r: 0,
			x: 0,
			y: 0,
			cardW,
			cardH
		};
		byId.set(t.id, leaf);
		st.children.push(leaf);
		leaves.push(leaf);
	}
	const N = leaves.length;
	const cols = Math.max(3, Math.min(12, Math.round(Math.sqrt(Math.max(1, N) * 1.45))));
	const rows = Math.max(1, Math.ceil(N / cols));
	const cellX = cardW + cardGap, cellY = cardH + cardGap;
	const gridW = (Math.min(Math.max(1, N), cols) - 1) * cellX;
	const gridH = (rows - 1) * cellY;
	leaves.forEach((leaf, i) => {
		const col = i % cols, row = Math.floor(i / cols);
		leaf.x = -gridW / 2 + col * cellX + 120;
		leaf.y = -gridH / 2 + row * cellY + (col % 2 ? 18 : 0);
		leaf.r = Math.hypot(leaf.x, leaf.y);
		leaf.a = Math.atan2(leaf.y, leaf.x);
	});
	const wallLeft = leaves.length ? Math.min(...leaves.map((l) => l.x)) - cardW / 2 : -300;
	const x3 = wallLeft - 115, x2 = wallLeft - 245, x1 = wallLeft - 385;
	const railH = Math.max(gridH, wedges.length * 42, 480);
	root.x = x1 - 110;
	root.y = 0;
	root.a = Math.PI;
	wedges.forEach((st, i) => {
		st.x = x3;
		st.y = wedges.length > 1 ? -railH / 2 + i / (wedges.length - 1) * railH : 0;
		st.a = Math.PI;
		st.a0 = 0;
		st.a1 = 0;
		st.step = .05;
		st.rm = st.y;
	});
	const doms = root.children.flatMap((op) => op.children);
	const dYs = spread1D(doms.map((d) => d.children.reduce((s, c) => s + c.y, 0) / Math.max(1, d.children.length)), 48);
	doms.forEach((d, i) => {
		d.x = x2;
		d.y = dYs[i];
		d.a = Math.PI;
	});
	const ops = root.children;
	const oYs = spread1D(ops.map((op) => op.children.reduce((s, c) => s + c.y, 0) / Math.max(1, op.children.length)), 96);
	ops.forEach((op, i) => {
		op.x = x1;
		op.y = oYs[i];
		op.a = Math.PI;
	});
	let x0 = 1e400, y0 = 1e400, x1b = -1e400, y1b = -1e400;
	for (const n of byId.values()) {
		if (n.level === 0) continue;
		const hw = n.level === 4 ? cardW / 2 + 12 : n.level === 1 ? 160 : 88, hh = n.level === 4 ? cardH / 2 + 16 : 36;
		x0 = Math.min(x0, n.x - hw);
		x1b = Math.max(x1b, n.x + hw);
		y0 = Math.min(y0, n.y - hh);
		y1b = Math.max(y1b, n.y + hh);
	}
	if (!isFinite(x0)) {
		x0 = -400;
		x1b = 400;
		y0 = -300;
		y1b = 300;
	}
	const outer = Math.max(Math.abs(x0), Math.abs(x1b), Math.abs(y0), Math.abs(y1b), 420);
	return {
		mode: "wall",
		root,
		byId,
		leaves,
		wedges,
		R4: outer * .72,
		radii: [
			0,
			200,
			400,
			600,
			outer
		],
		step: .05,
		share: "count",
		outer,
		cardW,
		cardH,
		bounds: {
			x0,
			y0,
			x1: x1b,
			y1: y1b
		}
	};
}
function atlasLayout(items, { mode = "radial", ...opts } = {}) {
	if (mode === "tree") return treeLayout(items, opts);
	if (mode === "wall") return wallLayout(items, opts);
	return radialLayout(items, opts);
}
// node_modules/atlas-engine/src/core/color.js
var clamp$2 = (x, a, b) => Math.max(a, Math.min(b, x));
var parse = (c) => {
	let m = /^#([0-9a-f]{6})$/i.exec(c);
	if (m) {
		const v = parseInt(m[1], 16);
		return [
			v >> 16,
			v >> 8 & 255,
			v & 255
		];
	}
	m = /^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/.exec(c);
	if (m) return m.slice(1).map(Number);
	m = /^hsl\(([\d.]+),\s*([\d.]+)%,\s*([\d.]+)%\)$/.exec(c);
	if (m) return {
		h: +m[1],
		s: +m[2],
		l: +m[3]
	};
	return null;
};
function shade(c, [dh, dl] = [0, 0]) {
	let v = parse(c);
	if (!v) return c;
	if (Array.isArray(v)) {
		const [r, g, b] = v.map((x) => x / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
		const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
		v = {
			h: (!d ? 0 : mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60,
			s: s * 100,
			l: l * 100
		};
	}
	return `hsl(${Math.round((v.h + dh + 360) % 360)},${Math.round(v.s)}%,${Math.round(clamp$2(v.l + dl, 18, 88))}%)`;
}
Object.freeze({
	coolWarm: [
		[
			64,
			120,
			220
		],
		[
			95,
			211,
			220
		],
		[
			236,
			232,
			223
		],
		[
			244,
			178,
			90
		],
		[
			234,
			92,
			84
		]
	],
	darkLight: [
		[
			110,
			70,
			40
		],
		[
			196,
			132,
			60
		],
		[
			240,
			214,
			150
		],
		[
			220,
			246,
			255
		]
	],
	quietLoud: [
		[
			70,
			92,
			110
		],
		[
			95,
			211,
			220
		],
		[
			255,
			214,
			102
		],
		[
			255,
			110,
			150
		]
	]
});
var ramp = (stops, x) => {
	x = clamp$2(x, 0, 1) * (stops.length - 1);
	const i = Math.min(stops.length - 2, Math.floor(x)), k = x - i, a = stops[i], b = stops[i + 1];
	return `rgb(${a.map((v, j) => Math.round(v + (b[j] - v) * k)).join(",")})`;
};
var quant = (x) => Math.round(clamp$2(x, 0, 1) * 10) / 10;
// node_modules/atlas-engine/src/core/motion.js
var TAU$1 = Math.PI * 2;
var frac$1 = (x) => x - Math.floor(x);
var smooth = (x) => x * x * (3 - 2 * x);
var att = (ph, A, d) => {
	const p = frac$1(ph + A);
	return p < A ? smooth(p / A) : Math.exp(-(p - A) * d);
};
var TUFT = Object.freeze({
	hz: 2.2,
	zeta: .32,
	gain: 14
});
function tuft(s, k, da, dt, hz = TUFT.hz, zeta = TUFT.zeta) {
	if (!s) return {
		y: k,
		v: 0,
		a: da,
		va: 0,
		spread: 0
	};
	const w = TAU$1 * hz, c = 2 * zeta * w, t = Math.min(Math.max(dt, 0), .1), n = Math.ceil(t / .004), h = n ? t / n : 0;
	for (let j = 0; j < n; j++) {
		s.v += (w * w * (k - s.y) - c * s.v) * h;
		s.y += s.v * h;
		s.va += (w * w * (da - s.a) - c * s.va) * h;
		s.a += s.va * h;
	}
	const e = TUFT.gain * (s.y - k);
	s.spread = Math.max(-.3, Math.min(1, (e < 0 ? e / 2 : e) + 6 * Math.abs(s.a - da)));
	return s;
}
var zoomDamp = (s, fit = .12) => {
	if (s <= fit) return 1;
	const fade = s <= .95 ? 1 : Math.max(0, 1 - Math.log(s / .95) / Math.log(2.6 / .95));
	return (fit / s) ** 1.5 * fade;
};
function seedOf(id) {
	let h = 0x811c9dc5;
	for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
	return (h >>> 0) / 4294967296;
}
// node_modules/atlas-engine/src/render/dance.js
var REST = Object.freeze({
	k: 1,
	da: 0,
	spread: 0,
	hop: 0,
	jit: 0,
	tw: 0,
	open: 0
});
var frac = (x) => x - Math.floor(x);
var attOf = (tune) => .045 * (tune.bpm > 0 ? Math.min(tune.bpm, 400) : 100) / 60;
function pose(lens, gid, gi, pos, tune = {}) {
	if (gid === "none" || !Number.isFinite(pos)) return REST;
	const e = Math.max(0, Math.min(1, tune.e ?? 1)), acc = tune.acc ?? .65, kick = att(frac(pos), attOf(tune), 6) * acc;
	return {
		...REST,
		k: 1 + (.015 + .05 * e) * kick,
		tw: .3 * e * kick
	};
}
function tuftOf(lens, gid, gi, bpm) {
	return {
		hz: Math.min(3.6, Math.max(1.2, 1.32 * (bpm > 0 ? Math.min(bpm, 200) : 100) / 60)),
		zeta: TUFT.zeta + .1
	};
}
// node_modules/atlas-engine/src/render/atlas.js
var DOT = 4.4;
var LOOK_R = 1560;
var TAU = Math.PI * 2;
var C2D = globalThis.CanvasRenderingContext2D?.prototype;
if (C2D && !C2D.roundRect) C2D.roundRect = function(x, y, w, h, r) {
	r = Math.min(+r || 0, w / 2, h / 2);
	this.moveTo(x + r, y);
	this.arcTo(x + w, y, x + w, y + h, r);
	this.arcTo(x + w, y + h, x, y + h, r);
	this.arcTo(x, y + h, x, y, r);
	this.arcTo(x, y, x + w, y, r);
	this.closePath();
};
var easeIO = (x) => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
var easeOutBack = (x) => {
	return 1 + 2.4 * Math.pow(x - 1, 3) + 1.4 * Math.pow(x - 1, 2);
};
var clamp$1 = (x, a, b) => Math.max(a, Math.min(b, x));
var reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
function layout(items, org = null, leafOrder, title = "Atlas", opts = {}, mode = "radial") {
	if (!org) {
		const g = atlasLayout([], {
			pathOf: () => [],
			title,
			mode,
			...opts
		});
		g.styles = g.wedges;
		g.colors = null;
		return g;
	}
	const g = atlasLayout(items, {
		pathOf: org.path,
		leafOrder,
		title,
		mode,
		...opts
	});
	g.styles = g.wedges;
	g.colors = org.byId;
	return g;
}
var GROUPS = 16;
var rowOff = (n) => n.parent?.rm && n.r ? (n.r - n.parent.rm) * ((n.pr ?? Math.hypot(n.px ?? n.x, n.py ?? n.y)) / n.r) : 0;
function glDance(gl) {
	const sh = (type, src) => {
		const s = gl.createShader(type);
		gl.shaderSource(s, src);
		gl.compileShader(s);
		return s;
	};
	const pr = gl.createProgram();
	gl.attachShader(pr, sh(gl.VERTEX_SHADER, `precision highp float;
attribute vec4 p; attribute vec4 c; attribute vec4 q; // q: undanced parent x, y; group index; offset from the tuft's middle row
uniform vec4 m; uniform vec2 u; uniform vec4 A[${GROUPS}]; uniform vec4 B[${GROUPS}]; uniform vec4 C[${GROUPS}]; uniform float dpos;
varying float r; varying vec4 col;
const float TAU = 6.2831853;
float rnd(float s, float n) { return fract(sin(s * 9301.17 + n * 49.297) * 43758.5453); }
float wrp(float d) { return d - TAU * floor(d / TAU + 0.5); }
void main() {
  int i = int(q.z); vec4 P = A[i], Q = B[i], T = C[i]; // P: k, da, spread, ac; Q: hop, jit, tw, step; T: the tuft's k, da, stretch
  // dance.js tufts: rows spread about the tuft's middle row, columns about the stalk's angle (as atlas.js place())
  float a0 = atan(p.y, p.x), ap = atan(q.y, q.x), st = T.z * (0.8 + 0.4 * p.w);
  float a = ap + wrp(a0 - ap) * (1.0 + 0.35 * st) + T.y + wrp(a0 - P.w) * P.z;
  float rr = (length(p.xy) - q.w) * T.x + q.w * (1.0 + st) + Q.x * (p.w < 0.5 ? 1.0 : -0.6);
  vec2 w = vec2(cos(a), sin(a)) * rr + (vec2(rnd(p.w, Q.w), rnd(p.w + 0.37, Q.w)) - 0.5) * 2.0 * Q.y;
  vec2 v = w * m.xy + m.zw;
  gl_Position = vec4(v.x / u.x * 2.0 - 1.0, 1.0 - v.y / u.y * 2.0, 0.0, 1.0);
  r = p.z * (1.0 + 0.6 * Q.z * (0.5 + 0.5 * sin(TAU * (dpos / 4.0 + p.w)))) * m.x;
  gl_PointSize = 2.0 * r + 1.0; col = c;
}`));
	gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, "precision mediump float; varying float r; varying vec4 col;void main() { float q = length((gl_PointCoord - 0.5) * (2.0 * r + 1.0)); gl_FragColor = col * clamp(r + 0.5 - q, 0.0, 1.0); }"));
	gl.linkProgram(pr);
	if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
	gl.useProgram(pr);
	const U = (k) => gl.getUniformLocation(pr, k), uM = U("m"), uU = U("u"), uA = U("A"), uB = U("B"), uC = U("C"), uD = U("dpos");
	const aP = gl.getAttribLocation(pr, "p"), aC = gl.getAttribLocation(pr, "c"), aQ = gl.getAttribLocation(pr, "q");
	gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
	for (const k of [
		aP,
		aC,
		aQ
	]) gl.enableVertexAttribArray(k);
	gl.vertexAttribPointer(aP, 4, gl.FLOAT, false, 48, 0);
	gl.vertexAttribPointer(aC, 4, gl.FLOAT, false, 48, 16);
	gl.vertexAttribPointer(aQ, 4, gl.FLOAT, false, 48, 32);
	gl.enable(gl.BLEND);
	gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
	gl.clearColor(0, 0, 0, 0);
	const rgb = /* @__PURE__ */ new Map(), probe = document.createElement("canvas").getContext("2d");
	const parse = (c) => {
		let v = rgb.get(c);
		if (v) return v;
		probe.fillStyle = "#000";
		probe.fillStyle = c;
		const s = probe.fillStyle;
		v = s[0] === "#" ? [
			1,
			3,
			5
		].map((i) => parseInt(s.slice(i, i + 2), 16) / 255).concat(1) : s.match(/[\d.]+/g).map(Number).map((x, i) => i < 3 ? x / 255 : x);
		if (v.length < 4) v.push(1);
		rgb.set(c, v);
		return v;
	};
	const pa = /* @__PURE__ */ new Float32Array(64), pb = /* @__PURE__ */ new Float32Array(64), pc = /* @__PURE__ */ new Float32Array(64);
	let count = 0, groups = [], src = null;
	return {
		get src() {
			return src;
		},
		clear() {
			gl.clear(gl.COLOR_BUFFER_BIT);
		},
		load(set, seedOf) {
			src = set;
			groups = [];
			let n = 0;
			for (const ns of set.b.values()) n += ns.length;
			const f = new Float32Array(n * 12);
			let o = 0;
			for (const [k, ns] of set.b) {
				const i = k.lastIndexOf("|"), al = +k.slice(i + 1);
				if (al < .02) continue;
				const c = parse(k.slice(0, i)), a = al * c[3];
				for (const d of ns) {
					let gi = groups.indexOf(d.top);
					if (gi < 0) {
						gi = groups.length;
						groups.push(d.top);
					}
					f.set([
						d.px,
						d.py,
						d.br,
						d.seed ??= seedOf(d.id),
						c[0] * a,
						c[1] * a,
						c[2] * a,
						a,
						d.parent?.vx ?? 0,
						d.parent?.vy ?? 0,
						Math.min(gi, 15),
						rowOff(d)
					], o);
					o += 12;
				}
			}
			count = o / 12;
			gl.bufferData(gl.ARRAY_BUFFER, f.subarray(0, o), gl.STATIC_DRAW);
		},
		dance(t, w, h, poses, dpos) {
			pa.fill(0);
			pb.fill(0);
			pc.fill(0);
			for (let i = 0; i < groups.length && i < GROUPS; i++) {
				const P = poses?.get(groups[i]);
				if (!P) {
					pc[i * 4] = 1;
					continue;
				}
				const T = P.T;
				pa.set([
					P.k,
					P.da,
					P.spread,
					P.ac
				], i * 4);
				pb.set([
					P.hop,
					P.jit,
					P.tw,
					P.step
				], i * 4);
				pc.set(T ? [
					T.y,
					T.a,
					(T.spread || 0) + (P.open || 0)
				] : [
					P.k,
					P.da,
					0
				], i * 4);
			}
			gl.viewport(0, 0, w, h);
			gl.clear(gl.COLOR_BUFFER_BIT);
			gl.uniform4f(uM, t.a, t.d, t.e, t.f);
			gl.uniform2f(uU, w, h);
			gl.uniform4fv(uA, pa);
			gl.uniform4fv(uB, pb);
			gl.uniform4fv(uC, pc);
			gl.uniform1f(uD, dpos);
			gl.drawArrays(gl.POINTS, 0, count);
		}
	};
}
function createAtlas({ canvas, region, onTap, onSecondaryTap, onHover, onDown, onCamera, onHold, onDetent, onGroup, onLayer, lite = false, leafOrder, title = "Atlas", caps = true, levels = null, pose: pose$1 = pose, tuftOf: tuftOf$1 = tuftOf, decay = () => 5, ringed = () => false, big = () => false, activity = null, layoutOpts = {}, layoutMode: initMode = "radial", leafImage = null, leafCard = null, drawIcon = null, animatedItem = null, guardLabels = false, keepEdgeTag = null }) {
	const cap = (s) => caps ? String(s).toUpperCase() : String(s);
	const LV = levels ?? [
		"Group",
		"Sub-group",
		"Technique",
		"Item"
	];
	const CARD_CFG = {
		radialW: 13.5,
		radialH: 17,
		...leafCard ?? {}
	};
	const ac = typeof AbortController !== "undefined" ? new AbortController() : null;
	const sig = ac ? { signal: ac.signal } : void 0;
	let destroyed = false;
	let edgeTagKeep = typeof keepEdgeTag === "function" ? keepEdgeTag : () => keepEdgeTag;
	const labelStats = guardLabels ? canvas.__labels = {
		drawn: 0,
		moved: 0,
		cut: 0,
		dropped: 0,
		outside: 0
	} : null;
	const screen = canvas.getContext("2d"), layer = document.createElement("canvas"), lctx = layer.getContext("2d");
	let ctx = screen, layerKey = "", gen = 0;
	const fly = lite ? document.createElement("canvas") : null, fctx = fly?.getContext("2d");
	if (fly) {
		fly.className = "atlas-fly";
		fly.setAttribute("aria-hidden", "true");
		canvas.after(fly);
	}
	const glc = fly ? document.createElement("canvas") : null;
	const gl = glc && glc.getContext("webgl", {
		antialias: false,
		depth: false,
		stencil: false,
		preserveDrawingBuffer: false
	});
	const gp = gl && glDance(gl);
	if (gp) {
		glc.className = "atlas-fly";
		glc.setAttribute("aria-hidden", "true");
		canvas.after(glc);
	}
	let flyOn = false, step = false, layoutMode = initMode, lastItems = [];
	let dots = null, g = layout([], null, leafOrder, title, layoutOpts, layoutMode), dpr = 1, W = 0, H = 0, theme = "dark";
	const cam = {
		x: 0,
		y: 0,
		s: .3
	};
	let lens = null, links = null, linkK = 1, crossLinks = null, crossK = 1;
	let dissectIds = /* @__PURE__ */ new Set(), dissectShared = /* @__PURE__ */ new Set();
	const wedge = {
		id: null,
		g: null,
		a0: 0,
		a1: 0
	};
	let tween = null, vel = null, lit = null, focusId = "root", featured = [], playing = null, bloom0 = performance.now(), raf = 0, last = performance.now();
	const pal = () => theme === "dark" ? {
		bg: "#0d1112",
		ink: "#ece8df",
		mute: "#8f8a80",
		dim: "#39403f",
		line: "#2a3033",
		panel: "rgba(16,21,22,.88)",
		gold: "#d7b986"
	} : {
		bg: "#f4f2ed",
		ink: "#1b1a17",
		mute: "#787368",
		dim: "#cfcbc1",
		line: "#dcd7cd",
		panel: "rgba(250,249,246,.92)",
		gold: "#9e7322"
	};
	const tints = /* @__PURE__ */ new Map();
	let dk = 0, poses = null, tufts = /* @__PURE__ */ new Map(), dpos = 0, motion = true, lblK = 1, danceK = 0;
	let form = null, fe = 0;
	const colN = (n) => {
		if (n.cT === theme) return n.cC;
		n.cT = theme;
		return n.cC = colRaw(n);
	};
	const colRaw = (n) => {
		if (!n.tint) return col(n.top);
		const k = theme + n.top + n.tint;
		let c = tints.get(k);
		if (!c) tints.set(k, c = shade(col(n.top), n.tint));
		return c;
	};
	const col = (top) => {
		const F = top && g.colors?.[top];
		return F ? theme === "dark" ? F.night : F.color : pal().mute;
	};
	function resize() {
		if (destroyed) return;
		const r = canvas.getBoundingClientRect();
		if (r.width < 1 || r.height < 1) return;
		dpr = Math.min(devicePixelRatio || 1, 3);
		W = r.width;
		H = r.height;
		canvas.width = layer.width = Math.round(W * dpr);
		canvas.height = layer.height = Math.round(H * dpr);
		if (fly) {
			fly.width = canvas.width;
			fly.height = canvas.height;
			flyOn = false;
			layerKey = "";
		}
		if (gp) {
			glc.width = canvas.width;
			glc.height = canvas.height;
		}
		gen++;
		kick();
	}
	const ro = new ResizeObserver(resize);
	ro.observe(canvas);
	let org = null;
	function setTracks(items, o = org) {
		org = o;
		lastItems = items;
		tints.clear();
		const old = g.byId, first = old.size <= 1;
		g = layout(items, org, leafOrder, title, layoutOpts, layoutMode);
		for (const n of g.byId.values()) {
			const o = old.get(n.id);
			if (first) {
				n.dx = n.x;
				n.dy = n.y;
				n.al = 0;
				continue;
			}
			const from = o ?? (n.parent && old.get(n.parent.id)) ?? n.parent ?? n;
			n.dx = from.dx ?? from.x ?? 0;
			n.dy = from.dy ?? from.y ?? 0;
			n.al = o ? o.al : 0;
		}
		if (form && !assignForm()) form = null;
		if (glow) glow.f = g.byId.get("f:" + glow.gid) ?? null;
		gen++;
		applyLit();
		kick();
	}
	function setLayoutMode(mode, refit = true) {
		if (![
			"radial",
			"tree",
			"wall"
		].includes(mode) || mode === layoutMode) return;
		layoutMode = mode;
		if (org) setTracks(lastItems, org);
		if (refit) fitAll(700);
	}
	function applyLit() {
		const on = lit ? /* @__PURE__ */ new Set() : null;
		if (lit) for (const id of lit) for (let n = g.byId.get(id); n; n = n.parent) on.add(n.id);
		const dxOn = dissectIds.size > 0;
		const dxKeep = dxOn ? /* @__PURE__ */ new Set() : null;
		if (dxOn) {
			for (const id of dissectIds) for (let n = g.byId.get(id); n; n = n.parent) dxKeep.add(n.id);
			for (const id of dissectShared) for (let n = g.byId.get(id); n; n = n.parent) dxKeep.add(n.id);
		}
		for (const n of g.byId.values()) {
			if (dxOn) {
				n.target = dxKeep.has(n.id) ? 1 : n.level === 4 ? .14 : .2;
				continue;
			}
			n.target = !on || on.has(n.id) ? 1 : n.level === 4 ? .12 : .24;
		}
	}
	function setLit(ids) {
		lit = ids ? new Set(ids) : null;
		applyLit();
		kick();
	}
	function setDissect(ids, shared = []) {
		dissectIds = new Set(ids ?? []);
		dissectShared = new Set(shared ?? []);
		gen++;
		applyLit();
		kick();
	}
	function setCrossLinks(list) {
		crossLinks = list?.length ? {
			list,
			t0: performance.now()
		} : null;
		gen++;
		kick();
	}
	let backdrop = false;
	function setBackdrop(v) {
		backdrop = !!v;
		layerKey = "";
		kick();
	}
	function setFeatured(ids) {
		featured = ids.slice(0, 8);
		kick();
	}
	let landT = -1e9;
	function setPlaying(p) {
		if (playing?.loading && p && !p.loading && !p.paused && p.id === playing.id) landT = performance.now();
		playing = p;
		kick();
	}
	let layersOf = null, rings = null;
	const LAYER_S = 5.2, RING0 = 30, RING_W = 13;
	function setLayers(fn) {
		layersOf = fn;
		kick();
	}
	const layerK = () => clamp$1((cam.s - LAYER_S) / 2.8, 0, 1);
	function zoomOn(id, s = 9, ms) {
		const n = g.byId.get(id);
		if (!n) return;
		focusId = id;
		flyTo({
			x: n.x,
			y: n.y,
			s
		}, ms);
	}
	function ringAt(x, y) {
		if (!rings) return null;
		const d = Math.hypot(x - rings.x, y - rings.y), i = Math.floor((d - RING0 + RING_W / 2) / RING_W);
		return i >= 0 && i < rings.lanes.length ? rings.lanes[i].k : null;
	}
	function setTheme(t) {
		theme = t;
		if (form) form.eyes = null;
		gen++;
		kick();
	}
	function assignForm() {
		for (const n of g.leaves) n.fm = null;
		form.eyes = null;
		const { cells, N } = form, K = cells.length, L = g.leaves.length;
		if (L < K) return false;
		const ang = (c) => Math.atan2(c[1] - N / 2 + .5, c[0] - N / 2 + .5);
		const cs = cells.slice().sort((a, b) => ang(a) - ang(b)), ls = g.leaves.slice().sort((a, b) => Math.atan2(Math.sin(a.a), Math.cos(a.a)) - Math.atan2(Math.sin(b.a), Math.cos(b.a)));
		cs.forEach((c, i) => {
			ls[Math.floor(i * L / K)].fm = c;
		});
		return true;
	}
	function setFormation(cells, N) {
		if (!cells) {
			if (form) form.on = false;
			kick();
			return true;
		}
		const fz = (v) => v < 7 || v >= N - 7;
		cells = cells.map(([x, y]) => [
			x,
			y,
			(x < 7 || y < 7) && fz(x) && fz(y) ? 1 + (x >= 7 ? 1 : 0) + (y >= 7 ? 2 : 0) : 0
		]);
		form = {
			cells,
			N,
			on: true,
			k: form?.k ?? 0
		};
		if (!assignForm()) {
			form = null;
			return false;
		}
		gen++;
		kick();
		return true;
	}
	function formGeom() {
		const r = R(), { cx, cy } = centre(), S = Math.min(r.w, r.h) * .62, m = S / form.N, s = cam.s;
		return {
			m,
			S,
			sx0: cx - S / 2,
			sy0: cy - S / 2,
			wx: (sx) => cam.x + (sx - cx) / s,
			wy: (sy) => cam.y + (sy - cy) / s,
			r: m * .42 / s,
			c: form.N / 2 - .5,
			t: reduced ? 0 : performance.now() / 2600 * TAU
		};
	}
	function eyeHue(x, y) {
		const hit = (form.eyes ??= {})[x + "," + y];
		if (hit) return hit;
		let best = null, bd = 1e9;
		for (const n of g.leaves) {
			const c = n.fm;
			if (!c || c[2]) continue;
			const d = (c[0] - x) ** 2 + (c[1] - y) ** 2;
			if (d < bd) {
				bd = d;
				best = n;
			}
		}
		return form.eyes[x + "," + y] = best ? colN(best) : pal().ink;
	}
	function drawFinders(F) {
		const a = clamp$1(fe * 1.6 - .6, 0, 1);
		if (!a) return;
		const m = F.m, z = .75 + .25 * easeOutBack(a), { cx: ox, cy: oy } = centre();
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		ctx.globalAlpha = a;
		[
			[0, 0],
			[form.N - 7, 0],
			[0, form.N - 7]
		].forEach(([x, y], i) => {
			const cx = F.sx0 + (x + 3.5) * m, cy = F.sy0 + (y + 3.5) * m, h = 3 * m * z;
			ctx.strokeStyle = ctx.fillStyle = eyeHue(x + 3, y + 3);
			ctx.lineWidth = m * z;
			ctx.beginPath();
			ctx.roundRect(cx - h, cy - h, 2 * h, 2 * h, m * 1.6 * z);
			ctx.stroke();
			ctx.beginPath();
			ctx.arc(cx, cy, 1.5 * m * z, 0, TAU);
			ctx.fill();
		});
		ctx.setTransform(dpr * cam.s, 0, 0, dpr * cam.s, dpr * (ox - cam.x * cam.s), dpr * (oy - cam.y * cam.s));
	}
	function setLens(fn) {
		lens = fn;
		gen++;
		kick();
	}
	function setLinks(from, list) {
		links = from && list?.length ? {
			from,
			list,
			t0: performance.now()
		} : null;
		gen++;
		kick();
	}
	const R = () => region?.() ?? {
		x: 0,
		y: 0,
		w: W,
		h: H
	};
	function boxOf(ids, pad = .86, max = 5) {
		let x0 = 1e400, y0 = 1e400, x1 = -1e400, y1 = -1e400;
		for (const id of ids) {
			const n = g.byId.get(id);
			if (!n) continue;
			const rx = n.level === 4 ? n.cardW ? n.cardW / 2 + 12 : 18 : 52;
			const ry = n.level === 4 ? n.cardH ? n.cardH / 2 + 14 : 18 : 44;
			x0 = Math.min(x0, n.x - rx);
			y0 = Math.min(y0, n.y - ry);
			x1 = Math.max(x1, n.x + rx);
			y1 = Math.max(y1, n.y + ry);
		}
		if (!isFinite(x0)) {
			if (g.bounds) {
				x0 = g.bounds.x0 - 28;
				y0 = g.bounds.y0 - 28;
				x1 = g.bounds.x1 + 28;
				y1 = g.bounds.y1 + 28;
			} else {
				const o = g.outer + 30;
				x0 = y0 = -o;
				x1 = y1 = o;
			}
		}
		const r = R(), s = clamp$1(Math.min(r.w * pad / Math.max(1, x1 - x0), r.h * pad / Math.max(1, y1 - y0)), .05, max);
		return {
			x: (x0 + x1) / 2,
			y: (y0 + y1) / 2,
			s
		};
	}
	const subtree = (n, out = []) => {
		out.push(n.id);
		n.children.forEach((c) => subtree(c, out));
		return out;
	};
	const centre = () => {
		const r = R();
		return {
			cx: r.x + r.w / 2,
			cy: r.y + r.h / 2
		};
	};
	function flyTo(to, ms = 820) {
		vel = null;
		if (reduced) ms = 1;
		const from = { ...cam }, dist = Math.hypot(to.x - from.x, to.y - from.y) * Math.min(from.s, to.s);
		tween = {
			t0: performance.now(),
			ms,
			from,
			to,
			dip: clamp$1(dist / 900, 0, 1) * .28
		};
		kick();
	}
	function focus(id, ms) {
		const n = g.byId.get(id) ?? g.root;
		focusId = n.id;
		if (n.level === 4) {
			const targetS = layoutMode === "radial" ? leafImage ? 3.2 : 2.6 : 1.55;
			const s = Math.max(cam.s, targetS);
			return flyTo({
				x: n.x,
				y: n.y,
				s
			}, ms);
		}
		flyTo(boxOf(n.level === 0 ? [] : subtree(n), .9, n.level === 3 ? 3.4 : 2.2), ms);
	}
	const flyToIds = (ids, ms) => {
		focusId = "root";
		flyTo(boxOf(ids, .84, 3.2), ms);
	};
	const fitAll = (ms = 1) => {
		focusId = "root";
		flyTo(boxOf([], layoutMode === "radial" ? .95 : .92), ms);
	};
	const pts = /* @__PURE__ */ new Map();
	let pan = null, pinch = null, moved = false, lastTap = 0, samples = [];
	let hold = null;
	const HOLD_MS = 420, FORCE = .22;
	const dropHold = () => {
		if (!hold) return;
		clearTimeout(hold.t);
		clearTimeout(hold.a);
		if (hold.armed && !hold.on) onHold?.("cancel");
		hold = null;
	};
	const fireHold = () => {
		if (!hold || hold.on) return;
		hold.on = true;
		pan = null;
		vel = null;
		const n0 = hit(hold.lx, hold.ly);
		loupe = n0?.level === 4 ? openLoupe({
			x: hold.lx,
			y: hold.ly
		}) : null;
		if (loupe) loupe.n = n0;
		kick();
		onHold?.("fire", n0, hold.cx, hold.cy);
	};
	const LENS_R = leafImage ? 62 : 54, LENS_UP = leafImage ? 108 : 100;
	let loupe = null;
	const leafNear = (w, rad) => {
		let best = null, bd = rad;
		for (const n of g.byId.values()) if (n.level === 4 && (n.al ?? 1) > .5) {
			const d = Math.hypot(n.x - w.x, n.y - w.y);
			if (d < bd) {
				bd = d;
				best = n;
			}
		}
		return best;
	};
	const openLoupe = (p) => {
		const w = toWorld(p.x, p.y), near = [];
		for (const n of g.byId.values()) if (n.level === 4 && Math.abs(n.x - w.x) < 90 / cam.s && Math.abs(n.y - w.y) < 90 / cam.s) near.push(n);
		let nn = 1e400;
		for (const a of near) for (const b of near) if (a !== b) nn = Math.min(nn, Math.hypot(a.x - b.x, a.y - b.y));
		const m = clamp$1((leafImage ? 28 : 12) / ((Number.isFinite(nn) ? nn : 99) * cam.s), 1, 10);
		if (m < (leafImage ? 1.25 : 1.5)) return null;
		return {
			m,
			p0: p,
			w0: w,
			w,
			p
		};
	};
	const loupeAt = () => {
		const r = R();
		return {
			x: clamp$1(loupe.p.x, r.x + LENS_R + 6, r.x + r.w - LENS_R - 6),
			y: Math.max(r.y + LENS_R + 6, loupe.p.y - LENS_UP)
		};
	};
	function drawLoupe(now) {
		if (!loupe) return;
		const L = loupeAt(), k = cam.s * loupe.m, c = ctx, P = pal();
		c.save();
		c.setTransform(dpr, 0, 0, dpr, 0, 0);
		c.globalAlpha = 1;
		c.beginPath();
		c.arc(L.x, L.y, LENS_R, 0, TAU);
		c.fillStyle = P.bg;
		c.shadowColor = "rgba(0,0,0,.52)";
		c.shadowBlur = 22;
		c.fill();
		c.shadowBlur = 0;
		c.save();
		c.clip();
		const reach = (LENS_R + 24) / k, cur = loupe.n;
		for (const n of g.byId.values()) {
			if (n.level !== 4 || Math.abs(n.x - loupe.w.x) > reach || Math.abs(n.y - loupe.w.y) > reach) continue;
			const x = L.x + (n.x - loupe.w.x) * k, y = L.y + (n.y - loupe.w.y) * k;
			const img = leafImage?.(n.t, 96, now);
			if (img) {
				const cw = n === cur ? 36 : 22, ch = cw * 1.25, rad = 4;
				c.globalAlpha = (n.al ?? 1) > .5 ? n === cur ? 1 : .78 : .22;
				c.save();
				c.beginPath();
				c.roundRect(x - cw / 2, y - ch / 2, cw, ch, rad);
				c.clip();
				c.drawImage(img, x - cw / 2, y - ch / 2, cw, ch);
				c.restore();
				c.strokeStyle = n === cur ? colN(n) : P.line;
				c.lineWidth = n === cur ? 2 : .8;
				c.beginPath();
				c.roundRect(x - cw / 2, y - ch / 2, cw, ch, rad);
				c.stroke();
			} else {
				c.globalAlpha = (n.al ?? 1) > .5 ? 1 : .25;
				c.fillStyle = col(n.top);
				c.beginPath();
				c.arc(x, y, n === cur ? 6 : 4, 0, TAU);
				c.fill();
				if (n === cur) {
					c.globalAlpha = 1;
					c.strokeStyle = P.ink;
					c.lineWidth = 1.6;
					c.beginPath();
					c.arc(x, y, 9.5, 0, TAU);
					c.stroke();
				}
			}
		}
		c.restore();
		c.globalAlpha = .5;
		c.strokeStyle = P.ink;
		c.lineWidth = 1;
		c.beginPath();
		c.moveTo(L.x - 5, L.y);
		c.lineTo(L.x + 5, L.y);
		c.moveTo(L.x, L.y - 5);
		c.lineTo(L.x, L.y + 5);
		c.stroke();
		c.globalAlpha = .92;
		c.lineWidth = 1.8;
		c.strokeStyle = cur ? colN(cur) : P.mute;
		c.beginPath();
		c.arc(L.x, L.y, LENS_R, 0, TAU);
		c.stroke();
		if (cur && leafImage) {
			const cap1 = cur.name.length > 24 ? cur.name.slice(0, 23) + "…" : cur.name;
			c.font = "italic 13px 'Instrument Serif', serif";
			const tw = c.measureText(cap1).width + 16, th = 22, px = clamp$1(L.x - tw / 2, 8, W - tw - 8), py = L.y + LENS_R + 6;
			c.globalAlpha = .96;
			c.fillStyle = P.panel;
			c.strokeStyle = colN(cur);
			c.lineWidth = 1;
			c.beginPath();
			c.roundRect(px, py, tw, th, 11);
			c.fill();
			c.stroke();
			c.fillStyle = P.ink;
			c.textAlign = "center";
			c.textBaseline = "middle";
			c.fillText(cap1, px + tw / 2, py + th / 2 + .5);
		}
		c.restore();
	}
	const DET = [
		.42,
		.95,
		2.6,
		5
	];
	let det = -1;
	let feelHere = null;
	const feelEdge = () => {
		if (!onGroup) return;
		let best = null, bd = 24 / cam.s;
		for (const n of g.byId.values()) if (n.level === 4 && (n.al ?? 1) > .5) {
			const d = Math.abs(n.x - cam.x) + Math.abs(n.y - cam.y);
			if (d < bd) {
				bd = d;
				best = n;
			}
		}
		if (best && best.top !== feelHere) {
			if (feelHere) onGroup(best.top);
			feelHere = best.top;
		}
	};
	const detent = () => {
		const d = DET.filter((x) => cam.s >= x).length;
		if (det >= 0 && d !== det) onDetent?.(d);
		det = d;
	};
	const toWorld = (sx, sy) => {
		const { cx, cy } = centre();
		return {
			x: (sx - cx) / cam.s + cam.x,
			y: (sy - cy) / cam.s + cam.y
		};
	};
	const local = (e) => {
		const r = canvas.getBoundingClientRect();
		return {
			x: e.clientX - r.left,
			y: e.clientY - r.top
		};
	};
	canvas.addEventListener("pointerdown", (e) => {
		try {
			canvas.setPointerCapture(e.pointerId);
		} catch {}
		pts.set(e.pointerId, local(e));
		tween = null;
		vel = null;
		if (pts.size === 1) {
			const p = local(e);
			pan = {
				p,
				cam: { ...cam }
			};
			moved = false;
			samples = [{
				t: performance.now(),
				...p
			}];
			if (onDown && pts.size === 1) onDown(hit(p.x, p.y));
			if (onHold) {
				hold = {
					lx: p.x,
					ly: p.y,
					cx: e.clientX,
					cy: e.clientY,
					p0: e.pressure,
					on: false,
					armed: false
				};
				hold.a = setTimeout(() => {
					if (hold && !hold.on) {
						hold.armed = true;
						onHold("arm", hit(hold.lx, hold.ly), hold.cx, hold.cy);
					}
				}, 110);
				hold.t = setTimeout(fireHold, HOLD_MS);
			}
		}
		if (pts.size === 2) {
			dropHold();
			det = DET.filter((x) => cam.s >= x).length;
			const [a, b] = [...pts.values()];
			const m = {
				x: (a.x + b.x) / 2,
				y: (a.y + b.y) / 2
			};
			pinch = {
				d: Math.hypot(a.x - b.x, a.y - b.y),
				s: cam.s,
				w: toWorld(m.x, m.y)
			};
			pan = null;
			moved = true;
		}
	}, sig);
	canvas.addEventListener("pointermove", (e) => {
		if (!pts.has(e.pointerId)) return;
		pts.set(e.pointerId, local(e));
		if (hold?.on) {
			const p = local(e);
			if (loupe) {
				loupe.p = p;
				loupe.w = {
					x: loupe.w0.x + (p.x - loupe.p0.x) / (cam.s * loupe.m),
					y: loupe.w0.y + (p.y - loupe.p0.y) / (cam.s * loupe.m)
				};
				const n = leafNear(loupe.w, LENS_R * .8 / (cam.s * loupe.m));
				loupe.n = n;
				kick();
				onHold("move", n, e.clientX, e.clientY);
				return;
			}
			onHold("move", hit(p.x, p.y), e.clientX, e.clientY);
			return;
		}
		if (hold) {
			const p = local(e);
			if (Math.hypot(p.x - hold.lx, p.y - hold.ly) > 6) dropHold();
			else if (e.pointerType !== "mouse" && hold.p0 > 0 && e.pressure - hold.p0 > FORCE) {
				clearTimeout(hold.t);
				fireHold();
				return;
			}
		}
		if (pinch && pts.size >= 2) {
			const [a, b] = [...pts.values()], m = {
				x: (a.x + b.x) / 2,
				y: (a.y + b.y) / 2
			}, { cx, cy } = centre();
			cam.s = clamp$1(pinch.s * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d, .05, 12);
			cam.x = pinch.w.x - (m.x - cx) / cam.s;
			cam.y = pinch.w.y - (m.y - cy) / cam.s;
			detent();
			feelEdge();
			kick();
			onCamera?.();
			return;
		}
		if (!pan) return;
		const p = local(e), dx = p.x - pan.p.x, dy = p.y - pan.p.y;
		if (!moved && Math.hypot(dx, dy) > 6) moved = true;
		if (moved) {
			cam.x = pan.cam.x - dx / cam.s;
			cam.y = pan.cam.y - dy / cam.s;
			if (moved) feelEdge();
			samples.push({
				t: performance.now(),
				...p
			});
			if (samples.length > 6) samples.shift();
			kick();
			onCamera?.();
		}
	}, sig);
	const end = (e) => {
		if (!pts.has(e.pointerId)) return;
		const p = local(e);
		pts.delete(e.pointerId);
		if (hold?.on) {
			const h = hold, lp = loupe;
			hold = null;
			loupe = null;
			kick();
			clearTimeout(h.t);
			onHold("end", e.type === "pointercancel" ? null : lp ? lp.n : hit(p.x, p.y), e.clientX, e.clientY);
			pan = null;
			return;
		}
		dropHold();
		if (pinch) {
			if (pts.size < 2) {
				pinch = null;
				pan = null;
			}
			return;
		}
		if (pan && moved && samples.length > 1) {
			const a = samples[0], b = samples[samples.length - 1], dt = Math.max(16, b.t - a.t);
			if (performance.now() - b.t < 80) vel = {
				x: -(b.x - a.x) / dt / cam.s,
				y: -(b.y - a.y) / dt / cam.s
			};
			kick();
		} else if (pan && !moved && e.type === "pointerup") {
			const now = performance.now();
			if (now - lastTap < 280) {
				const w = toWorld(p.x, p.y);
				lastTap = 0;
				const s = clamp$1(cam.s * 2.2, .05, 12), { cx, cy } = centre();
				flyTo({
					x: w.x - (p.x - cx) / s,
					y: w.y - (p.y - cy) / s,
					s
				}, 420);
			} else {
				lastTap = now;
				const k = onLayer && ringAt(p.x, p.y);
				if (k) onLayer(k);
				else {
					const h = hit(p.x, p.y);
					if (e.shiftKey && onSecondaryTap && h) onSecondaryTap(h, e);
					else onTap?.(h);
				}
			}
		}
		pan = null;
	};
	canvas.addEventListener("pointerup", end, sig);
	canvas.addEventListener("pointercancel", end, sig);
	canvas.addEventListener("wheel", (e) => {
		e.preventDefault();
		tween = null;
		vel = null;
		const p = local(e), w = toWorld(p.x, p.y), { cx, cy } = centre();
		cam.s = clamp$1(cam.s * Math.exp(-e.deltaY * .0016), .05, 12);
		cam.x = w.x - (p.x - cx) / cam.s;
		cam.y = w.y - (p.y - cy) / cam.s;
		detent();
		kick();
		onCamera?.();
	}, {
		passive: false,
		...sig ?? {}
	});
	canvas.addEventListener("contextmenu", (e) => e.preventDefault(), sig);
	function hit(sx, sy) {
		for (const g of tags) if (!g.edge && sx >= g.l && sx <= g.r && sy >= g.t && sy <= g.b) return g.n;
		const w = toWorld(sx, sy);
		let best = null, bd = 1e400;
		for (const n of g.byId.values()) {
			if (n.level === 0 || (n.al ?? 1) < .2) continue;
			if (n.level === 4 && n.cardW && n.cardH) {
				const hw = Math.max(n.cardW / 2, 12 / cam.s), hh = Math.max(n.cardH / 2, 12 / cam.s);
				if (Math.abs(w.x - n.x) <= hw && Math.abs(w.y - n.y) <= hh) {
					const d = Math.hypot((w.x - n.x) / hw, (w.y - n.y) / hh);
					if (d < bd) {
						bd = d;
						best = n;
					}
				}
				continue;
			}
			const rad = n.level === 4 ? Math.max((leafImage ? CARD_CFG.radialW * .65 : DOT) + 4, 14 / cam.s) : (leafImage ? n.level === 1 ? 34 : n.level === 2 ? 22 : 16 : n.level === 1 ? 30 : n.level === 2 ? 18 : 14) / Math.min(cam.s, 1.4);
			const d = Math.hypot(n.x - w.x, n.y - w.y);
			if (d < rad && d / rad < bd) {
				bd = d / rad;
				best = n;
			}
		}
		if (best) return best;
		for (const g of tags) if (g.edge && sx >= g.l && sx <= g.r && sy >= g.t && sy <= g.b) return g.n;
		return null;
	}
	let lastFit = 0;
	const tags = [];
	function kick() {
		if (!destroyed && !raf) raf = requestAnimationFrame(frame);
	}
	function redraw() {
		if (destroyed) return;
		gen++;
		kick();
	}
	function destroy() {
		if (destroyed) return;
		destroyed = true;
		dropHold();
		if (raf) {
			cancelAnimationFrame(raf);
			raf = 0;
		}
		ro.disconnect();
		ac?.abort();
		pts.clear();
		glow = null;
		lit = null;
		tween = null;
		vel = null;
		motion = false;
		fly?.remove();
		glc?.remove();
	}
	function frame(now) {
		raf = 0;
		const dt = clamp$1(now - last, 0, 64);
		last = now;
		let busy = false;
		if (tween) {
			const k = clamp$1((now - tween.t0) / tween.ms, 0, 1), e = easeIO(k), { from, to, dip } = tween;
			cam.s = Math.exp(Math.log(from.s) + (Math.log(to.s) - Math.log(from.s)) * e) * (1 - dip * Math.sin(Math.PI * e));
			cam.x = from.x + (to.x - from.x) * e;
			cam.y = from.y + (to.y - from.y) * e;
			if (k >= 1) tween = null;
			busy = true;
			onCamera?.();
		} else if (vel) {
			cam.x += vel.x * dt;
			cam.y += vel.y * dt;
			const decay = Math.exp(-dt / 260);
			vel.x *= decay;
			vel.y *= decay;
			if (Math.hypot(vel.x, vel.y) * cam.s < .01) vel = null;
			busy = true;
			onCamera?.();
			feelEdge();
		}
		{
			const r = R(), fit = Math.min(r.w, r.h);
			if (lastFit && Math.abs(fit - lastFit) > .5 && !tween && !pinch) {
				cam.s = clamp$1(cam.s * fit / lastFit, .015, 12);
				busy = true;
				onCamera?.();
			}
			lastFit = fit;
		}
		const kA = 1 - Math.exp(-dt / 110), kP = 1 - Math.exp(-dt / 150);
		for (const n of g.byId.values()) {
			const t = n.target ?? 1;
			if (Math.abs((n.al ?? 0) - t) > .004) {
				n.al = (n.al ?? 0) + (t - (n.al ?? 0)) * kA;
				busy = true;
			} else n.al = t;
			if (Math.abs(n.dx - n.x) + Math.abs(n.dy - n.y) > .05) {
				n.dx += (n.x - n.dx) * kP;
				n.dy += (n.y - n.dy) * kP;
				busy = true;
			} else {
				n.dx = n.x;
				n.dy = n.y;
			}
		}
		const bt = reduced ? 1 : (now - bloom0) / 1e3;
		if (bt < 1.4) busy = true;
		const lk = links ? clamp$1((now - links.t0) / (reduced ? 1 : 650), 0, 1) : 1;
		if (lk < 1) busy = true;
		linkK = easeIO(lk);
		const ck = crossLinks ? clamp$1((now - crossLinks.t0) / (reduced ? 1 : 520), 0, 1) : 1;
		if (ck < 1) busy = true;
		crossK = easeIO(ck);
		if (form) {
			const t = form.on ? 1 : 0;
			form.k += (t - form.k) * (reduced ? 1 : 1 - Math.exp(-dt / 420));
			if (Math.abs(t - form.k) < .002) form.k = t;
			else busy = true;
			if (!form.on && form.k === 0) {
				for (const n of g.leaves) n.fm = null;
				form = null;
				gen++;
				busy = true;
			}
		}
		fe = form ? easeIO(form.k) : 0;
		const live = !!(motion && playing && !playing.paused && !reduced);
		dk += ((live ? 1 : 0) - dk) * (1 - Math.exp(-dt / 260));
		if (!live && dk < .003) dk = 0;
		const dm = (1 - fe) * dk * zoomDamp(cam.s, Math.min(W, H) * .95 / (2 * (g.outer + 30)));
		lblK = lite ? 1 - fe : (1 - clamp$1(dm * 4, 0, 1)) * (1 - fe);
		const settled = !busy;
		danceK = clamp$1(dm * 4, 0, 1);
		if (dm < .003) {
			poses = null;
			tufts.clear();
		} else {
			poses = dancePoses(dm, dt / 1e3);
			busy = true;
		}
		if (fly && !gp && poses && settled && flyOn && (step = !step)) {
			kick();
			return;
		}
		place(bt);
		draw(now, bt, busy, settled);
		if (busy || glow || restLive() || playing && (!playing.paused || playing.loading) || performance.now() - landT < 460 || hasLiveAnim()) kick();
	}
	const hasLiveAnim = () => {
		if (!animatedItem || !motion || reduced || !leafImage) return false;
		const f = g.byId.get(focusId), h = g.byId.get(hoverId);
		return f?.level === 4 && animatedItem(f.t) || h?.level === 4 && animatedItem(h.t);
	};
	function dancePoses(dm, dts) {
		const b = playing?.beat?.();
		if (!b) return null;
		const pn = g.byId.get(playing.id), lensId = org?.id ?? "path";
		const tune = {
			bpm: 60 / b.len,
			key: playing.key ?? null,
			e: b.e ?? 1,
			acc: b.acc
		};
		dpos = b.i + b.ph;
		const out = /* @__PURE__ */ new Map();
		for (const f of g.root.children) {
			const gi = org?.byId?.[f.top]?.i ?? 0, p = pose$1(lensId, f.top, gi, dpos, tune), m = dm * (!pn || pn.top === f.top ? 1 : .4);
			const k = 1 + (p.k - 1) * m, da = p.da * m, T = tufts.get(f.top) ?? tufts.set(f.top, tuft(null, k, da)).get(f.top), sp = tuftOf$1(lensId, f.top, gi, tune.bpm);
			tuft(T, k, da, dts, sp.hz, sp.zeta);
			out.set(f.top, {
				k,
				da,
				spread: p.spread * m,
				hop: p.hop * m / cam.s,
				jit: p.jit * m / cam.s,
				tw: p.tw * m,
				open: p.open * m,
				ac: f.a,
				step: Math.floor(dpos * 4),
				T
			});
		}
		return out;
	}
	const wrap = (d) => d - TAU * Math.round(d / TAU);
	const angOf = (gid, a) => {
		const P = poses?.get(gid);
		return P ? a + P.da + wrap(a - P.ac) * P.spread : a;
	};
	const kOf = (gid) => poses?.get(gid)?.k ?? 1;
	const rnd = (s, n) => {
		const x = Math.sin(s * 9301.17 + n * 49.297) * 43758.5453;
		return x - Math.floor(x);
	};
	function place(bt) {
		const gl = [
			0,
			1,
			2,
			3,
			4
		].map((l) => grow(bt, l));
		const lean = gp && dots && gp.src === dots && flyOn && poses;
		for (const n of g.byId.values()) {
			if (lean && n.level === 4 && !ringed(n.t) && n.id !== playing?.id && n.id !== focusId) continue;
			const x = n.dx * gl[n.level], y = n.dy * gl[n.level], P = poses && (lite ? n.level === 4 : n.level > 0) ? poses.get(n.top) : null;
			if (!P) {
				n.vx = x;
				n.vy = y;
				n.va = n.a;
				n.vr = 1;
				continue;
			}
			if (n.px !== x || n.py !== y) {
				n.px = x;
				n.py = y;
				n.pr = Math.hypot(x, y);
				n.pa = Math.atan2(y, x);
				if (n.level === 4) {
					n.ap = Math.atan2(n.parent.dy, n.parent.dx);
					n.ro = rowOff(n);
				}
			}
			const T = n.level === 4 ? P.T : null;
			let r = n.pr * P.k, a = n.pa + P.da + wrap(n.pa - P.ac) * P.spread;
			if (T) {
				const st = ((T.spread || 0) + (P.open || 0)) * (.8 + .4 * (n.seed ??= seedOf(n.id)));
				r = (n.pr - n.ro) * T.y + n.ro * (1 + st);
				a = n.ap + wrap(n.pa - n.ap) * (1 + .35 * st) + T.a + wrap(n.pa - P.ac) * P.spread;
			}
			n.va = n.a == null ? a : n.a + P.da + wrap(n.a - P.ac) * P.spread;
			n.vr = 1;
			let jx = 0, jy = 0;
			if (n.level === 4) {
				const s = n.seed ??= seedOf(n.id);
				if (P.hop) r += P.hop * (s < .5 ? 1 : -.6);
				if (P.jit) {
					jx = (rnd(s, P.step) - .5) * 2 * P.jit;
					jy = (rnd(s + .37, P.step) - .5) * 2 * P.jit;
				}
				if (P.tw) n.vr = 1 + .6 * P.tw * (.5 + .5 * Math.sin(TAU * (dpos / 4 + s)));
			}
			n.vx = Math.cos(a) * r + jx;
			n.vy = Math.sin(a) * r + jy;
		}
		if (!fe) return;
		const F = formGeom();
		for (const n of g.leaves) {
			const c = n.fm;
			if (!c) continue;
			const s = n.seed ??= seedOf(n.id), k = easeIO(clamp$1(form.k * 1.5 - s * .5, 0, 1));
			n.vx += (F.wx(F.sx0 + (c[0] + .5) * F.m) - n.vx) * k;
			n.vy += (F.wy(F.sy0 + (c[1] + .5) * F.m) - n.vy) * k;
		}
	}
	function draw(now, bt, busy, settled) {
		const animTick = hasLiveAnim() ? Math.floor(now / 64) : 0;
		const key = [
			cam.x,
			cam.y,
			cam.s,
			W,
			H,
			dpr,
			gen,
			focusId,
			hoverId,
			layoutMode,
			animTick
		].join("|");
		if (fly && poses && settled && layoutMode === "radial") {
			if (key + "|base" !== layerKey) {
				const pz = poses;
				poses = null;
				ctx = screen;
				drawStatic(bt, "base", now);
				poses = pz;
				layerKey = key + "|base";
			}
			ctx = fctx;
			fctx.setTransform(1, 0, 0, 1, 0, 0);
			fctx.clearRect(0, 0, fly.width, fly.height);
			flyOn = true;
			drawStatic(bt, "dots", now);
			if (fe < .05) drawOverlay(bt, now);
			drawLoupe(now);
			ctx = screen;
			return;
		}
		if (flyOn) {
			fctx.setTransform(1, 0, 0, 1, 0, 0);
			fctx.clearRect(0, 0, fly.width, fly.height);
			flyOn = false;
			gp?.clear();
		}
		if (busy || animTick) {
			ctx = screen;
			drawStatic(bt, "all", now);
			layerKey = "";
		} else {
			if (key !== layerKey) {
				ctx = lctx;
				drawStatic(bt, "all", now);
				ctx = screen;
				layerKey = key;
			}
			screen.setTransform(1, 0, 0, 1, 0, 0);
			screen.globalAlpha = 1;
			if (backdrop) screen.clearRect(0, 0, canvas.width, canvas.height);
			screen.drawImage(layer, 0, 0);
		}
		if (fe < .05) drawOverlay(bt, now);
		drawLoupe(now);
	}
	const grow = (bt, lvl) => layoutMode === "radial" ? clamp$1(easeOutBack(clamp$1((bt - lvl * .11) / .75, 0, 1)), 0, 1.2) : 1;
	function strokeEdge(p, n, X, Y) {
		const px = X(p), py = Y(p), nx = X(n), ny = Y(n);
		ctx.beginPath();
		if (layoutMode === "tree") {
			const my = (py + ny) / 2;
			ctx.moveTo(px, py);
			ctx.bezierCurveTo(px, my, nx, my, nx, ny);
		} else if (layoutMode === "wall") {
			const mx = (px + nx) / 2;
			ctx.moveTo(px, py);
			ctx.bezierCurveTo(mx, py, mx, ny, nx, ny);
		} else if (p.level === 0) {
			ctx.moveTo(0, 0);
			ctx.lineTo(nx, ny);
		} else {
			const rm = (Math.hypot(px, py) + Math.hypot(nx, ny)) / 2;
			ctx.moveTo(px, py);
			ctx.bezierCurveTo(Math.cos(p.va) * rm, Math.sin(p.va) * rm, Math.cos(n.va) * rm, Math.sin(n.va) * rm, nx, ny);
		}
		ctx.stroke();
	}
	function drawStatic(bt, part = "all", now = performance.now()) {
		const P = pal(), { cx, cy } = centre(), s = cam.s;
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		ctx.globalAlpha = 1;
		if (part !== "dots") {
			if (backdrop) {
				ctx.clearRect(0, 0, W, H);
				ctx.globalAlpha = .62;
			}
			ctx.fillStyle = P.bg;
			ctx.fillRect(0, 0, W, H);
			ctx.globalAlpha = 1;
			const gx = cx - cam.x * s, gy = cy - cam.y * s, gr = Math.max(60, g.outer * s * 1.05);
			const grad = ctx.createRadialGradient(gx, gy, 0, gx, gy, gr);
			grad.addColorStop(0, theme === "dark" ? "rgba(95,211,220,.055)" : "rgba(47,111,214,.045)");
			grad.addColorStop(1, "rgba(0,0,0,0)");
			ctx.fillStyle = grad;
			ctx.fillRect(0, 0, W, H);
		}
		const F = fe ? formGeom() : null, fo = 1 - fe;
		ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * (cx - cam.x * s), dpr * (cy - cam.y * s));
		const gr4 = (lvl) => grow(bt, lvl);
		const se = layoutMode === "radial" ? s * g.R4 / LOOK_R : s * .95, ws = se / s;
		const X = (n) => n.vx, Y = (n) => n.vy;
		const vx0 = cam.x - cx / s - 90, vx1 = cam.x + (W - cx) / s + 90, vy0 = cam.y - cy / s - 90, vy1 = cam.y + (H - cy) / s + 90;
		const focusLin = /* @__PURE__ */ new Set();
		for (let n = g.byId.get(focusId); n && n.level > 0; n = n.parent) focusLin.add(n.id);
		const hoverLin = /* @__PURE__ */ new Set();
		for (let n = g.byId.get(hoverId); n && n.level > 0; n = n.parent) hoverLin.add(n.id);
		const wallFocus = layoutMode === "wall" && (hoverId || focusId && focusId !== "root" || dissectIds.size > 0);
		if (part !== "dots") {
			if (layoutMode === "radial") {
				const inner = g.R4 + 6, outer = g.outer + 2;
				for (const st of g.styles) {
					const a = (st.al ?? 1) * gr4(3) * fo;
					if (a < .02) continue;
					ctx.globalAlpha = a * (st.id === focusId || st.id === hoverId ? .22 : .09);
					ctx.fillStyle = colN(st);
					const sp = st.step ?? g.step, b0 = angOf(st.top, st.a0 - sp * .6), b1 = angOf(st.top, st.a1 + sp * .6), bk = kOf(st.top) * gr4(4);
					ctx.beginPath();
					ctx.arc(0, 0, outer * bk, b0, b1);
					ctx.arc(0, 0, inner * bk, b1, b0, true);
					ctx.closePath();
					ctx.fill();
				}
			} else if (layoutMode === "tree" && g.bands) {
				ctx.lineWidth = 1 / Math.max(s, .3);
				ctx.strokeStyle = P.line;
				for (const b of g.bands) {
					ctx.globalAlpha = .45 * fo;
					ctx.beginPath();
					ctx.moveTo(g.bounds.x0 - 20, b.y);
					ctx.lineTo(g.bounds.x1 + 20, b.y);
					ctx.stroke();
				}
			}
			ctx.lineCap = "round";
			for (const n of g.byId.values()) {
				if (n.level === 0) continue;
				if (n.level === 4 && layoutMode === "radial") continue;
				const p = n.parent;
				if (layoutMode !== "radial" && p.level === 0) continue;
				const a = Math.min(n.al ?? 1, p.al ?? 1) * fo;
				if (a < .02) continue;
				const hot = focusLin.has(n.id) || hoverLin.has(n.id) || dissectIds.has(n.id);
				if (n.level === 4) {
					const baseA = layoutMode === "wall" ? hot ? .85 : wallFocus ? .03 : .09 : hot ? .88 : lit || dissectIds.size ? .14 : .28;
					ctx.globalAlpha = a * baseA;
					ctx.strokeStyle = colN(n);
					ctx.lineWidth = (hot ? 2.1 : 1) / Math.max(s, .4);
					strokeEdge(p, n, X, Y);
					continue;
				}
				const baseA = layoutMode === "wall" ? hot ? .85 : .16 : p.level === 0 ? .28 : hot ? .9 : .55;
				ctx.globalAlpha = a * baseA;
				ctx.strokeStyle = colN(n);
				ctx.lineWidth = (hot || a > .5 && lit ? 2.2 : 1.2) / Math.max(se, .35) * ws;
				strokeEdge(p, n, X, Y);
			}
			if (crossLinks?.list?.length) {
				ctx.save();
				ctx.lineCap = "round";
				for (const e of crossLinks.list) {
					const aNode = g.byId.get(e.from), bNode = g.byId.get(e.to);
					if (!aNode || !bNode) continue;
					const x0 = X(aNode), y0 = Y(aNode), x1 = X(bNode), y1 = Y(bNode);
					let bx, by;
					if (layoutMode === "radial") {
						bx = (x0 + x1) * .28;
						by = (y0 + y1) * .28;
					} else if (layoutMode === "tree") {
						bx = (x0 + x1) / 2;
						by = Math.min(y0, y1) + Math.abs(y1 - y0) * .45;
					} else {
						bx = (x0 + x1) / 2;
						by = (y0 + y1) / 2 - 28;
					}
					const k = crossK, ax = x0 + (bx - x0) * k, ay = y0 + (by - y0) * k, cx2 = bx + (x1 - bx) * k, cy2 = by + (y1 - by) * k;
					ctx.globalAlpha = (e.alpha ?? .72) * fo;
					ctx.strokeStyle = e.color ?? (e.shared ? P.gold : colN(bNode));
					ctx.lineWidth = (e.w ?? 1.5) / Math.max(s, .35);
					ctx.setLineDash(e.dashed ? [5 / Math.max(s, .35), 4 / Math.max(s, .35)] : []);
					ctx.beginPath();
					ctx.moveTo(x0, y0);
					ctx.quadraticCurveTo(ax, ay, ax + (cx2 - ax) * k, ay + (cy2 - ay) * k);
					ctx.stroke();
				}
				ctx.restore();
			}
			const ln = links && g.byId.get(links.from);
			if (ln) {
				const x0 = X(ln), y0 = Y(ln);
				for (const { id, w } of links.list) {
					const m = g.byId.get(id);
					if (!m) continue;
					const x1 = poses && m.px != null ? m.px : X(m), y1 = poses && m.py != null ? m.py : Y(m);
					const bx = layoutMode === "radial" ? (x0 + x1) * .22 : (x0 + x1) * .5, by = layoutMode === "radial" ? (y0 + y1) * .22 : (y0 + y1) * .5 - 40;
					const k = linkK, ax = x0 + (bx - x0) * k, ay = y0 + (by - y0) * k, cx2 = bx + (x1 - bx) * k, cy2 = by + (y1 - by) * k;
					ctx.globalAlpha = (.25 + .6 * w) * fo * (1 - .6 * danceK);
					ctx.strokeStyle = lens && lens(m.t) || colN(m);
					ctx.lineWidth = (1 + 1.6 * w) / Math.max(s, .35);
					ctx.beginPath();
					ctx.moveTo(x0, y0);
					ctx.quadraticCurveTo(ax, ay, ax + (cx2 - ax) * k, ay + (cy2 - ay) * k);
					ctx.stroke();
				}
			}
		}
		if (part !== "base") {
			if (!!leafImage && !F && (layoutMode !== "radial" || CARD_CFG.radialW * s >= 7.5)) {
				const draws = [];
				for (const n of g.leaves) {
					const x = n.vx, y = n.vy;
					if (x < vx0 || x > vx1 || y < vy0 || y > vy1) continue;
					const a0 = n.al ?? 1;
					if (a0 < .02) continue;
					const isSel = n.id === focusId, isHov = n.id === hoverId, isDx = dissectIds.has(n.id);
					const a = wallFocus && !isSel && !isHov && !isDx && !focusLin.has(n.parent?.id) ? Math.min(a0, .22) : a0;
					const cw = n.cardW ?? CARD_CFG.radialW, ch = n.cardH ?? CARD_CFG.radialH;
					const lift = isSel || isHov || isDx ? 1.12 : 1;
					draws.push({
						n,
						x,
						y,
						a,
						cw: cw * lift,
						ch: ch * lift,
						prio: isSel ? 3 : isDx ? 2 : isHov ? 2 : 0
					});
				}
				draws.sort((a, b) => a.prio - b.prio);
				const px = 1 / Math.max(s, .35);
				for (const { n, x, y, a, cw, ch, prio } of draws) {
					const isSel = n.id === focusId, isHov = n.id === hoverId, isDx = dissectIds.has(n.id), c = lens && lens(n.t) || colN(n);
					const img = leafImage(n.t, Math.round(cw * s * dpr), now);
					const rad = Math.min(cw, ch) * .09;
					ctx.globalAlpha = a;
					if (prio > 0) {
						ctx.save();
						ctx.shadowColor = "rgba(0,0,0,.45)";
						ctx.shadowBlur = 16;
					}
					if (img) {
						ctx.save();
						ctx.beginPath();
						ctx.roundRect(x - cw / 2, y - ch / 2, cw, ch, rad);
						ctx.clip();
						ctx.drawImage(img, x - cw / 2, y - ch / 2, cw, ch);
						ctx.restore();
					} else {
						ctx.fillStyle = c;
						ctx.beginPath();
						ctx.roundRect(x - cw / 2, y - ch / 2, cw, ch, rad);
						ctx.fill();
					}
					if (prio > 0) ctx.restore();
					ctx.globalAlpha = isSel || isDx || isHov ? 1 : a * .72;
					ctx.strokeStyle = isDx ? P.gold : isSel || isHov ? c : big(n.t) ? P.gold : P.line;
					ctx.lineWidth = (isSel || isDx ? 2.4 : isHov ? 1.8 : big(n.t) ? 1.4 : .8) * px;
					ctx.beginPath();
					ctx.roundRect(x - cw / 2, y - ch / 2, cw, ch, rad);
					ctx.stroke();
					if (isDx) {
						const idx = [...dissectIds].indexOf(n.id) + 1, br = 7.5 * px, bx = x + cw / 2 - br * .4, by = y - ch / 2 + br * .4;
						ctx.globalAlpha = 1;
						ctx.fillStyle = P.gold;
						ctx.beginPath();
						ctx.arc(bx, by, br, 0, TAU);
						ctx.fill();
						ctx.fillStyle = "#0d1112";
						ctx.font = `700 ${(9 * px).toFixed(1)}px 'IBM Plex Mono', monospace`;
						ctx.textAlign = "center";
						ctx.textBaseline = "middle";
						ctx.fillText(String(idx), bx, by + .5 * px);
					}
				}
				ctx.globalAlpha = 1;
			} else {
				gr4(4);
				let buckets = /* @__PURE__ */ new Map(), rings = [];
				const keep = part === "dots" ? dots && dots.key === layerKey && dots : null, rec = part === "dots" && !keep ? dots = {
					key: layerKey,
					b: /* @__PURE__ */ new Map(),
					rings: []
				} : null;
				const onGpu = gp && ctx === fctx;
				if (keep && onGpu) for (const n of keep.rings) rings.push(n.vx, n.vy, n.br * n.vr);
				else if (keep) {
					for (const [k, ns] of keep.b) {
						const b = [];
						for (const n of ns) b.push(n.vx, n.vy, n.br * n.vr);
						buckets.set(k, b);
					}
					for (const n of keep.rings) rings.push(n.vx, n.vy, n.br * n.vr);
				} else for (const n of g.leaves) {
					const x = n.vx, y = n.vy;
					if (x < vx0 || x > vx1 || y < vy0 || y > vy1) continue;
					const a0 = n.al ?? 1, fm = F && n.fm, a = !F ? a0 : fm ? a0 + (1 - a0) * fe : a0 * fo;
					if (a < .02) continue;
					const on = a > .5;
					let r = (on && (big(n.t) || dissectIds.has(n.id)) ? DOT * 1.35 : DOT) * (.6 + .4 * a) * n.vr;
					if (fm) {
						if (fm[2]) r *= 1 - fe;
						else r += (F.r * (.8 + .2 * Math.sin(F.t - Math.hypot(fm[0] - F.c, fm[1] - F.c) * .55)) - r) * fe;
					}
					const k = (on || fm ? dissectIds.has(n.id) ? P.gold : lens ? lens(n.t) ?? P.mute : colN(n) : P.dim) + "|" + (fm ? fm[2] ? Math.round((1 - fe) * 8) / 8 : 1 : on ? Math.round(a * 8) / 8 : .55);
					let b = buckets.get(k);
					if (!b) buckets.set(k, b = []);
					b.push(x, y, r);
					if (on && !fm && ringed(n.t)) rings.push(x, y, r);
					if (rec) {
						n.br = r / n.vr;
						let ns = rec.b.get(k);
						if (!ns) rec.b.set(k, ns = []);
						ns.push(n);
						if (on && !fm && ringed(n.t)) rec.rings.push(n);
					}
				}
				const tiny = 2.5 / (s * dpr);
				if (onGpu) {
					if (gp.src !== dots) gp.load(dots, seedOf);
					gp.dance(ctx.getTransform(), glc.width, glc.height, poses, dpos);
				} else for (const [k, b] of buckets) {
					const [c, a] = k.split("|");
					if (+a < .02) continue;
					ctx.beginPath();
					for (let i = 0; i < b.length; i += 3) {
						const r = b[i + 2];
						if (r < tiny) {
							const h = r * .886;
							ctx.rect(b[i] - h, b[i + 1] - h, h * 2, h * 2);
						} else {
							ctx.moveTo(b[i] + r, b[i + 1]);
							ctx.arc(b[i], b[i + 1], r, 0, TAU);
						}
					}
					ctx.globalAlpha = +a;
					ctx.fillStyle = c;
					ctx.fill();
				}
				if (F) drawFinders(F);
				if (rings.length) {
					ctx.globalAlpha = .9;
					ctx.strokeStyle = P.ink;
					ctx.lineWidth = 1 / Math.max(s, .5);
					ctx.beginPath();
					for (let i = 0; i < rings.length; i += 3) {
						ctx.moveTo(rings[i] + rings[i + 2], rings[i + 1]);
						ctx.arc(rings[i], rings[i + 1], rings[i + 2], 0, TAU);
					}
					ctx.stroke();
				}
			}
		}
		if (part !== "dots") {
			for (const n of g.byId.values()) {
				if (n.level === 4) continue;
				if (n.level === 0 && layoutMode !== "radial") continue;
				const a = (n.al ?? 1) * clamp$1(gr4(n.level), 0, 1) * fo;
				if (a < .02) continue;
				const x = X(n), y = Y(n), c = colN(n), k = Math.max(se, .45), sel = n.id === focusId || n.id === hoverId || dissectShared.has(n.id);
				ctx.globalAlpha = a;
				if (n.level === 0) {
					ctx.fillStyle = P.ink;
					ctx.beginPath();
					ctx.arc(0, 0, 7 / Math.max(se, .6) * ws, 0, TAU);
					ctx.fill();
					continue;
				}
				const baseR = layoutMode === "radial" ? n.level === 1 ? 26 : n.level === 2 ? 12 : 9.5 : n.level === 1 ? 28 : n.level === 2 ? 14 : 13;
				const r = layoutMode === "radial" ? baseR / Math.min(k, 1.6) * Math.min(1, .55 + se) * ws : baseR;
				const strokeC = dissectShared.has(n.id) ? P.gold : c;
				ctx.fillStyle = P.bg;
				ctx.strokeStyle = strokeC;
				ctx.lineWidth = layoutMode === "radial" ? (sel ? 3 : 1.8) / Math.min(k, 1.6) * ws : (sel ? 2.6 : 1.5) / Math.max(s, .5);
				ctx.beginPath();
				if (n.level === 2) ctx.roundRect(x - r * 1.15, y - r * .88, r * 2.3, r * 1.76, r * .48);
				else ctx.arc(x, y, r, 0, TAU);
				ctx.fill();
				ctx.stroke();
				if (dissectShared.has(n.id)) {
					ctx.globalAlpha = a * .24;
					ctx.fillStyle = P.gold;
					ctx.beginPath();
					ctx.arc(x, y, r * 1.45, 0, TAU);
					ctx.fill();
					ctx.globalAlpha = a;
				}
				if (drawIcon && r * s >= 6) {
					ctx.save();
					ctx.translate(x, y);
					const drawn = drawIcon(ctx, n, r * .6, strokeC, P.ink);
					ctx.restore();
					if (!drawn && n.level === 1) {
						ctx.globalAlpha = a * .22;
						ctx.fillStyle = c;
						ctx.beginPath();
						ctx.arc(x, y, r * .58, 0, TAU);
						ctx.fill();
					}
				} else if (n.level === 1) {
					ctx.globalAlpha = a * .22;
					ctx.fillStyle = c;
					ctx.beginPath();
					ctx.arc(x, y, r * .62, 0, TAU);
					ctx.fill();
				}
			}
			tags.length = 0;
			const away = [];
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
			ctx.globalAlpha = 1;
			const sx = (n) => cx + (X(n) - cam.x) * s, sy = (n) => cy + (Y(n) - cam.y) * s;
			ctx.lineJoin = "round";
			ctx.textBaseline = "middle";
			if (layoutMode === "tree" && g.bands) {
				ctx.font = "500 9px 'IBM Plex Mono', monospace";
				ctx.textAlign = "left";
				for (const b of g.bands) {
					const by = cy + (b.y - cam.y) * s;
					if (by < 48 || by > H - 40) continue;
					ctx.globalAlpha = .48 * fo;
					ctx.fillStyle = P.mute;
					const dy = b.level === 1 ? -34 : -10;
					ctx.fillText(`0${b.level} ${String(LV[b.level - 1] ?? "").toUpperCase()}`, 12, by + dy);
				}
				ctx.globalAlpha = 1;
			}
			const placed = [], lineageIds = /* @__PURE__ */ new Set();
			for (let f = g.byId.get(focusId); f; f = f.parent) lineageIds.add(f.id);
			const order = [...g.byId.values()].filter((n) => n.level > 0 && n.level < 4).sort((a, b) => a.level - b.level || (lineageIds.has(b.id) ? 1 : 0) - (lineageIds.has(a.id) ? 1 : 0));
			const room = (str, x, y, ux, h) => {
				const w = ctx.measureText(str).width, al = Math.abs(ux) < .3 ? "center" : ux > 0 ? "left" : "right", l = al === "center" ? x - w / 2 : al === "left" ? x : x - w;
				const box = {
					l: l - 3,
					r: l + w + 3,
					t: y - h / 2 - 1,
					b: y + h / 2 + 1
				};
				if (placed.some((p) => box.l < p.r && box.r > p.l && box.t < p.b && box.b > p.t)) return false;
				placed.push(box);
				return true;
			};
			const settle = (str, x, y, ux, uy) => {
				const dir = uy < 0 ? -1 : 1;
				for (let i = 0; i < 4; i++) {
					const yy = y + dir * i * 16;
					if (room(str, x, yy, ux, 15)) return yy;
				}
				room(str, x, y, ux, 15);
				return y;
			};
			const inView = (str, x, ux) => {
				const w = ctx.measureText(str).width, al = Math.abs(ux) < .3 ? "center" : ux > 0 ? "left" : "right", l = al === "center" ? x - w / 2 : al === "left" ? x : x - w, m = 8;
				return l < m ? x + (m - l) : l + w > W - m ? x - (l + w - (W - m)) : x;
			};
			for (const n of order) {
				const a = (n.al ?? 1) * clamp$1(gr4(n.level) * 1.2 - .2, 0, 1) * fo;
				const minS = layoutMode === "radial" ? [
					0,
					0,
					.42,
					.95
				][n.level] : [
					0,
					0,
					.24,
					.34
				][n.level];
				const fade = clamp$1((se - minS) / (minS * .35 + .05), 0, 1);
				const k = n.level === 1 ? Math.max(lblK, .9) : lblK;
				if (a * fade * k < .05) continue;
				let x = sx(n), y = sy(n);
				if (x < -120 || x > W + 120 || y < -40 || y > H + 40) {
					if (n.level === 1 && s >= 1.2 && layoutMode === "radial") away.push(n);
					continue;
				}
				ctx.globalAlpha = a * fade * k;
				if (layoutMode === "tree") {
					if (n.level === 1) {
						ctx.font = W < 600 ? "10.5px 'Archivo Black', sans-serif" : "13px 'Archivo Black', sans-serif";
						let lx = inView(cap(n.name), x, 0), ly = y - 28 * s - 12;
						ly = settle(cap(n.name), lx, ly, 0, -1);
						text(cap(n.name), lx, ly, 0, col(n.top), P.bg, n);
					} else if (n.level === 2) {
						ctx.font = "600 11.5px 'Instrument Sans', sans-serif";
						const ly = y + 14 * s + 11;
						if (room(n.name, x, ly, 0, 14)) text(n.name, x, ly, 0, P.ink, P.bg, n);
					} else {
						ctx.font = "10.5px 'IBM Plex Mono', monospace";
						const ly = y + 13 * s + 11;
						if (room(n.name, x, ly, 0, 13)) text(n.name, x, ly, 0, P.mute, P.bg, n);
					}
					continue;
				}
				if (layoutMode === "wall") {
					if (n.level === 1) {
						ctx.font = "12px 'Archivo Black', sans-serif";
						if (room(cap(n.name), x - 24 * s - 8, y, -1, 14)) text(cap(n.name), x - 24 * s - 8, y, -1, col(n.top), P.bg, n);
					} else if (n.level === 2) {
						ctx.font = "600 11px 'Instrument Sans', sans-serif";
						if (room(n.name, x - 14 * s - 6, y, -1, 13)) text(n.name, x - 14 * s - 6, y, -1, P.ink, P.bg, n);
					} else {
						ctx.font = "10px 'IBM Plex Mono', monospace";
						if (room(n.name, x - 12 * s - 6, y, -1, 12)) text(n.name, x - 12 * s - 6, y, -1, P.mute, P.bg, n);
					}
					continue;
				}
				const ux = Math.cos(n.va), uy = Math.sin(n.va);
				if (n.level === 1) {
					ctx.font = "13px 'Archivo Black', sans-serif";
					let lx = x + ux * 38 * Math.min(1, .55 + se), ly = y + uy * 30 * Math.min(1, .55 + se);
					lx = inView(cap(n.name), lx, ux);
					ly = settle(cap(n.name), lx, ly, ux, uy);
					text(cap(n.name), lx, ly, ux, col(n.top), P.bg, n);
				} else if (n.level === 2) {
					ctx.font = "600 12px 'Instrument Sans', sans-serif";
					if (room(n.name, x + ux * 18, y + uy * 18, ux, 14)) text(n.name, x + ux * 18, y + uy * 18, ux, P.ink, P.bg, n);
				} else {
					ctx.font = "11px 'IBM Plex Mono', monospace";
					if (room(n.name, x + ux * 14, y + uy * 14, ux, 13)) text(n.name, x + ux * 14, y + uy * 14, ux, P.mute, P.bg, n);
				}
			}
			if (away.length) {
				const r = R(), mx = r.x + r.w / 2, my = r.y + r.h / 2, near = /* @__PURE__ */ new Map();
				for (const L of g.leaves) {
					const d = (X(L) - cam.x) ** 2 + (Y(L) - cam.y) ** 2, b = near.get(L.top);
					if (!b || d < b.d) near.set(L.top, {
						L,
						d
					});
				}
				ctx.font = "10px 'Archivo Black', sans-serif";
				const put = [];
				for (const n of away.map((n) => ({
					n,
					b: near.get(n.top)
				})).filter((o) => o.b).sort((a, b) => a.b.d - b.b.d)) {
					const qx = sx(n.b.L), qy = sy(n.b.L);
					if (qx > r.x && qx < r.x + r.w && qy > r.y && qy < r.y + r.h) continue;
					const dx = qx - mx, dy = qy - my, k = Math.min((r.w / 2 - 44) / Math.abs(dx || 1e-6), (r.h / 2 - 14) / Math.abs(dy || 1e-6));
					const px = mx + dx * k, py = my + dy * k, lab = (dx < 0 ? "‹ " : "") + cap(n.n.name) + (dx >= 0 ? " ›" : ""), w2 = ctx.measureText(lab).width / 2 + 6;
					const keep = edgeTagKeep?.();
					if (keep != null && cap(n.n.name) !== cap(keep)) {
						if (labelStats) labelStats.dropped++;
						continue;
					}
					if (put.some((o) => Math.abs(o.x - px) < o.w + w2 && Math.abs(o.y - py) < 18)) continue;
					put.push({
						x: px,
						y: py,
						w: w2
					});
					ctx.globalAlpha = .8;
					text(lab, px, py, 0, col(n.n.top), P.bg, n.n, true);
				}
			}
		}
	}
	let glow = null;
	function setGlow(gid) {
		const now = performance.now();
		if (gid) glow = {
			gid,
			f: g.byId.get("f:" + gid),
			t0: now,
			out: 0,
			k: 0,
			k0: 0
		};
		else if (glow) glow.out = glow.out || now;
		kick();
	}
	function drawGlow(P) {
		const now = performance.now(), G = glow, f = g.byId.get("f:" + G.gid) ?? G.f, sm = (x) => x * x * (3 - 2 * x);
		G.k = G.out ? Math.max(0, G.k0 * (1 - (now - G.out) / 480)) : Math.min(1, (now - G.t0) / 320);
		if (G.out && G.k <= 0) {
			glow = null;
			return;
		}
		if (!G.out) G.k0 = G.k;
		const ox = layoutMode === "radial" || !f ? 0 : f.vx, oy = layoutMode === "radial" || !f ? 0 : f.vy;
		const k = sm(G.k), reach = (layoutMode === "radial" ? g.outer : g.outer * 2.1) + 40, run = reduced ? 1 : clamp$1((now - G.t0) / 1100, 0, 1), R = reach * (1 - Math.pow(1 - run, 4)) + 1;
		const px = 1 / cam.s, c = f ? colN(f) : P.ink, FE = 90;
		ctx.save();
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		ctx.globalAlpha = .34 * k;
		ctx.fillStyle = P.bg;
		ctx.fillRect(0, 0, W, H);
		ctx.restore();
		ctx.save();
		if (theme === "dark") ctx.globalCompositeOperation = "lighter";
		const hr = 34 * px, hub = ctx.createRadialGradient(ox, oy, 0, ox, oy, hr);
		hub.addColorStop(0, c);
		hub.addColorStop(1, "rgba(0,0,0,0)");
		ctx.globalAlpha = k * .45;
		ctx.fillStyle = hub;
		ctx.beginPath();
		ctx.arc(ox, oy, hr, 0, TAU);
		ctx.fill();
		if (f) {
			const nodes = subtree(f).map((id) => g.byId.get(id)), arms = nodes.filter((n) => layoutMode === "radial" ? n.level < 4 : n.level > 1), leaves = nodes.filter((n) => n.level === 4 && (n.al ?? 1) > .5);
			const fr = ctx.createRadialGradient(ox, oy, Math.max(0, R - FE), ox, oy, R + 1);
			fr.addColorStop(0, c);
			fr.addColorStop(1, "rgba(0,0,0,0)");
			ctx.lineCap = "round";
			ctx.strokeStyle = R > FE ? fr : c;
			const X = (n) => n.vx, Y = (n) => n.vy;
			for (const [w, a] of [[4.5, .14], [1.6, .68]]) {
				ctx.globalAlpha = a * k;
				ctx.lineWidth = w * px;
				for (const n of arms) {
					const p = n.parent;
					if (!p) continue;
					strokeEdge(p, n, X, Y);
				}
			}
			const steps = [
				[],
				[],
				[],
				[]
			];
			for (const n of leaves) {
				const d = (R - Math.hypot(n.vx - ox, n.vy - oy)) / FE;
				if (d > 0) steps[Math.min(3, Math.floor(sm(Math.min(1, d)) * 4))].push(n);
			}
			ctx.fillStyle = c;
			steps.forEach((list, i) => {
				if (!list.length) return;
				const a = k * (i + 1) / 4;
				if (layoutMode !== "radial" && list[0]?.cardW) {
					ctx.strokeStyle = c;
					ctx.lineWidth = 2.4 * px;
					ctx.globalAlpha = .78 * a;
					for (const n of list) {
						ctx.beginPath();
						ctx.roundRect(n.vx - n.cardW / 2 - 2 * px, n.vy - n.cardH / 2 - 2 * px, n.cardW + 4 * px, n.cardH + 4 * px, 6 * px);
						ctx.stroke();
					}
				} else {
					ctx.globalAlpha = .14 * a;
					ctx.beginPath();
					for (const n of list) {
						const r = DOT * 2.2 * n.vr;
						ctx.moveTo(n.vx + r, n.vy);
						ctx.arc(n.vx, n.vy, r, 0, TAU);
					}
					ctx.fill();
					ctx.globalAlpha = .74 * a;
					ctx.beginPath();
					for (const n of list) {
						const r = DOT * 1.1 * n.vr;
						ctx.moveTo(n.vx + r, n.vy);
						ctx.arc(n.vx, n.vy, r, 0, TAU);
					}
					ctx.fill();
				}
			});
		}
		ctx.restore();
	}
	const restLive = () => !!activity && motion && !reduced && !(playing && !playing.paused) && fe < .05;
	function drawRest(P, s) {
		const now = performance.now(), px = 1 / s;
		ctx.lineWidth = 1.4 * px;
		for (const n of g.leaves) {
			if ((n.al ?? 1) < .5) continue;
			const a = n.act ??= +activity(n.t) || 0;
			if (a < .05) continue;
			const ph = (now / 2800 + (n.seed ??= seedOf(n.id))) % 1, k = 1 - ph;
			ctx.globalAlpha = .55 * a * k * k;
			ctx.strokeStyle = colN(n);
			ctx.beginPath();
			ctx.arc(n.vx, n.vy, Math.max(DOT, 2 * px) + ph * (5 + 7 * a) * px, 0, TAU);
			ctx.stroke();
		}
		ctx.globalAlpha = 1;
	}
	function drawOverlay(bt) {
		const P = pal(), { cx, cy } = centre(), s = cam.s, g4 = grow(bt, 4);
		const X = (n) => n.vx, Y = (n) => n.vy;
		const sx = (n) => cx + (X(n) - cam.x) * s, sy = (n) => cy + (Y(n) - cam.y) * s;
		ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * (cx - cam.x * s), dpr * (cy - cam.y * s));
		if (glow) {
			drawGlow(P);
			ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * (cx - cam.x * s), dpr * (cy - cam.y * s));
		}
		if (restLive()) drawRest(P, s);
		const pn = playing && g.byId.get(playing.id);
		if (pn) {
			const x = pn.vx, y = pn.vy, c = colN(pn), px = 1 / s;
			const b = playing.paused || reduced ? null : playing.beat?.(), env = b ? Math.exp(-b.ph * (decay(pn.top) ?? 5)) * (.35 + .65 * (b.e ?? 1)) : 0;
			if (b) {
				ctx.globalAlpha = env * (.25 + .45 * b.acc);
				ctx.strokeStyle = c;
				ctx.lineWidth = 2 * px;
				ctx.beginPath();
				ctx.arc(x, y, 7.4 + (1 - Math.exp(-b.ph * 3)) * (10 + 10 * b.acc) * Math.max(px * 2, .6), 0, TAU);
				ctx.stroke();
				if (b.acc >= .7) {
					ctx.lineCap = "round";
					for (let n = pn.parent; n && n.level > 0; n = n.parent) {
						const p = n.parent, nx = n.vx, ny = n.vy, qx = p.vx || 0, qy = p.vy || 0;
						ctx.globalAlpha = env * (.35 + .4 * b.acc);
						ctx.strokeStyle = colN(n);
						ctx.lineWidth = (1.4 + 1.8 * b.acc) * px;
						ctx.beginPath();
						ctx.moveTo(qx, qy);
						if (p.level === 0) ctx.lineTo(nx, ny);
						else {
							const rm = (Math.hypot(qx, qy) + Math.hypot(nx, ny)) / 2;
							ctx.bezierCurveTo(Math.cos(p.va) * rm, Math.sin(p.va) * rm, Math.cos(n.va) * rm, Math.sin(n.va) * rm, nx, ny);
						}
						ctx.stroke();
					}
				}
				if (b.acc === 1) {
					if (wedge.id !== pn.top || wedge.g !== g) {
						let a0 = 1e400, a1 = -1e400;
						for (const st of g.styles) if (st.top === pn.top) {
							a0 = Math.min(a0, st.a0);
							a1 = Math.max(a1, st.a1);
						}
						Object.assign(wedge, {
							id: pn.top,
							g,
							a0,
							a1,
							sp: g.styles.find((st) => st.top === pn.top)?.step ?? g.step
						});
					}
					ctx.globalAlpha = env * .6;
					ctx.strokeStyle = col(pn.top);
					ctx.lineWidth = 3 * px;
					ctx.beginPath();
					ctx.arc(0, 0, (g.outer + 8) * g4 * kOf(pn.top), angOf(pn.top, wedge.a0 - wedge.sp * .6), angOf(pn.top, wedge.a1 + wedge.sp * .6));
					ctx.stroke();
					ctx.globalAlpha = env * .18;
					ctx.lineWidth = 1.5 * px;
					ctx.beginPath();
					ctx.arc(0, 0, g.R4 * (.98 + .04 * (1 - env)) * g4, 0, TAU);
					ctx.stroke();
				}
			}
			const rr = 8.9, ago = performance.now() - landT;
			if (playing.loading && !reduced) {
				const k = performance.now() % 700 / 700;
				ctx.globalAlpha = .25 + .6 * k;
				ctx.strokeStyle = c;
				ctx.lineWidth = 2 * px;
				ctx.beginPath();
				ctx.arc(x, y, rr + (1 - k) * (1 - k) * 22 * px, 0, TAU);
				ctx.stroke();
			}
			if (ago < 460 && !reduced) {
				const k = ago / 460;
				ctx.globalAlpha = .85 * (1 - k);
				ctx.strokeStyle = c;
				ctx.lineWidth = (2.6 - 1.6 * k) * px;
				ctx.beginPath();
				ctx.arc(x, y, rr + (1 - (1 - k) ** 3) * 30 * px, 0, TAU);
				ctx.stroke();
			}
			ctx.globalAlpha = 1;
			ctx.lineWidth = 2.6 * px;
			ctx.strokeStyle = P.line;
			ctx.beginPath();
			ctx.arc(x, y, rr, 0, TAU);
			ctx.stroke();
			ctx.strokeStyle = c;
			ctx.beginPath();
			ctx.arc(x, y, rr, -Math.PI / 2, -Math.PI / 2 + TAU * clamp$1(playing.progress?.() ?? 0, 0, 1));
			ctx.stroke();
			ctx.fillStyle = P.ink;
			ctx.beginPath();
			ctx.arc(x, y, DOT * .55, 0, TAU);
			ctx.fill();
		}
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		ctx.globalAlpha = 1;
		ctx.textBaseline = "middle";
		drawRings(P, sx, sy);
		const pills = lblK < .05 ? [] : [.../* @__PURE__ */ new Set([
			rings ? null : playing?.id,
			rings ? null : focusId,
			...links && linkK > .9 ? links.list.slice(0, 5).map((l) => l.id) : [],
			...s > .7 ? featured : []
		])].map((id) => g.byId.get(id)).filter((n) => n?.level === 4);
		ctx.font = "italic 14px 'Instrument Serif', serif";
		const placed = [];
		for (const n of pills) {
			const x = sx(n), y = sy(n), rg = R();
			if (x < -20 || x > W + 20 || y < rg.y || y > rg.y + rg.h) continue;
			const label = n.name.length > 30 ? n.name.slice(0, 29) + "…" : n.name, w = ctx.measureText(label).width + 16, h = 22;
			let bx = x + 10, by = y - h - 6;
			if (bx + w > W - 6) bx = x - w - 10;
			if (by < rg.y + 4) by = y + 8;
			if (placed.some((p) => bx < p.x + p.w && bx + w > p.x && by < p.y + p.h && by + h > p.y)) continue;
			placed.push({
				x: bx,
				y: by,
				w,
				h
			});
			ctx.globalAlpha = Math.max(.35, n.al ?? 1) * lblK;
			ctx.fillStyle = P.panel;
			ctx.strokeStyle = colN(n);
			ctx.lineWidth = 1;
			ctx.beginPath();
			ctx.roundRect(bx, by, w, h, 11);
			ctx.fill();
			ctx.stroke();
			ctx.fillStyle = P.ink;
			ctx.textAlign = "left";
			ctx.fillText(label, bx + 8, by + h / 2 + .5);
		}
	}
	const ranges = /* @__PURE__ */ new Map();
	const envRange = (env) => {
		let r = ranges.get(env);
		if (!r) {
			const xs = [...env].map(Number), lo = Math.min(...xs);
			ranges.set(env, r = [lo, Math.max(lo + 1, ...xs)]);
		}
		return r;
	};
	function drawRings(P, sx, sy) {
		rings = null;
		const k = layerK(), pn = playing && g.byId.get(playing.id), L = k > 0 && pn && layersOf?.(pn.id);
		if (!L?.lanes?.length) return;
		const x = sx(pn), y = sy(pn), prog = clamp$1(playing.progress?.() ?? 0, 0, 1), now = -Math.PI / 2 + TAU * prog;
		rings = {
			x,
			y,
			lanes: L.lanes
		};
		ctx.lineCap = "butt";
		L.lanes.forEach((ln, i) => {
			const r = RING0 + i * RING_W, env = ln.env, [lo, hi] = envRange(env), N = Math.min(env.length, Math.max(48, Math.round(r * 2.2))), step = env.length / N;
			ctx.globalAlpha = k * .12;
			ctx.strokeStyle = ln.color;
			ctx.lineWidth = 1;
			ctx.beginPath();
			ctx.arc(x, y, r, 0, TAU);
			ctx.stroke();
			ctx.lineWidth = Math.max(1.2, TAU * r / N * .62);
			for (const played of [true, false]) {
				ctx.globalAlpha = k * (ln.on ? played ? 1 : .3 : .08);
				ctx.beginPath();
				for (let j = 0; j < N; j++) {
					const f = j / N;
					if (f < prog !== played) continue;
					let v = 0;
					for (let q = Math.floor(j * step); q < Math.min(env.length, Math.floor((j + 1) * step) || 1); q++) v = Math.max(v, +env[q]);
					if (v <= lo && lo === 0) continue;
					const a = -Math.PI / 2 + TAU * (f + .5 / N), h = 10 * (.12 + .88 * (v - lo) / (hi - lo)) / 2, c = Math.cos(a), s2 = Math.sin(a);
					ctx.moveTo(x + c * (r - h), y + s2 * (r - h));
					ctx.lineTo(x + c * (r + h), y + s2 * (r + h));
				}
				ctx.stroke();
			}
		});
		const rOut = RING0 + L.lanes.length * RING_W;
		ctx.globalAlpha = k;
		ctx.strokeStyle = P.ink;
		ctx.lineWidth = 1.5;
		ctx.lineCap = "round";
		ctx.beginPath();
		ctx.moveTo(x + Math.cos(now) * 24, y + Math.sin(now) * 24);
		ctx.lineTo(x + Math.cos(now) * (rOut - 2), y + Math.sin(now) * (rOut - 2));
		ctx.stroke();
		ctx.font = "10px 'IBM Plex Mono', monospace";
		ctx.textBaseline = "middle";
		const lx = x - rOut - 10, n = L.lanes.length;
		L.lanes.forEach((ln, i) => {
			const ly = y + ((n - 1) / 2 - i) * 14;
			ctx.globalAlpha = k * (ln.on ? 1 : .35);
			text(ln.name.split(" ")[0].toLowerCase(), lx - 10, ly, -1, ln.color, P.bg);
			ctx.fillStyle = ln.color;
			ctx.beginPath();
			ctx.arc(lx - 3, ly, 3, 0, TAU);
			ctx.fill();
		});
	}
	function text(str, x, y, ux, fill, halo, node, edge = false) {
		ctx.textAlign = Math.abs(ux) < .3 ? "center" : ux > 0 ? "left" : "right";
		let s = String(str), tx = x;
		const tm = guardLabels ? ctx.getTransform?.() : null;
		const screenSpace = !tm || Math.abs(tm.b) < 1e-4 && Math.abs(tm.c) < 1e-4;
		if (guardLabels && screenSpace && W > 24) {
			const PAD = 8, room = Math.max(24, W - 16);
			let w = ctx.measureText(s).width;
			if (w > room) {
				const chars = [...s];
				while (chars.length > 1 && ctx.measureText(chars.join("") + "…").width > room) chars.pop();
				s = chars.join("").trimEnd() + "…";
				w = ctx.measureText(s).width;
				if (labelStats) labelStats.cut++;
			}
			const l = ctx.textAlign === "center" ? tx - w / 2 : ctx.textAlign === "right" ? tx - w : tx;
			if (l < PAD) tx += PAD - l;
			else if (l + w > W - PAD) tx -= l + w - (W - PAD);
			if (labelStats) {
				labelStats.drawn++;
				if (tx !== x) labelStats.moved++;
				const nl = ctx.textAlign === "center" ? tx - w / 2 : ctx.textAlign === "right" ? tx - w : tx;
				if (nl < 0 || nl + w > W) labelStats.outside++;
			}
		}
		if (node) {
			const w = ctx.measureText(s).width, l = ctx.textAlign === "center" ? tx - w / 2 : ctx.textAlign === "left" ? tx : tx - w;
			tags.push({
				n: node,
				l: l - 8,
				r: l + w + 8,
				t: y - 16,
				b: y + 16,
				edge
			});
		}
		ctx.strokeStyle = halo;
		ctx.lineWidth = 6;
		ctx.lineJoin = "round";
		ctx.strokeText(s, tx, y);
		ctx.fillStyle = fill;
		ctx.fillText(s, tx, y);
	}
	let hoverId = null;
	canvas.addEventListener("pointermove", (e) => {
		if (e.pointerType !== "mouse" || pan) return;
		const p = local(e), h = hit(p.x, p.y);
		const id = h?.id ?? null;
		canvas.style.cursor = h ? "pointer" : "grab";
		if (id !== hoverId) {
			hoverId = id;
			onHover?.(h ?? null);
			kick();
		}
	}, sig);
	canvas.addEventListener("pointerleave", () => {
		if (hoverId) {
			hoverId = null;
			onHover?.(null);
			kick();
		}
	}, sig);
	resize();
	return {
		get graph() {
			return g;
		},
		get cam() {
			return cam;
		},
		get layoutMode() {
			return layoutMode;
		},
		setLayoutMode,
		get theme() {
			return theme;
		},
		setMotion(v) {
			motion = !!v;
			kick();
		},
		get motion() {
			return motion;
		},
		get labels() {
			return lblK;
		},
		get tags() {
			return tags.map((g) => ({
				id: g.n.id,
				top: g.n.top,
				x: (g.l + g.r) / 2,
				y: (g.t + g.b) / 2
			}));
		},
		setFormation,
		get formation() {
			return !!form?.on;
		},
		setTracks,
		setGlow,
		get glow() {
			return glow && {
				gid: glow.gid,
				k: glow.k
			};
		},
		setLit,
		setDissect,
		setCrossLinks,
		setFeatured,
		setPlaying,
		setTheme,
		setLens,
		setLinks,
		setLayers,
		zoomOn,
		focus,
		flyToIds,
		fitAll,
		kick,
		redraw,
		resize,
		destroy,
		setKeepEdgeTag(fn) {
			edgeTagKeep = typeof fn === "function" ? fn : () => fn;
			kick();
		},
		toScreen(x, y) {
			const r = R();
			return {
				x: r.x + r.w / 2 + (x - cam.x) * cam.s,
				y: r.y + r.h / 2 + (y - cam.y) * cam.s
			};
		},
		setItems: setTracks,
		get org() {
			return org;
		},
		flyCam(c, ms) {
			flyTo({ ...c }, ms);
		},
		get layerK() {
			return layerK();
		},
		get region() {
			return R();
		},
		setBackdrop,
		get loupe() {
			return loupe && {
				...loupeAt(),
				m: loupe.m,
				id: loupe.n?.id ?? null,
				cross: loupe.w
			};
		},
		hitAt(sx, sy) {
			return hit(sx, sy);
		},
		screenOf(id) {
			const n = g.byId.get(id);
			if (!n) return null;
			const { cx, cy } = centre();
			return {
				x: cx + ((n.vx ?? n.x) - cam.x) * cam.s,
				y: cy + ((n.vy ?? n.y) - cam.y) * cam.s
			};
		},
		inView(id, m = 0) {
			const p = this.screenOf(id), r = R();
			return !!p && p.x >= r.x + m && p.x <= r.x + r.w - m && p.y >= r.y + m && p.y <= r.y + r.h - m;
		},
		get focusId() {
			return focusId;
		},
		set focusId(v) {
			focusId = v;
			kick();
		},
		get hoverId() {
			return hoverId;
		}
	};
}
var isWordCh = (c) => /[\p{L}\p{N}]/u.test(c);
function at(text, w) {
	let i = text.indexOf(w), inner = 0;
	while (i >= 0) {
		if (i === 0 || !isWordCh(text[i - 1])) return 1;
		inner = .25;
		i = text.indexOf(w, i + 1);
	}
	return inner;
}
function prepHay(t, hayOf) {
	const h = hayOf(t);
	t.hay = {
		title: String(h.title ?? "").toLowerCase(),
		author: String(h.author ?? "").toLowerCase(),
		meta: String(h.meta ?? "").toLowerCase(),
		desc: String(h.desc ?? "").toLowerCase()
	};
	return t;
}
var dot = (a, b) => {
	let d = 0;
	const n = Math.min(a.length, b.length);
	for (let j = 0; j < n; j++) d += a[j] * b[j];
	return d / 16129;
};
function quantise(data, dim = 384, k = 0) {
	const v = new Int8Array(dim);
	for (let j = 0; j < dim; j++) v[j] = Math.max(-127, Math.min(127, Math.round(data[k * dim + j] * 127)));
	return v;
}
function search(items, opts = {}) {
	const pool = items.filter((t) => (!opts.picks || opts.picks.has(t.id)) && (!opts.keep || opts.keep(t)));
	const q = (opts.q || "").trim();
	const qv = opts.like?.v ?? opts.qv;
	if (!q && !qv) return {
		hits: pool.map((t) => ({
			t,
			score: 0
		})),
		ranked: false
	};
	const ex = opts.expand ? opts.expand(q.toLowerCase()) : q.toLowerCase();
	const toks = q ? [...new Set(ex.split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1))] : [];
	const lexOf = (t) => {
		if (!toks.length || !t.hay) return 0;
		let s = 0;
		for (const w of toks) {
			const h = t.hay;
			s += 3 * at(h.title, w) + 2 * at(h.author, w) + 1.6 * at(h.meta, w) + .8 * at(h.desc, w);
		}
		const ql = q.toLowerCase();
		if (q.length > 3 && (at(t.hay.title, ql) === 1 || at(t.hay.author, ql) === 1)) s += 8;
		return s;
	};
	const rows = pool.map((t) => ({
		t,
		lex: lexOf(t),
		sim: qv && t.v ? dot(qv, t.v) : null
	}));
	const lexMax = Math.max(1e-6, ...rows.map((r) => r.lex));
	const sims = rows.map((r) => r.sim).filter((x) => x !== null).sort((a, b) => b - a);
	const top = sims[0] ?? 0, floor = sims[Math.floor(sims.length * .6)] ?? 0;
	for (const r of rows) {
		const lexN = r.lex / lexMax;
		const semN = r.sim === null ? 0 : Math.max(0, (r.sim - floor) / Math.max(1e-6, top - floor));
		r.score = sims.length ? (toks.length ? .62 * semN + .38 * lexN : semN) + (r.lex >= 8 ? 1 : 0) : lexN;
	}
	if (opts.like) rows.forEach((r) => {
		if (r.t === opts.like) r.score = 9;
	});
	rows.sort((a, b) => b.score - a.score);
	const best = rows[0]?.score ?? 0;
	return {
		hits: rows.filter((r, i) => r.score > 0 && (r.score >= best * .42 || i < 24)).slice(0, 160).map((r) => ({
			t: r.t,
			score: r.score,
			sim: r.sim,
			lex: r.lex
		})),
		ranked: true
	};
}
var expander = (rules = []) => (q) => [q, ...rules.filter(([re]) => re.test(q)).map(([, x]) => x)].join(" ");
function attachVectors(items, buf, dim = 384) {
	const bytes = buf?.byteLength ?? 0;
	if (!bytes || bytes % dim || bytes / dim > items.length) return 0;
	const vec = buf instanceof Int8Array ? buf : new Int8Array(buf), n = bytes / dim;
	for (let i = 0; i < n; i++) items[i].v = vec.subarray(i * dim, (i + 1) * dim);
	return n;
}
// node_modules/atlas-engine/src/core/similar.js
var clamp = (x, a, b) => Math.max(a, Math.min(b, x));
function neighbours(seed, pool, scorers, { k = 8, whyAt = .6, fallback = "close overall" } = {}) {
	const rows = [];
	for (const u of pool) {
		if (u === seed || u.id === seed.id) continue;
		rows.push({
			t: u,
			s: scorers.map((sc) => sc.score(seed, u))
		});
	}
	scorers.forEach((sc, j) => {
		if (!sc.rescale) return;
		const vs = rows.map((r) => r.s[j]).filter((x) => x != null).sort((a, b) => a - b);
		const lo = vs[Math.floor(vs.length * .5)] ?? 0, hi = vs[vs.length - 1] ?? 1;
		for (const r of rows) if (r.s[j] != null) r.s[j] = clamp((r.s[j] - lo) / Math.max(1e-6, hi - lo), 0, 1);
	});
	for (const r of rows) {
		let s = 0, w = 0;
		scorers.forEach((sc, j) => {
			if (r.s[j] != null) {
				s += sc.w * r.s[j];
				w += sc.w;
			}
		});
		r.score = w ? s / w : 0;
	}
	rows.sort((a, b) => b.score - a.score);
	return rows.slice(0, k).map((r) => {
		const why = scorers.map((sc, j) => sc.why && r.s[j] != null && r.s[j] >= whyAt ? sc.why(seed, r.t, r.s[j]) : null).filter(Boolean);
		return {
			t: r.t,
			score: r.score,
			parts: Object.fromEntries(scorers.map((sc, j) => [sc.id, r.s[j]])),
			why: why.length ? why.slice(0, 3).join(" · ") : fallback
		};
	});
}
function tuneMatch(seed, target, pool, { k = 6, withSeed = false, words = {}, tiebreak = null } = {}) {
	const keys = Object.keys(target).filter((m) => seed.p?.[m] != null);
	const moved = new Set(keys.filter((m) => Math.abs(target[m] - seed.p[m]) > .02));
	const rows = [];
	for (const u of pool) {
		if (u === seed && !withSeed || !u.p) continue;
		let s = 0, w = 0;
		for (const m of keys) {
			if (u.p[m] == null) continue;
			const wt = moved.has(m) ? 3 : 1, d = Math.abs(u.p[m] - target[m]);
			s += wt * (1 - d) ** 2;
			w += wt;
		}
		if (w) rows.push({
			t: u,
			fit: s / w,
			tb: tiebreak ? tiebreak(seed, u) ?? 0 : 0
		});
	}
	for (const r of rows) r.score = tiebreak ? .85 * r.fit + .15 * r.tb : r.fit;
	rows.sort((a, b) => b.score - a.score);
	return rows.slice(0, k).map((r) => {
		const near = [...moved].filter((m) => Math.abs(r.t.p[m] - target[m]) < .12).map((m) => {
			const [lo, hi] = words[m] ?? [`less ${m}`, `more ${m}`];
			return r.t.p[m] > seed.p[m] ? hi : lo;
		});
		return {
			...r,
			why: near.length ? near.slice(0, 3).join(" · ") : r.fit > .9 ? "close on every meter" : "nearest overall"
		};
	});
}
// node_modules/atlas-engine/src/core/measure.js
function percentiles(items, keys) {
	const sorted = {};
	for (const k of keys) sorted[k] = items.map((t) => t.m?.[k]).filter((v) => v != null && Number.isFinite(+v)).map(Number).sort((a, b) => a - b);
	const pct = (k, v) => {
		const a = sorted[k];
		if (!a?.length || v == null) return null;
		let lo = 0, hi = a.length;
		while (lo < hi) {
			const m = lo + hi >> 1;
			a[m] < v ? lo = m + 1 : hi = m;
		}
		return lo / a.length;
	};
	for (const t of items) {
		t.p = {};
		for (const k of keys) {
			const v = t.m?.[k];
			if (v != null) t.p[k] = pct(k, +v);
		}
	}
	return pct;
}
var UNMEASURED = Object.freeze({
	id: "none",
	name: "Unmeasured",
	color: "#8a857a",
	night: "#8f8a80",
	ask: "no measurement"
});
function lens$1(groups, top, inner) {
	const all = [...groups, UNMEASURED], byId = Object.fromEntries(all.map((G, i) => [G.id, {
		...G,
		i
	}]));
	const of = (t) => top(t) ?? "none";
	const path = (t) => {
		const G = byId[of(t)];
		return [[
			G.id,
			G.name,
			G.i
		], ...inner(t)];
	};
	return {
		groups: all,
		byId,
		of,
		path
	};
}
function bandLens(key, names, stops, inner) {
	const n = names.length;
	const groups = names.map((name, i) => {
		const c = ramp(stops, (i + .5) / n);
		return {
			id: name.toLowerCase(),
			name,
			color: c,
			night: c,
			ask: `${Math.round(i * 100 / n)}–${Math.round((i + 1) * 100 / n)}th pct`
		};
	});
	return lens$1(groups, (t) => t.p?.[key] == null ? null : groups[Math.min(n - 1, Math.floor(t.p[key] * n))].id, inner);
}
// node_modules/atlas-engine/src/core/adapter.js
var isColor = (c) => typeof c === "string" && /^(#[0-9a-f]{6}|rgb\(|hsl\()/i.test(c);
function validateAdapter(A) {
	const err = [];
	if (!A || typeof A !== "object") return ["adapter is not an object"];
	if (!A.title) err.push("title is required");
	if (!Array.isArray(A.levels) || A.levels.length !== 4) err.push("levels must name the 4 rings (group, sub-group, wedge, item)");
	if (!Array.isArray(A.groups) || !A.groups.length) err.push("groups (ring-1 palette) must be a non-empty list");
	const gids = /* @__PURE__ */ new Set();
	for (const G of A.groups ?? []) {
		if (!G?.id || !G?.name) err.push(`group ${JSON.stringify(G?.id)} needs id and name`);
		if (!isColor(G?.color) || !isColor(G?.night)) err.push(`group ${G?.id} needs day (color) and night colours`);
		if (gids.has(G?.id)) err.push(`group id ${G.id} is repeated`);
		gids.add(G?.id);
	}
	const lids = /* @__PURE__ */ new Set();
	for (const L of A.lenses ?? []) {
		if (!L?.id || !L?.name) {
			err.push("every lens needs id and name");
			continue;
		}
		if (lids.has(L.id)) err.push(`lens id ${L.id} is repeated`);
		lids.add(L.id);
		if (L.id === "path") continue;
		if (L.groups) {
			if (typeof L.of !== "function") err.push(`lens ${L.id}: groups need of(item)`);
			for (const G of L.groups) if (!G?.id || !isColor(G?.night)) err.push(`lens ${L.id}: group ${G?.id} needs id and a night colour`);
		} else if (L.key) {
			if (!Array.isArray(L.bands) || L.bands.length < 2) err.push(`lens ${L.id}: bands needs 2+ names`);
			if (!Array.isArray(L.stops) || L.stops.length < 2) err.push(`lens ${L.id}: stops needs 2+ colours`);
		} else err.push(`lens ${L.id}: needs groups+of or key+bands+stops`);
	}
	if (A.lenses?.length && A.lenses[0].id !== "path") err.push("the first lens must be { id: \"path\" } (the default taxonomy)");
	return err;
}
function validateItems(items, A) {
	const err = [], ids = /* @__PURE__ */ new Set(), gids = new Set((A.groups ?? []).map((G) => G.id));
	if (!Array.isArray(items)) return ["items must be a list"];
	items.forEach((t, i) => {
		const at = `item ${i} (${t?.id ?? "?"})`;
		if (typeof t?.id !== "string" || !t.id) {
			err.push(`${at}: id must be a non-empty string`);
			return;
		}
		if (ids.has(t.id)) err.push(`${at}: id is repeated`);
		ids.add(t.id);
		if (!t.name) err.push(`${at}: name is required`);
		if (!Array.isArray(t.path) || t.path.length !== 3 || t.path.some((p) => !Array.isArray(p) || !p[0] || !p[1])) err.push(`${at}: path must be 3 [id, name] pairs`);
		else if (!gids.has(t.path[0][0])) err.push(`${at}: ring-1 group ${t.path[0][0]} is not in adapter.groups`);
		for (const [k, v] of Object.entries(t.m ?? {})) if (v != null && !Number.isFinite(+v)) err.push(`${at}: m.${k} is not a number`);
	});
	return err;
}
var measuredKeys = (A) => [.../* @__PURE__ */ new Set([...(A.lenses ?? []).filter((L) => L.key).map((L) => L.key), ...(A.meters ?? []).map((M) => M.key)])];
function measure(items, A) {
	return percentiles(items, measuredKeys(A));
}
function tintTable(items, A) {
	const fixed = A.tints ?? {}, by = /* @__PURE__ */ new Map();
	for (const t of items) {
		const g = t.path[0][0], s = t.path[1][0];
		if (!by.has(g)) by.set(g, /* @__PURE__ */ new Set());
		by.get(g).add(s);
	}
	const out = {};
	for (const [g, set] of by) {
		const subs = [...set].sort(), n = subs.length;
		subs.forEach((s, i) => {
			const k = n > 1 ? i / (n - 1) : .5;
			out[g + "|" + s] = fixed[s] ?? [Math.round(-16 + 32 * k), Math.round(10 - 20 * k)];
		});
	}
	return out;
}
function organise(A, lensId, items) {
	const L = (A.lenses ?? [{
		id: "path",
		name: A.levels?.[0] ?? "Group"
	}]).find((x) => x.id === lensId) ?? { id: "path" };
	const tints = tintTable(items, A), gIx = Object.fromEntries(A.groups.map((G, i) => [G.id, i])), n = A.groups.length;
	const light = (i) => Math.round(12 - 26 * (i ?? 0) / Math.max(1, n - 1));
	const rank2 = (t) => t.path[1][2] ?? 0, rank3 = (t) => t.path[2][2] ?? 0;
	if (L.id === "path") {
		const byId = Object.fromEntries(A.groups.map((G, i) => [G.id, {
			...G,
			i
		}]));
		return {
			id: "path",
			lens: L,
			groups: A.groups.map((G, i) => ({
				...G,
				i
			})),
			byId,
			of: (t) => t.path[0][0],
			path: (t) => [
				[
					t.path[0][0],
					byId[t.path[0][0]]?.name ?? t.path[0][1],
					gIx[t.path[0][0]] ?? 99
				],
				[
					t.path[1][0],
					t.path[1][1],
					rank2(t),
					tints[t.path[0][0] + "|" + t.path[1][0]]
				],
				[
					t.path[2][0],
					t.path[2][1],
					rank3(t)
				]
			],
			color: null
		};
	}
	const inner = (t) => [[
		t.path[0][0],
		A.groups[gIx[t.path[0][0]]]?.name ?? t.path[0][1],
		gIx[t.path[0][0]] ?? 99,
		[0, light(gIx[t.path[0][0]])]
	], [
		t.path[1][0],
		t.path[1][1],
		rank2(t)
	]];
	let o;
	if (L.groups) o = lens$1(L.groups, (t) => L.of(t) ?? null, inner);
	else {
		o = bandLens(L.key, L.bands, L.stops, inner);
		o.groups.forEach((G, i) => {
			if (L.asks?.[i]) G.ask = L.asks[i];
		});
		for (const G of o.groups) if (L.asks) o.byId[G.id].ask = G.ask;
	}
	if (L.none) {
		o.groups = o.groups.map((G) => G.id === "none" ? {
			...G,
			name: L.none,
			ask: L.noneAsk ?? G.ask
		} : G);
		o.byId.none.name = L.none;
		if (L.noneAsk) o.byId.none.ask = L.noneAsk;
	}
	const color = L.key && L.color ? (t) => t.p?.[L.key] == null ? null : ramp(L.stops, quant(t.p[L.key])) : null;
	return {
		id: L.id,
		lens: L,
		groups: o.groups,
		byId: o.byId,
		of: o.of,
		path: o.path,
		color
	};
}
function lensStops(A, lensId) {
	const L = (A.lenses ?? []).find((x) => x.id === lensId);
	if (!L || L.id === "path") return A.groups.map((G) => G.night);
	if (L.groups) return L.groups.map((G) => G.night);
	return L.stops.map((s) => `rgb(${s})`);
}
var leafOrder = (A) => {
	const r = A.radius ?? (() => null);
	return (a, b) => {
		const x = r(a), y = r(b);
		return (x == null ? -1 : 0) - (y == null ? -1 : 0) || (x ?? 0) - (y ?? 0) || String(a.name).localeCompare(String(b.name));
	};
};
Object.freeze([
	"./core/*",
	"./render/*",
	"./ui/*",
	"./app/*",
	"./native/*",
	"./tools/*"
]);
Object.freeze([
	"src/app/app.js",
	"src/app/shell.js",
	"src/core/adapter.js",
	"src/core/beats.js",
	"src/core/browse.js",
	"src/core/color.js",
	"src/core/graph.js",
	"src/core/hash.js",
	"src/core/layout.js",
	"src/core/links.js",
	"src/core/measure.js",
	"src/core/motion.js",
	"src/core/portfolio.js",
	"src/core/search.js",
	"src/core/sheet.js",
	"src/core/similar.js",
	"src/core/surface.js",
	"src/render/atlas.js",
	"src/render/dance.js",
	"src/ui/ask.js",
	"src/ui/briefing.js",
	"src/ui/cast.js",
	"src/ui/config.js",
	"src/ui/dom.js",
	"src/ui/embed-worker.js",
	"src/ui/gestures.js",
	"src/ui/haptics.js",
	"src/ui/model.js",
	"src/ui/party.js",
	"src/ui/qr.js",
	"src/ui/reference-lens.js",
	"src/ui/social.js",
	"src/ui/thumb-cache.js"
]);
var ADAPTER_CONTRACT = Object.freeze({
	required: Object.freeze([
		"title",
		"levels",
		"groups"
	]),
	core: Object.freeze([
		"id",
		"noun",
		"slug",
		"icon",
		"iconSVG",
		"caps",
		"data",
		"vectors",
		"embedMissing",
		"lenses",
		"radius",
		"tints",
		"layout",
		"meters",
		"meterHint",
		"scorers",
		"similarFallback",
		"similarLegend",
		"hay",
		"expansions",
		"browse",
		"browseGroups",
		"defaultLibMode",
		"pins",
		"picks",
		"facets",
		"facetLabel",
		"projects",
		"activity",
		"sources",
		"sourcesNote",
		"groupNote",
		"media",
		"noMedia",
		"tempo",
		"panel",
		"pretty",
		"home",
		"api",
		"tabs",
		"views",
		"emptyTitle",
		"tapHint",
		"idleHint",
		"teaseLabel",
		"fullscreenHint",
		"searchPlaceholder",
		"motionLabel",
		"ariaMap",
		"lineage",
		"itemLinks"
	]),
	capabilities: Object.freeze([
		"commandMenu",
		"menuPillLabel",
		"menuLabels",
		"layouts",
		"defaultLayout",
		"themes",
		"defaultTheme",
		"metroCard",
		"lightbox",
		"dissect",
		"portfolio",
		"briefing",
		"briefingKicker",
		"briefingSub",
		"ask",
		"importer",
		"layers",
		"layersName",
		"motion",
		"soundFeel",
		"leafImage",
		"leafCard",
		"drawIcon",
		"animatedItem",
		"guardLabels",
		"keepEdgeTag",
		"thumbHTML"
	]),
	hooks: Object.freeze([
		"card",
		"cardHero",
		"rowSub",
		"playerSub",
		"playerMeta",
		"onAction",
		"onContact"
	])
});
var ALL_ADAPTER_KEYS = Object.freeze(/* @__PURE__ */ new Set([
	...ADAPTER_CONTRACT.required,
	...ADAPTER_CONTRACT.core,
	...ADAPTER_CONTRACT.capabilities,
	...ADAPTER_CONTRACT.hooks
]));
function validateSurface(adapter) {
	if (!adapter || typeof adapter !== "object") return {
		ok: false,
		missing: [...ADAPTER_CONTRACT.required],
		unknown: [],
		capabilities: []
	};
	const keys = Object.keys(adapter);
	const missing = ADAPTER_CONTRACT.required.filter((k) => {
		const v = adapter[k];
		if (k === "groups" || k === "levels") return !Array.isArray(v) || v.length === 0;
		return !v;
	});
	const unknown = keys.filter((k) => !ALL_ADAPTER_KEYS.has(k));
	const capabilities = keys.filter((k) => ADAPTER_CONTRACT.capabilities.includes(k) && adapter[k] != null && adapter[k] !== false);
	return {
		ok: missing.length === 0 && unknown.length === 0,
		missing,
		unknown,
		capabilities
	};
}
// node_modules/atlas-engine/src/core/hash.js
var join$2 = (s) => [...s].join(",");
function encode$1(state, { defaultLens = "path", defaultView = "library", defaultBrowse = "groups", defaultLayout = "radial", selInPath = false } = {}) {
	const h = new URLSearchParams();
	if (state.q) h.set("q", state.q);
	const g = [...state.gs ?? /* @__PURE__ */ new Map()].filter(([, v]) => v?.size).map(([k, v]) => `${k}:${[...v].join(".")}`).join(";");
	if (g) h.set("g", g);
	if (state.pins?.size) h.set("pin", join$2(state.pins));
	if (state.picks?.size) h.set("p", join$2(state.picks));
	if (state.dissect?.size) h.set("dx", join$2(state.dissect));
	if (state.facet) h.set("fc", state.facet);
	if (state.project) h.set("pr", state.project);
	if (state.layout && state.layout !== defaultLayout) h.set("m", state.layout);
	if (state.sel && !selInPath) h.set("t", state.sel);
	if (state.lens && state.lens !== defaultLens) h.set("l", state.lens);
	if (state.view && state.view !== defaultView) h.set("v", state.view);
	if (state.plist && !String(state.plist.id ?? state.plist).startsWith("page:")) h.set("pl", state.plist.id ?? state.plist);
	if ((state.view ?? defaultView) === "library" && state.browse && state.browse !== defaultBrowse) h.set("br", state.browse);
	if ((state.view ?? defaultView) === "library" && state.open) h.set("bo", state.open);
	if ((state.view ?? defaultView) === "library" && state.libMode === "grid") h.set("lm", "grid");
	return h.toString();
}
function decode(hash, valid = {}) {
	const h = new URLSearchParams(String(hash ?? "").replace(/^#/, ""));
	const ok = (f, x) => f ? f(x) : true;
	const out = {
		q: h.get("q") ?? "",
		gs: /* @__PURE__ */ new Map(),
		picks: [],
		dissect: [],
		pins: /* @__PURE__ */ new Set()
	};
	for (const part of (h.get("g") ?? "").split(";")) {
		const [k, v] = part.split(":");
		if (!k || !v || valid.lenses && !valid.lenses.includes(k)) continue;
		const ids = v.split(".").filter((x) => x && ok(valid.group && ((g) => valid.group(k, g)), x));
		if (ids.length) out.gs.set(k, new Set(ids));
	}
	for (const p of (h.get("pin") ?? "").split(",")) if (p && ok(valid.pin, p)) out.pins.add(p);
	out.picks = (h.get("p") ?? "").split(",").filter((id) => id && ok(valid.item, id));
	out.dissect = (h.get("dx") ?? "").split(",").filter((id) => id && ok(valid.item, id));
	const fc = h.get("fc");
	if (fc && ok(valid.facet, fc)) out.facet = fc;
	const pr = h.get("pr");
	if (pr && ok(valid.project, pr)) out.project = pr;
	const m = h.get("m");
	if (m && (!valid.layouts || valid.layouts.includes(m))) out.layout = m;
	const l = h.get("l");
	if (l && (!valid.lenses || valid.lenses.includes(l))) out.lens = l;
	const v = h.get("v");
	if (v && (!valid.views || valid.views.includes(v))) out.view = v;
	const br = h.get("br");
	if (br && (!valid.browse || valid.browse.includes(br))) out.browse = br;
	const bo = h.get("bo");
	if (bo && /^[\w-]+:/.test(bo)) out.open = bo;
	const lm = h.get("lm");
	if (lm === "grid" || lm === "list") out.libMode = lm;
	const t = h.get("t");
	if (t && ok(valid.item, t)) out.sel = t;
	out.plist = h.get("pl");
	out.room = h.get("room");
	return out;
}
// node_modules/atlas-engine/src/core/browse.js
var keyOf = (s) => String(s ?? "").trim().toLowerCase().replace(/^the\s+/, "");
var byName = (a, b) => keyOf(a.name).localeCompare(keyOf(b.name));
function groupsBy(items, mode) {
	const m = /* @__PURE__ */ new Map();
	for (const t of items) {
		const ks = [mode.key(t)].flat().filter((x) => x != null && x !== "");
		for (const name of ks) {
			const k = keyOf(name);
			const e = m.get(k) ?? {
				key: k,
				name: String(name),
				items: []
			};
			e.items.push(t);
			m.set(k, e);
		}
	}
	return [...m.values()].map((e) => ({
		...e,
		name: mode.label ? mode.label(e.name, e.items) : e.name
	})).sort((a, b) => b.items.length - a.items.length || byName(a, b));
}
function detail(open, items, modes) {
	if (!open) return null;
	const i = open.indexOf(":"), id = open.slice(0, i), k = open.slice(i + 1), mode = modes.find((M) => M.id === id);
	if (!mode) return null;
	const e = groupsBy(items, mode).find((x) => x.key === k);
	return e ? {
		kind: id,
		mode,
		name: e.name,
		key: e.key,
		items: e.items
	} : null;
}
function remember(list, id, max = 60) {
	return [id, ...list.filter((x) => x !== id)].slice(0, max);
}
function shuffled(ids, rand = Math.random) {
	const a = [...ids];
	for (let i = a.length - 1; i > 0; i--) {
		const j = Math.floor(rand() * (i + 1));
		[a[i], a[j]] = [a[j], a[i]];
	}
	return a;
}
// node_modules/atlas-engine/src/core/links.js
var kebab = (s) => String(s ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "");
function slugIndex(items, slugOf = (t) => t.name) {
	const bySlug = /* @__PURE__ */ new Map(), byId = /* @__PURE__ */ new Map();
	for (const t of items) {
		const root = kebab(slugOf(t)) || "item";
		let s = root;
		for (let n = 2; bySlug.has(s); n++) s = `${root}-${n}`;
		bySlug.set(s, t);
		byId.set(t.id, s);
	}
	return {
		bySlug,
		byId
	};
}
var ROOM$1 = /^[a-z0-9]{6}$/;
function readPath(pathname, noun = "item") {
	const m = new RegExp(`^/(${noun}|room|playlist)/([^/?#]+)/?$`).exec(pathname);
	if (!m) return null;
	const k = decodeURIComponent(m[2]).toLowerCase();
	return m[1] === "room" ? ROOM$1.test(k) ? {
		kind: "room",
		k
	} : null : {
		kind: m[1] === noun ? "item" : m[1],
		k
	};
}
// node_modules/atlas-engine/src/core/beats.js
function grid(t, { bpm = 100, down = 0 } = {}) {
	const len = 60 / (bpm || 100), n = (t - down) / len, i = Math.floor(n), pos = (i % 16 + 16) % 16;
	return {
		ph: n - i,
		i,
		len,
		acc: pos === 0 ? 1 : pos % 4 === 0 ? .7 : pos % 2 === 0 ? .45 : .28,
		e: 1
	};
}
var envAt = (env, fps, t) => {
	if (!env?.length || !fps) return 1;
	return +env[Math.min(env.length - 1, Math.max(0, Math.round(t * fps)))] / 9;
};
function track(B) {
	const a = B.at, n = a.length;
	let k = 0;
	return (t) => {
		const e = envAt(B.env, B.fps, t);
		if (n < 2) return {
			...grid(t),
			e
		};
		if (t < a[0]) {
			const len = a[1] - a[0], x = (t - a[0]) / len, j = Math.floor(x);
			return {
				ph: x - j,
				i: j,
				len,
				acc: .28,
				e
			};
		}
		if (!(a[k] <= t && (k === n - 1 || t < a[k + 1]))) {
			let lo = 0, hi = n - 1;
			while (lo < hi) {
				const m = lo + hi + 1 >> 1;
				a[m] <= t ? lo = m : hi = m - 1;
			}
			k = lo;
		}
		const len = k < n - 1 ? a[k + 1] - a[k] : a[n - 1] - a[n - 2];
		return {
			ph: Math.min(1, (t - a[k]) / len),
			i: k,
			len,
			acc: B.acc?.[k] ?? .45,
			e
		};
	};
}
// node_modules/atlas-engine/src/ui/config.js
var CFG = {
	api: null,
	ns: "atlas",
	name: "Atlas"
};
function configure(o = {}) {
	Object.assign(CFG, o);
	return CFG;
}
var online = () => !!CFG.api;
// node_modules/atlas-engine/src/ui/social.js
var BEAT_MS = 25e3;
var sidKey = `${CFG.ns}-sid`;
var sid = (() => {
	let s = localStorage.getItem(sidKey);
	if (!/^[a-z0-9]{16,40}$/.test(s ?? "")) {
		s = Array.from(crypto.getRandomValues(/* @__PURE__ */ new Uint8Array(12)), (b) => b.toString(36).padStart(2, "0")).join("").slice(0, 24);
		localStorage.setItem(sidKey, s);
	}
	return s;
})();
var empty$1 = () => ({
	on: false,
	views: 0,
	visitors: 0,
	plays: 0,
	here: 0,
	listening: 0,
	now: [],
	likes: {},
	streams: {},
	top: [],
	playlists: []
});
var room = empty$1();
var listeners = [];
var now = () => ({
	track: null,
	playing: false
});
var timer = 0;
var emit = () => listeners.forEach((f) => f(room));
var onRoom = (f) => listeners.push(f);
async function api$2(op, body) {
	if (!CFG.api) throw new Error("offline");
	const r = await fetch(`${CFG.api}/social?op=${op}`, {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify({
			sid,
			...body
		})
	});
	if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? `social ${r.status}`);
	return r.json();
}
var take$1 = (j) => {
	Object.assign(room, {
		on: true,
		views: j.views,
		visitors: j.visitors,
		plays: j.plays,
		here: j.here,
		listening: j.listening,
		now: j.now,
		likes: j.likes,
		streams: j.streams ?? {},
		top: j.top
	});
	emit();
};
async function join$1(getNow) {
	now = getNow;
	try {
		const j = await api$2("hello", now());
		take$1(j);
		room.mine = j.mine;
	} catch {
		return null;
	}
	const beat = () => {
		clearTimeout(timer);
		timer = setTimeout(async () => {
			if (document.visibilityState === "visible") try {
				take$1(await api$2("beat", now()));
			} catch {}
			beat();
		}, BEAT_MS);
	};
	beat();
	document.addEventListener("visibilitychange", () => {
		if (document.visibilityState === "hidden" && !now().playing) navigator.sendBeacon?.(`${CFG.api}/social?op=bye`, JSON.stringify({ sid }));
		else if (document.visibilityState === "visible") pulse();
	});
	loadPlaylists();
	return room.mine;
}
var pT = 0;
function pulse() {
	if (!room.on) return;
	clearTimeout(pT);
	pT = setTimeout(async () => {
		try {
			take$1(await api$2("beat", now()));
		} catch {}
	}, 400);
}
async function like(track, on) {
	if (!room.on) return;
	room.likes[track] = Math.max(0, (room.likes[track] ?? 0) + (on ? 1 : -1));
	emit();
	try {
		const j = await api$2("like", {
			track,
			on
		});
		room.likes[track] = j.likes;
		emit();
	} catch {}
}
async function syncLikes(local) {
	if (!room.on) return [];
	const server = new Set(room.mine ?? []), missing = [...local].filter((id) => !server.has(id));
	await Promise.all(missing.map((track) => api$2("like", {
		track,
		on: true
	}).then((j) => {
		room.likes[track] = j.likes;
	}).catch(() => {})));
	if (missing.length) emit();
	return [...server].filter((id) => !local.has(id));
}
function streamMeter(send) {
	let id = null, at = null, heard = 0, done = false;
	return {
		start(track) {
			if (track !== id) {
				id = track;
				heard = 0;
				done = false;
			}
			at = null;
		},
		reset() {
			id = null;
		},
		time(track, t, dur, playing) {
			if (track !== id) this.start(track);
			if (playing && at != null) {
				const dt = t - at;
				if (dt > 0 && dt < 1.5) heard += dt;
			}
			at = playing ? t : null;
			if (!done && heard >= Math.min(30, (dur || 1e400) * .9)) {
				done = true;
				send(track);
			}
		}
	};
}
function streamed(track) {
	if (!room.on) return;
	room.streams[track] = (room.streams[track] ?? 0) + 1;
	room.plays += 1;
	emit();
	api$2("play", { track }).catch(() => {});
}
async function loadPlaylists() {
	try {
		room.playlists = (await api$2("playlists", {})).playlists;
		emit();
	} catch {}
	return room.playlists;
}
async function publish(name, tracks) {
	const j = await api$2("publish", {
		name,
		tracks
	});
	room.playlists = j.playlists;
	emit();
	return j.id;
}
async function unpublish(id) {
	await api$2("unpublish", { id });
	return loadPlaylists();
}
async function likePlaylist(id, on) {
	const p = room.playlists.find((x) => x.id === id);
	if (p) {
		p.liked = on;
		p.likes += on ? 1 : -1;
		emit();
	}
	try {
		const j = await api$2("plike", {
			id,
			on
		});
		if (p) {
			p.likes = j.likes;
			emit();
		}
	} catch {}
}
var playlistPlayed = (id) => api$2("pplay", { id }).catch(() => {});
function crowdRank(r = room) {
	const s = /* @__PURE__ */ new Map(), add = (id, v) => s.set(id, (s.get(id) ?? 0) + v);
	for (const [id, n] of Object.entries(r.likes)) add(id, 3 * n);
	for (const [id, n] of r.top) add(id, n);
	for (const [id, n] of r.now) add(id, 5 * n);
	return [...s].sort((a, b) => b[1] - a[1]).map(([id]) => id);
}
function radioNext({ kind, cur, all, byId, playedIds, neighbours, rand = Math.random, r = room }) {
	const fresh = (t) => t && t.id !== cur?.id && !playedIds.has(t.id);
	if (kind === "crowd") {
		const id = crowdRank(r).find((x) => fresh(byId.get(x)));
		if (id) return byId.get(id);
	}
	if (cur) {
		const near = neighbours(cur, all, 24).map((n) => n.t).filter(fresh);
		if (near.length) {
			const k = Math.min(near.length, 5);
			return near[Math.floor(Math.pow(rand(), 1.6) * k)];
		}
	}
	const any = all.filter(fresh);
	return any.length ? any[Math.floor(rand() * any.length)] : null;
}
var compact = (n) => n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, "") + "m" : n >= 1e4 ? Math.round(n / 1e3) + "k" : n >= 1e3 ? (n / 1e3).toFixed(1).replace(/\.0$/, "") + "k" : String(n);
// node_modules/atlas-engine/src/ui/cast.js
var ROOM = /^[a-z0-9]{6}$/;
var DASHCAST = "84912283";
var NS = "urn:x-cast:com.madmod.dashcast";
var params = new URLSearchParams(location.search);
var tvKind = params.get("tv");
var isTV = tvKind != null;
var rid$1 = () => Array.from(crypto.getRandomValues(/* @__PURE__ */ new Uint8Array(6)), (b) => "abcdefghijkmnpqrstuvwxyz23456789"[b & 31]).join("");
async function api$1(op, body) {
	if (!CFG.api) throw new Error("offline");
	const r = await fetch(`${CFG.api}/social?op=${op}`, {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify(body)
	});
	const j = await r.json().catch(() => ({}));
	if (!r.ok) throw new Error(j.error ?? `cast ${r.status}`);
	return j;
}
function receive({ sid, audio, current, apply, next, onStatus }) {
	const room = (new URLSearchParams(location.hash.slice(1)).get("room") ?? params.get("room") ?? "").toLowerCase();
	const info = {
		name: params.get("name") || (tvKind === "cast" ? "Cast screen" : "TV"),
		ip: params.get("ip") || void 0,
		app: params.get("app") || void 0
	};
	let after = 0, last = 0, err = null, wait = 0;
	addEventListener("error", (e) => {
		err = String(e.message).slice(0, 160);
	});
	audio.addEventListener("ended", () => {
		const at = after;
		clearTimeout(wait);
		wait = setTimeout(() => {
			if (after === at) next();
		}, 4e3);
	});
	const hw = probe();
	const status = () => ({
		...info,
		t: current(),
		pos: Math.round(audio.currentTime * 10) / 10,
		playing: !audio.paused,
		err,
		hw
	});
	async function poll() {
		if (ROOM.test(room)) try {
			const j = await api$1("tvpoll", {
				sid,
				room,
				after,
				tv: status()
			});
			if (j.cmd && j.cseq > after) {
				after = j.cseq;
				last = Date.now() - (j.cage ?? 0);
				clearTimeout(wait);
				apply(j.cmd, j.cage ?? 0);
			}
			onStatus({
				room,
				linked: Date.now() - last < 12e4 && after > 0,
				ok: true
			});
		} catch {
			onStatus({
				room,
				linked: false,
				ok: false
			});
		}
		else onStatus({
			room: null,
			linked: false,
			ok: false
		});
		setTimeout(poll, 1e3);
	}
	poll();
	return room;
}
function probe() {
	const hw = {
		w: innerWidth,
		h: innerHeight,
		sw: screen.width,
		sh: screen.height,
		dpr: devicePixelRatio,
		cores: navigator.hardwareConcurrency,
		mem: navigator.deviceMemory,
		ua: (navigator.userAgent.match(/Tizen [\d.]+|Chrome\/[\d.]+|\b\d{2,3}\.0\.\d{4}\.\d+/g) || []).slice(0, 2).join(" ")
	};
	try {
		const gl = document.createElement("canvas").getContext("webgl"), x = gl && gl.getExtension("WEBGL_debug_renderer_info");
		hw.gl = gl ? String(x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)).slice(0, 80) : "none";
		hw.glmax = gl ? gl.getParameter(gl.MAX_TEXTURE_SIZE) : 0;
	} catch {
		hw.gl = "error";
	}
	const d = [];
	let t0 = 0;
	const step = (t) => {
		if (t0) d.push(t - t0);
		t0 = t;
		if (d.length < 90) requestAnimationFrame(step);
		else {
			d.sort((a, b) => a - b);
			hw.hz = Math.round(1e3 / d[45]);
		}
	};
	requestAnimationFrame(step);
	return hw;
}
var send = {
	on: false,
	room: null,
	kind: null,
	name: "",
	tv: null,
	tage: 0,
	session: null,
	sound: "tv"
};
var SOUNDS = /* @__PURE__ */ new Set([
	"tv",
	"here",
	"away"
]);
var hooks = null;
var sentAt = 0;
var quietUntil = 0;
var echo = null;
var sendT = 0;
var peekT = 0;
var seen = 0;
var snapshot = () => ({
	t: hooks.current(),
	pos: Math.round(hooks.audio.currentTime * 10) / 10,
	playing: !hooks.audio.paused,
	mute: send.sound !== "tv",
	here: send.sound === "here",
	by: hooks.sid
});
var hear = () => {
	const m = send.on && send.sound !== "here";
	if (hooks.mute) hooks.mute("cast", m);
	else hooks.audio.muted = m;
};
var save = () => localStorage.setItem(CAST_KEY, JSON.stringify({
	room: send.room,
	kind: send.kind,
	name: send.name,
	sound: send.sound
}));
var away = () => document.visibilityState === "hidden" && send.sound !== "here";
function push() {
	if (!send.on || away()) return;
	const s = snapshot();
	if (Date.now() < quietUntil && echo && s.t === echo.t && s.playing === echo.playing) return;
	sentAt = Date.now();
	clearTimeout(sendT);
	sendT = setTimeout(() => {
		if (away()) return;
		sentAt = Date.now();
		api$1("cast", {
			sid: hooks.sid,
			room: send.room,
			cmd: snapshot()
		}).catch(() => {});
	}, 120);
}
var quiet = (ms = 600) => {
	quietUntil = Date.now() + ms;
};
function mirror(tv, tage, ms = 1500) {
	echo = {
		t: tv.t,
		playing: tv.playing
	};
	quiet(ms);
	hooks.follow(tv, tage);
}
function attach(h) {
	hooks = h;
	for (const ev of [
		"play",
		"pause",
		"seeked",
		"loadstart"
	]) h.audio.addEventListener(ev, push);
	const hp = new URLSearchParams(location.hash.slice(1)), pr = hp.get("tvpair");
	if (pr) {
		const [room, ip, app, name] = pr.split("~");
		if (ROOM.test(room)) {
			saveTV({
				room,
				ip,
				app,
				name: name || "Samsung TV"
			});
			setTimeout(() => castSamsung(), 0);
		}
		hp.delete("tvpair");
		history.replaceState(null, "", location.pathname + location.search + (hp.toString() ? "#" + hp : ""));
	}
	if (window.chrome && !isTV) setTimeout(loadCastSDK, 1500);
	document.addEventListener("visibilitychange", () => {
		if (away()) clearTimeout(sendT);
		else if (send.on) peek(true);
	});
	resume();
}
var CAST_KEY = `${CFG.ns}-casting`;
async function resume() {
	let c;
	try {
		c = JSON.parse(localStorage.getItem(CAST_KEY));
	} catch {}
	if (!c || !ROOM.test(c.room ?? "")) return;
	const j = await api$1("castpeek", {
		sid: hooks.sid,
		room: c.room
	}).catch(() => null);
	if (!fresh(j)) return localStorage.removeItem(CAST_KEY);
	seen = j.cseq ?? 0;
	begin(c.room, c.kind, c.name, true, c.sound);
	mirror(j.tv, j.tage ?? 0, 2e3);
}
var loadTV = () => {
	try {
		return JSON.parse(localStorage.getItem(`${CFG.ns}-tv`));
	} catch {
		return null;
	}
};
var saveTV = (tv) => localStorage.setItem(`${CFG.ns}-tv`, JSON.stringify(tv));
function begin(room, kind, name, back = false, sound = "tv") {
	Object.assign(send, {
		on: true,
		room,
		kind,
		name,
		sound: SOUNDS.has(sound) ? sound : "tv"
	});
	save();
	hear();
	sentAt = 0;
	if (!back) push();
	clearInterval(peekT);
	peekT = setInterval(peek, 2500);
	hooks.onChange();
	hooks.haptic("keep");
	hooks.toast(back ? `Still playing on ${name}` : `Playing on ${name}`);
}
function stop() {
	if (!send.on) return;
	const s = snapshot();
	s.playing = false;
	api$1("cast", {
		sid: hooks.sid,
		room: send.room,
		cmd: s
	}).catch(() => {});
	try {
		send.session?.endSession(true);
	} catch {}
	localStorage.removeItem(CAST_KEY);
	clearInterval(peekT);
	Object.assign(send, {
		on: false,
		room: null,
		kind: null,
		session: null,
		tv: null,
		sound: "tv"
	});
	hear();
	hooks.onChange();
	hooks.toast("Stopped casting");
}
async function peek(force = false) {
	if (!send.on || away() && !force) return;
	try {
		const j = await api$1("castpeek", {
			sid: hooks.sid,
			room: send.room
		});
		send.tv = j.tv;
		send.tage = j.tage ?? 1e9;
		const c = j.cmd;
		if (c?.by && c.by !== hooks.sid && (j.cseq ?? 0) > seen) {
			seen = j.cseq;
			const was = send.sound;
			if (send.sound !== "here") send.sound = c.mute ? "away" : "tv";
			else if (c.here || c.mute === false) send.sound = c.here ? "away" : "tv";
			if (send.sound !== was) {
				save();
				hear();
				if (was === "here") hooks.toast(send.sound === "tv" ? `Sound back on ${send.name}` : "Sound moved to another device", 3500);
			}
		}
		if (send.sound === "here") {
			if (j.tv && send.tage < 5e3 && Date.now() - sentAt > 3e3 && drift$1(j.tv, send.tage) > .6) {
				sentAt = Date.now();
				api$1("cast", {
					sid: hooks.sid,
					room: send.room,
					cmd: snapshot()
				}).catch(() => {});
			}
		} else if (j.tv && send.tage < 5e3 && (force || Date.now() - sentAt > 6e3)) mirror(j.tv, send.tage);
		hooks.onChange();
	} catch {}
}
function drift$1(tv, tage) {
	const a = hooks.audio;
	if (tv.t !== hooks.current() || tv.playing === a.paused) return 1e400;
	return Math.abs((tv.pos ?? 0) + (tv.playing ? tage / 1e3 : 0) - a.currentTime);
}
var fresh = (j) => j?.tv && (j.tage ?? 1e9) < 4e3;
async function waitFresh(room, ms) {
	for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 1200))) {
		const j = await api$1("castpeek", {
			sid: hooks.sid,
			room
		}).catch(() => null);
		if (fresh(j)) return j;
	}
	return null;
}
async function castSamsung() {
	let tv = loadTV();
	if (!tv?.room) {
		const code = (prompt(`Open ${CFG.name} on your Samsung TV (Apps), then type the code it shows:`) ?? "").trim().toLowerCase().replace(/\s+/g, "");
		if (!code) return;
		if (!ROOM.test(code)) return hooks.toast("That code is 6 letters and numbers");
		tv = { room: code };
	}
	hooks.toast("Looking for your TV…", 8e3);
	let j = await api$1("castpeek", {
		sid: hooks.sid,
		room: tv.room
	}).catch(() => null);
	if (!fresh(j) && tv.ip && tv.app) {
		try {
			await fetch(`http://${tv.ip}:8001/api/v2/applications/${encodeURIComponent(tv.app)}`, {
				method: "POST",
				mode: "no-cors",
				targetAddressSpace: "local"
			});
		} catch {}
		hooks.toast(`Opening ${CFG.name} on ${tv.name || "the TV"}…`, 2e4);
		j = await waitFresh(tv.room, 25e3);
	}
	if (!fresh(j)) return hooks.toast(`The TV didn't answer. Open ${CFG.name} on the TV, then tap Cast again`, 6e3);
	tv = {
		...tv,
		ip: j.tv.ip ?? tv.ip,
		app: j.tv.app ?? tv.app,
		name: j.tv.name ?? tv.name ?? "Samsung TV"
	};
	saveTV(tv);
	begin(tv.room, "samsung", tv.name);
}
var sdk = null;
var sdkState = "idle";
function loadCastSDK() {
	if (!sdk) sdkState = "loading";
	return sdk ??= new Promise((ok) => {
		window.__onGCastApiAvailable = (a) => {
			if (a) cast.framework.CastContext.getInstance().setOptions({
				receiverApplicationId: DASHCAST,
				autoJoinPolicy: chrome.cast.AutoJoinPolicy.ORIGIN_SCOPED
			});
			ok(!!a);
		};
		const s = Object.assign(document.createElement("script"), {
			src: "https://www.gstatic.com/cv/js/sender/v1/cast_sender.js?loadCastFramework=1",
			onerror: () => ok(false)
		});
		document.head.append(s);
	}).then((a) => (sdkState = a ? "ready" : "none", a));
}
var castSDKReady = () => !!window.cast?.framework;
var castSDKState = () => castSDKReady() ? "ready" : sdkState;
async function castGoogle() {
	const ctx = cast.framework.CastContext.getInstance();
	try {
		await ctx.requestSession();
	} catch (e) {
		if (e !== "cancel") hooks.toast("No Cast screen picked");
		return;
	}
	const s = ctx.getCurrentSession(), name = s.getCastDevice().friendlyName || "Cast screen", room = rid$1();
	const url = new URL(location.pathname, location.href);
	url.search = `?tv=cast&name=${encodeURIComponent(name)}`;
	url.hash = "room=" + room;
	hooks.toast(`Opening ${CFG.name} on ${name}…`, 2e4);
	await s.sendMessage(NS, {
		url: url.href,
		force: true,
		reload: false,
		reload_time: 0
	}).catch(() => {});
	if (!await waitFresh(room, 3e4)) {
		try {
			s.endSession(true);
		} catch {}
		return hooks.toast(`${name} didn't load ${CFG.name}`, 5e3);
	}
	send.session = s;
	begin(room, "cast", name);
}
// node_modules/atlas-engine/src/ui/party.js
var POLL_MS = 1e3;
var TICK_MS = 200;
var JUMP = .25;
var DEAD = .008;
var MAXRATE = .06;
var party = {
	on: false,
	room: null,
	peers: 0,
	st: null,
	seq: 0,
	by: null,
	off: 0,
	rtt: 0,
	lat: 0,
	err: [],
	nudge: +(localStorage.getItem(`${CFG.ns}-nudge`) ?? 0) || 0
};
var H = null;
var pollT = 0;
var tickT = 0;
var clockT = 0;
var endT = 0;
var lnow = () => performance.timeOrigin + performance.now();
var snow = () => lnow() + party.off;
var rid = () => Array.from(crypto.getRandomValues(/* @__PURE__ */ new Uint8Array(6)), (b) => "abcdefghijkmnpqrstuvwxyz23456789"[b & 31]).join("");
async function api(op, body) {
	if (!CFG.api) throw new Error("offline");
	const r = await fetch(`${CFG.api}/party?op=${op}`, body ? {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify({
			sid: H.sid,
			room: party.room,
			...body
		})
	} : { cache: "no-store" });
	const j = await r.json().catch(() => ({}));
	if (!r.ok) throw new Error(j.error ?? `party ${r.status}`);
	return j;
}
async function syncClock(n = 6) {
	let best = null;
	for (let i = 0; i < n; i++) {
		const t0 = lnow();
		const j = await api("time").catch(() => null);
		const t1 = lnow();
		if (j && (!best || t1 - t0 < best.rtt)) best = {
			rtt: t1 - t0,
			off: j.now - (t0 + t1) / 2
		};
	}
	if (best) {
		party.off = best.off;
		party.rtt = best.rtt;
	}
}
var ctx = null;
function measureLatency() {
	try {
		ctx ??= new AudioContext();
		party.lat = Math.min(.5, (ctx.outputLatency || 0) + (ctx.baseLatency || 0));
	} catch {
		party.lat = 0;
	}
}
var lead = () => party.lat + party.nudge / 1e3;
var want = (st, s) => st.playing ? st.pos + (s - st.at) / 1e3 : st.pos;
function tick() {
	const st = party.st, a = H.audio;
	if (!party.on || !st) return;
	if (H.current() !== st.t) return H.apply(st);
	if (!st.playing) {
		if (!a.paused) a.pause();
		if (Math.abs(a.currentTime - st.pos) > JUMP && a.readyState) seekTo(a, st.pos);
		a.playbackRate = 1;
		return;
	}
	const goal = want(st, snow() + lead() * 1e3);
	if (a.duration && goal >= a.duration) return;
	if (a.paused) {
		if (a.readyState) seekTo(a, goal);
		a.play().catch(() => H.blocked?.());
		return;
	}
	if (a.readyState < 3) return;
	const err = a.currentTime - goal;
	party.err.push(Math.abs(err));
	if (party.err.length > 25) party.err.shift();
	if (Math.abs(err) > JUMP) {
		a.playbackRate = 1;
		seekTo(a, goal + .03);
	} else a.playbackRate = Math.abs(err) < DEAD ? 1 : 1 - Math.max(-.06, Math.min(MAXRATE, err * 2));
}
var drift = () => {
	const e = [...party.err].sort((x, y) => x - y);
	return e.length ? Math.round(e[e.length >> 1] * 1e3) : null;
};
async function poll$1() {
	clearTimeout(pollT);
	if (!party.on) return;
	try {
		take(await api("poll", { after: party.seq }));
	} catch {}
	pollT = setTimeout(poll$1, POLL_MS);
}
function take(j) {
	const before = party.peers;
	party.peers = j.peers;
	if (j.st && j.seq > party.seq && !pending) {
		party.seq = j.seq;
		party.st = j.st;
		party.by = j.by;
		clearTimeout(endT);
		tick();
	}
	if (j.st || before !== party.peers) H.onChange();
}
var mySeek = null;
var seekTo = (a, x) => {
	mySeek = x;
	a.currentTime = x;
};
var chain = Promise.resolve();
var pending = 0;
function announce(playing) {
	const a = H.audio, t = H.current();
	if (!t) return;
	const st = {
		t,
		pos: a.currentTime || 0,
		playing,
		at: snow()
	};
	party.st = { ...st };
	party.by = H.sid;
	pending++;
	chain = chain.then(() => api("set", { st })).then((j) => {
		party.seq = Math.max(party.seq, j.seq);
		party.peers = j.peers;
		H.onChange();
	}, () => {}).finally(() => pending--);
}
function heard(kind) {
	if (!party.on) return;
	const st = party.st, a = H.audio;
	if (!(st && H.current() === st.t)) {
		if (kind === "play") announce(true);
		if (kind === "loadstart") {
			const t = H.current();
			setTimeout(() => {
				if (H.current() === t && party.st?.t !== t) announce(!a.paused);
			}, 600);
		}
		return;
	}
	if (kind === "play" && !st.playing) return announce(true);
	if (kind === "pause" && st.playing && !a.ended && !(a.duration && a.currentTime >= a.duration - .3)) return announce(false);
	if (kind === "seeked") {
		const own = mySeek != null && Math.abs(a.currentTime - mySeek) < .15;
		mySeek = null;
		if (!own && Math.abs(a.currentTime - want(st, snow() + lead() * 1e3)) > .6) return announce(!a.paused);
	}
}
function onEnded(next) {
	if (!party.on) return next();
	const seq = party.seq;
	if (party.by === H.sid) return next();
	clearTimeout(endT);
	endT = setTimeout(() => {
		if (party.seq === seq) next();
	}, 4e3);
}
function setNudge(ms) {
	party.nudge = ms;
	localStorage.setItem(`${CFG.ns}-nudge`, String(ms));
	party.err.length = 0;
}
async function join(room, hooks) {
	H = hooks;
	room = room.toLowerCase();
	if (!ROOM$1.test(room)) throw new Error("room");
	if (party.on) leave(true);
	Object.assign(party, {
		on: true,
		room,
		seq: 0,
		st: null,
		by: null,
		peers: 1,
		err: []
	});
	measureLatency();
	await syncClock();
	const j = await api("hello", {});
	if (j.st) take(j);
	else {
		party.peers = j.peers;
		if (H.current()) await announce(!H.audio.paused);
	}
	clearInterval(tickT);
	tickT = setInterval(tick, TICK_MS);
	clearInterval(clockT);
	clockT = setInterval(() => {
		syncClock(4);
		measureLatency();
	}, 2e4);
	poll$1();
	H.onChange();
	return party;
}
function leave(quiet = false) {
	if (!party.on) return;
	navigator.sendBeacon?.("/api/party?op=bye", new Blob([JSON.stringify({
		sid: H.sid,
		room: party.room
	})], { type: "application/json" }));
	clearTimeout(pollT);
	clearInterval(tickT);
	clearInterval(clockT);
	clearTimeout(endT);
	Object.assign(party, {
		on: false,
		room: null,
		st: null,
		seq: 0,
		peers: 0
	});
	H.audio.playbackRate = 1;
	if (!quiet) H.onChange();
}
// node_modules/atlas-engine/src/ui/qr.js
var QrCodeDataType = /* @__PURE__ */ ((QrCodeDataType2) => {
	QrCodeDataType2[QrCodeDataType2["Border"] = -1] = "Border";
	QrCodeDataType2[QrCodeDataType2["Data"] = 0] = "Data";
	QrCodeDataType2[QrCodeDataType2["Function"] = 1] = "Function";
	QrCodeDataType2[QrCodeDataType2["Position"] = 2] = "Position";
	QrCodeDataType2[QrCodeDataType2["Timing"] = 3] = "Timing";
	QrCodeDataType2[QrCodeDataType2["Alignment"] = 4] = "Alignment";
	return QrCodeDataType2;
})(QrCodeDataType || {});
var LOW = [0, 1];
var MEDIUM = [1, 0];
var QUARTILE = [2, 3];
var HIGH = [3, 2];
var EccMap = {
	L: LOW,
	M: MEDIUM,
	Q: QUARTILE,
	H: HIGH
};
var NUMERIC_REGEX = /^\d*$/;
var ALPHANUMERIC_REGEX = /^[A-Z0-9 $%*+./:-]*$/;
var ALPHANUMERIC_CHARSET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:";
var MIN_VERSION = 1;
var MAX_VERSION = 40;
var PENALTY_N1 = 3;
var PENALTY_N2 = 3;
var PENALTY_N3 = 40;
var PENALTY_N4 = 10;
var ECC_CODEWORDS_PER_BLOCK = [
	[
		-1,
		7,
		10,
		15,
		20,
		26,
		18,
		20,
		24,
		30,
		18,
		20,
		24,
		26,
		30,
		22,
		24,
		28,
		30,
		28,
		28,
		28,
		28,
		30,
		30,
		26,
		28,
		30,
		30,
		30,
		30,
		30,
		30,
		30,
		30,
		30,
		30,
		30,
		30,
		30,
		30
	],
	[
		-1,
		10,
		16,
		26,
		18,
		24,
		16,
		18,
		22,
		22,
		26,
		30,
		22,
		22,
		24,
		24,
		28,
		28,
		26,
		26,
		26,
		26,
		28,
		28,
		28,
		28,
		28,
		28,
		28,
		28,
		28,
		28,
		28,
		28,
		28,
		28,
		28,
		28,
		28,
		28,
		28
	],
	[
		-1,
		13,
		22,
		18,
		26,
		18,
		24,
		18,
		22,
		20,
		24,
		28,
		26,
		24,
		20,
		30,
		24,
		28,
		28,
		26,
		30,
		28,
		30,
		30,
		30,
		30,
		28,
		30,
		30,
		30,
		30,
		30,
		30,
		30,
		30,
		30,
		30,
		30,
		30,
		30,
		30
	],
	[
		-1,
		17,
		28,
		22,
		16,
		22,
		28,
		26,
		26,
		24,
		28,
		24,
		28,
		22,
		24,
		24,
		30,
		28,
		28,
		26,
		28,
		30,
		24,
		30,
		30,
		30,
		30,
		30,
		30,
		30,
		30,
		30,
		30,
		30,
		30,
		30,
		30,
		30,
		30,
		30,
		30
	]
];
var NUM_ERROR_CORRECTION_BLOCKS = [
	[
		-1,
		1,
		1,
		1,
		1,
		1,
		2,
		2,
		2,
		2,
		4,
		4,
		4,
		4,
		4,
		6,
		6,
		6,
		6,
		7,
		8,
		8,
		9,
		9,
		10,
		12,
		12,
		12,
		13,
		14,
		15,
		16,
		17,
		18,
		19,
		19,
		20,
		21,
		22,
		24,
		25
	],
	[
		-1,
		1,
		1,
		1,
		2,
		2,
		4,
		4,
		4,
		5,
		5,
		5,
		8,
		9,
		9,
		10,
		10,
		11,
		13,
		14,
		16,
		17,
		17,
		18,
		20,
		21,
		23,
		25,
		26,
		28,
		29,
		31,
		33,
		35,
		37,
		38,
		40,
		43,
		45,
		47,
		49
	],
	[
		-1,
		1,
		1,
		2,
		2,
		4,
		4,
		6,
		6,
		8,
		8,
		8,
		10,
		12,
		16,
		12,
		17,
		16,
		18,
		21,
		20,
		23,
		23,
		25,
		27,
		29,
		34,
		34,
		35,
		38,
		40,
		43,
		45,
		48,
		51,
		53,
		56,
		59,
		62,
		65,
		68
	],
	[
		-1,
		1,
		1,
		2,
		4,
		4,
		4,
		5,
		6,
		8,
		8,
		11,
		11,
		16,
		16,
		18,
		16,
		19,
		21,
		25,
		25,
		25,
		34,
		30,
		32,
		35,
		37,
		40,
		42,
		45,
		48,
		51,
		54,
		57,
		60,
		63,
		66,
		70,
		74,
		77,
		81
	]
];
var QrCode = class {
	constructor(version, ecc, dataCodewords, msk) {
		this.version = version;
		this.ecc = ecc;
		if (version < MIN_VERSION || version > MAX_VERSION) throw new RangeError("Version value out of range");
		if (msk < -1 || msk > 7) throw new RangeError("Mask value out of range");
		this.size = version * 4 + 17;
		const row = Array.from({ length: this.size }).fill(false);
		for (let i = 0; i < this.size; i++) {
			this.modules.push(row.slice());
			this.types.push(row.map(() => 0));
		}
		this.drawFunctionPatterns();
		const allCodewords = this.addEccAndInterleave(dataCodewords);
		this.drawCodewords(allCodewords);
		if (msk === -1) {
			let minPenalty = 1e9;
			for (let i = 0; i < 8; i++) {
				this.applyMask(i);
				this.drawFormatBits(i);
				const penalty = this.getPenaltyScore();
				if (penalty < minPenalty) {
					msk = i;
					minPenalty = penalty;
				}
				this.applyMask(i);
			}
		}
		this.mask = msk;
		this.applyMask(msk);
		this.drawFormatBits(msk);
	}
	size;
	mask;
	modules = [];
	types = [];
	getModule(x, y) {
		return x >= 0 && x < this.size && y >= 0 && y < this.size && this.modules[y][x];
	}
	drawFunctionPatterns() {
		for (let i = 0; i < this.size; i++) {
			this.setFunctionModule(6, i, i % 2 === 0, QrCodeDataType.Timing);
			this.setFunctionModule(i, 6, i % 2 === 0, QrCodeDataType.Timing);
		}
		this.drawFinderPattern(3, 3);
		this.drawFinderPattern(this.size - 4, 3);
		this.drawFinderPattern(3, this.size - 4);
		const alignPatPos = this.getAlignmentPatternPositions();
		const numAlign = alignPatPos.length;
		for (let i = 0; i < numAlign; i++) for (let j = 0; j < numAlign; j++) if (!(i === 0 && j === 0 || i === 0 && j === numAlign - 1 || i === numAlign - 1 && j === 0)) this.drawAlignmentPattern(alignPatPos[i], alignPatPos[j]);
		this.drawFormatBits(0);
		this.drawVersion();
	}
	drawFormatBits(mask) {
		const data = this.ecc[1] << 3 | mask;
		let rem = data;
		for (let i = 0; i < 10; i++) rem = rem << 1 ^ (rem >>> 9) * 1335;
		const bits = (data << 10 | rem) ^ 21522;
		for (let i = 0; i <= 5; i++) this.setFunctionModule(8, i, getBit(bits, i));
		this.setFunctionModule(8, 7, getBit(bits, 6));
		this.setFunctionModule(8, 8, getBit(bits, 7));
		this.setFunctionModule(7, 8, getBit(bits, 8));
		for (let i = 9; i < 15; i++) this.setFunctionModule(14 - i, 8, getBit(bits, i));
		for (let i = 0; i < 8; i++) this.setFunctionModule(this.size - 1 - i, 8, getBit(bits, i));
		for (let i = 8; i < 15; i++) this.setFunctionModule(8, this.size - 15 + i, getBit(bits, i));
		this.setFunctionModule(8, this.size - 8, true);
	}
	drawVersion() {
		if (this.version < 7) return;
		let rem = this.version;
		for (let i = 0; i < 12; i++) rem = rem << 1 ^ (rem >>> 11) * 7973;
		const bits = this.version << 12 | rem;
		for (let i = 0; i < 18; i++) {
			const color = getBit(bits, i);
			const a = this.size - 11 + i % 3;
			const b = Math.floor(i / 3);
			this.setFunctionModule(a, b, color);
			this.setFunctionModule(b, a, color);
		}
	}
	drawFinderPattern(x, y) {
		for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
			const dist = Math.max(Math.abs(dx), Math.abs(dy));
			const xx = x + dx;
			const yy = y + dy;
			if (xx >= 0 && xx < this.size && yy >= 0 && yy < this.size) this.setFunctionModule(xx, yy, dist !== 2 && dist !== 4, QrCodeDataType.Position);
		}
	}
	drawAlignmentPattern(x, y) {
		for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) this.setFunctionModule(x + dx, y + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1, QrCodeDataType.Alignment);
	}
	setFunctionModule(x, y, isDark, type = QrCodeDataType.Function) {
		this.modules[y][x] = isDark;
		this.types[y][x] = type;
	}
	addEccAndInterleave(data) {
		const ver = this.version;
		const ecl = this.ecc;
		if (data.length !== getNumDataCodewords(ver, ecl)) throw new RangeError("Invalid argument");
		const numBlocks = NUM_ERROR_CORRECTION_BLOCKS[ecl[0]][ver];
		const blockEccLen = ECC_CODEWORDS_PER_BLOCK[ecl[0]][ver];
		const rawCodewords = Math.floor(getNumRawDataModules(ver) / 8);
		const numShortBlocks = numBlocks - rawCodewords % numBlocks;
		const shortBlockLen = Math.floor(rawCodewords / numBlocks);
		const blocks = [];
		const rsDiv = reedSolomonComputeDivisor(blockEccLen);
		for (let i = 0, k = 0; i < numBlocks; i++) {
			const dat = data.slice(k, k + shortBlockLen - blockEccLen + (i < numShortBlocks ? 0 : 1));
			k += dat.length;
			const ecc = reedSolomonComputeRemainder(dat, rsDiv);
			if (i < numShortBlocks) dat.push(0);
			blocks.push(dat.concat(ecc));
		}
		const result = [];
		for (let i = 0; i < blocks[0].length; i++) blocks.forEach((block, j) => {
			if (i !== shortBlockLen - blockEccLen || j >= numShortBlocks) result.push(block[i]);
		});
		return result;
	}
	drawCodewords(data) {
		if (data.length !== Math.floor(getNumRawDataModules(this.version) / 8)) throw new RangeError("Invalid argument");
		let i = 0;
		for (let right = this.size - 1; right >= 1; right -= 2) {
			if (right === 6) right = 5;
			for (let vert = 0; vert < this.size; vert++) for (let j = 0; j < 2; j++) {
				const x = right - j;
				const y = (right + 1 & 2) === 0 ? this.size - 1 - vert : vert;
				if (!this.types[y][x] && i < data.length * 8) {
					this.modules[y][x] = getBit(data[i >>> 3], 7 - (i & 7));
					i++;
				}
			}
		}
	}
	applyMask(mask) {
		if (mask < 0 || mask > 7) throw new RangeError("Mask value out of range");
		for (let y = 0; y < this.size; y++) for (let x = 0; x < this.size; x++) {
			let invert;
			switch (mask) {
				case 0:
					invert = (x + y) % 2 === 0;
					break;
				case 1:
					invert = y % 2 === 0;
					break;
				case 2:
					invert = x % 3 === 0;
					break;
				case 3:
					invert = (x + y) % 3 === 0;
					break;
				case 4:
					invert = (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
					break;
				case 5:
					invert = x * y % 2 + x * y % 3 === 0;
					break;
				case 6:
					invert = (x * y % 2 + x * y % 3) % 2 === 0;
					break;
				case 7:
					invert = ((x + y) % 2 + x * y % 3) % 2 === 0;
					break;
				default: throw new Error("Unreachable");
			}
			if (!this.types[y][x] && invert) this.modules[y][x] = !this.modules[y][x];
		}
	}
	getPenaltyScore() {
		let result = 0;
		for (let y = 0; y < this.size; y++) {
			let runColor = false;
			let runX = 0;
			const runHistory = [
				0,
				0,
				0,
				0,
				0,
				0,
				0
			];
			for (let x = 0; x < this.size; x++) if (this.modules[y][x] === runColor) {
				runX++;
				if (runX === 5) result += PENALTY_N1;
				else if (runX > 5) result++;
			} else {
				this.finderPenaltyAddHistory(runX, runHistory);
				if (!runColor) result += this.finderPenaltyCountPatterns(runHistory) * PENALTY_N3;
				runColor = this.modules[y][x];
				runX = 1;
			}
			result += this.finderPenaltyTerminateAndCount(runColor, runX, runHistory) * PENALTY_N3;
		}
		for (let x = 0; x < this.size; x++) {
			let runColor = false;
			let runY = 0;
			const runHistory = [
				0,
				0,
				0,
				0,
				0,
				0,
				0
			];
			for (let y = 0; y < this.size; y++) if (this.modules[y][x] === runColor) {
				runY++;
				if (runY === 5) result += PENALTY_N1;
				else if (runY > 5) result++;
			} else {
				this.finderPenaltyAddHistory(runY, runHistory);
				if (!runColor) result += this.finderPenaltyCountPatterns(runHistory) * PENALTY_N3;
				runColor = this.modules[y][x];
				runY = 1;
			}
			result += this.finderPenaltyTerminateAndCount(runColor, runY, runHistory) * PENALTY_N3;
		}
		for (let y = 0; y < this.size - 1; y++) for (let x = 0; x < this.size - 1; x++) {
			const color = this.modules[y][x];
			if (color === this.modules[y][x + 1] && color === this.modules[y + 1][x] && color === this.modules[y + 1][x + 1]) result += PENALTY_N2;
		}
		let dark = 0;
		for (const row of this.modules) dark = row.reduce((sum, color) => sum + (color ? 1 : 0), dark);
		const total = this.size * this.size;
		const k = Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1;
		result += k * PENALTY_N4;
		return result;
	}
	getAlignmentPatternPositions() {
		if (this.version === 1) return [];
		else {
			const numAlign = Math.floor(this.version / 7) + 2;
			const step = this.version === 32 ? 26 : Math.ceil((this.version * 4 + 4) / (numAlign * 2 - 2)) * 2;
			const result = [6];
			for (let pos = this.size - 7; result.length < numAlign; pos -= step) result.splice(1, 0, pos);
			return result;
		}
	}
	finderPenaltyCountPatterns(runHistory) {
		const n = runHistory[1];
		const core = n > 0 && runHistory[2] === n && runHistory[3] === n * 3 && runHistory[4] === n && runHistory[5] === n;
		return (core && runHistory[0] >= n * 4 && runHistory[6] >= n ? 1 : 0) + (core && runHistory[6] >= n * 4 && runHistory[0] >= n ? 1 : 0);
	}
	finderPenaltyTerminateAndCount(currentRunColor, currentRunLength, runHistory) {
		if (currentRunColor) {
			this.finderPenaltyAddHistory(currentRunLength, runHistory);
			currentRunLength = 0;
		}
		currentRunLength += this.size;
		this.finderPenaltyAddHistory(currentRunLength, runHistory);
		return this.finderPenaltyCountPatterns(runHistory);
	}
	finderPenaltyAddHistory(currentRunLength, runHistory) {
		if (runHistory[0] === 0) currentRunLength += this.size;
		runHistory.pop();
		runHistory.unshift(currentRunLength);
	}
};
function appendBits(val, len, bb) {
	if (len < 0 || len > 31 || val >>> len !== 0) throw new RangeError("Value out of range");
	for (let i = len - 1; i >= 0; i--) bb.push(val >>> i & 1);
}
function getBit(x, i) {
	return (x >>> i & 1) !== 0;
}
var QrSegment = class {
	constructor(mode, numChars, bitData) {
		this.mode = mode;
		this.numChars = numChars;
		this.bitData = bitData;
		if (numChars < 0) throw new RangeError("Invalid argument");
		this.bitData = bitData.slice();
	}
	getData() {
		return this.bitData.slice();
	}
};
var MODE_NUMERIC = [
	1,
	10,
	12,
	14
];
var MODE_ALPHANUMERIC = [
	2,
	9,
	11,
	13
];
var MODE_BYTE = [
	4,
	8,
	16,
	16
];
function numCharCountBits(mode, ver) {
	return mode[Math.floor((ver + 7) / 17) + 1];
}
function makeBytes(data) {
	const bb = [];
	for (const b of data) appendBits(b, 8, bb);
	return new QrSegment(MODE_BYTE, data.length, bb);
}
function makeNumeric(digits) {
	if (!isNumeric(digits)) throw new RangeError("String contains non-numeric characters");
	const bb = [];
	for (let i = 0; i < digits.length;) {
		const n = Math.min(digits.length - i, 3);
		appendBits(Number.parseInt(digits.substring(i, i + n), 10), n * 3 + 1, bb);
		i += n;
	}
	return new QrSegment(MODE_NUMERIC, digits.length, bb);
}
function makeAlphanumeric(text) {
	if (!isAlphanumeric(text)) throw new RangeError("String contains unencodable characters in alphanumeric mode");
	const bb = [];
	let i = 0;
	for (; i + 2 <= text.length; i += 2) {
		let temp = ALPHANUMERIC_CHARSET.indexOf(text.charAt(i)) * 45;
		temp += ALPHANUMERIC_CHARSET.indexOf(text.charAt(i + 1));
		appendBits(temp, 11, bb);
	}
	if (i < text.length) appendBits(ALPHANUMERIC_CHARSET.indexOf(text.charAt(i)), 6, bb);
	return new QrSegment(MODE_ALPHANUMERIC, text.length, bb);
}
function makeSegments(text) {
	if (text === "") return [];
	else if (isNumeric(text)) return [makeNumeric(text)];
	else if (isAlphanumeric(text)) return [makeAlphanumeric(text)];
	else return [makeBytes(toUtf8ByteArray(text))];
}
function isNumeric(text) {
	return NUMERIC_REGEX.test(text);
}
function isAlphanumeric(text) {
	return ALPHANUMERIC_REGEX.test(text);
}
function getTotalBits(segs, version) {
	let result = 0;
	for (const seg of segs) {
		const ccbits = numCharCountBits(seg.mode, version);
		if (seg.numChars >= 1 << ccbits) return Number.POSITIVE_INFINITY;
		result += 4 + ccbits + seg.bitData.length;
	}
	return result;
}
function toUtf8ByteArray(str) {
	str = encodeURI(str);
	const result = [];
	for (let i = 0; i < str.length; i++) if (str.charAt(i) !== "%") result.push(str.charCodeAt(i));
	else {
		result.push(Number.parseInt(str.substring(i + 1, i + 3), 16));
		i += 2;
	}
	return result;
}
function getNumRawDataModules(ver) {
	if (ver < MIN_VERSION || ver > MAX_VERSION) throw new RangeError("Version number out of range");
	let result = (16 * ver + 128) * ver + 64;
	if (ver >= 2) {
		const numAlign = Math.floor(ver / 7) + 2;
		result -= (25 * numAlign - 10) * numAlign - 55;
		if (ver >= 7) result -= 36;
	}
	return result;
}
function getNumDataCodewords(ver, ecl) {
	return Math.floor(getNumRawDataModules(ver) / 8) - ECC_CODEWORDS_PER_BLOCK[ecl[0]][ver] * NUM_ERROR_CORRECTION_BLOCKS[ecl[0]][ver];
}
function reedSolomonComputeDivisor(degree) {
	if (degree < 1 || degree > 255) throw new RangeError("Degree out of range");
	const result = [];
	for (let i = 0; i < degree - 1; i++) result.push(0);
	result.push(1);
	let root = 1;
	for (let i = 0; i < degree; i++) {
		for (let j = 0; j < result.length; j++) {
			result[j] = reedSolomonMultiply(result[j], root);
			if (j + 1 < result.length) result[j] ^= result[j + 1];
		}
		root = reedSolomonMultiply(root, 2);
	}
	return result;
}
function reedSolomonComputeRemainder(data, divisor) {
	const result = divisor.map((_) => 0);
	for (const b of data) {
		const factor = b ^ result.shift();
		result.push(0);
		divisor.forEach((coef, i) => result[i] ^= reedSolomonMultiply(coef, factor));
	}
	return result;
}
function reedSolomonMultiply(x, y) {
	if (x >>> 8 !== 0 || y >>> 8 !== 0) throw new RangeError("Byte out of range");
	let z = 0;
	for (let i = 7; i >= 0; i--) {
		z = z << 1 ^ (z >>> 7) * 285;
		z ^= (y >>> i & 1) * x;
	}
	return z;
}
function encodeSegments(segs, ecl, minVersion = 1, maxVersion = 40, mask = -1, boostEcl = true) {
	if (!(MIN_VERSION <= minVersion && minVersion <= maxVersion && maxVersion <= MAX_VERSION) || mask < -1 || mask > 7) throw new RangeError("Invalid value");
	let version;
	let dataUsedBits;
	for (version = minVersion;; version++) {
		const dataCapacityBits2 = getNumDataCodewords(version, ecl) * 8;
		const usedBits = getTotalBits(segs, version);
		if (usedBits <= dataCapacityBits2) {
			dataUsedBits = usedBits;
			break;
		}
		if (version >= maxVersion) throw new RangeError("Data too long");
	}
	for (const newEcl of [
		MEDIUM,
		QUARTILE,
		HIGH
	]) if (boostEcl && dataUsedBits <= getNumDataCodewords(version, newEcl) * 8) ecl = newEcl;
	const bb = [];
	for (const seg of segs) {
		appendBits(seg.mode[0], 4, bb);
		appendBits(seg.numChars, numCharCountBits(seg.mode, version), bb);
		for (const b of seg.getData()) bb.push(b);
	}
	const dataCapacityBits = getNumDataCodewords(version, ecl) * 8;
	appendBits(0, Math.min(4, dataCapacityBits - bb.length), bb);
	appendBits(0, (8 - bb.length % 8) % 8, bb);
	for (let padByte = 236; bb.length < dataCapacityBits; padByte ^= 253) appendBits(padByte, 8, bb);
	const dataCodewords = Array.from({ length: Math.ceil(bb.length / 8) }, () => 0);
	bb.forEach((b, i) => dataCodewords[i >>> 3] |= b << 7 - (i & 7));
	return new QrCode(version, ecl, dataCodewords, mask);
}
function encode(data, options) {
	const { ecc = "L", boostEcc = false, minVersion = 1, maxVersion = 40, maskPattern = -1, border = 1 } = options || {};
	const segment = typeof data === "string" ? makeSegments(data) : Array.isArray(data) ? [makeBytes(data)] : void 0;
	if (!segment) throw new Error(`uqr only supports encoding string and binary data, but got: ${typeof data}`);
	const qr = encodeSegments(segment, EccMap[ecc], minVersion, maxVersion, maskPattern, boostEcc);
	const result = addBorder({
		version: qr.version,
		maskPattern: qr.mask,
		size: qr.size,
		data: qr.modules,
		types: qr.types
	}, border);
	if (options?.invert) result.data = result.data.map((row) => row.map((mod) => !mod));
	options?.onEncoded?.(result);
	return result;
}
function addBorder(input, border = 1) {
	if (!border) return input;
	const { size } = input;
	const newSize = size + border * 2;
	input.size = newSize;
	input.data.forEach((row) => {
		for (let i = 0; i < border; i++) {
			row.unshift(false);
			row.push(false);
		}
	});
	for (let i = 0; i < border; i++) {
		input.data.unshift(Array.from({ length: newSize }, (_) => false));
		input.data.push(Array.from({ length: newSize }, (_) => false));
	}
	const b = QrCodeDataType.Border;
	input.types.forEach((row) => {
		for (let i = 0; i < border; i++) {
			row.unshift(b);
			row.push(b);
		}
	});
	for (let i = 0; i < border; i++) {
		input.types.unshift(Array.from({ length: newSize }, (_) => b));
		input.types.push(Array.from({ length: newSize }, (_) => b));
	}
	return input;
}
function escapeAttr(value) {
	return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function renderSVG(data, options = {}) {
	const result = encode(data, options);
	const { pixelSize = 10, whiteColor = "white", blackColor = "black" } = options;
	const height = result.size * pixelSize;
	const width = result.size * pixelSize;
	let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">`;
	const paths = [];
	for (let row = 0; row < result.size; row++) for (let col = 0; col < result.size; col++) {
		const x = col * pixelSize;
		const y = row * pixelSize;
		if (result.data[row][col]) paths.push(`M${x},${y}h${pixelSize}v${pixelSize}h-${pixelSize}z`);
	}
	svg += `<rect fill="${escapeAttr(whiteColor)}" width="${width}" height="${height}"/>`;
	svg += `<path fill="${escapeAttr(blackColor)}" d="${paths.join("")}"/>`;
	svg += "</svg>";
	return svg;
}
// node_modules/atlas-engine/src/ui/model.js
var TF = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1";
var MODEL = "Xenova/all-MiniLM-L6-v2";
var embedder = null;
var loading = null;
function inWorker() {
	const w = new Worker(new URL(
		/* @vite-ignore */
		"/assets/embed-worker-jHeuip9l.js",
		"" + import.meta.url
	), { type: "module" }), wait = /* @__PURE__ */ new Map();
	let n = 0;
	const call = (msg, tr) => new Promise((res, rej) => {
		const id = ++n;
		wait.set(id, {
			res,
			rej
		});
		w.postMessage({
			id,
			...msg
		}, tr || []);
	});
	w.onmessage = ({ data }) => {
		const p = wait.get(data.id);
		wait.delete(data.id);
		data.err ? p?.rej(new Error(data.err)) : p?.res(data.data);
	};
	w.onerror = (e) => {
		for (const p of wait.values()) p.rej(new Error(e.message || "embed worker failed"));
		wait.clear();
	};
	return call({
		op: "load",
		tf: TF,
		model: MODEL
	}).then(() => (texts) => call({
		op: "embed",
		texts
	}));
}
async function onPage() {
	const { pipeline, env } = await import(
		/* @vite-ignore */
		TF
);
	env.allowLocalModels = false;
	const p = await pipeline("feature-extraction", MODEL, { dtype: "q8" });
	return async (texts) => (await p(texts, {
		pooling: "mean",
		normalize: true
	})).data;
}
function loadModel(onState) {
	if (embedder) return Promise.resolve(embedder);
	loading ??= (async () => {
		onState?.("loading");
		embedder = await (typeof Worker === "function" ? inWorker().catch((e) => (console.warn("embed worker unusable, using the page", e), onPage())) : onPage());
		onState?.("ready");
		return embedder;
	})().catch((e) => {
		loading = null;
		onState?.("off", e);
		throw e;
	});
	return loading;
}
var modelReady = () => !!embedder;
var qcache = /* @__PURE__ */ new Map();
async function embed(texts) {
	if (!embedder) return null;
	const one = texts.length === 1 ? texts[0] : null;
	if (one != null && qcache.has(one)) return [qcache.get(one)];
	const data = await embedder(texts).catch((e) => (console.warn("embed failed; lexical ranking only", e), null));
	if (!data) return null;
	const vs = texts.map((_, k) => quantise(data, 384, k));
	if (one != null) {
		if (qcache.size > 200) qcache.delete(qcache.keys().next().value);
		qcache.set(one, vs[0]);
	}
	return vs;
}
// node_modules/atlas-engine/src/ui/dom.js
var $ = (s, r = document) => r.querySelector(s);
var esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({
	"&": "&amp;",
	"<": "&lt;",
	">": "&gt;",
	"\"": "&quot;",
	"'": "&#39;"
})[c]);
var mmss = (s) => s == null || !isFinite(s) ? "–:––" : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
function toast(msg, ms = 2400) {
	const t = $("#toast");
	if (!t) return;
	t.textContent = msg;
	t.classList.add("on");
	clearTimeout(toast.h);
	toast.h = setTimeout(() => t.classList.remove("on"), ms);
}
async function copy(text) {
	try {
		await navigator.clipboard.writeText(text);
		return true;
	} catch {
		const t = Object.assign(document.createElement("textarea"), { value: text });
		document.body.appendChild(t);
		t.select();
		const ok = document.execCommand("copy");
		t.remove();
		return ok;
	}
}
function sheetUI(cls, html) {
	document.querySelector(".shm")?.close();
	const m = document.createElement("div");
	m.className = `shm ${cls}`;
	m.innerHTML = `<div class="shc" role="dialog" aria-modal="true">${html}</div>`;
	document.body.append(m);
	requestAnimationFrame(() => m.classList.add("on"));
	m.close = () => {
		m.classList.remove("on");
		setTimeout(() => m.remove(), 260);
	};
	m.addEventListener("click", (e) => {
		if (e.target === m) m.close();
	});
	return m;
}
async function sendLink(url, title, what) {
	if (navigator.share) try {
		await navigator.share({
			title,
			url
		});
		return;
	} catch (e) {
		if (e.name === "AbortError") return;
	}
	await copy(url);
	toast(`${what} copied`);
}
// node_modules/atlas-engine/src/app/shell.js
var ALL_VIEWS = [
	"track",
	"similar",
	"library",
	"dissect",
	"portfolio",
	"ask",
	"community"
];
function tabsOf(A) {
	const ok = (v) => ALL_VIEWS.includes(v) && (v !== "portfolio" || !!A.portfolio) && (v !== "ask" || !!A.ask?.global) && (v !== "dissect" || !!A.dissect);
	return (A.tabs ?? [
		"track",
		"similar",
		"library",
		...A.dissect ? ["dissect"] : [],
		...A.portfolio ? ["portfolio"] : [],
		...A.ask?.global ? ["ask"] : [],
		"community"
	]).filter(ok);
}
var LAYOUT_LABELS = {
	radial: "Radial",
	tree: "Tree",
	wall: "Wall"
};
function shellHTML(A) {
	const V = {
		track: "Track",
		similar: "Similar",
		library: "Library",
		dissect: "Dissect",
		portfolio: "Portfolio",
		ask: "Ask",
		community: "Community",
		...A.views ?? {}
	};
	const TABS = tabsOf(A);
	const noun = A.noun?.[0] ?? "item", media = A.media !== false;
	const cmdMenu = !!A.commandMenu;
	const layouts = !cmdMenu && Array.isArray(A.layouts) && A.layouts.length > 1 ? A.layouts : null;
	const defLayout = A.defaultLayout ?? A.layouts?.[0] ?? "radial";
	const hasFacets = !cmdMenu && Array.isArray(A.facets) && A.facets.length > 0;
	const hasDissect = !!A.dissect;
	const hasLightbox = !!A.lightbox;
	const hasTheme = !cmdMenu && A.themes !== false && A.themes != null;
	return `<canvas id="atlas" aria-label="${esc(A.ariaMap ?? `${A.title}: every ${noun} filed by ${A.levels.slice(0, 3).join(", ").toLowerCase()}`)}"></canvas>
<header class="top${cmdMenu ? " calm" : ""}">
  <div class="row1">
    <a class="brand" href="./"><span class="dot"></span><b>${esc(A.title)}</b><small id="count"></small></a>
    ${layouts ? `<div id="modes" class="modes" role="group" aria-label="Canvas layout">${layouts.map((m) => `<button type="button" data-layout="${esc(m)}" class="${m === defLayout ? "on" : ""}" aria-pressed="${m === defLayout}">${esc(LAYOUT_LABELS[m] ?? m)}</button>`).join("")}</div>` : ""}
    <button id="live" class="live" hidden aria-label="Community: who is here"></button>
    ${hasTheme ? `<button id="theme" class="theme-btn" type="button" aria-label="Toggle dark and light theme" title="Toggle theme (t)">◐</button>` : ""}
    <button id="motion" class="motion" ${cmdMenu ? "hidden" : ""} aria-pressed="true" aria-label="${esc(A.motionLabel ?? "Map moves with what plays")}"><svg viewBox="0 0 20 20"><path d="M2 10c2-5 4-5 6 0s4 5 6 0 3-4 4-2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg><span>Motion</span></button>
  </div>
</header>
${A.metroCard ? `<aside id="metro" class="metro" aria-label="Focused taxonomy path" hidden></aside>` : ""}
<div id="rail" class="rail${cmdMenu ? " cmdrail" : ""}">
  <div class="railrow">
    <button id="sortbtn" class="sortbtn" aria-haspopup="menu" aria-expanded="false" aria-label="${esc(cmdMenu ? "Organize, view, and filter" : "Sort the atlas by")}"><span class="sk">${esc(cmdMenu ? A.menuPillLabel ?? "Atlas" : "Sort")}</span><b id="sortname"></b><i id="sortdot" class="sdot" hidden></i><svg viewBox="0 0 10 10"><path d="M2 6.5 5 3.5l3 3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button>
    ${hasFacets ? `<button id="facetbtn" class="facetbtn" type="button" aria-haspopup="menu" aria-label="Filter"><b id="facetname">${esc(A.facetLabel ?? "Filter")}</b><svg viewBox="0 0 10 10"><path d="M2 3.5 5 6.5l3-3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button>` : ""}
    <div class="filt"><nav id="chips" class="chips" aria-label="Filter"></nav></div>
    <nav id="pins" class="chips pins" aria-label="Active filters"></nav>
  </div>
  <div id="sortmenu" class="sortmenu" role="menu" hidden></div>
  ${hasFacets ? `<div id="facetmenu" class="facetmenu" role="menu" hidden></div>` : ""}
</div>
<section id="sheet" class="sheet">
  <div class="grab" role="button" aria-label="Drag to resize the panel; tap to expand"><i></i></div>
  <div class="dock">
    <div class="search">
      <svg viewBox="0 0 20 20" class="mag"><circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M13 13l4 4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
      <input id="q" type="search" placeholder="${esc(A.searchPlaceholder ?? "Search…")}" autocomplete="off" enterkeyhint="search" spellcheck="false" />
      <span id="ai" class="ai" data-state="idle" title="Semantic search loads when you search">AI</span>
      <button id="clear" aria-label="Clear">×</button>
    </div>
  </div>
  <div id="player" class="player${media ? "" : " nomedia"}${hasDissect ? " hasdx" : ""}">
    ${media ? `<button id="pv" class="ib sm" aria-label="Previous"><svg viewBox="0 0 20 20"><path d="M14 5v10l-7-5zM5 5h2v10H5z" fill="currentColor"/></svg></button>
    <button id="pp" class="ib pp" aria-label="Play"></button>
    <button id="pn" class="ib sm" aria-label="Next"><svg viewBox="0 0 20 20"><path d="M6 5v10l7-5zM13 5h2v10h-2z" fill="currentColor"/></svg></button>` : ""}
    <div id="pt" class="pt"></div>
    ${hasDissect ? `<button id="pdx" class="ib sm dxbtn" aria-label="Add to dissect comparison" title="Toggle dissect (d)"><svg viewBox="0 0 20 20"><rect x="3" y="4" width="6" height="12" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="11" y="4" width="6" height="12" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg></button>` : ""}
    ${hasLightbox && !media ? `<button id="pfs" class="ib sm" aria-label="Open full screen viewer" title="Full screen (f)"><svg viewBox="0 0 20 20"><path d="M3 8V3h5M17 8V3h-5M3 12v5h5M17 12v5h-5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg></button>` : ""}
    <button id="ph" class="ib sm heart" aria-label="Pick"><svg viewBox="0 0 20 20"><path d="M10 16.5s-6-3.7-6-8.2A3.3 3.3 0 0 1 10 6a3.3 3.3 0 0 1 6 2.3c0 4.5-6 8.2-6 8.2z" fill="currentColor"/></svg></button>
    ${media ? `<button id="pr" class="ib sm radio" aria-label="Radio"><svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="1.8" fill="currentColor"/><path d="M6.5 6.5a5 5 0 0 0 0 7M13.5 6.5a5 5 0 0 1 0 7M4 4a8.5 8.5 0 0 0 0 12M16 4a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button>
    <button id="pc" class="ib sm castb" aria-label="Play on a TV" title="Play on a TV"><svg viewBox="0 0 20 20"><path d="M2.5 13.5V5.2c0-.7.5-1.2 1.2-1.2h12.6c.7 0 1.2.5 1.2 1.2v9.6c0 .7-.5 1.2-1.2 1.2H11" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M2.5 16h.01M2.5 13a3 3 0 0 1 3 3M2.5 10a6 6 0 0 1 6 6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button>` : ""}
    <button id="ps" class="ib sm" aria-label="Share"><svg viewBox="0 0 20 20"><path d="M10 3v10M6 7l4-4 4 4M4 12v4h12v-4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
    <div id="pm" class="pm"></div>
    ${media ? `<div class="scrub"><div class="track"><svg id="wave" class="wave" viewBox="0 0 160 10" preserveAspectRatio="none" aria-hidden="true"></svg><div id="bar" class="bar"></div><span id="thumb" class="thumbw"><i class="thumb"></i></span></div><span id="tc" class="tc">0:00 / –:––</span></div>` : ""}
  </div>
  <nav id="views" class="views" role="tablist" aria-label="Sheet view" style="--n:${TABS.length}">
    ${TABS.map((v) => `<button data-view="${v}" role="tab">${esc(V[v])}${v === "library" ? `<small id="vn"></small>` : v === "portfolio" ? `<small id="pfn"></small>` : v === "dissect" ? `<small id="dxn"></small>` : ""}</button>`).join("")}<i class="vk"></i>
  </nav>
  <div id="body" class="body"></div>
</section>
${hasLightbox ? `<div id="lbx" class="lbx" role="dialog" aria-modal="true" aria-label="Visual viewer" hidden></div>` : ""}
<div id="toast" class="toast" role="status"></div>
<audio id="audio" preload="none"></audio>`;
}
// node_modules/atlas-engine/src/ui/ask.js
function sseReader() {
	let buf = "";
	return (chunk) => {
		buf += chunk.replace(/\r\n?/g, "\n");
		const out = [];
		let i;
		while ((i = buf.indexOf("\n\n")) >= 0) {
			const block = buf.slice(0, i);
			buf = buf.slice(i + 2);
			let event = "message";
			const data = [];
			for (const line of block.split("\n")) {
				if (!line || line.startsWith(":")) continue;
				const c = line.indexOf(":"), k = c < 0 ? line : line.slice(0, c), v = c < 0 ? "" : line.slice(c + 1).replace(/^ /, "");
				if (k === "event") event = v;
				else if (k === "data") data.push(v);
			}
			if (!data.length) continue;
			const raw = data.join("\n");
			let d = raw;
			try {
				d = JSON.parse(raw);
			} catch {}
			out.push({
				event,
				data: d
			});
		}
		return out;
	};
}
function formatAnswer(text) {
	const inline = (s) => esc(s).replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>").replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, l, u) => `<a href="${u}" target="_blank" rel="noopener">${l}</a>`);
	const out = [];
	let list = null;
	const close = () => {
		if (list) {
			out.push(`</${list}>`);
			list = null;
		}
	};
	for (const para of String(text ?? "").replace(/\r\n?/g, "\n").split(/\n{2,}/)) {
		const lines = para.split("\n").filter((l) => l.trim());
		if (!lines.length) continue;
		for (const l of lines) {
			const ul = l.match(/^\s*[-*•]\s+(.*)$/), ol = l.match(/^\s*\d+[.)]\s+(.*)$/), h = l.match(/^\s*#{1,4}\s+(.*)$/);
			if (ul || ol) {
				const kind = ul ? "ul" : "ol";
				if (list !== kind) {
					close();
					out.push(`<${kind}>`);
					list = kind;
				}
				out.push(`<li>${inline((ul ?? ol)[1])}</li>`);
				continue;
			}
			close();
			out.push(h ? `<p><b>${inline(h[1])}</b></p>` : `<p>${inline(l)}</p>`);
		}
		close();
	}
	return out.join("");
}
// node_modules/atlas-engine/src/ui/briefing.js
var SAFE = /^(https?:\/\/|\/(?!\/)|\.{1,2}\/|#)/i;
var safeHref = (h) => typeof h === "string" && SAFE.test(h.trim()) ? h.trim() : null;
var ext = (h) => /^https?:/i.test(h);
var link = (txt, href) => {
	const h = safeHref(href);
	return h ? `<a href="${esc(h)}"${ext(h) ? " target=\"_blank\" rel=\"noopener\"" : ""}>${esc(txt)}</a>` : esc(txt);
};
var has = (v) => v != null && v !== "" && !(Array.isArray(v) && !v.length);
function srcHTML(src) {
	if (!has(src)) return "";
	const one = (s) => typeof s === "string" ? esc(s) : `${link(s.label ?? s.href ?? "source", s.href)}${s.date ? ` · ${esc(s.date)}` : ""}`;
	return `<span class="bs">${(Array.isArray(src) ? src : [src]).filter(has).map(one).join(" · ")}</span>`;
}
var head = (s, n) => s.title ? `<h3 class="bh">${esc(s.title)}${n != null ? `<small>${esc(n)}</small>` : ""}${s.note ? `<em>${esc(s.note)}</em>` : ""}</h3>` : "";
var fold = (body, n = 280) => has(body) ? `<p class="bbd${String(body).length > n ? " fold" : ""}">${esc(body)}</p>` : "";
var more = (all, lim, row, tag = "ol", cls = "bl") => {
	const L = all.slice(0, lim).map(row).join(""), R = all.slice(lim);
	return `<${tag} class="${cls}">${L}</${tag}>${R.length ? `<details class="bmore"><summary>${R.length} more</summary><${tag} class="${cls}">${R.map(row).join("")}</${tag}></details>` : ""}`;
};
var TYPES = {
	strip(s) {
		const its = (s.items ?? []).filter((x) => x && has(x.v));
		if (!its.length) return "";
		return `<dl class="bstrip">${its.map((x) => `<div${x.tone ? ` style="--t:${esc(x.tone)}"` : ""}><dt>${esc(x.k)}</dt><dd>${link(x.v, x.href)}</dd></div>`).join("")}</dl>`;
	},
	status(s) {
		const steps = s.steps ?? [], at = steps.findIndex((x) => x.id === s.at);
		if (!steps.length) return "";
		return `${head({ title: s.title })}<ol class="bpipe" aria-label="${esc(s.title ?? "Status")}">${steps.map((x, i) => `<li class="${i < at ? "past" : i === at ? "now" : ""}"${i === at ? " aria-current=\"step\"" : ""}><i></i><span>${esc(x.name)}</span></li>`).join("")}</ol>${s.note ? `<p class="bnote">${esc(s.note)}</p>` : ""}`;
	},
	rows(s) {
		const rows = (s.rows ?? []).filter((r) => r && has(r.v));
		if (!rows.length) return "";
		return `${head(s)}<dl class="bkv">${rows.map((r) => `<div><dt>${esc(r.k ?? "")}</dt><dd>${link(r.v, r.href)}${srcHTML(r.src)}</dd></div>`).join("")}</dl>`;
	},
	list(s) {
		const its = (s.items ?? []).filter((x) => x && has(x.title));
		if (!its.length) return "";
		const row = (i) => `<li${i.tone ? ` style="--t:${esc(i.tone)}"` : ""}>${i.tag ? `<span class="btag">${esc(i.tag)}</span>` : ""}<div class="bt"><b>${link(i.title, i.href)}</b>${i.meta ? `<small>${esc(i.meta)}</small>` : ""}</div>${fold(i.body)}${srcHTML(i.src)}</li>`;
		return `${head(s, its.length)}${more(its, s.limit ?? 8, row)}`;
	},
	timeline(s) {
		const its = (s.items ?? []).filter((x) => x && has(x.title));
		if (!its.length) return "";
		const row = (i) => `<li><time>${esc(i.date ?? "")}</time><div><b>${link(i.title, i.href)}</b>${fold(i.body, 220)}${srcHTML(i.src)}</div></li>`;
		return `${head(s, its.length)}${more(its, s.limit ?? 8, row, "ol", "btime")}`;
	},
	table(s) {
		const cols = s.columns ?? [], rows = s.rows ?? [];
		if (!cols.length || !rows.length) return "";
		const lim = s.limit ?? 12, tr = (r) => `<tr>${cols.map((c, j) => `<td${c.num ? " class=\"n\"" : ""}>${j === 0 ? link(r[c.k] ?? "", r.href) : esc(r[c.k] ?? "")}</td>`).join("")}</tr>`;
		return `${head(s, rows.length)}<div class="btab"><table><thead><tr>${cols.map((c) => `<th${c.num ? " class=\"n\"" : ""}>${esc(c.name)}</th>`).join("")}</tr></thead><tbody>${rows.slice(0, lim).map(tr).join("")}</tbody></table></div>${rows.length > lim ? `<p class="bnote">${rows.length - lim} more rows not shown</p>` : ""}`;
	},
	meters(s) {
		const its = (s.items ?? []).filter((x) => x && has(x.title));
		if (!its.length) return "";
		const bar = (m) => {
			const k = Math.max(0, Math.min(1, (+m.v || 0) / (+m.max || 5)));
			return `<div class="bm"><span>${esc(m.k)}</span><i><b style="width:${(k * 100).toFixed(0)}%"></b></i><code>${esc(m.v ?? "–")}${m.max ? `/${esc(m.max)}` : ""}</code></div>`;
		};
		return `${head(s, its.length)}<div class="bms">${its.map((i) => `<article class="bmc"><div class="bt"><b>${link(i.title, i.href)}</b>${has(i.value) ? `<code class="bv">${esc(i.value)}</code>` : ""}</div>${i.meta ? `<p class="bnote">${esc(i.meta)}</p>` : ""}<div class="bmg">${(i.meters ?? []).map(bar).join("")}</div>${(i.links ?? []).length ? `<p class="blinks">${i.links.map((l) => link(l.label, l.href)).join(" · ")}</p>` : ""}${srcHTML(i.src)}</article>`).join("")}</div>`;
	},
	links(s) {
		const L = (s.links ?? []).filter((l) => l && has(l.label));
		if (!L.length) return "";
		if (s.primary || s.kinds || L.some((l) => l.kind)) return artifactsHTML(s);
		return `${head(s)}<ul class="blk">${L.map((l) => `<li>${link(l.label, l.href)}${l.note ? `<small>${esc(l.note)}</small>` : ""}</li>`).join("")}</ul>`;
	},
	callout(s) {
		if (!has(s.text)) return "";
		return `<div class="bcall"><small>${esc(s.title ?? "Next")}</small><p>${link(s.text, s.href)}</p>${srcHTML(s.src)}</div>`;
	},
	text(s) {
		return has(s.text) ? `${head(s)}<p class="btext">${esc(s.text)}</p>` : "";
	}
};
var hostOf = (h) => {
	const u = safeHref(h);
	if (!u) return "";
	if (!ext(u)) return u.split(/[?#]/)[0];
	try {
		return new URL(u).host.replace(/^www\./, "");
	} catch {
		return "";
	}
};
var kindList = (k) => Array.isArray(k) ? k : Object.entries(k ?? {});
function linkGroups(s) {
	const seen = /* @__PURE__ */ new Set(), L = [];
	for (const l of s.links ?? []) {
		if (!l || !has(l.label)) continue;
		const key = safeHref(l.href) ?? `text:${l.kind}:${l.label}`;
		if (seen.has(key)) continue;
		seen.add(key);
		L.push(l);
	}
	const names = new Map(kindList(s.kinds)), primary = [], rest = [...L];
	for (const k of s.primary ?? []) {
		const i = rest.findIndex((l) => l.kind === k && safeHref(l.href));
		if (i >= 0) primary.push(rest.splice(i, 1)[0]);
	}
	const order = [...names.keys(), ...rest.map((l) => l.kind ?? "")], groups = [];
	for (const k of [...new Set(order)]) {
		const ls = rest.filter((l) => (l.kind ?? "") === k);
		if (ls.length) groups.push({
			kind: k,
			name: names.get(k) ?? k,
			links: ls
		});
	}
	return {
		primary,
		groups,
		total: L.length
	};
}
var badge = (l) => has(l.badge) ? `<em class="lbadge"${l.tone ? ` style="--t:${esc(l.tone)}"` : ""}>${esc(l.badge)}</em>` : "";
var aOpen = (l, cls) => {
	const h = safeHref(l.href);
	return h ? `<a class="${cls}" href="${esc(h)}" target="_blank" rel="noopener">` : `<span class="${cls} off">`;
};
var aClose = (l) => safeHref(l.href) ? "</a>" : "</span>";
function artifactsHTML(s) {
	const { primary, groups, total } = linkGroups(s);
	if (!total) return "";
	const btn = (l) => `${aOpen(l, "lbtn")}<b>${esc(l.label)}${safeHref(l.href) ? " ↗" : ""}</b><small>${esc(hostOf(l.href) || l.note || "")}</small>${badge(l)}${aClose(l)}`;
	const row = (l) => `<li>${aOpen(l, "lrow")}<span>${esc(l.label)}</span><small>${esc([hostOf(l.href), l.note].filter(has).join(" · "))}</small>${aClose(l)}${badge(l)}</li>`;
	const lim = s.limit ?? 6;
	const group = (g) => `<div class="lgrp" data-kind="${esc(g.kind)}"><h4>${esc(g.name)}<small>${g.links.length}</small></h4>${more(g.links, lim, row, "ul", "llist")}</div>`;
	return `${head(s, total)}${primary.length ? `<div class="lprim">${primary.map(btn).join("")}</div>` : ""}${groups.length ? `<div class="lgrps">${groups.map(group).join("")}</div>` : ""}`;
}
var typeOf = (s) => s.type ?? (s.rows ? "rows" : s.items ? "list" : s.text ? "text" : null);
function sectionHTML(s) {
	const f = s && TYPES[typeOf(s)];
	if (!f) return "";
	const html = f(s);
	return html ? `<section class="bsec b-${typeOf(s)}"${s.id ? ` data-sec="${esc(s.id)}"` : ""}>${html}</section>` : "";
}
function headerHTML({ kicker = [], name, sub, tone, aside = "" } = {}) {
	return `<header class="bhd"${tone ? ` style="--c:${esc(tone)}"` : ""}>${aside ? `<div class="bhx">${aside}</div>` : ""}${kicker.length ? `<p class="bk">${kicker.filter(has).map((k) => `<span>${esc(k)}</span>`).join("")}</p>` : ""}<h2>${esc(name)}</h2>${has(sub) ? `<p class="bsub">${esc(sub)}</p>` : ""}</header>`;
}
// node_modules/atlas-engine/src/core/portfolio.js
var empty = (v) => v == null || v === "" || typeof v === "number" && !Number.isFinite(v);
var cellValue = (col, t) => {
	try {
		const v = col.value ? col.value(t) : t[col.id];
		return empty(v) ? null : v;
	} catch {
		return null;
	}
};
var sortValue = (col, t) => {
	try {
		const v = col.sort ? col.sort(t) : cellValue(col, t);
		return empty(v) ? null : v;
	} catch {
		return null;
	}
};
var coll = typeof Intl !== "undefined" ? new Intl.Collator("en", {
	numeric: true,
	sensitivity: "base"
}) : null;
function compare(a, b) {
	if (typeof a === "number" && typeof b === "number") return a - b;
	const x = String(a), y = String(b);
	return coll ? coll.compare(x, y) : x < y ? -1 : x > y ? 1 : 0;
}
function sortItems(items, col, dir = "asc") {
	if (!col) return [...items];
	const k = dir === "desc" ? -1 : 1;
	return items.map((t, i) => [
		t,
		sortValue(col, t),
		i
	]).sort((A, B) => {
		const a = A[1], b = B[1];
		if (a === null && b === null) return A[2] - B[2];
		if (a === null) return 1;
		if (b === null) return -1;
		return compare(a, b) * k || A[2] - B[2];
	}).map((x) => x[0]);
}
function groupItems(items, groupOf, order = []) {
	const by = /* @__PURE__ */ new Map();
	for (const t of items) {
		const g = groupOf(t) ?? "_";
		if (!by.has(g)) by.set(g, []);
		by.get(g).push(t);
	}
	const rank = new Map(order.map((g, i) => [g, i]));
	return [...by.entries()].sort((a, b) => (rank.get(a[0]) ?? 1e9) - (rank.get(b[0]) ?? 1e9)).map(([id, rows]) => ({
		id,
		rows,
		n: rows.length
	}));
}
function nextSort(cur, col) {
	if (cur?.col === col.id) return {
		col: col.id,
		dir: cur.dir === "asc" ? "desc" : "asc"
	};
	return {
		col: col.id,
		dir: col.num ? "desc" : "asc"
	};
}
function portfolioModel(items, { columns, sort, groupOf, order, fmt = (v) => v == null ? "" : String(v) }) {
	const col = columns.find((c) => c.id === sort?.col) ?? null;
	const groups = groupItems(sortItems(items, col, sort?.dir), groupOf, order).map((g) => ({
		...g,
		rows: g.rows.map((t) => ({
			id: t.id,
			t,
			cells: columns.map((c) => fmt(cellValue(c, t), c, t))
		}))
	}));
	return {
		columns,
		sort: col ? {
			col: col.id,
			dir: sort.dir === "desc" ? "desc" : "asc"
		} : null,
		groups,
		total: items.length
	};
}
// node_modules/atlas-engine/src/core/sheet.js
function snapOnSelect({ wide = false, target = "peek", view = null, briefing = false, play = false, media = false } = {}) {
	if (wide) return null;
	if (briefing && view === "track") return target === "full" ? null : "half";
	if (target === "peek" && (!play || !media)) return "half";
	return null;
}
function inAppSlug(href, { noun = "item", origin = "" } = {}) {
	if (typeof href !== "string") return null;
	let u;
	try {
		u = new URL(href, origin || "http://x");
	} catch {
		return null;
	}
	if (origin && u.origin !== new URL(origin).origin) return null;
	const m = new RegExp(`^/${noun}/([^/?#]+)/?$`).exec(u.pathname);
	return m ? decodeURIComponent(m[1]).toLowerCase() : null;
}
// node_modules/atlas-engine/src/app/app.js
async function createAtlasApp({ root = document.body, adapter: AD, base = null } = {}) {
	const bad = validateAdapter(AD);
	if (bad.length) throw new Error("adapter: " + bad.join("; "));
	const surf = validateSurface(AD);
	if (surf.unknown.length) console.warn("[atlas-engine] unknown adapter keys:", surf.unknown);
	const appAC = new AbortController(), appSig = { signal: appAC.signal }, appROs = [];
	const observeRO = (cb, ...els) => {
		const ro = new ResizeObserver(cb);
		for (const el of els) if (el) ro.observe(el);
		appROs.push(ro);
		return ro;
	};
	if (!root.querySelector("#atlas")) root.insertAdjacentHTML("afterbegin", shellHTML(AD));
	if (AD.caps === false) document.documentElement.style.setProperty("--caps", "none");
	const MEDIA = AD.media !== false;
	document.documentElement.dataset.media = MEDIA ? "on" : "off";
	if (AD.panel === "wide") document.documentElement.dataset.panel = "wide";
	const NS = AD.id ?? "atlas";
	configure({
		api: AD.api ?? null,
		ns: NS,
		name: AD.title
	});
	const LENSES = AD.lenses?.length ? AD.lenses : [{
		id: "path",
		name: AD.levels[0]
	}];
	const NOUN = AD.noun ?? ["item", "items"], noun = (n) => n === 1 ? NOUN[0] : NOUN[1];
	const V = {
		track: "Track",
		similar: "Similar",
		library: "Library",
		portfolio: "Portfolio",
		ask: "Ask",
		community: "Community",
		...AD.views ?? {}
	};
	const PICKS = {
		label: "♥ Liked",
		title: "Only the ones you liked",
		...AD.picks ?? {}
	};
	const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
	base ??= new URLSearchParams(location.search).get("data") ?? document.body.dataset.base ?? "./";
	const hayFn = AD.hay ?? ((x) => ({
		title: x.name,
		author: x.sub,
		meta: x.path.map((p) => p[1]).join(" "),
		desc: x.text ?? ""
	}));
	const store = {
		get: (k, d) => {
			try {
				return JSON.parse(localStorage.getItem(`${NS}-${k}`)) ?? d;
			} catch {
				return d;
			}
		},
		set: (k, v) => localStorage.setItem(`${NS}-${k}`, JSON.stringify(v))
	};
	setSoundFeel(!reduced && store.get("soundFeel", AD.soundFeel === true));
	let all = [], byId = /* @__PURE__ */ new Map(), why = /* @__PURE__ */ new Map(), nbrs = [], result = {
		hits: [],
		ranked: false
	}, qv = null, like$1 = null, share = null;
	const orgs = {};
	const orgFor = (id) => orgs[id] ??= organise(AD, id, all);
	let org = null, lensFn = null, atlasIds = "", sim = [], simSeed = null, bestIds = /* @__PURE__ */ new Set();
	const grpOf = (t) => org.of(t);
	const grp = (id) => org.byId[id];
	const sub = (t) => {
		const a = org.path(t)[1];
		return [
			a[0],
			a[1],
			a[3]
		];
	};
	const tintCache = /* @__PURE__ */ new Map();
	const tinted = (gid, tint) => {
		const k = gid + "|" + tint;
		let c = tintCache.get(k);
		if (!c) {
			const b = grp(gid)?.night ?? "#8f8a80";
			tintCache.set(k, c = tint ? shade(b, tint) : b);
		}
		return c;
	};
	const tone = (t) => t && (lensFn && lensFn(t) || tinted(grpOf(t), sub(t)[2])) || "#5fd3dc";
	const buzz = () => haptic("touch");
	const wide = () => geo.W >= 900;
	const VIEWS = ALL_VIEWS.filter((v) => (v !== "portfolio" || AD.portfolio) && (v !== "ask" || AD.ask?.global) && (v !== "dissect" || AD.dissect)), TABS = tabsOf(AD);
	const needsSel = (v) => v === "track" || v === "similar";
	const HOME = VIEWS.includes(AD.home) && !needsSel(AD.home) ? AD.home : "library";
	const toList = () => {
		if (state.view !== "portfolio" && state.view !== "library") state.view = HOME;
	};
	const MODES = [
		["groups", AD.browseGroups ?? LENSES[0].name],
		...(AD.browse ?? []).map((M) => [M.id, M.name]),
		["recent", "Recent"]
	];
	const LAYOUTS = Array.isArray(AD.layouts) && AD.layouts.length ? AD.layouts : ["radial"];
	const DEF_LAYOUT = AD.defaultLayout ?? LAYOUTS[0];
	const FACETS = AD.facets ?? [];
	const state = {
		view: HOME,
		queue: "library",
		lens: "path",
		layout: DEF_LAYOUT,
		theme: store.get("theme", AD.defaultTheme ?? "dark"),
		facet: null,
		project: null,
		libMode: store.get("libMode", AD.defaultLibMode ?? "list"),
		q: "",
		gs: /* @__PURE__ */ new Map(),
		pins: /* @__PURE__ */ new Set(),
		picksOnly: false,
		sel: null,
		picks: new Set(store.get("picks", [])),
		dissect: /* @__PURE__ */ new Set(),
		radio: null,
		plist: null,
		browse: "groups",
		open: null,
		recent: store.get("recent", []),
		lanesOff: /* @__PURE__ */ new Set(),
		mapFeel: null
	};
	const playedIds = /* @__PURE__ */ new Set();
	const canvas = $("#atlas"), sheet = $("#sheet"), rail = $("#rail"), body = $("#body"), q = $("#q"), chips = $("#chips"), audio = $("#audio");
	if (!online() && $("#pc")) $("#pc").hidden = true;
	const sh = {
		y: innerHeight,
		v: 0,
		target: "peek",
		raf: 0,
		drag: null
	};
	const geo = {
		H: innerHeight,
		W: innerWidth,
		top: 40,
		sat: 0,
		sab: 0,
		dock: 250,
		views: 210,
		rail: 0
	};
	let kickMap = () => {};
	const setSheetY = (y) => {
		kickMap();
		sheet.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0)`;
		rail.style.transform = wide() ? "" : `translate3d(0, ${(y - geo.rail).toFixed(2)}px, 0)`;
	};
	const inset = Object.assign(document.createElement("div"), { style: "position:fixed;visibility:hidden;pointer-events:none;top:0;height:env(safe-area-inset-top,0px);width:env(safe-area-inset-bottom,0px)" });
	document.body.appendChild(inset);
	const zrect = (el) => {
		const r = el.getBoundingClientRect(), cs = getComputedStyle(el), z = +cs.zoom || 1;
		const k = z !== 1 && Math.abs(r.width - parseFloat(cs.width)) < 1 ? z : 1;
		return {
			left: r.left * k,
			bottom: r.bottom * k
		};
	};
	function measureGeo() {
		geo.H = innerHeight;
		geo.W = innerWidth;
		geo.sat = inset.offsetHeight;
		geo.sab = inset.offsetWidth;
		geo.top = zrect($(".top")).bottom + 4;
		geo.left = zrect(sheet).left;
		geo.dock = body.offsetTop;
		geo.views = $("#views").offsetTop;
		geo.rail = wide() ? 0 : rail.offsetHeight;
	}
	const snaps = () => {
		const H = geo.H;
		return {
			peek: H - geo.views - geo.sab,
			half: Math.round(H * .5),
			full: 72 + geo.sat
		};
	};
	const DENSITY = {
		peek: 0,
		find: 0,
		half: 1,
		full: 2,
		side: 2
	};
	const FLIP = [
		"#pv",
		"#pp",
		"#pn",
		"#pt",
		"#ph",
		"#pr",
		"#pc",
		"#ps",
		"#pm",
		"#player .scrub",
		"#views",
		"#body"
	];
	const snapFor = (name) => wide() ? "side" : name === "full" && document.activeElement === q ? "find" : name;
	function setSnap(name) {
		const was = sheet.dataset.snap;
		if (was === name) return;
		if (reduced || !was || DENSITY[was] === DENSITY[name]) {
			sheet.dataset.snap = name;
			return;
		}
		const els = FLIP.map((s) => $(s)).filter(Boolean), s0 = sheet.getBoundingClientRect(), r0 = els.map((e) => e.getBoundingClientRect());
		sheet.dataset.snap = name;
		const s1 = sheet.getBoundingClientRect();
		els.forEach((e, i) => {
			const a = r0[i], b = e.getBoundingClientRect();
			if (!b.width) return;
			if (!a.width) return e.animate([{
				opacity: 0,
				transform: "scale(.6)"
			}, {
				opacity: 1,
				transform: "none"
			}], {
				duration: 300,
				delay: 70,
				easing: "cubic-bezier(.2,.8,.2,1)",
				fill: "backwards"
			});
			const text = e.id === "pt" || e.id === "pm", wideEl = text || e.id === "body" || e.id === "views" || e.classList.contains("scrub");
			const dx = a.left - s0.left - (b.left - s1.left), dy = a.top - s0.top - (b.top - s1.top), sx = wideEl ? 1 : a.width / b.width, sy = wideEl ? 1 : a.height / b.height;
			if (Math.abs(dx) < .5 && Math.abs(dy) < .5 && Math.abs(sx - 1) < .01) return;
			e.animate([{
				transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`,
				transformOrigin: "0 0",
				...text ? { opacity: .35 } : {}
			}, {
				transform: "none",
				transformOrigin: "0 0",
				opacity: 1
			}], {
				duration: 380,
				easing: "cubic-bezier(.22, 1.18, .36, 1)"
			});
		});
	}
	function sheetTo(name, v = 0) {
		const felt = sheet.dataset.snap === snapFor(name);
		setSnap(snapFor(name));
		if (wide()) return;
		if (sh.target !== name && !felt) haptic("touch");
		sh.target = name;
		sh.v = v;
		if (!sh.raf) sh.raf = requestAnimationFrame(sheetStep);
		renderMetro();
		atlasRefit();
	}
	let shLast = 0;
	function sheetStep(now) {
		sh.raf = 0;
		const dt = Math.min(32, now - (shLast || now)) / 1e3;
		shLast = now;
		const goal = snaps()[sh.target];
		if (reduced) {
			sh.y = goal;
			sh.v = 0;
		} else {
			const c = 2 * Math.sqrt(520) * .92;
			const a = -520 * (sh.y - goal) - c * sh.v;
			sh.v += a * dt;
			sh.y += sh.v * dt;
		}
		setSheetY(sh.y);
		if (Math.abs(sh.y - goal) > .4 || Math.abs(sh.v) > 4) sh.raf = requestAnimationFrame(sheetStep);
		else {
			sh.y = goal;
			setSheetY(goal);
			shLast = 0;
		}
	}
	let heldGesture = false;
	function sheetPointer() {
		const grabs = [
			$(".grab"),
			$("#player"),
			$(".dock"),
			rail
		];
		const eatClick = () => {
			const f = (e) => {
				e.stopPropagation();
				e.preventDefault();
			};
			addEventListener("click", f, {
				capture: true,
				once: true
			});
			setTimeout(() => removeEventListener("click", f, { capture: true }), 450);
		};
		const grabbed = (on) => sheet.classList.toggle("grabbed", on);
		const down = (e) => {
			const onRail = e.currentTarget === rail, onQ = !onRail && !!e.target.closest("#q");
			if (wide() || sh.drag || (onRail ? e.target.closest("#sortmenu, #sortbtn, #facetmenu, #facetbtn") || sm.open || fmOpen : e.target.closest("button, .scrub, .filt") || !onQ && e.target.closest("input"))) return;
			sh.drag = {
				x0: e.clientX,
				player: !!e.target.closest("#player"),
				y0: e.clientY,
				s0: sh.y,
				t: performance.now(),
				y: e.clientY,
				v: 0,
				moved: false,
				rail: onRail,
				q: onQ,
				pending: onRail || onQ
			};
			if (onRail || onQ) return;
			e.currentTarget.setPointerCapture(e.pointerId);
			cancelAnimationFrame(sh.raf);
			sh.raf = 0;
			grabbed(true);
		};
		const move = (e) => {
			const d = sh.drag;
			if (!d) return;
			if (d.pending) {
				const ax = Math.abs(e.clientX - d.x0), ay = Math.abs(e.clientY - d.y0);
				if (d.rail && heldGesture || ax > 8 && ax > ay) {
					sh.drag = null;
					return;
				}
				if (ay < 8) return;
				if (d.q && document.activeElement === q) q.blur();
				d.pending = false;
				d.y0 = d.y = e.clientY;
				d.s0 = sh.y;
				d.t = performance.now();
				e.target.setPointerCapture?.(e.pointerId);
				cancelAnimationFrame(sh.raf);
				sh.raf = 0;
				grabbed(true);
				eatClick();
			}
			const now = performance.now(), dy = e.clientY - d.y0;
			if (Math.abs(dy) > 4) d.moved = true;
			d.v = (e.clientY - d.y) / Math.max(1, now - d.t) * 1e3;
			d.y = e.clientY;
			d.t = now;
			const S = snaps();
			let y = d.s0 + dy, wall = 0;
			if (y < S.full) {
				wall = -1;
				y = S.full - (S.full - y) * .25;
			} else if (y > S.peek) {
				wall = 1;
				y = S.peek + (y - S.peek) * .25;
			}
			if (wall !== 0 && wall !== d.wall) haptic("boundary", { velocity: Math.min(1, Math.abs(d.v) / 1400) });
			d.wall = wall;
			sh.y = y;
			setSheetY(y);
			const near = y > (S.peek + S.half) / 2 ? "peek" : y > (S.half + S.full) / 2 ? "half" : "full", snap = snapFor(near);
			if (DENSITY[sheet.dataset.snap] !== DENSITY[snap]) {
				setSnap(snap);
				haptic("detent", { velocity: Math.min(1, Math.abs(d.v) / 1200) });
			}
		};
		const up = (e) => {
			const d = sh.drag;
			sh.drag = null;
			if (!d) return;
			grabbed(false);
			if (d.pending) return;
			if ((d.rail || d.q) && !d.moved) return sheetTo(sh.target);
			const dx = e.clientX - d.x0, dy = e.clientY - d.y0;
			if (d.player && Math.abs(dx) > 56 && Math.abs(dx) > 1.6 * Math.abs(dy)) {
				sheetTo(sh.target);
				haptic("touch");
				const pt = $("#pt");
				pt.classList.remove("sw-l", "sw-r");
				pt.offsetWidth;
				pt.classList.add(dx < 0 ? "sw-l" : "sw-r");
				return step(dx < 0 ? 1 : -1);
			}
			if (!d.moved) return sheetTo(sh.target === "peek" ? "half" : sh.target === "half" ? "full" : "half");
			const S = snaps(), proj = sh.y + d.v * .18;
			sheetTo(Object.entries(S).sort((a, b) => Math.abs(a[1] - proj) - Math.abs(b[1] - proj))[0][0], d.v);
		};
		for (const g of grabs) {
			g.addEventListener("pointerdown", down);
			g.addEventListener("pointermove", move);
			g.addEventListener("pointerup", up);
			g.addEventListener("pointercancel", up);
		}
		let ty = null;
		body.addEventListener("touchstart", (e) => {
			ty = body.scrollTop <= 0 ? e.touches[0].clientY : null;
		}, { passive: true });
		body.addEventListener("touchmove", (e) => {
			if (heldGesture) return;
			if (ty !== null && e.touches[0].clientY - ty > 70 && sh.target !== "peek") {
				ty = null;
				sheetTo(sh.target === "full" ? "half" : "peek");
			}
		}, { passive: true });
	}
	let hoverNode = null;
	const A = createAtlas({
		canvas,
		lite: isTV,
		leafOrder: leafOrder(AD),
		title: AD.title,
		caps: AD.caps !== false,
		levels: AD.levels,
		layoutOpts: AD.layout ?? {},
		layoutMode: state.layout,
		leafImage: AD.leafImage ?? null,
		leafCard: AD.leafCard ?? null,
		drawIcon: AD.drawIcon ?? null,
		animatedItem: AD.animatedItem ?? null,
		guardLabels: AD.guardLabels ?? false,
		keepEdgeTag: AD.keepEdgeTag ?? null,
		pose: AD.motion?.pose,
		tuftOf: AD.motion?.tuftOf,
		decay: AD.motion?.decay ?? (() => 5),
		ringed: (t) => t.src === "mine",
		big: (t) => state.picks.has(t.id),
		activity: AD.activity ?? null,
		region: () => {
			const top = geo.top;
			if (wide()) return {
				x: 0,
				y: top,
				w: geo.left,
				h: geo.H - top
			};
			const bottom = Number.isFinite(sh.y) ? sh.y : snaps()[sh.target];
			return {
				x: 0,
				y: top,
				w: geo.W,
				h: Math.max(140, bottom - top - geo.rail)
			};
		},
		onHover: (n) => {
			hoverNode = n;
			syncCrossLinks();
		},
		onSecondaryTap: (n) => {
			if (AD.dissect && n?.level === 4) toggleDissect(n.id);
		},
		onHold: (phase, n, x, y) => {
			if (phase === "arm") return pressRing.arm(x, y, n?.level === 4 ? tone(n.t) : n ? colorOfNode(n) : null);
			if (phase === "cancel") return pressRing.hide();
			if (phase === "move") {
				pressRing.move(x, y);
				if (au && n?.level === 4 && n.t !== au.t) audition(n.t);
				return;
			}
			if (phase === "end") return au ? endAudition(n?.level === 4) : pressRing.hide();
			if (n?.level === 4) {
				haptic("press");
				return audition(n.t);
			}
			pressRing.hide();
			if (!n) return;
			haptic("keep");
			if (n.level === 1) {
				toggleGroup(n.top);
				toList();
				like$1 = null;
				const nm = grp(n.top)?.name ?? n.top;
				toast(groupOn(n.top) ? `Only ${nm} · hold again to undo` : `${nm} filter off`);
				return run({ fly: true });
			}
			A.focus(n.id);
			showNode(n);
			renderMetro();
		},
		onDown: (n) => {
			if (n?.level === 4) {
				warm(n.t);
				AD.onContact?.(n.t);
			}
		},
		onDetent: (d = 1) => haptic("detent", { pitch: .85 + d * .12 }),
		onGroup: () => haptic("boundary"),
		onCamera: () => layerCam(),
		onLayer: (k) => {
			buzz();
			toggleLane(k);
		},
		onTap: (n) => {
			if (!n && state.mapFeel) {
				state.mapFeel = null;
				renderMetro();
				return lightGroup();
			}
			if (!n) {
				if (A.focusId !== "root") {
					const up = A.graph.byId.get(A.focusId)?.parent ?? A.graph.root;
					A.focus(up.id);
					showNode(up);
					renderMetro();
				}
				return;
			}
			buzz();
			if (n.level === 4) return select(n.id, {
				play: MEDIA,
				fly: !A.inView(n.id, 56),
				view: "track"
			});
			if (n.level === 1 && n.top && state.mapFeel !== n.top && state.layout === "radial") {
				state.mapFeel = n.top;
				renderMetro(n);
				return lightGroup();
			}
			state.mapFeel = null;
			const to = n.id === A.focusId ? n.parent ?? A.graph.root : n;
			A.focus(to.id);
			showNode(to);
			renderMetro(to);
		}
	});
	let lit = 0;
	function lightGroup() {
		buzz();
		const ids = state.mapFeel ? A.graph.leaves.filter((n) => n.top === state.mapFeel).map((n) => n.id) : null;
		if (!result.ranked) A.setLit(ids);
		lit = ids?.length ?? 0;
		renderPlayer();
	}
	kickMap = () => A.kick();
	const colorOfNode = (n) => grp(n.top)?.night ?? null;
	let fmOpen = false;
	const CMD_MENU = !!AD.commandMenu;
	const DEF_THEME = AD.defaultTheme === "light" ? "light" : "dark";
	const LAYOUT_WORDS = {
		radial: "Radial",
		tree: "Tree",
		wall: "Wall"
	};
	function setTheme(t) {
		const next = t === "light" ? "light" : "dark";
		state.theme = next;
		store.set("theme", next);
		document.documentElement.dataset.theme = next;
		A.setTheme(next);
		const btn = $("#theme");
		if (btn) {
			btn.setAttribute("aria-pressed", String(next === "light"));
			btn.textContent = next === "light" ? "☀" : "◐";
		}
		if (CMD_MENU) {
			renderChips();
			if (sm.open && !sm.held) renderCommandMenu();
		}
	}
	function setLayout(mode, save = true) {
		if (!LAYOUTS.includes(mode)) return;
		state.layout = mode;
		A.setLayoutMode(mode, true);
		document.querySelectorAll("#modes [data-layout]").forEach((b) => {
			const on = b.dataset.layout === mode;
			b.classList.toggle("on", on);
			b.setAttribute("aria-pressed", String(on));
		});
		syncCrossLinks();
		renderMetro();
		if (CMD_MENU) {
			renderChips();
			if (sm.open && !sm.held) renderCommandMenu();
		}
		if (save) {
			haptic("touch");
			saveHash();
		}
	}
	$("#modes")?.addEventListener("click", (e) => {
		const b = e.target.closest("[data-layout]");
		if (b) setLayout(b.dataset.layout);
	});
	$("#theme")?.addEventListener("click", () => {
		buzz();
		setTheme(state.theme === "dark" ? "light" : "dark");
	});
	function setFacet(id, save = true) {
		state.facet = id && FACETS.some((f) => f.id === id) ? id : null;
		const f = FACETS.find((x) => x.id === state.facet);
		const fn = $("#facetname"), fb = $("#facetbtn");
		if (fn) fn.textContent = f ? f.name : AD.facetLabel ?? "Filter";
		if (fb) fb.classList.toggle("on", !!f);
		closeFacet();
		if (save) {
			buzz();
			toList();
			like$1 = null;
			run({ fly: true });
		}
		if (CMD_MENU && sm.open && !sm.held) renderCommandMenu();
	}
	function openFacet() {
		const menu = $("#facetmenu");
		if (!menu) return;
		fmOpen = true;
		const byGrp = /* @__PURE__ */ new Map();
		for (const f of FACETS) {
			const k = f.group ?? "Groups";
			(byGrp.get(k) ?? byGrp.set(k, []).get(k)).push(f);
		}
		let html = `<button role="menuitem" data-facet="" class="${!state.facet ? "on" : ""}"><b>${esc(AD.facetLabel ?? "Filter")}</b><small>all ${all.length}</small></button>`;
		for (const [g, list] of byGrp) html += `<div class="fm-h">${esc(g)}</div>` + list.map((f) => {
			const cnt = all.reduce((n, t) => n + (f.test(t) ? 1 : 0), 0);
			return `<button role="menuitem" data-facet="${esc(f.id)}" class="${state.facet === f.id ? "on" : ""}" style="--fc:${f.color ?? "var(--acc)"}">${f.color ? `<i></i>` : ""}<b>${esc(f.name)}</b><small>${cnt}</small></button>`;
		}).join("");
		menu.innerHTML = html;
		menu.hidden = false;
		menu.offsetWidth;
		menu.classList.add("on");
		$("#facetbtn")?.classList.add("open");
	}
	function closeFacet() {
		const menu = $("#facetmenu");
		if (!menu) return;
		fmOpen = false;
		menu.classList.remove("on");
		$("#facetbtn")?.classList.remove("open");
		setTimeout(() => {
			if (!fmOpen) menu.hidden = true;
		}, 160);
	}
	$("#facetbtn")?.addEventListener("click", (e) => {
		e.stopPropagation();
		buzz();
		fmOpen ? closeFacet() : openFacet();
	});
	$("#facetmenu")?.addEventListener("click", (e) => {
		const b = e.target.closest("[data-facet]");
		if (b) setFacet(b.dataset.facet || null);
	});
	document.addEventListener("pointerdown", (e) => {
		if (fmOpen && !e.target.closest("#facetmenu, #facetbtn")) closeFacet();
	}, {
		capture: true,
		signal: appAC.signal
	});
	let projects = [];
	function projectList() {
		return typeof AD.projects === "function" ? AD.projects(all) : AD.projects ?? projects;
	}
	function setProject(id, save = true) {
		const list = projectList();
		state.project = id && list.some((p) => p.id === id) ? id : null;
		const P = list.find((p) => p.id === state.project);
		if (save) {
			buzz();
			run({ fly: true }).then(() => {
				if (P?.itemIds?.length) {
					const keep = new Set(P.itemIds), near = new Set(P.greyIds ?? []);
					A.setLit([...keep, ...near]);
					A.flyToIds([...keep, ...near], 720);
				}
			});
			if (P) toast(`${AD.menuLabels?.shipToast ?? "Scope"}: ${P.name}`);
		}
		if (CMD_MENU && sm.open && !sm.held) renderCommandMenu();
	}
	function syncCrossLinks() {
		if (AD.dissect && state.dissect.size > 0) {
			const items = [...state.dissect].map((id) => byId.get(id)).filter(Boolean);
			const shared = AD.dissect.sharedNodes?.(items, A.graph) ?? [];
			A.setDissect(state.dissect, shared);
			A.setCrossLinks(AD.dissect.crossLinks?.(items, A.graph) ?? []);
			return;
		}
		A.setDissect([], []);
		const f = state.facet && FACETS.find((x) => x.id === state.facet);
		if (f?.crossLinks) {
			A.setCrossLinks(f.crossLinks(A.graph, all));
			return;
		}
		const probe = hoverNode?.level === 4 ? hoverNode.t : state.sel ? byId.get(state.sel) : null;
		if (probe && AD.itemLinks) {
			A.setCrossLinks(AD.itemLinks(probe, A.graph));
			return;
		}
		A.setCrossLinks(null);
	}
	function toggleDissect(id) {
		if (!AD.dissect || !byId.has(id)) return;
		const on = !state.dissect.has(id);
		if (on) {
			state.dissect.add(id);
			haptic("keep");
		} else {
			state.dissect.delete(id);
			haptic("release");
		}
		syncCrossLinks();
		renderChips();
		renderViews();
		renderPlayer();
		if (state.view === "dissect" || state.view === "track" || state.view === "library") renderBody(false);
		saveHash();
		if (state.dissect.size >= 2) A.flyToIds([...state.dissect], 650);
		toast(on ? `Added to Dissect (${state.dissect.size})` : `Removed from Dissect (${state.dissect.size})`);
	}
	function clearDissect() {
		if (!state.dissect.size) return;
		state.dissect.clear();
		haptic("release");
		syncCrossLinks();
		renderChips();
		renderViews();
		renderPlayer();
		renderBody(false);
		saveHash();
	}
	function setLibMode(m) {
		state.libMode = m === "grid" ? "grid" : "list";
		store.set("libMode", state.libMode);
		if (state.view === "library") renderBody(false);
		saveHash();
	}
	function renderMetro(node = null) {
		const el = $("#metro");
		if (!el || !AD.metroCard) return;
		const n = node ?? (A.focusId && A.focusId !== "root" ? A.graph.byId.get(A.focusId) : state.sel ? A.graph.byId.get(state.sel) : null);
		const hidePhone = !wide() && sh.target !== "peek";
		if (!n || n.level === 0 || hidePhone) {
			el.hidden = true;
			return;
		}
		const chain = [];
		for (let cur = n; cur && cur.level > 0; cur = cur.parent) chain.unshift(cur);
		const top = chain[0], c = top ? grp(top.top)?.night ?? "var(--acc)" : "var(--acc)";
		const rows = AD.levels.map((lv, i) => {
			const m = chain[i];
			const ic = m && AD.iconSVG ? AD.iconSVG(m) : `<span>0${i + 1}</span>`;
			let val = m ? esc(m.name) : "";
			if (i === 3) {
				if (m) val = `<em>${esc(m.name)}</em>`;
				else if (chain[2]) val = `<em>${chain[2].children.length} ${noun(chain[2].children.length)}</em>`;
				else if (chain[1]) {
					const cnt = chain[1].children.reduce((s, w) => s + w.children.length, 0);
					val = `<em>${cnt} ${noun(cnt)}</em>`;
				} else if (chain[0]) {
					const cnt = A.graph.leaves.filter((l) => l.top === chain[0].top).length;
					val = `<em>${cnt} ${noun(cnt)}</em>`;
				}
			}
			if (!val) return "";
			const thumb = i === 3 && m?.t && AD.thumbHTML ? `<span class="mt-th">${AD.thumbHTML(m.t)}</span>` : `<span class="mt-ic">${ic}</span>`;
			return `<button type="button" class="mt-row lv${i + 1}${m?.id === n.id ? " on" : ""}" data-mgo="${esc(m?.id ?? "")}">${thumb}<span class="mt-t"><small>0${i + 1} ${esc(lv)}</small><b class="${i === 0 ? "sf" : i === 2 ? "mn" : ""}">${val}</b></span></button>`;
		}).filter(Boolean).join("");
		el.style.setProperty("--mc", c);
		el.innerHTML = `<div class="mt-in">${rows}<button type="button" class="mt-x" data-mclear aria-label="Clear focus">×</button></div>`;
		el.hidden = false;
	}
	$("#metro")?.addEventListener("click", (e) => {
		if (e.target.closest("[data-mclear]")) {
			buzz();
			state.mapFeel = null;
			A.setLit(null);
			A.fitAll(650);
			showNode(null);
			renderMetro(A.graph.root);
			return;
		}
		const b = e.target.closest("[data-mgo]");
		if (!b || !b.dataset.mgo) return;
		const target = A.graph.byId.get(b.dataset.mgo);
		if (!target) return;
		buzz();
		if (target.level === 4) select(target.id, {
			fly: true,
			view: "track"
		});
		else {
			A.focus(target.id);
			showNode(target);
			renderMetro(target);
		}
	});
	const lbx = $("#lbx");
	let lbxState = null;
	function openLightbox(id = state.sel, customList = null) {
		if (!lbx || !AD.lightbox) return;
		const list = customList ?? (state.dissect.size > 1 && state.view === "dissect" ? [...state.dissect].map((x) => byId.get(x)).filter(Boolean) : result.hits.map((h) => h.t));
		if (!list.length) return;
		lbxState = {
			list,
			idx: Math.max(0, list.findIndex((x) => x.id === id))
		};
		renderLightbox();
		lbx.hidden = false;
		requestAnimationFrame(() => lbx.classList.add("on"));
		haptic("touch");
	}
	function closeLightbox() {
		if (!lbx || lbx.hidden) return;
		lbx.classList.remove("on");
		lbxState = null;
		setTimeout(() => {
			if (!lbxState) {
				lbx.hidden = true;
				lbx.innerHTML = "";
			}
		}, 220);
	}
	function stepLightbox(d) {
		if (!lbxState) return;
		const next = lbxState.idx + d;
		if (next < 0 || next >= lbxState.list.length) {
			haptic("error");
			return;
		}
		lbxState.idx = next;
		haptic("touch");
		renderLightbox();
		const cur = lbxState.list[next];
		if (cur && byId.has(cur.id)) select(cur.id, {
			fly: false,
			keepScroll: true
		});
	}
	function renderLightbox() {
		if (!lbx || !lbxState) return;
		const { list, idx } = lbxState, item = list[idx], c = tone(item);
		const bodyHTML = typeof AD.lightbox === "function" ? AD.lightbox(item, {
			esc,
			tone,
			byId
		}) : "";
		lbx.style.setProperty("--c", c);
		lbx.innerHTML = `<div class="lbx-stage">
      <div class="lbx-art">${bodyHTML}</div>
      <button type="button" class="lbx-x" data-lbx-x aria-label="Close">×</button>
      <button type="button" class="lbx-nav prev" data-lbx="-1" aria-label="Previous"${idx === 0 ? " disabled" : ""}>‹</button>
      <button type="button" class="lbx-nav next" data-lbx="1" aria-label="Next"${idx === list.length - 1 ? " disabled" : ""}>›</button>
      <div class="lbx-cap"><b>${String(idx + 1).padStart(2, "0")} / ${list.length}</b><span>${esc(item.name)}</span><small>${esc(item.path?.map((p) => p[1]).join(" → ") ?? item.sub ?? "")}</small>${AD.dissect ? `<button type="button" class="lbx-dx${state.dissect.has(item.id) ? " on" : ""}" data-lbx-dx="${esc(item.id)}">${state.dissect.has(item.id) ? "In Dissect ✓" : "+ Dissect"}</button>` : ""}</div>
    </div>`;
	}
	if (lbx) {
		let lx0 = null, ly0 = 0, ldrag = false;
		lbx.addEventListener("pointerdown", (e) => {
			ldrag = false;
			if (!e.target.closest("button")) {
				lx0 = e.clientX;
				ly0 = e.clientY;
			}
		});
		lbx.addEventListener("pointerup", (e) => {
			if (lx0 == null) return;
			const dx = e.clientX - lx0, dy = e.clientY - ly0;
			lx0 = null;
			ldrag = Math.hypot(dx, dy) > 10;
			if (Math.abs(dx) >= 40 && Math.abs(dx) >= 1.5 * Math.abs(dy)) stepLightbox(dx < 0 ? 1 : -1);
		});
		lbx.addEventListener("click", (e) => {
			if (ldrag) {
				ldrag = false;
				return;
			}
			const stepB = e.target.closest("[data-lbx]");
			if (stepB) return stepLightbox(+stepB.dataset.lbx);
			const dxB = e.target.closest("[data-lbx-dx]");
			if (dxB) {
				toggleDissect(dxB.dataset.lbxDx);
				return renderLightbox();
			}
			if (e.target.closest("[data-lbx-x]") || e.target === lbx) closeLightbox();
		});
		addEventListener("keydown", (e) => {
			if (!lbxState) return;
			if (e.key === "Escape") {
				e.stopImmediatePropagation();
				closeLightbox();
			} else if (e.key === "ArrowRight" || e.key === " ") {
				e.preventDefault();
				e.stopImmediatePropagation();
				stepLightbox(1);
			} else if (e.key === "ArrowLeft") {
				e.preventDefault();
				e.stopImmediatePropagation();
				stepLightbox(-1);
			}
		}, {
			capture: true,
			signal: appAC.signal
		});
	}
	const lanesOf = (id) => {
		const t = byId.get(id), L = t && AD.layers?.(t);
		return L?.length ? L.map((l) => ({
			...l,
			on: !state.lanesOff.has(l.k)
		})) : null;
	};
	A.setLayers((id) => {
		const lanes = lanesOf(id);
		return lanes && { lanes };
	});
	function toggleLane(k) {
		state.lanesOff.has(k) ? state.lanesOff.delete(k) : state.lanesOff.add(k);
		const L = lanesOf(state.sel)?.find((l) => l.k === k);
		if (L) toast(`${L.name} ${L.on ? "shown" : "hidden"}`);
		paintLanes();
		A.kick();
	}
	function paintLanes() {
		for (const el of body.querySelectorAll("[data-lane]")) el.hidden = state.lanesOff.has(el.dataset.lane);
		const el = body.querySelector(".layers"), t = state.sel && byId.get(state.sel);
		if (el && t) el.outerHTML = layersHTML(t);
	}
	const envSVG = (env) => {
		const N = 96, st = env.length / N, xs = [...env].map(Number), lo = Math.min(...xs), hi = Math.max(lo + 1, ...xs);
		let d = "M0 10";
		for (let j = 0; j < N; j++) {
			let v = 0;
			for (let k = Math.floor(j * st); k < Math.max(Math.floor(j * st) + 1, Math.floor((j + 1) * st)); k++) v = Math.max(v, xs[k] ?? 0);
			const y = (9.4 - 9.4 * (v - lo) / (hi - lo)).toFixed(1);
			d += `L${j} ${y}L${j + 1} ${y}`;
		}
		return `<svg class="env" viewBox="0 0 ${N} 10" preserveAspectRatio="none" aria-hidden="true"><path d="${d}L${N} 10Z"/></svg>`;
	};
	function layersHTML(t) {
		const lanes = lanesOf(t.id);
		if (!lanes) return "";
		return `<section class="layers"><h4>${esc(AD.layersName ?? "Layers")}<small>${lanes.length} · zoom all the way in to see them ring the dot</small></h4>
      ${lanes.map((l) => `<div class="lane${l.on ? "" : " out"}" style="--l:${l.color}"><i></i><b>${esc(l.name)}</b>${envSVG(l.env)}<small>${l.n ?? ""}</small><button data-lane-t="${esc(l.k)}" aria-label="${l.on ? "Hide" : "Show"} ${esc(l.name)}" style="grid-column: span 3">${l.on ? "Hide" : "Show"}</button></div>`).join("")}</section>`;
	}
	let layerDeep = false;
	function layerCam() {
		const deep = A.layerK >= 1 && !!(state.sel && lanesOf(state.sel));
		if (deep && !layerDeep && state.view === "track") {
			const el = body.querySelector(".layers");
			if (el) {
				if (!wide() && sh.target === "peek") sheetTo("half");
				body.scrollTo({
					top: body.scrollTop + el.getBoundingClientRect().top - body.getBoundingClientRect().top - 8,
					behavior: reduced ? "auto" : "smooth"
				});
			}
		}
		layerDeep = deep;
	}
	const aud2 = new Audio();
	aud2.preload = "auto";
	setHapticAudioGuard(() => !audio.paused || !aud2.paused);
	let au = null, pendingSeek = null;
	function audition(t) {
		if (!t || au?.t === t) return;
		const prevGrp = au?.t ? grpOf(au.t) : null;
		const prevAt = au?.at ?? 0;
		if (!au) {
			au = {
				resume: !audio.paused,
				t: null,
				raf: 0,
				ph: 1
			};
			audio.pause();
		}
		const dt = prevAt ? Math.max(16, performance.now() - prevAt) : 200;
		const vel = Math.min(1, 90 / dt);
		au.t = t;
		au.at = performance.now();
		au.failed = null;
		heldGesture = true;
		const nextGrp = grpOf(t);
		haptic(prevGrp && nextGrp !== prevGrp ? "boundary" : "micro", { velocity: vel });
		if (t.media?.audio) {
			aud2.src = mediaUrl(t);
			aud2.addEventListener("loadedmetadata", () => {
				if (au?.t !== t) return;
				const d = aud2.duration || t.media.dur || 60;
				aud2.currentTime = Math.max(0, Math.min(d * .2, d - 10));
				aud2.play().catch(() => {});
			}, { once: true });
		} else {
			aud2.pause();
			aud2.removeAttribute("src");
		}
		pressRing.fire(tone(t));
		A.focusId = t.id;
		renderMetro(A.graph.byId.get(t.id));
		if (!au.raf) au.raf = requestAnimationFrame(feelBeat);
	}
	function feelBeat() {
		if (!au) return;
		au.raf = requestAnimationFrame(feelBeat);
		if (aud2.paused || reduced) return;
		const b = beatAt(aud2.currentTime, au.t);
		if (!b) return;
		pressRing.pulse(Math.exp(-b.ph * 5) * b.acc * (b.e ?? 1));
		if (b.ph < au.ph && b.acc >= .6 && performance.now() - au.at > 250) haptic(b.acc >= .9 ? "bar" : "beat");
		au.ph = b.ph;
	}
	function endAudition(keepIt) {
		if (!au) return pressRing.hide();
		const { t, resume, failed } = au, at = aud2.currentTime;
		cancelAnimationFrame(au.raf);
		au = null;
		pressRing.hide();
		aud2.pause();
		if (keepIt && t && failed !== t.id) {
			haptic("keep");
			if (t.id === state.sel) {
				if (t.media?.audio) {
					audio.currentTime = at;
					audio.play().catch(() => {});
				}
				return;
			}
			pendingSeek = t.media?.audio ? at : null;
			return select(t.id, {
				play: true,
				keepScroll: true,
				from: state.view === "track" ? null : state.view
			});
		}
		if (failed !== t?.id) haptic("release");
		A.focusId = state.sel ?? "root";
		if (resume) audio.play().catch(() => {});
	}
	aud2.addEventListener("error", () => {
		if (!au?.t || !aud2.getAttribute("src")) return;
		au.failed = au.t.id;
		haptic("error");
		toast("This one won't play here", 3e3);
	});
	audio.addEventListener("loadedmetadata", () => {
		if (pendingSeek != null) {
			audio.currentTime = pendingSeek;
			pendingSeek = null;
		}
	});
	pressable(body, ".trk", {
		color: (el) => tone(byId.get(el.dataset.id)),
		onFire: (el) => {
			el.classList.add("held");
			audition(byId.get(el.dataset.id));
		},
		onEnd: (el, e, cancelled) => {
			el.classList.remove("held");
			endAudition(!cancelled);
		}
	});
	let refitT = 0;
	const focusSel = (ms) => {
		const ids = tune?.rows?.length ? tune.rows.map((r) => r.t.id) : nbrs.slice(0, 6).map((n) => n.t.id);
		if (!ids.length) return A.focus(state.sel, ms);
		A.flyToIds([state.sel, ...ids], ms);
		A.focusId = state.sel;
	};
	function atlasRefit() {
		clearTimeout(refitT);
		refitT = setTimeout(() => {
			if (state.sel) focusSel(600);
			else if (result.ranked) A.flyToIds(result.hits.slice(0, 40).map((h) => h.t.id), 600);
			else A.focus(A.focusId, 600);
		}, 30);
	}
	const groupSet = (lens = state.lens) => state.gs.get(lens) ?? state.gs.set(lens, /* @__PURE__ */ new Set()).get(lens);
	const groupOn = (gid) => groupSet().has(gid);
	const toggle = (set, v) => set.has(v) ? set.delete(v) : set.add(v);
	const toggleGroup = (gid) => toggle(groupSet(), gid);
	function keepFn() {
		const on = [...state.gs].filter(([, v]) => v.size), pins = (AD.pins ?? []).filter((P) => state.pins.has(P.id));
		const fc = state.facet ? FACETS.find((x) => x.id === state.facet) : null;
		const pr = state.project ? projectList().find((x) => x.id === state.project) : null;
		const prSet = pr ? /* @__PURE__ */ new Set([...pr.itemIds ?? [], ...pr.greyIds ?? []]) : null;
		if (!on.length && !pins.length && !fc && !prSet) return null;
		return (t) => on.every(([k, v]) => v.has(orgFor(k).of(t))) && pins.every((P) => P.test(t)) && (!fc || fc.test(t)) && (!prSet || prSet.has(t.id));
	}
	const otherFilters = () => [...state.gs].reduce((n, [k, v]) => n + (k === state.lens ? 0 : v.size), 0);
	const sortBtn = $("#sortbtn"), sortMenu = $("#sortmenu");
	const inkC = (c) => shade(c).replace(/(\d+)%\)$/, (_, l) => `${Math.max(64, +l)}%)`);
	const lensGlow = (id) => {
		const s = lensStops(AD, id);
		return inkC(s[Math.floor(s.length / 2)]);
	};
	const lensInk = (id) => `linear-gradient(90deg,${lensStops(AD, id).map(inkC).join(",")})`;
	function paintLensName(el, L) {
		if (L.id === "path") {
			el.classList.remove("lensink");
			el.innerHTML = [...L.name].map((ch, i) => `<span style="color:${inkC(AD.groups[i % AD.groups.length].night)}">${esc(ch)}</span>`).join("");
			return;
		}
		el.textContent = L.name;
		el.classList.add("lensink");
		el.style.setProperty("--lens", lensInk(L.id));
	}
	function setLens(id, save = true) {
		const L = LENSES.find((x) => x.id === id) ?? LENSES[0];
		state.lens = L.id;
		const changed = save && (org?.id ?? "path") !== L.id;
		org = orgFor(L.id);
		lensFn = org.color ?? null;
		tintCache.clear();
		A.setLens(lensFn);
		renderPlayer();
		paintLensName($("#sortname"), L);
		renderChips();
		$("#rail .filt").scrollLeft = 0;
		if (save) saveHash();
		if (changed) {
			atlasIds = "";
			run({
				fly: false,
				scroll: true
			}).then(() => state.sel ? focusSel(700) : A.fitAll(700));
		}
	}
	const sm = {
		open: false,
		held: false,
		hot: null,
		panel: "root",
		t: 0,
		p0: 0,
		x: 0,
		y: 0,
		down: false
	};
	const ML = {
		lenses: "Organize by",
		filter: "Filter",
		ship: "Projects",
		scope: "Scope & Motion",
		...AD.menuLabels ?? {}
	};
	function lensRowsHTML() {
		return LENSES.map((L) => {
			const s = esc(L.id === "path" ? L.legend ?? AD.levels.slice(0, 2).join(" · ").toLowerCase() : L.legend ?? ""), ink = lensInk(L.id);
			return `<button role="menuitemradio" aria-checked="${L.id === state.lens}" data-lens="${L.id}" class="${L.id === state.lens ? "on" : ""}" style="--fill:${ink};--glow:${lensGlow(L.id)};--lens:${ink}"><i class="fill"></i><i class="bleed lensink" aria-hidden="true">${s}</i><b>${esc(L.name)}</b><small class="lensink">${s}</small></button>`;
		}).join("");
	}
	function cmdSubHTML(panel) {
		if (panel === "filter") {
			const byGrp = /* @__PURE__ */ new Map();
			for (const f of FACETS) {
				const k = f.group ?? "Groups";
				(byGrp.get(k) ?? byGrp.set(k, []).get(k)).push(f);
			}
			let bodyHtml = `<button role="menuitemradio" aria-checked="${!state.facet}" class="sm-item${!state.facet ? " on" : ""}" data-cmd-facet=""><b>All</b><small>${all.length}</small></button>`;
			for (const [g, list] of byGrp) bodyHtml += `<div class="sm-grp">${esc(g)}</div>` + list.map((f) => {
				const cnt = all.reduce((n, t) => n + (f.test(t) ? 1 : 0), 0);
				return `<button role="menuitemradio" aria-checked="${state.facet === f.id}" class="sm-item${state.facet === f.id ? " on" : ""}" data-cmd-facet="${esc(f.id)}" style="--fc:${f.color ?? "var(--acc)"}">${f.color ? `<i></i>` : ""}<b>${esc(f.name)}</b><small>${cnt}</small></button>`;
			}).join("");
			return {
				title: ML.filter,
				clear: state.facet ? "filter" : "",
				body: bodyHtml
			};
		}
		if (panel === "ship") {
			const list = projectList();
			let bodyHtml = `<button role="menuitemradio" aria-checked="${!state.project}" class="sm-item${!state.project ? " on" : ""}" data-cmd-project=""><b>All</b><small>${all.length}</small></button>`;
			bodyHtml += list.map((p) => {
				const cnt = p.itemIds?.length ?? 0;
				return `<button role="menuitemradio" aria-checked="${state.project === p.id}" class="sm-item sm-proj${state.project === p.id ? " on" : ""}" data-cmd-project="${esc(p.id)}" style="--fc:${p.color ?? "var(--acc)"}">${p.color ? `<i></i>` : ""}<span class="sm-pt"><b>${esc(p.name)}</b>${p.repo || p.desc ? `<small>${esc(p.repo ?? p.desc)}</small>` : ""}</span><small>${cnt}</small></button>`;
			}).join("");
			return {
				title: ML.ship,
				clear: state.project ? "ship" : "",
				body: bodyHtml
			};
		}
		if (panel === "scope") {
			const hasAny = state.picksOnly || state.pins.size || state.facet || state.project || state.layout !== DEF_LAYOUT || state.theme !== DEF_THEME || otherFilters() > 0;
			const bodyHtml = `<button role="menuitemcheckbox" aria-checked="${state.picksOnly}" class="sm-item${state.picksOnly ? " on" : ""}" data-cmd-picks="1"><b>${esc(PICKS.label)} only</b><small>${state.picks.size}</small></button>` + (AD.pins ?? []).map((P) => `<button role="menuitemcheckbox" aria-checked="${state.pins.has(P.id)}" class="sm-item${state.pins.has(P.id) ? " on" : ""}" data-cmd-pin="${esc(P.id)}"><b>${esc(P.label)}</b><small>${all.reduce((n, t) => n + (P.test(t) ? 1 : 0), 0)}</small></button>`).join("") + `<div class="sm-grp">Canvas & Feel</div><button role="menuitemcheckbox" aria-checked="${A.motion}" class="sm-item${A.motion ? " on" : ""}" data-cmd-motion="1"><b>Motion & live drift</b><small>${A.motion ? "On" : "Off"}</small></button><button role="menuitemcheckbox" aria-checked="${getSoundFeel()}" class="sm-item${getSoundFeel() ? " on" : ""}" data-cmd-foley="1"><b>Acoustic micro-ticks</b><small>${getSoundFeel() ? "On" : "Off"}</small></button>` + (hasAny ? `<button role="menuitem" class="sm-item sm-reset" data-cmd-reset="1"><b>Reset all filters & view</b><small>default</small></button>` : "");
			return {
				title: ML.scope,
				clear: "",
				body: bodyHtml
			};
		}
		return {
			title: "",
			clear: "",
			body: ""
		};
	}
	function renderCommandMenu() {
		const f = FACETS.find((x) => x.id === state.facet);
		const prList = projectList(), pr = prList.find((x) => x.id === state.project);
		const scopeActive = (state.picksOnly ? 1 : 0) + state.pins.size;
		const scopeSum = [scopeActive ? `${scopeActive} on` : null, A.motion ? "Motion on" : "Motion off"].filter(Boolean).join(" · ");
		const drills = [
			FACETS.length ? `<button role="menuitem" class="sm-drill${f ? " active" : ""}" data-cmd-drill="filter"><b>${esc(ML.filter)}</b><span class="sm-val">${esc(f ? f.name : "All")}<em>›</em></span></button>` : "",
			prList.length ? `<button role="menuitem" class="sm-drill${pr ? " active" : ""}" data-cmd-drill="ship"><b>${esc(ML.ship)}</b><span class="sm-val">${esc(pr ? pr.name : "All")}<em>›</em></span></button>` : "",
			`<button role="menuitem" class="sm-drill${scopeActive ? " active" : ""}" data-cmd-drill="scope"><b>${esc(ML.scope)}</b><span class="sm-val">${esc(scopeSum)}<em>›</em></span></button>`
		].filter(Boolean).join("");
		const segView = LAYOUTS.length > 1 ? `<div class="sm-row"><span class="sm-rl">View</span><div class="sm-seg" role="group" aria-label="Canvas layout">${LAYOUTS.map((m) => `<button type="button" role="menuitemradio" aria-checked="${state.layout === m}" data-cmd-layout="${esc(m)}" class="${state.layout === m ? "on" : ""}">${esc(LAYOUT_WORDS[m] ?? m)}</button>`).join("")}</div></div>` : "";
		const segTheme = AD.themes !== false && AD.themes != null ? `<div class="sm-row"><span class="sm-rl">Theme</span><div class="sm-seg" role="group" aria-label="Color theme"><button type="button" role="menuitemradio" aria-checked="${state.theme === "dark"}" data-cmd-theme="dark" class="${state.theme === "dark" ? "on" : ""}">Dark</button><button type="button" role="menuitemradio" aria-checked="${state.theme === "light"}" data-cmd-theme="light" class="${state.theme === "light" ? "on" : ""}">Paper</button></div></div>` : "";
		const sub = sm.panel !== "root" ? cmdSubHTML(sm.panel) : {
			title: "",
			clear: "",
			body: ""
		};
		const existingSub = sortMenu.classList.contains("cmd") ? sortMenu.querySelector(".sm-sub") : null;
		const existingRoot = sortMenu.classList.contains("cmd") ? sortMenu.querySelector(".sm-root") : null;
		if (existingSub && existingRoot && sm.panel !== "root") {
			existingRoot.setAttribute("aria-hidden", "true");
			existingRoot.inert = true;
			existingSub.setAttribute("aria-hidden", "false");
			existingSub.inert = false;
			existingSub.innerHTML = `<div class="sm-sub-body">${sub.body}</div>
        <div class="sm-backbar">
          <button type="button" class="sm-back" data-cmd-back="1">‹ Back · ${esc(sub.title)}</button>
          ${sub.clear ? `<button type="button" class="sm-clr" data-cmd-clear="${esc(sub.clear)}">Clear</button>` : ""}
        </div>`;
			sortMenu.offsetWidth;
			sortMenu.classList.add("in-sub");
			return;
		}
		if (existingSub && existingRoot && sm.panel === "root" && sortMenu.classList.contains("in-sub")) {
			existingSub.setAttribute("aria-hidden", "true");
			existingSub.inert = true;
			existingRoot.setAttribute("aria-hidden", "false");
			existingRoot.inert = false;
			sortMenu.classList.remove("in-sub");
			existingRoot.innerHTML = `<div class="sm-drills">${drills}</div>
        ${segView || segTheme ? `<div class="sm-inline">${segView}${segTheme}</div>` : ""}
        <div class="sm-sec">${esc(ML.lenses)}</div>
        <div class="sm-lenses">${lensRowsHTML()}</div>`;
			const onB = existingRoot.querySelector(".sm-lenses button.on");
			if (onB) bloom(onB, true);
			return;
		}
		sortMenu.classList.add("cmd");
		sortMenu.classList.toggle("in-sub", sm.panel !== "root");
		sortMenu.innerHTML = `<div class="sm-track">
      <div class="sm-pane sm-root"${sm.panel !== "root" ? " aria-hidden=\"true\" inert" : ""}>
        <div class="sm-drills">${drills}</div>
        ${segView || segTheme ? `<div class="sm-inline">${segView}${segTheme}</div>` : ""}
        <div class="sm-sec">${esc(ML.lenses)}</div>
        <div class="sm-lenses">${lensRowsHTML()}</div>
      </div>
      <div class="sm-pane sm-sub"${sm.panel === "root" ? " aria-hidden=\"true\" inert" : " aria-hidden=\"false\""}>
        <div class="sm-sub-body">${sub.body}</div>
        <div class="sm-backbar">
          <button type="button" class="sm-back" data-cmd-back="1">‹ Back · ${esc(sub.title)}</button>
          ${sub.clear ? `<button type="button" class="sm-clr" data-cmd-clear="${esc(sub.clear)}">Clear</button>` : ""}
        </div>
      </div>
    </div>`;
		const onB = sortMenu.querySelector(".sm-lenses button.on");
		if (onB) bloom(onB, true);
	}
	function setMenuPanel(panel) {
		const kbd = sortMenu.matches(":focus-within");
		sm.panel = panel;
		if (sm.open && !sm.held && CMD_MENU) {
			renderCommandMenu();
			if (kbd) sortMenu.querySelector(panel === "root" ? ".sm-root button" : ".sm-sub button")?.focus?.({ preventScroll: true });
		}
	}
	function openSort(held) {
		const kbd = sortBtn.matches(":focus-visible");
		sm.open = true;
		sm.held = held;
		sm.hot = null;
		sm.panel = "root";
		if (CMD_MENU && !held) renderCommandMenu();
		else {
			sortMenu.classList.remove("cmd", "in-sub");
			sortMenu.innerHTML = lensRowsHTML();
		}
		sortMenu.hidden = false;
		sortMenu.classList.remove("picking");
		const onB = sortMenu.querySelector("button[data-lens].on");
		if (onB) bloom(onB, true);
		sortMenu.offsetWidth;
		sortMenu.classList.add("on");
		sortBtn.classList.add("open");
		sortBtn.setAttribute("aria-expanded", "true");
		if (!held && kbd) sortMenu.querySelector(".sm-root button, [data-lens]")?.focus?.({ preventScroll: true });
		haptic(held ? "press" : "select");
	}
	function bloom(b, still = false) {
		const f = b.querySelector(".fill"), s = b.querySelector("small"), bl = b.querySelector(".bleed"), W = b.offsetWidth, H = b.offsetHeight;
		if (!f || !s) return;
		const sx = s.offsetLeft - 2, sy = s.offsetTop - 1, sw = s.offsetWidth + 4, shh = s.offsetHeight + 2;
		if (bl) Object.assign(bl.style, {
			left: `${s.offsetLeft}px`,
			top: `${s.offsetTop}px`
		});
		clearTimeout(b._ink);
		b.classList.remove("lit", "inked", "bleeding");
		b.classList.toggle("still", still);
		f.style.transform = still ? "" : `translate(${sx}px, ${sy}px) scale(${(sw / W).toFixed(4)}, ${(shh / H).toFixed(4)})`;
		f.offsetWidth;
		f.style.transform = "";
		b.classList.add("lit");
		if (still) b.classList.add("inked");
		else {
			b.classList.add("bleeding");
			b._ink = setTimeout(() => b.classList.contains("lit") && b.classList.add("inked"), 150);
		}
	}
	function lightRow(b) {
		if (b === sm.hot) return;
		sm.hot?.classList.remove("hot", "lit", "inked");
		sm.hot = b;
		sortMenu.classList.toggle("picking", !!b && !b.classList.contains("on"));
		if (b) {
			b.classList.add("hot");
			if (!b.classList.contains("on")) bloom(b);
			haptic("detent");
		}
	}
	const pickLens = (b, then) => setTimeout(() => {
		closeSort();
		then();
	}, 260);
	function closeSort(restoreFocus = false) {
		const inside = sortMenu.contains(document.activeElement);
		sm.open = false;
		sm.hot = null;
		sm.panel = "root";
		sortMenu.classList.remove("on", "in-sub");
		sortBtn.classList.remove("open");
		sortBtn.setAttribute("aria-expanded", "false");
		if (restoreFocus || inside) sortBtn.focus?.({ preventScroll: true });
		setTimeout(() => {
			if (!sm.open) sortMenu.hidden = true;
		}, 180);
	}
	const hotAt = (x, y) => lightRow(document.elementFromPoint(x, y)?.closest?.("#sortmenu [data-lens]") ?? null);
	const AWAY = 24, outBy = (r, x, y) => Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
	const away = (x, y) => Math.min(outBy(sortMenu.getBoundingClientRect(), x, y), outBy(sortBtn.getBoundingClientRect(), x, y)) > AWAY;
	sortBtn.addEventListener("pointerdown", (e) => {
		if (e.button > 0) return;
		sm.down = true;
		sm.x = e.clientX;
		sm.y = e.clientY;
		sm.p0 = e.pressure;
		sm.fired = false;
		try {
			sortBtn.setPointerCapture(e.pointerId);
		} catch {}
		sortBtn.classList.add("arming");
		sm.a = setTimeout(() => sm.down && pressRing.arm(sm.x, sm.y), 110);
		sm.t = setTimeout(() => {
			sm.fired = true;
			pressRing.fire();
			if (sm.open) closeSort();
			openSort(true);
		}, 420);
	});
	sortBtn.addEventListener("pointermove", (e) => {
		if (!sm.down) return;
		if (!sm.fired && e.pointerType !== "mouse" && sm.p0 > 0 && e.pressure - sm.p0 > .22) {
			clearTimeout(sm.t);
			sm.fired = true;
			openSort(true);
		}
		if (sm.fired && sm.open && away(e.clientX, e.clientY)) {
			sm.down = false;
			pressRing.hide();
			sortBtn.classList.remove("arming");
			return closeSort();
		}
		if (sm.fired) hotAt(e.clientX, e.clientY);
		else if (Math.hypot(e.clientX - sm.x, e.clientY - sm.y) > 8) {
			clearTimeout(sm.t);
			clearTimeout(sm.a);
			pressRing.hide();
			sortBtn.classList.remove("arming");
		}
	});
	const sortUp = (e) => {
		if (!sm.down) return;
		sm.down = false;
		clearTimeout(sm.t);
		clearTimeout(sm.a);
		pressRing.hide();
		sortBtn.classList.remove("arming");
		if (sm.fired) {
			const b = sm.hot;
			if (b) pickLens(b, () => {
				if (b.dataset.lens !== state.lens) {
					haptic("keep");
					setLens(b.dataset.lens);
				}
			});
			else sm.held = false;
			return;
		}
		if (e.type === "pointercancel" || Math.hypot(e.clientX - sm.x, e.clientY - sm.y) > 8) return;
		sm.open ? closeSort() : openSort(false);
	};
	sortBtn.addEventListener("pointerup", sortUp);
	sortBtn.addEventListener("pointercancel", sortUp);
	sortBtn.addEventListener("contextmenu", (e) => e.preventDefault());
	sortMenu.addEventListener("pointerdown", (e) => {
		const b = e.target.closest("[data-lens]");
		if (b) lightRow(b);
	});
	{
		let sx0 = null, sy0 = 0;
		sortMenu.addEventListener("touchstart", (e) => {
			if (sm.panel !== "root") {
				sx0 = e.touches[0].clientX;
				sy0 = e.touches[0].clientY;
			} else sx0 = null;
		}, { passive: true });
		sortMenu.addEventListener("touchend", (e) => {
			if (sx0 === null) return;
			const dx = e.changedTouches[0].clientX - sx0, dy = e.changedTouches[0].clientY - sy0;
			sx0 = null;
			if (dx > 44 && dx > 1.5 * Math.abs(dy)) {
				haptic("drillOut");
				setMenuPanel("root");
			}
		}, { passive: true });
	}
	sortMenu.addEventListener("click", (e) => {
		const drill = e.target.closest("[data-cmd-drill]");
		if (drill) {
			haptic("drillIn");
			setMenuPanel(drill.dataset.cmdDrill);
			return;
		}
		if (e.target.closest("[data-cmd-back]")) {
			haptic("drillOut");
			setMenuPanel("root");
			return;
		}
		const clr = e.target.closest("[data-cmd-clear]");
		if (clr) {
			haptic("release");
			if (clr.dataset.cmdClear === "filter") setFacet(null);
			if (clr.dataset.cmdClear === "ship") setProject(null);
			return;
		}
		const lay = e.target.closest("[data-cmd-layout]");
		if (lay) {
			setLayout(lay.dataset.cmdLayout);
			return;
		}
		const thm = e.target.closest("[data-cmd-theme]");
		if (thm) {
			haptic("detent");
			setTheme(thm.dataset.cmdTheme);
			return;
		}
		const fc = e.target.closest("[data-cmd-facet]");
		if (fc) {
			haptic("keep");
			setFacet(fc.dataset.cmdFacet || null);
			closeSort();
			return;
		}
		const pr = e.target.closest("[data-cmd-project]");
		if (pr) {
			haptic("keep");
			setProject(pr.dataset.cmdProject || null);
			closeSort();
			return;
		}
		if (e.target.closest("[data-cmd-picks]")) {
			buzz();
			state.picksOnly = !state.picksOnly;
			toList();
			like$1 = null;
			run({ fly: true });
			renderCommandMenu();
			return;
		}
		const pin = e.target.closest("[data-cmd-pin]");
		if (pin) {
			buzz();
			toggle(state.pins, pin.dataset.cmdPin);
			toList();
			like$1 = null;
			run({ fly: true });
			renderCommandMenu();
			return;
		}
		if (e.target.closest("[data-cmd-motion]")) {
			$("#motion")?.click();
			renderCommandMenu();
			return;
		}
		if (e.target.closest("[data-cmd-foley]")) {
			const v = !getSoundFeel();
			setSoundFeel(v);
			store.set("soundFeel", v);
			haptic(v ? "drillIn" : "drillOut");
			renderCommandMenu();
			toast(v ? "Acoustic micro-ticks on" : "Acoustic micro-ticks off");
			return;
		}
		if (e.target.closest("[data-cmd-reset]")) {
			buzz();
			state.facet = null;
			state.project = null;
			state.picksOnly = false;
			state.pins.clear();
			for (const [, v] of state.gs) v.clear();
			if (state.layout !== DEF_LAYOUT) setLayout(DEF_LAYOUT, false);
			if (state.theme !== DEF_THEME) setTheme(DEF_THEME);
			like$1 = null;
			run({ fly: true });
			closeSort();
			toast("Reset to default view");
			return;
		}
		const b = e.target.closest("[data-lens]");
		if (!b) return;
		if (b !== sm.hot) lightRow(b);
		pickLens(b, () => {
			if (b.dataset.lens !== state.lens) {
				haptic("keep");
				setLens(b.dataset.lens);
			}
		});
	});
	document.addEventListener("pointerdown", (e) => {
		if (sm.open && !e.target.closest("#sortmenu, #sortbtn")) closeSort();
	}, {
		capture: true,
		signal: appAC.signal
	});
	function renderChips() {
		restPulse();
		const O = orgFor(state.lens), on = groupSet(state.lens), n = {};
		for (const t of all) {
			const k = O.of(t);
			n[k] = (n[k] ?? 0) + 1;
		}
		const other = otherFilters();
		chips.innerHTML = O.groups.filter((G) => n[G.id]).map((G) => `<button class="chip feel ${on.has(G.id) ? "on" : ""}" data-g="${esc(G.id)}" style="--c:${G.night}"><i></i>${esc(G.name)}<small>${n[G.id]}</small></button>`).join("") + (other ? `<button class="chip x" data-other="1" title="Filters set under other sorts">+${other}<span>×</span></button>` : "");
		const prList = projectList();
		if (CMD_MENU) {
			const active = [];
			if (state.facet) {
				const f = FACETS.find((x) => x.id === state.facet);
				if (f) active.push({
					k: "facet",
					label: f.name
				});
			}
			if (state.project) {
				const p = prList.find((x) => x.id === state.project);
				if (p) active.push({
					k: "project",
					label: p.name
				});
			}
			if (state.picksOnly) active.push({
				k: "picks",
				label: `${PICKS.label} ${state.picks.size}`
			});
			for (const P of AD.pins ?? []) if (state.pins.has(P.id)) active.push({
				k: `pin:${P.id}`,
				label: P.label
			});
			if (state.layout !== DEF_LAYOUT) active.push({
				k: "layout",
				label: LAYOUT_WORDS[state.layout] ?? state.layout
			});
			if (state.theme !== DEF_THEME) active.push({
				k: "theme",
				label: state.theme === "light" ? "Paper" : "Dark"
			});
			const dot = $("#sortdot");
			if (dot) dot.hidden = active.length === 0;
			const shown = active.slice(0, 2), hidden = active.slice(2);
			const ephemHTML = shown.map((a) => `<button class="chip x ephem" data-ephem="${esc(a.k)}" title="Clear ${esc(a.label)}">${esc(a.label)}<span>×</span></button>`).join("") + (hidden.length > 0 ? `<button class="chip x ephem" data-ephem="overflow" data-ephem-keys="${esc(hidden.map((a) => a.k).join(","))}" title="Clear ${esc(hidden.map((a) => a.label).join(", "))}">+${hidden.length}<span>×</span></button>` : "");
			const dxHTML = AD.dissect && state.dissect.size ? `<button class="chip dxchip on" data-go-dissect="1" title="Open Dissect comparison">Dissect<small>${state.dissect.size}</small></button>` : "";
			$("#pins").innerHTML = dxHTML + ephemHTML;
			return;
		}
		$("#pins").innerHTML = `<button class="chip ${state.picksOnly ? "on" : ""}" data-picks="1" aria-label="${esc(PICKS.title)}" title="${esc(PICKS.title)}">${esc(PICKS.label)}<small>${state.picks.size}</small></button>` + (AD.dissect && state.dissect.size ? `<button class="chip dxchip on" data-go-dissect="1" title="Open Dissect comparison">Dissect<small>${state.dissect.size}</small></button>` : "") + (prList.length ? `<select class="chip projsel${state.project ? " on" : ""}" data-projpick aria-label="Filter by project lens"><option value="">Project: all</option>${prList.map((p) => `<option value="${esc(p.id)}"${state.project === p.id ? " selected" : ""}>${esc(p.name)}</option>`).join("")}</select>` : "") + (AD.pins ?? []).map((P) => `<button class="chip ${state.pins.has(P.id) ? "on" : ""}" data-pin="${esc(P.id)}" title="${esc(P.title ?? P.label)}">${esc(P.label)}</button>`).join("");
	}
	const onChip = (e) => {
		if (e.target.closest("[data-projpick]")) return;
		const b = e.target.closest(".chip");
		if (!b) return;
		buzz();
		if (b.dataset.goDissect) {
			setView("dissect");
			if (!wide() && sh.target === "peek") sheetTo("half");
			return;
		}
		if (b.dataset.ephem) {
			const k = b.dataset.ephem;
			if (k === "layout") {
				setLayout(DEF_LAYOUT);
				return;
			}
			if (k === "theme") {
				setTheme(DEF_THEME);
				return;
			}
			if (k === "facet") {
				setFacet(null);
				return;
			}
			if (k === "project") {
				setProject(null);
				return;
			}
			if (k === "picks") {
				state.picksOnly = false;
				run({ fly: true });
				return;
			}
			if (k.startsWith("pin:")) {
				state.pins.delete(k.slice(4));
				run({ fly: true });
				return;
			}
			if (k === "overflow") {
				const keys = (b.dataset.ephemKeys ?? "").split(",").filter(Boolean);
				let needRun = false;
				for (const ok of keys) if (ok === "facet") {
					state.facet = null;
					syncFacetBtn();
					needRun = true;
				} else if (ok === "project") {
					state.project = null;
					needRun = true;
				} else if (ok === "picks") {
					state.picksOnly = false;
					needRun = true;
				} else if (ok.startsWith("pin:")) {
					state.pins.delete(ok.slice(4));
					needRun = true;
				} else if (ok === "layout" && state.layout !== DEF_LAYOUT) setLayout(DEF_LAYOUT, false);
				else if (ok === "theme" && state.theme !== DEF_THEME) setTheme(DEF_THEME);
				if (needRun) {
					like$1 = null;
					run({ fly: true });
				} else renderChips();
				return;
			}
		}
		toList();
		if (b.dataset.g) toggleGroup(b.dataset.g);
		if (b.dataset.other) {
			for (const [k, v] of state.gs) if (k !== state.lens) v.clear();
		}
		if (b.dataset.pin) toggle(state.pins, b.dataset.pin);
		if (b.dataset.picks) state.picksOnly = !state.picksOnly;
		like$1 = null;
		run({ fly: true });
	};
	chips.addEventListener("click", onChip);
	$("#pins").addEventListener("click", onChip);
	$("#pins").addEventListener("change", (e) => {
		const s = e.target.closest("[data-projpick]");
		if (s) setProject(s.value || null);
	});
	pressable(chips, ".chip.feel", {
		color: (el) => el.style.getPropertyValue("--c"),
		fireHaptic: "wave",
		onFire: (el) => A.setGlow(el.dataset.g),
		onEnd: () => A.setGlow(null)
	});
	const expand = expander(AD.expansions ?? []);
	let seq = 0, debounce = 0;
	async function run({ fly = false, scroll = true } = {}) {
		const my = ++seq;
		state.q = q.value.trim();
		$(".search").classList.toggle("has", !!state.q || !!like$1);
		qv = null;
		if (state.q && modelReady()) qv = (await embed([expand(state.q.toLowerCase())]))?.[0] ?? null;
		if (my !== seq) return;
		const facets = {
			picks: state.picksOnly ? state.picks : null,
			keep: keepFn()
		};
		why = /* @__PURE__ */ new Map();
		if (like$1) {
			const near = nbr(like$1, search(all, facets).hits.map((h) => h.t), 80);
			near.forEach((n) => why.set(n.t.id, n.why));
			result = {
				hits: [{
					t: like$1,
					score: 9
				}, ...near.map((n) => ({
					t: n.t,
					score: n.score
				}))],
				ranked: true
			};
		} else result = search(all, {
			q: state.q,
			qv,
			expand,
			...facets
		});
		const pool = like$1 || result.ranked ? search(all, facets).hits.map((h) => h.t) : result.hits.map((h) => h.t), ids = pool.length + ":" + (pool[0]?.id ?? "") + (pool[pool.length - 1]?.id ?? "") + org.id;
		if (ids !== atlasIds) {
			atlasIds = ids;
			A.setTracks(pool, org);
		}
		$("#count").textContent = pool.length === all.length ? all.length.toLocaleString() : `${pool.length.toLocaleString()} / ${all.length.toLocaleString()}`;
		state.mapFeel = null;
		lit = 0;
		A.setLit(result.ranked ? result.hits.map((h) => h.t.id) : null);
		A.setFeatured(result.ranked ? result.hits.slice(0, 8).map((h) => h.t.id) : []);
		syncCrossLinks();
		renderChips();
		renderViews();
		renderBody(scroll);
		renderMetro();
		saveHash();
		if (fly) {
			if (result.ranked) A.flyToIds(result.hits.slice(0, 40).map((h) => h.t.id));
			else if (keepFn() || state.picksOnly) A.flyToIds(result.hits.slice(0, 400).map((h) => h.t.id));
			else A.fitAll(650);
		}
	}
	q.addEventListener("input", () => {
		like$1 = null;
		toList();
		clearTimeout(debounce);
		debounce = setTimeout(() => run({ fly: true }), 180);
	});
	q.addEventListener("focus", () => {
		warmModel();
		if (!wide()) sheetTo("full");
	});
	q.addEventListener("blur", () => setSnap(snapFor(sh.target)));
	q.addEventListener("keydown", (e) => {
		if (e.key === "Enter") {
			q.blur();
			run({ fly: true });
		}
		if (e.key === "Escape") {
			q.value = "";
			like$1 = null;
			run({ fly: true });
			q.blur();
		}
	});
	$("#clear").onclick = () => {
		q.value = "";
		like$1 = null;
		run({ fly: true });
	};
	const ai = $("#ai");
	let hasVectors = false;
	function warmModel() {
		if (modelReady() || !hasVectors) {
			if (!hasVectors) {
				ai.dataset.state = "off";
				ai.title = "No embeddings in this build; matching words only";
			}
			return;
		}
		loadModel((s) => {
			ai.dataset.state = s;
			ai.title = {
				loading: "Loading semantic search…",
				ready: "Semantic search on",
				off: "Semantic search unavailable; matching words only"
			}[s];
			if (s === "ready") {
				embedMissing().then(() => {
					if (state.q) run({
						fly: true,
						scroll: false
					});
				});
				toast("Semantic search ready");
			}
		}).catch(() => {});
	}
	let embedding = null;
	function embedMissing() {
		if (AD.embedMissing === false || !modelReady()) return Promise.resolve(0);
		return embedding ??= (async () => {
			const todo = all.filter((t) => !t.v && t.src !== "mine");
			let n = 0;
			for (let i = 0; i < todo.length; i += 16) {
				const part = todo.slice(i, i + 16), vs = await embed(part.map((t) => String(t.text ?? [
					t.name,
					t.hay?.author,
					t.hay?.meta,
					t.hay?.desc
				].filter(Boolean).join(". ")).slice(0, 1800)));
				if (!vs) break;
				vs.forEach((v, k) => {
					part[k].v = v;
				});
				n += part.length;
				await new Promise((r) => setTimeout(r, 0));
			}
			if (n) ai.title = `Semantic search on (${n} ${noun(n)} embedded in this browser)`;
			return n;
		})().finally(() => {
			embedding = null;
		});
	}
	const scorers = AD.scorers ?? [];
	const nbr = (t, pool, k = 8) => scorers.length ? neighbours(t, pool.filter((u) => u !== t), scorers, {
		k,
		fallback: AD.similarFallback ?? "close overall"
	}) : [];
	const ICON = {
		play: `<svg viewBox="0 0 20 20"><path d="M6 4.5v11l9-5.5z" fill="currentColor"/></svg>`,
		pause: `<svg viewBox="0 0 20 20"><rect x="5" y="4.5" width="3.4" height="11" rx="1" fill="currentColor"/><rect x="11.6" y="4.5" width="3.4" height="11" rx="1" fill="currentColor"/></svg>`,
		heart: `<svg viewBox="0 0 20 20"><path d="M10 16.5s-6-3.7-6-8.2A3.3 3.3 0 0 1 10 6a3.3 3.3 0 0 1 6 2.3c0 4.5-6 8.2-6 8.2z" fill="currentColor"/></svg>`
	};
	let rowN = 0, animateRows = true;
	const rowSub = (t) => AD.rowSub?.(t) ?? t.sub ?? "";
	const rowHTML = (t, i, reason) => {
		const playing = state.sel === t.id && !audio.paused, n = rowN++, r = reason ?? why.get(t.id), dx = state.dissect.has(t.id);
		const thumb = AD.thumbHTML ? AD.thumbHTML(t) : null;
		if (state.view === "library" && state.libMode === "grid" && thumb && !like$1) return `<button class="gcard ${state.sel === t.id ? "sel" : ""} ${dx ? "dx" : ""}" data-id="${esc(t.id)}" style="--c:${tone(t)}">
        <span class="gthumb">${thumb}</span>
        <span class="gmeta"><b>${esc(t.name)}</b><small>${esc(t.path[2]?.[1] ?? rowSub(t))}</small></span>
        ${AD.dissect ? `<span class="gdx ${dx ? "on" : ""}" data-dx="${esc(t.id)}" role="button" aria-label="Toggle dissect">${dx ? "✓" : "+"}</span>` : ""}
      </button>`;
		return `<button class="trk ${state.sel === t.id ? "sel" : ""} ${playing ? "playing" : ""} ${dx ? "dx" : ""} ${n < 14 && animateRows ? "" : "q"}" data-id="${esc(t.id)}" style="--c:${tone(t)};--i:${n};--beat:0.6s">
    <span class="pl${thumb ? " hasimg" : ""}">${thumb ? thumb : !MEDIA ? `<i class="pd"></i>` : playing ? `<span class="eq"><i></i><i></i><i></i></span>` : ICON.play}</span>
    <span class="tt"><b>${esc(t.name)}</b><small>${esc(rowSub(t))}</small>${r ? `<em class="why">${esc(r)}</em>` : ""}</span>
    <span class="du">${t.media?.dur ? mmss(t.media.dur) : ""}${room.streams[t.id] ? `<small title="plays">▶ ${compact(room.streams[t.id])}</small>` : ""}</span><span class="hv ${state.picks.has(t.id) ? "on" : ""}" data-heart="${esc(t.id)}" role="button" aria-label="Like">${ICON.heart}${room.likes[t.id] ? `<small>${compact(room.likes[t.id])}</small>` : ""}</span></button>`;
	};
	function dissectHTML() {
		if (!AD.dissect) return "";
		const items = [...state.dissect].map((id) => byId.get(id)).filter(Boolean);
		return AD.dissect.render(items, {
			esc,
			tone,
			byId,
			all,
			graph: A.graph,
			sel: state.sel && byId.get(state.sel),
			copy,
			toast
		});
	}
	function renderBody(scroll = true) {
		animateRows = scroll;
		rowN = 0;
		const hits = result.hits, sel = state.sel && byId.get(state.sel);
		if (state.view === "track" && sel) return paint(AD.briefing ? briefPageHTML(sel) : cardHTML(sel), scroll);
		if (state.view === "dissect") return paint(dissectHTML(), scroll);
		if (state.view === "portfolio") return paint(portfolioHTML(), scroll);
		if (state.view === "ask") return paint(globalAskHTML(), scroll);
		if (state.view === "similar" && sel) return paint(similarHTML(), scroll);
		if (state.view === "community") return paint(communityHTML(), scroll);
		if (state.view === "library" && (state.browse !== "groups" || state.open)) return paint(browseHTML(), scroll);
		let html = browseBar();
		const pr = state.project && projectList().find((p) => p.id === state.project);
		if (pr?.summaryHTML) html += pr.summaryHTML({
			esc,
			tone,
			byId
		});
		const sn = scope && !like$1 && !state.q && A.graph.byId.get(scope);
		if (sn) return paint(html + scopeHTML(sn, hits), scroll);
		const label = pr ? pr.name : like$1 ? `Like “${esc(like$1.name)}”` : state.q ? `“${esc(state.q)}”` : state.facet ? esc(FACETS.find((f) => f.id === state.facet)?.name ?? "Filtered") : keepFn() || state.picksOnly ? "Filtered" : `Every ${NOUN[0]}`;
		html += `<div class="sum"><b>${label}</b><span>${hits.length.toLocaleString()} ${noun(hits.length)}${result.ranked ? like$1 ? " · similar" : qv ? " · semantic" : " · words" : ""}</span></div>`;
		if (!state.q && !like$1) html += mineHTML();
		const best = state.q && result.ranked && !like$1 ? hits.slice(0, 6) : [];
		bestIds = new Set(best.map((h) => h.t.id));
		if (best.length > 1 && hits.length > best.length) html += `<section class="grp"><h3><i></i>Best matches</h3>${best.map((h, i) => rowHTML(h.t, i)).join("")}</section>`;
		else bestIds.clear();
		const groups = /* @__PURE__ */ new Map();
		hits.forEach((h, i) => {
			if (bestIds.has(h.t.id)) return;
			const f = grpOf(h.t);
			if (!groups.has(f)) groups.set(f, {
				f,
				best: i,
				rows: []
			});
			groups.get(f).rows.push(h.t);
		});
		const order = [...groups.values()].sort((a, b) => result.ranked ? a.best - b.best : grp(a.f).i - grp(b.f).i);
		const LIM = result.ranked ? 40 : state.libMode === "grid" ? 48 : 30;
		const wrapGrid = (inner) => state.libMode === "grid" && AD.thumbHTML ? `<div class="libgrid">${inner}</div>` : inner;
		if (like$1) html += `<section class="grp" style="--c:${tone(like$1)}"><h3><i></i>${esc(V.similar)}<small>${esc(AD.similarLegend ?? "")}</small></h3>${hits.slice(0, 80).map((h, i) => rowHTML(h.t, i)).join("")}</section>`;
		else for (const g of order) {
			const F = grp(g.f), more = g.rows.length - LIM;
			const subs = /* @__PURE__ */ new Map();
			for (const t of g.rows) {
				const [id, name, tint] = sub(t), e = subs.get(id) ?? {
					name,
					tint,
					n: 0,
					node: `a:${g.f}:${id}`
				};
				e.n++;
				subs.set(id, e);
			}
			const styles = [...subs.values()].sort((a, b) => b.n - a.n).slice(0, 4).map((e) => `<span data-scope="${esc(e.node)}" style="--t:${tinted(g.f, e.tint)}"><i></i>${esc(e.name)}</span>`).join("");
			html += `<section class="grp" data-g="${esc(g.f)}" style="--c:${F.night}"><h3 data-focus="f:${esc(g.f)}"><i></i>${esc(F.name)}<small>${g.rows.length}${AD.groupNote ? ` · ${esc(AD.groupNote(g.rows))}` : ""}</small><em class="subs">${styles}</em></h3>
      ${wrapGrid(g.rows.slice(0, g.open ? 400 : LIM).map((t, i) => rowHTML(t, i)).join(""))}${more > 0 ? `<button class="more" data-more="${esc(g.f)}">Show ${more} more</button>` : ""}</section>`;
		}
		if (!hits.length) html += `<div class="empty">Nothing matches. Try fewer filters${state.q ? " or other words" : ""}.</div>`;
		if (state.q || like$1) html += mineHTML();
		html += `<footer class="src">${sourcesLine()}</footer>`;
		paint(html, scroll);
	}
	const GLIDE = [".card", ".mt .mb > i:not(.tg)"];
	const painted = /* @__PURE__ */ new Set();
	function paint(html, scroll) {
		const key = state.view + "|" + (state.sel ?? ""), seen = painted.has(key);
		painted.add(key);
		const same = !scroll && body.dataset.v === state.view, was = same && GLIDE.map((s) => [...body.querySelectorAll(s)].map((el) => el.style.cssText));
		body.innerHTML = html;
		body.dataset.v = state.view;
		body.classList.toggle("calm", same || seen);
		if (was) GLIDE.forEach((s, g) => {
			const els = [...body.querySelectorAll(s)];
			if (els.length !== was[g].length) return;
			const now = els.map((el) => el.style.cssText);
			els.forEach((el, i) => {
				el.style.cssText = was[g][i];
			});
			body.offsetWidth;
			els.forEach((el, i) => {
				el.style.cssText = now[i];
			});
		});
		for (const el of body.querySelectorAll("[data-lane]")) el.hidden = state.lanesOff.has(el.dataset.lane);
		restPulse();
		if (scroll) body.scrollTop = 0;
		fitSubs();
	}
	function fitSubs() {
		for (const em of body.querySelectorAll(".grp h3 em.subs")) {
			const ss = [...em.children];
			ss.forEach((s) => {
				s.hidden = false;
			});
			const fits = () => ss[0].getBoundingClientRect().left >= em.getBoundingClientRect().left - .5;
			for (let i = ss.length - 1; i > 0 && !fits(); i--) ss[i].hidden = true;
		}
	}
	const browseBar = () => `<nav class="bmodes" role="tablist" aria-label="Browse by">${MODES.map(([id, name]) => `<button role="tab" data-browse="${id}" class="${state.browse === id && !state.open ? "on" : ""}" aria-selected="${state.browse === id}">${esc(name)}</button>`).join("")}${AD.thumbHTML ? `<span class="lm-sw"><button type="button" data-libmode="list" class="${state.libMode === "list" ? "on" : ""}" aria-label="List view" title="List">≡</button><button type="button" data-libmode="grid" class="${state.libMode === "grid" ? "on" : ""}" aria-label="Grid mosaic view" title="Grid">⊞</button></span>` : ""}</nav>`;
	const keptItems = () => result.hits.map((h) => h.t);
	const initials = (s) => String(s).replace(/^the\s+/i, "").split(/\s+/).slice(0, 2).map((w) => w[0] ?? "").join("").toUpperCase();
	const pageBtns = (n) => !MEDIA ? `<small>${n}</small>` : `<span class="bplay"><button data-bplay="play">${ICON.play}Play</button><button data-bplay="shuffle"><svg viewBox="0 0 20 20"><path d="M3 6h3l7 8h4M3 14h3l2-2.3M11 8.3 13 6h4M15 4l2 2-2 2M15 12l2 2-2 2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>Shuffle</button></span><small>${n}</small>`;
	const BMODES = AD.browse ?? [];
	function browseHTML() {
		const kept = keptItems(), d = detail(state.open, kept, BMODES);
		if (state.open && d) {
			const c = tone(d.items[0]);
			return `<div class="bhead" style="--c:${c}"><button class="bback" data-back aria-label="Back">‹ ${esc(MODES.find(([id]) => id === state.browse)?.[1] ?? V.library)}</button>
        <div class="avatar" style="--c:${c}">${esc(initials(d.name))}</div><h2>${esc(d.name)}</h2><p>${d.items.length} ${noun(d.items.length)}</p>
        <div class="bacts">${pageBtns("")}</div></div><div data-blist><section class="grp" style="--c:${c}">${d.items.map((t, i) => rowHTML(t, i)).join("")}</section></div>`;
		}
		let html = browseBar();
		const M = BMODES.find((x) => x.id === state.browse);
		if (M) {
			const G = groupsBy(kept, M);
			html += `<div class="sum"><b>${esc(M.name)}</b><span>${G.length.toLocaleString()}</span></div><div class="blist">${G.map((a) => `<button class="bi" data-open="${esc(M.id)}:${esc(a.key)}" style="--c:${tone(a.items[0])}"><span class="avatar">${esc(initials(a.name))}</span><span class="tt"><b>${esc(a.name)}</b><small>${a.items.length} ${noun(a.items.length)}</small></span><i class="chev">›</i></button>`).join("")}</div>`;
		}
		if (state.browse === "recent") {
			const R = state.recent.map((id) => byId.get(id)).filter(Boolean);
			html += `<div class="sum"><b>Recently opened</b><span>${R.length}</span></div>`;
			html += R.length ? `<div class="bacts">${pageBtns("")}</div><div data-blist><section class="grp">${R.map((t, i) => rowHTML(t, i)).join("")}</section></div>` : `<div class="empty">${esc(NOUN[1][0].toUpperCase() + NOUN[1].slice(1))} you open land here, newest first, on this device.</div>`;
		}
		return html;
	}
	const pageIds = () => (state.open ? detail(state.open, keptItems(), BMODES)?.items.map((t) => t.id) : state.browse === "recent" ? state.recent.filter((id) => byId.has(id)) : null) ?? [];
	const pageName = () => state.open ? detail(state.open, keptItems(), BMODES)?.name : "Recently opened";
	function playPage(id, shuffle = false) {
		let ids = pageIds();
		if (!ids.length) return;
		if (shuffle) ids = shuffled(ids);
		state.plist = {
			id: "page:" + (state.open ?? state.browse),
			name: pageName(),
			ids
		};
		state.radio = null;
		state.queue = "playlist";
		if (shuffle) toast(`Shuffling “${state.plist.name}”`);
		select(id ?? ids[0], {
			play: true,
			fly: true,
			keepScroll: true
		});
	}
	function openPage(open) {
		state.view = lastView = "library";
		state.open = open;
		const m = open.split(":")[0];
		if (state.browse === "groups" && BMODES.some((M) => M.id === m)) state.browse = m;
		renderViews();
		renderBody(true);
		saveHash();
		if (!wide() && sh.target === "peek") sheetTo("half");
	}
	function similarHTML() {
		const seed = byId.get(simSeed), cur = byId.get(state.sel);
		if (!seed || !sim.length) return `<div class="sum"><b>Like “${esc(cur.name)}”</b></div><div class="empty">Nothing to compare yet.</div>`;
		return `<div class="sum"><b>Like “${esc(seed.name)}”</b><span>${sim.length}</span></div>
      ${simSeed !== state.sel ? `<button class="more" data-act="reseed">Re-centre on “${esc(cur.name)}”</button>` : ""}
      <section class="grp" style="--c:${tone(seed)}"><h3><i></i>${esc(V.similar)}<small>${esc(AD.similarLegend ?? "")}</small></h3>${[seed, ...sim.map((n) => n.t)].map((t, i) => rowHTML(t, i, i ? sim[i - 1].why : "the seed")).join("")}</section>`;
	}
	function communityHTML() {
		const R = room, rows = (ids, w) => ids.map((id) => byId.get(id)).filter(Boolean).map((t, i) => rowHTML(t, i, w(t))).join("");
		const radio = `<section class="room"><div class="radio-row"><button data-radio="ear" class="${state.radio === "ear" ? "on" : ""}"><b>Similar radio</b><small>${state.sel ? `from “${esc(byId.get(state.sel)?.name)}”, endless` : "endless, drifting by similarity"}</small></button>${R.on ? `<button data-radio="crowd" class="${state.radio === "crowd" ? "on" : ""}"><b>Crowd radio</b><small>what people here like and open</small></button>` : ""}</div></section>`;
		if (!R.on) return `<div class="sum"><b>${esc(V.community)}</b></div>${radio}<div class="empty">${online() ? "The shared layer is offline right now." : "The shared layer isn't deployed for this site, so live presence, everyone's likes and published lists are off."} Your ${esc(PICKS.label.replace(/^♥\s*/, "").toLowerCase())} still works on this device.</div>`;
		const nowIds = R.now.map(([id]) => id), cnt = Object.fromEntries(R.now);
		const liked = Object.entries(R.likes).sort((a, b) => b[1] - a[1]).slice(0, 20).map(([id]) => id);
		const pl = R.playlists.map((p) => `<div class="pl-card ${state.plist?.id === p.id ? "on" : ""}" data-pl="${p.id}"><button class="pl-go" data-plplay="${p.id}" aria-label="Play ${esc(p.name)}">${ICON.play}</button>
      <span class="tt"><b>${esc(p.name)}</b><small>${p.tracks.length} · ${p.plays} play${p.plays === 1 ? "" : "s"}${p.own ? " · yours" : ""}</small></span>
      <span class="hv ${p.liked ? "on" : ""}" data-plheart="${p.id}" role="button" aria-label="Like list">${ICON.heart}${p.likes ? `<small>${p.likes}</small>` : ""}</span>${p.own ? `<button class="pl-x" data-plx="${p.id}" aria-label="Unpublish">×</button>` : ""}</div>`).join("");
		return `<div class="sum"><b>${esc(V.community)}</b><span>${compact(R.views)} views · ${compact(R.visitors)} visitors · ${compact(R.plays)} plays</span></div>
      <section class="room"><div class="live-big"><i></i><b>${R.here}</b> here now<span>${R.listening} listening</span></div></section>${radio}
      ${nowIds.length ? `<section class="grp" style="--c:#4fd69a"><h3><i></i>Open right now<small>${R.listening}</small></h3>${rows(nowIds, (t) => `${cnt[t.id]} here now`)}</section>` : ""}
      <section class="grp" style="--c:#ffbf4d"><h3><i></i>Published lists<small>${R.playlists.length}</small></h3>
        <form class="pub" id="pub"><input id="pubname" maxlength="60" placeholder="${state.picks.size ? `Name a list of your ${state.picks.size}…` : "Heart some to publish a list"}" ${state.picks.size ? "" : "disabled"} /><button ${state.picks.size ? "" : "disabled"}>Publish</button></form>
        ${pl || `<div class="empty">No lists yet.</div>`}</section>
      ${liked.length ? `<section class="grp" style="--c:#ff86b8"><h3><i></i>Most liked</h3>${rows(liked, (t) => `♥ ${R.likes[t.id]}`)}</section>` : ""}`;
	}
	function renderLive() {
		const R = room, el = $("#live");
		if (!el) return;
		el.hidden = !R.on;
		el.innerHTML = `<i></i><b>${R.here}</b><span>here</span><span class="sep"></span><b>${compact(R.views)}</b><span>visits</span>`;
		el.classList.remove("tight");
		const row = el.parentElement;
		if (row.scrollWidth > row.clientWidth + 1) el.classList.add("tight");
	}
	addEventListener("resize", () => renderLive(), appSig);
	let roomT = 0;
	onRoom(() => {
		renderLive();
		renderPlayer();
		clearTimeout(roomT);
		roomT = setTimeout(() => {
			if (tuning) return;
			if (state.view === "community" || state.view === "track") {
				const st = body.scrollTop;
				renderBody(false);
				body.scrollTop = st;
			}
		}, 120);
	});
	function startRadio(kind) {
		state.radio = state.radio === kind ? null : kind;
		state.plist = null;
		buzz();
		radioTrail.length = 0;
		if (state.sel) radioTrail.push(state.sel);
		if (state.radio) {
			state.queue = "radio";
			toast(kind === "ear" ? "Similar radio: it keeps going, one neighbour at a time" : "Crowd radio: what the room likes");
			if (!state.sel || audio.paused || kind === "crowd") step(1);
		} else {
			state.queue = "library";
			toast("Radio off");
		}
		renderViews();
		renderBody(false);
		renderPlayer();
	}
	function playPlaylist(id) {
		const p = room.playlists.find((x) => x.id === id);
		if (!p) return;
		const ids = p.tracks.filter((x) => byId.has(x));
		if (!ids.length) return toast(`None of these are in this atlas`);
		state.plist = {
			id: p.id,
			name: p.name,
			ids
		};
		state.radio = null;
		state.queue = "playlist";
		playlistPlayed(p.id);
		toast(`Playing “${p.name}”`);
		select(ids[0], {
			play: true,
			fly: true,
			keepScroll: true
		});
		renderBody(false);
		saveHash();
	}
	function renderViews() {
		const has = !!state.sel, nav = $("#views");
		if (!has && needsSel(state.view)) state.view = HOME;
		nav.querySelectorAll("[data-view]").forEach((b) => {
			const v = b.dataset.view;
			b.classList.toggle("on", v === state.view);
			b.classList.toggle("queue", (v === state.queue || v === "community" && ["radio", "playlist"].includes(state.queue)) && has);
			b.disabled = needsSel(v) && !has;
			b.setAttribute("aria-selected", v === state.view);
		});
		const k = TABS.indexOf(state.view);
		nav.style.setProperty("--k", Math.max(0, k));
		nav.classList.toggle("off", k < 0);
		sheet.classList.toggle("briefed", !!AD.briefing && state.view === "track" && has || state.view === "ask");
		for (const id of ["#vn", "#pfn"]) {
			const el = $(id);
			if (el) el.textContent = result.hits.length.toLocaleString();
		}
		const dxn = $("#dxn");
		if (dxn) dxn.textContent = state.dissect.size ? String(state.dissect.size) : "";
	}
	let lastView = HOME;
	function setView(v, scroll = true) {
		if (!VIEWS.includes(v) || needsSel(v) && !state.sel) return;
		if (v === "community") loadPlaylists();
		if (v === "similar" && !simSeed) reseed();
		const d = TABS.indexOf(v) - TABS.indexOf(lastView);
		lastView = state.view = v;
		renderViews();
		renderBody(scroll);
		saveHash();
		if (d && !reduced) {
			body.classList.remove("in-l", "in-r");
			body.offsetWidth;
			body.classList.add(d > 0 ? "in-r" : "in-l");
		}
		if (!wide() && sh.target === "peek") sheetTo("half");
	}
	function reseed() {
		const t = byId.get(state.sel);
		simSeed = t?.id ?? null;
		sim = t ? nbr(t, all, 40) : [];
	}
	$("#views").addEventListener("click", (e) => {
		const b = e.target.closest("[data-view]");
		if (b && !b.disabled) {
			buzz();
			setView(b.dataset.view);
		}
	});
	{
		let x0 = null, y0 = 0;
		body.addEventListener("touchstart", (e) => {
			heldGesture = false;
			if (e.target.closest("input, textarea, .ask, .pfw")) {
				x0 = null;
				return;
			}
			x0 = e.touches[0].clientX;
			y0 = e.touches[0].clientY;
		}, { passive: true });
		body.addEventListener("touchend", (e) => {
			if (x0 === null || heldGesture) return;
			const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
			x0 = null;
			if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) setView(TABS[TABS.indexOf(state.view) + (dx < 0 ? 1 : -1)]);
		}, { passive: true });
	}
	const SOURCES = AD.sources ?? {};
	const sourcesLine = () => {
		const n = {};
		for (const t of all) n[t.src] = (n[t.src] ?? 0) + 1;
		return `Sources: ${Object.keys(n).map((k) => `${esc(SOURCES[k] ?? (k === "mine" ? "yours (this device)" : k))} ${n[k].toLocaleString()}`).join(" · ")}.${AD.sourcesNote ? " " + esc(AD.sourcesNote) : ""}`;
	};
	const meters = AD.meters ?? [];
	const ord = (n) => {
		n = Math.round(n);
		const t = n % 100, u = n % 10;
		return n + (t > 10 && t < 14 ? "th" : u === 1 ? "st" : u === 2 ? "nd" : u === 3 ? "rd" : "th");
	};
	const meterStyle = (M, x) => M.stops ? ` style="--g:linear-gradient(90deg,${M.stops.map((s) => `rgb(${s})`).join(",")});--k:${rampOf(M.stops, x)}"` : "";
	const rampOf = (stops, x) => {
		x = Math.max(0, Math.min(1, x)) * (stops.length - 1);
		const i = Math.min(stops.length - 2, Math.floor(x)), k = x - i, a = stops[i], b = stops[i + 1];
		return `rgb(${a.map((v, j) => Math.round(v + (b[j] - v) * k)).join(",")})`;
	};
	function metersHTML(t, tv0) {
		const ms = meters.filter((M) => t.p?.[M.key] != null);
		if (!ms.length) return "";
		const one = (M) => {
			const p = t.p[M.key], tv = tv0?.[M.key] ?? p, moved = Math.abs(tv - p) > .02;
			return `<div class="mt"${meterStyle(M, tv)}><span class="ml">${esc(M.label)}</span><span class="mb"><i style="left:${(p * 100).toFixed(1)}%"></i>${tv0 ? `<i class="tg" style="left:${(tv * 100).toFixed(1)}%"></i>` : ""}<input class="tune" type="range" min="0" max="100" value="${Math.round(tv * 100)}" data-k="${esc(M.key)}" aria-label="Find one with this ${esc(M.label.toLowerCase())}"></span><span class="mw"><span>${esc(M.lo)}</span><b>${moved ? `${ord(p * 100)} → ${ord(tv * 100)} pct` : `${ord(p * 100)} pct`}</b><span>${esc(M.hi)}</span></span><span class="mv">${esc(M.fmt ? M.fmt(t) : "")}</span></div>`;
		};
		return `<div class="meters${tv0 ? " tuning" : ""}"><p class="hint">${tv0 ? "Your settings · the closest are below" : AD.meterHint ?? "Drag a meter: it switches to the one that measures like that. pct = its rank among all"}</p>${ms.map(one).join("")}</div>`;
	}
	function cardHTML(t) {
		const c = tone(t), L = AD.levels, sub2 = AD.lineage?.(t) ?? [];
		const rows = [
			[t.path[0][1], AD.groups.find((G) => G.id === t.path[0][0])?.ask ?? ""],
			[t.path[1][1], sub2[1] ?? ""],
			[t.path[2][1], sub2[2] ?? ""],
			[`<em>${esc(t.name)}</em>`, esc(t.sub ?? "")]
		];
		const lk = room.likes[t.id] ?? 0, pl = room.streams[t.id] ?? 0;
		return `<article class="card" style="--c:${c}">
      ${AD.cardHero ? AD.cardHero(t, {
			esc,
			tone,
			byId
		}) : ""}
      <div class="lin">${L.map((l, i) => `<div class="lv"><b>0${i + 1}</b><span class="k">${esc(l)}</span><span class="v">${i === 3 ? rows[i][0] : esc(rows[i][0])}</span>${rows[i][1] ? `<span class="s">${i === 3 ? rows[i][1] : esc(rows[i][1])}</span>` : ""}</div>`).join("")}</div>
      ${askHTML(t)}
      ${room.on ? `<div class="pop"><span>♥ <b>${compact(lk)}</b> ${lk === 1 ? "like" : "likes"}</span><span>▶ <b>${compact(pl)}</b> ${pl === 1 ? "play" : "plays"}</span><small>from everyone</small></div>` : ""}
      ${metersHTML(t, tune ? tune.p : null)}
      ${tuneHTML(t)}
      ${nbrs.length ? `<button class="tease" data-act="similar"><b>${esc(AD.teaseLabel ?? "Similar")}</b><span>${nbrs.slice(0, 3).map((n) => `<em style="--c:${tone(n.t)}">${esc(n.t.name)}</em>`).join("")}</span><small>see ${Math.max(nbrs.length, sim.length)}+ →</small></button>` : ""}
      ${AD.card ? AD.card(t, {
			esc,
			tone,
			byId
		}) : ""}
      ${layersHTML(t)}
      <div class="acts"><button data-act="similar">More like this</button>${AD.dissect ? `<button data-act="dissect" class="${state.dissect.has(t.id) ? "on" : ""}">${state.dissect.has(t.id) ? "In Dissect ✓" : "+ Dissect"}</button>` : ""}${AD.lightbox ? `<button data-lightbox="${esc(t.id)}">Full screen</button>` : ""}<button data-act="pick" class="${state.picks.has(t.id) ? "on" : ""}">${state.picks.has(t.id) ? `${esc(PICKS.on ?? "♥ Picked")}` : `${esc(PICKS.add ?? "♥ Pick")}`}</button>${(t.links ?? []).filter((l) => safeHref(l.url)).slice(0, 3).map((l) => link(`${l.label} ↗`, l.url)).join("")}</div>
    </article>`;
	}
	function briefPageHTML(t) {
		const c = tone(t), S = (AD.briefing(t, {
			esc,
			tone,
			byId,
			link: itemHref
		}) ?? []).filter(Boolean);
		let at = S.findIndex((s) => s.type === "ask");
		if (at < 0) {
			at = 0;
			while (at < S.length && [
				"strip",
				"status",
				"callout"
			].includes(S[at].type)) at++;
		}
		const parts = S.map((s) => s.type === "ask" ? "" : sectionHTML(s));
		parts.splice(at, 0, askHTML(t));
		const kick = AD.briefingKicker?.(t) ?? t.path.map((p) => p[1]);
		const on = state.picks.has(t.id), aside = `<button class="ib sm heart${on ? " on" : ""}" data-act="pick" aria-label="${esc(on ? PICKS.on ?? "Picked" : PICKS.add ?? "Pick")}" aria-pressed="${on}">${ICON.heart}</button><button class="ib sm" data-act="share" aria-label="Share"><svg viewBox="0 0 20 20"><path d="M10 3v10M6 7l4-4 4 4M4 12v4h12v-4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`;
		return `<article class="bpage" style="--c:${c}">${headerHTML({
			kicker: kick,
			name: t.name,
			sub: AD.briefingSub?.(t) ?? t.sub,
			tone: c,
			aside
		})}${parts.join("")}
      ${nbrs.length ? `<button class="tease" data-act="similar"><b>${esc(AD.teaseLabel ?? V.similar)}</b><span>${nbrs.slice(0, 3).map((n) => `<em style="--c:${tone(n.t)}">${esc(n.t.name)}</em>`).join("")}</span><small>see ${Math.max(nbrs.length, sim.length)}+ →</small></button>` : ""}
      <div class="acts"><button data-act="similar">More like this</button><button data-act="pick" class="${state.picks.has(t.id) ? "on" : ""}">${state.picks.has(t.id) ? esc(PICKS.on ?? "♥ Picked") : esc(PICKS.add ?? "♥ Pick")}</button>${(t.links ?? []).filter((l) => safeHref(l.url)).slice(0, 3).map((l) => link(`${l.label} ↗`, l.url)).join("")}</div>
      ${AD.sourcesNote ? `<footer class="src">${esc(AD.sourcesNote)}</footer>` : ""}</article>`;
	}
	body.addEventListener("click", (e) => {
		const p = e.target.closest(".bbd.fold");
		if (p) p.classList.toggle("open");
	});
	body.addEventListener("click", (e) => {
		const a = e.target.closest("a[href]");
		if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button > 0 || a.target === "_blank") return;
		const k = inAppSlug(a.getAttribute("href"), {
			noun: AD.pretty ?? "item",
			origin: location.origin
		}), id = k && slugs?.bySlug.get(k)?.id;
		if (id && byId.has(id)) {
			e.preventDefault();
			buzz();
			select(id, {
				fly: true,
				view: "track"
			});
		}
	});
	const PF = AD.portfolio ?? null;
	state.pf = store.get("pf", null) ?? PF?.sort ?? null;
	const pfCell = (v, c, t) => c.fmt ? c.fmt(v, t) : v == null ? "" : typeof v === "number" ? v.toLocaleString() : String(v);
	function portfolioHTML() {
		const items = result.hits.map((h) => h.t), cols = PF.columns;
		const M = portfolioModel(items, {
			columns: cols,
			sort: state.pf,
			groupOf: grpOf,
			order: org.groups.map((G) => G.id),
			fmt: pfCell
		});
		const sc = cols.find((c) => c.id === M.sort?.col), label = like$1 ? `Like “${esc(like$1.name)}”` : state.q ? `“${esc(state.q)}”` : keepFn() || state.picksOnly ? "Filtered" : `Every ${NOUN[0]}`;
		const arrow = (c) => M.sort?.col === c.id ? M.sort.dir === "asc" ? "↑" : "↓" : "";
		const th = (c, i) => `<th scope="col" class="${c.num ? "n" : ""}${i === 0 ? " pf0" : ""}" aria-sort="${M.sort?.col === c.id ? M.sort.dir === "asc" ? "ascending" : "descending" : "none"}"><button data-pfsort="${esc(c.id)}">${esc(c.name)}<i>${arrow(c)}</i></button></th>`;
		const row = (r) => `<tr class="pfr${state.sel === r.id ? " sel" : ""}" data-pf="${esc(r.id)}" tabindex="0" style="--c:${tone(r.t)}">${r.cells.map((v, i) => i === 0 ? `<th scope="row" class="pf0"><i></i><b>${esc(v)}</b></th>` : `<td class="${cols[i].num ? "n" : ""}${cols[i].mono ? " m" : ""}">${esc(v)}</td>`).join("")}</tr>`;
		const groups = M.groups.map((g) => {
			const G = grp(g.id);
			return `<tbody class="pfg" style="--c:${G?.night ?? "var(--ink)"}"><tr class="pfh"><th colspan="${cols.length}" scope="rowgroup"><span><i></i>${esc(G?.name ?? g.id)}<small>${g.n}</small></span></th></tr>${g.rows.map(row).join("")}</tbody>`;
		}).join("");
		return `<div class="sum pfsum"><b>${label}</b><span>${M.total.toLocaleString()} ${noun(M.total)} · ${M.groups.length} ${esc((LENSES.find((L) => L.id === state.lens)?.name ?? "").toLowerCase())} groups${sc ? ` · by ${esc(sc.name.toLowerCase())} ${arrow(sc)}` : ""}</span></div>
      ${ASK?.global ? `<button class="pfask" data-view-go="ask"><b>${esc(ASK.global.cta ?? `Ask about all ${NOUN[1]}`)}</b><small>${esc(ASK.global.ctaSub ?? "answers from the data, with sources")}</small><i>→</i></button>` : ""}
      ${M.total ? `<div class="pfw"><table class="pft"><thead><tr>${cols.map(th).join("")}</tr></thead>${groups}</table></div>` : `<div class="empty">Nothing matches. Try fewer filters${state.q ? " or other words" : ""}.</div>`}
      <footer class="src">${sourcesLine()}</footer>`;
	}
	const openRow = (id) => {
		buzz();
		select(id, {
			fly: true,
			view: "track"
		});
		if (!wide()) sheetTo("full");
	};
	body.addEventListener("click", (e) => {
		const s = e.target.closest("[data-pfsort]");
		if (s) {
			const c = PF.columns.find((x) => x.id === s.dataset.pfsort);
			if (!c) return;
			buzz();
			state.pf = nextSort(state.pf, c);
			store.set("pf", state.pf);
			const st = body.scrollTop, sl = body.querySelector(".pfw")?.scrollLeft ?? 0;
			renderBody(false);
			body.scrollTop = st;
			const w = body.querySelector(".pfw");
			if (w) w.scrollLeft = sl;
			return;
		}
		const r = e.target.closest("[data-pf]");
		if (r) return openRow(r.dataset.pf);
		const g = e.target.closest("[data-view-go]");
		if (g) {
			buzz();
			return setView(g.dataset.viewGo);
		}
	});
	body.addEventListener("keydown", (e) => {
		const r = e.target.closest?.("[data-pf]");
		if (r && (e.key === "Enter" || e.key === " ")) {
			e.preventDefault();
			openRow(r.dataset.pf);
		}
	});
	const ASK = AD.ask ?? null, asked = /* @__PURE__ */ new Map();
	const GLOBAL = ASK?.global ? {
		id: "*",
		name: ASK.global.name ?? AD.title
	} : null;
	const itemOf = (id) => id === "*" ? GLOBAL : byId.get(id);
	const askUrl = () => new URL(ASK.endpoint ?? "api/ask", document.baseURI);
	const askHeaders = (h) => ({
		...ASK?.headers?.() ?? {},
		...h
	});
	let askReady = null, probing = false;
	function probeAsk() {
		if (!ASK || probing || askReady !== null) return;
		probing = true;
		fetch(askUrl(), { headers: askHeaders({ accept: "application/json" }) }).then((r) => r.ok ? r.json() : { ready: false }).then((j) => {
			askReady = j?.ready === true;
		}, () => {
			askReady = false;
		}).finally(() => {
			probing = false;
			for (const el of body.querySelectorAll(".ask[data-ask]")) paintAsk(el.dataset.ask);
		});
	}
	const liveQ = (x) => !x.done && !x.err && !x.stopped;
	function qaHTML(x, i) {
		const st = x.err ? `<span class="as err">${esc(x.err)}</span>` : x.stopped ? `<span class="as">stopped${x.a ? " · partial answer" : ""}</span>` : x.done ? `<span class="as">${esc(x.meta ?? "answered")}</span>` : `<span class="as busy">${esc(x.status || "asking")}…</span>`;
		return `<div class="qa${liveQ(x) ? " asking" : ""}" data-i="${i}"><p class="aq">${esc(x.q)}</p><div class="aa">${x.a ? formatAnswer(x.a) : liveQ(x) ? `<span class="adots"><i></i><i></i><i></i></span>` : ""}</div>${st}</div>`;
	}
	function askHTML(t) {
		if (!ASK || !t) return "";
		if (askReady === null) queueMicrotask(probeAsk);
		const glob = t.id === "*", G = glob ? ASK.global : ASK, log = asked.get(t.id) ?? [], busy = log.some(liveQ), off = askReady === false;
		const ex = log.length || off ? [] : ((glob ? G.examples?.() : G.examples?.(t)) ?? []).slice(0, 3);
		const title = glob ? "" : `<h3 class="bh">${esc(ASK.title ?? `Ask about this ${NOUN[0]}`)}${ASK.note ? `<em>${esc(ASK.note)}</em>` : ""}</h3>`;
		return `<section class="ask bsec${off ? " off" : ""}" data-ask="${esc(t.id)}">${title}
      <div class="alog">${log.map(qaHTML).join("")}</div>
      ${off ? `<p class="aoff"><i></i><span><b>Ask is offline</b><small>${esc(ASK.offline ?? "This page's server has no agent behind it right now.")}</small></span><button type="button" data-askretry>Retry</button></p>` : ""}
      <form class="aform" data-askform="${esc(t.id)}"><textarea name="q" rows="2" maxlength="2000" placeholder="${esc(G.placeholder ?? `Ask anything about ${t.name}`)}" aria-label="${esc(glob ? G.title ?? "Ask" : `Question about ${t.name}`)}"${busy || off ? " disabled" : ""}></textarea>${busy ? `<button type="button" class="astop" data-askstop="${esc(t.id)}" aria-label="Stop the answer">Stop</button>` : `<button type="submit"${off ? " disabled" : ""}>Ask</button>`}</form>
      ${ex.length ? `<div class="aex">${ex.map((x) => `<button type="button" data-askex="${esc(x)}">${esc(x)}</button>`).join("")}</div>` : ""}</section>`;
	}
	function globalAskHTML() {
		if (!GLOBAL) return "";
		const G = ASK.global, n = result.hits.length;
		return `<article class="bpage gask">${headerHTML({
			kicker: [AD.title, `${n.toLocaleString()} ${noun(n)}${n < all.length ? " in view" : ""}`],
			name: G.title ?? `Ask about every ${NOUN[0]}`,
			sub: G.note ?? ""
		})}${askHTML(GLOBAL)}</article>`;
	}
	function paintAsk(id) {
		const el = body.querySelector(`.ask[data-ask="${CSS.escape(id)}"]`), t = itemOf(id);
		if (!el || !t) return;
		const ta = el.querySelector("textarea"), keep = ta && document.activeElement === ta ? ta.value : null;
		el.outerHTML = askHTML(t);
		const nt = body.querySelector(`.ask[data-ask="${CSS.escape(id)}"] textarea`);
		if (nt && keep != null) {
			nt.value = keep;
			nt.focus();
		}
	}
	function paintQA(id, i) {
		const x = asked.get(id)?.[i], el = body.querySelector(`.ask[data-ask="${CSS.escape(id)}"] .qa[data-i="${i}"]`);
		if (!x || !el) return;
		el.outerHTML = qaHTML(x, i);
	}
	const OFFLINE = "Ask is offline";
	async function askSend(id, question) {
		const t = itemOf(id);
		question = String(question ?? "").trim();
		if (!ASK || !t || !question) return;
		const log = asked.get(id) ?? [];
		asked.set(id, log);
		if (log.some(liveQ)) return toast("Still answering the last one");
		const ac = new AbortController(), x = {
			q: question,
			a: "",
			status: "asking",
			done: false,
			err: null,
			stopped: false,
			t0: performance.now(),
			ac
		}, i = log.push(x) - 1;
		paintAsk(id);
		buzz();
		const end = (err, ms) => {
			x.ac = null;
			if (err) x.err = err;
			else if (!x.stopped) {
				x.done = true;
				x.meta = `answered in ${Math.max(1, Math.round((ms ?? performance.now() - x.t0) / 1e3))} s`;
			}
			paintAsk(id);
		};
		try {
			const G = id === "*" ? ASK.global : ASK, items = result.hits.map((h) => h.t);
			const ctx = id === "*" ? G.context?.(items) ?? "" : G.context?.(t) ?? "", refs = (id === "*" ? G.refs?.(items) : G.refs?.(t)) ?? [];
			const res = await fetch(askUrl(), {
				method: "POST",
				signal: ac.signal,
				headers: askHeaders({
					"content-type": "application/json",
					accept: "text/event-stream"
				}),
				body: JSON.stringify({
					id,
					name: t.name,
					question,
					context: ctx,
					refs
				})
			});
			if (!res.ok || !res.body) {
				let m = null;
				try {
					m = (await res.json()).error?.message ?? null;
				} catch {}
				if (res.status === 404 || res.status === 502 || res.status === 503 || res.status === 504) {
					askReady = false;
					return end(OFFLINE);
				}
				return end(m ?? `The ask service answered ${res.status}`);
			}
			askReady = true;
			const rd = res.body.getReader(), dec = new TextDecoder(), push = sseReader();
			let paintT = 0;
			for (;;) {
				const { value, done } = await rd.read();
				if (done) break;
				for (const ev of push(dec.decode(value, { stream: true }))) {
					const d = ev.data ?? {};
					if (ev.event === "delta") {
						x.a += d.text ?? "";
						x.status = "answering";
					} else if (ev.event === "status") x.status = d.text ?? x.status;
					else if (ev.event === "error") {
						if (d.code === "offline") askReady = false;
						return end(d.message ?? "The agent stopped with an error");
					} else if (ev.event === "done") return end(null, d.ms);
				}
				if (!paintT) paintT = requestAnimationFrame(() => {
					paintT = 0;
					paintQA(id, i);
				});
			}
			end(x.a ? null : "The connection closed before an answer");
		} catch (e) {
			if (e.name === "AbortError") {
				x.stopped = true;
				return end(null);
			}
			askReady = false;
			end(OFFLINE);
		}
	}
	body.addEventListener("submit", (e) => {
		const f = e.target.closest("[data-askform]");
		if (!f) return;
		e.preventDefault();
		askSend(f.dataset.askform, f.q.value);
	});
	body.addEventListener("keydown", (e) => {
		if (e.key === "Enter" && !e.shiftKey && e.target.matches?.(".aform textarea")) {
			e.preventDefault();
			e.target.form.requestSubmit();
		}
	});
	body.addEventListener("click", (e) => {
		const b = e.target.closest("[data-askex]");
		if (b) {
			e.stopPropagation();
			const id = b.closest("[data-ask]")?.dataset.ask;
			if (id) askSend(id, b.dataset.askex);
			return;
		}
		const s = e.target.closest("[data-askstop]");
		if (s) {
			e.stopPropagation();
			buzz();
			(asked.get(s.dataset.askstop) ?? []).find(liveQ)?.ac?.abort();
			return;
		}
		if (e.target.closest("[data-askretry]")) {
			e.stopPropagation();
			buzz();
			askReady = null;
			probeAsk();
		}
	}, true);
	let tune = null, tuneT = 0, tuning = false, tunePaint = false;
	const words = Object.fromEntries(meters.map((M) => [M.key, [M.lo, M.hi]]));
	function tuneHTML(t) {
		if (!tune?.rows) return "";
		const next = tune.rows.filter((r) => r.t.id !== t.id).slice(0, 5);
		return `<section class="tunes"><h4>Next closest<small>to your settings</small><button data-act="untune">Reset</button></h4>${next.length ? next.map((r, i) => rowHTML(r.t, i, r.why)).join("") : `<div class="empty">Nothing else measures like that.</div>`}</section>`;
	}
	function retune() {
		const seed = byId.get(tune?.seed);
		if (!seed) return;
		tune.rows = tuneMatch(seed, tune.p, all, {
			k: 6,
			withSeed: true,
			words
		});
		const best = tune.rows[0]?.t;
		if (best && best.id !== state.sel) {
			buzz();
			toast(`Now “${best.name}” · ${tune.rows[0].why}`);
			select(best.id, {
				play: !audio.paused,
				keepScroll: true,
				tuned: true
			});
		} else paintTune();
		const cur = byId.get(state.sel);
		A.setLinks(cur.id, tune.rows.filter((r) => r.t !== cur).map((r, i) => ({
			id: r.t.id,
			w: 1 - i * .12
		})));
		focusSel(700);
	}
	function paintTune() {
		const t = byId.get(state.sel);
		if (!t) return;
		const el = body.querySelector(".tunes"), html = tuneHTML(t);
		if (el) el.outerHTML = html.replace("class=\"tunes", "class=\"tunes still");
		else body.querySelector(".meters")?.insertAdjacentHTML("afterend", html);
		const hint = body.querySelector(".meters .hint");
		if (hint) hint.textContent = "Your settings steer the selection · dim tick = this one";
		body.querySelector(".meters")?.classList.add("tuning");
		for (const inp of body.querySelectorAll("input.tune")) {
			const p = t.p?.[inp.dataset.k], tick = inp.parentElement.querySelector("i:not(.tg)");
			if (p != null && tick) tick.style.left = `${(p * 100).toFixed(1)}%`;
		}
		const top = body.querySelector(".card .lin .lv:last-child .v");
		if (top) top.innerHTML = `<em>${esc(t.name)}</em>`;
	}
	function untune() {
		tune = null;
		const t = byId.get(state.sel);
		if (!t) return;
		const top = nbrs[0]?.score || 1;
		A.setLinks(nbrs.length ? t.id : null, nbrs.map((n) => ({
			id: n.t.id,
			w: Math.max(0, (n.score / top - .6) / .4)
		})));
		const st = body.scrollTop;
		renderBody(false);
		body.scrollTop = st;
		focusSel(600);
	}
	body.addEventListener("pointerdown", (e) => {
		if (e.target.closest("input.tune")) tuning = true;
	});
	addEventListener("pointerup", () => {
		if (!tuning) return;
		tuning = false;
		buzz();
		clearTimeout(tuneT);
		if (tune) retune();
		if (tunePaint) {
			tunePaint = false;
			const st = body.scrollTop;
			renderBody(false);
			body.scrollTop = st;
		}
	}, appSig);
	body.addEventListener("input", (e) => {
		const inp = e.target.closest("input.tune"), t = state.sel && byId.get(state.sel);
		if (!inp || !t?.p) return;
		if (!tune) tune = {
			seed: t.id,
			p: Object.fromEntries(Object.entries(t.p).filter(([k, v]) => v != null && words[k])),
			rows: null,
			notch: {},
			step: {}
		};
		const k = inp.dataset.k, raw = +inp.value;
		const snap = tuning ? stickySnap(raw, [
			0,
			25,
			50,
			75,
			100
		], 2.5) : {
			value: raw,
			snapped: false,
			notch: null
		};
		if (snap.snapped) {
			inp.value = String(snap.value);
			if (tune.notch?.[k] !== snap.notch) {
				if (tune.notch) tune.notch[k] = snap.notch;
				haptic("detent", { pitch: .8 + snap.value / 100 * .45 });
			}
		} else {
			if (tune.notch) tune.notch[k] = null;
			const bucket = Math.round(raw / 5);
			if (tune.step?.[k] !== bucket) {
				if (tune.step) tune.step[k] = bucket;
				haptic("micro", { pitch: .78 + raw / 100 * .48 });
			}
		}
		const v = +inp.value / 100;
		tune.p[k] = v;
		const mb = inp.parentElement;
		let g = mb.querySelector(".tg");
		if (!g) {
			g = document.createElement("i");
			g.className = "tg";
			mb.prepend(g);
		}
		g.style.left = `${v * 100}%`;
		const M = meters.find((x) => x.key === k);
		if (M?.stops) mb.parentElement.style.setProperty("--k", rampOf(M.stops, v));
		const b = mb.parentElement.querySelector(".mw b"), p0 = Math.round((t.p[k] ?? v) * 100), p1 = Math.round(v * 100);
		if (b) b.textContent = p0 === p1 ? `${ord(p0)} pct` : `${ord(p0)} → ${ord(p1)} pct`;
		if (!tune.leadT) tune.leadT = setTimeout(() => {
			if (!tune) return;
			tune.leadT = 0;
			const lead = tuneMatch(byId.get(tune.seed), tune.p, all, {
				k: 1,
				withSeed: true,
				words
			})[0]?.t.id;
			if (lead && lead !== tune.lead) {
				tune.lead = lead;
				buzz();
			}
		}, 90);
		clearTimeout(tuneT);
		tuneT = setTimeout(retune, 260);
	});
	let scope = null;
	const scopeItems = (n) => n.level === 3 ? n.items : n.children.flatMap((c) => c.items ?? []);
	function showNode(n) {
		const was = scope;
		scope = n && n.level >= 2 ? n.id : null;
		if (scope) {
			if (!wide() && sh.target === "peek") sheetTo("half");
			state.view = "library";
			state.browse = "groups";
			state.open = null;
			renderViews();
			renderBody(true);
			const hd = body.querySelector(".bhead.scope");
			if (hd) body.scrollTop = hd.offsetTop - 10;
			return;
		}
		if (was) {
			if (state.view === "library") renderBody(true);
		}
		if (n?.level === 1) scrollToGroup(n.top);
	}
	function scopeHTML(n, hits) {
		const ids = new Set(scopeItems(n).map((t) => t.id)), rows = hits.filter((h) => ids.has(h.t.id)).map((h) => h.t);
		const top = n.parent?.level === 2 ? n.parent.parent : n.parent, F = grp(n.top);
		const path = [top?.name, n.level === 3 ? n.parent.name : null].filter(Boolean).map(esc).join(" · ");
		const kids = n.level === 2 && n.children.length > 1 ? `<em class="subs scopes">${n.children.map((c) => `<span data-scope="${esc(c.id)}" style="--t:${tinted(n.top, c.tint)}"><i></i>${esc(c.name)}</span>`).join("")}</em>` : "";
		return `<div class="bhead scope" style="--c:${F?.night ?? "var(--ink)"}"><button class="bback" data-scope="${esc(n.parent?.id ?? "root")}" aria-label="Back to ${esc(n.parent?.name ?? "everything")}">‹ ${esc(n.parent?.name ?? `Every ${NOUN[0]}`)}</button>
      <h2>${esc(n.name)}</h2><p>${path ? `${path} · ` : ""}${rows.length} ${noun(rows.length)}</p>${kids}</div>
      <section class="grp scoped" data-scope-id="${esc(n.id)}" style="--c:${F?.night ?? "var(--ink)"}">
      ${rows.length ? rows.map((t, i) => rowHTML(t, i)).join("") : `<div class="empty">No ${esc(n.name)} ${NOUN[1]} match these filters.</div>`}</section>`;
	}
	function scrollToGroup(gid) {
		if (state.view !== "library") setView("library", false);
		const g = body.querySelector(`.grp[data-g="${CSS.escape(gid)}"]`);
		if (g) {
			if (!wide() && sh.target === "peek") sheetTo("half");
			body.scrollTo({
				top: g.offsetTop - 8,
				behavior: reduced ? "auto" : "smooth"
			});
		}
	}
	body.addEventListener("click", async (e) => {
		const heart = e.target.closest("[data-heart]");
		if (heart) {
			e.stopPropagation();
			return pick(heart.dataset.heart);
		}
		const dxBtn = e.target.closest("[data-dx]");
		if (dxBtn) {
			e.stopPropagation();
			return toggleDissect(dxBtn.dataset.dx);
		}
		const lbxBtn = e.target.closest("[data-lightbox]");
		if (lbxBtn) {
			e.stopPropagation();
			return openLightbox(lbxBtn.dataset.lightbox || state.sel);
		}
		const lm = e.target.closest("[data-libmode]");
		if (lm) {
			buzz();
			return setLibMode(lm.dataset.libmode);
		}
		const op = e.target.closest("[data-open]");
		if (op) {
			e.stopPropagation();
			buzz();
			return openPage(op.dataset.open);
		}
		const bm = e.target.closest("[data-browse]");
		if (bm) {
			buzz();
			state.browse = bm.dataset.browse;
			state.open = null;
			renderBody(true);
			return saveHash();
		}
		if (e.target.closest("[data-back]")) {
			buzz();
			state.open = null;
			renderBody(true);
			return saveHash();
		}
		const bp = e.target.closest("[data-bplay]");
		if (bp) {
			buzz();
			return playPage(null, bp.dataset.bplay === "shuffle");
		}
		const lt = e.target.closest("[data-lane-t]");
		if (lt) {
			buzz();
			return toggleLane(lt.dataset.laneT);
		}
		const row = e.target.closest(".trk, .gcard");
		if (row && !MEDIA) {
			buzz();
			return select(row.dataset.id, {
				fly: true,
				keepScroll: false,
				from: row.closest("[data-blist]") ? null : state.view,
				view: "track",
				tuned: !!row.closest(".tunes")
			});
		}
		if (row && row.closest("[data-blist]")) {
			buzz();
			return row.dataset.id === state.sel && state.plist?.id?.startsWith("page:") ? togglePlay() : playPage(row.dataset.id);
		}
		if (row) {
			buzz();
			const id = row.dataset.id;
			return id === state.sel ? togglePlay() : select(id, {
				play: true,
				fly: true,
				keepScroll: true,
				from: state.view,
				tuned: !!row.closest(".tunes")
			});
		}
		const sc = e.target.closest("[data-scope]");
		if (sc) {
			e.stopPropagation();
			buzz();
			const n = A.graph.byId.get(sc.dataset.scope) ?? A.graph.root;
			A.focus(n.id);
			renderMetro(n);
			return showNode(n);
		}
		const h = e.target.closest("[data-focus]");
		if (h) {
			buzz();
			const n = A.graph.byId.get(h.dataset.focus);
			if (n) {
				A.focus(n.id);
				renderMetro(n);
			}
			return;
		}
		const desc = e.target.closest(".desc");
		if (desc) return desc.classList.toggle("open");
		const more = e.target.closest("[data-more]");
		if (more) {
			rowN = 0;
			const rest = result.hits.filter((x) => grpOf(x.t) === more.dataset.more && !bestIds.has(x.t.id)).slice(result.ranked ? 40 : state.libMode === "grid" ? 48 : 30);
			more.outerHTML = state.libMode === "grid" && AD.thumbHTML ? `<div class="libgrid">${rest.map((x, i) => rowHTML(x.t, i)).join("")}</div>` : rest.map((x, i) => rowHTML(x.t, i)).join("");
			return;
		}
		if (e.target.closest("[data-mine]")) {
			buzz();
			return importMenu();
		}
		const mp = e.target.closest("[data-mpl]");
		if (mp) {
			buzz();
			return playMine(mp.dataset.mpl);
		}
		const goId = e.target.closest("[data-go]");
		if (goId && byId.has(goId.dataset.go)) {
			buzz();
			return select(goId.dataset.go, {
				fly: true,
				view: "track"
			});
		}
		const ph = e.target.closest("[data-plheart]");
		if (ph) {
			e.stopPropagation();
			buzz();
			const p = room.playlists.find((x) => x.id === ph.dataset.plheart);
			return p && likePlaylist(p.id, !p.liked);
		}
		const pp = e.target.closest("[data-plplay]");
		if (pp) {
			buzz();
			return playPlaylist(pp.dataset.plplay);
		}
		const px = e.target.closest("[data-plx]");
		if (px) {
			buzz();
			await unpublish(px.dataset.plx).catch(() => {});
			return toast("List unpublished");
		}
		const rb = e.target.closest("[data-radio]");
		if (rb) return startRadio(rb.dataset.radio);
		const actEl = e.target.closest("[data-act]"), act = actEl?.dataset.act, t = state.sel && byId.get(state.sel);
		if (!act) return;
		if (act === "clear-dissect") return clearDissect();
		if (act === "clear-project") return setProject(null);
		if (act === "dissect" && (actEl.dataset.id || t)) return toggleDissect(actEl.dataset.id ?? t.id);
		if (AD.onAction && await AD.onAction(act, actEl, {
			item: t,
			dissect: [...state.dissect].map((id) => byId.get(id)).filter(Boolean),
			all,
			byId,
			graph: A.graph,
			copy,
			toast,
			select,
			setFacet,
			setLens,
			setLayout,
			setProject,
			toggleDissect,
			openLightbox
		})) return;
		if (!t) return;
		if (act === "pick") pick(t.id);
		if (act === "share") return shareLink();
		if (act === "reseed") {
			reseed();
			return renderBody(true);
		}
		if (act === "untune") {
			buzz();
			return untune();
		}
		if (act === "similar") {
			if (scorers.length) return setView("similar");
			like$1 = t;
			q.value = "";
			state.view = "library";
			run({ fly: true });
		}
	});
	function pick(id) {
		const on = !state.picks.has(id);
		haptic(on ? "keep" : "release");
		on ? state.picks.add(id) : state.picks.delete(id);
		store.set("picks", [...state.picks]);
		like(id, on);
		renderChips();
		renderBody(false);
		renderPlayer();
		saveHash();
		A.kick();
	}
	const mine = {
		ids: [],
		busy: false
	};
	const IMP = AD.importer;
	function addMine(r, quiet = false) {
		const fresh = (r.added ?? []).filter((t) => !byId.has(t.id)).map((t) => prepHay({
			...t,
			src: "mine"
		}, hayFn));
		if (fresh.length) {
			all = [...all, ...fresh];
			fresh.forEach((t) => byId.set(t.id, t));
			for (const k in orgs) delete orgs[k];
			measure(all, AD);
			org = orgFor(state.lens);
			lensFn = org.color ?? null;
			atlasIds = "";
		}
		const have = new Set(mine.ids);
		for (const id of [...r.matched ?? [], ...fresh.map((t) => t.id)]) if (!have.has(id)) {
			mine.ids.push(id);
			have.add(id);
		}
		store.set("mine", {
			items: all.filter((t) => t.src === "mine").map(({ hay, v, p, ...t }) => t),
			ids: mine.ids
		});
		if (fresh.length && modelReady()) embed(fresh.map((t) => t.text ?? t.name)).then((vs) => vs?.forEach((v, i) => fresh[i].v = v)).catch(() => {});
		if (!quiet) toast(`${(r.matched ?? []).length} matched · ${fresh.length} added on this device`);
		run({
			fly: !quiet,
			scroll: false
		});
		if (!quiet && mine.ids.length) A.setLit(mine.ids);
	}
	function importMenu() {
		if (!IMP) return;
		const m = sheetUI("imp", `<b>${esc(IMP.title)}</b><small>${esc(IMP.hint)}</small>
      <textarea rows="5" placeholder="${esc(IMP.placeholder ?? "")}" aria-label="${esc(IMP.title)}"></textarea><input type="file" accept="${esc(IMP.accept ?? ".csv,.txt")}" aria-label="Or pick a file" /><button class="pcta" data-go-imp>Import</button>`);
		const ta = m.querySelector("textarea"), fi = m.querySelector("input[type=file]");
		setTimeout(() => ta.focus(), 50);
		fi.onchange = async () => {
			const f = fi.files[0];
			if (f) ta.value = await f.text();
		};
		m.querySelector("[data-go-imp]").onclick = () => {
			const v = ta.value.trim();
			if (!v) return;
			m.close();
			buzz();
			try {
				addMine(IMP.parse(v, all));
			} catch (e) {
				toast(e.message);
			}
		};
	}
	addEventListener("dragover", (e) => {
		if (IMP && [...e.dataTransfer?.items ?? []].some((i) => i.kind === "file")) e.preventDefault();
	}, appSig);
	addEventListener("drop", async (e) => {
		const f = IMP && [...e.dataTransfer?.files ?? []].find((x) => /\.(csv|txt)$/i.test(x.name) || x.type.startsWith("text/"));
		if (f) {
			e.preventDefault();
			try {
				addMine(IMP.parse(await f.text(), all));
			} catch (err) {
				toast(err.message);
			}
		}
	}, appSig);
	function forgetMine() {
		all = all.filter((t) => t.src !== "mine");
		byId = new Map(all.map((t) => [t.id, t]));
		mine.ids = [];
		store.set("mine", null);
		for (const k in orgs) delete orgs[k];
		org = orgFor(state.lens);
		atlasIds = "";
		toast("Your list is gone from this device");
		run({ fly: true });
	}
	const mineHTML = () => {
		if (!IMP || isTV) return "";
		const n = mine.ids.length;
		return `<section class="mine"><button class="pcta minecta" data-mine="menu"><i></i><span><b>${n ? `Your list · ${n}` : esc(IMP.cta ?? IMP.title)}</b><small>${esc(n ? "Add more, or play through them" : IMP.ctaSub ?? IMP.hint)}</small></span></button>
      ${n ? `<div class="mpls"><button data-mpl="all">Play your list<small>${n}</small></button><button data-mpl="forget">Forget it</button></div>` : ""}</section>`;
	};
	function playMine(id) {
		if (id === "forget") return forgetMine();
		const ids = mine.ids.filter((x) => byId.has(x));
		if (!ids.length) return;
		state.plist = {
			id: "mine:all",
			name: "Your list",
			ids
		};
		state.radio = null;
		state.queue = "playlist";
		toast("Playing your list");
		select(ids[0], {
			play: true,
			fly: true,
			keepScroll: true
		});
		renderBody(false);
	}
	const mediaUrl = (t) => new URL(t.media.audio, new URL(base, document.baseURI)).href;
	const beatOf = /* @__PURE__ */ new WeakMap();
	function beatAt(time, t) {
		const M = t?.media;
		if (!M) return null;
		let f = beatOf.get(t);
		if (!f) {
			f = M.beats?.at?.length > 1 ? track({
				...M.beats,
				env: M.env,
				fps: M.fps
			}) : (x) => grid(x, { bpm: AD.tempo?.(t) ?? 100 });
			beatOf.set(t, f);
		}
		return f(time);
	}
	const warmEl = new Audio();
	warmEl.muted = true;
	warmEl.preload = "auto";
	function warm(t) {
		if (!t?.media?.audio || t.id === state.sel) return;
		const u = mediaUrl(t);
		if (warmEl.src !== u) {
			warmEl.src = u;
			warmEl.load();
		}
	}
	function select(id, { play = false, fly = false, keepScroll = false, from = null, view = null, tuned = false, deep = false } = {}) {
		const t = byId.get(id);
		if (!t) return;
		if (!tuned && tune && id !== state.sel) tune = null;
		const changed = state.sel !== id;
		state.sel = id;
		A.focusId = id;
		if (from === "library" || from === "similar") {
			state.queue = from;
			state.radio = null;
			state.plist = null;
		} else if (from === null && view) state.queue = "library";
		if (view) state.view = lastView = view;
		if (changed && state.queue !== "similar") reseed();
		if (changed) {
			if (t.media?.audio) {
				audio.src = mediaUrl(t);
				audio.load();
			} else {
				audio.pause();
				audio.removeAttribute("src");
				audio.load();
			}
			paintWave(t);
		}
		if (changed && state.recent[0] !== id) {
			state.recent = remember(state.recent, id);
			store.set("recent", state.recent);
		}
		if (play && t.media?.audio) {
			landAt = performance.now();
			audio.play().catch((e) => {
				if (e.name === "NotAllowedError") toast("Tap ▶ to play");
			});
		}
		if (changed) {
			nbrs = nbr(t, all, 8);
			const top = nbrs[0]?.score || 1;
			A.setLinks(nbrs.length ? id : null, nbrs.map((n) => ({
				id: n.t.id,
				w: Math.max(0, (n.score / top - .6) / .4)
			})));
		}
		if (fly) focusSel();
		A.setPlaying(playState());
		syncCrossLinks();
		renderMetro();
		renderViews();
		if (tuned && tuning) {
			tunePaint = true;
			paintTune();
		} else {
			const st = body.scrollTop;
			renderBody(false);
			if (keepScroll) body.scrollTop = st;
			else body.scrollTop = 0;
		}
		renderPlayer();
		saveHash();
		const snap = snapOnSelect({
			wide: wide(),
			target: sh.target,
			view: state.view,
			briefing: !!AD.briefing,
			play,
			media: MEDIA
		});
		if (snap) sheetTo(snap);
	}
	let landAt = 0;
	function togglePlay() {
		if (!state.sel) {
			const first = result.hits[0]?.t;
			return first && select(first.id, {
				play: true,
				fly: true
			});
		}
		if (!byId.get(state.sel)?.media?.audio) return toast(AD.noMedia ?? "Nothing to play for this one");
		if (audio.paused) {
			landAt = performance.now();
			audio.play().catch(() => {});
		} else audio.pause();
	}
	const radioTrail = [];
	function step(d) {
		if (state.radio && d > 0) {
			const t = radioNext({
				kind: state.radio,
				cur: byId.get(state.sel),
				all: search(all, { keep: keepFn() }).hits.map((h) => h.t),
				byId,
				playedIds,
				neighbours: nbr
			});
			if (t) {
				radioTrail.push(t.id);
				return select(t.id, {
					play: true,
					fly: true,
					keepScroll: true
				});
			}
		}
		if (state.radio && d < 0 && radioTrail.length > 1) {
			radioTrail.pop();
			return select(radioTrail[radioTrail.length - 1], {
				play: true,
				fly: true,
				keepScroll: true
			});
		}
		if (state.plist) {
			const L = state.plist.ids;
			return select(L[(L.indexOf(state.sel) + d + L.length) % L.length], {
				play: true,
				fly: true,
				keepScroll: true
			});
		}
		const list = state.queue === "similar" && simSeed ? [simSeed, ...sim.map((n) => n.t.id)] : result.hits.map((h) => h.t.id);
		const n = list[(list.indexOf(state.sel) + d + list.length) % list.length];
		if (n) select(n, {
			play: true,
			fly: true,
			keepScroll: true
		});
	}
	function renderPlayer() {
		const t = state.sel && byId.get(state.sel), p = $("#player");
		const c = t ? tone(t) : "#5fd3dc";
		if (c !== renderPlayer.c) {
			renderPlayer.c = c;
			p.style.setProperty("--c", c);
			$("#views").style.setProperty("--c", c);
		}
		const pt = $("#pt"), fresh = (t?.id ?? null) !== renderPlayer.id;
		renderPlayer.id = t?.id ?? null;
		if (fresh) nowPlaying(t);
		if (fresh && !reduced && !pt.classList.contains("sw-l") && !pt.classList.contains("sw-r")) {
			pt.classList.remove("in");
			pt.offsetWidth;
			pt.classList.add("in");
		}
		pt.innerHTML = t ? `<b>${esc(t.name)}</b><small>${esc(AD.playerSub?.(t) ?? t.sub ?? "")}</small>` : state.mapFeel && lit ? `<b>${lit.toLocaleString()} ${esc(grp(state.mapFeel)?.name ?? "")}</b><small>${esc(AD.emptyTitle ?? "tap a dot")}</small>` : `<b>${esc(AD.emptyTitle ?? "Tap a dot")}</b><small>${esc(AD.tapHint ?? "to open it")}</small>`;
		$("#pm").innerHTML = t ? (AD.playerMeta?.(t) ?? []).filter(Boolean).map((x, i) => `<span${i === 0 ? " class=\"f\"" : ""}>${i === 0 ? "<i></i>" : ""}${esc(x)}</span>`).join("") + (t.media?.dur ? `<span>${mmss(t.media.dur)}</span>` : "") : `<span>${esc(AD.idleHint ?? "Drag the map to wander · tap a dot to inspect")}</span>`;
		const pp = $("#pp"), paused = audio.paused;
		if (pp) {
			pp.innerHTML = paused ? ICON.play : ICON.pause;
			pp.setAttribute("aria-label", paused ? "Play" : "Pause");
		}
		$("#ph").classList.toggle("on", !!t && state.picks.has(t.id));
		const pdx = $("#pdx");
		if (pdx) {
			pdx.classList.toggle("on", !!t && state.dissect.has(t.id));
			pdx.disabled = !t;
		}
		const pfs = $("#pfs");
		if (pfs) pfs.disabled = !t;
		const lk = t && room.likes[t.id];
		$("#ph").dataset.n = lk ? compact(lk) : "";
		const pr = $("#pr");
		if (pr) {
			pr.classList.toggle("on", !!state.radio);
			pr.title = state.radio ? "Radio on" : "Radio";
		}
	}
	function paintWave(t) {
		const w = $("#wave"), P = t?.media?.peaks;
		if (!w) return;
		if (!P?.length) {
			w.innerHTML = "";
			return;
		}
		const N = P.length;
		let d = "";
		P.forEach((v, i) => {
			const x = i * 160 / N, h = Math.max(.6, v * 10);
			d += `M${x.toFixed(2)} ${(5 - h / 2).toFixed(2)}v${h.toFixed(2)}`;
		});
		w.setAttribute("viewBox", "0 0 160 10");
		w.innerHTML = `<path d="${d}" stroke="currentColor" stroke-width="${(99.2 / N).toFixed(2)}" fill="none"/>`;
	}
	const bar = $("#bar"), thumb = $("#thumb"), tc = $("#tc");
	let scrubK = null;
	const playState = () => {
		const t = state.sel && byId.get(state.sel);
		return t ? {
			id: t.id,
			paused: audio.paused || wait,
			loading: wait && !audio.paused,
			beat: () => beatAt(audio.currentTime, t),
			progress: () => audio.duration ? audio.currentTime / audio.duration : 0
		} : null;
	};
	let pulse$1 = null;
	const restPulse = () => {
		if (pulse$1) for (const el of pulse$1.all) el.style.scale = "";
		pulse$1?.eq[0]?.parentNode.classList.remove("live");
		pulse$1 = null;
	};
	function beatFrame() {
		const t = state.sel && byId.get(state.sel);
		if (!t || reduced) return;
		if (!pulse$1) {
			const G = grpOf(t), dots = [...document.querySelectorAll(`.grp[data-g="${CSS.escape(G)}"] h3 i, .chip[data-g="${CSS.escape(G)}"] i`)], eq = [...body.querySelectorAll(".trk.sel .eq i")];
			pulse$1 = {
				pp: $("#pp") ?? document.createElement("i"),
				dot: $(".brand .dot"),
				dots,
				eq,
				all: [
					$("#pp"),
					$(".brand .dot"),
					...dots,
					...eq
				].filter(Boolean)
			};
			eq[0]?.parentNode.classList.add("live");
		}
		const b = beatAt(audio.currentTime, t);
		if (!b) return;
		const e = Math.exp(-b.ph * 5) * b.acc * (b.e ?? 1), off = Math.exp(-((b.ph + .5) % 1) * 7);
		pulse$1.pp.style.scale = (1 + .06 * e).toFixed(3);
		pulse$1.dot.style.scale = (1 + .4 * e).toFixed(3);
		for (const d of pulse$1.dots) d.style.scale = (1 + .7 * e).toFixed(3);
		const [k, h, a] = pulse$1.eq;
		if (a) {
			k.style.scale = `1 ${(.2 + .8 * Math.exp(-b.ph * 5)).toFixed(3)}`;
			h.style.scale = `1 ${(.2 + .55 * off).toFixed(3)}`;
			a.style.scale = `1 ${(.2 + .8 * e).toFixed(3)}`;
		}
	}
	function tick() {
		if (!bar) return;
		const d = audio.duration, c = scrubK != null && d ? scrubK * d : audio.currentTime;
		const k = d ? c / d : 0;
		bar.style.transform = `scaleX(${k})`;
		thumb.style.transform = `translate3d(${(k * 100).toFixed(2)}%, 0, 0)`;
		const label = `${mmss(c)} / ${mmss(d)}`;
		if (label !== tc.textContent) tc.textContent = label;
		if (!audio.paused) {
			if (!wait) beatFrame();
			requestAnimationFrame(tick);
		}
	}
	let wait = false;
	const syncPlay = () => {
		A.setPlaying(playState());
		renderPlayer();
		$("#pp")?.classList.toggle("wait", wait && !audio.paused);
		if (audio.paused || wait) restPulse();
		const r = body.querySelector(".trk.sel");
		if (r) {
			const on = !audio.paused && !wait;
			r.classList.toggle("playing", on);
			r.classList.toggle("wait", wait && !audio.paused);
			r.querySelector(".pl").innerHTML = on ? `<span class="eq"><i></i><i></i><i></i></span>` : wait && !audio.paused ? `<span class="ld"></span>` : ICON.play;
		}
		tick();
	};
	const meter = streamMeter(streamed), metered = () => state.sel && meter.time(state.sel, audio.currentTime, audio.duration, !audio.paused);
	audio.addEventListener("timeupdate", metered);
	audio.addEventListener("pause", metered);
	audio.addEventListener("play", () => {
		if (state.sel) {
			playedIds.add(state.sel);
			meter.time(state.sel, audio.currentTime, audio.duration, true);
		}
		pulse();
	});
	audio.addEventListener("pause", () => pulse());
	audio.addEventListener("play", syncPlay);
	audio.addEventListener("pause", syncPlay);
	audio.addEventListener("loadedmetadata", tick);
	audio.addEventListener("ended", () => {
		metered();
		meter.reset();
		onEnded(() => step(1));
	});
	for (const k of [
		"play",
		"pause",
		"seeked",
		"loadstart"
	]) audio.addEventListener(k, () => heard(k));
	let deadRun = 0;
	audio.addEventListener("error", () => {
		wait = false;
		landAt = 0;
		if (!audio.getAttribute("src") || !state.sel) return;
		haptic("error");
		if ((state.radio || state.plist) && ++deadRun <= 5) {
			toast("Skipped one that won't play here", 2500);
			return step(1);
		}
		toast("This one won't play here", 4e3);
		syncPlay();
	});
	audio.addEventListener("playing", () => {
		deadRun = 0;
	});
	audio.addEventListener("play", () => {
		wait = audio.readyState < 3;
		if (wait) syncPlay();
	});
	audio.addEventListener("waiting", () => {
		if (!audio.paused) {
			wait = true;
			syncPlay();
		}
	});
	audio.addEventListener("playing", () => {
		wait = false;
		if (landAt) {
			haptic("land");
			landAt = 0;
		}
		syncPlay();
	});
	audio.addEventListener("pause", () => {
		wait = false;
		landAt = 0;
	});
	const onTap = (s, f) => {
		const el = $(s);
		if (el) el.onclick = (e) => {
			e.stopPropagation();
			f(e);
		};
	};
	onTap("#pp", () => {
		if (!audio.paused) haptic("touch");
		togglePlay();
	});
	onTap("#pn", () => step(1));
	onTap("#pv", () => step(-1));
	$("#ph").onclick = (e) => {
		e.stopPropagation();
		if (state.sel) pick(state.sel);
	};
	$("#pdx") && ($("#pdx").onclick = (e) => {
		e.stopPropagation();
		if (state.sel) toggleDissect(state.sel);
	});
	$("#pfs") && ($("#pfs").onclick = (e) => {
		e.stopPropagation();
		if (state.sel) openLightbox(state.sel);
	});
	$("#ps").onclick = (e) => {
		e.stopPropagation();
		shareLink();
	};
	onTap("#pr", () => startRadio(state.radio ?? "ear"));
	onTap("#pc", () => {
		buzz();
		castMenu();
	});
	$("#live").onclick = () => {
		buzz();
		setView("community");
	};
	{
		const mb = $("#motion"), on = store.get("motion", true) !== false;
		const set = (v) => {
			A.setMotion(v);
			mb.setAttribute("aria-pressed", String(v));
			store.set("motion", !!v);
		};
		set(on);
		mb.hidden = reduced || CMD_MENU;
		mb.onclick = () => {
			const v = !A.motion;
			set(v);
			haptic("select");
			toast(v ? "Motion on · labels hide while the map moves" : "Motion off · labels stay");
		};
	}
	body.addEventListener("submit", async (e) => {
		if (e.target.id !== "pub") return;
		e.preventDefault();
		const name = $("#pubname").value.trim();
		if (!name || !state.picks.size) return toast("Name it first");
		try {
			const id = await publish(name, [...state.picks]);
			buzz();
			toast(`Published “${name}”`);
			state.plist = null;
			renderBody(false);
			history.replaceState(null, "", location.pathname + location.search + "#pl=" + id);
		} catch (err) {
			toast(err.message === "limit" ? "20 lists per person" : "Couldn't publish right now");
		}
	});
	{
		const sc = $(".scrub") ?? document.createElement("div");
		let on = false, lastBucket = -1, lastX = 0, lastAt = 0;
		if (!sc.isConnected) sc.innerHTML = `<div class="track"></div>`;
		const tr = sc.querySelector(".track"), at = (e) => {
			const r = tr.getBoundingClientRect();
			const k = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
			scrubK = k;
			const now = performance.now(), vel = lastAt ? Math.min(1, Math.abs(e.clientX - lastX) / Math.max(16, now - lastAt) / 1.4) : 0;
			lastX = e.clientX;
			lastAt = now;
			const bucket = Math.round(k * 20);
			if (bucket !== lastBucket) {
				lastBucket = bucket;
				haptic(bucket % 5 === 0 ? "detent" : "micro", {
					velocity: vel,
					pitch: .8 + k * .45
				});
			}
			tick();
		};
		sc.addEventListener("pointerdown", (e) => {
			e.stopPropagation();
			on = true;
			lastBucket = -1;
			lastX = e.clientX;
			lastAt = performance.now();
			try {
				sc.setPointerCapture(e.pointerId);
			} catch {}
			sc.classList.add("on");
			haptic("touch");
			at(e);
		});
		sc.addEventListener("pointermove", (e) => on && at(e));
		const off = (e) => {
			if (on && e.type === "pointerup" && audio.duration) {
				audio.currentTime = scrubK * audio.duration;
				haptic("land");
			}
			on = false;
			scrubK = null;
			lastBucket = -1;
			sc.classList.remove("on");
			tick();
		};
		sc.addEventListener("pointerup", off);
		sc.addEventListener("pointercancel", off);
	}
	addEventListener("keydown", (e) => {
		if (e.target === q || e.target.closest?.("textarea, input, select")) return;
		if (sm.open) {
			if (e.key === "Escape") {
				e.preventDefault();
				if (sm.panel !== "root") setMenuPanel("root");
				else closeSort(true);
				return;
			}
			if (e.key === "ArrowLeft" && sm.panel !== "root") {
				e.preventDefault();
				setMenuPanel("root");
				return;
			}
			if (e.key === "ArrowDown" || e.key === "ArrowUp") {
				const btns = [...(sortMenu.querySelector(sm.panel === "root" ? ".sm-root" : ".sm-sub") ?? sortMenu).querySelectorAll("button:not([disabled])")];
				if (btns.length) {
					e.preventDefault();
					const i = btns.indexOf(document.activeElement);
					btns[e.key === "ArrowDown" ? i < 0 ? 0 : (i + 1) % btns.length : i < 0 ? btns.length - 1 : (i - 1 + btns.length) % btns.length]?.focus();
					return;
				}
			}
		}
		if (e.key === "/") {
			e.preventDefault();
			q.focus();
		}
		if (e.key === " " && MEDIA) {
			e.preventDefault();
			togglePlay();
		}
		if (e.key === "t" && AD.themes !== false && AD.themes != null) setTheme(state.theme === "dark" ? "light" : "dark");
		if (e.key === "1" && LAYOUTS.includes("radial")) setLayout("radial");
		if (e.key === "2" && LAYOUTS.includes("tree")) setLayout("tree");
		if (e.key === "3" && LAYOUTS.includes("wall")) setLayout("wall");
		if (e.key === "d" && AD.dissect && state.sel) toggleDissect(state.sel);
		if (e.key === "f" && AD.lightbox && state.sel) openLightbox(state.sel);
		if (e.key === "ArrowDown" || e.key === "j") step(1);
		if (e.key === "ArrowUp" || e.key === "k") step(-1);
		if (e.key === "ArrowRight" && audio.duration) audio.currentTime = Math.min(audio.duration, audio.currentTime + 5);
		if (e.key === "ArrowLeft") audio.currentTime = Math.max(0, audio.currentTime - 5);
		if (e.key === "Escape") {
			A.fitAll(650);
			showNode(null);
			renderMetro(A.graph.root);
		}
	}, appSig);
	const pretty = !!document.querySelector("base[href='/']") && !!AD.pretty;
	let slugs = {
		bySlug: /* @__PURE__ */ new Map(),
		byId: /* @__PURE__ */ new Map()
	};
	const prettyOn = () => pretty && !share?.base;
	const hashOpts = {
		defaultLens: "path",
		defaultView: HOME,
		defaultBrowse: "groups",
		defaultLayout: DEF_LAYOUT
	};
	const hashOf = () => encode$1({
		...state,
		picks: state.picksOnly || sharedPicks ? state.picks : /* @__PURE__ */ new Set(),
		plist: state.plist
	}, {
		...hashOpts,
		selInPath: prettyOn() && !!slugs.byId.get(state.sel)
	});
	let hashT = 0, sharedPicks = false;
	function saveHash() {
		clearTimeout(hashT);
		hashT = setTimeout(() => {
			const h = hashOf();
			history.replaceState(null, "", urlPath() + location.search + (h ? "#" + h : ""));
		}, 250);
	}
	function urlPath() {
		if (!prettyOn()) return location.pathname;
		if (party.on) return "/room/" + party.room;
		const s = state.sel && slugs.byId.get(state.sel);
		return s ? `/${AD.pretty}/${s}` : "/";
	}
	const appLink = () => prettyOn() ? location.origin + "/" : share?.base ?? location.origin + location.pathname;
	const itemLink = (t) => prettyOn() ? `${location.origin}/${AD.pretty}/${slugs.byId.get(t.id)}` : appLink() + "#t=" + encodeURIComponent(t.id);
	const itemHref = (id) => {
		if (!byId.get(id)) return null;
		const sl = prettyOn() && slugs.byId.get(id);
		return sl ? `/${AD.pretty}/${sl}` : "#t=" + encodeURIComponent(id);
	};
	const picksLink = () => appLink() + "#p=" + [...state.picks].map(encodeURIComponent).join(",");
	const roomLink = (code) => prettyOn() ? `${location.origin}/room/${code}` : appLink() + "#room=" + code;
	const hashSpec = () => ({
		lenses: LENSES.map((L) => L.id),
		views: VIEWS,
		browse: MODES.map(([id]) => id),
		layouts: LAYOUTS,
		item: (id) => byId.has(id),
		pin: (id) => (AD.pins ?? []).some((P) => P.id === id),
		facet: (id) => FACETS.some((f) => f.id === id),
		project: (id) => projectList().some((p) => p.id === id)
	});
	function readHash() {
		const raw = location.hash;
		const pm = /^#project:([^&]+)$/.exec(raw);
		if (pm) {
			const pid = decodeURIComponent(pm[1]);
			if (projectList().some((p) => p.id === pid)) state.project = pid;
		}
		const h = decode(raw, hashSpec());
		q.value = h.q;
		state.gs = h.gs;
		state.pins = h.pins;
		if (h.lens) state.lens = h.lens;
		if (h.view) state.view = h.view;
		if (h.browse) state.browse = h.browse;
		if (h.open) state.open = h.open;
		if (h.layout) state.layout = h.layout;
		if (h.facet) state.facet = h.facet;
		if (h.project) state.project = h.project;
		if (h.libMode) state.libMode = h.libMode;
		if (h.dissect?.length) state.dissect = new Set(h.dissect);
		if (h.picks.length) {
			h.picks.forEach((id) => state.picks.add(id));
			state.picksOnly = true;
			sharedPicks = true;
			toast(`${h.picks.length} shared ${noun(h.picks.length)} · showing them; tap ${PICKS.label} for everything`);
		}
		pendingPlist = h.plist;
		pendingRoom = h.room;
		const p = readPath(location.pathname, AD.pretty ?? "item");
		if (p?.kind === "room") pendingRoom = p.k;
		if (p?.kind === "playlist") pendingPlist = p.k;
		if (p?.kind === "item") return slugs.bySlug.get(p.k)?.id ?? h.sel;
		return h.sel;
	}
	let pendingPlist = null, pendingRoom = null;
	addEventListener("hashchange", () => {
		const id = decode(location.hash, hashSpec()).sel;
		if (id && id !== state.sel && byId.has(id)) select(id, {
			fly: true,
			view: "track",
			deep: true
		});
	}, appSig);
	const qr = (text) => renderSVG(text, {
		border: 2,
		pixelSize: 8,
		whiteColor: "#ece8df",
		blackColor: "#0d1112"
	});
	const bare = (u) => u.replace(/^https?:\/\//, "");
	function shareLink() {
		const t = state.sel && byId.get(state.sel), url = t ? itemLink(t) : appLink(), title = t ? `${t.name} · ${AD.title}` : AD.title;
		buzz();
		const m = sheetUI("share", `
      <div class="shq" aria-label="QR code for the link">${qr(url)}</div>
      <div class="shn"><b>${esc(t ? t.name : AD.title)}</b><small>${esc(t ? t.sub ?? "" : `${all.length.toLocaleString()} ${NOUN[1]}`)}</small></div>
      <button class="shu" data-a="copy" title="Copy link">${esc(bare(url))}</button>
      <div class="sha"><button data-a="copy">Copy link</button>${navigator.share ? `<button data-a="send">Share…</button>` : ""}${state.picks.size ? `<button data-a="picks">Share your ${state.picks.size} ♥</button>` : ""}</div>
      ${online() ? `<button class="pcta" data-a="party"><i></i><span><b>${party.on ? `Room ${party.room.toUpperCase()} · invite` : "Listen together"}</b><small>${party.on ? `${party.peers} in sync` : "Every phone in the room plays this in sync"}</small></span></button>` : ""}`);
		m.onclick = async (e) => {
			const a = e.target.closest("[data-a]")?.dataset.a;
			if (!a) return;
			buzz();
			if (a === "copy") {
				await copy(url);
				toast(t ? `Link to “${t.name}” copied` : "Link copied");
				m.close();
			}
			if (a === "send") {
				m.close();
				sendLink(url, title, "Link");
			}
			if (a === "picks") {
				const u = picksLink();
				m.querySelector(".shq").innerHTML = qr(u);
				m.querySelector(".shu").textContent = bare(u);
				await copy(u);
				toast(`Link to your ${state.picks.size} ♥ copied`);
			}
			if (a === "party") {
				if (!party.on) await startParty(rid());
				roomSheet();
			}
		};
	}
	const partyHooks = {
		sid,
		audio,
		current: () => state.sel,
		apply: (st) => {
			if (byId.has(st.t)) select(st.t, {
				play: st.playing,
				fly: true,
				keepScroll: true
			});
		},
		onChange: () => renderParty(),
		blocked: () => toast("Tap ▶ to hear the room", 4e3)
	};
	async function startParty(code) {
		try {
			await join(code, partyHooks);
			haptic("keep");
			saveHash();
			renderParty();
		} catch {
			toast("Couldn't reach the room right now");
		}
	}
	function renderParty() {
		let b = $("#party");
		if (!b) {
			b = document.createElement("button");
			b.id = "party";
			b.className = "live party";
			b.setAttribute("aria-label", "Listen together room");
			$(".row1").insertBefore(b, $("#live"));
			b.onclick = () => {
				buzz();
				roomSheet();
			};
		}
		b.hidden = !party.on;
		if (party.on) b.innerHTML = `<i></i><b>${party.room.toUpperCase()}</b><span class="sep"></span>${party.peers}`;
		const rs = document.querySelector(".shm.room .shs");
		if (rs) rs.textContent = roomStatus();
	}
	const roomStatus = () => {
		const d = drift();
		return `${party.peers} in the room${d != null && !audio.paused ? ` · this one within ${d} ms` : ""}`;
	};
	function roomSheet() {
		if (!party.on) return;
		const url = roomLink(party.room), code = party.room.toUpperCase();
		const m = sheetUI("room", `<div class="sht">Listen together</div><div class="shq" aria-label="QR code to join">${qr(url)}</div><div class="rcode">${code.slice(0, 3)}<span>${code.slice(3)}</span></div><p class="shs">${roomStatus()}</p>
      <label class="nudge"><span>Speaker delay</span><input type="range" min="-300" max="300" step="10" value="${party.nudge}" /><output>${party.nudge > 0 ? "+" : ""}${party.nudge} ms</output></label>
      <div class="sha"><button data-a="copy">Copy invite</button>${navigator.share ? `<button data-a="send">Share…</button>` : ""}<button data-a="leave" class="ghost">Leave</button></div>`);
		const r = m.querySelector("input"), o = m.querySelector("output");
		r.oninput = () => {
			const v = +r.value;
			o.textContent = `${v > 0 ? "+" : ""}${v} ms`;
			setNudge(v);
		};
		const live = setInterval(() => {
			if (!m.isConnected) return clearInterval(live);
			renderParty();
		}, 1e3);
		m.onclick = async (e) => {
			const a = e.target.closest("[data-a]")?.dataset.a;
			if (!a) return;
			buzz();
			if (a === "copy") {
				await copy(url);
				toast(`Invite to room ${code} copied`);
			}
			if (a === "send") sendLink(url, `Listen together · ${AD.title} room ${code}`, "Invite");
			if (a === "leave") {
				leave();
				m.close();
				saveHash();
				toast("Left the room");
			}
		};
	}
	function joinPrompt(code) {
		const m = sheetUI("join", `<div class="sht">Listen together</div><div class="rcode">${code.slice(0, 3).toUpperCase()}<span>${code.slice(3).toUpperCase()}</span></div><p class="shs">Join and this device plays the same thing in sync.</p><div class="sha"><button data-a="join" class="go">Join the room</button><button data-a="no" class="ghost">Not now</button></div>`);
		m.onclick = async (e) => {
			const a = e.target.closest("[data-a]")?.dataset.a;
			if (!a) return;
			buzz();
			m.close();
			if (a === "join") await startParty(code);
			else saveHash();
		};
	}
	const castNote = () => ({
		ready: "Picks a Cast screen",
		none: "Cast isn't available in this browser"
	})[castSDKState()] ?? (window.chrome ? "Loading Cast…" : "Needs Chrome");
	function castMenu() {
		if (!online()) return toast("Casting needs the shared relay, which isn't deployed for this site");
		if (send.on) {
			stop();
			return toast("Stopped casting");
		}
		const m = document.createElement("div");
		m.className = "castmenu";
		m.innerHTML = `<div class="cm"><b>Play on a TV</b><button data-c="google" ${castSDKReady() ? "" : "disabled"}><i>⌁</i><span>Chromecast · Google TV<small>${castNote()}</small></span></button></div>`;
		document.body.append(m);
		requestAnimationFrame(() => m.classList.add("on"));
		const close = () => {
			m.classList.remove("on");
			setTimeout(() => m.remove(), 250);
		};
		m.onclick = (e) => {
			const b = e.target.closest("button");
			if (!b && e.target !== m) return;
			close();
			if (!b) return;
			buzz();
			if (b.dataset.c === "google") castGoogle();
		};
	}
	function nowPlaying(t) {
		if (!t || !window.MediaMetadata || !navigator.mediaSession) return;
		navigator.mediaSession.metadata = new MediaMetadata({
			title: t.name,
			artist: t.sub ?? "",
			album: AD.title,
			artwork: AD.icon ? [{
				src: new URL(AD.icon, document.baseURI).href,
				sizes: "512x512",
				type: "image/png"
			}] : []
		});
	}
	if ("mediaSession" in navigator) {
		const ms = navigator.mediaSession, on = (a, f) => {
			try {
				ms.setActionHandler(a, f);
			} catch {}
		};
		on("play", () => audio.play().catch(() => {}));
		on("pause", () => audio.pause());
		on("nexttrack", () => step(1));
		on("previoustrack", () => step(-1));
	}
	function tvApply(cmd, cage) {
		audio.muted = !!cmd.mute;
		if (cmd.t && cmd.t !== state.sel && byId.has(cmd.t)) select(cmd.t, {
			fly: true,
			view: "track"
		});
		const pos = (cmd.pos ?? 0) + (cmd.playing ? cage / 1e3 : 0), go = () => {
			if (isFinite(pos) && Math.abs(audio.currentTime - pos) > 1.5) audio.currentTime = pos;
		};
		if (audio.readyState >= 1) go();
		else audio.addEventListener("loadedmetadata", go, { once: true });
		if (cmd.playing) audio.play().catch(() => {});
		else audio.pause();
	}
	if (isTV) document.documentElement.classList.add("tv", "tv-" + tvKind);
	observeRO(() => {
		measureGeo();
		if (!wide() && !sh.drag) sheetTo(sh.target);
		atlasRefit();
	}, $(".top"), $(".dock"), rail);
	observeRO(() => fitSubs(), body);
	observeRO(() => {
		measureGeo();
		if (!wide() && !sh.drag && !sh.raf) sh.raf = requestAnimationFrame(sheetStep);
	}, $("#player"));
	addEventListener("resize", () => {
		measureGeo();
		if (!wide()) {
			sh.y = snaps()[sh.target];
			setSheetY(sh.y);
		} else sheet.style.transform = rail.style.transform = "";
		atlasRefit();
	}, appSig);
	if (!isTV && matchMedia("(pointer: coarse)").matches && !matchMedia("(display-mode: fullscreen), (display-mode: standalone)").matches && document.documentElement.requestFullscreen && AD.fullscreenHint !== false) {
		const off = () => store.get("fs", "") === "no", FSH_MS = 3500;
		const fsHint = (delay, armNow) => {
			if (off() || document.fullscreenElement || $(".fsh")) return;
			const hint = document.createElement("div");
			hint.className = "fsh";
			hint.innerHTML = `<span>Tap anywhere to go fullscreen</span><button type="button">Never mind</button>`;
			document.body.append(hint);
			const done = () => {
				removeEventListener("click", go, true);
				removeEventListener("pointerup", go, true);
				hint.classList.remove("on");
				setTimeout(() => hint.remove(), 400);
			};
			const go = (e) => {
				if (hint.contains(e.target)) return;
				done();
				if (!document.fullscreenElement) document.documentElement.requestFullscreen({ navigationUI: "hide" }).catch(() => {});
			};
			hint.querySelector("button").onclick = (e) => {
				e.stopPropagation();
				buzz();
				store.set("fs", "no");
				done();
			};
			setTimeout(() => {
				if (!hint.isConnected) return;
				const a = $(".top").getBoundingClientRect().bottom, z = rail.getBoundingClientRect().top;
				hint.style.top = `${Math.round((a + z) / 2 - hint.offsetHeight / 2)}px`;
				hint.classList.add("on");
				if (!armNow) arm();
				setTimeout(() => {
					hint.classList.remove("on");
					setTimeout(() => hint.remove(), 400);
				}, FSH_MS);
			}, delay);
			const arm = () => {
				addEventListener("click", go, true);
				addEventListener("pointerup", go, true);
			};
			if (armNow) arm();
		};
		fsHint(700, true);
	}
	measureGeo();
	sheetPointer();
	setTheme(state.theme);
	sh.y = innerHeight;
	sheetTo("peek");
	const cat = typeof AD.data === "function" ? await AD.data({
		base,
		root
	}) : await fetch(new URL(AD.data ?? "data/atlas.json", new URL(base, document.baseURI)).href).then((r) => {
		if (!r.ok) throw new Error(`${AD.data} ${r.status}`);
		return r.json();
	}).catch((e) => {
		body.innerHTML = `<div class="empty">Could not load the data (${esc(e.message)}).</div>`;
		throw e;
	});
	if (cat.projects) projects = cat.projects;
	const ierr = validateItems(cat.items, AD);
	if (ierr.length) console.warn("atlas items:", ierr.slice(0, 10));
	const vecBuf = AD.vectors ? await fetch(new URL(AD.vectors, new URL(base, document.baseURI)).href).then((r) => r.ok ? r.arrayBuffer() : null).catch(() => null) : null;
	const dim = cat.dim ?? 384;
	share = await fetch(new URL("share.json", new URL(base, document.baseURI)).href).then((r) => r.ok ? r.json() : null).catch(() => null);
	all = cat.items.map((t) => prepHay(t, hayFn));
	hasVectors = attachVectors(all, vecBuf, dim) > 0;
	if (!hasVectors && AD.embedMissing === false && ai) ai.hidden = true;
	const kept = store.get("mine", null);
	if (kept?.items?.length) for (const t of kept.items) all.push(prepHay({
		...t,
		src: "mine"
	}, hayFn));
	mine.ids = (kept?.ids ?? []).filter(Boolean);
	byId = new Map(all.map((t) => [t.id, t]));
	mine.ids = mine.ids.filter((id) => byId.has(id));
	slugs = slugIndex(all.filter((t) => t.src !== "mine"), AD.slug);
	measure(all, AD);
	$("#count").textContent = all.length.toLocaleString();
	await document.fonts?.ready;
	org = orgFor("path");
	A.setTracks(all, org);
	A.fitAll(1);
	const t0 = readHash(), v0 = state.view;
	if (state.layout !== A.layoutMode) setLayout(state.layout, false);
	if (state.facet) setFacet(state.facet, false);
	setLens(state.lens, false);
	await run({ fly: !!(state.q || keepFn() || state.picksOnly) });
	if (t0 && byId.has(t0)) select(t0, {
		fly: true,
		view: v0 === HOME || v0 === "library" ? "track" : v0,
		deep: true
	});
	else renderViews();
	syncCrossLinks();
	renderMetro();
	if (state.q) warmModel();
	else if (!isTV && !matchMedia("(pointer: coarse)").matches && hasVectors) setTimeout(warmModel, 2500);
	renderPlayer();
	if (online()) {
		if (isTV) receive({
			sid,
			audio,
			current: () => state.sel,
			apply: tvApply,
			next: () => step(1),
			onStatus: () => {}
		});
		else attach({
			sid,
			audio,
			mute: (k, on) => {
				audio.muted = on;
			},
			current: () => state.sel,
			follow: () => {},
			toast,
			haptic,
			onChange: () => $("#pc")?.classList.toggle("on", send.on)
		});
		if (!isTV && pendingRoom && /^[a-z0-9]{6}$/i.test(pendingRoom)) joinPrompt(pendingRoom.toLowerCase());
		join$1(() => ({
			track: state.sel,
			playing: !audio.paused
		})).then(async () => {
			const back = await syncLikes(new Set(store.get("picks", [])));
			if (back.length) {
				back.forEach((id) => state.picks.add(id));
				store.set("picks", [...state.picks]);
				renderChips();
			}
			renderBody(false);
		});
	}
	function destroy() {
		appAC.abort();
		for (const ro of appROs) ro.disconnect();
		appROs.length = 0;
		clearTimeout(hashT);
		clearTimeout(tuneT);
		if (sh.raf) {
			cancelAnimationFrame(sh.raf);
			sh.raf = 0;
		}
		try {
			audio.pause();
		} catch {}
		A.destroy();
		if (window.__atlas === api) delete window.__atlas;
	}
	const api = {
		A,
		state,
		adapter: AD,
		get all() {
			return all;
		},
		get result() {
			return result;
		},
		audio,
		select,
		run,
		setView,
		setLens,
		setLayout,
		setTheme,
		setFacet,
		setProject,
		toggleDissect,
		clearDissect,
		openLightbox,
		setLibMode,
		openSort,
		closeSort,
		setMenuPanel,
		sheetTo,
		modelReady,
		addMine,
		startRadio,
		toggleLane,
		destroy
	};
	window.__atlas = api;
	return api;
}
// src/desk/board/atlas/lens-entry.ts
var eng = null;
var poll = 0;
var last = null;
var gen = 0;
var lens = {
	ready: false,
	api: () => eng,
	async mount(p) {
		const my = ++gen;
		lens.destroy();
		document.body.innerHTML = "";
		const adapter = buildLensAdapter({
			input: p.input,
			all: p.all,
			links: p.links,
			groups: p.groups,
			title: p.title,
			haptic
		});
		const items = buildLensItems(p.input, p.links);
		const api = await createAtlasApp({
			root: document.body,
			adapter: {
				...adapter,
				data: async () => ({ items })
			}
		});
		if (my !== gen) {
			api.destroy();
			return;
		}
		eng = api;
		last = null;
		lens.ready = true;
		if (p.sel && items.some((i) => i.id === p.sel)) api.select(p.sel, {
			fly: true,
			view: "track"
		});
		last = api.state.sel;
		poll = window.setInterval(() => {
			const s = eng?.state.sel ?? null;
			if (s !== last) {
				last = s;
				p.onSelect(s);
			}
		}, 120);
	},
	select(id) {
		if (!eng || id === (eng.state.sel ?? null)) return;
		last = id;
		if (id) eng.select(id, {
			fly: true,
			view: "track"
		});
		else {
			eng.A.setLit(null);
			eng.A.setCrossLinks(null);
			eng.A.fitAll(650);
			eng.sheetTo("peek");
		}
	},
	destroy() {
		clearInterval(poll);
		try {
			eng?.destroy();
		} catch {}
		eng = null;
		lens.ready = false;
	}
};
window.__boardLens = lens;
window.dispatchEvent(new Event("board-lens-ready"));
