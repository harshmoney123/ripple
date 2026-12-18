import { r as __toESM } from "./rolldown-runtime-nwr4M8im.js";
import { f as require_jsx_runtime, h as require_react, m as require_react_dom } from "./auth-CS1Z3fw7.js";
import { g as prRef, h as connectStageVoice } from "./boot-CHlCc_G1.js";
// src/desk/attention/bus.ts
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_react_dom = require_react_dom();
var VERBS = [
	"focus_card",
	"open_diff",
	"open_pr",
	"switch_board",
	"zoom",
	"pin_artifact",
	"dismiss_card",
	"spotlight_next_attention",
	"show_controls"
];
var PHASES = [
	"idle",
	"listening",
	"hearing",
	"thinking",
	"speaking",
	"offline"
];
var SOURCES = [
	"voice",
	"typed",
	"t3",
	"gaze",
	"tap"
];
var str = (v, n = 400) => typeof v === "string" ? v.slice(0, n) : void 0;
var num01 = (v) => typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : void 0;
/** Validate untrusted event details; anything malformed is dropped, never thrown. */
function parseInput(d) {
	if (!d || typeof d !== "object") return null;
	const o = d;
	const text = str(o.text);
	if (!text?.trim()) return null;
	return {
		source: SOURCES.includes(o.source) ? o.source : "typed",
		text,
		final: o.final === true,
		confidence: num01(o.confidence),
		at: typeof o.at === "number" ? o.at : void 0
	};
}
function parseStatus(d) {
	if (!d || typeof d !== "object") return null;
	const o = d;
	if (!PHASES.includes(o.phase)) return null;
	const del = o.delegation && typeof o.delegation === "object" ? o.delegation : null;
	return {
		phase: o.phase,
		level: num01(o.level),
		heard: str(o.heard),
		said: str(o.said),
		delegation: del && str(del.id) && str(del.title) ? {
			id: str(del.id),
			title: str(del.title),
			status: str(del.status)
		} : null,
		at: typeof o.at === "number" ? o.at : void 0
	};
}
function parseCommand(d) {
	if (!d || typeof d !== "object") return null;
	const o = d;
	if (!VERBS.includes(o.verb)) return null;
	const level = [
		"overview",
		"focus",
		"detail"
	].find((z) => z === o.level);
	return {
		verb: o.verb,
		target: str(o.target, 200),
		level,
		board: str(o.board, 80),
		url: str(o.url, 300)
	};
}
function crystal(e, locked = false) {
	if (locked) return "solid";
	const c = e.confidence ?? (e.final ? .85 : .3);
	if (e.final && c >= .8) return "solid";
	return c >= .55 ? "translucent" : "ghost";
}
/** Map a free utterance to a verb when no bridge resolved it (spoken or typed straight at the desk). */
function verbFromText(text) {
	const t = text.toLowerCase().trim();
	if (/\b(next|what'?s next|skip)\b/.test(t)) return { verb: "spotlight_next_attention" };
	if (/\b(overview|zoom out|everything)\b/.test(t)) return {
		verb: "zoom",
		level: "overview"
	};
	if (/\b(detail|zoom in|closer)\b/.test(t)) return {
		verb: "zoom",
		level: "detail"
	};
	if (/\b(controls|menu|settings)\b/.test(t)) return { verb: "show_controls" };
	const target = t.replace(/^(please\s+)?(show( me)?|open|focus( on)?|pin|dismiss|hide|go to)\s+/, "");
	if (/^(open|show)\b.*\bdiff\b/.test(t)) return {
		verb: "open_diff",
		target: target.replace(/\bdiff\b/, "").trim()
	};
	if (/^open\b/.test(t)) return {
		verb: "open_pr",
		target
	};
	if (/^pin\b/.test(t)) return {
		verb: "pin_artifact",
		target
	};
	if (/^(dismiss|hide)\b/.test(t)) return {
		verb: "dismiss_card",
		target
	};
	if (/^(show|focus|go to)\b/.test(t)) return {
		verb: "focus_card",
		target
	};
	return null;
}
function emit(name, detail) {
	window.dispatchEvent(new CustomEvent(name, { detail }));
}
// src/desk/attention/score.ts
var TIER_LABEL = {
	1: "Needs you",
	2: "Failed",
	3: "Fresh",
	4: "Live",
	5: "Quiet"
};
var FRESH_PR_MIN = 1440;
var FRESH_ARTIFACT_MIN = 90;
var FRESH_DONE_MIN = 45;
var fresh = (ageMin) => 999 - Math.min(999, Math.max(0, Math.round(ageMin)));
var mk = (base, bonus = 0) => ({
	...base,
	score: (6 - base.tier) * 1e4 + fresh(base.ageMin) + bonus
});
function prTier(pr) {
	const v = pr.visual;
	if (v && /CHANGES_REQUESTED|REVIEW_REQUIRED/.test(v.reviewDecision)) return {
		tier: 1,
		why: v.reviewDecision === "CHANGES_REQUESTED" ? "changes requested" : "review requested"
	};
	if (v?.ci === "fail") return {
		tier: 2,
		why: "CI failed"
	};
	if (v?.mergeable === "CONFLICTING") return {
		tier: 2,
		why: "merge conflict"
	};
	if (pr.isDraft) return pr.ageMin <= FRESH_PR_MIN ? {
		tier: 4,
		why: "draft, moving"
	} : {
		tier: 5,
		why: "draft"
	};
	if (v?.ci === "pending") return {
		tier: 4,
		why: "CI running"
	};
	if (pr.ageMin <= FRESH_PR_MIN) return {
		tier: 3,
		why: v?.ci === "pass" ? "green, ready to ship" : "fresh diff"
	};
	return {
		tier: 5,
		why: v?.ci === "pass" ? "green, waiting" : "open"
	};
}
function rank(snap) {
	if (!snap) return [];
	const out = [];
	const decided = snap.decidedAction;
	for (const c of snap.kanban.blocked) {
		const owner = c.ownerAction && c.ageMin <= 2880;
		const errored = !c.ownerAction && c.ageMin <= 1440 && /transient|capability|error|fail/i.test(`${c.blockKind} ${c.reason}`);
		if (!owner && !errored) continue;
		out.push(mk({
			id: `card:${c.id}`,
			kind: "decision",
			tier: owner ? 1 : 2,
			title: c.title,
			why: c.reason || (owner ? "waiting on you" : c.blockKind),
			stream: c.stream,
			ageMin: c.ageMin,
			card: c
		}, decided.taskId === c.id ? 500 : Math.min(400, c.priority * 10)));
	}
	for (const h of snap.hermes) if (h.waitingOnKevin) out.push(mk({
		id: `chat:${h.profile}:${h.id}`,
		kind: "chat",
		tier: 1,
		title: h.title,
		why: h.lastReply || "waiting on you",
		stream: h.stream,
		ageMin: h.ageMin,
		chat: h
	}, decided.sessionId === h.id ? 500 : 0));
	else if (h.live) out.push(mk({
		id: `chat:${h.profile}:${h.id}`,
		kind: "chat",
		tier: 4,
		title: h.title,
		why: h.lastAsk || h.profile,
		stream: h.stream,
		ageMin: h.ageMin,
		chat: h
	}));
	for (const pr of snap.prs) {
		const { tier, why } = prTier(pr);
		const v = pr.visual;
		const bonus = (decided.kind === "pr" && decided.url === pr.url ? 600 : 0) + (v ? Math.min(200, Math.round(Math.log10(1 + v.additions + v.deletions) * 50)) : 0);
		out.push(mk({
			id: `pr:${pr.repo}#${pr.number}`,
			kind: "pr",
			tier,
			title: pr.title,
			why,
			stream: pr.stream,
			ageMin: pr.ageMin,
			url: pr.url,
			pr
		}, bonus));
	}
	for (const t of snap.threads) {
		let tier = null;
		let why = "";
		if (t.status === "failed") {
			tier = 2;
			why = "errored";
		} else if (t.status === "running") {
			tier = 4;
			why = t.pulse?.pulse || "working";
		} else if (t.status === "completed" && t.ageMin <= FRESH_DONE_MIN && t.openPrCount > 0) {
			tier = 3;
			why = `just finished · ${t.openPrCount} PR`;
		} else if (t.ageMin <= FRESH_DONE_MIN) {
			tier = 5;
			why = t.status;
		}
		if (tier === null) continue;
		out.push(mk({
			id: `thread:${t.id}`,
			kind: "agent",
			tier,
			title: t.title,
			why,
			stream: t.stream,
			ageMin: t.ageMin,
			url: t.url,
			thread: t
		}, t.pinned ? 100 : 0));
	}
	for (const c of snap.kanban.running) out.push(mk({
		id: `card:${c.id}`,
		kind: "agent",
		tier: 4,
		title: c.title,
		why: c.pulse?.pulse || c.assignee,
		stream: c.stream,
		ageMin: c.ageMin,
		card: c
	}, Math.min(400, c.priority * 10)));
	for (const a of snap.artifacts ?? []) {
		const isFresh = a.kind === "device" || a.ageMin <= FRESH_ARTIFACT_MIN;
		out.push(mk({
			id: a.id,
			kind: "artifact",
			tier: isFresh ? 3 : 5,
			title: a.title,
			why: a.source,
			stream: "fleet",
			ageMin: a.ageMin,
			artifact: a
		}, a.kind === "device" ? 300 : 0));
	}
	for (const s of snap.services) if (s.status === "down") out.push(mk({
		id: `svc:${s.id}`,
		kind: "service",
		tier: 2,
		title: `${s.name} is down`,
		why: s.detail,
		stream: "fleet",
		ageMin: 0,
		url: s.url,
		service: s
	}));
	const best = /* @__PURE__ */ new Map();
	for (const it of out) {
		const prev = best.get(it.id);
		if (!prev || it.score > prev.score) best.set(it.id, it);
	}
	return [...best.values()].sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
function arrange(items, opts = {}) {
	const dismissed = opts.dismissed ?? /* @__PURE__ */ new Set();
	const live = items.filter((i) => !dismissed.has(i.id));
	const spotlight = (opts.focusId ? live.find((i) => i.id === opts.focusId) : void 0) ?? live[0] ?? null;
	const pinSet = new Set(opts.pinned ?? []);
	return {
		spotlight,
		pinned: (opts.pinned ?? []).map((id) => live.find((i) => i.id === id)).filter((i) => !!i && i.id !== spotlight?.id),
		rest: live.filter((i) => i.id !== spotlight?.id && !pinSet.has(i.id))
	};
}
/** Next/previous spotlight in ranked order (wraps). Used by swipe, `j/k` and the `spotlight_next_attention` verb. */
function step(items, currentId, dir, dismissed) {
	const live = items.filter((i) => !dismissed?.has(i.id));
	if (live.length === 0) return null;
	const i = live.findIndex((x) => x.id === currentId);
	if (i < 0) return live[dir === 1 ? Math.min(1, live.length - 1) : live.length - 1].id;
	return live[(i + dir + live.length) % live.length].id;
}
/** Resolve a spoken / free-text target ("PR 26", "ripple 26", "t_9ef2a912", "the S22") to an item id. */
function resolveTarget(items, target) {
	if (!target) return null;
	const t = target.trim();
	const exact = items.find((i) => i.id === t);
	if (exact) return exact.id;
	const low = t.toLowerCase();
	const task = /t_[a-f0-9]{6,16}/.exec(low)?.[0];
	if (task) return items.find((i) => i.id === `card:${task}`)?.id ?? null;
	const num = /(?:#|\bpr\s*|\bpull\s*)(\d{1,6})\b/.exec(low)?.[1] ?? /^\D*?(\d{1,6})\D*$/.exec(low)?.[1];
	if (num) {
		const prs = items.filter((i) => i.pr && String(i.pr.number) === num);
		const byRepo = prs.find((i) => low.includes(i.pr.repo.split("/")[1].toLowerCase()));
		if (byRepo ?? prs[0]) return (byRepo ?? prs[0]).id;
	}
	const words = low.split(/[^a-z0-9+]+/).filter((w) => w.length > 2 && ![
		"the",
		"card",
		"open",
		"show",
		"focus",
		"on",
		"and"
	].includes(w));
	if (words.length === 0) return null;
	let best = null;
	for (const i of items) {
		const hay = `${i.title} ${i.why} ${i.pr?.repo ?? ""} ${i.artifact?.source ?? ""}`.toLowerCase();
		const hits = words.filter((w) => hay.includes(w)).length;
		if (hits > 0 && (!best || hits > best.hits)) best = {
			id: i.id,
			hits
		};
	}
	return best?.id ?? null;
}
/** Diff "shape" for a sparkline: per-file bars on a log scale so one 4k-line file doesn't flatten the rest. */
function diffBars(files, max = 12) {
	const top = [...files].sort((a, b) => b.additions + b.deletions - (a.additions + a.deletions) || (a.path < b.path ? -1 : 1)).slice(0, max);
	const peak = Math.max(1, ...top.map((f) => Math.log10(1 + f.additions + f.deletions)));
	return top.map((f) => {
		const total = Math.log10(1 + f.additions + f.deletions) / peak;
		const share = f.additions + f.deletions === 0 ? 0 : f.additions / (f.additions + f.deletions);
		return {
			path: f.path,
			name: f.path.split("/").pop() ?? f.path,
			add: f.additions,
			del: f.deletions,
			addH: +(total * share).toFixed(3),
			delH: +(total * (1 - share)).toFixed(3)
		};
	});
}
/** One-glance verdict for a PR card. */
function verdict(pr) {
	const v = pr.visual;
	if (v?.reviewDecision === "CHANGES_REQUESTED") return {
		glyph: "↺",
		text: "changes asked",
		tone: "bad"
	};
	if (v?.ci === "fail") return {
		glyph: "✕",
		text: "CI red",
		tone: "bad"
	};
	if (v?.mergeable === "CONFLICTING") return {
		glyph: "⚠",
		text: "conflict",
		tone: "bad"
	};
	if (pr.isDraft) return {
		glyph: "◌",
		text: "draft",
		tone: "dim"
	};
	if (v?.ci === "pending") return {
		glyph: "◐",
		text: "CI running",
		tone: "wait"
	};
	if (v?.ci === "pass") return {
		glyph: "✓",
		text: "ship it",
		tone: "ok"
	};
	return {
		glyph: "·",
		text: v ? "no CI" : "…",
		tone: "dim"
	};
}
// src/desk/attention/cards.tsx
var import_jsx_runtime = require_jsx_runtime();
var age = (m) => m < 1 ? "now" : m < 60 ? `${m}m` : m < 1440 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`;
var shortRepo = (r) => r.split("/")[1] ?? r;
function vtName(id) {
	return `at-${id.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
}
function AttentionCard({ item, size, crystal, onPick, related }) {
	const style = { viewTransitionName: vtName(item.id) };
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", {
		className: `at-card at-${size} at-k-${item.kind}`,
		"data-id": item.id,
		"data-kind": item.kind,
		"data-tier": item.tier,
		"data-crystal": crystal,
		style,
		onClick: onPick ? () => onPick(item.id) : void 0,
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Body, {
			item,
			size,
			related
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("footer", {
			className: "at-cap",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: `at-tier t${item.tier}`,
					children: TIER_LABEL[item.tier]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", {
					className: "at-title",
					children: item.title
				}),
				size !== "chip" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "at-why",
					children: item.why
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("time", { children: age(item.ageMin) })
			]
		})]
	});
}
function Body({ item, size, related }) {
	if (item.pr) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(PrViz, {
		item,
		size
	});
	if (item.artifact) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ArtifactViz, { item });
	if ((item.thread?.pulse || item.card?.pulse) && item.kind === "agent") return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(AgentViz, {
		item,
		size
	});
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(PortalViz, {
		item,
		size,
		related
	});
}
function PrViz({ item, size }) {
	const pr = item.pr;
	const v = pr.visual;
	const vd = verdict(pr);
	const bars = v ? diffBars(v.files, size === "hero" ? 16 : size === "tile" ? 10 : 6) : [];
	const badges = bars.slice(0, size === "hero" ? 6 : 3);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "at-viz at-pr",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "at-pr-head",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
					className: "at-repo",
					children: [shortRepo(pr.repo), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("i", { children: ["#", pr.number] })]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
					className: `at-ci ci-${v?.ci ?? "none"}`,
					"aria-label": `CI ${v?.ci ?? "unknown"}`,
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", {}), v ? v.ci === "none" ? "no CI" : v.ci : "…"]
				}),
				!(v?.ci === "fail" && vd.tone === "bad" && vd.text === "CI red") && !(v?.ci === "none" && vd.tone === "dim") && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
					className: `at-verdict v-${vd.tone}`,
					children: [
						vd.glyph,
						" ",
						vd.text
					]
				})
			]
		}), v ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
			size === "hero" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("ol", {
				className: "at-files",
				"aria-label": `+${v.additions} −${v.deletions} across ${v.changedFiles} files`,
				children: [bars.slice(0, 12).map((b) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
					title: b.path,
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
							className: "at-fpath",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { children: b.path.slice(0, Math.max(0, b.path.length - b.name.length)) }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: b.name })]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "at-fbar",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", {
								className: "at-add",
								style: { width: `${Math.max(1.5, b.addH * 100)}%` }
							})
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "at-fbar is-del",
							children: b.del > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", {
								className: "at-del",
								style: { width: `${Math.max(3, b.delH * 100)}%` }
							})
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
							className: "at-fnum",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("b", {
								className: "plus",
								children: ["+", b.add]
							}), b.del > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("b", {
								className: "minus",
								children: ["−", b.del]
							})]
						})
					]
				}, b.path)), v.changedFiles > 12 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
					className: "at-more",
					children: [
						"+",
						v.changedFiles - 12,
						" more files"
					]
				})]
			}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "at-spark",
				role: "img",
				"aria-label": `+${v.additions} −${v.deletions} across ${v.changedFiles} files`,
				children: bars.map((b) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "at-bar-col",
					title: `${b.path}  +${b.add} −${b.del}`,
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "at-up",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", {
							className: "at-add",
							style: { height: `${Math.max(2, b.addH * 100)}%` }
						})
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "at-dn",
						children: b.del > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", {
							className: "at-del",
							style: { height: `${Math.max(4, b.delH * 100)}%` }
						})
					})]
				}, b.path))
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "at-diffnum",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("b", {
						className: "plus",
						children: ["+", v.additions.toLocaleString()]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("b", {
						className: "minus",
						children: ["−", v.deletions.toLocaleString()]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [v.changedFiles, " files"] })
				]
			}),
			size === "tile" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "at-badges",
				children: badges.map((b) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					title: b.path,
					children: b.name
				}, b.path))
			})
		] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "at-spark at-shimmer",
			"aria-label": "diff loading"
		})]
	});
}
function ArtifactViz({ item }) {
	const a = item.artifact;
	const portrait = a.h > a.w;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: `at-viz at-art${portrait ? " is-portrait" : ""}`,
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
			src: a.thumb,
			alt: `${a.title}: ${a.source}`,
			width: a.w || void 0,
			height: a.h || void 0,
			decoding: "async",
			draggable: false
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
			className: `at-art-kind k-${a.kind}`,
			children: a.kind === "device" ? "● live" : a.kind
		})]
	});
}
function AgentViz({ item, size }) {
	const p = item.thread?.pulse ?? item.card?.pulse;
	const who = item.thread ? item.thread.model : item.card ? `${item.card.assignee} · ${item.card.board}` : "";
	const ms = size === "chip" ? p.milestones.slice(-3) : p.milestones;
	const cur = ms.findIndex((m) => !m.done);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "at-viz at-agent",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "at-pulse",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { className: "at-beat" }),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", { children: p.pulse }),
				size !== "chip" && who && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "at-who",
					children: who
				})
			]
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ol", {
			className: "at-miles",
			"aria-label": "milestones",
			children: ms.map((m, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("li", {
				className: m.done ? "done" : i === cur ? "now" : "todo",
				title: m.label,
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: m.label })
			}, `${i}-${m.label}`))
		})]
	});
}
var BLOCK_LABEL = {
	needs_input: "needs your input",
	capability: "capability wall",
	transient: "flaky failure",
	dependency: "waiting on dependency"
};
var waitTxt = (m) => m < 60 ? `${Math.max(1, Math.round(m))}m` : m < 1440 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`;
/** Age gauge: 7 day-segments filled to how long this has waited (stale = red). One glance says "how overdue". */
function WaitGauge({ ageMin }) {
	const days = Math.min(7, Math.ceil(ageMin / 1440));
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
		className: `at-gauge${ageMin > 2880 ? " is-stale" : ""}`,
		role: "img",
		"aria-label": `waiting ${waitTxt(ageMin)}`,
		children: Array.from({ length: 7 }, (_, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { className: i < days ? "on" : "" }, i))
	});
}
/** Hero context: what else is live in the same stream, so the spotlight is never a lone sentence floating in a void. */
function Related({ of, items }) {
	const list = (items ?? []).filter((i) => i.id !== of.id).slice(0, 8);
	if (list.length === 0) return null;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
		className: "at-rel",
		"aria-label": `Also in ${of.stream}`,
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h4", { children: [
			"Also in ",
			of.stream,
			" · ",
			list.length,
			(items?.length ?? 0) > list.length ? "+" : ""
		] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", { children: list.map((i) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
			"data-tier": i.tier,
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { "aria-hidden": true }),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "k",
					children: i.kind
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: i.title }),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("time", { children: age(i.ageMin) })
			]
		}, i.id)) })]
	});
}
/** Decision: the ask is the picture. Big reason text, owner, urgency meter, how long it has waited. */
function DecisionViz({ item, size, related }) {
	const c = item.card;
	const kind = BLOCK_LABEL[c.blockKind] ?? (c.ownerAction ? "needs you" : c.blockKind || "blocked");
	const prio = Math.max(4, Math.min(100, Math.round(c.priority / 150 * 100)));
	const body = c.reason || c.status;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "at-viz at-dec",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "at-dec-top",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "at-glyph",
						"aria-hidden": true,
						children: "◆"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "at-kindchip",
						children: kind
					}),
					size !== "chip" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "at-dec-wait",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(WaitGauge, { ageMin: c.ageMin }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: waitTxt(c.ageMin) })]
					})
				]
			}),
			size !== "chip" && body && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "at-dec-body",
				children: body
			}),
			size === "hero" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Related, {
				of: item,
				items: related
			}),
			size !== "chip" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("dl", {
				className: "at-meta",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", { children: "owner" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dd", { children: c.assignee || "—" })] }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", { children: "board" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dd", { children: c.board })] }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", { children: "stream" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dd", { children: c.stream })] }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "at-prio",
						title: `priority ${c.priority}`,
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", { children: "priority" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("dd", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "at-meter",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { style: { width: `${prio}%` } })
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: c.priority })] })]
					})
				]
			})
		]
	});
}
/** Chat: a two-bubble transcript (ask, reply) with live / waiting state. */
function ChatViz({ item, size, related }) {
	const h = item.chat;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "at-viz at-chatv",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "at-chat-head",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: `at-live${h.live ? " on" : ""}`,
					"aria-hidden": true
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", { children: h.profile }),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
					className: "at-chat-n",
					children: [h.messageCount, " msgs"]
				}),
				h.waitingOnKevin && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "at-kindchip",
					children: "waiting on you"
				})
			]
		}), size !== "chip" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "at-bubbles",
			children: [h.lastAsk && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "at-bub ask",
				children: h.lastAsk
			}), h.lastReply && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "at-bub reply",
				children: h.lastReply
			})]
		}), size === "hero" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Related, {
			of: item,
			items: related
		})] })]
	});
}
/** Thread without a pulse: status ring + model + last words + PR count. */
function ThreadViz({ item, size, related }) {
	const t = item.thread;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "at-viz at-thread",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "at-dec-top",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: `at-ring s-${t.status}`,
						"aria-hidden": true
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "at-kindchip",
						children: t.status
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", {
						className: "at-who-top",
						children: t.model
					}),
					t.openPrCount > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "at-prbadge",
						children: [t.openPrCount, " PR"]
					})
				]
			}),
			size !== "chip" && t.lastPreview && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "at-dec-body",
				children: t.lastPreview
			}),
			size === "hero" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Related, {
				of: item,
				items: related
			})
		]
	});
}
function ServiceViz({ item, size, related }) {
	const s = item.service;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "at-viz at-svc",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: `at-bigdot s-${s.status}`,
				"aria-hidden": true
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "at-svc-state",
				children: s.status.toUpperCase()
			}),
			size !== "chip" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "at-dec-body",
				children: s.detail
			}),
			size === "hero" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Related, {
				of: item,
				items: related
			})
		]
	});
}
/** Router for items with no PR / artifact / pulse: each kind gets a purpose-built layout instead of a lone glyph. */
function PortalViz({ item, size, related }) {
	if (item.card) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(DecisionViz, {
		item,
		size,
		related
	});
	if (item.chat) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ChatViz, {
		item,
		size,
		related
	});
	if (item.thread) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ThreadViz, {
		item,
		size,
		related
	});
	if (item.service) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ServiceViz, {
		item,
		size,
		related
	});
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "at-viz at-dec",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "at-dec-top",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "at-glyph",
					"aria-hidden": true,
					children: "◎"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "at-kindchip",
					children: item.kind
				})]
			}),
			size !== "chip" && item.why && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "at-dec-body",
				children: item.why
			}),
			item.url && size === "hero" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("a", {
				className: "at-portal-open",
				href: item.url,
				target: "_blank",
				rel: "noreferrer",
				children: "open window ↗"
			})
		]
	});
}
// src/desk/attention/Stage.tsx
var DISMISS_KEY = "ripple.stage.dismissed";
var PIN_KEY = "ripple.stage.pinned";
var load = (k) => {
	try {
		const v = JSON.parse(sessionStorage.getItem(k) ?? "[]");
		return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, 200) : [];
	} catch {
		return [];
	}
};
var save = (k, v) => {
	try {
		sessionStorage.setItem(k, JSON.stringify(v));
	} catch {}
};
function boardHref(id, extra) {
	const u = new URL(location.href);
	u.searchParams.set("mode", "desk");
	u.searchParams.set("board", id);
	for (const [k, v] of Object.entries(extra ?? {})) u.searchParams.set(k, v);
	return u.toString();
}
/** Run a state change inside a view transition (cards glide to their new rank instead of popping). */
function glide(fn) {
	const d = document;
	if (d.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches && document.visibilityState === "visible") d.startViewTransition(() => (0, import_react_dom.flushSync)(fn));
	else fn();
}
function AttentionStage({ boardId, boardName, theme: theme0 }) {
	const [snap, setSnap] = (0, import_react.useState)(() => window.__HQ_SNAPSHOT__ ?? null);
	const [error, setError] = (0, import_react.useState)(null);
	const [focusId, setFocusId] = (0, import_react.useState)(null);
	const [pinned, setPinned] = (0, import_react.useState)(() => load(PIN_KEY));
	const [dismissed, setDismissed] = (0, import_react.useState)(() => new Set(load(DISMISS_KEY)));
	const [zoom, setZoom] = (0, import_react.useState)("focus");
	const [controls, setControls] = (0, import_react.useState)(false);
	const [theme, setTheme] = (0, import_react.useState)(theme0);
	const [voice, setVoice] = (0, import_react.useState)(null);
	const [levels, setLevels] = (0, import_react.useState)(() => Array(18).fill(0));
	const [intent, setIntent] = (0, import_react.useState)(null);
	const [ack, setAck] = (0, import_react.useState)(null);
	const root = (0, import_react.useRef)(null);
	const lastHeard = (0, import_react.useRef)("");
	const refresh = (0, import_react.useCallback)(async () => {
		if (window.__HQ_SNAPSHOT__) return;
		try {
			const r = await fetch("/api/hq/snapshot");
			if (!r.ok) throw new Error(`HTTP ${r.status}`);
			const data = await r.json();
			glide(() => {
				setSnap(data);
				setError(null);
			});
		} catch (e) {
			setError(e instanceof Error ? e.message : "offline");
		}
	}, []);
	(0, import_react.useEffect)(() => {
		refresh();
		const id = window.setInterval(() => void refresh(), 15e3);
		const vis = () => {
			if (document.visibilityState === "visible") refresh();
		};
		document.addEventListener("visibilitychange", vis);
		return () => {
			window.clearInterval(id);
			document.removeEventListener("visibilitychange", vis);
		};
	}, [refresh]);
	const items = (0, import_react.useMemo)(() => rank(snap), [snap]);
	const arr = (0, import_react.useMemo)(() => arrange(items, {
		focusId,
		pinned,
		dismissed
	}), [
		items,
		focusId,
		pinned,
		dismissed
	]);
	const spot = arr.spotlight;
	const live = (0, import_react.useMemo)(() => items.filter((i) => !dismissed.has(i.id)), [items, dismissed]);
	const latest = (0, import_react.useRef)({
		items,
		live,
		spot,
		dismissed,
		pinned
	});
	latest.current = {
		items,
		live,
		spot,
		dismissed,
		pinned
	};
	const runCmd = (0, import_react.useCallback)((c) => {
		const { live: L, spot: S, dismissed: D, pinned: P } = latest.current;
		const target = c.target ? resolveTarget(L, c.target) : S?.id ?? null;
		const item = target ? L.find((i) => i.id === target) : void 0;
		let said = "";
		let ok = true;
		switch (c.verb) {
			case "focus_card":
				if (item) {
					glide(() => setFocusId(item.id));
					said = `Showing ${item.title}.`;
				} else {
					ok = false;
					said = `I couldn't find ${c.target ?? "that"}.`;
				}
				break;
			case "open_diff":
				if (item?.pr) {
					glide(() => {
						setFocusId(item.id);
						setZoom("detail");
					});
					said = `Diff for ${item.pr.repo} #${item.pr.number}.`;
				} else {
					ok = false;
					said = "No diff for that.";
				}
				break;
			case "open_pr":
				if (item?.url) {
					glide(() => setFocusId(item.id));
					said = window.open(item.url, "_blank", "noopener") ? `Opened ${item.title}.` : `Showing ${item.title}; the browser blocked the new tab.`;
				} else {
					const ref = prRef(c.target ?? "", c.url);
					if (ref) said = window.open(`https://github.com/${ref.repo}/pull/${ref.number}`, "_blank", "noopener") ? `Opened ${ref.repo.split("/")[1]} PR ${ref.number}.` : `${ref.repo.split("/")[1]} PR ${ref.number} isn't on the stage yet and the browser blocked the new tab.`;
					else {
						ok = false;
						said = "Nothing to open.";
					}
				}
				break;
			case "switch_board":
				if (c.board || c.target) {
					said = `Switching to ${c.board ?? c.target}.`;
					const b = c.board ?? c.target;
					window.setTimeout(() => {
						location.href = boardHref(b);
					}, 60);
				} else {
					ok = false;
					said = "Which board?";
				}
				break;
			case "zoom":
				glide(() => setZoom(c.level ?? "focus"));
				said = `${c.level ?? "focus"} view.`;
				break;
			case "pin_artifact":
				if (item) {
					const next = P.includes(item.id) ? P.filter((x) => x !== item.id) : [...P, item.id].slice(-4);
					save(PIN_KEY, next);
					glide(() => setPinned(next));
					said = P.includes(item.id) ? `Unpinned ${item.title}.` : `Pinned ${item.title}.`;
				} else {
					ok = false;
					said = "Nothing to pin.";
				}
				break;
			case "dismiss_card":
				if (item) {
					const next = new Set(D);
					next.add(item.id);
					save(DISMISS_KEY, [...next]);
					glide(() => {
						setDismissed(next);
						setFocusId((f) => f === item.id ? null : f);
					});
					said = `Dismissed ${item.title}.`;
				} else {
					ok = false;
					said = "Nothing to dismiss.";
				}
				break;
			case "spotlight_next_attention": {
				const nx = step(L, S?.id, 1, D);
				const it = L.find((i) => i.id === nx);
				if (it) {
					glide(() => setFocusId(it.id));
					said = `${TIER_LABEL[it.tier]}: ${it.title}.`;
				} else {
					ok = false;
					said = "All clear.";
				}
				break;
			}
			case "show_controls":
				setControls(true);
				said = "Controls.";
		}
		setAck(said);
		emit("ripple:voice-ack", {
			verb: c.verb,
			ok,
			said
		});
		return {
			ok,
			said
		};
	}, []);
	const run = (0, import_react.useCallback)((c) => runCmd(c).said, [runCmd]);
	(0, import_react.useEffect)(() => connectStageVoice(runCmd), [runCmd]);
	const input = (0, import_react.useCallback)((e) => {
		const targetId = resolveTarget(latest.current.live, e.text);
		const cmd = e.final ? verbFromText(e.text) : null;
		const locked = !!cmd || e.final === true && (e.confidence ?? .85) >= .8 && !!targetId;
		(0, import_react_dom.flushSync)(() => setIntent({
			text: e.text,
			source: e.source,
			crystal: crystal(e, locked),
			targetId,
			at: performance.now()
		}));
		if (cmd) run(cmd);
		else if (e.final && targetId) run({
			verb: "focus_card",
			target: targetId
		});
	}, [run]);
	(0, import_react.useEffect)(() => {
		const onInput = (ev) => {
			const e = parseInput(ev.detail);
			if (e) input(e);
		};
		const onCmd = (ev) => {
			const c = parseCommand(ev.detail);
			if (c) run(c);
		};
		const onStatus = (ev) => {
			const s = parseStatus(ev.detail);
			if (!s) return;
			const heardKey = `${s.heard ?? ""}|${s.phase === "hearing" || s.phase === "listening" ? "p" : "f"}`;
			if (s.heard && heardKey !== lastHeard.current) {
				lastHeard.current = heardKey;
				input({
					source: "voice",
					text: s.heard,
					final: s.phase !== "hearing" && s.phase !== "listening"
				});
			}
			setVoice(s);
			setLevels((l) => [...l.slice(1), s.level ?? (s.phase === "hearing" || s.phase === "speaking" ? .5 : .04)]);
		};
		window.addEventListener("ripple:input", onInput);
		window.addEventListener("ripple:voice-command", onCmd);
		window.addEventListener("ripple:voice-status", onStatus);
		window.__rippleStage = {
			run,
			input,
			items: () => latest.current.live,
			spotlight: () => latest.current.spot?.id ?? null
		};
		return () => {
			window.removeEventListener("ripple:input", onInput);
			window.removeEventListener("ripple:voice-command", onCmd);
			window.removeEventListener("ripple:voice-status", onStatus);
			delete window.__rippleStage;
		};
	}, [input, run]);
	(0, import_react.useEffect)(() => {
		if (!intent) return;
		const t = window.setTimeout(() => setIntent(null), intent.crystal === "solid" ? 2400 : 4e3);
		return () => window.clearTimeout(t);
	}, [intent]);
	(0, import_react.useEffect)(() => {
		if (!ack) return;
		const t = window.setTimeout(() => setAck(null), 3200);
		return () => window.clearTimeout(t);
	}, [ack]);
	(0, import_react.useLayoutEffect)(() => {
		if (intent && root.current) root.current.dataset.reactMs = String(Math.round(performance.now() - intent.at));
	}, [intent]);
	const lastSpot = (0, import_react.useRef)(null);
	(0, import_react.useEffect)(() => {
		if (!spot || spot.id === lastSpot.current) return;
		lastSpot.current = spot.id;
		emit("ripple:stage-focus", {
			id: spot.id,
			kind: spot.kind,
			title: spot.title,
			url: spot.url,
			tier: spot.tier
		});
	}, [spot]);
	const hideT = (0, import_react.useRef)(0);
	const summon = (0, import_react.useCallback)(() => {
		setControls(true);
		window.clearTimeout(hideT.current);
	}, []);
	const release = (0, import_react.useCallback)(() => {
		window.clearTimeout(hideT.current);
		hideT.current = window.setTimeout(() => setControls(false), 2600);
	}, []);
	(0, import_react.useEffect)(() => {
		if (controls) release();
	}, [controls, release]);
	(0, import_react.useEffect)(() => {
		const onMove = (e) => {
			if (e.pointerType === "mouse" && e.clientY <= 8) summon();
		};
		const onKey = (e) => {
			if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.metaKey || e.ctrlKey) return;
			if (e.key === ".") setControls((c) => !c);
			else if (e.key === "Escape") {
				setControls(false);
				glide(() => {
					setFocusId(null);
					setZoom("focus");
				});
			} else if (e.key === "j" || e.key === "ArrowRight") run({ verb: "spotlight_next_attention" });
			else if (e.key === "k" || e.key === "ArrowLeft") {
				const p = step(latest.current.live, latest.current.spot?.id, -1, latest.current.dismissed);
				if (p) glide(() => setFocusId(p));
			} else if (e.key === "1" || e.key === "2" || e.key === "3") glide(() => setZoom([
				"overview",
				"focus",
				"detail"
			][Number(e.key) - 1]));
		};
		window.addEventListener("pointermove", onMove);
		window.addEventListener("keydown", onKey);
		return () => {
			window.removeEventListener("pointermove", onMove);
			window.removeEventListener("keydown", onKey);
		};
	}, [run, summon]);
	const swipe = (0, import_react.useRef)(null);
	const lastTap = (0, import_react.useRef)(0);
	const onSpotDown = (e) => {
		swipe.current = {
			x: e.clientX,
			y: e.clientY,
			t: performance.now()
		};
	};
	const onSpotUp = (e) => {
		const s = swipe.current;
		swipe.current = null;
		if (!s) return;
		const dx = e.clientX - s.x, dy = e.clientY - s.y;
		if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.4) {
			const p = step(latest.current.live, latest.current.spot?.id, dx < 0 ? 1 : -1, latest.current.dismissed);
			if (p) glide(() => setFocusId(p));
		} else if (dy > 90 && Math.abs(dy) > Math.abs(dx) * 1.6 && e.pointerType !== "mouse") run({ verb: "dismiss_card" });
		else if (Math.abs(dx) < 8 && Math.abs(dy) < 8) {
			const now = performance.now();
			if (now - lastTap.current < 320) glide(() => setZoom((z) => z === "detail" ? "focus" : "detail"));
			lastTap.current = now;
		}
	};
	const pick = (0, import_react.useCallback)((id) => glide(() => setFocusId(id)), []);
	const crystalOf = (id) => intent?.targetId === id ? intent.crystal : void 0;
	const s = snap?.summary;
	const tierCounts = (0, import_react.useMemo)(() => {
		const c = [
			0,
			0,
			0,
			0,
			0,
			0
		];
		for (const i of live) c[i.tier]++;
		return c;
	}, [live]);
	const phase = voice?.phase ?? "offline";
	const caption = intent?.text ?? (phase === "speaking" ? voice?.said : voice?.heard) ?? ack ?? "";
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "dk at-stage",
		ref: root,
		"data-testid": "attention-stage",
		"data-board": boardId,
		"data-theme": theme,
		"data-zoom": zoom,
		"data-spotlight": spot?.id ?? "",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: `at-edge${controls ? " is-open" : ""}`,
				"data-chrome": true,
				onPointerEnter: summon,
				onPointerLeave: release,
				onClick: summon,
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "at-edge-line",
					"aria-hidden": true
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("nav", {
					className: "at-bar",
					"aria-label": "Desk controls",
					"aria-hidden": !controls,
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", {
							className: "at-bar-name",
							children: boardName
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "at-bar-meta",
							children: s ? `${s.runningWorkers + s.runningThreads} live · ${s.openPrs} PRs · ${s.servicesUp}/${s.servicesTotal} up` : error ?? "connecting"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "at-bar-zoom",
							role: "group",
							"aria-label": "Zoom",
							children: [
								"overview",
								"focus",
								"detail"
							].map((z) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								tabIndex: controls ? 0 : -1,
								className: zoom === z ? "is-on" : "",
								onClick: () => glide(() => setZoom(z)),
								children: z
							}, z))
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							tabIndex: controls ? 0 : -1,
							onClick: () => setTheme((t) => t === "a" ? "b" : t === "b" ? "c" : "a"),
							children: "theme"
						}),
						dismissed.size > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							tabIndex: controls ? 0 : -1,
							onClick: () => {
								save(DISMISS_KEY, []);
								glide(() => setDismissed(/* @__PURE__ */ new Set()));
							},
							children: ["restore ", dismissed.size]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("a", {
							href: boardHref(boardId, { view: "windows" }),
							tabIndex: controls ? 0 : -1,
							children: "windows"
						})
					]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "at-heat",
				"aria-label": `${tierCounts[1]} need you, ${tierCounts[2]} failed, ${tierCounts[3]} fresh, ${tierCounts[4]} live`,
				children: [
					1,
					2,
					3,
					4,
					5
				].map((t) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", {
					className: `t${t}`,
					style: { flexGrow: tierCounts[t] }
				}, t))
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("main", {
				className: "at-main",
				children: [spot ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("section", {
					className: "at-spot",
					"aria-label": "Spotlight",
					onPointerDown: onSpotDown,
					onPointerUp: onSpotUp,
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(AttentionCard, {
						item: spot,
						size: zoom === "overview" ? "tile" : "hero",
						crystal: crystalOf(spot.id),
						related: live.filter((i) => i.id !== spot.id && i.stream === spot.stream)
					})
				}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("section", {
					className: "at-spot is-empty",
					"aria-label": "Spotlight",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "at-calm",
						children: error ? `HQ offline · ${error}` : snap ? "All clear. Nothing needs you." : "Waking the HQ…"
					})
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
					className: "at-rest",
					"aria-label": "Ranked by attention",
					children: [arr.pinned.map((i) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(AttentionCard, {
						item: i,
						size: zoom === "overview" ? "chip" : "tile",
						crystal: crystalOf(i.id),
						onPick: pick
					}, i.id)), arr.rest.slice(0, zoom === "overview" ? 80 : 47).map((i) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(AttentionCard, {
						item: i,
						size: zoom === "overview" ? "chip" : "tile",
						crystal: crystalOf(i.id),
						onPick: pick
					}, i.id))]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: `at-voice p-${phase}${caption ? " has-cap" : ""}`,
				"data-chrome": true,
				"data-testid": "voice-pill",
				role: "status",
				"aria-live": "polite",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { className: "at-orb" }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "at-wave",
						"aria-hidden": true,
						children: levels.map((l, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { style: { transform: `scaleY(${.12 + l * .88})` } }, i))
					}),
					caption && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: `at-caption c-${intent?.crystal ?? "solid"}`,
						children: [intent && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("em", { children: intent.source }), caption]
					}),
					voice?.delegation && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "at-deleg",
						title: voice.delegation.status,
						children: ["→ ", voice.delegation.title]
					})
				]
			})
		]
	});
}
export { AttentionStage };
