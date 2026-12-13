const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/gestures-vLfyYed8.js","assets/rolldown-runtime-nwr4M8im.js"])))=>i.map(i=>d[i]);
import { r as __toESM } from "./rolldown-runtime-nwr4M8im.js";
import { f as require_jsx_runtime, h as require_react, i as setToken, o as withT } from "./auth-CS1Z3fw7.js";
import { i as rippleSequencer, r as gateEvent, t as __vitePreload } from "./index-HuTgwVX6.js";
import { a as provOf, c as srcOf, d as RemoteCursors, f as RoomStrip, h as connectStageVoice, i as numOf, l as InviteSheet, m as useRoom, n as evidenceOf, o as raw, p as useFollow, r as fmtCell, s as sortRows, t as toBoard, u as PresenceBar } from "./boot-1bZOh_Ro.js";
import { a as visible, i as lensInput, o as visibleLinks, t as ALL } from "./adapter-CXpHj5f8.js";
// src/desk/board/AtlasControls.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
/** Light buzz on press; atlas-engine's own haptic vocabulary when it loads, navigator.vibrate otherwise. */
function buzz(kind = "touch") {
	try {
		__vitePreload(() => import("./gestures-vLfyYed8.js").then((n) => n.n).then((m) => m.haptic?.(kind)), __vite__mapDeps([0,1])).catch(() => navigator.vibrate?.(8));
	} catch {
		navigator.vibrate?.(8);
	}
}
var useNarrow = (px = 900) => {
	const [n, setN] = (0, import_react.useState)(() => typeof window === "undefined" ? false : window.innerWidth < px);
	(0, import_react.useEffect)(() => {
		const f = () => setN(window.innerWidth < px);
		window.addEventListener("resize", f);
		return () => window.removeEventListener("resize", f);
	}, [px]);
	return n;
};
var Chev = () => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("svg", {
	viewBox: "0 0 10 10",
	"aria-hidden": "true",
	children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
		d: "M1.5 3.5 5 7l3.5-3.5",
		fill: "none",
		stroke: "currentColor",
		strokeWidth: "1.6",
		strokeLinecap: "round",
		strokeLinejoin: "round"
	})
});
/** `.sortbtn` trigger (mono kicker + active value + chevron) that owns an anchored `.sortmenu` popup. Tap outside / Esc dismiss. */
function SortBtn({ kicker, value, options, active, onPick, testid, dim }) {
	const [open, setOpen] = (0, import_react.useState)(false);
	const box = (0, import_react.useRef)(null);
	(0, import_react.useEffect)(() => {
		if (!open) return;
		const away = (e) => {
			if (!box.current?.contains(e.target)) setOpen(false);
		};
		const esc = (e) => {
			if (e.key === "Escape") {
				e.stopPropagation();
				setOpen(false);
			}
		};
		document.addEventListener("pointerdown", away, true);
		window.addEventListener("keydown", esc, true);
		return () => {
			document.removeEventListener("pointerdown", away, true);
			window.removeEventListener("keydown", esc, true);
		};
	}, [open]);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
		className: "bd-anchor",
		ref: box,
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
			type: "button",
			className: `sortbtn${open ? " open" : ""}${dim ? " dim" : ""}`,
			"data-testid": testid,
			"aria-haspopup": "menu",
			"aria-expanded": open,
			onClick: () => {
				buzz("touch");
				setOpen((o) => !o);
			},
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "sk",
					children: kicker
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: value }),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Chev, {})
			]
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: `sortmenu${open ? " on" : ""}`,
			role: "menu",
			"aria-hidden": !open,
			"data-testid": `${testid}-menu`,
			children: options.map((o) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
				type: "button",
				role: "menuitemradio",
				"aria-checked": o.id === active,
				tabIndex: open ? 0 : -1,
				className: o.id === active ? "on" : "",
				"data-opt": o.id,
				onClick: () => {
					buzz("select");
					onPick(o.id);
					setOpen(false);
				},
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: o.label }), o.count != null && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: o.count })]
			}, o.id))
		})]
	});
}
function Chip({ children, onClick, testid, accent }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
		type: "button",
		className: `chip bd-chip${accent ? " x" : ""}`,
		"data-testid": testid,
		onClick: () => {
			buzz("touch");
			onClick();
		},
		children
	});
}
/** Rising bottom sheet on phones (`.shm`), floating card on desktop (`.shc`). Esc / scrim / x close. */
function Sheet({ open, title, kicker, onClose, children, testid }) {
	const narrow = useNarrow();
	const [shown, setShown] = (0, import_react.useState)(false);
	(0, import_react.useLayoutEffect)(() => {
		if (open) {
			const r = requestAnimationFrame(() => setShown(true));
			return () => cancelAnimationFrame(r);
		}
		setShown(false);
	}, [open]);
	(0, import_react.useEffect)(() => {
		if (!open) return;
		const esc = (e) => {
			if (e.key === "Escape") onClose();
		};
		window.addEventListener("keydown", esc);
		return () => window.removeEventListener("keydown", esc);
	}, [open, onClose]);
	if (!open) return null;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [narrow && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: `bd-scrim${shown ? " on" : ""}`,
		onClick: onClose
	}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("aside", {
		className: `${narrow ? "shm" : "shc"} bd-sheet${shown ? " on" : ""}`,
		role: "dialog",
		"aria-label": title,
		"data-testid": testid,
		children: [
			narrow && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", {
				className: "bd-grab",
				"aria-hidden": "true"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [kicker && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", {
				className: "sk",
				children: kicker
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { children: title })] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
				type: "button",
				className: "bd-x",
				"aria-label": "Close",
				"data-testid": `${testid}-close`,
				onClick: onClose,
				children: "×"
			})] }),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "bd-sheet-body",
				children
			})
		]
	})] });
}
// src/desk/board/blocks.tsx
function Kpis({ b, onGoto }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "bd-kpis",
		"aria-label": "Key figures",
		children: b.items.map((k) => {
			const hollow = raw(k.value) == null;
			return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
				type: "button",
				className: `bd-kpi${k.tone ? ` t-${k.tone}` : ""}${hollow ? " hollow" : ""}`,
				"data-testid": "kpi",
				"data-kpi": k.id,
				disabled: !k.goto,
				onClick: () => k.goto && onGoto(k.goto),
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "sk",
						children: k.label
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: fmtCell(k.value, k.fmt) }),
					k.sub && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: k.sub })
				]
			}, k.id);
		})
	});
}
var dot = (t) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", {
	className: `bd-dot${t ? ` t-${t}` : ""}`,
	"aria-hidden": "true"
});
function RowSheet({ b, row, onClose }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Sheet, {
		open: !!row,
		title: row ? fmtCell(row.cells[b.columns[0].id]) : "",
		kicker: b.title,
		onClose,
		testid: "row-sheet",
		children: row && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("dl", {
			className: "bd-facts",
			children: [b.columns.slice(1).map((c) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "bd-fact",
				"data-prov": provOf(row.cells[c.id]),
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", { children: c.label }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("dd", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "mono",
					children: fmtCell(row.cells[c.id], c.fmt)
				}), raw(row.cells[c.id]) == null ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("em", { children: " unknown" }) : srcOf(row.cells[c.id]) ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("small", { children: [
					" ",
					provOf(row.cells[c.id]),
					" · ",
					srcOf(row.cells[c.id])
				] }) : null] })]
			}, c.id)), row.detail?.map((d) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "bd-fact",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", { children: d.label }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dd", { children: d.value })]
			}, d.label))]
		})
	});
}
/** Desktop (>=900): full sortable dense table. Phone: two-line tap-to-inspect rows, tap -> bottom sheet with every figure. */
function DataTable({ b, sort, onSort }) {
	const narrow = useNarrow(760);
	const [open, setOpen] = (0, import_react.useState)(null);
	const rows = (0, import_react.useMemo)(() => sortRows(b.rows, sort.col, sort.dir), [b.rows, sort]);
	const row = open ? b.rows.find((r) => r.id === open) ?? null : null;
	const first = b.columns[0];
	const phoneCols = b.columns.filter((c) => c.phone && c.id !== first.id).slice(0, 3);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
		className: "bd-card",
		"data-testid": `table-${b.id}`,
		"aria-label": b.title ?? b.id,
		children: [
			b.title && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h2", { children: [b.title, /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", {
				className: "mono",
				children: b.rows.length
			})] }),
			rows.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "bd-none",
				children: "Nothing here yet."
			}) : narrow ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
				className: "bd-rows",
				children: rows.map((r) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("li", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
					type: "button",
					"data-testid": "data-row",
					onClick: () => {
						buzz("touch");
						setOpen(r.id);
					},
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "l1",
						children: [dot(r.tone), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: fmtCell(r.cells[first.id]) })]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "l2",
						children: phoneCols.map((c) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: c.label }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: `mono${raw(r.cells[c.id]) == null ? " hollow" : ""}`,
							children: fmtCell(r.cells[c.id], c.fmt)
						})] }, c.id))
					})]
				}) }, r.id))
			}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "bd-scroll",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("table", {
					className: "bd-tbl",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("thead", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("tr", { children: b.columns.map((c) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
						className: c.num ? "num" : "",
						"aria-sort": sort.col === c.id ? sort.dir === "asc" ? "ascending" : "descending" : "none",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => onSort(c.id),
							children: [c.label, sort.col === c.id ? sort.dir === "asc" ? " ↑" : " ↓" : ""]
						})
					}, c.id)) }) }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("tbody", { children: rows.map((r) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("tr", {
						"data-testid": "data-row",
						className: r.tone ? `t-${r.tone}` : "",
						onClick: () => setOpen(r.id),
						children: b.columns.map((c, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
							className: `${c.num ? "num mono" : ""}${raw(r.cells[c.id]) == null ? " hollow" : ""}`,
							"data-prov": provOf(r.cells[c.id]),
							children: [i === 0 && dot(r.tone), fmtCell(r.cells[c.id], c.fmt)]
						}, c.id))
					}, r.id)) })]
				})
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RowSheet, {
				b,
				row,
				onClose: () => setOpen(null)
			})
		]
	});
}
function Chart({ b }) {
	const W = 360, H = 200, P = {
		l: 38,
		r: 10,
		t: 10,
		b: 28
	};
	const pts = b.series.flatMap((s, si) => s.points.map((p) => ({
		...p,
		si
	})));
	const ok = pts.filter((p) => p.x != null && p.y != null && (!b.x.log || p.x > 0));
	const hollow = pts.filter((p) => !ok.includes(p)).map((p) => p.label ?? "?");
	if (ok.length === 0) return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
		className: "bd-card",
		"data-testid": `chart-${b.id}`,
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", { children: b.title }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
			className: "bd-none",
			children: [
				"No measured points yet",
				hollow.length ? ` (${hollow.length} unknown)` : "",
				"."
			]
		})]
	});
	const T = (v) => b.x.log ? Math.log10(v) : v;
	const xs = ok.map((p) => T(p.x)), lo = Math.min(...xs), hi = Math.max(...xs);
	const x0 = b.x.log ? Math.floor(lo - .05) : lo;
	const x1 = b.x.log ? Math.max(Math.ceil(hi + .05), x0 + 1) : hi === lo ? lo + 1 : hi;
	const ys = ok.map((p) => p.y), y0 = b.y.min ?? Math.min(...ys), y1 = b.y.max ?? Math.max(...ys);
	const X = (v) => P.l + (T(v) - x0) / (x1 - x0 || 1) * (W - P.l - P.r), Y = (v) => H - P.b - (v - y0) / (y1 - y0 || 1) * (H - P.t - P.b);
	const step = Math.max(1, Math.ceil((x1 - x0) / 6));
	const xt = b.x.log ? Array.from({ length: Math.floor((x1 - x0) / step) + 1 }, (_, i) => 10 ** (x0 + i * step)) : [
		x0,
		(x0 + x1) / 2,
		x1
	];
	const tickLabel = (t) => b.x.log ? t >= 1 ? String(Math.round(t)) : String(+t.toPrecision(2)) : String(+t.toFixed(2));
	const maxR = Math.max(0, ...ok.map((p) => p.r ?? 0));
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
		className: "bd-card",
		"data-testid": `chart-${b.id}`,
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", { children: b.title }),
			b.sub && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "bd-sub",
				children: b.sub
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", {
				viewBox: `0 0 ${W} ${H}`,
				className: "bd-chart",
				role: "img",
				"aria-label": b.title,
				children: [
					[
						0,
						.5,
						1
					].map((f) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("g", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("line", {
						x1: P.l,
						x2: W - P.r,
						y1: Y(y0 + f * (y1 - y0)),
						y2: Y(y0 + f * (y1 - y0)),
						className: "grid"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("text", {
						x: P.l - 5,
						y: Y(y0 + f * (y1 - y0)) + 3,
						textAnchor: "end",
						children: +(y0 + f * (y1 - y0)).toFixed(2)
					})] }, f)),
					xt.map((t) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("g", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("line", {
						x1: X(t),
						x2: X(t),
						y1: P.t,
						y2: H - P.b,
						className: "grid v"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("text", {
						x: X(t),
						y: 186,
						textAnchor: "middle",
						children: tickLabel(t)
					})] }, t)),
					b.kind === "line" && b.series.map((_, si) => {
						const sp = ok.filter((p) => p.si === si).sort((a, c) => a.x - c.x);
						return sp.length > 1 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("polyline", {
							className: `ln s${si % 6}`,
							points: sp.map((p) => `${X(p.x)},${Y(p.y)}`).join(" ")
						}, si) : null;
					}),
					ok.map((p, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("g", { children: [p.r ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
						cx: X(p.x),
						cy: Y(p.y),
						r: 4 + 8 * Math.sqrt(p.r / (maxR || 1)),
						className: "halo"
					}) : null, /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
						cx: X(p.x),
						cy: Y(p.y),
						r: "3.4",
						className: `pt s${p.si % 6}`,
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("title", { children: `${p.label ?? ""} · ${b.x.label} ${numOf(p.x)} · ${b.y.label} ${numOf(p.y)}` })
					})] }, i)),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("text", {
						x: W / 2,
						y: 199,
						textAnchor: "middle",
						className: "ax",
						children: b.x.label
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("text", {
						x: "9",
						y: H / 2,
						textAnchor: "middle",
						transform: `rotate(-90 9 ${H / 2})`,
						className: "ax",
						children: b.y.label
					})
				]
			}),
			hollow.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
				className: "bd-sub",
				children: ["Not plotted (unknown): ", hollow.join(", ")]
			})
		]
	});
}
function Decisions({ b, picks, onPick }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("section", {
		className: "bd-deck",
		"aria-label": "Decisions",
		children: b.items.map((d) => {
			const live = picks[d.id];
			return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", {
				className: `bd-dec${d.tone ? ` t-${d.tone}` : ""}`,
				"data-testid": "decision",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "bd-badge",
						children: d.status
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("small", {
						className: "mono",
						children: [
							d.id.replace(/^dec:/, ""),
							" · ",
							d.owner ?? "owner"
						]
					})] }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { children: d.title }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: d.why }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "bd-acts",
						children: d.actions.map((a) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							className: `chip${live?.pick === a.kind ? " on" : ""}`,
							"aria-pressed": live?.pick === a.kind,
							onClick: () => onPick(d.id, a.kind),
							children: a.kind.replace(/_/g, " ")
						}, a.kind))
					}),
					live && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("small", {
						className: "bd-pick mono",
						"data-testid": "decision-pick",
						children: [
							"Picked ",
							live.pick.replace(/_/g, " "),
							" · ",
							live.by
						]
					})
				]
			}, d.id);
		})
	});
}
var FACT = (f) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
	className: `bd-fact${raw(f.value) == null ? " hollow" : ""}`,
	"data-prov": provOf(f.value),
	children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", { children: f.label }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dd", {
		className: "mono",
		children: fmtCell(f.value, f.fmt)
	})]
}, f.label);
/** A headline sentence with optional facts: the one thing the board wants read first. */
function Banner({ b }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
		className: `bd-banner${b.tone ? ` t-${b.tone}` : ""}`,
		"data-testid": `banner-${b.id}`,
		"aria-label": b.kicker ?? b.title,
		children: [
			b.kicker && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", {
				className: "bd-kick",
				children: b.kicker
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", { children: b.title }),
			b.sub && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: b.sub }),
			b.facts && b.facts.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dl", {
				className: "bd-bfacts",
				children: b.facts.map(FACT)
			})
		]
	});
}
function Bars({ b }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
		className: "bd-card bd-bars",
		"data-testid": `bars-${b.id}`,
		"aria-label": b.title,
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", { children: b.title }),
			b.sub && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "bd-sub",
				children: b.sub
			}),
			b.items.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "bd-none",
				children: "Nothing here yet."
			}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", { children: b.items.map((i) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
				className: `${i.tone ? `t-${i.tone}` : ""}${i.pct == null ? " hollow" : ""}`,
				"data-testid": "bar-row",
				"data-prov": provOf(i.value),
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "bl",
						children: i.label
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "bv mono",
						children: [fmtCell(i.value, i.fmt), i.pct != null && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("small", { children: [
							" ",
							Math.round(i.pct),
							"%"
						] })]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "bt",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { style: { width: `${Math.max(0, Math.min(100, i.pct ?? 0))}%` } })
					})
				]
			}, i.id)) })
		]
	});
}
/** A reference card, kept visually apart from the data cards so its figures are never read against their axes. */
function Note({ b }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("aside", {
		className: `bd-card bd-note${b.tone ? ` t-${b.tone}` : ""}`,
		"data-testid": `note-${b.id}`,
		"aria-label": b.title,
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", { children: b.title }),
			b.sub && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "bd-sub",
				children: b.sub
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("dl", {
				className: "bd-bfacts",
				children: b.facts.map(FACT)
			})
		]
	});
}
// src/desk/board/GraphBlock.tsx
/**
* Layered node/edge graph: columns left to right, cubic connectors between nodes, focus pills that light a subgraph,
* an inline inspector for the selected node and its connected path, ranking bars and a quarantined strip below.
* Everything it shows (labels, statuses, columns, focus names) arrives in the payload.
*/
var COL_W = 196;
var GAP_X = 64;
var NODE_H = 70;
var GAP_Y = 14;
var PAD = 8;
/** Every ancestor and descendant of `seeds` (the seeds themselves included in both). Cycle safe. */
function graphReach(edges, seeds) {
	const fwd = /* @__PURE__ */ new Map(), back = /* @__PURE__ */ new Map();
	for (const e of edges) {
		(fwd.get(e.from) ?? fwd.set(e.from, []).get(e.from)).push(e.to);
		(back.get(e.to) ?? back.set(e.to, []).get(e.to)).push(e.from);
	}
	const walk = (adj) => {
		const seen = new Set(seeds), q = [...seen];
		for (let i = 0; i < q.length; i++) for (const n of adj.get(q[i]) ?? []) if (!seen.has(n)) {
			seen.add(n);
			q.push(n);
		}
		return seen;
	};
	return {
		up: walk(back),
		down: walk(fwd)
	};
}
/** The nodes a focus pill lights: its tagged nodes, the ends of its tagged edges, and everything upstream and downstream of those. */
function focusSeeds(b, focus) {
	const s = /* @__PURE__ */ new Set();
	for (const n of b.nodes) if (n.focuses?.includes(focus)) s.add(n.id);
	for (const e of b.edges) if (e.focuses?.includes(focus)) {
		s.add(e.from);
		s.add(e.to);
	}
	return s;
}
/** What is lit for the current focus/selection; `nodes: null` means nothing is dimmed. Selection wins over focus. */
function litFor(b, focus, sel) {
	if (sel) {
		const { up, down } = graphReach(b.edges, [sel]);
		return {
			nodes: /* @__PURE__ */ new Set([...up, ...down]),
			edges: (e) => up.has(e.from) && up.has(e.to) || down.has(e.from) && down.has(e.to)
		};
	}
	if (focus) {
		const seeds = focusSeeds(b, focus), { up, down } = graphReach(b.edges, seeds);
		const all = /* @__PURE__ */ new Set([...up, ...down]);
		return {
			nodes: all,
			edges: (e) => all.has(e.from) && all.has(e.to) && (e.focuses?.includes(focus) || up.has(e.to) || down.has(e.from))
		};
	}
	return {
		nodes: null,
		edges: () => true
	};
}
function layoutGraph(b) {
	const cols = b.columns.length ? b.columns : [{
		id: "_",
		title: ""
	}];
	const idx = new Map(cols.map((c, i) => [c.id, i]));
	const rows = cols.map(() => 0);
	const places = /* @__PURE__ */ new Map();
	for (const n of b.nodes) {
		const ci = idx.get(n.col) ?? 0;
		places.set(n.id, {
			n,
			x: PAD + ci * 260,
			y: 54 + rows[ci] * 84
		});
		rows[ci]++;
	}
	return {
		cols,
		places,
		width: 16 + cols.length * COL_W + (cols.length - 1) * GAP_X,
		height: 62 + Math.max(1, ...rows) * 84 - GAP_Y
	};
}
function edgePath(a, z) {
	if (z.x === a.x) {
		const down = z.y >= a.y, cx = a.x + COL_W / 2, y1 = down ? a.y + NODE_H : a.y, y2 = down ? z.y : z.y + NODE_H, c = Math.max(12, Math.abs(y2 - y1) / 2);
		return `M${cx} ${y1} C${cx} ${y1 + (down ? c : -c)} ${cx} ${y2 - (down ? c : -c)} ${cx} ${y2}`;
	}
	const forward = z.x > a.x;
	const x1 = forward ? a.x + COL_W : a.x, y1 = a.y + NODE_H / 2, x2 = forward ? z.x : z.x + COL_W, y2 = z.y + NODE_H / 2;
	const c = Math.max(36, Math.abs(x2 - x1) / 2);
	const s = forward ? 1 : -1;
	return `M${x1} ${y1} C${x1 + s * c} ${y1} ${x2 - s * c} ${y2} ${x2} ${y2}`;
}
var TONE_NAME = {
	ok: "ok",
	warn: "warn",
	bad: "bad",
	pilot: "pilot",
	pending: "pending",
	neutral: "neutral"
};
function Graph({ b, initialSelected = null, initialFocus = null, onNode }) {
	const [focus, setFocus] = (0, import_react.useState)(initialFocus);
	const [sel, setSel] = (0, import_react.useState)(initialSelected);
	const L = (0, import_react.useMemo)(() => layoutGraph(b), [b]);
	const lit = (0, import_react.useMemo)(() => litFor(b, focus, sel), [
		b,
		focus,
		sel
	]);
	const selNode = sel ? b.nodes.find((n) => n.id === sel) ?? null : null;
	const pick = (id) => {
		buzz("touch");
		setSel((s) => s === id ? null : id);
		onNode?.(id);
	};
	if (b.nodes.length === 0) return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
		className: "bd-card gx",
		"data-testid": `graph-${b.id}`,
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", { children: b.title }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "bd-none",
			children: "No graph data yet."
		})]
	});
	const edges = b.edges.filter((e) => L.places.has(e.from) && L.places.has(e.to));
	const inE = selNode ? edges.filter((e) => e.to === selNode.id) : [], outE = selNode ? edges.filter((e) => e.from === selNode.id) : [];
	const nameOf = (id) => L.places.get(id)?.n.label ?? id;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
		className: "bd-card gx",
		"data-testid": `graph-${b.id}`,
		"aria-label": b.title,
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h2", { children: [b.title, b.updated && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", {
				className: "mono",
				children: b.updated
			})] }),
			b.sub && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "bd-sub",
				children: b.sub
			}),
			b.focuses && b.focuses.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "gx-focus",
				role: "group",
				"aria-label": "Highlight a path",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					className: `chip${focus === null ? " on" : ""}`,
					"aria-pressed": focus === null,
					"data-testid": "graph-focus-all",
					onClick: () => {
						setFocus(null);
						setSel(null);
					},
					children: "All"
				}), b.focuses.map((f) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					className: `chip${focus === f.id ? " on" : ""}`,
					"aria-pressed": focus === f.id,
					"data-testid": `graph-focus-${f.id}`,
					onClick: () => {
						buzz("touch");
						setSel(null);
						setFocus((c) => c === f.id ? null : f.id);
					},
					children: f.label
				}, f.id))]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "gx-scroll",
				"data-testid": "graph-scroll",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "gx-stage",
					style: {
						width: L.width,
						height: L.height
					},
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", {
						className: "gx-edges",
						width: L.width,
						height: L.height,
						viewBox: `0 0 ${L.width} ${L.height}`,
						"aria-hidden": "true",
						children: [L.cols.map((c, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("text", {
							className: `gx-colhead c${i % 6}`,
							x: PAD + i * 260,
							y: 18,
							children: [c.title, c.subtitle ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("tspan", {
								className: "gx-colsub",
								x: PAD + i * 260,
								dy: 15,
								children: c.subtitle
							}) : null]
						}, c.id)), edges.map((e, i) => {
							const on = lit.nodes === null || lit.edges(e);
							const w = 1.2 + Math.max(0, Math.min(1, e.weight ?? .3)) * 3.2;
							return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
								d: edgePath(L.places.get(e.from), L.places.get(e.to)),
								className: `gx-edge t-${TONE_NAME[e.tone]}${on ? "" : " dim"}${lit.nodes && on ? " lit" : ""}`,
								strokeWidth: w,
								fill: "none",
								"data-testid": "graph-edge",
								"data-lit": on ? "1" : "0"
							}, i);
						})]
					}), [...L.places.values()].map(({ n, x, y }) => {
						const on = lit.nodes === null || lit.nodes.has(n.id);
						return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							"data-c": Math.max(0, L.cols.findIndex((c) => c.id === n.col)) % 6,
							className: `gx-node t-${TONE_NAME[n.status]}${sel === n.id ? " sel" : ""}${on ? "" : " dim"}`,
							style: {
								left: x,
								top: y,
								width: COL_W,
								height: NODE_H
							},
							"aria-pressed": sel === n.id,
							"data-testid": `graph-node-${n.id}`,
							"data-lit": on ? "1" : "0",
							onClick: () => pick(n.id),
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "gx-n1",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", {
										className: "gx-pip",
										"aria-hidden": "true"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: n.label })]
								}),
								n.sub && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "gx-n2",
									children: n.sub
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "gx-n3",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "gx-st",
										children: n.statusLabel
									}), n.metric && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "gx-m",
										children: n.metric
									})]
								})
							]
						}, n.id);
					})]
				})
			}),
			selNode ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("aside", {
				className: `gx-insp t-${TONE_NAME[selNode.status]}`,
				"data-testid": "graph-inspector",
				"aria-live": "polite",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { children: selNode.label }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "gx-badge",
							children: selNode.statusLabel
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							className: "gx-x",
							"aria-label": "Close details",
							onClick: () => setSel(null),
							children: "×"
						})
					] }),
					selNode.metric && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "gx-metric",
						children: selNode.metric
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: selNode.summary }),
					selNode.evidence && selNode.evidence.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
						className: "gx-evid",
						children: selNode.evidence.map((x, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("li", { children: x }, i))
					}),
					(inE.length > 0 || outE.length > 0) && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "gx-links",
						children: [{
							k: "From",
							es: inE,
							other: (e) => e.from
						}, {
							k: "To",
							es: outE,
							other: (e) => e.to
						}].filter((g) => g.es.length > 0).map((g) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: g.k }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", { children: g.es.map((e, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
							className: `t-${TONE_NAME[e.tone]}`,
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setSel(g.other(e)),
								children: nameOf(g.other(e))
							}), e.note && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [" ", e.note] })]
						}, i)) })] }, g.k))
					})
				]
			}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "gx-hint",
				children: "Tap a node to trace everything that feeds it and everything it feeds."
			}),
			b.rankings && b.rankings.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "gx-ranks",
				children: b.rankings.map((r) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "gx-rank",
					"data-testid": `graph-rank-${r.id}`,
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", { children: r.title }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", { children: r.items.map((it, i) => {
						const pct = Math.max(0, Math.min(100, it.pct));
						const inner = /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "gx-rl",
								children: it.label
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "gx-rv",
								children: it.value
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "gx-bar",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", {
									className: `t-${TONE_NAME[it.tone]}`,
									style: { width: `${pct}%` }
								})
							})
						] });
						return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("li", { children: it.nodeId && L.places.has(it.nodeId) ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							className: sel === it.nodeId ? "on" : "",
							onClick: () => pick(it.nodeId),
							children: inner
						}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { children: inner }) }, i);
					}) })]
				}, r.id))
			}),
			b.excluded && b.excluded.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "gx-excl",
				"data-testid": "graph-excluded",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h4", { children: ["Set aside ", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", {
					className: "mono",
					children: b.excluded.length
				})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", { children: b.excluded.map((x) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: x.title }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: x.reason }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("em", { children: x.impact })
				] }, x.id)) })]
			})
		]
	});
}
// src/desk/board/atlas/AtlasPane.tsx
/**
* The atlas block: radial-atlas's createAtlasApp (command menu, Radial/Tree/Wall, metro card, Search, Similar with why,
* Portfolio, Dissect) runs in a same-origin frame (atlas-lens.html) because the engine shell owns html/body. The frame
* is lazy: nothing of the engine loads until an atlas view is opened.
*/
var lensOf = (f) => (f?.contentWindow)?.__boardLens ?? null;
function AtlasPane({ input, all, links, groups, title, selected, onSelect }) {
	const frame = (0, import_react.useRef)(null);
	const [loaded, setLoaded] = (0, import_react.useState)(false);
	const cb = (0, import_react.useRef)({
		onSelect,
		selected
	});
	cb.current = {
		onSelect,
		selected
	};
	(0, import_react.useEffect)(() => {
		if (!loaded) return;
		const lens = lensOf(frame.current);
		if (!lens) return;
		lens.mount({
			input,
			all,
			links,
			groups,
			title,
			sel: cb.current.selected,
			onSelect: (id) => cb.current.onSelect(id)
		});
	}, [
		loaded,
		input,
		all,
		links,
		groups,
		title
	]);
	(0, import_react.useEffect)(() => {
		if (loaded) lensOf(frame.current)?.select(selected);
	}, [loaded, selected]);
	(0, import_react.useEffect)(() => () => lensOf(frame.current)?.destroy(), []);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("iframe", {
		ref: frame,
		className: "bd-lens",
		"data-testid": "atlas-lens",
		title: `${title} radial atlas`,
		src: `/atlas-lens.html`,
		onLoad: () => {
			const ready = () => setLoaded(true);
			if (lensOf(frame.current)) ready();
			else frame.current?.contentWindow?.addEventListener("board-lens-ready", ready, { once: true });
		}
	});
}
// src/desk/board/BoardApp.tsx
var countOf = (v) => v.blocks.reduce((n, b) => n + (b.t === "table" ? b.rows.length : b.t === "atlas" ? b.items.length : b.t === "decisions" ? b.items.length : b.t === "kpis" ? b.items.length : b.t === "graph" ? b.nodes.length : b.t === "bars" ? b.items.length : b.t === "banner" ? 1 : b.t === "note" ? b.facts.length : b.series.reduce((m, s) => m + s.points.length, 0)), 0);
var words = (s) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w.length > 2);
async function loadBoard(id) {
	const r = await fetch(withT(`/api/boards/${encodeURIComponent(id)}`), { cache: "no-store" });
	const j = await r.json().catch(() => null);
	if (r.status === 401 || j?.error === "token") return {
		board: null,
		err: "token",
		auth: true
	};
	if (!r.ok) return {
		board: null,
		err: j?.error ?? `HTTP ${r.status}`,
		auth: false
	};
	const board = toBoard(j?.snapshot ?? j, id, typeof j?.name === "string" ? j.name : void 0);
	return board ? {
		board,
		err: null,
		auth: false
	} : {
		board: null,
		err: "This board holds data the viewer does not know how to draw.",
		auth: false
	};
}
/** Shown when the room wants a token: a masked field, one button, a crisp error if the token is refused. */
function RoomAccess({ boardId, onUnlock, rejected, busy }) {
	const [tok, setTok] = (0, import_react.useState)("");
	const submit = (e) => {
		e.preventDefault();
		if (tok.trim()) onUnlock(tok.trim());
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "bd bd-empty",
		"data-testid": "room-access",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
			className: "bd-access",
			onSubmit: submit,
			autoComplete: "off",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", {
					className: "bd-kick",
					children: "Room access"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", { children: boardId }),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "This board is private. Enter the room token to open it." }),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
					htmlFor: "room-token",
					children: "Room token"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
					id: "room-token",
					"data-testid": "room-token",
					type: "password",
					autoComplete: "off",
					autoCapitalize: "off",
					spellCheck: false,
					value: tok,
					onChange: (e) => setTok(e.target.value),
					"aria-invalid": rejected,
					"aria-describedby": rejected ? "room-token-err" : "room-token-note"
				}),
				rejected && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					id: "room-token-err",
					className: "bd-access-err",
					role: "alert",
					"data-testid": "room-error",
					children: "That token was not accepted. Check it and try again."
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "submit",
					"data-testid": "room-unlock",
					disabled: busy || !tok.trim(),
					children: busy ? "Checking…" : "Unlock board"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
					id: "room-token-note",
					className: "bd-access-note",
					children: [
						"Invite links that end in ",
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", { children: "#t=<token>" }),
						" sign in automatically."
					]
				})
			]
		})
	});
}
function BoardApp({ boardId, test = false }) {
	const [board, setBoard] = (0, import_react.useState)(null);
	const [err, setErr] = (0, import_react.useState)(null);
	const [auth, setAuth] = (0, import_react.useState)(false);
	const [tries, setTries] = (0, import_react.useState)(0);
	const [checking, setChecking] = (0, import_react.useState)(false);
	const [viewId, setViewId] = (0, import_react.useState)(() => {
		try {
			return new URLSearchParams(location.search).get("view");
		} catch {
			return null;
		}
	});
	const [sorts, setSorts] = (0, import_react.useState)({});
	const [sel, setSel] = (0, import_react.useState)(null);
	const [atlasSel, setAtlasSel] = (0, import_react.useState)(ALL);
	const [ev, setEv] = (0, import_react.useState)(false);
	const [toast, setToast] = (0, import_react.useState)("");
	const [said, setSaid] = (0, import_react.useState)("");
	const [invite, setInvite] = (0, import_react.useState)(false);
	const [fetchedAt, setFetchedAt] = (0, import_react.useState)(() => Date.now());
	const [now, setNow] = (0, import_react.useState)(() => Date.now());
	const [pending, setPending] = (0, import_react.useState)(false);
	const { room, state: rs } = useRoom(boardId);
	const seqAtTap = (0, import_react.useRef)(0);
	const wide = !useNarrow(960);
	const tried = (0, import_react.useRef)(false);
	const unlock = (t) => {
		tried.current = true;
		setToken(t);
		setChecking(true);
		setTries((n) => n + 1);
	};
	(0, import_react.useEffect)(() => {
		let live = true;
		loadBoard(boardId).then((r) => {
			if (!live) return;
			if (r.board) {
				setBoard(r.board);
				setErr(null);
				setAuth(false);
				setFetchedAt(Date.now());
			} else {
				setErr(r.err);
				setAuth(r.auth);
			}
			setPending(false);
			setChecking(false);
		}).catch((e) => {
			if (live) {
				setErr(String(e));
				setChecking(false);
			}
		});
		return () => {
			live = false;
		};
	}, [
		boardId,
		rs.snapshotSeq,
		tries
	]);
	(0, import_react.useEffect)(() => {
		const t = window.setInterval(() => setNow(Date.now()), 1e3);
		return () => window.clearInterval(t);
	}, []);
	(0, import_react.useEffect)(() => {
		if (pending && rs.snapshotSeq > seqAtTap.current) setPending(false);
	}, [pending, rs.snapshotSeq]);
	(0, import_react.useEffect)(() => {
		if (!pending) return;
		const t = window.setTimeout(() => setPending(false), 2e4);
		return () => window.clearTimeout(t);
	}, [pending]);
	const view = board ? board.views.find((v) => v.id === viewId) ?? board.views[0] : null;
	const atlas = view?.blocks.find((b) => b.t === "atlas") ?? null;
	const tables = view?.blocks.filter((b) => b.t === "table") ?? [];
	const sortOf = (t) => sorts[t.id] ?? t.sort ?? {
		col: t.columns[0].id,
		dir: "asc"
	};
	const tone = (m) => {
		setToast(m);
		window.setTimeout(() => setToast((t) => t === m ? "" : t), 3200);
	};
	const shown = (0, import_react.useMemo)(() => atlas ? visible(atlas.items, atlasSel) : [], [atlas, atlasSel]);
	const links = (0, import_react.useMemo)(() => atlas ? visibleLinks(atlas.links, shown) : [], [atlas, shown]);
	const groupNames = (0, import_react.useMemo)(() => Object.fromEntries((atlas?.groups ?? []).map((g) => [g.id, g.name])), [atlas]);
	const input = (0, import_react.useMemo)(() => lensInput(shown, groupNames, atlasSel.group !== "all"), [
		shown,
		groupNames,
		atlasSel.group
	]);
	(0, import_react.useEffect)(() => {
		if (sel && atlas && !shown.some((i) => i.id === sel)) setSel(null);
	}, [
		shown,
		sel,
		atlas
	]);
	const go = (0, import_react.useCallback)((id) => {
		setViewId(id);
		setEv(false);
		setSel(null);
	}, []);
	const reset = (0, import_react.useCallback)(() => {
		setAtlasSel(ALL);
		setSel(null);
	}, []);
	const state = (0, import_react.useRef)({
		viewId: view?.id,
		sel,
		atlasSel,
		board
	});
	state.current = {
		viewId: view?.id,
		sel,
		atlasSel,
		board
	};
	(0, import_react.useEffect)(() => {
		const k = (e) => {
			if (e.key === "Escape" && ev) setEv(false);
		};
		window.addEventListener("keydown", k);
		return () => window.removeEventListener("keydown", k);
	}, [ev]);
	const run = (0, import_react.useCallback)((c) => {
		const b = state.current.board;
		if (!b) return {
			ok: false,
			said: "The board is still loading."
		};
		const text = [
			c.board,
			c.target,
			c.utterance
		].filter(Boolean).join(" ").toLowerCase();
		const ws = words(text);
		if (c.verb === "switch_board" && ws.includes(boardId.toLowerCase())) {
			setSaid("Already on this board.");
			return {
				ok: true,
				said: "Already on this board."
			};
		}
		if (/\b(clear|reset|back|overview|show all)\b/.test(text)) {
			reset();
			go(b.views[0].id);
			const s = "Back to the overview.";
			setSaid(s);
			return {
				ok: true,
				said: s
			};
		}
		const v = b.views.find((x) => words(x.title).some((w) => ws.includes(w)) || ws.includes(x.id.toLowerCase()));
		if (v) {
			go(v.id);
			const s = `Showing ${v.title}.`;
			setSaid(s);
			return {
				ok: true,
				said: s
			};
		}
		for (const x of b.views) for (const blk of x.blocks) if (blk.t === "atlas") {
			const it = blk.items.find((i) => i.name.length > 2 && text.includes(i.name.toLowerCase()) || ws.includes(i.id.toLowerCase()));
			if (it) {
				setAtlasSel(ALL);
				setViewId(x.id);
				setSel(it.id);
				const s = `Focused ${it.name}.`;
				setSaid(s);
				return {
					ok: true,
					said: s
				};
			}
		}
		return {
			ok: false,
			said: `I couldn't find ${c.target ?? c.board ?? "that"} on this board.`
		};
	}, [
		boardId,
		go,
		reset
	]);
	(0, import_react.useEffect)(() => connectStageVoice((c) => run(c)), [run]);
	(0, import_react.useEffect)(() => {
		const on = (e) => {
			const d = e.detail;
			if (d?.verb) run(d);
		};
		window.addEventListener("ripple:voice-command", on);
		return () => window.removeEventListener("ripple:voice-command", on);
	}, [run]);
	(0, import_react.useEffect)(() => {
		window.__board = {
			run: (c) => run(c).said,
			state: () => ({
				view: state.current.viewId,
				sel: state.current.sel,
				atlasSel: state.current.atlasSel
			})
		};
		return () => {
			delete window.__board;
		};
	}, [run]);
	(0, import_react.useEffect)(() => {
		room.where({
			layer: atlasSel.group,
			focusedNodeId: sel,
			lens: view?.id,
			zoom: sel ? 2 : 1
		});
	}, [
		room,
		atlasSel.group,
		sel,
		view?.id
	]);
	const follow = (0, import_react.useCallback)((w) => {
		const b = state.current.board;
		if (!b) return;
		if (w.lens && b.views.some((v) => v.id === w.lens)) setViewId(w.lens);
		if (w.layer) setAtlasSel((s) => s.group === w.layer ? s : {
			group: w.layer,
			filter: "all"
		});
		setSel(w.focusedNodeId ?? null);
	}, []);
	const [following, setFollowing] = useFollow(rs, follow);
	const seq = (0, import_react.useMemo)(() => rippleSequencer(boardId, `desk-${Math.random().toString(36).slice(2, 6)}`), [boardId]);
	const pick = async (id, kind) => {
		const r = await fetch(withT("/api/events"), {
			method: "POST",
			headers: {
				"content-type": "application/json",
				"x-ripple": "1"
			},
			body: JSON.stringify(gateEvent(seq, id, kind))
		}).then((x) => x.json()).catch(() => null);
		if (r && r.inserted) room.pick(id, kind);
		tone(r && r.inserted ? `Recorded ${kind.replace(/_/g, " ")} for ${id.replace("dec:", "")}. Nothing ran; it waits for the owner.` : r?.errors?.length ? `Not recorded: ${r.errors[0]}` : "Could not record that pick.");
	};
	const refresh = async () => {
		buzz("press");
		seqAtTap.current = rs.snapshotSeq;
		setPending(true);
		const r = await fetch(withT(`/api/boards/${encodeURIComponent(boardId)}/refresh`), {
			method: "POST",
			headers: { "x-ripple": "1" }
		}).catch(() => null);
		if (!r || !r.ok) {
			setPending(false);
			tone("Could not ask for a refresh.");
		}
	};
	if (auth && !board) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RoomAccess, {
		boardId,
		onUnlock: unlock,
		rejected: tried.current && !checking,
		busy: checking
	});
	if (err && !board) return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "bd bd-empty",
		"data-testid": "board-error",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", { children: boardId }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: err })]
	});
	if (!board || !view) return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "bd bd-empty",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", { children: boardId }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "Loading…" })]
	});
	const asOf = board.as_of ? Date.parse(board.as_of) : NaN;
	const age = Math.max(0, Math.round((now - (Number.isFinite(asOf) ? Math.min(asOf, now) : fetchedAt)) / 1e3));
	const ageText = age < 90 ? `${age}s` : age < 5400 ? `${Math.round(age / 60)}m` : `${Math.round(age / 3600)}h`;
	const viewOpts = board.views.map((v) => ({
		id: v.id,
		label: v.title,
		count: countOf(v)
	}));
	const filtered = atlasSel.group !== "all" || atlasSel.filter !== "all";
	const clusters = atlas ? [...new Set(atlas.items.map((i) => i.cluster).filter((c) => !!c))].sort() : [];
	const layerOpts = atlas ? [{
		id: "all",
		label: "All",
		count: atlas.items.length
	}, ...atlas.groups.map((g) => ({
		id: g.id,
		label: g.name,
		count: atlas.items.filter((i) => i.group === g.id).length
	}))] : [];
	const filterOpts = atlas ? [
		{
			id: "all",
			label: "Everything",
			count: atlas.items.length
		},
		{
			id: "flagged",
			label: "Flagged only",
			count: atlas.items.filter((i) => i.tone === "bad").length
		},
		...clusters.map((c) => ({
			id: c,
			label: c,
			count: atlas.items.filter((i) => i.cluster === c).length
		}))
	] : [];
	const t0 = tables[0];
	const sortOpts = t0 ? t0.columns.map((c) => ({
		id: c.id,
		label: c.label
	})) : [];
	const evidence = evidenceOf(view);
	const full = !!atlas && view.blocks.length === 1;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "bd",
		"data-testid": "board",
		"data-board": boardId,
		"data-view": view.id,
		"data-testmode": test ? "1" : void 0,
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", {
				className: "bd-top",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
						className: "bd-title",
						"data-testid": "board-title",
						children: board.title
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						className: `bd-live${pending ? " pulse" : ""}`,
						"data-testid": "live-pill",
						onClick: () => void refresh(),
						"aria-label": `Live, updated ${ageText} ago. Tap to refresh`,
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", {}),
							"LIVE · ",
							ageText,
							" ago"
						]
					}),
					rs.enabled && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(PresenceBar, {
						room,
						state: rs,
						following,
						onFollow: setFollowing,
						onInvite: () => setInvite(true)
					}),
					said && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "bd-said",
						role: "status",
						"aria-live": "polite",
						children: said
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RoomStrip, {
				room,
				state: rs
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: `bd-body${wide && ev ? " drawer" : ""}`,
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("main", {
					className: `bd-main${full ? " full" : ""}`,
					children: view.blocks.map((b, i) => {
						switch (b.t) {
							case "kpis": return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Kpis, {
								b,
								onGoto: go
							}, i);
							case "table": return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(DataTable, {
								b,
								sort: sortOf(b),
								onSort: (col) => setSorts((s) => {
									const cur = sortOf(b);
									return {
										...s,
										[b.id]: {
											col,
											dir: cur.col === col && cur.dir === "desc" ? "asc" : cur.col === col ? "desc" : b.columns.find((c) => c.id === col)?.num ? "desc" : "asc"
										}
									};
								})
							}, b.id);
							case "chart": return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Chart, { b }, b.id);
							case "graph": return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Graph, { b }, b.id);
							case "banner": return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Banner, { b }, b.id);
							case "bars": return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Bars, { b }, b.id);
							case "note": return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Note, { b }, b.id);
							case "decisions": return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Decisions, {
								b,
								picks: rs.decisions,
								onPick: (id, k) => void pick(id, k)
							}, b.id);
							case "atlas": return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "bd-stage",
								"data-testid": "atlas-stage",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(AtlasPane, {
									input,
									all: shown,
									links,
									groups: b.groups,
									title: board.title,
									selected: sel,
									onSelect: setSel
								})
							}, b.id);
						}
					})
				}), wide && ev && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("aside", {
					className: "bd-drawer",
					role: "complementary",
					"aria-label": "Evidence",
					"data-testid": "evidence",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", {
						className: "sk",
						children: view.title
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { children: "Evidence" })] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						className: "bd-x",
						"aria-label": "Close",
						"data-testid": "evidence-close",
						onClick: () => setEv(false),
						children: "×"
					})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
						className: "bd-ev",
						children: evidence.map((r, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
							"data-prov": r.prov,
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: r.label }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", {
									className: "mono",
									children: r.value
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("small", {
									className: "mono",
									children: [r.prov, r.src ? ` · ${r.src}` : ""]
								})
							]
						}, i))
					})]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("nav", {
				className: "bd-rail",
				"aria-label": "Board controls",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(SortBtn, {
						testid: "view-btn",
						kicker: "View",
						value: view.title,
						options: viewOpts,
						active: view.id,
						onPick: go
					}),
					atlas && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(SortBtn, {
							testid: "layers-btn",
							kicker: "Layers",
							value: layerOpts.find((o) => o.id === atlasSel.group)?.label ?? "All",
							options: layerOpts,
							active: atlasSel.group,
							onPick: (g) => {
								setAtlasSel({
									group: g,
									filter: "all"
								});
								setSel(null);
							}
						}),
						(clusters.length > 0 || atlas.items.some((i) => i.tone === "bad")) && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SortBtn, {
							testid: "filter-btn",
							kicker: "Filter",
							value: filterOpts.find((o) => o.id === atlasSel.filter)?.label ?? "Everything",
							options: filterOpts,
							active: atlasSel.filter,
							onPick: (f) => setAtlasSel((s) => ({
								...s,
								filter: f
							}))
						}),
						filtered && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Chip, {
							accent: true,
							testid: "reset-chip",
							onClick: reset,
							children: "Reset"
						})
					] }),
					t0 && sortOpts.length > 1 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SortBtn, {
						testid: "sort-btn",
						kicker: "Sort",
						value: `${t0.columns.find((c) => c.id === sortOf(t0).col)?.label ?? ""} ${sortOf(t0).dir === "asc" ? "↑" : "↓"}`,
						options: sortOpts,
						active: sortOf(t0).col,
						onPick: (col) => setSorts((s) => {
							const cur = sortOf(t0);
							return {
								...s,
								[t0.id]: {
									col,
									dir: cur.col === col ? cur.dir === "asc" ? "desc" : "asc" : t0.columns.find((c) => c.id === col)?.num ? "desc" : "asc"
								}
							};
						})
					}),
					evidence.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Chip, {
						testid: "evidence-btn",
						onClick: () => setEv(true),
						children: "Evidence"
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Sheet, {
				open: ev && !wide,
				title: "Evidence",
				kicker: view.title,
				onClose: () => setEv(false),
				testid: "evidence",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
					className: "bd-ev",
					children: evidence.map((r, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
						"data-prov": r.prov,
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: r.label }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", {
								className: "mono",
								children: r.value
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("small", {
								className: "mono",
								children: [r.prov, r.src ? ` · ${r.src}` : ""]
							})
						]
					}, i))
				})
			}),
			toast && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "bd-toast",
				role: "status",
				children: toast
			}),
			rs.enabled && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RemoteCursors, {
				room,
				state: rs
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(InviteSheet, {
				room,
				open: invite,
				onClose: () => setInvite(false)
			}),
			test && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", {
				"data-testid": "board-ready",
				hidden: true
			})
		]
	});
}
export { BoardApp };
