/**
 * ripple-sync: keep a local session dir and a remote ripple server (server/serve.ts, e.g. the GCP host
 * in infra/gcp) the same, both ways.
 *
 *   bin/ripple-sync --session /abs/session-dir --remote https://ripple.example.com
 *                   [--token-env RIPPLE_SYNC_TOKEN | --token-file /path/to/token]
 *                   [--mode both|pull|push] [--prefer remote|local] [--interval 15 | --once] [--dry-run]
 *
 * What it mirrors (the session layout in server/session-store.ts):
 *   boards    data/boards/<id>.json   compare-and-swap with If-Match / If-None-Match
 *   cards     cards/<doc>.html        same, through /api/cards
 *   events    data/ripple.sqlite      union both ways; eventKey dedupes (INSERT OR IGNORE)
 *   snapshot  data/snapshot.bin       opaque room bytes: pull a newer one; push only while no remote host lease is live
 *
 * Three-way compare per file. L is the local sha, R the remote sha and B the baseline: what both sides agreed on
 * last round (data/sync-state.json):
 *   L == R  nothing to do        L == B  remote changed: pull        R == B  local changed: push
 *   else    both changed: the --prefer side wins, the other copy is kept in data/conflicts/
 *           as <name>.conflict.<YYYYMMDDTHHMMSSZ>.json|.html. An edit beats a delete.
 * A delete propagates, and the deleted copy is kept as <name>.deleted.<stamp>.*. A 409 from the remote
 * (someone wrote in between) leaves the baseline alone, so the next round looks again.
 *
 * The token goes in an Authorization header only, never on the command line or in a URL.
 */
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { isDocName, LIMITS } from '../src/review/cards';
import { eventKey, parseEnvelope } from '../src/review/events';
import {
  atomicWrite, BOARD_ID, boardEntries, cardEntries, leaseLive, MAX_SNAPSHOT, openEventStore, readLease, sha256,
  snapshotMeta, writeSnapshot, type EventStore, type Lease, type SnapshotMeta,
} from './session-store';

export type Mode = 'both' | 'pull' | 'push';
export type Prefer = 'remote' | 'local';

export interface SyncOptions {
  session: string;
  remote: string;
  token: string;
  mode?: Mode;
  prefer?: Prefer;
  dryRun?: boolean;
  /** Per-request timeout (ms). */
  timeoutMs?: number;
  log?: (line: string) => void;
}

export interface SyncSummary {
  pulled: string[];
  pushed: string[];
  deleted: string[];
  /** Paths (relative to the session dir) of the copies kept aside. */
  conflicts: string[];
  /** Work a --mode direction rules out. */
  skipped: string[];
  /** 409s: the other side moved mid-round; looked at again next round. */
  retry: string[];
  events: { pushed: number; pulled: number };
  snapshot: 'none' | 'same' | 'pulled' | 'pushed' | 'held' | 'skipped';
  dryRun: boolean;
}

interface SyncState {
  v: 1;
  remote: string;
  boards: Record<string, string>;
  cards: Record<string, string>;
  snapshot: string | null;
  events: { local: number; remote: number } | null;
  at?: string;
}

interface RemoteManifest {
  v: 1;
  boards: { id: string; sha256: string }[];
  cards: { doc: string; sha256: string }[];
  snapshot: SnapshotMeta | null;
  eventCount: number;
  host?: Lease & { live?: boolean };
}

const EVENT_BATCH = 500;

/** https anywhere; plain http only to this machine (tests, or a proxy on loopback). */
export function checkRemote(remote: string): string {
  let u: URL;
  try {
    u = new URL(remote);
  } catch {
    throw new Error(`--remote is not a URL: ${remote}`);
  }
  const loop = ['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname);
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && loop)) throw new Error('--remote must be https:// (plain http only to loopback)');
  if (u.username || u.password || u.search || u.hash) throw new Error('--remote takes no credentials, query or fragment (the token goes in --token-env / --token-file)');
  return u.origin + u.pathname.replace(/\/+$/, '');
}

export const stamp = (d = new Date()) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');

/** One decision per file from the three-way compare. */
export type Action = 'same' | 'pull' | 'push' | 'conflict';
export function decide(L: string | null, R: string | null, B: string | null): Action {
  if (L === R) return 'same';
  if (L === B) return 'pull';
  if (R === B) return 'push';
  return 'conflict';
}

class RemoteError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export async function syncOnce(o: SyncOptions): Promise<SyncSummary> {
  const SESSION = resolve(o.session);
  const DATA = join(SESSION, 'data');
  const BOARDS = join(DATA, 'boards');
  const CARDS = join(SESSION, 'cards');
  const CONFLICTS = join(DATA, 'conflicts');
  const STATE = join(DATA, 'sync-state.json');
  const remote = checkRemote(o.remote);
  const mode = o.mode ?? 'both';
  const prefer = o.prefer ?? 'remote';
  const dry = !!o.dryRun;
  const log = o.log ?? (() => {});
  const canPull = mode !== 'push';
  const canPush = mode !== 'pull';
  if (!existsSync(join(SESSION, 'manifest.json'))) throw new Error(`no manifest.json in session dir ${SESSION}`);
  if (!dry) for (const d of [BOARDS, CARDS]) mkdirSync(d, { recursive: true });

  const sum: SyncSummary = { pulled: [], pushed: [], deleted: [], conflicts: [], skipped: [], retry: [], events: { pushed: 0, pulled: 0 }, snapshot: 'none', dryRun: dry };

  // ---------- remote calls ----------
  const call = async (method: string, path: string, init: { body?: BodyInit; headers?: Record<string, string> } = {}) => {
    const headers: Record<string, string> = { authorization: `Bearer ${o.token}`, 'x-ripple-sync': '1', ...init.headers };
    if (method !== 'GET' && method !== 'HEAD') headers['x-ripple'] = '1';
    const r = await fetch(remote + path, { method, headers, body: init.body, signal: AbortSignal.timeout(o.timeoutMs ?? 30_000), redirect: 'error' });
    if (r.status === 401) throw new RemoteError(401, 'remote rejected the token (401)');
    return r;
  };
  const ok = async (r: Response, what: string) => {
    if (r.ok || r.status === 409) return r;
    throw new RemoteError(r.status, `${what}: HTTP ${r.status} ${(await r.text().catch(() => '')).slice(0, 200)}`);
  };
  const getText = async (path: string, what: string) => (await ok(await call('GET', path), what)).text();

  // ---------- state ----------
  let state: SyncState = { v: 1, remote, boards: {}, cards: {}, snapshot: null, events: null };
  try {
    const s = JSON.parse(readFileSync(STATE, 'utf8')) as SyncState;
    // A different remote is a different pair: start from no baseline (everything compares as new).
    if (s.v === 1 && s.remote === remote) state = { ...state, ...s };
  } catch {}

  const man = (await (await ok(await call('GET', '/api/sync/manifest'), 'manifest')).json()) as RemoteManifest;
  if (man?.v !== 1 || !Array.isArray(man.boards) || !Array.isArray(man.cards)) throw new Error('remote is not a ripple server with /api/sync/manifest v1');

  const keep = (name: string, kind: 'conflict' | 'deleted', ext: string, data: string | Uint8Array) => {
    const base = `${name}.${kind}.${stamp()}`;
    let rel = join('data', 'conflicts', `${base}${ext}`);
    for (let i = 2; existsSync(join(SESSION, rel)); i++) rel = join('data', 'conflicts', `${base}-${i}${ext}`);
    if (!dry) {
      mkdirSync(CONFLICTS, { recursive: true, mode: 0o700 });
      atomicWrite(join(SESSION, rel), data, 0o600);
    }
    if (kind === 'conflict') sum.conflicts.push(rel);
    return rel;
  };

  // ---------- boards + cards: one reconcile loop, two adapters ----------
  interface Kind {
    label: 'board' | 'card';
    ext: string;
    base: Record<string, string>;
    local: Map<string, string>;
    remote: Map<string, string>;
    name: (key: string) => string;
    readLocal: (key: string) => string;
    writeLocal: (key: string, text: string) => void;
    removeLocal: (key: string) => void;
    readRemote: (key: string) => Promise<string>;
    /** Write to the remote with a precondition on what we believe is there. Returns the new remote sha, or null on 409. */
    pushRemote: (key: string, text: string, expect: string | null) => Promise<string | null>;
    removeRemote: (key: string, expect: string) => Promise<boolean>;
    valid: (key: string, text: string) => boolean;
  }
  const precond = (expect: string | null): Record<string, string> => (expect ? { 'if-match': `"${expect}"` } : { 'if-none-match': '*' });

  const boards: Kind = {
    label: 'board',
    ext: '.json',
    base: state.boards,
    // hq is the operator's private board: never pushed to (or pulled from) a hosted mirror.
    local: new Map(boardEntries(BOARDS).filter((e) => e.id !== 'hq').map((e) => [e.id, e.sha256])),
    remote: new Map(man.boards.filter((e) => BOARD_ID.test(e.id) && e.id !== 'hq').map((e) => [e.id, e.sha256])),
    name: (id) => id,
    readLocal: (id) => readFileSync(join(BOARDS, `${id}.json`), 'utf8'),
    writeLocal: (id, t) => atomicWrite(join(BOARDS, `${id}.json`), t),
    removeLocal: (id) => rmSync(join(BOARDS, `${id}.json`), { force: true }),
    readRemote: (id) => getText(`/api/boards/${id}`, `board ${id}`),
    async pushRemote(id, text, expect) {
      const r = await ok(await call('PUT', `/api/boards/${id}`, { body: text, headers: { 'content-type': 'application/json', ...precond(expect) } }), `put board ${id}`);
      return r.status === 409 ? null : ((await r.json()) as { sha256?: string }).sha256 ?? sha256(text);
    },
    async removeRemote(id, expect) {
      return (await ok(await call('DELETE', `/api/boards/${id}`, { headers: precond(expect) }), `delete board ${id}`)).status !== 409;
    },
    valid: (id, t) => {
      try {
        const b = JSON.parse(t);
        return b?.v === 1 && b.id === id;
      } catch {
        return false;
      }
    },
  };
  const cards: Kind = {
    label: 'card',
    ext: '.html',
    base: state.cards,
    local: new Map(cardEntries(CARDS).map((e) => [e.doc, e.sha256])),
    remote: new Map(man.cards.filter((e) => isDocName(e.doc)).map((e) => [e.doc, e.sha256])),
    name: (doc) => doc.replace(/\.html$/, ''),
    readLocal: (doc) => readFileSync(join(CARDS, doc), 'utf8'),
    writeLocal: (doc, t) => atomicWrite(join(CARDS, doc), t),
    removeLocal: (doc) => rmSync(join(CARDS, doc), { force: true }),
    readRemote: (doc) => getText(`/api/cards?doc=${encodeURIComponent(doc)}`, `card ${doc}`),
    async pushRemote(doc, html, expect) {
      const r = await ok(await call('POST', '/api/cards', { body: JSON.stringify({ doc, html }), headers: { 'content-type': 'application/json', ...precond(expect) } }), `put card ${doc}`);
      return r.status === 409 ? null : sha256(html);
    },
    async removeRemote(doc, expect) {
      return (await ok(await call('DELETE', `/api/cards?doc=${encodeURIComponent(doc)}`, { headers: precond(expect) }), `delete card ${doc}`)).status !== 409;
    },
    valid: (_doc, t) => Buffer.byteLength(t) <= LIMITS.html,
  };

  for (const k of [boards, cards]) {
    const keys = [...new Set([...k.local.keys(), ...k.remote.keys(), ...Object.keys(k.base)])].sort();
    for (const key of keys) {
      const tag = `${k.label}:${key}`;
      const L = k.local.get(key) ?? null;
      const R = k.remote.get(key) ?? null;
      const B = k.base[key] ?? null;
      let act = decide(L, R, B);
      if (act === 'same') {
        if (L === null) delete k.base[key];
        else k.base[key] = L;
        continue;
      }
      if (act === 'conflict') {
        // Both moved. The preferred side wins unless it deleted and the other edited (an edit beats a delete).
        let winner: Prefer = prefer;
        if (winner === 'remote' && R === null) winner = 'local';
        else if (winner === 'local' && L === null) winner = 'remote';
        if ((winner === 'remote' && !canPull) || (winner === 'local' && !canPush)) {
          sum.skipped.push(`${tag} (conflict, ${winner} wins, --mode ${mode})`);
          continue;
        }
        // Keep the losing copy aside before anything is overwritten.
        if (winner === 'remote' && L !== null) keep(k.name(key), 'conflict', k.ext, k.readLocal(key));
        if (winner === 'local' && R !== null) keep(k.name(key), 'conflict', k.ext, await k.readRemote(key));
        log(`conflict ${tag}: ${winner} wins`);
        act = winner === 'remote' ? 'pull' : 'push';
      }
      if (act === 'pull') {
        if (!canPull) {
          sum.skipped.push(`${tag} (pull, --mode ${mode})`);
          continue;
        }
        if (R === null) {
          // Deleted remotely.
          if (L !== null) keep(k.name(key), 'deleted', k.ext, k.readLocal(key));
          if (!dry) k.removeLocal(key);
          delete k.base[key];
          sum.deleted.push(`local ${tag}`);
          continue;
        }
        const text = await k.readRemote(key);
        if (sha256(text) !== R) {
          sum.retry.push(tag); // changed between manifest and fetch
          continue;
        }
        if (!k.valid(key, text)) {
          sum.skipped.push(`${tag} (remote copy invalid)`);
          continue;
        }
        if (!dry) k.writeLocal(key, text);
        k.base[key] = R;
        sum.pulled.push(tag);
        continue;
      }
      // push
      if (!canPush) {
        sum.skipped.push(`${tag} (push, --mode ${mode})`);
        continue;
      }
      if (L === null) {
        // Deleted locally.
        if (R !== null) {
          if (!dry) {
            keep(k.name(key), 'deleted', k.ext, await k.readRemote(key));
            if (!(await k.removeRemote(key, R))) {
              sum.retry.push(tag);
              continue;
            }
          }
        }
        delete k.base[key];
        sum.deleted.push(`remote ${tag}`);
        continue;
      }
      const text = k.readLocal(key);
      if (!k.valid(key, text)) {
        sum.skipped.push(`${tag} (local copy invalid)`);
        continue;
      }
      if (dry) {
        sum.pushed.push(tag);
        continue;
      }
      const now = await k.pushRemote(key, text, R);
      if (now === null) {
        sum.retry.push(tag);
        continue;
      }
      k.base[key] = now;
      sum.pushed.push(tag);
    }
  }

  // ---------- events: a union both ways, deduped by eventKey ----------
  // A dry run writes nothing, so it does not create the sqlite file either: no file reads as no events.
  const store: EventStore =
    dry && !existsSync(join(DATA, 'ripple.sqlite'))
      ? { db: null as never, insert: () => ({ ok: true, fresh: false }), all: () => [], count: () => 0, keys: () => new Set(), close: () => {} }
      : openEventStore(DATA);
  try {
    const localCount = store.count();
    const seen = state.events;
    if (seen && seen.local === localCount && seen.remote === man.eventCount) {
      // Nothing new on either side since the last round.
    } else {
      const remoteEvents = (await (await ok(await call('GET', '/api/events'), 'events')).json()) as unknown[];
      const remoteKeys = new Set<string>();
      const toLocal: unknown[] = [];
      const localKeys = store.keys();
      for (const raw of remoteEvents) {
        const r = parseEnvelope(raw);
        if (!r.ok) continue;
        const key = eventKey(r.event);
        remoteKeys.add(key);
        if (!localKeys.has(key)) toLocal.push(r.event);
      }
      const toRemote = store.all().filter((e) => !remoteKeys.has(eventKey(e)));
      if (canPull) {
        if (!dry) for (const e of toLocal) if ((store.insert(e) as { fresh?: boolean }).fresh) sum.events.pulled++;
        if (dry) sum.events.pulled = toLocal.length;
      } else if (toLocal.length) sum.skipped.push(`events: ${toLocal.length} to pull (--mode ${mode})`);
      let remoteCount = man.eventCount;
      if (canPush) {
        for (let i = 0; i < toRemote.length; i += EVENT_BATCH) {
          const batch = toRemote.slice(i, i + EVENT_BATCH);
          if (dry) {
            sum.events.pushed += batch.length;
            continue;
          }
          const r = await ok(await call('POST', '/api/events', { body: JSON.stringify(batch), headers: { 'content-type': 'application/json' } }), 'post events');
          const res = (await r.json()) as { inserted?: number };
          sum.events.pushed += res.inserted ?? 0;
          remoteCount += res.inserted ?? 0;
        }
      } else if (toRemote.length) sum.skipped.push(`events: ${toRemote.length} to push (--mode ${mode})`);
      state.events = canPull && canPush ? { local: store.count(), remote: remoteCount } : null;
    }
  } finally {
    store.close();
  }

  // ---------- snapshot: opaque bytes, fenced by the host lease ----------
  const Lm = snapshotMeta(DATA);
  const Rm = man.snapshot;
  const L = Lm?.sha256 ?? null;
  const R = Rm?.sha256 ?? null;
  const B = state.snapshot;
  const remoteLive = !!man.host?.live;
  const localLive = leaseLive(readLease(DATA));
  if (L === R) {
    sum.snapshot = L ? 'same' : 'none';
    state.snapshot = L;
  } else {
    const remoteMoved = R !== null && R !== B;
    const localMoved = L !== null && L !== B;
    // Pull when the remote has a newer one; push when the remote has none or an unchanged one and nobody hosts there.
    let dir: 'pull' | 'push' | null = remoteMoved ? 'pull' : localMoved ? 'push' : null;
    if (remoteMoved && localMoved && prefer === 'local' && !remoteLive) dir = 'push';
    if (dir === 'pull') {
      if (!canPull) sum.snapshot = 'skipped';
      else if (localLive) sum.snapshot = 'held'; // a local host owns the room: never overwrite under it
      else {
        const r = await ok(await call('GET', '/api/snapshot'), 'snapshot');
        if (r.status === 204) sum.retry.push('snapshot');
        else {
          const bytes = new Uint8Array(await r.arrayBuffer());
          if (sha256(bytes) !== R || bytes.length > MAX_SNAPSHOT) sum.retry.push('snapshot');
          else {
            if (localMoved) keep('snapshot', 'conflict', '.bin', readFileSync(join(DATA, 'snapshot.bin')));
            if (!dry) writeSnapshot(DATA, bytes, Number(r.headers.get('x-ripple-epoch')) || Rm!.epoch, null);
            state.snapshot = R;
            sum.snapshot = 'pulled';
          }
        }
      }
    } else if (dir === 'push') {
      if (!canPush) sum.snapshot = 'skipped';
      else if (remoteLive) sum.snapshot = 'held'; // a remote host owns the room: it writes, the mirror reads
      else {
        if (remoteMoved) keep('snapshot', 'conflict', '.bin', new Uint8Array(await (await ok(await call('GET', '/api/snapshot'), 'snapshot')).arrayBuffer()));
        const bytes = readFileSync(join(DATA, 'snapshot.bin'));
        if (!dry) {
          const r = await ok(await call('PUT', '/api/snapshot?force=1', { body: bytes, headers: { 'content-type': 'application/octet-stream' } }), 'put snapshot');
          if (r.status === 409) sum.retry.push('snapshot');
          else {
            state.snapshot = L;
            sum.snapshot = 'pushed';
          }
        } else sum.snapshot = 'pushed';
      }
    } else {
      // Only a deletion moved: leave both alone and forget the baseline.
      state.snapshot = null;
      sum.snapshot = 'same';
    }
  }

  if (!dry) atomicWrite(STATE, JSON.stringify({ ...state, at: new Date().toISOString() }, null, 1) + '\n', 0o600);
  return sum;
}

export function formatSummary(s: SyncSummary): string {
  const parts: string[] = [];
  const list = (label: string, xs: string[]) => xs.length && parts.push(`${label} ${xs.join(', ')}`);
  list('pulled', s.pulled);
  list('pushed', s.pushed);
  list('deleted', s.deleted);
  if (s.events.pulled || s.events.pushed) parts.push(`events +${s.events.pulled} local / +${s.events.pushed} remote`);
  if (s.snapshot !== 'none' && s.snapshot !== 'same') parts.push(`snapshot ${s.snapshot}`);
  list('CONFLICTS kept', s.conflicts);
  list('skipped', s.skipped);
  list('retry', s.retry);
  return `${s.dryRun ? '[dry-run] ' : ''}${parts.length ? parts.join(' | ') : 'in sync'}`;
}

// ---------- CLI ----------
interface Cli extends Omit<SyncOptions, 'token'> {
  tokenEnv: string;
  tokenFile?: string;
  interval: number;
  once: boolean;
}

export function parseArgs(argv: string[]): Cli {
  const val = (flag: string) => {
    const i = argv.indexOf(flag);
    if (i < 0) return undefined;
    const v = argv[i + 1];
    if (v === undefined || v.startsWith('--')) throw new Error(`${flag} needs a value`);
    return v;
  };
  const known = new Set(['--session', '--remote', '--token-env', '--token-file', '--mode', '--prefer', '--interval', '--once', '--dry-run', '--help']);
  for (const a of argv) if (a.startsWith('--') && !known.has(a)) throw new Error(`unknown flag ${a}`);
  const session = val('--session') ?? process.env.RIPPLE_SESSION;
  const remote = val('--remote') ?? process.env.RIPPLE_SYNC_REMOTE;
  if (!session) throw new Error('--session <dir> required');
  if (!remote) throw new Error('--remote <https://...> required');
  const mode = (val('--mode') ?? 'both') as Mode;
  if (!['both', 'pull', 'push'].includes(mode)) throw new Error('--mode both|pull|push');
  const prefer = (val('--prefer') ?? 'remote') as Prefer;
  if (!['remote', 'local'].includes(prefer)) throw new Error('--prefer remote|local');
  const interval = Number(val('--interval') ?? 15);
  if (!Number.isFinite(interval) || interval < 1) throw new Error('--interval <seconds >= 1>');
  if (val('--token-env') && val('--token-file')) throw new Error('--token-env or --token-file, not both');
  checkRemote(remote);
  return { session, remote, mode, prefer, interval, once: argv.includes('--once'), dryRun: argv.includes('--dry-run'), tokenEnv: val('--token-env') ?? 'RIPPLE_SYNC_TOKEN', tokenFile: val('--token-file') };
}

export function readToken(c: Pick<Cli, 'tokenEnv' | 'tokenFile'>): string {
  const t = (c.tokenFile ? readFileSync(c.tokenFile, 'utf8') : (process.env[c.tokenEnv] ?? '')).trim();
  if (!t) throw new Error(c.tokenFile ? `empty token file ${c.tokenFile}` : `set ${c.tokenEnv} (the remote's RIPPLE_TOKEN), or pass --token-file`);
  if (/\s/.test(t)) throw new Error('token has whitespace');
  return t;
}

const USAGE = `usage: ripple-sync --session <dir> --remote <https://host> [--token-env RIPPLE_SYNC_TOKEN | --token-file <path>]
                   [--mode both|pull|push] [--prefer remote|local] [--interval 15 | --once] [--dry-run]`;

async function main(argv: string[]): Promise<number> {
  if (argv.includes('--help')) {
    console.log(USAGE);
    return 0;
  }
  let cli: Cli;
  let token: string;
  try {
    cli = parseArgs(argv);
    token = readToken(cli);
  } catch (e) {
    console.error(`ripple-sync: ${(e as Error).message}\n${USAGE}`);
    return 2;
  }
  const opts: SyncOptions = { ...cli, token, log: (l) => console.log(`ripple-sync: ${l}`) };
  const round = async () => {
    const s = await syncOnce(opts);
    console.log(`${new Date().toISOString()} ${formatSummary(s)}`);
    return s;
  };
  if (cli.once || cli.dryRun) {
    try {
      await round();
      return 0;
    } catch (e) {
      console.error(`ripple-sync: ${(e as Error).message}`);
      return 1;
    }
  }
  let stop = false;
  let wake: (() => void) | null = null;
  const onSignal = (sig: string) => {
    if (stop) process.exit(130);
    console.log(`ripple-sync: ${sig}, stopping after this round`);
    stop = true;
    wake?.();
  };
  process.on('SIGINT', () => onSignal('SIGINT'));
  process.on('SIGTERM', () => onSignal('SIGTERM'));
  let failures = 0;
  while (!stop) {
    try {
      await round();
      failures = 0;
    } catch (e) {
      failures++;
      console.error(`ripple-sync: round failed (${failures}): ${(e as Error).message}`);
    }
    if (stop) break;
    // Exponential backoff with jitter after failures, capped at 5 minutes.
    const base = failures ? Math.min(cli.interval * 2 ** failures, 300) : cli.interval;
    const ms = base * 1000 * (failures ? 0.8 + Math.random() * 0.4 : 1);
    await new Promise<void>((res) => {
      const t = setTimeout(res, ms);
      wake = () => (clearTimeout(t), res());
    });
    wake = null;
  }
  return 0;
}

if (import.meta.main) process.exit(await main(process.argv.slice(2)));
