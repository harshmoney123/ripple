/**
 * The session's on-disk store, shared by the review server (server/serve.ts) and the mirror sync
 * (server/sync.ts) so both read and write one layout with one set of rules:
 *
 *   data/ripple.sqlite   events (keyed by eventKey; INSERT OR IGNORE dedupes) + data/events.jsonl export
 *   data/boards/<id>.json desk boards
 *   cards/<doc>.html      hosted ephemeral-ui cards
 *   data/host.json        host lease { hostPeerId, epoch, leaseUntil } (fencing for snapshot writes)
 *   data/snapshot.bin     opaque room snapshot (Loro bytes); data/snapshot.json its metadata
 *
 * Every file write is atomic (temp file + rename in the same directory).
 */
import { Database } from 'bun:sqlite';
import { createHash, randomBytes } from 'node:crypto';
import { appendFileSync, existsSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { isDocName, LIMITS } from '../src/review/cards';
import { eventKey, parseEnvelope, type Envelope } from '../src/review/events';

export const BOARD_ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
export const MAX_BOARD = 1 << 20;
export const MAX_SNAPSHOT = 16 * 1024 * 1024;
export const LEASE_MS = 15_000;
export const PEER_ID = /^[\w.:-]{1,128}$/;

export const sha256 = (b: string | Uint8Array) => createHash('sha256').update(b).digest('hex');

/** Write `data` to `path` atomically: a sibling temp file, then rename over the target. */
export function atomicWrite(path: string, data: string | Uint8Array, mode?: number): void {
  const tmp = join(dirname(path), `.${basename(path)}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`);
  writeFileSync(tmp, data, mode === undefined ? undefined : { mode });
  renameSync(tmp, path);
}

// ---------- events ----------
export interface EventStore {
  db: Database;
  /** Validate and insert one raw envelope. 'new' also appends it to events.jsonl. */
  insert(raw: unknown): { ok: true; fresh: boolean } | { ok: false; error: string };
  all(): Envelope[];
  count(): number;
  keys(): Set<string>;
  close(): void;
}

export function openEventStore(dataDir: string): EventStore {
  const db = new Database(join(dataDir, 'ripple.sqlite'));
  db.exec(`PRAGMA journal_mode=WAL;
PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS events (
  key TEXT PRIMARY KEY, session_id TEXT, source_device TEXT, generation INTEGER, sequence INTEGER,
  capture_id TEXT, event_type TEXT, action TEXT, timestamp REAL, body TEXT, received_at REAL);
CREATE INDEX IF NOT EXISTS ev_order ON events(session_id, generation, sequence);`);
  const ins = db.prepare(
    'INSERT OR IGNORE INTO events (key, session_id, source_device, generation, sequence, capture_id, event_type, action, timestamp, body, received_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
  );
  const jsonl = join(dataDir, 'events.jsonl');
  return {
    db,
    insert(raw) {
      const r = parseEnvelope(raw);
      if (!r.ok) return r;
      const e = r.event;
      const res = ins.run(eventKey(e), e.session_id, e.source_device, e.generation, e.sequence, e.capture_id, e.event_type, e.action, e.timestamp, JSON.stringify(e), Date.now());
      if (res.changes > 0) appendFileSync(jsonl, JSON.stringify(e) + '\n');
      return { ok: true, fresh: res.changes > 0 };
    },
    all: () => (db.query('SELECT body FROM events ORDER BY generation, sequence, source_device').all() as { body: string }[]).map((r) => JSON.parse(r.body) as Envelope),
    count: () => (db.query('SELECT COUNT(*) AS n FROM events').get() as { n: number }).n,
    keys: () => new Set((db.query('SELECT key FROM events').all() as { key: string }[]).map((r) => r.key)),
    close: () => db.close(),
  };
}

// ---------- boards + cards ----------
export interface FileEntry {
  sha256: string;
  bytes: number;
  mtimeMs: number;
}
export type BoardEntry = FileEntry & { id: string };
export type CardEntry = FileEntry & { doc: string };

const shaCache = new Map<string, { mtimeMs: number; size: number; ino: number; sha: string }>();
function fileEntry(path: string): FileEntry | null {
  let st;
  try {
    st = statSync(path);
  } catch {
    return null;
  }
  if (!st.isFile()) return null;
  const hit = shaCache.get(path);
  if (hit && hit.mtimeMs === st.mtimeMs && hit.size === st.size && hit.ino === st.ino) return { sha256: hit.sha, bytes: st.size, mtimeMs: Math.round(st.mtimeMs) };
  const sha = sha256(readFileSync(path));
  shaCache.set(path, { mtimeMs: st.mtimeMs, size: st.size, ino: st.ino, sha });
  return { sha256: sha, bytes: st.size, mtimeMs: Math.round(st.mtimeMs) };
}

export function boardEntries(boardsDir: string): BoardEntry[] {
  if (!existsSync(boardsDir)) return [];
  const out: BoardEntry[] = [];
  for (const f of readdirSync(boardsDir)) {
    if (!f.endsWith('.json') || !BOARD_ID.test(f.slice(0, -5))) continue;
    const e = fileEntry(join(boardsDir, f));
    if (e && e.bytes <= MAX_BOARD) out.push({ id: f.slice(0, -5), ...e });
  }
  return out.sort((a, b) => (a.id < b.id ? -1 : 1));
}

export function cardEntries(cardsDir: string): CardEntry[] {
  if (!existsSync(cardsDir)) return [];
  const out: CardEntry[] = [];
  for (const f of readdirSync(cardsDir)) {
    if (!isDocName(f)) continue;
    const e = fileEntry(join(cardsDir, f));
    if (e && e.bytes <= LIMITS.html) out.push({ doc: f, ...e });
  }
  return out.sort((a, b) => (a.doc < b.doc ? -1 : 1));
}

/** A board body the server accepts: JSON `{v:1, id}` with the id of its path, within MAX_BOARD. */
export function checkBoard(id: string, text: string): string | null {
  if (Buffer.byteLength(text) > MAX_BOARD) return 'board too large';
  let b: { v?: unknown; id?: unknown };
  try {
    b = JSON.parse(text);
  } catch {
    return 'not JSON';
  }
  if (!b || b.v !== 1 || b.id !== id) return 'board v1 with the same id required';
  return null;
}

/** Normalise an If-Match / If-None-Match value: strip `W/` and quotes. `*` stays `*`. */
export const etagValue = (h: string | null) => (h == null ? null : h.trim().replace(/^W\//, '').replace(/^"(.*)"$/, '$1'));

/**
 * Compare-and-swap precondition for a write. `current` is the sha256 now on disk (null: absent).
 * If-Match: `*` needs the file to exist; otherwise the exact sha. If-None-Match: `*` needs it absent.
 */
export function precondition(req: Request, current: string | null): string | null {
  const m = etagValue(req.headers.get('if-match'));
  if (m != null && (m === '*' ? current == null : m !== current)) return 'if-match';
  const n = etagValue(req.headers.get('if-none-match'));
  if (n === '*' && current != null) return 'if-none-match';
  return null;
}

// ---------- host lease ----------
export interface Lease {
  hostPeerId: string | null;
  epoch: number;
  leaseUntil: number;
}

export function readLease(dataDir: string): Lease {
  try {
    const l = JSON.parse(readFileSync(join(dataDir, 'host.json'), 'utf8')) as Partial<Lease>;
    return { hostPeerId: typeof l.hostPeerId === 'string' ? l.hostPeerId : null, epoch: Number.isInteger(l.epoch) ? l.epoch! : 0, leaseUntil: Number(l.leaseUntil) || 0 };
  } catch {
    return { hostPeerId: null, epoch: 0, leaseUntil: 0 };
  }
}
const writeLease = (dataDir: string, l: Lease) => atomicWrite(join(dataDir, 'host.json'), JSON.stringify(l) + '\n', 0o600);
export const leaseLive = (l: Lease, now = Date.now()) => !!l.hostPeerId && l.leaseUntil > now;

/** Claim the host seat: granted when vacant, expired, or already ours. A new holder bumps the epoch. */
export function claimLease(dataDir: string, peerId: string, now = Date.now()): Lease & { granted: boolean } {
  const cur = readLease(dataDir);
  if (leaseLive(cur, now) && cur.hostPeerId !== peerId) return { ...cur, granted: false };
  const next: Lease = { hostPeerId: peerId, epoch: cur.hostPeerId === peerId && leaseLive(cur, now) ? cur.epoch : cur.epoch + 1, leaseUntil: now + LEASE_MS };
  writeLease(dataDir, next);
  return { ...next, granted: true };
}

/** Renew: only the current holder at the current epoch, while the lease is still live. */
export function beatLease(dataDir: string, peerId: string, epoch: number, now = Date.now()): (Lease & { ok: true }) | (Lease & { ok: false }) {
  const cur = readLease(dataDir);
  if (cur.hostPeerId !== peerId || cur.epoch !== epoch || !leaseLive(cur, now)) return { ...cur, ok: false };
  const next = { ...cur, leaseUntil: now + LEASE_MS };
  writeLease(dataDir, next);
  return { ...next, ok: true };
}

// ---------- snapshot ----------
export interface SnapshotMeta {
  sha256: string;
  bytes: number;
  mtimeMs: number;
  epoch: number;
}

export function snapshotMeta(dataDir: string): SnapshotMeta | null {
  const p = join(dataDir, 'snapshot.bin');
  const e = fileEntry(p);
  if (!e) return null;
  let epoch = 0;
  try {
    epoch = Number(JSON.parse(readFileSync(join(dataDir, 'snapshot.json'), 'utf8')).epoch) || 0;
  } catch {}
  return { ...e, epoch };
}

export function writeSnapshot(dataDir: string, bytes: Uint8Array, epoch: number, peerId: string | null): SnapshotMeta {
  atomicWrite(join(dataDir, 'snapshot.bin'), bytes, 0o600);
  atomicWrite(join(dataDir, 'snapshot.json'), JSON.stringify({ sha256: sha256(bytes), bytes: bytes.length, epoch, peerId, at: new Date().toISOString() }) + '\n', 0o600);
  return snapshotMeta(dataDir)!;
}
