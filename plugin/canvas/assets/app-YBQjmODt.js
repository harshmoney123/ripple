import { r as __toESM } from "./rolldown-runtime-nwr4M8im.js";
import "./modulepreload-polyfill-DIeKMq_K.js";
import { c as frameUrl, f as require_jsx_runtime, h as require_react, l as paneId, n as extractToken, p as require_client, s as canvasId, u as parseFrameRequest } from "./auth-CS1Z3fw7.js";
// src/host/core.ts
/**
* Ripple's layout core: which panes show a doc, and what a pane's requests do. No DOM, no
* framework, no host import: a host adapter implements `Host` and forwards its panes' messages
* to `receive`. The Hermes Desktop plugin, the web app shell and (later) Dash are such adapters.
*
*   widget      a small pane beside the chat: `ripple:<doc>:1`
*   split       more widgets on the same doc, each below the last: `ripple:<doc>:<n>`
*   fullscreen  the canvas you talk to, in the host's main area: `ripple:<doc>`; the host's own
*               chrome and Ripple's widgets are put away while it is open and come back when it
*               closes
*
* Every pane frames the same room, so an edit in one shows in all of them; nothing here copies
* state between panes.
*/
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_client = require_client();
function createCore(host, doc) {
	const panes = /* @__PURE__ */ new Map();
	const shown = /* @__PURE__ */ new Map();
	const listeners = /* @__PURE__ */ new Set();
	let micBy = null;
	const changed = () => {
		for (const f of listeners) f();
	};
	/** Widgets put away while the fullscreen canvas is open; they come back, in order, when it closes. */
	let parked = [];
	const widgets = () => [...panes.values()].filter((p) => p.mode === "widget");
	const nextN = () => Math.max(0, ...[...widgets(), ...parked].map((p) => Number(p.id.split(":").pop()))) + 1;
	const show = (p) => {
		panes.set(p.id, p);
		host.open(p);
		changed();
		return p.id;
	};
	function openWidget(focus) {
		const same = widgets().find((p) => p.focus === focus);
		if (same) {
			host.open(same);
			return same.id;
		}
		if (widgets().length === 0) return show({
			id: paneId(doc, nextN()),
			mode: "widget",
			focus,
			dock: { edge: "right" }
		});
		return split(focus);
	}
	function split(focus) {
		const ws = widgets();
		if (ws.length === 0) return openWidget(focus);
		if (ws.length >= 6) {
			host.notify(`Ripple shows at most 6 widgets`);
			return null;
		}
		return show({
			id: paneId(doc, nextN()),
			mode: "widget",
			focus,
			dock: {
				edge: "bottom",
				after: ws.at(-1).id
			}
		});
	}
	function setFullscreen(on) {
		const id = canvasId(doc);
		if (on === panes.has(id)) {
			if (on) host.open(panes.get(id));
			return;
		}
		if (!on) return close(id);
		const ws = widgets();
		for (const p of ws) close(p.id);
		parked = ws;
		show({
			id,
			mode: "canvas",
			dock: { edge: "right" }
		});
		host.fullscreen(true);
	}
	/** The pane is gone: the user closed it, the host tore it down, or Ripple asked. Idempotent. */
	function close(id) {
		const p = panes.get(id);
		if (!p) return;
		panes.delete(id);
		shown.delete(id);
		if (micBy?.pane === id) {
			micBy = null;
			host.mic.stop().catch(() => {});
		}
		host.close(id);
		if (p.mode === "canvas") {
			host.fullscreen(false);
			for (const w of parked.splice(0)) if (!panes.has(w.id)) show(w);
		}
		changed();
	}
	function closeAll() {
		for (const id of [...panes.keys()]) close(id);
	}
	/** A host-observed visibility change (tab switched away, zone minimized, zero size). */
	function visible(id, on) {
		if (!panes.has(id) || shown.get(id) === on) return;
		shown.set(id, on);
		host.post(id, {
			ripple: "visible",
			on
		});
	}
	async function mic(pane, op, id) {
		const reply = (m) => host.post(pane, {
			ripple: "heard",
			id,
			...m
		});
		if (op === "start") {
			if (micBy) return reply({ error: "the mic is in use by another Ripple pane" });
			micBy = {
				pane,
				id
			};
			try {
				await host.mic.start();
			} catch (e) {
				micBy = null;
				reply({ error: msg(e) });
			}
			return;
		}
		if (micBy?.pane !== pane || micBy.id !== id) return reply({ error: "not listening" });
		micBy = null;
		try {
			reply({ text: await host.mic.stop() });
		} catch (e) {
			reply({ error: msg(e) });
		}
	}
	/** One message from a pane's canvas. Unknown panes and malformed messages are dropped. */
	async function receive(from, raw) {
		const pane = panes.get(from);
		const m = parseFrameRequest(raw);
		if (!pane || !m) return;
		switch (m.ripple) {
			case "close": return close(from);
			case "resolved":
				if (pane.mode === "widget") close(from);
				return;
			case "split":
				split(m.focus);
				return;
			case "fullscreen": return setFullscreen(m.on);
			case "mic": return mic(from, m.op, m.id);
			case "save":
				if (!await host.files.save(m.name, m.text)) host.notify(`Ripple could not save ${m.name}`);
				return;
			case "notify": return host.notify(m.text);
		}
	}
	return {
		doc,
		panes: () => [...panes.values()],
		isFullscreen: () => panes.has(canvasId(doc)),
		openWidget,
		split,
		setFullscreen,
		close,
		closeAll,
		visible,
		receive,
		subscribe(f) {
			listeners.add(f);
			return () => {
				listeners.delete(f);
			};
		}
	};
}
var msg = (e) => String(e?.message ?? e).slice(0, 280) || "failed";
// src/hosts/web.tsx
/**
* Ripple's web app host (`/app.html#t=<token>` on the canvas server): the same widget → split →
* fullscreen modes as the Hermes Desktop half, in a plain browser tab, phone included.
*
* It is the `Host` (../host/core.ts) on the DOM: a header and a left rail as its own chrome, the main
* area, and a column of docked widgets on the right (a row at the bottom on narrow screens). Every
* pane frames the same canvas page, so they share one room. The mic is the browser's speech
* recognition, run here in the top page; frames never get it.
*/
var import_jsx_runtime = require_jsx_runtime();
var q = new URLSearchParams(location.search);
var found = extractToken(location.href);
var token = found.token || sessionStorage.getItem("ripple-token") || "";
if (found.token) {
	sessionStorage.setItem("ripple-token", found.token);
	history.replaceState(null, "", found.clean);
}
var test = q.has("test");
var rec = null;
var chrome = {
	hidden: false,
	listeners: /* @__PURE__ */ new Set()
};
var setChrome = (hidden) => {
	chrome.hidden = hidden;
	for (const f of chrome.listeners) f();
};
var frames = /* @__PURE__ */ new Map();
var toasts = [];
var toastListeners = /* @__PURE__ */ new Set();
var webHost = {
	open: () => {},
	close: () => {},
	fullscreen: setChrome,
	mic: {
		async start() {
			const W = window;
			const SR = W.SpeechRecognition ?? W.webkitSpeechRecognition;
			if (!SR) throw new Error("this browser has no speech recognition; type instead");
			const r = new SR();
			r.interimResults = false;
			r.continuous = true;
			const said = [];
			let end;
			const ended = new Promise((res) => end = res);
			r.onresult = (e) => {
				said.length = 0;
				for (const res of Array.from(e.results)) said.push(res[0].transcript);
			};
			r.onerror = () => end();
			r.onend = () => end();
			rec = {
				r,
				said,
				ended
			};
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
		}
	},
	files: { async save(name, text) {
		const a = Object.assign(document.createElement("a"), {
			href: URL.createObjectURL(new Blob([text])),
			download: name
		});
		a.click();
		URL.revokeObjectURL(a.href);
		return true;
	} },
	notify(text) {
		toasts.push(text);
		for (const f of toastListeners) f();
		setTimeout(() => {
			toasts.shift();
			for (const f of toastListeners) f();
		}, 4e3);
	},
	post(id, msg) {
		frames.get(id)?.contentWindow?.postMessage(msg, location.origin);
	}
};
var S = {
	app: {
		display: "grid",
		height: "100dvh",
		gridTemplateRows: "auto 1fr",
		gridTemplateColumns: "auto 1fr auto",
		background: "var(--bg, #0e0f12)",
		color: "var(--fg, #e6e6e6)",
		font: "14px system-ui, sans-serif"
	},
	header: {
		gridColumn: "1 / -1",
		display: "flex",
		alignItems: "center",
		gap: 8,
		padding: "6px 10px",
		borderBottom: "1px solid #ffffff1a"
	},
	rail: {
		width: 160,
		padding: 10,
		borderRight: "1px solid #ffffff1a",
		fontSize: 12,
		opacity: .8
	},
	main: {
		minWidth: 0,
		minHeight: 0,
		display: "flex",
		flexDirection: "column"
	},
	dock: {
		display: "flex",
		flexDirection: "column",
		width: "min(380px, 40vw)",
		borderLeft: "1px solid #ffffff1a",
		minHeight: 0
	},
	pane: {
		flex: 1,
		display: "flex",
		flexDirection: "column",
		minHeight: 160,
		borderBottom: "1px solid #ffffff1a"
	},
	bar: {
		display: "flex",
		gap: 4,
		alignItems: "center",
		padding: "2px 6px",
		fontSize: 12
	},
	frame: {
		flex: 1,
		width: "100%",
		border: 0,
		minHeight: 0,
		display: "block"
	},
	btn: {
		font: "inherit",
		fontSize: 12,
		padding: "2px 8px",
		background: "transparent",
		color: "inherit",
		border: "1px solid #ffffff33",
		borderRadius: 4,
		cursor: "pointer"
	},
	toast: {
		position: "fixed",
		bottom: 12,
		left: "50%",
		transform: "translateX(-50%)",
		background: "#222",
		padding: "6px 12px",
		borderRadius: 6,
		fontSize: 12
	}
};
function useTick(subscribe, snap) {
	(0, import_react.useSyncExternalStore)(subscribe, snap);
}
function Frame({ core, pane }) {
	const ref = (0, import_react.useRef)(null);
	(0, import_react.useEffect)(() => {
		const el = ref.current;
		frames.set(pane.id, el);
		const onMsg = (ev) => {
			if (ev.source === el.contentWindow) core.receive(pane.id, ev.data);
		};
		addEventListener("message", onMsg);
		const ro = new ResizeObserver(([e]) => core.visible(pane.id, e.contentRect.width > 0 && e.contentRect.height > 0 && !document.hidden));
		ro.observe(el);
		const onVis = () => core.visible(pane.id, !document.hidden);
		document.addEventListener("visibilitychange", onVis);
		return () => {
			frames.delete(pane.id);
			removeEventListener("message", onMsg);
			ro.disconnect();
			document.removeEventListener("visibilitychange", onVis);
		};
	}, [core, pane.id]);
	const src = frameUrl(location.origin, token, pane.mode, {
		focus: pane.focus,
		channel: "web",
		test
	});
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("iframe", {
		ref,
		src,
		title: pane.mode === "canvas" ? "Ripple canvas" : `Ripple widget ${pane.id}`,
		style: S.frame,
		"data-ripple-pane": pane.id
	});
}
function PaneBox({ core, pane }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
		style: pane.mode === "canvas" ? {
			...S.pane,
			borderBottom: 0
		} : S.pane,
		"data-testid": "ripple-pane",
		"data-pane": pane.id,
		"data-mode": pane.mode,
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			style: S.bar,
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					style: {
						flex: 1,
						opacity: .7
					},
					children: pane.mode === "canvas" ? "Ripple · talk below" : pane.focus ? `card ${pane.focus}` : pane.id
				}),
				pane.mode === "widget" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					style: S.btn,
					onClick: () => core.split(),
					children: "Split"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					style: S.btn,
					onClick: () => core.setFullscreen(pane.mode !== "canvas"),
					children: pane.mode === "canvas" ? "Exit fullscreen" : "Fullscreen"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					style: S.btn,
					onClick: () => core.close(pane.id),
					children: "Close"
				})
			]
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Frame, {
			core,
			pane
		})]
	});
}
function Shell({ core }) {
	useTick(core.subscribe, () => core.panes().map((p) => p.id).join());
	useTick((f) => {
		chrome.listeners.add(f);
		return () => chrome.listeners.delete(f);
	}, () => chrome.hidden);
	useTick((f) => {
		toastListeners.add(f);
		return () => toastListeners.delete(f);
	}, () => toasts.join("\n"));
	const panes = core.panes();
	const canvas = panes.find((p) => p.mode === "canvas");
	const widgets = panes.filter((p) => p.mode === "widget");
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		style: S.app,
		children: [
			!chrome.hidden && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", {
				style: S.header,
				"data-testid": "web-chrome-header",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
						style: { flex: 1 },
						children: "Ripple"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						style: S.btn,
						onClick: () => core.openWidget(),
						children: "Open widget"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						style: S.btn,
						onClick: () => core.setFullscreen(true),
						children: "Fullscreen"
					})
				]
			}),
			!chrome.hidden ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("nav", {
				style: S.rail,
				"data-testid": "web-chrome-rail",
				children: [
					"Doc ",
					core.doc,
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("br", {}),
					widgets.length,
					" widget(s)"
				]
			}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("main", {
				style: S.main,
				children: canvas ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(PaneBox, {
					core,
					pane: canvas
				}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					style: {
						padding: 16,
						opacity: .6
					},
					children: "Open a widget beside this page, split it, or go fullscreen to talk to Hermes."
				})
			}),
			widgets.length > 0 && !canvas ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("aside", {
				style: S.dock,
				"data-testid": "web-dock",
				children: widgets.map((p) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(PaneBox, {
					core,
					pane: p
				}, p.id))
			}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {}),
			toasts.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				style: S.toast,
				role: "status",
				children: toasts.at(-1)
			})
		]
	});
}
function Boot() {
	const [core, setCore] = (0, import_react.useState)(null);
	const [err, setErr] = (0, import_react.useState)(null);
	(0, import_react.useEffect)(() => {
		fetch("/manifest.json").then((r) => r.json()).then((m) => {
			const c = createCore(webHost, m.session_id);
			if (test) window.__shell = c;
			setCore(c);
		}, (e) => setErr(String(e)));
	}, []);
	if (!token) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
		style: { padding: 16 },
		children: "Open the link Ripple printed (it carries the token after #t=)."
	});
	if (err) return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
		style: { padding: 16 },
		children: ["Ripple's server is not answering: ", err]
	});
	return core ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Shell, { core }) : null;
}
(0, import_client.createRoot)(document.getElementById("root")).render(/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Boot, {}));
