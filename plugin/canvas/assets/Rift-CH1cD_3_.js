import { r as __toESM } from "./rolldown-runtime-nwr4M8im.js";
import { f as require_jsx_runtime, h as require_react, m as require_react_dom } from "./auth-CS1Z3fw7.js";
import { a as rippleSequencer, i as riftIntent } from "./index-Dt98jng6.js";
import { i as riftNodes, r as request } from "./jarvis-DrtkHHXa.js";
// src/desk/cameraTracking/Rift.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_react_dom = require_react_dom();
var import_jsx_runtime = require_jsx_runtime();
function Rift({ token, disconnect, world, left, top }) {
	const [seq] = (0, import_react.useState)(() => rippleSequencer("local-desk", "studio"));
	const [state, setState] = (0, import_react.useState)();
	const [target, setTarget] = (0, import_react.useState)("");
	const [stage, setStage] = (0, import_react.useState)("work");
	const [result, setResult] = (0, import_react.useState)("");
	(0, import_react.useEffect)(() => {
		const ctrl = new AbortController();
		let timer = 0;
		async function sync() {
			try {
				setState(await (await request(token, "windows", ctrl.signal)).json());
			} catch {
				setState(void 0);
			}
			if (!ctrl.signal.aborted) timer = window.setTimeout(sync, 500);
		}
		sync();
		return () => {
			ctrl.abort();
			clearTimeout(timer);
		};
	}, [token]);
	async function send(op, arg = "") {
		try {
			const res = await request(token, "action", AbortSignal.timeout(6e3), riftIntent(seq, op, arg));
			setResult((await res.json()).ok ? `${op} sent` : `${op} refused`);
		} catch {
			setResult("Rift unavailable");
		}
	}
	const nodes = riftNodes(state?.windows ?? []);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [world && (0, import_react_dom.createPortal)(nodes.map((w, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", {
		className: "dk-win",
		"data-rift-window": w.id,
		"data-chrome": true,
		style: {
			left: left + i % 4 * 300,
			top: top + Math.floor(i / 4) * 96,
			width: 280,
			height: 78
		},
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", {
			className: "dk-win-bar",
			children: [
				w.props?.focused ? "● " : "",
				"Rift · ",
				String(w.props?.text ?? "")
			]
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
			disabled: !state?.armed,
			onClick: () => send("focus", w.id),
			children: w.title
		})]
	}, w.id)), world), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("aside", {
		"data-chrome": true,
		"data-scroll": true,
		"aria-label": "Rift",
		style: {
			position: "absolute",
			right: 16,
			top: 90,
			zIndex: 40,
			background: "#111923ee",
			color: "white",
			padding: 14,
			borderRadius: 16,
			width: 290,
			maxHeight: "55vh",
			overflow: "auto",
			pointerEvents: "auto"
		},
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
				onClick: disconnect,
				children: "Disconnect"
			}),
			" Rift · ",
			state?.ok ? state.armed ? "armed" : "disarmed" : "offline · check service and Accessibility",
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("fieldset", {
				disabled: !state?.ok || !state.armed,
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("legend", { children: "Workspaces" }),
					state?.workspaces.map((s) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						"aria-pressed": s.is_focused,
						onClick: () => send("switch", String(s.index)),
						children: s.name || s.index
					}, s.index)),
					nodes.map((w) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("article", {
						className: "dk-win-bar",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							className: "dk-win-title",
							onClick: () => send("focus", w.id),
							children: [w.props?.focused ? "● " : "", w.title]
						})
					}, w.id)),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
						"aria-label": "Window to modify",
						value: target,
						onChange: (e) => setTarget(e.target.value),
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
								value: "",
								children: "Focused OS window"
							}),
							target && !nodes.some((w) => w.id === target) && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
								value: target,
								disabled: true,
								children: "Window unavailable"
							}),
							nodes.map((w) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
								value: w.id,
								children: w.title
							}, w.id))
						]
					}),
					[
						"left",
						"right",
						"up",
						"down"
					].map((d) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						onClick: () => target ? send("move-" + d, target) : send("move", d),
						children: d
					}, d)),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						onClick: () => send("toggle-float", target),
						children: "Float"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						onClick: () => send("toggle-fullscreen", target),
						children: "Fullscreen"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "Stage · workspace and focus" }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
						"aria-label": "Stage name",
						value: stage,
						onChange: (e) => setStage(e.target.value),
						maxLength: 48
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						onClick: () => send("save", stage),
						children: "Save"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						onClick: () => send("restore", stage),
						children: "Restore"
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("output", { children: result })
		]
	})] });
}
export { Rift as default };
