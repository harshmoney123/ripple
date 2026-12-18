import type { HqArtifact, HqHermesSession, HqKanbanCard, HqPr, HqService, HqSnapshot, HqThread, StreamId } from "../hqTypes";

/**
 * Deterministic attention ranking for the HQ stage. Same snapshot in → same order out (no clocks, no randomness).
 *
 *   tier 1  needs Kevin: an owner decision / approval (owner-blocked card, chat waiting on him, review requested)
 *   tier 2  just failed: red CI, an errored thread, a service down, a card blocked by an error
 *   tier 3  fresh visual ready for review: a fresh artifact/screenshot, a fresh ready PR diff, a thread that just finished with a PR
 *   tier 4  actively streaming work: running threads, running workers, live chats, draft PRs moving
 *   tier 5  quiet / done
 *
 * score = (6 - tier) * 10_000 + freshness (0..999, newer is higher) + small within-tier bonuses (< 1_000 total),
 * so a tier can never outrank a better tier. Ties break on id.
 */
export type Tier = 1 | 2 | 3 | 4 | 5;
export type ItemKind = "decision" | "pr" | "agent" | "artifact" | "chat" | "service";

export interface AttentionItem {
  id: string;
  kind: ItemKind;
  tier: Tier;
  score: number;
  title: string;
  why: string;
  stream: StreamId | "fleet";
  ageMin: number;
  url?: string;
  pr?: HqPr;
  thread?: HqThread;
  card?: HqKanbanCard;
  chat?: HqHermesSession;
  artifact?: HqArtifact;
  service?: HqService;
}

export const TIER_LABEL: Record<Tier, string> = { 1: "Needs you", 2: "Failed", 3: "Fresh", 4: "Live", 5: "Quiet" };

const FRESH_PR_MIN = 24 * 60;
/** A blocked card older than this is a leftover log dump, never "needs you" (mirrors server STALE_OWNER_MIN). */
export const STALE_OWNER_MIN = 48 * 60;
/** An errored-but-not-owner blocked card stops counting as "just failed" after a day. */
export const STALE_FAILED_MIN = 24 * 60;
const FRESH_ARTIFACT_MIN = 90;
const FRESH_DONE_MIN = 45;

const fresh = (ageMin: number) => 999 - Math.min(999, Math.max(0, Math.round(ageMin)));
const mk = (base: Omit<AttentionItem, "score">, bonus = 0): AttentionItem => ({ ...base, score: (6 - base.tier) * 10_000 + fresh(base.ageMin) + bonus });

export function prTier(pr: HqPr): { tier: Tier; why: string } {
  const v = pr.visual;
  if (v && /CHANGES_REQUESTED|REVIEW_REQUIRED/.test(v.reviewDecision)) return { tier: 1, why: v.reviewDecision === "CHANGES_REQUESTED" ? "changes requested" : "review requested" };
  if (v?.ci === "fail") return { tier: 2, why: "CI failed" };
  if (v?.mergeable === "CONFLICTING") return { tier: 2, why: "merge conflict" };
  if (pr.isDraft) return pr.ageMin <= FRESH_PR_MIN ? { tier: 4, why: "draft, moving" } : { tier: 5, why: "draft" };
  if (v?.ci === "pending") return { tier: 4, why: "CI running" };
  if (pr.ageMin <= FRESH_PR_MIN) return { tier: 3, why: v?.ci === "pass" ? "green, ready to ship" : "fresh diff" };
  return { tier: 5, why: v?.ci === "pass" ? "green, waiting" : "open" };
}

export function rank(snap: HqSnapshot | null): AttentionItem[] {
  if (!snap) return [];
  const out: AttentionItem[] = [];
  const decided = snap.decidedAction;

  for (const c of snap.kanban.blocked) {
    const owner = c.ownerAction && c.ageMin <= STALE_OWNER_MIN;
    const errored = !c.ownerAction && c.ageMin <= STALE_FAILED_MIN && /transient|capability|error|fail/i.test(`${c.blockKind} ${c.reason}`);
    if (!owner && !errored) continue;
    out.push(mk({
      id: `card:${c.id}`, kind: "decision", tier: owner ? 1 : 2, title: c.title, why: c.reason || (owner ? "waiting on you" : c.blockKind),
      stream: c.stream, ageMin: c.ageMin, card: c,
    }, decided.taskId === c.id ? 500 : Math.min(400, c.priority * 10)));
  }

  for (const h of snap.hermes) {
    if (h.waitingOnKevin) out.push(mk({ id: `chat:${h.profile}:${h.id}`, kind: "chat", tier: 1, title: h.title, why: h.lastReply || "waiting on you", stream: h.stream, ageMin: h.ageMin, chat: h }, decided.sessionId === h.id ? 500 : 0));
    else if (h.live) out.push(mk({ id: `chat:${h.profile}:${h.id}`, kind: "chat", tier: 4, title: h.title, why: h.lastAsk || h.profile, stream: h.stream, ageMin: h.ageMin, chat: h }));
  }

  for (const pr of snap.prs) {
    const { tier, why } = prTier(pr);
    const v = pr.visual;
    // bigger, greener diffs float up within a tier: they're what review time buys most of
    const bonus = (decided.kind === "pr" && decided.url === pr.url ? 600 : 0) + (v ? Math.min(200, Math.round(Math.log10(1 + v.additions + v.deletions) * 50)) : 0);
    out.push(mk({ id: `pr:${pr.repo}#${pr.number}`, kind: "pr", tier, title: pr.title, why, stream: pr.stream, ageMin: pr.ageMin, url: pr.url, pr }, bonus));
  }

  for (const t of snap.threads) {
    let tier: Tier | null = null;
    let why = "";
    if (t.status === "failed") { tier = 2; why = "errored"; }
    else if (t.status === "running") { tier = 4; why = t.pulse?.pulse || "working"; }
    else if (t.status === "completed" && t.ageMin <= FRESH_DONE_MIN && t.openPrCount > 0) { tier = 3; why = `just finished · ${t.openPrCount} PR`; }
    else if (t.ageMin <= FRESH_DONE_MIN) { tier = 5; why = t.status; }
    if (tier === null) continue;
    out.push(mk({ id: `thread:${t.id}`, kind: "agent", tier, title: t.title, why, stream: t.stream, ageMin: t.ageMin, url: t.url, thread: t }, t.pinned ? 100 : 0));
  }

  for (const c of snap.kanban.running) {
    out.push(mk({ id: `card:${c.id}`, kind: "agent", tier: 4, title: c.title, why: c.pulse?.pulse || c.assignee, stream: c.stream, ageMin: c.ageMin, card: c }, Math.min(400, c.priority * 10)));
  }

  for (const a of snap.artifacts ?? []) {
    const isFresh = a.kind === "device" || a.ageMin <= FRESH_ARTIFACT_MIN;
    out.push(mk({ id: a.id, kind: "artifact", tier: isFresh ? 3 : 5, title: a.title, why: a.source, stream: "fleet", ageMin: a.ageMin, artifact: a }, a.kind === "device" ? 300 : 0));
  }

  for (const s of snap.services) {
    if (s.status === "down") out.push(mk({ id: `svc:${s.id}`, kind: "service", tier: 2, title: `${s.name} is down`, why: s.detail, stream: "fleet", ageMin: 0, url: s.url, service: s }));
  }

  // de-dupe by id (a card may be both blocked and running across boards) keeping the best score
  const best = new Map<string, AttentionItem>();
  for (const it of out) {
    const prev = best.get(it.id);
    if (!prev || it.score > prev.score) best.set(it.id, it);
  }
  return [...best.values()].sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** The stage's arrangement: what sits front-and-centre, what's pinned beside it, and the ranked rest. */
export interface Arrangement {
  spotlight: AttentionItem | null;
  pinned: AttentionItem[];
  rest: AttentionItem[];
}

export function arrange(items: AttentionItem[], opts: { focusId?: string | null; pinned?: readonly string[]; dismissed?: ReadonlySet<string> } = {}): Arrangement {
  const dismissed = opts.dismissed ?? new Set<string>();
  const live = items.filter((i) => !dismissed.has(i.id));
  const spotlight = (opts.focusId ? live.find((i) => i.id === opts.focusId) : undefined) ?? live[0] ?? null;
  const pinSet = new Set(opts.pinned ?? []);
  const pinned = (opts.pinned ?? []).map((id) => live.find((i) => i.id === id)).filter((i): i is AttentionItem => !!i && i.id !== spotlight?.id);
  const rest = live.filter((i) => i.id !== spotlight?.id && !pinSet.has(i.id));
  return { spotlight, pinned, rest };
}

/** Next/previous spotlight in ranked order (wraps). Used by swipe, `j/k` and the `spotlight_next_attention` verb. */
export function step(items: AttentionItem[], currentId: string | null | undefined, dir: 1 | -1, dismissed?: ReadonlySet<string>): string | null {
  const live = items.filter((i) => !dismissed?.has(i.id));
  if (live.length === 0) return null;
  const i = live.findIndex((x) => x.id === currentId);
  if (i < 0) return live[dir === 1 ? Math.min(1, live.length - 1) : live.length - 1]!.id;
  return live[(i + dir + live.length) % live.length]!.id;
}

/** Resolve a spoken / free-text target ("PR 26", "ripple 26", "t_9ef2a912", "the S22") to an item id. */
export function resolveTarget(items: AttentionItem[], target: string | undefined): string | null {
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
    const byRepo = prs.find((i) => low.includes(i.pr!.repo.split("/")[1]!.toLowerCase()));
    if (byRepo ?? prs[0]) return (byRepo ?? prs[0])!.id;
  }
  const words = low.split(/[^a-z0-9+]+/).filter((w) => w.length > 2 && !["the", "card", "open", "show", "focus", "on", "and"].includes(w));
  if (words.length === 0) return null;
  let best: { id: string; hits: number } | null = null;
  for (const i of items) {
    const hay = `${i.title} ${i.why} ${i.pr?.repo ?? ""} ${i.artifact?.source ?? ""}`.toLowerCase();
    const hits = words.filter((w) => hay.includes(w)).length;
    if (hits > 0 && (!best || hits > best.hits)) best = { id: i.id, hits };
  }
  return best?.id ?? null;
}

/** Diff "shape" for a sparkline: per-file bars on a log scale so one 4k-line file doesn't flatten the rest. */
export function diffBars(files: { path: string; additions: number; deletions: number }[], max = 12): { path: string; name: string; add: number; del: number; addH: number; delH: number }[] {
  const top = [...files].sort((a, b) => b.additions + b.deletions - (a.additions + a.deletions) || (a.path < b.path ? -1 : 1)).slice(0, max);
  const peak = Math.max(1, ...top.map((f) => Math.log10(1 + f.additions + f.deletions)));
  return top.map((f) => {
    const total = Math.log10(1 + f.additions + f.deletions) / peak;
    const share = f.additions + f.deletions === 0 ? 0 : f.additions / (f.additions + f.deletions);
    return { path: f.path, name: f.path.split("/").pop() ?? f.path, add: f.additions, del: f.deletions, addH: +(total * share).toFixed(3), delH: +(total * (1 - share)).toFixed(3) };
  });
}

/** One-glance verdict for a PR card. */
export function verdict(pr: HqPr): { glyph: string; text: string; tone: "ok" | "bad" | "wait" | "dim" } {
  const v = pr.visual;
  if (v?.reviewDecision === "CHANGES_REQUESTED") return { glyph: "↺", text: "changes asked", tone: "bad" };
  if (v?.ci === "fail") return { glyph: "✕", text: "CI red", tone: "bad" };
  if (v?.mergeable === "CONFLICTING") return { glyph: "⚠", text: "conflict", tone: "bad" };
  if (pr.isDraft) return { glyph: "◌", text: "draft", tone: "dim" };
  if (v?.ci === "pending") return { glyph: "◐", text: "CI running", tone: "wait" };
  if (v?.ci === "pass") return { glyph: "✓", text: "ship it", tone: "ok" };
  return { glyph: "·", text: v ? "no CI" : "…", tone: "dim" };
}
