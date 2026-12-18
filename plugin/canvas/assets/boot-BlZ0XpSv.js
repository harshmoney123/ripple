const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/glb-Bj3R6tUp.js","assets/rolldown-runtime-nwr4M8im.js","assets/auth-CS1Z3fw7.js","assets/index-Dt98jng6.js","assets/modulepreload-polyfill-DIeKMq_K.js","assets/index-BR4qiAL9.css","assets/Rift-CH1cD_3_.js","assets/jarvis-DrtkHHXa.js","assets/CameraOverlay-DtFrG8_O.js","assets/CameraOverlay-DSabYR6U.css","assets/BoardApp-CnhDu-Hi.js","assets/adapter-Dp7LpBPQ.js","assets/adapter-ylhOHsOp.css","assets/BoardApp-6h-f0wHT.css","assets/Stage-BAdyT7wH.js","assets/Stage-h5ONc-xc.css"])))=>i.map(i=>d[i]);
import { r as __toESM } from "./rolldown-runtime-nwr4M8im.js";
import { a as stored, f as require_jsx_runtime, h as require_react, o as withT, p as require_client, r as initToken, t as currentToken } from "./auth-CS1Z3fw7.js";
import { c as strokePath, l as AppCardNode, n as servedByReview, o as Sequencer, s as parseEnvelope, t as __vitePreload, u as CARD_CSP } from "./index-Dt98jng6.js";
// src/desk/voiceBridge.ts
var import_client = require_client();
var import_jsx_runtime = require_jsx_runtime();
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var VOICE_WS = "ws-voice";
var norm$1 = (s) => s.toLowerCase().replace(/[^a-z0-9#]+/g, " ").trim();
/** Spoken names for HQ's fixed windows ("open agent logs" -> the transcript reader). */
var ALIASES = [
	[/\b(agent )?logs?\b|\btranscripts?\b|\breader\b/, "hq-reader"],
	[/\bchats?\b|\binbox\b/, "hq-inbox"],
	[/\bprs?\b|\bpull requests?\b|\bshipyard\b/, "hq-shipyard"],
	[/\bfinish( line)?\b|\battention\b|\bneeds you\b/, "hq-finish"],
	[/\bpulse\b|\bright now\b/, "hq-pulse"],
	[/\bstreams?\b|\btracks?\b/, "hq-streams"],
	[/\bboards?\b/, "hq-boards"]
];
/** "PR 26", "elements PR 12", "pr:kvnloo/ripple#26", a github url -> repo + number. Mirrors server/voice.ts parsePrRef. */
function prRef(target = "", url = "") {
	const m = /github\.com\/([\w.-]+\/[\w.-]+)\/pull\/(\d+)/i.exec(url) ?? /github\.com\/([\w.-]+\/[\w.-]+)\/pull\/(\d+)/i.exec(target) ?? /^(?:pr:)?([\w.-]+\/[\w.-]+)#(\d+)$/i.exec(target.trim());
	if (m) return {
		repo: m[1],
		number: Number(m[2])
	};
	const s = /^(?:pr:)?([\w.-]+)#(\d+)$/i.exec(target.trim());
	if (s) return {
		repo: `kvnloo/${s[1]}`,
		number: Number(s[2])
	};
	const w = /(?:([\w.-]+)\s+)?(?:pr|pull request)\s*#?\s*(\d+)\b/i.exec(target);
	if (w) return {
		repo: w[1] && !/^(the|open|show|put|on|to|focus|diff)$/i.test(w[1]) ? `kvnloo/${w[1].toLowerCase()}` : "kvnloo/ripple",
		number: Number(w[2])
	};
	return null;
}
/** Find a window by id, spoken alias, HQ view, or title words. */
function findWindow(board, target) {
	const t = target.trim();
	if (!t) return void 0;
	const byId = board.windows[t] ?? board.windows[t.replace(/^(card|win|window):/, "")];
	if (byId) return byId;
	const n = norm$1(t);
	const wins = Object.values(board.windows);
	const pr = prRef(t);
	if (pr) {
		const hit = wins.find((w) => w.id === prWinId(pr.repo, pr.number, "pr") || w.id === prWinId(pr.repo, pr.number, "diff"));
		if (hit) return hit;
	}
	for (const [re, id] of ALIASES) if (re.test(n) && board.windows[id]) return board.windows[id];
	const hv = wins.find((w) => typeof w.props?.hqView === "string" && norm$1(String(w.props.hqView)) === n);
	if (hv) return hv;
	const words = n.split(" ").filter((x) => x.length > 1 && ![
		"the",
		"on",
		"ripple",
		"card",
		"window",
		"show",
		"open"
	].includes(x));
	if (!words.length) return void 0;
	let best;
	for (const w of wins) {
		const title = norm$1(`${w.title} ${w.src ?? ""}`);
		const score = words.filter((x) => title.includes(x)).length / words.length;
		if (score > (best?.score ?? 0)) best = {
			w,
			score
		};
	}
	return best && best.score >= .5 ? best.w : void 0;
}
var prWinId = (repo, n, kind) => `voice-${kind}-${repo.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-${n}`;
var wsIndex$1 = (board, winId) => board.workspaces.findIndex((w) => w.order.includes(winId));
/** Go to the window's workspace, focus it, fill the screen with it. */
function show(board, id) {
	const i = wsIndex$1(board, id);
	return [
		...i >= 0 ? [{
			t: "goto",
			ws: i + 1
		}] : [],
		{
			t: "focus",
			to: { id }
		},
		{
			t: "view",
			to: "window"
		}
	];
}
/** Put a new window in the Voice workspace (made on first use) and show it; an existing one is just shown. */
function pin(board, win) {
	if (board.windows[win.id]) return show(board, win.id);
	const has = board.workspaces.some((w) => w.id === VOICE_WS);
	const n = board.workspaces.length;
	return [
		...has ? [] : [{
			t: "newWorkspace",
			id: VOICE_WS,
			name: "Voice",
			kind: "review",
			layout: "master-stack"
		}],
		{
			t: "goto",
			ws: has ? board.workspaces.findIndex((w) => w.id === VOICE_WS) + 1 : n + 1
		},
		{
			t: "open",
			win,
			ws: VOICE_WS
		},
		{
			t: "focus",
			to: { id: win.id }
		},
		{
			t: "view",
			to: "window"
		}
	];
}
var KIND_BY_EXT = {
	png: "image",
	jpg: "image",
	jpeg: "image",
	webp: "image",
	gif: "image",
	svg: "image",
	mp4: "video",
	webm: "video",
	mov: "video",
	pdf: "pdf",
	md: "markdown",
	glb: "glb",
	mp3: "audio",
	ts: "code",
	tsx: "code",
	py: "code",
	json: "code",
	txt: "code",
	diff: "code",
	patch: "code"
};
function artifactWin(url, title) {
	const ext = /\.([a-z0-9]+)(?:[?#].*)?$/i.exec(url)?.[1]?.toLowerCase() ?? "";
	const kind = KIND_BY_EXT[ext] ?? "web";
	return {
		id: `voice-pin-${url.replace(/^https?:\/\//, "").replace(/[^a-z0-9]+/gi, "-").toLowerCase().slice(-48)}`,
		kind,
		title: title ?? url.split("/").filter(Boolean).pop() ?? url,
		src: url,
		props: kind === "code" ? { lang: ext === "patch" ? "diff" : ext } : {}
	};
}
/**
* Pure: one voice verb -> canvas-wm commands (+ the sentence to speak). `boards` are the saved boards
* (GET /api/boards) plus the seeds, for switch_board.
*/
function planVoiceCommand(c, board, boards = []) {
	const no = (said) => ({
		ok: false,
		commands: [],
		said
	});
	switch (c.verb) {
		case "zoom": {
			const to = c.level === "overview" ? "overview" : c.level === "detail" ? "window" : "workspace";
			const w = c.target && c.level !== "overview" ? findWindow(board, c.target) : void 0;
			if (c.target && c.level !== "overview" && !w) return no(`I couldn't find ${c.target} on this board.`);
			if (w) return {
				ok: true,
				commands: [...show(board, w.id).slice(0, -1), {
					t: "view",
					to
				}],
				said: `Zoomed into ${w.title}.`
			};
			return {
				ok: true,
				commands: [{
					t: "view",
					to
				}],
				said: c.level === "overview" ? "Zoomed out to everything." : c.level === "detail" ? "Zoomed into the focused card." : "Fitted the workspace."
			};
		}
		case "focus_card": {
			const w = findWindow(board, c.target ?? "");
			if (w) return {
				ok: true,
				commands: show(board, w.id),
				said: `Focused ${w.title}.`
			};
			const ws = board.workspaces.findIndex((x) => norm$1(x.name) === norm$1(c.target ?? "") || norm$1(c.target ?? "").includes(norm$1(x.name)));
			if (ws >= 0) return {
				ok: true,
				commands: [{
					t: "goto",
					ws: ws + 1
				}, {
					t: "view",
					to: "workspace"
				}],
				said: `Showing ${board.workspaces[ws].name}.`
			};
			if (prRef(c.target ?? "", c.url)) return planVoiceCommand({
				...c,
				verb: "open_pr"
			}, board, boards);
			return no(`I couldn't find ${c.target} on this board.`);
		}
		case "open_pr":
		case "open_diff": {
			const pr = prRef(c.target, c.url);
			if (!pr) return no(`I couldn't tell which PR ${c.target ?? ""} is.`);
			const kind = c.verb === "open_diff" ? "diff" : "pr";
			const name = `${pr.repo.split("/")[1]} PR ${pr.number}`;
			return {
				ok: true,
				commands: pin(board, kind === "diff" ? {
					id: prWinId(pr.repo, pr.number, "diff"),
					kind: "code",
					title: `${name} · diff`,
					src: `/api/desk/pr?repo=${encodeURIComponent(pr.repo)}&n=${pr.number}&view=diff`,
					props: { lang: "diff" }
				} : {
					id: prWinId(pr.repo, pr.number, "pr"),
					kind: "markdown",
					title: name,
					src: `/api/desk/pr?repo=${encodeURIComponent(pr.repo)}&n=${pr.number}&view=summary`
				}),
				said: kind === "diff" ? `The ${name} diff is up.` : `${name} is up.`
			};
		}
		case "pin_artifact": {
			const url = c.url ?? (/^(https:\/\/|\/)/.test(c.target ?? "") ? c.target : "");
			if (!url) {
				const w = findWindow(board, c.target ?? "");
				return w ? {
					ok: true,
					commands: show(board, w.id),
					said: `${w.title} is up.`
				} : no(`I couldn't find ${c.target}.`);
			}
			const win = artifactWin(url, c.title);
			return {
				ok: true,
				commands: pin(board, win),
				said: `Pinned ${win.title}.`
			};
		}
		case "dismiss_card": {
			const ws = board.workspaces.find((w) => w.id === board.active);
			const w = c.target ? findWindow(board, c.target) : ws?.focus ? board.windows[ws.focus] : void 0;
			if (!w) return no(c.target ? `I couldn't find ${c.target}.` : "Nothing is focused to dismiss.");
			return {
				ok: true,
				commands: [{
					t: "close",
					id: w.id
				}],
				said: `Dismissed ${w.title}.`
			};
		}
		case "switch_board": {
			const want = norm$1(c.board ?? c.target ?? "");
			const ws = board.workspaces.findIndex((x) => norm$1(x.name) === want || want.includes(norm$1(x.name)) && norm$1(x.name).length > 2);
			if (ws >= 0) return {
				ok: true,
				commands: [{
					t: "goto",
					ws: ws + 1
				}, {
					t: "view",
					to: "workspace"
				}],
				said: `Showing ${board.workspaces[ws].name}.`
			};
			const slug = want.replace(/ /g, "-");
			const hit = boards.find((b) => b.id === slug || norm$1(b.name) === want) ?? boards.find((b) => b.id.includes(slug) || norm$1(b.name).includes(want) || want.split(" ").every((x) => norm$1(`${b.id} ${b.name}`).includes(x)));
			if (!hit) return no(`There's no board called ${c.board ?? c.target}.`);
			if (hit.id === board.id) return {
				ok: true,
				commands: [{
					t: "view",
					to: "overview"
				}],
				said: `Already on ${hit.name}.`
			};
			const u = new URL(location.href);
			u.searchParams.set("mode", "desk");
			u.searchParams.set("board", hit.id);
			return {
				ok: true,
				commands: [],
				href: u.toString(),
				said: `Switching to ${hit.name}.`
			};
		}
		case "spotlight_next_attention": {
			const pr = prRef("", c.url);
			if (pr) return {
				...planVoiceCommand({
					...c,
					verb: "open_pr",
					target: `${pr.repo}#${pr.number}`
				}, board, boards),
				said: `Next up: ${c.title ?? `PR ${pr.number}`}.`
			};
			const finish = board.windows["hq-finish"];
			if (finish) return {
				ok: true,
				commands: show(board, finish.id),
				said: c.title ? `Next up: ${c.title}.` : "Here's what needs you."
			};
			return no("Nothing is waiting on you.");
		}
		case "show_controls": return {
			ok: true,
			commands: [],
			said: "Controls are up."
		};
	}
}
/** Post a JSON body the way the desk's other writes do (CSRF header; bearer comes from the patched fetch). */
var post = (path, body) => fetch(path, {
	method: "POST",
	headers: {
		"content-type": "application/json",
		"x-ripple": "1"
	},
	body: JSON.stringify(body)
}).catch(() => void 0);
/** Run one command: the stage first (if mounted), the bridge's own plan otherwise. Resolves with the ack sent. */
function runVoiceCommand(cmd, o, w = window) {
	return new Promise((done) => {
		let settled = false;
		const finish = (r) => {
			if (settled) return;
			settled = true;
			w.removeEventListener("ripple:voice-ack", onAck);
			done(r);
		};
		const onAck = (e) => {
			const d = e.detail ?? {};
			if (d.id ? d.id !== cmd.id : d.verb !== cmd.verb) return;
			finish({
				ok: !!d.ok,
				said: d.said ?? (d.ok ? "Done." : "Ripple could not do that."),
				by: "stage"
			});
		};
		w.addEventListener("ripple:voice-ack", onAck);
		w.dispatchEvent(new CustomEvent("ripple:voice-command", { detail: { ...cmd } }));
		const self = () => {
			const plan = planVoiceCommand(cmd, o.board(), o.boards?.() ?? []);
			for (const c of plan.commands) o.dispatch(c);
			finish({
				ok: plan.ok,
				said: plan.said,
				by: "bridge",
				href: plan.href
			});
		};
		if (!w.__rippleStage) queueMicrotask(self);
		else setTimeout(self, o.stageWaitMs ?? 600);
	});
}
/** Subscribe the desk to the voice bus. Returns the live call state for the edge ribbon. */
function useVoiceBridge(o) {
	const [status, setStatus] = (0, import_react.useState)({ phase: "offline" });
	const [connected, setConnected] = (0, import_react.useState)(false);
	const opts = (0, import_react.useRef)(o);
	opts.current = o;
	(0, import_react.useEffect)(() => {
		if (!o.enabled || typeof EventSource === "undefined") return;
		const es = new EventSource(withT("/api/desk/voice-events"));
		const queue = [];
		let busy = false;
		const pump = async () => {
			if (busy) return;
			busy = true;
			while (queue.length) {
				const cmd = queue.shift();
				const r = await runVoiceCommand(cmd, opts.current);
				await post("/api/desk/voice-ack", {
					id: cmd.id,
					ok: r.ok,
					said: r.said,
					by: r.by
				});
				if (r.href) {
					location.href = r.href;
					break;
				}
			}
			busy = false;
		};
		es.onopen = () => setConnected(true);
		es.onerror = () => setConnected(false);
		es.addEventListener("state", (e) => {
			const s = JSON.parse(e.data);
			setStatus(s);
			window.dispatchEvent(new CustomEvent("ripple:voice-status", { detail: {
				...s,
				at: s.at ?? Date.now()
			} }));
		});
		es.addEventListener("command", (e) => {
			const c = JSON.parse(e.data);
			if (Date.now() - (c.at ?? Date.now()) > 3e4) return;
			queue.push(c);
			pump();
		});
		return () => {
			es.close();
			setConnected(false);
		};
	}, [o.enabled]);
	return {
		...status,
		connected
	};
}
/**
* Stage-side subscription: the Attention stage (board=hq) has no `<Desk>`, so it never mounted `useVoiceBridge`
* and the server saw `clients: 0`. This opens the same SSE bus, republishes `state` as `ripple:voice-status`,
* runs each fresh `command` through the stage's own `run` and posts the ack (`by: "stage"`). Returns a closer.
*/
function connectStageVoice(run, onConnection) {
	if (typeof EventSource === "undefined") return () => void 0;
	const es = new EventSource(withT("/api/desk/voice-events"));
	es.onopen = () => onConnection?.(true);
	es.onerror = () => onConnection?.(false);
	es.addEventListener("state", (e) => {
		try {
			const s = JSON.parse(e.data);
			window.dispatchEvent(new CustomEvent("ripple:voice-status", { detail: {
				...s,
				at: s.at ?? Date.now()
			} }));
		} catch {}
	});
	es.addEventListener("command", (e) => {
		let c;
		try {
			c = JSON.parse(e.data);
		} catch {
			return;
		}
		if (Date.now() - (c.at ?? Date.now()) > 3e4) return;
		let r;
		try {
			r = run(c);
		} catch (err) {
			r = {
				ok: false,
				said: err instanceof Error ? err.message : "Ripple could not do that."
			};
		}
		post("/api/desk/voice-ack", {
			id: c.id,
			ok: r.ok,
			said: r.said,
			by: "stage"
		});
	});
	return () => {
		es.close();
		onConnection?.(false);
	};
}
// src/desk/multiplayer.ts
/**
* Multiplayer Room client for the Spatial Desk (server/room.ts, `/api/room/:board/*`).
*
* One board = one room. This tab joins with the review token it already holds (web/auth.ts), then:
* - streams `/events` (SSE): presence, cursors, transcripts, ghost cards, drops, decisions, sync, snapshot_updated;
* - heartbeats presence every 10s (the server forgets a peer after 25s) and leaves on pagehide;
* - sends its cursor at most every 60ms, as fractions of the stage (0..1), so peers at other sizes line up;
* - reconnects with exponential backoff and resumes from the last event id (`?after=`).
*
* Inert (no network at all) unless the page is served by `bin/ripple-review`, the board is not the private `hq`
* board, there is no `?solo`, and the browser has EventSource. Agents and bots never act through this client:
* they only propose ghost cards via `/ingest`; a human drops or dismisses them here.
*/
var H$2 = {
	"content-type": "application/json",
	"x-ripple": "1"
};
var PALETTE = [
	"#5fd3dc",
	"#ffbf4d",
	"#9be36b",
	"#ff8fa3",
	"#b49cff",
	"#7aa2f7",
	"#f7a072",
	"#6ee7b7"
];
var ADJ = [
	"Amber",
	"Cobalt",
	"Quiet",
	"Swift",
	"Lunar",
	"Coral",
	"Moss",
	"Ivory"
];
var NOUN = [
	"Heron",
	"Fox",
	"Lark",
	"Otter",
	"Wren",
	"Lynx",
	"Finch",
	"Hare"
];
var pickOf = (a) => a[Math.floor(Math.random() * a.length)];
var HEARTBEAT_MS = 1e4;
var CURSOR_MS = 60;
var NAME_MAX = 40;
/** Whether this page may join a room for `board` (see the header). */
function roomEnabled(board, opts = {}) {
	if (typeof window === "undefined" || typeof EventSource === "undefined") return false;
	if (opts.hq || board === "hq" || !/^[a-z0-9][a-z0-9-]{0,63}$/i.test(board)) return false;
	if (new URLSearchParams(location.search).has("solo")) return false;
	return servedByReview();
}
function loadSelf() {
	const peerId = stored("ripple.room.peer", () => `h-${Math.random().toString(36).slice(2, 10)}`);
	const name = stored("ripple.room.name", () => `${pickOf(ADJ)} ${pickOf(NOUN)}`).slice(0, NAME_MAX);
	const raw = stored("ripple.room.color", () => pickOf(PALETTE));
	return {
		peerId,
		name,
		color: /^#[0-9a-f]{6}$/i.test(raw) ? raw : PALETTE[0]
	};
}
var RoomClient = class {
	board;
	s;
	subs = /* @__PURE__ */ new Set();
	es = null;
	lastSeq = 0;
	backoff = 1e3;
	timers = [];
	retry = 0;
	cursorAt = 0;
	cursorPending;
	cursorTimer = 0;
	stopped = true;
	offPagehide = null;
	constructor(board, enabled) {
		this.board = board;
		this.s = {
			enabled,
			connected: false,
			self: loadSelf(),
			peers: [],
			ghosts: [],
			transcripts: [],
			decisions: {},
			dropped: [],
			layer: null,
			focusedNodeId: null,
			presenterPeerId: null,
			rev: 0,
			snapshotSeq: 0,
			agentStatus: null,
			askOpen: false
		};
	}
	get = () => this.s;
	subscribe = (f) => {
		this.subs.add(f);
		return () => {
			this.subs.delete(f);
		};
	};
	set(p) {
		this.s = {
			...this.s,
			...p
		};
		for (const f of this.subs) f();
	}
	url(op) {
		return `/api/room/${encodeURIComponent(this.board)}/${op}`;
	}
	start() {
		if (!this.s.enabled || !this.stopped) return;
		this.stopped = false;
		this.connect();
		this.heartbeat();
		this.timers.push(window.setInterval(() => void this.heartbeat(), HEARTBEAT_MS));
		const leave = () => {
			fetch(this.url("presence"), {
				method: "POST",
				headers: H$2,
				body: JSON.stringify({
					peerId: this.s.self.peerId,
					leave: true
				}),
				keepalive: true
			}).catch(() => {});
		};
		window.addEventListener("pagehide", leave);
		this.offPagehide = () => window.removeEventListener("pagehide", leave);
	}
	stop() {
		if (this.stopped) return;
		this.stopped = true;
		this.es?.close();
		this.es = null;
		for (const t of this.timers) window.clearInterval(t);
		this.timers = [];
		window.clearTimeout(this.retry);
		window.clearTimeout(this.cursorTimer);
		this.offPagehide?.();
		this.offPagehide = null;
		this.post("presence", {
			peerId: this.s.self.peerId,
			leave: true
		});
		this.set({ connected: false });
	}
	connect() {
		if (this.stopped) return;
		const after = this.lastSeq ? `?after=${this.lastSeq}` : "";
		const es = new EventSource(withT(this.url("events") + after));
		this.es = es;
		const on = (name, f) => es.addEventListener(name, (e) => {
			const m = e;
			const id = Number(m.lastEventId);
			if (Number.isFinite(id) && id > this.lastSeq) this.lastSeq = id;
			let d;
			try {
				d = JSON.parse(m.data);
			} catch {
				return;
			}
			f(d);
		});
		es.onopen = () => {
			this.backoff = 1e3;
			this.set({ connected: true });
		};
		es.onerror = () => {
			this.set({ connected: false });
			if (es.readyState === EventSource.CLOSED) {
				es.close();
				if (this.es === es) this.es = null;
				window.clearTimeout(this.retry);
				this.retry = window.setTimeout(() => this.connect(), this.backoff);
				this.backoff = Math.min(3e4, this.backoff * 2);
			}
		};
		on("init", (d) => this.applyState(d));
		on("presence", (d) => this.set({
			peers: Array.isArray(d.peers) ? d.peers : this.s.peers,
			...d.presenterPeerId !== void 0 ? { presenterPeerId: d.presenterPeerId } : {}
		}));
		on("cursor", (d) => this.set({ peers: this.s.peers.map((p) => p.peerId === d.peerId ? {
			...p,
			cursor: d.cursor
		} : p) }));
		on("transcript", (t) => {
			const rest = this.s.transcripts.filter((x) => x.id !== t.id);
			this.set({ transcripts: [...rest, t].slice(-200) });
		});
		on("ghost", (g) => {
			const i = this.s.ghosts.findIndex((x) => x.id === g.id);
			this.set({ ghosts: i < 0 ? [...this.s.ghosts, g] : this.s.ghosts.map((x) => x.id === g.id ? g : x) });
		});
		on("ghost_drop", (d) => this.set({
			ghosts: this.s.ghosts.filter((x) => x.id !== d.ghostId),
			dropped: [...this.s.dropped.filter((x) => x.id !== d.ghostId), d.card],
			rev: d.rev ?? this.s.rev
		}));
		on("ghost_dismiss", (d) => this.set({
			ghosts: this.s.ghosts.filter((x) => x.id !== d.ghostId),
			rev: d.rev ?? this.s.rev
		}));
		on("decision", (d) => this.set({
			decisions: {
				...this.s.decisions,
				[d.decisionId]: {
					pick: d.pick,
					by: d.by,
					peerId: d.peerId,
					ts: d.ts
				}
			},
			rev: d.rev ?? this.s.rev
		}));
		on("sync", (d) => {
			if (d.board && typeof d.board === "object") this.set({
				layer: d.board.layer ?? null,
				focusedNodeId: d.board.focusedNodeId ?? null,
				rev: d.rev ?? this.s.rev
			});
		});
		on("snapshot_updated", () => this.set({ snapshotSeq: this.s.snapshotSeq + 1 }));
		on("agent_status", (d) => {
			if (d && typeof d.state === "string") this.set({ agentStatus: {
				bot: String(d.bot ?? "ripple"),
				state: d.state,
				...typeof d.detail === "string" ? { detail: d.detail } : {},
				ts: Number(d.ts) || Date.now()
			} });
		});
	}
	applyState(d) {
		if (!d || typeof d !== "object") return;
		const b = d.board ?? {};
		this.set({
			peers: Array.isArray(d.peers) ? d.peers : [],
			ghosts: Array.isArray(d.ghosts) ? d.ghosts : [],
			transcripts: Array.isArray(d.transcripts) ? d.transcripts : [],
			decisions: b.decisions && typeof b.decisions === "object" ? b.decisions : {},
			dropped: Array.isArray(b.droppedCards) ? b.droppedCards : [],
			layer: b.layer ?? null,
			focusedNodeId: b.focusedNodeId ?? null,
			presenterPeerId: b.presenterPeerId ?? null,
			rev: Number(d.rev) || 0
		});
	}
	async post(op, body) {
		try {
			const r = await fetch(this.url(op), {
				method: "POST",
				headers: H$2,
				body: JSON.stringify(body),
				keepalive: op === "presence"
			});
			const j = await r.json().catch(() => ({}));
			return r.ok ? j : {
				error: j?.error ?? `HTTP ${r.status}`,
				status: r.status
			};
		} catch (e) {
			return { error: String(e) };
		}
	}
	heartbeat() {
		const { peerId, name, color } = this.s.self;
		return this.post("presence", {
			peerId,
			name,
			color,
			role: "human",
			...this.here
		});
	}
	here = {};
	/** Where this human is looking (layer, lens, zoom depth, focused node). Shared through presence so others can Follow. */
	where(w) {
		const next = {
			...this.here,
			...w
		};
		const h = this.here;
		if (next.layer === h.layer && next.focusedNodeId === h.focusedNodeId && next.lens === h.lens && next.zoom === h.zoom) return;
		this.here = next;
		if (this.s.enabled && !this.stopped) this.heartbeat();
	}
	/** Cursor as fractions of the shared stage, or null when it leaves. Throttled to one POST per 60ms. */
	cursor(c) {
		if (!this.s.enabled || this.stopped) return;
		this.cursorPending = c;
		const wait = this.cursorAt + CURSOR_MS - Date.now();
		if (wait > 0) {
			if (!this.cursorTimer) this.cursorTimer = window.setTimeout(() => {
				this.cursorTimer = 0;
				this.flushCursor();
			}, wait);
			return;
		}
		this.flushCursor();
	}
	flushCursor() {
		if (this.cursorPending === void 0) return;
		const cursor = this.cursorPending;
		this.cursorPending = void 0;
		this.cursorAt = Date.now();
		this.post("presence", {
			peerId: this.s.self.peerId,
			cursor
		});
	}
	setName(raw) {
		const name = raw.replace(/\s+/g, " ").trim().slice(0, NAME_MAX);
		if (!name) return;
		try {
			localStorage.setItem("ripple.room.name", name);
		} catch {}
		this.set({ self: {
			...this.s.self,
			name
		} });
		if (this.s.enabled && !this.stopped) this.heartbeat();
	}
	sync(action, extra) {
		return this.post("sync", {
			peerId: this.s.self.peerId,
			name: this.s.self.name,
			action,
			...extra
		});
	}
	pick(decisionId, pick) {
		return this.s.enabled ? this.sync("decision_pick", {
			decisionId,
			pick
		}) : Promise.resolve(null);
	}
	drop(ghostId) {
		return this.sync("drop_ghost", { ghostId });
	}
	dismiss(ghostId) {
		return this.sync("dismiss_ghost", { ghostId });
	}
	setFocus(focusedNodeId) {
		return this.s.enabled ? this.sync("set_focus", { focusedNodeId }) : Promise.resolve(null);
	}
	setLayer(layer) {
		return this.s.enabled ? this.sync("set_layer", { layer }) : Promise.resolve(null);
	}
	setAskOpen(open) {
		this.set({ askOpen: open });
	}
	toggleAsk() {
		this.set({ askOpen: !this.s.askOpen });
	}
	/** Ask the sandboxed Shared Room Agent ("Ripple"). Canvas + chat only; replies arrive as Ghost Cards. */
	ask(prompt) {
		const clean = prompt.trim().slice(0, 2e3);
		if (!clean || !this.s.enabled) return Promise.resolve({ error: "prompt required" });
		return this.post("ask", {
			peerId: this.s.self.peerId,
			name: this.s.self.name,
			prompt: clean
		});
	}
	/** Mint a scoped bot token (ingest + state of this board only). Shown once in the sheet; never logged. */
	async mintBot(name) {
		const r = await this.post("bots", { name });
		return r?.token ? { token: r.token } : { error: r?.error ?? "could not mint a token" };
	}
	/** The webhook path end to end: a harmless note ghost proposed through /ingest, as a bot would. */
	testGhost() {
		return this.post("ingest", {
			type: "ghost",
			kind: "note",
			bot: "webhook",
			title: "Test ghost",
			body: "Sent from the invite sheet. Drop it to reveal it on everyone's desk, or dismiss it."
		});
	}
	origin() {
		return location.origin;
	}
	ingestUrl() {
		return `${location.origin}${this.url("ingest")}`;
	}
	shareLink() {
		const t = currentToken();
		return `${location.origin}/?mode=desk&board=${encodeURIComponent(this.board)}${t ? `#t=${t}` : ""}`;
	}
	hasToken() {
		return !!currentToken();
	}
};
/** One RoomClient per mounted board; started on mount, stopped (leave) on unmount. */
function useRoom(board, opts = {}) {
	const enabled = roomEnabled(board, opts);
	const room = (0, import_react.useMemo)(() => new RoomClient(board, enabled), [board, enabled]);
	(0, import_react.useEffect)(() => {
		room.start();
		return () => room.stop();
	}, [room]);
	return {
		room,
		state: (0, import_react.useSyncExternalStore)(room.subscribe, room.get, room.get)
	};
}
// src/desk/RoomUI.tsx
/**
* Multiplayer Room UI: presence bar, invite / connect-a-bot sheet, remote cursors, Ghost Tray, dropped cards and
* the live transcript. Pure views over `RoomClient` (multiplayer.ts); every value comes from tokens.css.
*
* Safety: bot cards arrive as untrusted ghosts. Their text renders as text; their HTML only ever renders inside
* `<iframe sandbox="allow-scripts">` (no allow-same-origin, so an opaque origin with no cookies, storage or
* parent access) behind the same no-network CSP the review cards use. Only a human can Drop or Dismiss.
*/
var initials = (n) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("") || "?";
var sh = (s) => `'${s.replace(/'/g, `'\\''`)}'`;
function PresenceBar({ room, state, following, onFollow, onInvite }) {
	const others = state.peers.filter((p) => p.peerId !== state.self.peerId);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "rm-presence rm-scope",
		"data-testid": "room-presence",
		"data-connected": state.connected ? "1" : "0",
		"aria-label": "People in this room",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "rm-live",
				title: state.connected ? "Connected" : "Reconnecting",
				"aria-hidden": true,
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", {})
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(SelfPill, {
				room,
				state
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "rm-peers",
				"data-testid": "room-peers",
				"data-count": others.length,
				children: others.map((p) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(PeerPill, {
					p,
					following: following === p.peerId,
					onFollow
				}, p.peerId))
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
				type: "button",
				className: `rm-btn${state.askOpen ? " is-active" : ""}`,
				"aria-pressed": state.askOpen,
				"data-testid": "room-ask-toggle",
				onClick: () => room.toggleAsk(),
				children: "@ripple"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
				type: "button",
				className: "rm-btn rm-primary",
				"data-testid": "room-invite",
				onClick: onInvite,
				children: "Invite"
			})
		]
	});
}
function SelfPill({ room, state }) {
	const [edit, setEdit] = (0, import_react.useState)(false);
	const [v, setV] = (0, import_react.useState)(state.self.name);
	(0, import_react.useEffect)(() => {
		if (!edit) setV(state.self.name);
	}, [state.self.name, edit]);
	const done = () => {
		room.setName(v);
		setEdit(false);
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
		className: "rm-pill is-self",
		style: { "--rm-c": state.self.color },
		"data-testid": "room-self",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", {
			className: "rm-av",
			"aria-hidden": true,
			children: initials(state.self.name)
		}), edit ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
			autoFocus: true,
			"aria-label": "Your name",
			"data-testid": "room-name-input",
			value: v,
			maxLength: 40,
			onChange: (e) => setV(e.target.value),
			onBlur: done,
			onKeyDown: (e) => {
				if (e.key === "Enter") done();
				if (e.key === "Escape") {
					setV(state.self.name);
					setEdit(false);
				}
			}
		}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
			type: "button",
			className: "rm-name",
			title: "Change your name",
			"data-testid": "room-name",
			onClick: () => setEdit(true),
			children: [
				state.self.name,
				" ",
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: "(you)" })
			]
		})]
	});
}
function PeerPill({ p, following, onFollow }) {
	const bot = p.role === "agent";
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
		className: `rm-pill${following ? " is-following" : ""}`,
		style: { "--rm-c": p.color },
		"data-testid": "room-peer",
		"data-role": p.role,
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", {
				className: "rm-av",
				"aria-hidden": true,
				children: bot ? "◇" : initials(p.name)
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "rm-pname",
				children: p.name
			}),
			bot && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "rm-badge",
				"data-testid": "room-bot-badge",
				children: "bot"
			}),
			!bot && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
				type: "button",
				className: "rm-follow",
				"aria-pressed": following,
				title: following ? `Stop following ${p.name}` : `Follow ${p.name}`,
				"data-testid": "room-follow",
				onClick: () => onFollow(following ? null : p.peerId),
				children: following ? "Following" : "Follow"
			})
		]
	});
}
/** Mirror a followed peer's layer and focused node into this view. Stops if they leave. */
function useFollow(state, apply) {
	const [following, setFollowing] = (0, import_react.useState)(null);
	const target = following ? state.peers.find((p) => p.peerId === following) : void 0;
	const last = (0, import_react.useRef)("");
	(0, import_react.useEffect)(() => {
		if (following && !target) setFollowing(null);
	}, [following, target]);
	(0, import_react.useEffect)(() => {
		if (!target) {
			last.current = "";
			return;
		}
		const key = `${target.layer ?? ""}|${target.focusedNodeId ?? ""}|${target.lens ?? ""}|${target.zoom ?? ""}`;
		if (key === last.current) return;
		last.current = key;
		apply({
			layer: target.layer,
			focusedNodeId: target.focusedNodeId ?? null,
			lens: target.lens,
			zoom: target.zoom
		});
	}, [target, apply]);
	return [following, setFollowing];
}
/** Shares this pointer (viewport fractions) and draws everyone else's. The overlay never takes a click. */
function RemoteCursors({ room, state }) {
	(0, import_react.useEffect)(() => {
		if (!state.enabled) return;
		const move = (e) => room.cursor({
			x: +(e.clientX / innerWidth).toFixed(4),
			y: +(e.clientY / innerHeight).toFixed(4)
		});
		const out = (e) => {
			if (!e.relatedTarget) room.cursor(null);
		};
		window.addEventListener("pointermove", move, { passive: true });
		document.documentElement.addEventListener("pointerleave", out);
		return () => {
			window.removeEventListener("pointermove", move);
			document.documentElement.removeEventListener("pointerleave", out);
		};
	}, [room, state.enabled]);
	const others = state.peers.filter((p) => p.peerId !== state.self.peerId && p.cursor);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "rm-cursors rm-scope",
		"aria-hidden": true,
		"data-testid": "room-cursors",
		children: others.map((p) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
			className: "rm-cursor",
			"data-testid": "room-cursor",
			style: {
				left: `${p.cursor.x * 100}%`,
				top: `${p.cursor.y * 100}%`,
				"--rm-c": p.color
			},
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("svg", {
				width: "16",
				height: "16",
				viewBox: "0 0 16 16",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M1 1l5.5 13 2-5.5L14 6.5z" })
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: p.name })]
		}, p.peerId))
	});
}
function InviteSheet({ room, open, onClose }) {
	const [tab, setTab] = (0, import_react.useState)("share");
	const [bot, setBot] = (0, import_react.useState)("meet");
	const [token, setToken] = (0, import_react.useState)("");
	const [note, setNote] = (0, import_react.useState)("");
	const box = (0, import_react.useRef)(null);
	(0, import_react.useEffect)(() => {
		if (!open) return;
		const k = (e) => {
			if (e.key === "Escape") onClose();
		};
		window.addEventListener("keydown", k);
		box.current?.querySelector("[role=tab][aria-selected=true]")?.focus();
		return () => window.removeEventListener("keydown", k);
	}, [open, onClose]);
	(0, import_react.useEffect)(() => {
		if (!open) {
			setToken("");
			setNote("");
		}
	}, [open]);
	if (!open) return null;
	const link = room.shareLink();
	const ingest = room.ingestUrl();
	const auth = token ? ` \\\n  -H ${sh(`Authorization: Bearer ${token}`)}` : room.hasToken() ? ` \\\n  -H 'Authorization: Bearer <bot token>'` : "";
	const curlT = `curl -X POST ${sh(ingest)} \\\n  -H 'content-type: application/json' -H 'x-ripple: 1'${auth} \\\n  -d '{"type":"transcript","speaker":"Ada","text":"Hello room","final":true}'`;
	const curlG = `curl -X POST ${sh(ingest)} \\\n  -H 'content-type: application/json' -H 'x-ripple: 1'${auth} \\\n  -d '{"type":"ghost","kind":"note","title":"Idea from the meeting","bot":"meet"}'`;
	const hermes = `hermes plugins install kvnloo/ripple#plugin --enable && hermes ripple join ${sh(link)} --setup`;
	const mint = async () => {
		setNote("");
		const r = await room.mintBot(bot.trim().toLowerCase());
		if (r.token) {
			setToken(r.token);
			setNote("Copy it now: it is shown once. It can only post to this board's ingest and read its state.");
		} else setNote(r.error ?? "Could not mint a token.");
	};
	const test = async () => {
		const r = await room.testGhost();
		setNote(r?.ok ? "Test ghost sent: it is in the Ghost Tray for everyone in the room." : `Not sent: ${r?.error ?? "unknown error"}`);
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "rm-modal rm-scope",
		"data-testid": "room-invite-sheet",
		onPointerDown: (e) => {
			if (e.target === e.currentTarget) onClose();
		},
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
			role: "dialog",
			"aria-modal": "true",
			"aria-labelledby": "rm-invite-h",
			ref: box,
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
					id: "rm-invite-h",
					children: "Invite to this desk"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					className: "rm-x",
					"aria-label": "Close",
					"data-testid": "room-invite-close",
					onClick: onClose,
					children: "×"
				})] }),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "rm-tabs",
					role: "tablist",
					"aria-label": "Invite",
					children: [
						["share", "Share link"],
						["bot", "Meet bot / webhook"],
						["hermes", "Hermes"]
					].map(([id, l]) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						role: "tab",
						"aria-selected": tab === id,
						className: tab === id ? "is-on" : "",
						"data-testid": `room-tab-${id}`,
						onClick: () => setTab(id),
						children: l
					}, id))
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "rm-body",
					role: "tabpanel",
					children: [
						tab === "share" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { children: ["Anyone with this link joins this desk live: presence, cursors, decisions and the Ghost Tray.", room.hasToken() ? " It carries this room's token, so share it only with people you trust." : ""] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Copy, {
							label: "Room link",
							value: link,
							testid: "room-share-link"
						})] }),
						tab === "bot" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { children: [
								"Point a Google Meet bot or any webhook at this board. It can post live transcript lines and propose ",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: "ghost" }),
								" cards; a person drops or dismisses them. Bots never edit people's cards or decisions."
							] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Copy, {
								label: "Ingest URL",
								value: ingest,
								testid: "room-ingest-url"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "rm-row",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
										className: "rm-field",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Bot name" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											value: bot,
											maxLength: 32,
											onChange: (e) => setBot(e.target.value),
											"data-testid": "room-bot-name"
										})]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										className: "rm-btn",
										"data-testid": "room-mint",
										onClick: () => void mint(),
										children: "Mint bot token"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										className: "rm-btn rm-primary",
										"data-testid": "room-test-ghost",
										onClick: () => void test(),
										children: "Send test ghost"
									})
								]
							}),
							token && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Copy, {
								label: "Bot token (shown once)",
								value: token,
								testid: "room-bot-token",
								secret: true
							}),
							note && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "rm-note",
								role: "status",
								"data-testid": "room-note",
								children: note
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Copy, {
								label: "Transcript line",
								value: curlT,
								testid: "room-curl",
								multiline: true
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Copy, {
								label: "Ghost card",
								value: curlG,
								multiline: true
							})
						] }),
						tab === "hermes" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { children: [
								"Bring a Hermes agent into this desk. It joins as a bot, reads the room over live SSE, and proposes ghost cards. In an active Hermes chat, paste the desk link and ask Hermes to call ",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", { children: "room_join" }),
								", or run the CLI one-liner below (",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", { children: "--setup" }),
								" turns on owner-only mode after you confirm)."
							] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Copy, {
								label: "In-chat prompt (room_join)",
								value: `Join this Ripple room: ${link}`,
								testid: "room-hermes-chat"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Copy, {
								label: "CLI one-liner",
								value: hermes,
								testid: "room-hermes-cmd",
								multiline: true
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "rm-muted",
								children: "Details: docs/JOIN.md in the ripple repo."
							})
						] })
					]
				})
			]
		})
	});
}
function Copy({ label, value, testid, multiline, secret }) {
	const [ok, setOk] = (0, import_react.useState)(false);
	const copy = async () => {
		try {
			await navigator.clipboard.writeText(value);
			setOk(true);
			setTimeout(() => setOk(false), 1400);
		} catch {}
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: `rm-copy${secret ? " is-secret" : ""}`,
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
			className: "rm-copy-l",
			children: label
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [multiline ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("pre", {
			"data-testid": testid,
			tabIndex: 0,
			children: value
		}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
			readOnly: true,
			value,
			"data-testid": testid,
			onFocus: (e) => e.currentTarget.select()
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
			type: "button",
			className: "rm-btn",
			onClick: () => void copy(),
			children: ok ? "Copied" : "Copy"
		})] })]
	});
}
function srcdoc(html) {
	return `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${CARD_CSP}"><style>body{margin:8px;font:13px system-ui;color:#ece8df;background:#16150f}</style>${html}`;
}
function CardBody({ g }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
		g.body && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "rm-gbody",
			children: g.body
		}),
		g.url && /^https?:\/\//i.test(g.url) && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("a", {
			className: "rm-glink",
			href: g.url,
			target: "_blank",
			rel: "noopener noreferrer nofollow",
			children: g.url
		}),
		g.html && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("iframe", {
			className: "rm-frame",
			title: `${g.title} preview`,
			sandbox: "allow-scripts",
			referrerPolicy: "no-referrer",
			srcDoc: srcdoc(g.html),
			"data-testid": "room-ghost-frame"
		})
	] });
}
function Checks({ g }) {
	if (!g.checks) return null;
	const all = g.checks.total > 0 && g.checks.passed === g.checks.total;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
		className: `rm-checks${all ? " is-ok" : ""}`,
		"data-testid": "room-ghost-checks",
		children: [
			"checks ",
			g.checks.passed,
			"/",
			g.checks.total
		]
	});
}
function GhostTray({ room, state }) {
	const [openDropped, setOpenDropped] = (0, import_react.useState)(false);
	if (!state.ghosts.length && !state.dropped.length) return null;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "rm-tray",
		"data-testid": "room-ghost-tray",
		children: [
			state.ghosts.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
				className: "rm-tray-h",
				children: ["Ghost Tray ", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: state.ghosts.length })]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "rm-ghosts",
				children: state.ghosts.map((g) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", {
					className: "rm-ghost",
					"data-testid": "room-ghost",
					"data-kind": g.kind,
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "rm-badge",
								title: g.source,
								children: ["bot · ", g.bot]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: g.kind }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Checks, { g }),
							g.done && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "rm-done",
								children: "done"
							})
						] }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", { children: g.title }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CardBody, { g }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("footer", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							className: "rm-btn rm-primary",
							"data-testid": "room-ghost-drop",
							onClick: () => void room.drop(g.id),
							children: "Drop"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							className: "rm-btn",
							"data-testid": "room-ghost-dismiss",
							onClick: () => void room.dismiss(g.id),
							children: "Dismiss"
						})] })
					]
				}, g.id))
			}),
			state.dropped.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rm-dropped",
				"data-testid": "room-dropped",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
					type: "button",
					className: "rm-btn",
					"aria-expanded": openDropped,
					onClick: () => setOpenDropped((o) => !o),
					"data-testid": "room-dropped-toggle",
					children: ["On the desk ", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", {
						"data-testid": "room-dropped-count",
						children: state.dropped.length
					})]
				}), openDropped && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", { children: state.dropped.slice().reverse().map((c) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
					"data-testid": "room-dropped-card",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: c.title }),
						" ",
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("small", { children: [c.bot, c.revealedBy ? ` · dropped by ${c.revealedBy}` : ""] }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CardBody, { g: c })
					]
				}, c.id)) })]
			})
		]
	});
}
function TranscriptStrip({ state }) {
	const [open, setOpen] = (0, import_react.useState)(false);
	const end = (0, import_react.useRef)(null);
	const lines = state.transcripts;
	(0, import_react.useEffect)(() => {
		if (open) end.current?.lastElementChild?.scrollIntoView({ block: "nearest" });
	}, [open, lines.length]);
	if (!lines.length) return null;
	const last = lines[lines.length - 1];
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: `rm-transcript${open ? " is-open" : ""}`,
		"data-testid": "room-transcript",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
			type: "button",
			className: "rm-tline",
			"aria-expanded": open,
			onClick: () => setOpen((o) => !o),
			"data-testid": "room-transcript-toggle",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "rm-tdot",
					"aria-hidden": true
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
					className: "rm-tlast",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: last.speaker }),
						" ",
						last.text
					]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: open ? "Hide" : `Transcript · ${lines.length}` })
			]
		}), open && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ol", {
			ref: end,
			children: lines.map((t) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
				className: t.final ? "" : "is-partial",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: t.speaker }),
					" ",
					t.text
				]
			}, t.id))
		})]
	});
}
function AskRippleBar({ room, state }) {
	const [prompt, setPrompt] = (0, import_react.useState)("");
	const [busy, setBusy] = (0, import_react.useState)(false);
	const [err, setErr] = (0, import_react.useState)("");
	const inputRef = (0, import_react.useRef)(null);
	const st = state.agentStatus;
	const thinking = busy || st?.state === "thinking";
	(0, import_react.useEffect)(() => {
		if (state.askOpen) inputRef.current?.focus();
	}, [state.askOpen]);
	const showStatus = st && (st.state === "thinking" || st.state === "capped" || st.state === "error");
	if (!state.askOpen && !showStatus && !err) return null;
	const submit = async (e) => {
		e.preventDefault();
		const text = prompt.trim();
		if (!text || thinking) return;
		setBusy(true);
		setErr("");
		const r = await room.ask(text);
		setBusy(false);
		if (r?.error) setErr(r.error);
		else setPrompt("");
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "rm-ask",
		"data-testid": "room-ask",
		children: [state.askOpen && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
			className: "rm-ask-form",
			onSubmit: (e) => void submit(e),
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "rm-badge",
					children: "@ripple"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
					ref: inputRef,
					value: prompt,
					maxLength: 2e3,
					disabled: thinking,
					placeholder: "Ask the shared room agent (canvas ghost card only, never audio)…",
					"aria-label": "Ask @ripple",
					"data-testid": "room-ask-input",
					onChange: (e) => setPrompt(e.target.value),
					onKeyDown: (e) => {
						if (e.key === "Escape") room.setAskOpen(false);
					}
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "submit",
					className: "rm-btn rm-primary",
					disabled: thinking || !prompt.trim(),
					"data-testid": "room-ask-send",
					children: thinking ? "Thinking…" : "Ask"
				})
			]
		}), (showStatus || err) && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: `rm-ask-status is-${err ? "error" : st?.state ?? "idle"}`,
			role: "status",
			"data-testid": "room-agent-status",
			children: err || (st?.state === "thinking" ? "Ripple is drafting a ghost card…" : st?.detail || "")
		})]
	});
}
/** The room strip below a board's header: Ask @ripple, Ghost Tray, dropped cards, transcript. Renders nothing when empty. */
function RoomStrip({ room, state, children }) {
	if (!state.enabled) return null;
	if (!(state.askOpen || state.agentStatus && state.agentStatus.state !== "idle") && !state.ghosts.length && !state.dropped.length && !state.transcripts.length && !children) return null;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
		className: "rm-strip rm-scope",
		"aria-label": "Room",
		"data-testid": "room-strip",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(AskRippleBar, {
				room,
				state
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TranscriptStrip, { state }),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(GhostTray, {
				room,
				state
			}),
			children
		]
	});
}
// src/desk/board/contract.ts
var isObj$1 = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
var isBoard = (v) => isObj$1(v) && v.schema === "board/1" && typeof v.title === "string" && Array.isArray(v.views) && v.views.every((w) => isObj$1(w) && typeof w.id === "string" && typeof w.title === "string" && Array.isArray(w.blocks));
var isLeaf = (x) => isObj$1(x) && "v" in x;
/** The raw value of a cell, or null when hollow. */
var raw$1 = (c) => isLeaf(c) ? c.v ?? null : c ?? null;
var numOf = (c) => {
	const r = raw$1(c);
	return typeof r === "number" && Number.isFinite(r) ? r : null;
};
var provOf = (c) => isLeaf(c) ? c.v == null ? "unknown" : c.prov ?? "measured" : c == null ? "unknown" : "measured";
var srcOf$1 = (c) => isLeaf(c) && c.src ? c.src : null;
var grp = (n, d) => n.toLocaleString("en-US", {
	minimumFractionDigits: d,
	maximumFractionDigits: d
});
function fmtCell(c, f = "text") {
	const r = raw$1(c);
	if (r == null || r === "") return "—";
	if (typeof r === "string") return r;
	switch (f) {
		case "int": return grp(Math.round(r), 0);
		case "num": return grp(r, 1);
		case "num2": return grp(r, 2);
		case "num4": return r.toFixed(4);
		case "pct": return `${grp(r, 1)}%`;
		case "usd": return `$${grp(r, 0)}`;
		case "usd2": return `$${grp(r, 2)}`;
		default: return Number.isInteger(r) ? grp(r, 0) : grp(r, 2);
	}
}
function sortRows(rows, col, dir) {
	const s = dir === "asc" ? 1 : -1;
	return [...rows].sort((a, b) => {
		const x = raw$1(a.cells[col]), y = raw$1(b.cells[col]);
		if (x == null && y == null) return a.id.localeCompare(b.id);
		if (x == null) return 1;
		if (y == null) return -1;
		return typeof x === "number" && typeof y === "number" ? s * (x - y) : s * String(x).localeCompare(String(y));
	});
}
/** Every figure of a view with its provenance: the Evidence sheet. */
function evidenceOf(v) {
	const out = [];
	for (const b of v.blocks) {
		if (b.t === "kpis") for (const k of b.items) out.push({
			label: k.label,
			value: fmtCell(k.value, k.fmt),
			prov: provOf(k.value),
			src: srcOf$1(k.value) ?? ""
		});
		if (b.t === "banner" || b.t === "note") for (const f of b.facts ?? []) out.push({
			label: f.label,
			value: fmtCell(f.value, f.fmt),
			prov: provOf(f.value),
			src: srcOf$1(f.value) ?? ""
		});
		if (b.t === "bars") for (const i of b.items) out.push({
			label: `${b.title} · ${i.label}`,
			value: fmtCell(i.value, i.fmt),
			prov: provOf(i.value),
			src: srcOf$1(i.value) ?? ""
		});
		if (b.t === "graph") for (const n of b.nodes) out.push({
			label: n.label,
			value: n.metric ?? n.statusLabel,
			prov: "measured",
			src: n.evidence?.[0] ?? ""
		});
		if (b.t === "table") {
			for (const r of b.rows) for (const c of b.columns) if (isLeaf(r.cells[c.id])) out.push({
				label: `${fmtCell(r.cells[b.columns[0].id])} · ${c.label}`,
				value: fmtCell(r.cells[c.id], c.fmt),
				prov: provOf(r.cells[c.id]),
				src: srcOf$1(r.cells[c.id]) ?? ""
			});
		}
	}
	return out;
}
// src/desk/board/compat/physicsSnapshot.ts
var obj = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
var arr = (v) => Array.isArray(v) ? v.filter(obj) : [];
var leaf = (v) => obj(v) && "v" in v ? v : null;
var num$1 = (v) => {
	const l = leaf(v);
	const x = l ? l.v : v;
	return typeof x === "number" && Number.isFinite(x) ? x : null;
};
var cellOf = (v) => leaf(v) ?? (typeof v === "number" || typeof v === "string" ? v : null);
var isPhysicsSnapshot = (v) => obj(v) && v.schema === "physics-snapshot/1" && obj(v.atlas) && Array.isArray(v.decisions);
var GROUP_NAME = {
	crm: "CRM",
	project: "Project architecture",
	cross: "Cross"
};
var FLAGGED = /block|quota|stuck|fail|retire/i;
var usd0 = (n) => `$${Math.round(n).toLocaleString("en-US")}`;
var usd2 = (n) => `$${n.toLocaleString("en-US", {
	minimumFractionDigits: 2,
	maximumFractionDigits: 2
})}`;
var cap = (n) => n % 1e3 === 0 ? `$${n / 1e3}k` : usd0(n);
var str$1 = (v) => typeof v === "string" ? v : typeof v === "number" ? String(v) : "";
/** The decided action: `live.now`, else the first blocked decision. */
function nowBanner(live, s) {
	const now = live && obj(live.now) ? live.now : null;
	if (now && str$1(now.sentence) && str$1(now.verb)) {
		const facts = [
			{
				label: "Action",
				value: str$1(now.verb)
			},
			...str$1(now.owner) ? [{
				label: "Owner",
				value: str$1(now.owner)
			}] : [],
			{
				label: "At stake",
				value: cellOf(now.usd_at_stake),
				fmt: "usd"
			}
		];
		return {
			t: "banner",
			id: "now",
			kicker: "Decided action",
			title: str$1(now.sentence),
			sub: str$1(now.rule) ? `Rule: ${str$1(now.rule).replace(/_/g, " ")}` : void 0,
			tone: "warn",
			facts
		};
	}
	const d = arr(s.decisions).find((x) => /block/i.test(String(x.status)));
	if (!d) return null;
	return {
		t: "banner",
		id: "now",
		kicker: "Next decision",
		title: String(d.title ?? d.id),
		sub: str$1(d.why) || void 0,
		tone: "warn",
		facts: str$1(d.owner) ? [{
			label: "Owner",
			value: str$1(d.owner)
		}] : []
	};
}
/** #49: actual spend by track; the planned cap only as a clearly labelled fallback. Never mixed with the credit runway. */
function spendBlock(s, hasRunway) {
	const burn = obj(s.telemetry) && obj(s.telemetry.burn) ? s.telemetry.burn : null;
	if (!burn) return null;
	const budget = num$1(burn.budget_usd) ?? 5e3, spent = num$1(burn.spent_usd), remaining = num$1(burn.remaining_usd);
	const sep = hasRunway ? "The $90k credit runway above is a separate budget from the $5k Stage-1 cap." : "The credit balance and freeze date are not in this snapshot, so no runway is drawn.";
	const actual = arr(burn.actual_by_track).filter((t) => (num$1(t.usd) ?? 0) > 0);
	if (actual.length) {
		const total = actual.reduce((a, t) => a + (num$1(t.usd) ?? 0), 0);
		const sub = [
			spent != null ? `spent ${usd2(spent)}${remaining != null ? ` · remaining ${usd0(remaining)} of ${cap(budget)}` : ""}` : "",
			burn.allocations_superseded ? "The Dec 8 $5k Stage-1 plan was superseded once PLE Vertex sweeps began." : "",
			sep
		].filter(Boolean).join(" · ");
		return {
			t: "bars",
			id: "spend",
			title: `Actual spend by track · ${usd0(total)} total`,
			sub,
			items: actual.map((t) => ({
				id: String(t.track ?? t.label),
				label: String(t.label ?? t.track),
				value: {
					v: num$1(t.usd),
					prov: "measured",
					src: str$1(t.source) || void 0
				},
				fmt: "usd",
				pct: num$1(t.share_pct)
			}))
		};
	}
	const alloc = arr(burn.allocations);
	const hard = num$1(burn.llm_hard_cap_usd);
	return {
		t: "bars",
		id: "spend",
		title: `Planned Stage-1 cap (not actual spend) · ${cap(budget)}`,
		sub: [
			spent != null ? `spent ${usd2(spent)}` : "",
			hard != null ? `LLM hard cap ${usd0(hard)}` : "",
			"Allocation bars are the committed Stage-1 plan, not actual spend.",
			sep
		].filter(Boolean).join(" · "),
		items: alloc.map((a) => ({
			id: String(a.problem),
			label: `${String(a.problem)} planned`,
			value: {
				v: num$1(a.usd),
				prov: "projected"
			},
			fmt: "usd",
			pct: num$1(a.share_pct)
		}))
	};
}
var TONES = {
	ok: "ok",
	good: "ok",
	pass: "ok",
	green: "ok",
	teal: "ok",
	warn: "warn",
	warning: "warn",
	amber: "warn",
	bad: "bad",
	fail: "bad",
	coral: "bad",
	red: "bad",
	pilot: "pilot",
	gold: "pilot",
	pending: "pending",
	unknown: "pending",
	neutral: "neutral"
};
var tone = (v, d = "neutral") => TONES[String(v ?? "").toLowerCase()] ?? d;
var strs = (v) => Array.isArray(v) ? v.map((x) => obj(x) ? str$1(x.text ?? x.label ?? x.id) : String(x)).filter(Boolean) : void 0;
/** Tolerant mapper: whatever the publisher sends as a layered causal graph becomes a generic `graph` block. */
function graphBlock(src) {
	if (!obj(src)) return null;
	const nodesIn = arr(src.nodes), edgesIn = arr(src.edges ?? src.links);
	if (!nodesIn.length) return null;
	let colsIn = arr(src.columns ?? src.layers);
	if (!colsIn.length) colsIn = [...new Set(nodesIn.map((n) => String(n.col ?? n.layer ?? n.column ?? "1")))].map((id) => ({ id }));
	const columns = colsIn.map((c) => ({
		id: String(c.id),
		title: String(c.title ?? c.label ?? c.id),
		subtitle: str$1(c.subtitle ?? c.sub) || void 0
	}));
	const first = columns[0].id;
	const nodes = nodesIn.map((n) => ({
		id: String(n.id),
		col: String(n.col ?? n.layer ?? n.column ?? first),
		group: str$1(n.group) || void 0,
		label: String(n.label ?? n.name ?? n.id),
		sub: str$1(n.sub ?? n.subtitle) || void 0,
		metric: n.metric != null ? String(obj(n.metric) ? n.metric.v ?? "" : n.metric) || void 0 : void 0,
		status: tone(n.status ?? n.tone),
		statusLabel: String(n.statusLabel ?? n.status_label ?? n.status ?? ""),
		summary: String(n.summary ?? n.desc ?? ""),
		evidence: strs(n.evidence),
		focuses: strs(n.focuses)
	}));
	const ids = new Set(nodes.map((n) => n.id));
	const edges = edgesIn.filter((e) => ids.has(String(e.from ?? e.source)) && ids.has(String(e.to ?? e.target))).map((e) => ({
		from: String(e.from ?? e.source),
		to: String(e.to ?? e.target),
		tone: tone(e.tone ?? e.status),
		weight: num$1(e.weight) ?? void 0,
		note: str$1(e.note ?? e.label) || void 0,
		focuses: strs(e.focuses)
	}));
	const rankings = arr(src.rankings).map((r) => ({
		id: String(r.id),
		title: String(r.title ?? r.id),
		items: arr(r.items).map((i) => ({
			nodeId: i.nodeId != null ? String(i.nodeId) : i.node_id != null ? String(i.node_id) : void 0,
			label: String(i.label ?? i.nodeId ?? ""),
			value: String(obj(i.value) ? i.value.v ?? "" : i.value ?? ""),
			pct: Math.max(0, Math.min(100, num$1(i.pct) ?? 0)),
			tone: tone(i.tone)
		}))
	}));
	const focuses = arr(src.focuses ?? src.focus_filters).map((f) => ({
		id: String(f.id),
		label: String(f.label ?? f.id)
	}));
	const excluded = arr(src.excluded).map((x) => ({
		id: String(x.id),
		title: String(x.title ?? x.id),
		reason: String(x.reason ?? ""),
		impact: String(x.impact ?? "")
	}));
	return {
		t: "graph",
		id: "causal-graph",
		title: "Causal Graph",
		sub: str$1(src.sub ?? src.subtitle) || void 0,
		updated: str$1(src.updated ?? src.as_of) || void 0,
		columns,
		nodes,
		edges,
		focuses: focuses.length ? focuses : void 0,
		rankings: rankings.length ? rankings : void 0,
		excluded: excluded.length ? excluded : void 0
	};
}
function atlasBlock(s) {
	const items = arr(s.atlas.items).map((i) => ({
		id: String(i.id),
		name: String(i.name ?? i.id),
		kind: String(i.kind ?? "node"),
		group: String(i.layer ?? "cross"),
		cluster: i.lane ? String(i.lane) : void 0,
		status: i.status != null ? String(i.status) : void 0,
		tone: FLAGGED.test(String(i.status ?? "")) && !/^DONE/i.test(String(i.status ?? "")) ? "bad" : void 0,
		desc: i.desc,
		src: i.src,
		owner: i.owner,
		next: i.next
	}));
	return {
		t: "atlas",
		id: "atlas",
		groups: [...new Set(items.map((i) => i.group))].map((id) => ({
			id,
			name: GROUP_NAME[id] ?? id
		})),
		items,
		links: arr(s.atlas.links).map((l) => ({
			from: String(l.from),
			to: String(l.to),
			relation: String(l.relation ?? "related")
		}))
	};
}
function runwayKpis(live, burn) {
	const rw = live && obj(live.cost) && obj(live.cost.runway) ? live.cost.runway : null;
	const remaining = rw ? cellOf(rw.credit_remaining) : burn ? {
		v: num$1(burn.credit_remaining_usd),
		prov: "estimated"
	} : null;
	const daily = rw ? cellOf(rw.daily_burn) : burn ? {
		v: num$1(burn.daily_burn_rate_usd),
		prov: "measured"
	} : null;
	const days = rw ? cellOf(rw.days_to_freeze) : burn ? {
		v: num$1(burn.days_to_freeze),
		prov: "measured"
	} : null;
	if (remaining == null && daily == null && days == null) return [];
	const target = rw ? num$1(rw.target_daily) : burn ? num$1(burn.target_daily_pace_usd) : null;
	const d = num$1(daily), pace = d != null && target ? d / target * 100 : rw ? num$1(rw.pace_pct) : burn ? num$1(burn.credit_utilization_pace_pct) : null;
	const under = pace != null && pace < 100 ? "warn" : void 0;
	return [
		{
			id: "credit",
			label: "Credit remaining",
			value: remaining ?? null,
			fmt: "usd",
			sub: "of the $90k credit grant · separate from the $5k Stage-1 cap",
			tone: under
		},
		{
			id: "daily",
			label: "Burn / day",
			value: daily ?? null,
			fmt: "usd2",
			sub: target != null ? `target ${usd0(target)} / day` : void 0,
			tone: under
		},
		{
			id: "freeze",
			label: "Days to freeze",
			value: days ?? null,
			fmt: "num",
			sub: "at the current burn"
		},
		{
			id: "pace",
			label: "Pace vs target",
			value: pace != null ? {
				v: Number(pace.toFixed(2)),
				prov: "projected"
			} : null,
			fmt: "pct",
			sub: under ? "under-using the credit" : void 0,
			tone: under
		}
	];
}
function liveViews(live, s) {
	const views = [];
	const burn = obj(s.telemetry) && obj(s.telemetry.burn) ? s.telemetry.burn : null;
	const cost = live && obj(live.cost) ? live.cost : {}, ple = live && obj(live.ple) ? live.ple : {};
	const tasks = arr(ple.tasks), th = typeof ple.threshold === "number" ? ple.threshold : .9;
	const atTarget = tasks.filter((t) => (num$1(t.current) ?? -1) >= th).length;
	const kag = arr(cost.kaggle)[0];
	const lb = obj(ple.leaderboard) ? ple.leaderboard : null;
	const blocks = [];
	const banner = nowBanner(live, s);
	if (banner) blocks.push(banner);
	const rk = runwayKpis(live, burn);
	const kpis = [...rk];
	if (live) {
		kpis.push({
			id: "burn",
			label: "Burn / hr",
			value: cellOf(cost.burn_hr),
			fmt: "usd2"
		});
		kpis.push({
			id: "quality",
			label: `Tasks ≥ ${th}`,
			value: {
				v: atTarget,
				prov: "measured"
			},
			fmt: "int",
			sub: `of ${tasks.length}`
		});
		if (lb) {
			const lead = num$1(lb.leader), ours = num$1(lb.ours) ?? num$1(lb.best_dev_mean);
			kpis.push({
				id: "lbgap",
				label: "Gap to #1",
				value: lead != null && ours != null ? {
					v: Number((lead - ours).toFixed(4)),
					prov: "measured"
				} : null,
				fmt: "num4",
				sub: num$1(lb.ours) == null && ours != null ? "best dev mean vs #1 (no submission yet)" : void 0,
				goto: "leaderboard"
			});
		}
		if (kag) kpis.push({
			id: "gap",
			label: String(kag.name ?? "Standing") + " gap",
			value: cellOf(kag.gap_pct),
			fmt: "pct",
			goto: "standings"
		});
	}
	if (kpis.length) blocks.push({
		t: "kpis",
		items: kpis
	});
	const spend = spendBlock(s, rk.length > 0);
	if (spend) blocks.push(spend);
	const taskCols = [
		{
			id: "id",
			label: "Task"
		},
		{
			id: "status",
			label: "Status"
		},
		{
			id: "current",
			label: "Current",
			fmt: "num4",
			num: true,
			phone: true
		},
		{
			id: "baseline",
			label: "Baseline",
			fmt: "num4",
			num: true,
			phone: true
		},
		{
			id: "trap",
			label: "Trap"
		}
	];
	if (live) {
		const taskRows = tasks.map((t) => {
			const cur = num$1(t.current);
			return {
				id: String(t.id),
				tone: cur != null && cur >= th ? "ok" : void 0,
				cells: {
					id: String(t.id),
					status: String(t.status_code ?? "unknown"),
					current: cellOf(t.current),
					baseline: cellOf(t.baseline),
					trap: cellOf(t.trap)
				}
			};
		});
		blocks.push({
			t: "table",
			id: "tasks",
			title: "Tasks",
			columns: taskCols,
			rows: taskRows,
			sort: {
				col: "current",
				dir: "desc"
			}
		});
	}
	if (blocks.length) views.push({
		id: "overview",
		title: "Overview",
		blocks
	});
	if (!live) return views;
	const arms = arr(ple.arms);
	const lbBlocks = [{
		t: "chart",
		id: "pareto",
		kind: "scatter",
		title: "Accuracy vs cost per task",
		sub: "Local dev scores only. The leaderboard is shown separately and never on this axis.",
		x: {
			label: "$ / task",
			log: true
		},
		y: {
			label: "mean score",
			min: 0,
			max: 1
		},
		series: [{
			name: "arms",
			points: arms.map((a) => ({
				x: num$1(a.usd_per_task),
				y: num$1(a.mean),
				label: String(a.label ?? a.id),
				r: num$1(a.cliff_calls) ?? 0
			}))
		}]
	}];
	if (lb) {
		const facts = [
			{
				label: "#1 on the leaderboard",
				value: cellOf(lb.leader),
				fmt: "num4"
			},
			{
				label: "Ours (submitted)",
				value: cellOf(lb.ours),
				fmt: "num4"
			},
			{
				label: str$1(lb.best_dev_profile) ? `Best local dev · ${str$1(lb.best_dev_profile)}` : "Best local dev",
				value: cellOf(lb.best_dev_mean),
				fmt: "num4"
			}
		];
		lbBlocks.push({
			t: "note",
			id: "leaderboard-ref",
			title: "Leaderboard reference",
			sub: "A different scorer from the local scores plotted above. Not comparable on the same axis.",
			facts
		});
	}
	lbBlocks.push({
		t: "table",
		id: "arms",
		title: "Profiles",
		columns: [
			{
				id: "label",
				label: "Profile"
			},
			{
				id: "mean",
				label: "Mean",
				fmt: "num4",
				num: true,
				phone: true
			},
			{
				id: "n",
				label: "n",
				fmt: "int",
				num: true,
				phone: true
			},
			{
				id: "usd",
				label: "$/task",
				fmt: "usd2",
				num: true,
				phone: true
			},
			{
				id: "cache",
				label: "Cache",
				fmt: "pct",
				num: true
			},
			{
				id: "cliff",
				label: "Cliff calls",
				fmt: "int",
				num: true
			}
		],
		rows: arms.map((a) => ({
			id: String(a.id),
			cells: {
				label: String(a.label ?? a.id),
				mean: cellOf(a.mean),
				n: typeof a.n === "number" ? a.n : null,
				usd: cellOf(a.usd_per_task),
				cache: cellOf(a.cache_pct),
				cliff: cellOf(a.cliff_calls)
			}
		})),
		sort: {
			col: "mean",
			dir: "desc"
		}
	});
	views.push({
		id: "leaderboard",
		title: "Leaderboard",
		blocks: lbBlocks
	});
	const vms = arr(cost.vms);
	views.push({
		id: "fleet",
		title: "Runs / Fleet",
		blocks: [{
			t: "table",
			id: "vms",
			title: "Machines",
			columns: [
				{
					id: "name",
					label: "Machine"
				},
				{
					id: "tier",
					label: "Tier"
				},
				{
					id: "usd_hr",
					label: "$/hr",
					fmt: "usd2",
					num: true,
					phone: true
				},
				{
					id: "sc",
					label: "Score/$",
					fmt: "num",
					num: true,
					phone: true
				},
				{
					id: "cache",
					label: "Cache",
					fmt: "pct",
					num: true
				},
				{
					id: "cliff",
					label: "Cliff calls",
					fmt: "int",
					num: true
				},
				{
					id: "action",
					label: "Action",
					phone: true
				}
			],
			rows: vms.map((m) => ({
				id: String(m.name),
				tone: (num$1(m.cliff_calls) ?? 0) > 0 ? "warn" : void 0,
				cells: {
					name: String(m.name),
					tier: String(m.tier ?? ""),
					usd_hr: cellOf(m.usd_hr),
					sc: cellOf(m.sc_per_usd),
					cache: cellOf(m.cache_pct),
					cliff: cellOf(m.cliff_calls),
					action: String(m.action ?? "")
				}
			})),
			sort: {
				col: "usd_hr",
				dir: "desc"
			}
		}]
	});
	views.push({
		id: "standings",
		title: "Standings",
		blocks: [{
			t: "table",
			id: "kaggle",
			title: "Competitions",
			columns: [
				{
					id: "name",
					label: "Competition"
				},
				{
					id: "ours",
					label: "Ours",
					fmt: "int",
					num: true,
					phone: true
				},
				{
					id: "leader",
					label: "Leader",
					fmt: "int",
					num: true,
					phone: true
				},
				{
					id: "gap",
					label: "Gap",
					fmt: "pct",
					num: true,
					phone: true
				},
				{
					id: "subs",
					label: "Subs",
					fmt: "int",
					num: true
				},
				{
					id: "prize",
					label: "Prize",
					fmt: "usd",
					num: true
				}
			],
			rows: arr(cost.kaggle).map((k) => ({
				id: String(k.slug ?? k.name),
				cells: {
					name: String(k.name),
					ours: cellOf(k.ours),
					leader: cellOf(k.leader),
					gap: cellOf(k.gap_pct),
					subs: cellOf(k.subs),
					prize: typeof k.prize_usd === "number" ? k.prize_usd : null
				}
			})),
			sort: {
				col: "gap",
				dir: "asc"
			}
		}]
	});
	return views;
}
function physicsToBoard(s) {
	const live = obj(s.live) && obj(s.live.cost) && obj(s.live.ple) ? s.live : null;
	const graph = graphBlock(obj(s.live) && s.live.causal_graph || s.featureGraph);
	return {
		schema: "board/1",
		id: String(s.board ?? "board"),
		title: "Physics Control Center",
		as_of: live?.as_of,
		views: [
			...liveViews(live, s),
			...graph ? [{
				id: "causal-graph",
				title: "Causal Graph",
				blocks: [graph]
			}] : [],
			{
				id: "atlas",
				title: "Atlas",
				blocks: [atlasBlock(s)]
			},
			{
				id: "decisions",
				title: "Decisions",
				blocks: [{
					t: "decisions",
					id: "decisions",
					items: arr(s.decisions).map((d) => ({
						id: String(d.id),
						title: String(d.title ?? d.id),
						status: String(d.status ?? ""),
						why: String(d.why ?? ""),
						owner: d.owner,
						tone: /block/i.test(String(d.status)) ? "bad" : void 0,
						actions: arr(d.actions).map((a) => ({ kind: String(a.kind) }))
					}))
				}]
			}
		]
	};
}
// src/desk/board/compat/index.ts
/** Any known payload -> `board/1`, or null when the payload is not a board. `board/1` passes through untouched. */
function toBoard(payload, id, name) {
	if (isBoard(payload)) return payload;
	if (isPhysicsSnapshot(payload)) {
		const b = physicsToBoard(payload);
		return {
			...b,
			id,
			title: name || b.title
		};
	}
	return null;
}
// node_modules/@kvnloo/canvas-wm/src/types.ts
/** What a window shows. The renderer owns the mapping from kind to component. */
var WINDOW_KINDS = [
	"dzi",
	"video",
	"image",
	"pdf",
	"glb",
	"code",
	"markdown",
	"audio",
	"web",
	"repo",
	"note"
];
var LAYOUTS = [
	"master-stack",
	"dwindle",
	"columns",
	"grid",
	"floating",
	"tabbed",
	"stacked"
];
/** The functional aspect of a workspace. It sets defaults, not rules. */
var WORKSPACE_KINDS = [
	"review",
	"build",
	"media",
	"research",
	"free"
];
var LAYOUT_DEFAULTS_BY_KIND = {
	review: "columns",
	build: "master-stack",
	media: "grid",
	research: "dwindle",
	free: "floating"
};
var inset = (r, g) => ({
	x: r.x + g / 2,
	y: r.y + g / 2,
	w: Math.max(1, r.w - g),
	h: Math.max(1, r.h - g)
});
var weight = (ws, id) => Math.max(.1, ws.weights[id] ?? 1);
/** Split `total` among ids by weight; returns [offset,size] pairs. */
function share(ids, total, ws) {
	const sum = ids.reduce((a, id) => a + weight(ws, id), 0);
	let at = 0;
	return ids.map((id) => {
		const s = weight(ws, id) / sum * total;
		const out = [at, s];
		at += s;
		return out;
	});
}
function masterStack(ids, r, ws) {
	const m = Math.min(Math.max(1, ws.masters), ids.length);
	const masters = ids.slice(0, m);
	const stack = ids.slice(m);
	const out = {};
	const mw = stack.length ? r.w * ws.ratio : r.w;
	share(masters, r.h, ws).forEach(([o, s], i) => out[masters[i]] = {
		x: r.x,
		y: r.y + o,
		w: mw,
		h: s
	});
	share(stack, r.h, ws).forEach(([o, s], i) => out[stack[i]] = {
		x: r.x + mw,
		y: r.y + o,
		w: r.w - mw,
		h: s
	});
	return out;
}
/** Hyprland dwindle: each window takes half of what is left, alternating the split axis along the longer side. */
function dwindle(ids, r) {
	const out = {};
	let rest = r;
	ids.forEach((id, i) => {
		if (i === ids.length - 1) return void (out[id] = rest);
		if (rest.w >= rest.h) {
			out[id] = {
				x: rest.x,
				y: rest.y,
				w: rest.w / 2,
				h: rest.h
			};
			rest = {
				x: rest.x + rest.w / 2,
				y: rest.y,
				w: rest.w / 2,
				h: rest.h
			};
		} else {
			out[id] = {
				x: rest.x,
				y: rest.y,
				w: rest.w,
				h: rest.h / 2
			};
			rest = {
				x: rest.x,
				y: rest.y + rest.h / 2,
				w: rest.w,
				h: rest.h / 2
			};
		}
	});
	return out;
}
/** niri / PaperWM strip: full-height columns, each `weight` × half the frame wide. The strip may run past the frame. */
function columns(ids, r, ws) {
	const out = {};
	let x = r.x;
	for (const id of ids) {
		const w = r.w / 2 * weight(ws, id);
		out[id] = {
			x,
			y: r.y,
			w,
			h: r.h
		};
		x += w;
	}
	return out;
}
function grid$1(ids, r) {
	const cols = Math.ceil(Math.sqrt(ids.length * (r.w / r.h)));
	const c = Math.max(1, Math.min(cols, ids.length));
	const rows = Math.ceil(ids.length / c);
	const out = {};
	ids.forEach((id, i) => {
		out[id] = {
			x: r.x + i % c * (r.w / c),
			y: r.y + Math.floor(i / c) * (r.h / rows),
			w: r.w / c,
			h: r.h / rows
		};
	});
	return out;
}
/** Default rect for a floating window that has none: a cascade inside the frame. */
function floatDefault(r, n) {
	const w = r.w * .5, h = r.h * .55;
	const o = n % 6 * 36;
	return {
		x: r.x + r.w * .1 + o,
		y: r.y + r.h * .1 + o,
		w,
		h
	};
}
function tiledIds(ws) {
	return ws.order.filter((id) => !ws.floating[id]);
}
var groupOf = (ws, id) => ws.groups.find((g) => g.members.includes(id));
var hiddenInGroups = (ws) => new Set(ws.groups.flatMap((g) => g.members.filter((m) => m !== g.active)));
/**
* Resolve a workspace to window rects in world coordinates. Pure: same workspace in, same placements out.
* Floating windows come last so they draw above the tiles.
*/
function place(ws, layoutOverride) {
	const covered = hiddenInGroups(ws);
	const ids = ws.layout === "floating" && !layoutOverride ? [] : tiledIds(ws).filter((id) => !covered.has(id));
	const layout = layoutOverride ?? ws.layout;
	const frame = ws.frame;
	const body = {
		x: frame.x,
		y: frame.y + 28,
		w: frame.w,
		h: frame.h - 28
	};
	const out = [];
	if (layout === "tabbed" || layout === "stacked") {
		const focus = ws.focus && ids.includes(ws.focus) ? ws.focus : ids[0];
		const n = ids.length;
		let y = body.y;
		ids.forEach((id, index) => {
			const active = id === focus;
			if (layout === "tabbed") out.push({
				id,
				rect: inset({
					x: body.x,
					y: body.y + 28,
					w: body.w,
					h: body.h - 28
				}, 12),
				visible: active,
				tab: {
					index,
					count: n
				}
			});
			else {
				const h = active ? body.h - (n - 1) * 28 : 28;
				out.push({
					id,
					rect: inset({
						x: body.x,
						y,
						w: body.w,
						h
					}, active ? 12 : 2),
					visible: true,
					tab: {
						index,
						count: n
					},
					titlebarOnly: !active
				});
				y += h;
			}
		});
	} else if (ids.length) {
		const rects = layout === "master-stack" ? masterStack(ids, body, ws) : layout === "dwindle" ? dwindle(ids, body) : layout === "columns" ? columns(ids, body, ws) : layout === "grid" ? grid$1(ids, body) : {};
		for (const id of ids) out.push({
			id,
			rect: inset(rects[id] ?? body, 12),
			visible: true
		});
	}
	for (const g of ws.groups) {
		const head = out.find((p) => p.id === g.active);
		if (!head) continue;
		head.group = {
			index: g.members.indexOf(g.active),
			count: g.members.length
		};
		g.members.forEach((m, index) => {
			if (m !== g.active) out.push({
				id: m,
				rect: head.rect,
				visible: false,
				group: {
					index,
					count: g.members.length
				}
			});
		});
	}
	let n = 0;
	for (const id of ws.order) {
		const explicit = ws.floating[id];
		if (explicit) out.push({
			id,
			rect: explicit,
			visible: true
		});
		else if (ws.layout === "floating" && !layoutOverride) out.push({
			id,
			rect: floatDefault(body, n++),
			visible: true
		});
	}
	return out;
}
/** Bounds of everything a workspace draws, including a columns strip that runs past its frame. */
function bounds(ws) {
	let { x, y, w, h } = ws.frame;
	let r = x + w, b = y + h;
	for (const p of place(ws)) {
		x = Math.min(x, p.rect.x);
		y = Math.min(y, p.rect.y);
		r = Math.max(r, p.rect.x + p.rect.w);
		b = Math.max(b, p.rect.y + p.rect.h);
	}
	return {
		x,
		y,
		w: r - x,
		h: b - y
	};
}
// node_modules/@kvnloo/canvas-wm/src/board.ts
var FRAME_W = 1600;
var FRAME_H = 1e3;
/** Slot `i` in the grid workspaces are laid out in on the canvas. */
function frameAt(i) {
	return {
		x: i % 3 * 1760,
		y: Math.floor(i / 3) * 1160,
		w: FRAME_W,
		h: FRAME_H
	};
}
function newWorkspace(id, name, kind, index, layout) {
	return {
		id,
		name,
		kind,
		layout: layout ?? LAYOUT_DEFAULTS_BY_KIND[kind],
		order: [],
		floating: {},
		focus: null,
		ratio: .55,
		masters: 1,
		weights: {},
		frame: frameAt(index),
		groups: []
	};
}
function newBoard(id, name) {
	const ws = newWorkspace("ws1", "1", "free", 0);
	return {
		v: 1,
		id,
		name,
		projects: [],
		windows: {},
		workspaces: [ws],
		active: ws.id,
		camera: {
			x: 0,
			y: 0,
			zoom: 1
		}
	};
}
var activeWorkspace = (b) => b.workspaces.find((w) => w.id === b.active) ?? b.workspaces[0];
var workspaceOf = (b, winId) => b.workspaces.find((w) => w.order.includes(winId));
/** Every placement on the board, by workspace, in world coordinates. */
function resolve(b) {
	return b.workspaces.map((ws) => ({
		ws,
		placements: place(ws)
	}));
}
/** The world rect of everything on the board (for the overview zoom). */
function boardBounds(b) {
	const rs = b.workspaces.map(bounds);
	const x = Math.min(...rs.map((r) => r.x)), y = Math.min(...rs.map((r) => r.y));
	return {
		x,
		y,
		w: Math.max(...rs.map((r) => r.x + r.w)) - x,
		h: Math.max(...rs.map((r) => r.y + r.h)) - y
	};
}
var ZOOM_MIN = .02;
var clampZoom = (z) => Math.min(64, Math.max(ZOOM_MIN, z));
/** Camera that centres `r` in the viewport with `pad` (fraction) of margin. `x,y` is the world point at the viewport's top-left. */
function fitRect(r, vp, pad = .06) {
	const zoom = clampZoom(Math.min(vp.w / (r.w * (1 + pad * 2)), vp.h / (r.h * (1 + pad * 2))));
	return {
		zoom,
		x: r.x + r.w / 2 - vp.w / zoom / 2,
		y: r.y + r.h / 2 - vp.h / zoom / 2
	};
}
/** Zoom by `factor` keeping the world point under screen point (sx, sy) fixed. */
function zoomAt(c, factor, sx, sy) {
	const zoom = clampZoom(c.zoom * factor);
	const wx = c.x + sx / c.zoom, wy = c.y + sy / c.zoom;
	return {
		zoom,
		x: wx - sx / zoom,
		y: wy - sy / zoom
	};
}
var worldToScreen = (c, x, y) => ({
	x: (x - c.x) * c.zoom,
	y: (y - c.y) * c.zoom
});
var screenToWorld = (c, x, y) => ({
	x: c.x + x / c.zoom,
	y: c.y + y / c.zoom
});
/** True when any part of world rect `r` is on screen. */
function onScreen(c, vp, r, margin = 0) {
	const l = (r.x - c.x) * c.zoom, t = (r.y - c.y) * c.zoom;
	return l < vp.w + margin && t < vp.h + margin && l + r.w * c.zoom > -margin && t + r.h * c.zoom > -margin;
}
// node_modules/@kvnloo/canvas-wm/src/commands.ts
var DEFAULT_CTX = { viewport: {
	w: 1440,
	h: 900
} };
var cx = (r) => r.x + r.w / 2;
var cy = (r) => r.y + r.h / 2;
/** The visible window nearest to the focused one in direction `dir`, by geometry. Tabs and stacks step through their members. */
function neighbor(ws, dir) {
	const ps = place(ws).filter((p) => p.visible || p.tab);
	const from = ps.find((p) => p.id === ws.focus);
	if (!from) return ps[0]?.id ?? null;
	if (ws.layout === "tabbed" || ws.layout === "stacked") {
		if (!(ws.layout === "tabbed" ? ["left", "right"] : ["up", "down"]).includes(dir)) return null;
		const ids = ps.map((p) => p.id);
		return ids[ids.indexOf(from.id) + (dir === "left" || dir === "up" ? -1 : 1)] ?? null;
	}
	let best = null, bestScore = 1e400;
	for (const p of ps) {
		if (p.id === from.id) continue;
		const dx = cx(p.rect) - cx(from.rect), dy = cy(p.rect) - cy(from.rect);
		const [main, cross] = dir === "left" ? [-dx, dy] : dir === "right" ? [dx, dy] : dir === "up" ? [-dy, dx] : [dy, dx];
		if (main <= 0) continue;
		const score = main + 2 * Math.abs(cross);
		if (score < bestScore) bestScore = score, best = p.id;
	}
	return best;
}
function wsIndex(b, ref) {
	const cur = b.workspaces.findIndex((w) => w.id === b.active);
	const n = b.workspaces.length;
	if (ref === "next") return (cur + 1) % n;
	if (ref === "prev") return (cur - 1 + n) % n;
	if (typeof ref === "number") return Math.min(n, Math.max(1, ref)) - 1;
	return b.workspaces.findIndex((w) => w.id === ref);
}
/** Take `id` out of its group; a group left with one member dissolves. */
function ungroup(w, id) {
	const groups = w.groups.map((g) => g.members.includes(id) ? {
		...g,
		members: g.members.filter((m) => m !== id),
		active: g.active === id ? g.members.find((m) => m !== id) : g.active
	} : g).filter((g) => g.members.length > 1);
	return {
		...w,
		groups
	};
}
var mapWs = (b, id, f) => ({
	...b,
	workspaces: b.workspaces.map((w) => w.id === id ? f(w) : w)
});
function reduce(b, c, ctx = DEFAULT_CTX) {
	const ws = activeWorkspace(b);
	switch (c.t) {
		case "focus": {
			const next = typeof c.to === "object" ? c.to.id : c.to === "next" || c.to === "prev" ? (() => {
				const t = ws.order;
				return t[(t.indexOf(ws.focus ?? "") + (c.to === "next" ? 1 : -1) + t.length) % t.length] ?? null;
			})() : neighbor(ws, c.to);
			if (!next) return b;
			const owner = workspaceOf(b, next);
			if (!owner) return b;
			return {
				...mapWs(b, owner.id, (w) => ({
					...w,
					focus: next,
					groups: w.groups.map((g) => g.members.includes(next) ? {
						...g,
						active: next
					} : g)
				})),
				active: owner.id
			};
		}
		case "move": {
			const to = neighbor(ws, c.dir);
			if (!ws.focus || !to) return b;
			const order = [...ws.order];
			const i = order.indexOf(ws.focus), j = order.indexOf(to);
			[order[i], order[j]] = [order[j], order[i]];
			return mapWs(b, ws.id, (w) => ({
				...w,
				order
			}));
		}
		case "promote":
			if (!ws.focus) return b;
			return mapWs(b, ws.id, (w) => ({
				...w,
				order: [ws.focus, ...w.order.filter((id) => id !== ws.focus)]
			}));
		case "resize": {
			if (!ws.focus) return b;
			const by = c.by ?? .05;
			const sign = c.dir === "left" || c.dir === "up" ? -1 : 1;
			const f = ws.focus;
			const float = ws.floating[f];
			if (float) {
				const px = 40 * sign;
				const r = c.dir === "left" || c.dir === "right" ? {
					...float,
					w: Math.max(120, float.w + px)
				} : {
					...float,
					h: Math.max(80, float.h + px)
				};
				return mapWs(b, ws.id, (w) => ({
					...w,
					floating: {
						...w.floating,
						[f]: r
					}
				}));
			}
			const horizontal = c.dir === "left" || c.dir === "right";
			if (ws.layout === "master-stack" && horizontal) return mapWs(b, ws.id, (w) => ({
				...w,
				ratio: Math.min(.85, Math.max(.15, w.ratio + by * sign))
			}));
			const cur = ws.weights[f] ?? 1;
			return mapWs(b, ws.id, (w) => ({
				...w,
				weights: {
					...w.weights,
					[f]: Math.min(4, Math.max(.25, cur + by * 4 * sign))
				}
			}));
		}
		case "open": {
			const target = c.ws ?? b.active;
			if (!b.workspaces.some((w) => w.id === target) || b.windows[c.win.id]) return b;
			return {
				...mapWs(b, target, (w) => ({
					...w,
					order: [...w.order, c.win.id],
					focus: c.win.id
				})),
				windows: {
					...b.windows,
					[c.win.id]: c.win
				},
				active: target
			};
		}
		case "close": {
			const id = c.id ?? ws.focus;
			const owner = id ? workspaceOf(b, id) : void 0;
			if (!id || !owner) return b;
			const { [id]: _w, ...windows } = b.windows;
			return {
				...mapWs(b, owner.id, (w0) => {
					const w = ungroup(w0, id);
					const order = w.order.filter((x) => x !== id);
					const { [id]: _f, ...floating } = w.floating;
					const { [id]: _g, ...weights } = w.weights;
					const i = w.order.indexOf(id);
					return {
						...w,
						order,
						floating,
						weights,
						focus: w.focus === id ? order[Math.min(i, order.length - 1)] ?? null : w.focus
					};
				}),
				windows
			};
		}
		case "toWorkspace": {
			const dest = b.workspaces[wsIndex(b, c.ws)];
			const id = ws.focus;
			if (!dest || !id || dest.id === ws.id) return b;
			let n = mapWs(b, ws.id, (w0) => {
				const w = ungroup(w0, id);
				const order = w.order.filter((x) => x !== id);
				const { [id]: _f, ...floating } = w.floating;
				return {
					...w,
					order,
					floating,
					focus: order[0] ?? null
				};
			});
			n = mapWs(n, dest.id, (w) => ({
				...w,
				order: [...w.order, id],
				focus: id
			}));
			return c.follow ? {
				...n,
				active: dest.id
			} : n;
		}
		case "goto": {
			const dest = b.workspaces[wsIndex(b, c.ws)];
			return dest && dest.id !== b.active ? {
				...b,
				active: dest.id
			} : b;
		}
		case "newWorkspace": {
			if (b.workspaces.some((w) => w.id === c.id)) return b;
			const w = {
				...newWorkspace(c.id, c.name, c.kind, b.workspaces.length, c.layout),
				project: c.project
			};
			return {
				...b,
				workspaces: [...b.workspaces, w],
				active: w.id
			};
		}
		case "closeWorkspace": {
			const id = c.id ?? b.active;
			const w = b.workspaces.find((x) => x.id === id);
			if (!w || b.workspaces.length === 1 || w.order.length) return b;
			const workspaces = b.workspaces.filter((x) => x.id !== id).map((x, i) => ({
				...x,
				frame: {
					...frameAt(i),
					w: x.frame.w,
					h: x.frame.h
				}
			}));
			return {
				...b,
				workspaces,
				active: b.active === id ? workspaces[0].id : b.active
			};
		}
		case "renameWorkspace": return mapWs(b, c.id ?? b.active, (w) => {
			const { project: _p, ...rest } = w;
			const project = c.project === void 0 ? w.project : c.project ?? void 0;
			return {
				...rest,
				name: c.name,
				kind: c.kind ?? w.kind,
				...project ? { project } : {}
			};
		});
		case "layout": {
			const to = c.to === "next" ? LAYOUTS[(LAYOUTS.indexOf(ws.layout) + 1) % LAYOUTS.length] : c.to;
			return to === ws.layout ? b : mapWs(b, ws.id, (w) => ({
				...w,
				layout: to
			}));
		}
		case "toggleFloat": {
			const f = ws.focus;
			if (!f) return b;
			if (groupOf(ws, f)) return mapWs(b, ws.id, (w) => ungroup(w, f));
			if (ws.floating[f]) return mapWs(b, ws.id, (w) => {
				const { [f]: _r, ...floating } = w.floating;
				return {
					...w,
					floating
				};
			});
			const p = place(ws).find((x) => x.id === f);
			const r = p ? { ...p.rect } : floatDefault(ws.frame, 0);
			r.y = Math.max(r.y, ws.frame.y + 28);
			return mapWs(b, ws.id, (w) => ({
				...w,
				floating: {
					...w.floating,
					[f]: r
				}
			}));
		}
		case "toggleGroup": {
			const f = ws.focus;
			if (!f || ws.floating[f]) return b;
			const g = groupOf(ws, f);
			if (g) return mapWs(b, ws.id, (w) => ({
				...w,
				groups: w.groups.filter((x) => x.id !== g.id)
			}));
			const tiled = ws.order.filter((id) => !ws.floating[id]);
			const i = tiled.indexOf(f);
			const other = tiled.slice(i + 1).concat(tiled.slice(0, i)).find((id) => id !== f);
			if (!other) return b;
			const og = groupOf(ws, other);
			if (og) return mapWs(b, ws.id, (w) => ({
				...w,
				groups: w.groups.map((x) => x.id === og.id ? {
					...x,
					members: [...x.members, f],
					active: f
				} : x)
			}));
			const ng = {
				id: `g-${f}`,
				members: [f, other],
				active: f
			};
			return mapWs(b, ws.id, (w) => ({
				...w,
				groups: [...w.groups, ng]
			}));
		}
		case "cycleGroup": {
			const g = ws.focus ? groupOf(ws, ws.focus) : void 0;
			if (!g) return b;
			const n = g.members.length;
			const next = g.members[(g.members.indexOf(g.active) + (c.by ?? 1) + n) % n];
			return mapWs(b, ws.id, (w) => ({
				...w,
				focus: next,
				groups: w.groups.map((x) => x.id === g.id ? {
					...x,
					active: next
				} : x)
			}));
		}
		case "swap": {
			const owner = workspaceOf(b, c.a);
			if (!owner || c.a === c.b || !owner.order.includes(c.b)) return b;
			const order = [...owner.order];
			const i = order.indexOf(c.a), j = order.indexOf(c.b);
			[order[i], order[j]] = [order[j], order[i]];
			return mapWs(b, owner.id, (w) => ({
				...w,
				order
			}));
		}
		case "floatRect": {
			const owner = workspaceOf(b, c.id);
			if (!owner || !owner.floating[c.id]) return b;
			const rect = {
				x: c.rect.x,
				y: c.rect.y,
				w: Math.max(160, c.rect.w),
				h: Math.max(100, c.rect.h)
			};
			return mapWs(b, owner.id, (w) => ({
				...w,
				floating: {
					...w.floating,
					[c.id]: rect
				}
			}));
		}
		case "project": {
			const rest = b.projects.filter((p) => p.id !== c.id);
			return {
				...b,
				projects: [...rest, {
					id: c.id,
					name: c.name,
					...c.repo ? { repo: c.repo } : {}
				}]
			};
		}
		case "camera": return {
			...b,
			camera: c.cam
		};
		case "pan": return {
			...b,
			camera: {
				...b.camera,
				x: b.camera.x + c.dx / b.camera.zoom,
				y: b.camera.y + c.dy / b.camera.zoom
			}
		};
		case "zoom": {
			const at = c.at ?? {
				x: ctx.viewport.w / 2,
				y: ctx.viewport.h / 2
			};
			return {
				...b,
				camera: zoomAt(b.camera, c.factor, at.x, at.y)
			};
		}
		case "view": {
			if (c.to === "overview") return {
				...b,
				camera: fitRect(boardBounds(b), ctx.viewport, .04)
			};
			if (c.to === "workspace") return {
				...b,
				camera: fitRect(bounds(ws), ctx.viewport)
			};
			const p = place(ws).find((x) => x.id === ws.focus);
			return p ? {
				...b,
				camera: fitRect(p.rect, ctx.viewport, .03)
			} : b;
		}
	}
}
/** Apply several commands in order. */
var run = (b, cs, ctx) => cs.reduce((acc, c) => reduce(acc, c, ctx), b);
// node_modules/@kvnloo/canvas-wm/src/keys.ts
var NAMED = {
	ArrowLeft: "left",
	ArrowRight: "right",
	ArrowUp: "up",
	ArrowDown: "down",
	Enter: "enter",
	Space: "space",
	Tab: "tab",
	Minus: "-",
	Equal: "=",
	BracketLeft: "[",
	BracketRight: "]",
	Escape: "esc",
	Backquote: "`"
};
/** `Alt+Shift+KeyH` → `alt+shift+h`. Uses the physical key (`code`), so Alt on macOS (which rewrites `key`) works. */
function chord(e) {
	const k = NAMED[e.code] ?? (/^Key[A-Z]$/.test(e.code) ? e.code.slice(3).toLowerCase() : /^Digit\d$/.test(e.code) ? e.code.slice(5) : null);
	if (!k) return null;
	return [
		e.meta && "meta",
		e.ctrl && "ctrl",
		e.alt && "alt",
		e.shift && "shift",
		k
	].filter(Boolean).join("+");
}
/** Normalise a spec like `Shift+Alt+H` into the form `chord` produces. Throws on a spec with no key. */
function parseChord(spec) {
	const parts = spec.toLowerCase().split("+").map((s) => s.trim()).filter(Boolean);
	const key = parts.filter((p) => ![
		"meta",
		"ctrl",
		"alt",
		"shift"
	].includes(p));
	if (key.length !== 1) throw new Error(`bad chord: ${spec}`);
	return [
		"meta",
		"ctrl",
		"alt",
		"shift"
	].filter((m) => parts.includes(m)).concat(key).join("+");
}
var VIM = [
	["h", "left"],
	["j", "down"],
	["k", "up"],
	["l", "right"]
];
var ARROWS = [
	"left",
	"right",
	"up",
	"down"
];
/** i3 / Hyprland muscle memory with Alt as the mod key (the browser keeps Super). */
function defaultKeymap() {
	const m = {};
	for (const [k, d] of [...VIM, ...ARROWS.map((a) => [a, a])]) {
		m[`alt+${k}`] = {
			t: "focus",
			to: d
		};
		m[`alt+shift+${k}`] = {
			t: "move",
			dir: d
		};
		m[`alt+ctrl+${k}`] = {
			t: "resize",
			dir: d
		};
	}
	for (let i = 1; i <= 9; i++) {
		m[`alt+${i}`] = {
			t: "goto",
			ws: i
		};
		m[`alt+shift+${i}`] = {
			t: "toWorkspace",
			ws: i
		};
	}
	Object.assign(m, {
		"alt+tab": {
			t: "focus",
			to: "next"
		},
		"alt+shift+tab": {
			t: "focus",
			to: "prev"
		},
		"alt+enter": { t: "promote" },
		"alt+t": {
			t: "layout",
			to: "next"
		},
		"alt+shift+space": { t: "toggleFloat" },
		"alt+shift+q": { t: "close" },
		"alt+]": {
			t: "goto",
			ws: "next"
		},
		"alt+[": {
			t: "goto",
			ws: "prev"
		},
		"alt+f": {
			t: "view",
			to: "window"
		},
		"alt+w": {
			t: "view",
			to: "workspace"
		},
		"alt+g": { t: "toggleGroup" },
		"alt+shift+]": {
			t: "cycleGroup",
			by: 1
		},
		"alt+shift+[": {
			t: "cycleGroup",
			by: -1
		},
		"alt+o": {
			t: "view",
			to: "overview"
		},
		"alt+=": {
			t: "zoom",
			factor: 1.25
		},
		"alt+-": {
			t: "zoom",
			factor: .8
		}
	});
	return m;
}
/** Merge user overrides over the defaults. A `null` removes a default. Specs are normalised. */
function keymap(overrides = {}) {
	const m = defaultKeymap();
	for (const [spec, cmd] of Object.entries(overrides)) {
		const k = parseChord(spec);
		if (cmd === null) delete m[k];
		else m[k] = cmd;
	}
	return m;
}
var bind = (km, e) => {
	const c = chord(e);
	return c ? km[c] ?? null : null;
};
// node_modules/@kvnloo/canvas-wm/src/serialize.ts
/** Canonical JSON: keys sorted, so equal boards give equal bytes and "identical state" is a string compare. */
function serialize(b) {
	const sort = (v) => Array.isArray(v) ? v.map(sort) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sort(v[k])])) : v;
	return JSON.stringify(sort(b));
}
var fail = (m) => {
	throw new Error(`board: ${m}`);
};
var isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
var str = (v, w) => typeof v === "string" && v ? v : fail(`${w} must be a non-empty string`);
var num = (v, w) => typeof v === "number" && Number.isFinite(v) ? v : fail(`${w} must be a finite number`);
var oneOf = (v, set, w) => set.includes(v) ? v : fail(`${w} must be one of ${set.join("|")}`);
function rect(v, w) {
	if (!isObj(v)) return fail(`${w} must be a rect`);
	return {
		x: num(v.x, `${w}.x`),
		y: num(v.y, `${w}.y`),
		w: num(v.w, `${w}.w`),
		h: num(v.h, `${w}.h`)
	};
}
function win(v, id) {
	if (!isObj(v)) return fail(`window ${id} must be an object`);
	const out = {
		id: str(v.id, "window.id"),
		kind: oneOf(v.kind, WINDOW_KINDS, "window.kind"),
		title: typeof v.title === "string" ? v.title : ""
	};
	if (out.id !== id) fail(`window key ${id} != id ${out.id}`);
	if (typeof v.src === "string") out.src = v.src;
	if (isObj(v.props)) out.props = Object.fromEntries(Object.entries(v.props).filter(([, x]) => [
		"string",
		"number",
		"boolean"
	].includes(typeof x)));
	return out;
}
function workspace(v, windows) {
	if (!isObj(v)) return fail("workspace must be an object");
	const id = str(v.id, "workspace.id");
	const order = Array.isArray(v.order) ? v.order.map((x) => str(x, "order[]")) : fail(`${id}.order must be an array`);
	for (const w of order) if (!windows[w]) fail(`workspace ${id} lists unknown window ${w}`);
	const floating = {};
	if (isObj(v.floating)) {
		for (const [k, r] of Object.entries(v.floating)) if (order.includes(k)) floating[k] = rect(r, `${id}.floating.${k}`);
	}
	const weights = {};
	if (isObj(v.weights)) {
		for (const [k, n] of Object.entries(v.weights)) if (order.includes(k)) weights[k] = num(n, `${id}.weights.${k}`);
	}
	const focus = typeof v.focus === "string" && order.includes(v.focus) ? v.focus : order[0] ?? null;
	return {
		id,
		groups: Array.isArray(v.groups) ? v.groups.filter(isObj).map((g) => {
			const members = Array.isArray(g.members) ? g.members.filter((m) => typeof m === "string" && order.includes(m) && !floating[m]) : [];
			return {
				id: str(g.id, `${id}.groups.id`),
				members,
				active: typeof g.active === "string" && members.includes(g.active) ? g.active : members[0]
			};
		}).filter((g) => g.members.length > 1) : [],
		name: typeof v.name === "string" ? v.name : id,
		kind: oneOf(v.kind, WORKSPACE_KINDS, `${id}.kind`),
		...typeof v.project === "string" ? { project: v.project } : {},
		layout: oneOf(v.layout, LAYOUTS, `${id}.layout`),
		order,
		floating,
		focus,
		weights,
		ratio: Math.min(.85, Math.max(.15, num(v.ratio, `${id}.ratio`))),
		masters: Math.max(1, Math.floor(num(v.masters, `${id}.masters`))),
		frame: rect(v.frame, `${id}.frame`)
	};
}
/** Parse and validate untrusted JSON into a Board. Throws a readable error on bad input. */
function restore(text) {
	let raw;
	try {
		raw = JSON.parse(text);
	} catch {
		return fail("not JSON");
	}
	if (!isObj(raw) || raw.v !== 1) return fail("unsupported version");
	if (!isObj(raw.windows)) return fail("windows must be an object");
	const windows = Object.fromEntries(Object.entries(raw.windows).map(([id, w]) => [id, win(w, id)]));
	const workspaces = Array.isArray(raw.workspaces) ? raw.workspaces.map((w) => workspace(w, windows)) : fail("workspaces must be an array");
	if (!workspaces.length) fail("a board needs at least one workspace");
	const owned = new Set(workspaces.flatMap((w) => w.order));
	for (const id of Object.keys(windows)) if (!owned.has(id)) fail(`window ${id} is in no workspace`);
	const cam = isObj(raw.camera) ? raw.camera : fail("camera missing");
	const active = workspaces.some((w) => w.id === raw.active) ? raw.active : workspaces[0].id;
	const projects = Array.isArray(raw.projects) ? raw.projects.filter(isObj).map((p) => ({
		id: str(p.id, "project.id"),
		name: str(p.name, "project.name"),
		...typeof p.repo === "string" ? { repo: p.repo } : {}
	})) : [];
	return {
		v: 1,
		id: str(raw.id, "id"),
		name: typeof raw.name === "string" ? raw.name : "board",
		projects,
		windows,
		workspaces,
		active,
		camera: {
			x: num(cam.x, "camera.x"),
			y: num(cam.y, "camera.y"),
			zoom: num(cam.zoom, "camera.zoom")
		}
	};
}
// src/desk/pyramid.ts
var grid = (w, h, ts) => ({
	cols: Math.ceil(w / ts),
	rows: Math.ceil(h / ts)
});
/** Standard DZI. `xml` is the .dzi file; `base` is the tile directory (`…/sheet_files/`). */
function parseDzi(xml, base) {
	const attr = (tag, name) => new RegExp(`<${tag}\\b[^>]*\\b${name}="([^"]+)"`).exec(xml)?.[1];
	const tileSize = Number(attr("Image", "TileSize"));
	const overlap = Number(attr("Image", "Overlap") ?? 0);
	const format = attr("Image", "Format") ?? "jpg";
	const width = Number(attr("Size", "Width"));
	const height = Number(attr("Size", "Height"));
	if (![
		tileSize,
		width,
		height
	].every((n) => Number.isFinite(n) && n > 0)) throw new Error("not a DZI document");
	const max = Math.ceil(Math.log2(Math.max(width, height)));
	const levels = [];
	for (let n = 0; n <= max; n++) {
		const s = 2 ** (n - max);
		const w = Math.max(1, Math.ceil(width * s)), h = Math.max(1, Math.ceil(height * s));
		levels.push({
			i: n,
			n,
			w,
			h,
			...grid(w, h, tileSize)
		});
	}
	return {
		width,
		height,
		tileSize,
		overlap,
		format,
		levels,
		base: base.endsWith("/") ? base : base + "/"
	};
}
/** quackles-assets `source.dzi` (JSON despite the name). */
function parseQuackles(json, base) {
	const j = JSON.parse(json);
	if (!j.tileSize || !j.size || !Array.isArray(j.levels)) throw new Error("not a quackles pyramid");
	const levels = [...j.levels].sort((a, b) => b.level - a.level).map((l, i) => ({
		i,
		n: l.level,
		w: l.size[0],
		h: l.size[1],
		...grid(l.size[0], l.size[1], j.tileSize)
	}));
	return {
		width: j.size[0],
		height: j.size[1],
		tileSize: j.tileSize,
		overlap: j.overlap ?? 0,
		format: j.format,
		levels,
		base: base.endsWith("/") ? base : base + "/"
	};
}
/** Either format, by sniffing. `base` is the tile directory. */
function parsePyramid(text, base) {
	return text.trimStart().startsWith("{") ? parseQuackles(text, base) : parseDzi(text, base);
}
var tileUrl = (p, l, col, row) => `${p.base}${l.n}/${col}_${row}.${p.format}`;
/** The image box inside a window rect (screen px): contain-fit, centred. */
function fitImage(p, win) {
	const s = Math.min(win.w / p.width, win.h / p.height);
	const w = p.width * s, h = p.height * s;
	return {
		x: win.x + (win.w - w) / 2,
		y: win.y + (win.h - h) / 2,
		w,
		h
	};
}
/** Coarsest level that still has at least one level pixel per device pixel; the finest if none does. */
function levelFor(p, onScreenW, dpr = 1) {
	const need = onScreenW * dpr;
	return p.levels.find((l) => l.w >= need) ?? p.levels[p.levels.length - 1];
}
/**
* Tiles of `level` that intersect `clip` (screen px), with their draw rectangles.
* `img` is where the whole image sits on screen. With overlap, a tile bitmap carries `overlap` extra px on its
* inner edges; the source rect skips them so adjacent tiles butt exactly.
*/
function visibleTiles(p, level, img, clip) {
	const k = img.w / level.w;
	const ts = p.tileSize, ov = p.overlap;
	const c0 = Math.max(0, Math.floor((clip.x - img.x) / k / ts));
	const c1 = Math.min(level.cols - 1, Math.floor((clip.x + clip.w - img.x) / k / ts));
	const r0 = Math.max(0, Math.floor((clip.y - img.y) / k / ts));
	const r1 = Math.min(level.rows - 1, Math.floor((clip.y + clip.h - img.y) / k / ts));
	const out = [];
	for (let row = r0; row <= r1; row++) for (let col = c0; col <= c1; col++) {
		const x0 = col * ts, y0 = row * ts;
		const x1 = Math.min(level.w, x0 + ts), y1 = Math.min(level.h, y0 + ts);
		const sx = col > 0 ? ov : 0, sy = row > 0 ? ov : 0;
		const url = tileUrl(p, level, col, row);
		out.push({
			key: url,
			url,
			level,
			col,
			row,
			sx,
			sy,
			sw: x1 - x0,
			sh: y1 - y0,
			dx: img.x + x0 * k,
			dy: img.y + y0 * k,
			dw: (x1 - x0) * k,
			dh: (y1 - y0) * k
		});
	}
	return out;
}
// src/desk/tiles.ts
/** Decoded-tile cache budget. A 512 px tile is 1 MB decoded; the budget is what bounds memory, not the image size. */
var BUDGET = 0xc000000;
var MAX_INFLIGHT = 8;
/**
* Streams tiles for any number of pyramids into one LRU. Requests are replaced every frame (`want`), so a tile
* the camera has already left never costs a fetch, and the full image is never loaded.
*/
var TileCache = class {
	cache = /* @__PURE__ */ new Map();
	inflight = /* @__PURE__ */ new Map();
	queue = [];
	dead = /* @__PURE__ */ new Set();
	bytes = 0;
	tick = 0;
	/** Set by the owner: called when a tile lands, so the canvas can repaint. */
	onTile = () => {};
	/** Counters for the perf receipt. */
	stats = {
		fetched: 0,
		failed: 0,
		evicted: 0
	};
	get(url) {
		const e = this.cache.get(url);
		if (e) e.used = ++this.tick;
		return e?.bmp;
	}
	get size() {
		return this.cache.size;
	}
	get resident() {
		return this.bytes;
	}
	/** The tiles to have, most important first. Anything queued but not listed is dropped; in-flight ones the camera left are aborted. */
	want(urls) {
		const set = new Set(urls);
		this.queue = urls.filter((u) => !this.cache.has(u) && !this.inflight.has(u) && !this.dead.has(u));
		for (const [u, c] of this.inflight) if (!set.has(u)) c.abort(), this.inflight.delete(u);
		this.pump();
	}
	pump() {
		while (this.inflight.size < MAX_INFLIGHT && this.queue.length) {
			const url = this.queue.shift();
			const ac = new AbortController();
			this.inflight.set(url, ac);
			fetch(url, { signal: ac.signal }).then((r) => r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))).then((b) => createImageBitmap(b)).then((bmp) => {
				this.inflight.delete(url);
				const bytes = bmp.width * bmp.height * 4;
				this.cache.set(url, {
					bmp,
					bytes,
					used: ++this.tick
				});
				this.bytes += bytes;
				this.stats.fetched++;
				this.evict();
				this.onTile();
				this.pump();
			}).catch((e) => {
				this.inflight.delete(url);
				if (e?.name !== "AbortError") {
					this.dead.add(url);
					this.stats.failed++;
				}
				this.pump();
			});
		}
	}
	evict() {
		if (this.bytes <= BUDGET) return;
		const byAge = [...this.cache.entries()].sort((a, b) => a[1].used - b[1].used);
		for (const [u, e] of byAge) {
			if (this.bytes <= BUDGET * .8) break;
			e.bmp.close();
			this.cache.delete(u);
			this.bytes -= e.bytes;
			this.stats.evicted++;
		}
	}
};
/** Load a pyramid descriptor (`…/sheet.dzi` or quackles `source.dzi`); the tile directory is derived from the URL. */
async function loadPyramid(url) {
	const r = await fetch(url);
	if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
	const text = await r.text();
	const dir = url.replace(/[?#].*$/, "");
	return parsePyramid(text, text.trimStart().startsWith("{") ? dir.replace(/\/[^/]*$/, "") : dir.replace(/\.dzi$/, "_files"));
}
/**
* Paint every job into one canvas. Coarse levels first so a missing fine tile shows blur, never a hole.
* Returns the tile urls it wants fetched (visible, at the right level, most useful first) and a count of what it drew.
*/
function paint$1(ctx, cache, jobs, dpr) {
	const want = [];
	let drawn = 0, missing = 0;
	for (const job of jobs) {
		const { pyramid: p, rect } = job;
		const clip = intersect(rect, job.clip);
		if (!clip) continue;
		const img = fitImage(p, rect);
		const target = levelFor(p, img.w, dpr);
		const floor = Math.max(0, target.i - 3);
		ctx.save();
		ctx.beginPath();
		ctx.rect(clip.x, clip.y, clip.w, clip.h);
		ctx.clip();
		ctx.imageSmoothingEnabled = true;
		ctx.imageSmoothingQuality = "medium";
		for (let i = floor; i <= target.i; i++) {
			const l = p.levels[i];
			if (l.w < 2 && i < target.i) continue;
			for (const t of visibleTiles(p, l, img, clip)) {
				const bmp = cache.get(t.url);
				if (bmp) {
					draw(ctx, bmp, t);
					drawn++;
				} else if (i === target.i) {
					want.push(t.url);
					missing++;
				} else if (i === floor) want.push(t.url);
			}
		}
		ctx.restore();
	}
	return {
		want: [...new Set(want)],
		drawn,
		missing
	};
}
function draw(ctx, bmp, t) {
	ctx.drawImage(bmp, t.sx, t.sy, t.sw, t.sh, t.dx, t.dy, t.dw + .5, t.dh + .5);
}
function intersect(a, b) {
	const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y);
	const r = Math.min(a.x + a.w, b.x + b.w), bt = Math.min(a.y + a.h, b.y + b.h);
	return r > x && bt > y ? {
		x,
		y,
		w: r - x,
		h: bt - y
	} : null;
}
// src/desk/seeds.ts
/** Where the private Dirt-to-AI pyramids are served from: `bin/ripple-review --assets dirt-to-ai=<clone of kvnloo/dirt-to-ai-assets>`. */
var DIRT_STYLES = [
	"A",
	"B",
	"C",
	"D",
	"E"
];
var PAGES = "https://kvnloo.github.io/quackles-assets";
var QUACKLES = [
	"blue",
	"dark",
	"day",
	"night",
	"white",
	"mushroom"
];
var dzi = (id, title, src) => ({
	id,
	kind: "dzi",
	title,
	src
});
var open = (win) => ({
	t: "open",
	win
});
/** The first deliverable: the five Dirt-to-AI style sheets as one tiled workspace, plus a notes workspace. */
function dirtToAi() {
	let b = newBoard("dirt-to-ai", "Dirt to AI");
	b = run(b, [
		{
			t: "renameWorkspace",
			name: "style sheets",
			kind: "review"
		},
		{
			t: "layout",
			to: "grid"
		},
		...DIRT_STYLES.map((s) => open(dzi(`style-${s}`, `Style ${s}`, `/tiles/dirt-to-ai/styles/${s}/sheet.dzi`))),
		{
			t: "newWorkspace",
			id: "ws-notes",
			name: "process",
			kind: "research",
			layout: "master-stack"
		},
		open({
			id: "note-1",
			kind: "note",
			title: "Round 0",
			props: { text: "Five style sheets, 7524x5016 each (37.7 MP, native 1254 px cells). DZI WebP pyramids, tile 254, overlap 1. Zoom into any sheet: only the tiles on screen are loaded." }
		}),
		open({
			id: "repo-assets",
			kind: "repo",
			title: "dirt-to-ai-assets",
			src: "kvnloo/dirt-to-ai-assets"
		}),
		open({
			id: "repo-artifacts",
			kind: "repo",
			title: "dirt-to-ai-artifacts",
			src: "kvnloo/dirt-to-ai-artifacts"
		}),
		{
			t: "goto",
			ws: 1
		},
		{
			t: "focus",
			to: { id: "style-A" }
		},
		{
			t: "view",
			to: "workspace"
		}
	]);
	return {
		...b,
		projects: [{
			id: "dirt-to-ai",
			name: "Dirt to AI",
			repo: "kvnloo/dirt-to-ai-assets"
		}]
	};
}
/** Fallback demo while a private pyramid is not available: quackles-assets' 1 GP pyramids (25820x38730), straight from Pages. */
function quackles() {
	let b = newBoard("quackles", "Quackles");
	b = run(b, [
		{
			t: "renameWorkspace",
			name: "1 GP",
			kind: "media"
		},
		{
			t: "layout",
			to: "grid"
		},
		...QUACKLES.map((v) => open(dzi(`q-${v}`, `Quackles ${v}`, `${PAGES}/${v}/p0000000/gp/source.dzi`))),
		{
			t: "view",
			to: "workspace"
		}
	]);
	return b;
}
/** Perf board: five 1-gigapixel pyramids (5 GP) and one 8K video in one grid. */
function perf(video = "/tiles/perf/8k.mp4") {
	let b = newBoard("perf", "Perf: 5 pyramids + 8K");
	b = run(b, [
		{
			t: "renameWorkspace",
			name: "perf",
			kind: "media"
		},
		{
			t: "layout",
			to: "grid"
		},
		...QUACKLES.slice(0, 5).map((v) => open(dzi(`q-${v}`, `Quackles ${v}`, `${PAGES}/${v}/p0000000/gp/source.dzi`))),
		open({
			id: "v8k",
			kind: "video",
			title: "8K 7680x4320",
			src: video,
			props: { poster: `${video}.jpg` }
		}),
		{
			t: "view",
			to: "workspace"
		}
	]);
	return b;
}
/** Same-origin on purpose: `/pretotypes/` is staged next to the desk (scripts/deploy_desk.sh, `--assets pretotypes=<dir>`), so private hosts need no cross-origin cookies. */
var PRETOTYPES = [
	{
		id: "pt-clay",
		p: "clay",
		title: "Pretotype 1: Claymation Diorama"
	},
	{
		id: "pt-atelier",
		p: "atelier",
		title: "Pretotype 2: Tactile Hardware Atelier"
	},
	{
		id: "pt-world",
		p: "world",
		title: "Pretotype 3: Painterly Living World"
	}
];
var pretotypeUrl = (p, speed = 5) => `/pretotypes/?p=${p}&demo=1&speed=${speed}`;
var GLB_SAMPLE = "https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/Duck/glTF-Binary/Duck.glb";
var MD_SAMPLE = "# Spatial desk\n\nA **tiling window manager** on an *infinite canvas*. Boards hold workspaces; each workspace has a layout and a kind.\n\n- `review`: compare and pick\n- `media`: transport and stats\n- `build`: apps and repos\n\n> Alt+O is overview, Alt+Space finds anything.\n\n[ripple](https://github.com/kvnloo/ripple)";
var CODE_SAMPLE = "// the whole model: a board is data\nexport function run(b: Board, cmds: Command[]): Board {\n  return cmds.reduce((acc, c) => reduce(acc, c), b); // no side effects\n}";
/** The featured board: three live game pretotypes in parallel (demo mode, one control strip), the style sheets, and one of every asset kind. */
function pretotypes() {
	let b = newBoard("pretotypes", "Pretotypes");
	b = run(b, [
		{
			t: "renameWorkspace",
			name: "3 live pretotypes",
			kind: "review"
		},
		{
			t: "layout",
			to: "columns"
		},
		...PRETOTYPES.map((x) => open({
			id: x.id,
			kind: "web",
			title: x.title,
			src: pretotypeUrl(x.p),
			props: { demo: true }
		})),
		{
			t: "newWorkspace",
			id: "ws-sheets",
			name: "style sheets",
			kind: "review",
			layout: "grid"
		},
		...DIRT_STYLES.map((s) => open(dzi(`style-${s}`, `Style ${s}`, `/tiles/dirt-to-ai/styles/${s}/sheet.dzi`))),
		{
			t: "newWorkspace",
			id: "ws-media",
			name: "all media & apps",
			kind: "media",
			layout: "grid"
		},
		open({
			id: "m-glb",
			kind: "glb",
			title: "3D (GLB)",
			src: GLB_SAMPLE
		}),
		open({
			id: "m-md",
			kind: "markdown",
			title: "Markdown",
			props: { text: MD_SAMPLE }
		}),
		open({
			id: "m-code",
			kind: "code",
			title: "Code",
			props: {
				text: CODE_SAMPLE,
				lang: "ts"
			}
		}),
		open({
			id: "m-repo",
			kind: "repo",
			title: "kvnloo/ripple",
			src: "kvnloo/ripple"
		}),
		{
			t: "goto",
			ws: 1
		},
		{
			t: "view",
			to: "workspace"
		}
	]);
	const workspaces = b.workspaces.map((w) => w.id === b.workspaces[0].id ? {
		...w,
		weights: Object.fromEntries(PRETOTYPES.map((x) => [x.id, 2 / 3]))
	} : w);
	return {
		...b,
		workspaces,
		projects: [{
			id: "dirt-to-ai",
			name: "Dirt to AI",
			repo: "kvnloo/idle-clicker"
		}]
	};
}
/** Kevin's hyper-personalized live Command HQ: 5 tiling workspaces backed by live T3 Code, Hermes, Kanban, PRs, and Ripple boards. */
function hq() {
	let b = newBoard("hq", "Kevin · Command HQ");
	b = run(b, [
		{
			t: "renameWorkspace",
			name: "Finish Line",
			kind: "build"
		},
		{
			t: "layout",
			to: "master-stack"
		},
		open({
			id: "hq-finish",
			kind: "note",
			title: "Needs You · Finish Line",
			props: { hqView: "finish-line" }
		}),
		open({
			id: "hq-pulse",
			kind: "note",
			title: "Live Pulse Right Now",
			props: { hqView: "pulse" }
		}),
		{
			t: "newWorkspace",
			id: "ws-streams",
			name: "Streams",
			kind: "research",
			layout: "grid"
		},
		open({
			id: "hq-streams",
			kind: "note",
			title: "6 Product Streams",
			props: { hqView: "streams" }
		}),
		{
			t: "newWorkspace",
			id: "ws-chats",
			name: "Chats",
			kind: "research",
			layout: "master-stack"
		},
		open({
			id: "hq-inbox",
			kind: "note",
			title: "Unified T3 + Hermes Feed",
			props: { hqView: "inbox" }
		}),
		open({
			id: "hq-reader",
			kind: "note",
			title: "Live Transcript & Follow-Up",
			props: { hqView: "reader" }
		}),
		{
			t: "newWorkspace",
			id: "ws-shipyard",
			name: "PRs",
			kind: "review",
			layout: "grid"
		},
		open({
			id: "hq-shipyard",
			kind: "note",
			title: "PR Shipyard · Open Across Repos",
			props: { hqView: "shipyard" }
		}),
		{
			t: "newWorkspace",
			id: "ws-boards",
			name: "Boards",
			kind: "media",
			layout: "grid"
		},
		open({
			id: "hq-boards",
			kind: "note",
			title: "Spatial Boards & Captures",
			props: { hqView: "boards" }
		}),
		{
			t: "goto",
			ws: 1
		},
		{
			t: "focus",
			to: { id: "hq-finish" }
		},
		{
			t: "view",
			to: "workspace"
		}
	]);
	return b;
}
/** Ripple × Taku OS × Orbitals × Elements: 5 spatial workspaces in Taku Pearl light-glass. */
function taku() {
	let b = newBoard("taku", "Taku × Ripple · Orbitals");
	b = run(b, [
		{
			t: "renameWorkspace",
			name: "Feed & Orbitals",
			kind: "build"
		},
		{
			t: "layout",
			to: "master-stack"
		},
		open({
			id: "taku-feed",
			kind: "note",
			title: "Taku Feed · Morning Brief",
			props: { takuView: "feed" }
		}),
		open({
			id: "taku-orbitals",
			kind: "note",
			title: "Orbitals · Multi-Model Voice Call",
			props: { takuView: "orbitals" }
		}),
		{
			t: "newWorkspace",
			id: "ws-monitors",
			name: "Virtual Monitors",
			kind: "media",
			layout: "grid"
		},
		open({
			id: "taku-mirror-2",
			kind: "note",
			title: "Display 2 · X DM Draft",
			props: {
				takuView: "mirror",
				slotKey: "display-2"
			}
		}),
		open({
			id: "taku-mirror-3",
			kind: "note",
			title: "Display 3 · PR #89 CI",
			props: {
				takuView: "mirror",
				slotKey: "display-3"
			}
		}),
		open({
			id: "taku-mirror-4",
			kind: "note",
			title: "Display 4 · Flight + Calendar",
			props: {
				takuView: "mirror",
				slotKey: "display-4"
			}
		}),
		open({
			id: "taku-mirror-5",
			kind: "note",
			title: "Display 5 · UIAutomator2 Action",
			props: {
				takuView: "mirror",
				slotKey: "display-5"
			}
		}),
		open({
			id: "taku-mirror-6",
			kind: "note",
			title: "Display 6 · Elements Build",
			props: {
				takuView: "mirror",
				slotKey: "display-6"
			}
		}),
		open({
			id: "taku-mirror-7",
			kind: "note",
			title: "Display 7 · Warp TV Ad-Mute",
			props: {
				takuView: "mirror",
				slotKey: "display-7"
			}
		}),
		{
			t: "newWorkspace",
			id: "ws-elements",
			name: "Elements Brain & AODL",
			kind: "research",
			layout: "master-stack"
		},
		open({
			id: "taku-elements",
			kind: "note",
			title: "Elements Brain · TypeSafe Jev & BYO",
			props: { takuView: "elements" }
		}),
		open({
			id: "taku-aodl",
			kind: "note",
			title: "AODL · 15 Topologies + C(RAID)",
			props: { takuView: "aodl" }
		}),
		{
			t: "newWorkspace",
			id: "ws-ink",
			name: "S-Pen & Voice",
			kind: "review",
			layout: "master-stack"
		},
		open({
			id: "taku-ink",
			kind: "note",
			title: "S-Pen Ink · ripple.review/v1",
			props: { takuView: "ink" }
		}),
		{
			t: "newWorkspace",
			id: "ws-tailnet",
			name: "Tailnet Mesh",
			kind: "research",
			layout: "grid"
		},
		open({
			id: "taku-tailnet",
			kind: "note",
			title: "Tailnet Mesh · Multi-Canvas Sync",
			props: { takuView: "tailnet" }
		}),
		{
			t: "goto",
			ws: 1
		},
		{
			t: "focus",
			to: { id: "taku-orbitals" }
		},
		{
			t: "view",
			to: "workspace"
		}
	]);
	const workspaces = b.workspaces.map((w) => {
		if (w.id === "ws1") return {
			...w,
			ratio: .36
		};
		if (w.id === "ws-elements") return {
			...w,
			ratio: .38
		};
		return w;
	});
	return {
		...b,
		workspaces
	};
}
var SEEDS = {
	taku,
	hq,
	pretotypes,
	"dirt-to-ai": dirtToAi,
	quackles,
	perf: () => perf()
};
// src/desk/store.ts
var writeHeaders = {
	"content-type": "application/json",
	"x-ripple": "1"
};
var key$1 = (id) => `ripple.desk.board.${id}`;
var localStore = {
	kind: "local",
	async load(id) {
		try {
			const t = localStorage.getItem(key$1(id));
			return t ? restore(t) : null;
		} catch {
			return null;
		}
	},
	async save(b) {
		try {
			localStorage.setItem(key$1(b.id), serialize(b));
		} catch {}
	},
	async list() {
		const out = [];
		try {
			for (let i = 0; i < localStorage.length; i++) {
				const k = localStorage.key(i);
				if (k.startsWith("ripple.desk.board.")) out.push({
					id: k.slice(18),
					name: restore(localStorage.getItem(k)).name
				});
			}
		} catch {}
		return out;
	}
};
var serverStore = {
	kind: "server",
	async load(id) {
		const r = await fetch(`/api/boards/${encodeURIComponent(id)}`);
		if (r.status === 404) return null;
		if (!r.ok) throw new Error(`board ${id}: HTTP ${r.status}`);
		return restore(await r.text());
	},
	async save(b) {
		const r = await fetch(`/api/boards/${encodeURIComponent(b.id)}`, {
			method: "PUT",
			headers: writeHeaders,
			body: serialize(b)
		});
		if (!r.ok) throw new Error(`save ${b.id}: HTTP ${r.status}`);
	},
	async list() {
		const r = await fetch("/api/boards");
		return r.ok ? await r.json() : [];
	}
};
/** The server answers /api/boards as JSON; any other host (static preview) answers HTML or 404. */
async function pickStore() {
	try {
		const r = await fetch("/api/boards");
		if (r.ok && (r.headers.get("content-type") ?? "").includes("json")) return serverStore;
	} catch {}
	return localStore;
}
/**
* `columns` gives each column weight x half the frame, so three unweighted columns run 1.5 frames wide and the third
* sits off-screen. A columns workspace with no weights at all gets 2/n each, so the strip fills its frame exactly.
* Weights the user set are kept.
*/
function fitColumns(b) {
	let changed = false;
	const workspaces = b.workspaces.map((w) => {
		if (w.layout !== "columns" || w.order.length === 0 || w.order.some((id) => w.weights[id] !== void 0)) return w;
		changed = true;
		return {
			...w,
			weights: Object.fromEntries(w.order.map((id) => [id, 2 / w.order.length]))
		};
	});
	return changed ? {
		...b,
		workspaces
	} : b;
}
/** Boards opened from a save: their camera is the user's and is never auto-fitted away. */
var restoredIds = /* @__PURE__ */ new Set();
/** The saved board, or a fresh seed for a known id (saved at once, so the next open is the same board). */
async function openBoard(store, id) {
	const saved = await store.load(id);
	if (saved) {
		restoredIds.add(saved.id);
		return fitColumns(saved);
	}
	const seed = SEEDS[id];
	if (!seed) throw new Error(`no board "${id}"`);
	const b = seed();
	await store.save(b);
	return b;
}
// src/desk/md.tsx
/**
* Markdown and code as React nodes. No HTML string is ever built, so nothing in the source can inject markup:
* text is text, links keep only http(s)/mailto/relative hrefs. A small subset on purpose (what notes and READMEs use).
*/
var SAFE_HREF = /^(https?:|mailto:|#|\/|\.\.?\/)/i;
function inline(src, key = "") {
	const out = [];
	const re = /(`[^`]+`)|(\*\*[^*]+\*\*)|(\*[^*\s][^*]*\*)|(\[[^\]]+\]\([^)\s]+\))/g;
	let last = 0, m, n = 0;
	while (m = re.exec(src)) {
		if (m.index > last) out.push(src.slice(last, m.index));
		const t = m[0], k = `${key}${n++}`;
		if (m[1]) out.push(/* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", { children: t.slice(1, -1) }, k));
		else if (m[2]) out.push(/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: inline(t.slice(2, -2), k) }, k));
		else if (m[3]) out.push(/* @__PURE__ */ (0, import_jsx_runtime.jsx)("em", { children: inline(t.slice(1, -1), k) }, k));
		else {
			const [, label, href] = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(t);
			out.push(SAFE_HREF.test(href) ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("a", {
				href,
				target: "_blank",
				rel: "noreferrer noopener",
				children: label
			}, k) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: label }, k));
		}
		last = m.index + t.length;
	}
	if (last < src.length) out.push(src.slice(last));
	return out;
}
function Markdown({ text }) {
	const lines = text.replace(/\r\n?/g, "\n").split("\n");
	const blocks = [];
	let i = 0, k = 0;
	while (i < lines.length) {
		const line = lines[i];
		const key = k++;
		const fence = /^```(\w*)/.exec(line);
		if (fence) {
			const body = [];
			for (i++; i < lines.length && !lines[i].startsWith("```"); i++) body.push(lines[i]);
			i++;
			blocks.push(/* @__PURE__ */ (0, import_jsx_runtime.jsx)("pre", {
				className: "dk-code",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Code, {
					text: body.join("\n"),
					lang: fence[1] || "txt"
				})
			}, key));
			continue;
		}
		const h = /^(#{1,6})\s+(.*)$/.exec(line);
		if (h) {
			const Tag = `h${h[1].length}`;
			blocks.push(/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Tag, { children: inline(h[2], `${key}h`) }, key));
			i++;
			continue;
		}
		if (/^\s*([-*_])\1{2,}\s*$/.test(line)) {
			blocks.push(/* @__PURE__ */ (0, import_jsx_runtime.jsx)("hr", {}, key));
			i++;
			continue;
		}
		if (/^>\s?/.test(line)) {
			const q = [];
			for (; i < lines.length && /^>\s?/.test(lines[i]); i++) q.push(lines[i].replace(/^>\s?/, ""));
			blocks.push(/* @__PURE__ */ (0, import_jsx_runtime.jsx)("blockquote", { children: inline(q.join(" "), `${key}q`) }, key));
			continue;
		}
		const li = /^\s*([-*]|\d+\.)\s+/.exec(line);
		if (li) {
			const ordered = /\d/.test(li[1]);
			const items = [];
			for (; i < lines.length && /^\s*([-*]|\d+\.)\s+/.test(lines[i]); i++) items.push(lines[i].replace(/^\s*([-*]|\d+\.)\s+/, ""));
			const kids = items.map((t, j) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("li", { children: inline(t, `${key}l${j}`) }, j));
			blocks.push(ordered ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ol", { children: kids }, key) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", { children: kids }, key));
			continue;
		}
		if (!line.trim()) {
			i++;
			continue;
		}
		const p = [];
		for (; i < lines.length && lines[i].trim() && !/^(#{1,6}\s|```|>|\s*([-*]|\d+\.)\s)/.test(lines[i]); i++) p.push(lines[i]);
		blocks.push(/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: inline(p.join(" "), `${key}p`) }, key));
	}
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "dk-md",
		"data-testid": "markdown",
		children: blocks
	});
}
var KEYWORDS = new Set("const let var function return if else for while do switch case break continue new class extends import export from default async await try catch finally throw typeof instanceof in of interface type enum implements public private readonly static void null undefined true false this super def lambda pass with as yield raise global nonlocal and or not is None True False self fn mut pub struct impl use match loop where trait".split(" "));
/** A tokenizer, not a parser: comments, strings, numbers, keywords. Enough to read code in a window. */
function Code({ text, lang }) {
	const re = new RegExp(`(${lang === "py" || lang === "python" || lang === "sh" || lang === "bash" || lang === "yaml" || lang === "yml" || lang === "toml" ? "#.*" : "\\/\\/.*|\\/\\*[\\s\\S]*?\\*\\/"})|("(?:\\\\.|[^"\\\\\\n])*"|'(?:\\\\.|[^'\\\\\\n])*'|\`(?:\\\\.|[^\`\\\\])*\`)|(\\b\\d[\\d_.]*\\b)|([A-Za-z_$][\\w$]*)`, "g");
	const out = [];
	let last = 0, m, n = 0;
	while (m = re.exec(text)) {
		if (m.index > last) out.push(text.slice(last, m.index));
		const cls = m[1] ? "c" : m[2] ? "s" : m[3] ? "n" : KEYWORDS.has(m[4]) ? "k" : "";
		out.push(cls ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
			className: `tk-${cls}`,
			children: m[0]
		}, n++) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_react.Fragment, { children: m[0] }, n++));
		last = m.index + m[0].length;
	}
	if (last < text.length) out.push(text.slice(last));
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", {
		"data-lang": lang,
		children: out
	});
}
var langOf = (src = "", given) => typeof given === "string" && given ? given : (/\.([a-z0-9]+)(?:[?#].*)?$/i.exec(src)?.[1] ?? "txt").toLowerCase();
// src/desk/hq.tsx
var HqCtx = (0, import_react.createContext)(null);
var STREAM_LABELS = {
	all: "All streams",
	elements: "Elements",
	ripple: "Ripple",
	z0live: "z0live & Atlases",
	limitless: "Limitless & Flow",
	director: "Director & Worlds",
	fleet: "Zer0 Fleet & OSS"
};
function fmtAge(min) {
	if (!Number.isFinite(min) || min >= 99999) return "unknown";
	if (min < 1) return "just now";
	if (min < 60) return `${min}m`;
	const h = Math.round(min / 60);
	if (h < 48) return `${h}h`;
	return `${Math.round(h / 24)}d`;
}
function boardHref(boardId) {
	const u = new URL(location.href);
	u.searchParams.set("mode", "desk");
	u.searchParams.set("board", boardId);
	return u.toString();
}
function HqProvider({ active, gotoWorkspace, children }) {
	const [snap, setSnap] = (0, import_react.useState)(null);
	const [error, setError] = (0, import_react.useState)(null);
	const [busy, setBusy] = (0, import_react.useState)(false);
	const [stream, setStream] = (0, import_react.useState)("all");
	const [selectedChat, setSelectedChat] = (0, import_react.useState)(null);
	const [transcript, setTranscript] = (0, import_react.useState)({
		loading: false,
		messages: []
	});
	const [toast, setToast] = (0, import_react.useState)(null);
	const refresh = (0, import_react.useCallback)(async () => {
		if (!active) return;
		try {
			const r = await fetch("/api/hq/snapshot");
			if (!r.ok) throw new Error(`HTTP ${r.status}`);
			const data = await r.json();
			setSnap(data);
			setError(null);
		} catch (e) {
			setError(e instanceof Error ? e.message : "Could not load live HQ snapshot");
		}
	}, [active]);
	(0, import_react.useEffect)(() => {
		if (!active) return;
		refresh();
		const id = window.setInterval(() => void refresh(), 15e3);
		return () => window.clearInterval(id);
	}, [active, refresh]);
	const selectChat = (0, import_react.useCallback)((c) => {
		setSelectedChat(c);
		setTranscript({
			loading: true,
			messages: []
		});
		const q = new URLSearchParams({
			harness: c.harness,
			id: c.id,
			...c.profile ? { profile: c.profile } : {}
		});
		fetch(`/api/hq/transcript?${q.toString()}`).then(async (r) => {
			const body = await r.json();
			if (!r.ok) throw new Error(body.error ?? `HTTP ${r.status}`);
			setTranscript({
				loading: false,
				messages: body.messages ?? []
			});
		}).catch((e) => setTranscript({
			loading: false,
			error: e instanceof Error ? e.message : "Failed",
			messages: []
		}));
	}, []);
	const runAction = (0, import_react.useCallback)(async (body) => {
		setBusy(true);
		try {
			const r = await fetch("/api/hq/action", {
				method: "POST",
				headers: {
					"content-type": "application/json",
					"x-ripple": "1"
				},
				body: JSON.stringify(body)
			});
			const j = await r.json().catch(() => ({}));
			if (!r.ok || !j.ok) {
				setToast({
					kind: "err",
					text: j.error ?? `Action failed (${r.status})`
				});
				return false;
			}
			setToast({
				kind: "ok",
				text: j.message ?? "Done"
			});
			refresh();
			return true;
		} catch (e) {
			setToast({
				kind: "err",
				text: e instanceof Error ? e.message : "Network error"
			});
			return false;
		} finally {
			setBusy(false);
		}
	}, [refresh]);
	const openBoard = (0, import_react.useCallback)((id) => {
		location.href = boardHref(id);
	}, []);
	const value = (0, import_react.useMemo)(() => ({
		snap,
		error,
		busy,
		stream,
		setStream,
		selectedChat,
		transcript,
		selectChat,
		toast,
		clearToast: () => setToast(null),
		refresh,
		runAction,
		openBoard,
		gotoWorkspace
	}), [
		snap,
		error,
		busy,
		stream,
		selectedChat,
		transcript,
		selectChat,
		toast,
		refresh,
		runAction,
		openBoard,
		gotoWorkspace
	]);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(HqCtx.Provider, {
		value,
		children
	});
}
function useHq() {
	const c = (0, import_react.useContext)(HqCtx);
	if (!c) throw new Error("HqView used outside HqProvider");
	return c;
}
function StreamBar() {
	const { stream, setStream, snap } = useHq();
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "hq-row",
		role: "group",
		"aria-label": "Filter product stream",
		children: [
			"all",
			"elements",
			"ripple",
			"z0live",
			"limitless",
			"director",
			"fleet"
		].map((k) => {
			const s = snap?.streams.find((x) => x.id === k);
			const badge = s && s.running > 0 ? ` · ${s.running}` : "";
			return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
				type: "button",
				className: `hq-chip${stream === k ? " is-on" : ""}`,
				onClick: () => setStream(k),
				children: [STREAM_LABELS[k], badge]
			}, k);
		})
	});
}
function ToastBar() {
	const { toast, clearToast } = useHq();
	if (!toast) return null;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: `hq-toast${toast.kind === "err" ? " is-err" : ""}`,
		role: "status",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: toast.text }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
			type: "button",
			className: "hq-btn",
			onClick: clearToast,
			children: "Dismiss"
		})]
	});
}
function QuickCapture({ defaultStream }) {
	const { runAction, busy } = useHq();
	const [line, setLine] = (0, import_react.useState)("");
	const [target, setTarget] = (0, import_react.useState)("kanban");
	const [board, setBoard] = (0, import_react.useState)("default");
	const [assignee, setAssignee] = (0, import_react.useState)("tek");
	const submit = async (e) => {
		e.preventDefault();
		if (!line.trim()) return;
		if (await runAction({
			kind: "capture",
			line: line.trim(),
			target,
			board,
			assignee,
			stream: defaultStream && defaultStream !== "all" ? defaultStream : void 0
		})) setLine("");
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
		className: "hq-compose",
		onSubmit: submit,
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "hq-row",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
				className: "hq-input",
				placeholder: "Capture a request, ship task, or unblock note…",
				value: line,
				onChange: (e) => setLine(e.target.value),
				disabled: busy
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
				type: "submit",
				className: "hq-btn is-primary",
				disabled: busy || !line.trim(),
				children: target === "kanban" ? "Create Card" : "Queue Note"
			})]
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "hq-row",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
				className: "hq-select",
				"aria-label": "Target",
				value: target,
				onChange: (e) => setTarget(e.target.value),
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
					value: "kanban",
					children: "Hermes Kanban Card"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
					value: "queue",
					children: "Ripple Agent Queue"
				})]
			}), target === "kanban" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
				className: "hq-select",
				"aria-label": "Board",
				value: board,
				onChange: (e) => setBoard(e.target.value),
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
						value: "default",
						children: "board: default"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
						value: "z0live",
						children: "board: z0live"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
						value: "rsi",
						children: "board: rsi"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
						value: "upstream",
						children: "board: upstream"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
						value: "gev",
						children: "board: gev"
					})
				]
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
				className: "hq-select",
				"aria-label": "Assignee",
				value: assignee,
				onChange: (e) => setAssignee(e.target.value),
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
						value: "tek",
						children: "@tek"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
						value: "poteto",
						children: "@poteto"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
						value: "director",
						children: "@director"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
						value: "matt",
						children: "@matt"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
						value: "pc",
						children: "@pc"
					})
				]
			})] })]
		})]
	});
}
function FinishLineView() {
	const { snap, error, busy, stream, runAction, selectChat, gotoWorkspace, refresh } = useHq();
	const [replyFor, setReplyFor] = (0, import_react.useState)(null);
	const [replyText, setReplyText] = (0, import_react.useState)("");
	if (error) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "hq-pane",
		"data-chrome": true,
		"data-scroll": true,
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "hq-toast is-err",
			children: error
		})
	});
	if (!snap) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "hq-pane",
		"data-chrome": true,
		"data-scroll": true,
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "hq-empty",
			children: "Loading live Studio state…"
		})
	});
	const d = snap.decidedAction;
	const readyPrs = snap.prs.filter((p) => !p.isDraft && (stream === "all" || p.stream === stream)).slice(0, 6);
	const ownerBlocked = snap.kanban.blocked.filter((c) => c.ownerAction && (stream === "all" || c.stream === stream)).slice(0, 8);
	const waitingChats = snap.hermes.filter((h) => h.waitingOnKevin && (stream === "all" || h.stream === stream)).slice(0, 5);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "hq-pane",
		"data-chrome": true,
		"data-scroll": true,
		"data-testid": "hq-finish-line",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ToastBar, {}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
				className: "hq-hero",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "hq-between",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
							className: "hq-kicker",
							children: ["One Decided Next Move · ", STREAM_LABELS[d.stream]]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							className: "hq-chip",
							onClick: () => void refresh(),
							children: ["Refresh · ", fmtAge(0)]
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", { children: d.title }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: d.why }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "hq-row",
						children: [
							d.kind === "pr" && d.url && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("a", {
								className: "hq-btn is-primary",
								href: d.url,
								target: "_blank",
								rel: "noreferrer",
								children: [d.actionLabel, " ↗"]
							}),
							d.kind === "kanban" && d.taskId && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								className: "hq-btn is-primary",
								disabled: busy,
								onClick: () => void runAction({
									kind: "kanban_unblock",
									taskId: d.taskId,
									board: d.board ?? "default"
								}),
								children: d.actionLabel
							}),
							d.kind === "chat" && d.sessionId && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								className: "hq-btn is-primary",
								onClick: () => {
									selectChat({
										harness: "hermes",
										id: d.sessionId,
										profile: d.profile,
										title: d.title,
										stream: d.stream
									});
									gotoWorkspace?.("ws-chats");
								},
								children: d.actionLabel
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("a", {
								className: "hq-btn",
								href: snap.t3BaseUrl,
								target: "_blank",
								rel: "noreferrer",
								children: "Open T3 Code ↗"
							})
						]
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "hq-kpis",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: `hq-kpi${snap.summary.runningThreads + snap.summary.runningWorkers > 0 ? " is-ok" : ""}`,
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: snap.summary.runningThreads + snap.summary.runningWorkers }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
							"Running now (",
							snap.summary.runningThreads,
							" T3 · ",
							snap.summary.runningWorkers,
							" Hermes)"
						] })]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: `hq-kpi${snap.summary.readyPrs > 0 ? " is-hot" : ""}`,
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: snap.prsFreshness === "unknown" ? "…" : snap.summary.readyPrs }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
							"Ready PRs (",
							snap.summary.openPrs,
							" open)"
						] })]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: `hq-kpi${snap.summary.ownerBlockedCards > 0 ? " is-warn" : ""}`,
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: snap.summary.ownerBlockedCards }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
							"Blocked on you (",
							snap.summary.blockedCards,
							" total)"
						] })]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "hq-kpi",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: snap.summary.waitingChats }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Chats waiting on reply" })]
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(QuickCapture, { defaultStream: stream }),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(StreamBar, {}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
				className: "hq-sec",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "hq-sec-head",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { children: "Ready PRs to Ship" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: snap.prsFreshness === "unknown" ? "polling GitHub…" : `${readyPrs.length} shown` })]
				}), readyPrs.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "hq-empty",
					children: snap.prsFreshness === "unknown" ? "Fetching open PRs from GitHub (refreshes automatically)…" : "No ready PRs in this stream."
				}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "hq-list",
					children: readyPrs.map((p) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "hq-item",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "hq-between",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "hq-tag is-gold",
									children: [
										p.repo,
										"#",
										p.number
									]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "hq-mono",
									children: [
										STREAM_LABELS[p.stream],
										" · ",
										fmtAge(p.ageMin)
									]
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "hq-item-title",
								children: p.title
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "hq-row",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("a", {
									className: "hq-btn is-primary",
									href: p.url,
									target: "_blank",
									rel: "noreferrer",
									children: "Review & Merge ↗"
								})
							})
						]
					}, p.url))
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
				className: "hq-sec",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "hq-sec-head",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { children: "Blocked Cards Needing Your OK" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [ownerBlocked.length, " shown"] })]
				}), ownerBlocked.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "hq-empty",
					children: "No owner-blocked cards in this stream."
				}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "hq-list",
					children: ownerBlocked.map((c) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "hq-item",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "hq-between",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "hq-row",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "hq-tag is-warn",
											children: c.id
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
											className: "hq-tag",
											children: ["@", c.assignee]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "hq-tag",
											children: c.board
										}),
										c.priority > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
											className: "hq-tag is-gold",
											children: ["P", c.priority]
										})
									]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "hq-mono",
									children: fmtAge(c.ageMin)
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "hq-item-title",
								children: c.title
							}),
							c.reason && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "hq-item-sub",
								children: c.reason
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "hq-row",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									className: "hq-btn is-primary",
									disabled: busy,
									onClick: () => void runAction({
										kind: "kanban_unblock",
										taskId: c.id,
										board: c.board
									}),
									children: "Approve & Unblock"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									className: "hq-btn",
									onClick: () => setReplyFor(replyFor === c.id ? null : c.id),
									children: "Comment"
								})]
							}),
							replyFor === c.id && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "hq-row",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									className: "hq-input",
									placeholder: `Reply on ${c.id}…`,
									value: replyText,
									onChange: (e) => setReplyText(e.target.value)
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									className: "hq-btn is-primary",
									disabled: busy || !replyText.trim(),
									onClick: async () => {
										if (await runAction({
											kind: "kanban_comment",
											taskId: c.id,
											board: c.board,
											text: replyText.trim()
										})) {
											setReplyText("");
											setReplyFor(null);
										}
									},
									children: "Post"
								})]
							})
						]
					}, `${c.board}:${c.id}`))
				})]
			}),
			waitingChats.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
				className: "hq-sec",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "hq-sec-head",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { children: "Resurfaced Chats Waiting on You" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: waitingChats.length })]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "hq-list",
					children: waitingChats.map((h) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "hq-item",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "hq-between",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "hq-tag is-gold",
									children: [
										"@",
										h.profile,
										" · ",
										h.messageCount,
										" msgs"
									]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "hq-mono",
									children: fmtAge(h.ageMin)
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "hq-item-title",
								children: h.title
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "hq-item-sub",
								children: h.lastReply
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "hq-row",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									className: "hq-btn",
									onClick: () => {
										selectChat({
											harness: "hermes",
											id: h.id,
											profile: h.profile,
											title: h.title,
											stream: h.stream
										});
										gotoWorkspace?.("ws-chats");
									},
									children: "Read Transcript"
								})
							})
						]
					}, `${h.profile}:${h.id}`))
				})]
			})
		]
	});
}
function PulseView() {
	const { snap, selectChat, gotoWorkspace } = useHq();
	if (!snap) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "hq-pane",
		"data-chrome": true,
		"data-scroll": true,
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "hq-empty",
			children: "Connecting to live pulse…"
		})
	});
	const runningT3 = snap.threads.filter((t) => t.status === "running");
	const liveHermes = snap.hermes.filter((h) => h.live);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "hq-pane",
		"data-chrome": true,
		"data-scroll": true,
		"data-testid": "hq-pulse",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
				className: "hq-sec",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "hq-sec-head",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { children: "Running T3 Code Threads" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [runningT3.length, " active"] })]
				}), runningT3.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "hq-empty",
					children: "No T3 Code threads currently running."
				}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "hq-list",
					children: runningT3.map((t) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "hq-item",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "hq-between",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "hq-tag is-live",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { className: "hq-dot" }),
										"running · ",
										t.model
									]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "hq-mono",
									children: STREAM_LABELS[t.stream]
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "hq-item-title",
								children: t.title
							}),
							t.lastPreview && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "hq-item-sub",
								children: t.lastPreview
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "hq-row",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("a", {
									className: "hq-btn is-primary",
									href: t.url,
									target: "_blank",
									rel: "noreferrer",
									children: "Open in T3 ↗"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									className: "hq-btn",
									onClick: () => {
										selectChat({
											harness: "t3",
											id: t.id,
											title: t.title,
											url: t.url,
											stream: t.stream
										});
										gotoWorkspace?.("ws-chats");
									},
									children: "Inspect"
								})]
							})
						]
					}, t.id))
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
				className: "hq-sec",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "hq-sec-head",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { children: "Running Hermes Workers & Live Sessions" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
						snap.kanban.running.length,
						" cards · ",
						liveHermes.length,
						" sessions"
					] })]
				}), snap.kanban.running.length === 0 && liveHermes.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "hq-empty",
					children: "No Hermes workers running right now."
				}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "hq-list",
					children: [snap.kanban.running.map((c) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "hq-item",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "hq-between",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "hq-tag is-live",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { className: "hq-dot" }),
									"@",
									c.assignee,
									" · ",
									c.id
								]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "hq-mono",
								children: [
									c.board,
									" · ",
									fmtAge(c.ageMin)
								]
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "hq-item-title",
							children: c.title
						})]
					}, `${c.board}:${c.id}`)), liveHermes.map((h) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "hq-item",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "hq-between",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "hq-tag is-live",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { className: "hq-dot" }),
									"@",
									h.profile,
									" · ",
									h.messageCount,
									" msgs"
								]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "hq-mono",
								children: fmtAge(h.ageMin)
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "hq-item-title",
							children: h.title
						})]
					}, `${h.profile}:${h.id}`))]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
				className: "hq-sec",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "hq-sec-head",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { children: "Studio Services & Apps" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
						snap.summary.servicesUp,
						"/",
						snap.summary.servicesTotal,
						" up"
					] })]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "hq-svcs",
					children: snap.services.map((s) => {
						const dot = s.status === "up" ? "hq-dot" : s.status === "down" ? "hq-dot is-down" : "hq-dot is-unk";
						const inner = /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { className: dot }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: s.name }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: s.detail })] })] });
						return s.url ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("a", {
							className: "hq-svc",
							href: s.url,
							target: "_blank",
							rel: "noreferrer",
							children: inner
						}, s.id) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "hq-svc",
							children: inner
						}, s.id);
					})
				})]
			})
		]
	});
}
function StreamsView() {
	const { snap, stream, setStream, openBoard, gotoWorkspace } = useHq();
	if (!snap) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "hq-pane",
		"data-chrome": true,
		"data-scroll": true,
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "hq-empty",
			children: "Loading product streams…"
		})
	});
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "hq-pane",
		"data-chrome": true,
		"data-scroll": true,
		"data-testid": "hq-streams",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "hq-between",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "hq-kicker",
				children: "6 Product Streams · Click any stream to cross-filter your desk"
			}), stream !== "all" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
				type: "button",
				className: "hq-chip is-on",
				onClick: () => setStream("all"),
				children: [
					"Clear filter (",
					STREAM_LABELS[stream],
					") ×"
				]
			})]
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "hq-grid-3",
			children: snap.streams.map((s) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", {
				className: `hq-stream-card${stream === s.id ? " is-active" : ""}`,
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "hq-between",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", { children: s.name }), s.running > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
							className: "hq-tag is-live",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { className: "hq-dot" }),
								s.running,
								" live"
							]
						}) : s.waiting > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
							className: "hq-tag is-warn",
							children: [s.waiting, " waiting"]
						}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "hq-tag",
							children: "idle"
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "hq-item-sub",
						children: s.tagline
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "hq-stream-stats",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: s.threads }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: "T3 Chats" })] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("b", { children: [
								s.readyPrs,
								"/",
								s.openPrs
							] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: "Ready PRs" })] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: s.ready }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: "Ready" })] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: s.blocked }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: "Blocked" })] })
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "hq-item-sub",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "Latest:" }),
							" ",
							s.topItem
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "hq-row",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							className: "hq-btn is-primary",
							onClick: () => {
								setStream(s.id);
								gotoWorkspace?.("ws-chats");
							},
							children: "Inspect Stream"
						}), s.boards.map((b) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							className: "hq-chip",
							onClick: () => openBoard(b.id),
							children: [
								"Board: ",
								b.id,
								" ↗"
							]
						}, b.id))]
					})
				]
			}, s.id))
		})]
	});
}
function InboxView() {
	const { snap, stream, selectedChat, selectChat } = useHq();
	const [harness, setHarness] = (0, import_react.useState)("all");
	const [onlyWaiting, setOnlyWaiting] = (0, import_react.useState)(false);
	const [query, setQuery] = (0, import_react.useState)("");
	if (!snap) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "hq-pane",
		"data-chrome": true,
		"data-scroll": true,
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "hq-empty",
			children: "Loading chats…"
		})
	});
	const q = query.trim().toLowerCase();
	const rows = [];
	if (harness === "all" || harness === "t3") for (const t of snap.threads) rows.push({
		key: `t3:${t.id}`,
		harness: "t3",
		id: t.id,
		title: t.title,
		preview: t.lastPreview,
		live: t.status === "running",
		waiting: !t.settled && t.status === "completed",
		settled: t.settled,
		badge: `T3 · ${t.status}${t.openPrCount ? ` · ${t.openPrCount} PR` : ""}`,
		ageMin: t.ageMin,
		stream: t.stream,
		url: t.url
	});
	if (harness === "all" || harness === "hermes") for (const h of snap.hermes) rows.push({
		key: `hermes:${h.profile}:${h.id}`,
		harness: "hermes",
		id: h.id,
		profile: h.profile,
		title: h.title,
		preview: h.lastReply || h.lastAsk,
		live: h.live,
		waiting: h.waitingOnKevin,
		settled: false,
		badge: `Hermes · @${h.profile} · ${h.messageCount}m`,
		ageMin: h.ageMin,
		stream: h.stream
	});
	const filtered = rows.filter((r) => stream === "all" || r.stream === stream).filter((r) => !onlyWaiting || r.waiting || r.live).filter((r) => !q || `${r.title} ${r.preview} ${r.badge}`.toLowerCase().includes(q)).sort((a, b) => Number(b.live) - Number(a.live) || a.ageMin - b.ageMin);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "hq-pane",
		"data-chrome": true,
		"data-scroll": true,
		"data-testid": "hq-inbox",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "hq-row",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
						className: "hq-input",
						placeholder: "Search T3 threads & Hermes chats…",
						value: query,
						onChange: (e) => setQuery(e.target.value)
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						className: `hq-chip${harness === "all" ? " is-on" : ""}`,
						onClick: () => setHarness("all"),
						children: "All"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						className: `hq-chip${harness === "t3" ? " is-on" : ""}`,
						onClick: () => setHarness("t3"),
						children: "T3 Code"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						className: `hq-chip${harness === "hermes" ? " is-on" : ""}`,
						onClick: () => setHarness("hermes"),
						children: "Hermes"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						className: `hq-chip${onlyWaiting ? " is-on" : ""}`,
						onClick: () => setOnlyWaiting((v) => !v),
						children: "Live / Needs You"
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(StreamBar, {}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "hq-list",
				children: filtered.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "hq-empty",
					children: "No matching threads or sessions."
				}) : filtered.slice(0, 45).map((r) => {
					const isSel = selectedChat?.id === r.id && selectedChat?.harness === r.harness;
					return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: `hq-item${isSel ? " is-selected" : ""}`,
						onClick: () => selectChat({
							harness: r.harness,
							id: r.id,
							profile: r.profile,
							title: r.title,
							url: r.url,
							stream: r.stream
						}),
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "hq-between",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "hq-row",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: `hq-tag${r.live ? " is-live" : r.waiting ? " is-gold" : ""}`,
										children: [r.live && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { className: "hq-dot" }), r.badge]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "hq-tag",
										children: STREAM_LABELS[r.stream]
									})]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "hq-mono",
									children: fmtAge(r.ageMin)
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "hq-item-title",
								children: r.title
							}),
							r.preview && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "hq-item-sub",
								children: r.preview
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "hq-row",
								children: [r.url && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("a", {
									className: "hq-btn",
									href: r.url,
									target: "_blank",
									rel: "noreferrer",
									onClick: (e) => e.stopPropagation(),
									children: "Open in T3 ↗"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									className: "hq-btn",
									onClick: (e) => {
										e.stopPropagation();
										selectChat({
											harness: r.harness,
											id: r.id,
											profile: r.profile,
											title: r.title,
											url: r.url,
											stream: r.stream
										});
									},
									children: "Read"
								})]
							})
						]
					}, r.key);
				})
			})
		]
	});
}
function ReaderView() {
	const { selectedChat, transcript, runAction, busy } = useHq();
	const [followUp, setFollowUp] = (0, import_react.useState)("");
	if (!selectedChat) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "hq-pane",
		"data-chrome": true,
		"data-scroll": true,
		"data-testid": "hq-reader",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "hq-empty",
			children: "Select any T3 Code thread or Hermes chat on the left to inspect its live transcript and send a follow-up."
		})
	});
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "hq-pane",
		"data-chrome": true,
		"data-scroll": true,
		"data-testid": "hq-reader",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "hq-between",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
					className: "hq-kicker",
					children: [
						selectedChat.harness === "t3" ? "T3 Code Thread" : `Hermes · @${selectedChat.profile}`,
						" · ",
						STREAM_LABELS[selectedChat.stream]
					]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "hq-item-title",
					children: selectedChat.title
				})] }), selectedChat.url && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("a", {
					className: "hq-btn is-primary",
					href: selectedChat.url,
					target: "_blank",
					rel: "noreferrer",
					children: "Open in T3 ↗"
				})]
			}),
			transcript.loading && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "hq-empty",
				children: "Reading live messages…"
			}),
			transcript.error && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "hq-toast is-err",
				children: transcript.error
			}),
			!transcript.loading && !transcript.error && transcript.messages.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "hq-empty",
				children: "No text turns stored for this session yet."
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "hq-msgs",
				children: transcript.messages.map((m, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: `hq-msg${m.role === "user" ? " is-user" : ""}`,
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "hq-between",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "hq-tag",
							children: m.role === "user" ? "Kevin" : "Agent"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "hq-mono",
							children: m.timestamp ? m.timestamp.slice(11, 19) : ""
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("pre", { children: m.text })]
				}, i))
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("form", {
				className: "hq-compose",
				onSubmit: async (e) => {
					e.preventDefault();
					if (!followUp.trim()) return;
					if (await runAction({
						kind: "capture",
						target: "kanban",
						board: "default",
						assignee: selectedChat.profile ?? "tek",
						stream: selectedChat.stream,
						line: `Follow-up on "${selectedChat.title}": ${followUp.trim()}`
					})) setFollowUp("");
				},
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "hq-row",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
						className: "hq-input",
						placeholder: "Spawn a follow-up Kanban card for this thread…",
						value: followUp,
						onChange: (e) => setFollowUp(e.target.value)
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "submit",
						className: "hq-btn is-primary",
						disabled: busy || !followUp.trim(),
						children: "Dispatch"
					})]
				})
			})
		]
	});
}
function ShipyardView() {
	const { snap, stream, runAction, busy } = useHq();
	const [draftMode, setDraftMode] = (0, import_react.useState)("all");
	const [copied, setCopied] = (0, import_react.useState)(null);
	if (!snap) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "hq-pane",
		"data-chrome": true,
		"data-scroll": true,
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "hq-empty",
			children: "Loading PR shipyard…"
		})
	});
	const list = snap.prs.filter((p) => stream === "all" || p.stream === stream).filter((p) => draftMode === "all" ? true : draftMode === "ready" ? !p.isDraft : p.isDraft);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "hq-pane",
		"data-chrome": true,
		"data-scroll": true,
		"data-testid": "hq-shipyard",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "hq-between",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "hq-row",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							className: `hq-chip${draftMode === "all" ? " is-on" : ""}`,
							onClick: () => setDraftMode("all"),
							children: [
								"All (",
								snap.prs.length,
								")"
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							className: `hq-chip${draftMode === "ready" ? " is-on" : ""}`,
							onClick: () => setDraftMode("ready"),
							children: [
								"Ready (",
								snap.summary.readyPrs,
								")"
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							className: `hq-chip${draftMode === "draft" ? " is-on" : ""}`,
							onClick: () => setDraftMode("draft"),
							children: [
								"Drafts (",
								snap.prs.length - snap.summary.readyPrs,
								")"
							]
						})
					]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
					type: "button",
					className: "hq-btn",
					disabled: busy,
					onClick: () => void runAction({ kind: "refresh_prs" }),
					children: [
						"Refresh PRs (",
						snap.prsFreshness,
						")"
					]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(StreamBar, {}),
			list.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "hq-empty",
				children: snap.prsFreshness === "unknown" ? "Polling GitHub PRs in background…" : "No PRs match this filter."
			}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "hq-list",
				children: list.map((p) => {
					const cmd = `gh pr merge ${p.number} -R ${p.repo} --squash`;
					return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "hq-item",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "hq-between",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "hq-row",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: `hq-tag${p.isDraft ? "" : " is-gold"}`,
										children: [
											p.isDraft ? "DRAFT" : "READY",
											" · ",
											p.repo,
											"#",
											p.number
										]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "hq-tag",
										children: STREAM_LABELS[p.stream]
									})]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "hq-mono",
									children: fmtAge(p.ageMin)
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "hq-item-title",
								children: p.title
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "hq-row",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("a", {
									className: "hq-btn is-primary",
									href: p.url,
									target: "_blank",
									rel: "noreferrer",
									children: "Open PR ↗"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									className: "hq-btn",
									onClick: () => {
										navigator.clipboard?.writeText(cmd);
										setCopied(p.url);
										setTimeout(() => setCopied(null), 1800);
									},
									children: copied === p.url ? "Copied merge cmd ✓" : "Copy merge cmd"
								})]
							})
						]
					}, p.url);
				})
			})
		]
	});
}
function BoardsPortalView() {
	const { snap, openBoard } = useHq();
	if (!snap) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "hq-pane",
		"data-chrome": true,
		"data-scroll": true,
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "hq-empty",
			children: "Loading spatial boards…"
		})
	});
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "hq-pane",
		"data-chrome": true,
		"data-scroll": true,
		"data-testid": "hq-boards",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
			className: "hq-sec",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "hq-sec-head",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { children: "Saved Spatial Boards on This Server" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [snap.boards.length, " boards"] })]
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "hq-grid-3",
				children: snap.boards.map((b) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "hq-stream-card",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "hq-between",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "hq-tag is-gold",
								children: b.id
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "hq-mono",
								children: STREAM_LABELS[b.stream]
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", { children: b.name }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "hq-item-sub",
							children: [
								b.workspaces,
								" workspaces · ",
								b.windows,
								" windows"
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "hq-row",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								className: "hq-btn is-primary",
								onClick: () => openBoard(b.id),
								children: "Open Board →"
							})
						})
					]
				}, b.id))
			})]
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
			className: "hq-sec",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "hq-sec-head",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { children: "Recent Captures & Queue" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: snap.recentCaptures.length })]
			}), snap.recentCaptures.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "hq-empty",
				children: "No recent Ripple HQ captures yet."
			}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "hq-list",
				children: snap.recentCaptures.map((c, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "hq-item",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "hq-between",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
							className: "hq-tag",
							children: [c.target, c.result ? ` · ${c.result}` : ""]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "hq-mono",
							children: c.queuedAt ? c.queuedAt.slice(0, 16).replace("T", " ") : ""
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "hq-item-title",
						children: c.line
					})]
				}, i))
			})]
		})]
	});
}
function HqWindowBody({ view }) {
	switch (view) {
		case "finish-line": return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(FinishLineView, {});
		case "pulse": return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(PulseView, {});
		case "streams": return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(StreamsView, {});
		case "inbox": return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(InboxView, {});
		case "reader": return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ReaderView, {});
		case "shipyard": return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShipyardView, {});
		case "boards": return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(BoardsPortalView, {});
	}
}
// src/desk/vendor/orbitals/elements.js
/*! orbitals 0.3.0 elements | MIT | Kevin Rajan. AODL encodings (kvnloo/aodl) pinned in src/aodl-data.js. */
var freeze$1 = (o) => {
	if (o && typeof o === "object" && !Object.isFrozen(o)) {
		Object.freeze(o);
		for (const v of Object.values(o)) freeze$1(v);
	}
	return o;
};
freeze$1({
	"repo": "kvnloo/aodl",
	"commit": "636f3883add07aa450f1ce37c0c749caf1fc32d8",
	"visualEncodingVersion": "2026-09-10.0",
	"irMapEncodingVersion": "2026-09-10.1",
	"hotlSpecVersion": "0.2",
	"files": [
		"encodings/visual.json",
		"encodings/ir-map.json",
		"encodings/topology-graphs.json"
	]
});
var AODL_VISUAL$1 = freeze$1({
	"schemaVersion": 2,
	"encodingVersion": "2026-09-10.0",
	"semantics": {
		"provider": "base hue family",
		"model": "core geometry and secondary spectral shift",
		"effort": "orbit count and energy amplitude",
		"topology": "declared coordination silhouette; IR mapping is required and never inferred from the drawing",
		"operatingMode": "temporal organization rune",
		"state": "motion cadence and explicit text",
		"economics": "bounded value-score perimeter; dashed when unmeasured"
	},
	"providers": {
		"openai": {
			"label": "OpenAI",
			"hue": "#54d7c2"
		},
		"anthropic": {
			"label": "Anthropic",
			"hue": "#e6b86f"
		},
		"xai": {
			"label": "xAI",
			"hue": "#d875ef"
		},
		"moonshot": {
			"label": "Moonshot",
			"hue": "#7f91ff"
		},
		"cursor": {
			"label": "Cursor",
			"hue": "#5ea9ff"
		},
		"fable": {
			"label": "Fable",
			"hue": "#ef7d63"
		},
		"multi": {
			"label": "Multi-provider",
			"hue": "#d9bd7a"
		},
		"unknown": {
			"label": "Unspecified",
			"hue": "#9ca39a"
		}
	},
	"models": {
		"codex": {
			"label": "Codex",
			"core": "lattice",
			"accent": "#54d7c2"
		},
		"codex-sol": {
			"label": "Codex Sol",
			"core": "lattice",
			"accent": "#f2c75f"
		},
		"claude-haiku": {
			"label": "Claude Haiku",
			"core": "facet",
			"accent": "#e6b86f"
		},
		"grok": {
			"label": "Grok",
			"core": "flare",
			"accent": "#ef5b45"
		},
		"grok-lite": {
			"label": "Grok Lite",
			"core": "flare",
			"accent": "#d875ef"
		},
		"kimi": {
			"label": "Kimi",
			"core": "crescent",
			"accent": "#7f91ff"
		},
		"fable": {
			"label": "Fable",
			"core": "prism",
			"accent": "#c56fe8"
		},
		"cursor": {
			"label": "Cursor",
			"core": "bracket",
			"accent": "#5ea9ff"
		},
		"multi": {
			"label": "Mixed models",
			"core": "linked",
			"accent": "#d9bd7a"
		},
		"unknown": {
			"label": "Unspecified",
			"core": "plain",
			"accent": "#9ca39a"
		}
	},
	"efforts": {
		"min": {
			"label": "Min",
			"orbits": 1,
			"energy": .35,
			"accent": "#92a198"
		},
		"standard": {
			"label": "Standard",
			"orbits": 2,
			"energy": .55,
			"accent": "#7ee3a0"
		},
		"high": {
			"label": "High",
			"orbits": 3,
			"energy": .78,
			"accent": "#68dfff"
		},
		"max": {
			"label": "Max",
			"orbits": 4,
			"energy": 1,
			"accent": "#ffd34c"
		},
		"unknown": {
			"label": "Unspecified",
			"orbits": 1,
			"energy": .2,
			"accent": "#9ca39a"
		}
	},
	"topologies": {
		"solo": {
			"label": "Solo",
			"description": "One agent owns the bounded task.",
			"pattern": "solo",
			"satellites": 0,
			"power": .16,
			"nodeAccent": "#7ee3a0"
		},
		"paired": {
			"label": "Paired",
			"description": "Two agents work in direct partnership.",
			"pattern": "paired",
			"satellites": 1,
			"power": .38,
			"nodeAccent": "#68dfff"
		},
		"council": {
			"label": "Council",
			"description": "Specialists advise a central synthesis decision.",
			"pattern": "council",
			"satellites": 4,
			"power": .72,
			"nodeAccent": "#cf78ef"
		},
		"hierarchy": {
			"label": "Hierarchy",
			"description": "A manager delegates down a branching tree.",
			"pattern": "hierarchy",
			"satellites": 6,
			"power": .64,
			"nodeAccent": "#68dfff"
		},
		"mesh": {
			"label": "Mesh",
			"description": "Peers exchange work directly with one another.",
			"pattern": "mesh",
			"satellites": 6,
			"power": .82,
			"nodeAccent": "#ef8a43"
		},
		"ring": {
			"label": "Ring",
			"description": "Information circulates through a closed peer loop.",
			"pattern": "ring",
			"satellites": 7,
			"power": .58,
			"nodeAccent": "#ef5b45"
		},
		"star": {
			"label": "Star",
			"description": "A central hub distributes tasks to independent spokes.",
			"pattern": "star",
			"satellites": 6,
			"power": .62,
			"nodeAccent": "#68dfff"
		},
		"swarm": {
			"label": "Swarm",
			"description": "A decentralized group coordinates through local signals.",
			"pattern": "swarm",
			"satellites": 7,
			"power": 1,
			"nodeAccent": "#ff4b2f"
		},
		"cluster": {
			"label": "Cluster",
			"description": "Semi-independent agent groups coordinate at their edges.",
			"pattern": "cluster",
			"satellites": 7,
			"power": .76,
			"nodeAccent": "#68dfff"
		},
		"parallel": {
			"label": "Parallel",
			"description": "A task fans out across simultaneous independent lanes.",
			"pattern": "parallel",
			"satellites": 4,
			"power": .7,
			"nodeAccent": "#68dfff"
		},
		"pipeline": {
			"label": "Pipeline",
			"description": "Specialists hand work forward in a fixed sequence.",
			"pattern": "pipeline",
			"satellites": 4,
			"power": .55,
			"nodeAccent": "#cf78ef"
		},
		"supervisor": {
			"label": "Supervisor",
			"description": "A supervisor observes peers and intervenes on exceptions.",
			"pattern": "supervisor",
			"satellites": 5,
			"power": .74,
			"nodeAccent": "#ef5b45"
		},
		"blackboard": {
			"label": "Blackboard",
			"description": "Agents coordinate by reading and writing shared memory.",
			"pattern": "blackboard",
			"satellites": 6,
			"power": .7,
			"nodeAccent": "#7ee3a0"
		},
		"marketplace": {
			"label": "Marketplace",
			"description": "Agents claim or bid for work around a shared queue.",
			"pattern": "marketplace",
			"satellites": 6,
			"power": .72,
			"nodeAccent": "#ef8a43"
		},
		"hybrid": {
			"label": "Hybrid",
			"description": "Multiple coordination patterns coexist in one system.",
			"pattern": "hybrid",
			"satellites": 7,
			"power": .88,
			"nodeAccent": "#7f91ff"
		},
		"unknown": {
			"label": "Unspecified",
			"description": "Coordination topology has not been declared.",
			"pattern": "unknown",
			"satellites": 0,
			"power": 0,
			"nodeAccent": "#9ca39a"
		}
	},
	"operatingModes": {
		"copilot": {
			"label": "Copilot",
			"marker": "link",
			"accent": "#7ee3a0",
			"motion": "paired_sync",
			"description": "Live paired work"
		},
		"overnight": {
			"label": "Overnight",
			"marker": "crescent",
			"accent": "#7f91ff",
			"motion": "slow_nocturne",
			"description": "Autonomous long-running harness"
		},
		"continuous": {
			"label": "Continuous",
			"marker": "cycle",
			"accent": "#54d7c2",
			"motion": "closed_cycle",
			"description": "Closed steady improvement cycle"
		},
		"tournament": {
			"label": "Tournament",
			"marker": "fork",
			"accent": "#cf78ef",
			"motion": "fork_alternation",
			"description": "Forked competitive variants"
		},
		"batch": {
			"label": "Batch",
			"marker": "stack",
			"accent": "#d9bd7a",
			"motion": "finite_scan",
			"description": "Bounded queued run"
		},
		"unknown": {
			"label": "Unspecified",
			"marker": "unknown",
			"accent": "#9ca39a",
			"motion": "none",
			"description": "Mode not declared"
		}
	},
	"runtimeStates": {
		"claimed": {
			"label": "Claimed",
			"marker": "hollow",
			"accent": "#d9bd7a"
		},
		"running": {
			"label": "Running",
			"marker": "flow",
			"accent": "#7ee3a0"
		},
		"paused": {
			"label": "Paused",
			"marker": "pause",
			"accent": "#9ca39a"
		},
		"stale": {
			"label": "Stale evidence",
			"marker": "expired",
			"accent": "#777e78"
		},
		"blocked": {
			"label": "Blocked",
			"marker": "contain",
			"accent": "#e8513a"
		},
		"unknown": {
			"label": "Unspecified",
			"marker": "unknown",
			"accent": "#9ca39a"
		}
	},
	"economics": {
		"valueScore": {
			"label": "Value score",
			"unit": "points",
			"minimum": 0,
			"maximum": 100
		},
		"tokenCost": {
			"label": "Token cost",
			"unit": "tokens",
			"minimum": 0
		}
	},
	"ownerRules": [
		{
			"prefix": "codex-sol",
			"provider": "openai",
			"model": "codex-sol",
			"effort": "unknown"
		},
		{
			"prefix": "codex",
			"provider": "openai",
			"model": "codex",
			"effort": "unknown"
		},
		{
			"prefix": "haiku",
			"provider": "anthropic",
			"model": "claude-haiku",
			"effort": "unknown"
		},
		{
			"prefix": "grok-lite",
			"provider": "xai",
			"model": "grok-lite",
			"effort": "unknown"
		},
		{
			"prefix": "grok",
			"provider": "xai",
			"model": "grok",
			"effort": "unknown"
		},
		{
			"prefix": "kimi",
			"provider": "moonshot",
			"model": "kimi",
			"effort": "unknown"
		},
		{
			"prefix": "fable",
			"provider": "fable",
			"model": "fable",
			"effort": "unknown"
		},
		{
			"prefix": "cursor",
			"provider": "cursor",
			"model": "cursor",
			"effort": "unknown"
		}
	],
	"ownedBy": "kvnloo/aodl"
});
var AODL_IR_MAP$1 = freeze$1({
	"schemaVersion": 1,
	"hotlSpecVersion": "0.2",
	"encodingVersion": "2026-09-10.1",
	"rule": "tau is partial. A visual channel or silhouette compiles only through this map. Unknown ids and not-inferred statuses are bot (fail closed).",
	"channels": {
		"provider": {
			"layer": "visual",
			"visual": "outer hue family",
			"hotl": null,
			"object": null,
			"compile": "none",
			"job": "Hue is not a node kind. Executor identity may be a label on V_t; it does not compile from color."
		},
		"model": {
			"layer": "visual",
			"visual": "core geometry",
			"hotl": null,
			"object": null,
			"compile": "none",
			"job": "Geometry is not a node kind. Model identity may be a label on V_t; it does not compile from shape."
		},
		"effort": {
			"layer": "visual",
			"visual": "orbit count + energy amplitude",
			"hotl": "constraints.budgets (declared)",
			"object": "Gamma_t",
			"compile": "declared-only",
			"job": "Orbits are not spend evidence. Effort is declared budget, never a receipt."
		},
		"topology": {
			"layer": "visual+ir",
			"visual": "coordination silhouette",
			"hotl": "policies.kinds + declared edges",
			"object": "Pi_t + E_t",
			"compile": "ir-map",
			"job": "Shape is a declared coordination class. Compile only through topologies[id]. Density of a drawing is not connectivity."
		},
		"operatingMode": {
			"layer": "visual",
			"visual": "temporal organization rune",
			"hotl": null,
			"object": null,
			"compile": "none",
			"job": "Not in HOTL 0.2. Copilot/overnight/tournament are visual runes, not policies.kinds."
		},
		"state": {
			"layer": "visual",
			"visual": "runtime cadence + marker",
			"hotl": null,
			"object": "S_t (observed)",
			"compile": "none",
			"job": "Cadence is not intent. Observed O_t is a different object from the document."
		},
		"economics": {
			"layer": "visual",
			"visual": "value-score perimeter; dashed when unmeasured",
			"hotl": "constraints.budgets (declared)",
			"object": "Gamma_t",
			"compile": "declared-only",
			"job": "Dashed = unmeasured. Never evidence of spend. Payment execution stays unsupported."
		}
	},
	"fromHotl": {
		"sequence": "pipeline",
		"fanout": "parallel",
		"reducer": "cluster",
		"recursion": "hierarchy",
		"auction": "marketplace",
		"human_gate": "supervisor",
		"retry": null,
		"blackboard": "blackboard"
	},
	"topologies": {
		"solo": {
			"status": "expressible",
			"policies": {
				"kinds": ["sequence"],
				"fanIn": "all"
			},
			"typicalNodes": ["executor"],
			"typicalEdges": [],
			"example": null,
			"note": "One declared executor. No fan-out."
		},
		"paired": {
			"status": "expressible",
			"policies": {
				"kinds": ["sequence"],
				"fanIn": "all"
			},
			"typicalNodes": ["executor", "verifier"],
			"typicalEdges": [
				"dependency",
				"critique",
				"verification"
			],
			"example": null,
			"note": "Two agents in direct partnership. Verification is an edge, not implied by the second dot."
		},
		"council": {
			"status": "expressible",
			"policies": {
				"kinds": ["fanout", "reducer"],
				"fanIn": "quorum"
			},
			"typicalNodes": ["executor", "verifier"],
			"typicalEdges": ["dependency", "critique"],
			"example": null,
			"note": "Quorum fan-in must be declared. The ring is not consensus."
		},
		"hierarchy": {
			"status": "expressible",
			"policies": {
				"kinds": ["recursion"],
				"fanIn": "all",
				"dynamic": {
					"allowed": true,
					"maxChildren": "finite",
					"maxDepth": "finite"
				}
			},
			"typicalEdges": ["delegation"],
			"example": "examples/valid/bounded-recursion.json",
			"note": "Delegation depth is finite. Unbounded spawn fails closed."
		},
		"mesh": {
			"status": "expressible",
			"policies": {
				"kinds": ["fanout"],
				"fanIn": "all"
			},
			"typicalEdges": ["message", "data"],
			"example": null,
			"note": "Every peer edge must be declared. There is no HOTL kind named mesh."
		},
		"ring": {
			"status": "expressible",
			"policies": {
				"kinds": ["sequence"],
				"fanIn": "all"
			},
			"typicalEdges": ["message"],
			"forbidden": ["dependency cycle"],
			"example": null,
			"note": "Ring is a directed message circuit. Dependency cycles fail closed."
		},
		"star": {
			"status": "expressible",
			"policies": {
				"kinds": ["fanout"],
				"fanIn": "all"
			},
			"typicalEdges": ["allocation", "delegation"],
			"example": null,
			"note": "Hub-and-spoke is declared allocation/delegation, not implied centrality."
		},
		"swarm": {
			"status": "not-inferred",
			"requires": [
				"policies.dynamic.allowed",
				"finite maxChildren",
				"finite maxDepth",
				"reserved budget"
			],
			"doesNotImply": [
				"consensus",
				"intelligence",
				"mesh",
				"marketplace"
			],
			"typicalEdges": ["message"],
			"example": null,
			"note": "Swarm is a visual silhouette. IR is bounded dynamic spawn, not a node kind."
		},
		"cluster": {
			"status": "expressible",
			"policies": {
				"kinds": ["fanout", "reducer"],
				"fanIn": "reducer"
			},
			"typicalEdges": ["dependency", "message"],
			"example": "examples/valid/fanout-fanin.json",
			"note": "Subgraphs coordinate only at declared edges."
		},
		"parallel": {
			"status": "expressible",
			"policies": {
				"kinds": ["fanout"],
				"fanIn": "all"
			},
			"typicalEdges": ["dependency"],
			"example": "examples/valid/fanout-fanin.json"
		},
		"pipeline": {
			"status": "expressible",
			"policies": {
				"kinds": ["sequence", "retry"],
				"fanIn": "all"
			},
			"typicalEdges": ["dependency", "verification"],
			"example": "examples/valid/pipeline.json"
		},
		"supervisor": {
			"status": "expressible",
			"policies": {
				"kinds": ["human_gate"],
				"fanIn": "all"
			},
			"typicalNodes": ["verifier", "humanGate"],
			"typicalEdges": ["control", "observation"],
			"example": null,
			"note": "Supervisor is control/observation + an explicit humanGate, not a health color."
		},
		"blackboard": {
			"status": "expressible",
			"policies": {
				"kinds": ["sequence"],
				"fanIn": "all"
			},
			"typicalNodes": ["memory", "stateStore"],
			"typicalEdges": ["data"],
			"example": null,
			"note": "Shared memory is a node kind (memory/stateStore), not a topology kind."
		},
		"marketplace": {
			"status": "expressible",
			"policies": {
				"kinds": ["auction"],
				"fanIn": "any",
				"auction": {
					"phases": [
						"announce",
						"bid",
						"award",
						"execute",
						"verify",
						"settle"
					],
					"payment": "unsupported"
				}
			},
			"typicalEdges": [
				"allocation",
				"verification",
				"control"
			],
			"example": "examples/valid/market.json",
			"note": "Marketplace is allocation policy Π_t, not a product. Payment execution is unsupported."
		},
		"hybrid": {
			"status": "not-inferred",
			"requires": ["explicit policies.kinds listing every active pattern"],
			"doesNotImply": [
				"union of all silhouettes",
				"craid",
				"swarm"
			],
			"example": "examples/valid/craid.json",
			"note": "Unlabeled hybrid is invalid. The named program is C(RAID): Continuous Research, Analysis, Integration, Deployment. kinds must list sequence, fanout, reducer, human_gate. D to R is observation, never dependency. See spec/craid.md."
		},
		"unknown": {
			"status": "unspecified",
			"example": null,
			"note": "Topology unreported. Decoder stays dashed; validator does not invent a class."
		}
	},
	"translation": {
		"symbol": "tau",
		"partial": true,
		"failClosed": "bot",
		"latex": "\\tau : \\mathsf{Visual} \\rightharpoonup \\mathsf{HOTL}_{0.2} \\cup \\{\\bot\\}",
		"inverseLatex": "\\tau^{-1} : \\Pi_t.\\mathsf{kinds} \\rightharpoonup \\mathsf{silhouette} \\cup \\{\\bot\\}",
		"domain": "visual channels + topology silhouettes",
		"codomain": "HOTL 0.2 (V_t, E_t, S_t, Pi_t, Gamma_t)",
		"threeObjects": [
			"intent",
			"plan",
			"observed"
		],
		"note": "Cores decode declared metadata. They are not O_t. Solarpunk/HomeForge consumes visual.json; it does not own ids."
	}
});
var AODL_GRAPHS$1 = freeze$1({
	"solo": {
		"nodes": [[
			36,
			22,
			7
		]],
		"edges": []
	},
	"paired": {
		"nodes": [[
			21,
			22,
			4.8
		], [
			51,
			22,
			4.8
		]],
		"edges": [[0, 1]]
	},
	"council": {
		"nodes": [
			[
				36,
				22,
				6
			],
			[
				36,
				6,
				3.3
			],
			[
				53,
				22,
				3.3
			],
			[
				36,
				38,
				3.3
			],
			[
				19,
				22,
				3.3
			]
		],
		"edges": [
			[0, 1],
			[0, 2],
			[0, 3],
			[0, 4],
			[1, 2],
			[2, 3],
			[3, 4],
			[4, 1]
		],
		"envelope": "council"
	},
	"hierarchy": {
		"nodes": [
			[
				36,
				5,
				3.8
			],
			[
				23,
				19,
				3.3
			],
			[
				49,
				19,
				3.3
			],
			[
				14,
				36,
				3
			],
			[
				29,
				36,
				3
			],
			[
				43,
				36,
				3
			],
			[
				58,
				36,
				3
			]
		],
		"edges": [
			[0, 1],
			[0, 2],
			[1, 3],
			[1, 4],
			[2, 5],
			[2, 6]
		]
	},
	"mesh": {
		"nodes": [
			[
				36,
				5,
				3.2
			],
			[
				54,
				13,
				3.2
			],
			[
				54,
				32,
				3.2
			],
			[
				36,
				39,
				3.2
			],
			[
				18,
				32,
				3.2
			],
			[
				18,
				13,
				3.2
			]
		],
		"edges": [
			[0, 1],
			[1, 2],
			[2, 3],
			[3, 4],
			[4, 5],
			[5, 0],
			[0, 2],
			[0, 3],
			[1, 3],
			[1, 4],
			[2, 4],
			[2, 5],
			[3, 5]
		]
	},
	"ring": {
		"nodes": [
			[
				36,
				5,
				3.2
			],
			[
				51,
				11,
				3.2
			],
			[
				57,
				26,
				3.2
			],
			[
				46,
				38,
				3.2
			],
			[
				26,
				38,
				3.2
			],
			[
				15,
				26,
				3.2
			],
			[
				21,
				11,
				3.2
			]
		],
		"edges": [
			[0, 1],
			[1, 2],
			[2, 3],
			[3, 4],
			[4, 5],
			[5, 6],
			[6, 0]
		],
		"directed": true
	},
	"star": {
		"nodes": [
			[
				36,
				22,
				5.5
			],
			[
				36,
				5,
				3
			],
			[
				54,
				12,
				3
			],
			[
				56,
				31,
				3
			],
			[
				36,
				39,
				3
			],
			[
				16,
				31,
				3
			],
			[
				18,
				12,
				3
			]
		],
		"edges": [
			[0, 1],
			[0, 2],
			[0, 3],
			[0, 4],
			[0, 5],
			[0, 6]
		]
	},
	"swarm": {
		"nodes": [
			[
				10,
				15,
				3
			],
			[
				24,
				7,
				3
			],
			[
				40,
				11,
				3
			],
			[
				59,
				7,
				3
			],
			[
				64,
				24,
				3
			],
			[
				49,
				36,
				3
			],
			[
				30,
				31,
				3
			],
			[
				13,
				38,
				3
			]
		],
		"edges": [
			[0, 1],
			[0, 6],
			[1, 2],
			[1, 6],
			[2, 3],
			[2, 4],
			[2, 6],
			[3, 4],
			[4, 5],
			[5, 6],
			[6, 7],
			[7, 0]
		],
		"soft": true
	},
	"cluster": {
		"nodes": [
			[
				16,
				10,
				2.8
			],
			[
				9,
				21,
				2.8
			],
			[
				23,
				21,
				2.8
			],
			[
				50,
				9,
				2.8
			],
			[
				43,
				20,
				2.8
			],
			[
				57,
				20,
				2.8
			],
			[
				34,
				29,
				2.8
			],
			[
				27,
				39,
				2.8
			],
			[
				41,
				39,
				2.8
			]
		],
		"edges": [
			[0, 1],
			[1, 2],
			[2, 0],
			[3, 4],
			[4, 5],
			[5, 3],
			[6, 7],
			[7, 8],
			[8, 6],
			[2, 6],
			[4, 6]
		],
		"envelope": "cluster"
	},
	"parallel": {
		"nodes": [
			[
				12,
				22,
				4
			],
			[
				52,
				7,
				3.2
			],
			[
				60,
				22,
				3.2
			],
			[
				52,
				37,
				3.2
			]
		],
		"edges": [
			[0, 1],
			[0, 2],
			[0, 3]
		],
		"directed": true
	},
	"pipeline": {
		"nodes": [
			[
				9,
				22,
				3.5
			],
			[
				22,
				22,
				3.5
			],
			[
				36,
				22,
				3.5
			],
			[
				50,
				22,
				3.5
			],
			[
				63,
				22,
				3.5
			]
		],
		"edges": [
			[0, 1],
			[1, 2],
			[2, 3],
			[3, 4]
		],
		"directed": true
	},
	"supervisor": {
		"nodes": [
			[
				36,
				22,
				6
			],
			[
				36,
				5,
				3.2
			],
			[
				53,
				16,
				3.2
			],
			[
				47,
				36,
				3.2
			],
			[
				25,
				36,
				3.2
			],
			[
				19,
				16,
				3.2
			]
		],
		"edges": [
			[0, 1],
			[0, 2],
			[0, 3],
			[0, 4],
			[0, 5],
			[1, 2],
			[2, 3],
			[3, 4],
			[4, 5],
			[5, 1]
		],
		"envelope": "supervisor"
	},
	"blackboard": {
		"nodes": [
			[
				36,
				5,
				3
			],
			[
				55,
				12,
				3
			],
			[
				57,
				33,
				3
			],
			[
				36,
				39,
				3
			],
			[
				15,
				33,
				3
			],
			[
				17,
				12,
				3
			]
		],
		"edges": [
			[0, 6],
			[1, 6],
			[2, 6],
			[3, 6],
			[4, 6],
			[5, 6]
		],
		"center": "blackboard"
	},
	"marketplace": {
		"nodes": [
			[
				36,
				5,
				3
			],
			[
				55,
				12,
				3
			],
			[
				57,
				33,
				3
			],
			[
				36,
				39,
				3
			],
			[
				15,
				33,
				3
			],
			[
				17,
				12,
				3
			]
		],
		"edges": [
			[0, 6],
			[1, 6],
			[2, 6],
			[3, 6],
			[4, 6],
			[5, 6]
		],
		"center": "marketplace",
		"envelope": "marketplace"
	},
	"hybrid": {
		"nodes": [
			[
				11,
				12,
				3.2
			],
			[
				21,
				6,
				3
			],
			[
				21,
				19,
				3
			],
			[
				34,
				22,
				3.4
			],
			[
				49,
				8,
				3
			],
			[
				60,
				22,
				3
			],
			[
				49,
				36,
				3
			]
		],
		"edges": [
			[0, 1],
			[0, 2],
			[1, 2],
			[2, 3],
			[3, 4],
			[4, 5],
			[5, 6],
			[6, 4],
			[3, 6]
		],
		"soft": true
	},
	"unknown": {
		"nodes": [],
		"edges": [],
		"center": "unknown"
	}
});
var freeze2$1 = (o) => {
	if (o && typeof o === "object" && !Object.isFrozen(o)) {
		Object.freeze(o);
		for (const v of Object.values(o)) freeze2$1(v);
	}
	return o;
};
var ELEMENT_FAMILIES$1 = freeze2$1([
	{
		id: "chain",
		label: "Linear & Bounded",
		blurb: "One owner or a fixed order of hand-offs.",
		ids: [
			"solo",
			"paired",
			"pipeline",
			"ring"
		]
	},
	{
		id: "radial",
		label: "Fan-out & Hub",
		blurb: "One source spreads work out and gathers it back.",
		ids: [
			"parallel",
			"star",
			"hierarchy",
			"council"
		]
	},
	{
		id: "field",
		label: "Shared State & Governance",
		blurb: "Coordination through a shared surface or a rule-keeper.",
		ids: [
			"supervisor",
			"blackboard",
			"marketplace",
			"cluster"
		]
	},
	{
		id: "swarm",
		label: "Peer & Emergent",
		blurb: "Peers, local signals and declared compositions.",
		ids: [
			"mesh",
			"swarm",
			"hybrid",
			"craid"
		]
	}
]);
var TABLE$1 = {
	unknown: {
		z: 0,
		symbol: "??",
		family: "unknown",
		roles: []
	},
	solo: {
		z: 1,
		symbol: "So",
		roles: ["agent"]
	},
	paired: {
		z: 2,
		symbol: "Pr",
		roles: ["maker", "checker"]
	},
	pipeline: {
		z: 3,
		symbol: "Pi",
		roles: [
			"intake",
			"plan",
			"build",
			"verify",
			"ship"
		]
	},
	ring: {
		z: 4,
		symbol: "Rg",
		roles: [
			"A",
			"B",
			"C",
			"D",
			"E",
			"F",
			"G"
		]
	},
	parallel: {
		z: 5,
		symbol: "Pa",
		roles: [
			"source",
			"lane A",
			"lane B",
			"lane C"
		],
		hub: 0
	},
	star: {
		z: 6,
		symbol: "St",
		roles: [
			"hub",
			"spoke 1",
			"spoke 2",
			"spoke 3",
			"spoke 4",
			"spoke 5",
			"spoke 6"
		],
		hub: 0
	},
	hierarchy: {
		z: 7,
		symbol: "Hi",
		roles: [
			"manager",
			"lead A",
			"lead B",
			"w1",
			"w2",
			"w3",
			"w4"
		],
		hub: 0,
		directed: true
	},
	council: {
		z: 8,
		symbol: "Cn",
		roles: [
			"chair",
			"critic",
			"scout",
			"analyst",
			"verifier"
		],
		hub: 0
	},
	supervisor: {
		z: 9,
		symbol: "Sv",
		roles: [
			"supervisor",
			"peer 1",
			"peer 2",
			"peer 3",
			"peer 4",
			"peer 5"
		],
		hub: 0,
		kinds: ["humanGate"]
	},
	blackboard: {
		z: 10,
		symbol: "Bb",
		roles: [
			"agent 1",
			"agent 2",
			"agent 3",
			"agent 4",
			"agent 5",
			"agent 6",
			"board"
		],
		hub: 6
	},
	marketplace: {
		z: 11,
		symbol: "Mk",
		roles: [
			"bidder 1",
			"bidder 2",
			"bidder 3",
			"bidder 4",
			"bidder 5",
			"bidder 6",
			"auction"
		],
		hub: 6
	},
	cluster: {
		z: 12,
		symbol: "Cl",
		roles: [
			"a1",
			"a2",
			"a3",
			"b1",
			"b2",
			"b3",
			"reducer",
			"c2",
			"c3"
		],
		hub: 6
	},
	mesh: {
		z: 13,
		symbol: "Ms",
		roles: [
			"peer A",
			"peer B",
			"peer C",
			"peer D",
			"peer E",
			"peer F"
		]
	},
	swarm: {
		z: 14,
		symbol: "Sw",
		roles: []
	},
	hybrid: {
		z: 15,
		symbol: "Hy",
		roles: []
	},
	craid: {
		z: 16,
		symbol: "Cr",
		roles: [
			"product",
			"research",
			"scout A",
			"scout B",
			"analysis",
			"critic",
			"integrate",
			"memory",
			"deploy",
			"captain"
		],
		hub: 1,
		directed: true
	}
};
var FAMILY_OF$1 = Object.fromEntries(ELEMENT_FAMILIES$1.flatMap((f) => f.ids.map((id) => [id, f.id])));
var CRAID$1 = {
	label: "C(RAID)",
	description: "Research, Analysis, Integration, Deployment, observed back into research.",
	status: "expressible",
	hotl: {
		status: "expressible",
		policies: {
			kinds: [...freeze2$1([
				"sequence",
				"retry",
				"fanout",
				"reducer",
				"human_gate"
			])],
			fanIn: "reducer"
		},
		typicalNodes: [
			"task",
			"executor",
			"verifier",
			"memory",
			"humanGate"
		],
		typicalEdges: [
			"dependency",
			"verification",
			"data",
			"control",
			"observation"
		],
		forbidden: ["dependency from D back to R (feedback cycle)"],
		requires: [
			"policies.kinds lists sequence, retry, fanout, reducer, human_gate",
			"an explicit humanGate on D",
			"D to R declared as observation"
		],
		doesNotImply: ["swarm", "an unlabeled hybrid"],
		example: "examples/valid/craid.json",
		note: "Named hybrid program, not a silhouette. D to R is observation, never dependency. Missing humanGate makes it a pipeline. See spec/craid.md."
	},
	graph: {
		nodes: [
			[
				10,
				48,
				4.4
			],
			[
				30,
				48,
				7.4
			],
			[
				50,
				30,
				5
			],
			[
				50,
				66,
				5
			],
			[
				72,
				48,
				7.4
			],
			[
				90,
				31,
				5
			],
			[
				108,
				48,
				7.4
			],
			[
				108,
				76,
				5.4
			],
			[
				130,
				48,
				7.4
			],
			[
				150,
				48,
				5.6
			]
		],
		edges: [
			[0, 1],
			[1, 2],
			[1, 3],
			[2, 4],
			[3, 4],
			[4, 5],
			[5, 6],
			[6, 7],
			[6, 8],
			[8, 9],
			[9, 1]
		],
		relations: [
			"dependency",
			"dependency",
			"dependency",
			"dependency",
			"dependency",
			"verification",
			"dependency",
			"data",
			"dependency",
			"control",
			"observation"
		],
		kinds: [
			"task",
			"task",
			"executor",
			"executor",
			"task",
			"verifier",
			"task",
			"memory",
			"task",
			"humanGate"
		],
		phases: [
			{
				key: "R",
				label: "Research",
				node: 1
			},
			{
				key: "A",
				label: "Analysis",
				node: 4
			},
			{
				key: "I",
				label: "Integrate",
				node: 6
			},
			{
				key: "D",
				label: "Deploy",
				node: 8
			}
		],
		directed: true,
		native: true
	},
	accent: "#d9bd7a",
	satellites: 9,
	power: .9
};
var GX$1 = 2.2;
var OX$1 = (160 - 72 * GX$1) / 2;
var OY$1 = (108 - 44 * GX$1) / 2;
var RX$1 = 1.95;
function stageGraph$1(id, g, extra) {
	const nodes = g.nodes.map(([x, y, r]) => [
		+(OX$1 + x * GX$1).toFixed(2),
		+(OY$1 + y * GX$1).toFixed(2),
		+(r * RX$1).toFixed(2)
	]);
	if (g.center && g.center !== "unknown") nodes.push([
		80,
		54,
		g.center === "blackboard" ? 9.5 : 8.6
	]);
	const kinds = nodes.map((_, i) => g.center && i === nodes.length - 1 ? g.center === "blackboard" ? "memory" : "auction" : "executor");
	if (extra.kinds) extra.kinds.forEach((k, i) => {
		kinds[i] = k;
	});
	return {
		nodes,
		edges: g.edges.map((e) => [...e]),
		kinds,
		directed: Boolean(g.directed || extra.directed),
		envelope: g.envelope ?? null,
		center: g.center ?? null,
		soft: Boolean(g.soft)
	};
}
function build$1() {
	const out = {};
	const order = ["unknown", ...ELEMENT_FAMILIES$1.flatMap((f) => f.ids)];
	for (const id of order) {
		const row = TABLE$1[id];
		const isCraid = id === "craid";
		const vis = isCraid ? CRAID$1 : AODL_VISUAL$1.topologies[id];
		const ir = isCraid ? CRAID$1.hotl : AODL_IR_MAP$1.topologies[id];
		const graph = isCraid ? CRAID$1.graph : stageGraph$1(id, AODL_GRAPHS$1[id], row);
		const status = ir.status;
		const tier = isCraid ? "named-hybrid" : status;
		const policies = ir.policies ?? null;
		out[id] = {
			id,
			z: row.z,
			number: String(row.z).padStart(2, "0"),
			symbol: row.symbol,
			label: vis.label,
			name: vis.label,
			description: vis.description,
			family: row.family ?? FAMILY_OF$1[id],
			status,
			tier,
			named: isCraid,
			parent: isCraid ? "hybrid" : null,
			notInferred: status === "not-inferred",
			expressible: status === "expressible",
			accent: isCraid ? CRAID$1.accent : vis.nodeAccent,
			satellites: isCraid ? CRAID$1.satellites : vis.satellites,
			power: isCraid ? CRAID$1.power : vis.power,
			roles: row.roles,
			hub: row.hub ?? null,
			hotl: {
				status,
				kinds: policies?.kinds ?? [],
				fanIn: policies?.fanIn ?? null,
				dynamic: policies?.dynamic ?? null,
				auction: policies?.auction ?? null,
				typicalNodes: ir.typicalNodes ?? [],
				typicalEdges: ir.typicalEdges ?? [],
				forbidden: ir.forbidden ?? [],
				requires: ir.requires ?? [],
				doesNotImply: ir.doesNotImply ?? [],
				example: ir.example ?? null,
				note: ir.note ?? null
			},
			payment: policies?.auction?.payment ?? null,
			graph: {
				...graph,
				nodes: graph.nodes.map((n3) => [...n3]),
				edges: graph.edges.map((e) => [...e])
			},
			decoder: status === "expressible" ? "solid" : "dashed"
		};
	}
	return freeze2$1(out);
}
var ELEMENTS$1 = build$1();
Object.freeze(Object.keys(ELEMENTS$1));
var ELEMENT_STATES$1 = Object.freeze([
	"running",
	"claimed",
	"paused",
	"stale",
	"blocked"
]);
var STATE_SET$1 = /* @__PURE__ */ new Set([...ELEMENT_STATES$1, "unknown"]);
var EFFORTS$1 = Object.keys(AODL_VISUAL$1.efforts);
var PROVIDERS$1 = Object.keys(AODL_VISUAL$1.providers);
var elementMeta = (id) => ELEMENTS$1[id] ?? ELEMENTS$1.unknown;
function normalizeElement(input) {
	const spec = typeof input === "string" ? { id: input } : input && typeof input === "object" ? input : {};
	const meta = elementMeta(spec.id ?? spec.topology);
	const state = meta.id === "unknown" ? "unknown" : spec.state == null ? "running" : STATE_SET$1.has(spec.state) ? spec.state : "unknown";
	const provider = spec.provider == null ? "multi" : PROVIDERS$1.includes(spec.provider) ? spec.provider : "unknown";
	const effort = spec.effort == null ? "standard" : EFFORTS$1.includes(spec.effort) ? spec.effort : "unknown";
	const count = meta.graph.nodes.length;
	const nodes = [];
	for (let i = 0; i < count; i++) {
		const given = Array.isArray(spec.nodes) ? spec.nodes[i] : null;
		const g = typeof given === "string" ? { label: given } : given ?? {};
		const p = g.provider != null && PROVIDERS$1.includes(g.provider) ? g.provider : null;
		nodes.push({
			label: String(g.label ?? meta.roles[i] ?? ""),
			provider: p,
			kind: meta.graph.kinds?.[i] ?? "executor"
		});
	}
	const ints = (a, max) => Array.isArray(a) ? [...new Set(a.map(Number).filter((i) => Number.isInteger(i) && i >= 0 && i < max))].sort((x, y) => x - y) : [];
	return {
		id: meta.id,
		meta,
		state,
		provider,
		effort,
		nodes,
		activeNodes: ints(spec.activeNodes, count),
		activeEdges: ints(spec.activeEdges, meta.graph.edges.length),
		label: spec.label != null ? String(spec.label) : meta.label,
		orb: typeof spec.orb === "string" ? spec.orb : null,
		source: spec.source ?? null
	};
}
var TAU$1 = Math.PI * 2;
var clamp01$1 = (x) => x < 0 ? 0 : x > 1 ? 1 : x;
var eo$1 = (x) => {
	x = clamp01$1(x);
	return x >= 1 ? 1 : 1 - Math.pow(2, -10 * x);
};
var io$1 = (x) => {
	x = clamp01$1(x);
	return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};
var springK$1 = (x, decay = 6.5, freq = 9) => {
	x = clamp01$1(x);
	return x >= 1 ? 1 : 1 - Math.exp(-decay * x) * Math.cos(freq * x) * Math.pow(1 - x, .3);
};
var hash = (i) => {
	const s = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
	return s - Math.floor(s);
};
var n$1 = (v) => {
	const s = (Math.round(v * 10) / 10).toFixed(1);
	return s === "-0.0" ? "0.0" : s;
};
var n2$1 = (v) => (Math.round(v * 100) / 100).toFixed(2);
var ESC$1 = {
	"&": "&amp;",
	"<": "&lt;",
	">": "&gt;",
	"\"": "&quot;",
	"'": "&#39;"
};
var esc$1 = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ESC$1[c]);
function mix$1(a, b, k) {
	const pa = parseInt(a.slice(1), 16);
	const pb = parseInt(b.slice(1), 16);
	const ch = (sh) => Math.round((pa >> sh & 255) * (1 - k) + (pb >> sh & 255) * k);
	return "#" + [
		16,
		8,
		0
	].map((sh) => ch(sh).toString(16).padStart(2, "0")).join("");
}
var MOTION$1 = {
	split: 1.2,
	decay: 6.5,
	freq: 9,
	trail: 6,
	trailDt: .06,
	pulse: 6,
	ease: .44
};
var talk$1 = {
	name: "talk",
	label: "Talk",
	blurb: "The hermes-talk panel: dark glass, hairline borders, blue accent.",
	bg: "#101010",
	panel: "#141414",
	fg: "#f5f5f5",
	muted: "#8b8b8b",
	faint: "#2a2a2a",
	border: "#2a2a2a",
	accent: "#3b82f6",
	ok: "#22c55e",
	warn: "#f59e0b",
	bad: "#ef4444",
	info: "#38bdf8",
	lock: "#c084fc",
	orbNear: "#f5f5f5",
	orbFar: "#1c1c1c",
	orbStyle: "lines",
	glow: null,
	roles: {
		fast: "#f2b24c",
		small: "#3fc8b4",
		large: "#a98bf5",
		council: "#5aa7ff",
		agent: "#f472b6"
	},
	providers: {
		local: "#3fc8b4",
		anthropic: "#e8a27a",
		openai: "#9ae6b4",
		google: "#7aa8ff",
		groq: "#f2b24c",
		opencode: "#c4b5fd",
		multi: "#5aa7ff"
	},
	planet: "sphere",
	trackDash: "2 5",
	trailStyle: "dots",
	track: .55,
	motion: { ...MOTION$1 }
};
var THEMES$2 = {
	talk: talk$1,
	canvas: {
		...talk$1,
		name: "canvas",
		label: "Canvas",
		blurb: "The lanes film: navy and ice, rounded cards, and the film's own ice-orb sphere as the voice.",
		orb: "ice-orb",
		bg: "#0a2a3a",
		panel: "#0c2c3c",
		fg: "#f2f7ff",
		muted: "#8fa6ba",
		faint: "#1d4357",
		border: "#24495d",
		accent: "#9fc6ff",
		ok: "#7ccfd8",
		warn: "#e08a5e",
		bad: "#e0675a",
		info: "#cdd9ee",
		lock: "#c6b3ff",
		orbNear: "#ffffff",
		orbFar: "#123649",
		glow: {
			outer: "#9fc6ff",
			inner: "#f2f7ff",
			a: .38
		},
		roles: {
			fast: "#7ccfd8",
			small: "#a9c4f0",
			large: "#e7c08f",
			council: "#e0875a",
			agent: "#c6b3ff"
		},
		providers: {
			local: "#7ccfd8",
			anthropic: "#e7c08f",
			openai: "#a8e6cf",
			google: "#a9c4f0",
			groq: "#f0d58c",
			opencode: "#c6b3ff",
			multi: "#e0875a"
		},
		track: .38,
		motion: {
			...MOTION$1,
			split: 1.3,
			trail: 7
		}
	},
	dash: {
		...talk$1,
		name: "dash",
		label: "Dash",
		blurb: "Warm night black, champagne gold light and a cool cyan partner; slow and weighty.",
		bg: "#0c0c0a",
		panel: "#13120f",
		fg: "#ece8df",
		muted: "#a49d8f",
		faint: "#2b2820",
		border: "#2f2b22",
		accent: "#e6cd96",
		ok: "#9fdcc0",
		warn: "#f0c27a",
		bad: "#ef8a76",
		info: "#8fdcec",
		lock: "#c9b8ff",
		orbNear: "#fbf1d6",
		orbFar: "#26221a",
		glow: {
			outer: "#e6cd96",
			inner: "#fff4d8",
			a: .26
		},
		roles: {
			fast: "#f0dcae",
			small: "#8fdcec",
			large: "#e6cd96",
			council: "#c9d6ff",
			agent: "#f3b8a0"
		},
		providers: {
			local: "#8fdcec",
			anthropic: "#f0dcae",
			openai: "#bfe8d4",
			google: "#a9c8ff",
			groq: "#f6e3b4",
			opencode: "#d6c8ff",
			multi: "#e6cd96"
		},
		planet: "gem",
		trackDash: "1 4",
		track: .42,
		motion: {
			split: 1.5,
			decay: 5.2,
			freq: 7,
			trail: 9,
			trailDt: .07,
			pulse: 4,
			ease: .45
		}
	},
	glass: {
		...talk$1,
		name: "glass",
		label: "Glass",
		blurb: "Frosted panel over a blurred wallpaper, bright rim, soft shadow; springy.",
		bg: "#1b2440",
		panel: "#2a3557",
		fg: "#ffffff",
		muted: "#d3dbef",
		faint: "#5c6a92",
		border: "#7d8bb3",
		accent: "#ffffff",
		ok: "#8ef0c6",
		warn: "#ffd38a",
		bad: "#ff9a9a",
		info: "#a8dcff",
		lock: "#e0c8ff",
		orbNear: "#ffffff",
		orbFar: "#56638c",
		glow: {
			outer: "#ffffff",
			inner: "#dfe8ff",
			a: .3
		},
		roles: {
			fast: "#ffd98a",
			small: "#8ef0d6",
			large: "#d4b8ff",
			council: "#9fd0ff",
			agent: "#ffb3d1"
		},
		providers: {
			local: "#8ef0d6",
			anthropic: "#ffcfa8",
			openai: "#b8f5c8",
			google: "#a8c8ff",
			groq: "#ffe08a",
			opencode: "#e0c8ff",
			multi: "#9fd0ff"
		},
		planet: "glass",
		orbBackdrop: {
			color: "#141a3a",
			a: .5
		},
		trackDash: "0.1 5.5",
		track: .6,
		motion: {
			split: 1.25,
			decay: 4.2,
			freq: 11,
			trail: 6,
			trailDt: .055,
			pulse: 5,
			ease: .44
		}
	},
	terminal: {
		...talk$1,
		name: "terminal",
		label: "Terminal",
		blurb: "Talk in a TUI: monospace, box-drawing rail, braille orb, glyph planets; crisp, no overshoot.",
		bg: "#0a0d0b",
		panel: "#0d110e",
		fg: "#d7e3d4",
		muted: "#8a9d8d",
		faint: "#1f2a22",
		border: "#33453a",
		accent: "#87d787",
		ok: "#87d787",
		warn: "#ffd75f",
		bad: "#ff5f5f",
		info: "#5fd7ff",
		lock: "#d787ff",
		orbNear: "#d7ffd7",
		orbFar: "#2a4a33",
		orbStyle: "braille",
		roles: {
			fast: "#ffd75f",
			small: "#5fd7af",
			large: "#af87ff",
			council: "#5fafff",
			agent: "#ff87af"
		},
		providers: {
			local: "#5fd7af",
			anthropic: "#ffaf87",
			openai: "#87d787",
			google: "#5fafff",
			groq: "#ffd75f",
			opencode: "#af87ff",
			multi: "#5fafff"
		},
		planet: "glyph",
		trackDash: "1 5",
		trailStyle: "pixels",
		track: .5,
		motion: {
			split: .9,
			decay: 9,
			freq: 1e-4,
			trail: 5,
			trailDt: .05,
			pulse: 8,
			ease: .42
		}
	},
	paper: {
		...talk$1,
		name: "paper",
		label: "Paper",
		blurb: "Light and editorial: ink on warm paper, serif titles, hairlines, muted inks; gentle.",
		bg: "#f3eee4",
		panel: "#fbf8f1",
		fg: "#1f1c17",
		muted: "#655e52",
		faint: "#e2dacb",
		border: "#d6ccba",
		accent: "#a8452c",
		ok: "#3f7a52",
		warn: "#9a5f14",
		bad: "#a8392e",
		info: "#2f6283",
		lock: "#6a4a8c",
		orbNear: "#1f1c17",
		orbFar: "#ddd3c1",
		roles: {
			fast: "#b06f24",
			small: "#477a68",
			large: "#4f5a92",
			council: "#94475a",
			agent: "#8a5a9c"
		},
		providers: {
			local: "#477a68",
			anthropic: "#a8452c",
			openai: "#3f7a52",
			google: "#2f6283",
			groq: "#b06f24",
			opencode: "#6a4a8c",
			multi: "#94475a"
		},
		planet: "ink",
		trackDash: "",
		trailStyle: "arc",
		track: .45,
		motion: {
			split: 1.4,
			decay: 7.5,
			freq: 3,
			trail: 8,
			trailDt: .07,
			pulse: 3.5,
			ease: .45
		}
	},
	synth: {
		...talk$1,
		name: "synth",
		label: "Synth",
		blurb: "Neon night: magenta and cyan, glow strokes, light-streak trails; bouncy and quick.",
		bg: "#0d0221",
		panel: "#150530",
		fg: "#fdf6ff",
		muted: "#c2aee3",
		faint: "#2c1252",
		border: "#47237a",
		accent: "#ff3cac",
		ok: "#4dffc3",
		warn: "#ffc857",
		bad: "#ff4d6d",
		info: "#2de2e6",
		lock: "#c49bff",
		orbNear: "#ffffff",
		orbFar: "#5b1a8a",
		glow: {
			outer: "#ff3cac",
			inner: "#2de2e6",
			a: .34
		},
		roles: {
			fast: "#ffe066",
			small: "#2de2e6",
			large: "#ff3cac",
			council: "#9d7bff",
			agent: "#ff9e4d"
		},
		providers: {
			local: "#2de2e6",
			anthropic: "#ff9e4d",
			openai: "#4dffc3",
			google: "#6c9bff",
			groq: "#ffe066",
			opencode: "#c49bff",
			multi: "#9d7bff"
		},
		planet: "neon",
		trackDash: "3 4",
		trailStyle: "streak",
		track: .55,
		motion: {
			split: 1,
			decay: 4.5,
			freq: 13,
			trail: 10,
			trailDt: .045,
			pulse: 9,
			ease: .42
		}
	},
	jarvis: {
		...talk$1,
		name: "jarvis",
		label: "Jarvis",
		blurb: "Black, with the Jarvis orb's cyan, violet and mint: soft pastel rules, unhurried motion, and the morphing iridescent orb as the voice.",
		orb: "jarvis-orb",
		jarvis: {
			look: "demo",
			native: true,
			loops: true,
			alert: "#cc4466",
			alertText: "#ff8aa6"
		},
		bg: "#000000",
		panel: "#07080c",
		fg: "#eef6fb",
		muted: "#8a97ab",
		faint: "#151a24",
		border: "#1f2633",
		accent: "#4fd4ee",
		ok: "#7fe8c8",
		warn: "#ffb47a",
		bad: "#ff6a5c",
		info: "#5aa8ff",
		lock: "#a48bff",
		orbNear: "#e6f8ff",
		orbFar: "#141a2c",
		glow: {
			outer: "#4fd4ee",
			inner: "#a48bff",
			a: .22
		},
		roles: {
			fast: "#7fe8c8",
			small: "#4fd4ee",
			large: "#a48bff",
			council: "#5aa8ff",
			agent: "#ffb47a"
		},
		providers: {
			local: "#7fe8c8",
			anthropic: "#ffb47a",
			openai: "#9ef0c6",
			google: "#6fb2ff",
			groq: "#ffd68a",
			opencode: "#c2b0ff",
			multi: "#4fd4ee"
		},
		planet: "sphere",
		trackDash: "1 6",
		trailStyle: "dots",
		track: .42,
		motion: {
			split: 1.3,
			decay: 7,
			freq: 5,
			trail: 8,
			trailDt: .055,
			pulse: 4,
			ease: .45,
			mass: true,
			sagAfter: 6
		}
	}
};
Object.freeze(Object.keys(THEMES$2));
function theme$1(t) {
	if (!t) return talk$1;
	if (typeof t === "string") return THEMES$2[t] ?? talk$1;
	if (t.name && THEMES$2[t.name] === t) return t;
	return {
		...talk$1,
		...t,
		roles: {
			...talk$1.roles,
			...t.roles ?? {}
		},
		providers: {
			...talk$1.providers,
			...t.providers ?? {}
		},
		motion: {
			...MOTION$1,
			...t.motion ?? {}
		}
	};
}
var ELEMENT_VIEW$1 = Object.freeze({
	w: 160,
	h: 108
});
var ELEMENT_LOOP = 9.6;
var CLAIMED_SLOW = 2.2;
var W$1 = ELEMENT_VIEW$1.w;
var H$1 = ELEMENT_VIEW$1.h;
var L = ELEMENT_LOOP;
var CX = 80;
var CY = 54;
var STILL$1 = /* @__PURE__ */ new Set([
	"paused",
	"stale",
	"blocked",
	"unknown"
]);
var mod = (x, m) => (x % m + m) % m;
var lum = (hex) => {
	const p = parseInt(hex.slice(1), 16);
	return (.2126 * (p >> 16 & 255) + .7152 * (p >> 8 & 255) + .0722 * (p & 255)) / 255;
};
var isHex = (c) => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c);
var hx = (c, fb) => isHex(c) ? c : fb;
function skin(th) {
	const bg = hx(th.bg, "#101010");
	const fg = hx(th.fg, "#f5f5f5");
	const light = lum(bg) > .5;
	const base = {
		light,
		bg,
		fg,
		muted: hx(th.muted, mix$1(fg, bg, .45)),
		edge: mix$1(fg, bg, light ? .5 : .62),
		edgeW: .7,
		edgeOp: .85,
		glow: false,
		font: "system-ui,-apple-system,Segoe UI,sans-serif",
		label: 4.6
	};
	switch (th.name) {
		case "canvas": return {
			...base,
			edge: mix$1(hx(th.info, fg), bg, .5),
			edgeW: .8
		};
		case "dash": return {
			...base,
			edge: mix$1(hx(th.accent, fg), bg, .52),
			edgeW: .6
		};
		case "glass": return {
			...base,
			edge: "#ffffff",
			edgeW: .9,
			edgeOp: .42
		};
		case "terminal": return {
			...base,
			edge: mix$1(hx(th.accent, fg), bg, .55),
			edgeW: .8,
			edgeOp: .9,
			font: "ui-monospace,SFMono-Regular,Menlo,monospace",
			label: 4.3
		};
		case "paper": return {
			...base,
			edge: mix$1(fg, bg, .55),
			edgeW: .55,
			edgeOp: .9,
			font: "Georgia,Iowan Old Style,serif",
			label: 4.8
		};
		case "synth": return {
			...base,
			edge: mix$1(hx(th.lock, fg), bg, .45),
			edgeW: .8,
			glow: true
		};
		case "jarvis": return {
			...base,
			edge: mix$1(hx(th.accent, fg), bg, .6),
			edgeW: .55
		};
		default: return base;
	}
}
function providerHue(th, sk, provider, i) {
	if (provider === "multi") {
		const pal = [
			th.providers?.anthropic,
			th.providers?.openai,
			th.info,
			th.lock,
			th.roles?.fast,
			th.roles?.small,
			th.providers?.google
		].filter(isHex);
		return pal.length ? pal[i % pal.length] : sk.fg;
	}
	if (provider === "unknown") return sk.muted;
	if (isHex(th.providers?.[provider])) return th.providers[provider];
	const h = AODL_VISUAL$1.providers[provider]?.hue ?? AODL_VISUAL$1.providers.unknown.hue;
	return sk.light ? mix$1(h, sk.fg, .38) : h;
}
var STATE_TONE = {
	running: "ok",
	claimed: "warn",
	paused: "muted",
	stale: "muted",
	blocked: "bad",
	unknown: "muted"
};
function tones(th, sk, meta) {
	const acc = sk.light ? mix$1(meta.accent, sk.fg, .35) : mix$1(meta.accent, hx(th.accent, meta.accent), .3);
	return {
		acc,
		ok: hx(th.ok, "#22c55e"),
		warn: hx(th.warn, "#f59e0b"),
		bad: hx(th.bad, "#ef4444"),
		info: hx(th.info, "#38bdf8"),
		lock: hx(th.lock, "#c084fc"),
		muted: sk.muted,
		fg: sk.fg,
		bg: sk.bg,
		accent: hx(th.accent, acc)
	};
}
var BENDS = { craid: { 10: "floor" } };
function pt(F, a) {
	if (typeof a === "number") {
		const p = F.pos[a];
		return {
			x: p[0],
			y: p[1],
			r: p[2]
		};
	}
	return {
		x: a.x,
		y: a.y,
		r: a.r ?? 0
	};
}
function route(F, a, b, bend = 0) {
	const A = pt(F, a);
	const B = pt(F, b);
	let dx = B.x - A.x;
	let dy = B.y - A.y;
	const len = Math.hypot(dx, dy) || 1;
	dx /= len;
	dy /= len;
	if (bend === "floor") {
		const p02 = {
			x: A.x,
			y: A.y + A.r + 1
		};
		const p12 = {
			x: B.x,
			y: B.y + B.r + 1.2
		};
		return quad(p02, {
			x: (A.x + B.x) / 2,
			y: 126
		}, p12);
	}
	const p0 = {
		x: A.x + dx * (A.r + 1.3),
		y: A.y + dy * (A.r + 1.3)
	};
	const p1 = {
		x: B.x - dx * (B.r + 1.3),
		y: B.y - dy * (B.r + 1.3)
	};
	if (!bend) return quad(p0, {
		x: (p0.x + p1.x) / 2,
		y: (p0.y + p1.y) / 2
	}, p1, true);
	return quad(p0, {
		x: (p0.x + p1.x) / 2 - dy * bend * len,
		y: (p0.y + p1.y) / 2 + dx * bend * len
	}, p1);
}
function quad(p0, c, p1, straight = false) {
	const at = (u) => ({
		x: (1 - u) * (1 - u) * p0.x + 2 * (1 - u) * u * c.x + u * u * p1.x,
		y: (1 - u) * (1 - u) * p0.y + 2 * (1 - u) * u * c.y + u * u * p1.y
	});
	const d = straight ? `M${n$1(p0.x)} ${n$1(p0.y)}L${n$1(p1.x)} ${n$1(p1.y)}` : `M${n$1(p0.x)} ${n$1(p0.y)}Q${n$1(c.x)} ${n$1(c.y)} ${n$1(p1.x)} ${n$1(p1.y)}`;
	let tx = p1.x - c.x;
	let ty = p1.y - c.y;
	if (Math.hypot(tx, ty) < 1e-6) {
		tx = p1.x - p0.x;
		ty = p1.y - p0.y;
	}
	const tl = Math.hypot(tx, ty) || 1;
	return {
		at,
		d,
		end: p1,
		tan: {
			x: tx / tl,
			y: ty / tl
		}
	};
}
var arrow = (r, c, w, op) => {
	const { end: e, tan: d } = r;
	const b = {
		x: e.x - d.x * 3.4,
		y: e.y - d.y * 3.4
	};
	return `<path d="M${n$1(b.x - d.y * 1.9)} ${n$1(b.y + d.x * 1.9)}L${n$1(e.x)} ${n$1(e.y)}L${n$1(b.x + d.y * 1.9)} ${n$1(b.y - d.x * 1.9)}" fill="none" stroke="${c}" stroke-width="${n2$1(w)}" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="${n2$1(op)}"/>`;
};
var P = (a, b, s, d, tone = "acc", x = {}) => ({
	type: "packet",
	a,
	b,
	s,
	d,
	tone,
	arrive: true,
	...x
});
var R = (node, s, tone = "acc", x = {}) => ({
	type: "ring",
	node,
	s,
	d: x.d ?? .9,
	tone,
	...x
});
var Wk = (node, s, d, tone = "acc") => ({
	type: "work",
	node,
	s,
	d,
	tone
});
var SCRIPTS = {
	unknown: () => [],
	solo: () => [
		P({
			x: 20,
			y: 54
		}, 0, .2, 1.1, "acc"),
		{
			type: "spin",
			node: 0,
			s: 1.4,
			d: 5.9,
			revs: 2,
			tone: "acc"
		},
		R(0, 7.25, "ok", { d: 1 }),
		P(0, {
			x: 140,
			y: 54
		}, 7.6, 1.2, "ok", { arrive: false })
	],
	paired: () => [
		P(0, 1, .2, 1.2, "acc", { bend: .16 }),
		P(1, 0, 2.6, 1.2, "warn", { bend: .16 }),
		P(0, 1, 5, 1.2, "acc", { bend: .16 }),
		R(1, 6.4, "ok", { d: 1.1 }),
		P(1, 0, 7.4, 1.2, "ok", { bend: .16 })
	],
	pipeline: () => [
		P(0, 1, 0, 1, "acc"),
		P(1, 2, 1.2, 1, "acc"),
		P(2, 3, 2.4, 1, "acc"),
		R(3, 3.45, "warn"),
		P(3, 2, 3.6, 1, "warn", { bend: -.55 }),
		P(2, 3, 4.8, 1, "acc"),
		P(3, 4, 6, 1, "ok"),
		P(0, 1, 4.8, 1, "info"),
		P(1, 2, 6, 1, "info"),
		P(2, 3, 7.2, 1, "info"),
		P(3, 4, 8.4, 1, "ok")
	],
	ring: () => {
		const step = L / 7;
		const out = [];
		for (let i = 0; i < 7; i++) {
			out.push(P(i, (i + 1) % 7, i * step, 1.05, "acc"));
			out.push(P(i, (i + 1) % 7, 4.8 + i * step, 1.05, "info"));
		}
		return out;
	},
	parallel: () => {
		const out = [];
		for (const [s, tone] of [[.3, "acc"], [5.1, "info"]]) for (let i = 1; i <= 3; i++) {
			out.push(P(0, i, s + (i - 1) * .06, 1.2, tone));
			const d = 1.5 + .9 * hash(i * 7 + s);
			out.push(Wk(i, s + 1.4, d, tone));
			out.push(R(i, s + 1.4 + d, "ok", { d: .8 }));
		}
		return out;
	},
	star: () => {
		const out = [];
		for (let i = 1; i <= 6; i++) {
			const s = .2 + (i - 1) * .75;
			out.push(P(0, i, s, .9, "acc"));
			out.push(P(i, 0, s + 2.9 + .35 * hash(i), .9, "info", { bend: .12 }));
		}
		return out;
	},
	hierarchy: () => {
		const out = [P(0, 1, .2, 1, "acc"), P(0, 2, .2, 1, "acc")];
		for (const [a, b] of [
			[1, 3],
			[1, 4],
			[2, 5],
			[2, 6]
		]) {
			out.push(P(a, b, 1.5, 1, "acc"));
			const d = 1.3 + .5 * hash(b * 3);
			out.push(Wk(b, 2.6, d, "acc"));
			out.push(P(b, a, 4.8, .9, "ok", { bend: .14 }));
		}
		out.push(P(1, 0, 6, 1, "ok", { bend: .14 }), P(2, 0, 6, 1, "ok", { bend: .14 }), R(0, 7.1, "ok", {
			d: 1.2,
			big: true
		}));
		return out;
	},
	council: () => [
		...[
			1,
			2,
			3,
			4
		].map((i) => P(0, i, .2, 1, "acc")),
		P(1, 2, 1.6, .9, "lock"),
		P(2, 3, 2.1, .9, "lock"),
		P(3, 4, 2.6, .9, "lock"),
		P(4, 1, 3.1, .9, "lock"),
		P(1, 0, 3.9, .9, "ok"),
		P(3, 0, 4.2, .9, "ok"),
		P(2, 0, 4.5, .9, "ok"),
		P(4, 0, 5.7, .9, "muted", { arrive: false }),
		R(0, 5.4, "ok", {
			d: 1.4,
			big: true
		}),
		{
			type: "lock",
			s: 5.4,
			end: 9
		}
	],
	supervisor: (F) => {
		const out = [];
		const ring = [
			[1, 2],
			[2, 3],
			[3, 4],
			[4, 5],
			[5, 1]
		];
		const step = L / 5;
		ring.forEach(([a, b], i) => out.push(P(a, b, i * step, 1.25, "acc")));
		const te = sweepHit(F, 4);
		out.push({
			type: "alarm",
			node: 4,
			s: te - 1.2,
			d: 2.1
		});
		out.push(P(0, 4, te + .15, .55, "bad", { beam: true }));
		out.push(R(4, te + .75, "ok", { d: 1 }));
		out.push({
			type: "sweep",
			hit: te
		});
		return out;
	},
	blackboard: () => {
		const out = [];
		for (const [w, readers, s] of [
			[
				0,
				[1, 5],
				.2
			],
			[
				2,
				[3, 1],
				3.4
			],
			[
				4,
				[5, 3],
				6.6
			]
		]) {
			out.push(P(w, 6, s, 1, "acc"));
			out.push(R(6, s + 1, "acc", {
				d: .8,
				slate: true
			}));
			for (const r of readers) out.push(P(6, r, s + 1.3, 1, "info", { read: true }));
		}
		out.push({
			type: "slate",
			writes: [
				1.2,
				4.4,
				7.6
			],
			wipe: 9.15
		});
		return out;
	},
	marketplace: () => [
		{
			type: "wave",
			node: 6,
			s: 0,
			d: 1.4
		},
		...[
			0,
			1,
			2,
			4
		].map((b, i) => P(b, 6, 1.5 + i * .3, 1, "acc")),
		P(6, 2, 3.5, .6, "warn", { beam: true }),
		R(2, 4.1, "warn", { d: .8 }),
		Wk(2, 4.3, 2, "warn"),
		P(2, 6, 6.6, .9, "ok"),
		{
			type: "settle",
			node: 6,
			s: 7.7,
			d: 1.4
		},
		{
			type: "phases",
			at: [
				0,
				1.5,
				3.5,
				4.3,
				6.6,
				7.7
			]
		}
	],
	cluster: () => {
		const out = [];
		for (const [g, step, off] of [
			[
				[
					0,
					1,
					2
				],
				.8,
				0
			],
			[
				[
					3,
					4,
					5
				],
				.8,
				.4
			],
			[
				[
					6,
					7,
					8
				],
				1.2,
				.2
			]
		]) {
			const hops = Math.round(L / step);
			for (let k = 0; k < hops; k++) out.push(P(g[k % 3], g[(k + 1) % 3], off + k * step, step * .85, "hue", {
				arrive: false,
				small: true
			}));
		}
		out.push(P(2, 6, 2.8, 1.1, "acc", { bridge: true }), R(6, 3.9, "ok", { d: .9 }));
		out.push(P(4, 6, 6.4, 1.1, "acc", { bridge: true }), R(6, 7.5, "ok", {
			d: .9,
			big: true
		}));
		return out;
	},
	mesh: () => {
		const out = [];
		for (const [p, s, tone] of [
			[
				[
					0,
					2,
					4
				],
				.2,
				"acc"
			],
			[
				[
					1,
					3,
					5
				],
				2.6,
				"info"
			],
			[
				[
					5,
					0,
					3
				],
				5,
				"lock"
			],
			[
				[
					4,
					1,
					2
				],
				7.2,
				"ok"
			]
		]) for (let i = 0; i < p.length - 1; i++) out.push(P(p[i], p[i + 1], s + i * 1.05, .95, tone, { small: i < p.length - 2 }));
		return out;
	},
	swarm: (F) => {
		const out = [];
		const N = F.meta.graph.nodes.length;
		for (let i = 0; i < N; i++) {
			const s = i * (L / N);
			out.push(R(i, s, "acc", {
				d: 1.1,
				soft: true
			}));
			for (const e of F.meta.graph.edges) {
				const j = e[0] === i ? e[1] : e[1] === i ? e[0] : -1;
				if (j < 0) continue;
				out.push(P(i, j, s + .1, .8, "acc", {
					half: true,
					arrive: false,
					small: true
				}));
				out.push(R(j, s + .85, "acc", {
					d: .7,
					soft: true,
					faint: true
				}));
			}
		}
		return out;
	},
	hybrid: () => [
		P(0, 1, .2, .75, "lock", { small: true }),
		P(1, 2, 1, .75, "lock", { small: true }),
		P(2, 0, 1.8, .75, "lock", { small: true }),
		P(2, 3, 2.8, .95, "acc"),
		P(3, 4, 3.9, .95, "info"),
		P(3, 6, 3.9, .95, "info"),
		P(4, 5, 5.1, .9, "acc"),
		P(5, 6, 6.1, .9, "acc"),
		P(6, 4, 7.1, .9, "acc")
	],
	craid: () => [
		P(0, 1, .1, .9, "acc"),
		P(1, 2, 1.1, .9, "acc"),
		P(1, 3, 1.1, .9, "acc"),
		P(2, 4, 2.2, .9, "acc"),
		P(3, 4, 2.2, .9, "acc"),
		R(4, 3.1, "ok", { d: .8 }),
		P(4, 5, 3.3, .8, "lock"),
		P(5, 6, 4.2, .8, "acc"),
		P(6, 7, 5.1, .7, "info", { slate: true }),
		P(6, 8, 5.1, .9, "acc"),
		P(8, 9, 6.1, .8, "warn"),
		R(9, 6.9, "ok", {
			d: 1,
			big: true
		}),
		P(9, 1, 7.3, 2, "info", {
			edge: 10,
			observe: true
		}),
		{
			type: "phases",
			at: [
				0,
				2.2,
				4.2,
				6,
				7.3
			]
		}
	]
};
function sweepHit(F, i) {
	const [x, y] = F.meta.graph.nodes[i];
	const hub = F.meta.graph.nodes[0];
	return mod(Math.atan2(y - hub[1], x - hub[0]) + Math.PI / 2, TAU$1) / TAU$1 * L;
}
var scriptCache = /* @__PURE__ */ new Map();
function script(F) {
	if (!scriptCache.has(F.meta.id)) scriptCache.set(F.meta.id, Object.freeze((SCRIPTS[F.meta.id] ?? SCRIPTS.unknown)(F).map((e) => Object.freeze({
		...e,
		s: e.s == null ? e.s : mod(e.s, L)
	}))));
	return scriptCache.get(F.meta.id);
}
function phase(ev, T, d = ev.d) {
	for (const base of [T, T + L]) {
		const k = (base - ev.s) / d;
		if (k >= 0 && k <= 1) return k;
	}
	return null;
}
var ROLE_GLYPH = {
	memory: "slate",
	auction: "diamond",
	humanGate: "hex",
	verifier: "tri"
};
function glyphShape(kind, x, y, r, attrs) {
	if (kind === "diamond") return `<path d="M${n$1(x)} ${n$1(y - r * 1.2)}L${n$1(x + r * 1.2)} ${n$1(y)}L${n$1(x)} ${n$1(y + r * 1.2)}L${n$1(x - r * 1.2)} ${n$1(y)}Z" ${attrs}/>`;
	if (kind === "square") return `<rect x="${n$1(x - r * .88)}" y="${n$1(y - r * .88)}" width="${n$1(r * 1.76)}" height="${n$1(r * 1.76)}" ${attrs}/>`;
	if (kind === "slate") return `<rect x="${n$1(x - r * 1.25)}" y="${n$1(y - r * .9)}" width="${n$1(r * 2.5)}" height="${n$1(r * 1.8)}" rx="${n$1(r * .22)}" ${attrs}/>`;
	if (kind === "tri") return `<path d="M${n$1(x)} ${n$1(y - r * 1.2)}L${n$1(x + r * 1.1)} ${n$1(y + r * .8)}L${n$1(x - r * 1.1)} ${n$1(y + r * .8)}Z" ${attrs}/>`;
	if (kind === "hex") return `<path d="${[
		0,
		1,
		2,
		3,
		4,
		5
	].map((i) => `${i ? "L" : "M"}${n$1(x + r * 1.08 * Math.cos(Math.PI / 3 * i + Math.PI / 6))} ${n$1(y + r * 1.08 * Math.sin(Math.PI / 3 * i + Math.PI / 6))}`).join("")}Z" ${attrs}/>`;
	return `<circle cx="${n$1(x)}" cy="${n$1(y)}" r="${n$1(r)}" ${attrs}/>`;
}
function nodeBody(F, i, x, y, r, c) {
	const { th, sk } = F;
	const kind = F.meta.graph.kinds?.[i] ?? "executor";
	const special = ROLE_GLYPH[kind] && kind !== "verifier" ? ROLE_GLYPH[kind] : null;
	if (F.state === "claimed" && i === F.hubIdx) return glyphShape(special ?? (th.planet === "glyph" ? "square" : "circle"), x, y, r, `fill="${sk.bg}" stroke="${c}" stroke-width="1.3"`) + glyphShape(special ?? "circle", x, y, r * .5, `fill="none" stroke="${c}" stroke-width="0.7" stroke-dasharray="1.4 1.6" stroke-opacity="0.8"`);
	if (special) {
		const fillOp = kind === "memory" ? .22 : .85;
		return (th.planet === "neon" ? glyphShape(special, x, y, r * 1.35, `fill="${c}" fill-opacity="0.16"`) : "") + glyphShape(special, x, y, r, `fill="${c}" fill-opacity="${fillOp}" stroke="${kind === "memory" ? c : sk.bg}" stroke-width="${kind === "memory" ? .9 : .8}"`);
	}
	switch (th.planet) {
		case "glyph": return glyphShape(i === F.hubIdx ? "hex" : kind === "verifier" ? "tri" : "square", x, y, r * .9, `fill="${c}"`);
		case "ink": return `<circle cx="${n$1(x)}" cy="${n$1(y)}" r="${n$1(r + 1.2)}" fill="${hx(th.panel, sk.bg)}" stroke="${c}" stroke-width="0.7"/><circle cx="${n$1(x)}" cy="${n$1(y)}" r="${n$1(r * .74)}" fill="${c}"/>`;
		case "gem": return `<circle cx="${n$1(x)}" cy="${n$1(y)}" r="${n$1(r + 1.8)}" fill="none" stroke="${c}" stroke-width="0.6" stroke-opacity="0.55"/><circle cx="${n$1(x)}" cy="${n$1(y)}" r="${n$1(r)}" fill="${c}" stroke="${sk.bg}" stroke-width="0.8"/><circle cx="${n$1(x - r * .32)}" cy="${n$1(y - r * .32)}" r="${n$1(r * .3)}" fill="#fffaf0" fill-opacity="0.6"/>`;
		case "glass": return `<circle cx="${n$1(x)}" cy="${n$1(y)}" r="${n$1(r)}" fill="${c}" fill-opacity="0.72" stroke="#ffffff" stroke-width="0.9" stroke-opacity="0.85"/><path d="M${n$1(x - r * .62)} ${n$1(y - r * .12)}A${n$1(r * .66)} ${n$1(r * .66)} 0 0 1 ${n$1(x + r * .2)} ${n$1(y - r * .64)}" fill="none" stroke="#ffffff" stroke-width="0.9" stroke-linecap="round" stroke-opacity="0.9"/>`;
		case "neon": return `<circle cx="${n$1(x)}" cy="${n$1(y)}" r="${n$1(r * 1.9)}" fill="${c}" fill-opacity="0.12"/><circle cx="${n$1(x)}" cy="${n$1(y)}" r="${n$1(r * 1.35)}" fill="${c}" fill-opacity="0.22"/><circle cx="${n$1(x)}" cy="${n$1(y)}" r="${n$1(r * .92)}" fill="#ffffff" stroke="${c}" stroke-width="1.5"/>`;
		default: return `<circle cx="${n$1(x)}" cy="${n$1(y)}" r="${n$1(r)}" fill="${c}" stroke="${sk.bg}" stroke-width="0.8"/><circle cx="${n$1(x - r * .3)}" cy="${n$1(y - r * .3)}" r="${n$1(r * .33)}" fill="#ffffff" fill-opacity="0.42"/>`;
	}
}
function head(F, x, y, c, op, small) {
	const { th, sk } = F;
	const r = small ? 1.5 : 2.1;
	if (op <= .004) return "";
	if (th.planet === "glyph") return `<rect x="${n$1(x - r)}" y="${n$1(y - r)}" width="${n$1(2 * r)}" height="${n$1(2 * r)}" fill="${c}" opacity="${n2$1(op)}"/>`;
	if (th.planet === "neon") return `<circle cx="${n$1(x)}" cy="${n$1(y)}" r="${n$1(r * 2.2)}" fill="${c}" fill-opacity="${n2$1(.22 * op)}"/><circle cx="${n$1(x)}" cy="${n$1(y)}" r="${n$1(r * .9)}" fill="#ffffff" stroke="${c}" stroke-width="1" opacity="${n2$1(op)}"/>`;
	if (th.planet === "gem") return `<path d="M${n$1(x)} ${n$1(y - r * 1.3)}L${n$1(x + r * 1.1)} ${n$1(y)}L${n$1(x)} ${n$1(y + r * 1.3)}L${n$1(x - r * 1.1)} ${n$1(y)}Z" fill="${c}" stroke="${sk.bg}" stroke-width="0.5" opacity="${n2$1(op)}"/>`;
	if (th.planet === "glass") return `<circle cx="${n$1(x)}" cy="${n$1(y)}" r="${n$1(r)}" fill="${c}" fill-opacity="0.9" stroke="#ffffff" stroke-width="0.7" opacity="${n2$1(op)}"/>`;
	return `<circle cx="${n$1(x)}" cy="${n$1(y)}" r="${n$1(r)}" fill="${c}" stroke="${sk.bg}" stroke-width="0.6" opacity="${n2$1(op)}"/>`;
}
var easeFor = (th) => th.name === "terminal" ? (x) => clamp01$1(x) : th.name === "paper" ? (x) => eo$1(x) * .35 + io$1(x) * .65 : io$1;
function packet(F, r, u, dur, c, small, op = 1) {
	const { th } = F;
	const ease = easeFor(th);
	const m = th.motion ?? {};
	const N = Math.max(2, Math.round((m.trail ?? 6) * (.55 + .55 * F.energy)));
	const step = (m.trailDt ?? .06) / Math.max(.2, dur);
	const pts = [];
	for (let i = 0; i <= N; i++) {
		const k = u - i * step;
		if (k < 0) break;
		pts.push(r.at(ease(k)));
	}
	const out = [];
	const style = th.trailStyle ?? "dots";
	if (style === "arc" || style === "streak") for (let i = pts.length - 2; i >= 0; i--) {
		const a = pts[i + 1];
		const b = pts[i];
		const k = 1 - i / (N + 1);
		if (style === "streak") out.push(`<line x1="${n$1(a.x)}" y1="${n$1(a.y)}" x2="${n$1(b.x)}" y2="${n$1(b.y)}" stroke="${c}" stroke-width="${n2$1(3.2 * k)}" stroke-linecap="round" stroke-opacity="${n2$1(.16 * k * op)}"/>`);
		out.push(`<line x1="${n$1(a.x)}" y1="${n$1(a.y)}" x2="${n$1(b.x)}" y2="${n$1(b.y)}" stroke="${c}" stroke-width="${n2$1((style === "streak" ? 1.2 : 1.6) * k + .3)}" stroke-linecap="round" stroke-opacity="${n2$1(.75 * k * op)}"/>`);
	}
	else for (let i = pts.length - 1; i >= 1; i--) {
		const p = pts[i];
		const k = 1 - i / (N + 1);
		const rr = (small ? 1.2 : 1.7) * (.35 + .6 * k);
		const a = .5 * k * op;
		if (style === "pixels") out.push(`<rect x="${n$1(p.x - rr)}" y="${n$1(p.y - rr)}" width="${n$1(rr * 2)}" height="${n$1(rr * 2)}" fill="${c}" fill-opacity="${n2$1(a)}"/>`);
		else out.push(`<circle cx="${n$1(p.x)}" cy="${n$1(p.y)}" r="${n$1(rr)}" fill="${c}" fill-opacity="${n2$1(a)}"/>`);
	}
	const h = pts[0] ?? r.at(ease(u));
	out.push(head(F, h.x, h.y, c, op, small));
	return out.join("");
}
function ripple(F, x, y, r, k, c, x2 = {}) {
	const m = F.th.motion ?? {};
	const grow = springK$1(k, m.decay ?? 6.5, Math.min(m.freq ?? 9, 10));
	const R2 = r + (x2.big ? 9 : x2.faint ? 3.5 : 6) * (.6 + .5 * F.energy) * grow;
	const op = (x2.faint ? .35 : x2.soft ? .55 : .85) * (1 - eo$1(k));
	const w = F.th.planet === "neon" ? 1.4 : F.th.name === "paper" ? .6 : .9;
	return glyphShape(x2.slate ? "slate" : "circle", x, y, R2, `fill="none" stroke="${c}" stroke-width="${n2$1(w * (1 - .5 * k))}" stroke-opacity="${n2$1(op)}"`);
}
function label(F, x, y, text, c, size = F.sk.label, anchor = "middle", weight = 500) {
	return `<text x="${n$1(x)}" y="${n$1(y)}" font-size="${n$1(size)}" font-family="${F.sk.font}" font-weight="${weight}" text-anchor="${anchor}" fill="${c}" stroke="${F.sk.bg}" stroke-width="1.4" stroke-opacity="0.85" paint-order="stroke">${esc$1(text)}</text>`;
}
var toneOf = (F, tone, nodeIdx) => tone === "hue" ? F.cols[nodeIdx] ?? F.T0.acc : F.T0[tone] ?? F.T0.acc;
function renderElement(specOrId, t = 0, o = {}) {
	const spec = normalizeElement(specOrId);
	const th = theme$1(o.theme);
	const sk = skin(th);
	const meta = spec.meta;
	const g = meta.graph;
	const T0 = tones(th, sk, meta);
	const reduce = Boolean(o.reduce);
	const still = reduce || STILL$1.has(spec.state) || meta.id === "unknown";
	const speed = spec.state === "claimed" ? 1 / CLAIMED_SLOW : 1;
	const tt = Number.isFinite(t) ? t : 0;
	const T = still ? null : mod(Math.round(mod(tt * speed, L) * 1e6) / 1e6, L);
	const eff = AODL_VISUAL$1.efforts[spec.effort] ?? AODL_VISUAL$1.efforts.standard;
	const F = {
		th,
		sk,
		meta,
		spec,
		T0,
		T,
		still,
		reduce,
		state: spec.state,
		energy: eff.energy,
		hubIdx: meta.hub ?? (meta.id === "unknown" ? -1 : 0),
		hasHub: meta.hub != null,
		pos: g.nodes.map((p) => [...p]),
		cols: []
	};
	if (meta.id === "swarm" && T != null) F.pos = F.pos.map(([x, y, r], i) => [
		x + 1.3 * Math.sin(TAU$1 * (T / L) * (1 + i % 2) + i * 1.7),
		y + 1.1 * Math.cos(TAU$1 * (T / L) * (2 - i % 2) + i * 2.3),
		r
	]);
	F.cols = spec.nodes.map((nd, i) => {
		const c = providerHue(th, sk, nd.provider ?? spec.provider, i);
		return spec.state === "stale" ? mix$1(c, sk.muted, .55) : c;
	});
	const evs = script(F);
	const size = o.size === void 0 ? W$1 : o.size;
	const fluid = size == null || size === "fluid";
	const px = fluid ? 0 : Math.max(16, Number(size) || W$1);
	const stage = !fluid && px >= 320;
	const labels = Boolean(o.labels);
	const back = [];
	const edges = [];
	const fx = [];
	const bodies = [];
	const top = [];
	envelopes(F, evs, back, top, labels);
	const lit = /* @__PURE__ */ new Map();
	if (T != null) for (const ev of evs) {
		if (ev.type !== "packet") continue;
		const k = phase(ev, T);
		if (k == null) continue;
		const ei = ev.edge ?? edgeIndex(g, ev.a, ev.b);
		if (ei >= 0) lit.set(ei, Math.max(lit.get(ei) ?? 0, Math.sin(Math.PI * k) * (ev.bridge ? 1 : .6)));
	}
	const dashedAll = spec.state === "stale" || meta.notInferred || meta.id === "unknown";
	g.edges.forEach(([a, b], ei) => {
		const rel = g.relations?.[ei];
		const r = route(F, a, b, BENDS[meta.id]?.[ei] ?? 0);
		const active = spec.activeEdges.includes(ei);
		const observe = rel === "observation";
		const dash2 = observe ? "3 2.4" : dashedAll ? "2 2.2" : meta.id === "supervisor" && ei < 5 ? "1.2 2" : "";
		const c = observe ? T0.info : active ? T0.acc : sk.edge;
		const w2 = sk.edgeW * (active ? 1.6 : observe ? 1.1 : 1);
		const op = sk.edgeOp * (meta.graph.soft ? .6 : 1) * (active ? 1.1 : 1);
		if (sk.glow) edges.push(`<path d="${r.d}" fill="none" stroke="${c}" stroke-width="${n2$1(w2 * 4)}" stroke-opacity="0.1" stroke-linecap="round"/>`);
		edges.push(`<path d="${r.d}" fill="none" stroke="${c}" stroke-width="${n2$1(w2)}" stroke-opacity="${n2$1(Math.min(1, op))}" stroke-linecap="round"${dash2 ? ` stroke-dasharray="${dash2}"` : ""}/>`);
		if (g.directed) edges.push(arrow(r, c, w2, Math.min(1, op)));
		const l = lit.get(ei);
		if (l > .01) edges.push(`<path d="${r.d}" fill="none" stroke="${T0.acc}" stroke-width="${n2$1(w2 + .9)}" stroke-opacity="${n2$1(.45 * l)}" stroke-linecap="round"${dash2 ? ` stroke-dasharray="${dash2}"` : ""}/>`);
	});
	if (T != null) choreography(F, evs, fx, bodies);
	const halos = [];
	F.pos.forEach(([x, y, r], i) => {
		const c = F.cols[i];
		if (spec.activeNodes.includes(i)) halos.push(`<circle cx="${n$1(x)}" cy="${n$1(y)}" r="${n$1(r + 3.2)}" fill="none" stroke="${T0.acc}" stroke-width="0.9" stroke-opacity="0.85"/>`);
		if (F.hasHub && i === F.hubIdx && T != null && spec.state === "running") {
			const k = Math.max(1, Math.round((th.motion?.pulse ?? 6) / 2));
			const b = .5 + .5 * Math.sin(TAU$1 * k * (T / L));
			halos.push(`<circle cx="${n$1(x)}" cy="${n$1(y)}" r="${n$1(r + 1.5 + 1.6 * b * F.energy)}" fill="${c}" fill-opacity="${n2$1(.08 + .1 * b * F.energy)}"/>`);
		}
		bodies.push(`<g class="lk-el-node" data-node="${i}">${nodeBody(F, i, x, y, r, c)}</g>`);
	});
	const orbs = [];
	if (o.showOrbits && meta.id !== "unknown") orbits(F, eff, orbs);
	if (stage && spec.orb && meta.hub != null && o.orbAdapter && typeof o.orbAdapter.marks === "function") {
		const [x, y, r] = F.pos[meta.hub];
		try {
			bodies.push(o.orbAdapter.marks(spec.state === "running" ? "thinking" : "idle", still ? 0 : tt, {
				cx: x,
				cy: y,
				size: r * 2.1,
				theme: th,
				reduce: still
			}));
		} catch {}
	}
	if (labels) F.pos.forEach(([x, y, r], i) => {
		const text = spec.nodes[i]?.label;
		if (!text) return;
		const ly = (meta.id === "craid" && (i === 2 || i === 5) ? -1 : 1) > 0 ? y + r + sk.label + 1.4 : y - r - 2.4;
		top.push(label(F, x, Math.min(H$1 - 2, ly), text, sk.muted));
	});
	const marks = stateMarks(F, tt, labels && !o.showStatusBadge);
	if (o.showStatusBadge) top.push(badge(F));
	const dim = spec.state === "stale" ? .55 : spec.state === "blocked" ? .72 : spec.state === "paused" ? .9 : 1;
	const w = fluid ? "" : ` width="${px}" height="${Math.round(px * H$1 / W$1)}"`;
	const title = `${spec.label} (${meta.symbol} ${meta.number}): ${stateLabel(spec.state)}`;
	return `<svg class="lk-el-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W$1} ${H$1}"${w} role="img" aria-label="${esc$1(title)}" data-element="${meta.id}" data-state="${spec.state}" data-family="${meta.family}" data-status="${meta.tier}" data-provider="${spec.provider}" data-effort="${spec.effort}"${reduce ? " data-reduced=\"true\"" : ""}><title>${esc$1(title)}</title><g class="lk-el-back">${back.join("")}</g><g class="lk-el-graph" opacity="${n2$1(dim)}"><g class="lk-el-edges">${edges.join("")}</g><g class="lk-el-orbits">${orbs.join("")}</g><g class="lk-el-fx">${fx.join("")}</g>${halos.join("")}<g class="lk-el-nodes">${bodies.join("")}</g></g><g class="lk-el-top">${top.join("")}</g>${marks}</svg>`;
}
function edgeIndex(g, a, b) {
	if (typeof a !== "number" || typeof b !== "number") return -1;
	return g.edges.findIndex(([x, y]) => x === a && y === b || x === b && y === a);
}
var stateLabel = (s) => AODL_VISUAL$1.runtimeStates[s]?.label ?? "Unspecified";
function choreography(F, evs, fx, bodies) {
	const { T, T0, meta } = F;
	for (const ev of evs) {
		if (ev.type === "packet") {
			const k = phase(ev, T);
			const c = toneOf(F, ev.tone, typeof ev.a === "number" ? ev.a : 0);
			if (k != null) {
				const bend = ev.edge != null ? BENDS[meta.id]?.[ev.edge] ?? 0 : ev.bend ?? 0;
				const r = route(F, ev.a, ev.b, bend);
				if (ev.beam) {
					const e = r.at(eo$1(k));
					const s = r.at(0);
					fx.push(`<line x1="${n$1(s.x)}" y1="${n$1(s.y)}" x2="${n$1(e.x)}" y2="${n$1(e.y)}" stroke="${c}" stroke-width="${n2$1(2.6 * (1 - .4 * k))}" stroke-linecap="round" stroke-opacity="${n2$1(.18)}"/><line x1="${n$1(s.x)}" y1="${n$1(s.y)}" x2="${n$1(e.x)}" y2="${n$1(e.y)}" stroke="${c}" stroke-width="1.1" stroke-linecap="round" stroke-opacity="${n2$1(.95 - .3 * k)}"/>`);
					fx.push(head(F, e.x, e.y, c, 1, false));
				} else if (ev.half) {
					const u = k * .55;
					const p = r.at(u);
					fx.push(`<circle cx="${n$1(p.x)}" cy="${n$1(p.y)}" r="1.1" fill="${c}" fill-opacity="${n2$1(.75 * (1 - k))}"/>`);
				} else {
					if (ev.read) fx.push(`<path d="${r.d}" fill="none" stroke="${c}" stroke-width="0.7" stroke-dasharray="1.2 1.8" stroke-opacity="${n2$1(.6 * Math.sin(Math.PI * k))}"/>`);
					fx.push(packet(F, r, k, ev.d, c, ev.small, ev.tone === "muted" ? .6 : 1));
				}
			}
			if (ev.arrive !== false && typeof ev.b === "number") {
				const rk = phase({ s: mod(ev.s + ev.d, L) }, T, .5 + (F.th.motion?.ease ?? .44));
				if (rk != null) {
					const [x, y, r] = F.pos[ev.b];
					const kind = meta.graph.kinds?.[ev.b];
					fx.push(ripple(F, x, y, r, rk, c, {
						slate: kind === "memory" || ev.slate,
						soft: ev.small
					}));
				}
			}
			continue;
		}
		if (ev.type === "ring") {
			const k = phase(ev, T);
			if (k == null) continue;
			const [x, y, r] = F.pos[ev.node];
			fx.push(ripple(F, x, y, r, k, toneOf(F, ev.tone, ev.node), ev));
			continue;
		}
		if (ev.type === "work") {
			const k = phase(ev, T);
			if (k == null) continue;
			const [x, y, r] = F.pos[ev.node];
			const rr = r + 2.6;
			const len = TAU$1 * rr;
			fx.push(`<circle cx="${n$1(x)}" cy="${n$1(y)}" r="${n$1(rr)}" fill="none" stroke="${toneOf(F, ev.tone, ev.node)}" stroke-width="1" stroke-linecap="round" stroke-dasharray="${n2$1(len * k)} ${n2$1(len)}" transform="rotate(-90 ${n$1(x)} ${n$1(y)})" stroke-opacity="0.9"/>`);
			continue;
		}
		if (ev.type === "spin") {
			const k = phase(ev, T);
			if (k == null) continue;
			const [x, y, r] = F.pos[ev.node];
			const rr = r + 4.2;
			const c = toneOf(F, ev.tone, ev.node);
			const env = Math.min(1, k * 6, (1 - k) * 6);
			const at = (u) => ({
				x: x + rr * Math.cos(-Math.PI / 2 + TAU$1 * ev.revs * u),
				y: y + rr * Math.sin(-Math.PI / 2 + TAU$1 * ev.revs * u)
			});
			fx.push(`<circle cx="${n$1(x)}" cy="${n$1(y)}" r="${n$1(rr)}" fill="none" stroke="${c}" stroke-width="0.5" stroke-opacity="${n2$1(.3 * env)}" stroke-dasharray="1 2.2"/>`);
			fx.push(packet(F, { at }, k, ev.d / ev.revs, c, true, env));
			continue;
		}
		if (ev.type === "alarm") {
			const k = phase(ev, T);
			if (k == null) continue;
			const [x, y, r] = F.pos[ev.node];
			const blink = .5 + .5 * Math.cos(TAU$1 * 3 * k);
			fx.push(`<circle cx="${n$1(x)}" cy="${n$1(y)}" r="${n$1(r + 2.4)}" fill="${T0.warn}" fill-opacity="${n2$1(.12 + .18 * blink)}" stroke="${T0.warn}" stroke-width="0.9" stroke-opacity="${n2$1(.5 + .4 * blink)}"/>`);
			continue;
		}
	}
}
function orbits(F, eff, out) {
	const { spec, meta, T, sk } = F;
	const targets = spec.activeNodes.length ? spec.activeNodes : [meta.hub ?? 0];
	const c = sk.light ? mix$1(eff.accent, sk.fg, .4) : eff.accent;
	for (const i of targets) {
		const [x, y, r] = F.pos[i];
		for (let j = 0; j < eff.orbits; j++) {
			const rx = r + 3.4 + j * 2.4;
			const ry = rx * .42;
			const rot = 18 + j * 47;
			out.push(`<ellipse cx="${n$1(x)}" cy="${n$1(y)}" rx="${n$1(rx)}" ry="${n$1(ry)}" transform="rotate(${rot} ${n$1(x)} ${n$1(y)})" fill="none" stroke="${c}" stroke-width="0.5" stroke-opacity="${n2$1(.28 + .2 * eff.energy)}"/>`);
			const a = T == null ? .6 + j * 1.9 : (j % 2 ? -1 : 1) * TAU$1 * (j + 1) * (T / L) + j * 1.9;
			const ex = rx * Math.cos(a);
			const ey = ry * Math.sin(a);
			const rr = rot * Math.PI / 180;
			out.push(`<circle cx="${n$1(x + ex * Math.cos(rr) - ey * Math.sin(rr))}" cy="${n$1(y + ex * Math.sin(rr) + ey * Math.cos(rr))}" r="${n$1(.8 + .7 * eff.energy)}" fill="${c}"/>`);
		}
	}
}
function envelopes(F, evs, back, top, labels) {
	const { meta, T, T0, sk, spec } = F;
	const g = meta.graph;
	const id = meta.id;
	if (id === "unknown") {
		const r = 24;
		const hex = [
			0,
			1,
			2,
			3,
			4,
			5
		].map((i) => `${i ? "L" : "M"}${n$1(CX + r * Math.cos(Math.PI / 3 * i + Math.PI / 6))} ${n$1(CY + r * Math.sin(Math.PI / 3 * i + Math.PI / 6))}`).join("") + "Z";
		back.push(`<path d="${hex}" fill="${T0.muted}" fill-opacity="0.05" stroke="${T0.muted}" stroke-width="0.9" stroke-dasharray="2.4 2.4"/>`);
		top.push(label(F, CX, CY + 5, "?", T0.muted, 15, "middle", 600));
		if (labels) top.push(label(F, CX, CY + r + 10, "topology not declared", T0.muted));
		return;
	}
	if (id === "council") {
		const [hx0, hy0] = g.nodes[0];
		const rr = Math.hypot(g.nodes[1][0] - hx0, g.nodes[1][1] - hy0);
		const lock = evs.find((e) => e.type === "lock");
		let k = 0;
		if (T != null && lock) {
			const inLock = T >= lock.s && T < lock.end;
			k = inLock ? Math.min(1, (T - lock.s) / .5, (lock.end - T) / .6 + 0) : 0;
			if (inLock) {
				const pk = clamp01$1((T - lock.s) / 1.2);
				back.push(`<circle cx="${n$1(hx0)}" cy="${n$1(hy0)}" r="${n$1(rr + 3 + 7 * eo$1(pk))}" fill="none" stroke="${T0.ok}" stroke-width="${n2$1(1.6 * (1 - pk))}" stroke-opacity="${n2$1(.8 * (1 - pk))}"/>`);
			}
		}
		back.push(`<circle cx="${n$1(hx0)}" cy="${n$1(hy0)}" r="${n$1(rr)}" fill="none" stroke="${k > 0 ? T0.ok : T0.acc}" stroke-width="${n2$1(.8 + .6 * k)}" stroke-opacity="${n2$1(.32 + .5 * k)}"${k > .5 ? "" : " stroke-dasharray=\"2.2 2.6\""}/>`);
		if (labels) top.push(label(F, hx0 + rr + 2, hy0 - rr + 4, k > 0 ? "quorum locked" : "fan-in: quorum", k > 0 ? T0.ok : T0.muted, F.sk.label, "start"));
		return;
	}
	if (id === "supervisor") {
		const [hx0, hy0] = g.nodes[0];
		const rr = Math.max(...g.nodes.slice(1).map(([x, y]) => Math.hypot(x - hx0, y - hy0))) + 6;
		back.push(`<circle cx="${n$1(hx0)}" cy="${n$1(hy0)}" r="${n$1(rr)}" fill="none" stroke="${T0.info}" stroke-width="0.6" stroke-opacity="0.35" stroke-dasharray="1.2 2.4"/>`);
		if (T != null) {
			const a = -Math.PI / 2 + TAU$1 * (T / L);
			for (let i = 6; i >= 0; i--) {
				const ai = a - i * .07;
				back.push(`<line x1="${n$1(hx0)}" y1="${n$1(hy0)}" x2="${n$1(hx0 + rr * Math.cos(ai))}" y2="${n$1(hy0 + rr * Math.sin(ai))}" stroke="${T0.info}" stroke-width="${i ? 1.6 : .8}" stroke-opacity="${n2$1(i ? .06 * (1 - i / 7) : .6)}" stroke-linecap="round"/>`);
			}
		}
		if (labels) top.push(label(F, hx0, hy0 + rr + 6 > H$1 - 2 ? H$1 - 2 : hy0 + rr + 6, "observe · intervene on exception", T0.muted));
		return;
	}
	if (id === "blackboard") {
		const slate = evs.find((e) => e.type === "slate");
		const [x, y, r] = g.nodes[6];
		const lines = T == null ? 2 : slate.writes.filter((w) => T >= w).length;
		const fade = T == null ? 1 : T >= slate.wipe ? 1 - clamp01$1((T - slate.wipe) / .4) : 1;
		for (let i = 0; i < 3; i++) {
			const on = i < lines;
			const ly = y - r * .5 + i * r * .5;
			const lw = r * (1.4 + .6 * hash(i + 3));
			top.push(`<line x1="${n$1(x - r * .95)}" y1="${n$1(ly)}" x2="${n$1(x - r * .95 + lw)}" y2="${n$1(ly)}" stroke="${on ? T0.fg : T0.muted}" stroke-width="0.8" stroke-linecap="round" stroke-opacity="${n2$1(on ? .85 * fade : .25)}"/>`);
		}
		return;
	}
	if (id === "marketplace") {
		const [x, y, r] = g.nodes[6];
		const ex = Math.max(...g.nodes.slice(0, 6).map(([a]) => Math.abs(a - x))) + 9;
		const ey = Math.max(...g.nodes.slice(0, 6).map(([, b]) => Math.abs(b - y))) + 8;
		back.push(`<ellipse cx="${n$1(x)}" cy="${n$1(y)}" rx="${n$1(ex)}" ry="${n$1(ey)}" fill="none" stroke="${T0.acc}" stroke-width="0.6" stroke-opacity="0.3" stroke-dasharray="3 3"/>`);
		if (T != null) for (const ev of evs) {
			if (ev.type === "wave") {
				const k = phase(ev, T);
				if (k != null) back.push(`<ellipse cx="${n$1(x)}" cy="${n$1(y)}" rx="${n$1(r + (ex - r) * eo$1(k))}" ry="${n$1(r + (ey - r) * eo$1(k))}" fill="none" stroke="${T0.acc}" stroke-width="${n2$1(1.4 * (1 - k) + .3)}" stroke-opacity="${n2$1(.75 * (1 - k))}"/>`);
			}
			if (ev.type === "settle") {
				const k = phase(ev, T);
				if (k != null) top.push(glyphShape("diamond", x, y, r + 2 + 5 * eo$1(k), `fill="none" stroke="${T0.muted}" stroke-width="0.9" stroke-dasharray="1.6 1.8" stroke-opacity="${n2$1(.9 * (1 - k))}"`));
			}
		}
		if (labels) {
			const ph = evs.find((e) => e.type === "phases");
			const names = meta.hotl.auction?.phases ?? [];
			let i = 0;
			if (T != null) {
				for (let j = 0; j < ph.at.length; j++) if (T >= ph.at[j]) i = j;
			}
			const word = T == null ? "auction" : names[i] ?? "";
			top.push(label(F, 5, 8.6, T == null ? "auction phases" : `phase: ${word}${word === "settle" ? " (payment unsupported)" : ""}`, word === "settle" ? T0.muted : T0.acc, F.sk.label, "start", 600));
		}
		return;
	}
	if (id === "cluster") {
		for (const [gi, grp] of [
			[0, [
				0,
				1,
				2
			]],
			[1, [
				3,
				4,
				5
			]],
			[2, [
				6,
				7,
				8
			]]
		]) {
			const pts = grp.map((i) => g.nodes[i]);
			const cx = pts.reduce((s, p) => s + p[0], 0) / 3;
			const cy = pts.reduce((s, p) => s + p[1], 0) / 3;
			const pad = Math.max(...pts.map((p) => p[2])) + 4.2;
			const c = F.cols[grp[0]];
			const tri = `M${pts.map((p) => `${n$1(p[0])} ${n$1(p[1])}`).join("L")}Z`;
			back.push(`<path d="${tri}" fill="${c}" fill-opacity="0.1" stroke="${c}" stroke-opacity="0.1" stroke-width="${n2$1(pad * 2)}" stroke-linejoin="round"/>`);
			if (labels) top.push(gi === 2 ? label(F, cx + 31, cy + 1.5, "group C", sk.muted) : label(F, cx, Math.min(...pts.map((p) => p[1])) - pad - 1.2, `group ${"ABC"[gi]}`, sk.muted));
		}
		return;
	}
	if (id === "craid") {
		const ph = evs.find((e) => e.type === "phases");
		let cur = -1;
		if (T != null) {
			for (let j = 0; j < ph.at.length; j++) if (T >= ph.at[j]) cur = j;
		}
		g.phases.forEach((p, j) => {
			const [x] = g.nodes[p.node];
			const on2 = cur === j;
			top.push(label(F, x, 11, p.key, on2 ? T0.acc : T0.muted, on2 ? 7.4 : 6.4, "middle", 700));
			if (labels) top.push(label(F, x, 17.5, p.label, on2 ? T0.acc : T0.muted, 4));
		});
		const on = cur === 4;
		if (labels) top.push(label(F, 90, 101, "C · observation (never dependency)", on ? T0.info : T0.muted, 4.2));
		else top.push(label(F, 90, 99, "C", on ? T0.info : T0.muted, 5.6, "middle", 700));
		return;
	}
	if (id === "swarm" || id === "hybrid") {
		back.push(`<rect x="5" y="5" width="${W$1 - 10}" height="${H$1 - 10}" rx="9" fill="none" stroke="${T0.warn}" stroke-width="0.7" stroke-opacity="0.45" stroke-dasharray="3 3"/>`);
		if (labels) top.push(label(F, W$1 - 9, H$1 - 8, id === "swarm" ? "not inferred · needs bounded spawn" : "not inferred · needs explicit kinds", T0.warn, 4.2, "end"));
		return;
	}
	if (id === "solo" && labels) top.push(label(F, 20, 64, "task", T0.muted), label(F, 140, 64, "result", T0.muted));
	if (id === "solo") {
		back.push(`<circle cx="20" cy="54" r="1.6" fill="none" stroke="${T0.muted}" stroke-width="0.6" stroke-opacity="0.6"/><circle cx="140" cy="54" r="1.6" fill="none" stroke="${T0.muted}" stroke-width="0.6" stroke-opacity="0.6"/>`);
		back.push(`<path d="M24 54H${n$1(80 - g.nodes[0][2] - 2)}M${n$1(80 + g.nodes[0][2] + 2)} 54H136" stroke="${sk.edge}" stroke-width="${n2$1(sk.edgeW)}" stroke-opacity="0.45" stroke-dasharray="1.4 2.4"/>`);
	}
	if (id === "pipeline" && labels) top.push(label(F, CX, 92, "retry loops back on a failed check", T0.muted));
	if (id === "hierarchy" && labels) top.push(label(F, CX, 104, "delegate down · roll up", T0.muted));
}
function stateMarks(F, t, words) {
	const { state, T0, sk } = F;
	const x = W$1 - 10;
	const y = 9;
	if (state === "paused") return `<g class="lk-el-mark" data-mark="pause"><rect x="${n$1(x - 2.6)}" y="${n$1(6)}" width="1.7" height="6" rx="0.5" fill="${T0.muted}"/><rect x="${n$1(x + .9)}" y="${n$1(6)}" width="1.7" height="6" rx="0.5" fill="${T0.muted}"/></g>`;
	if (state === "stale") return `<g class="lk-el-mark" data-mark="expired"><circle cx="${x}" cy="${y}" r="3.4" fill="none" stroke="${T0.muted}" stroke-width="0.8" stroke-dasharray="1.2 1.2"/><path d="M${x} ${n$1(7.2)}V${y}H${n$1(x + 1.6)}" fill="none" stroke="${T0.muted}" stroke-width="0.7"/></g>`;
	if (state === "claimed") return `<g class="lk-el-mark" data-mark="hollow"><circle cx="${x}" cy="${y}" r="3" fill="none" stroke="${T0.warn}" stroke-width="1"/></g>`;
	if (state === "blocked") {
		const p = F.reduce ? .5 : .5 - .5 * Math.cos(TAU$1 * t / (L / 2));
		return `<g class="lk-el-mark" data-mark="contain"><rect x="3" y="3" width="${W$1 - 6}" height="${H$1 - 6}" rx="10" fill="${T0.bad}" fill-opacity="${n2$1(.03 + .04 * p)}" stroke="${T0.bad}" stroke-width="${n2$1(.8 + .8 * p)}" stroke-opacity="${n2$1(.35 + .45 * p)}"/><path d="M${n$1(x)} ${n$1(5.6)}L${n$1(x + 3.4)} ${n$1(11.6)}H${n$1(x - 3.4)}Z" fill="${T0.bad}"/><path d="M${n$1(x)} ${n$1(8)}V${n$1(9.9)}" stroke="${sk.bg}" stroke-width="0.8"/>` + (words ? label(F, x - 6, 11, "blocked", T0.bad, 4.6, "end", 600) : "") + "</g>";
	}
	if (state === "unknown") return `<g class="lk-el-mark" data-mark="unknown"><circle cx="${x}" cy="${y}" r="3" fill="none" stroke="${T0.muted}" stroke-width="0.7" stroke-dasharray="1 1.2"/></g>`;
	return "";
}
function badge(F) {
	const { state, T0 } = F;
	const c = T0[STATE_TONE[state] ?? "muted"];
	return `<g class="lk-el-badge"><circle cx="8" cy="${H$1 - 7.4}" r="1.8" fill="${c}"/>${label(F, 12, H$1 - 5.6, stateLabel(state).toLowerCase(), c, 4.8, "start", 600)}</g>`;
}
var TIER_WORD = {
	expressible: "expressible",
	"named-hybrid": "named hybrid",
	"not-inferred": "not inferred",
	unspecified: "unspecified"
};
var NEEDS = {
	"policies.dynamic.allowed": "dynamic spawn",
	"finite maxChildren": "bounded spawn",
	"finite maxDepth": "bounded spawn",
	"reserved budget": "reserved budget",
	"explicit policies.kinds listing every active pattern": "explicit kinds"
};
function tierTone(th, sk, tier) {
	if (tier === "expressible") return hx(th.ok, sk.fg);
	if (tier === "named-hybrid") return hx(th.lock, sk.fg);
	if (tier === "not-inferred") return hx(th.warn, sk.fg);
	return sk.muted;
}
function elementPills(meta) {
	const out = [];
	if (meta.notInferred) {
		for (const need of [...new Set(meta.hotl.requires.map((r) => NEEDS[r] ?? r))]) out.push({
			kind: "needs",
			text: `needs ${need}`
		});
		return out;
	}
	if (meta.id === "unknown") return [{
		kind: "needs",
		text: "no class invented"
	}];
	for (const k of meta.hotl.kinds) out.push({
		kind: "kind",
		text: k
	});
	if (meta.hotl.fanIn) out.push({
		kind: "fanin",
		text: `fan-in ${meta.hotl.fanIn}`
	});
	if (meta.payment === "unsupported") out.push({
		kind: "needs",
		text: "payment unsupported"
	});
	return out;
}
function renderElementCard(specOrId, t = 0, o = {}) {
	const spec = normalizeElement(specOrId);
	const meta = spec.meta;
	const th = theme$1(o.theme);
	const sk = skin(th);
	const T0 = tones(th, sk, meta);
	const tier = meta.tier;
	const stTone = T0[STATE_TONE[spec.state] ?? "muted"];
	const root = o.root !== false;
	const attrs = [
		`class="${`${root ? "lk-root " : ""}lk-el-card`}"`,
		root ? `data-lk-theme="${esc$1(th.name)}"` : "",
		`data-element="${meta.id}"`,
		`data-family="${meta.family}"`,
		`data-status="${tier}"`,
		`data-state="${spec.state}"`,
		o.selected ? "data-selected=\"true\"" : "",
		o.interactive ? `role="button" tabindex="0" aria-pressed="${o.selected ? "true" : "false"}"` : "",
		`style="--lk-el-accent:${T0.acc};--lk-el-status:${tierTone(th, sk, tier)};--lk-el-state:${stTone}"`
	].filter(Boolean).join(" ");
	const svg = renderElement(spec, t, {
		...o,
		size: o.stageSize ?? null,
		showStatusBadge: false,
		labels: Boolean(o.labels)
	});
	const pills = elementPills(meta).map((p) => `<span class="lk-el-pill" data-kind="${p.kind}">${esc$1(p.text)}</span>`).join("");
	return `<article ${attrs}><header class="lk-el-head"><span class="lk-el-z">${meta.number}</span><span class="lk-el-sym">${esc$1(meta.symbol)}</span><span class="lk-el-status" data-status="${tier}"><i></i>${TIER_WORD[tier] ?? tier}</span></header><div class="lk-el-stage">${svg}</div><footer class="lk-el-foot"><h3 class="lk-el-name">${esc$1(spec.label)}</h3><p class="lk-el-desc">${esc$1(meta.description)}</p><div class="lk-el-pills">${pills}</div><span class="lk-el-state" data-state="${spec.state}"><i></i>${esc$1(stateLabel(spec.state))}</span></footer></article>`;
}
function renderElementsTable(listOrOpts, t = 0, opts = {}) {
	const list = Array.isArray(listOrOpts) ? listOrOpts : null;
	const o = list ? opts : {
		...listOrOpts ?? {},
		...opts
	};
	const th = theme$1(o.theme);
	const defaults = {};
	for (const k of [
		"state",
		"provider",
		"effort"
	]) if (o[k] != null) defaults[k] = o[k];
	const specs = (list ?? ELEMENT_FAMILIES$1.flatMap((f) => f.ids)).map((x) => ({
		...defaults,
		...typeof x === "string" ? { id: x } : x
	}));
	if (!list && o.includeUnknown) specs.push({
		...defaults,
		id: "unknown"
	});
	const byFam = /* @__PURE__ */ new Map();
	for (const s of specs) {
		const fam = elementMeta(s.id).family;
		if (!byFam.has(fam)) byFam.set(fam, []);
		byFam.get(fam).push(s);
	}
	const fams = [...ELEMENT_FAMILIES$1, {
		id: "unknown",
		label: "Fail closed",
		blurb: "Undeclared topology: the decoder stays dashed."
	}];
	const cardOpts = {
		...o,
		theme: th,
		root: false
	};
	const blocks = fams.filter((f) => byFam.has(f.id)).map((f) => `<section class="lk-el-family" data-family="${f.id}"><header class="lk-el-fam-head"><h2>${esc$1(f.label)}</h2><p>${esc$1(f.blurb)}</p></header><div class="lk-el-grid">${byFam.get(f.id).map((s) => renderElementCard(s, t, {
		...cardOpts,
		selected: o.selected != null && elementMeta(s.id).id === o.selected
	})).join("")}</div></section>`);
	return `<div class="lk-root lk-el-table" data-lk-theme="${esc$1(th.name)}">${blocks.join("")}</div>`;
}
var reducedMotion$1 = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
function createLoop$1(draw, { fps = 30, reduce = "auto", now = () => performance.now() / 1e3 } = {}) {
	const t0 = now();
	let raf = 0;
	let lastDraw = -1;
	let seekT = null;
	let pauseAt = null;
	let pausedFor = 0;
	const isReduced = () => reduce === "auto" ? reducedMotion$1() : Boolean(reduce);
	const clock = () => seekT ?? now() - t0;
	const orbitClock = () => pauseAt != null ? pauseAt : clock() - pausedFor;
	const frame = () => draw(clock(), orbitClock(), isReduced());
	const tick = () => {
		raf = 0;
		if (typeof document !== "undefined" && document.hidden) return;
		const t = clock();
		if (t - lastDraw >= 1 / fps - .002) {
			lastDraw = t;
			frame();
		}
		if (!isReduced() && seekT == null) raf = requestAnimationFrame(tick);
	};
	const start = () => {
		if (!raf) raf = requestAnimationFrame(tick);
	};
	const stop = () => {
		if (raf) cancelAnimationFrame(raf);
		raf = 0;
	};
	const onVis = () => {
		if (!document.hidden) start();
	};
	if (typeof document !== "undefined") document.addEventListener("visibilitychange", onVis);
	const cleanups = [];
	return {
		start,
		stop,
		frame,
		clock,
		/** Freeze at t (frame-exact capture); seek(null) resumes the live clock. */
		seek(t) {
			seekT = t;
			pauseAt = null;
			pausedFor = 0;
			if (t == null) start();
			else {
				stop();
				frame();
			}
		},
		/** Pause the planets while the pointer is over `el` (the voice orb keeps moving). */
		hover(el) {
			const enter = () => {
				if (pauseAt == null) pauseAt = orbitClock();
			};
			const leave = () => {
				if (pauseAt != null) {
					pausedFor = clock() - pauseAt;
					pauseAt = null;
				}
			};
			el.addEventListener("pointerenter", enter);
			el.addEventListener("pointerleave", leave);
			cleanups.push(() => {
				el.removeEventListener("pointerenter", enter);
				el.removeEventListener("pointerleave", leave);
			});
		},
		paused: () => pauseAt != null,
		kick() {
			isReduced() || seekT != null ? frame() : start();
		},
		destroy() {
			stop();
			if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onVis);
			cleanups.forEach((f) => f());
		}
	};
}
var setHtml$1 = (el, html, cache, k) => {
	if (cache[k] === html) return;
	cache[k] = html;
	el.innerHTML = html;
};
function mountElementWith(render, el, opts) {
	let th = theme$1(opts.theme);
	let spec = opts.spec ?? opts.element ?? opts.id ?? "unknown";
	let state = opts.state ?? null;
	const cache = {};
	const asObj = (s) => typeof s === "string" ? { id: s } : s && typeof s === "object" ? s : { id: "unknown" };
	const current = () => state ? {
		...asObj(spec),
		state
	} : spec;
	el.classList.add("lk-root");
	el.dataset.lkTheme = th.name;
	let loop;
	loop = createLoop$1((t, orbitT, reduce) => {
		setHtml$1(el, render(current(), orbitT, {
			...opts,
			theme: th,
			reduce,
			root: false,
			size: opts.size ?? null
		}), cache, "el");
	}, opts);
	if (opts.hover !== false && typeof el.addEventListener === "function") loop.hover(el);
	loop.start();
	return {
		/** Replace the element spec (an id or `{ id, state, provider, effort, nodes, ... }`). */
		update(next) {
			if (next != null) {
				spec = next;
				if (typeof next === "object" && next.state) state = next.state;
			}
			loop.kick();
		},
		/** Set the observed runtime state: running / claimed / paused / stale / blocked. */
		setState(s) {
			state = s ?? null;
			loop.kick();
		},
		setTheme(name) {
			th = theme$1(name);
			el.dataset.lkTheme = th.name;
			loop.kick();
		},
		seek: (t) => loop.seek(t),
		get spec() {
			return current();
		},
		destroy() {
			loop.destroy();
			el.innerHTML = "";
		}
	};
}
function mountElement(el, opts = {}) {
	return mountElementWith(renderElement, el, opts);
}
// src/desk/vendor/orbitals/orbitals.js
/*! orbitals 0.3.0 | MIT | Kevin Rajan. Bundles thinking-orbs/engine (MIT, Jakub Antalik), ice-orb (MIT, Kevin Rajan) and the vector build of the jarvis orb (MIT, thestack-ai). */
function lerp(a, b, f) {
	return a + (b - a) * f;
}
function frac(x) {
	return x - Math.floor(x);
}
function vnoise(x, y) {
	const xi = Math.floor(x);
	const yi = Math.floor(y);
	let fx = x - xi;
	let fy = y - yi;
	fx = fx * fx * (3 - 2 * fx);
	fy = fy * fy * (3 - 2 * fy);
	const a = hashD(xi, yi);
	const b = hashD(xi + 1, yi);
	const c = hashD(xi, yi + 1);
	const d = hashD(xi + 1, yi + 1);
	return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
function hashD(a, b) {
	const h = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
	return h - Math.floor(h);
}
function fibDir(i, n3) {
	const golden = Math.PI * (3 - Math.sqrt(5));
	const y = 1 - 2 * (i + .5) / n3;
	const rad = Math.sqrt(1 - y * y);
	const a = i * golden;
	return [
		rad * Math.cos(a),
		y,
		rad * Math.sin(a)
	];
}
function angleDelta(a, b) {
	return Math.atan2(Math.sin(a - b), Math.cos(a - b));
}
function makeProj(yaw, tilt, cx, cy, scale) {
	const st = Math.sin(tilt);
	const ct = Math.cos(tilt);
	const sy = Math.sin(yaw);
	const cyw = Math.cos(yaw);
	return (x, y, z) => {
		const x1 = x * cyw + z * sy;
		const z1 = -x * sy + z * cyw;
		const y1 = y * ct - z1 * st;
		const z2 = y * st + z1 * ct;
		return [
			cx + x1 * scale,
			cy - y1 * scale,
			z2
		];
	};
}
function inkColor(w, alpha, dark, tint) {
	if (!tint) {
		const g = Math.round((dark ? 1 - w : w) * 255);
		return `rgba(${g},${g},${g},${alpha})`;
	}
	const ramp = (c) => Math.round(dark ? c * (1 - w) : c + (255 - c) * w);
	return `rgba(${ramp(tint.r)},${ramp(tint.g)},${ramp(tint.b)},${alpha})`;
}
function paint(ctx, dots2, dark, rMin = .3, tint) {
	for (const d of dots2) {
		const alpha = d.a ?? 1;
		ctx.fillStyle = inkColor(Math.min(1, Math.max(0, d.white)), alpha, dark, tint);
		ctx.beginPath();
		ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
		ctx.fill();
	}
}
function paintLines(ctx, lines, dark, tint) {
	for (const l of lines) {
		const alpha = l.a ?? 1;
		ctx.strokeStyle = inkColor(Math.min(1, Math.max(0, l.white)), alpha, dark, tint);
		ctx.lineWidth = l.w;
		ctx.beginPath();
		ctx.moveTo(l.x1, l.y1);
		ctx.lineTo(l.x2, l.y2);
		ctx.stroke();
	}
}
function finalizeFrame(dots2, lines, rMin = .3) {
	const visible = [];
	for (const d of dots2) {
		if ((d.a ?? 1) < .02) continue;
		d.r = Math.max(rMin, d.r);
		visible.push(d);
	}
	visible.sort((a, b) => a.z - b.z);
	return {
		dots: visible,
		lines: lines.filter((l) => (l.a ?? 1) >= .02)
	};
}
function paintFrame(ctx, frame, dark, tint) {
	if (frame.lines.length) paintLines(ctx, frame.lines, dark, tint);
	paint(ctx, frame.dots, dark, .3, tint);
}
function radiusScale(size, pow) {
	return (size / 300) ** pow;
}
var COUNT_PAIRS = [
	["latRings", "lonDensity"],
	["rings", "lonDensity"],
	["lanes", "segs"]
];
var COUNT_KEYS = [
	"orbitN",
	"ghostN",
	"nodeN",
	"strandN",
	"signals"
];
var ICON_DENSITY_KEYS = ["iconD"];
var RADIUS_KEYS = [
	"rBase",
	"rDepth",
	"rActive",
	"rDot",
	"ghostR",
	"partR",
	"partRDepth",
	"nodeR",
	"nodeRDepth"
];
function scaleCounts(opts, scale) {
	const out = { ...opts };
	const done = /* @__PURE__ */ new Set();
	const rt = Math.sqrt(scale);
	for (const [a, b] of COUNT_PAIRS) {
		const va = out[a];
		const vb = out[b];
		if (va != null && vb != null && !done.has(a) && !done.has(b)) {
			out[a] = Math.max(2, Math.round(va * rt));
			out[b] = Math.max(2, Math.round(vb * rt));
			done.add(a);
			done.add(b);
		}
	}
	for (const k of COUNT_KEYS) {
		const v = out[k];
		if (v != null && v !== 0 && !done.has(k)) out[k] = Math.max(1, Math.round(v * scale));
	}
	for (const k of ICON_DENSITY_KEYS) {
		const v = out[k];
		if (v != null) out[k] = Math.max(.02, v * scale);
	}
	return out;
}
function scaleRadii(opts, scale) {
	const out = { ...opts };
	for (const k of RADIUS_KEYS) {
		const v = out[k];
		if (v != null) out[k] = v * scale;
	}
	out.rSizeMul = (out.rSizeMul ?? 1) * scale;
	return out;
}
var BASE_PROFILES = {
	globe: {
		latRings: 17,
		lonDensity: 44,
		rBase: .6,
		rDepth: 1.7,
		rBoost: 1,
		inkFar: .62,
		inkSpan: .54,
		rsPow: .6,
		rMin: .3
	},
	orbits: {
		orbitN: 12,
		ghostN: 40,
		ghostR: .9,
		ghostA: .5,
		particles: 3,
		partR: 1.2,
		partRDepth: 1.6,
		rsPow: .6,
		rMin: .3
	},
	rubik: {
		latRings: 15,
		lonDensity: 40,
		moveCount: 14,
		rBase: .6,
		rDepth: 1.7,
		rActive: .3,
		inkFar: .62,
		inkSpan: .54,
		rsPow: .6,
		rMin: .3
	},
	wave: {
		rings: 15,
		lonDensity: 40,
		rBase: .6,
		rDepth: 1.7,
		rsPow: .6,
		rMin: .3
	},
	web: {
		nodeN: 30,
		thr: .72,
		signals: 5,
		nodeR: 1.4,
		nodeRDepth: 1.8,
		lineW: .8,
		rsPow: .6,
		rMin: .3
	},
	braid: {
		strandN: 52,
		turns: 3,
		ghostN: 150,
		rBase: 1.2,
		rDepth: 1.8,
		rsPow: .6,
		rMin: .3
	},
	ribbon: {
		lanes: 5,
		segs: 88,
		ghostN: 150,
		rBase: 1.1,
		rDepth: 1.7,
		rsPow: .6,
		rMin: .3
	},
	ring: {
		lanes: 5,
		segs: 88,
		ghostN: 0,
		faceOn: 1,
		rBase: 1.1,
		rDepth: 1.7,
		rsPow: .6,
		rMin: .3
	},
	morph: {
		rDot: .021,
		iconD: 1,
		rMin: .25
	}
};
var frameBraid = (size, t, o) => {
	const cx = size / 2;
	const cy = size / 2;
	const R2 = size / 2 * .76;
	const pt2 = makeProj(t * .4, .3, cx, cy, 1);
	const rs = radiusScale(size, o.rsPow ?? .6);
	const dots2 = [];
	const ghostN = o.ghostN ?? 150;
	for (let i = 0; i < ghostN; i++) {
		const d = fibDir(i, ghostN);
		const [px, py, z] = pt2(d[0] * R2, d[1] * R2, d[2] * R2);
		const depth = (z / R2 + 1) / 2;
		dots2.push({
			x: px,
			y: py,
			z,
			r: .8 * rs,
			white: .78,
			a: .1 + .22 * depth
		});
	}
	const strandN = o.strandN ?? 52;
	const turns = o.turns ?? 3;
	for (let s = 0; s < 3; s++) {
		const phase2 = s / 3 * 2 * Math.PI;
		for (let i = 0; i < strandN; i++) {
			const u = (frac(i / strandN + t * .045) * 2 - 1) * .96;
			const surf = Math.sqrt(Math.max(0, 1 - u * u));
			const endFade = Math.min(1, (1 - Math.abs(u)) / .1);
			const a = u * Math.PI * turns + phase2;
			const weave = 1 + .075 * Math.sin(u * Math.PI * turns * 2 + phase2 * 2 + t * .8);
			const rr = surf * R2 * weave;
			const [px, py, zr] = pt2(Math.cos(a) * rr, u * R2 * weave, Math.sin(a) * rr);
			const depth = (zr / R2 + 1) / 2;
			dots2.push({
				x: px,
				y: py,
				z: zr,
				r: ((o.rBase ?? 1.2) + (o.rDepth ?? 1.8) * depth) * rs,
				white: .55 - .45 * depth,
				a: endFade * (.45 + .55 * depth)
			});
		}
	}
	return finalizeFrame(dots2, [], o.rMin);
};
function solveCycle(time, count, slotDur, rest) {
	const tc = time % (2 * count * slotDur + rest);
	const amount = new Array(count).fill(0);
	let active = -1;
	if (tc < 2 * count * slotDur) {
		const slot = Math.floor(tc / slotDur);
		const p = (tc - slot * slotDur) / slotDur;
		const ep = 1 - (1 - Math.min(1, p / .7)) ** 3;
		if (slot < count) {
			for (let i = 0; i < slot; i++) amount[i] = 1;
			amount[slot] = ep;
			active = slot;
		} else {
			const u = 2 * count - 1 - slot;
			for (let i = 0; i < u; i++) amount[i] = 1;
			amount[u] = 1 - ep;
			active = u;
		}
	}
	return {
		amount,
		active
	};
}
function applyMoves(pt3, moves, sc) {
	let [x, y, z] = pt3;
	let inActive = false;
	for (let i = 0; i < moves.length; i++) {
		if (sc.amount[i] <= 0) continue;
		const mv = moves[i];
		const coord = mv.axis === 0 ? x : mv.axis === 1 ? y : z;
		if (coord < mv.lo || coord >= mv.hi) continue;
		if (i === sc.active) inActive = true;
		const a = mv.ang * sc.amount[i];
		const ca = Math.cos(a);
		const sa = Math.sin(a);
		if (mv.axis === 0) {
			const y2 = y * ca - z * sa;
			z = y * sa + z * ca;
			y = y2;
		} else if (mv.axis === 1) {
			const x2 = x * ca + z * sa;
			z = -x * sa + z * ca;
			x = x2;
		} else {
			const x2 = x * ca - y * sa;
			y = x * sa + y * ca;
			x = x2;
		}
	}
	return [
		x,
		y,
		z,
		inActive
	];
}
function makeMoves(count) {
	const moves = [];
	for (let i = 0; i < count; i++) {
		const axis = Math.min(2, Math.floor(hashD(i, 2.3) * 3));
		const lo = -1 + .5 * Math.min(3, Math.floor(hashD(i, 5.9) * 4));
		const dir = hashD(i, 7.7) < .5 ? 1 : -1;
		moves.push({
			axis,
			lo,
			hi: lo + .5,
			ang: dir * Math.PI / 2
		});
	}
	return moves;
}
var frameGlobe = (size, t, o) => {
	const spin = .5;
	const cx = size / 2;
	const cy = size / 2;
	const radius = size / 2 * .82;
	const tilt = .4 + .06 * Math.sin(t * .35);
	const pt2 = makeProj(t * spin, tilt, cx, cy, radius);
	const scan = t * (spin + 1.2 * (o.scanMul ?? 1));
	const rs = radiusScale(size, o.rsPow ?? .6);
	const dimBase = o.dimBase ?? 1;
	const dots2 = [];
	const latRings = o.latRings ?? 17;
	const lonDensity = o.lonDensity ?? 44;
	for (let li = 0; li <= latRings; li++) {
		const lat = -Math.PI / 2 + li / latRings * Math.PI;
		const cosLat = Math.cos(lat);
		const sinLat = Math.sin(lat);
		const lonCount = Math.max(1, Math.round(Math.abs(cosLat) * lonDensity));
		for (let lj = 0; lj < lonCount; lj++) {
			const lon = lj / lonCount * 2 * Math.PI;
			const [px, py, z] = pt2(cosLat * Math.cos(lon), sinLat, cosLat * Math.sin(lon));
			const depth = (z + 1) / 2;
			const d = angleDelta(lon + t * spin, scan);
			const boost = Math.exp(-(d * d) / .18) * Math.max(0, z);
			dots2.push({
				x: px,
				y: py,
				z,
				r: ((o.rBase ?? .6) + (o.rDepth ?? 1.7) * depth + (o.rBoost ?? 1) * boost) * rs,
				white: (o.inkFar ?? .62) - (o.inkSpan ?? .54) * depth,
				a: dimBase + (1 - dimBase) * Math.min(1, boost)
			});
		}
	}
	return finalizeFrame(dots2, [], o.rMin);
};
var frameRubik = (size, t, o) => {
	const cx = size / 2;
	const cy = size / 2;
	const R2 = size / 2 * .82;
	const pt2 = makeProj(t * .55, .35 + .1 * Math.sin(t * .9), cx, cy, R2);
	const rs = radiusScale(size, o.rsPow ?? .6);
	const moveCount = o.moveCount ?? 14;
	const moves = makeMoves(moveCount);
	const sc = solveCycle(t, moveCount, .42, 1.2);
	const dots2 = [];
	const latRings = o.latRings ?? 15;
	const lonDensity = o.lonDensity ?? 40;
	for (let li = 0; li <= latRings; li++) {
		const lat = -Math.PI / 2 + li / latRings * Math.PI;
		const cosLat = Math.cos(lat);
		const sinLat = Math.sin(lat);
		const lonCount = Math.max(1, Math.round(Math.abs(cosLat) * lonDensity));
		for (let lj = 0; lj < lonCount; lj++) {
			const lon = lj / lonCount * 2 * Math.PI;
			const [x, y, z, inActive] = applyMoves([
				cosLat * Math.cos(lon),
				sinLat,
				cosLat * Math.sin(lon)
			], moves, sc);
			const [px, py, zr] = pt2(x, y, z);
			const depth = (zr + 1) / 2;
			dots2.push({
				x: px,
				y: py,
				z: zr,
				r: ((o.rBase ?? .6) + (o.rDepth ?? 1.7) * depth + (inActive ? o.rActive ?? .3 : 0)) * rs,
				white: (o.inkFar ?? .62) - (o.inkSpan ?? .54) * depth - (inActive ? .14 : 0)
			});
		}
	}
	return finalizeFrame(dots2, [], o.rMin);
};
var frameWave = (size, t, o) => {
	const cx = size / 2;
	const cy = size / 2;
	const R2 = size / 2 * .874;
	const pt2 = makeProj(t * .18, .38, cx, cy, 1);
	const rs = radiusScale(size, o.rsPow ?? .6);
	const dots2 = [];
	const rings = o.rings ?? 15;
	const lonDensity = o.lonDensity ?? 40;
	for (let ri = 0; ri <= rings; ri++) {
		const lat = -Math.PI / 2 + ri / rings * Math.PI;
		const cosLat = Math.cos(lat);
		const sinLat = Math.sin(lat);
		const w = .62 * Math.sin(t * 2.1 - ri * .52) + .38 * Math.sin(t * 1.27 + ri * .83);
		const rr = R2 * (.88 + .105 * w);
		const lonCount = Math.max(1, Math.round(Math.abs(cosLat) * lonDensity));
		for (let lj = 0; lj < lonCount; lj++) {
			const lon = lj / lonCount * 2 * Math.PI;
			const [px, py, z] = pt2(cosLat * Math.cos(lon) * rr, sinLat * rr, cosLat * Math.sin(lon) * rr);
			const depth = (z / R2 + 1) / 2;
			const crest = Math.max(0, w);
			dots2.push({
				x: px,
				y: py,
				z,
				r: ((o.rBase ?? .6) + (o.rDepth ?? 1.7) * depth) * (1 + .4 * crest) * rs,
				white: .66 - .56 * depth - .1 * crest
			});
		}
	}
	return finalizeFrame(dots2, [], o.rMin);
};
function smoothE(x) {
	return x * x * (3 - 2 * x);
}
function polyPath(verts) {
	const V = verts.length;
	const L2 = [];
	let total = 0;
	for (let i = 0; i < V; i++) {
		const a = verts[i];
		const b = verts[(i + 1) % V];
		const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
		L2.push(l);
		total += l;
	}
	return (f) => {
		let target2 = f * total;
		let i = 0;
		while (target2 > L2[i] && i < V - 1) {
			target2 -= L2[i];
			i++;
		}
		const a = verts[i];
		const b = verts[(i + 1) % V];
		const ff = L2[i] ? Math.min(1, target2 / L2[i]) : 0;
		return [a[0] + (b[0] - a[0]) * ff, a[1] + (b[1] - a[1]) * ff];
	};
}
var CIRCLE = (f) => {
	const a = -Math.PI / 2 + f * 2 * Math.PI;
	return [Math.cos(a) * .24, Math.sin(a) * .24];
};
var CYCLE = [
	CIRCLE,
	polyPath([
		[0, -.26],
		[.24, .16],
		[-.24, .16]
	]),
	polyPath([
		[0, -.2],
		[.2, -.2],
		[.2, .2],
		[-.2, .2],
		[-.2, -.2]
	])
];
function morphN(d) {
	return Math.max(6, Math.round(34 * d));
}
var HOLD = 1.4;
var MORPH = .9;
var SEG = HOLD + MORPH;
var frameMorph = (size, t, o) => {
	const K = CYCLE.length;
	const tc = t % (SEG * K);
	const held2 = o.shape != null && o.shape >= 0 && o.shape < K ? Math.floor(o.shape) : -1;
	const k = held2 >= 0 ? held2 : Math.floor(tc / SEG);
	const local = held2 >= 0 ? t % SEG : tc - k * SEG;
	const m = held2 >= 0 ? 0 : local > HOLD ? smoothE((local - HOLD) / MORPH) : 0;
	const sprd = o.spread ?? 1;
	const pA = CYCLE[k];
	const pB = held2 >= 0 ? pA : CYCLE[(k + 1) % K];
	const M = 160;
	const pts = [];
	for (let i = 0; i < M; i++) {
		const f = i / M;
		const a = pA(f);
		const b = pB(f);
		pts.push([(a[0] + (b[0] - a[0]) * m) * sprd, (a[1] + (b[1] - a[1]) * m) * sprd]);
	}
	const L2 = [];
	let total = 0;
	for (let i = 0; i < M; i++) {
		const a = pts[i];
		const b = pts[(i + 1) % M];
		const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
		L2.push(l);
		total += l;
	}
	const n3 = morphN(o.iconD ?? 1);
	const re = (o.rDot ?? .021) * 1.35 * sprd;
	const pulse = 1 + .02 * Math.sin(local * 3.1);
	const dots2 = [];
	const c2 = size / 2;
	let seg = 0;
	let acc = 0;
	for (let k2 = 0; k2 < n3; k2++) {
		const target2 = k2 / n3 * total;
		while (acc + L2[seg] < target2 && seg < 159) {
			acc += L2[seg];
			seg++;
		}
		const a = pts[seg];
		const b = pts[(seg + 1) % M];
		const f = L2[seg] ? Math.min(1, (target2 - acc) / L2[seg]) : 0;
		const x = (a[0] + (b[0] - a[0]) * f) * pulse;
		const y = (a[1] + (b[1] - a[1]) * f) * pulse;
		dots2.push({
			x: c2 + x * size,
			y: c2 + y * size,
			z: 0,
			r: Math.max(.35, re * size),
			white: .1
		});
	}
	return finalizeFrame(dots2, [], o.rMin);
};
var frameOrbits = (size, t, o) => {
	const cx = size / 2;
	const cy = size / 2;
	const R2 = size / 2 * .82;
	const pt2 = makeProj(t * .12, .3, cx, cy, 1);
	const rs = radiusScale(size, o.rsPow ?? .6);
	const dots2 = [];
	const orbitN = o.orbitN ?? 12;
	const ghostN = o.ghostN ?? 40;
	const particles = o.particles ?? 3;
	for (let orb = 0; orb < orbitN; orb++) {
		const h1 = hashD(orb, 1.7);
		const h2 = hashD(orb, 5.2);
		const h3 = hashD(orb, 8.9);
		const ro = R2 * (.45 + .52 * h1);
		const th = h1 * 2 * Math.PI;
		const phi = Math.acos(2 * h2 - 1);
		const nx = Math.sin(phi) * Math.cos(th);
		const ny = Math.cos(phi);
		const nz = Math.sin(phi) * Math.sin(th);
		let ux = -ny;
		let uy = nx;
		const uz = 0;
		const ul = Math.max(1e-6, Math.sqrt(ux * ux + uy * uy));
		ux /= ul;
		uy /= ul;
		const vx = ny * uz - nz * uy;
		const vy = nz * ux - nx * uz;
		const vz = nx * uy - ny * ux;
		const speed = (.25 + .55 * h3) * (h3 > .5 ? 1 : -1);
		for (let k = 0; k < ghostN; k++) {
			const a = k / ghostN * 2 * Math.PI;
			const [px, py, z] = pt2((ux * Math.cos(a) + vx * Math.sin(a)) * ro, (uy * Math.cos(a) + vy * Math.sin(a)) * ro, (uz * Math.cos(a) + vz * Math.sin(a)) * ro);
			const depth = (z / ro + 1) / 2;
			dots2.push({
				x: px,
				y: py,
				z,
				r: (o.ghostR ?? .9) * rs,
				white: .72,
				a: (o.ghostA ?? .5) * (.4 + .6 * depth)
			});
		}
		for (let m = 0; m < particles; m++) {
			const a = t * speed + m / particles * 2 * Math.PI + h2 * 6;
			const [px, py, z] = pt2((ux * Math.cos(a) + vx * Math.sin(a)) * ro, (uy * Math.cos(a) + vy * Math.sin(a)) * ro, (uz * Math.cos(a) + vz * Math.sin(a)) * ro);
			const depth = (z / ro + 1) / 2;
			dots2.push({
				x: px,
				y: py,
				z,
				r: ((o.partR ?? 1.2) + (o.partRDepth ?? 1.6) * depth) * rs,
				white: .3 - .22 * depth
			});
		}
	}
	return finalizeFrame(dots2, [], o.rMin);
};
var frameRibbon = (size, t, o) => {
	const cx = size / 2;
	const cy = size / 2;
	const R2 = size / 2 * .78;
	const spin = o.spin ?? 1;
	const pt2 = makeProj(t * .1 * spin, .3, cx, cy, 1);
	const rs = radiusScale(size, o.rsPow ?? .6);
	const dots2 = [];
	const ghostN = o.ghostN ?? 150;
	for (let i = 0; i < ghostN; i++) {
		const d = fibDir(i, ghostN);
		const [px, py, z] = pt2(d[0] * R2, d[1] * R2, d[2] * R2);
		const depth = (z / R2 + 1) / 2;
		dots2.push({
			x: px,
			y: py,
			z,
			r: .8 * rs,
			white: .78,
			a: .1 + .22 * depth
		});
	}
	const ya = t * .24 * spin;
	const ta = o.faceOn ? -.3 : .55 + .3 * Math.sin(t * .18) * spin;
	const ux = Math.cos(ya);
	const uy = 0;
	const uz = Math.sin(ya);
	const vx = -uz * Math.sin(ta);
	const vy = Math.cos(ta);
	const vz = ux * Math.sin(ta);
	const nx = uy * vz - uz * vy;
	const ny = uz * vx - ux * vz;
	const nz = ux * vy - uy * vx;
	const wobAmp = .23 * (o.wobMul ?? 1);
	const baseR = o.faceOn ? R2 / (1 + .85 * wobAmp) : R2;
	const baseLanes = o.lanes ?? 5;
	const segs = o.segs ?? 88;
	const lanes2 = Math.max(1, Math.round(baseLanes * (o.bandMul ?? 1)));
	for (let w = 0; w < lanes2; w++) {
		const laneOff = (w - (lanes2 - 1) / 2) * .075;
		const edge = Math.abs(w - (lanes2 - 1) / 2) / Math.max(1, (lanes2 - 1) / 2);
		for (let k = 0; k < segs; k++) {
			const a = k / segs * 2 * Math.PI;
			const wob = (.16 * Math.sin(a * 3 - t * 1.7 + w * .22) + .07 * Math.sin(a * 5 + t * 1.1)) * (o.wobMul ?? 1);
			const radial = o.faceOn ? 1 + wob : 1;
			const off = o.faceOn ? laneOff : laneOff + wob;
			const x = ux * Math.cos(a) + vx * Math.sin(a) + nx * off;
			const y = uy * Math.cos(a) + vy * Math.sin(a) + ny * off;
			const z = uz * Math.cos(a) + vz * Math.sin(a) + nz * off;
			const l = Math.sqrt(x * x + y * y + z * z);
			const rr = baseR * radial;
			const [px, py, zr] = pt2(x / l * rr, y / l * rr, z / l * rr);
			const depth = (zr / R2 + 1) / 2;
			dots2.push({
				x: px,
				y: py,
				z: zr,
				r: ((o.rBase ?? 1.1) + (o.rDepth ?? 1.7) * depth) * (1 - .25 * edge) * rs,
				white: .52 - .44 * depth + .18 * edge,
				a: .4 + .6 * depth
			});
		}
	}
	return finalizeFrame(dots2, [], o.rMin);
};
var frameWeb = (size, t, o) => {
	const cx = size / 2;
	const cy = size / 2;
	const R2 = size / 2 * .8 * (o.spread ?? 1);
	const pt2 = makeProj(t * .12, .32, cx, cy, R2);
	const rs = radiusScale(size, o.rsPow ?? .6);
	const nodeN = o.nodeN ?? 30;
	const thr = o.thr ?? .72;
	const nodeR = o.nodeR ?? 1.4;
	const nodeRDepth = o.nodeRDepth ?? 1.8;
	const nodes = [];
	for (let i = 0; i < nodeN; i++) {
		const d = fibDir(i, nodeN);
		const x = d[0] + .3 * (vnoise(i * .31 + 9, t * .24) - .5) * 2;
		const y = d[1] + .3 * (vnoise(i * .53 + 27, t * .21) - .5) * 2;
		const z = d[2] + .3 * (vnoise(i * .77 + 55, t * .27) - .5) * 2;
		const l = Math.sqrt(x * x + y * y + z * z);
		nodes.push([
			x / l,
			y / l,
			z / l
		]);
	}
	const lines = [];
	const dots2 = [];
	for (let i = 0; i < nodeN; i++) for (let j = i + 1; j < nodeN; j++) {
		const dx = nodes[i][0] - nodes[j][0];
		const dy = nodes[i][1] - nodes[j][1];
		const dz = nodes[i][2] - nodes[j][2];
		const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
		if (dist >= thr) continue;
		const [x1, y1, z1] = pt2(nodes[i][0], nodes[i][1], nodes[i][2]);
		const [x2, y2, z2] = pt2(nodes[j][0], nodes[j][1], nodes[j][2]);
		const depth = ((z1 + z2) / 2 + 1) / 2;
		lines.push({
			x1,
			y1,
			x2,
			y2,
			white: .42,
			a: (1 - dist / thr) * (.3 + .55 * depth),
			w: Math.max(.6, (o.lineW ?? .8) * rs)
		});
	}
	for (let i = 0; i < nodeN; i++) {
		const [px, py, z] = pt2(nodes[i][0], nodes[i][1], nodes[i][2]);
		const depth = (z + 1) / 2;
		const pulse = 1 + .25 * Math.sin(t * 1.4 + i * 2.7);
		dots2.push({
			x: px,
			y: py,
			z,
			r: (nodeR + nodeRDepth * depth) * pulse * rs,
			white: .55 - .45 * depth
		});
	}
	const signals = o.signals ?? 5;
	for (let s = 0; s < signals; s++) {
		const seg = Math.floor(t * .55 + s * 7.31);
		const a = Math.floor(hashD(seg, s * 3.1 + 1.7) * nodeN);
		const b = Math.floor(hashD(seg, s * 5.7 + 4.2) * nodeN);
		if (a === b) continue;
		const f = frac(t * .55 + s * 7.31);
		const x = lerp(nodes[a][0], nodes[b][0], f);
		const y = lerp(nodes[a][1], nodes[b][1], f);
		const z = lerp(nodes[a][2], nodes[b][2], f);
		const l = Math.max(1e-6, Math.sqrt(x * x + y * y + z * z));
		const [px, py, zr] = pt2(x / l, y / l, z / l);
		const depth = (zr + 1) / 2;
		dots2.push({
			x: px,
			y: py,
			z: zr,
			r: (nodeR * 1.5 + nodeRDepth * depth) * rs,
			white: .05,
			a: .5 + .5 * depth
		});
	}
	return finalizeFrame(dots2, lines, o.rMin);
};
var MODE_FRAMES = {
	orbits: frameOrbits,
	globe: frameGlobe,
	rubik: frameRubik,
	wave: frameWave,
	web: frameWeb,
	braid: frameBraid,
	ribbon: frameRibbon,
	ring: frameRibbon,
	morph: frameMorph
};
Object.fromEntries(Object.entries(MODE_FRAMES).map(([key2, frame]) => [key2, (ctx, size, t, dark, opts) => paintFrame(ctx, frame(size, t, opts), dark)]));
var STATE_TO_MODE = {
	working: "orbits",
	searching: "globe",
	solving: "rubik",
	listening: "wave",
	connecting: "web",
	weaving: "braid",
	composing: "ribbon",
	breathing: "ring",
	shaping: "morph"
};
var PRESETS = {
	orbits: {
		64: {
			speed: 1.885,
			count: 1,
			size: 1
		},
		32: {
			speed: 2.9072,
			count: .4251,
			size: 1.6849
		},
		20: {
			speed: 3.9,
			count: .238,
			size: 2.4
		}
	},
	globe: {
		64: {
			speed: 2.015,
			count: .42,
			size: 1.15,
			extra: {
				scanMul: 4.08,
				dimBase: .45
			}
		},
		32: {
			speed: 2.3803,
			count: .1839,
			size: 1.4769,
			extra: {
				scanMul: 4.2301,
				dimBase: .45
			}
		},
		20: {
			speed: 2.665,
			count: .105,
			size: 1.75,
			extra: {
				scanMul: 4.335,
				dimBase: .45
			}
		}
	},
	rubik: {
		64: {
			speed: 1.82,
			count: .35,
			size: 1.05
		},
		32: {
			speed: 1.8964,
			count: .1537,
			size: 1.4951
		},
		20: {
			speed: 1.95,
			count: .088,
			size: 1.9
		}
	},
	wave: {
		64: {
			speed: 4.388,
			count: .341,
			size: 1
		},
		32: {
			speed: 4.1512,
			count: .169,
			size: 1.3232
		},
		20: {
			speed: 3.998,
			count: .105,
			size: 1.6
		}
	},
	web: {
		64: {
			speed: 3.315,
			count: 1.35,
			size: .95
		},
		32: {
			speed: 5.0104,
			count: .4942,
			size: 1.2571
		},
		20: {
			speed: 6.63,
			count: .25,
			size: 1.52
		}
	},
	braid: {
		64: {
			speed: 1.625,
			count: .5,
			size: 1
		},
		32: {
			speed: 2.2234,
			count: .2056,
			size: 1.2011
		},
		20: {
			speed: 2.75,
			count: .1125,
			size: 1.36
		}
	},
	ribbon: {
		64: {
			speed: 2.34,
			count: .25,
			size: .85,
			extra: {
				spin: 0,
				bandMul: 3.9,
				wobMul: 1
			}
		},
		32: {
			speed: 2.7776,
			count: .0969,
			size: .9766,
			extra: {
				spin: 0,
				bandMul: 4.49,
				wobMul: 1
			}
		},
		20: {
			speed: 3.12,
			count: .051,
			size: 1.073,
			extra: {
				spin: 0,
				bandMul: 4.94,
				wobMul: 1
			}
		}
	},
	ring: {
		64: {
			speed: 3.24,
			count: .25,
			size: .956,
			extra: {
				spin: 0,
				bandMul: 3.627,
				wobMul: .368
			}
		},
		32: {
			speed: 3.5517,
			count: .0678,
			size: 1.31,
			extra: {
				spin: 0,
				bandMul: 3.8265,
				wobMul: .4751
			}
		},
		20: {
			speed: 3.78,
			count: .028,
			size: 1.622,
			extra: {
				spin: 0,
				bandMul: 3.968,
				wobMul: .565
			}
		}
	},
	morph: {
		64: {
			speed: 2.405,
			count: .702,
			size: .395,
			extra: { spread: 1.45 }
		},
		32: {
			speed: 2.2057,
			count: .5937,
			size: .6916,
			extra: { spread: 1.45 }
		},
		20: {
			speed: 2.08,
			count: .53,
			size: 1.011,
			extra: { spread: 1.45 }
		}
	}
};
var cache = /* @__PURE__ */ new Map();
function resolvePreset(state, size) {
	const key2 = `${state}-${size}`;
	const hit = cache.get(key2);
	if (hit) return hit;
	const mode = STATE_TO_MODE[state];
	const preset = PRESETS[mode][size];
	let opts = { ...BASE_PROFILES[mode] };
	if (preset.count !== 1) opts = scaleCounts(opts, preset.count);
	if (preset.size !== 1) opts = scaleRadii(opts, preset.size);
	if (preset.extra) opts = {
		...opts,
		...preset.extra
	};
	const resolved = {
		mode,
		speed: preset.speed,
		opts
	};
	cache.set(key2, resolved);
	return resolved;
}
var TAU = Math.PI * 2;
var clamp01 = (x) => x < 0 ? 0 : x > 1 ? 1 : x;
var prog = (t, a, b) => clamp01((t - a) / (b - a));
var eo = (x) => {
	x = clamp01(x);
	return x >= 1 ? 1 : 1 - Math.pow(2, -10 * x);
};
var io = (x) => {
	x = clamp01(x);
	return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};
var springK = (x, decay = 6.5, freq = 9) => {
	x = clamp01(x);
	return x >= 1 ? 1 : 1 - Math.exp(-decay * x) * Math.cos(freq * x) * Math.pow(1 - x, .3);
};
var lerp2 = (a, b, k) => a + (b - a) * k;
var n = (v) => {
	const s = (Math.round(v * 10) / 10).toFixed(1);
	return s === "-0.0" ? "0.0" : s;
};
var n2 = (v) => (Math.round(v * 100) / 100).toFixed(2);
var ESC = {
	"&": "&amp;",
	"<": "&lt;",
	">": "&gt;",
	"\"": "&quot;",
	"'": "&#39;"
};
var esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ESC[c]);
function mix(a, b, k) {
	const pa = parseInt(a.slice(1), 16);
	const pb = parseInt(b.slice(1), 16);
	const ch = (sh) => Math.round((pa >> sh & 255) * (1 - k) + (pb >> sh & 255) * k);
	return "#" + [
		16,
		8,
		0
	].map((sh) => ch(sh).toString(16).padStart(2, "0")).join("");
}
var ORB_MODE = Object.freeze({
	idle: "breathing",
	listening: "listening",
	speaking: "composing",
	thinking: "solving",
	working: "working",
	dispatching: "working",
	searching: "searching",
	escalating: "searching",
	answered: "composing",
	verified: "weaving",
	council: "weaving",
	corrected: "shaping",
	conflict: "shaping",
	"barge-in": "connecting",
	error: "breathing"
});
var STILL_STATES = /* @__PURE__ */ new Set(["idle", "error"]);
var orbMode = (state) => ORB_MODE[state] ?? ORB_MODE.idle;
var SOURCE = 64;
var STILL = .6;
function frameOf(state, t, reduce) {
	const preset = resolvePreset(orbMode(state), SOURCE);
	const animated = !reduce && !STILL_STATES.has(state);
	return MODE_FRAMES[preset.mode](SOURCE, animated ? t * preset.speed : STILL, preset.opts);
}
function vectorMarks(frame, ink) {
	const out = frame.lines.map((l) => `<line x1="${n(l.x1)}" y1="${n(l.y1)}" x2="${n(l.x2)}" y2="${n(l.y2)}" stroke="${ink(l.white)}" stroke-width="${n(l.w)}" stroke-opacity="${n2(l.a ?? 1)}"/>`);
	for (const d of frame.dots) out.push(`<circle cx="${n(d.x)}" cy="${n(d.y)}" r="${n(d.r)}" fill="${ink(d.white)}" fill-opacity="${n2(d.a ?? 1)}"/>`);
	return out.join("");
}
var BR_COLS = 16;
var BR_ROWS = 8;
function brailleMarks(frame, ink) {
	const W2 = BR_COLS * 2;
	const H2 = BR_ROWS * 4;
	const near = new Float32Array(W2 * H2).fill(2);
	const alpha = new Float32Array(W2 * H2);
	const hit = (x, y, w, a) => {
		const ix = Math.floor(x / SOURCE * W2);
		const iy = Math.floor(y / SOURCE * H2);
		if (ix < 0 || iy < 0 || ix >= W2 || iy >= H2) return;
		const k = iy * W2 + ix;
		if (w < near[k]) near[k] = w;
		if (a > alpha[k]) alpha[k] = a;
	};
	for (const d of frame.dots) hit(d.x, d.y, d.white, d.a ?? 1);
	for (const l of frame.lines) {
		const len = Math.hypot(l.x2 - l.x1, l.y2 - l.y1);
		const steps = Math.max(1, Math.ceil(len / 1.2));
		for (let s = 0; s <= steps; s++) hit(l.x1 + (l.x2 - l.x1) * s / steps, l.y1 + (l.y2 - l.y1) * s / steps, l.white, l.a ?? 1);
	}
	const cw = SOURCE / BR_COLS;
	const ch = SOURCE / BR_ROWS;
	const out = [];
	for (let iy = 0; iy < H2; iy++) for (let ix = 0; ix < W2; ix++) {
		const k = iy * W2 + ix;
		if (alpha[k] < .22) continue;
		const cx = Math.floor(ix / 2) * cw + (ix % 2 ? .68 : .32) * cw;
		const cy = Math.floor(iy / 4) * ch + (.14 + .24 * (iy % 4)) * ch;
		out.push(`<rect x="${n(cx - .55)}" y="${n(cy - .55)}" width="1.1" height="1.1" rx="0.3" fill="${ink(near[k])}" fill-opacity="${n2(Math.min(1, .35 + alpha[k]))}"/>`);
	}
	return out.join("");
}
var thinkingOrbsAdapter = {
	name: "thinking-orbs",
	ethos: "Nine discrete library animations at native speed; whole frames swap, modes crossfade, nothing is tweened between frames.",
	modeOf: orbMode,
	pad: (size, th) => th?.glow ? size * .5 : 2,
	/**
	* @param {string} state call state
	* @param {number} t seconds
	* @param {{cx:number, cy:number, size:number, theme:object, reduce?:boolean, prev?:string, since?:number}} o
	*/
	marks(state, t, o) {
		const th = o.theme;
		const size = o.size;
		const { cx, cy } = o;
		const out = [];
		if (th.glow) {
			const id = `lkg${Math.round(cx)}x${Math.round(cy)}`;
			const breathe = 1 + .03 * Math.sin((o.reduce ? 0 : t) * 2.1);
			const a = th.glow.a ?? .38;
			out.push(`<defs><radialGradient id="${id}o"><stop offset="0" stop-color="${th.glow.outer}" stop-opacity="${n2(a)}"/><stop offset="1" stop-color="${th.glow.outer}" stop-opacity="0"/></radialGradient><radialGradient id="${id}i"><stop offset="0" stop-color="${th.glow.inner}" stop-opacity="${n2(a * .58)}"/><stop offset="1" stop-color="${th.glow.inner}" stop-opacity="0"/></radialGradient></defs>`, `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(size * .95 * breathe)}" fill="url(#${id}o)"/>`, `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(size * .62 * breathe)}" fill="url(#${id}i)"/>`);
		}
		if (state === "listening" && !o.reduce) for (let j = 0; j < 2; j++) {
			const ph = ((t * .9 + j * .5) % 1 + 1) % 1;
			out.push(`<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(size * .5 * (1.05 + .6 * ph))}" fill="none" stroke="${th.accent}" stroke-width="1.5" stroke-opacity="${n2(.55 * (1 - ph))}"/>`);
		}
		const k = size / SOURCE;
		const draw = (st, op) => {
			if (op <= .003) return "";
			const err = st === "error";
			const ink = (w) => err ? th.bad : mix(th.orbNear, th.orbFar, clamp01(w));
			const frame = frameOf(st, t, o.reduce);
			const body2 = th.orbStyle === "braille" ? brailleMarks(frame, ink) : vectorMarks(frame, ink);
			return `<g data-orb="${st}" data-orb-mode="${orbMode(st)}" opacity="${n2(op)}" transform="translate(${n(cx - size / 2)} ${n(cy - size / 2)}) scale(${k.toFixed(4)})">${body2}</g>`;
		};
		const ease = th.motion?.ease ?? .44;
		const x = o.reduce || o.prev == null || o.since == null || o.prev === state ? 1 : clamp01((t - o.since) / ease);
		if (x < 1 && orbMode(o.prev) !== orbMode(state)) out.push(draw(o.prev, 1 - x).replace("data-orb=", "data-orb-out="));
		out.push(draw(state, x < 1 && orbMode(o.prev) !== orbMode(state) ? x : 1));
		return out.join("");
	}
};
/*! ice-orb 0.1.0 | MIT | Kevin Rajan */
var ICE = {
	core: [
		"#FFFFFF",
		"#D6E6FF",
		"#7FA3D6"
	],
	glowOuter: "#9FC6FF",
	glowInner: "#F2F7FF",
	speck: "#0A2A3A",
	ring: "#CFE0FF"
};
var resolveTheme = (theme2) => !theme2 || theme2 === "ice" ? ICE : {
	...ICE,
	...theme2
};
function hash2(i) {
	let x = (Math.imul(i >>> 0, 0x9e3779b1) ^ 0x9e3779b9) >>> 0;
	x ^= x >>> 15;
	x = Math.imul(x, 0x85ebca77) >>> 0;
	x ^= x >>> 13;
	return (x >>> 0) % 1e4 / 1e4;
}
var r3 = (x) => Math.round(x * 1e3) / 1e3;
var MODE_LEVELS = {
	idle: {
		listen: 0,
		talk: 0,
		think: 0
	},
	listening: {
		listen: 1,
		talk: 0,
		think: 0
	},
	thinking: {
		listen: 0,
		talk: 0,
		think: 1
	},
	talking: {
		listen: 0,
		talk: 1,
		think: 0
	}
};
function orbScene(state, t) {
	const { cx = 0, cy = 0, radius = 46, listen = 0, talk: talk2 = 0, think = 0, opacity = 1, theme: theme2 } = state;
	const th = resolveTheme(theme2);
	const o = opacity;
	if (o <= .003) return [];
	const r = radius * (1 + .03 * Math.sin(t * 2.1) + .08 * talk2 * Math.abs(Math.sin(t * 17)));
	const out = [
		{
			k: "glow",
			cx,
			cy,
			r: r * 3.4,
			color: th.glowOuter,
			opacity: .55 * o
		},
		{
			k: "glow",
			cx,
			cy,
			r: r * 1.9,
			color: th.glowInner,
			opacity: .6 * o
		},
		{
			k: "core",
			cx,
			cy,
			r,
			opacity: o,
			stops: th.core
		}
	];
	const spin = 1 + 1.6 * think;
	for (let i = 0; i < 9; i++) {
		const a = t * spin * (.9 + .13 * i) + i * .7;
		const rad = r * (.32 + .38 * hash2(i));
		out.push({
			k: "dot",
			cx: cx + rad * Math.cos(a),
			cy: cy + rad * Math.sin(a) * .8,
			r: r * .06,
			fill: th.speck,
			opacity: .22 * o
		});
	}
	if (listen > .01) for (let j = 0; j < 2; j++) {
		const ph = (t * .9 + j * .5) % 1;
		out.push({
			k: "ring",
			cx,
			cy,
			r: r * (1.15 + .9 * ph),
			stroke: th.ring,
			width: 2.5,
			dash: null,
			opacity: listen * (1 - ph) * .7 * o
		});
	}
	return out;
}
var fmt$1 = (n3) => String(r3(n3));
function sceneToSVG(scene, id = "io") {
	const defs = [];
	const body2 = [];
	let gi = 0;
	let coreDef = false;
	for (const p of scene) {
		if (p.opacity <= .003) continue;
		if (p.k === "glow") {
			const gid = `${id}-g${gi++}`;
			defs.push(`<radialGradient id="${gid}" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="${p.color}" stop-opacity="0.85"/><stop offset="0.35" stop-color="${p.color}" stop-opacity="0.32"/><stop offset="1" stop-color="${p.color}" stop-opacity="0"/></radialGradient>`);
			body2.push(`<circle cx="${fmt$1(p.cx)}" cy="${fmt$1(p.cy)}" r="${fmt$1(p.r)}" fill="url(#${gid})" opacity="${fmt$1(p.opacity)}"/>`);
		} else if (p.k === "core") {
			const gid = `${id}-core`;
			if (!coreDef) {
				coreDef = true;
				defs.push(`<radialGradient id="${gid}" cx="0.4" cy="0.36" r="0.7"><stop offset="0" stop-color="${p.stops[0]}"/><stop offset="0.55" stop-color="${p.stops[1]}"/><stop offset="1" stop-color="${p.stops[2]}"/></radialGradient>`);
			}
			body2.push(`<circle cx="${fmt$1(p.cx)}" cy="${fmt$1(p.cy)}" r="${fmt$1(p.r)}" fill="url(#${gid})" opacity="${fmt$1(p.opacity)}"/>`);
		} else if (p.k === "dot") body2.push(`<circle cx="${fmt$1(p.cx)}" cy="${fmt$1(p.cy)}" r="${fmt$1(p.r)}" fill="${p.fill}" opacity="${fmt$1(p.opacity)}"/>`);
		else if (p.k === "ring") {
			const extra = p.dash ? ` stroke-dasharray="${p.dash}"` : "";
			body2.push(`<circle cx="${fmt$1(p.cx)}" cy="${fmt$1(p.cy)}" r="${fmt$1(p.r)}" fill="none" stroke="${p.stroke}" stroke-width="${p.width}"${extra} opacity="${fmt$1(p.opacity)}"/>`);
		}
	}
	return `<defs>${defs.join("")}</defs>${body2.join("")}`;
}
var lanes = null;
function needLanes() {
	if (!lanes) throw new Error("IceOrb: lanes requested but the lanes module is not loaded. Import \"ice-orb\" (full) instead of \"ice-orb/bare\".");
	return lanes;
}
function levelsFor(state = "idle") {
	return MODE_LEVELS[state] || MODE_LEVELS.idle;
}
function renderIceOrbSVG(state = {}, t = 0) {
	const radius = state.radius ?? 46;
	const lanesOn = state.lanes ? state.lanes === true ? needLanes().DEFAULT_LANES : state.lanes : null;
	const size = state.size ?? Math.ceil((lanesOn ? 8 * radius + 60 * radius / 46 : 7 * radius) * 1) + 8;
	const cx = state.cx ?? size / 2;
	const cy = state.cy ?? size / 2;
	const lv = {
		...levelsFor(state.state),
		...pick(state, [
			"listen",
			"talk",
			"think"
		])
	};
	const base = {
		cx,
		cy,
		radius,
		opacity: state.opacity ?? 1,
		theme: state.theme
	};
	const scene = [];
	if (lanesOn) scene.push(...needLanes().laneScene({
		...base,
		lanes: lanesOn,
		split: state.split ?? 1,
		busy: state.busy || {}
	}, t));
	scene.push(...orbScene({
		...base,
		...lv
	}, t));
	const inner = sceneToSVG(scene, state.id || "io");
	if (state.bare) return inner;
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">${state.background ? `<rect width="${size}" height="${size}" fill="${state.background}"/>` : ""}${inner}</svg>`;
}
function pick(o, ks) {
	const r = {};
	for (const k of ks) if (o[k] !== void 0) r[k] = o[k];
	return r;
}
var ICE_INPUT = Object.freeze({
	listening: "listen",
	"barge-in": "listen",
	speaking: "talk",
	answered: "talk",
	thinking: "think",
	dispatching: "think",
	working: "think",
	searching: "think",
	escalating: "think",
	council: "think"
});
var level = (state, which) => ICE_INPUT[state] === which ? 1 : 0;
var iceOrbAdapter = {
	name: "ice-orb",
	ethos: "One ice-white glass sphere: breath, nine drifting specks, listen rings, a talking flutter, a quicker drift while thinking. Continuous levels, no modes.",
	modeOf: (state) => ICE_INPUT[state] ? `ice-${ICE_INPUT[state]}` : "ice-rest",
	pad: (size) => size * .9,
	marks(state, t, o) {
		const ease = o.theme?.motion?.ease ?? .44;
		const x = o.reduce || o.prev == null || o.since == null ? 1 : io(clamp01((t - o.since) / ease));
		const mixed = (which) => o.reduce ? 0 : level(o.prev, which) * (1 - x) + level(state, which) * x;
		const theme2 = state === "error" ? {
			glowOuter: o.theme.bad,
			glowInner: "#ffe8e4"
		} : void 0;
		const id = `ice${Math.round(o.cx)}x${Math.round(o.cy)}`;
		return `<g data-orb="${state}" data-orb-mode="${this.modeOf(state)}">` + renderIceOrbSVG({
			cx: o.cx,
			cy: o.cy,
			radius: o.size / 2,
			listen: mixed("listen"),
			talk: mixed("talk"),
			think: mixed("think"),
			theme: theme2,
			id,
			bare: true
		}, o.reduce ? .6 : t) + "</g>";
	}
};
/*! Jarvis orb reactions, ported from TheStack-ai/jarvis-orb orb/src/orb.js (https://github.com/TheStack-ai/jarvis-orb,
*  MIT, Copyright (c) 2026 thestack-ai; the licence notice is in ./LICENSE and is bundled into
*  dist/adapters/jarvis-orb.js). The uniforms, idle values, per-event targets and timings below are the
*  original's `targets` / `triggerAnimation` numbers. What is new is only the time model: the original lerps
*  every uniform 3% per 60 fps frame toward a target that events overwrite, and resets to idle when an
*  event's timer runs out. That cannot be replayed, so this file writes the same motion in closed form: the
*  targets form a piecewise signal over (call state, prev, since, fx, lanes), and each uniform is that signal
*  through the same first-order filter, summed analytically. Any frame can be drawn on its own (seek, film). */
var TAU2 = -1 / (60 * Math.log(.97));
var ORIGINAL = Object.freeze({
	idle: {
		scale: 1,
		displacement: .08,
		glow: .3,
		alertMix: 0,
		bloom: .12
	},
	colors: {
		color1: 4890303,
		color2: 7032736,
		glow: 6011092,
		alert: 0xcc4466,
		flash: 54527,
		violet1: 0x9b60ff,
		violet2: 0xbb80ff
	},
	breathe: {
		amp: .025,
		rate: .6
	},
	spin: {
		y: .06,
		x: .03,
		xAmp: .05
	},
	noise: {
		freq: 1.8,
		speed: .3
	},
	iri: { speed: .6 }
});
var REACTIONS = Object.freeze({
	absorb: {
		dur: 3,
		set: {
			glow: .8,
			displacement: .22,
			scale: 1.1,
			bloom: .25
		},
		burst: true
	},
	pulse: {
		dur: 3.5,
		set: {
			alertMix: .8,
			displacement: .28,
			glow: .7,
			bloom: .3,
			scale: 1.05
		}
	},
	flash: {
		dur: 2.5,
		set: {
			scale: 1.15,
			displacement: .25,
			glow: .7,
			bloom: .2,
			flash: 1
		}
	},
	search: {
		dur: 2.5,
		set: {
			violet: 1,
			scale: .9,
			glow: .7,
			displacement: .18,
			bloom: .2
		}
	},
	compact: {
		dur: 1.1,
		set: {
			scale: .45,
			glow: .9,
			displacement: .03,
			bloom: .3
		}
	},
	split: {
		dur: 2,
		set: { scale: .7 },
		subs: true
	}
});
var REACTION_NAMES = Object.freeze(Object.keys(REACTIONS));
var SUB_ORBS = Object.freeze([
	[
		-1,
		.6,
		0
	],
	[
		1,
		.6,
		0
	],
	[
		0,
		-.9,
		0
	]
]);
var FX_REACTION = Object.freeze({
	packet: "absorb",
	progress: "absorb",
	conflict: "pulse",
	correct: "pulse",
	verify: "flash",
	verdict: "flash",
	"council-verdict": "flash",
	escalate: "search",
	bump: "compact",
	"council-close": "compact"
});
var ENTRY_REACTION = Object.freeze({
	verified: "flash",
	conflict: "pulse",
	corrected: "pulse",
	"barge-in": "compact"
});
var MOOD_OF = Object.freeze({
	idle: "rest",
	listening: "listen",
	thinking: "search",
	dispatching: "search",
	working: "search",
	searching: "search",
	escalating: "search",
	council: "search",
	corrected: "rest",
	speaking: "speak",
	answered: "speak",
	verified: "rest",
	conflict: "rest",
	"barge-in": "rest",
	error: "error"
});
Object.freeze([
	"rest",
	"listen",
	"search",
	"speak",
	"error"
]);
var moodOf = (state) => MOOD_OF[state] ?? "rest";
var isSpeaking = (state) => moodOf(state) === "speak";
var HELD = {
	rest: {},
	listen: {
		displacement: .12,
		glow: .4
	},
	search: REACTIONS.search.set,
	speak: {},
	error: {
		alertMix: .8,
		displacement: .03,
		glow: .1,
		bloom: .12
	}
};
var CHANNELS = Object.freeze([
	"scale",
	"displacement",
	"glow",
	"alertMix",
	"bloom",
	"violet",
	"flash",
	"calm"
]);
var REST = {
	...ORIGINAL.idle,
	violet: 0,
	flash: 0,
	calm: 1
};
var SPEAK = Object.freeze({
	displacement: .1,
	scale: .035,
	ease: .45
});
var STILL_T = 3.1;
var DISPATCH_GAP = 1.5;
var HORIZON = 9;
var target = (mood, reaction) => {
	const held2 = {
		...REST,
		...HELD[mood]
	};
	if (!reaction) return held2;
	return {
		...held2,
		...REACTIONS[reaction].set,
		calm: 0
	};
};
function voiceLevel(t) {
	return clamp01(.5 + .22 * Math.sin(t * 2.1 * 1.7) + .16 * Math.sin(t * 3.7 * 1.1 + 1.3) + .12 * Math.sin(t * 5.3 * .9 + .4));
}
function eventsOf(state, t, o = {}) {
	const evs = [];
	for (const f of o.fx ?? []) {
		const r = FX_REACTION[f.kind];
		if (r && f.at <= t && t - f.at < HORIZON + REACTIONS[r].dur) evs.push({
			r,
			at: f.at,
			n: 1
		});
	}
	if (o.prev != null && o.since != null && o.prev !== state && ENTRY_REACTION[state] && o.since <= t) {
		const r = ENTRY_REACTION[state];
		if (!evs.some((e) => e.r === r && Math.abs(e.at - o.since) < .6)) evs.push({
			r,
			at: o.since,
			n: 1
		});
	}
	const spawns = (o.lanes ?? []).map((l) => l.since).filter((s) => s != null && s <= t).sort((a, b) => a - b);
	let group = null;
	for (const s of spawns) if (group && s - group.last <= DISPATCH_GAP) {
		group.last = s;
		group.n++;
	} else {
		group = {
			r: "split",
			at: s,
			last: s,
			n: 1
		};
		evs.push(group);
	}
	return evs.filter((e) => t - e.at < HORIZON + REACTIONS[e.r].dur).sort((a, b) => a.at - b.at || REACTION_NAMES.indexOf(a.r) - REACTION_NAMES.indexOf(b.r));
}
function frameOf2(state, t, o = {}) {
	const mood = moodOf(state);
	if (o.reduce) return {
		...target(mood, null),
		mood,
		reaction: null,
		t: STILL_T,
		rotY: ORIGINAL.spin.y * STILL_T,
		rotX: Math.sin(STILL_T * ORIGINAL.spin.x) * ORIGINAL.spin.xAmp,
		breath: 0,
		speak: 0,
		level: 0,
		subs: [],
		burst: null,
		settled: true
	};
	const changing = o.prev != null && o.since != null && o.prev !== state;
	const since = changing ? o.since : -1e400;
	const moodAt = (u) => u < since ? moodOf(o.prev) : mood;
	const evs = eventsOf(state, t, o);
	const windows = evs.map((e, i) => ({
		...e,
		end: Math.min(e.at + REACTIONS[e.r].dur, evs[i + 1]?.at ?? 1e400)
	}));
	const reactionAt = (u) => {
		for (let i = windows.length - 1; i >= 0; i--) if (windows[i].at <= u) return u < windows[i].end ? windows[i].r : null;
		return null;
	};
	const targetAt = (u) => target(moodAt(u), reactionAt(u));
	const bps = [...new Set([since, ...windows.flatMap((w2) => [w2.at, w2.end])].filter((b) => Number.isFinite(b) && b <= t && t - b < HORIZON + 4))].sort((a, b) => a - b);
	const eps = 1e-9;
	const start = targetAt((bps[0] ?? t) - eps);
	const f = {
		mood,
		t
	};
	for (const c of CHANNELS) f[c] = start[c];
	let moving = false;
	for (const b of bps) {
		const before = targetAt(b - eps);
		const after = targetAt(b);
		const k = 1 - Math.exp(-(t - b) / TAU2);
		if (k < 1 - 1e-6) moving = true;
		for (const c of CHANNELS) f[c] += (after[c] - before[c]) * k;
	}
	f.reaction = reactionAt(t);
	const w = ORIGINAL.breathe.rate;
	const gain = 1 / Math.sqrt(1 + (w * TAU2) ** 2);
	f.breath = Math.sin(w * t - Math.atan(w * TAU2)) * gain * f.calm;
	f.scale += ORIGINAL.breathe.amp * f.breath;
	let speak = isSpeaking(state) ? 1 : 0;
	if (changing && t >= since) {
		const from = isSpeaking(o.prev) ? 1 : 0;
		speak = from + (speak - from) * io(clamp01((t - since) / SPEAK.ease));
	} else if (changing) speak = isSpeaking(o.prev) ? 1 : 0;
	f.speak = speak;
	f.level = speak ? o.level ?? voiceLevel(t) : 0;
	f.displacement += SPEAK.displacement * f.level * speak;
	f.scale += SPEAK.scale * f.level * speak;
	f.rotY = t * ORIGINAL.spin.y;
	f.rotX = Math.sin(t * ORIGINAL.spin.x) * ORIGINAL.spin.xAmp;
	const sp = o.planets ? null : [...windows].reverse().find((e) => e.r === "split" && e.at <= t && t - e.at < REACTIONS.split.dur + .6);
	f.subs = [];
	if (sp) {
		const age = t - sp.at;
		const out = io(clamp01(age / .55));
		const fade = 1 - io(clamp01((age - REACTIONS.split.dur + .5) / 1.1));
		const count = Math.min(3, Math.max(sp.n, 3));
		for (let i = 0; i < count; i++) {
			const [x, y, z] = SUB_ORBS[i];
			const s = .7 * out * fade;
			if (s > 1e-4) f.subs.push({
				x: x * out * (1 + .15 * (1 - fade)),
				y: y * out * (1 + .15 * (1 - fade)),
				z,
				s,
				i
			});
		}
	}
	const ab = [...windows].reverse().find((e) => e.r === "absorb" && e.at <= t);
	f.burst = ab && t - ab.at < 4.5 ? {
		age: t - ab.at,
		seed: Math.round(ab.at * 1e3)
	} : null;
	f.settled = !moving && !f.subs.length && !f.burst;
	return f;
}
var hex3 = (h) => [
	(h >> 16 & 255) / 255,
	(h >> 8 & 255) / 255,
	(h & 255) / 255
];
var mix3 = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
function colorsOf(f, look) {
	const C2 = ORIGINAL.colors;
	return {
		color1: mix3(mix3(hex3(look.color1), hex3(look.violet1 ?? C2.violet1), f.violet), hex3(look.flash ?? C2.flash), f.flash),
		color2: mix3(hex3(look.color2), hex3(look.violet2 ?? C2.violet2), f.violet),
		glow: hex3(look.glow),
		alert: hex3(look.alert ?? C2.alert)
	};
}
var LOOKS = Object.freeze({
	v3: {
		pipeline: "composer",
		size: 1,
		color1: 4890303,
		color2: 7032736,
		glow: 6011092,
		restDisplacement: .08,
		iriBase: .05,
		iriFresnel: .3,
		iriX: 3,
		iriFreq: 1,
		bloom: 1,
		glowGain: 1,
		alertCalm: 0,
		dispGain: 1,
		burst: .05,
		dust: .01,
		dustOpacity: .25,
		alpha: .9
	},
	demo: {
		pipeline: "raw",
		color1: 4500166,
		color2: 6060228,
		glow: 9430015,
		size: 1,
		restDisplacement: .2,
		iriBase: .19,
		iriFresnel: .1,
		iriX: 1,
		iriFreq: 1.5,
		bloom: .5,
		glowGain: .45,
		alert: 0xe8503c,
		alertCalm: .75,
		dispGain: .6,
		burst: .11,
		dust: .025,
		dustOpacity: .5,
		alpha: .92
	}
});
var lookOf = (th) => LOOKS[th?.jarvis?.look] ?? LOOKS.demo;
var glowOf = (f, look) => ORIGINAL.idle.glow + (f.glow - ORIGINAL.idle.glow) * look.glowGain;
var displacementOf = (f, look) => Math.max(0, look.restDisplacement + (f.displacement - ORIGINAL.idle.displacement) * look.dispGain);
var ORB_RADIUS = .75;
var NOISE_PEAK = 1.05;
var restBound = (look) => ORB_RADIUS + look.restDisplacement * NOISE_PEAK;
var SIZE_CAP = 1.1;
var knee = (x) => x <= 1 ? x : 1 + (SIZE_CAP - 1) * Math.tanh((x - 1) / (SIZE_CAP - 1));
function drawnOf(f, look) {
	const displacement = displacementOf(f, look);
	const x = f.scale * (ORB_RADIUS + displacement * NOISE_PEAK) / restBound(look);
	return {
		scale: f.scale * (knee(x) / x) * look.size,
		displacement
	};
}
var SUB = Object.freeze({
	r: .2,
	segments: 48,
	scale: .55,
	displacement: .06
});
var DISCONNECTED = Object.freeze({
	color1: 5592422,
	color2: 4473941,
	glow: 5596791
});
var SUB_TINT = Object.freeze({
	color1: .24,
	color2: .18,
	glow: .4
});
function orbitOrbSize(look, clear) {
	const room = clear - SUB.r * SUB.scale * 1.15 - .05;
	return Math.min(1, room / ((SIZE_CAP + .03) * restBound(look)));
}
var held = (age, dur = 1e400) => age == null || age < 0 ? 0 : 1 - Math.exp(-age / TAU2) - (age > dur ? 1 - Math.exp(-(age - dur) / TAU2) : 0);
var inState = (p, pred) => {
	const age = p.stateAt == null ? 1e400 : p.t - p.stateAt;
	if (pred(p.state)) return held(age);
	return pred(p.prevState) && p.stateAt != null ? Math.exp(-Math.max(0, age) / TAU2) : 0;
};
var isStalled = (s) => s === "timeout" || s === "failed";
function subOrbOf(p, look) {
	const ages = p.ages ?? {};
	const busy = Math.max(inState(p, (s2) => s2 === "thinking"), held(ages.escalate, 1.2));
	const flash = held(ages.verify, 1.2);
	const write = held(ages.write, .6);
	const alert = Math.min(1, Math.max(held(ages.correct, 1.6), p.conflict ?? 0));
	let grey = p.parked ? 1 : inState(p, isStalled);
	if (p.blocked) grey = Math.max(grey, .8 * inState(p, (s2) => s2 === "blocked"));
	if (p.away) grey = Math.max(grey, .6);
	const emerge = (p.born == null ? 1 : io(clamp01(p.born / .8))) * (p.retiring ? clamp01(Math.min(1, p.split) * 1.4) : 1);
	const s = SUB.scale * emerge * (1 - .1 * busy + .1 * write + .05 * alert + .15 * flash) * (1 - .2 * grey);
	const displacement = SUB.displacement * (1 + .6 * busy + .9 * alert + .8 * flash + .5 * write) * (1 - .6 * grey);
	const glow = .3 + .4 * Math.max(busy, flash, write, alert) - .2 * grey;
	const col = colorsOf({
		violet: busy * (1 - flash),
		flash
	}, look);
	const tint = hex3(p.tint);
	const lean = (c, k) => mix3(c, tint, k);
	const g3 = (h) => hex3(h);
	const greyed = (c, h) => mix3(c, g3(h), grey);
	const wake = (p.wake ?? []).map((q, j, all) => {
		const k = 1 - j / Math.max(1, all.length);
		return {
			x: q.x,
			y: q.y,
			a: .9 * k * clamp01(q.split * 1.6) * p.a * (1 - .7 * grey),
			size: .5 + .5 * k
		};
	});
	return {
		x: p.x,
		y: p.y,
		s,
		displacement,
		glow,
		alertMix: .8 * alert,
		phase: p.i * 5.3,
		color1: greyed(lean(col.color1, SUB_TINT.color1), DISCONNECTED.color1),
		color2: greyed(lean(col.color2, SUB_TINT.color2), DISCONNECTED.color2),
		glowColor: greyed(lean(col.glow, SUB_TINT.glow), DISCONNECTED.glow),
		alert: col.alert,
		alpha: p.a * (p.blocked ? 1 - .5 * inState(p, (st) => st === "blocked") : 1) * (p.away ? .5 : 1),
		cue: {
			busy,
			flash,
			write,
			alert,
			grey
		},
		wake
	};
}
function rng(seed) {
	let a = seed >>> 0;
	return () => {
		a = a + 0x6d2b79f5 >>> 0;
		let x = a;
		x = Math.imul(x ^ x >>> 15, x | 1);
		x ^= x + Math.imul(x ^ x >>> 7, x | 61);
		return ((x ^ x >>> 14) >>> 0) / 4294967296;
	};
}
var AMBIENT = (() => {
	const r = rng(1443);
	const out = [];
	for (let i = 0; i < 30; i++) {
		const theta = r() * Math.PI * 2;
		const phi = Math.acos(2 * r() - 1);
		const rad = 1.1 + r() * .6;
		out.push({
			x: rad * Math.sin(phi) * Math.cos(theta),
			y: rad * Math.sin(phi) * Math.sin(theta),
			z: rad * Math.cos(phi),
			speed: .1 + r() * .3
		});
	}
	return out;
})();
function ambientAt(i, t) {
	const m = AMBIENT[i];
	const r = Math.hypot(m.x, m.z);
	const a = Math.atan2(m.z, m.x) + m.speed * .15 * t;
	return [
		Math.cos(a) * r,
		m.y,
		Math.sin(a) * r
	];
}
var DAMP = -60 * Math.log(.985);
var FADE = -60 * Math.log(.992);
var ABSORB_R = .78;
function burstAt(burst) {
	if (!burst) return [];
	const r = rng(burst.seed);
	const out = [];
	const e = Math.exp(-DAMP * burst.age);
	const k = -1.2 / DAMP + (1 + 1.2 / DAMP) * e;
	const op = .8 * Math.exp(-FADE * burst.age);
	for (let i = 0; i < 50; i++) {
		const theta = r() * Math.PI * 2;
		const phi = Math.acos(2 * r() - 1);
		const kr = (1.8 + r() * .6) * k;
		const a = kr > ABSORB_R ? op * clamp01((kr - ABSORB_R) / .25) : 0;
		out.push([
			kr * Math.sin(phi) * Math.cos(theta),
			kr * Math.sin(phi) * Math.sin(theta),
			kr * Math.cos(phi),
			a
		]);
	}
	return out;
}
/*! 3D simplex noise, a line-for-line JS copy of the GLSL `snoise` in TheStack-ai/jarvis-orb orb/src/orb.js
*  (itself Ashima Arts / Stefan Gustavson's webgl-noise, MIT). MIT, Copyright (c) 2026 thestack-ai, see ./LICENSE.
*  The vector build and the tests use it to find the same silhouette the vertex shader displaces. */
var mod289 = (x) => x - Math.floor(x * (1 / 289)) * 289;
var permute = (x) => mod289((x * 34 + 1) * x);
var taylorInvSqrt = (r) => 1.79284291400159 - .85373472095314 * r;
function snoise(vx, vy, vz) {
	const C0 = 1 / 6;
	const C1 = 1 / 3;
	const s = (vx + vy + vz) * C1;
	let ix = Math.floor(vx + s);
	let iy = Math.floor(vy + s);
	let iz = Math.floor(vz + s);
	const t = (ix + iy + iz) * C0;
	const x0x = vx - ix + t;
	const x0y = vy - iy + t;
	const x0z = vz - iz + t;
	const gx = x0x >= x0y ? 1 : 0;
	const gy = x0y >= x0z ? 1 : 0;
	const gz = x0z >= x0x ? 1 : 0;
	const lx = 1 - gx;
	const ly = 1 - gy;
	const lz = 1 - gz;
	const i1x = Math.min(gx, lz);
	const i1y = Math.min(gy, lx);
	const i1z = Math.min(gz, ly);
	const i2x = Math.max(gx, lz);
	const i2y = Math.max(gy, lx);
	const i2z = Math.max(gz, ly);
	const x1x = x0x - i1x + C0;
	const x1y = x0y - i1y + C0;
	const x1z = x0z - i1z + C0;
	const x2x = x0x - i2x + C1;
	const x2y = x0y - i2y + C1;
	const x2z = x0z - i2z + C1;
	const x3x = x0x - .5;
	const x3y = x0y - .5;
	const x3z = x0z - .5;
	ix = mod289(ix);
	iy = mod289(iy);
	iz = mod289(iz);
	const pz = [
		iz,
		iz + i1z,
		iz + i2z,
		iz + 1
	].map(permute);
	const py = [
		iy,
		iy + i1y,
		iy + i2y,
		iy + 1
	].map((v, k) => permute(pz[k] + v));
	const p = [
		ix,
		ix + i1x,
		ix + i2x,
		ix + 1
	].map((v, k) => permute(py[k] + v));
	const n_ = Math.fround(.142857142857);
	const nsx = n_ * 2 - 0;
	const nsy = n_ * .5 - 1;
	const nsz = n_ * 1 - 0;
	const g = [];
	for (let k = 0; k < 4; k++) {
		const j = p[k] - 49 * Math.floor(p[k] * nsz * nsz);
		const x_ = Math.floor(j * nsz);
		const y_ = Math.floor(j - 7 * x_);
		const x = x_ * nsx + nsy;
		const y = y_ * nsx + nsy;
		const h = 1 - Math.abs(x) - Math.abs(y);
		const sx = Math.floor(x) * 2 + 1;
		const sy = Math.floor(y) * 2 + 1;
		const sh = h <= 0 ? -1 : 0;
		let gxk = x + sx * sh;
		let gyk = y + sy * sh;
		let gzk = h;
		const norm2 = taylorInvSqrt(gxk * gxk + gyk * gyk + gzk * gzk);
		gxk *= norm2;
		gyk *= norm2;
		gzk *= norm2;
		g.push([
			gxk,
			gyk,
			gzk
		]);
	}
	const xs = [
		[
			x0x,
			x0y,
			x0z
		],
		[
			x1x,
			x1y,
			x1z
		],
		[
			x2x,
			x2y,
			x2z
		],
		[
			x3x,
			x3y,
			x3z
		]
	];
	let sum = 0;
	for (let k = 0; k < 4; k++) {
		const [a, b, c] = xs[k];
		let m = Math.max(.6 - (a * a + b * b + c * c), 0);
		m *= m;
		sum += m * m * (g[k][0] * a + g[k][1] * b + g[k][2] * c);
	}
	return 42 * sum;
}
/*! Clay births: how a lane's sub-orb is born from the jarvis orb's own surface, and how it goes back.
*  Original to lanes-kit (MIT, Kevin Rajan). The orb it deforms is TheStack-ai/jarvis-orb (MIT, see ./LICENSE):
*  the birth is written as extra terms in that orb's own vertex displacement, on top of its simplex noise, so
*  the lobe, the neck and the newborn are the same material, noise and bloom as the orb.
*
*  A birth, in time order (all closed form in t, so any frame can be drawn on its own):
*   1. pick:   the birth direction and moment come from the orb's own field. The shader's noise is sampled over
*              the screen-plane rim near the lane's orbit entry angle and over the next ~half second; the birth
*              goes where (and when) the surface is already extruding most, so it reads as a wave that keeps going.
*              Lanes that spin up close together take successive pulses (PULSE_GAP apart), never all at once.
*   2. bulge:  a cosine-cap lobe grows out of that noisy surface (the noise rides on it).
*   3. neck:   the cap is remapped onto a head + neck surface of revolution: the head moves out, the neck thins.
*   4. snap:   the head becomes the sub-orb (same place, size, noise field, stretch and colours at that instant);
*              the main orb's stub snaps back, dents and wobbles, a ripple runs round the surface and a few
*              motes shed at the neck.
*   5. clay:   the newborn starts stretched along its velocity, wobbles on a damped spring, and is pulled onto its
*              ring along a curved, decelerating polar path (its own noise on all along).
*  A retire is the same played backwards: drawn in along its orbit, it touches at the neck distance, becomes a
*  head on the surface again, sinks into a bump and smooths out (with the ripple).
*/
var R0 = .75;
var FREQ = 1.8;
var SPEED = .3;
var CLAY = Object.freeze({
	fast: {
		grow: .45,
		neck: .15,
		e0: 1.5,
		v0: 7.5,
		w: 8.5,
		z: 5.3,
		wa: 4.6,
		za: 3,
		wob: 17,
		zw: 5,
		into: .6
	},
	small: {
		grow: .53,
		neck: .21,
		e0: 1.42,
		v0: 6,
		w: 7.2,
		z: 4.5,
		wa: 3.8,
		za: 2.6,
		wob: 15,
		zw: 4.4,
		into: .7
	},
	large: {
		grow: .58,
		neck: .27,
		e0: 1.3,
		v0: 4.6,
		w: 6,
		z: 3.7,
		wa: 3.1,
		za: 2.2,
		wob: 12,
		zw: 3.8,
		into: .8
	},
	council: {
		grow: .62,
		neck: .3,
		e0: 1.26,
		v0: 4.2,
		w: 5.6,
		z: 3.5,
		wa: 2.9,
		za: 2.1,
		wob: 11,
		zw: 3.6,
		into: .85
	},
	agent: {
		grow: .64,
		neck: .32,
		e0: 1.24,
		v0: 4,
		w: 5.4,
		z: 3.4,
		wa: 2.8,
		za: 2,
		wob: 10,
		zw: 3.4,
		into: .9
	}
});
var clayOf = (role) => CLAY[role] ?? CLAY.small;
var PULSE_GAP = .42;
var SNAP_GAP = .3;
var PULSE_WIN = .4;
var SEARCH = 70 * Math.PI / 180;
var CAP = .55;
var HEAD_NOISE = .45;
var RH_SNAP = .78;
var NECK_E = 1.15;
var STUB_TAU = .045;
var DENT = .065;
var REACH = .17;
var LEAD = .07;
var DRAW = 2.4;
var RIPPLE = .028;
var AFTER = .95;
var MERGE_K = .72;
var CURL = .45;
var MAX_LOBES = 6;
var clamp012 = (x) => x < 0 ? 0 : x > 1 ? 1 : x;
var smooth = (a, b, x) => {
	const k = clamp012((x - a) / (b - a));
	return k * k * (3 - 2 * k);
};
var easeIn = (x) => {
	x = clamp012(x);
	return x * x * x;
};
var easeInOut = (x) => {
	x = clamp012(x);
	return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};
var wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
var spinAt = (t) => ({
	rotY: t * .06,
	rotX: Math.sin(t * .03) * .05
});
function toObj([x, y, z], rotX, rotY) {
	const cx = Math.cos(rotX), sx = Math.sin(rotX), cy = Math.cos(rotY), sy = Math.sin(rotY);
	const vy = cx * y + sx * z;
	const vz = -sx * y + cx * z;
	return [
		cy * x - sy * vz,
		vy,
		sy * x + cy * vz
	];
}
function surfaceNoise(d, t, spin = spinAt(t)) {
	const o = toObj(d, spin.rotX, spin.rotY);
	return snoise(o[0] * R0 * FREQ + t * SPEED, o[1] * R0 * FREQ + t * SPEED, o[2] * R0 * FREQ + t * SPEED);
}
var dirOf = (a) => [
	Math.cos(a),
	Math.sin(a),
	0
];
var worldAngle = (theta) => theta - Math.PI / 2;
var memo = /* @__PURE__ */ new Map();
function birthPick(lo, entry) {
	const key2 = `${lo.toFixed(6)}|${entry.toFixed(6)}`;
	const hit = memo.get(key2);
	if (hit) return hit;
	let best = null;
	const NA = 28;
	const NT = 15;
	for (let j = 0; j <= NT; j++) {
		const tb = lo + PULSE_WIN * j / NT;
		const spin = spinAt(tb);
		for (let i = 0; i <= NA; i++) {
			const off = -SEARCH + 2 * SEARCH * i / NA;
			const a = entry + off;
			const n3 = surfaceNoise(dirOf(a), tb, spin);
			const score = n3 - .3 * (off / SEARCH) ** 2 - .22 * (j / NT);
			if (!best || score > best.score + 1e-12) best = {
				score,
				tb,
				angle: wrap(a),
				peak: n3
			};
		}
	}
	const out = {
		tb: best.tb,
		angle: best.angle,
		peak: best.peak
	};
	if (memo.size > 512) memo.delete(memo.keys().next().value);
	memo.set(key2, out);
	return out;
}
function birthPlans(lanes2) {
	const order = lanes2.map((l, i) => i).filter((i) => lanes2[i].since != null).sort((a, b) => lanes2[a].since - lanes2[b].since || a - b);
	const out = lanes2.map(() => null);
	let prev = -1e400;
	let prevSnap = -1e400;
	for (const i of order) {
		out[i] = birthPick(Math.max(lanes2[i].since, prev + PULSE_GAP, prevSnap + SNAP_GAP - snapAfter(lanes2[i].role)), lanes2[i].entry);
		prev = out[i].tb;
		prevSnap = out[i].tb + snapAfter(lanes2[i].role);
	}
	return out;
}
function springTo(tau, w, z, v0 = 0) {
	if (tau <= 0) return 0;
	const wd = Math.sqrt(Math.max(1e-6, w * w - z * z));
	return 1 - Math.exp(-z * tau) * (Math.cos(wd * tau) + (z - v0) / wd * Math.sin(wd * tau));
}
function lobeAt(tau, c, rb, rhS, Dsnap) {
	const G2 = c.grow;
	const N = c.neck;
	if (tau < 0) return null;
	if (tau < G2 + N) {
		const g = clamp012(tau / G2);
		const nn = clamp012((tau - G2) / N);
		const out = 2 * rhS * (.45 * easeInOut(g) + .55 * g);
		const rh = rhS * (.7 + .3 * g);
		const e = 1 + (NECK_E - 1) * easeIn(nn);
		return {
			snapped: false,
			D: nn > 0 ? rb + rhS + (Dsnap - rb - rhS) * (.22 * nn + .78 * easeIn(nn)) : rb + out - rh,
			rh,
			rn: rh * (.95 - .8 * Math.pow(nn, 1.6)),
			e,
			Ab: out,
			kN: smooth(.45, 1, g),
			cap: CAP * (.82 + .18 * g)
		};
	}
	return { snapped: true };
}
var snapAfter = (role) => clayOf(role).grow + clayOf(role).neck;
function dsnapOf(rb, rhS, clear) {
	const tipMax = clear - .035;
	return Math.max(rb + rhS * 1.5, Math.min(rb + rhS * 2.6, tipMax - rhS * NECK_E));
}
var HIDDEN = Object.freeze({
	visible: false,
	x: 0,
	y: 0,
	r: 0,
	e: 1,
	axis: [1, 0],
	hand: 1,
	motes: [],
	wakeK: 0,
	field: null
});
function clayPose(q, ctx) {
	const c = clayOf(q.role);
	const t = ctx.t;
	const rhS = q.rFinal * RH_SNAP;
	const S = c.grow + c.neck;
	const bodyAt = (d2, tt, sc, ds) => (R0 + surfaceNoise(d2, tt) * ds) * sc;
	const settled = {
		visible: true,
		x: q.ring * Math.cos(q.alpha) + q.tug[0],
		y: q.ring * Math.sin(q.alpha) + q.tug[1],
		r: q.rFinal,
		e: 1,
		axis: [1, 0],
		hand: 0,
		motes: [],
		wakeK: 1,
		field: null
	};
	if (q.retireAge != null && q.retireAge >= 0) {
		const ra = q.retireAge;
		const Tin = c.into;
		const spiral = (x) => Math.PI * easeInOut(clamp012(x / .9));
		const lap = q.alpha - spiral(ra);
		const curlIn = (x) => CURL * .8 * Math.sign(q.omega || 1) * easeInOut(x);
		const aTouch = lap + q.omega * (Tin - ra) + curlIn(1);
		const d2 = dirOf(aTouch);
		const rb = bodyAt(d2, t, ctx.scale, ctx.disp);
		const Ds2 = dsnapOf(rb, rhS, ctx.clear);
		if (ra < Tin) {
			const x = ra / Tin;
			const rho = q.ring + (Ds2 - q.ring) * Math.pow(x, DRAW);
			const a = lap + curlIn(x);
			const r4 = q.rFinal + (rhS - q.rFinal) * smooth(.3, 1, x);
			const e2 = 1 + (NECK_E - 1) * smooth(.4, 1, x) + .12 * Math.sin(Math.PI * x);
			const hand2 = smooth(Tin - .3, Tin, ra);
			const vr = (Ds2 - q.ring) * DRAW * Math.pow(x, DRAW - 1) / Tin;
			const vx = Math.cos(a) * vr - Math.sin(a) * q.omega * rho;
			const vy = Math.sin(a) * vr + Math.cos(a) * q.omega * rho;
			const vl2 = Math.hypot(vx, vy) || 1;
			const px2 = rho * Math.cos(a), py2 = rho * Math.sin(a);
			let reach = null;
			if (Tin - ra < REACH + LEAD) {
				const rbR = bodyAt(d2, t, ctx.scale, ctx.disp);
				const dReach = dirOf(aTouch + wrap(a - aTouch) * clamp012((Tin - ra) / (REACH + LEAD)));
				const S0 = stubAt(Math.max(0, Tin - ra - LEAD), rbR, Ds2, rhS);
				reach = S0.L ? {
					...lobeUniform(dReach, S0.L, ctx, null),
					m: S0.m
				} : null;
			}
			return {
				lobe: reach,
				sub: {
					visible: true,
					x: px2,
					y: py2,
					r: r4,
					e: e2,
					axis: [vx / vl2, vy / vl2],
					hand: hand2,
					motes: [],
					wakeK: 1 - smooth(0, .5, x),
					field: {
						c: [
							px2,
							py2,
							0
						],
						rot: {
							rotX: ctx.rotX,
							rotY: ctx.rotY
						},
						scale: ctx.scale,
						rh: r4
					}
				}
			};
		}
		const after2 = ra - Tin;
		const M = MERGE_K * S;
		if (after2 > M + AFTER) return {
			lobe: null,
			sub: HIDDEN
		};
		const tauB = S * (1 - after2 / M);
		return {
			lobe: lobeUniform(d2, tauB > 0 ? lobeAt(Math.min(tauB, S - 1e-6), c, rb, rhS, Ds2) : null, ctx, {
				dentA: -DENT * .6 * Math.exp(-5 * after2) * Math.sin(13 * after2),
				rippleA: RIPPLE * smooth(0, .05, after2) * Math.exp(-2.4 * after2),
				rippleAge: after2
			}),
			sub: {
				...HIDDEN,
				motes: motesAt(d2, rb, Ds2, rhS, after2, q.seed + 7)
			}
		};
	}
	if (q.plan == null || q.born == null) return {
		lobe: null,
		sub: settled
	};
	const tau = t - q.plan.tb;
	const d = dirOf(q.plan.angle);
	if (tau < S) {
		if (tau < 0) return {
			lobe: null,
			sub: HIDDEN
		};
		const rb = bodyAt(d, t, ctx.scale, ctx.disp);
		return {
			lobe: lobeUniform(d, lobeAt(tau, c, rb, rhS, dsnapOf(rb, rhS, ctx.clear)), ctx, null),
			sub: HIDDEN
		};
	}
	const ts = q.plan.tb + S;
	const after = t - ts;
	if (after > 4) return {
		lobe: null,
		sub: settled
	};
	const scS = ctx.scaleAt(ts);
	const rbS = bodyAt(d, ts, scS, ctx.dispAt(ts));
	const Ds = dsnapOf(rbS, rhS, ctx.clear);
	const d0 = wrap(q.alpha - q.omega * after - q.plan.angle);
	const path = (u) => {
		const kr = springTo(u, c.w, c.z, c.v0);
		const ka = springTo(u, c.wa, c.za, 0);
		const curl = CURL * Math.sign(q.omega || 1) * clamp012(kr) * Math.exp(-c.za * u);
		const ang = q.plan.angle + (d0 + q.omega * u) * ka + curl;
		const rho = Ds + (q.ring - Ds) * kr;
		return [rho * Math.cos(ang), rho * Math.sin(ang)];
	};
	const arrive = smooth(.4, 1.4, after);
	const [px, py] = path(after);
	const [qx, qy] = path(after + .001);
	const vl = Math.hypot(qx - px, qy - py);
	const axis = vl > 1e-9 ? [(qx - px) / vl, (qy - py) / vl] : [d[0], d[1]];
	const wobC = Math.cos(c.wob * after);
	const e = 1 + (c.e0 - 1) * Math.exp(-c.zw * after) * (wobC < 0 ? .7 * wobC : wobC) + (NECK_E - c.e0) * Math.exp(-after / .02);
	const r = rhS + (q.rFinal - rhS) * springTo(after, c.w * .9, c.z, 0);
	const hand = 1 - smooth(0, .7, after);
	let lobe = null;
	if (after < AFTER) {
		const { L: L2, m } = stubAt(after, bodyAt(d, t, ctx.scale, ctx.disp), Ds, rhS);
		lobe = {
			...lobeUniform(d, L2, ctx, {
				dentA: -DENT * Math.exp(-c.zw * .9 * after) * Math.sin(c.wob * .8 * after + .6) * smooth(0, .03, after),
				rippleA: RIPPLE * Math.exp(-2.4 * after),
				rippleAge: after
			}),
			m: L2 ? m : 0
		};
	}
	return {
		lobe,
		sub: {
			visible: true,
			x: px + q.tug[0] * arrive,
			y: py + q.tug[1] * arrive,
			r,
			e,
			axis,
			hand,
			wakeK: arrive,
			field: {
				c: [
					Ds * d[0],
					Ds * d[1],
					0
				],
				rot: spinAt(ts),
				scale: scS,
				rh: rhS
			},
			motes: motesAt(d, rbS, Ds, rhS, after, q.seed)
		}
	};
}
function stubAt(after, rb, Ds, rhS) {
	const rnS = rhS * .15;
	const tip = Math.max(rnS * 1.8, rhS * .32);
	const junction = Ds - rhS * NECK_E * .6;
	const E = Math.exp(-after / STUB_TAU);
	const Dst = rb + (junction - rb) * E - tip * 1.4 * (1 - E);
	const m = clamp012((Dst + tip - rb) / tip);
	return {
		L: m > 0 ? {
			snapped: false,
			D: Dst,
			rh: tip,
			rn: rnS,
			e: 1,
			Ab: Math.max(0, Dst + tip - rb),
			kN: 1,
			cap: CAP
		} : null,
		m
	};
}
function retireTrack(role, age, ring, clear) {
	const x = clamp012(age / clayOf(role).into);
	const touch = Math.min(1, .9 * clear / Math.max(ring, 1e-6));
	return {
		k: 1 - Math.pow(x, DRAW) * (1 - touch),
		a: 1 - smooth(.7, 1, x)
	};
}
function motesAt(d, rb, Ds, rhS, after, seed) {
	if (after < 0 || after > 1.2) return [];
	const out = [];
	const base = rb + Math.max(0, Ds - rhS * NECK_E - rb) * .5;
	let s = Math.floor(Math.abs(seed) * 1e3) + 99991 >>> 0;
	const rnd = () => {
		s = Math.imul(s, 1664525) + 0x3c6ef35f >>> 0;
		return s / 4294967296;
	};
	const k = (1 - Math.exp(-4 * after)) / 4;
	for (let j = 0; j < 9; j++) {
		const a = Math.atan2(d[1], d[0]) + (rnd() - .5) * 2.4;
		const sp = .25 + rnd() * .55;
		const side = (rnd() - .5) * .06;
		out.push({
			x: d[0] * base - d[1] * side + Math.cos(a) * sp * k,
			y: d[1] * base + d[0] * side + Math.sin(a) * sp * k,
			a: .85 * Math.exp(-3.2 * after) * smooth(0, .04, after),
			size: .6 + rnd() * .5
		});
	}
	return out;
}
function lobeUniform(dWorld, L2, ctx, rec) {
	const d = toObj(dWorld, ctx.rotX, ctx.rotY);
	const k = 1 / ctx.scale;
	const live = L2 && !L2.snapped;
	return {
		d,
		m: L2 ? 1 : 0,
		D: live ? L2.D * k : 0,
		rh: live ? L2.rh * k : 0,
		rn: live ? L2.rn * k : 0,
		e: live ? L2.e : 1,
		cap: L2 ? L2.cap : CAP,
		kN: live ? L2.kN : 0,
		Ab: L2 ? L2.Ab * k : 0,
		headDisp: ctx.disp * HEAD_NOISE,
		dentA: rec ? rec.dentA * k : 0,
		dentCap: .5,
		rippleA: rec ? rec.rippleA * k : 0,
		rippleAge: rec ? rec.rippleAge : 0
	};
}
/*! Jarvis orb vector drawing: the same orb as the WebGL scene, posed from the same frame object, drawn as SVG. It is
*  what renders where there is no WebGL (node, tests, a locked-down browser), and it is pure: (frame, look) ->
*  markup. The silhouette is the shader's own: the same simplex noise (./noise.js) displaces the rim of the
*  rotated sphere. The fill approximates the fragment shader (gradient + iridescent bands + fresnel rim) with SVG
*  gradients; it is not pixel-equal. Based on TheStack-ai/jarvis-orb (MIT, Copyright (c) 2026 thestack-ai, see ./LICENSE). */
var HALF_VIEW = 1.8;
var ORB_R = .75;
var RIM_STEPS = 96;
var lin = (v) => v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4);
var enc = (v) => v <= .0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - .055;
var aces = (v) => {
	const x = v * .7 / .6;
	return Math.max(0, Math.min(1, x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14)));
};
var raw = true;
var toLin = (rgb2) => raw ? rgb2 : rgb2.map(lin);
var out3 = (rgb2) => raw ? rgb2 : rgb2.map((v) => enc(aces(v)));
var byte = (v) => Math.round(Math.max(0, Math.min(1, v)) * 255);
var css = (rgb2) => "#" + rgb2.map((v) => byte(v).toString(16).padStart(2, "0")).join("");
function rot(v, ax, ay) {
	let [x, y, z] = v;
	const x1 = x * Math.cos(ay) + z * Math.sin(ay);
	const z1 = -x * Math.sin(ay) + z * Math.cos(ay);
	x = x1;
	z = z1;
	const y2 = y * Math.cos(ax) - z * Math.sin(ax);
	const z2 = y * Math.sin(ax) + z * Math.cos(ax);
	return [
		x,
		y2,
		z2
	];
}
function unrot(v, ax, ay) {
	let [x, y, z] = v;
	const y1 = y * Math.cos(-ax) - z * Math.sin(-ax);
	const z1 = y * Math.sin(-ax) + z * Math.cos(-ax);
	y = y1;
	z = z1;
	return [
		x * Math.cos(-ay) + z * Math.sin(-ay),
		y,
		-x * Math.sin(-ay) + z * Math.cos(-ay)
	];
}
function rimPath(r, disp, scale, t, ax, ay, map, ox = 0, oy = 0) {
	let d = "";
	for (let i = 0; i <= RIM_STEPS; i++) {
		const a = i / RIM_STEPS * Math.PI * 2;
		const dir = [
			Math.cos(a),
			Math.sin(a),
			0
		];
		const o = unrot(dir, ax, ay).map((v) => v * r);
		const rr = (r + snoise(o[0] * ORIGINAL.noise.freq + t * ORIGINAL.noise.speed, o[1] * ORIGINAL.noise.freq + t * ORIGINAL.noise.speed, o[2] * ORIGINAL.noise.freq + t * ORIGINAL.noise.speed) * disp) * scale;
		const [x, y] = map(ox + dir[0] * rr, oy + dir[1] * rr);
		d += `${i ? "L" : "M"}${n(x)} ${n(y)}`;
	}
	return d + "Z";
}
function shade(p, f, col, look) {
	const len = Math.hypot(p[0], p[1], p[2]) || 1;
	const nrm = p.map((v) => v / len);
	const vd = [
		-p[0],
		-p[1],
		3 - p[2]
	];
	const vl = Math.hypot(vd[0], vd[1], vd[2]);
	const fresnel = Math.pow(1 - Math.max((vd[0] * nrm[0] + vd[1] * nrm[1] + vd[2] * nrm[2]) / vl, 0), 2);
	const gradient = (p[1] + 1) * .5;
	const c1 = toLin(col.color1);
	const c2 = toLin(col.color2);
	const al = toLin(col.alert);
	let base = c1.map((v, i) => v + (c2[i] - v) * gradient);
	base = base.map((v, i) => v + (al[i] - v) * f.alertMix);
	const phase2 = (p[1] * 4 + p[0] * look.iriX) * look.iriFreq + f.t * ORIGINAL.iri.speed;
	const ib = fresnel * look.iriFresnel + look.iriBase;
	const g = toLin(col.glow).map((v) => v * fresnel * glowOf(f, look));
	const calm = 1 - f.alertMix * look.alertCalm;
	return out3([
		base[0] + (g[0] + Math.sin(phase2) * ib) * calm,
		base[1] + (g[1] + Math.sin(phase2 + 2.094) * ib) * calm,
		base[2] + (g[2] + Math.sin(phase2 + 4.189) * ib) * calm
	]);
}
function vectorMarks2(f, look, o) {
	const { cx, cy, L: L2, id } = o;
	raw = look.pipeline === "raw";
	const k = L2 / 2 / (o.half ?? HALF_VIEW);
	const map = (x, y) => [cx + x * k, cy - y * k];
	const col = colorsOf(f, look);
	const glow = toLin(col.glow);
	const out = [];
	const drawn = drawnOf(f, look);
	const disp = drawn.displacement;
	const size = drawn.scale / f.scale;
	const bloomA = Math.min(.9, f.bloom * look.bloom * 1.6);
	const dv = rot([
		.6,
		.8,
		0
	], f.rotX, f.rotY);
	const len = Math.hypot(dv[0], dv[1]) || 1;
	const ux = dv[0] / len;
	const uy = dv[1] / len;
	const R2 = ORB_R * f.scale * size;
	const stops = [];
	for (let i = 0; i <= 12; i++) {
		const s = -1 + i / 12 * 2;
		const p = unrot([
			ux * s * R2 / f.scale,
			uy * s * R2 / f.scale,
			Math.sqrt(Math.max(0, 1 - s * s)) * ORB_R
		], f.rotX, f.rotY);
		stops.push(`<stop offset="${n2(i / 12)}" stop-color="${css(shade(p, f, col, look))}"/>`);
	}
	const [x1, y1] = map(-ux * R2, -uy * R2);
	const [x2, y2] = map(ux * R2, uy * R2);
	out.push(`<defs><linearGradient id="${id}b" gradientUnits="userSpaceOnUse" x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}">${stops.join("")}</linearGradient><radialGradient id="${id}r" gradientUnits="userSpaceOnUse" cx="${n(cx)}" cy="${n(cy)}" r="${n(R2 * k * 1.12)}"><stop offset="0.55" stop-color="${css(glow)}" stop-opacity="0"/><stop offset="1" stop-color="${css(glow)}" stop-opacity="${n2(Math.min(1, glowOf(f, look) * .9))}"/></radialGradient><radialGradient id="${id}h" gradientUnits="userSpaceOnUse" cx="${n(cx)}" cy="${n(cy)}" r="${n(R2 * k * 1.7)}"><stop offset="0.45" stop-color="${css(glow)}" stop-opacity="${n2(bloomA * .5)}"/><stop offset="1" stop-color="${css(glow)}" stop-opacity="0"/></radialGradient></defs>`);
	out.push(`<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(R2 * k * 1.7)}" fill="url(#${id}h)"/>`);
	const mote = css(glow);
	for (let i = 0; i < AMBIENT.length; i++) {
		const [x, y, z] = ambientAt(i, f.t);
		const [sx, sy] = map(x * (CAM / (CAM - z)), y * (CAM / (CAM - z)));
		out.push(`<circle cx="${n(sx)}" cy="${n(sy)}" r="${n2(Math.max(.35, look.dust * k * .9))}" fill="${mote}" fill-opacity="${n2(look.dustOpacity)}"/>`);
	}
	const rim = rimPath(ORB_R, disp, drawn.scale, f.t, f.rotX, f.rotY, map);
	out.push(`<path d="${rim}" fill="url(#${id}b)" fill-opacity="${n2(look.alpha)}"/>`, `<path d="${rim}" fill="url(#${id}r)"/>`);
	for (const s of f.subs) {
		const p = rimPath(.2, .06, s.s, f.t, f.rotX, f.rotY, map, s.x, s.y);
		out.push(`<path d="${p}" fill="url(#${id}b)" fill-opacity="${n2(look.alpha)}"/>`);
	}
	(o.subs ?? []).forEach((s, i) => {
		for (const q of s.wake) {
			if (q.a < .01) continue;
			const [wx, wy] = map(q.x, q.y);
			out.push(`<circle cx="${n(wx)}" cy="${n(wy)}" r="${n2(Math.max(.4, look.dust * k * .9 * (.6 + q.size)))}" fill="${css(toLin(s.glowColor))}" fill-opacity="${n2(Math.min(1, q.a))}"/>`);
		}
		if (s.s <= 1e-4 || s.alpha <= .003) return;
		const [sx, sy] = map(s.x, s.y);
		const sr = .2 * s.s * k;
		const sf = {
			...f,
			t: f.t + s.phase,
			alertMix: s.alertMix,
			glow: s.glow
		};
		const sc = {
			color1: s.color1,
			color2: s.color2,
			glow: s.glowColor,
			alert: s.alert
		};
		const mid = shade([
			0,
			0,
			.2
		], sf, sc, look);
		const top = shade([
			0,
			.2,
			0
		], sf, sc, look);
		out.push(`<defs><radialGradient id="${id}s${i}" gradientUnits="userSpaceOnUse" cx="${n(sx)}" cy="${n(sy - sr * .2)}" r="${n(sr * 1.15)}"><stop offset="0.3" stop-color="${css(mid)}"/><stop offset="1" stop-color="${css(top)}"/></radialGradient></defs>`, `<path d="${rimPath(.2, s.displacement, s.s, f.t + s.phase, 0, 0, map, s.x, s.y)}" fill="url(#${id}s${i})" fill-opacity="${n2(look.alpha * s.alpha)}"/>`);
	});
	const pc = css(toLin([
		128 / 255,
		224 / 255,
		1
	]));
	for (const [x, y, z, a] of burstAt(f.burst)) {
		if (a < .02) continue;
		const [sx, sy] = map(x * (CAM / (CAM - z)), y * (CAM / (CAM - z)));
		out.push(`<circle cx="${n(sx)}" cy="${n(sy)}" r="${n2(Math.max(.5, look.burst * k * .6))}" fill="${pc}" fill-opacity="${n2(a)}"/>`);
	}
	return out.join("");
}
var CAM = 3;
var SPREAD = HALF_VIEW / ORB_R;
var unitsPerWorld = (size) => size / 2 / ORB_R;
function subOrbsOf(planets, size, look, ctx = null) {
	const k = unitsPerWorld(size);
	const plans = ctx && !ctx.reduce ? birthPlans(planets.map((p) => ({
		since: p.since ?? null,
		entry: worldAngle(p.entry ?? p.theta ?? 0),
		role: p.role
	}))) : planets.map(() => null);
	const lobes = [];
	const subs = planets.map((p, i) => {
		const wake = (p.wake ?? []).map((q) => ({
			x: q.x / k,
			y: -q.y / k,
			split: q.split
		}));
		if (!ctx || ctx.reduce || p.ring == null) {
			const fade = ctx?.reduce ? (p.born == null ? 1 : Math.min(1, Math.max(0, p.born / .4))) * (p.retireAge == null ? 1 : Math.max(0, 1 - p.retireAge / .4)) : null;
			const base2 = subOrbOf({
				...p,
				x: p.x / k,
				y: -p.y / k,
				wake,
				...fade != null ? {
					born: null,
					retiring: false,
					a: fade
				} : {}
			}, look);
			return fade != null ? {
				...base2,
				wake: []
			} : base2;
		}
		const base = subOrbOf({
			...p,
			x: 0,
			y: 0,
			born: null,
			retiring: false,
			a: 1,
			wake
		}, look);
		const rFinal = SUB.r * base.s;
		const c = clayPose({
			born: p.born,
			retireAge: p.retireAge,
			role: p.role,
			ring: (p.ring ?? 0) / k,
			alpha: worldAngle(p.theta ?? 0),
			omega: p.omega ?? 0,
			tug: [(p.tug?.[0] ?? 0) / k, -(p.tug?.[1] ?? 0) / k],
			rFinal,
			plan: plans[i],
			seed: (p.since ?? 0) + i * .013
		}, ctx);
		if (c.lobe) lobes.push({
			...c.lobe,
			tint: base.glowColor
		});
		const sub = c.sub;
		return {
			...base,
			x: sub.visible ? sub.x : 0,
			y: sub.visible ? sub.y : 0,
			s: sub.visible ? sub.r / SUB.r : 0,
			alpha: sub.visible ? base.alpha : 0,
			stretch: sub.e,
			axis: sub.axis,
			hand: sub.hand,
			field: sub.field,
			motes: sub.motes,
			wake: base.wake.map((q) => ({
				...q,
				a: q.a * sub.wakeK
			}))
		};
	});
	subs.lobes = lobes.slice(-MAX_LOBES);
	return subs;
}
function createJarvisAdapter({ name = "jarvis-orb", frame = null } = {}) {
	const memo3 = /* @__PURE__ */ new Map();
	return {
		name,
		ethos: "A noise-displaced, morphing iridescent blob (cyan / blue / violet bands, soft fresnel glow, bloom) with faint dust, that shows what the brain is doing: particles absorb when something is saved, a red pulse on a contradiction, a cyan flash when state changes, a violet shift while searching, shrink-and-expand when context compresses, sub-orbs when a team is dispatched. The layer maps lanes-kit events onto those reactions and adds a voice breath; it never restyles the orb. Its lanes are its own sub-orbs.",
		modeOf: (state) => `jarvis-${moodOf(state)}`,
		pad: (size) => size * (SPREAD - 1) * .5,
		/** Inside a LaneOrbit the lanes are drawn by marks() as the original's sub-orbs (see orbit.js). */
		drawsPlanets: true,
		/** The dotted track of a retiring lane follows its sub-orb in (orbit.js asks; see clay.js retireTrack). */
		retireTrack,
		clearCache: () => memo3.clear(),
		/**
		* @param {string} state call state
		* @param {number} t seconds
		* @param {{cx:number, cy:number, size:number, theme:object, reduce?:boolean, prev?:string, since?:number, fx?:object[], lanes?:object[], level?:number, planets?:object[], extent?:number}} o
		*   `planets` (from orbit.js) = the lanes to draw as sub-orbs, `extent` = the square they need (user units)
		*/
		marks(state, t, o) {
			const orbit = Array.isArray(o.planets);
			const base = lookOf(o.theme);
			const look = orbit ? {
				...base,
				size: base.size * orbitOrbSize(base, (o.clear ?? 1e400) / unitsPerWorld(o.size))
			} : base;
			const f = frameOf2(state, t, {
				prev: o.prev,
				since: o.since,
				fx: o.fx,
				lanes: o.lanes,
				reduce: o.reduce,
				level: o.level,
				planets: orbit
			});
			const L2 = orbit ? Math.max(o.extent ?? 0, o.size * SPREAD) : o.size * SPREAD;
			const half = L2 / 2 / unitsPerWorld(o.size);
			let subs = [];
			if (orbit) {
				const ev = {
					prev: o.prev,
					since: o.since,
					fx: o.fx,
					lanes: o.lanes,
					level: o.level,
					planets: true
				};
				const dm = /* @__PURE__ */ new Map();
				const drawnAt = (tt) => {
					if (!dm.has(tt)) dm.set(tt, drawnOf(frameOf2(state, tt, ev), look));
					return dm.get(tt);
				};
				const dr = drawnOf(f, look);
				const ctx = {
					t: f.t,
					scale: dr.scale,
					disp: dr.displacement,
					rotX: f.rotX,
					rotY: f.rotY,
					reduce: Boolean(o.reduce),
					clear: (o.clear ?? 1e400) / unitsPerWorld(o.size),
					scaleAt: (tt) => drawnAt(tt).scale,
					dispAt: (tt) => drawnAt(tt).displacement
				};
				subs = subOrbsOf(o.planets, o.size, look, ctx);
			}
			const lobes = subs.lobes ?? [];
			const key2 = JSON.stringify([
				f,
				subs,
				lobes,
				L2,
				o.cx,
				o.cy,
				o.theme?.name,
				o.theme?.jarvis?.look
			]);
			let body2 = memo3.get(key2);
			if (body2 === void 0) {
				const url = frame ? frame(f, look, L2, half, subs, lobes) : null;
				body2 = url ? `<image href="${url}" x="${n(o.cx - L2 / 2)}" y="${n(o.cy - L2 / 2)}" width="${n(L2)}" height="${n(L2)}" preserveAspectRatio="none"/>` : vectorMarks2(f, look, {
					cx: o.cx,
					cy: o.cy,
					L: L2,
					half,
					subs,
					id: `jv${Math.round(o.cx)}x${Math.round(o.cy)}`
				});
				if (memo3.size > 6) memo3.delete(memo3.keys().next().value);
				memo3.set(key2, body2);
			}
			return `<g data-orb="${state}" data-orb-mode="${this.modeOf(state)}" data-orb-mood="${f.mood}" data-orb-reaction="${f.reaction ?? "none"}"${orbit ? ` data-planets="sub-orbs" data-sub-orbs="${subs.filter((s) => s.s > 1e-4).length}" data-lobes="${lobes.length}"` : ""}>${body2}</g>`;
		}
	};
}
var jarvisVectorAdapter = createJarvisAdapter({ name: "jarvis-orb" });
var MOTION = {
	split: 1.2,
	decay: 6.5,
	freq: 9,
	trail: 6,
	trailDt: .06,
	pulse: 6,
	ease: .44
};
var talk = {
	name: "talk",
	label: "Talk",
	blurb: "The hermes-talk panel: dark glass, hairline borders, blue accent.",
	bg: "#101010",
	panel: "#141414",
	fg: "#f5f5f5",
	muted: "#8b8b8b",
	faint: "#2a2a2a",
	border: "#2a2a2a",
	accent: "#3b82f6",
	ok: "#22c55e",
	warn: "#f59e0b",
	bad: "#ef4444",
	info: "#38bdf8",
	lock: "#c084fc",
	orbNear: "#f5f5f5",
	orbFar: "#1c1c1c",
	orbStyle: "lines",
	glow: null,
	roles: {
		fast: "#f2b24c",
		small: "#3fc8b4",
		large: "#a98bf5",
		council: "#5aa7ff",
		agent: "#f472b6"
	},
	providers: {
		local: "#3fc8b4",
		anthropic: "#e8a27a",
		openai: "#9ae6b4",
		google: "#7aa8ff",
		groq: "#f2b24c",
		opencode: "#c4b5fd",
		multi: "#5aa7ff"
	},
	planet: "sphere",
	trackDash: "2 5",
	trailStyle: "dots",
	track: .55,
	motion: { ...MOTION }
};
var THEMES$1 = {
	talk,
	canvas: {
		...talk,
		name: "canvas",
		label: "Canvas",
		blurb: "The lanes film: navy and ice, rounded cards, and the film's own ice-orb sphere as the voice.",
		orb: "ice-orb",
		bg: "#0a2a3a",
		panel: "#0c2c3c",
		fg: "#f2f7ff",
		muted: "#8fa6ba",
		faint: "#1d4357",
		border: "#24495d",
		accent: "#9fc6ff",
		ok: "#7ccfd8",
		warn: "#e08a5e",
		bad: "#e0675a",
		info: "#cdd9ee",
		lock: "#c6b3ff",
		orbNear: "#ffffff",
		orbFar: "#123649",
		glow: {
			outer: "#9fc6ff",
			inner: "#f2f7ff",
			a: .38
		},
		roles: {
			fast: "#7ccfd8",
			small: "#a9c4f0",
			large: "#e7c08f",
			council: "#e0875a",
			agent: "#c6b3ff"
		},
		providers: {
			local: "#7ccfd8",
			anthropic: "#e7c08f",
			openai: "#a8e6cf",
			google: "#a9c4f0",
			groq: "#f0d58c",
			opencode: "#c6b3ff",
			multi: "#e0875a"
		},
		track: .38,
		motion: {
			...MOTION,
			split: 1.3,
			trail: 7
		}
	},
	dash: {
		...talk,
		name: "dash",
		label: "Dash",
		blurb: "Warm night black, champagne gold light and a cool cyan partner; slow and weighty.",
		bg: "#0c0c0a",
		panel: "#13120f",
		fg: "#ece8df",
		muted: "#a49d8f",
		faint: "#2b2820",
		border: "#2f2b22",
		accent: "#e6cd96",
		ok: "#9fdcc0",
		warn: "#f0c27a",
		bad: "#ef8a76",
		info: "#8fdcec",
		lock: "#c9b8ff",
		orbNear: "#fbf1d6",
		orbFar: "#26221a",
		glow: {
			outer: "#e6cd96",
			inner: "#fff4d8",
			a: .26
		},
		roles: {
			fast: "#f0dcae",
			small: "#8fdcec",
			large: "#e6cd96",
			council: "#c9d6ff",
			agent: "#f3b8a0"
		},
		providers: {
			local: "#8fdcec",
			anthropic: "#f0dcae",
			openai: "#bfe8d4",
			google: "#a9c8ff",
			groq: "#f6e3b4",
			opencode: "#d6c8ff",
			multi: "#e6cd96"
		},
		planet: "gem",
		trackDash: "1 4",
		track: .42,
		motion: {
			split: 1.5,
			decay: 5.2,
			freq: 7,
			trail: 9,
			trailDt: .07,
			pulse: 4,
			ease: .45
		}
	},
	glass: {
		...talk,
		name: "glass",
		label: "Glass",
		blurb: "Frosted panel over a blurred wallpaper, bright rim, soft shadow; springy.",
		bg: "#1b2440",
		panel: "#2a3557",
		fg: "#ffffff",
		muted: "#d3dbef",
		faint: "#5c6a92",
		border: "#7d8bb3",
		accent: "#ffffff",
		ok: "#8ef0c6",
		warn: "#ffd38a",
		bad: "#ff9a9a",
		info: "#a8dcff",
		lock: "#e0c8ff",
		orbNear: "#ffffff",
		orbFar: "#56638c",
		glow: {
			outer: "#ffffff",
			inner: "#dfe8ff",
			a: .3
		},
		roles: {
			fast: "#ffd98a",
			small: "#8ef0d6",
			large: "#d4b8ff",
			council: "#9fd0ff",
			agent: "#ffb3d1"
		},
		providers: {
			local: "#8ef0d6",
			anthropic: "#ffcfa8",
			openai: "#b8f5c8",
			google: "#a8c8ff",
			groq: "#ffe08a",
			opencode: "#e0c8ff",
			multi: "#9fd0ff"
		},
		planet: "glass",
		orbBackdrop: {
			color: "#141a3a",
			a: .5
		},
		trackDash: "0.1 5.5",
		track: .6,
		motion: {
			split: 1.25,
			decay: 4.2,
			freq: 11,
			trail: 6,
			trailDt: .055,
			pulse: 5,
			ease: .44
		}
	},
	terminal: {
		...talk,
		name: "terminal",
		label: "Terminal",
		blurb: "Talk in a TUI: monospace, box-drawing rail, braille orb, glyph planets; crisp, no overshoot.",
		bg: "#0a0d0b",
		panel: "#0d110e",
		fg: "#d7e3d4",
		muted: "#8a9d8d",
		faint: "#1f2a22",
		border: "#33453a",
		accent: "#87d787",
		ok: "#87d787",
		warn: "#ffd75f",
		bad: "#ff5f5f",
		info: "#5fd7ff",
		lock: "#d787ff",
		orbNear: "#d7ffd7",
		orbFar: "#2a4a33",
		orbStyle: "braille",
		roles: {
			fast: "#ffd75f",
			small: "#5fd7af",
			large: "#af87ff",
			council: "#5fafff",
			agent: "#ff87af"
		},
		providers: {
			local: "#5fd7af",
			anthropic: "#ffaf87",
			openai: "#87d787",
			google: "#5fafff",
			groq: "#ffd75f",
			opencode: "#af87ff",
			multi: "#5fafff"
		},
		planet: "glyph",
		trackDash: "1 5",
		trailStyle: "pixels",
		track: .5,
		motion: {
			split: .9,
			decay: 9,
			freq: 1e-4,
			trail: 5,
			trailDt: .05,
			pulse: 8,
			ease: .42
		}
	},
	paper: {
		...talk,
		name: "paper",
		label: "Paper",
		blurb: "Light and editorial: ink on warm paper, serif titles, hairlines, muted inks; gentle.",
		bg: "#f3eee4",
		panel: "#fbf8f1",
		fg: "#1f1c17",
		muted: "#655e52",
		faint: "#e2dacb",
		border: "#d6ccba",
		accent: "#a8452c",
		ok: "#3f7a52",
		warn: "#9a5f14",
		bad: "#a8392e",
		info: "#2f6283",
		lock: "#6a4a8c",
		orbNear: "#1f1c17",
		orbFar: "#ddd3c1",
		roles: {
			fast: "#b06f24",
			small: "#477a68",
			large: "#4f5a92",
			council: "#94475a",
			agent: "#8a5a9c"
		},
		providers: {
			local: "#477a68",
			anthropic: "#a8452c",
			openai: "#3f7a52",
			google: "#2f6283",
			groq: "#b06f24",
			opencode: "#6a4a8c",
			multi: "#94475a"
		},
		planet: "ink",
		trackDash: "",
		trailStyle: "arc",
		track: .45,
		motion: {
			split: 1.4,
			decay: 7.5,
			freq: 3,
			trail: 8,
			trailDt: .07,
			pulse: 3.5,
			ease: .45
		}
	},
	synth: {
		...talk,
		name: "synth",
		label: "Synth",
		blurb: "Neon night: magenta and cyan, glow strokes, light-streak trails; bouncy and quick.",
		bg: "#0d0221",
		panel: "#150530",
		fg: "#fdf6ff",
		muted: "#c2aee3",
		faint: "#2c1252",
		border: "#47237a",
		accent: "#ff3cac",
		ok: "#4dffc3",
		warn: "#ffc857",
		bad: "#ff4d6d",
		info: "#2de2e6",
		lock: "#c49bff",
		orbNear: "#ffffff",
		orbFar: "#5b1a8a",
		glow: {
			outer: "#ff3cac",
			inner: "#2de2e6",
			a: .34
		},
		roles: {
			fast: "#ffe066",
			small: "#2de2e6",
			large: "#ff3cac",
			council: "#9d7bff",
			agent: "#ff9e4d"
		},
		providers: {
			local: "#2de2e6",
			anthropic: "#ff9e4d",
			openai: "#4dffc3",
			google: "#6c9bff",
			groq: "#ffe066",
			opencode: "#c49bff",
			multi: "#9d7bff"
		},
		planet: "neon",
		trackDash: "3 4",
		trailStyle: "streak",
		track: .55,
		motion: {
			split: 1,
			decay: 4.5,
			freq: 13,
			trail: 10,
			trailDt: .045,
			pulse: 9,
			ease: .42
		}
	},
	jarvis: {
		...talk,
		name: "jarvis",
		label: "Jarvis",
		blurb: "Black, with the Jarvis orb's cyan, violet and mint: soft pastel rules, unhurried motion, and the morphing iridescent orb as the voice.",
		orb: "jarvis-orb",
		jarvis: {
			look: "demo",
			native: true,
			loops: true,
			alert: "#cc4466",
			alertText: "#ff8aa6"
		},
		bg: "#000000",
		panel: "#07080c",
		fg: "#eef6fb",
		muted: "#8a97ab",
		faint: "#151a24",
		border: "#1f2633",
		accent: "#4fd4ee",
		ok: "#7fe8c8",
		warn: "#ffb47a",
		bad: "#ff6a5c",
		info: "#5aa8ff",
		lock: "#a48bff",
		orbNear: "#e6f8ff",
		orbFar: "#141a2c",
		glow: {
			outer: "#4fd4ee",
			inner: "#a48bff",
			a: .22
		},
		roles: {
			fast: "#7fe8c8",
			small: "#4fd4ee",
			large: "#a48bff",
			council: "#5aa8ff",
			agent: "#ffb47a"
		},
		providers: {
			local: "#7fe8c8",
			anthropic: "#ffb47a",
			openai: "#9ef0c6",
			google: "#6fb2ff",
			groq: "#ffd68a",
			opencode: "#c2b0ff",
			multi: "#4fd4ee"
		},
		planet: "sphere",
		trackDash: "1 6",
		trailStyle: "dots",
		track: .42,
		motion: {
			split: 1.3,
			decay: 7,
			freq: 5,
			trail: 8,
			trailDt: .055,
			pulse: 4,
			ease: .45,
			mass: true,
			sagAfter: 6
		}
	}
};
Object.freeze(Object.keys(THEMES$1));
function theme(t) {
	if (!t) return talk;
	if (typeof t === "string") return THEMES$1[t] ?? talk;
	if (t.name && THEMES$1[t.name] === t) return t;
	return {
		...talk,
		...t,
		roles: {
			...talk.roles,
			...t.roles ?? {}
		},
		providers: {
			...talk.providers,
			...t.providers ?? {}
		},
		motion: {
			...MOTION,
			...t.motion ?? {}
		}
	};
}
var roleTint = (th, role) => th.roles[role] ?? th.muted;
var laneHue = (th, lane) => lane?.hue ?? (lane?.provider && th.providers?.[lane.provider]) ?? roleTint(th, lane?.role);
function stateTone(th, state) {
	switch (state) {
		case "thinking": return th.accent;
		case "answered": return th.info;
		case "verified": return th.ok;
		case "corrected": return th.warn;
		case "retrying": return th.warn;
		case "blocked": return th.lock;
		case "timeout":
		case "failed":
		case "dead": return th.bad;
		default: return th.muted;
	}
}
Object.freeze(Object.keys(ORB_MODE));
var orbAdapters = {
	"thinking-orbs": thinkingOrbsAdapter,
	"ice-orb": iceOrbAdapter,
	"jarvis-orb": jarvisVectorAdapter
};
var orbAdapter = (name, th) => orbAdapters[name ?? th?.orb ?? "thinking-orbs"] ?? thinkingOrbsAdapter;
function voiceOrbMarks(state, t, o = {}) {
	const th = theme(o.theme);
	const size = o.size ?? 64;
	return orbAdapter(o.orb, th).marks(state, t, {
		...o,
		theme: th,
		size,
		cx: o.cx ?? size / 2,
		cy: o.cy ?? size / 2
	});
}
function renderVoiceOrb(state, t, o = {}) {
	const th = theme(o.theme);
	const size = o.size ?? 64;
	const w = size + orbAdapter(o.orb, th).pad(size, th) * 2;
	return `<svg xmlns="http://www.w3.org/2000/svg" class="lk-orb" width="${n(w)}" height="${n(w)}" viewBox="0 0 ${n(w)} ${n(w)}" role="img" aria-label="voice: ${state}">` + voiceOrbMarks(state, t, {
		...o,
		cx: w / 2,
		cy: w / 2,
		size
	}) + "</svg>";
}
var ROLES = Object.freeze([
	"fast",
	"small",
	"large",
	"council",
	"agent"
]);
var LANE_STATES = Object.freeze([
	"idle",
	"thinking",
	"answered",
	"verified",
	"corrected",
	"superseded",
	"failed",
	"timeout",
	"retrying",
	"blocked",
	"retired"
]);
var CATALOG = Object.freeze({
	"qwen3-0.6b-q8": {
		label: "Qwen3 0.6B Q8",
		provider: "local",
		billing: "free",
		effort: "min"
	},
	"qwen3-1.7b": {
		label: "Qwen3 1.7B",
		provider: "local",
		billing: "free",
		effort: "min"
	},
	"qwen3.5-4b": {
		label: "Qwen3.5 4B",
		provider: "local",
		billing: "free",
		effort: "standard"
	},
	"qwen3.5-27b": {
		label: "Qwen3.5 27B",
		provider: "local",
		billing: "free",
		effort: "high"
	},
	"llama-3.1-8b-instant": {
		label: "Llama 3.1 8B",
		provider: "groq",
		billing: "free",
		effort: "min"
	},
	"claude-haiku-4-5": {
		label: "Claude Haiku 4.5",
		provider: "anthropic",
		billing: "subscription",
		effort: "min"
	},
	"claude-sonnet-5": {
		label: "Claude Sonnet 5",
		provider: "anthropic",
		billing: "subscription",
		effort: "high"
	},
	"claude-opus-5-5": {
		label: "Claude Opus 5.5",
		provider: "anthropic",
		billing: "subscription",
		effort: "high"
	},
	"gpt-5.2": {
		label: "GPT-5.2",
		provider: "openai",
		billing: "subscription",
		effort: "high"
	},
	"gpt-5-mini": {
		label: "GPT-5 mini",
		provider: "openai",
		billing: "subscription",
		effort: "standard"
	},
	"gemini-3-pro": {
		label: "Gemini 3 Pro",
		provider: "google",
		billing: "subscription",
		effort: "high"
	},
	"gemini-3-flash": {
		label: "Gemini 3 Flash",
		provider: "google",
		billing: "free",
		effort: "min"
	},
	"deepseek-v4.1-flash-free": {
		label: "DeepSeek V4.1 Flash",
		provider: "opencode",
		billing: "free",
		effort: "standard"
	},
	"socratic-council": {
		label: "Socratic council",
		provider: "multi",
		billing: "subscription",
		effort: "max"
	},
	"coding-agent": {
		label: "Coding agent",
		provider: "anthropic",
		billing: "subscription",
		effort: "max"
	}
});
var EFFORT_PIPS = Object.freeze({
	min: 1,
	standard: 2,
	high: 3,
	max: 4
});
function inferRole(name, role) {
	if (role && ROLES.includes(role)) return role;
	const m = /fast|small|large|council|agent/i.exec(String(name ?? ""));
	return m ? m[0].toLowerCase() : "small";
}
var laneStateOf = (s) => s === "dead" ? "failed" : LANE_STATES.includes(s) ? s : "idle";
var PINNED = /* @__PURE__ */ new Set([
	"thinking",
	"failed",
	"timeout",
	"retrying",
	"blocked",
	"retired"
]);
var isLaneStatus = (x) => Boolean(x) && Array.isArray(x.lanes) && ("session_id" in x || "open" in x || "revision" in x);
function describe(cfg) {
	const known = CATALOG[cfg.model] ?? {};
	return {
		label: cfg.label ?? known.label ?? cfg.model ?? cfg.id,
		provider: cfg.provider ?? known.provider ?? null,
		billing: cfg.billing ?? known.billing ?? null,
		effort: cfg.effort ?? known.effort ?? null
	};
}
function normalize(input, config = []) {
	const src = input ?? {};
	if (isLaneStatus(src)) return fromLaneStatus(src);
	const entries = Array.isArray(src.entries) ? src.entries : [];
	const states = src.lanes && typeof src.lanes === "object" && !Array.isArray(src.lanes) ? src.lanes : {};
	const models = src.models && typeof src.models === "object" ? src.models : {};
	const blocked = Array.isArray(src.blocked) ? src.blocked : [];
	const cfgs = Array.isArray(config) ? config : [];
	const ids = [
		...cfgs.map((c) => String(c.id ?? c.author)),
		...Object.keys(states),
		...entries.map((e) => String(e.author))
	];
	const seen = /* @__PURE__ */ new Set();
	const lanes2 = [];
	for (const id of ids) {
		if (!id || id === "undefined" || seen.has(id)) continue;
		seen.add(id);
		const base = cfgs.find((c) => String(c.id ?? c.author) === id) ?? { id };
		const cfg = models[id] && models[id] !== base.model ? {
			id,
			role: base.role,
			model: models[id],
			since: base.since
		} : base;
		const own = entries.filter((e) => String(e.author) === id);
		const checked = entries.filter((e) => e.verified_by != null && String(e.verified_by) === id);
		const last = own[own.length - 1];
		const lastCheck = checked[checked.length - 1];
		const raw2 = states[id];
		let state = raw2 ? laneStateOf(raw2) : "idle";
		let text = null;
		let entryId = null;
		let kind = null;
		let progress = null;
		let to = null;
		const latest = lastCheck && (!last || (lastCheck.updated ?? 0) > (last.updated ?? 0)) ? lastCheck : last;
		if (latest) {
			text = latest.text;
			entryId = latest.id;
			kind = latest === last ? latest.kind ?? "answer" : "answer";
			if (kind === "meta") to = latest.to ?? null;
			if (!PINNED.has(state)) state = latest === lastCheck && latest !== last ? "verified" : latest.status === "verified" ? "verified" : latest.status === "corrected" ? "corrected" : "answered";
		}
		const prog2 = own.filter((e) => e.kind === "progress").pop();
		if (prog2) progress = Number(prog2.progress ?? 0);
		const block = blocked.filter((b) => String(b.author) === id).pop();
		lanes2.push({
			id,
			role: inferRole(id, cfg.role),
			model: cfg.model ?? null,
			...describe(cfg),
			state,
			text,
			entryId,
			kind,
			to,
			progress,
			note: block ? block.reason ?? "blocked by the privacy filter" : null,
			since: base.since,
			away: Boolean(base.away)
		});
	}
	return {
		epoch: Number(src.epoch ?? 0),
		entries,
		lanes: lanes2,
		open: true,
		council: src.council ?? null
	};
}
function fromLaneStatus(src) {
	const lanes2 = src.lanes.map((l, i) => {
		const id = l.id ?? `${l.role}:${l.model ?? i}`;
		const cfg = {
			id,
			role: l.role,
			model: l.resolved ?? l.model
		};
		return {
			id,
			role: inferRole(id, l.role),
			model: cfg.model,
			...describe(cfg),
			state: laneStateOf(l.state),
			text: l.state === "dead" ? l.error ?? "not answering" : l.entry?.text ?? (l.researching ? `Working on \u201C${l.researching}\u201D` : null),
			entryId: null,
			kind: null,
			to: null,
			progress: null,
			note: null,
			since: void 0,
			away: false
		};
	});
	return {
		epoch: Number(src.epoch ?? 0),
		entries: [],
		lanes: lanes2,
		open: src.open !== false,
		council: null
	};
}
var FX_DUR = Object.freeze({
	spawn: .6,
	packet: .75,
	verify: 1.4,
	correct: 1.2,
	escalate: 1,
	verdict: 1,
	bump: .9,
	refused: 1.2,
	error: .9,
	retry: .9,
	rebind: .9,
	retire: 1,
	block: 1.2,
	conflict: 1,
	think: .45,
	progress: .75,
	"council-start": .9,
	"council-round": 1,
	"council-verdict": 1,
	"council-close": .6
});
var LANE_FX = {
	timeout: "error",
	failed: "error",
	retrying: "retry",
	blocked: "block",
	retired: "retire",
	thinking: "think"
};
function fxFromReads(prev, next, at) {
	const out = [];
	const p = prev ?? {
		epoch: 0,
		entries: [],
		lanes: {},
		dropped: []
	};
	const n3 = next ?? {};
	const epoch = Number(n3.epoch ?? 0);
	const pe = new Map((p.entries ?? []).map((e) => [e.id, e]));
	const ne = new Map((n3.entries ?? []).map((e) => [e.id, e]));
	if (epoch > Number(p.epoch ?? 0)) out.push({
		kind: "bump",
		at,
		epoch,
		from: Number(p.epoch ?? 0)
	});
	for (const e of n3.entries ?? []) {
		const old = pe.get(e.id);
		if (!old) {
			const author = String(e.author);
			if (e.kind === "progress") out.push({
				kind: "progress",
				at,
				lane: author,
				epoch: e.epoch,
				progress: e.progress ?? 0
			});
			else if (e.kind === "verdict") out.push({
				kind: "verdict",
				at,
				lane: author,
				epoch: e.epoch,
				target: e.supersedes != null ? pe.get(e.supersedes)?.author ?? null : null
			});
			else if (e.supersedes != null) out.push({
				kind: "correct",
				at,
				lane: author,
				target: pe.get(e.supersedes)?.author ?? null,
				epoch: e.epoch,
				entry: e.kind ?? "answer"
			});
			else if (e.kind === "meta") out.push({
				kind: "escalate",
				at,
				lane: author,
				target: e.to ?? null,
				epoch: e.epoch
			});
			else out.push({
				kind: "packet",
				at,
				lane: author,
				epoch: e.epoch,
				entry: e.kind ?? "answer"
			});
			if (e.disputes != null) {
				const d = pe.get(e.disputes) ?? ne.get(e.disputes);
				out.push({
					kind: "conflict",
					at,
					lane: author,
					target: d ? String(d.verified_by ?? d.author) : null,
					epoch: e.epoch
				});
			}
		} else if (old.status !== "verified" && e.status === "verified") out.push({
			kind: "verify",
			at,
			lane: e.verified_by != null ? String(e.verified_by) : null,
			target: String(e.author),
			epoch: e.epoch
		});
	}
	const pd = (p.dropped ?? []).length;
	for (const d of (n3.dropped ?? []).slice(pd)) out.push({
		kind: "refused",
		at,
		lane: String(d.author),
		epoch: Number(d.epoch ?? 0),
		now: epoch
	});
	const pl = epoch > Number(p.epoch ?? 0) ? {} : p.lanes ?? {};
	for (const [id, s] of Object.entries(n3.lanes ?? {})) {
		if (pl[id] === s) continue;
		const kind = LANE_FX[s];
		if (kind) out.push({
			kind,
			at,
			lane: id,
			epoch
		});
	}
	for (const [id, m] of Object.entries(n3.models ?? {})) {
		const was = (p.models ?? {})[id];
		if (was !== m) out.push({
			kind: "rebind",
			at,
			lane: id,
			from: was ?? null,
			to: m
		});
	}
	const pc = p.council;
	const nc = n3.council;
	if (nc) {
		if (!pc || pc.id !== nc.id) out.push({
			kind: "council-start",
			at,
			id: nc.id,
			seats: nc.seats ?? [],
			rounds: nc.rounds ?? 3,
			topic: nc.topic ?? ""
		});
		if (pc && pc.id === nc.id && nc.round !== pc.round && nc.round > 0) out.push({
			kind: "council-round",
			at,
			id: nc.id,
			n: nc.round,
			of: nc.rounds
		});
		else if ((!pc || pc.id !== nc.id) && nc.round > 0) out.push({
			kind: "council-round",
			at,
			id: nc.id,
			n: nc.round,
			of: nc.rounds
		});
		if (nc.status === "verdict" && pc?.status !== "verdict") out.push({
			kind: "council-verdict",
			at,
			id: nc.id
		});
		if (nc.status === "closed" && pc?.status !== "closed") out.push({
			kind: "council-close",
			at,
			id: nc.id
		});
	}
	return out;
}
function fxFrom(reads) {
	const out = [];
	for (let i = 1; i < reads.length; i++) out.push(...fxFromReads(reads[i - 1].read, reads[i].read, reads[i].at));
	return out;
}
var MASS = Object.freeze({
	fast: .6,
	small: 1,
	large: 1.8,
	council: 3,
	agent: 3.4
});
var massOf = (role) => MASS[role] ?? 1;
var radFactor = (role) => Math.cbrt(massOf(role));
var tauM = (role) => .1 + .22 * Math.sqrt(massOf(role));
var tauEase = (role) => .18 + .07 * massOf(role);
var viscous = (u, tau) => u <= 0 ? 0 : 1 - (1 + u / tau) * Math.exp(-u / tau);
function holdAngle(role, omega, t, holds = []) {
	const tau = tauM(role);
	let a = omega * t;
	const step = (at, d) => {
		if (t > at) {
			const s = t - at;
			a += d * (s - tau * (1 - Math.exp(-s / tau)));
		}
	};
	for (const [h0, h1] of holds) {
		step(h0, -omega);
		if (h1 != null) step(h1, omega);
	}
	return a;
}
var SAG = Object.freeze({
	g: .035,
	tau: 2.5,
	cap: 6.72,
	droop: .9,
	after: 6
});
function sag(role, idle, R2, after = SAG.after) {
	const k = 1 - Math.exp(-Math.max(0, idle - after) / SAG.tau);
	return {
		dr: -Math.min(SAG.cap, R2 * SAG.g * Math.sqrt(massOf(role))) * k,
		dy: SAG.droop * massOf(role) * k
	};
}
var breatheDr = (R2, t) => -R2 * .4 * .025 * Math.sin(.6 * t - Math.atan(.3282));
var ABSORB = Object.freeze({
	a: .08,
	tau: .28
});
var absorbDr = (role, R2, age) => age == null || age <= 0 ? 0 : -R2 * ABSORB.a / Math.sqrt(massOf(role)) * (age / ABSORB.tau) * Math.exp(1 - age / ABSORB.tau);
var CONFLICT = Object.freeze({
	D: 7,
	ramp: .45,
	wob: .25,
	hz: 9
});
function conflictPush(mi, mj, age, end) {
	const e = (x) => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
	const k = e(age / CONFLICT.ramp) * (1 - e((age - end) / CONFLICT.ramp));
	const D = CONFLICT.D * k * (1 + CONFLICT.wob * Math.sin(CONFLICT.hz * age));
	return {
		di: D * mj / (mi + mj),
		dj: D * mi / (mi + mj),
		k
	};
}
var WAKE = Object.freeze({
	life: {
		fast: .95,
		small: 1.35,
		large: 1.9,
		council: 2.6,
		agent: 3
	},
	n: {
		fast: 16,
		small: 14,
		large: 12,
		council: 10,
		agent: 10
	},
	size: [3.2, 1.2],
	a0: .9,
	fadeP: 1.4,
	inward: .05,
	jitter: 1.6
});
var lerp3 = (a, b, k) => a + (b - a) * k;
function wakeMote(role, k, seedU, seedV, stretch = 1) {
	const L2 = (WAKE.life[role] ?? WAKE.life.small) * stretch;
	const N = WAKE.n[role] ?? WAKE.n.small;
	const age = (k + .5) / N * L2;
	const u = age / L2;
	return {
		age,
		u,
		size: lerp3(WAKE.size[0], WAKE.size[1], u) * (.85 + .3 * seedU) * (.8 + .2 * radFactor(role)),
		alpha: WAKE.a0 * Math.pow(1 - u, WAKE.fadeP),
		jx: (seedU - .5) * 2 * WAKE.jitter * u,
		jy: (seedV - .5) * 2 * WAKE.jitter * u,
		pull: 1 - WAKE.inward * (1 - Math.exp(-age / .9))
	};
}
var FIELD = Object.freeze({
	n: {
		fast: 60,
		small: 76,
		large: 92,
		council: 108,
		agent: 124
	},
	sigmaR: .03,
	size: 1.5,
	alpha: .34,
	gather: 1.6,
	gatherSigma: .45,
	drift: .15
});
var HOLO = "#8ee4ff";
var GLOW = "#5bb8d4";
var STILL_T2 = 3.1;
function rng2(seed) {
	let a = seed >>> 0;
	return () => {
		a = a + 0x6d2b79f5 >>> 0;
		let x = a;
		x = Math.imul(x ^ x >>> 15, x | 1);
		x ^= x + Math.imul(x ^ x >>> 7, x | 61);
		return ((x ^ x >>> 14) >>> 0) / 4294967296;
	};
}
var gauss = (r) => {
	let s = 0;
	for (let i = 0; i < 6; i++) s += r();
	return (s - 3) / Math.sqrt(.5) * .5;
};
var hashStr = (s) => {
	let h = 0x811c9dc5;
	for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
	return h >>> 0;
};
var wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
var motesCache = /* @__PURE__ */ new Map();
function ringMotes(key2, count) {
	const id = `${key2}:${count}`;
	let m = motesCache.get(id);
	if (!m) {
		const r = rng2(hashStr(key2) ^ count);
		m = Array.from({ length: count }, () => ({
			phi: r() * TAU,
			g: gauss(r),
			spd: .1 + .3 * r(),
			sz: .7 + .6 * r(),
			al: .55 + .45 * r()
		}));
		motesCache.set(id, m);
	}
	return m;
}
function dots(bucket, C0) {
	const out = [];
	for (const [key2, pts] of bucket) {
		const [col, a, w] = key2.split("|");
		out.push(`<path d="${pts.join("")}" stroke="${col}" stroke-opacity="${a}" stroke-width="${w}" stroke-linecap="round" fill="none"/>`);
	}
	return out.join("");
}
var put = (bucket, col, alpha, w, x, y) => {
	const key2 = `${col}|${n2(Math.round(alpha * 14) / 14)}|${n2(Math.round(w * 4) / 4)}`;
	let a = bucket.get(key2);
	if (!a) bucket.set(key2, a = []);
	a.push(`M${n(x)} ${n(y)}h0.01`);
};
function ringField(q) {
	const N = FIELD.n[q.role] ?? FIELD.n.small;
	const motes = ringMotes(q.role, N);
	const bucket = /* @__PURE__ */ new Map();
	const axis = .06 * q.t;
	const base = mix(q.tint, GLOW, .5);
	for (const m of motes) {
		const phi = m.phi + m.spd * FIELD.drift * q.t;
		const rr = q.R * q.k * (1 + FIELD.sigmaR * m.g) * (1 + .045 * Math.cos(2 * (phi - axis)));
		let near = 0;
		for (const th of q.thetas) near = Math.max(near, Math.exp(-(wrapA(phi - th) ** 2) / (2 * FIELD.gatherSigma ** 2)));
		const gather = 1 + FIELD.gather * near;
		const alpha = Math.min(.92, FIELD.alpha * m.al * gather) * q.a;
		if (alpha < .02) continue;
		put(bucket, near > .5 ? HOLO : near > .15 ? mix(base, HOLO, .5) : base, alpha, FIELD.size * m.sz, q.C + rr * Math.sin(phi), q.C + rr * Math.cos(phi));
	}
	return dots(bucket);
}
function epochDust({ C: C2, R: R2, t, flash, muted, warn }) {
	const bucket = /* @__PURE__ */ new Map();
	const motes = ringMotes("epoch", 92);
	const col = mix(muted, warn, flash);
	for (const m of motes) {
		const phi = m.phi + m.spd * FIELD.drift * .5 * t;
		const rr = R2 * (1 + .012 * m.g);
		put(bucket, col, Math.min(.9, .18 * m.al + .55 * flash * m.al), (1.1 + .9 * flash) * m.sz, C2 + rr * Math.sin(phi), C2 + rr * Math.cos(phi));
	}
	return dots(bucket);
}
function dipoleLoops({ C: C2, t, reduce }) {
	const bucket = /* @__PURE__ */ new Map();
	const T = reduce ? STILL_T2 : t;
	const rot2 = .06 * T;
	const smooth2 = (x) => {
		const k = clamp01(x);
		return k * k * (3 - 2 * k);
	};
	for (const a of [46, 58]) for (const side of [1, -1]) ringMotes(`loop${a}${side}`, 46).forEach((m, i) => {
		const u = (i / 46 + .012 * m.spd * T + .02 * m.g) * TAU;
		const lx = side * a * (1 + Math.cos(u));
		const ly = a * Math.sin(u);
		const alpha = .16 * smooth2((Math.hypot(lx, ly) - 46) / 20) * m.al;
		if (alpha < .012) return;
		put(bucket, GLOW, alpha, 1.2 * m.sz, C2 + lx * Math.cos(rot2) - ly * Math.sin(rot2), C2 + lx * Math.sin(rot2) + ly * Math.cos(rot2));
	});
	return dots(bucket);
}
function wakeMarks(q) {
	const N = WAKE.n[q.role] ?? WAKE.n.small;
	const r = rng2(hashStr(`wake${q.seed}`));
	const base = mix(GLOW, q.tint, .4);
	const out = [];
	for (let k = 0; k < N; k++) {
		const su = r();
		const sv = r();
		const m = wakeMote(q.role, k, su, sv, q.stretch);
		const age = m.age + q.shift;
		const u = age / ((WAKE.life[q.role] ?? WAKE.life.small) * q.stretch);
		if (u >= 1) continue;
		const alpha = WAKE.a0 * Math.pow(1 - u, WAKE.fadeP) * q.a;
		if (alpha < .02) continue;
		const p = q.at(m.age + q.shift);
		const vis = clamp01(p.split * 1.6);
		const pull = 1 - WAKE.inward * (1 - Math.exp(-age / .9));
		const size = lerp3(WAKE.size[0], WAKE.size[1], u) * (.85 + .3 * su) * (.8 + .2 * radFactor(q.role));
		const col = mix(base, HOLO, (1 - u) * .55);
		out.push(`<circle cx="${n(q.C + p.x * pull + m.jx)}" cy="${n(q.C + p.y * pull + m.jy)}" r="${n2(size * .4)}" fill="${col}" fill-opacity="${n2(alpha * vis)}"/>`);
	}
	return out.join("");
}
function streamlines({ C: C2, p, q, t, k, color }) {
	const dx = q.x - p.x;
	const dy = q.y - p.y;
	const d = Math.hypot(dx, dy) || 1;
	let nx = -dy / d;
	let ny = dx / d;
	const mx = (p.x + q.x) / 2;
	const my = (p.y + q.y) / 2;
	if (nx * mx + ny * my < 0) {
		nx = -nx;
		ny = -ny;
	}
	const bow = Math.min(18, d * .18);
	const out = [];
	for (let j = 0; j < 14; j++) {
		const u = (j / 14 + .3 * t) % 1;
		const off = bow * (j % 2 ? 1 : .55) * Math.sin(Math.PI * u);
		const x = p.x + dx * u + nx * off;
		const y = p.y + dy * u + ny * off;
		out.push(`<circle cx="${n(C2 + x)}" cy="${n(C2 + y)}" r="${n2(.9 + .5 * Math.sin(Math.PI * u))}" fill="${color}" fill-opacity="${n2(.8 * k * Math.sin(Math.PI * u))}"/>`);
	}
	return out.join("");
}
var ORBIT_R = Object.freeze({
	fast: 60,
	small: 76,
	large: 92,
	council: 108,
	agent: 120
});
var PERIOD = Object.freeze({
	fast: 2.4,
	small: 4.8,
	large: 9.6,
	council: 19.2,
	agent: 19.2
});
var PHASE = {
	fast: 0,
	small: Math.PI / 2,
	large: Math.PI,
	council: 3 * Math.PI / 2,
	agent: Math.PI / 3
};
var PLANET = 6.5;
var C = 144;
var HERO = 1.2;
var SEAT_EASE = 1;
var RETIRE_S = .9;
var orbitRadius = (role) => ORBIT_R[role] ?? ORBIT_R.small;
var lanePeriod = (role) => PERIOD[role] ?? PERIOD.small;
var angularSpeed = (role) => TAU / lanePeriod(role);
function laneSplit(lane, t, motion) {
	const m = motion ?? {
		split: 1.2,
		decay: 6.5,
		freq: 9
	};
	let s = lane.since == null ? 1 : m.mass ? viscous(t - lane.since, tauEase(lane.role)) : springK(prog(t, lane.since, lane.since + m.split), m.decay, m.freq);
	if (lane.retiredAt != null) s *= 1 - io(prog(t, lane.retiredAt, lane.retiredAt + RETIRE_S));
	return s;
}
function laneClock(lane, t) {
	let lost = 0;
	for (const [a, b] of lane.hold ?? []) {
		if (t <= a) continue;
		lost += Math.min(t, b ?? 1e400) - a;
	}
	return t - lost;
}
function orbitLayout(lanes2, t, reduce = false, splitT = t, motion) {
	const roleLanes = /* @__PURE__ */ new Map();
	for (const l of lanes2) if (!(l.state === "failed" && !(l.hold ?? []).length)) {
		if (!roleLanes.has(l.role)) roleLanes.set(l.role, []);
		roleLanes.get(l.role).push(l);
	}
	const total = [...roleLanes.values()].reduce((a, b) => a + b.length, 0);
	const parked = /* @__PURE__ */ new Map();
	let k = 0;
	return lanes2.map((lane) => {
		const r = orbitRadius(lane.role);
		const split = reduce ? lane.retiredAt != null && splitT >= lane.retiredAt + RETIRE_S ? 0 : 1 : laneSplit(lane, splitT, motion);
		if (lane.state === "failed" && !(lane.hold ?? []).length) {
			const j2 = parked.get(r) ?? 0;
			parked.set(r, j2 + 1);
			const theta2 = Math.PI + j2 * .45;
			return {
				id: lane.id,
				role: lane.role,
				r,
				split,
				theta: theta2,
				x: r * split * Math.sin(theta2),
				y: r * split * Math.cos(theta2),
				parked: true
			};
		}
		const peers = roleLanes.get(lane.role);
		const j = peers.indexOf(lane);
		const out = peers.filter((p) => p.since == null || p.since <= splitT);
		const kNow = Math.max(1, out.length);
		let offset = TAU * j / Math.max(kNow, j + 1);
		if (!reduce && kNow >= 2 && j < kNow - 1) {
			const newest = out[kNow - 1].since;
			if (newest != null) offset = lerp2(TAU * j / (kNow - 1), TAU * j / kNow, (1 - Math.cos(Math.PI * prog(splitT, newest, newest + SEAT_EASE))) / 2);
		}
		let theta;
		if (reduce) theta = Math.PI * (k + .5) / Math.max(1, total);
		else {
			theta = Math.PI / 4 + (PHASE[lane.role] ?? 0) + offset + (motion?.mass ? holdAngle(lane.role, angularSpeed(lane.role), t, lane.hold) : angularSpeed(lane.role) * laneClock(lane, t));
			if (lane.retiredAt != null) theta += Math.PI * io(prog(splitT, lane.retiredAt, lane.retiredAt + RETIRE_S));
		}
		k++;
		return {
			id: lane.id,
			role: lane.role,
			r,
			split,
			theta,
			x: r * split * Math.sin(theta),
			y: r * split * Math.cos(theta),
			parked: false
		};
	});
}
function trailPoint(lane, lanes2, t, dt, splitT = t, motion) {
	const s = orbitLayout(lanes2, t - dt, false, splitT - dt, motion).find((p) => p.id === lane.id);
	return s ? {
		x: s.x,
		y: s.y,
		split: s.split
	} : {
		x: 0,
		y: 0,
		split: 0
	};
}
var ROLE_SHAPE = {
	fast: "diamond",
	small: "circle",
	large: "square",
	council: "triangle",
	agent: "hex"
};
function shape(kind, x, y, r, attrs) {
	if (kind === "diamond") return `<path d="M${n(x)} ${n(y - r * 1.25)}L${n(x + r * 1.25)} ${n(y)}L${n(x)} ${n(y + r * 1.25)}L${n(x - r * 1.25)} ${n(y)}Z" ${attrs}/>`;
	if (kind === "square") return `<rect x="${n(x - r)}" y="${n(y - r)}" width="${n(2 * r)}" height="${n(2 * r)}" ${attrs}/>`;
	if (kind === "triangle") return `<path d="M${n(x)} ${n(y - r * 1.3)}L${n(x + r * 1.2)} ${n(y + r * .85)}L${n(x - r * 1.2)} ${n(y + r * .85)}Z" ${attrs}/>`;
	if (kind === "hex") return `<path d="${[
		0,
		1,
		2,
		3,
		4,
		5
	].map((i) => `${i ? "L" : "M"}${n(x + r * 1.15 * Math.cos(Math.PI / 3 * i))} ${n(y + r * 1.15 * Math.sin(Math.PI / 3 * i))}`).join("")}Z" ${attrs}/>`;
	return `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" ${attrs}/>`;
}
function body(th, role, x, y, r, c) {
	switch (th.planet) {
		case "glyph": return shape(ROLE_SHAPE[role] ?? "circle", x, y, r * .86, `fill="${c}"`);
		case "ink": return `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r + 1.6)}" fill="${th.panel}" stroke="${c}" stroke-width="0.8"/><circle cx="${n(x)}" cy="${n(y)}" r="${n(r * .78)}" fill="${c}"/>`;
		case "gem": return `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r + 2.4)}" fill="none" stroke="${c}" stroke-width="0.7" stroke-opacity="0.55"/><circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${c}" stroke="${th.bg}" stroke-width="0.9"/><circle cx="${n(x - r * .32)}" cy="${n(y - r * .32)}" r="${n(r * .3)}" fill="#fffaf0" fill-opacity="0.6"/>`;
		case "glass": return `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${c}" fill-opacity="0.72" stroke="#ffffff" stroke-width="1" stroke-opacity="0.85"/><path d="M${n(x - r * .62)} ${n(y - r * .12)}A${n(r * .66)} ${n(r * .66)} 0 0 1 ${n(x + r * .2)} ${n(y - r * .64)}" fill="none" stroke="#ffffff" stroke-width="1.1" stroke-linecap="round" stroke-opacity="0.9"/>`;
		case "neon": return `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r * 2.3)}" fill="${c}" fill-opacity="0.16"/><circle cx="${n(x)}" cy="${n(y)}" r="${n(r * 1.45)}" fill="${c}" fill-opacity="0.28"/><circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="#ffffff" stroke="${c}" stroke-width="1.8"/>`;
		default: return `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${c}" stroke="${th.bg}" stroke-width="0.9"/><circle cx="${n(x - r * .3)}" cy="${n(y - r * .3)}" r="${n(r * .33)}" fill="#ffffff" fill-opacity="0.45"/>`;
	}
}
function trail(th, pts, c) {
	const out = [];
	const N = pts.length;
	if (!N) return "";
	if (th.trailStyle === "arc" || th.trailStyle === "streak") {
		for (let i = 0; i < N - 1; i++) {
			const a = pts[i];
			const b = pts[i + 1];
			const k = 1 - i / N;
			const vis = clamp01(Math.min(a.split, b.split) * 1.6);
			if (th.trailStyle === "streak") out.push(`<line x1="${n(C + a.x)}" y1="${n(C + a.y)}" x2="${n(C + b.x)}" y2="${n(C + b.y)}" stroke="${c}" stroke-width="${n(PLANET * 1.6 * k)}" stroke-linecap="round" stroke-opacity="${n2(.16 * k * vis)}"/>`, `<line x1="${n(C + a.x)}" y1="${n(C + a.y)}" x2="${n(C + b.x)}" y2="${n(C + b.y)}" stroke="${c}" stroke-width="${n(1.6 * k + .4)}" stroke-linecap="round" stroke-opacity="${n2(.85 * k * vis)}"/>`);
			else out.push(`<line x1="${n(C + a.x)}" y1="${n(C + a.y)}" x2="${n(C + b.x)}" y2="${n(C + b.y)}" stroke="${c}" stroke-width="${n(.6 + 2.2 * k)}" stroke-linecap="round" stroke-opacity="${n2(.7 * k * vis)}"/>`);
		}
		return out.join("");
	}
	for (let i = N - 1; i >= 1; i--) {
		const p = pts[i];
		const vis = clamp01(p.split * 1.6);
		const rr = Math.max(1.1, PLANET * (1 - i / N * .75));
		const a = (.45 - i / N * .4) * vis;
		if (th.trailStyle === "pixels") out.push(`<rect x="${n(C + p.x - rr * .55)}" y="${n(C + p.y - rr * .55)}" width="${n(rr * 1.1)}" height="${n(rr * 1.1)}" fill="${c}" fill-opacity="${n2(a)}"/>`);
		else out.push(`<circle cx="${n(C + p.x)}" cy="${n(C + p.y)}" r="${n(rr)}" fill="${c}" fill-opacity="${n2(a)}"/>`);
	}
	return out.join("");
}
var arc = (x, y, r, k, attrs) => {
	const len = TAU * r;
	return `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="none" stroke-dasharray="${n(len * clamp01(k))} ${n(len)}" transform="rotate(-90 ${n(x)} ${n(y)})" ${attrs}/>`;
};
function hueAt(th, lane, t) {
	let c = laneHue(th, lane);
	const ease = th.motion?.ease ?? .44;
	if (lane.modelAt != null && t - lane.modelAt < ease) c = mix(laneHue(th, {
		...lane,
		provider: lane.prevProvider
	}), c, io(clamp01((t - lane.modelAt) / ease)));
	if (lane.state === "timeout" || lane.state === "failed" && (lane.hold ?? []).length) c = mix(c, th.bad, io(clamp01((t - (lane.stateAt ?? 0)) / ease)));
	else if ((lane.prevState === "timeout" || lane.prevState === "failed") && lane.stateAt != null && t - lane.stateAt < ease) c = mix(th.bad, c, io(clamp01((t - lane.stateAt) / ease)));
	return c;
}
function planetMarks(lane, s, lanes2, t, th, o, st, tug) {
	const c = hueAt(th, lane, st);
	const a = clamp01(s.split * 1.6);
	if (a <= .003) return "";
	const out = [];
	const title = `<title>${esc(lane.role.toUpperCase())} \xB7 ${esc(lane.label ?? lane.id)} \xB7 ${esc(lane.state ?? "idle")}</title>`;
	const x = C + s.x + (tug?.x ?? 0);
	const y = C + s.y + (tug?.y ?? 0);
	if (s.parked) {
		const r4 = PLANET;
		out.push(`<circle cx="${n(x)}" cy="${n(y)}" r="${n(r4)}" fill="none" stroke="${th.bad}" stroke-width="1.3"/>`, `<line x1="${n(x - r4 * .6)}" y1="${n(y - r4 * .6)}" x2="${n(x + r4 * .6)}" y2="${n(y + r4 * .6)}" stroke="${th.bad}" stroke-width="1.3"/>`);
		return `<g class="lk-planet" data-lane="${esc(lane.id)}" data-state="failed" opacity="${n2(a)}">${title}${out.join("")}</g>`;
	}
	if (lane.away) {
		out.push(`<circle cx="${n(x)}" cy="${n(y)}" r="${n(PLANET)}" fill="none" stroke="${c}" stroke-width="1.3" stroke-dasharray="2 2.4" stroke-opacity="0.8"/>`);
		return `<g class="lk-planet" data-lane="${esc(lane.id)}" data-state="away" opacity="${n2(a)}">${title}${out.join("")}</g>`;
	}
	const m = th.motion;
	const busy = lane.state === "thinking";
	const stalled = (lane.hold ?? []).some(([h0, h1]) => st >= h0 && (h1 == null || st < h1));
	if (!o.reduce && !o.paused && !stalled) {
		const stretch = Math.sqrt(angularSpeed(lane.role) / angularSpeed("fast"));
		const grow = busy ? 1.6 : 1;
		const count = Math.round(m.trail * grow);
		const pts = [{
			x: s.x,
			y: s.y,
			split: s.split
		}];
		for (let k = 1; k <= count; k++) pts.push(trailPoint(lane, lanes2, t, k * m.trailDt * stretch, st, m));
		out.push(trail(th, pts, c));
	}
	if (busy) {
		const pulse = o.reduce ? .5 : .5 + .5 * Math.sin(st * m.pulse);
		const grow = io(clamp01((st - (lane.stateAt ?? 0)) / m.ease));
		out.push(`<circle cx="${n(x)}" cy="${n(y)}" r="${n(PLANET * (1.9 + .4 * pulse) * grow)}" fill="${c}" fill-opacity="${n2((.14 + .12 * pulse) * grow)}"/>`);
	}
	if (lane.pulseAt != null && st >= lane.pulseAt && st < lane.pulseAt + .9) {
		const ph = (st - lane.pulseAt) / .9;
		out.push(`<circle cx="${n(x)}" cy="${n(y)}" r="${n(PLANET * (1.2 + 2.2 * eo(ph)))}" fill="none" stroke="${c}" stroke-width="1.2" stroke-opacity="${n2(.8 * (1 - ph))}"/>`);
	}
	const blocked = lane.state === "blocked";
	const r = PLANET * (busy ? 1.1 : 1);
	let bx = x;
	if (blocked && !o.reduce) {
		const k = clamp01((st - (lane.stateAt ?? 0)) / .5);
		bx += 2.2 * Math.sin(st * 38) * (1 - k);
	}
	out.push(`<g opacity="${n2(blocked ? lerp2(1, .42, io(clamp01((st - (lane.stateAt ?? 0)) / m.ease))) : 1)}">${body(th, lane.role, bx, y, r, c)}</g>`);
	const ease = m.ease;
	if (lane.state === "timeout") {
		const k = io(clamp01((st - (lane.stateAt ?? 0)) / ease));
		out.push(`<circle cx="${n(x)}" cy="${n(y)}" r="${n(PLANET + 4)}" fill="none" stroke="${th.bad}" stroke-width="1.3" stroke-dasharray="2.2 2.2" stroke-opacity="${n2(.9 * k)}"/>`, `<path d="M${n(x)} ${n(y - 2.6)}V${n(y)}L${n(x + 2)} ${n(y + 1.4)}" fill="none" stroke="${th.bg}" stroke-width="1.2" stroke-linecap="round" opacity="${n2(k)}"/>`);
	}
	if (lane.state === "retrying" && !o.reduce) {
		const k = io(clamp01((st - (lane.stateAt ?? 0)) / ease));
		const rr = PLANET + 4;
		out.push(`<g transform="rotate(${n(st * 300 % 360)} ${n(x)} ${n(y)})">${arc(x, y, rr, .3, `stroke="${th.warn}" stroke-width="1.5" stroke-linecap="round" stroke-opacity="${n2(k)}"`)}</g>`);
	}
	if (blocked) {
		const k = io(clamp01((st - (lane.stateAt ?? 0)) / ease));
		const lx = x + PLANET + 5;
		const ly = y - PLANET - 3;
		out.push(`<g opacity="${n2(k)}" transform="translate(${n(lx)} ${n(ly)}) scale(${n2(.7 + .3 * springK(clamp01((st - (lane.stateAt ?? 0)) / .6), 6, 10))})"><rect x="-4.2" y="-1" width="8.4" height="6.6" rx="1.2" fill="${th.lock}"/><path d="M-2.6 -1V-3.2A2.6 2.6 0 0 1 2.6 -3.2V-1" fill="none" stroke="${th.lock}" stroke-width="1.4"/><circle cx="0" cy="2.2" r="0.9" fill="${th.bg}"/></g>`);
	}
	if (lane.progress != null && !blocked) {
		const k = clamp01(lane.progress);
		out.push(arc(x, y, PLANET + 4.5, 1, `stroke="${th.faint}" stroke-width="1.6"`), arc(x, y, PLANET + 4.5, k, `stroke="${th.ok}" stroke-width="1.6" stroke-linecap="round"`));
	}
	return `<g class="lk-planet" data-lane="${esc(lane.id)}" data-state="${esc(lane.state ?? "idle")}" opacity="${n2(a)}">${title}${out.join("")}</g>`;
}
function conflictK(fx, id, t) {
	let best = 0;
	for (const f of fx) {
		if (f.kind !== "conflict" || !f.target || f.lane !== id && f.target !== id || f.at > t) continue;
		const endF = fx.find((x) => (x.kind === "council-verdict" || x.kind === "council-close" || x.kind === "bump") && x.at > f.at);
		const end = endF ? endF.at : f.at + 4;
		best = Math.max(best, io(clamp01((t - f.at) / .45)) * (1 - io(clamp01((t - end) / .45))));
	}
	return best;
}
function lastAge(fx, t, match, win2 = 4) {
	let age = null;
	for (const f of fx) if (f.at <= t && t - f.at < win2 && match(f)) age = age == null ? t - f.at : Math.min(age, t - f.at);
	return age;
}
function entryTheta(lane, lanes2, m) {
	const at = lane.since + ENTRY_DT;
	return orbitLayout(lanes2.filter((l) => l.since != null && (l.since < lane.since || l === lane)), at, false, at, m).find((p) => p.id === lane.id)?.theta ?? 0;
}
var ENTRY_DT = .9;
function planetInfo(view, lane, s, lanes2, t, th, o, st, tug, i, raw2 = s.split) {
	const fx = view.fx ?? [];
	const m = th.motion;
	const stalled = (lane.hold ?? []).some(([h0, h1]) => st >= h0 && (h1 == null || st < h1));
	const busy = lane.state === "thinking";
	const wake = [];
	if (!s.parked && !lane.away && !o.reduce && !o.paused && !stalled && !o.nat) {
		const stretch = Math.sqrt(angularSpeed(lane.role) / angularSpeed("fast"));
		const count = Math.round(m.trail * (busy ? 1.6 : 1));
		for (let k = 1; k <= count; k++) wake.push(trailPoint(lane, lanes2, t, k * m.trailDt * stretch, st, m));
	}
	return {
		id: lane.id,
		i,
		role: lane.role,
		tint: parseInt(roleTint(th, lane.role).slice(1), 16),
		x: s.x + (tug?.x ?? 0),
		y: s.y + (tug?.y ?? 0),
		split: s.split,
		a: clamp01(s.split * 1.6),
		t: st,
		state: lane.state ?? "idle",
		prevState: lane.prevState ?? null,
		stateAt: lane.stateAt ?? null,
		born: lane.since != null ? st - lane.since : null,
		retiring: lane.retiredAt != null && st >= lane.retiredAt,
		ring: s.r * (raw2 > 1e-9 ? Math.min(1, s.split / raw2) : 1),
		theta: s.theta,
		omega: s.parked || stalled || o.orbitT != null ? 0 : angularSpeed(lane.role),
		since: lane.since ?? null,
		retireAge: lane.retiredAt != null && st >= lane.retiredAt ? st - lane.retiredAt : null,
		entry: lane.since != null ? entryTheta(lane, lanes2, m) : s.theta,
		tug: [tug?.x ?? 0, tug?.y ?? 0],
		parked: Boolean(s.parked),
		away: Boolean(lane.away),
		blocked: lane.state === "blocked",
		stalled,
		conflict: o.reduce ? 0 : conflictK(fx, lane.id, st),
		ages: o.reduce ? {} : laneAges(fx, lane, st),
		wake: wake.map((q) => ({
			x: q.x,
			y: q.y,
			split: q.split
		}))
	};
}
function planetHit(lane, s, th, tug) {
	if (clamp01(s.split * 1.6) <= .003) return "";
	const x = C + s.x + (tug?.x ?? 0);
	const y = C + s.y + (tug?.y ?? 0);
	const title = `<title>${esc(lane.role.toUpperCase())} \xB7 ${esc(lane.label ?? lane.id)} \xB7 ${esc(lane.state ?? "idle")}</title>`;
	return `<g class="lk-planet" data-lane="${esc(lane.id)}" data-state="${esc(s.parked ? "failed" : lane.away ? "away" : lane.state ?? "idle")}" data-planet="sub-orb">${title}<circle cx="${n(x)}" cy="${n(y)}" r="${n(PLANET + 2)}" fill="${th.bg}" fill-opacity="0"/></g>`;
}
function fieldTracks(lanes2, layout, th, follow, t, o) {
	return [...new Set(lanes2.map((l) => l.role))].map((role) => {
		const idx = layout.map((p, i) => ({
			p,
			i
		})).filter(({ p }) => p.role === role);
		const shares = idx.map(({ p, i }) => follow?.(i, p) ?? {
			k: Math.min(1, p.split),
			a: Math.min(1, p.split)
		});
		const k = Math.max(...shares.map((s) => s.k));
		const a = Math.max(...shares.map((s) => s.a));
		if (k <= .003 || a <= .003) return "";
		const thetas = idx.filter(({ p }) => !p.parked && p.split > .05).map(({ p }) => p.theta);
		return `<g class="lk-track lk-field" data-ring="${role}">${ringField({
			role,
			tint: roleTint(th, role),
			k,
			a,
			thetas,
			t: o.reduce ? STILL_T2 : t,
			C,
			R: orbitRadius(role)
		})}</g>`;
	}).join("");
}
function idleOf(view, lane, t) {
	let at = 0;
	const pick2 = (x) => {
		if (x != null && x <= t && x > at) at = x;
	};
	pick2(lane.since);
	pick2(lane.stateAt);
	pick2(lane.pulseAt);
	pick2(lane.textAt);
	pick2(lane.modelAt);
	for (const f of view.fx ?? []) if (f.at <= t && (f.lane === lane.id || f.target === lane.id)) pick2(f.at);
	return t - at;
}
function lifted(view, lane, s, t, th, o) {
	if (o.reduce || s.parked || lane.retiredAt != null) return s;
	const R2 = s.r;
	const idle = idleOf(view, lane, t);
	const g = sag(lane.role, idle, R2, th.motion.sagAfter);
	const wAge = lane.pulseAt != null && t >= lane.pulseAt && t - lane.pulseAt < 4 ? t - lane.pulseAt : null;
	const rr = R2 + (g.dr + breatheDr(R2, t) + absorbDr(lane.role, R2, wAge));
	return {
		...s,
		x: rr * s.split * Math.sin(s.theta),
		y: rr * s.split * Math.cos(s.theta) + g.dy * s.split,
		r: rr
	};
}
function laneAges(fx, lane, st) {
	return {
		verify: lastAge(fx, st, (f) => f.kind === "verify" && f.lane === lane.id),
		correct: lastAge(fx, st, (f) => f.kind === "correct" && (f.target ?? f.lane) === lane.id),
		escalate: lastAge(fx, st, (f) => f.kind === "escalate" && f.target === lane.id),
		write: lane.pulseAt != null && st >= lane.pulseAt && st - lane.pulseAt < 4 ? st - lane.pulseAt : null
	};
}
function tracks(lanes2, layout, th, follow) {
	return [...new Set(lanes2.map((l) => l.role))].map((role) => {
		const shares = layout.map((p, i) => ({
			p,
			i
		})).filter(({ p }) => p.role === role).map(({ p, i }) => follow?.(i, p) ?? {
			k: Math.min(1, p.split),
			a: Math.min(1, p.split)
		});
		const k = Math.max(...shares.map((s) => s.k));
		const a = Math.max(...shares.map((s) => s.a));
		if (k <= .003 || a <= .003) return "";
		const dash2 = th.trackDash ? ` stroke-dasharray="${th.trackDash}" stroke-linecap="round"` : "";
		return `<circle class="lk-track" data-ring="${role}" cx="${C}" cy="${C}" r="${n(orbitRadius(role) * k)}" fill="none" stroke="${roleTint(th, role)}" stroke-width="${th.trackDash ? 1.1 : .7}"${dash2} stroke-opacity="${n2(th.track * a)}"/>`;
	}).join("");
}
function toSlate(p0) {
	const end = {
		x: 0,
		y: 296 - C - 7
	};
	const ctl = {
		x: p0.x * 1.35,
		y: Math.max(p0.y, 0) * .6 + 70
	};
	return (u) => ({
		x: (1 - u) * (1 - u) * p0.x + 2 * (1 - u) * u * ctl.x + u * u * end.x,
		y: (1 - u) * (1 - u) * p0.y + 2 * (1 - u) * u * ctl.y + u * u * end.y
	});
}
function between(p0, p1, bend = .35) {
	const mx = (p0.x + p1.x) / 2;
	const my = (p0.y + p1.y) / 2;
	const ctl = {
		x: mx * (1 - bend),
		y: my * (1 - bend)
	};
	return (u) => ({
		x: (1 - u) * (1 - u) * p0.x + 2 * (1 - u) * u * ctl.x + u * u * p1.x,
		y: (1 - u) * (1 - u) * p0.y + 2 * (1 - u) * u * ctl.y + u * u * p1.y
	});
}
function packetDot(th, x, y, c, kind, op) {
	if (op <= .003) return "";
	if (kind === "meta") return `<path d="M${n(x)} ${n(y - 4)}L${n(x + 4)} ${n(y)}L${n(x)} ${n(y + 4)}L${n(x - 4)} ${n(y)}Z" fill="${c}" stroke="${th.bg}" stroke-width="0.8" opacity="${n2(op)}"/>`;
	if (th.planet === "glyph") return `<rect x="${n(x - 2.6)}" y="${n(y - 2.6)}" width="5.2" height="5.2" fill="${c}" opacity="${n2(op)}"/>`;
	return `<circle cx="${n(x)}" cy="${n(y)}" r="3.2" fill="${c}" stroke="${th.bg}" stroke-width="0.8" opacity="${n2(op)}"/>`;
}
function flight(th, path, a, dur, t, c, kind, voidAt) {
	if (t < a) return "";
	const u = clamp01((t - a) / dur);
	if (u >= 1 && (voidAt == null || voidAt > a + dur)) return "";
	let op = 1;
	const out = [];
	if (voidAt != null && t >= voidAt && voidAt < a + dur) {
		const k = clamp01((t - voidAt) / .35);
		if (k >= 1) return "";
		op = 1 - k;
		const p2 = path(io(clamp01((voidAt - a) / dur)));
		out.push(`<circle cx="${n(C + p2.x)}" cy="${n(C + p2.y)}" r="${n(3 + 9 * eo(k))}" fill="none" stroke="${th.warn}" stroke-width="1" stroke-dasharray="1.5 2" stroke-opacity="${n2(.9 * (1 - k))}"/>`);
		out.push(packetDot(th, C + p2.x, C + p2.y, c, kind, op * .6));
		return out.join("");
	}
	for (let i = 4; i >= 1; i--) {
		const q = path(io(clamp01(u - i * .035)));
		out.push(`<circle cx="${n(C + q.x)}" cy="${n(C + q.y)}" r="${n(2.6 - i * .4)}" fill="${c}" fill-opacity="${n2(.4 - i * .08)}"/>`);
	}
	const p = path(io(u));
	out.push(packetDot(th, C + p.x, C + p.y, c, kind, op));
	return out.join("");
}
function laneById(lanes2, id) {
	return lanes2.find((l) => l.id === id);
}
function fxMarks(view, lanes2, layoutAt, t, th, o) {
	const nat = Boolean(o.nat);
	const fx = view.fx ?? [];
	if (!fx.length || o.reduce) return {
		under: "",
		over: "",
		tug: /* @__PURE__ */ new Map(),
		landed: []
	};
	const under = [];
	const over = [];
	const landed = [];
	const tug = /* @__PURE__ */ new Map();
	const posAt = (id, time) => {
		const i = lanes2.findIndex((l) => l.id === id);
		if (i < 0) return null;
		const p = layoutAt(time)[i];
		return {
			x: p.x,
			y: p.y
		};
	};
	const bumps = fx.filter((f) => f.kind === "bump");
	const voidFor = (f) => bumps.find((b) => b.at > f.at && b.epoch > (f.epoch ?? 0))?.at ?? null;
	const flightDur = FX_DUR.packet;
	for (const f of fx) {
		const age = t - f.at;
		const lane = laneById(lanes2, f.lane);
		const c = lane ? hueAt(th, lane, t) : th.accent;
		if ([
			"packet",
			"correct",
			"verdict",
			"progress",
			"verify"
		].includes(f.kind) && age <= flightDur + .5) {
			const from = f.kind === "verdict" ? {
				x: 0,
				y: 42
			} : posAt(f.lane, f.at);
			if (from) {
				const col = f.kind === "verify" ? th.ok : f.kind === "correct" ? th.warn : f.kind === "verdict" ? th.ok : c;
				over.push(flight(th, toSlate(from), f.at, flightDur, t, col, f.entry, voidFor(f)));
				const v = voidFor(f);
				if (v == null || v > f.at + flightDur) landed.push({
					at: f.at + flightDur,
					c: col
				});
			}
		}
		if (f.kind === "verify" && age <= FX_DUR.verify && !o.subOrbs) {
			const p = posAt(f.lane, t);
			const q = posAt(f.target, t);
			if (p) {
				const k = io(clamp01(age / .45));
				const fade = 1 - prog(age, .9, 1.4);
				over.push(arc(C + p.x, C + p.y, PLANET + 5, k, `stroke="${th.ok}" stroke-width="1.6" stroke-linecap="round" stroke-opacity="${n2(fade)}"`));
				const ck = clamp01((age - .3) / .3);
				if (ck > 0) over.push(`<path d="M${n(C + p.x - 3)} ${n(C + p.y)}l2.2 2.4l4 -4.6" fill="none" stroke="${th.bg}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="${n(10 * ck)} 10" opacity="${n2(fade)}"/>`);
				if (q) under.push(`<line x1="${n(C + p.x)}" y1="${n(C + p.y)}" x2="${n(C + q.x)}" y2="${n(C + q.y)}" stroke="${th.ok}" stroke-width="1" stroke-dasharray="1.5 3" stroke-opacity="${n2(.7 * (1 - prog(age, .5, 1)) * prog(age, 0, .2))}"/>`);
			}
		}
		if (f.kind === "correct" && f.target && f.target !== f.lane && age <= FX_DUR.correct && !o.subOrbs) {
			const q = posAt(f.target, t);
			if (q) {
				const k = io(clamp01(age / .45));
				const fade = 1 - prog(age, .7, 1.2);
				const r = PLANET + 3;
				over.push(`<path d="M${n(C + q.x - r)} ${n(C + q.y - r)}L${n(C + q.x - r + 2 * r * k)} ${n(C + q.y - r + 2 * r * k)}" stroke="${th.warn}" stroke-width="1.8" stroke-linecap="round" opacity="${n2(fade)}"/>`, `<circle cx="${n(C + q.x)}" cy="${n(C + q.y)}" r="${n(PLANET + 6 - 4 * k)}" fill="none" stroke="${th.warn}" stroke-width="1" stroke-opacity="${n2(.8 * fade)}"/>`);
			}
		}
		if (f.kind === "escalate" && age <= FX_DUR.escalate + .4) {
			const p = posAt(f.lane, f.at);
			const q = f.target ? posAt(f.target, Math.min(t, f.at + .75)) : {
				x: 0,
				y: 0
			};
			if (p && q) {
				over.push(flight(th, between(p, q), f.at, .75, t, c, "meta", voidFor(f)));
				const fl = clamp01((age - .75) / .6);
				if (fl > 0 && fl < 1 && !o.subOrbs) {
					const qq = posAt(f.target, t) ?? q;
					over.push(`<circle cx="${n(C + qq.x)}" cy="${n(C + qq.y)}" r="${n(PLANET * (1.4 + 2.4 * eo(fl)))}" fill="none" stroke="${c}" stroke-width="1.6" stroke-opacity="${n2(.9 * (1 - fl))}"/>`);
				}
			}
		}
		if (f.kind === "refused" && age <= FX_DUR.refused) {
			const p = posAt(f.lane, f.at);
			if (p) {
				const path = toSlate(p);
				let uHit = 1;
				for (let i = 0; i <= 40; i++) {
					const q = path(i / 40);
					if (Math.hypot(q.x, q.y) >= 129) {
						uHit = i / 40;
						break;
					}
				}
				const tHit = .55;
				if (age < tHit) {
					const q = path(uHit * io(age / tHit));
					over.push(packetDot(th, C + q.x, C + q.y, c, "answer", 1));
				} else {
					const b = clamp01((age - tHit) / .6);
					const hit = path(uHit);
					const d = Math.hypot(hit.x, hit.y) || 1;
					const q = {
						x: hit.x - hit.x / d * 22 * eo(b),
						y: hit.y - hit.y / d * 22 * eo(b)
					};
					over.push(packetDot(th, C + q.x, C + q.y, mix(c, th.bad, clamp01(b * 2)), "answer", 1 - b));
					const ang = Math.atan2(hit.y, hit.x);
					const fl = 1 - clamp01((age - tHit) / .5);
					const a0 = ang - .28;
					const a1 = ang + .28;
					over.push(`<path d="M${n(C + 132 * Math.cos(a0))} ${n(C + 132 * Math.sin(a0))}A132 132 0 0 1 ${n(C + 132 * Math.cos(a1))} ${n(C + 132 * Math.sin(a1))}" fill="none" stroke="${th.bad}" stroke-width="2.4" stroke-linecap="round" stroke-opacity="${n2(fl)}"/>`);
				}
			}
		}
		if (f.kind === "bump" && age <= FX_DUR.bump) {
			const k = io(clamp01(age / .65));
			over.push(`<circle cx="${C}" cy="${C}" r="${n(lerp2(42, 132, k))}" fill="none" stroke="${th.warn}" stroke-width="${n(2.6 - 1.6 * k)}" stroke-opacity="${n2(.9 * (1 - prog(age, .45, FX_DUR.bump)))}"/>`);
		}
		if (f.kind === "rebind" && age <= FX_DUR.rebind && !o.subOrbs) {
			const p = posAt(f.lane, t);
			if (p) {
				const k = clamp01(age / FX_DUR.rebind);
				over.push(`<circle cx="${n(C + p.x)}" cy="${n(C + p.y)}" r="${n(PLANET * (1.3 + 1.8 * eo(k)))}" fill="none" stroke="${c}" stroke-width="1.4" stroke-dasharray="3 2" stroke-opacity="${n2(.9 * (1 - k))}"/>`);
			}
		}
		if (f.kind === "think" && age <= .6 && lane && lane.since != null && Math.abs(f.at - lane.since) < .6 && !o.subOrbs) {
			const k = clamp01(age / .6);
			under.push(`<circle cx="${C}" cy="${C}" r="${n(42 + 6 * eo(k))}" fill="none" stroke="${c}" stroke-width="1.2" stroke-opacity="${n2(.6 * (1 - k))}"/>`);
		}
		if (f.kind === "retire" && age <= FX_DUR.retire + .4 && !o.subOrbs) {
			const k = clamp01((age - .75) / .5);
			if (k > 0 && k < 1) under.push(`<circle cx="${C}" cy="${C}" r="${n(44 - 4 * eo(k))}" fill="none" stroke="${c}" stroke-width="1.6" stroke-opacity="${n2(.8 * (1 - k))}"/>`);
		}
	}
	for (const f of fx.filter((x) => x.kind === "conflict" && x.target)) {
		const endF = fx.find((x) => (x.kind === "council-verdict" || x.kind === "council-close" || x.kind === "bump") && x.at > f.at);
		const end = endF ? endF.at : f.at + 4;
		if (t > end + .45) continue;
		const k = io(clamp01((t - f.at) / .45)) * (1 - io(clamp01((t - end) / .45)));
		if (k <= .003) continue;
		const p = posAt(f.lane, t);
		const q = posAt(f.target, t);
		if (!p || !q) continue;
		const dx = q.x - p.x;
		const dy = q.y - p.y;
		const d = Math.hypot(dx, dy) || 1;
		if (nat) {
			const cp = conflictPush(massOf(laneById(lanes2, f.lane)?.role), massOf(laneById(lanes2, f.target)?.role), t - f.at, end - f.at);
			tug.set(f.lane, {
				x: -dx / d * cp.di,
				y: -dy / d * cp.di
			});
			tug.set(f.target, {
				x: dx / d * cp.dj,
				y: dy / d * cp.dj
			});
			const pa = {
				x: p.x - dx / d * cp.di,
				y: p.y - dy / d * cp.di
			};
			const qa = {
				x: q.x + dx / d * cp.dj,
				y: q.y + dy / d * cp.dj
			};
			under.push(streamlines({
				C,
				p: pa,
				q: qa,
				t,
				k,
				color: th.jarvis?.alertText ?? th.bad
			}));
			continue;
		}
		const pull = 4.5 * k * (.6 + .4 * Math.sin(t * 5));
		tug.set(f.lane, {
			x: dx / d * pull,
			y: dy / d * pull
		});
		tug.set(f.target, {
			x: -dx / d * pull,
			y: -dy / d * pull
		});
		const pts = [];
		for (let i = 0; i <= 16; i++) {
			const u = i / 16;
			const w = Math.sin(u * Math.PI * 6 + t * 9) * 2.6 * Math.sin(u * Math.PI);
			pts.push(`${i ? "L" : "M"}${n(C + p.x + dx * u + -dy / d * w + dx / d * pull * (1 - 2 * u))} ${n(C + p.y + dy * u + dx / d * w + dy / d * pull * (1 - 2 * u))}`);
		}
		under.push(`<path d="${pts.join("")}" fill="none" stroke="${th.warn}" stroke-width="1.3" stroke-opacity="${n2(.85 * k)}"/>`);
	}
	return {
		under: under.join(""),
		over: over.join(""),
		tug,
		landed
	};
}
function councilOpen(view, t, o) {
	const fx = view.fx ?? [];
	const starts = fx.filter((f) => f.kind === "council-start" && f.at <= t);
	const s = starts[starts.length - 1];
	if (!s) return 0;
	const close = fx.find((f) => f.kind === "council-close" && f.at >= s.at && f.at <= t);
	return (o.reduce ? 1 : eo(clamp01((t - s.at) / .9))) * (close ? 1 - io(clamp01((t - close.at) / .6)) : 1);
}
function councilMarks(view, t, th, o) {
	const fx = view.fx ?? [];
	const starts = fx.filter((f) => f.kind === "council-start" && f.at <= t);
	const s = starts[starts.length - 1];
	if (!s) return "";
	const close = fx.find((f) => f.kind === "council-close" && f.at >= s.at && f.at <= t);
	if (close && t > close.at + .6) return "";
	const appear = (o.reduce ? 1 : eo(clamp01((t - s.at) / .9))) * (close ? 1 - io(clamp01((t - close.at) / .6)) : 1);
	if (appear <= .003) return "";
	const seats = s.seats?.length ? s.seats : [
		"seat-1",
		"seat-2",
		"seat-3"
	];
	const N = seats.length;
	const R2 = ORBIT_R.council;
	const spin = o.reduce ? 0 : (t - s.at) * .08;
	const tint = roleTint(th, "council");
	const pos = (i) => {
		const a = -Math.PI / 2 + TAU * i / N + spin;
		return {
			x: C + R2 * Math.cos(a),
			y: C + R2 * Math.sin(a)
		};
	};
	const out = [`<circle cx="${C}" cy="${C}" r="${R2}" fill="none" stroke="${tint}" stroke-width="1.4" stroke-opacity="${n2(.5 * appear)}"/>`];
	const rounds = fx.filter((f) => f.kind === "council-round" && f.at >= s.at && f.at <= t);
	const verdict = fx.find((f) => f.kind === "council-verdict" && f.at >= s.at && f.at <= t);
	const lastRound = rounds[rounds.length - 1];
	for (let i = 0; i < N; i++) {
		const p = pos(i);
		const prov = CATALOG[seats[i]]?.provider;
		const c = prov && th.providers[prov] || tint;
		const si = o.reduce ? 1 : springK(clamp01((t - s.at - .14 * i) / .7), th.motion.decay, th.motion.freq);
		const chord = appear * (verdict ? 1 - clamp01((t - verdict.at) / .6) : 1);
		out.push(`<line x1="${n(p.x)}" y1="${n(p.y)}" x2="${n(C + (p.x - C) * 46.2 / R2)}" y2="${n(C + (p.y - C) * 46.2 / R2)}" stroke="${c}" stroke-width="0.9" stroke-dasharray="1.5 3" stroke-opacity="${n2(.55 * chord * clamp01(si))}"/>`);
		let flash = 0;
		if (lastRound && !o.reduce) {
			const ph = (t - lastRound.at) / .9;
			const mine = i / N;
			if (ph >= 0 && ph <= 1.2) flash = Math.max(0, 1 - Math.abs(ph - mine) * 4);
		}
		out.push(`<circle cx="${n(p.x)}" cy="${n(p.y)}" r="${n((PLANET + 3.5 + 2.5 * flash) * Math.max(0, si))}" fill="${th.bg}" stroke="${c}" stroke-width="${n(1.4 + flash)}" opacity="${n2(appear)}"/>`, `<circle cx="${n(p.x)}" cy="${n(p.y)}" r="${n(3 * Math.max(0, si))}" fill="${c}" opacity="${n2(appear * (.6 + .4 * flash))}"/>`);
		if (verdict && !o.reduce) {
			const k = clamp01((t - verdict.at) / .55);
			if (k < 1) out.push(packetDot(th, lerp2(p.x, C, io(k)), lerp2(p.y, C, io(k)), c, "answer", 1 - k * .4));
		}
	}
	if (lastRound && !o.reduce) {
		const ph = clamp01((t - lastRound.at) / .9);
		if (ph < 1) {
			const a = -Math.PI / 2 + spin + TAU * io(ph);
			out.push(`<circle cx="${n(C + R2 * Math.cos(a))}" cy="${n(C + R2 * Math.sin(a))}" r="3" fill="${tint}" opacity="${n2(appear * (1 - ph * .5))}"/>`);
		}
	}
	if (verdict && !o.reduce) {
		const k = clamp01((t - verdict.at - .5) / .6);
		if (k > 0 && k < 1) out.push(`<circle cx="${C}" cy="${C}" r="${n(42 + 10 * eo(k))}" fill="none" stroke="${th.ok}" stroke-width="2" stroke-opacity="${n2(1 - k)}"/>`);
	}
	const label2 = verdict ? "VERDICT" : lastRound ? `ROUND ${lastRound.n} / ${lastRound.of ?? 3}` : "CONVENING";
	const cfs = o.nat ? 4032 / (o.px || 240) : 9;
	if (!o.compact) out.push(`<text x="${C}" y="${n(C + R2 + (o.nat ? 8 + cfs : 17))}" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-size="${o.nat ? n2(cfs) : 9}" letter-spacing="${o.nat ? n2(cfs * .06) : 1.2}" fill="${tint}" opacity="${n2(appear)}">COUNCIL \xB7 ${label2}</text>`);
	return `<g class="lk-council">${out.join("")}</g>`;
}
function frameMarks(view, t, th, o, landed) {
	const out = [];
	const bump = [...view.fx ?? []].reverse().find((f) => f.kind === "bump" && f.at <= t);
	const flash = bump && !o.reduce ? 1 - clamp01((t - bump.at) / .9) : 0;
	const fs = o.nat ? 4032 / (o.px || 240) : 9;
	if (o.nat) out.push(`<g class="lk-epoch-ring lk-field">${epochDust({
		C,
		R: 132,
		t: o.reduce ? STILL_T2 : t,
		flash,
		muted: th.muted,
		warn: th.warn
	})}</g>`);
	else out.push(`<circle class="lk-epoch-ring" cx="${C}" cy="${C}" r="132" fill="none" stroke="${mix(th.muted, th.warn, flash)}" stroke-width="${n(.8 + 1.2 * flash)}" stroke-dasharray="1 3.5" stroke-opacity="${n2(.4 + .5 * flash)}"/>`);
	const epoch = Number(view.epoch ?? 0);
	const lab = (e, op) => `<text x="${C}" y="${n(C - 132 - 4)}" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-size="${o.nat ? n2(fs) : 9}" letter-spacing="${o.nat ? n2(fs * .06) : 1.4}" fill="${th.muted}" opacity="${n2(op)}">EPOCH ${e}</text>`;
	if (o.compact) {
		for (const l of landed) {
			const k = (t - l.at) / .5;
			if (k < 0 || k >= 1) continue;
			const a0 = Math.PI / 2 - .34 - .2 * eo(k);
			const a1 = Math.PI / 2 + .34 + .2 * eo(k);
			out.push(`<path d="M${n(C + 132 * Math.cos(a1))} ${n(C + 132 * Math.sin(a1))}A132 132 0 0 0 ${n(C + 132 * Math.cos(a0))} ${n(C + 132 * Math.sin(a0))}" fill="none" stroke="${l.c}" stroke-width="2.4" stroke-linecap="round" stroke-opacity="${n2(1 - k)}"/>`);
		}
		return out.join("");
	}
	if (bump && !o.reduce && t - bump.at < th.motion.ease) {
		const k = io((t - bump.at) / th.motion.ease);
		out.push(lab(bump.from, 1 - k), lab(epoch, k));
	} else out.push(lab(epoch, 1));
	let glow = "";
	for (const l of landed) {
		const k = (t - l.at) / .45;
		if (k >= 0 && k < 1) glow += `<rect x="${n(C - 26 - 5 * eo(k))}" y="${n(287 - 3 * eo(k))}" width="${n(52 + 10 * eo(k))}" height="${n(18 + 6 * eo(k))}" rx="6" fill="none" stroke="${l.c}" stroke-width="1.5" stroke-opacity="${n2(1 - k)}"/>`;
	}
	if (o.hero) {
		for (const l of landed) {
			const k = (t - l.at) / .5;
			if (k < 0 || k >= 1) continue;
			const a0 = Math.PI / 2 - .34 - .2 * eo(k);
			const a1 = Math.PI / 2 + .34 + .2 * eo(k);
			out.push(`<path d="M${n(C + 132 * Math.cos(a1))} ${n(C + 132 * Math.sin(a1))}A132 132 0 0 0 ${n(C + 132 * Math.cos(a0))} ${n(C + 132 * Math.sin(a0))}" fill="none" stroke="${l.c}" stroke-width="2.4" stroke-linecap="round" stroke-opacity="${n2(1 - k)}"/>`);
		}
		return out.join("");
	}
	if (o.nat) {
		const sw = 26 + fs * 1.2;
		const sh = 9 + fs * .4;
		out.push(glow, `<rect x="${n(C - sw)}" y="${n(296 - sh)}" width="${n(2 * sw)}" height="${n(2 * sh)}" rx="4" fill="${th.panel}" stroke="${th.border}" stroke-width="1"/>`, `<text x="${C}" y="${n(296 + fs * .35)}" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-size="${n2(fs)}" letter-spacing="${n2(fs * .06)}" fill="${th.muted}">BOARD</text>`);
		return out.join("");
	}
	out.push(glow, `<rect x="${C - 26}" y="287" width="52" height="18" rx="4" fill="${th.panel}" stroke="${th.border}" stroke-width="1"/>`, `<text x="${C}" y="299" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-size="8.5" letter-spacing="1.4" fill="${th.muted}">BOARD</text>`);
	return out.join("");
}
function nativeWake(view, lane, s, lanes2, ot, t, th) {
	if (s.parked || lane.away || lane.state === "blocked") return "";
	const hold = (lane.hold ?? []).find(([h0, h1]) => t >= h0 && (h1 == null || t < h1));
	const born = lane.since != null ? t - lane.since : null;
	const retire = lane.retiredAt != null && t >= lane.retiredAt ? Math.max(0, 1 - (t - lane.retiredAt) / .45) : 1;
	const a = (born == null ? 1 : io(clamp01((born - .4) / 1))) * retire;
	if (a <= .003) return "";
	return wakeMarks({
		role: lane.role,
		tint: roleTint(th, lane.role),
		seed: `${lane.id}`,
		a,
		C,
		stretch: lane.state === "thinking" ? 1.6 : 1,
		shift: hold ? t - hold[0] : 0,
		at: (age) => trailPoint(lane, lanes2, ot, age, t, th.motion)
	});
}
function renderLaneOrbit(view, t, o = {}) {
	const th = theme(o.theme);
	const lanes2 = view?.lanes ?? [];
	const ot = o.orbitT ?? t;
	const size = o.size ?? 240;
	const m = th.motion;
	const layout = orbitLayout(lanes2, ot, o.reduce, t, m);
	const memo3 = /* @__PURE__ */ new Map();
	const layoutAt = (time) => {
		if (!memo3.has(time)) memo3.set(time, orbitLayout(lanes2, time === t ? ot : time, o.reduce, time, m));
		return memo3.get(time);
	};
	memo3.set(t, layout);
	const call = view?.call ?? {};
	const state = call.state ?? "idle";
	const subOrbs = Boolean(orbAdapter(o.orb, th).drawsPlanets);
	const nat = Boolean(subOrbs && th.jarvis?.native);
	const lo = subOrbs ? {
		...o,
		subOrbs,
		nat,
		px: size
	} : o;
	const retireTrack2 = subOrbs && !o.reduce ? orbAdapter(o.orb, th).retireTrack : null;
	const clearR = Math.min(...Object.values(ORBIT_R));
	const followRetire = retireTrack2 ? (i, p) => lanes2[i].retiredAt != null && ot >= lanes2[i].retiredAt ? retireTrack2(p.role, ot - lanes2[i].retiredAt, orbitRadius(p.role), clearR) : null : null;
	const fx = fxMarks(view ?? {}, lanes2, layoutAt, t, th, lo);
	const seated = councilOpen(view ?? {}, t, o);
	const layoutN = nat ? layout.map((s, i) => lifted(view ?? {}, lanes2[i], s, t, th, o)) : layout;
	const seat = (l, i) => l.role === "council" && seated > 0 ? {
		...layoutN[i],
		split: layoutN[i].split * (1 - seated)
	} : layoutN[i];
	const planets = lanes2.map((l, i) => subOrbs ? planetHit(l, seat(l, i), th, fx.tug.get(l.id)) : planetMarks(l, seat(l, i), lanes2, ot, th, o, t, fx.tug.get(l.id))).join("");
	const planetData = subOrbs ? lanes2.map((l, i) => planetInfo(view ?? {}, l, seat(l, i), lanes2, ot, th, lo, t, fx.tug.get(l.id), i, layout[i].split)) : void 0;
	const vh = o.compact ? 288 : 310;
	return `<svg xmlns="http://www.w3.org/2000/svg" class="lk-orbit" width="${size}" height="${Math.round(size * vh / 288)}" viewBox="0 0 288 ${vh}" role="img" aria-label="voice ${esc(state)}, ${lanes2.length} lane${lanes2.length === 1 ? "" : "s"}">` + frameMarks(view ?? {}, t, th, lo, fx.landed) + (nat ? fieldTracks(lanes2, layout, th, followRetire, ot, o) : tracks(lanes2, layout, th, followRetire)) + (nat && !o.compact && th.jarvis.loops !== false ? `<g class="lk-loops lk-field">${dipoleLoops({
		C,
		t: ot,
		reduce: o.reduce
	})}</g>` : "") + (th.orbBackdrop ? `<defs><radialGradient id="lkob${th.name}"><stop offset="0.55" stop-color="${th.orbBackdrop.color}" stop-opacity="${th.orbBackdrop.a}"/><stop offset="1" stop-color="${th.orbBackdrop.color}" stop-opacity="0"/></radialGradient></defs><circle cx="${C}" cy="${C}" r="${n(84 * .85)}" fill="url(#lkob${th.name})"/>` : "") + voiceOrbMarks(state, t, {
		cx: C,
		cy: C,
		size: o.compact ? 84 * 1.12 : o.hero ? 84 * HERO : 84,
		theme: th,
		reduce: o.reduce,
		orb: o.orb,
		prev: call.prev,
		since: call.at,
		fx: view?.fx,
		lanes: lanes2,
		...subOrbs ? {
			planets: planetData,
			extent: 288,
			clear: Math.min(...Object.values(ORBIT_R))
		} : {}
	}) + (nat && !o.reduce && !o.paused ? `<g class="lk-wakes">${lanes2.map((l, i) => nativeWake(view ?? {}, l, layout[i], lanes2, ot, t, th)).join("")}</g>` : "") + councilMarks(view ?? {}, t, th, lo) + fx.under + planets + fx.over + "</svg>";
}
var rgb = (c) => c.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255)).join(" ");
var jarvisNative = (th) => Boolean(th?.jarvis?.native);
function laneDot(lane, fx, t, th, reduce = false) {
	const stalled = (lane.hold ?? []).some(([h0, h1]) => t >= h0 && (h1 == null || t < h1));
	const s = subOrbOf({
		id: lane.id,
		i: 0,
		role: lane.role,
		tint: parseInt(roleTint(th, lane.role).slice(1), 16),
		x: 0,
		y: 0,
		split: 1,
		a: 1,
		t,
		state: lane.state ?? "idle",
		prevState: lane.prevState ?? null,
		stateAt: lane.stateAt ?? null,
		born: null,
		retiring: false,
		parked: lane.state === "failed" && !(lane.hold ?? []).length,
		away: Boolean(lane.away),
		blocked: lane.state === "blocked",
		stalled,
		wake: [],
		conflict: reduce ? 0 : conflictK(fx ?? [], lane.id, t),
		ages: reduce ? {} : laneAges(fx ?? [], lane, t)
	}, lookOf(th));
	const amp = Math.max(0, Math.min(1.6, s.displacement / .06 - 1 + .35 * (1 - s.cue.grey)));
	const wob = !reduce && amp > .08 && s.cue.grey < .5;
	const ph = 2 * Math.PI * t / 6.3;
	const wx = wob ? .07 * amp * Math.sin(ph) : 0;
	const wy = wob ? .05 * amp * Math.sin(ph + 1.1) : 0;
	return {
		style: [
			`--jd-c1:${rgb(s.color1)}`,
			`--jd-c2:${rgb(s.color2)}`,
			`--jd-gc:${rgb(s.glowColor)}`,
			`--jd-g:${n2(Math.max(0, s.glow - .1))}`,
			`--jd-al:${n2(s.alertMix)}`,
			`--jd-a:${n2(s.alpha)}`,
			`--jd-wx:${n2(wx)}`,
			`--jd-wy:${n2(wy)}`
		].join(";"),
		wob
	};
}
var laneDotHtml = (lane, fx, t, th, reduce) => {
	const d = laneDot(lane, fx, t, th, reduce);
	return `<span class="lk-jdot" aria-hidden="true"${d.wob ? " data-wob=\"1\"" : ""} style="${d.style}"></span>`;
};
var BILL = {
	free: "FREE",
	subscription: "SUB",
	paid: "PAID"
};
var WORDS_PER_S = 3.2;
var RETIRE_S2 = .9;
function streamWords(text, at, t, reduce, wps = WORDS_PER_S) {
	if (!text) return {
		html: "",
		done: true
	};
	if (reduce || at == null) return {
		html: esc(text),
		done: true
	};
	const words = text.split(/(\s+)/);
	let i = 0;
	const out = [];
	let done = true;
	for (const w of words) {
		if (/^\s+$/.test(w)) {
			out.push(w);
			continue;
		}
		const k = clamp01((t - at - i / wps) / .25);
		i++;
		if (k <= 0) {
			done = false;
			break;
		}
		if (k < 1) done = false;
		out.push(k < 1 ? `<span style="opacity:${n2(k)}">${esc(w)}</span>` : esc(w));
	}
	return {
		html: out.join("").replace(/\s+$/, ""),
		done
	};
}
function badges(lane) {
	const out = [];
	if (lane.provider === "local") out.push({
		text: "LOCAL",
		kind: "local"
	});
	if (lane.billing && BILL[lane.billing]) out.push({
		text: BILL[lane.billing],
		kind: lane.billing
	});
	if (lane.effort && EFFORT_PIPS[lane.effort]) out.push({
		text: lane.effort.toUpperCase(),
		kind: "effort",
		pips: EFFORT_PIPS[lane.effort]
	});
	return out;
}
function badgeHtml(b) {
	if (b.pips) return `<span class="lk-badge" data-badge="effort" title="effort: ${esc(b.text.toLowerCase())}"><span class="lk-pips" aria-label="effort ${esc(b.text.toLowerCase())}">${[
		0,
		1,
		2,
		3
	].map((i) => `<i${i < b.pips ? " class=\"on\"" : ""}></i>`).join("")}</span></span>`;
	return `<span class="lk-badge" data-badge="${b.kind}">${esc(b.text)}</span>`;
}
var PILL_WORD = {
	superseded: "REPLACED",
	retrying: "RETRYING",
	timeout: "TIMED OUT",
	blocked: "BLOCKED",
	retired: "DONE"
};
var pillWord = (s) => PILL_WORD[s] ?? String(s ?? "idle").toUpperCase();
function pillHtml(lane, t, th, o) {
	const ease = th.motion?.ease ?? .44;
	const k = o.reduce || lane.prevState == null || lane.stateAt == null ? 1 : io(clamp01((t - lane.stateAt) / ease));
	const one = (s, op, cls) => `<span class="lk-pill${cls}" data-state="${esc(s)}" style="--lk-tone:${stateTone(th, s)}${op < 1 ? `;opacity:${n2(op)}` : ""}"><i></i>${esc(pillWord(s))}</span>`;
	if (k >= 1) return `<span class="lk-pills">${one(lane.state, 1, "")}</span>`;
	return `<span class="lk-pills">${one(lane.prevState, 1 - Math.min(1, 2 * k), " lk-pill-out")}${one(lane.state, Math.max(0, 2 * k - 1), "")}</span>`;
}
function modelHtml(lane, t, th, o) {
	const ease = th.motion?.ease ?? .44;
	const label2 = esc(lane.label ?? lane.id);
	if (o.reduce || lane.modelAt == null || t - lane.modelAt >= ease || !lane.prevLabel) return `<span class="lk-model" title="${esc(lane.model ?? lane.label)}">${label2}</span>`;
	const k = clamp01((t - lane.modelAt) / ease);
	const old = k < .5;
	const s = old ? 1 - io(k * 2) : io(k * 2 - 1);
	return `<span class="lk-model lk-flip" style="transform:scaleY(${n2(Math.max(.02, s))})">${old ? esc(lane.prevLabel) : label2}</span>`;
}
function noteHtml(lane, t, th, o, lanes2) {
	const roleOf = (id) => (lanes2.find((l) => l.id === id)?.role ?? String(id ?? "")).toUpperCase();
	const ease = th.motion?.ease ?? .44;
	const fade = (at) => o.reduce || at == null ? 1 : io(clamp01((t - at) / ease));
	if (lane.state === "blocked") return `<p class="lk-note" data-note="blocked" style="opacity:${n2(fade(lane.stateAt))}"><span class="lk-lock" aria-hidden="true"></span>${esc(lane.note ?? "Blocked by the privacy filter.")}</p>`;
	if (lane.state === "timeout") return `<p class="lk-note" data-note="timeout" style="opacity:${n2(fade(lane.stateAt))}">No answer in time. Dropped from this turn.</p>`;
	if (lane.state === "retrying") return `<p class="lk-note" data-note="retry" style="opacity:${n2(fade(lane.stateAt))}">${lane.prevLabel ? `Timed out on ${esc(lane.prevLabel)}. Retrying on ${esc(lane.label)}.` : "Retrying."}</p>`;
	if (lane.kind === "meta" && lane.to) return `<p class="lk-note" data-note="escalated" style="opacity:${n2(fade(lane.textAt))}">Escalated to ${esc(roleOf(lane.to))}.</p>`;
	if (lane.superseded) {
		const old = o.topicAt != null && lane.superseded.at < o.topicAt;
		const op = old ? 1 - fade(o.topicAt) : fade(lane.superseded.at);
		if (!old || op > .003) return `<p class="lk-note" data-note="replaced" style="opacity:${n2(op)}">Replaced by ${esc(roleOf(lane.superseded.by))}.</p>`;
	}
	return "";
}
function laneRow(lane, t, o = {}, lanes2 = []) {
	const th = theme(o.theme);
	const c = laneHue(th, lane);
	const rc = roleTint(th, lane.role);
	let rk = o.reduce ? 1 : eo(clamp01(laneSplit({
		...lane,
		retiredAt: null
	}, t, th.motion)));
	let exit = 1;
	if (lane.retiredAt != null) {
		exit = o.reduce ? t >= lane.retiredAt ? 0 : 1 : 1 - io(clamp01((t - lane.retiredAt - .5) / RETIRE_S2));
		if (exit <= .003) return "";
		rk = Math.min(rk, exit);
	}
	if (rk <= .003) return "";
	let words = "";
	if (o.noQuotes) {} else if (lane.superseded && !lane.text) words = `<p class="lk-words lk-struck">\u201C<s>${esc(lane.superseded.text)}</s>\u201D</p>`;
	else if (lane.text) {
		const s = streamWords(lane.text, lane.textAt, t, o.reduce);
		words = s.html ? `<p class="lk-words">\u201C${s.html}${s.done ? "”" : "<span class=\"lk-caret\"></span>"}</p>` : "";
	} else if (lane.state === "thinking" || lane.state === "retrying") words = "<p class=\"lk-words lk-wait\"><i></i><i></i><i></i></p>";
	const prog2 = lane.progress != null ? `<div class="lk-progress" role="progressbar" aria-valuenow="${Math.round(lane.progress * 100)}"><i style="width:${(clamp01(lane.progress) * 100).toFixed(1)}%"></i></div>` : "";
	const collapse = exit < 1 ? `;max-height:${(exit * 140).toFixed(1)}px;overflow:hidden` : "";
	const style = `--lk-c:${c};--lk-rc:${rc};opacity:${n2(rk)};transform:translateX(${n2((1 - rk) * (exit < 1 ? -18 : 18))}px)${collapse}`;
	return `<li class="lk-row" data-lane="${esc(lane.id)}" data-role="${lane.role}" data-state="${esc(lane.state)}" style="${style}"><div class="lk-row-head">${jarvisNative(th) ? laneDotHtml(lane, o.fx, t, th, o.reduce) : "<span class=\"lk-swatch\" aria-hidden=\"true\"><i></i></span>"}<span class="lk-role">${lane.role.toUpperCase()}</span>` + modelHtml(lane, t, th, o) + (badges(lane).length ? `<span class="lk-badges">${badges(lane).map(badgeHtml).join("")}</span>` : "") + pillHtml(lane, t, th, o) + "</div>" + words + prog2 + noteHtml(lane, t, th, o, lanes2) + "</li>";
}
function renderLaneRail(view, t, o = {}) {
	const lanes2 = view?.lanes ?? [];
	const ro = jarvisNative(theme(o.theme)) ? {
		...o,
		fx: view?.fx ?? []
	} : o;
	const rows = lanes2.map((l) => laneRow(l, t, ro, lanes2)).join("");
	const active = lanes2.filter((l) => l.state !== "retired").length;
	const live = lanes2.filter((l) => l.state === "thinking" || l.state === "retrying").length;
	return `<section class="lk-rail" aria-label="Helper lanes"><header class="lk-head"><span class="lk-micro">HELPER LANES</span><span class="lk-count">${lanes2.length ? `${active} lane${active === 1 ? "" : "s"}${live ? ` \xB7 ${live} thinking` : ""}` : "no lanes yet"}</span><span class="lk-epoch" title="Blackboard epoch: bumps on every barge-in">epoch ${Number(view?.epoch ?? 0)}</span></header><ol class="lk-rows">${rows || "<li class=\"lk-empty\">Helper lanes appear here when the voice hands work off.</li>"}</ol></section>`;
}
var feedInit = () => ({
	epoch: 0,
	items: [],
	bumps: []
});
var key = (e) => String(e.id);
function feedReduce(prev, read, at = 0) {
	const src = read ?? {};
	const epoch = Number(src.epoch ?? prev.epoch ?? 0);
	const entries = Array.isArray(src.entries) ? src.entries : [];
	const byId = new Map(prev.items.map((i) => [i.key, { ...i }]));
	const live = /* @__PURE__ */ new Set();
	for (const e of entries) {
		const k = key(e);
		live.add(k);
		const old = byId.get(k);
		const status = e.status ?? "draft";
		byId.set(k, {
			key: k,
			id: e.id,
			author: String(e.author ?? ""),
			text: String(e.text ?? ""),
			kind: e.kind ?? "answer",
			confidence: e.confidence ?? null,
			epoch: Number(e.epoch ?? epoch),
			status,
			supersedes: e.supersedes ?? null,
			supersededBy: e.superseded_by ?? null,
			verifiedBy: e.verified_by ?? null,
			to: e.to ?? null,
			progress: e.progress ?? null,
			disputes: e.disputes ?? null,
			seats: e.seats ?? null,
			rounds: e.rounds ?? null,
			at: old?.at ?? at,
			statusAt: old && old.status !== status ? at : old?.statusAt ?? at,
			prevStatus: old && old.status !== status ? old.status : old?.prevStatus ?? null,
			view: "current",
			viewAt: old?.view === "current" ? old.viewAt : at
		});
	}
	for (const [k, item] of byId) {
		if (live.has(k) || item.view === "dropped" || item.view === "blocked") continue;
		const by = entries.find((e) => e.supersedes != null && String(e.supersedes) === k);
		if (item.view === "current") {
			if (by || item.supersededBy != null) {
				item.view = "superseded";
				item.supersededBy = by ? by.id : item.supersededBy;
			} else item.view = item.epoch < epoch ? "stale" : "evicted";
			item.viewAt = at;
		}
		if (item.epoch < epoch && !item.staleAt) item.staleAt = at;
	}
	for (const d of Array.isArray(src.dropped) ? src.dropped : []) {
		const k = `dropped:${d.author}:${d.epoch}:${d.text}`;
		if (!byId.has(k)) byId.set(k, {
			key: k,
			id: null,
			author: String(d.author ?? ""),
			text: String(d.text ?? ""),
			kind: "answer",
			confidence: null,
			epoch: Number(d.epoch ?? 0),
			status: "draft",
			supersedes: null,
			supersededBy: null,
			verifiedBy: null,
			at,
			statusAt: at,
			view: "dropped",
			viewAt: at,
			refusedAt: epoch
		});
	}
	for (const b of Array.isArray(src.blocked) ? src.blocked : []) {
		const k = `blocked:${b.author}:${b.epoch ?? epoch}`;
		if (!byId.has(k)) byId.set(k, {
			key: k,
			id: null,
			author: String(b.author ?? ""),
			text: String(b.reason ?? "Blocked by the privacy filter."),
			kind: "blocked",
			confidence: null,
			epoch: Number(b.epoch ?? epoch),
			status: "draft",
			supersedes: null,
			supersededBy: null,
			verifiedBy: null,
			at,
			statusAt: at,
			view: "blocked",
			viewAt: at
		});
	}
	const bumps = epoch > prev.epoch ? [...prev.bumps, {
		epoch,
		at,
		reason: src.reason ?? "barge-in"
	}] : prev.bumps;
	return {
		epoch,
		items: [...byId.values()].sort((a, b) => a.at - b.at || (a.id ?? 1e9) - (b.id ?? 1e9) || (a.key < b.key ? -1 : 1)),
		bumps
	};
}
var feedFrom = (reads, t = 1e400) => reads.filter((r) => r.at <= t).reduce((f, r) => feedReduce(f, r.read, r.at), feedInit());
function chainOf(feed, item) {
	const out = [];
	let cur = item;
	const seen = /* @__PURE__ */ new Set();
	while (cur && cur.supersedes != null && !seen.has(cur.key)) {
		seen.add(cur.key);
		cur = feed.items.find((i) => i.key === String(cur.supersedes));
		if (cur) out.unshift(cur);
	}
	return out;
}
function supersededOf(feed, laneId) {
	const mine = (feed?.items ?? []).filter((i) => i.author === laneId && i.view === "superseded");
	const last = mine[mine.length - 1];
	if (!last) return null;
	const by = feed.items.find((i) => i.id != null && i.id === last.supersededBy);
	return {
		text: last.text,
		by: by?.author ?? null,
		at: last.viewAt
	};
}
var STATUS_WORD = {
	draft: "DRAFT",
	verified: "VERIFIED",
	corrected: "CORRECTED"
};
var LAND = FX_DUR.packet;
function who(author, lanes2) {
	const lane = lanes2.find((l) => l.id === author);
	return {
		name: lane?.label ?? author,
		role: lane?.role ?? inferRole(author, lane?.role),
		lane: lane ?? { role: inferRole(author) }
	};
}
var CHECK = (k) => `<svg class="lk-check" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.2 6.4l2.4 2.4l5.2-5.6" pathLength="1" stroke-dasharray="${n2(k)} 1"/></svg>`;
function entryHtml(item, feed, lanes2, t, th, o, extraOpacity = 1, collapse = 1) {
	const w = who(item.author, lanes2);
	const c = laneHue(th, w.lane);
	const rc = roleTint(th, w.role);
	const ease = th.motion?.ease ?? .44;
	const view = item.view;
	const lands = view === "current" || view === "superseded";
	const at = item.at + (lands ? LAND : 0);
	const morphs = view === "current" && item.supersedes != null && feed.items.some((i) => i.key === String(item.supersedes));
	const inK = o.reduce || morphs && t >= at ? 1 : io(clamp01((t - at) / ease));
	if (inK <= .003) return "";
	let tag = "";
	const sinceStatus = t - (item.statusAt + LAND);
	if (view === "stale") tag = `<span class="lk-tag" data-tag="stale">CANCELLED \xB7 EPOCH ${item.epoch}</span>`;
	else if (view === "dropped") tag = `<span class="lk-tag" data-tag="dropped">LATE \xB7 REFUSED (EPOCH ${item.epoch} &lt; ${item.refusedAt})</span>`;
	else if (view === "blocked") tag = "<span class=\"lk-tag\" data-tag=\"blocked\"><span class=\"lk-lock\" aria-hidden=\"true\"></span>PRIVACY · NOT SENT</span>";
	else if (item.kind === "meta") tag = `<span class="lk-tag" data-tag="meta">ESCALATED \u2192 ${esc(who(item.to, lanes2).role.toUpperCase())}</span>`;
	else if (item.kind === "verdict") tag = `<span class="lk-status" data-status="verdict">VERDICT${item.seats ? ` \xB7 ${item.seats} SEATS` : ""}${item.rounds ? ` \xB7 ${item.rounds} ROUNDS` : ""}</span>`;
	else if (item.kind === "progress") tag = `<span class="lk-status" data-status="progress">${Math.round((item.progress ?? 0) * 100)}%</span>`;
	else {
		const shown = item.prevStatus && sinceStatus < 0 ? item.prevStatus : item.status;
		const k = o.reduce || !item.prevStatus ? 1 : io(clamp01(sinceStatus / ease));
		const check = shown === "verified" ? CHECK(o.reduce ? 1 : clamp01(sinceStatus / .4)) : "";
		const word = (s) => `${STATUS_WORD[s] ?? esc(String(s).toUpperCase())}${s === "verified" && item.verifiedBy ? ` BY ${esc(who(item.verifiedBy, lanes2).role.toUpperCase())}` : ""}`;
		tag = `<span class="lk-status" data-status="${shown}"${k < 1 && shown === item.status ? ` style="opacity:${n2(k)}"` : ""}>${check}${word(shown)}</span>`;
	}
	const dis = item.disputes != null && view === "current" ? `<span class="lk-tag" data-tag="disputes">DISPUTES ${esc(who(feed.items.find((i) => i.id === item.disputes)?.author, lanes2).role.toUpperCase())}</span>` : "";
	const conf = item.confidence != null && view === "current" && item.kind !== "progress" ? `<span class="lk-conf" title="confidence">${Math.round(item.confidence * 100)}%</span>` : "";
	const land = o.reduce ? 0 : 1 - clamp01((t - at) / .7);
	const sweep = !o.reduce && item.status === "verified" && sinceStatus >= 0 && sinceStatus < .7 ? sinceStatus / .7 : -1;
	const chain = chainOf(feed, item);
	let was = "";
	let body2 = `<p class="lk-text">${esc(item.text)}</p>`;
	if (item.kind === "progress") {
		const steps = [...chain, item];
		const prevP = chain.length ? chain[chain.length - 1].progress ?? 0 : 0;
		const pk = o.reduce ? 1 : io(clamp01((t - at) / ease));
		const p = prevP + ((item.progress ?? 0) - prevP) * pk;
		body2 = `<ol class="lk-steps">${steps.map((s, i) => `<li${i === steps.length - 1 ? ` class="lk-step-new" style="opacity:${n2(pk)}"` : ""}>${CHECK(1)}${esc(s.text)}</li>`).join("")}</ol><div class="lk-progress"><i style="width:${(p * 100).toFixed(1)}%"></i></div>`;
	} else if (chain.length && view === "current") {
		const k = o.reduce ? 1 : clamp01((t - at) / ease);
		const strike = Math.round(io(clamp01(k * 1.6)) * 100);
		const slide = io(clamp01((k - .3) / .7));
		was = chain.map((old) => `<p class="lk-was" style="opacity:${n2(.4 + .6 * slide)};transform:translateY(${n2((1 - slide) * -10)}px)"><span class="lk-was-tag">${esc(who(old.author, lanes2).role.toUpperCase())} ${STATUS_WORD[old.status] ?? ""} \xB7 SUPERSEDED</span><s style="--lk-strike:${strike}%">${esc(old.text)}</s></p>`).join("");
		body2 = `<p class="lk-text" style="opacity:${n2(o.reduce ? 1 : io(clamp01(k * 1.4)))}">${esc(item.text)}</p>`;
	}
	let op = inKOp(view, item, t, ease, o);
	op *= extraOpacity;
	let dx = 0;
	if (view === "dropped" && !o.reduce) {
		const k = clamp01((t - item.at) / .6);
		dx = 7 * Math.sin(k * Math.PI * 5) * (1 - k);
	}
	const dy = (1 - inK) * -10;
	const styles = [
		`--lk-c:${c}`,
		`--lk-rc:${rc}`,
		`opacity:${n2(op * inK)}`
	];
	if (dx || dy) styles.push(`transform:translate(${n2(dx)}px,${n2(dy)}px)`);
	if (land > 0) styles.push(`--lk-land:${n2(land)}`);
	if (sweep >= 0) styles.push(`--lk-sweep:${(sweep * 140 - 20).toFixed(1)}%`);
	if (collapse < 1) styles.push(`max-height:${(collapse * 160).toFixed(1)}px`, "overflow:hidden", `margin-top:${(collapse * 6).toFixed(1)}px`);
	return `<li class="${`lk-entry${land > 0 ? " lk-landing" : ""}${sweep >= 0 ? " lk-sweep" : ""}`}" data-view="${view}" data-kind="${esc(item.kind)}" data-status="${item.status}" data-author="${esc(item.author)}" style="${styles.join(";")}"><div class="lk-entry-head"><i class="lk-dot"></i><span class="lk-role">${w.role.toUpperCase()}</span><span class="lk-author">${esc(w.name)}</span>${dis}${tag}${conf}</div>` + body2 + was + "</li>";
}
function inKOp(view, item, t, ease, o) {
	if (view === "stale") {
		const at = item.viewAt ?? item.staleAt ?? 0;
		return 1 - .45 * (o.reduce ? 1 : io(clamp01((t - at) / ease)));
	}
	if (view === "dropped" || view === "blocked") return view === "dropped" ? .7 : 1;
	return 1;
}
function sortAt(item, feed) {
	const chain = chainOf(feed, item);
	return chain.length ? chain[0].at : item.at;
}
function renderBlackboardFeed(feed, t, o = {}) {
	const th = theme(o.theme);
	const lanes2 = o.lanes ?? [];
	const ease = th.motion?.ease ?? .44;
	const pending = (i) => {
		if (i.view !== "superseded" || o.reduce) return false;
		const by = feed.items.find((x) => x.id != null && x.id === i.supersededBy);
		return by && t < by.at + LAND;
	};
	const shown = (feed?.items ?? []).filter((i) => (i.view !== "superseded" || pending(i)) && i.view !== "evicted").map((i) => pending(i) ? {
		...i,
		view: "current"
	} : i);
	const rows = [];
	for (const item of shown) {
		const lands = item.view === "current";
		const visibleAt = item.at + (lands ? LAND : 0);
		if (!o.reduce && t < visibleAt) continue;
		rows.push({
			at: sortAt(item, feed),
			key: item.key,
			appear: visibleAt,
			item
		});
	}
	for (const b of feed?.bumps ?? []) rows.push({
		at: b.at,
		bump: b,
		appear: b.at,
		key: `bump:${b.epoch}`
	});
	rows.sort((a, b) => a.at - b.at || (a.bump ? 1 : 0) - (b.bump ? 1 : 0));
	const max = o.max ?? 8;
	const tail = rows.slice(-max);
	const gone = rows.length > max ? rows[rows.length - max - 1] : null;
	const newest = Math.max(...tail.map((r) => r.appear), -1e400);
	const html = [];
	if (gone && !o.reduce && t - newest < ease) {
		const k = 1 - io(clamp01((t - newest) / ease));
		html.push(gone.bump ? "" : entryHtml(gone.item, feed, lanes2, t, th, o, k, k));
	}
	for (const r of tail) if (r.bump) {
		const k = o.reduce ? 1 : eo(clamp01((t - r.bump.at) / ease));
		html.push(`<li class="lk-bump" style="opacity:${n2(k)};--lk-grow:${n2(k)}"><span>${esc(r.bump.reason ?? "barge-in").toUpperCase()} \xB7 EPOCH ${r.bump.epoch}</span></li>`);
	} else html.push(entryHtml(r.item, feed, lanes2, t, th, o));
	return `<section class="lk-feed" aria-label="Blackboard"><header class="lk-head"><span class="lk-micro">BLACKBOARD</span><span class="lk-count">${shown.filter((i) => i.view === "current" && (o.reduce || t >= i.at + LAND)).length} current</span></header><ol class="lk-entries">${html.join("") || "<li class=\"lk-empty\">Nothing on the board yet.</li>"}</ol></section>`;
}
Object.freeze([
	"needs",
	"conclusion",
	"open",
	"changed"
]);
var LEAD_ORDER = Object.freeze([
	"large",
	"agent",
	"council",
	"small",
	"fast"
]);
var LANE_WEIGHT = .7;
var VERIFIED_FLOOR = .85;
var r2 = (x) => Math.round(x * 100) / 100;
var clone = (s) => typeof structuredClone === "function" ? structuredClone(s) : JSON.parse(JSON.stringify(s));
function contextInit(opts = {}) {
	return {
		cap: Math.max(3, Math.min(5, opts.cap ?? 5)),
		fadeAfter: opts.fadeAfter ?? 180,
		epoch: 0,
		at: 0,
		topic: null,
		topics: [],
		question: null,
		questions: [],
		cards: [],
		voided: [],
		interrupts: [],
		reads: [],
		ended: null,
		kept: null
	};
}
function combineConfidence(list, verified = false) {
	let miss = 1;
	for (const c of list) miss *= 1 - LANE_WEIGHT * Math.max(0, Math.min(1, c ?? 0));
	const p = 1 - miss;
	return r2(Math.min(.99, verified ? Math.max(VERIFIED_FLOOR, p) : p));
}
function cardKind(c) {
	if (c.needs) return c.needs.resolved != null ? "resolved" : "needs";
	if (c.claim == null) return "open";
	if (c.changedAt != null && (c.heardAt == null || c.heardAt < c.changedAt)) return "changed";
	return "conclusion";
}
var isHeard = (c) => c.heardVersion != null && c.heardVersion === c.version;
function editSlot(card, at, state) {
	const refuted = new Set(card.evidence.filter((e) => e.corrects != null).map((e) => e.corrects));
	const groups = /* @__PURE__ */ new Map();
	for (const e of card.evidence) {
		if (card.floor != null && e.at < card.floor) continue;
		if (!groups.has(e.claim)) groups.set(e.claim, {
			claim: e.claim,
			text: e.text,
			detail: e.detail ?? null,
			lanes: /* @__PURE__ */ new Map(),
			verified: false,
			at: e.at,
			say: null
		});
		const g = groups.get(e.claim);
		const prev = g.lanes.get(e.lane);
		if (!prev || e.verified && !prev.verified || (e.confidence ?? 0) > (prev.confidence ?? 0)) g.lanes.set(e.lane, {
			lane: e.lane,
			role: e.role,
			label: e.label ?? null,
			at: prev?.at ?? e.at,
			confidence: e.confidence ?? 0,
			verified: Boolean(e.verified)
		});
		if (e.verified) g.verified = true;
		if (e.say) g.say = e.say;
		g.at = Math.max(g.at, e.at);
	}
	const promotable = [...groups.values()].filter((g) => !refuted.has(g.claim) && (g.verified || g.lanes.size >= 2));
	for (const g of promotable) g.confidence = combineConfidence([...g.lanes.values()].map((l) => l.confidence), g.verified);
	promotable.sort((a, b) => Number(b.verified) - Number(a.verified) || b.confidence - a.confidence || b.at - a.at);
	const win2 = promotable[0];
	if (!win2) {
		if (card.claim != null && refuted.has(card.claim)) {
			card.history.push({
				claim: card.claim,
				text: card.text,
				detail: card.detail,
				confidence: card.confidence,
				support: card.support,
				until: at,
				heard: isHeard(card)
			});
			Object.assign(card, {
				claim: null,
				text: null,
				detail: null,
				confidence: null,
				support: [],
				verified: false,
				version: card.version + 1,
				revisedAt: at
			});
		}
		return card;
	}
	const support = [...win2.lanes.values()].sort((a, b) => a.at - b.at);
	if (card.claim == null) {
		const lost = card.history[card.history.length - 1];
		const regained = lost?.heard && lost.until === card.revisedAt;
		Object.assign(card, {
			claim: win2.claim,
			text: win2.text,
			detail: win2.detail,
			confidence: win2.confidence,
			support,
			verified: win2.verified,
			promotedAt: at,
			version: card.version + 1
		});
		if (regained) {
			card.changedAt = at;
			state.interrupts.push({
				card: card.id,
				at,
				from: lost.text,
				to: win2.text,
				say: win2.say ?? `Correction: ${win2.text}`
			});
		}
	} else if (win2.claim !== card.claim) {
		const heardOld = isHeard(card);
		card.history.push({
			claim: card.claim,
			text: card.text,
			detail: card.detail,
			confidence: card.confidence,
			support: card.support,
			until: at
		});
		const from = card.text;
		Object.assign(card, {
			claim: win2.claim,
			text: win2.text,
			detail: win2.detail,
			confidence: win2.confidence,
			support,
			verified: win2.verified,
			version: card.version + 1
		});
		if (heardOld) {
			card.changedAt = at;
			state.interrupts.push({
				card: card.id,
				at,
				from,
				to: win2.text,
				say: win2.say ?? `Correction: ${win2.text}`
			});
		} else card.revisedAt = at;
	} else Object.assign(card, {
		text: win2.text,
		detail: win2.detail,
		confidence: win2.confidence,
		support,
		verified: win2.verified
	});
	return card;
}
function newCard(state, id, at, extra) {
	return {
		id,
		topic: state.topic,
		q: state.question,
		question: null,
		label: null,
		claim: null,
		text: null,
		detail: null,
		confidence: null,
		support: [],
		verified: false,
		evidence: [],
		history: [],
		working: [],
		needs: null,
		version: 0,
		createdAt: at,
		promotedAt: null,
		changedAt: null,
		revisedAt: null,
		speakingAt: null,
		heardAt: null,
		heardVersion: null,
		shelvedAt: null,
		endedAt: null,
		floor: null,
		...extra
	};
}
function contextReduce(prev, ev) {
	if (!ev || typeof ev !== "object") return prev;
	const s = clone(prev);
	const at = Number(ev.at ?? s.at ?? 0);
	s.at = Math.max(s.at, at);
	const card = (id) => s.cards.find((c) => c.id === id);
	const stale = (e) => e.epoch != null && e.epoch < s.epoch;
	switch (ev.type) {
		case "topic":
			if (ev.id === s.topic) break;
			for (const c of s.cards) if (c.topic === s.topic && c.shelvedAt == null && !(c.needs && c.needs.resolved == null)) c.shelvedAt = at;
			s.topic = ev.id;
			s.topics.push({
				id: ev.id,
				title: ev.title ?? ev.id,
				at
			});
			break;
		case "ask":
			s.question = ev.id;
			s.questions.push({
				id: ev.id,
				text: ev.text ?? "",
				at
			});
			break;
		case "slot":
			if (!card(ev.id)) s.cards.push(newCard(s, ev.id, at, {
				question: ev.question ?? ev.label ?? ev.id,
				label: ev.label ?? ev.question ?? ev.id,
				tag: ev.tag ?? ev.label ?? ev.id,
				q: ev.q ?? s.question
			}));
			break;
		case "work": {
			if (stale(ev)) {
				s.voided.push({
					...ev,
					at,
					why: "stale epoch"
				});
				break;
			}
			const c = card(ev.slot);
			if (!c) break;
			for (const o of s.cards) o.working = o.working.filter((w) => w.lane !== ev.lane);
			c.working.push({
				lane: ev.lane,
				role: ev.role ?? "small",
				label: ev.label ?? null,
				at,
				epoch: ev.epoch ?? s.epoch
			});
			break;
		}
		case "evidence": {
			if (stale(ev)) {
				s.voided.push({
					...ev,
					at,
					why: "stale epoch"
				});
				break;
			}
			const c = card(ev.slot);
			if (!c || c.shelvedAt != null || s.ended != null) break;
			c.working = c.working.filter((w) => w.lane !== ev.lane);
			if (ev.corrects != null && ev.corrects === c.claim && isHeard(c)) c.floor = at;
			c.evidence.push({
				lane: ev.lane,
				role: ev.role ?? "small",
				label: ev.label ?? null,
				claim: ev.claim ?? ev.text,
				text: ev.text ?? ev.claim,
				detail: ev.detail ?? null,
				confidence: ev.confidence ?? 0,
				verified: Boolean(ev.verified),
				corrects: ev.corrects ?? null,
				say: ev.say ?? null,
				at,
				epoch: ev.epoch ?? s.epoch
			});
			editSlot(c, at, s);
			break;
		}
		case "decision":
			if (!card(ev.id)) s.cards.push(newCard(s, ev.id, at, {
				question: ev.text,
				label: "Needs you",
				claim: ev.id,
				text: ev.text,
				version: 1,
				promotedAt: at,
				needs: {
					actions: ev.actions ?? [],
					resolved: null,
					resolvedAt: null
				},
				support: ev.lane ? [{
					lane: ev.lane,
					role: ev.role ?? "agent",
					at,
					confidence: 1,
					verified: true
				}] : []
			}));
			break;
		case "resolve": {
			const c = card(ev.id);
			if (c?.needs) Object.assign(c.needs, {
				resolved: ev.choice ?? "done",
				resolvedAt: at
			});
			break;
		}
		case "speak":
			for (const id of ev.ids ?? []) {
				const c = card(id);
				if (c) c.speakingAt = at;
			}
			break;
		case "heard":
			for (const id of ev.ids ?? []) {
				const c = card(id);
				if (c) Object.assign(c, {
					heardAt: at,
					heardVersion: c.version,
					speakingAt: null
				});
			}
			break;
		case "read":
			s.reads.push(at);
			break;
		case "bump":
			s.epoch += 1;
			for (const c of s.cards) {
				for (const w of c.working) s.voided.push({
					type: "work",
					slot: c.id,
					lane: w.lane,
					role: w.role,
					at,
					why: ev.reason ?? "barge-in"
				});
				c.working = [];
			}
			break;
		case "end":
			s.ended = at;
			for (const c of s.cards) if (c.endedAt == null) c.endedAt = at;
			s.kept = ev.keep ? {
				at,
				topics: s.topics.filter((t) => t.id === s.topic).map((t) => ({
					...t,
					cards: s.cards.filter((c) => c.topic === t.id && c.claim != null && cardKind(c) !== "resolved").map((c) => ({
						id: c.id,
						kind: cardKind(c),
						slot: c.question,
						claim: c.text
					}))
				})).filter((t) => t.cards.length)
			} : null;
			break;
		default: return prev;
	}
	return s;
}
function rankCards(state) {
	const live = state.cards.filter((c) => (c.topic === state.topic || cardKind(c) === "needs") && c.shelvedAt == null && state.ended == null && cardKind(c) !== "resolved");
	const key2 = (c) => {
		const kind = cardKind(c);
		return [
			kind === "needs" ? 0 : 1,
			c.q === state.question ? 0 : 1,
			kind === "changed" ? 0 : 1,
			-(c.confidence ?? -1),
			c.createdAt,
			state.cards.indexOf(c)
		];
	};
	return live.sort((a, b) => {
		const ka = key2(a);
		const kb = key2(b);
		for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return ka[i] - kb[i];
		return 0;
	});
}
function contextBoard(state, t = state.at, opts = {}) {
	const ranked = rankCards(state);
	const cap = Math.min(state.cap, opts.cap ?? 1e400);
	const visible = ranked.slice(0, cap);
	const overflow = ranked.slice(cap);
	const shelf = [];
	if (state.ended == null) {
		for (const top of state.topics) {
			const cards = state.cards.filter((c) => c.topic === top.id && c.shelvedAt != null && t - c.shelvedAt < state.fadeAfter && cardKind(c) !== "resolved" && cardKind(c) !== "open");
			if (cards.length) shelf.push({
				topic: top.id,
				title: top.title,
				at: Math.min(...cards.map((c) => c.shelvedAt)),
				cards: cards.map((c) => c.id),
				waiting: cards.filter((c) => cardKind(c) === "needs").length
			});
		}
		if (overflow.length) shelf.push({
			topic: state.topic,
			title: "More on this",
			at: state.at,
			cards: overflow.map((c) => c.id),
			waiting: overflow.filter((c) => cardKind(c) === "needs").length,
			overflow: true
		});
	}
	return {
		topic: state.topics.find((x) => x.id === state.topic) ?? null,
		visible,
		shelf,
		ended: state.ended,
		kept: state.kept
	};
}
var newsAt = (c) => Math.max(c.promotedAt ?? -1e400, c.changedAt ?? -1e400, c.revisedAt ?? -1e400, c.needs ? c.createdAt : -1e400);
function readContext(state, opts = {}) {
	const t = opts.t ?? state.at;
	const since = opts.since ?? state.reads.filter((r) => r <= t).pop() ?? -1e400;
	const { visible, topic } = contextBoard(state, t);
	const cards = visible.filter((c) => c.claim != null).map((c) => {
		const kind = cardKind(c);
		if (c.needs) return {
			id: c.id,
			kind,
			ask: c.text,
			actions: [...c.needs.actions],
			from: c.support.map((x) => x.role)[0] ?? null,
			heard: isHeard(c)
		};
		const out = {
			id: c.id,
			kind,
			slot: c.question,
			claim: c.text,
			confidence: c.confidence,
			backers: c.support.map((x) => x.role),
			verified: c.verified,
			heard: isHeard(c)
		};
		if (kind === "changed") out.was = c.history[c.history.length - 1]?.text ?? null;
		return out;
	});
	const open = visible.filter((c) => c.claim == null).map((c) => ({
		id: c.id,
		slot: c.question,
		working: c.working.map((w) => w.role)
	}));
	const pending = state.interrupts.filter((i) => {
		const c = state.cards.find((x) => x.id === i.card);
		return c && cardKind(c) === "changed" && visible.includes(c);
	}).pop();
	return {
		topic: topic?.title ?? null,
		cards,
		open,
		new_since_last_read: visible.filter((c) => newsAt(c) > since).map((c) => c.id),
		interrupt: pending ? {
			card: pending.card,
			say: pending.say
		} : null
	};
}
function contextTimeline(events = [], opts = {}) {
	const sorted = events.map((e, i) => [e, i]).sort((a, b) => (a[0].at ?? 0) - (b[0].at ?? 0) || a[1] - b[1]).map((x) => x[0]);
	const snaps = [{
		at: -1e400,
		state: contextInit(opts)
	}];
	const tl = {
		opts,
		snaps,
		events: [],
		append(ev) {
			const last = snaps[snaps.length - 1];
			const next = contextReduce(last.state, ev);
			const at = Number(ev.at ?? 0);
			if (last.at === at) last.state = next;
			else snaps.push({
				at,
				state: next
			});
			tl.events.push(ev);
			return tl;
		},
		/** Index of the newest snapshot at or before t. */
		index(t) {
			let lo = 0;
			let hi = snaps.length - 1;
			while (lo < hi) {
				const mid = lo + hi + 1 >> 1;
				if (snaps[mid].at <= t) lo = mid;
				else hi = mid - 1;
			}
			return lo;
		},
		at(t) {
			return snaps[tl.index(t)].state;
		}
	};
	for (const e of sorted) tl.append(e);
	return tl;
}
var CB_LAYOUT = Object.freeze({
	phone: {
		open: 44,
		conclusion: 64,
		changed: 84,
		needs: 72,
		gap: 8,
		fly: [-26, -86],
		cap: 4
	},
	wide: {
		open: 50,
		conclusion: 76,
		changed: 98,
		needs: 84,
		gap: 10,
		fly: [-150, -28],
		cap: 5
	}
});
var FLY_S = .62;
var SVG = (body2) => `<svg class="lk-glyph" viewBox="0 0 14 14" aria-hidden="true">${body2}</svg>`;
var CHECK2 = (k) => `<svg class="lk-cb-check" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.2 6.4l2.4 2.4l5.2-5.6" pathLength="1" stroke-dasharray="${n2(k)} 1"/></svg>`;
var CHEV = SVG("<path d=\"M3.5 5.2L7 8.7l3.5-3.5\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>");
var NOTE = SVG("<rect x=\"3\" y=\"2.2\" width=\"8\" height=\"9.6\" rx=\"1.4\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.4\"/><path d=\"M5 5.2h4M5 7.4h4M5 9.4h2.4\" stroke=\"currentColor\" stroke-width=\"1.3\" stroke-linecap=\"round\"/>");
function kindStep(c, t) {
	const steps = [["open", c.createdAt]];
	if (c.needs) return {
		kind: cardKind(c),
		prev: null,
		at: c.createdAt
	};
	if (c.promotedAt != null && c.promotedAt <= t) steps.push(["conclusion", c.promotedAt]);
	if (c.changedAt != null && c.changedAt <= t) steps.push(["changed", c.changedAt]);
	if (c.changedAt != null && c.heardAt != null && c.heardAt > c.changedAt && c.heardAt <= t) steps.push(["conclusion", c.heardAt]);
	const last = steps[steps.length - 1];
	const prev = steps.length > 1 ? steps[steps.length - 2][0] : null;
	return {
		kind: last[0],
		prev,
		at: last[1]
	};
}
function layoutOf(state, at, L2) {
	const b = contextBoard(state, at, { cap: L2.cap });
	let y = 0;
	const items = /* @__PURE__ */ new Map();
	for (const c of b.visible) {
		const h = L2[cardKind(c)] ?? L2.conclusion;
		items.set(c.id, {
			y,
			h,
			op: 1,
			s: 1
		});
		y += h + L2.gap;
	}
	return {
		items,
		total: Math.max(0, y - L2.gap),
		shelved: new Set(state.cards.filter((c) => c.shelvedAt != null).map((c) => c.id)),
		ended: state.ended != null
	};
}
function blend(from, to, dt, ease, reduce) {
	const e = reduce ? 1 : io(clamp01(dt / ease));
	const out = /* @__PURE__ */ new Map();
	for (const [id, p] of to.items) {
		const f = from.get(id);
		if (f) out.set(id, {
			y: f.y + (p.y - f.y) * e,
			h: f.h + (p.h - f.h) * e,
			op: f.op + (1 - f.op) * e,
			s: f.s + (1 - f.s) * e
		});
		else out.set(id, {
			y: p.y,
			h: p.h * e,
			op: clamp01((e - .3) / .7),
			s: 1,
			enter: true
		});
	}
	[...from].filter(([id, f]) => !to.items.has(id) && f.op > .003).sort((a, b) => a[1].y - b[1].y).forEach(([id, f], i) => {
		const ei = reduce ? 1 : io(clamp01((dt - .06 * i) / ease));
		const drift = to.shelved.has(id) ? 18 : 8;
		out.set(id, {
			y: f.y + drift * ei,
			h: f.h,
			op: f.op * (1 - ei),
			s: f.s - .03 * ei,
			leave: true
		});
	});
	return out;
}
var memo2 = /* @__PURE__ */ new WeakMap();
function positions(tl, t, L2, name, ease, reduce) {
	let m = memo2.get(tl);
	if (!m) memo2.set(tl, m = {});
	const key2 = `${name}:${ease}:${reduce ? 1 : 0}`;
	if (!m[key2] || m[key2].n !== tl.snaps.length) m[key2] = {
		n: tl.snaps.length,
		starts: [/* @__PURE__ */ new Map()],
		layouts: []
	};
	const c = m[key2];
	const lay = (k2) => {
		var _a;
		return (_a = c.layouts)[k2] ?? (_a[k2] = layoutOf(tl.snaps[k2].state, tl.snaps[k2].at, L2));
	};
	const k = tl.index(t);
	for (let i = c.starts.length; i <= k; i++) {
		const prevAt = tl.snaps[i - 1].at;
		const dt = tl.snaps[i].at - (Number.isFinite(prevAt) ? prevAt : tl.snaps[i].at - 99);
		c.starts[i] = i === 1 ? /* @__PURE__ */ new Map() : blend(c.starts[i - 1], lay(i - 1), dt, ease, reduce);
	}
	if (k === 0) return /* @__PURE__ */ new Map();
	return blend(c.starts[k], lay(k), t - tl.snaps[k].at, ease, reduce);
}
function shownConfidence(c, t, flyAt, reduce) {
	if (c.confidence == null) return null;
	const landed = c.support.filter((s, i) => reduce || t >= flyAt(s, i) + FLY_S);
	if (!landed.length) return null;
	const conf = (list) => list.length === c.support.length ? c.confidence : combineConfidence(list.map((s) => s.confidence), list.some((s) => s.verified));
	const n3 = landed.length;
	const target2 = conf(landed);
	const prev = n3 > 1 ? conf(landed.slice(0, -1)) : target2 * .6;
	const lastAt = flyAt(landed[n3 - 1], c.support.indexOf(landed[n3 - 1])) + FLY_S;
	const k = reduce ? 1 : io(clamp01((t - lastAt) / .44));
	return prev + (target2 - prev) * k;
}
function dotsHtml(c, t, th, L2, reduce, flyAt) {
	const out = [];
	c.support.forEach((s, i) => {
		const col = roleTint(th, s.role);
		const at = flyAt(s, i);
		const k = reduce ? 1 : clamp01((t - at) / FLY_S);
		if (k <= 0) return;
		const style = [`--lk-dc:${col}`];
		let cls = "lk-cb-dot";
		if (k < 1) {
			const nat = Boolean(th.jarvis?.native);
			const cl = CLAY.small;
			const sp = springTo(k * FLY_S, cl.w, cl.z, cl.v0);
			const e = nat ? sp + (1 - sp) * io(clamp01((k - .8) / .2)) : io(k);
			const [fx, fy] = L2.fly;
			style.push(`--lk-fx:${fx}px`, `--lk-fy:${fy}px`, `--lk-r:${n2(1 - e)}`, `--lk-arc:${n2((nat ? 18 : 26) * Math.sin(Math.PI * clamp01(e)))}px`, `--lk-s:${n2(1.5 - .5 * clamp01(e))}`, `opacity:${n2(.35 + .65 * Math.min(1, k * 3))}`);
			if (nat) style.push(`--lk-sx:${n2(1 + .45 * Math.pow(1 - clamp01(k * FLY_S / .5), 1.5))}`);
			cls += " lk-cb-fly";
		} else {
			const land = reduce ? 1 : clamp01((t - at - FLY_S) / .6);
			if (land < 1) {
				style.push(`--lk-ring:${n2(land)}`);
				cls += " lk-cb-landed";
			}
		}
		out.push(`<i class="${cls}"${k < 1 ? ` data-from="${esc(s.lane)}"` : ""} title="${esc(String(s.role).toUpperCase())}${s.label ? ` \xB7 ${esc(s.label)}` : ""}${s.verified ? " · verified" : ""}" style="${style.join(";")}"></i>`);
	});
	return out.join("");
}
function workDots(c, t, th, reduce) {
	return c.working.map((w, i) => {
		const op = reduce ? .9 : .35 + .65 * Math.max(0, Math.sin(t * 5.2 - i * 1.1));
		const inK = reduce ? 1 : io(clamp01((t - w.at) / .44));
		return `<i class="lk-cb-wdot" style="--lk-dc:${roleTint(th, w.role)};opacity:${n2(op * inK)};transform:scale(${n2(.4 + .6 * inK)})"></i>`;
	}).join("");
}
function openLine(c) {
	const lead = [...c.working].sort((a, b) => LEAD_ORDER.indexOf(a.role) - LEAD_ORDER.indexOf(b.role))[0];
	if (!lead) return `${c.label} \xB7 lanes starting`;
	return `${c.label} \xB7 ${lead.label ?? String(lead.role)} checking`;
}
function cardInner(c, kind, t, th, L2, o, flyAt) {
	const reduce = o.reduce;
	const heard = isHeard(c);
	const hk = c.heardAt != null && heard ? reduce ? 0 : 1 - io(clamp01((t - c.heardAt) / .44)) : 1;
	const mark = hk > .01 && kind !== "open" ? `<i class="lk-cb-new" title="not heard yet" style="transform:scale(${n2(hk)});opacity:${n2(hk)};width:${n2(6 * hk)}px;margin-right:${n2(7 * hk)}px"></i>` : "";
	if (kind === "open") return `<div class="lk-cb-row lk-cb-open-row"><span class="lk-cb-spin" aria-hidden="true">${workDots(c, t, th, reduce) || "<i class=\"lk-cb-wdot\" style=\"opacity:0.4\"></i>"}</span><span class="lk-cb-line">${esc(openLine(c))}</span></div>`;
	const conf = shownConfidence(c, t, flyAt, reduce);
	const confHtml = conf != null && !c.needs ? `<span class="lk-cb-conf">${Math.round(conf * 100)}%</span>` : "";
	const verified = c.verified && !c.needs;
	const vAt = verified ? Math.min(...c.support.filter((s) => s.verified).map((s) => flyAt(s, c.support.indexOf(s)) + FLY_S)) : null;
	const vk = verified ? reduce ? 1 : clamp01((t - vAt) / .4) : 0;
	const check = verified && vk > 0 ? `<span class="lk-cb-verified" title="verified" style="opacity:${n2(Math.min(1, vk * 2))}">${CHECK2(vk)}</span>` : "";
	const tag = kind === "needs" ? "NEEDS YOU" : kind === "changed" ? "CHANGED" : String(c.tag ?? c.label ?? "").toUpperCase();
	const dots2 = c.needs ? "" : `<span class="lk-cb-dots">${dotsHtml(c, t, th, L2, reduce, flyAt)}</span>`;
	const head2 = `<div class="lk-cb-row lk-cb-head">${mark}<span class="lk-cb-tag">${esc(tag)}</span><span class="lk-cb-end">${check}${dots2}${confHtml}</span></div>`;
	if (kind === "needs") {
		const acts = (c.needs.actions ?? []).map((a, i) => `<button type="button" class="lk-cb-act${i === 0 ? " lk-cb-primary" : ""}" data-lk-act="${esc(a)}">${esc(a)}</button>`).join("");
		return head2 + `<div class="lk-cb-row lk-cb-ask"><span class="lk-cb-claim">${esc(c.text)}</span><span class="lk-cb-acts">${acts}</span></div>`;
	}
	const swapAt = c.changedAt ?? c.revisedAt;
	const sk = swapAt != null && !reduce ? io(clamp01((t - swapAt) / .44)) : 1;
	const old = c.history[c.history.length - 1];
	let claim = `<span class="lk-cb-claim">${esc(c.text)}</span>`;
	if (sk < 1 && old) claim = `<span class="lk-cb-swap"><span class="lk-cb-claim" style="opacity:${n2(1 - sk)};transform:translateY(${n2(-6 * sk)}px)">${esc(old.text)}</span><span class="lk-cb-claim" style="opacity:${n2(sk)};transform:translateY(${n2(6 * (1 - sk))}px)">${esc(c.text)}</span></span>`;
	let body2 = `<div class="lk-cb-row lk-cb-body">${claim}</div>`;
	if (o.wide && c.detail) body2 += `<div class="lk-cb-row lk-cb-detail">${esc(c.detail)}</div>`;
	if (kind === "changed" && old) {
		const strike = reduce ? 100 : Math.round(io(clamp01((t - c.changedAt - .2) / .5)) * 100);
		body2 += `<div class="lk-cb-row lk-cb-was"><span class="lk-cb-was-tag">WAS</span><s style="--lk-strike:${strike}%">${esc(old.text)}</s></div>`;
	}
	return head2 + body2;
}
function renderContextBoard(view, t, o = {}) {
	const th = theme(o.theme);
	const tl = view?.context;
	const ease = th.motion?.ease ?? .44;
	const name = o.wide ? "wide" : "phone";
	const L2 = CB_LAYOUT[name];
	if (!tl) return `<section class="lk-cb" data-lk-cb="${name}"><header class="lk-head"><span class="lk-micro">CONTEXT</span></header></section>`;
	const state = tl.at(t);
	const board = contextBoard(state, t, { cap: L2.cap });
	const pos = positions(tl, t, L2, name, ease, o.reduce);
	const flyAt = (c) => (s, i) => Math.max(s.at, c.promotedAt ?? s.at) + (c.promotedAt != null && s.at <= c.promotedAt ? i * .16 : 0);
	const byId = (id) => state.cards.find((c) => c.id === id);
	const cards = [];
	let bottom = 0;
	for (const [id, p] of pos) {
		const c = byId(id);
		if (!c || p.op <= .003) continue;
		const ks = kindStep(c, t);
		const kr = o.reduce || ks.prev == null ? 1 : clamp01((t - ks.at) / ease);
		const fa = flyAt(c);
		let inner = cardInner(c, ks.kind, t, th, L2, o, fa);
		if (kr < 1) {
			const old = c.history[c.history.length - 1];
			const was = ks.kind === "changed" && old ? {
				...c,
				text: old.text,
				support: old.support,
				confidence: old.confidence,
				changedAt: null,
				revisedAt: null,
				history: c.history.slice(0, -1)
			} : c;
			const outK = 1 - io(clamp01(kr / .5));
			const inK = io(clamp01((kr - .3) / .7));
			inner = `<div class="lk-cb-x" style="opacity:${n2(outK)}">${cardInner(was, ks.prev, t, th, L2, {
				...o,
				reduce: true
			}, fa)}</div><div class="lk-cb-x lk-cb-x-in" style="opacity:${n2(inK)};transform:translateY(${n2(4 * (1 - inK))}px)">${inner}</div>`;
		}
		const kind = ks.kind;
		const styles = [
			`top:${n2(p.y)}px`,
			`height:${n2(p.h)}px`,
			`opacity:${n2(p.op)}`
		];
		if (p.s !== 1) styles.push(`transform:scale(${n2(p.s)})`);
		const flash = c.changedAt != null && !o.reduce ? 1 - clamp01((t - c.changedAt) / 1.6) : 0;
		if (flash > 0) styles.push(`--lk-hl:${n2(flash)}`);
		const glow = c.promotedAt != null && !o.reduce && !c.needs ? 1 - clamp01((t - c.promotedAt) / .9) : 0;
		if (glow > 0 && flash <= 0) styles.push(`--lk-glow:${n2(glow)}`);
		const pin = c.needs && !o.reduce ? 1 - clamp01((t - c.createdAt) / .9) : 0;
		if (pin > 0) styles.push(`--lk-glow:${n2(pin)}`);
		const speaking = c.speakingAt != null && c.speakingAt <= t && !isHeard(c);
		if (speaking) styles.push(`--lk-say:${n2(o.reduce ? 1 : .55 + .45 * Math.sin((t - c.speakingAt) * 3.4) ** 2)}`);
		if (th.jarvis?.native) {
			const ph = .6 * t / (2 * Math.PI);
			styles.push(`--jv-ph:${n2(ph - Math.floor(ph))}`, `--jv-br:${o.reduce ? 0 : n2(Math.sin(.6 * t))}`);
		}
		cards.push(`<li class="lk-cb-card${flash > 0 ? " lk-cb-hl" : ""}${glow > 0 || pin > 0 ? " lk-cb-glow" : ""}${speaking ? " lk-cb-say" : ""}" data-kind="${kind}" data-card="${esc(c.id)}" data-heard="${isHeard(c)}"${p.leave ? " data-leaving" : ""} style="${styles.join(";")}">${inner}</li>`);
		if (!p.leave) bottom = Math.max(bottom, p.y + p.h);
	}
	const shelf = board.shelf.map((sh) => {
		const age = t - sh.at;
		const inK = o.reduce ? 1 : io(clamp01((age - .45) / ease));
		const fade = 1 - .55 * clamp01(age / state.fadeAfter);
		const outK = o.reduce ? 1 : 1 - io(clamp01((age - state.fadeAfter + ease) / ease));
		const n3 = sh.cards.length;
		const bits = [`${n3} card${n3 === 1 ? "" : "s"}`, sh.waiting ? `${sh.waiting} waiting on you` : ""].filter(Boolean).join(" · ");
		return `<li class="lk-cb-shelf-row" style="opacity:${n2(inK * fade * outK)};max-height:${n2(40 * inK)}px;transform:translateY(${n2((1 - inK) * -8)}px)"><span class="lk-cb-tag">EARLIER</span><span class="lk-cb-shelf-title">${esc(sh.title)}</span><span class="lk-cb-shelf-sum">${esc(bits)}</span>${sh.waiting ? "<i class=\"lk-cb-wait\"></i>" : ""}<span class="lk-cb-chev">${CHEV}</span></li>`;
	}).join("");
	const topics = state.topics;
	const cur = topics[topics.length - 1];
	const prevT = topics.length > 1 ? topics[topics.length - 2] : null;
	const tk = cur && prevT && !o.reduce ? io(clamp01((t - cur.at) / ease)) : 1;
	const tOut = 1 - Math.min(1, 2 * tk);
	const tIn = Math.max(0, 2 * tk - 1);
	const title = cur ? tk < 1 ? `<span class="lk-cb-topic lk-xfade"><span style="opacity:${n2(tOut)};transform:translateY(${n2(-5 * (1 - tOut))}px)">${esc(prevT.title)}</span><span style="opacity:${n2(tIn)};transform:translateY(${n2(5 * (1 - tIn))}px)">${esc(cur.title)}</span></span>` : `<span class="lk-cb-topic"><span>${esc(cur.title)}</span></span>` : "";
	const unheard = board.visible.filter((c) => c.claim != null && !isHeard(c) && cardKind(c) !== "open").length;
	const count = state.ended == null && unheard ? `<span class="lk-cb-count"><i class="lk-cb-new"></i>${unheard} new</span>` : "<span class=\"lk-cb-count\"></span>";
	let toast = "";
	if (state.kept?.topics.length) {
		const k = o.reduce ? 1 : io(clamp01((t - state.kept.at - .35) / ease));
		const what = state.kept.topics.map((x) => x.title).join(" + ");
		const n3 = state.kept.topics.reduce((a, x) => a + x.cards.length, 0);
		toast = `<div class="lk-cb-toast" role="status" style="opacity:${n2(k)};transform:translate(-50%,${n2(14 * (1 - k))}px)"><span class="lk-cb-toast-ic">${NOTE}</span><span class="lk-cb-toast-main">Kept to notes</span><span class="lk-cb-toast-sum">${esc(what)} \xB7 ${n3} card${n3 === 1 ? "" : "s"}</span></div>`;
	} else if (state.ended != null) {
		const k = o.reduce ? 1 : io(clamp01((t - state.ended - .35) / ease));
		toast = `<div class="lk-cb-toast lk-cb-toast-quiet" role="status" style="opacity:${n2(k)};transform:translate(-50%,${n2(14 * (1 - k))}px)"><span class="lk-cb-toast-main">${state.kept ? "Nothing to keep on this topic" : "Board cleared"}</span></div>`;
	}
	const empty = !cards.length && !shelf && !toast ? `<li class="lk-cb-empty">Conclusions land here, one per question.</li>` : "";
	const dev = o.wide && !o.noDev ? renderVoiceSees(state, t, {
		...o,
		tl
	}) : "";
	return `<section class="lk-cb" data-lk-cb="${name}" aria-label="Context board"><header class="lk-head"><span class="lk-micro">CONTEXT</span>${title}${count}</header><ol class="lk-cb-stack" style="--lk-cb-h:${n2(bottom)}px">${cards.join("")}${empty}</ol><ol class="lk-cb-shelf">${shelf}</ol>${toast}</section>${dev}`;
}
function compactJson(obj) {
	const one = (v) => JSON.stringify(v).replace(/","/g, "\", \"").replace(/":/g, "\": ").replace(/,"/g, ", \"");
	return `{
${Object.entries(obj).map(([k, v]) => {
		if (Array.isArray(v) && v.length && typeof v[0] === "object") return `  "${k}": [
${v.map((x) => `    ${one(x)}`).join(",\n")}
  ]`;
		return `  "${k}": ${one(v)}`;
	}).join(",\n")}
}`;
}
function tintJson(obj, fresh = /* @__PURE__ */ new Set()) {
	return esc(compactJson(obj)).replace(/(&quot;[a-z_]+&quot;)(: )/g, "<span class=\"lk-j-k\">$1</span>$2").replace(/(&quot;id&quot;<\/span>: )&quot;([a-z0-9-]+)&quot;/g, (m, k, id) => `${k}<span class="lk-j-s${fresh.has(id) ? " lk-j-fresh" : ""}">&quot;${id}&quot;</span>`).replace(/(<\/span>: )(-?\d+(\.\d+)?|true|false|null)(?=[,}\]\n]|$)/g, "$1<span class=\"lk-j-n\">$2</span>");
}
function readoutParts(read) {
	const lines = tintJson(read, new Set(read.new_since_last_read)).split("\n").map((l) => {
		return `<span class="lk-j-l" style="padding-left:${l.length - l.trimStart().length + 2}ch">${l.trimStart()}</span>`;
	}).join("");
	const n3 = read.cards.length;
	return {
		lines,
		sum: `${n3} card${n3 === 1 ? "" : "s"} \xB7 ${read.open.length} open`
	};
}
var vsMemo = /* @__PURE__ */ new WeakMap();
function readoutStep(tl, t) {
	let m = vsMemo.get(tl);
	if (!m || m.n !== tl.snaps.length) vsMemo.set(tl, m = {
		n: tl.snaps.length,
		parts: [],
		start: []
	});
	const at = (k2) => Number.isFinite(tl.snaps[k2].at) ? tl.snaps[k2].at : 0;
	const part = (k2) => {
		var _a;
		return (_a = m.parts)[k2] ?? (_a[k2] = readoutParts(readContext(tl.snaps[k2].state, { t: at(k2) })));
	};
	const same = (a, b) => a.lines === b.lines && a.sum === b.sum;
	const k = tl.index(t);
	if (m.start[k] == null) {
		let j2 = k;
		while (j2 > 0 && same(part(j2 - 1), part(k))) j2--;
		m.start[k] = j2;
	}
	const j = m.start[k];
	return {
		cur: part(k),
		prev: j > 0 ? part(j - 1) : null,
		at: at(j)
	};
}
function renderVoiceSees(state, t, o = {}) {
	const open = o.dev === true;
	const step = o.tl ? readoutStep(o.tl, t) : {
		cur: readoutParts(readContext(state, { t })),
		prev: null,
		at: -1e400
	};
	const ease = theme(o.theme).motion?.ease ?? .44;
	const k = step.prev && !o.reduce ? io(clamp01((t - step.at) / ease)) : 1;
	const fade = (pick2, wrap2) => k >= 1 || pick2(step.prev) === pick2(step.cur) ? wrap2(pick2(step.cur), "") : wrap2(pick2(step.prev), ` style="opacity:${n2(1 - k)}"`) + wrap2(pick2(step.cur), ` style="opacity:${n2(k)}"`);
	const xf = k < 1 ? " lk-vs-xf" : "";
	const body2 = open ? `<pre class="lk-vs-json${xf}">${fade((p) => p.lines, (s, st) => `<span class="lk-vs-layer"${st}>${s}</span>`)}</pre>` : "";
	return `<section class="lk-vs" data-open="${open}"><button type="button" class="lk-vs-head" data-lk-dev aria-expanded="${open}"><span class="lk-micro">WHAT THE VOICE SEES</span>${`<span class="lk-vs-sum${xf}">${fade((p) => p.sum, (s, st) => `<span${st}>${esc(s)}</span>`)}</span>`}<span class="lk-cb-chev" style="transform:rotate(${open ? 180 : 0}deg)">${CHEV}</span></button>${body2}</section>`;
}
var WORD = {
	idle: "Ready",
	listening: "Listening",
	speaking: "Speaking",
	thinking: "Thinking",
	working: "Working",
	dispatching: "Handing off",
	searching: "Searching",
	escalating: "Escalating",
	answered: "Speaking",
	verified: "Verified",
	council: "Deliberating",
	corrected: "Corrected",
	conflict: "Lanes disagree",
	"barge-in": "Interrupted",
	error: "Error"
};
var RETIRE_S3 = .9;
function shortLabel(lane) {
	let s = String(lane?.label ?? lane?.id ?? "");
	s = s.replace(/^Claude\s+/i, "").replace(/\s+Q\d+(_\w+)?$/i, "").replace(/\s+instant$/i, "");
	s = s.replace(/^(DeepSeek)\s+V[\d.]+\s+/i, "$1 ").replace(/^\w+\s+council$/i, "Council");
	return s;
}
var SVG2 = (body2) => `<svg class="lk-glyph" viewBox="0 0 14 14" aria-hidden="true">${body2}</svg>`;
var G = {
	check: SVG2("<path d=\"M3 7.4l2.6 2.6L11 4.4\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>"),
	dot: SVG2("<circle cx=\"7\" cy=\"7\" r=\"3.4\" fill=\"currentColor\"/>"),
	draft: SVG2("<circle cx=\"7\" cy=\"7\" r=\"4.5\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.3\"/><circle cx=\"7\" cy=\"7\" r=\"1.7\" fill=\"currentColor\"/>"),
	ring: SVG2("<circle cx=\"7\" cy=\"7\" r=\"3.6\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\"/>"),
	redo: SVG2("<path d=\"M10.6 5.2A4.2 4.2 0 1 0 11.2 8.4\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\"/><path d=\"M11.4 2.6v3h-3\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>"),
	cross: SVG2("<path d=\"M4 4l6 6M10 4l-6 6\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\"/>"),
	slash: SVG2("<circle cx=\"7\" cy=\"7\" r=\"4.2\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.4\"/><path d=\"M4.2 9.8l5.6-5.6\" stroke=\"currentColor\" stroke-width=\"1.4\"/>"),
	lock: SVG2("<rect x=\"3.2\" y=\"6.4\" width=\"7.6\" height=\"5.4\" rx=\"1.2\" fill=\"currentColor\"/><path d=\"M4.9 6.4V5a2.1 2.1 0 0 1 4.2 0v1.4\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.4\"/>"),
	up: SVG2("<path d=\"M4.6 2.8h6.6v6.6M11 3L3.4 10.6\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>"),
	scale: SVG2("<path d=\"M7 2.4v9.2M3.4 11.6h7.2M2.4 4.4h9.2\" stroke=\"currentColor\" stroke-width=\"1.4\" stroke-linecap=\"round\"/><path d=\"M2.4 4.6L1.2 7.6h2.4zM11.6 4.6l-1.2 3h2.4z\" fill=\"currentColor\"/>")
};
function dotsGlyph(t, reduce) {
	const op = (i) => reduce ? .8 : .3 + .7 * Math.max(0, Math.sin(t * 6.2 - i * .95));
	return SVG2([
		3,
		7,
		11
	].map((x, i) => `<circle cx="${x}" cy="7" r="1.5" fill="currentColor" opacity="${n2(op(i))}"/>`).join(""));
}
function laneGlyph(lane, t, th, reduce, board, backing) {
	const s = lane.state ?? "idle";
	if (s === "thinking") return {
		g: dotsGlyph(t, reduce),
		tone: th.accent,
		word: "thinking"
	};
	if (s === "retrying") return {
		g: G.redo,
		tone: th.warn,
		word: "retrying",
		spin: true
	};
	if (board === "v2" && [
		"answered",
		"verified",
		"corrected"
	].includes(s)) return backing?.has(lane.id) ? {
		g: G.check,
		tone: th.ok,
		word: "on the board (backs a card)"
	} : {
		g: G.draft,
		tone: th.info,
		word: "draft (kept in the lane, not on the board)"
	};
	if (s === "answered") return {
		g: G.dot,
		tone: th.info,
		word: "answered"
	};
	if (s === "verified") return {
		g: G.check,
		tone: th.ok,
		word: "verified"
	};
	if (s === "corrected") return {
		g: G.redo,
		tone: th.warn,
		word: "corrected"
	};
	if (s === "superseded") return {
		g: G.slash,
		tone: th.muted,
		word: "replaced"
	};
	if (s === "blocked") return {
		g: G.lock,
		tone: th.lock,
		word: "blocked by the privacy filter"
	};
	if (s === "timeout" || s === "failed" || s === "dead") return {
		g: G.cross,
		tone: th.bad,
		word: s === "timeout" ? "timed out" : s
	};
	if (s === "retired") return {
		g: G.check,
		tone: th.muted,
		word: "done"
	};
	return {
		g: G.ring,
		tone: th.muted,
		word: s
	};
}
function laneIn(lane, t, th, reduce) {
	let k = reduce ? 1 : eo(clamp01(laneSplit({
		...lane,
		retiredAt: null
	}, t, th.motion)));
	if (lane.retiredAt != null) {
		const exit = reduce ? t >= lane.retiredAt ? 0 : 1 : 1 - io(clamp01((t - lane.retiredAt - .5) / RETIRE_S3));
		k = Math.min(k, exit);
	}
	return k;
}
function councilStatus(view, t, reduce) {
	const fx = view?.fx ?? [];
	const starts = fx.filter((f) => f.kind === "council-start" && f.at <= t);
	const s = starts[starts.length - 1];
	if (!s) return null;
	const close = fx.find((f) => f.kind === "council-close" && f.at >= s.at && f.at <= t);
	const end = fx.find((f) => f.kind === "council-verdict" && f.at >= s.at && f.at <= t) ?? close;
	const k = (reduce ? 1 : io(clamp01((t - s.at) / .45))) * (end ? 1 - (reduce ? 1 : io(clamp01((t - end.at - .6) / .45))) : 1);
	if (k <= .003) return null;
	const rounds = fx.filter((f) => f.kind === "council-round" && f.at >= s.at && f.at <= t);
	const last = rounds[rounds.length - 1];
	return {
		label: last ? `COUNCIL ${last.n}/${last.of ?? s.rounds ?? 3}` : "COUNCIL",
		k,
		seats: s.seats?.length ?? 3
	};
}
function renderPhoneTop(view, t, o = {}) {
	const th = theme(o.theme);
	const call = view?.call ?? {};
	const state = call.state ?? "idle";
	const ease = th.motion?.ease ?? .44;
	const k = o.reduce || call.prev == null || call.at == null ? 1 : io(clamp01((t - call.at) / ease));
	const word = (s) => esc(WORD[s] ?? s);
	const st = k < 1 ? `<span class="lk-call-state lk-xfade"><span class="lk-cs" data-state="${esc(call.prev)}" style="opacity:${n2(1 - Math.min(1, 2 * k))}"><i></i>${word(call.prev)}</span><span class="lk-cs" data-state="${esc(state)}" style="opacity:${n2(Math.max(0, 2 * k - 1))}"><i></i>${word(state)}</span></span>` : `<span class="lk-call-state"><span class="lk-cs" data-state="${esc(state)}"><i></i>${word(state)}</span></span>`;
	const council = councilStatus(view, t, o.reduce);
	const cc = council ? `<span class="lk-council-chip" style="opacity:${n2(council.k)};transform:translateY(${n2((1 - council.k) * -4)}px)">${esc(council.label)}</span>` : "";
	const bump = [...view?.fx ?? []].reverse().find((f) => f.kind === "bump" && f.at <= t);
	const flash = bump && !o.reduce ? 1 - clamp01((t - bump.at) / .9) : 0;
	const epoch = Number(view?.epoch ?? 0);
	let num = `${epoch}`;
	if (bump && !o.reduce && t - bump.at < ease) {
		const r = io((t - bump.at) / ease);
		num = `<span class="lk-roll"><span style="opacity:${n2(1 - r)};transform:translateY(${n2(-8 * r)}px)">${bump.from}</span><span style="opacity:${n2(r)};transform:translateY(${n2(8 * (1 - r))}px)">${epoch}</span></span>`;
	}
	const ep = `<span class="lk-epoch" title="Blackboard epoch: bumps on every barge-in"${flash > 0 ? ` style="--lk-flash:${n2(flash)}"` : ""}>EPOCH ${num}</span>`;
	return `<div class="lk-top" data-state="${esc(state)}">${st}<span class="lk-top-end">${cc}${ep}</span></div>`;
}
function renderPhoneCaption(view, t, o = {}) {
	const call = view?.call ?? {};
	const heardWps = (call.cps ?? 15) / 5.5;
	const heard = call.heard ? streamWords(call.heard, call.heardAt, t, o.reduce, heardWps).html : "";
	const saidS = call.said ? streamWords(call.said, call.saidAt, t, o.reduce, 15 / 5.5) : null;
	const said = saidS?.html ?? "";
	const voiceLead = Boolean(said) && (call.heardAt == null || (call.saidAt ?? 0) >= call.heardAt);
	if (!call.heard && !said) return "<div class=\"lk-caption lk-caption-empty\"><p class=\"lk-cap-hint\">Ask something. Helper lanes appear when the voice hands work off.</p></div>";
	const you = call.heard ? `<p class="lk-cap-you${voiceLead ? "" : " lk-cap-lead"}"><span class="lk-micro">YOU</span>${heard || "&nbsp;"}</p>` : "";
	const voice = said ? `<p class="lk-cap-voice${voiceLead ? " lk-cap-lead" : ""}"><span class="lk-micro">VOICE</span>${said}${saidS.done ? "" : "<span class=\"lk-caret\"></span>"}</p>` : "";
	return `<div class="lk-caption" data-lead="${voiceLead ? "voice" : "you"}">${you}${voice}</div>`;
}
function renderLaneChips(view, t, o = {}) {
	const th = theme(o.theme);
	const lanes2 = view?.lanes ?? [];
	const ease = th.motion?.ease ?? .44;
	const focus = o.ui?.sheet ? o.ui.focus ?? null : null;
	const chips = [];
	const backing = o.board === "v2" && view?.context ? new Set(contextBoard(view.context.at(t), t, { cap: CB_LAYOUT.phone.cap }).visible.flatMap((c) => c.support.filter((s) => t >= s.at).map((s) => s.lane))) : null;
	for (const lane of lanes2) {
		const k = laneIn(lane, t, th, o.reduce);
		if (k <= .003) continue;
		const c = laneHue(th, lane);
		const rc = roleTint(th, lane.role);
		const g = laneGlyph(lane, t, th, o.reduce, o.board, backing);
		const since = lane.stateAt != null && lane.prevState != null && !o.reduce ? (t - lane.stateAt) / (ease * 1.6) : 1;
		const flash = since >= 0 && since < 1 ? 1 - since : 0;
		const spin = g.spin && !o.reduce ? ` style="transform:rotate(${Math.round(t * 300 % 360)}deg)"` : "";
		const style = [
			`--lk-c:${c}`,
			`--lk-rc:${rc}`,
			`--lk-tone:${g.tone}`,
			`opacity:${n2(k)}`,
			`transform:scale(${n2(.86 + .14 * k)})`
		];
		if (flash > 0) style.push(`--lk-flash:${n2(flash)}`);
		chips.push(`<button type="button" class="lk-chip${flash > 0 ? " lk-chip-flash" : ""}" data-lk-chip="${esc(lane.id)}" data-role="${esc(lane.role)}" data-state="${esc(lane.state ?? "idle")}" aria-pressed="${focus === lane.id}" title="${esc(String(lane.role).toUpperCase())} \xB7 ${esc(lane.label ?? lane.id)} \xB7 ${esc(g.word)}" style="${style.join(";")}">${jarvisNative(th) ? laneDotHtml(lane, view?.fx, t, th, o.reduce) : "<span class=\"lk-swatch\" aria-hidden=\"true\"><i></i></span>"}<span class="lk-chip-name">${esc(shortLabel(lane))}</span><span class="lk-chip-state" role="img" aria-label="${esc(g.word)}"><span class="lk-glyph-wrap"${spin}>${g.g}</span></span></button>`);
	}
	const title = `<header class="lk-dock-head"><span class="lk-micro">HELPER LANES</span>${chips.length ? `<span class="lk-count">${chips.length}</span>` : ""}</header>`;
	if (!chips.length) return `${title}<div class="lk-chips lk-chips-empty"><span class="lk-chips-note">${lanes2.length ? "All lanes done." : "No helper lanes yet."}</span></div>`;
	return `${title}<div class="lk-chips" role="group" aria-label="Helper lanes">${chips.join("")}</div>`;
}
function who2(author, lanes2) {
	const lane = lanes2.find((l) => l.id === author);
	return {
		lane: lane ?? {
			id: author,
			role: inferRole(author)
		},
		role: lane?.role ?? inferRole(author, lane?.role)
	};
}
function statusGlyph(item, t, th, lanes2) {
	const sinceStatus = t - (item.statusAt + LAND);
	const shown = item.prevStatus && sinceStatus < 0 ? item.prevStatus : item.status;
	if (item.view === "blocked") return {
		g: G.lock,
		tone: th.lock,
		word: "not sent: privacy filter"
	};
	if (item.kind === "meta") return {
		g: G.up,
		tone: th.accent,
		word: `escalated to ${who2(item.to, lanes2).role}`
	};
	if (item.kind === "verdict") return {
		g: G.scale,
		tone: th.ok,
		word: "council verdict"
	};
	if (item.kind === "progress") return {
		g: G.check,
		tone: th.ok,
		word: "progress"
	};
	if (shown === "verified") return {
		g: G.check,
		tone: th.ok,
		word: `verified${item.verifiedBy ? ` by ${who2(item.verifiedBy, lanes2).role}` : ""}`,
		fresh: sinceStatus >= 0 && sinceStatus < .7
	};
	if (shown === "corrected") return {
		g: G.redo,
		tone: th.warn,
		word: "correction"
	};
	return {
		g: G.ring,
		tone: th.muted,
		word: "draft"
	};
}
function knowItem(item, feed, lanes2, t, th, o, leave = 0) {
	const w = who2(item.author, lanes2);
	const c = laneHue(th, w.lane);
	const rc = roleTint(th, w.role);
	const ease = th.motion?.ease ?? .44;
	const at = item.at + (item.view === "current" ? LAND : 0);
	const hK = (o.reduce ? 1 : io(clamp01((t - at) / (ease * .8)))) * (1 - leave);
	const inK = (o.reduce ? 1 : io(clamp01((t - at - ease * .15) / (ease * .85)))) * (1 - Math.min(1, leave * 1.6));
	if (hK <= .003) return "";
	const s = statusGlyph(item, t, th, lanes2);
	const conf = item.confidence != null && item.kind !== "progress" && item.view === "current" ? `<span class="lk-conf">${Math.round(item.confidence * 100)}%</span>` : "";
	const chain = item.view === "current" ? chainOf(feed, item) : [];
	let body2 = `<p class="lk-text">${esc(item.text)}</p>`;
	if (item.kind === "progress") {
		const steps = [...chainOf(feed, item), item];
		const prevP = steps.length > 1 ? steps[steps.length - 2].progress ?? 0 : 0;
		const pk = o.reduce ? 1 : io(clamp01((t - at) / ease));
		const p = prevP + ((item.progress ?? 0) - prevP) * pk;
		body2 = `<p class="lk-text">${esc(item.text)}</p><div class="lk-progress-row"><div class="lk-progress"><i style="width:${(p * 100).toFixed(1)}%"></i></div><span class="lk-conf">${steps.length} step${steps.length === 1 ? "" : "s"} \xB7 ${Math.round(p * 100)}%</span></div>`;
	}
	let was = "";
	if (chain.length && item.kind !== "progress") {
		const old = chain[chain.length - 1];
		const k = o.reduce ? 1 : clamp01((t - at) / ease);
		const strike = Math.round(io(clamp01(k * 1.6)) * 100);
		was = `<p class="lk-know-was" style="opacity:${n2(.35 + .65 * io(clamp01((k - .2) / .8)))}"><span class="lk-was-tag">${esc(who2(old.author, lanes2).role.toUpperCase())} DRAFT</span><s style="--lk-strike:${strike}%">${esc(old.text)}</s></p>`;
	}
	const land = o.reduce ? 0 : 1 - clamp01((t - at) / .7);
	const styles = [
		`--lk-c:${c}`,
		`--lk-rc:${rc}`,
		`--lk-tone:${s.tone}`,
		`opacity:${n2(inK)}`
	];
	if (inK < 1) styles.push(`transform:translateY(${n2((1 - inK) * -10)}px)`);
	if (hK < 1) styles.push(`max-height:${(hK * 170).toFixed(1)}px`, "overflow:hidden", `margin-top:${(hK * 8).toFixed(1)}px`);
	if (land > 0) styles.push(`--lk-land:${n2(land)}`);
	const lab = String(w.lane.label ?? "") && shortLabel(w.lane).toLowerCase() !== String(w.role).toLowerCase() ? w.lane.label : "";
	return `<li class="lk-know-item${land > 0 ? " lk-landing" : ""}${s.fresh ? " lk-fresh" : ""}" data-view="${esc(item.view)}" data-kind="${esc(item.kind)}" data-status="${esc(item.status)}" data-author="${esc(item.author)}" style="${styles.join(";")}"><div class="lk-know-head"><i class="lk-dot"></i><span class="lk-role">${esc(w.role.toUpperCase())}</span>${lab ? `<span class="lk-author">${esc(shortLabel(w.lane))}</span>` : ""}<span class="lk-know-status" role="img" aria-label="${esc(s.word)}" title="${esc(s.word)}">${s.g}</span>${conf}</div>${body2}${was}</li>`;
}
function knowRows(feed, t, o = {}) {
	const items = feed?.items ?? [];
	const pending = (i) => {
		if (i.view !== "superseded" || o.reduce) return false;
		const by = items.find((x) => x.id != null && x.id === i.supersededBy);
		return by && t < by.at + LAND;
	};
	const rows = [];
	const ease = o.ease ?? .44;
	for (const i of items) {
		const view = pending(i) ? "current" : i.view;
		if (!o.reduce && (view === "superseded" || view === "stale")) {
			const by = view === "superseded" ? items.find((x) => x.id != null && x.id === i.supersededBy) : null;
			const goneAt = by ? by.at + LAND : i.viewAt ?? i.staleAt;
			if (goneAt != null && t >= goneAt && t - goneAt < ease) rows.push({
				at: i.at + LAND,
				item: {
					...i,
					view: "current"
				},
				leave: io((t - goneAt) / ease)
			});
			continue;
		}
		if (!(view === "current" || view === "blocked")) continue;
		const visibleAt = i.at + (view === "current" ? LAND : 0);
		if (!o.reduce && t < visibleAt) continue;
		rows.push({
			at: visibleAt,
			item: view === i.view ? i : {
				...i,
				view
			}
		});
	}
	for (const b of feed?.bumps ?? []) {
		if (b.at > t && !o.reduce) continue;
		const stale = items.filter((i) => i.view === "stale" && i.epoch === b.epoch - 1).length;
		const refused = items.filter((i) => i.view === "dropped" && i.epoch === b.epoch - 1 && (o.reduce || i.at <= t)).length;
		rows.push({
			at: b.at,
			bump: b,
			stale,
			refused
		});
	}
	return rows.sort((a, b) => b.at - a.at);
}
function renderKnowFeed(feed, t, o = {}) {
	const th = theme(o.theme);
	const lanes2 = o.lanes ?? [];
	const ease = th.motion?.ease ?? .44;
	const rows = knowRows(feed, t, {
		...o,
		ease
	});
	const html = rows.map((r) => {
		if (!r.bump) return knowItem(r.item, feed, lanes2, t, th, o, r.leave ?? 0);
		const k = o.reduce ? 1 : eo(clamp01((t - r.bump.at) / ease));
		const bits = [r.stale ? `${r.stale} cancelled` : "", r.refused ? `${r.refused} refused` : ""].filter(Boolean).join(" · ");
		const grow = k < 1 ? `;max-height:${(k * 40).toFixed(1)}px;overflow:hidden;margin-top:${(k * 11).toFixed(1)}px` : "";
		return (r === rows[0] && !o.reduce ? `<li class="lk-know-wait" style="opacity:${n2(k)}${grow}">${dotsGlyph(t, o.reduce)}<span>Lanes are working on epoch ${r.bump.epoch}.</span></li>` : "") + `<li class="lk-know-bump" title="${esc(bits.replace("refused", "late writes refused"))}" style="opacity:${n2(k)};--lk-grow:${n2(k)}${grow}"><span class="lk-bump-word">${esc(String(r.bump.reason ?? "barge-in").toUpperCase())} \u2192 EPOCH ${r.bump.epoch}</span>${bits ? `<span class="lk-bump-sum">${esc(bits)}</span>` : ""}</li>`;
	}).join("");
	const current = rows.filter((r) => r.item && r.item.view === "current").length;
	return `<section class="lk-know" aria-label="What we know"><header class="lk-head"><span class="lk-micro">WHAT WE KNOW</span><span class="lk-count">${current ? `${current} current` : ""}</span></header><ol class="lk-know-list" tabindex="0" aria-label="Findings, newest first">${html || "<li class=\"lk-empty\">Answers land here as lanes write them.</li>"}</ol></section>`;
}
function sheetOpen(ui, uiT, th, reduce) {
	if (!ui) return 0;
	const ease = (th.motion?.ease ?? .44) * .9;
	const k = reduce || ui.at == null || uiT == null ? 1 : io(clamp01((uiT - ui.at) / ease));
	return ui.sheet ? k : 1 - k;
}
function renderSheetPeek(view, t, o = {}) {
	const th = theme(o.theme);
	const items = (view?.feed ?? {
		items: [],
		bumps: []
	}).items.filter((i) => i.view !== "evicted" && (o.reduce || t >= i.at + (i.view === "current" || i.view === "superseded" ? LAND : 0)));
	const replaced = items.filter((i) => i.view === "superseded").length;
	const cancelled = items.filter((i) => i.view === "stale" || i.view === "dropped").length;
	const k = sheetOpen(o.ui, o.uiT, th, o.reduce);
	const focus = o.ui?.focus && k > .003 ? (view?.lanes ?? []).find((l) => l.id === o.ui.focus) : null;
	const title = focus ? `${String(focus.role).toUpperCase()} lane` : "History";
	const extra = [replaced ? `${replaced} replaced` : "", cancelled ? `${cancelled} cancelled` : ""].filter(Boolean);
	const sum = focus ? esc(focus.label ?? focus.id) : extra.length ? extra.join(" · ") : `${items.length} write${items.length === 1 ? "" : "s"}`;
	return `<span class="lk-sheet-title">${esc(title)}</span><span class="lk-sheet-sum">${sum}</span><span class="lk-chev" aria-hidden="true" style="transform:rotate(${Math.round(180 * k)}deg)">${SVG2("<path d=\"M3.5 8.8L7 5.3l3.5 3.5\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>")}</span>`;
}
function renderSheetBody(view, t, o = {}) {
	const lanes2 = view?.lanes ?? [];
	const focus = o.ui?.focus ? lanes2.find((l) => l.id === o.ui.focus) : null;
	const opts = {
		...o,
		lanes: lanes2
	};
	if (focus) {
		const mine = {
			...view.feed,
			items: (view.feed?.items ?? []).filter((i) => i.author === focus.id),
			bumps: []
		};
		return `<section class="lk-sheet-lane"><ol class="lk-rows">${laneRow(focus, t, o, lanes2) || ""}</ol></section>` + renderBlackboardFeed(mine, t, {
			...opts,
			max: 20
		}).replace("BLACKBOARD", "WRITES");
	}
	return renderBlackboardFeed(view?.feed ?? {
		items: [],
		bumps: []
	}, t, {
		...opts,
		max: 40
	}).replace("BLACKBOARD", "BOARD HISTORY") + renderLaneRail(view, t, o);
}
function phoneParts(view, t, o = {}) {
	const th = theme(o.theme);
	const opts = {
		...o,
		theme: th
	};
	const k = sheetOpen(o.ui, o.uiT, th, o.reduce);
	return {
		top: renderPhoneTop(view, t, opts),
		orbit: renderLaneOrbit(view, t, {
			...opts,
			compact: true,
			size: o.phoneSize ?? 216
		}),
		caption: renderPhoneCaption(view, t, opts),
		chips: renderLaneChips(view, t, opts),
		know: o.board === "v2" && view?.context ? renderContextBoard(view, t, opts) : view?.feed ? renderKnowFeed(view.feed, t, {
			...opts,
			lanes: view.lanes
		}) : "",
		peek: renderSheetPeek(view, t, opts),
		body: k > .003 ? renderSheetBody(view, t, opts) : "",
		sheet: k
	};
}
var PHONE_SKELETON = "<div class=\"lk-phone\"><div class=\"lk-top-host\"></div><div class=\"lk-orbit-host\"></div><div class=\"lk-caption-host\"></div><div class=\"lk-know-host\"></div><div class=\"lk-chips-host\"></div></div><div class=\"lk-scrim\" data-lk-scrim></div><section class=\"lk-sheet\" aria-label=\"Details\"><button type=\"button\" class=\"lk-sheet-peek\" data-lk-sheet aria-expanded=\"false\"></button><div class=\"lk-sheet-body\"></div></section>";
var CALL_WORD = {
	idle: "Ready",
	listening: "Listening",
	speaking: "Speaking",
	thinking: "Thinking",
	working: "Working",
	dispatching: "Handing off",
	searching: "Searching",
	escalating: "Escalating",
	answered: "Answering",
	verified: "Verified",
	council: "Council in session",
	corrected: "Corrected",
	conflict: "Lanes disagree",
	"barge-in": "Interrupted",
	error: "Error"
};
function renderCallLine(view, t, o = {}) {
	const th = theme(o.theme);
	const call = view?.call ?? {};
	const state = call.state ?? "idle";
	const ease = th.motion?.ease ?? .44;
	const k = o.reduce || call.prev == null || call.at == null ? 1 : io(clamp01((t - call.at) / ease));
	const word = (s) => esc(CALL_WORD[s] ?? s);
	const stateHtml = k < 1 ? `<span class="lk-call-state lk-xfade"><span class="lk-cs" data-state="${esc(call.prev)}" style="opacity:${n2(1 - Math.min(1, 2 * k))}"><i></i>${word(call.prev)}</span><span class="lk-cs" data-state="${esc(state)}" style="opacity:${n2(Math.max(0, 2 * k - 1))}"><i></i>${word(state)}</span></span>` : `<span class="lk-call-state"><span class="lk-cs" data-state="${esc(state)}"><i></i>${word(state)}</span></span>`;
	const heardWps = (call.cps ?? 15) / 5.5;
	const heard = call.heard ? streamWords(call.heard, call.heardAt, t, o.reduce, heardWps).html : "";
	const said = call.said ? streamWords(call.said, call.saidAt, t, o.reduce, 15 / 5.5).html : "";
	return `<div class="lk-call" data-state="${esc(state)}">${stateHtml}` + (heard ? `<p class="lk-heard"><span class="lk-micro">YOU</span>${heard}</p>` : "") + (said ? `<p class="lk-said"><span class="lk-micro">VOICE</span>${said}</p>` : "") + "</div>";
}
function panelParts(view, t, o = {}) {
	const th = theme(o.theme);
	const opts = {
		...o,
		theme: th
	};
	const v2 = o.board === "v2" && view?.context;
	const railOpts = v2 ? {
		...opts,
		noQuotes: true,
		topicAt: view.context.at(t).topics.at(-1)?.at ?? null
	} : opts;
	return {
		orbit: renderLaneOrbit(view, t, v2 ? {
			...opts,
			hero: true
		} : opts),
		call: renderCallLine(view, t, opts),
		rail: renderLaneRail(view, t, railOpts),
		feed: v2 ? renderContextBoard(view, t, {
			...opts,
			wide: true
		}) : view?.feed ? renderBlackboardFeed(view.feed, t, {
			...opts,
			lanes: view.lanes
		}) : ""
	};
}
var StaleEpoch = class extends Error {};
function createBlackboard({ now = () => 0, limit = 8 } = {}) {
	let epoch = 0;
	let reason = null;
	let seq = 0;
	const entries = /* @__PURE__ */ new Map();
	let lanes2 = {};
	const models = {};
	const blocked = [];
	const dropped = [];
	let council = null;
	function write({ author, text, epoch: at, confidence = null, status = "draft", kind = "answer", supersedes = null, ...extra }) {
		if (![
			"draft",
			"verified",
			"corrected"
		].includes(status)) throw new Error(`unknown status: ${status}`);
		const body2 = String(text ?? "").trim();
		if (!body2) throw new Error("entry text must be non-empty");
		if (at < epoch) {
			dropped.push({
				author,
				text: body2,
				epoch: at
			});
			throw new StaleEpoch(`epoch ${at} was cancelled (now ${epoch})`);
		}
		if (supersedes != null) {
			const old = entries.get(supersedes);
			if (!old || old.superseded_by != null) throw new Error("no current entry to supersede");
		}
		const id = ++seq;
		const t = now();
		const more = {};
		for (const k of [
			"to",
			"progress",
			"disputes",
			"seats",
			"rounds"
		]) if (extra[k] != null) more[k] = extra[k];
		entries.set(id, {
			id,
			epoch: at,
			author,
			kind,
			text: body2,
			confidence: confidence == null ? null : Math.max(0, Math.min(1, confidence)),
			status,
			supersedes,
			superseded_by: null,
			created: t,
			updated: t,
			...more
		});
		if (supersedes != null) Object.assign(entries.get(supersedes), {
			superseded_by: id,
			updated: t
		});
		return id;
	}
	return {
		get epoch() {
			return epoch;
		},
		bump(why = "barge-in") {
			epoch += 1;
			reason = why;
			lanes2 = {};
			if (council && council.status !== "closed") council = {
				...council,
				status: "closed"
			};
			return epoch;
		},
		write,
		/** write() that records a refused late write instead of throwing (Talk's note_result does this). */
		tryWrite(args) {
			try {
				return write(args);
			} catch (e) {
				if (e instanceof StaleEpoch) return null;
				throw e;
			}
		},
		verify(id, { author }) {
			const e = entries.get(id);
			if (!e || e.status !== "draft" || e.superseded_by != null || e.epoch < epoch) return false;
			Object.assign(e, {
				status: "verified",
				verified_by: author,
				updated: now()
			});
			return true;
		},
		correct(id, { author, text, confidence = null, kind, ...extra }) {
			const old = entries.get(id);
			if (!old || old.superseded_by != null) throw new Error("no current entry to correct");
			return write({
				author,
				text,
				epoch: old.epoch,
				confidence,
				status: "corrected",
				kind: kind ?? old.kind,
				supersedes: id,
				...extra
			});
		},
		setLane(author, state, { epoch: at }) {
			if (at < epoch) return false;
			lanes2 = {
				...lanes2,
				[author]: state
			};
			return true;
		},
		/** Swap a lane's model (a retry on another provider). */
		rebind(author, model) {
			models[author] = model;
		},
		/** The privacy filter refused to send this lane the question. */
		block(author, reason2, { epoch: at }) {
			if (at < epoch) return false;
			blocked.push({
				author,
				reason: reason2,
				epoch: at
			});
			lanes2 = {
				...lanes2,
				[author]: "blocked"
			};
			return true;
		},
		/** Convene / advance / close a council. */
		convene({ id = "c1", topic, seats, rounds = 3 }) {
			council = {
				id,
				topic,
				seats,
				round: 0,
				rounds,
				status: "convening"
			};
		},
		round(n3) {
			if (council) council = {
				...council,
				round: n3,
				status: "debating"
			};
		},
		verdict() {
			if (council) council = {
				...council,
				status: "verdict"
			};
		},
		closeCouncil() {
			if (council) council = {
				...council,
				status: "closed"
			};
		},
		/** Talk's read() shape, plus the optional extensions lanes-kit understands. */
		read() {
			const current = [...entries.values()].filter((e) => e.epoch === epoch && e.superseded_by == null).map((e) => ({ ...e }));
			const out = {
				epoch,
				entries: current.slice(-limit),
				lanes: { ...lanes2 },
				...reason ? { reason } : {},
				dropped: dropped.map((d) => ({ ...d }))
			};
			if (Object.keys(models).length) out.models = { ...models };
			const bl = blocked.filter((b) => b.epoch === epoch);
			if (bl.length) out.blocked = bl.map((b) => ({ ...b }));
			if (council) out.council = {
				...council,
				seats: council.seats ? [...council.seats] : []
			};
			return out;
		},
		history(id) {
			const chain = [];
			let cur = id;
			while (cur != null && entries.has(cur)) {
				chain.push({ ...entries.get(cur) });
				cur = entries.get(cur).supersedes;
			}
			return chain.reverse();
		}
	};
}
var cache2 = /* @__PURE__ */ new WeakMap();
function norm(read, cfg) {
	let m = cache2.get(read);
	if (!m) cache2.set(read, m = /* @__PURE__ */ new Map());
	if (!m.has(cfg)) m.set(cfg, normalize(read, cfg));
	return m.get(cfg);
}
var HOLD2 = /* @__PURE__ */ new Set(["timeout", "failed"]);
function deriveLanes(rs, cfg, t, feed) {
	if (!rs.length) return [];
	const norms = rs.map((r) => norm(r.read, cfg));
	const last = norms[norms.length - 1];
	const epoch = last.epoch;
	return last.lanes.filter((l) => l.since == null || l.since <= t).map((l) => {
		let firstSeen = null;
		let textAt = null;
		let state = null;
		let stateAt = null;
		let prevState = null;
		let label2 = null;
		let provider = null;
		let modelAt = null;
		let prevLabel = null;
		let prevProvider = null;
		let retiredAt = null;
		let holdFrom = null;
		const hold = [];
		for (let i = 0; i < rs.length; i++) {
			const x = norms[i].lanes.find((y) => y.id === l.id);
			if (!x) continue;
			const at = rs[i].at;
			if (firstSeen == null) firstSeen = at;
			if (x.text === l.text && l.text) {
				if (textAt == null) textAt = at;
			} else textAt = null;
			if (x.state !== state) {
				if (state != null) {
					prevState = state;
					stateAt = at;
				}
				if (HOLD2.has(x.state) && holdFrom == null) holdFrom = at;
				if (!HOLD2.has(x.state) && holdFrom != null) {
					hold.push([holdFrom, at]);
					holdFrom = null;
				}
				if (x.state === "retired" && retiredAt == null) retiredAt = at;
				state = x.state;
			}
			if (x.label !== label2) {
				if (label2 != null) {
					prevLabel = label2;
					prevProvider = provider;
					modelAt = at;
				}
				label2 = x.label;
				provider = x.provider;
			}
		}
		if (holdFrom != null) hold.push([holdFrom, null]);
		const since = l.since ?? firstSeen ?? 0;
		const out = {
			...l,
			since,
			textAt,
			pulseAt: textAt,
			stateAt: stateAt ?? since,
			prevState,
			modelAt,
			prevLabel,
			prevProvider,
			hold,
			retiredAt
		};
		if (!l.text && feed) {
			const sup = supersededOf(feed, l.id);
			const supItem = sup && feed.items.find((i) => i.author === l.id && i.view === "superseded" && i.text === sup.text);
			if (sup && supItem && supItem.epoch === epoch) {
				out.superseded = sup;
				if (![
					"thinking",
					"failed",
					"timeout",
					"retrying",
					"blocked",
					"retired"
				].includes(l.state)) {
					out.prevState = out.state;
					out.state = "superseded";
					out.stateAt = sup.at;
				}
			}
		}
		return out;
	});
}
function callAt(track, t) {
	let call = {
		state: "idle",
		at: 0,
		prev: null
	};
	for (const [at, state, extra = {}] of track ?? []) {
		if (t < at) break;
		call = {
			...call,
			...extra,
			prev: call.state === state ? call.prev : call.state,
			at: call.state === state ? call.at : at,
			state
		};
	}
	return call;
}
function buildView(reads, cfg, t, extra = {}) {
	let k = reads.length;
	while (k > 0 && reads[k - 1].at > t) k--;
	const rs = reads.slice(0, k);
	const last = rs.length ? rs[rs.length - 1].read : {
		epoch: 0,
		entries: [],
		lanes: {}
	};
	const feed = feedFrom(rs, t);
	const fx = (extra.fx ?? fxFrom(rs)).filter((f) => f.at <= t);
	return {
		call: extra.call ?? {
			state: "idle",
			at: 0
		},
		lanes: deriveLanes(rs, cfg, t, feed),
		epoch: Number(last.epoch ?? 0),
		feed,
		fx,
		council: last.council ?? null
	};
}
function createScenario(spec) {
	const cfg = spec.lanes;
	const ops = [...spec.ops].map((o, i) => [
		o[0],
		o[1],
		i
	]).sort((a, b) => a[0] - b[0] || a[2] - b[2]);
	let clock = 0;
	const board = createBlackboard({
		now: () => clock,
		limit: spec.limit ?? 8
	});
	const ids = {};
	const reads = [{
		at: 0,
		read: board.read()
	}];
	for (const [at, op] of ops) {
		clock = at;
		op(board, ids);
		reads.push({
			at,
			read: board.read()
		});
	}
	const fx = fxFrom(reads);
	const captions = spec.captions ?? [];
	return {
		id: spec.id,
		title: spec.title,
		blurb: spec.blurb ?? "",
		duration: spec.duration,
		theme: spec.theme ?? "talk",
		zoom: spec.zoom ?? null,
		lanes: cfg,
		moments: spec.moments ?? {},
		captions,
		reads,
		fx,
		viewAt(t) {
			const call = callAt(spec.call, t);
			return buildView(reads, cfg, t, {
				call,
				fx
			});
		},
		/** The beat caption at t, with the previous one for a crossfade: {text, at, prev}. */
		captionAt(t) {
			let cur = {
				text: "",
				at: 0,
				prev: ""
			};
			for (const [at, text] of captions) if (t >= at) cur = {
				text,
				at,
				prev: cur.text
			};
			return cur;
		}
	};
}
var freeze = (o) => {
	if (o && typeof o === "object" && !Object.isFrozen(o)) {
		Object.freeze(o);
		for (const v of Object.values(o)) freeze(v);
	}
	return o;
};
freeze({
	"repo": "kvnloo/aodl",
	"commit": "636f3883add07aa450f1ce37c0c749caf1fc32d8",
	"visualEncodingVersion": "2026-09-10.0",
	"irMapEncodingVersion": "2026-09-10.1",
	"hotlSpecVersion": "0.2",
	"files": [
		"encodings/visual.json",
		"encodings/ir-map.json",
		"encodings/topology-graphs.json"
	]
});
var AODL_VISUAL = freeze({
	"schemaVersion": 2,
	"encodingVersion": "2026-09-10.0",
	"semantics": {
		"provider": "base hue family",
		"model": "core geometry and secondary spectral shift",
		"effort": "orbit count and energy amplitude",
		"topology": "declared coordination silhouette; IR mapping is required and never inferred from the drawing",
		"operatingMode": "temporal organization rune",
		"state": "motion cadence and explicit text",
		"economics": "bounded value-score perimeter; dashed when unmeasured"
	},
	"providers": {
		"openai": {
			"label": "OpenAI",
			"hue": "#54d7c2"
		},
		"anthropic": {
			"label": "Anthropic",
			"hue": "#e6b86f"
		},
		"xai": {
			"label": "xAI",
			"hue": "#d875ef"
		},
		"moonshot": {
			"label": "Moonshot",
			"hue": "#7f91ff"
		},
		"cursor": {
			"label": "Cursor",
			"hue": "#5ea9ff"
		},
		"fable": {
			"label": "Fable",
			"hue": "#ef7d63"
		},
		"multi": {
			"label": "Multi-provider",
			"hue": "#d9bd7a"
		},
		"unknown": {
			"label": "Unspecified",
			"hue": "#9ca39a"
		}
	},
	"models": {
		"codex": {
			"label": "Codex",
			"core": "lattice",
			"accent": "#54d7c2"
		},
		"codex-sol": {
			"label": "Codex Sol",
			"core": "lattice",
			"accent": "#f2c75f"
		},
		"claude-haiku": {
			"label": "Claude Haiku",
			"core": "facet",
			"accent": "#e6b86f"
		},
		"grok": {
			"label": "Grok",
			"core": "flare",
			"accent": "#ef5b45"
		},
		"grok-lite": {
			"label": "Grok Lite",
			"core": "flare",
			"accent": "#d875ef"
		},
		"kimi": {
			"label": "Kimi",
			"core": "crescent",
			"accent": "#7f91ff"
		},
		"fable": {
			"label": "Fable",
			"core": "prism",
			"accent": "#c56fe8"
		},
		"cursor": {
			"label": "Cursor",
			"core": "bracket",
			"accent": "#5ea9ff"
		},
		"multi": {
			"label": "Mixed models",
			"core": "linked",
			"accent": "#d9bd7a"
		},
		"unknown": {
			"label": "Unspecified",
			"core": "plain",
			"accent": "#9ca39a"
		}
	},
	"efforts": {
		"min": {
			"label": "Min",
			"orbits": 1,
			"energy": .35,
			"accent": "#92a198"
		},
		"standard": {
			"label": "Standard",
			"orbits": 2,
			"energy": .55,
			"accent": "#7ee3a0"
		},
		"high": {
			"label": "High",
			"orbits": 3,
			"energy": .78,
			"accent": "#68dfff"
		},
		"max": {
			"label": "Max",
			"orbits": 4,
			"energy": 1,
			"accent": "#ffd34c"
		},
		"unknown": {
			"label": "Unspecified",
			"orbits": 1,
			"energy": .2,
			"accent": "#9ca39a"
		}
	},
	"topologies": {
		"solo": {
			"label": "Solo",
			"description": "One agent owns the bounded task.",
			"pattern": "solo",
			"satellites": 0,
			"power": .16,
			"nodeAccent": "#7ee3a0"
		},
		"paired": {
			"label": "Paired",
			"description": "Two agents work in direct partnership.",
			"pattern": "paired",
			"satellites": 1,
			"power": .38,
			"nodeAccent": "#68dfff"
		},
		"council": {
			"label": "Council",
			"description": "Specialists advise a central synthesis decision.",
			"pattern": "council",
			"satellites": 4,
			"power": .72,
			"nodeAccent": "#cf78ef"
		},
		"hierarchy": {
			"label": "Hierarchy",
			"description": "A manager delegates down a branching tree.",
			"pattern": "hierarchy",
			"satellites": 6,
			"power": .64,
			"nodeAccent": "#68dfff"
		},
		"mesh": {
			"label": "Mesh",
			"description": "Peers exchange work directly with one another.",
			"pattern": "mesh",
			"satellites": 6,
			"power": .82,
			"nodeAccent": "#ef8a43"
		},
		"ring": {
			"label": "Ring",
			"description": "Information circulates through a closed peer loop.",
			"pattern": "ring",
			"satellites": 7,
			"power": .58,
			"nodeAccent": "#ef5b45"
		},
		"star": {
			"label": "Star",
			"description": "A central hub distributes tasks to independent spokes.",
			"pattern": "star",
			"satellites": 6,
			"power": .62,
			"nodeAccent": "#68dfff"
		},
		"swarm": {
			"label": "Swarm",
			"description": "A decentralized group coordinates through local signals.",
			"pattern": "swarm",
			"satellites": 7,
			"power": 1,
			"nodeAccent": "#ff4b2f"
		},
		"cluster": {
			"label": "Cluster",
			"description": "Semi-independent agent groups coordinate at their edges.",
			"pattern": "cluster",
			"satellites": 7,
			"power": .76,
			"nodeAccent": "#68dfff"
		},
		"parallel": {
			"label": "Parallel",
			"description": "A task fans out across simultaneous independent lanes.",
			"pattern": "parallel",
			"satellites": 4,
			"power": .7,
			"nodeAccent": "#68dfff"
		},
		"pipeline": {
			"label": "Pipeline",
			"description": "Specialists hand work forward in a fixed sequence.",
			"pattern": "pipeline",
			"satellites": 4,
			"power": .55,
			"nodeAccent": "#cf78ef"
		},
		"supervisor": {
			"label": "Supervisor",
			"description": "A supervisor observes peers and intervenes on exceptions.",
			"pattern": "supervisor",
			"satellites": 5,
			"power": .74,
			"nodeAccent": "#ef5b45"
		},
		"blackboard": {
			"label": "Blackboard",
			"description": "Agents coordinate by reading and writing shared memory.",
			"pattern": "blackboard",
			"satellites": 6,
			"power": .7,
			"nodeAccent": "#7ee3a0"
		},
		"marketplace": {
			"label": "Marketplace",
			"description": "Agents claim or bid for work around a shared queue.",
			"pattern": "marketplace",
			"satellites": 6,
			"power": .72,
			"nodeAccent": "#ef8a43"
		},
		"hybrid": {
			"label": "Hybrid",
			"description": "Multiple coordination patterns coexist in one system.",
			"pattern": "hybrid",
			"satellites": 7,
			"power": .88,
			"nodeAccent": "#7f91ff"
		},
		"unknown": {
			"label": "Unspecified",
			"description": "Coordination topology has not been declared.",
			"pattern": "unknown",
			"satellites": 0,
			"power": 0,
			"nodeAccent": "#9ca39a"
		}
	},
	"operatingModes": {
		"copilot": {
			"label": "Copilot",
			"marker": "link",
			"accent": "#7ee3a0",
			"motion": "paired_sync",
			"description": "Live paired work"
		},
		"overnight": {
			"label": "Overnight",
			"marker": "crescent",
			"accent": "#7f91ff",
			"motion": "slow_nocturne",
			"description": "Autonomous long-running harness"
		},
		"continuous": {
			"label": "Continuous",
			"marker": "cycle",
			"accent": "#54d7c2",
			"motion": "closed_cycle",
			"description": "Closed steady improvement cycle"
		},
		"tournament": {
			"label": "Tournament",
			"marker": "fork",
			"accent": "#cf78ef",
			"motion": "fork_alternation",
			"description": "Forked competitive variants"
		},
		"batch": {
			"label": "Batch",
			"marker": "stack",
			"accent": "#d9bd7a",
			"motion": "finite_scan",
			"description": "Bounded queued run"
		},
		"unknown": {
			"label": "Unspecified",
			"marker": "unknown",
			"accent": "#9ca39a",
			"motion": "none",
			"description": "Mode not declared"
		}
	},
	"runtimeStates": {
		"claimed": {
			"label": "Claimed",
			"marker": "hollow",
			"accent": "#d9bd7a"
		},
		"running": {
			"label": "Running",
			"marker": "flow",
			"accent": "#7ee3a0"
		},
		"paused": {
			"label": "Paused",
			"marker": "pause",
			"accent": "#9ca39a"
		},
		"stale": {
			"label": "Stale evidence",
			"marker": "expired",
			"accent": "#777e78"
		},
		"blocked": {
			"label": "Blocked",
			"marker": "contain",
			"accent": "#e8513a"
		},
		"unknown": {
			"label": "Unspecified",
			"marker": "unknown",
			"accent": "#9ca39a"
		}
	},
	"economics": {
		"valueScore": {
			"label": "Value score",
			"unit": "points",
			"minimum": 0,
			"maximum": 100
		},
		"tokenCost": {
			"label": "Token cost",
			"unit": "tokens",
			"minimum": 0
		}
	},
	"ownerRules": [
		{
			"prefix": "codex-sol",
			"provider": "openai",
			"model": "codex-sol",
			"effort": "unknown"
		},
		{
			"prefix": "codex",
			"provider": "openai",
			"model": "codex",
			"effort": "unknown"
		},
		{
			"prefix": "haiku",
			"provider": "anthropic",
			"model": "claude-haiku",
			"effort": "unknown"
		},
		{
			"prefix": "grok-lite",
			"provider": "xai",
			"model": "grok-lite",
			"effort": "unknown"
		},
		{
			"prefix": "grok",
			"provider": "xai",
			"model": "grok",
			"effort": "unknown"
		},
		{
			"prefix": "kimi",
			"provider": "moonshot",
			"model": "kimi",
			"effort": "unknown"
		},
		{
			"prefix": "fable",
			"provider": "fable",
			"model": "fable",
			"effort": "unknown"
		},
		{
			"prefix": "cursor",
			"provider": "cursor",
			"model": "cursor",
			"effort": "unknown"
		}
	],
	"ownedBy": "kvnloo/aodl"
});
var AODL_IR_MAP = freeze({
	"schemaVersion": 1,
	"hotlSpecVersion": "0.2",
	"encodingVersion": "2026-09-10.1",
	"rule": "tau is partial. A visual channel or silhouette compiles only through this map. Unknown ids and not-inferred statuses are bot (fail closed).",
	"channels": {
		"provider": {
			"layer": "visual",
			"visual": "outer hue family",
			"hotl": null,
			"object": null,
			"compile": "none",
			"job": "Hue is not a node kind. Executor identity may be a label on V_t; it does not compile from color."
		},
		"model": {
			"layer": "visual",
			"visual": "core geometry",
			"hotl": null,
			"object": null,
			"compile": "none",
			"job": "Geometry is not a node kind. Model identity may be a label on V_t; it does not compile from shape."
		},
		"effort": {
			"layer": "visual",
			"visual": "orbit count + energy amplitude",
			"hotl": "constraints.budgets (declared)",
			"object": "Gamma_t",
			"compile": "declared-only",
			"job": "Orbits are not spend evidence. Effort is declared budget, never a receipt."
		},
		"topology": {
			"layer": "visual+ir",
			"visual": "coordination silhouette",
			"hotl": "policies.kinds + declared edges",
			"object": "Pi_t + E_t",
			"compile": "ir-map",
			"job": "Shape is a declared coordination class. Compile only through topologies[id]. Density of a drawing is not connectivity."
		},
		"operatingMode": {
			"layer": "visual",
			"visual": "temporal organization rune",
			"hotl": null,
			"object": null,
			"compile": "none",
			"job": "Not in HOTL 0.2. Copilot/overnight/tournament are visual runes, not policies.kinds."
		},
		"state": {
			"layer": "visual",
			"visual": "runtime cadence + marker",
			"hotl": null,
			"object": "S_t (observed)",
			"compile": "none",
			"job": "Cadence is not intent. Observed O_t is a different object from the document."
		},
		"economics": {
			"layer": "visual",
			"visual": "value-score perimeter; dashed when unmeasured",
			"hotl": "constraints.budgets (declared)",
			"object": "Gamma_t",
			"compile": "declared-only",
			"job": "Dashed = unmeasured. Never evidence of spend. Payment execution stays unsupported."
		}
	},
	"fromHotl": {
		"sequence": "pipeline",
		"fanout": "parallel",
		"reducer": "cluster",
		"recursion": "hierarchy",
		"auction": "marketplace",
		"human_gate": "supervisor",
		"retry": null,
		"blackboard": "blackboard"
	},
	"topologies": {
		"solo": {
			"status": "expressible",
			"policies": {
				"kinds": ["sequence"],
				"fanIn": "all"
			},
			"typicalNodes": ["executor"],
			"typicalEdges": [],
			"example": null,
			"note": "One declared executor. No fan-out."
		},
		"paired": {
			"status": "expressible",
			"policies": {
				"kinds": ["sequence"],
				"fanIn": "all"
			},
			"typicalNodes": ["executor", "verifier"],
			"typicalEdges": [
				"dependency",
				"critique",
				"verification"
			],
			"example": null,
			"note": "Two agents in direct partnership. Verification is an edge, not implied by the second dot."
		},
		"council": {
			"status": "expressible",
			"policies": {
				"kinds": ["fanout", "reducer"],
				"fanIn": "quorum"
			},
			"typicalNodes": ["executor", "verifier"],
			"typicalEdges": ["dependency", "critique"],
			"example": null,
			"note": "Quorum fan-in must be declared. The ring is not consensus."
		},
		"hierarchy": {
			"status": "expressible",
			"policies": {
				"kinds": ["recursion"],
				"fanIn": "all",
				"dynamic": {
					"allowed": true,
					"maxChildren": "finite",
					"maxDepth": "finite"
				}
			},
			"typicalEdges": ["delegation"],
			"example": "examples/valid/bounded-recursion.json",
			"note": "Delegation depth is finite. Unbounded spawn fails closed."
		},
		"mesh": {
			"status": "expressible",
			"policies": {
				"kinds": ["fanout"],
				"fanIn": "all"
			},
			"typicalEdges": ["message", "data"],
			"example": null,
			"note": "Every peer edge must be declared. There is no HOTL kind named mesh."
		},
		"ring": {
			"status": "expressible",
			"policies": {
				"kinds": ["sequence"],
				"fanIn": "all"
			},
			"typicalEdges": ["message"],
			"forbidden": ["dependency cycle"],
			"example": null,
			"note": "Ring is a directed message circuit. Dependency cycles fail closed."
		},
		"star": {
			"status": "expressible",
			"policies": {
				"kinds": ["fanout"],
				"fanIn": "all"
			},
			"typicalEdges": ["allocation", "delegation"],
			"example": null,
			"note": "Hub-and-spoke is declared allocation/delegation, not implied centrality."
		},
		"swarm": {
			"status": "not-inferred",
			"requires": [
				"policies.dynamic.allowed",
				"finite maxChildren",
				"finite maxDepth",
				"reserved budget"
			],
			"doesNotImply": [
				"consensus",
				"intelligence",
				"mesh",
				"marketplace"
			],
			"typicalEdges": ["message"],
			"example": null,
			"note": "Swarm is a visual silhouette. IR is bounded dynamic spawn, not a node kind."
		},
		"cluster": {
			"status": "expressible",
			"policies": {
				"kinds": ["fanout", "reducer"],
				"fanIn": "reducer"
			},
			"typicalEdges": ["dependency", "message"],
			"example": "examples/valid/fanout-fanin.json",
			"note": "Subgraphs coordinate only at declared edges."
		},
		"parallel": {
			"status": "expressible",
			"policies": {
				"kinds": ["fanout"],
				"fanIn": "all"
			},
			"typicalEdges": ["dependency"],
			"example": "examples/valid/fanout-fanin.json"
		},
		"pipeline": {
			"status": "expressible",
			"policies": {
				"kinds": ["sequence", "retry"],
				"fanIn": "all"
			},
			"typicalEdges": ["dependency", "verification"],
			"example": "examples/valid/pipeline.json"
		},
		"supervisor": {
			"status": "expressible",
			"policies": {
				"kinds": ["human_gate"],
				"fanIn": "all"
			},
			"typicalNodes": ["verifier", "humanGate"],
			"typicalEdges": ["control", "observation"],
			"example": null,
			"note": "Supervisor is control/observation + an explicit humanGate, not a health color."
		},
		"blackboard": {
			"status": "expressible",
			"policies": {
				"kinds": ["sequence"],
				"fanIn": "all"
			},
			"typicalNodes": ["memory", "stateStore"],
			"typicalEdges": ["data"],
			"example": null,
			"note": "Shared memory is a node kind (memory/stateStore), not a topology kind."
		},
		"marketplace": {
			"status": "expressible",
			"policies": {
				"kinds": ["auction"],
				"fanIn": "any",
				"auction": {
					"phases": [
						"announce",
						"bid",
						"award",
						"execute",
						"verify",
						"settle"
					],
					"payment": "unsupported"
				}
			},
			"typicalEdges": [
				"allocation",
				"verification",
				"control"
			],
			"example": "examples/valid/market.json",
			"note": "Marketplace is allocation policy Π_t, not a product. Payment execution is unsupported."
		},
		"hybrid": {
			"status": "not-inferred",
			"requires": ["explicit policies.kinds listing every active pattern"],
			"doesNotImply": [
				"union of all silhouettes",
				"craid",
				"swarm"
			],
			"example": "examples/valid/craid.json",
			"note": "Unlabeled hybrid is invalid. The named program is C(RAID): Continuous Research, Analysis, Integration, Deployment. kinds must list sequence, fanout, reducer, human_gate. D to R is observation, never dependency. See spec/craid.md."
		},
		"unknown": {
			"status": "unspecified",
			"example": null,
			"note": "Topology unreported. Decoder stays dashed; validator does not invent a class."
		}
	},
	"translation": {
		"symbol": "tau",
		"partial": true,
		"failClosed": "bot",
		"latex": "\\tau : \\mathsf{Visual} \\rightharpoonup \\mathsf{HOTL}_{0.2} \\cup \\{\\bot\\}",
		"inverseLatex": "\\tau^{-1} : \\Pi_t.\\mathsf{kinds} \\rightharpoonup \\mathsf{silhouette} \\cup \\{\\bot\\}",
		"domain": "visual channels + topology silhouettes",
		"codomain": "HOTL 0.2 (V_t, E_t, S_t, Pi_t, Gamma_t)",
		"threeObjects": [
			"intent",
			"plan",
			"observed"
		],
		"note": "Cores decode declared metadata. They are not O_t. Solarpunk/HomeForge consumes visual.json; it does not own ids."
	}
});
var AODL_GRAPHS = freeze({
	"solo": {
		"nodes": [[
			36,
			22,
			7
		]],
		"edges": []
	},
	"paired": {
		"nodes": [[
			21,
			22,
			4.8
		], [
			51,
			22,
			4.8
		]],
		"edges": [[0, 1]]
	},
	"council": {
		"nodes": [
			[
				36,
				22,
				6
			],
			[
				36,
				6,
				3.3
			],
			[
				53,
				22,
				3.3
			],
			[
				36,
				38,
				3.3
			],
			[
				19,
				22,
				3.3
			]
		],
		"edges": [
			[0, 1],
			[0, 2],
			[0, 3],
			[0, 4],
			[1, 2],
			[2, 3],
			[3, 4],
			[4, 1]
		],
		"envelope": "council"
	},
	"hierarchy": {
		"nodes": [
			[
				36,
				5,
				3.8
			],
			[
				23,
				19,
				3.3
			],
			[
				49,
				19,
				3.3
			],
			[
				14,
				36,
				3
			],
			[
				29,
				36,
				3
			],
			[
				43,
				36,
				3
			],
			[
				58,
				36,
				3
			]
		],
		"edges": [
			[0, 1],
			[0, 2],
			[1, 3],
			[1, 4],
			[2, 5],
			[2, 6]
		]
	},
	"mesh": {
		"nodes": [
			[
				36,
				5,
				3.2
			],
			[
				54,
				13,
				3.2
			],
			[
				54,
				32,
				3.2
			],
			[
				36,
				39,
				3.2
			],
			[
				18,
				32,
				3.2
			],
			[
				18,
				13,
				3.2
			]
		],
		"edges": [
			[0, 1],
			[1, 2],
			[2, 3],
			[3, 4],
			[4, 5],
			[5, 0],
			[0, 2],
			[0, 3],
			[1, 3],
			[1, 4],
			[2, 4],
			[2, 5],
			[3, 5]
		]
	},
	"ring": {
		"nodes": [
			[
				36,
				5,
				3.2
			],
			[
				51,
				11,
				3.2
			],
			[
				57,
				26,
				3.2
			],
			[
				46,
				38,
				3.2
			],
			[
				26,
				38,
				3.2
			],
			[
				15,
				26,
				3.2
			],
			[
				21,
				11,
				3.2
			]
		],
		"edges": [
			[0, 1],
			[1, 2],
			[2, 3],
			[3, 4],
			[4, 5],
			[5, 6],
			[6, 0]
		],
		"directed": true
	},
	"star": {
		"nodes": [
			[
				36,
				22,
				5.5
			],
			[
				36,
				5,
				3
			],
			[
				54,
				12,
				3
			],
			[
				56,
				31,
				3
			],
			[
				36,
				39,
				3
			],
			[
				16,
				31,
				3
			],
			[
				18,
				12,
				3
			]
		],
		"edges": [
			[0, 1],
			[0, 2],
			[0, 3],
			[0, 4],
			[0, 5],
			[0, 6]
		]
	},
	"swarm": {
		"nodes": [
			[
				10,
				15,
				3
			],
			[
				24,
				7,
				3
			],
			[
				40,
				11,
				3
			],
			[
				59,
				7,
				3
			],
			[
				64,
				24,
				3
			],
			[
				49,
				36,
				3
			],
			[
				30,
				31,
				3
			],
			[
				13,
				38,
				3
			]
		],
		"edges": [
			[0, 1],
			[0, 6],
			[1, 2],
			[1, 6],
			[2, 3],
			[2, 4],
			[2, 6],
			[3, 4],
			[4, 5],
			[5, 6],
			[6, 7],
			[7, 0]
		],
		"soft": true
	},
	"cluster": {
		"nodes": [
			[
				16,
				10,
				2.8
			],
			[
				9,
				21,
				2.8
			],
			[
				23,
				21,
				2.8
			],
			[
				50,
				9,
				2.8
			],
			[
				43,
				20,
				2.8
			],
			[
				57,
				20,
				2.8
			],
			[
				34,
				29,
				2.8
			],
			[
				27,
				39,
				2.8
			],
			[
				41,
				39,
				2.8
			]
		],
		"edges": [
			[0, 1],
			[1, 2],
			[2, 0],
			[3, 4],
			[4, 5],
			[5, 3],
			[6, 7],
			[7, 8],
			[8, 6],
			[2, 6],
			[4, 6]
		],
		"envelope": "cluster"
	},
	"parallel": {
		"nodes": [
			[
				12,
				22,
				4
			],
			[
				52,
				7,
				3.2
			],
			[
				60,
				22,
				3.2
			],
			[
				52,
				37,
				3.2
			]
		],
		"edges": [
			[0, 1],
			[0, 2],
			[0, 3]
		],
		"directed": true
	},
	"pipeline": {
		"nodes": [
			[
				9,
				22,
				3.5
			],
			[
				22,
				22,
				3.5
			],
			[
				36,
				22,
				3.5
			],
			[
				50,
				22,
				3.5
			],
			[
				63,
				22,
				3.5
			]
		],
		"edges": [
			[0, 1],
			[1, 2],
			[2, 3],
			[3, 4]
		],
		"directed": true
	},
	"supervisor": {
		"nodes": [
			[
				36,
				22,
				6
			],
			[
				36,
				5,
				3.2
			],
			[
				53,
				16,
				3.2
			],
			[
				47,
				36,
				3.2
			],
			[
				25,
				36,
				3.2
			],
			[
				19,
				16,
				3.2
			]
		],
		"edges": [
			[0, 1],
			[0, 2],
			[0, 3],
			[0, 4],
			[0, 5],
			[1, 2],
			[2, 3],
			[3, 4],
			[4, 5],
			[5, 1]
		],
		"envelope": "supervisor"
	},
	"blackboard": {
		"nodes": [
			[
				36,
				5,
				3
			],
			[
				55,
				12,
				3
			],
			[
				57,
				33,
				3
			],
			[
				36,
				39,
				3
			],
			[
				15,
				33,
				3
			],
			[
				17,
				12,
				3
			]
		],
		"edges": [
			[0, 6],
			[1, 6],
			[2, 6],
			[3, 6],
			[4, 6],
			[5, 6]
		],
		"center": "blackboard"
	},
	"marketplace": {
		"nodes": [
			[
				36,
				5,
				3
			],
			[
				55,
				12,
				3
			],
			[
				57,
				33,
				3
			],
			[
				36,
				39,
				3
			],
			[
				15,
				33,
				3
			],
			[
				17,
				12,
				3
			]
		],
		"edges": [
			[0, 6],
			[1, 6],
			[2, 6],
			[3, 6],
			[4, 6],
			[5, 6]
		],
		"center": "marketplace",
		"envelope": "marketplace"
	},
	"hybrid": {
		"nodes": [
			[
				11,
				12,
				3.2
			],
			[
				21,
				6,
				3
			],
			[
				21,
				19,
				3
			],
			[
				34,
				22,
				3.4
			],
			[
				49,
				8,
				3
			],
			[
				60,
				22,
				3
			],
			[
				49,
				36,
				3
			]
		],
		"edges": [
			[0, 1],
			[0, 2],
			[1, 2],
			[2, 3],
			[3, 4],
			[4, 5],
			[5, 6],
			[6, 4],
			[3, 6]
		],
		"soft": true
	},
	"unknown": {
		"nodes": [],
		"edges": [],
		"center": "unknown"
	}
});
var freeze2 = (o) => {
	if (o && typeof o === "object" && !Object.isFrozen(o)) {
		Object.freeze(o);
		for (const v of Object.values(o)) freeze2(v);
	}
	return o;
};
var ELEMENT_FAMILIES = freeze2([
	{
		id: "chain",
		label: "Linear & Bounded",
		blurb: "One owner or a fixed order of hand-offs.",
		ids: [
			"solo",
			"paired",
			"pipeline",
			"ring"
		]
	},
	{
		id: "radial",
		label: "Fan-out & Hub",
		blurb: "One source spreads work out and gathers it back.",
		ids: [
			"parallel",
			"star",
			"hierarchy",
			"council"
		]
	},
	{
		id: "field",
		label: "Shared State & Governance",
		blurb: "Coordination through a shared surface or a rule-keeper.",
		ids: [
			"supervisor",
			"blackboard",
			"marketplace",
			"cluster"
		]
	},
	{
		id: "swarm",
		label: "Peer & Emergent",
		blurb: "Peers, local signals and declared compositions.",
		ids: [
			"mesh",
			"swarm",
			"hybrid",
			"craid"
		]
	}
]);
var TABLE = {
	unknown: {
		z: 0,
		symbol: "??",
		family: "unknown",
		roles: []
	},
	solo: {
		z: 1,
		symbol: "So",
		roles: ["agent"]
	},
	paired: {
		z: 2,
		symbol: "Pr",
		roles: ["maker", "checker"]
	},
	pipeline: {
		z: 3,
		symbol: "Pi",
		roles: [
			"intake",
			"plan",
			"build",
			"verify",
			"ship"
		]
	},
	ring: {
		z: 4,
		symbol: "Rg",
		roles: [
			"A",
			"B",
			"C",
			"D",
			"E",
			"F",
			"G"
		]
	},
	parallel: {
		z: 5,
		symbol: "Pa",
		roles: [
			"source",
			"lane A",
			"lane B",
			"lane C"
		],
		hub: 0
	},
	star: {
		z: 6,
		symbol: "St",
		roles: [
			"hub",
			"spoke 1",
			"spoke 2",
			"spoke 3",
			"spoke 4",
			"spoke 5",
			"spoke 6"
		],
		hub: 0
	},
	hierarchy: {
		z: 7,
		symbol: "Hi",
		roles: [
			"manager",
			"lead A",
			"lead B",
			"w1",
			"w2",
			"w3",
			"w4"
		],
		hub: 0,
		directed: true
	},
	council: {
		z: 8,
		symbol: "Cn",
		roles: [
			"chair",
			"critic",
			"scout",
			"analyst",
			"verifier"
		],
		hub: 0
	},
	supervisor: {
		z: 9,
		symbol: "Sv",
		roles: [
			"supervisor",
			"peer 1",
			"peer 2",
			"peer 3",
			"peer 4",
			"peer 5"
		],
		hub: 0,
		kinds: ["humanGate"]
	},
	blackboard: {
		z: 10,
		symbol: "Bb",
		roles: [
			"agent 1",
			"agent 2",
			"agent 3",
			"agent 4",
			"agent 5",
			"agent 6",
			"board"
		],
		hub: 6
	},
	marketplace: {
		z: 11,
		symbol: "Mk",
		roles: [
			"bidder 1",
			"bidder 2",
			"bidder 3",
			"bidder 4",
			"bidder 5",
			"bidder 6",
			"auction"
		],
		hub: 6
	},
	cluster: {
		z: 12,
		symbol: "Cl",
		roles: [
			"a1",
			"a2",
			"a3",
			"b1",
			"b2",
			"b3",
			"reducer",
			"c2",
			"c3"
		],
		hub: 6
	},
	mesh: {
		z: 13,
		symbol: "Ms",
		roles: [
			"peer A",
			"peer B",
			"peer C",
			"peer D",
			"peer E",
			"peer F"
		]
	},
	swarm: {
		z: 14,
		symbol: "Sw",
		roles: []
	},
	hybrid: {
		z: 15,
		symbol: "Hy",
		roles: []
	},
	craid: {
		z: 16,
		symbol: "Cr",
		roles: [
			"product",
			"research",
			"scout A",
			"scout B",
			"analysis",
			"critic",
			"integrate",
			"memory",
			"deploy",
			"captain"
		],
		hub: 1,
		directed: true
	}
};
var FAMILY_OF = Object.fromEntries(ELEMENT_FAMILIES.flatMap((f) => f.ids.map((id) => [id, f.id])));
var CRAID = {
	label: "C(RAID)",
	description: "Research, Analysis, Integration, Deployment, observed back into research.",
	status: "expressible",
	hotl: {
		status: "expressible",
		policies: {
			kinds: [...freeze2([
				"sequence",
				"retry",
				"fanout",
				"reducer",
				"human_gate"
			])],
			fanIn: "reducer"
		},
		typicalNodes: [
			"task",
			"executor",
			"verifier",
			"memory",
			"humanGate"
		],
		typicalEdges: [
			"dependency",
			"verification",
			"data",
			"control",
			"observation"
		],
		forbidden: ["dependency from D back to R (feedback cycle)"],
		requires: [
			"policies.kinds lists sequence, retry, fanout, reducer, human_gate",
			"an explicit humanGate on D",
			"D to R declared as observation"
		],
		doesNotImply: ["swarm", "an unlabeled hybrid"],
		example: "examples/valid/craid.json",
		note: "Named hybrid program, not a silhouette. D to R is observation, never dependency. Missing humanGate makes it a pipeline. See spec/craid.md."
	},
	graph: {
		nodes: [
			[
				10,
				48,
				4.4
			],
			[
				30,
				48,
				7.4
			],
			[
				50,
				30,
				5
			],
			[
				50,
				66,
				5
			],
			[
				72,
				48,
				7.4
			],
			[
				90,
				31,
				5
			],
			[
				108,
				48,
				7.4
			],
			[
				108,
				76,
				5.4
			],
			[
				130,
				48,
				7.4
			],
			[
				150,
				48,
				5.6
			]
		],
		edges: [
			[0, 1],
			[1, 2],
			[1, 3],
			[2, 4],
			[3, 4],
			[4, 5],
			[5, 6],
			[6, 7],
			[6, 8],
			[8, 9],
			[9, 1]
		],
		relations: [
			"dependency",
			"dependency",
			"dependency",
			"dependency",
			"dependency",
			"verification",
			"dependency",
			"data",
			"dependency",
			"control",
			"observation"
		],
		kinds: [
			"task",
			"task",
			"executor",
			"executor",
			"task",
			"verifier",
			"task",
			"memory",
			"task",
			"humanGate"
		],
		phases: [
			{
				key: "R",
				label: "Research",
				node: 1
			},
			{
				key: "A",
				label: "Analysis",
				node: 4
			},
			{
				key: "I",
				label: "Integrate",
				node: 6
			},
			{
				key: "D",
				label: "Deploy",
				node: 8
			}
		],
		directed: true,
		native: true
	},
	accent: "#d9bd7a",
	satellites: 9,
	power: .9
};
var GX = 2.2;
var OX = (160 - 72 * GX) / 2;
var OY = (108 - 44 * GX) / 2;
var RX = 1.95;
function stageGraph(id, g, extra) {
	const nodes = g.nodes.map(([x, y, r]) => [
		+(OX + x * GX).toFixed(2),
		+(OY + y * GX).toFixed(2),
		+(r * RX).toFixed(2)
	]);
	if (g.center && g.center !== "unknown") nodes.push([
		80,
		54,
		g.center === "blackboard" ? 9.5 : 8.6
	]);
	const kinds = nodes.map((_, i) => g.center && i === nodes.length - 1 ? g.center === "blackboard" ? "memory" : "auction" : "executor");
	if (extra.kinds) extra.kinds.forEach((k, i) => {
		kinds[i] = k;
	});
	return {
		nodes,
		edges: g.edges.map((e) => [...e]),
		kinds,
		directed: Boolean(g.directed || extra.directed),
		envelope: g.envelope ?? null,
		center: g.center ?? null,
		soft: Boolean(g.soft)
	};
}
function build() {
	const out = {};
	const order = ["unknown", ...ELEMENT_FAMILIES.flatMap((f) => f.ids)];
	for (const id of order) {
		const row = TABLE[id];
		const isCraid = id === "craid";
		const vis = isCraid ? CRAID : AODL_VISUAL.topologies[id];
		const ir = isCraid ? CRAID.hotl : AODL_IR_MAP.topologies[id];
		const graph = isCraid ? CRAID.graph : stageGraph(id, AODL_GRAPHS[id], row);
		const status = ir.status;
		const tier = isCraid ? "named-hybrid" : status;
		const policies = ir.policies ?? null;
		out[id] = {
			id,
			z: row.z,
			number: String(row.z).padStart(2, "0"),
			symbol: row.symbol,
			label: vis.label,
			name: vis.label,
			description: vis.description,
			family: row.family ?? FAMILY_OF[id],
			status,
			tier,
			named: isCraid,
			parent: isCraid ? "hybrid" : null,
			notInferred: status === "not-inferred",
			expressible: status === "expressible",
			accent: isCraid ? CRAID.accent : vis.nodeAccent,
			satellites: isCraid ? CRAID.satellites : vis.satellites,
			power: isCraid ? CRAID.power : vis.power,
			roles: row.roles,
			hub: row.hub ?? null,
			hotl: {
				status,
				kinds: policies?.kinds ?? [],
				fanIn: policies?.fanIn ?? null,
				dynamic: policies?.dynamic ?? null,
				auction: policies?.auction ?? null,
				typicalNodes: ir.typicalNodes ?? [],
				typicalEdges: ir.typicalEdges ?? [],
				forbidden: ir.forbidden ?? [],
				requires: ir.requires ?? [],
				doesNotImply: ir.doesNotImply ?? [],
				example: ir.example ?? null,
				note: ir.note ?? null
			},
			payment: policies?.auction?.payment ?? null,
			graph: {
				...graph,
				nodes: graph.nodes.map((n3) => [...n3]),
				edges: graph.edges.map((e) => [...e])
			},
			decoder: status === "expressible" ? "solid" : "dashed"
		};
	}
	return freeze2(out);
}
var ELEMENTS = build();
Object.freeze(Object.keys(ELEMENTS));
[...Object.freeze([
	"running",
	"claimed",
	"paused",
	"stale",
	"blocked"
])];
Object.keys(AODL_VISUAL.efforts);
Object.keys(AODL_VISUAL.providers);
var ELEMENT_VIEW = Object.freeze({
	w: 160,
	h: 108
});
ELEMENT_VIEW.w;
ELEMENT_VIEW.h;
var KEEP = 400;
function createLanesStore({ config = [], clock = () => 0 } = {}) {
	let cfg = config;
	let call = {
		state: "idle",
		at: 0,
		prev: null
	};
	let explicit = false;
	let reads = [];
	let fx = [];
	let view = {
		call,
		lanes: [],
		epoch: 0,
		feed: {
			epoch: 0,
			items: [],
			bumps: []
		},
		fx: []
	};
	function derive() {
		const now = clock();
		const v = buildView(reads, cfg, now, {
			call,
			fx
		});
		const autoState = v.lanes.some((l) => l.state === "thinking") ? "thinking" : "idle";
		if (!explicit && call.state !== autoState) call = {
			...call,
			prev: call.state,
			at: now,
			state: autoState
		};
		v.call = call;
		return v;
	}
	return {
		/** Feed one Blackboard.read() JSON (or z0live lane status). `config` optionally replaces the lane list. */
		update(json, nextConfig) {
			if (nextConfig) cfg = nextConfig;
			if (json) {
				const at = clock();
				const prev = reads.length ? reads[reads.length - 1].read : null;
				fx.push(...fxFromReads(prev, json, at));
				reads.push({
					at,
					read: json
				});
				if (reads.length > KEEP) reads = reads.slice(-KEEP);
				if (fx.length > KEEP) fx = fx.slice(-KEEP);
			}
			view = derive();
			return view;
		},
		/** Set the voice's state (idle / listening / thinking / answered / verified / corrected / barge-in / council ...). */
		setCall(state, extra = {}) {
			explicit = state != null;
			const now = clock();
			const next = state ?? "idle";
			call = {
				...call,
				...extra,
				...next !== call.state ? {
					prev: call.state,
					at: now
				} : {},
				state: next
			};
			if (extra.said !== void 0) call.saidAt = extra.saidAt ?? now;
			if (extra.heard !== void 0) call.heardAt = extra.heardAt ?? now;
			view = derive();
			return view;
		},
		get view() {
			return view;
		}
	};
}
var reducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
function createLoop(draw, { fps = 30, reduce = "auto", now = () => performance.now() / 1e3 } = {}) {
	const t0 = now();
	let raf = 0;
	let lastDraw = -1;
	let seekT = null;
	let pauseAt = null;
	let pausedFor = 0;
	const isReduced = () => reduce === "auto" ? reducedMotion() : Boolean(reduce);
	const clock = () => seekT ?? now() - t0;
	const orbitClock = () => pauseAt != null ? pauseAt : clock() - pausedFor;
	const frame = () => draw(clock(), orbitClock(), isReduced());
	const tick = () => {
		raf = 0;
		if (typeof document !== "undefined" && document.hidden) return;
		const t = clock();
		if (t - lastDraw >= 1 / fps - .002) {
			lastDraw = t;
			frame();
		}
		if (!isReduced() && seekT == null) raf = requestAnimationFrame(tick);
	};
	const start = () => {
		if (!raf) raf = requestAnimationFrame(tick);
	};
	const stop = () => {
		if (raf) cancelAnimationFrame(raf);
		raf = 0;
	};
	const onVis = () => {
		if (!document.hidden) start();
	};
	if (typeof document !== "undefined") document.addEventListener("visibilitychange", onVis);
	const cleanups = [];
	return {
		start,
		stop,
		frame,
		clock,
		/** Freeze at t (frame-exact capture); seek(null) resumes the live clock. */
		seek(t) {
			seekT = t;
			pauseAt = null;
			pausedFor = 0;
			if (t == null) start();
			else {
				stop();
				frame();
			}
		},
		/** Pause the planets while the pointer is over `el` (the voice orb keeps moving). */
		hover(el) {
			const enter = () => {
				if (pauseAt == null) pauseAt = orbitClock();
			};
			const leave = () => {
				if (pauseAt != null) {
					pausedFor = clock() - pauseAt;
					pauseAt = null;
				}
			};
			el.addEventListener("pointerenter", enter);
			el.addEventListener("pointerleave", leave);
			cleanups.push(() => {
				el.removeEventListener("pointerenter", enter);
				el.removeEventListener("pointerleave", leave);
			});
		},
		paused: () => pauseAt != null,
		kick() {
			isReduced() || seekT != null ? frame() : start();
		},
		destroy() {
			stop();
			if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onVis);
			cleanups.forEach((f) => f());
		}
	};
}
var setHtml = (el, html, cache3, k) => {
	if (cache3[k] === html) return;
	cache3[k] = html;
	el.innerHTML = html;
};
function placeFlights(el) {
	const sc = el.getBoundingClientRect().width / el.offsetWidth || 1;
	for (const dot of el.querySelectorAll(".lk-cb-fly[data-from]")) {
		const id = CSS.escape(dot.dataset.from);
		const src = el.querySelector(`.lk-chips-host [data-lk-chip="${id}"] .lk-swatch, .lk-rail-host .lk-row[data-lane="${id}"] .lk-swatch`);
		if (!src) continue;
		dot.style.transform = "none";
		const d = dot.getBoundingClientRect();
		dot.style.transform = "";
		const s = src.getBoundingClientRect();
		dot.style.setProperty("--lk-fx", `${n2((s.left + s.width / 2 - (d.left + d.width / 2)) / sc)}px`);
		dot.style.setProperty("--lk-fy", `${n2((s.top + s.height / 2 - (d.top + d.height / 2)) / sc)}px`);
	}
}
var WIDE_SKELETON = "<div class=\"lk-grid\"><div class=\"lk-stage\"><div class=\"lk-orbit-host\"></div><div class=\"lk-call-host\"></div></div><div class=\"lk-rail-host\"></div><div class=\"lk-feed-host\"></div></div>";
function mountLanesPanel(el, opts = {}) {
	const th = theme(opts.theme);
	el.classList.add("lk-root", "lk-panel");
	el.dataset.lkTheme = th.name;
	const board = opts.board === "v2" ? "v2" : "v1";
	el.dataset.lkBoard = board;
	let devOpen = opts.dev === true;
	const want = opts.layout ?? "auto";
	const pick2 = () => want === "auto" ? (el.clientWidth || el.getBoundingClientRect?.().width || 1e4) < 560 ? "phone" : "wide" : want;
	let layout = null;
	let cache3 = {};
	const host = (k) => el.querySelector(`.lk-${k}-host`);
	const ui = {
		sheet: false,
		at: null,
		focus: null
	};
	const uiNow = () => performance.now() / 1e3;
	let uiRaf = 0;
	let fixed = null;
	let loop;
	let dims = {
		w: 390,
		h: 844
	};
	const measure = () => {
		dims = {
			w: el.clientWidth || dims.w,
			h: el.clientHeight || dims.h
		};
	};
	const orbFit = () => Math.round(Math.max(164, Math.min(232, dims.w * .56, dims.h * .25)));
	function build2() {
		measure();
		layout = pick2();
		el.dataset.lkLayout = layout;
		el.innerHTML = layout === "phone" ? PHONE_SKELETON : WIDE_SKELETON;
		cache3 = {};
		loop.hover(host("orbit"));
	}
	const store = createLanesStore({
		config: opts.config,
		clock: () => loop.clock()
	});
	loop = createLoop((t, orbitT, reduce) => {
		const view = fixed ?? store.view;
		const o = {
			theme: th,
			size: opts.size,
			reduce,
			orbitT,
			paused: loop.paused(),
			max: opts.max,
			orb: opts.orb,
			board,
			dev: devOpen
		};
		if (layout === "phone") {
			const scripted = view?.ui;
			const p = phoneParts(view, t, {
				...o,
				phoneSize: opts.phoneSize ?? orbFit(),
				ui: scripted ?? ui,
				uiT: scripted ? t : uiNow()
			});
			setHtml(host("top"), p.top, cache3, "top");
			host("orbit").innerHTML = p.orbit;
			setHtml(host("caption"), p.caption, cache3, "caption");
			setHtml(host("chips"), p.chips, cache3, "chips");
			const know = host("know");
			if (cache3.know !== p.know) {
				const list = know.querySelector(".lk-know-list");
				if (list && p.know.startsWith("<section class=\"lk-know\"")) {
					const next = document.createElement("template");
					next.innerHTML = p.know;
					know.querySelector(".lk-count").textContent = next.content.querySelector(".lk-count").textContent;
					list.replaceChildren(...next.content.querySelector(".lk-know-list").childNodes);
					cache3.know = p.know;
				} else setHtml(know, p.know, cache3, "know");
			}
			const peek = el.querySelector(".lk-sheet-peek");
			setHtml(peek, p.peek, cache3, "peek");
			peek.setAttribute("aria-expanded", String(p.sheet > .5));
			setHtml(el.querySelector(".lk-sheet-body"), p.body, cache3, "body");
			el.style.setProperty("--lk-sheet", n2(p.sheet));
			el.querySelector(".lk-sheet").toggleAttribute("data-open", p.sheet > .5);
			if (board === "v2") placeFlights(el);
			return;
		}
		const parts = panelParts(view, t, o);
		host("orbit").innerHTML = parts.orbit;
		setHtml(host("call"), parts.call, cache3, "call");
		setHtml(host("rail"), parts.rail, cache3, "rail");
		setHtml(host("feed"), parts.feed, cache3, "feed");
		if (board === "v2") placeFlights(el);
	}, {
		fps: opts.fps,
		reduce: opts.reduce
	});
	build2();
	const animateUi = () => {
		if (uiRaf) cancelAnimationFrame(uiRaf);
		const until = uiNow() + (th.motion?.ease ?? .44) + .08;
		const step = () => {
			loop.frame();
			uiRaf = uiNow() < until ? requestAnimationFrame(step) : 0;
		};
		uiRaf = requestAnimationFrame(step);
	};
	function sheet(open, focus = null) {
		if (open !== ui.sheet) {
			ui.sheet = open;
			ui.at = uiNow();
		}
		if (open) ui.focus = focus ?? null;
		animateUi();
	}
	const onClick = (e) => {
		if (e.target.closest?.("[data-lk-dev]")) {
			devOpen = !devOpen;
			loop.frame();
			return;
		}
		if (layout !== "phone") return;
		const chip = e.target.closest?.("[data-lk-chip]");
		if (chip) {
			const id = chip.dataset.lkChip;
			ui.sheet && ui.focus === id ? sheet(false) : sheet(true, id);
			return;
		}
		if (e.target.closest?.("[data-lk-sheet]")) {
			sheet(!ui.sheet);
			return;
		}
		if (e.target.closest?.("[data-lk-scrim]")) sheet(false);
	};
	el.addEventListener("click", onClick);
	let ro = null;
	if (typeof ResizeObserver === "function") {
		ro = new ResizeObserver(() => {
			if (pick2() !== layout) build2();
			else measure();
			loop.frame();
		});
		ro.observe(el);
	}
	loop.start();
	return {
		update(json, config) {
			fixed = null;
			store.update(json, config);
			loop.kick();
		},
		setCall(state, extra) {
			fixed = null;
			store.setCall(state, extra);
			loop.kick();
		},
		/** Draw an explicit view at t (scripted timelines, films). */
		render(view, t) {
			fixed = view;
			loop.seek(t);
		},
		seek: (t) => loop.seek(t),
		/** Phone layout: open or close the bottom sheet, optionally on one lane's detail. */
		sheet,
		get layout() {
			return layout;
		},
		get view() {
			return fixed ?? store.view;
		},
		destroy() {
			loop.destroy();
			ro?.disconnect();
			el.removeEventListener("click", onClick);
			if (uiRaf) cancelAnimationFrame(uiRaf);
			el.innerHTML = "";
		}
	};
}
function mountVoiceOrb(el, opts = {}) {
	const th = theme(opts.theme);
	const adapter = orbAdapter(opts.orb, th);
	el.classList.add("lk-root");
	el.dataset.lkTheme = th.name;
	if (typeof adapter.mount === "function") return adapter.mount(el, {
		...opts,
		theme: th
	});
	let state = opts.state ?? "idle";
	let level2 = opts.level;
	let prev = null;
	let since = null;
	let loop;
	loop = createLoop((t, _o, reduce) => {
		el.innerHTML = renderVoiceOrb(state, t, {
			theme: th,
			size: opts.size,
			reduce,
			orb: opts.orb,
			prev,
			since,
			level: level2
		});
	}, opts);
	loop.start();
	return {
		setState(s) {
			if (s !== state) {
				prev = state;
				since = loop.clock();
				state = s;
			}
			loop.kick();
		},
		/** A host's smoothed 0..1 voice level (mic or playback); orbs that take one (jarvis-orb) liven with it. */
		setLevel(v) {
			level2 = Math.max(0, Math.min(1, Number(v) || 0));
			loop.kick();
		},
		seek: (t) => loop.seek(t),
		destroy() {
			loop.destroy();
			el.innerHTML = "";
		}
	};
}
// src/desk/takuOrbitalsView.tsx
/**
* Live React component mounting real `@kvnloo/orbitals` `mountLanesPanel` (board v2, responsive wide/phone)
* with interactive Orb Family switcher, Play/Pause/Scrub timeline controls, and frame-exact `seek(t)`.
*/
function TakuOrbitalsView({ compact = false }) {
	const hostRef = (0, import_react.useRef)(null);
	const panelRef = (0, import_react.useRef)(null);
	const initial = takuOrbitalsBus.get();
	const [orbFamily, setOrbFamily] = (0, import_react.useState)(initial.orbFamily);
	const [playing, setPlaying] = (0, import_react.useState)(initial.playing);
	const [time, setTime] = (0, import_react.useState)(initial.time);
	const timeRef = (0, import_react.useRef)(initial.time);
	const playingRef = (0, import_react.useRef)(initial.playing);
	(0, import_react.useEffect)(() => {
		return takuOrbitalsBus.subscribe((snap) => {
			setOrbFamily(snap.orbFamily);
			setPlaying(snap.playing);
			playingRef.current = snap.playing;
			timeRef.current = snap.time;
			setTime(snap.time);
			if (panelRef.current) panelRef.current.render(takuOrbitalsScenario.viewAt(snap.time), snap.time);
		});
	}, []);
	(0, import_react.useEffect)(() => {
		const el = hostRef.current;
		if (!el) return;
		el.innerHTML = "";
		const panel = mountLanesPanel(el, {
			theme: takuThemeForOrb(orbFamily),
			orb: orbFamily,
			board: "v2",
			layout: compact ? "phone" : "auto",
			size: compact ? 200 : 310,
			phoneSize: 164,
			fps: 30,
			dev: false
		});
		panelRef.current = panel;
		const t0 = timeRef.current;
		panel.render(takuOrbitalsScenario.viewAt(t0), t0);
		return () => {
			panel.destroy();
			panelRef.current = null;
		};
	}, [orbFamily, compact]);
	(0, import_react.useEffect)(() => {
		playingRef.current = playing;
		if (!playing) return;
		let raf = 0;
		let last = performance.now();
		let lastUi = last;
		const dur = takuOrbitalsScenario.duration;
		const tick = (now) => {
			raf = requestAnimationFrame(tick);
			if (!playingRef.current) return;
			const dt = Math.min(.1, (now - last) / 1e3);
			last = now;
			const next = (timeRef.current + dt) % dur;
			timeRef.current = next;
			takuOrbitalsBus.setTimeSilent(next);
			panelRef.current?.render(takuOrbitalsScenario.viewAt(next), next);
			if (now - lastUi >= 80) {
				lastUi = now;
				setTime(next);
			}
		};
		raf = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(raf);
	}, [playing]);
	const caption = takuOrbitalsScenario.captionAt(time).text;
	const onOrbPick = (next) => {
		takuOrbitalsBus.setOrbFamily(next);
	};
	const onTogglePlay = () => {
		takuOrbitalsBus.setPlaying(!playing);
	};
	const onScrub = (next) => {
		takuOrbitalsBus.seek(next);
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: `tk-orb-wrap${compact ? " is-compact" : ""}`,
		"data-chrome": true,
		"data-testid": "taku-orbitals",
		"data-orb-family": orbFamily,
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "tk-orb-toolbar",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "tk-orb-families",
					role: "group",
					"aria-label": "Orb family",
					children: ORB_FAMILIES.map((f) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						className: `tk-pill-btn${orbFamily === f.id ? " is-on" : ""}`,
						"data-testid": `orb-family-${f.id}`,
						onClick: () => onOrbPick(f.id),
						title: f.blurb,
						children: f.label
					}, f.id))
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "tk-orb-transport",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							className: "tk-pill-btn is-dark",
							"data-testid": "orb-play-toggle",
							onClick: onTogglePlay,
							children: playing ? "Pause" : "Play"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							type: "range",
							className: "tk-scrub",
							"aria-label": "Orbitals timeline",
							min: 0,
							max: takuOrbitalsScenario.duration,
							step: .1,
							value: Number(time.toFixed(1)),
							onChange: (e) => onScrub(Number(e.target.value))
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
							className: "tk-mono tk-time",
							"data-testid": "orb-time",
							children: [
								time.toFixed(1),
								"s / ",
								takuOrbitalsScenario.duration,
								"s"
							]
						})
					]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "tk-orb-beats",
				role: "group",
				"aria-label": "Scenario beats",
				children: [TAKU_ORBITALS_BEATS.map((b) => {
					const active = Math.abs(time - b.t) < 2.2;
					return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						className: `tk-beat-chip${active ? " is-on" : ""}`,
						onClick: () => onScrub(b.t),
						children: b.label
					}, b.id);
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "tk-orb-caption",
					title: caption,
					children: caption
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "tk-orb-stage",
				"data-scroll": true,
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					ref: hostRef,
					className: "tk-orb-mount",
					"data-testid": "orbitals-panel-host"
				})
			})
		]
	});
}
// src/desk/takuOrbitals.ts
/**
* Taku × Orbitals integration powered by real `@kvnloo/orbitals` v0.3.0 (vendored from commit `72e6d19`).
*
* Exports:
*  - `TAKU_ORBITALS_THEME`: authentic Taku Pearl light-glass theme for `@kvnloo/orbitals`
*  - `TAKU_ORBITALS_LANES`: 7 BYO model lanes + Socratic Council + UIAutomator2 across all 5 role rings
*  - `takuOrbitalsScenario`: deterministic 40s scripted call driving both v1 blackboard & v2 context board
*  - `takuOrbitalsBus`: synchronous control channel so `window.__takuFilm` can seek & switch orb families frame-exactly
*  - `TakuOrbitalsView`: re-exported React view mounting real `mountLanesPanel`
*/
var ORB_FAMILIES = [
	{
		id: "thinking-orbs",
		label: "Thinking Orbs",
		blurb: "Ink ribbons on Taku Pearl"
	},
	{
		id: "ice-orb",
		label: "Ice Orb",
		blurb: "Frosted glass sphere + specks"
	},
	{
		id: "jarvis-orb",
		label: "Jarvis Orb",
		blurb: "Iridescent morphing sub-orbs"
	}
];
/** Authentic Taku Pearl light-glass theme for `@kvnloo/orbitals` and `@kvnloo/orbitals/elements`. */
var TAKU_ORBITALS_THEME = {
	name: "taku",
	label: "Taku Pearl",
	blurb: "Bright pearl-sky glass, crisp dark ink, Taku coral accent, distinct BYO provider hues.",
	bg: "#f4f6f9",
	panel: "#ffffff",
	fg: "#1b1b1b",
	muted: "#666b74",
	faint: "#e2e6ee",
	border: "rgba(27,27,27,0.12)",
	accent: "#ff713e",
	ok: "#2a9d5c",
	warn: "#d97706",
	bad: "#dc2626",
	info: "#005fb9",
	lock: "#7c3aed",
	orbNear: "#1b1b1b",
	orbFar: "#dce3ec",
	orbStyle: "lines",
	glow: null,
	roles: {
		fast: "#0f9d7a",
		small: "#005fb9",
		large: "#ff713e",
		council: "#7c3aed",
		agent: "#c2410c"
	},
	providers: {
		local: "#0f9d7a",
		anthropic: "#ff713e",
		openai: "#168a53",
		google: "#005fb9",
		hermes: "#b45309",
		groq: "#d97706",
		opencode: "#7c3aed",
		multi: "#7c3aed"
	},
	planet: "sphere",
	trackDash: "2 5",
	trailStyle: "dots",
	track: .45,
	motion: {
		split: 1.15,
		decay: 6.4,
		freq: 8.5,
		trail: 7,
		trailDt: .055,
		pulse: 5.5,
		ease: .44
	}
};
/** Returns a Taku Pearl theme tuned for the active orb adapter (adds a smoked lens for light-bodied orbs). */
function takuThemeForOrb(orb) {
	if (orb === "ice-orb") return theme({
		...TAKU_ORBITALS_THEME,
		orb: "ice-orb",
		orbBackdrop: {
			color: "#101c2e",
			a: .8
		}
	});
	if (orb === "jarvis-orb") return theme({
		...TAKU_ORBITALS_THEME,
		orb: "jarvis-orb",
		orbBackdrop: {
			color: "#0b1224",
			a: .52
		}
	});
	return theme({
		...TAKU_ORBITALS_THEME,
		orb: "thinking-orbs",
		orbBackdrop: null
	});
}
/** 7 BYO model lanes + Socratic Council + UIAutomator2 orbiting in concentric role rings. */
var TAKU_ORBITALS_LANES = [
	{
		id: "fast-npu",
		role: "fast",
		model: "lfm3-1.7b",
		label: "LFM3-1.7B",
		provider: "local",
		billing: "free",
		effort: "min",
		since: 4.2
	},
	{
		id: "fast-jev",
		role: "fast",
		model: "jev-systemone",
		label: "Jev 267.6ms",
		provider: "local",
		billing: "free",
		effort: "min",
		since: 4.5
	},
	{
		id: "small-haiku",
		role: "small",
		model: "claude-haiku-4-5",
		label: "Claude Haiku 4.5",
		provider: "anthropic",
		billing: "subscription",
		effort: "min",
		since: 4.9
	},
	{
		id: "small-flash",
		role: "small",
		model: "gemini-3-flash",
		label: "Gemini 3 Flash",
		provider: "google",
		billing: "free",
		effort: "min",
		since: 5.3
	},
	{
		id: "large-codex",
		role: "large",
		model: "gpt-5.2",
		label: "GPT-5.2 Codex",
		provider: "openai",
		billing: "subscription",
		effort: "high",
		since: 5.8
	},
	{
		id: "large-opus",
		role: "large",
		model: "claude-opus-5-5",
		label: "Claude Opus",
		provider: "anthropic",
		billing: "subscription",
		effort: "high",
		since: 6.2
	},
	{
		id: "large-gemini",
		role: "large",
		model: "gemini-3-pro",
		label: "Gemini 3 Pro",
		provider: "google",
		billing: "subscription",
		effort: "high",
		since: 6.6
	},
	{
		id: "council-socratic",
		role: "council",
		model: "socratic-council",
		label: "Socratic Council",
		provider: "multi",
		billing: "subscription",
		effort: "max",
		since: 18.6
	},
	{
		id: "agent-uia2",
		role: "agent",
		model: "uiautomator2",
		label: "UIAutomator2",
		provider: "hermes",
		billing: "free",
		effort: "max",
		since: 26.4
	}
];
var LANE_MAP = Object.fromEntries(TAKU_ORBITALS_LANES.map((l) => [l.id, l]));
var TAKU_ORBITALS_MOMENTS = {
	listen: 2.4,
	peel: 7.4,
	conclusions: 14.8,
	council: 24.4,
	needsYou: 29.8,
	resolved: 36.2
};
var TAKU_ORBITALS_BEATS = [
	{
		id: "listen",
		label: "01 Listen",
		t: TAKU_ORBITALS_MOMENTS.listen
	},
	{
		id: "peel",
		label: "02 Fan-Out",
		t: TAKU_ORBITALS_MOMENTS.peel
	},
	{
		id: "conclusions",
		label: "03 Board v2",
		t: TAKU_ORBITALS_MOMENTS.conclusions
	},
	{
		id: "council",
		label: "04 Council",
		t: TAKU_ORBITALS_MOMENTS.council
	},
	{
		id: "needsYou",
		label: "05 Needs You",
		t: TAKU_ORBITALS_MOMENTS.needsYou
	},
	{
		id: "resolved",
		label: "06 Receipt",
		t: TAKU_ORBITALS_MOMENTS.resolved
	}
];
function buildTakuOrbitalsScenario() {
	const ops = [];
	const events = [];
	const op = (at, fn) => ops.push([at, fn]);
	const ev = (at, e) => events.push({
		at,
		...e
	});
	const work = (at, laneId, slot) => {
		const l = LANE_MAP[laneId];
		ev(at, {
			type: "work",
			slot,
			lane: laneId,
			role: l.role,
			label: l.label
		});
		op(at, (b) => {
			b.setLane(laneId, "thinking", { epoch: b.epoch });
		});
	};
	const evidence = (at, laneId, slot, claim, text, confidence, more = {}) => {
		const l = LANE_MAP[laneId];
		ev(at, {
			type: "evidence",
			slot,
			lane: laneId,
			role: l.role,
			label: l.label,
			claim,
			text,
			detail: more.detail,
			confidence,
			verified: more.verified,
			corrects: more.corrects,
			say: more.say
		});
		op(at, (b, id) => {
			if (more.v1verify && id[more.v1verify] != null) {
				b.verify(id[more.v1verify], { author: laneId });
				b.setLane(laneId, "verified", { epoch: b.epoch });
				return;
			}
			if (more.v1correct && id[more.v1correct] != null) {
				id[`${slot}:${claim}`] = b.correct(id[more.v1correct], {
					author: laneId,
					text,
					confidence
				});
				b.setLane(laneId, "corrected", { epoch: b.epoch });
				return;
			}
			const disputes = more.v1disputes && id[more.v1disputes] != null ? id[more.v1disputes] : void 0;
			id[`${slot}:${claim}:${laneId}`] = b.write({
				author: laneId,
				text,
				confidence,
				epoch: b.epoch,
				disputes
			});
			b.setLane(laneId, "answered", { epoch: b.epoch });
		});
	};
	ev(.6, {
		type: "topic",
		id: "morning-brief",
		title: "Morning Flight · PR #89 · Bridge"
	});
	ev(.8, {
		type: "ask",
		id: "q1",
		text: "Check my flight, triage PR #89, and check if the bridge is safe."
	});
	ev(4.2, {
		type: "slot",
		id: "flight",
		question: "Is flight UA 1842 on time?",
		label: "Flight UA 1842",
		tag: "Flight UA 1842"
	});
	ev(4.5, {
		type: "slot",
		id: "pr89",
		question: "Is PR #89 ready to ship?",
		label: "PR #89 Triage",
		tag: "PR #89"
	});
	ev(4.8, {
		type: "slot",
		id: "bridge",
		question: "Is the z0live Display-0 bridge safe?",
		label: "Bridge Display-0 Guard",
		tag: "Bridge Safety"
	});
	work(4.3, "fast-npu", "flight");
	work(4.6, "fast-jev", "pr89");
	work(5, "small-haiku", "flight");
	work(5.4, "small-flash", "bridge");
	work(5.9, "large-codex", "pr89");
	work(6.3, "large-opus", "bridge");
	work(6.7, "large-gemini", "flight");
	evidence(6.8, "fast-npu", "flight", "ua1842-ontime", "UA 1842 on time · Gate B14", .58, { detail: "SFO → NRT · Boarding 10:15 · On-device calendar + airline cache" });
	evidence(7.5, "fast-jev", "pr89", "pr89-green", "PR #89 checks green (14/14); mobile padding tweak queued", .61, { detail: "System-One router 267.6ms · CI matrix verified" });
	evidence(8.6, "small-flash", "bridge", "bridge-v1", "Bridge active; policy flag enables Display-0 guard", .54, { detail: "Checked /v1/mirror status route" });
	evidence(10.2, "small-haiku", "flight", "ua1842-ontime", "UA 1842 on time · Gate B14", .72, { detail: "Boarding 10:15 · Security wait 9m" });
	evidence(11.4, "large-gemini", "flight", "ua1842-ontime", "UA 1842 on time · Gate B14", .94, {
		detail: "Boarding 10:15 · Gate B14 confirmed across 3 lanes",
		verified: true,
		v1verify: "flight:ua1842-ontime:fast-npu"
	});
	work(11.6, "small-haiku", "pr89");
	evidence(12.2, "small-haiku", "pr89", "pr89-green", "PR #89 checks green (14/14); mobile padding tweak queued", .74, { detail: "Typecheck, unit, and Playwright desktop pass" });
	evidence(13.4, "large-codex", "pr89", "pr89-green", "PR #89 checks green (14/14); mobile padding tweak queued", .93, {
		detail: "3 backers · Ready once Display 2 padding check lands",
		verified: true,
		v1verify: "pr89:pr89-green:fast-jev"
	});
	work(13.8, "large-codex", "bridge");
	evidence(14.5, "large-codex", "bridge", "bridge-v1", "Bridge active; policy flag enables Display-0 guard", .76, { detail: "2 backers · Waiting on Opus deep audit" });
	ev(14.8, { type: "read" });
	ev(15, {
		type: "speak",
		ids: [
			"flight",
			"pr89",
			"bridge"
		]
	});
	ev(17.8, {
		type: "heard",
		ids: [
			"flight",
			"pr89",
			"bridge"
		]
	});
	evidence(18.4, "large-opus", "bridge", "bridge-edge", "Cold-boot status omits displayId; must fail closed as DISPLAY_0_GUARDED", .84, {
		detail: "Disputes GPT-5.2 Codex policy-only check",
		v1disputes: "bridge:bridge-v1:large-codex"
	});
	op(18.8, (b) => {
		b.convene({
			id: "c-d0",
			topic: "Display-0 fail-closed guard edge case",
			seats: [
				"large-codex",
				"large-opus",
				"large-gemini"
			],
			rounds: 2
		});
		b.setLane("council-socratic", "thinking", { epoch: b.epoch });
		b.setLane("large-codex", "thinking", { epoch: b.epoch });
		b.setLane("large-opus", "thinking", { epoch: b.epoch });
		b.setLane("large-gemini", "thinking", { epoch: b.epoch });
	});
	work(19.2, "council-socratic", "bridge");
	op(20.4, (b) => b.round(1));
	op(22, (b) => b.round(2));
	op(23.4, (b) => {
		b.verdict();
		b.write({
			author: "council-socratic",
			kind: "verdict",
			text: "Council verdict (3-0): fail closed on displayId === 0 or missing with DISPLAY_0_GUARDED.",
			confidence: .97,
			status: "verified",
			epoch: b.epoch,
			seats: [
				"large-codex",
				"large-opus",
				"large-gemini"
			],
			rounds: 2
		});
		b.setLane("council-socratic", "verified", { epoch: b.epoch });
	});
	evidence(23.6, "large-opus", "bridge", "bridge-v2", "Fail-closed guard verified: Display 0 refused (DISPLAY_0_GUARDED)", .96, {
		detail: "Socratic Council 3-0 · Rejects displayId === 0 & unknown slots",
		verified: true,
		corrects: "bridge-v1",
		say: "Correction on the bridge: Socratic Council caught a cold-boot edge case — Display 0 is now strictly refused fail-closed.",
		v1correct: "bridge:bridge-v1:large-codex"
	});
	evidence(24.2, "large-codex", "bridge", "bridge-v2", "Fail-closed guard verified: Display 0 refused (DISPLAY_0_GUARDED)", .94, {
		detail: "Socratic Council 3-0 · Rejects displayId === 0 & unknown slots",
		verified: true
	});
	evidence(24.6, "large-gemini", "bridge", "bridge-v2", "Fail-closed guard verified: Display 0 refused (DISPLAY_0_GUARDED)", .95, {
		detail: "Socratic Council 3-0 · Rejects displayId === 0 & unknown slots",
		verified: true
	});
	ev(24.8, { type: "read" });
	ev(24.9, {
		type: "speak",
		ids: ["bridge"]
	});
	ev(26.1, {
		type: "heard",
		ids: ["bridge"]
	});
	ev(26.4, {
		type: "decision",
		id: "pad-fix",
		text: "Run mobile padding fix on Display 2?",
		actions: ["Run in Background", "Later"],
		lane: "agent-uia2",
		role: "agent"
	});
	op(26.4, (b) => {
		b.closeCouncil();
		b.setLane("agent-uia2", "thinking", { epoch: b.epoch });
		b.write({
			author: "agent-uia2",
			text: "Ready on Display 2 (Display 0 protected): apply mobile padding fix for PR #89.",
			confidence: .88,
			epoch: b.epoch
		});
	});
	ev(26.6, { type: "read" });
	ev(26.8, {
		type: "speak",
		ids: ["pad-fix"]
	});
	ev(28.8, {
		type: "heard",
		ids: ["pad-fix"]
	});
	op(29.4, (b) => {
		b.write({
			author: "agent-uia2",
			kind: "progress",
			progress: .38,
			text: "Display 2 · UIAutomator2 inspecting 390×844 safe-area padding",
			confidence: .9,
			epoch: b.epoch
		});
	});
	op(31.6, (b) => {
		b.write({
			author: "agent-uia2",
			kind: "progress",
			progress: .78,
			text: "Display 2 · Padding patch applied, running screenshot diff",
			confidence: .94,
			epoch: b.epoch
		});
	});
	ev(34.2, {
		type: "resolve",
		id: "pad-fix",
		choice: "Run in Background"
	});
	ev(34.4, {
		type: "slot",
		id: "receipt",
		question: "Display 2 background action receipt",
		label: "Display 2 Receipt",
		tag: "Verified Receipt"
	});
	evidence(34.6, "agent-uia2", "receipt", "d2-done", "Display 2 padding fix verified · Display 0 untouched", .97, {
		detail: "UIAutomator2 receipt #uia2-89 · 0px overflow on 390×844",
		verified: true
	});
	evidence(35.2, "large-opus", "receipt", "d2-done", "Display 2 padding fix verified · Display 0 untouched", .98, {
		detail: "UIAutomator2 receipt #uia2-89 · 0px overflow on 390×844",
		verified: true
	});
	op(34.8, (b) => {
		b.write({
			author: "agent-uia2",
			kind: "progress",
			progress: 1,
			text: "Display 2 verified receipt · mobile padding clean, Display 0 untouched.",
			confidence: .98,
			status: "verified",
			epoch: b.epoch
		});
		b.setLane("agent-uia2", "verified", { epoch: b.epoch });
	});
	ev(35.4, { type: "read" });
	ev(35.6, {
		type: "speak",
		ids: ["receipt"]
	});
	ev(38, {
		type: "heard",
		ids: ["receipt"]
	});
	op(38.4, (b) => {
		for (const id of [
			"fast-npu",
			"fast-jev",
			"small-haiku",
			"small-flash",
			"council-socratic"
		]) b.setLane(id, "retired", { epoch: b.epoch });
	});
	ev(38.8, {
		type: "end",
		keep: true
	});
	const base = createScenario({
		id: "taku-morning-brief",
		title: "Taku × Orbitals · Multi-Model Voice Call",
		blurb: "7 BYO models + Socratic Council + UIAutomator2 orbiting the Taku voice orb with Context Board v2.",
		duration: 40,
		theme: TAKU_ORBITALS_THEME,
		limit: 12,
		lanes: [...TAKU_ORBITALS_LANES],
		call: [
			[0, "idle"],
			[
				.8,
				"listening",
				{
					heard: "Check my flight, triage PR #89, and check if the bridge is safe.",
					heardAt: .9,
					cps: 20
				}
			],
			[4.1, "dispatching"],
			[5.5, "thinking"],
			[
				15,
				"answered",
				{
					said: "UA 1842 is on time at Gate B14, and PR 89 is green across 14 checks.",
					saidAt: 15
				}
			],
			[
				18.4,
				"conflict",
				{
					said: "Hold on — Opus spotted a Display-0 cold-boot race. Convening Socratic Council.",
					saidAt: 18.6
				}
			],
			[
				20.2,
				"council",
				{
					said: "Socratic Council debating fail-closed Display-0 guard across 3 frontier seats.",
					saidAt: 20.4
				}
			],
			[
				24.9,
				"corrected",
				{
					said: "Correction: Display 0 is now strictly refused fail-closed with DISPLAY_0_GUARDED.",
					saidAt: 24.9
				}
			],
			[
				26.8,
				"answered",
				{
					said: "Want me to run the mobile padding fix on Display 2 in the background?",
					saidAt: 26.8
				}
			],
			[
				29.4,
				"working",
				{
					said: "Running UIAutomator2 on Display 2 while Display 0 stays completely clear.",
					saidAt: 29.4
				}
			],
			[
				35.6,
				"verified",
				{
					said: "Done — Display 2 receipt verified, mobile padding clean, Display 0 untouched.",
					saidAt: 35.6
				}
			],
			[
				38.8,
				"idle",
				{
					said: "Kept verified brief to your Taku Feed.",
					saidAt: 38.8
				}
			]
		],
		ops,
		captions: [
			[0, "Taku voice orb ready"],
			[.8, "Listening · multi-part brief"],
			[4.2, "7 BYO models peel off into concentric role rings"],
			[10.2, "Context Board v2: agreement adds dots, not clutter"],
			[18.4, "Disagreement detected · Socratic Council convenes"],
			[23.6, "CHANGED card: old draft struck, fail-closed guard verified"],
			[26.4, "NEEDS YOU pins on top · UIAutomator2 launches on Display 2"],
			[34.6, "Verified Display 2 receipt · Display 0 untouched"],
			[38.8, "Session kept to Taku Feed"]
		],
		moments: { ...TAKU_ORBITALS_MOMENTS }
	});
	const timeline = contextTimeline(events, {
		cap: 5,
		fadeAfter: 20
	});
	return {
		...base,
		events,
		timeline,
		viewAt(t) {
			return {
				...base.viewAt(t),
				context: timeline
			};
		}
	};
}
var takuOrbitalsScenario = buildTakuOrbitalsScenario();
var TakuOrbitalsBus = class {
	snap = {
		orbFamily: "thinking-orbs",
		time: TAKU_ORBITALS_MOMENTS.conclusions,
		playing: true
	};
	listeners = /* @__PURE__ */ new Set();
	get() {
		return this.snap;
	}
	subscribe(fn) {
		this.listeners.add(fn);
		return () => this.listeners.delete(fn);
	}
	emit() {
		for (const fn of this.listeners) fn(this.snap);
	}
	setOrbFamily(orbFamily) {
		if (this.snap.orbFamily === orbFamily) return;
		this.snap = {
			...this.snap,
			orbFamily
		};
		this.emit();
	}
	seek(sec) {
		if (sec === null) this.snap = {
			...this.snap,
			playing: true
		};
		else {
			const clamped = Math.max(0, Math.min(takuOrbitalsScenario.duration, sec));
			this.snap = {
				...this.snap,
				time: clamped,
				playing: false
			};
		}
		this.emit();
	}
	setPlaying(playing) {
		if (this.snap.playing === playing) return;
		this.snap = {
			...this.snap,
			playing
		};
		this.emit();
	}
	setTimeSilent(sec) {
		this.snap = {
			...this.snap,
			time: sec
		};
	}
};
var takuOrbitalsBus = new TakuOrbitalsBus();
// src/desk/takuMirror.ts
var MIRROR_SLOTS = [
	{
		key: "display-2",
		displayId: 2,
		title: "Display 2 · X DM Draft",
		appName: "X (Draft Composer)",
		packageName: "com.twitter.android",
		taskSummary: "Drafting reply to @alex: 'Pushed PR #89 Display-0 guard — ready for review.'",
		statusLine: "Hold before send · awaiting owner tap",
		accent: "#1b1b1b"
	},
	{
		key: "display-3",
		displayId: 3,
		title: "Display 3 · PR #89 CI",
		appName: "GitHub Actions Monitor",
		packageName: "com.github.android",
		taskSummary: "kvnloo/taku-os #89 · 14/14 checks passed · build-plugin clean",
		statusLine: "Head 72087e2 · green",
		accent: "#2a9d5c"
	},
	{
		key: "display-4",
		displayId: 4,
		title: "Display 4 · Flight + Calendar",
		appName: "United · Calendar Split",
		packageName: "com.united.mobile.android",
		taskSummary: "UA 1842 SFO → NRT · Gate B14 · Boarding 10:15 · 2pm Design Sync shifted",
		statusLine: "On time · TSA 9 min",
		accent: "#005fb9"
	},
	{
		key: "display-5",
		displayId: 5,
		title: "Display 5 · UIAutomator2 Action",
		appName: "UIAutomator2 Inspector",
		packageName: "dev.taku.uiautomator2",
		taskSummary: "Verifying 390×844 mobile feed safe-area inset & 0px horizontal overflow",
		statusLine: "Receipt #uia2-89 verified",
		accent: "#ff713e"
	},
	{
		key: "display-6",
		displayId: 6,
		title: "Display 6 · Elements Build",
		appName: "Elements Remote Runner",
		packageName: "dev.kvnloo.elements",
		taskSummary: "Running vite build + vitest on feat/taku-ripple-orbitals via Tailscale",
		statusLine: "102/102 green · 0 errors",
		accent: "#7c3aed"
	},
	{
		key: "display-7",
		displayId: 7,
		title: "Display 7 · Warp TV Ad-Mute",
		appName: "z0live TV + Warp",
		packageName: "dev.kvnloo.z0live.tv",
		taskSummary: "85\" Tizen TV board synced · commercial break auto-muted via Denon AVR",
		statusLine: "Tailnet sync · 60 fps",
		accent: "#0f766e"
	}
];
var MIRROR_SLOT_BY_KEY = Object.fromEntries(MIRROR_SLOTS.map((s) => [s.key, s]));
/** Normalize a `?mirrorBase=` URL; returns null if missing or non-http(s). */
function resolveMirrorBase(search) {
	const qs = search ?? (typeof location !== "undefined" ? location.search : "");
	const raw = new URLSearchParams(qs).get("mirrorBase");
	if (!raw) return null;
	try {
		const u = new URL(raw);
		if (u.protocol !== "http:" && u.protocol !== "https:") return null;
		return u.origin + u.pathname.replace(/\/+$/, "");
	} catch {
		return null;
	}
}
function mirrorStatusUrl(base, key) {
	return `${base.replace(/\/+$/, "")}/v1/mirror/${encodeURIComponent(key)}/status`;
}
function mirrorStreamUrl(base, key) {
	return `${base.replace(/\/+$/, "")}/v1/mirror/${encodeURIComponent(key)}/stream`;
}
/**
* Strict Display-0 guard: refuses any slot reporting `displayId === 0` with `DISPLAY_0_GUARDED`,
* and refuses missing/invalid display IDs fail-closed with `DISPLAY_UNKNOWN`.
*/
function validateMirrorStatus(raw) {
	if (!raw || typeof raw !== "object") return {
		ok: false,
		code: "INVALID_RESPONSE",
		message: "Mirror status payload is not an object."
	};
	const obj = raw;
	if (obj.ok === false && obj.error && typeof obj.error === "object") {
		const err = obj.error;
		const code = typeof err.code === "string" ? err.code : "MIRROR_UNAVAILABLE";
		if (code === "DISPLAY_0_REFUSED" || code === "DISPLAY_0_GUARDED") return {
			ok: false,
			code: "DISPLAY_0_GUARDED",
			message: "Display 0 is reserved for the owner; bridge refused streaming."
		};
		return {
			ok: false,
			code: code === "UNAUTHORIZED" ? "UNAUTHORIZED" : "MIRROR_UNAVAILABLE",
			message: typeof err.message === "string" ? err.message : "Mirror bridge unavailable."
		};
	}
	const payload = obj.result && typeof obj.result === "object" ? obj.result : obj;
	const id = payload.displayId;
	if (id === 0) return {
		ok: false,
		code: "DISPLAY_0_GUARDED",
		message: "Refused slot reporting displayId === 0. Display 0 stays protected for the user."
	};
	if (typeof id !== "number" || !Number.isInteger(id) || id < 1) return {
		ok: false,
		code: "DISPLAY_UNKNOWN",
		message: "Mirror status did not declare a valid background displayId (> 0)."
	};
	return {
		ok: true,
		displayId: id,
		width: typeof payload.width === "number" ? payload.width : void 0,
		height: typeof payload.height === "number" ? payload.height : void 0,
		fps: typeof payload.fps === "number" ? payload.fps : void 0
	};
}
/**
* Poll `GET /v1/mirror/<key>/status` and validate Display-0 isolation before exposing `/stream`.
*/
async function fetchMirrorSlot(base, key, fetcher = fetch) {
	if (!base) return {
		mode: "offline",
		slotKey: key,
		displayId: MIRROR_SLOT_BY_KEY[key]?.displayId ?? null,
		streamUrl: null,
		statusUrl: null,
		errorCode: "MIRROR_UNAVAILABLE",
		message: "Stand-in · Offline Preview (connect ?mirrorBase=http://127.0.0.1:8797 for live MJPEG)"
	};
	const statusUrl = mirrorStatusUrl(base, key);
	const streamUrl = mirrorStreamUrl(base, key);
	try {
		const res = await fetcher(statusUrl, { headers: { accept: "application/json" } });
		if (res.status === 401 || res.status === 403) return {
			mode: "refused",
			slotKey: key,
			displayId: null,
			streamUrl: null,
			statusUrl,
			errorCode: "UNAUTHORIZED",
			message: "Bridge requires TAKU_MIRROR_TOKEN bearer authentication."
		};
		const check = validateMirrorStatus(await res.json());
		if (!check.ok) return {
			mode: check.code === "DISPLAY_0_GUARDED" ? "refused" : "offline",
			slotKey: key,
			displayId: check.code === "DISPLAY_0_GUARDED" ? 0 : null,
			streamUrl: null,
			statusUrl,
			errorCode: check.code,
			message: check.message
		};
		return {
			mode: "live",
			slotKey: key,
			displayId: check.displayId,
			streamUrl,
			statusUrl,
			errorCode: null,
			message: `Live MJPEG · Display ${check.displayId} (Display 0 protected)`
		};
	} catch (e) {
		return {
			mode: "offline",
			slotKey: key,
			displayId: MIRROR_SLOT_BY_KEY[key]?.displayId ?? null,
			streamUrl: null,
			statusUrl,
			errorCode: "MIRROR_UNAVAILABLE",
			message: `Bridge unreachable (${e instanceof Error ? e.message : "offline"}) · Stand-in preview active`
		};
	}
}
// src/desk/takuViews.tsx
var TakuInkBus = class {
	progress = .68;
	listeners = /* @__PURE__ */ new Set();
	get() {
		return this.progress;
	}
	set(p01) {
		const next = Math.max(0, Math.min(1, Number.isFinite(p01) ? p01 : 0));
		this.progress = next;
		for (const fn of this.listeners) fn(next);
	}
	subscribe(fn) {
		this.listeners.add(fn);
		return () => this.listeners.delete(fn);
	}
};
var takuInkBus = new TakuInkBus();
var TakuDeskCtx = (0, import_react.createContext)({
	expandCanvas: () => {},
	summonOrbitals: () => {},
	gotoWorkspace: () => {},
	openWidget: () => {}
});
function TakuProvider({ expandCanvas, summonOrbitals, gotoWorkspace, openWidget, children }) {
	const value = (0, import_react.useMemo)(() => ({
		expandCanvas,
		summonOrbitals,
		gotoWorkspace,
		openWidget
	}), [
		expandCanvas,
		summonOrbitals,
		gotoWorkspace,
		openWidget
	]);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(TakuDeskCtx.Provider, {
		value,
		children
	});
}
function TakuFeedView() {
	const { expandCanvas, summonOrbitals, gotoWorkspace } = (0, import_react.useContext)(TakuDeskCtx);
	const [checkedIn, setCheckedIn] = (0, import_react.useState)(false);
	const [prState, setPrState] = (0, import_react.useState)("ready");
	const [sparkleNote, setSparkleNote] = (0, import_react.useState)("“Check my flight, triage PR #89, and check if the bridge is safe.”");
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "tk-pane tk-feed-pane",
		"data-chrome": true,
		"data-scroll": true,
		"data-testid": "taku-feed",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "tk-feed-stack",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "tk-feed-header",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "tk-kicker",
						children: "taku.feed-card/1 · Pearl Glass"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", { children: "Morning Brief" })] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "tk-pill is-ok",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { className: "tk-dot" }), "Display 0 Clear"]
					})]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", {
					className: "tk-card",
					"data-card-schema": "taku.feed-card/1",
					"data-testid": "feed-card-flight",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "tk-between",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "tk-mvo-row",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "tk-pill is-blue",
										children: "MATTER · Flight"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "tk-pill",
										children: "VIEW · Boarding"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "tk-pill is-mention",
										children: "OP · Gate B14"
									})
								]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "tk-pill is-ok",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { className: "tk-dot" }), "On Time"]
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "tk-flight-route",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "tk-flight-code",
									children: "SFO"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "tk-mono",
									style: {
										fontSize: 11,
										color: "var(--dk-ink-3)"
									},
									children: "10:45 PDT"
								})] }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "tk-flight-line",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "UA 1842 · Gate B14" }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "tk-flight-bar" }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Boarding 10:15 · TSA 9m" })
									]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									style: { textAlign: "right" },
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "tk-flight-code",
										children: "NRT"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "tk-mono",
										style: {
											fontSize: 11,
											color: "var(--dk-ink-3)"
										},
										children: "+1 14:20 JST"
									})]
								})
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "tk-between",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "tk-card-sub",
								children: "3 Orbitals backers · LFM3-1.7B + Haiku + Gemini 3 Pro verified"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "tk-row",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									className: "tk-btn is-blue",
									onClick: () => setCheckedIn((v) => !v),
									children: checkedIn ? "Pass Ready ✓" : "Boarding Pass"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									className: "tk-btn",
									onClick: () => gotoWorkspace("ws-monitors"),
									children: "Display 4 ↗"
								})]
							})]
						})
					]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", {
					className: "tk-card",
					"data-card-schema": "taku.feed-card/1",
					"data-testid": "feed-card-pr89",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "tk-between",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "tk-mvo-row",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "tk-pill is-brand",
										children: "MATTER · PR #89"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "tk-pill",
										children: "VIEW · Diff & CI"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "tk-pill is-mention",
										children: "OP · Review Gate"
									})
								]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "tk-pill is-ok",
								children: "14/14 Green"
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
							className: "tk-card-title",
							children: "Display-0 fail-closed guard + mobile feed padding"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
							className: "tk-card-sub",
							children: [
								"Socratic Council verified cold-boot ",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "tk-mono",
									children: "DISPLAY_0_GUARDED"
								}),
								" refusal. UIAutomator2 queued the mobile safe-area tweak on virtual Display 2."
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "tk-between",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "tk-row",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									className: `tk-btn ${prState === "approved" ? "is-coral" : "is-primary"}`,
									onClick: () => setPrState((s) => s === "approved" ? "ready" : "approved"),
									children: prState === "approved" ? "Approved ✓" : "Approve PR #89"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									className: "tk-btn",
									onClick: () => gotoWorkspace("ws-ink"),
									children: "Annotate w/ S-Pen"
								})]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "tk-mono",
								style: {
									fontSize: 11,
									color: "var(--dk-ink-3)"
								},
								children: "kvnloo/taku-os"
							})]
						})
					]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", {
					className: "tk-card",
					"data-card-schema": "taku.feed-card/1",
					"data-testid": "feed-card-biometrics",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "tk-between",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "tk-mvo-row",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "tk-pill is-ok",
										children: "MATTER · Recovery"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "tk-pill",
										children: "VIEW · Readiness"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "tk-pill",
										children: "OP · Pace Day"
									})
								]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "tk-mono",
								style: {
									fontSize: 11,
									color: "var(--dk-ink-3)"
								},
								children: "Oura 4 · WHOOP 5.0 MG"
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "tk-bio-grid",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "tk-bio-stat",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "88" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Oura Readiness" })]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "tk-bio-stat",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
										style: { color: "#1c7d42" },
										children: "84%"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "WHOOP Recovery" })]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "tk-bio-stat",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "71 ms" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "HRV · 1h 54m deep" })]
								})
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "tk-card-sub",
							children: "Pre-flight recovery is green. System-One auto-shifted your 2:00 PM sync so boarding stays unhurried."
						})
					]
				})
			]
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "tk-sparkle-bar",
			"data-testid": "taku-sparkle-bar",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "tk-sparkle-glyph",
					"aria-hidden": true,
					children: "✦"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "tk-sparkle-text",
					title: sparkleNote,
					children: sparkleNote
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "tk-sparkle-actions",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						className: "tk-sparkle-btn",
						onClick: () => {
							setSparkleNote("Expanded spatial overview · 5 Taku workspaces");
							expandCanvas();
						},
						children: "Expand Canvas"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						className: "tk-sparkle-btn is-accent",
						onClick: () => {
							setSparkleNote("Orbitals summoned · Socratic Council & Context Board v2");
							takuOrbitalsBus.seek(TAKU_ORBITALS_MOMENTS.council);
							summonOrbitals();
						},
						children: "Summon Orbitals"
					})]
				})
			]
		})]
	});
}
function MirrorOfflineFrame({ slot }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "tk-android-frame",
		"data-testid": `mirror-standin-${slot.key}`,
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "tk-android-status",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: ["08:42 · Virtual Display ", slot.displayId] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Android 15 · 1080×2400" })]
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "tk-android-body",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "tk-android-appbar",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: slot.appName }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "tk-mono",
						style: {
							fontSize: 10.5,
							color: "#64748b"
						},
						children: slot.packageName
					})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "tk-pill is-blue",
						children: "Virtual Screen"
					})]
				}),
				slot.key === "display-2" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "tk-android-bubble",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: "@alex:" }), " Did the fail-closed Display-0 check make it into PR #89?"]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "tk-android-bubble is-accent",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: "Draft (held for owner tap):" }),
						" ",
						slot.taskSummary
					]
				})] }),
				slot.key === "display-3" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "tk-android-bubble is-ok",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: "CI Matrix · 14 / 14 Passing" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "tk-mono",
						style: {
							fontSize: 11,
							marginTop: 4
						},
						children: "✓ typecheck  ✓ vitest (48)  ✓ display-0-guard  ✓ build:plugin"
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "tk-android-bubble",
					children: slot.taskSummary
				})] }),
				slot.key === "display-4" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "tk-android-bubble",
					style: {
						borderColor: "rgba(0,95,185,0.28)",
						background: "rgba(0,95,185,0.06)"
					},
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: "United UA 1842 · Gate B14" }), " · Boarding 10:15 · On Time"]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "tk-android-bubble",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: "Calendar Shift:" }), " 2:00 PM Design Sync moved to Thu 10:00 AM"]
				})] }),
				slot.key === "display-5" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "tk-android-bubble is-accent",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: "UIAutomator2 Loop · Virtual Display 5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "tk-mono",
						style: {
							fontSize: 11,
							marginTop: 4
						},
						children: "inspect(390×844) → patch(safe-area-inset) → diff(0px overflow)"
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "tk-android-bubble is-ok",
					children: slot.taskSummary
				})] }),
				slot.key === "display-6" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "tk-android-bubble is-ok",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: "Elements BYO Build · Virtual Display 6" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "tk-mono",
						style: {
							fontSize: 11,
							marginTop: 4
						},
						children: "tsc -b ✓ · vitest 102/102 ✓ · vite build ✓"
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "tk-android-bubble",
					children: slot.taskSummary
				})] }),
				slot.key === "display-7" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "tk-android-bubble",
					style: {
						borderColor: "rgba(15,118,110,0.3)",
						background: "rgba(15,118,110,0.06)"
					},
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: "85\" Samsung Tizen TV · Radial Atlas" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "tk-mono",
						style: {
							fontSize: 11,
							marginTop: 4
						},
						children: "Warp classifier: ad-break → Denon AVR muted · board pinned"
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "tk-android-bubble",
					children: slot.taskSummary
				})] }),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "tk-android-foot",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: slot.statusLine }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
						"/v1/mirror/",
						slot.key,
						"/stream"
					] })]
				})
			]
		})]
	});
}
function TakuMirrorView({ slotKey }) {
	const slot = (slotKey ? MIRROR_SLOT_BY_KEY[slotKey] : null) ?? MIRROR_SLOTS[0];
	const mirrorBase = (0, import_react.useMemo)(() => resolveMirrorBase(), []);
	const [conn, setConn] = (0, import_react.useState)(() => ({
		mode: "offline",
		slotKey: slot.key,
		displayId: slot.displayId,
		streamUrl: null,
		statusUrl: null,
		errorCode: "MIRROR_UNAVAILABLE",
		message: "Stand-in · Offline Preview"
	}));
	(0, import_react.useEffect)(() => {
		let alive = true;
		fetchMirrorSlot(mirrorBase, slot.key).then((next) => {
			if (alive) setConn(next);
		});
		if (!mirrorBase) return () => {
			alive = false;
		};
		const id = window.setInterval(() => {
			fetchMirrorSlot(mirrorBase, slot.key).then((next) => {
				if (alive) setConn(next);
			});
		}, 5e3);
		return () => {
			alive = false;
			window.clearInterval(id);
		};
	}, [mirrorBase, slot.key]);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "tk-pane tk-mirror-pane",
		"data-chrome": true,
		"data-scroll": true,
		"data-testid": `taku-mirror-${slot.key}`,
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "tk-between",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "tk-row",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
					className: "tk-pill is-ok",
					"data-testid": "display-0-protected-badge",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { className: "tk-dot" }), "Display 0: Protected"]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
					className: "tk-pill is-dark",
					children: ["Display ", conn.displayId ?? slot.displayId]
				})]
			}), conn.mode === "live" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "tk-pill is-ok",
				children: "Live MJPEG"
			}) : conn.mode === "refused" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "tk-pill is-err",
				children: conn.errorCode
			}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "tk-pill is-warn",
				children: "Stand-in · Offline Preview"
			})]
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "tk-mirror-stage",
			children: conn.mode === "live" && conn.streamUrl ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
				className: "tk-mirror-mjpeg",
				src: conn.streamUrl,
				alt: `${slot.title} live MJPEG`
			}) : conn.mode === "refused" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "tk-mirror-refused",
				role: "alert",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "tk-pill is-err",
						children: conn.errorCode
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "Stream Refused Fail-Closed" }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: conn.message })
				]
			}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(MirrorOfflineFrame, { slot })
		})]
	});
}
var BYO_PROVIDERS = [
	{
		name: "Claude Code",
		detail: "Opus 4.6 + Haiku 4.5 · Anthropic",
		badge: "SUB",
		tone: "is-brand",
		dot: "is-brand"
	},
	{
		name: "Codex",
		detail: "GPT-5.2 Codex · OpenAI",
		badge: "SUB",
		tone: "is-ok",
		dot: ""
	},
	{
		name: "Gemini",
		detail: "Gemini 3 Pro + 3 Flash · Google",
		badge: "SUB / FREE",
		tone: "is-blue",
		dot: "is-blue"
	},
	{
		name: "Hermes ACP",
		detail: "Persistent worker harness & tools",
		badge: "LOCAL",
		tone: "is-warn",
		dot: "is-warn"
	},
	{
		name: "S25 NPU LFM3-1.7B",
		detail: "On-device Liquid NPU · 0 ms hop",
		badge: "NPU",
		tone: "is-ok",
		dot: ""
	},
	{
		name: "groot JEPA",
		detail: "Latent world-model pre-classifier",
		badge: "LOCAL",
		tone: "is-concept",
		dot: "is-violet"
	}
];
function TakuElementsBrainView() {
	const { gotoWorkspace } = (0, import_react.useContext)(TakuDeskCtx);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "tk-pane",
		"data-chrome": true,
		"data-scroll": true,
		"data-testid": "taku-elements",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "tk-between",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "tk-kicker",
					children: "Elements (t3code) · BYO Subscription Runtime"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
					style: {
						margin: "2px 0 0",
						font: "600 20px/1.15 var(--dk-font-display)"
					},
					children: "Personal Model Mesh & System-One"
				})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
					className: "tk-pill is-ok",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { className: "tk-dot" }), "6 Providers Live"]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
				className: "tk-jev-hero",
				"data-testid": "jev-card",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "tk-between",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "tk-pill is-brand",
							children: "TypeSafe Jev · System-One Router"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "tk-mono",
							style: {
								fontSize: 11,
								color: "#4b5260"
							},
							children: "Magpie /v1/systemone"
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "tk-jev-metrics",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "tk-jev-metric",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "267.6 ms" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "p50 Latency" })]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "tk-jev-metric",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
									style: { color: "#1c7d42" },
									children: "95.1%"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Intent Acc" })]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "tk-jev-metric",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
									style: { color: "#005fb9" },
									children: "0 cloud"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Fast-Path Hops" })]
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "tk-card-sub",
						style: { fontSize: 12.5 },
						children: "Routes voice utterances deterministically between on-device NPU drafts, BYO frontier subscriptions, and isolated Display 2–5 actions with zero API-key lock-in."
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
				style: {
					display: "flex",
					flexDirection: "column",
					gap: 8
				},
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "tk-between",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "tk-kicker",
						children: "BYO Subscription & Local NPU Providers"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "tk-mono",
						style: {
							fontSize: 11,
							color: "var(--dk-ink-3)"
						},
						children: "Zero markup · your own seats"
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "tk-provider-grid",
					children: BYO_PROVIDERS.map((p) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "tk-provider-card",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "tk-between",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "tk-row",
								style: { gap: 6 },
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { className: `tk-dot ${p.dot}` }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: p.name })]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: `tk-pill ${p.tone}`,
								children: p.badge
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: p.detail })]
					}, p.name))
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
				className: "tk-card",
				style: { padding: "12px 14px" },
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "tk-between",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "tk-kicker",
						children: "Fast-Loop Voice → Action Pipeline"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						className: "tk-pill-btn",
						onClick: () => gotoWorkspace("ws-monitors"),
						children: "Inspect Displays 2–5 ↗"
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "tk-pipeline",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "tk-pipe-step",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: "1. Call STT" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Streaming voice" })]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "tk-pipe-step",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: "2. TypeSafe Jev" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "267.6ms route" })]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "tk-pipe-step",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: "3. Orbitals" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Parallel verify" })]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "tk-pipe-step",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: "4. UIAutomator2" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Display 2..5" })]
						})
					]
				})]
			})
		]
	});
}
var AODL_LIVE_SPECS = ELEMENT_FAMILIES$1.flatMap((fam) => fam.ids.map((id) => {
	return {
		id,
		state: id === "council" || id === "parallel" || id === "blackboard" || id === "craid" || id === "solo" || id === "pipeline" ? "running" : id === "supervisor" || id === "star" || id === "hierarchy" ? "claimed" : id === "swarm" || id === "hybrid" ? "paused" : "running",
		provider: id === "solo" ? "local" : id === "council" || id === "craid" || id === "blackboard" ? "multi" : id === "parallel" || id === "star" ? "anthropic" : id === "pipeline" || id === "hierarchy" ? "openai" : "google",
		effort: id === "council" || id === "craid" ? "max" : id === "solo" ? "min" : "high"
	};
}));
function TakuAodlPeriodicView() {
	const [selected, setSelected] = (0, import_react.useState)("council");
	const stageRef = (0, import_react.useRef)(null);
	const tableRef = (0, import_react.useRef)(null);
	const selectedSpec = (0, import_react.useMemo)(() => AODL_LIVE_SPECS.find((s) => s.id === selected) ?? AODL_LIVE_SPECS[0], [selected]);
	const meta = (0, import_react.useMemo)(() => elementMeta(selected), [selected]);
	(0, import_react.useEffect)(() => {
		const el = stageRef.current;
		if (!el) return;
		el.innerHTML = "";
		const mounted = mountElement(el, {
			spec: selectedSpec,
			theme: TAKU_ORBITALS_THEME,
			size: 224,
			labels: true,
			showOrbits: true,
			showStatusBadge: true,
			fps: 24
		});
		return () => mounted.destroy();
	}, [selectedSpec]);
	const tableHtml = (0, import_react.useMemo)(() => renderElementsTable(AODL_LIVE_SPECS, 3.2, {
		theme: TAKU_ORBITALS_THEME,
		selected,
		interactive: true,
		showOrbits: false
	}), [selected]);
	(0, import_react.useEffect)(() => {
		const el = tableRef.current;
		if (!el) return;
		const onClick = (e) => {
			const id = (e.target?.closest("[data-element]"))?.dataset.element;
			if (id) setSelected(id);
		};
		el.addEventListener("click", onClick);
		return () => el.removeEventListener("click", onClick);
	}, []);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "tk-pane",
		"data-chrome": true,
		"data-scroll": true,
		"data-testid": "taku-aodl",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "tk-between",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "tk-kicker",
					children: "@kvnloo/orbitals/elements · AODL Periodic Table"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
					style: {
						margin: "2px 0 0",
						font: "600 20px/1.15 var(--dk-font-display)"
					},
					children: "15 AODL Topologies + C(RAID) Hybrid"
				})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "tk-pill is-brand",
					children: "Live SVG Choreography"
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "tk-aodl-inspector",
				"data-testid": "aodl-inspector",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					ref: stageRef,
					className: "tk-aodl-stage-host"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					style: {
						display: "flex",
						flexDirection: "column",
						gap: 6,
						minWidth: 0
					},
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "tk-row",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "tk-pill is-dark",
									children: [
										meta.number,
										" · ",
										meta.symbol
									]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "tk-pill is-brand",
									children: meta.tier
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "tk-pill is-ok",
									children: selectedSpec.state
								})
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
							className: "tk-card-title",
							children: meta.label
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "tk-card-sub",
							children: meta.description
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "tk-row",
							children: [meta.hotl.kinds.map((k) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "tk-pill",
								children: k
							}, k)), meta.hotl.fanIn && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "tk-pill is-blue",
								children: ["fan-in: ", meta.hotl.fanIn]
							})]
						})
					]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				ref: tableRef,
				className: "tk-aodl-table-host",
				"data-testid": "aodl-table",
				dangerouslySetInnerHTML: { __html: tableHtml }
			})
		]
	});
}
var SCRIPTED_INK_STROKES = [{
	color: "#ff713e",
	size: 6,
	pts: Array.from({ length: 30 }, (_, i) => {
		const a = i / 29 * Math.PI * 2 - .25;
		return [
			.36 + Math.cos(a) * .23,
			.615 + Math.sin(a) * .055,
			.45 + .32 * Math.sin(i * .35)
		];
	})
}, {
	color: "#005fb9",
	size: 5.5,
	pts: [
		[
			.64,
			.655,
			.42
		],
		[
			.7,
			.653,
			.64
		],
		[
			.76,
			.65,
			.72
		],
		[
			.82,
			.645,
			.66
		],
		[
			.86,
			.625,
			.5
		]
	]
}];
function buildScriptedStrokes(progress, w, h) {
	if (progress <= .01) return [];
	const totalPts = SCRIPTED_INK_STROKES.reduce((sum, s) => sum + s.pts.length, 0);
	let remaining = Math.max(2, Math.round(totalPts * progress));
	const out = [];
	for (let si = 0; si < SCRIPTED_INK_STROKES.length && remaining > 0; si++) {
		const s = SCRIPTED_INK_STROKES[si];
		const take = Math.min(s.pts.length, remaining);
		remaining -= take;
		if (take >= 2) out.push({
			id: `spen-script-${si + 1}`,
			color: s.color,
			size: s.size,
			points: s.pts.slice(0, take).map(([nx, ny, pr]) => [
				nx * w,
				ny * h,
				pr
			])
		});
	}
	return out;
}
function TakuInkView() {
	const surfaceRef = (0, import_react.useRef)(null);
	const seqRef = (0, import_react.useRef)(null);
	if (!seqRef.current) seqRef.current = new Sequencer("taku-spen-session", "s25-ultra-spen", 1, 0);
	const [inkProgress, setInkProgress] = (0, import_react.useState)(() => takuInkBus.get());
	const [userStrokes, setUserStrokes] = (0, import_react.useState)([]);
	const [activeStroke, setActiveStroke] = (0, import_react.useState)(null);
	const [color, setColor] = (0, import_react.useState)("#ff713e");
	const [events, setEvents] = (0, import_react.useState)(() => {
		const seq = seqRef.current;
		const initialStroke = {
			stroke_id: "spen-script-1",
			tool: "pen",
			points: SCRIPTED_INK_STROKES[0].pts.slice(0, 12).map(([x, y]) => ({
				x: Number(x.toFixed(3)),
				y: Number(y.toFixed(3))
			})),
			pressure: SCRIPTED_INK_STROKES[0].pts.slice(0, 12).map(([, , p]) => Number(p.toFixed(2))),
			pointer_type: "pen",
			color: "#ff713e",
			width: 7
		};
		return [
			seq.make("annotation_delta", "cap-pr89-card", { stroke: initialStroke }),
			seq.make("utterance", "cap-pr89-card", {
				utterance_id: "utt-1",
				card_id: "feed-card-pr89",
				candidate_id: null,
				t0: 0,
				text: "Tighten bottom safe-area inset here on Display 2.",
				words: [
					{
						w: "Tighten",
						start: 0,
						end: .35
					},
					{
						w: "bottom",
						start: .35,
						end: .7
					},
					{
						w: "padding",
						start: .7,
						end: 1.1
					}
				],
				focus: {
					label: "PR #89 mobile padding",
					ids: [89],
					confidence: .94,
					reason: "pen-lasso"
				},
				restatement: "Apply 390×844 safe-area padding fix on virtual Display 2.",
				confirmed: true,
				rule: false
			}),
			seq.make("decision_pick", "cap-pr89-card", {
				card_id: "feed-card-pr89",
				pick: "run-display-2",
				reason: "Keep Display 0 clear while UIAutomator2 validates padding"
			})
		];
	});
	(0, import_react.useEffect)(() => {
		return takuInkBus.subscribe((p) => {
			setInkProgress(p);
		});
	}, []);
	const emitEvent = (0, import_react.useCallback)((env) => {
		const parsed = parseEnvelope(env);
		if (parsed.ok) setEvents((prev) => [parsed.event, ...prev].slice(0, 14));
	}, []);
	const getSize = () => {
		const r = surfaceRef.current?.getBoundingClientRect();
		return {
			w: r?.width || 620,
			h: r?.height || 400
		};
	};
	const toLocal = (e) => {
		const r = e.currentTarget.getBoundingClientRect();
		return [
			e.clientX - r.left,
			e.clientY - r.top,
			e.pressure > 0 ? e.pressure : .5
		];
	};
	const onPointerDown = (e) => {
		e.stopPropagation();
		e.currentTarget.setPointerCapture(e.pointerId);
		const pt = toLocal(e);
		setActiveStroke({
			id: `spen-${Date.now()}`,
			color,
			size: 7,
			points: [pt]
		});
	};
	const onPointerMove = (e) => {
		if (!activeStroke) return;
		e.stopPropagation();
		const pt = toLocal(e);
		setActiveStroke((cur) => cur ? {
			...cur,
			points: [...cur.points, pt]
		} : null);
	};
	const onPointerUp = (e) => {
		if (!activeStroke) return;
		e.stopPropagation();
		const done = activeStroke;
		setActiveStroke(null);
		if (done.points.length >= 2) {
			setUserStrokes((prev) => [...prev, done]);
			const { w, h } = getSize();
			const stroke = {
				stroke_id: done.id,
				tool: "pen",
				points: done.points.map(([x, y]) => ({
					x: Number(Math.max(-.4, Math.min(1.4, x / w)).toFixed(3)),
					y: Number(Math.max(-.4, Math.min(1.4, y / h)).toFixed(3))
				})),
				pressure: done.points.map(([, , p]) => Number(p.toFixed(2))),
				pointer_type: e.pointerType === "pen" || e.pointerType === "touch" ? e.pointerType : "mouse",
				color: done.color,
				width: done.size
			};
			emitEvent(seqRef.current.make("annotation_delta", "cap-pr89-card", { stroke }));
		}
	};
	const emitGate = () => {
		emitEvent(seqRef.current.make("decision_pick", "cap-pr89-card", {
			card_id: "feed-card-pr89",
			pick: "approve-display-2",
			reason: "Owner approved background UIAutomator2 run"
		}));
	};
	const emitDeclare = () => {
		emitEvent(seqRef.current.make("utterance", "cap-pr89-card", {
			utterance_id: `utt-${Date.now()}`,
			card_id: "feed-card-pr89",
			candidate_id: null,
			t0: Date.now(),
			text: "Ship after Display 2 screenshot passes with zero overlap.",
			words: [{
				w: "Ship",
				start: 0,
				end: .3
			}],
			focus: {
				label: "PR #89",
				ids: [89],
				confidence: .96,
				reason: "voice-declare"
			},
			restatement: "Gate merge on Display 2 zero-overlap screenshot verification.",
			confirmed: true,
			rule: false
		}));
	};
	const allStrokes = [
		...(0, import_react.useMemo)(() => buildScriptedStrokes(inkProgress, 640, 410), [inkProgress]),
		...userStrokes,
		...activeStroke ? [activeStroke] : []
	];
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "tk-pane",
		"data-chrome": true,
		"data-scroll": true,
		"data-testid": "taku-ink",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "tk-between",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "tk-kicker",
				children: "perfect-freehand · ripple.review/v1 Protocol"
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
				style: {
					margin: "2px 0 0",
					font: "600 20px/1.15 var(--dk-font-display)"
				},
				children: "S-Pen Annotation & Voice Intent Receipt"
			})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "tk-row",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						className: `tk-pill-btn${color === "#ff713e" ? " is-on" : ""}`,
						onClick: () => setColor("#ff713e"),
						children: "Coral Ink"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						className: `tk-pill-btn${color === "#005fb9" ? " is-on" : ""}`,
						onClick: () => setColor("#005fb9"),
						children: "Blue Ink"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						className: "tk-pill-btn",
						onClick: emitGate,
						children: "+ Emit Gate"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						className: "tk-pill-btn",
						onClick: emitDeclare,
						children: "+ Emit Declare"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						className: "tk-pill-btn",
						onClick: () => {
							setUserStrokes([]);
							takuInkBus.set(0);
						},
						children: "Clear"
					})
				]
			})]
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "tk-ink-layout",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "tk-ink-stage-card",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					ref: surfaceRef,
					className: "tk-ink-surface",
					"data-testid": "ink-surface",
					onPointerDown,
					onPointerMove,
					onPointerUp,
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "tk-ink-card-underlay",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", {
							className: "tk-card",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "tk-between",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "tk-mvo-row",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "tk-pill is-brand",
												children: "MATTER · PR #89"
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "tk-pill",
												children: "VIEW · Mobile Feed"
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "tk-pill is-mention",
												children: "OP · S-Pen Review"
											})
										]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "tk-pill is-ok",
										children: "Display 2 Ready"
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
									className: "tk-card-title",
									children: "Mobile Safe-Area Padding & Display-0 Guard"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
									className: "tk-card-sub",
									children: [
										"Draw directly on this card with S-Pen, mouse, or touch. Every stroke compiles through",
										" ",
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "tk-mono",
											children: "perfect-freehand"
										}),
										" and emits a validated",
										" ",
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "tk-mono",
											children: "ripple.review/v1"
										}),
										" envelope."
									]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "tk-between",
									style: {
										paddingTop: 6,
										borderTop: "1px solid rgba(0,0,0,0.08)"
									},
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "tk-mono",
										style: { fontSize: 12 },
										children: "Target: 390×844 bottom inset · 0px clip"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "tk-pill is-blue",
										children: "Virtual Display 2"
									})]
								})
							]
						})
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("svg", {
						className: "tk-ink-svg",
						viewBox: "0 0 640 410",
						preserveAspectRatio: "none",
						"aria-label": "S-Pen strokes",
						children: allStrokes.map((s) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
							d: strokePath(s.points, s.size),
							fill: s.color,
							fillOpacity: .86
						}, s.id))
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "tk-between",
					style: {
						padding: "8px 14px",
						borderTop: "1px solid rgba(0,0,0,0.08)",
						background: "#ffffff"
					},
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "tk-mono",
						style: {
							fontSize: 11.5,
							color: "#5f6672"
						},
						children: [
							"Stroke progress: ",
							Math.round(inkProgress * 100),
							"% · ",
							allStrokes.length,
							" live stroke(s)"
						]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
						type: "range",
						className: "tk-scrub",
						"aria-label": "Scripted S-Pen stroke progress",
						min: 0,
						max: 1,
						step: .02,
						value: inkProgress,
						onChange: (e) => takuInkBus.set(Number(e.target.value))
					})]
				})]
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "tk-card",
				style: {
					minHeight: 0,
					overflow: "hidden"
				},
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "tk-between",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "tk-kicker",
						children: "Validated Event Receipts"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "tk-pill is-ok",
						children: [events.length, " ripple.review/v1"]
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "tk-event-log",
					"data-testid": "ink-event-log",
					children: events.map((ev) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "tk-event-row",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "tk-between",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "tk-row",
								style: { gap: 5 },
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "tk-pill is-dark",
										children: ["#", ev.sequence]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: `tk-pill ${ev.action === "gate" ? "is-brand" : ev.action === "declare" ? "is-blue" : "is-ok"}`,
										children: ev.action ?? "meta"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "tk-mono",
										style: { fontSize: 11 },
										children: ev.event_type
									})
								]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "tk-mono",
								style: {
									fontSize: 10.5,
									color: "#64748b"
								},
								children: ev.schema_version
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("code", { children: [
							"device=",
							ev.source_device,
							" · capture=",
							ev.capture_id,
							" ·",
							" ",
							ev.event_type === "annotation_delta" ? `points=${ev.payload.stroke?.points.length ?? 0} pen` : ev.event_type === "decision_pick" ? `pick=${String(ev.payload.pick)}` : `text="${String(ev.payload.text ?? "").slice(0, 64)}"`
						] })]
					}, `${ev.generation}:${ev.sequence}`))
				})]
			})]
		})]
	});
}
var TAILNET_DEVICES = [
	{
		id: "s25-ultra",
		icon: "📱",
		name: "Galaxy S25 Ultra",
		role: "Primary Handset · Taku OS",
		status: "Online · Display 0 + Virtual 2..5",
		detail: "Runs local LFM3-1.7B NPU, TypeSafe Jev router, and isolated virtual monitors for background UIAutomator2 actions.",
		badge: "Active Hub",
		tone: "is-ok",
		concept: false
	},
	{
		id: "tizen-tv",
		icon: "📺",
		name: "85\" Samsung Tizen TV",
		role: "z0live-tv + radial-atlas",
		status: "Synced · Living Room Canvas",
		detail: "Renders radial-atlas ambient spatial canvas & voice subtitles over encrypted WireGuard tailnet sync.",
		badge: "Wall Canvas",
		tone: "is-blue",
		concept: false
	},
	{
		id: "lenovo-tab",
		icon: "🖊",
		name: "Lenovo Tab TB350FU",
		role: "Ripple Desk + S-Pen Companion",
		status: "Synced · Loro CRDT",
		detail: "Dedicated tabletop tiling review surface for multi-window PR triage, AODL inspection, and freehand annotations.",
		badge: "Ink Surface",
		tone: "is-brand",
		concept: false
	},
	{
		id: "wearables",
		icon: "⌚",
		name: "Oura Ring 4 / WHOOP 5.0 MG",
		role: "Biometric Context Stream",
		status: "Synced · Readiness 88 / 84%",
		detail: "Feeds calm recovery & sleep telemetry directly into Taku Morning Feed pacing without cloud polling loops.",
		badge: "Biometrics",
		tone: "is-ok",
		concept: false
	},
	{
		id: "car-driving",
		icon: "🚗",
		name: "Car Driving Mode",
		role: "Eyes-Free Voice-Only Orbitals",
		status: "Audio-only brief · zero cards while moving",
		detail: "Hands-free spoken Orbitals summaries with barge-in interrupts and auto-deferral of visual NEEDS YOU decisions until parked.",
		badge: "Concept",
		tone: "is-concept",
		concept: true
	}
];
function TakuTailnetView() {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "tk-pane",
		"data-chrome": true,
		"data-scroll": true,
		"data-testid": "taku-tailnet",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "tk-between",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "tk-kicker",
					children: "Encrypted WireGuard Tailnet · Multi-Canvas Loro Sync"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
					style: {
						margin: "2px 0 0",
						font: "600 22px/1.15 var(--dk-font-display)"
					},
					children: "One Personal Surface Across Every Screen"
				})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "tk-row",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "tk-pill is-ok",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { className: "tk-dot" }), "4 Devices Live"]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "tk-pill is-concept",
						children: "1 Concept"
					})]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "tk-card",
				style: { padding: "12px 16px" },
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "tk-between",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "tk-mono",
						style: { fontSize: 12 },
						children: "Mesh Topology: S25 Ultra (Display 0 + Virtual 2..5) ⇄ Tizen 85\" TV ⇄ Lenovo Tab TB350FU ⇄ Biometrics"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "tk-pill is-mention",
						children: "Zero cloud relay · P2P CRDT"
					})]
				})
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "tk-mesh-grid",
				children: TAILNET_DEVICES.map((d) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", {
					className: `tk-device-card${d.concept ? " is-concept" : ""}`,
					"data-device": d.id,
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "tk-device-head",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "tk-row",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "tk-device-icon",
									"aria-hidden": true,
									children: d.icon
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
									className: "tk-card-title",
									style: { fontSize: 16 },
									children: d.name
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "tk-mono",
									style: {
										fontSize: 11,
										color: "var(--dk-ink-3)"
									},
									children: d.role
								})] })]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: `tk-pill ${d.tone}`,
								children: d.badge
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "tk-card-sub",
							children: d.detail
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "tk-between",
							style: {
								marginTop: "auto",
								paddingTop: 6,
								borderTop: "1px solid var(--dk-hairline)"
							},
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "tk-mono",
								style: {
									fontSize: 11,
									color: d.concept ? "#6d28d9" : "#1c7d42"
								},
								children: d.status
							})
						})
					]
				}, d.id))
			})
		]
	});
}
function TakuWindowBody({ view, slotKey, compact = false }) {
	switch (view) {
		case "feed": return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(TakuFeedView, {});
		case "orbitals": return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(TakuOrbitalsView, { compact });
		case "mirror": return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(TakuMirrorView, { slotKey });
		case "elements": return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(TakuElementsBrainView, {});
		case "aodl": return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(TakuAodlPeriodicView, {});
		case "ink": return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(TakuInkView, {});
		case "tailnet": return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(TakuTailnetView, {});
	}
}
// src/desk/appwin.tsx
/**
* An `app` window: MCP Apps (SEP-1865) and ephemeral-ui cards as desk windows, rendered by apps-host's own `AppCardNode`.
* The desk has no P2P room, so the room here is in memory: it holds the card and its HTML blob. Calls need the
* owner's machine (`hermes ripple open` serves `/ripple-config.json` with a sandbox origin and a bridge); with no
* sandbox origin the window says so instead of faking a view. The View never runs on the desk's own origin.
*/
var VIEWER = {
	peerId: "desk",
	ownerPeerId: "desk",
	name: "desk",
	device: "desk",
	role: "room"
};
var LocalAppRoom = class {
	viewer = VIEWER;
	cardMap = /* @__PURE__ */ new Map();
	callMap = /* @__PURE__ */ new Map();
	blobs = /* @__PURE__ */ new Map();
	subs = /* @__PURE__ */ new Set();
	callSubs = /* @__PURE__ */ new Set();
	cards() {
		return [...this.cardMap.values()];
	}
	card(id) {
		return this.cardMap.get(id);
	}
	onChange(h) {
		this.subs.add(h);
		return () => {
			this.subs.delete(h);
		};
	}
	putCard(c) {
		this.cardMap.set(c.id, c);
		this.subs.forEach((f) => f());
	}
	async getBlob(ref) {
		const b = this.blobs.get(ref.sha256);
		if (!b) throw new Error("blob not in this room");
		return b;
	}
	async putBlob(bytes, mime) {
		const d = await crypto.subtle.digest("SHA-256", bytes);
		const sha256 = [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, "0")).join("");
		this.blobs.set(sha256, bytes);
		return {
			sha256,
			size: bytes.length,
			mime
		};
	}
	calls() {
		return [...this.callMap.values()];
	}
	call(id) {
		return this.callMap.get(id);
	}
	onCall(h) {
		this.callSubs.add(h);
		return () => {
			this.callSubs.delete(h);
		};
	}
	putCall(c) {
		this.callMap.set(c.id, c);
		this.callSubs.forEach((f) => f(c));
		this.subs.forEach((f) => f());
	}
};
/** The one built-in app: a counter, as ephemeral-ui (pure HTML, no tools), so the window kind is demonstrable anywhere. */
var COUNTER_HTML = `<!doctype html><meta charset=utf-8><body style="margin:0;font:15px system-ui;background:#10151b;color:#d7dde5;display:grid;place-items:center;height:100vh">
<div style="text-align:center"><div id=n style="font-size:56px;font-weight:700">0</div><button id=b style="font:inherit;padding:8px 18px;border-radius:8px;border:1px solid #4a7bd0;background:#27406f;color:inherit">+1</button><p style="opacity:.6">ephemeral-ui app window</p></div>
<script>let n=0;b.onclick=()=>{n++;document.getElementById("n").textContent=n}<\/script>`;
async function fixture(room, id) {
	return {
		id,
		type: "app",
		x: 0,
		y: 0,
		w: 480,
		h: 360,
		createdAt: 0,
		rev: 1,
		state: "live",
		author: {
			peerId: "desk",
			kind: "human",
			name: "desk"
		},
		data: {
			title: "Counter",
			source: "ephemeral-ui",
			app: {
				id: "counter",
				kind: "ephemeral-ui"
			},
			html: await room.putBlob(new TextEncoder().encode(COUNTER_HTML), "text/html"),
			csp: {},
			tools: [],
			runsOn: {
				peerId: "desk",
				name: "desk",
				machine: "this desk"
			},
			calls: []
		}
	};
}
var sandbox;
/** `/ripple-config.json`: only a page served by its owner's `hermes ripple open` has a sandbox origin. */
var sandboxOrigin = () => sandbox ??= fetch("/ripple-config.json").then((r) => r.ok ? r.json() : {}, () => ({})).then((c) => c.sandboxOrigin);
function AppWindow({ app, title }) {
	const room = (0, import_react.useMemo)(() => new LocalAppRoom(), []);
	const [card, setCard] = (0, import_react.useState)();
	const [origin, setOrigin] = (0, import_react.useState)(void 0);
	(0, import_react.useEffect)(() => {
		fixture(room, `app-${app}`).then((c) => {
			room.putCard(c);
			setCard(c);
		});
	}, [room, app]);
	(0, import_react.useEffect)(() => {
		sandboxOrigin().then((o) => setOrigin(o ?? null));
	}, []);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "dk-app",
		"data-testid": `app-${app}`,
		"data-sandbox": origin ? "ready" : origin === null ? "none" : "probing",
		"data-scroll": true,
		children: card && origin ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(AppCardNode, {
			card,
			room,
			sandboxOrigin: origin
		}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "dk-note",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: title }),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("br", {}),
				origin === null ? "This app runs in a sandbox on a separate origin. Open the desk with `hermes ripple open` to get one; static hosts have none." : "…"
			]
		})
	});
}
// src/desk/windows.tsx
var GlbView = (0, import_react.lazy)(() => __vitePreload(() => import("./glb-Bj3R6tUp.js").then((m) => ({ default: m.GlbView })), __vite__mapDeps([0,1,2,3,4,5])));
/**
* What a window shows, by kind. `dzi` draws nothing here: its pixels come from the desk's one tile canvas,
* which sits under the window chrome. Everything heavy is lazy or attribute-driven: `<video>` is played and
* paused by the desk's frame loop (only on-screen video plays), iframes load lazily, three.js loads with the first GLB.
* Iframes always take pointer events: a click inside one plays it and, via the window blur the desk listens for,
* focuses its window. A pan or window drag in progress (`.is-dragging` on the desk) shields them.
*/
function WindowBody({ win, src, bus, compact }) {
	const p = win.props ?? {};
	switch (win.kind) {
		case "dzi": return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "dk-dzi",
			"data-testid": `dzi-${win.id}`
		});
		case "video": return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("video", {
			"data-win": win.id,
			"data-testid": `video-${win.id}`,
			src,
			poster: typeof p.poster === "string" ? withT(p.poster) : void 0,
			muted: true,
			loop: true,
			playsInline: true,
			preload: "metadata",
			disablePictureInPicture: true
		});
		case "image": return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
			src,
			alt: win.title,
			loading: "lazy",
			decoding: "async",
			draggable: false
		});
		case "audio": return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("audio", {
			src,
			controls: true,
			preload: "none"
		});
		case "pdf":
		case "web":
			if (typeof p.app === "string") return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(AppWindow, {
				app: p.app,
				title: win.title
			});
			return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Frame, {
				win,
				src,
				bus: p.demo ? bus : void 0
			});
		case "glb": return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_react.Suspense, {
			fallback: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "dk-note",
				children: "loading 3D…"
			}),
			children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(GlbView, {
				src,
				title: win.title,
				spin: typeof p.spin === "number" ? p.spin : void 0
			})
		});
		case "code": return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(TextBody, {
			src,
			text: typeof p.text === "string" ? p.text : void 0,
			render: (t) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("pre", {
				className: "dk-text dk-code",
				"data-scroll": true,
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Code, {
					text: t,
					lang: langOf(win.src, p.lang)
				})
			})
		});
		case "markdown": return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(TextBody, {
			src,
			text: typeof p.text === "string" ? p.text : void 0,
			render: (t) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "dk-text",
				"data-scroll": true,
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Markdown, { text: t })
			})
		});
		case "repo": return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "dk-repo",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: win.src }),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("a", {
					href: `https://github.com/${win.src}`,
					target: "_blank",
					rel: "noreferrer",
					children: "open on GitHub"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("a", {
					href: `https://github.com/${win.src}/pulls`,
					target: "_blank",
					rel: "noreferrer",
					children: "pull requests"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("a", {
					href: `https://github.com/${win.src}/actions`,
					target: "_blank",
					rel: "noreferrer",
					children: "actions"
				})
			]
		});
		case "note":
			if (typeof p.hqView === "string") return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(HqWindowBody, { view: p.hqView });
			if (typeof p.takuView === "string") return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(TakuWindowBody, {
				view: p.takuView,
				slotKey: typeof p.slotKey === "string" ? p.slotKey : void 0,
				compact
			});
			return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "dk-note",
				children: typeof p.text === "string" ? p.text : ""
			});
	}
}
function TextBody({ src, text, render }) {
	const [body, setBody] = (0, import_react.useState)("loading…");
	(0, import_react.useEffect)(() => {
		if (text !== void 0 || !src) return;
		let live = true;
		fetch(src).then((r) => r.ok ? r.text() : Promise.reject(new Error(String(r.status)))).then((t) => live && setBody(t.slice(0, 2e5)), (e) => live && setBody(`could not load: ${e.message}`));
		return () => {
			live = false;
		};
	}, [src, text]);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_jsx_runtime.Fragment, { children: render(text ?? body) });
}
/** A stable ref callback: an inline one would unregister and re-register the frame on every render of the desk. */
function Frame({ win, src, bus }) {
	const ref = (0, import_react.useCallback)((el) => {
		if (bus) bus.register(win.id, el);
	}, [bus, win.id]);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("iframe", {
		ref,
		src,
		title: win.title,
		loading: "lazy",
		sandbox: "allow-scripts allow-same-origin allow-popups",
		"data-testid": `frame-${win.id}`
	});
}
// src/desk/demo.tsx
/**
* ripple.demo/v1: one strip drives every live pretotype iframe in lockstep.
*   parent -> child  { type: "ripple.demo", cmd, value? }          cmd: play | pause | toggle | speed | era | unlock | reset | hello
*   child  -> parent { type: "ripple.demo.state", p, playing, speed, era, eras, cash?, units?, t? }
* Windows opt in with `props.demo: true`; the bus finds a sender by its iframe's contentWindow, never by what it claims.
*/
var ERAS = [
	"Money",
	"Dirt",
	"Ore",
	"Silicon",
	"Chips",
	"Compute",
	"AI",
	"Stars"
];
var SPEEDS = [
	1,
	5,
	25
];
var DemoBus = class {
	frames = /* @__PURE__ */ new Map();
	states = /* @__PURE__ */ new Map();
	subs = /* @__PURE__ */ new Set();
	snap = {
		frames: 0,
		states: /* @__PURE__ */ new Map()
	};
	constructor(win = window) {
		win.addEventListener("message", (e) => {
			const d = e.data;
			if (!d || d.type !== "ripple.demo.state") return;
			for (const [id, f] of this.frames) {
				if (f.contentWindow !== e.source) continue;
				const { type: _t, ...s } = d;
				this.states.set(id, s);
				this.emit();
			}
		});
	}
	emit() {
		this.snap = {
			frames: this.frames.size,
			states: new Map(this.states)
		};
		this.subs.forEach((f) => f());
	}
	subscribe = (f) => {
		this.subs.add(f);
		return () => {
			this.subs.delete(f);
		};
	};
	getSnapshot = () => this.snap;
	register(id, el) {
		if (el) this.frames.set(id, el);
		else {
			this.frames.delete(id);
			this.states.delete(id);
		}
		this.emit();
	}
	/** Broadcast to every registered frame (or just `ids`). Returns how many frames were sent to. */
	send(cmd, value, ids) {
		let n = 0;
		for (const [id, f] of this.frames) {
			if (ids && !ids.includes(id)) continue;
			f.contentWindow?.postMessage({
				type: "ripple.demo",
				cmd,
				value
			}, "*");
			n++;
		}
		return n;
	}
};
var useDemo = (bus) => (0, import_react.useSyncExternalStore)(bus.subscribe, bus.getSnapshot);
var fmt = (n) => n === void 0 ? "–" : n >= 1e6 ? n.toExponential(1) : Math.round(n).toLocaleString();
// src/desk/ui/kit.tsx
function Button({ tone = "quiet", width, on, icon, children, ...p }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
		type: "button",
		...p,
		className: `ku-btn ku-${tone}${on ? " is-on" : ""}${p.className ? " " + p.className : ""}`,
		style: width ? {
			width,
			...p.style
		} : p.style,
		children: [icon && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
			className: "ku-ico",
			"aria-hidden": true,
			children: icon
		}), children !== void 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
			className: "ku-lab",
			children
		})]
	});
}
function IconButton({ label, children, on, ...p }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
		type: "button",
		"aria-label": label,
		title: label,
		...p,
		className: `ku-btn ku-quiet ku-icon${on ? " is-on" : ""}${p.className ? " " + p.className : ""}`,
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
			className: "ku-ico",
			"aria-hidden": true,
			children
		})
	});
}
function Segmented({ value, options, onChange, label, testid, fit }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
		className: `ku-seg${fit ? " is-fit" : ""}`,
		role: "group",
		"aria-label": label,
		"data-testid": testid,
		children: options.map((o) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
			type: "button",
			className: o.id === value ? "is-on" : "",
			"aria-pressed": o.id === value,
			"data-testid": o.testid,
			onClick: () => onChange(o.id),
			children: o.label
		}, String(o.id)))
	});
}
/** A designed menu: replaces the native <select>. Opens up or down, closes on outside press / Escape / choice. */
function Menu({ label, trigger, items, onPick, dir = "down", align = "start", testid, width, head, bare }) {
	const [open, setOpen] = (0, import_react.useState)(false);
	const root = (0, import_react.useRef)(null);
	const id = (0, import_react.useId)();
	(0, import_react.useEffect)(() => {
		if (!open) return;
		const away = (e) => {
			if (!root.current?.contains(e.target)) setOpen(false);
		};
		const key = (e) => {
			if (e.key === "Escape") setOpen(false);
		};
		window.addEventListener("pointerdown", away, true);
		window.addEventListener("keydown", key);
		return () => {
			window.removeEventListener("pointerdown", away, true);
			window.removeEventListener("keydown", key);
		};
	}, [open]);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
		className: "ku-menu",
		ref: root,
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
			type: "button",
			className: `ku-btn ku-quiet ku-trigger${open ? " is-on" : ""}`,
			"aria-haspopup": "menu",
			"aria-expanded": open,
			"aria-controls": id,
			"aria-label": label,
			"data-testid": testid,
			style: width ? { width } : void 0,
			onClick: () => setOpen((o) => !o),
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "ku-lab",
				children: trigger
			}), !bare && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "ku-caret",
				"aria-hidden": true
			})]
		}), open && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			id,
			role: "menu",
			className: `ku-pop ku-${dir} ku-al-${align}`,
			"data-chrome": true,
			children: [head && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "ku-pop-head",
				children: head
			}), items.map((it) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
				type: "button",
				role: "menuitem",
				disabled: it.disabled,
				className: it.active ? "is-on" : "",
				"data-testid": testid ? `${testid}-${it.id}` : void 0,
				onClick: () => {
					setOpen(false);
					onPick(it.id);
				},
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: it.label }), it.hint !== void 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: it.hint })]
			}, String(it.id)))]
		})]
	});
}
/** Save state: a fixed-width pill whose dot carries the meaning (still / pulsing / red). */
function StatusPill({ state, testid }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
		className: "ku-status",
		"data-state": state,
		"data-testid": testid,
		role: "status",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { "aria-hidden": true }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: state === "saved" ? "Saved" : state === "saving" ? "Saving" : "Not saved" })]
	});
}
var Kbd = ({ children }) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("kbd", {
	className: "ku-kbd",
	children
});
function Chip({ children, tone, testid }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
		className: `ku-chip${tone ? " is-" + tone : ""}`,
		"data-testid": testid,
		children
	});
}
/** A modal-ish panel: a centred card on desktop, a bottom sheet on phones. Fades/rises in, and out. */
function Sheet({ open, onClose, title, children }) {
	const [mounted, setMounted] = (0, import_react.useState)(open);
	const [shown, setShown] = (0, import_react.useState)(false);
	(0, import_react.useEffect)(() => {
		if (open) {
			setMounted(true);
			const r = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)));
			return () => cancelAnimationFrame(r);
		}
		setShown(false);
		const t = window.setTimeout(() => setMounted(false), 300);
		return () => window.clearTimeout(t);
	}, [open]);
	(0, import_react.useEffect)(() => {
		if (!open) return;
		const k = (e) => {
			if (e.key === "Escape") onClose();
		};
		window.addEventListener("keydown", k);
		return () => window.removeEventListener("keydown", k);
	}, [open, onClose]);
	if (!mounted) return null;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: `ku-sheet${shown ? " is-open" : ""}`,
		"data-chrome": true,
		onPointerDown: (e) => {
			if (e.target === e.currentTarget) onClose();
		},
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
			role: "dialog",
			"aria-modal": "true",
			"aria-label": title,
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", { children: title }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconButton, {
				label: "Close",
				onClick: onClose,
				children: "×"
			})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "ku-sheet-body",
				children
			})]
		})
	});
}
// src/desk/ui/dock.tsx
/**
* The demo dock: one control surface that drives every live prototype in lockstep (ripple.demo/v1).
* Fixed footprints: Play/Pause is the same width in both states; the speed segments never reflow.
* Phones keep play + speed in view and fold era / unlock / reset into one menu.
*/
function DemoDock({ bus, ids }) {
	const { states } = useDemo(bus);
	const live = ids.filter((i) => states.has(i));
	const playing = live.length > 0 && live.every((i) => states.get(i).playing);
	const speed = states.get(live[0] ?? "")?.speed ?? 5;
	const era = states.get(live[0] ?? "")?.era ?? 0;
	const eras = states.get(live[0] ?? "")?.eras ?? [...ERAS];
	const send = (cmd, value) => {
		bus.send(cmd, value, ids);
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "dk-dock",
		"data-chrome": true,
		"data-testid": "demo-strip",
		role: "toolbar",
		"aria-label": "Demo controls",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Button, {
				tone: "primary",
				width: 116,
				"data-testid": "demo-play",
				icon: playing ? "❚❚" : "▶",
				onClick: () => send(playing ? "pause" : "play"),
				children: playing ? "Pause" : "Play"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Segmented, {
				label: "Speed",
				value: speed,
				onChange: (s) => send("speed", s),
				options: SPEEDS.map((s) => ({
					id: s,
					label: `${s}×`,
					testid: `demo-speed-${s}`
				}))
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
				className: "dk-dock-wide",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Menu, {
						label: "Jump to era",
						dir: "up",
						testid: "demo-era",
						width: 132,
						head: "Jump every game to",
						trigger: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: ["Era · ", eras[era] ?? ERAS[era]] }),
						items: eras.map((n, i) => ({
							id: i,
							label: n,
							hint: i + 1,
							active: i === era
						})),
						onPick: (i) => send("era", i)
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Button, {
						"data-testid": "demo-unlock",
						onClick: () => send("unlock"),
						children: "Unlock"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Button, {
						tone: "ghost",
						"data-testid": "demo-reset",
						onClick: () => send("reset"),
						children: "Reset"
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "dk-dock-more",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Menu, {
					label: "More",
					dir: "up",
					align: "end",
					trigger: "More",
					width: 84,
					items: [
						...eras.map((n, i) => ({
							id: `e${i}`,
							label: `Jump to ${n}`,
							hint: i + 1,
							active: i === era
						})),
						{
							id: "unlock",
							label: "Trigger unlock"
						},
						{
							id: "reset",
							label: "Reset all"
						}
					],
					onPick: (id) => {
						const s = String(id);
						if (s === "unlock") send("unlock");
						else if (s === "reset") send("reset");
						else send("era", Number(s.slice(1)));
					}
				})
			})
		]
	});
}
/** The live readout of one game, shown inside its own title bar so each number sits next to what it measures. */
function WinTelemetry({ s }) {
	if (!s) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Chip, {
		tone: "idle",
		children: "waiting…"
	});
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Chip, {
		tone: s.playing ? "live" : "idle",
		children: [
			s.playing ? "▶" : "❚❚",
			" ",
			s.eras?.[s.era] ?? ERAS[s.era],
			" · $",
			fmt(s.cash)
		]
	});
}
// src/desk/VoiceRibbon.tsx
var LABEL = {
	idle: "z0live",
	listening: "listening",
	hearing: "hearing",
	thinking: "thinking",
	speaking: "speaking",
	offline: ""
};
/**
* The whisper-thin bottom edge: what z0live hears, says and is working on. It yields to the Attention
* stage's own voice pill when that stage is mounted (`window.__rippleStage`), so there is only ever one.
*/
function VoiceRibbon({ s }) {
	if (s.phase === "offline" || window.__rippleStage) return null;
	const line = s.phase === "speaking" || s.phase === "thinking" ? s.said ?? s.heard : s.heard ?? s.said;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "vr",
		"data-phase": s.phase,
		"data-source": s.source ?? "voice",
		"data-partial": s.partial ? "1" : "0",
		"data-testid": "voice-ribbon",
		role: "status",
		"aria-live": "polite",
		"data-chrome": true,
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", {
				className: "vr-orb",
				"aria-hidden": true,
				style: { ["--lvl"]: s.level ?? 0 }
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("b", { children: [s.source && s.source !== "voice" ? `${s.source} · ` : "", LABEL[s.phase]] }),
			line && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "vr-line",
				children: line
			}),
			s.delegation && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
				className: "vr-del",
				title: s.delegation.id,
				children: [
					"⟶ ",
					s.delegation.title,
					s.delegation.status ? ` · ${s.delegation.status}` : ""
				]
			})
		]
	});
}
// src/desk/takuWidget.tsx
/**
* Standalone Home Widget Mode (`?board=taku&widget=1`):
* Calm Android launcher-style Taku Home Widget + Feed strip over pearl glass,
* with a real `@kvnloo/orbitals` live Voice Orb + active model dots and a 1-tap
* "Expand Infinite Canvas" button that smoothly transitions into the full spatial Desk.
*/
function TakuWidget({ onExpand }) {
	const orbRef = (0, import_react.useRef)(null);
	const [orbFamily, setOrbFamily] = (0, import_react.useState)(() => takuOrbitalsBus.get().orbFamily);
	const [time, setTime] = (0, import_react.useState)(() => takuOrbitalsBus.get().time);
	(0, import_react.useEffect)(() => {
		return takuOrbitalsBus.subscribe((snap) => {
			setOrbFamily(snap.orbFamily);
			setTime(snap.time);
		});
	}, []);
	(0, import_react.useEffect)(() => {
		const el = orbRef.current;
		if (!el) return;
		el.innerHTML = "";
		const view = takuOrbitalsScenario.viewAt(time);
		const orb = mountVoiceOrb(el, {
			theme: takuThemeForOrb(orbFamily),
			orb: orbFamily,
			state: view.call.state || "thinking",
			size: 62,
			fps: 24
		});
		orb.seek(time);
		return () => orb.destroy();
	}, [orbFamily, time]);
	const view = takuOrbitalsScenario.viewAt(time);
	const caption = takuOrbitalsScenario.captionAt(time).text;
	const activeModels = TAKU_ORBITALS_LANES.slice(0, 5);
	const theme = takuThemeForOrb(orbFamily);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "tk-widget-backdrop",
		"data-chrome": true,
		"data-scroll": true,
		"data-testid": "taku-widget",
		onPointerDown: (e) => e.stopPropagation(),
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "tk-widget-shell",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "tk-widget-statusbar",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "08:42" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "S25 Ultra · Taku OS · Display 0" })]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "tk-widget-clock",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "8:42" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Monday · Pearl Sky · 62°F San Francisco" })]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
					className: "tk-widget-orb-card",
					"data-testid": "widget-orbitals-card",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						ref: orbRef,
						className: "tk-widget-orb-host",
						"aria-label": "Live Taku Orbitals Voice Orb"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						style: {
							minWidth: 0,
							display: "flex",
							flexDirection: "column",
							gap: 4
						},
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "tk-between",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "tk-pill is-brand",
									children: ["Orbitals · ", view.call.state]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "tk-pill is-ok",
									children: "Display 0 Clear"
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								style: {
									fontSize: 13.5,
									fontWeight: 600,
									color: "#1b1b1b",
									lineHeight: 1.3
								},
								children: caption
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "tk-widget-model-dots",
								children: activeModels.map((m) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "tk-widget-mdot",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { style: { background: theme.providers[m.provider ?? "local"] ?? theme.accent } }), m.label?.split(" ")[0]]
								}, m.id))
							})
						]
					})]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", {
					className: "tk-card",
					"data-testid": "widget-feed-flight",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "tk-between",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "tk-pill is-blue",
								children: "UA 1842 · Gate B14"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "tk-pill is-ok",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { className: "tk-dot" }), "On Time"]
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
							className: "tk-card-title",
							children: "SFO → NRT · Boarding 10:15"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "tk-card-sub",
							children: "TSA wait 9 min · 3 Orbitals models verified gate & boarding time."
						})
					]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", {
					className: "tk-card",
					"data-testid": "widget-feed-pr89",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "tk-between",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "tk-pill is-brand",
								children: "PR #89 · kvnloo/taku-os"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "tk-pill is-ok",
								children: "14/14 Green"
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
							className: "tk-card-title",
							children: "Display-0 Guard Verified Fail-Closed"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "tk-card-sub",
							children: "UIAutomator2 mobile padding run ready on Virtual Display 2."
						})
					]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
					type: "button",
					className: "tk-widget-expand",
					"data-testid": "widget-expand-canvas",
					onClick: onExpand,
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "tk-expand-accent",
						"aria-hidden": true
					}), "Expand Infinite Canvas"]
				})
			]
		})
	});
}
// src/desk/cameraTracking/events.ts
/** The DOM event a 3D (GLB) window listens for. Kept apart so the window does not import the tracking engine. */
var HAND_3D_EVENT = "ripple:hand-3d";
/** `pointerId` of the pointer events a hand pinch-click synthesizes; the desk's own drag handler skips them. */
var HAND_POINTER_ID = 0x68616e64;
// src/desk/Desk.tsx
var Rift = (0, import_react.lazy)(() => __vitePreload(() => import("./Rift-CH1cD_3_.js"), __vite__mapDeps([6,1,2,3,4,5,7])));
/** Webcam hand tracking (experimental): its code, and MediaPipe, load only once "Cam 3D" is switched on. */
var CameraOverlay = (0, import_react.lazy)(() => __vitePreload(() => import("./CameraOverlay-DtFrG8_O.js"), __vite__mapDeps([8,1,2,3,4,5,7,9])));
/** A camera move longer than this many ms is a tween; panning and wheel zoom set the camera directly. */
var TWEEN_MS = 800;
var ease = (t) => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
var reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
var isView = (c) => c.t === "view" || c.t === "camera";
var THEMES = [
	{
		id: "a",
		name: "Night Atlas",
		note: "warm black, gold light"
	},
	{
		id: "b",
		name: "Paper Studio",
		note: "cream paper, ink blue"
	},
	{
		id: "c",
		name: "Console",
		note: "graphite, mint signal"
	},
	{
		id: "taku",
		name: "Taku Pearl",
		note: "pearl glass, warm coral"
	}
];
var isTheme = (v) => v === "a" || v === "b" || v === "c" || v === "taku";
var pickTheme = (boardId = "") => {
	const q = new URLSearchParams(location.search).get("theme");
	if (isTheme(q)) return q;
	if (boardId === "taku") return "taku";
	try {
		const s = localStorage.getItem("ripple.desk.theme");
		if (isTheme(s)) return s;
	} catch {}
	return "a";
};
var PHONE_Q = "(max-width: 700px)";
function Desk({ initial, store, test, film = false }) {
	const [board, setBoard] = (0, import_react.useState)(initial);
	const boardRef = (0, import_react.useRef)(initial);
	const cam = (0, import_react.useRef)(initial.camera);
	const host = (0, import_react.useRef)(null);
	const world = (0, import_react.useRef)(null);
	const canvas = (0, import_react.useRef)(null);
	const topEl = (0, import_react.useRef)(null);
	const botEl = (0, import_react.useRef)(null);
	const vp = (0, import_react.useRef)({
		w: 1440,
		h: 900
	});
	const inset = (0, import_react.useRef)({
		top: 0,
		bottom: 0
	});
	const dirty = (0, import_react.useRef)(true);
	const tween = (0, import_react.useRef)(null);
	const pyramids = (0, import_react.useRef)(/* @__PURE__ */ new Map());
	const cache = (0, import_react.useMemo)(() => new TileCache(), []);
	const frames = (0, import_react.useRef)({
		drawn: 0,
		missing: 0,
		frames: 0
	});
	const km = (0, import_react.useMemo)(() => keymap(), []);
	const saveTimer = (0, import_react.useRef)(0);
	const fitted = (0, import_react.useRef)(false);
	const [saveState, setSaveState] = (0, import_react.useState)("saved");
	const [help, setHelp] = (0, import_react.useState)(false);
	const [ready, setReady] = (0, import_react.useState)(0);
	const [theme, setTheme] = (0, import_react.useState)(() => pickTheme(initial.id));
	const [widget, setWidget] = (0, import_react.useState)(() => new URLSearchParams(location.search).get("widget") === "1");
	const [phone, setPhone] = (0, import_react.useState)(() => matchMedia(PHONE_Q).matches);
	const [leaving, setLeaving] = (0, import_react.useState)(/* @__PURE__ */ new Set());
	const [hint, setHint] = (0, import_react.useState)(null);
	const [boardList, setBoardList] = (0, import_react.useState)([]);
	const hasHq = (0, import_react.useMemo)(() => Object.values(board.windows).some((w) => typeof w.props?.hqView === "string"), [board.windows]);
	const hasTaku = (0, import_react.useMemo)(() => Object.values(board.windows).some((w) => typeof w.props?.takuView === "string"), [board.windows]);
	(0, import_react.useEffect)(() => {
		let alive = true;
		store.list().then((xs) => {
			if (!alive) return;
			const seen = new Set(xs.map((x) => x.id));
			let merged = xs;
			if (!seen.has("hq")) merged = [{
				id: "hq",
				name: "Kevin · Command HQ"
			}, ...merged];
			if (!seen.has("taku")) merged = [{
				id: "taku",
				name: "Taku × Ripple · Orbitals"
			}, ...merged];
			setBoardList(merged);
		}).catch(() => {});
		return () => {
			alive = false;
		};
	}, [store, board.id]);
	const bus = (0, import_react.useMemo)(() => new DemoBus(), []);
	const placements = (0, import_react.useMemo)(() => resolve(board), [board]);
	const ws = activeWorkspace(board);
	const demoIds = (0, import_react.useMemo)(() => ws.order.filter((id) => board.windows[id]?.props?.demo), [ws, board.windows]);
	const { states } = useDemo(bus);
	const pager = (placements.find((p) => p.ws.id === board.active)?.placements ?? []).filter((p) => p.visible && !p.titlebarOnly).map((p) => p.id);
	(0, import_react.useEffect)(() => {
		try {
			localStorage.setItem("ripple.desk.theme", theme);
		} catch {}
	}, [theme]);
	(0, import_react.useEffect)(() => {
		const m = matchMedia(PHONE_Q), on = () => setPhone(m.matches);
		m.addEventListener("change", on);
		return () => m.removeEventListener("change", on);
	}, []);
	const persist = (0, import_react.useCallback)(() => {
		setSaveState("saving");
		window.clearTimeout(saveTimer.current);
		saveTimer.current = window.setTimeout(() => {
			store.save({
				...boardRef.current,
				camera: cam.current
			}).then(() => setSaveState("saved"), () => setSaveState("error"));
		}, 400);
	}, [store]);
	/** Every view command fits into the space between the header and the dock, not under them. */
	const dispatch = (0, import_react.useCallback)((c, instant = false) => {
		const cur = {
			...boardRef.current,
			camera: cam.current
		};
		const i = inset.current, v = vp.current;
		const view = c.t === "view";
		let next = reduce(cur, c, { viewport: view ? {
			w: v.w,
			h: Math.max(160, v.h - i.top - i.bottom)
		} : v });
		if (view) next = {
			...next,
			camera: {
				...next.camera,
				y: next.camera.y - i.top / next.camera.zoom
			}
		};
		if (isView(c) && !reduced() && !instant) tween.current = {
			from: cam.current,
			to: next.camera,
			t0: performance.now()
		};
		else {
			tween.current = null;
			cam.current = next.camera;
		}
		const keep = tween.current ? {
			...next,
			camera: cam.current
		} : next;
		boardRef.current = keep;
		setBoard(keep);
		dirty.current = true;
		persist();
	}, [persist]);
	const dispatchRef = (0, import_react.useRef)(dispatch);
	dispatchRef.current = dispatch;
	const boardListRef = (0, import_react.useRef)(boardList);
	boardListRef.current = boardList;
	const voice = useVoiceBridge({
		enabled: !test,
		board: () => ({
			...boardRef.current,
			camera: cam.current
		}),
		dispatch: (c) => dispatchRef.current(c),
		boards: () => boardListRef.current
	});
	/** First paint: if the saved camera leaves the active workspace tiny (or off screen), fit it. Phones fit the focused window. */
	const autofit = (0, import_react.useCallback)(() => {
		const b = boardRef.current, c = cam.current, v = vp.current;
		const w = activeWorkspace(b);
		const f = w.frame, z = c.zoom;
		const sx = (f.x - c.x) * z, sy = (f.y - c.y) * z;
		const used = Math.max(0, Math.min(sx + f.w * z, v.w) - Math.max(sx, 0)) * Math.max(0, Math.min(sy + f.h * z, v.h) - Math.max(sy, 0)) / (v.w * v.h);
		const phoneNow = matchMedia(PHONE_Q).matches;
		if (restoredIds.has(b.id) && used >= .05 && !phoneNow) return;
		if (used < .35 || phoneNow) dispatchRef.current({
			t: "view",
			to: matchMedia(PHONE_Q).matches && w.focus ? "window" : "workspace"
		}, true);
	}, []);
	(0, import_react.useEffect)(() => {
		for (const w of Object.values(board.windows)) {
			if (w.kind !== "dzi" || !w.src || pyramids.current.has(w.src)) continue;
			const src = w.src;
			pyramids.current.set(src, "loading");
			loadPyramid(src).then((p) => {
				pyramids.current.set(src, p);
				setReady((n) => n + 1);
				dirty.current = true;
			}, () => {
				pyramids.current.set(src, "error");
				setReady((n) => n + 1);
			});
		}
	}, [board.windows]);
	(0, import_react.useEffect)(() => {
		cache.onTile = () => {
			dirty.current = true;
		};
		const el = host.current;
		const measure = () => {
			const r = el.getBoundingClientRect();
			vp.current = {
				w: r.width,
				h: r.height
			};
			const t = topEl.current?.getBoundingClientRect(), b = botEl.current?.getBoundingClientRect();
			inset.current = {
				top: t ? Math.max(0, t.bottom - r.top) + 8 : 0,
				bottom: b && b.height ? Math.max(0, r.bottom - b.top) + 8 : 16
			};
			dirty.current = true;
			if (!fitted.current && r.width > 0 && t) {
				fitted.current = true;
				autofit();
			}
		};
		const ro = new ResizeObserver(measure);
		ro.observe(el);
		if (topEl.current) ro.observe(topEl.current);
		if (botEl.current) ro.observe(botEl.current);
		let raf = 0;
		const frame = (now) => {
			raf = requestAnimationFrame(frame);
			const t = tween.current;
			if (t) {
				const k = Math.min(1, (now - t.t0) / TWEEN_MS), e = ease(k);
				const z = Math.exp(Math.log(t.from.zoom) + (Math.log(t.to.zoom) - Math.log(t.from.zoom)) * e);
				cam.current = {
					zoom: z,
					x: t.from.x + (t.to.x - t.from.x) * e,
					y: t.from.y + (t.to.y - t.from.y) * e
				};
				if (k >= 1) {
					cam.current = t.to;
					tween.current = null;
					boardRef.current = {
						...boardRef.current,
						camera: t.to
					};
					persist();
				}
				dirty.current = true;
			}
			if (!dirty.current) return;
			dirty.current = false;
			const c = cam.current, v = vp.current, dpr = Math.min(2, window.devicePixelRatio || 1);
			const wd = world.current;
			if (wd) {
				wd.style.transform = `scale(${c.zoom}) translate(${-c.x}px, ${-c.y}px)`;
				wd.style.setProperty("--inv", String(Math.min(8, Math.max(1, 1 / c.zoom))));
			}
			let s = 40 * c.zoom;
			while (s < 18) s *= 4;
			el.style.backgroundSize = `${s}px ${s}px`;
			el.style.backgroundPosition = `${(-c.x * c.zoom % s + s) % s}px ${(-c.y * c.zoom % s + s) % s}px`;
			const cv = canvas.current;
			if (cv.width !== Math.round(v.w * dpr) || cv.height !== Math.round(v.h * dpr)) {
				cv.width = Math.round(v.w * dpr);
				cv.height = Math.round(v.h * dpr);
			}
			const ctx = cv.getContext("2d");
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
			ctx.clearRect(0, 0, v.w, v.h);
			const jobs = [];
			for (const { placements } of resolve(boardRef.current)) for (const p of placements) {
				const w = boardRef.current.windows[p.id];
				if (!w || w.kind !== "dzi" || !w.src || !p.visible) continue;
				const py = pyramids.current.get(w.src);
				if (!py || typeof py === "string" || !onScreen(c, v, p.rect)) continue;
				const a = worldToScreen(c, p.rect.x, p.rect.y);
				jobs.push({
					pyramid: py,
					rect: {
						x: a.x,
						y: a.y + 28 * c.zoom,
						w: p.rect.w * c.zoom,
						h: (p.rect.h - 28) * c.zoom
					},
					clip: {
						x: 0,
						y: 0,
						w: v.w,
						h: v.h
					}
				});
			}
			const r = paint$1(ctx, cache, jobs, dpr);
			cache.want(r.want);
			frames.current = {
				drawn: r.drawn,
				missing: r.missing,
				frames: frames.current.frames + 1
			};
			for (const vid of el.querySelectorAll("video[data-win]")) {
				const p = findPlacement(boardRef.current, vid.dataset.win);
				const show = !!p && p.visible && onScreen(c, v, p.rect);
				if (show && vid.paused && vid.dataset.want !== "0") vid.play().catch(() => {});
				else if (!show && !vid.paused) vid.pause();
			}
		};
		measure();
		raf = requestAnimationFrame(frame);
		return () => {
			cancelAnimationFrame(raf);
			ro.disconnect();
		};
	}, [
		cache,
		persist,
		autofit
	]);
	(0, import_react.useEffect)(() => {
		dirty.current = true;
	}, [board, ready]);
	const focusOn = (id) => {
		dispatch({
			t: "focus",
			to: { id }
		});
		if (phone) dispatch({
			t: "view",
			to: "window"
		});
	};
	const step = (by) => {
		if (pager.length < 2) return;
		const i = Math.max(0, pager.indexOf(ws.focus ?? pager[0]));
		focusOn(pager[(i + by + pager.length) % pager.length]);
	};
	(0, import_react.useEffect)(() => {
		const on = (e) => {
			if (e.target?.closest("input,textarea,[contenteditable]")) return;
			if (e.key === "?") {
				setHelp((h) => !h);
				return;
			}
			const c = bind(km, {
				code: e.code,
				alt: e.altKey,
				ctrl: e.ctrlKey,
				shift: e.shiftKey,
				meta: e.metaKey
			});
			if (!c) return;
			e.preventDefault();
			dispatch(c);
		};
		window.addEventListener("keydown", on);
		return () => window.removeEventListener("keydown", on);
	}, [km, dispatch]);
	(0, import_react.useEffect)(() => {
		const el = host.current;
		const pts = /* @__PURE__ */ new Map();
		let moved = 0, pinch = 0, downAt = {
			x: 0,
			y: 0
		};
		const rel = (e) => {
			const r = el.getBoundingClientRect();
			return {
				x: e.clientX - r.left,
				y: e.clientY - r.top
			};
		};
		const set = (c) => {
			tween.current = null;
			cam.current = c;
			boardRef.current = {
				...boardRef.current,
				camera: c
			};
			dirty.current = true;
			persist();
		};
		const down = (e) => {
			if (e.pointerId === 0x68616e64) return;
			if (e.target.closest("[data-chrome]")) return;
			el.setPointerCapture(e.pointerId);
			el.classList.add("is-dragging");
			pts.set(e.pointerId, rel(e));
			downAt = rel(e);
			moved = 0;
			if (pts.size === 2) {
				const [a, b] = [...pts.values()];
				pinch = Math.hypot(a.x - b.x, a.y - b.y);
			}
		};
		const move = (e) => {
			const p = pts.get(e.pointerId);
			if (!p) return;
			const n = rel(e);
			if (pts.size === 1) {
				moved += Math.abs(n.x - p.x) + Math.abs(n.y - p.y);
				const c = cam.current;
				set({
					...c,
					x: c.x - (n.x - p.x) / c.zoom,
					y: c.y - (n.y - p.y) / c.zoom
				});
			} else if (pts.size === 2) {
				const other = [...pts.entries()].find(([id]) => id !== e.pointerId)[1];
				pts.set(e.pointerId, n);
				const d = Math.hypot(n.x - other.x, n.y - other.y);
				if (pinch > 0) set(zoomAt(cam.current, d / pinch, (n.x + other.x) / 2, (n.y + other.y) / 2));
				pinch = d;
				return;
			}
			pts.set(e.pointerId, n);
		};
		const up = (e) => {
			if (pts.size === 1 && moved < 5) {
				const w = screenToWorld(cam.current, downAt.x, downAt.y);
				const hit = [...resolve(boardRef.current)].flatMap((r) => r.placements).reverse().find((p) => p.visible && w.x >= p.rect.x && w.x <= p.rect.x + p.rect.w && w.y >= p.rect.y && w.y <= p.rect.y + p.rect.h);
				if (hit) dispatch({
					t: "focus",
					to: { id: hit.id }
				});
			}
			pts.delete(e.pointerId);
			pinch = 0;
			if (pts.size === 0) el.classList.remove("is-dragging");
		};
		const wheel = (e) => {
			if (e.target.closest("[data-scroll]")) return;
			e.preventDefault();
			const r = rel(e), c = cam.current;
			const mouseWheel = e.deltaMode === 1 || e.deltaX === 0 && Number.isInteger(e.deltaY) && Math.abs(e.deltaY) >= 40;
			if (e.ctrlKey || e.metaKey || mouseWheel) set(zoomAt(c, Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0015)), r.x, r.y));
			else set({
				...c,
				x: c.x + e.deltaX / c.zoom,
				y: c.y + e.deltaY / c.zoom
			});
		};
		el.addEventListener("pointerdown", down);
		el.addEventListener("pointermove", move);
		el.addEventListener("pointerup", up);
		el.addEventListener("pointercancel", up);
		el.addEventListener("wheel", wheel, { passive: false });
		return () => {
			el.removeEventListener("pointerdown", down);
			el.removeEventListener("pointermove", move);
			el.removeEventListener("pointerup", up);
			el.removeEventListener("pointercancel", up);
			el.removeEventListener("wheel", wheel);
		};
	}, [dispatch, persist]);
	(0, import_react.useEffect)(() => {
		const onBlur = () => requestAnimationFrame(() => {
			const a = document.activeElement;
			const id = a instanceof HTMLIFrameElement ? a.closest("[data-win]")?.dataset.win : void 0;
			if (id && activeWorkspace(boardRef.current).focus !== id) dispatch({
				t: "focus",
				to: { id }
			});
		});
		window.addEventListener("blur", onBlur);
		return () => window.removeEventListener("blur", onBlur);
	}, [dispatch]);
	(0, import_react.useEffect)(() => {
		if (!test && !film) return;
		window.__desk = {
			board: () => ({
				...boardRef.current,
				camera: cam.current
			}),
			camera: () => cam.current,
			dispatch,
			cache,
			stats: () => frames.current
		};
		window.__takuFilm = {
			gotoWorkspace(wsIndex1Based) {
				dispatchRef.current({
					t: "goto",
					ws: wsIndex1Based
				}, true);
				dispatchRef.current({
					t: "view",
					to: matchMedia(PHONE_Q).matches ? "window" : "workspace"
				}, true);
			},
			setView(to) {
				dispatchRef.current({
					t: "view",
					to
				}, true);
			},
			focusWindow(id) {
				const wsIdx = boardRef.current.workspaces.findIndex((w) => w.order.includes(id));
				if (wsIdx >= 0 && boardRef.current.workspaces[wsIdx].id !== boardRef.current.active) dispatchRef.current({
					t: "goto",
					ws: wsIdx + 1
				}, true);
				dispatchRef.current({
					t: "focus",
					to: { id }
				}, true);
				if (matchMedia(PHONE_Q).matches) dispatchRef.current({
					t: "view",
					to: "window"
				}, true);
			},
			setTheme(t) {
				if (isTheme(t)) setTheme(t);
			},
			setWidget(open) {
				setWidget(Boolean(open));
			},
			setOrbFamily(family) {
				takuOrbitalsBus.setOrbFamily(family);
			},
			seekOrbitals(sec) {
				takuOrbitalsBus.seek(sec);
			},
			setInkProgress(p01) {
				takuInkBus.set(p01);
			},
			setCamera(x, y, zoom) {
				tween.current = null;
				const c = {
					x,
					y,
					zoom
				};
				cam.current = c;
				boardRef.current = {
					...boardRef.current,
					camera: c
				};
				dirty.current = true;
			},
			ready() {
				return fitted.current && frames.current.frames > 0;
			}
		};
	}, [
		test,
		film,
		dispatch,
		cache
	]);
	(0, import_react.useEffect)(() => {
		const flush = () => {
			if (saveTimer.current) {
				window.clearTimeout(saveTimer.current);
				store.save({
					...boardRef.current,
					camera: cam.current
				});
			}
		};
		window.addEventListener("pagehide", flush);
		return () => window.removeEventListener("pagehide", flush);
	}, [store]);
	(0, import_react.useEffect)(() => {
		if (test || film) return;
		let seen = false;
		try {
			seen = localStorage.getItem("ripple.desk.hinted") === "1";
		} catch {}
		if (seen) return;
		const t1 = window.setTimeout(() => setHint(phone ? "Swipe the bar below or tap ‹ › to move between games" : "Drag to pan · scroll to zoom · press ? for every shortcut"), 1400);
		const t2 = window.setTimeout(() => {
			setHint(null);
			try {
				localStorage.setItem("ripple.desk.hinted", "1");
			} catch {}
		}, 7e3);
		return () => {
			window.clearTimeout(t1);
			window.clearTimeout(t2);
		};
	}, [
		phone,
		test,
		film
	]);
	const close = (id) => {
		setLeaving((s) => new Set(s).add(id));
		window.setTimeout(() => {
			dispatch({
				t: "close",
				id
			});
			setLeaving((s) => {
				const n = new Set(s);
				n.delete(id);
				return n;
			});
		}, reduced() ? 0 : 240);
	};
	const gotoWs = (i) => {
		dispatch({
			t: "goto",
			ws: i + 1
		});
		dispatch({
			t: "view",
			to: phone ? "window" : "workspace"
		});
	};
	const gotoWsById = (0, import_react.useCallback)((wsId) => {
		const idx = boardRef.current.workspaces.findIndex((w) => w.id === wsId);
		if (idx >= 0) {
			dispatch({
				t: "goto",
				ws: idx + 1
			});
			dispatch({
				t: "view",
				to: phone ? "window" : "workspace"
			});
		}
	}, [dispatch, phone]);
	const switchBoard = (id) => {
		if (id !== board.id) location.href = boardHref(id);
	};
	const nWin = Object.keys(board.windows).length;
	const idx = Math.max(0, pager.indexOf(ws.focus ?? ""));
	const swipe = useSwipe((d) => step(d));
	const focusTitle = ws.focus ? board.windows[ws.focus]?.title ?? "" : "";
	const themeName = THEMES.find((t) => t.id === theme).name;
	const focusWin = ws.focus ? board.windows[ws.focus] : Object.values(board.windows).find((w) => ws.order.includes(w.id));
	const { room, state: rs } = useRoom(board.id, { hq: hasHq || board.id === "hq" });
	const [invite, setInvite] = (0, import_react.useState)(false);
	const [jarvis, connect] = (0, import_react.useState)("");
	const [camOn, setCamOn] = (0, import_react.useState)(false);
	const camActions = (0, import_react.useMemo)(() => {
		const set = (c) => {
			tween.current = null;
			cam.current = c;
			boardRef.current = {
				...boardRef.current,
				camera: c
			};
			dirty.current = true;
			persist();
		};
		return {
			pan: (dx, dy) => {
				const c = cam.current;
				set({
					...c,
					x: c.x - dx / c.zoom,
					y: c.y - dy / c.zoom
				});
			},
			zoom: (factor, clientX, clientY) => {
				const r = host.current.getBoundingClientRect();
				set(zoomAt(cam.current, factor, clientX - r.left, clientY - r.top));
			},
			focus: (id) => dispatch({
				t: "focus",
				to: { id }
			}),
			presence: (at) => room.cursor(at)
		};
	}, [
		dispatch,
		persist,
		room
	]);
	(0, import_react.useEffect)(() => {
		room.where({ focusedNodeId: ws.focus ?? null });
	}, [room, ws.focus]);
	const [following, setFollowing] = useFollow(rs, (0, import_react.useCallback)((w) => {
		const id = w.focusedNodeId;
		if (id && boardRef.current.windows[id] && activeWorkspace(boardRef.current).focus !== id) dispatch({
			t: "focus",
			to: { id }
		});
	}, [dispatch]));
	const phoneHqView = phone && hasHq && typeof focusWin?.props?.hqView === "string" ? focusWin.props.hqView : null;
	const phoneTakuView = phone && hasTaku && typeof focusWin?.props?.takuView === "string" ? focusWin.props.takuView : null;
	const wsWindows = ws.order.map((id) => board.windows[id]).filter((w) => Boolean(w));
	const expandCanvas = (0, import_react.useCallback)(() => {
		setWidget(false);
		dispatch({
			t: "view",
			to: "overview"
		});
	}, [dispatch]);
	const summonOrbitals = (0, import_react.useCallback)(() => {
		setWidget(false);
		dispatch({
			t: "goto",
			ws: 1
		});
		dispatch({
			t: "focus",
			to: { id: "taku-orbitals" }
		});
		dispatch({
			t: "view",
			to: phone ? "window" : "workspace"
		});
	}, [dispatch, phone]);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(HqProvider, {
		active: hasHq,
		gotoWorkspace: gotoWsById,
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(TakuProvider, {
			expandCanvas,
			summonOrbitals,
			gotoWorkspace: gotoWsById,
			openWidget: () => setWidget(true),
			children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "dk",
				ref: host,
				"data-testid": "desk",
				"data-board": board.id,
				"data-theme": theme,
				"data-phone": phone ? "1" : "0",
				children: [
					widget && hasTaku && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(TakuWidget, { onExpand: () => setWidget(false) }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("canvas", {
						className: "dk-tiles",
						ref: canvas,
						"data-testid": "desk-tiles"
					}),
					phoneHqView && focusWin ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("main", {
						className: "hq-phone-stage",
						"data-chrome": true,
						"data-scroll": true,
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "hq-phone-tabs",
							role: "tablist",
							"aria-label": "HQ workspaces",
							children: board.workspaces.map((w, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								role: "tab",
								"aria-selected": w.id === board.active,
								className: `hq-chip${w.id === board.active ? " is-on" : ""}`,
								onClick: () => gotoWs(i),
								children: w.name
							}, w.id))
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "hq-phone-body",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(WindowBody, {
								win: focusWin,
								bus
							})
						})]
					}) : phoneTakuView && focusWin ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("main", {
						className: "hq-phone-stage is-taku-mobile",
						"data-chrome": true,
						"data-scroll": true,
						"data-testid": "taku-phone-stage",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "hq-phone-tabs",
								role: "tablist",
								"aria-label": "Taku workspaces",
								children: board.workspaces.map((w, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									role: "tab",
									"aria-selected": w.id === board.active,
									className: `hq-chip${w.id === board.active ? " is-on" : ""}`,
									onClick: () => gotoWs(i),
									children: w.name
								}, w.id))
							}),
							wsWindows.length > 1 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "tk-phone-win-bar",
								role: "tablist",
								"aria-label": "Workspace windows",
								children: wsWindows.map((w) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									role: "tab",
									"aria-selected": w.id === focusWin.id,
									className: `tk-pill-btn${w.id === focusWin.id ? " is-on" : ""}`,
									onClick: () => focusOn(w.id),
									children: w.title.split(" · ")[0]
								}, w.id))
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "hq-phone-body",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(WindowBody, {
									win: focusWin,
									bus,
									compact: true
								})
							})
						]
					}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "dk-world",
						ref: world,
						children: placements.map(({ ws: w, placements: ps }) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
							className: `dk-ws${w.id === board.active ? " is-active" : ""}`,
							"data-ws": w.id,
							"data-kind": w.kind,
							style: {
								left: w.frame.x,
								top: w.frame.y,
								width: w.frame.w,
								height: w.frame.h
							},
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", {
								className: "dk-ws-title",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: w.name }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { children: w.kind }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: w.layout })
								]
							}), ps.map((p, n) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(WindowView, {
								bus,
								p,
								n,
								win: board.windows[p.id],
								telemetry: states.get(p.id),
								leaving: leaving.has(p.id),
								focused: w.id === board.active && w.focus === p.id,
								offset: w.frame,
								onClose: () => close(p.id),
								onFocus: () => dispatch({
									t: "focus",
									to: { id: p.id }
								})
							}, p.id))]
						}, w.id))
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", {
						className: "dk-top",
						ref: topEl,
						"data-chrome": true,
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "dk-brand",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", {
									className: "dk-orb",
									"aria-hidden": true
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "dk-brand-t",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
										title: board.id,
										children: board.name
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { children: [
										nWin,
										" windows · ",
										board.workspaces.length,
										" workspaces · live, nothing is a recording"
									] })]
								})]
							}),
							!phone && board.workspaces.length > 1 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Segmented, {
								label: "Workspace",
								value: board.active,
								onChange: (id) => gotoWs(board.workspaces.findIndex((w) => w.id === id)),
								options: board.workspaces.map((w) => ({
									id: w.id,
									label: w.name,
									testid: `ws-${w.id}`
								}))
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "dk-top-r",
								children: [
									!phone && boardList.length > 1 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Menu, {
										label: "Boards",
										align: "end",
										width: hasTaku ? 94 : 140,
										head: "Switch board",
										trigger: "Boards",
										items: boardList.map((b) => ({
											id: b.id,
											label: b.name,
											hint: b.id,
											active: b.id === board.id
										})),
										onPick: switchBoard
									}),
									!phone && hasTaku && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Button, {
										"data-testid": "toggle-widget",
										title: "Standalone Taku Home Widget",
										onClick: () => setWidget((v) => !v),
										children: widget ? "Canvas" : "Widget"
									}),
									!phone && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Menu, {
											label: "Layout",
											align: "end",
											width: hasTaku ? 116 : 150,
											head: "Tiling layout",
											trigger: hasTaku ? ws.layout : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: ["Layout · ", ws.layout] }),
											items: LAYOUTS.map((l) => ({
												id: l,
												label: l,
												active: l === ws.layout
											})),
											onPick: (l) => dispatch({
												t: "layout",
												to: l
											})
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Button, {
											"data-testid": "overview",
											title: "Alt+O",
											onClick: () => dispatch({
												t: "view",
												to: "overview"
											}),
											children: "Overview"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Button, {
											title: "Alt+F",
											onClick: () => dispatch({
												t: "view",
												to: "window"
											}),
											children: hasTaku ? "Fit" : "Fit window"
										})
									] }),
									!phone && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Button, {
										"data-testid": "toggle-cam3d",
										on: camOn,
										"aria-pressed": camOn,
										title: "Hand tracking with your webcam (experimental)",
										onClick: () => setCamOn((v) => !v),
										children: "Cam 3D"
									}),
									!phone && location.hostname === "127.0.0.1" && !jarvis && window.top === window && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Button, {
										onClick: () => {
											const key = prompt("Local Jarvis token");
											if (key && /^[a-f0-9]{64}$/.test(key)) connect(key);
										},
										children: "Rift"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)(StatusPill, {
										state: saveState,
										testid: "save"
									}),
									!phone && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Menu, {
										label: "Look",
										align: "end",
										width: hasTaku ? 116 : 136,
										head: "Look",
										trigger: themeName,
										items: THEMES.map((t) => ({
											id: t.id,
											label: t.name,
											hint: t.id.toUpperCase(),
											active: t.id === theme
										})),
										onPick: (t) => setTheme(t)
									}),
									!phone && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconButton, {
										label: "Shortcuts",
										onClick: () => setHelp(true),
										children: "?"
									}),
									phone && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Menu, {
										label: "More",
										bare: true,
										align: "end",
										trigger: "⋯",
										width: 40,
										items: [
											...board.workspaces.length > 1 ? board.workspaces.map((w, i) => ({
												id: `ws${i}`,
												label: `Go to ${w.name}`,
												hint: w.kind,
												active: w.id === board.active
											})) : [],
											...boardList.length > 1 ? boardList.filter((b) => b.id !== board.id).slice(0, 6).map((b) => ({
												id: `bd:${b.id}`,
												label: `Board · ${b.name}`,
												hint: b.id
											})) : [],
											{
												id: "fit",
												label: "Fit this window"
											},
											{
												id: "overview",
												label: "See everything"
											},
											{
												id: "layout",
												label: "Next layout",
												hint: ws.layout
											},
											...hasTaku ? [{
												id: "widget",
												label: "Home Widget Mode"
											}] : [],
											{
												id: "cam",
												label: camOn ? "Turn Cam 3D off" : "Cam 3D",
												hint: "webcam"
											},
											{
												id: "look",
												label: `Look · ${themeName}`,
												hint: "A B C T"
											},
											{
												id: "help",
												label: "Help"
											}
										],
										onPick: (id) => {
											if (id.startsWith("ws")) gotoWs(Number(id.slice(2)));
											else if (id.startsWith("bd:")) switchBoard(id.slice(3));
											else if (id === "fit") dispatch({
												t: "view",
												to: "window"
											});
											else if (id === "overview") dispatch({
												t: "view",
												to: "overview"
											});
											else if (id === "layout") dispatch({
												t: "layout",
												to: "next"
											});
											else if (id === "widget") setWidget(true);
											else if (id === "cam") setCamOn((v) => !v);
											else if (id === "look") setTheme(THEMES[(THEMES.findIndex((t) => t.id === theme) + 1) % THEMES.length].id);
											else setHelp(true);
										}
									})
								]
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "dk-bottom",
						ref: botEl,
						children: [
							hint && !phoneTakuView && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "dk-hint",
								role: "status",
								"data-chrome": true,
								children: hint
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(VoiceRibbon, { s: voice }),
							phone && !phoneTakuView && pager.length > 1 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("nav", {
								className: "dk-pager",
								"data-chrome": true,
								"aria-label": "Windows",
								...swipe,
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconButton, {
										label: "Previous window",
										onClick: () => step(-1),
										children: "‹"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "dk-pager-mid",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: focusTitle.replace(/^Pretotype \W*\s*/i, "") }, focusTitle), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											"aria-hidden": true,
											children: pager.map((id, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { className: i === idx ? "is-on" : "" }, id))
										})]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconButton, {
										label: "Next window",
										onClick: () => step(1),
										children: "›"
									})
								]
							}),
							demoIds.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(DemoDock, {
								bus,
								ids: demoIds
							}),
							rs.enabled && !phoneTakuView && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
								className: "dk-room",
								"data-chrome": true,
								"data-scroll": true,
								"aria-label": "Room",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(PresenceBar, {
									room,
									state: rs,
									following,
									onFollow: setFollowing,
									onInvite: () => setInvite(true)
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RoomStrip, {
									room,
									state: rs
								})]
							})
						]
					}),
					rs.enabled && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RemoteCursors, {
						room,
						state: rs
					}),
					jarvis && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_react.Suspense, {
						fallback: null,
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Rift, {
							world: world.current,
							left: ws.frame.x,
							top: Math.max(...board.workspaces.map((w) => w.frame.y + w.frame.h)) + 48,
							token: jarvis,
							disconnect: () => {
								setCamOn(false);
								connect("");
							}
						})
					}),
					camOn && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_react.Suspense, {
						fallback: null,
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CameraOverlay, {
							token: jarvis,
							desk: camActions,
							onClose: () => setCamOn(false)
						})
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						"data-chrome": true,
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(InviteSheet, {
							room,
							open: invite,
							onClose: () => setInvite(false)
						})
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Sheet, {
						open: help,
						onClose: () => setHelp(false),
						title: "Move around the desk",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(HelpBody, { phone })
					})
				]
			})
		})
	});
}
function HelpBody({ phone }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "dk-help",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "dk-help-lede",
			children: "A desk is a board of windows you can tile, zoom and save. Everything here is live and every change is saved to the board."
		}), (phone ? [["Touch", [
			["Drag", "pan the canvas"],
			["Pinch", "zoom"],
			["‹ ›", "next / previous game"],
			["⋯ → See everything", "zoom out to all windows"]
		]], ["The dock", [
			["Play / Pause", "all games together"],
			["1× 5× 25×", "game speed"],
			["More", "jump era, unlock, reset"]
		]]] : [
			["Look around", [
				["Drag", "pan"],
				["Scroll / pinch", "zoom"],
				["Alt+O", "overview"],
				["Alt+F", "fit window"],
				["Alt+W", "fit workspace"]
			]],
			["Windows", [
				["Alt+H J K L", "focus"],
				["Alt+Shift+H J K L", "move"],
				["Alt+Ctrl+H J K L", "resize"],
				["Alt+Enter", "make master"],
				["Alt+Shift+Q", "close"]
			]],
			["Workspaces", [
				["Alt+1…9", "go to"],
				["Alt+Shift+1…9", "send window to"],
				["Alt+[  Alt+]", "previous / next"],
				["Alt+T", "next layout"]
			]]
		]).map(([h, items]) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { children: h }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dl", { children: items.map(([k, v]) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", { children: k.includes("+") ? k.split("+").map((x) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Kbd, { children: x }, x)) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Kbd, { children: k }) }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dd", { children: v })] }, k)) })] }, h))]
	});
}
/** Horizontal swipe on an element: a quick sideways flick steps by ±1. */
function useSwipe(on) {
	const s = (0, import_react.useRef)(null);
	return {
		onPointerDown: (e) => {
			s.current = {
				x: e.clientX,
				y: e.clientY
			};
		},
		onPointerUp: (e) => {
			const a = s.current;
			s.current = null;
			if (!a) return;
			const dx = e.clientX - a.x, dy = e.clientY - a.y;
			if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 1.4) on(dx < 0 ? 1 : -1);
		}
	};
}
function findPlacement(b, id) {
	for (const { placements } of resolve(b)) {
		const p = placements.find((x) => x.id === id);
		if (p) return p;
	}
}
var GLYPH = {
	web: "◈",
	note: "✎",
	markdown: "¶",
	code: "{ }",
	repo: "⑂",
	dzi: "◩",
	video: "▶",
	image: "▣",
	audio: "♪",
	glb: "⬡",
	pdf: "❏"
};
function WindowView({ p, n, win, bus, telemetry, leaving, focused, offset, onClose, onFocus }) {
	const r = p.rect;
	const demo = !!win.props?.demo;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", {
		className: `dk-win${focused ? " is-focus" : ""}${p.visible ? "" : " is-hidden"}${p.titlebarOnly ? " is-bar" : ""}${leaving ? " is-leaving" : ""}`,
		"data-win": win.id,
		"data-kind": win.kind,
		style: {
			left: r.x - offset.x,
			top: r.y - offset.y,
			width: r.w,
			height: r.h,
			["--i"]: n
		},
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", {
			className: "dk-win-bar",
			onPointerDown: onFocus,
			"data-chrome": true,
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "dk-win-glyph",
					"aria-hidden": true,
					children: GLYPH[win.kind] ?? "◇"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
					className: "dk-win-title",
					children: [p.tab ? `${p.tab.index + 1}/${p.tab.count} ` : "", win.title]
				}),
				demo && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(WinTelemetry, { s: telemetry }),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					className: "dk-win-x",
					"aria-label": `close ${win.title}`,
					onPointerDown: (e) => e.stopPropagation(),
					onClick: onClose,
					children: "×"
				})
			]
		}), !p.titlebarOnly && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "dk-win-body",
			children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(WindowBody, {
				win,
				bus,
				src: win.src ? srcOf(win.src) : void 0
			})
		})]
	});
}
/** Same-origin media cannot carry a header (video/img/iframe): they take the token in the query. */
var srcOf = (s) => withT(s);
// src/desk/surfaceSync.ts
var PR_URL = /^https:\/\/github\.com\/([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)\/pull\/(\d+)(?:[/?#]\S*)?$/;
var PR_ID = /^pr:([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)#(\d+)$/;
var SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9_:.-]{0,199}$/;
var CARD = /^t_[0-9a-f]{4,32}$/;
var HTTP_URL = /^https?:\/\/[^\s<>"'\\]{1,1990}$/;
/** z0live focus -> the HQ stage's `focus_card` target, most specific first. */
function stageTarget(state) {
	const pr = state.pr_url ? PR_URL.exec(state.pr_url) : null;
	if (pr) return `pr:${pr[1]}#${pr[2]}`;
	if (state.thread_id && SAFE_ID.test(state.thread_id)) return CARD.test(state.thread_id) ? `card:${state.thread_id}` : `thread:${state.thread_id}`;
	if (state.artifact_url && HTTP_URL.test(state.artifact_url)) return `artifact:${state.artifact_url}`;
	if (state.board && CARD.test(state.board)) return `card:${state.board}`;
	return null;
}
/** HQ stage spotlight -> canonical attention fields (no surface/updated_at/actor: z0live stamps those). */
function focusFromStage(detail) {
	if (typeof detail !== "object" || detail === null) return null;
	const d = detail;
	if (typeof d.id !== "string") return null;
	const out = {};
	const [prefix, ...rest] = d.id.split(":");
	const value = rest.join(":");
	const pr = PR_ID.exec(d.id);
	if (pr) {
		out.pr_url = `https://github.com/${pr[1]}/pull/${pr[2]}`;
		out.repo = pr[1];
	} else if (typeof d.url === "string" && PR_URL.test(d.url)) {
		out.pr_url = d.url;
		out.repo = PR_URL.exec(d.url)[1];
	} else if ((prefix === "card" || prefix === "thread") && SAFE_ID.test(value)) out.thread_id = value;
	else if (prefix === "artifact" && HTTP_URL.test(value)) out.artifact_url = value;
	if (!out.artifact_url && !out.pr_url && typeof d.url === "string" && HTTP_URL.test(d.url)) out.artifact_url = d.url;
	if (Object.keys(out).length === 0) return null;
	if (typeof d.title === "string" && d.title.trim()) out.title = d.title.trim().replace(/\s+/g, " ").slice(0, 200);
	return out;
}
/** Incremental SSE parser: feed text chunks, get whole frames. */
function sseParser(onFrame) {
	let buffer = "";
	return (chunk) => {
		buffer += chunk.replace(/\r\n?/g, "\n");
		let cut;
		while ((cut = buffer.indexOf("\n\n")) >= 0) {
			const block = buffer.slice(0, cut);
			buffer = buffer.slice(cut + 2);
			let event = "message";
			let id;
			const data = [];
			for (const line of block.split("\n")) {
				if (!line || line.startsWith(":")) continue;
				const colon = line.indexOf(":");
				const field = colon < 0 ? line : line.slice(0, colon);
				const value = colon < 0 ? "" : line.slice(colon + 1).replace(/^ /, "");
				if (field === "event") event = value;
				else if (field === "data") data.push(value);
				else if (field === "id") id = value;
			}
			if (data.length) onFrame({
				...id !== void 0 ? { id } : {},
				event,
				data: data.join("\n")
			});
		}
	};
}
function isEvent(v) {
	if (typeof v !== "object" || v === null) return false;
	const e = v;
	return typeof e.id === "number" && (e.kind === "cast" || e.kind === "focus") && typeof e.state === "object" && e.state !== null && e.state.surface === e.target;
}
/** Start the bridge. Reconnects with backoff and resumes from the last event id; stops on 401/403. */
function startSurfaceSync(o) {
	const win = o.win ?? window;
	const fetcher = o.fetcher ?? ((input, init) => fetch(input, init));
	const headers = { authorization: `Bearer ${o.token}` };
	let stopped = false;
	let controller = null;
	let last = null;
	let published = "";
	let pending = null;
	let markReady = () => {};
	const ready = new Promise((r) => {
		markReady = r;
	});
	const publish = (focus) => {
		const body = JSON.stringify({
			surface: "ripple",
			...focus
		});
		if (body === published) return;
		published = body;
		fetcher(`${o.origin}/v1/surface/focus`, {
			method: "POST",
			headers: {
				...headers,
				"content-type": "application/json"
			},
			body
		}).then((r) => {
			if (!r.ok) published = "";
		}).catch(() => {
			published = "";
		});
	};
	const onStage = (e) => {
		const focus = focusFromStage(e.detail);
		if (!focus || stopped) return;
		if (pending) clearTimeout(pending);
		pending = setTimeout(() => {
			pending = null;
			publish(focus);
		}, o.debounceMs ?? 150);
	};
	win.addEventListener("ripple:stage-focus", onStage);
	const apply = (event) => {
		if (event.kind !== "cast" || event.target !== "ripple") return;
		const target = stageTarget(event.state);
		if (!target) return;
		const echo = focusFromStage({
			id: target,
			kind: target.split(":")[0],
			title: event.state.title,
			url: event.state.pr_url
		});
		if (echo) published = JSON.stringify({
			surface: "ripple",
			...echo
		});
		win.dispatchEvent(new CustomEvent("ripple:voice-command", { detail: {
			verb: "focus_card",
			target,
			source: "z0live"
		} }));
		o.onCast?.(target, event);
	};
	(async () => {
		let backoff = 500;
		while (!stopped) {
			controller = new AbortController();
			try {
				const res = await fetcher(`${o.origin}/v1/surface/stream?surface=ripple`, {
					headers: {
						...headers,
						...last !== null ? { "last-event-id": String(last) } : {}
					},
					signal: controller.signal
				});
				if (res.status === 401 || res.status === 403) break;
				if (!res.ok || !res.body) throw new Error(`stream ${res.status}`);
				backoff = 500;
				const reader = res.body.getReader();
				const decoder = new TextDecoder();
				const feed = sseParser((frame) => {
					if (frame.id && /^\d+$/.test(frame.id)) last = Number(frame.id);
					let data;
					try {
						data = JSON.parse(frame.data);
					} catch {
						return;
					}
					if (frame.event === "focus" && !isEvent(data)) {
						markReady();
						return;
					}
					if (isEvent(data)) apply(data);
				});
				for (;;) {
					const { done, value } = await reader.read();
					if (done) break;
					const text = decoder.decode(value, { stream: true });
					if (text.includes(": z0live surface connected")) markReady();
					feed(text);
				}
			} catch {
				if (stopped) break;
			}
			if (stopped) break;
			await new Promise((r) => setTimeout(r, backoff));
			backoff = Math.min(backoff * 2, 15e3);
		}
	})();
	return {
		ready,
		stop() {
			stopped = true;
			controller?.abort();
			if (pending) clearTimeout(pending);
			win.removeEventListener("ripple:stage-focus", onStage);
		}
	};
}
var TOKEN_KEY = "ripple.z0live.token";
var ORIGIN_KEY = "ripple.z0live.origin";
/**
* Bridge config: `?z0live=<https origin>` and `#z0token=<device token>` (stored once, then removed from the URL),
* else what an earlier visit stored. Null when unpaired: the Desk works exactly as before.
*/
function readConfig(loc, storage, strip) {
	const q = new URLSearchParams(loc.search);
	const hash = new URLSearchParams(loc.hash.replace(/^#/, ""));
	const fromHash = hash.get("z0token");
	try {
		const originParam = q.get("z0live");
		if (originParam) {
			const u = new URL(originParam);
			if (u.protocol === "https:" || u.hostname === "127.0.0.1" || u.hostname === "localhost") storage.setItem(ORIGIN_KEY, u.origin);
		}
		if (fromHash && /^[\x21-\x7e]{8,512}$/.test(fromHash)) {
			storage.setItem(TOKEN_KEY, fromHash);
			hash.delete("z0token");
			strip?.(hash.toString());
		}
		const origin = storage.getItem(ORIGIN_KEY);
		const token = storage.getItem(TOKEN_KEY);
		return origin && token ? {
			origin,
			token
		} : null;
	} catch {
		return null;
	}
}
/** Desk boot hook: start the bridge when paired. Returns the handle (or null) so tests can stop it. */
function installSurfaceSync() {
	const config = readConfig(location, localStorage, (rest) => history.replaceState(history.state, "", location.pathname + location.search + (rest ? `#${rest}` : "")));
	return config ? startSurfaceSync(config) : null;
}
// src/desk/boot.tsx
/**
* The spatial desk page: `/?mode=desk&board=<id>#t=<token>`. No Loro room, no relay: a board is its owner's desk,
* stored on the server that serves it (token-guarded) or, off the server, in localStorage.
*   ?board=<id>   which board (default pretotypes; unknown ids that have a seed are created from it)
*   ?test=1       exposes window.__desk for the specs
*   ?z0live=<origin>#z0token=<device token>   pair with z0live Cast / Follow Me (surfaceSync.ts; stored once)
*/
async function mountDesk(root) {
	installSurfaceSync();
	initToken();
	const q = new URLSearchParams(location.search);
	const want = q.get("board");
	if (want && (want === "physics" || await isDataBoard(want))) {
		const { BoardApp } = await __vitePreload(async () => {
			const { BoardApp } = await import("./BoardApp-CnhDu-Hi.js");
			return { BoardApp };
		}, __vite__mapDeps([10,1,2,3,4,5,11,12,13]));
		(0, import_client.createRoot)(root).render(/* @__PURE__ */ (0, import_jsx_runtime.jsx)(BoardApp, {
			boardId: want,
			test: q.has("test")
		}));
		return;
	}
	const store = await pickStore();
	const board = await openBoard(store, q.get("board") ?? "pretotypes");
	if (isHqBoard(board) && q.get("view") !== "windows") {
		const { AttentionStage } = await __vitePreload(async () => {
			const { AttentionStage } = await import("./Stage-BAdyT7wH.js");
			return { AttentionStage };
		}, __vite__mapDeps([14,1,2,15]));
		const theme = pickTheme(board.id);
		(0, import_client.createRoot)(root).render(/* @__PURE__ */ (0, import_jsx_runtime.jsx)(AttentionStage, {
			boardId: board.id,
			boardName: board.name,
			theme: theme === "taku" ? "a" : theme
		}));
		return;
	}
	(0, import_client.createRoot)(root).render(/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Desk, {
		initial: board,
		store,
		test: q.has("test"),
		film: q.has("film")
	}));
}
/** Does GET /api/boards/:id hold something the board engine can draw (board/1 or a shimmed legacy snapshot)? Window-layout boards say no. */
async function isDataBoard(id) {
	try {
		const r = await fetch(withT(`/api/boards/${encodeURIComponent(id)}`), { cache: "no-store" });
		if (r.status === 401) return true;
		if (!r.ok) return false;
		const j = await r.json();
		return toBoard(j?.snapshot ?? j, id) !== null;
	} catch {
		return false;
	}
}
/** An HQ board is one whose windows render live HQ views; those open on the attention stage (`?view=windows` = tiled desk). */
function isHqBoard(board) {
	return Object.values(board.windows).some((w) => typeof w.props?.hqView === "string");
}
export { connectStageVoice as _, fmtCell as a, raw$1 as c, InviteSheet as d, PresenceBar as f, useRoom as g, useFollow as h, evidenceOf as i, sortRows as l, RoomStrip as m, mountDesk, HAND_POINTER_ID as n, numOf as o, RemoteCursors as p, toBoard as r, provOf as s, HAND_3D_EVENT as t, srcOf$1 as u, prRef as v };
