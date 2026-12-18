/**
 * Ripple HQ visual enrichment: the data the attention stage draws instead of text.
 *
 *  - PR diff shape + CI verdict (one batched `gh api graphql` call, cached, never blocks HTTP)
 *  - agent pulse + milestones (T3 turn items / Kanban task events, read-only SQLite)
 *  - fresh visual artifacts (S22+ canary screenshot, Taku mirror frames, render frames) as small JPEG thumbs
 *
 * Every source degrades to "absent" (the card falls back to text) — nothing here can fail a snapshot.
 * Safety: the only device ever captured is the S22+ canary serial; the S25 (and its display 0) is never touched.
 */
import type { Database } from 'bun:sqlite';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, extname, join } from 'node:path';

export type CiState = 'pass' | 'fail' | 'pending' | 'none';

export interface HqPrFile { path: string; additions: number; deletions: number }

export interface HqPrVisual {
  additions: number;
  deletions: number;
  changedFiles: number;
  files: HqPrFile[];
  ci: CiState;
  reviewDecision: string;
  mergeable: string;
}

export interface HqAgentPulse {
  /** what the agent is touching right now ("Edit hq.tsx", "Ran bun test") */
  pulse: string;
  /** ordered milestone pills, oldest first; `done` false = in flight */
  milestones: { label: string; done: boolean }[];
}

export type HqArtifactKind = 'device' | 'mirror' | 'render' | 'screenshot';

export interface HqArtifact {
  id: string;
  kind: HqArtifactKind;
  title: string;
  source: string;
  /** data:image/jpeg;base64 thumbnail (<= 640 px) */
  thumb: string;
  w: number;
  h: number;
  ageMin: number;
  updatedAt: string;
}

const clip = (s: unknown, n = 60) => {
  const t = String(s ?? '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};

// ---------- PR visual (diff + CI) ----------

const prVisual = new Map<string, HqPrVisual>();
let prVisualAt = 0;
let prVisualBusy = false;

export function ciFromRollup(state: string | null | undefined): CiState {
  switch ((state ?? '').toUpperCase()) {
    case 'SUCCESS': return 'pass';
    case 'FAILURE': case 'ERROR': return 'fail';
    case 'PENDING': case 'EXPECTED': return 'pending';
    default: return 'none';
  }
}

/** Visual facts for a PR url, if the last batch had it. */
export function prVisualFor(url: string): HqPrVisual | undefined {
  return prVisual.get(url);
}

/** Refresh diff/CI for up to 60 PRs in one GraphQL round trip (aliases). */
export function refreshPrVisualAsync(prs: { repo: string; number: number; url: string }[], maxAgeMs = 120_000): void {
  if (prVisualBusy || prs.length === 0 || Date.now() - prVisualAt < maxAgeMs) return;
  const list = prs.filter((p) => /^[\w.-]+\/[\w.-]+$/.test(p.repo) && Number.isInteger(p.number)).slice(0, 60);
  if (list.length === 0) return;
  prVisualBusy = true;
  const body = list.map((p, i) => {
    const [owner, name] = p.repo.split('/');
    return `p${i}: repository(owner: ${JSON.stringify(owner)}, name: ${JSON.stringify(name)}) { pullRequest(number: ${p.number}) {
      url additions deletions changedFiles reviewDecision mergeable
      files(first: 8) { nodes { path additions deletions } }
      commits(last: 1) { nodes { commit { statusCheckRollup { state } } } } } }`;
  }).join('\n');
  execFile('gh', ['api', 'graphql', '-f', `query=query { ${body} }`], { timeout: 15_000, maxBuffer: 8 << 20, env: { ...process.env, GH_PAGER: 'cat' } }, (err, stdout) => {
    prVisualBusy = false;
    prVisualAt = Date.now();
    if (err && !stdout) return;
    try {
      const data = (JSON.parse(stdout) as { data?: Record<string, { pullRequest?: GqlPr | null } | null> }).data ?? {};
      for (const v of Object.values(data)) {
        const pr = v?.pullRequest;
        if (pr?.url) prVisual.set(pr.url, parsePrVisual(pr));
      }
    } catch { /* keep previous */ }
  });
}

interface GqlPr {
  url: string;
  additions?: number;
  deletions?: number;
  changedFiles?: number;
  reviewDecision?: string | null;
  mergeable?: string | null;
  files?: { nodes?: { path: string; additions: number; deletions: number }[] } | null;
  commits?: { nodes?: { commit?: { statusCheckRollup?: { state?: string } | null } }[] } | null;
}

export function parsePrVisual(pr: GqlPr): HqPrVisual {
  return {
    additions: Number(pr.additions ?? 0),
    deletions: Number(pr.deletions ?? 0),
    changedFiles: Number(pr.changedFiles ?? 0),
    files: (pr.files?.nodes ?? []).map((f) => ({ path: String(f.path), additions: Number(f.additions ?? 0), deletions: Number(f.deletions ?? 0) })),
    ci: ciFromRollup(pr.commits?.nodes?.[0]?.commit?.statusCheckRollup?.state),
    reviewDecision: String(pr.reviewDecision ?? ''),
    mergeable: String(pr.mergeable ?? ''),
  };
}

// ---------- agent pulse ----------

/** T3: the newest non-reasoning turn items become the pulse; the newest `update_steps` plan becomes the milestones. */
export function readT3Pulse(db: Database, threadId: string): HqAgentPulse | undefined {
  try {
    const rows = db
      .query(`SELECT type, payload_json FROM orchestration_v2_projection_turn_items
              WHERE thread_id = ? AND type IN ('command_execution','dynamic_tool','file_change','file_search','web_search','subagent')
              ORDER BY rowid DESC LIMIT 40`)
      .all(threadId) as { type: string; payload_json: string }[];
    if (rows.length === 0) return undefined;
    let pulse = '';
    let milestones: HqAgentPulse['milestones'] = [];
    for (const r of rows) {
      let p: Record<string, unknown> = {};
      try { p = JSON.parse(r.payload_json || '{}'); } catch { continue; }
      if (!pulse) pulse = pulseOf(r.type, p);
      if (milestones.length === 0 && r.type === 'dynamic_tool' && /update_steps/.test(String(p.toolName ?? p.title ?? ''))) {
        const steps = (p.input as { steps?: { title?: string; status?: string }[] } | undefined)?.steps ?? [];
        milestones = steps.slice(0, 8).map((s) => ({ label: clip(s.title, 28), done: /done|complete/i.test(String(s.status ?? '')) }));
      }
      if (pulse && milestones.length) break;
    }
    if (milestones.length === 0) {
      // no plan: the last few distinct actions are the trail
      const seen: string[] = [];
      for (const r of rows.slice(0, 12).reverse()) {
        const label = r.type === 'file_change' ? 'edit' : r.type === 'command_execution' ? 'run' : r.type === 'dynamic_tool' ? 'tool' : r.type.replace('_', ' ');
        if (seen[seen.length - 1] !== label) seen.push(label);
      }
      milestones = seen.slice(-6).map((label, i, a) => ({ label, done: i < a.length - 1 }));
    }
    return { pulse, milestones };
  } catch {
    return undefined;
  }
}

function pulseOf(type: string, p: Record<string, unknown>): string {
  if (type === 'file_change' && typeof p.fileName === 'string') return `edit ${basename(p.fileName)}`;
  if (type === 'command_execution' && typeof p.input === 'string') return `$ ${clip(p.input, 48)}`;
  return clip(p.toolName ?? p.title ?? type, 48);
}

/** Kanban: the task's event trail (claimed → spawned → commented …) is the milestones; the newest heartbeat note is the pulse. */
export function readKanbanPulse(db: Database, taskId: string): HqAgentPulse | undefined {
  try {
    const rows = db.query(`SELECT kind, payload FROM task_events WHERE task_id = ? ORDER BY id DESC LIMIT 60`).all(taskId) as { kind: string; payload: string | null }[];
    if (rows.length === 0) return undefined;
    let pulse = '';
    for (const r of rows) {
      if (r.kind !== 'heartbeat' || !r.payload) continue;
      try { const n = (JSON.parse(r.payload) as { note?: string }).note; if (n) { pulse = clip(n, 56); break; } } catch { /* ignore */ }
    }
    const trail: string[] = [];
    for (const r of [...rows].reverse()) {
      const k = r.kind === 'commented' ? 'comment' : r.kind;
      if (/^(placement|owner_admitted|worker_bound)$/.test(k)) continue;
      if (trail[trail.length - 1] !== k) trail.push(k);
    }
    const ms = trail.slice(-6).map((label, i, a) => ({ label, done: i < a.length - 1 }));
    return { pulse: pulse || `${rows.filter((r) => r.kind === 'heartbeat').length} heartbeats`, milestones: ms };
  } catch {
    return undefined;
  }
}

// ---------- artifacts ----------

const IMG = new Set(['.png', '.jpg', '.jpeg', '.webp']);
const art: { at: number; busy: boolean; items: HqArtifact[] } = { at: 0, busy: false, items: [] };
const thumbDir = join(tmpdir(), 'ripple-hq-thumbs');
const S22_SERIAL = 'RFCTA1RZAQY'; // the canary; never the S25 (100.117.226.39:5555)

export function artifacts(): HqArtifact[] {
  return art.items;
}

interface ArtifactSource { kind: HqArtifactKind; title: string; dir: string }

/** `RIPPLE_HQ_ARTIFACTS="render:Render frames=/path;mirror:Taku mirror=/path"`; defaults to the session media + director renders. */
export function artifactSources(sessionDir: string, env = process.env.RIPPLE_HQ_ARTIFACTS): ArtifactSource[] {
  if (env) {
    return env.split(';').map((s) => s.trim()).filter(Boolean).flatMap((s) => {
      const m = /^(device|mirror|render|screenshot):([^=]+)=(.+)$/.exec(s);
      return m ? [{ kind: m[1] as HqArtifactKind, title: m[2]!.trim(), dir: m[3]!.trim() }] : [];
    });
  }
  return [
    { kind: 'screenshot', title: 'Desk media', dir: join(sessionDir, 'media') },
    { kind: 'render', title: 'Render frames', dir: join(homedir(), '.hermes', 'profiles', 'director', 'cache', 'scratch') },
    { kind: 'mirror', title: 'Taku mirror', dir: join(homedir(), '.taku', 'mirror') },
  ];
}

/** Newest image under `dir` (depth <= 3, bounded walk). */
export function newestImage(dir: string, maxEntries = 600): { path: string; mtimeMs: number } | undefined {
  let best: { path: string; mtimeMs: number } | undefined;
  let seen = 0;
  const walk = (d: string, depth: number) => {
    let names: string[] = [];
    try { names = readdirSync(d); } catch { return; }
    for (const n of names) {
      if (++seen > maxEntries || n.startsWith('.') || n === 'node_modules') continue;
      const p = join(d, n);
      let st;
      try { st = statSync(p); } catch { continue; }
      if (st.isDirectory()) { if (depth < 3) walk(p, depth + 1); continue; }
      if (!IMG.has(extname(n).toLowerCase()) || st.size < 2048) continue;
      if (!best || st.mtimeMs > best.mtimeMs) best = { path: p, mtimeMs: st.mtimeMs };
    }
  };
  if (existsSync(dir)) walk(dir, 0);
  return best;
}

const run = (cmd: string, args: string[], timeout = 8000) =>
  new Promise<boolean>((res) => execFile(cmd, args, { timeout, maxBuffer: 1 << 20 }, (e) => res(!e)));

async function thumb(src: string, key: string): Promise<{ data: string; w: number; h: number } | undefined> {
  mkdirSync(thumbDir, { recursive: true });
  const out = join(thumbDir, `${key}.jpg`);
  if (!existsSync(out) && !(await run('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '72', '-Z', '640', src, '--out', out]))) return undefined;
  try {
    const buf = readFileSync(out);
    const { w, h } = jpegSize(buf);
    return { data: `data:image/jpeg;base64,${buf.toString('base64')}`, w, h };
  } catch { return undefined; }
}

/** Width/height from a baseline/progressive JPEG SOF marker. */
export function jpegSize(b: Buffer): { w: number; h: number } {
  let i = 2;
  while (i < b.length - 9) {
    if (b[i] !== 0xff) { i++; continue; }
    const m = b[i + 1]!;
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) };
    i += 2 + b.readUInt16BE(i + 2);
  }
  return { w: 0, h: 0 };
}

/** Non-blocking: the next snapshot carries what this run found. */
export function refreshArtifactsAsync(sessionDir: string, opts: { device?: boolean; maxAgeMs?: number } = {}): void {
  if (art.busy || Date.now() - art.at < (opts.maxAgeMs ?? 30_000)) return;
  art.busy = true;
  void (async () => {
    const out: HqArtifact[] = [];
    const now = Date.now();
    // opt-in only (RIPPLE_HQ_DEVICE=1): a periodic phone screencap is never a default side effect
    if (opts.device ?? process.env.RIPPLE_HQ_DEVICE === '1') {
      mkdirSync(thumbDir, { recursive: true });
      const raw = join(thumbDir, 's22-raw.png');
      // read-only screencap of the S22+ canary's default display; skipped silently when adb or the phone is absent
      if (await run('sh', ['-c', `adb -s ${S22_SERIAL} exec-out screencap -p > '${raw}'`], 6000)) {
        try {
          if (statSync(raw).size > 4096) {
            const t = await thumb(raw, `s22-${Math.floor(now / 1000)}`);
            if (t) out.push({ id: 'device:s22', kind: 'device', title: 'S22+ live', source: S22_SERIAL, thumb: t.data, w: t.w, h: t.h, ageMin: 0, updatedAt: new Date(now).toISOString() });
          }
        } catch { /* absent */ }
      }
    }
    for (const s of artifactSources(sessionDir)) {
      const f = newestImage(s.dir);
      if (!f) continue;
      const key = createHash('sha1').update(`${f.path}:${f.mtimeMs}`).digest('hex').slice(0, 16);
      const t = await thumb(f.path, key);
      if (!t) continue;
      out.push({
        id: `artifact:${key}`, kind: s.kind, title: s.title, source: basename(f.path), thumb: t.data, w: t.w, h: t.h,
        ageMin: Math.max(0, Math.round((now - f.mtimeMs) / 60_000)), updatedAt: new Date(f.mtimeMs).toISOString(),
      });
    }
    art.items = out;
    art.at = Date.now();
    art.busy = false;
  })().catch(() => { art.busy = false; art.at = Date.now(); });
}
