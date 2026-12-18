/**
 * Ripple HQ: live, deterministic command spine for the Ripple Spatial Desk.
 *
 * Reads live state directly (read-only SQLite + cached async GitHub PRs + local z0live state +
 * saved Ripple boards) so the HQ board shows real T3 Code threads, Hermes chats across all profiles,
 * Kanban running/ready/blocked queues, open PRs, live services, and spatial boards — and closes the
 * loop with safe, validated actions (capture to Kanban/queue, unblock, comment, inspect transcripts).
 *
 * Zero new daemons, zero extra ports: mounted on `server/serve.ts` behind Ripple's existing token
 * and CSRF (`x-ripple: 1` + origin) guard. Every external source degrades honestly to `unknown` or
 * empty lists when absent (e.g., CI runners or offline hosts).
 */
import { Database } from 'bun:sqlite';
import { execFile, execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import {
  artifacts as visualArtifacts,
  prVisualFor,
  readKanbanPulse,
  readT3Pulse,
  refreshArtifactsAsync,
  refreshPrVisualAsync,
  type HqAgentPulse,
  type HqArtifact,
  type HqPrVisual,
} from './hqVisual';

export type { HqAgentPulse, HqArtifact, HqPrVisual } from './hqVisual';

export type StreamId = 'elements' | 'ripple' | 'z0live' | 'limitless' | 'director' | 'fleet';

export interface StreamMeta {
  id: StreamId;
  name: string;
  tagline: string;
  keyRepos: string[];
}

export const STREAMS: StreamMeta[] = [
  { id: 'elements', name: 'Elements', tagline: 'Mobile & desktop daily driver (t3code fork + Dash)', keyRepos: ['kvnloo/elements', 'kvnloo/dash'] },
  { id: 'ripple', name: 'Ripple', tagline: 'Spatial desk, Room canvas & ephemeral-ui cards', keyRepos: ['kvnloo/ripple', 'kvnloo/ephemeral-ui'] },
  { id: 'z0live', name: 'z0live & Atlases', tagline: 'Voice lanes, 10-ft TV & Radial Atlas family', keyRepos: ['kvnloo/z0live', 'kvnloo/z0live-tv', 'kvnloo/radial-atlas', 'kvnloo/taste-skill'] },
  { id: 'limitless', name: 'Limitless & Flow', tagline: 'Body twin, health telemetry, nutrition & flow', keyRepos: ['kvnloo/limitless', 'kvnloo/OpenNutriTracker', 'kvnloo/noop'] },
  { id: 'director', name: 'Director & Worlds', tagline: 'Dream-loop films, 3D worlds, games & pretotypes', keyRepos: ['kvnloo/dream-loop', 'kvnloo/fframestudio', 'kvnloo/oasis-avatar', 'kvnloo/gods-eye-view'] },
  { id: 'fleet', name: 'Zer0 Fleet & OSS', tagline: 'Home infra, Hermes core, routing & upstream PRs', keyRepos: ['kvnloo/home', 'kvnloo/hermes-agent', 'kvnloo/z0intelligence', 'kvnloo/oss-factory'] },
];

const STREAM_PATTERNS: [StreamId, RegExp][] = [
  ['ripple', /\b(ripple|ephemeral[- ]?ui|canvas[- ]?wm|spatial[- ]?desk|intent[- ]?surface|eui\d|app[- ]?card)\b/i],
  ['elements', /\b(elements|t3code|z0code|dash\b|hermes[- ]?android|hermex|s25|s22|android|apk|liquid[- ]?glass|discord.*stt|stt.*discord)\b/i],
  ['limitless', /\b(limitless|smartscale|body[- ]?twin|noop\b|opennutritracker|foodlog|carol[- ]?rehit|meal[- ]?app|health|biometric|nutrition|flow[- ]?engineering)\b/i],
  ['z0live', /\b(z0live|radial[- ]?atlas|taste[- ]?skill|taste[- ]?atlas|sound[- ]?atlas|memory[- ]?atlas|film[- ]?atlas|cookbook|tv[- ]?dashboard|studio[- ]?atlas)\b/i],
  ['director', /\b(director|dream[- ]?loop|dirt[- ]?to[- ]?ai|quackles|fframestudio|oasis[- ]?avatar|gods[- ]?eye|gev\b|launch[- ]?videos|creature|blender|portfolio|game[- ]?tech|arcade|sports[- ]?engine|scj\b|elite[- ]?home|pretotype)\b/i],
  ['fleet', /\b(home\b|hermes[- ]?agent|z0intelligence|oss[- ]?factory|passd|semantic[- ]?router|z0evals|vllm[- ]?sr|kanban|seat|routing|boat\b|fable|approval|cleanup|disk|gateway|agentsview|company[- ]?as[- ]?code|watchdog|pc\b|matt\b|physlib|deploy)\b/i],
];

export function classifyStream(text: string, repoHint?: string): StreamId {
  const hay = `${repoHint ?? ''} ${text}`;
  for (const [id, rx] of STREAM_PATTERNS) {
    if (rx.test(hay)) return id;
  }
  return 'fleet';
}

export interface HqThread {
  id: string;
  title: string;
  status: 'running' | 'completed' | 'failed' | 'idle' | 'unknown';
  settled: boolean;
  pinned: boolean;
  model: string;
  updatedAt: string;
  ageMin: number;
  stream: StreamId;
  url: string;
  openPrCount: number;
  prUrls: string[];
  lastPreview: string;
  /** live file/tool pulse + milestone pills (running threads only) */
  pulse?: HqAgentPulse;
}

export interface HqHermesSession {
  id: string;
  profile: string;
  title: string;
  live: boolean;
  source: string;
  messageCount: number;
  updatedAt: string;
  ageMin: number;
  stream: StreamId;
  lastAsk: string;
  lastReply: string;
  waitingOnKevin: boolean;
}

export interface HqKanbanCard {
  id: string;
  board: string;
  title: string;
  status: string;
  assignee: string;
  priority: number;
  updatedAt: string;
  ageMin: number;
  stream: StreamId;
  blockKind: string;
  reason: string;
  ownerAction: boolean;
  /** live heartbeat pulse + event milestones (running cards only) */
  pulse?: HqAgentPulse;
}

export interface HqKanbanBoardCount {
  slug: string;
  running: number;
  ready: number;
  blocked: number;
  todo: number;
  triage: number;
  done: number;
}

export interface HqPr {
  repo: string;
  number: number;
  title: string;
  url: string;
  isDraft: boolean;
  updatedAt: string;
  ageMin: number;
  stream: StreamId;
  /** diff shape + CI verdict, once the batched GraphQL refresh has seen it */
  visual?: HqPrVisual;
}

export interface HqService {
  id: string;
  name: string;
  status: 'up' | 'down' | 'unknown';
  detail: string;
  url?: string;
}

export interface HqBoardLink {
  id: string;
  name: string;
  workspaces: number;
  windows: number;
  stream: StreamId;
}

export interface HqCaptureItem {
  line: string;
  target: string;
  stream?: string;
  queuedAt: string;
  result?: string;
}

export interface HqDecidedAction {
  kind: 'pr' | 'kanban' | 'chat' | 'clear';
  title: string;
  why: string;
  stream: StreamId;
  actionLabel: string;
  url?: string;
  taskId?: string;
  board?: string;
  threadId?: string;
  profile?: string;
  sessionId?: string;
}

export interface HqStreamRollup {
  id: StreamId;
  name: string;
  tagline: string;
  running: number;
  waiting: number;
  openPrs: number;
  readyPrs: number;
  blocked: number;
  ready: number;
  threads: number;
  boards: { id: string; name: string }[];
  topItem: string;
}

export interface HqSnapshot {
  v: 1;
  generatedAt: string;
  t3BaseUrl: string;
  t3EnvId: string;
  summary: {
    runningThreads: number;
    runningWorkers: number;
    blockedCards: number;
    ownerBlockedCards: number;
    readyCards: number;
    openPrs: number;
    readyPrs: number;
    waitingChats: number;
    servicesUp: number;
    servicesTotal: number;
    boardsCount: number;
  };
  decidedAction: HqDecidedAction;
  streams: HqStreamRollup[];
  threads: HqThread[];
  hermes: HqHermesSession[];
  kanban: {
    boards: HqKanbanBoardCount[];
    running: HqKanbanCard[];
    blocked: HqKanbanCard[];
    ready: HqKanbanCard[];
  };
  prs: HqPr[];
  prsFreshness: 'live' | 'cached' | 'unknown';
  services: HqService[];
  boards: HqBoardLink[];
  recentCaptures: HqCaptureItem[];
  /** fresh visual artifacts (device screenshot, mirror, render frames) as thumbnails */
  artifacts?: HqArtifact[];
}

export interface HqConfig {
  sessionDir: string;
  boardsDir: string;
  t3DbPath?: string;
  hermesHome?: string;
  t3BaseUrl?: string;
  t3EnvId?: string;
  z0liveStateUrl?: string;
  ghAuthor?: string;
  disableExternal?: boolean;
  hermesBin?: string;
}

export interface TranscriptMessage {
  role: string;
  text: string;
  timestamp: string;
}

const VALID_BOARDS = new Set(['default', 'z0live', 'rsi', 'upstream', 'gev']);
const TASK_ID_RE = /^t_[a-f0-9]{6,16}$/;
const PROFILE_RE = /^[a-z0-9][a-z0-9_-]{0,23}$/;

function ageMinutes(isoOrEpoch: string | number | null | undefined, nowMs: number): number {
  if (isoOrEpoch === null || isoOrEpoch === undefined || isoOrEpoch === '') return 99999;
  let ms = NaN;
  if (typeof isoOrEpoch === 'number') {
    ms = isoOrEpoch > 1e12 ? isoOrEpoch : isoOrEpoch * 1000;
  } else {
    const n = Number(isoOrEpoch);
    if (Number.isFinite(n) && n > 1e8) ms = n > 1e12 ? n : n * 1000;
    else ms = Date.parse(isoOrEpoch);
  }
  if (!Number.isFinite(ms)) return 99999;
  return Math.max(0, Math.round((nowMs - ms) / 60_000));
}

function toIso(isoOrEpoch: string | number | null | undefined): string {
  if (isoOrEpoch === null || isoOrEpoch === undefined || isoOrEpoch === '') return '';
  if (typeof isoOrEpoch === 'number') {
    const ms = isoOrEpoch > 1e12 ? isoOrEpoch : isoOrEpoch * 1000;
    return Number.isFinite(ms) ? new Date(ms).toISOString() : '';
  }
  const n = Number(isoOrEpoch);
  if (Number.isFinite(n) && n > 1e8) return new Date(n > 1e12 ? n : n * 1000).toISOString();
  const parsed = Date.parse(isoOrEpoch);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : String(isoOrEpoch);
}

function openRo(path: string): Database | null {
  if (!path || !existsSync(path)) return null;
  // WAL-mode SQLite databases (such as Hermes kanban.db) need -shm mapping, which bun:sqlite's
  // { readonly: true } rejects with SQLITE_CANTOPEN; opening with { create: false } and enforcing
  // PRAGMA query_only=ON works on WAL DBs while staying strictly read-only.
  try {
    const db = new Database(path, { create: false });
    db.exec('PRAGMA query_only=ON; PRAGMA busy_timeout=250;');
    return db;
  } catch {
    try {
      const db = new Database(path, { readonly: true });
      db.exec('PRAGMA busy_timeout=250;');
      return db;
    } catch {
      return null;
    }
  }
}

function clip(s: unknown, max = 180): string {
  const clean = String(s ?? '').replace(/\s+/g, ' ').trim();
  return clean.length > max ? clean.slice(0, max - 1) + '…' : clean;
}

function looksWaitingOnOwner(text: string): boolean {
  const t = text.trim();
  if (!t) return false;
  if (/\?\s*$/.test(t)) return true;
  return /\b(ok to|want me to|should i|pick one|which (one|direction)|reply with|your ok|approve|ready to merge|confirm)\b/i.test(t.slice(-260));
}

// ---------- T3 Code collector ----------
function readT3Threads(dbPath: string, t3BaseUrl: string, t3EnvId: string, nowMs: number): HqThread[] {
  const db = openRo(dbPath);
  if (!db) return [];
  try {
    const rows = db
      .query(
        `SELECT thread_id, title, updated_at, payload_json
         FROM orchestration_v2_projection_threads
         WHERE deleted_at IS NULL AND archived_at IS NULL
         ORDER BY updated_at DESC
         LIMIT 90`,
      )
      .all() as { thread_id: string; title: string; updated_at: string; payload_json: string }[];

    // Latest run status per thread
    const runStatus = new Map<string, string>();
    try {
      const rRows = db
        .query(
          `SELECT r.thread_id, r.status
           FROM orchestration_v2_projection_runs r
           INNER JOIN (
             SELECT thread_id, MAX(ordinal) AS max_ord
             FROM orchestration_v2_projection_runs
             GROUP BY thread_id
           ) m ON r.thread_id = m.thread_id AND r.ordinal = m.max_ord`,
        )
        .all() as { thread_id: string; status: string }[];
      for (const r of rRows) runStatus.set(r.thread_id, r.status);
    } catch { /* ignore */ }

    // Open PR links per thread
    const prMap = new Map<string, string[]>();
    try {
      const pRows = db
        .query(`SELECT thread_id, url, snapshot_json FROM projection_thread_pull_requests`)
        .all() as { thread_id: string; url: string; snapshot_json: string | null }[];
      for (const p of pRows) {
        let open = true;
        if (p.snapshot_json) {
          try {
            const snap = JSON.parse(p.snapshot_json) as { state?: string };
            if (snap.state && snap.state.toLowerCase() !== 'open') open = false;
          } catch { /* keep */ }
        }
        if (!open) continue;
        const arr = prMap.get(p.thread_id) ?? [];
        arr.push(p.url);
        prMap.set(p.thread_id, arr);
      }
    } catch { /* ignore */ }

    // Latest message snippet per thread (prefer payload_json.text / search_text, fallback to turn_items)
    const msgStmt = db.prepare(
      `SELECT role, search_text, payload_json FROM orchestration_v2_projection_messages
       WHERE thread_id = ? ORDER BY created_at DESC LIMIT 1`,
    );
    const turnItemStmt = db.prepare(
      `SELECT type, payload_json FROM orchestration_v2_projection_turn_items
       WHERE thread_id = ? AND type IN ('user_message', 'assistant_message')
       ORDER BY rowid DESC LIMIT 1`,
    );

    const out: HqThread[] = [];
    for (const r of rows) {
      if (r.thread_id.startsWith('thread:subagent:')) continue;
      let payload: Record<string, unknown> = {};
      try { payload = JSON.parse(r.payload_json || '{}'); } catch { /* ignore */ }
      const lineage = payload.lineage as { parentThreadId?: string | null } | undefined;
      if (lineage?.parentThreadId) continue;

      const rawStatus = (runStatus.get(r.thread_id) ?? 'idle').toLowerCase();
      const status: HqThread['status'] =
        rawStatus === 'running' || rawStatus === 'starting' || rawStatus === 'queued'
          ? 'running'
          : rawStatus === 'completed'
            ? 'completed'
            : rawStatus === 'failed'
              ? 'failed'
              : 'idle';
      const settled = Boolean(payload.settledAt);
      const pinned = Boolean(payload.pinnedAt);
      const ms = payload.modelSelection as { model?: string } | undefined;
      const model = ms?.model ?? String(payload.providerInstanceId ?? 'unknown');
      const prs = prMap.get(r.thread_id) ?? [];
      let lastPreview = '';
      try {
        const ti = turnItemStmt.get(r.thread_id) as { type: string; payload_json: string } | null;
        if (ti?.payload_json) {
          const tp = JSON.parse(ti.payload_json) as { text?: string };
          if (tp.text) lastPreview = `${ti.type === 'user_message' ? 'You: ' : ''}${clip(tp.text, 150)}`;
        }
        if (!lastPreview) {
          const m = msgStmt.get(r.thread_id) as { role: string; search_text: string | null; payload_json: string | null } | null;
          if (m) {
            let txt = m.search_text ?? '';
            if (!txt && m.payload_json) {
              try { txt = String((JSON.parse(m.payload_json) as { text?: string }).text ?? ''); } catch { /* ignore */ }
            }
            if (txt) lastPreview = `${m.role === 'user' ? 'You: ' : ''}${clip(txt, 150)}`;
          }
        }
      } catch { /* ignore */ }

      const updatedAt = toIso(r.updated_at);
      out.push({
        id: r.thread_id,
        title: r.title || '(untitled thread)',
        status,
        settled,
        pinned,
        model,
        updatedAt,
        ageMin: ageMinutes(updatedAt, nowMs),
        stream: classifyStream(`${r.title} ${lastPreview}`),
        url: `${t3BaseUrl.replace(/\/$/, '')}/${encodeURIComponent(t3EnvId)}/${encodeURIComponent(r.thread_id)}`,
        openPrCount: prs.length,
        prUrls: prs,
        lastPreview,
      });
      if (out.length >= 40) break;
    }
    return out;
  } catch {
    return [];
  } finally {
    db.close();
  }
}

// ---------- Hermes profiles collector ----------
function readHermesSessions(hermesHome: string, nowMs: number): HqHermesSession[] {
  const candidates: { profile: string; path: string }[] = [];
  const rootDb = join(hermesHome, 'state.db');
  if (existsSync(rootDb)) candidates.push({ profile: 'default', path: rootDb });
  const profDir = join(hermesHome, 'profiles');
  if (existsSync(profDir)) {
    try {
      for (const name of readdirSync(profDir)) {
        if (!PROFILE_RE.test(name)) continue;
        const p = join(profDir, name, 'state.db');
        if (existsSync(p)) candidates.push({ profile: name, path: p });
      }
    } catch { /* ignore */ }
  }

  const all: HqHermesSession[] = [];
  const cutoffSec = nowMs / 1000 - 72 * 3600;

  for (const cand of candidates) {
    const db = openRo(cand.path);
    if (!db) continue;
    try {
      const rows = db
        .query(
          `SELECT id, title, source, started_at, ended_at, last_activity_at, message_count
           FROM sessions
           WHERE COALESCE(last_activity_at, started_at) >= ?
             AND COALESCE(hidden, 0) = 0
             AND COALESCE(archived, 0) = 0
           ORDER BY COALESCE(last_activity_at, started_at) DESC
           LIMIT 8`,
        )
        .all(cutoffSec) as {
          id: string;
          title: string | null;
          source: string | null;
          started_at: number | null;
          ended_at: number | null;
          last_activity_at: number | null;
          message_count: number | null;
        }[];

      const msgStmt = db.prepare(
        `SELECT role, content FROM messages
         WHERE session_id = ? AND role IN ('user', 'assistant') AND content IS NOT NULL AND content != ''
         ORDER BY id DESC LIMIT 6`,
      );

      for (const r of rows) {
        const msgCount = Number(r.message_count ?? 0);
        if (msgCount === 0 && !r.title) continue;
        const ts = r.last_activity_at ?? r.started_at ?? 0;
        const age = ageMinutes(ts, nowMs);
        const live = r.ended_at === null && age <= 20;

        let lastAsk = '';
        let lastReply = '';
        let lastRole = '';
        try {
          const msgs = msgStmt.all(r.id) as { role: string; content: string }[];
          for (const m of msgs) {
            if (!lastRole) lastRole = m.role;
            if (!lastReply && m.role === 'assistant') lastReply = clip(m.content, 170);
            if (!lastAsk && m.role === 'user') lastAsk = clip(m.content, 140);
          }
        } catch { /* ignore */ }

        const title = clip(r.title || lastAsk || `${cand.profile} session`, 96);
        // Skip noisy cron heartbeats with 0-2 messages unless live
        if (!live && msgCount <= 2 && /self-heal|heartbeat|cron|tick/i.test(title)) continue;

        const waitingOnKevin = !live && lastRole === 'assistant' && looksWaitingOnOwner(lastReply);
        all.push({
          id: r.id,
          profile: cand.profile,
          title,
          live,
          source: r.source ?? 'cli',
          messageCount: msgCount,
          updatedAt: toIso(ts),
          ageMin: age,
          stream: classifyStream(`${cand.profile} ${title} ${lastAsk}`),
          lastAsk,
          lastReply,
          waitingOnKevin,
        });
      }
    } catch { /* ignore */ } finally {
      db.close();
    }
  }

  return all
    .sort((a, b) => Number(b.live) - Number(a.live) || Number(b.waitingOnKevin) - Number(a.waitingOnKevin) || a.ageMin - b.ageMin)
    .slice(0, 35);
}

// ---------- Hermes Kanban collector ----------
function readKanban(hermesHome: string, nowMs: number): HqSnapshot['kanban'] {
  const boardDbs: { slug: string; path: string }[] = [];
  const defDb = join(hermesHome, 'kanban.db');
  if (existsSync(defDb)) boardDbs.push({ slug: 'default', path: defDb });
  const boardsRoot = join(hermesHome, 'kanban', 'boards');
  if (existsSync(boardsRoot)) {
    try {
      for (const slug of readdirSync(boardsRoot)) {
        if (slug === 'default' || slug.startsWith('_') || slug === 'evdtest') continue;
        const p = join(boardsRoot, slug, 'kanban.db');
        if (existsSync(p)) boardDbs.push({ slug, path: p });
      }
    } catch { /* ignore */ }
  }

  const boards: HqKanbanBoardCount[] = [];
  const running: HqKanbanCard[] = [];
  const blocked: HqKanbanCard[] = [];
  const ready: HqKanbanCard[] = [];

  for (const b of boardDbs) {
    const db = openRo(b.path);
    if (!db) continue;
    try {
      const counts: HqKanbanBoardCount = { slug: b.slug, running: 0, ready: 0, blocked: 0, todo: 0, triage: 0, done: 0 };
      for (const row of db.query(`SELECT status, COUNT(*) as c FROM tasks GROUP BY status`).all() as { status: string; c: number }[]) {
        if (row.status in counts) (counts as unknown as Record<string, number>)[row.status] = row.c;
      }
      boards.push(counts);

      const commentStmt = db.prepare(`SELECT body FROM task_comments WHERE task_id = ? ORDER BY created_at DESC LIMIT 1`);
      const rows = db
        .query(
          `SELECT id, title, status, assignee, priority, created_at, started_at, last_heartbeat_at, last_failure_error, block_kind
           FROM tasks
           WHERE status IN ('running', 'blocked', 'ready')
           ORDER BY priority DESC, COALESCE(last_heartbeat_at, started_at, created_at) DESC
           LIMIT 80`,
        )
        .all() as {
          id: string;
          title: string;
          status: string;
          assignee: string | null;
          priority: number | null;
          created_at: number | string | null;
          started_at: number | string | null;
          last_heartbeat_at: number | string | null;
          last_failure_error: string | null;
          block_kind: string | null;
        }[];

      for (const r of rows) {
        let latestComment = '';
        if (r.status === 'blocked') {
          try {
            const cm = commentStmt.get(r.id) as { body: string } | null;
            if (cm) latestComment = clip(cm.body, 150);
          } catch { /* ignore */ }
        }
        const ts = r.last_heartbeat_at ?? r.started_at ?? r.created_at;
        const reason = clip(r.last_failure_error || latestComment || r.block_kind || '', 150);
        const bk = String(r.block_kind ?? '');
        const ageMin = ageMinutes(ts, nowMs);
        const ownerAction = isOwnerAction(r.status, bk, r.title, reason, ageMin);
        const card: HqKanbanCard = {
          id: r.id,
          board: b.slug,
          title: clip(r.title, 120),
          status: r.status,
          assignee: r.assignee ?? 'unassigned',
          priority: Number(r.priority ?? 0),
          updatedAt: toIso(ts),
          ageMin,
          stream: classifyStream(`${b.slug} ${r.assignee ?? ''} ${r.title}`),
          blockKind: bk,
          reason,
          ownerAction,
        };
        if (r.status === 'running') running.push(card);
        else if (r.status === 'ready') ready.push(card);
        else if (r.status === 'blocked') blocked.push(card);
      }
    } catch { /* ignore */ } finally {
      db.close();
    }
  }

  blocked.sort((a, b) => Number(b.ownerAction) - Number(a.ownerAction) || b.priority - a.priority || a.ageMin - b.ageMin);
  ready.sort((a, b) => b.priority - a.priority || a.ageMin - b.ageMin);

  return {
    boards,
    running: running.slice(0, 20),
    blocked: blocked.slice(0, 35),
    ready: ready.slice(0, 20),
  };
}

// ---------- GitHub PR cache (stale-while-revalidate, never blocks HTTP) ----------
const prCache: { fetchedAt: number; inFlight: boolean; items: HqPr[]; state: 'live' | 'cached' | 'unknown' } = {
  fetchedAt: 0,
  inFlight: false,
  items: [],
  state: 'unknown',
};

function refreshPrsAsync(author: string) {
  if (prCache.inFlight) return;
  prCache.inFlight = true;
  execFile(
    'gh',
    ['search', 'prs', '--author', author, '--state', 'open', '--limit', '40', '--json', 'repository,number,title,updatedAt,isDraft,url'],
    { timeout: 12_000, env: { ...process.env, GH_PAGER: 'cat' } },
    (err, stdout) => {
      prCache.inFlight = false;
      if (err || !stdout) return;
      try {
        const raw = JSON.parse(stdout) as {
          repository?: { nameWithOwner?: string };
          number: number;
          title: string;
          updatedAt: string;
          isDraft: boolean;
          url: string;
        }[];
        const nowMs = Date.now();
        prCache.items = raw
          .map((p) => {
            const repo = p.repository?.nameWithOwner ?? 'unknown';
            return {
              repo,
              number: p.number,
              title: p.title,
              url: p.url,
              isDraft: Boolean(p.isDraft),
              updatedAt: p.updatedAt,
              ageMin: ageMinutes(p.updatedAt, nowMs),
              stream: classifyStream(p.title, repo),
            };
          })
          .sort((a, b) => Number(a.isDraft) - Number(b.isDraft) || a.ageMin - b.ageMin);
        prCache.fetchedAt = nowMs;
        prCache.state = 'live';
      } catch { /* keep previous */ }
    },
  );
}

// ---------- Live Services cache (non-blocking) ----------
const svcCache: { fetchedAt: number; inFlight: boolean; items: HqService[] } = {
  fetchedAt: 0,
  inFlight: false,
  items: [],
};

async function refreshServicesAsync(z0liveStateUrl: string, t3BaseUrl: string) {
  if (svcCache.inFlight) return;
  svcCache.inFlight = true;
  try {
    const base: HqService[] = [
      { id: 't3code', name: 'T3 Code', status: 'unknown', detail: 'checking…', url: t3BaseUrl },
      { id: 'ripple', name: 'Ripple Desk', status: 'up', detail: 'this server (live)' },
      { id: 'hermes-dash', name: 'Hermes Dashboard', status: 'unknown', detail: 'checking…', url: 'https://studio.taila30dc.ts.net:9119' },
      { id: 'z0live-atlas', name: 'z0live Studio Atlas', status: 'unknown', detail: 'checking…', url: 'https://studio.taila30dc.ts.net:8794' },
    ];
    const probe = async (u: string): Promise<boolean> => {
      try {
        const c = new AbortController();
        const t = setTimeout(() => c.abort(), 1500);
        const r = await fetch(u, { signal: c.signal });
        clearTimeout(t);
        return r.status > 0 && r.status < 500;
      } catch {
        return false;
      }
    };
    const [t3Ok, hermesOk] = await Promise.all([probe('http://127.0.0.1:3773/'), probe('http://127.0.0.1:9165/')]);
    base[0]!.status = t3Ok ? 'up' : 'down';
    base[0]!.detail = t3Ok ? 'live on :3773' : 'unreachable';
    base[2]!.status = hermesOk ? 'up' : 'down';
    base[2]!.detail = hermesOk ? 'live on :9165' : 'unreachable';

    try {
      const c = new AbortController();
      const t = setTimeout(() => c.abort(), 1800);
      const r = await fetch(z0liveStateUrl, { signal: c.signal });
      clearTimeout(t);
      if (r.ok) {
        const data = (await r.json()) as { services?: { id: string; name: string; up?: boolean; pid?: number; log_age_s?: number }[] };
        base[3]!.status = 'up';
        base[3]!.detail = 'live on :8793';
        for (const s of (data.services ?? []).slice(0, 8)) {
          base.push({
            id: `z0-${s.id}`,
            name: `z0live · ${s.name}`,
            status: s.up ? 'up' : 'down',
            detail: s.up ? `pid ${s.pid ?? '?'}` : 'stopped',
          });
        }
      } else {
        base[3]!.status = 'down';
        base[3]!.detail = `HTTP ${r.status}`;
      }
    } catch {
      base[3]!.status = 'unknown';
      base[3]!.detail = 'unknown (offline)';
    }
    svcCache.items = base;
    svcCache.fetchedAt = Date.now();
  } finally {
    svcCache.inFlight = false;
  }
}

// ---------- Boards & Captures ----------
function readBoards(boardsDir: string): HqBoardLink[] {
  if (!existsSync(boardsDir)) return [];
  const out: HqBoardLink[] = [];
  for (const f of readdirSync(boardsDir)) {
    if (!f.endsWith('.json')) continue;
    const id = f.slice(0, -5);
    try {
      const b = JSON.parse(readFileSync(join(boardsDir, f), 'utf8')) as {
        name?: string;
        workspaces?: unknown[];
        windows?: Record<string, unknown>;
      };
      const name = String(b.name ?? id);
      out.push({
        id,
        name,
        workspaces: Array.isArray(b.workspaces) ? b.workspaces.length : 0,
        windows: b.windows && typeof b.windows === 'object' ? Object.keys(b.windows).length : 0,
        stream: classifyStream(`${id} ${name}`),
      });
    } catch { /* ignore */ }
  }
  return out.sort((a, b) => (a.id === 'hq' ? -1 : b.id === 'hq' ? 1 : a.name.localeCompare(b.name)));
}

function readRecentCaptures(sessionDir: string): HqCaptureItem[] {
  const p = join(sessionDir, 'agent-queue.jsonl');
  if (!existsSync(p)) return [];
  try {
    const lines = readFileSync(p, 'utf8').trim().split('\n').filter(Boolean);
    return lines
      .slice(-10)
      .reverse()
      .map((l) => {
        try {
          const j = JSON.parse(l) as Record<string, unknown>;
          return {
            line: clip(j.line ?? j.title ?? '', 180),
            target: String(j.target ?? j.bridge ?? 'queue'),
            stream: typeof j.stream === 'string' ? j.stream : undefined,
            queuedAt: String(j.queued_at ?? ''),
            result: typeof j.result === 'string' ? j.result : undefined,
          };
        } catch {
          return { line: clip(l, 180), target: 'queue', queuedAt: '' };
        }
      });
  } catch {
    return [];
  }
}

function pickDecidedAction(prs: HqPr[], blocked: HqKanbanCard[], hermes: HqHermesSession[]): HqDecidedAction {
  const shipPr = prs.find((p) => !p.isDraft && /kvnloo\/(ripple|elements|home)/.test(p.repo));
  if (shipPr) {
    return {
      kind: 'pr',
      title: `Ship ${shipPr.repo}#${shipPr.number}: ${clip(shipPr.title, 76)}`,
      why: 'Ready (non-draft) PR on a core daily-driver repo — merging moves real functionality to the finish line.',
      stream: shipPr.stream,
      actionLabel: 'Open PR',
      url: shipPr.url,
    };
  }
  const ownerBlock = blocked.find((c) => c.ownerAction);
  if (ownerBlock) {
    return {
      kind: 'kanban',
      title: `Unblock ${ownerBlock.id} (${ownerBlock.assignee}): ${clip(ownerBlock.title, 72)}`,
      why: ownerBlock.reason || 'Waiting directly on your approval or input to resume.',
      stream: ownerBlock.stream,
      actionLabel: 'Approve & Unblock',
      taskId: ownerBlock.id,
      board: ownerBlock.board,
    };
  }
  const waitChat = hermes.find((h) => h.waitingOnKevin);
  if (waitChat) {
    return {
      kind: 'chat',
      title: `Answer @${waitChat.profile}: ${clip(waitChat.title, 74)}`,
      why: waitChat.lastReply || 'Asked a question and stopped waiting for your reply.',
      stream: waitChat.stream,
      actionLabel: 'Inspect Chat',
      profile: waitChat.profile,
      sessionId: waitChat.id,
    };
  }
  return {
    kind: 'clear',
    title: 'Queue is clear — pick one product stream to push to the finish line.',
    why: 'No unmerged core PRs or urgent owner-blocked cards detected right now.',
    stream: 'elements',
    actionLabel: 'Capture Request',
  };
}

/** Reasons that mention Kevin/merge/approval but are NOT waiting on his decision (CI, contracts, already approved, never sent). */
const NOT_OWNER_WAIT = /PR acceptance (missing|failure)|unmatched_triage|Not sent to Kevin|\bKevin APPROVED\b|\bapproved by Kevin\b|\b(CI|checks?|contract)\b.*\b(red|fail|failing|missing|pending)\b/i;

/**
 * Log dumps / bookkeeping that only *mention* Kevin: stale pauses, worker exits, locks, disk floors, already-answered asks,
 * finished-item reports. Found empirically across the live Hermes boards (35 false "needs you" cards on 2026-12-08).
 */
const NOT_A_DECISION = new RegExp(
  [
    'BLOCKED: Paused', 'Paused:.*stop all tasks',
    "(don'?t|do not|no need to) (need to )?ask Kevin", 'no decision (is )?needed',
    'stale_lock', 'rate-limited', 'quota wall', 'owner admission', 'Disk floor',
    "resurfaced to Kevin'?s Telegram", 'KEVIN \\(via [^)]*\\)',
    'ITEM \\d+ DONE', '^\\W*(Review|Result|Claim):', 'Correction from tek',
    'pid \\d+ exited', 'drain-safe restart', 'Reassigned \\S+ -> \\S+', '\\bStep \\d+ done\\b', 'Run \\d{4}-\\d\\d-\\d\\d',
    'Kevin follow-up', 'Follow-up on the PR', 'Comment thread copied from',
  ].join('|'),
  'i',
);

/** A blocked card older than this is a leftover, not a live ask: it never claims the owner's attention. */
export const STALE_OWNER_MIN = 48 * 60;

/** True only when a blocked card is genuinely waiting on Kevin's *current* decision. */
export function isOwnerAction(status: string, blockKind: string, title: string, reason: string, ageMin = 0): boolean {
  if (status !== 'blocked') return false;
  if (ageMin > STALE_OWNER_MIN) return false;
  if (NOT_OWNER_WAIT.test(`${blockKind} ${reason}`)) return false;
  if (NOT_A_DECISION.test(reason.trim())) return false;
  return /needs_input|approval|human|owner/i.test(blockKind) || /\b(kevin|approval|sudo|login|ok to|confirm|merge|grant)\b/i.test(`${title} ${reason}`);
}

export function collectHqSnapshot(cfg: HqConfig): HqSnapshot {
  const nowMs = Date.now();
  const home = homedir();
  const t3Db = cfg.t3DbPath ?? process.env.RIPPLE_T3_DB ?? join(home, '.t3', 'userdata', 'statev2.sqlite');
  const hermesHome = cfg.hermesHome ?? process.env.HERMES_HOME ?? join(home, '.hermes');
  const t3BaseUrl = cfg.t3BaseUrl ?? process.env.RIPPLE_T3_URL ?? 'https://studio.taila30dc.ts.net';
  const t3EnvId = cfg.t3EnvId ?? process.env.RIPPLE_T3_ENV_ID ?? '6039b55b-04dd-43a2-9406-a48de67fe3d2';
  const z0liveUrl = cfg.z0liveStateUrl ?? process.env.RIPPLE_Z0LIVE_URL ?? 'http://127.0.0.1:8793/api/state';
  const ghAuthor = cfg.ghAuthor ?? process.env.RIPPLE_GH_AUTHOR ?? 'kvnloo';

  if (!cfg.disableExternal) {
    if (nowMs - prCache.fetchedAt > 90_000) refreshPrsAsync(ghAuthor);
    if (nowMs - svcCache.fetchedAt > 30_000) void refreshServicesAsync(z0liveUrl, t3BaseUrl);
  }

  const threads = readT3Threads(t3Db, t3BaseUrl, t3EnvId, nowMs);
  const hermes = readHermesSessions(hermesHome, nowMs);
  const kanban = readKanban(hermesHome, nowMs);
  const boards = readBoards(cfg.boardsDir);
  const recentCaptures = readRecentCaptures(cfg.sessionDir);
  const prs = cfg.disableExternal ? [] : prCache.items.map((p) => ({ ...p, visual: prVisualFor(p.url) }));
  if (!cfg.disableExternal) {
    refreshPrVisualAsync(prCache.items);
    refreshArtifactsAsync(cfg.sessionDir);
  }
  attachPulses(t3Db, hermesHome, threads, kanban.running);
  const prsFreshness: HqSnapshot['prsFreshness'] = cfg.disableExternal
    ? 'unknown'
    : prCache.fetchedAt === 0
      ? 'unknown'
      : nowMs - prCache.fetchedAt < 120_000
        ? 'live'
        : 'cached';
  const services = cfg.disableExternal
    ? [{ id: 'ripple', name: 'Ripple Desk', status: 'up' as const, detail: 'local test mode' }]
    : svcCache.items.length > 0
      ? svcCache.items
      : [{ id: 'ripple', name: 'Ripple Desk', status: 'up' as const, detail: 'this server (live)' }];

  const streams: HqStreamRollup[] = STREAMS.map((s) => {
    const sThreads = threads.filter((t) => t.stream === s.id);
    const sHermes = hermes.filter((h) => h.stream === s.id);
    const sRun = kanban.running.filter((c) => c.stream === s.id);
    const sBlk = kanban.blocked.filter((c) => c.stream === s.id);
    const sRdy = kanban.ready.filter((c) => c.stream === s.id);
    const sPrs = prs.filter((p) => p.stream === s.id);
    const sBoards = boards.filter((b) => b.stream === s.id && b.id !== 'hq').map((b) => ({ id: b.id, name: b.name }));
    const top =
      sThreads.find((t) => t.status === 'running')?.title ??
      sRun[0]?.title ??
      sPrs.find((p) => !p.isDraft)?.title ??
      sBlk.find((c) => c.ownerAction)?.title ??
      sThreads[0]?.title ??
      sHermes[0]?.title ??
      'Quiet right now';
    return {
      id: s.id,
      name: s.name,
      tagline: s.tagline,
      running: sThreads.filter((t) => t.status === 'running').length + sRun.length + sHermes.filter((h) => h.live).length,
      waiting: sHermes.filter((h) => h.waitingOnKevin).length + sBlk.filter((c) => c.ownerAction).length,
      openPrs: sPrs.length,
      readyPrs: sPrs.filter((p) => !p.isDraft).length,
      blocked: sBlk.length,
      ready: sRdy.length,
      threads: sThreads.length,
      boards: sBoards,
      topItem: clip(top, 84),
    };
  });

  const totalBlocked = kanban.boards.reduce((acc, b) => acc + b.blocked, 0);
  const totalReady = kanban.boards.reduce((acc, b) => acc + b.ready, 0);

  return {
    v: 1,
    generatedAt: new Date(nowMs).toISOString(),
    t3BaseUrl,
    t3EnvId,
    summary: {
      runningThreads: threads.filter((t) => t.status === 'running').length,
      runningWorkers: kanban.running.length + hermes.filter((h) => h.live).length,
      blockedCards: totalBlocked,
      ownerBlockedCards: kanban.blocked.filter((c) => c.ownerAction).length,
      readyCards: totalReady,
      openPrs: prs.length,
      readyPrs: prs.filter((p) => !p.isDraft).length,
      waitingChats: hermes.filter((h) => h.waitingOnKevin).length,
      servicesUp: services.filter((s) => s.status === 'up').length,
      servicesTotal: services.length,
      boardsCount: boards.length,
    },
    decidedAction: pickDecidedAction(prs, kanban.blocked, hermes),
    streams,
    threads,
    hermes,
    kanban,
    prs,
    prsFreshness,
    services,
    boards,
    recentCaptures,
    artifacts: cfg.disableExternal ? [] : visualArtifacts(),
  };
}

/** Live pulse for what is actually running (bounded: 8 threads, 12 cards; read-only). */
function attachPulses(t3Db: string, hermesHome: string, threads: HqThread[], running: HqKanbanCard[]) {
  const live = threads.filter((t) => t.status === 'running').slice(0, 8);
  if (live.length) {
    const db = openRo(t3Db);
    if (db) {
      try {
        for (const t of live) t.pulse = readT3Pulse(db, t.id);
      } finally {
        db.close();
      }
    }
  }
  const byBoard = new Map<string, HqKanbanCard[]>();
  for (const c of running.slice(0, 12)) byBoard.set(c.board, [...(byBoard.get(c.board) ?? []), c]);
  for (const [slug, cards] of byBoard) {
    const db = openRo(slug === 'default' ? join(hermesHome, 'kanban.db') : join(hermesHome, 'kanban', 'boards', slug, 'kanban.db'));
    if (!db) continue;
    try {
      for (const c of cards) c.pulse = readKanbanPulse(db, c.id);
    } finally {
      db.close();
    }
  }
}

export function readTranscript(
  cfg: HqConfig,
  params: { harness: string; id: string; profile?: string },
): { ok: true; title: string; messages: TranscriptMessage[] } | { ok: false; error: string } {
  const home = homedir();
  const id = params.id.trim();
  if (!id || id.length > 160) return { ok: false, error: 'invalid id' };

  if (params.harness === 't3') {
    const t3Db = cfg.t3DbPath ?? process.env.RIPPLE_T3_DB ?? join(home, '.t3', 'userdata', 'statev2.sqlite');
    const db = openRo(t3Db);
    if (!db) return { ok: false, error: 'T3 database unavailable' };
    try {
      const th = db
        .query(`SELECT title FROM orchestration_v2_projection_threads WHERE thread_id = ?`)
        .get(id) as { title: string } | null;
      const messages: TranscriptMessage[] = [];
      try {
        const items = db
          .query(
            `SELECT type, payload_json, updated_at FROM orchestration_v2_projection_turn_items
             WHERE thread_id = ? AND type IN ('user_message', 'assistant_message')
             ORDER BY rowid DESC LIMIT 14`,
          )
          .all(id) as { type: string; payload_json: string | null; updated_at: string }[];
        for (const it of items.reverse()) {
          let txt = '';
          if (it.payload_json) {
            try { txt = String((JSON.parse(it.payload_json) as { text?: string }).text ?? ''); } catch { /* ignore */ }
          }
          if (!txt) continue;
          messages.push({ role: it.type === 'user_message' ? 'user' : 'assistant', text: clip(txt, 1600), timestamp: toIso(it.updated_at) });
        }
      } catch { /* table may not exist in minimal fixtures */ }
      if (messages.length === 0) {
        const rows = db
          .query(
            `SELECT role, search_text, payload_json, created_at FROM orchestration_v2_projection_messages
             WHERE thread_id = ? ORDER BY created_at DESC LIMIT 14`,
          )
          .all(id) as { role: string; search_text: string | null; payload_json: string | null; created_at: string }[];
        for (const r of rows.reverse()) {
          let txt = r.search_text ?? '';
          if (!txt && r.payload_json) {
            try { txt = String((JSON.parse(r.payload_json) as { text?: string }).text ?? ''); } catch { /* ignore */ }
          }
          if (!txt) continue;
          messages.push({ role: r.role, text: clip(txt, 1600), timestamp: toIso(r.created_at) });
        }
      }
      return { ok: true, title: th?.title ?? id, messages };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : 'query failed' };
    } finally {
      db.close();
    }
  }

  if (params.harness === 'hermes') {
    const prof = (params.profile ?? 'default').trim();
    if (!PROFILE_RE.test(prof)) return { ok: false, error: 'invalid profile' };
    const hermesHome = cfg.hermesHome ?? process.env.HERMES_HOME ?? join(home, '.hermes');
    const dbPath = prof === 'default' ? join(hermesHome, 'state.db') : join(hermesHome, 'profiles', prof, 'state.db');
    const db = openRo(dbPath);
    if (!db) return { ok: false, error: `Hermes profile ${prof} unavailable` };
    try {
      const sess = db.query(`SELECT title FROM sessions WHERE id = ?`).get(id) as { title: string | null } | null;
      const rows = db
        .query(
          `SELECT role, content, timestamp FROM messages
           WHERE session_id = ? AND role IN ('user', 'assistant') AND content IS NOT NULL AND content != ''
           ORDER BY id DESC LIMIT 14`,
        )
        .all(id) as { role: string; content: string; timestamp: number | string | null }[];
      return {
        ok: true,
        title: sess?.title ?? `${prof}/${id}`,
        messages: rows.reverse().map((r) => ({ role: r.role, text: clip(r.content, 1600), timestamp: toIso(r.timestamp) })),
      };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : 'query failed' };
    } finally {
      db.close();
    }
  }

  return { ok: false, error: 'harness must be t3 or hermes' };
}

export function executeHqAction(
  cfg: HqConfig,
  raw: Record<string, unknown>,
): { ok: true; message: string; data?: Record<string, unknown> } | { ok: false; error: string; status?: number } {
  const kind = String(raw.kind ?? '');
  const hermesBin = cfg.hermesBin ?? process.env.RIPPLE_HERMES_BIN ?? join(homedir(), '.local', 'bin', 'hermes');

  if (kind === 'capture') {
    const line = String(raw.line ?? '').trim();
    if (!line || line.length > 4000) return { ok: false, error: 'request text required (1-4000 chars)', status: 400 };
    const target = String(raw.target ?? 'queue');
    const stream = typeof raw.stream === 'string' ? raw.stream : classifyStream(line);

    if (target === 'kanban') {
      const board = String(raw.board ?? 'default');
      if (!VALID_BOARDS.has(board)) return { ok: false, error: `invalid board: ${board}`, status: 400 };
      const assignee = String(raw.assignee ?? 'tek');
      if (!PROFILE_RE.test(assignee)) return { ok: false, error: `invalid assignee: ${assignee}`, status: 400 };
      const priority = Math.max(0, Math.min(100, Math.round(Number(raw.priority ?? 70) || 70)));
      const [firstLine, ...restLines] = line.split('\n');
      const title = clip(firstLine ?? line, 140);
      const body = restLines.join('\n').trim() || `Captured from Ripple HQ [${stream}]:\n\n${line}`;
      if (!existsSync(hermesBin)) return { ok: false, error: 'hermes CLI not found on this host', status: 503 };
      try {
        const out = execFileSync(
          hermesBin,
          ['kanban', '--board', board, 'create', title, '--assignee', assignee, '--body', body, '--priority', String(priority), '--created-by', 'kevin-ripple', '--json'],
          { encoding: 'utf8', timeout: 10_000 },
        );
        let parsed: Record<string, unknown> = {};
        try { parsed = JSON.parse(out); } catch { /* ignore */ }
        const rec = { line, target: `kanban:${board}`, stream, queued_at: new Date().toISOString(), result: String(parsed.id ?? 'created') };
        appendFileSync(join(cfg.sessionDir, 'agent-queue.jsonl'), JSON.stringify(rec) + '\n');
        return { ok: true, message: `Created ${String(parsed.id ?? 'card')} on ${board} → @${assignee}`, data: parsed };
      } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : 'kanban create failed', status: 500 };
      }
    }

    const rec = { line, target: 'queue', stream, queued_at: new Date().toISOString() };
    appendFileSync(join(cfg.sessionDir, 'agent-queue.jsonl'), JSON.stringify(rec) + '\n');
    return { ok: true, message: `Captured to Ripple queue (${stream})`, data: rec };
  }

  if (kind === 'kanban_unblock') {
    const taskId = String(raw.taskId ?? '').trim();
    const board = String(raw.board ?? 'default');
    const reason = clip(raw.reason ?? 'Approved & unblocked by Kevin from Ripple HQ', 500);
    if (!TASK_ID_RE.test(taskId)) return { ok: false, error: 'invalid taskId', status: 400 };
    if (!VALID_BOARDS.has(board)) return { ok: false, error: 'invalid board', status: 400 };
    if (!existsSync(hermesBin)) return { ok: false, error: 'hermes CLI not found on this host', status: 503 };
    try {
      execFileSync(hermesBin, ['kanban', '--board', board, 'unblock', taskId, '--reason', reason], { encoding: 'utf8', timeout: 10_000 });
      return { ok: true, message: `Unblocked ${taskId} on ${board}` };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : 'kanban unblock failed', status: 500 };
    }
  }

  if (kind === 'kanban_comment') {
    const taskId = String(raw.taskId ?? '').trim();
    const board = String(raw.board ?? 'default');
    const text = String(raw.text ?? '').trim();
    if (!TASK_ID_RE.test(taskId)) return { ok: false, error: 'invalid taskId', status: 400 };
    if (!VALID_BOARDS.has(board)) return { ok: false, error: 'invalid board', status: 400 };
    if (!text || text.length > 2000) return { ok: false, error: 'comment text required', status: 400 };
    if (!existsSync(hermesBin)) return { ok: false, error: 'hermes CLI not found on this host', status: 503 };
    try {
      execFileSync(hermesBin, ['kanban', '--board', board, 'comment', taskId, '--author', 'kevin-ripple', text], { encoding: 'utf8', timeout: 10_000 });
      return { ok: true, message: `Commented on ${taskId}` };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : 'kanban comment failed', status: 500 };
    }
  }

  if (kind === 'refresh_prs') {
    const ghAuthor = cfg.ghAuthor ?? process.env.RIPPLE_GH_AUTHOR ?? 'kvnloo';
    if (!cfg.disableExternal) refreshPrsAsync(ghAuthor);
    return { ok: true, message: 'Refreshing open PRs in background' };
  }

  return { ok: false, error: `unknown action: ${kind}`, status: 400 };
}
