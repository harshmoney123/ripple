/**
 * Multiplayer Room hub: the hosted, server-relayed half of a Ripple room (the P2P half is Trystero, canvas/src/ripple).
 *
 * One board = one room. Humans join with the room token (the `#t=` of a Desk link) and get presence, cursors,
 * live focus / layer / decisions and the Ghost Tray over SSE. Bots (a Google Meet bot, a webhook, Hermes) join
 * with a scoped bot token minted per board: it opens `/ingest`, `/state` and the read-only `/events` stream of that
 * one board and nothing else. The room's own agent, "Ripple", lives in room-agent.ts and plays by the same rules.
 *
 * CONTRACT §2 is enforced here, not in the client:
 *   - bots propose `ghost` cards only (`state: "live"` is refused), at most 3 unrevealed per bot (the 4th: 429)
 *   - `done` only when checks.passed === checks.total && checks.total > 0
 *   - bots never edit or delete a human card, a dropped card or another bot's ghost
 *   - everything a bot sends is tagged `{ untrusted: true, source: "bot:<name>" }` and rendered as text
 *     (artifact html renders only in `<iframe sandbox="allow-scripts">`, never same-origin)
 *
 * Tokens are never logged, persisted in clear or echoed back (a minted bot token is returned once).
 */
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { atomicWrite } from './session-store';

export const ROOM_PATH = /^\/api\/room\/([^/]+)\/(state|events|presence|sync|ingest|bots|ask)$/;
export const GHOST_CAP = 3;
export const TRANSCRIPT_RING = 200;
export const PEER_TTL_MS = 25_000;
export const ARTIFACT_MAX = 512 * 1024;
const BODY_MAX = ARTIFACT_MAX + 64 * 1024;
const DROPPED_MAX = 100;
const BOTS_MAX = 32;
const RING_KEEP = 256;
const KINDS = ['note', 'link', 'metric', 'code', 'proposal'] as const;
type Kind = (typeof KINDS)[number] | 'artifact';

export type Ok<T> = { ok: true; value: T } | { ok: false; error: string; status?: number };
type Obj = Record<string, unknown>;

export interface Checks { passed: number; total: number; items?: { name: string; ok: boolean; evidence?: string }[] }
export interface Peer {
  peerId: string; name: string; role: 'human' | 'agent'; color: string;
  cursor: { x: number; y: number } | null; layer?: string; focusedNodeId?: string | null; lens?: string; zoom?: number; presenting?: boolean; seen: number;
}
export interface Ghost {
  id: string; state: 'ghost' | 'live'; kind: Kind; title: string; body?: string; url?: string; html?: string;
  checks?: Checks; done: boolean; bot: string;
  author: { peerId: string; kind: 'agent'; name: string };
  untrusted: true; source: string; ts: number; revealedBy?: string;
}
export interface Transcript { id: string; speaker: string; text: string; final: boolean; ts: number; bot: string; untrusted: true; source: string }
export interface Decision { pick: string; by: string; peerId: string; ts: number }
export interface RoomBoard { layer: string | null; focusedNodeId: string | null; presenterPeerId: string | null; droppedCards: Ghost[]; decisions: Record<string, Decision> }
interface Persisted { board: RoomBoard; ghosts: Ghost[]; transcripts: Transcript[]; rev: number }
interface Client { send(s: string): void; close(): void; bot?: string }
interface Room extends Persisted { id: string; peers: Map<string, Peer>; clients: Set<Client>; seq: number; ring: { seq: number; frame: string }[] }
export type Actor = { kind: 'room' } | { kind: 'bot'; bot: string };
/** Ops a scoped bot token may call. Everything else needs the room token. */
export const BOT_OPS: readonly string[] = ['ingest', 'state', 'events'];
/** Bot names an external token cannot be minted for: `ripple` is the server's own room agent. */
const RESERVED_BOTS: readonly string[] = ['ripple'];
export interface RoomAgentHook {
  heard(board: string, t: Transcript): void;
  request(board: string, raw: unknown): Ok<{ id: string; status: string }>;
}

// ---------- strict parsing ----------
const str = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);
const ID = /^[A-Za-z0-9_:.-]{1,64}$/;
const BOT_NAME = /^[a-z0-9][a-z0-9-]{0,31}$/;
const COLOR = /^#[0-9a-fA-F]{6}$/;
function only(b: Obj, keys: string[]): string | null {
  for (const k of Object.keys(b)) if (!keys.includes(k)) return `unknown field: ${k.slice(0, 40)}`;
  return null;
}
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const err = (error: string, status = 400): Ok<never> => ({ ok: false, error, status });

/** CONTRACT §2 done gate. */
export const doneGate = (c?: Checks) => !!c && c.total > 0 && c.passed === c.total;

export function parseChecks(v: unknown): Ok<Checks | undefined> {
  if (v === undefined || v === null) return { ok: true, value: undefined };
  if (!isObj(v)) return err('checks must be an object');
  const bad = only(v, ['passed', 'total', 'items']);
  if (bad) return err(`checks: ${bad}`);
  let items: Checks['items'];
  if (v.items !== undefined) {
    if (!Array.isArray(v.items) || v.items.length > 50) return err('checks.items must be an array of at most 50');
    items = [];
    for (const it of v.items) {
      if (!isObj(it) || only(it, ['name', 'ok', 'evidence']) || !str(it.name, 120) || typeof it.ok !== 'boolean') return err('checks.items[]: {name, ok, evidence?}');
      items.push({ name: str(it.name, 120)!, ok: it.ok, ...(str(it.evidence, 500) ? { evidence: str(it.evidence, 500)! } : {}) });
    }
  }
  // Items are the evidence: when present they decide the counts, so a bot cannot claim 3/3 over two failures.
  const passed = items ? items.filter((i) => i.ok).length : v.passed;
  const total = items ? items.length : v.total;
  if (!Number.isInteger(passed) || !Number.isInteger(total) || (passed as number) < 0 || (total as number) < 0 || (passed as number) > (total as number) || (total as number) > 1000)
    return err('checks: passed/total must be integers with 0 <= passed <= total');
  return { ok: true, value: { passed: passed as number, total: total as number, ...(items ? { items } : {}) } };
}

export interface IngestTranscript { type: 'transcript'; speaker: string; text: string; final: boolean; ts?: number; bot?: string }
export interface IngestGhost { type: 'ghost' | 'artifact'; id?: string; title: string; body?: string; kind: Kind; url?: string; html?: string; checks?: Checks; done?: boolean; bot?: string }
export type Ingest = IngestTranscript | IngestGhost;

export function parseIngest(raw: unknown): Ok<Ingest> {
  if (!isObj(raw)) return err('body must be a JSON object');
  const b = raw;
  const bot = b.bot === undefined ? undefined : str(b.bot, 32);
  if (b.bot !== undefined && (!bot || !BOT_NAME.test(bot))) return err('bot must match [a-z0-9][a-z0-9-]{0,31}');
  if (b.type === 'transcript') {
    const bad = only(b, ['type', 'speaker', 'text', 'final', 'ts', 'bot']);
    if (bad) return err(bad);
    const speaker = str(b.speaker, 80), text = str(b.text, 4000);
    if (!speaker || !text) return err('transcript needs speaker and text');
    if (b.final !== undefined && typeof b.final !== 'boolean') return err('final must be a boolean');
    if (b.ts !== undefined && (!Number.isFinite(b.ts) || (b.ts as number) < 0)) return err('ts must be epoch milliseconds');
    return { ok: true, value: { type: 'transcript', speaker, text, final: b.final !== false, ...(b.ts !== undefined ? { ts: b.ts as number } : {}), ...(bot ? { bot } : {}) } };
  }
  if (b.type === 'ghost' || b.type === 'artifact') {
    const art = b.type === 'artifact';
    const bad = only(b, art ? ['type', 'id', 'title', 'html', 'checks', 'done', 'bot', 'state'] : ['type', 'id', 'title', 'body', 'kind', 'url', 'checks', 'done', 'bot', 'state']);
    if (bad) return err(bad);
    if (b.state !== undefined && b.state !== 'ghost') return err('agents propose ghost cards only (state must be "ghost")', 403);
    const title = str(b.title, 200);
    if (!title) return err('title required');
    if (b.id !== undefined && (typeof b.id !== 'string' || !ID.test(b.id))) return err('id must match [A-Za-z0-9_:.-]{1,64}');
    if (b.done !== undefined && typeof b.done !== 'boolean') return err('done must be a boolean');
    const checks = parseChecks(b.checks);
    if (!checks.ok) return checks;
    if (b.done === true && !doneGate(checks.value))
      return err(`done gate: needs checks.passed === checks.total > 0 (got ${checks.value ? `${checks.value.passed}/${checks.value.total}` : 'no checks'})`, 422);
    const base = { title, ...(b.id ? { id: b.id as string } : {}), ...(checks.value ? { checks: checks.value } : {}), ...(b.done !== undefined ? { done: b.done as boolean } : {}), ...(bot ? { bot } : {}) };
    if (art) {
      if (typeof b.html !== 'string' || !b.html.trim()) return err('artifact needs html');
      if (Buffer.byteLength(b.html) > ARTIFACT_MAX) return err(`artifact html over ${ARTIFACT_MAX} bytes`, 413);
      return { ok: true, value: { type: 'artifact', kind: 'artifact', html: b.html, ...base } };
    }
    const kind = (b.kind ?? 'note') as Kind;
    if (!(KINDS as readonly string[]).includes(kind)) return err(`kind must be one of ${KINDS.join(', ')}`);
    let url: string | undefined;
    if (b.url !== undefined) {
      url = str(b.url, 2000);
      try { if (!url || !/^https?:$/.test(new URL(url).protocol)) throw 0; } catch { return err('url must be http(s)'); }
    }
    return { ok: true, value: { type: 'ghost', kind, ...(str(b.body, 8000) ? { body: str(b.body, 8000)! } : {}), ...(url ? { url } : {}), ...base } };
  }
  return err('type must be transcript, ghost or artifact');
}

const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const eqHex = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const freshBoard = (): RoomBoard => ({ layer: null, focusedNodeId: null, presenterPeerId: null, droppedCards: [], decisions: {} });

/** The token a request carries: Bearer, `?token=` or `?t=` (EventSource cannot set headers). */
export function requestToken(req: Request, url: URL): string {
  const h = req.headers.get('authorization') ?? '';
  return h.startsWith('Bearer ') ? h.slice(7).trim() : (url.searchParams.get('token') ?? url.searchParams.get('t') ?? '');
}

export class RoomHub {
  private rooms = new Map<string, Room>();
  private bots = new Map<string, { name: string; sha256: string; created: number }[]>();
  private sweep: ReturnType<typeof setInterval>;
  /** The shared room agent, when the server runs one. */
  agent?: RoomAgentHook;
  constructor(private dir: string, private now: () => number = Date.now) {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    this.sweep = setInterval(() => { for (const r of this.rooms.values()) this.prune(r); }, 5000);
    (this.sweep as { unref?: () => void }).unref?.();
  }

  // ---------- persistence ----------
  private file(board: string) { return join(this.dir, `${board}.json`); }
  private botsFile(board: string) { return join(this.dir, `${board}.bots.json`); }

  private room(id: string): Room {
    let r = this.rooms.get(id);
    if (r) return r;
    let p: Persisted = { board: freshBoard(), ghosts: [], transcripts: [], rev: 0 };
    try {
      if (existsSync(this.file(id))) {
        const j = JSON.parse(readFileSync(this.file(id), 'utf8')) as Partial<Persisted>;
        p = { board: { ...freshBoard(), ...(j.board ?? {}) }, ghosts: j.ghosts ?? [], transcripts: j.transcripts ?? [], rev: j.rev ?? 0 };
      }
    } catch { /* a corrupt room file starts empty; the board snapshot itself lives in data/boards */ }
    r = { id, ...p, peers: new Map(), clients: new Set(), seq: 0, ring: [] };
    this.rooms.set(id, r);
    return r;
  }

  private save(r: Room) {
    r.rev++;
    const p: Persisted = { board: r.board, ghosts: r.ghosts, transcripts: r.transcripts, rev: r.rev };
    atomicWrite(this.file(r.id), JSON.stringify(p), 0o600);
  }

  private loadBots(board: string) {
    let list = this.bots.get(board);
    if (list) return list;
    list = [];
    try { if (existsSync(this.botsFile(board))) list = (JSON.parse(readFileSync(this.botsFile(board), 'utf8')) as { bots?: typeof list }).bots ?? []; } catch {}
    this.bots.set(board, list);
    return list;
  }

  /** The bot a scoped token belongs to on this board, or null. Compares sha256 digests in constant time. */
  botFor(board: string, token: string): string | null {
    if (!token || !token.startsWith('rpb_') || token.length > 128) return null;
    const h = sha(token);
    let hit: string | null = null;
    for (const b of this.loadBots(board)) if (eqHex(b.sha256, h)) hit = b.name;
    return hit;
  }

  mintBot(board: string, name: string): { bot: string; token: string } {
    const list = this.loadBots(board).filter((b) => b.name !== name); // re-minting a name rotates its token
    const token = `rpb_${randomBytes(24).toString('hex')}`;
    list.push({ name, sha256: sha(token), created: this.now() });
    this.bots.set(board, list);
    atomicWrite(this.botsFile(board), JSON.stringify({ bots: list }), 0o600);
    this.disconnectBot(board, name);
    return { bot: name, token };
  }

  /** A rotated or revoked token must not keep reading over a stream it already opened. */
  private disconnectBot(board: string, name: string) {
    const r = this.rooms.get(board);
    if (!r) return;
    for (const c of r.clients) if (c.bot === name) { r.clients.delete(c); c.close(); }
  }

  revokeBot(board: string, name: string): boolean {
    const list = this.loadBots(board);
    const next = list.filter((b) => b.name !== name);
    if (next.length === list.length) return false;
    this.bots.set(board, next);
    atomicWrite(this.botsFile(board), JSON.stringify({ bots: next }), 0o600);
    this.disconnectBot(board, name);
    return true;
  }

  // ---------- fan-out ----------
  private frame(r: Room, event: string, data: unknown, keep = true) {
    const seq = ++r.seq;
    const frame = `id: ${seq}\nevent: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    if (keep) { r.ring.push({ seq, frame }); if (r.ring.length > RING_KEEP) r.ring.shift(); }
    for (const c of r.clients) { try { c.send(frame); } catch { r.clients.delete(c); } }
  }

  /** Broadcast to a board's room if anyone has opened it (never creates room state). */
  broadcast(board: string, event: string, data: unknown) {
    const r = this.rooms.get(board);
    if (r) this.frame(r, event, data);
  }

  /** Number of active live viewers (peers or open SSE streams) watching a board right now. */
  viewerCount(board: string): number {
    const r = this.rooms.get(board);
    if (!r) return 0;
    this.prune(r);
    return Math.max(r.peers.size, r.clients.size);
  }

  private peers(r: Room) {
    return [...r.peers.values()].map(({ seen: _s, ...p }) => p);
  }

  private prune(r: Room) {
    const cut = this.now() - PEER_TTL_MS;
    let gone = false;
    for (const [id, p] of r.peers) if (p.seen < cut) { r.peers.delete(id); gone = true; if (r.board.presenterPeerId === id) r.board.presenterPeerId = null; }
    if (gone) this.frame(r, 'presence', { peers: this.peers(r) }, false);
  }

  state(board: string) {
    const r = this.room(board);
    this.prune(r);
    return { board: r.board, peers: this.peers(r), ghosts: r.ghosts, transcripts: r.transcripts, rev: r.rev };
  }

  stream(req: Request, board: string, bot?: string): Response {
    const r = this.room(board);
    this.prune(r);
    const enc = new TextEncoder();
    const lastRaw = req.headers.get('last-event-id') ?? new URL(req.url).searchParams.get('after');
    const lastId = lastRaw ? Number(lastRaw) : NaN;
    let detach = () => {}, beat: ReturnType<typeof setInterval> | undefined;
    const body = new ReadableStream<Uint8Array>({
      start: (ctl) => {
        const client: Client = { send: (s) => ctl.enqueue(enc.encode(s)), close: () => { clearInterval(beat); try { ctl.close(); } catch {} }, ...(bot ? { bot } : {}) };
        client.send(`retry: 1500\n: ripple room ${board}\n\n`);
        // init is authoritative (full state); a replay after it only fills frames the client missed while reconnecting.
        client.send(`id: ${r.seq}\nevent: init\ndata: ${JSON.stringify({ ...this.state(board), seq: r.seq })}\n\n`);
        if (Number.isFinite(lastId)) for (const f of r.ring) if (f.seq > lastId && f.seq > r.seq) client.send(f.frame);
        r.clients.add(client);
        detach = () => r.clients.delete(client);
        beat = setInterval(() => { try { ctl.enqueue(enc.encode(`: beat\n\n`)); } catch { detach(); clearInterval(beat); } }, 15000);
        req.signal?.addEventListener('abort', () => { detach(); clearInterval(beat); client.close(); });
      },
      cancel: () => { detach(); clearInterval(beat); },
    });
    return new Response(body, { headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no', connection: 'keep-alive' } });
  }

  // ---------- presence ----------
  presence(board: string, raw: unknown): Ok<{ peers: number }> {
    if (!isObj(raw)) return err('body must be a JSON object');
    const bad = only(raw, ['peerId', 'name', 'role', 'color', 'cursor', 'layer', 'focusedNodeId', 'lens', 'zoom', 'presenting', 'leave']);
    if (bad) return err(bad);
    const peerId = typeof raw.peerId === 'string' && ID.test(raw.peerId) ? raw.peerId : null;
    if (!peerId) return err('peerId must match [A-Za-z0-9_:.-]{1,64}');
    const r = this.room(board);
    if (raw.leave === true) {
      if (r.peers.delete(peerId)) {
        if (r.board.presenterPeerId === peerId) r.board.presenterPeerId = null;
        this.frame(r, 'presence', { peers: this.peers(r) }, false);
      }
      return { ok: true, value: { peers: r.peers.size } };
    }
    if (raw.role !== undefined && raw.role !== 'human' && raw.role !== 'agent') return err('role must be human or agent');
    if (raw.color !== undefined && (typeof raw.color !== 'string' || !COLOR.test(raw.color))) return err('color must be #rrggbb');
    let cursor: Peer['cursor'] | undefined;
    if (raw.cursor === null) cursor = null;
    else if (raw.cursor !== undefined) {
      const c = raw.cursor;
      if (!isObj(c) || only(c, ['x', 'y']) || !Number.isFinite(c.x) || !Number.isFinite(c.y)) return err('cursor must be {x, y} in 0..1 or null');
      cursor = { x: Math.min(1, Math.max(0, c.x as number)), y: Math.min(1, Math.max(0, c.y as number)) };
    }
    if (raw.presenting !== undefined && typeof raw.presenting !== 'boolean') return err('presenting must be a boolean');
    if (raw.focusedNodeId !== undefined && raw.focusedNodeId !== null && !str(raw.focusedNodeId, 120)) return err('focusedNodeId must be a string or null');
    if (raw.lens !== undefined && !(typeof raw.lens === 'string' && /^[a-z]{1,20}$/.test(raw.lens))) return err('lens must be a short lowercase word');
    if (raw.zoom !== undefined && !(Number.isInteger(raw.zoom) && (raw.zoom as number) >= 0 && (raw.zoom as number) <= 2)) return err('zoom must be 0, 1 or 2');
    const prev = r.peers.get(peerId);
    const lens = (raw.lens as string | undefined) ?? prev?.lens;
    const zoom = (raw.zoom as number | undefined) ?? prev?.zoom;
    const p: Peer = {
      peerId,
      name: str(raw.name, 40) ?? prev?.name ?? 'Guest',
      role: (raw.role as Peer['role']) ?? prev?.role ?? 'human',
      color: (raw.color as string) ?? prev?.color ?? '#7aa2f7',
      cursor: cursor !== undefined ? cursor : (prev?.cursor ?? null),
      ...(str(raw.layer, 40) ?? prev?.layer ? { layer: str(raw.layer, 40) ?? prev?.layer } : {}),
      ...(raw.focusedNodeId !== undefined ? { focusedNodeId: str(raw.focusedNodeId, 120) ?? null } : prev?.focusedNodeId !== undefined ? { focusedNodeId: prev.focusedNodeId } : {}),
      ...(lens !== undefined ? { lens } : {}),
      ...(zoom !== undefined ? { zoom } : {}),
      presenting: raw.presenting !== undefined ? (raw.presenting as boolean) : (prev?.presenting ?? false),
      seen: this.now(),
    };
    r.peers.set(peerId, p);
    let presenterChanged = false;
    if (p.presenting && p.role === 'human' && r.board.presenterPeerId !== peerId) { r.board.presenterPeerId = peerId; presenterChanged = true; }
    if (!p.presenting && r.board.presenterPeerId === peerId) { r.board.presenterPeerId = null; presenterChanged = true; }
    // A cursor-only move is the hot path: a small `cursor` frame, not the full roster (and never kept for replay).
    const cursorOnly = !!prev && !presenterChanged && prev.name === p.name && prev.role === p.role && prev.color === p.color && prev.layer === p.layer
      && prev.focusedNodeId === p.focusedNodeId && prev.lens === p.lens && prev.zoom === p.zoom && prev.presenting === p.presenting;
    if (cursorOnly) {
      if (cursor !== undefined && JSON.stringify(prev!.cursor) !== JSON.stringify(cursor)) this.frame(r, 'cursor', { peerId, cursor }, false);
    } else this.frame(r, 'presence', { peers: this.peers(r), presenterPeerId: r.board.presenterPeerId }, false);
    return { ok: true, value: { peers: r.peers.size } };
  }

  // ---------- sync (humans: focus, layer, decisions, Ghost Tray) ----------
  sync(board: string, raw: unknown): Ok<{ rev: number }> {
    if (!isObj(raw)) return err('body must be a JSON object');
    const peerId = typeof raw.peerId === 'string' && ID.test(raw.peerId) ? raw.peerId : null;
    if (!peerId) return err('peerId must match [A-Za-z0-9_:.-]{1,64}');
    const r = this.room(board);
    const peer = r.peers.get(peerId);
    const by = peer?.name ?? str(raw.name, 40) ?? 'Guest';
    const human = (peer?.role ?? 'human') === 'human';
    const act = raw.action;
    const keys = (extra: string[]) => only(raw, ['peerId', 'name', 'action', ...extra]);
    switch (act) {
      case 'set_focus': {
        const bad = keys(['focusedNodeId']); if (bad) return err(bad);
        if (raw.focusedNodeId !== null && !str(raw.focusedNodeId, 120)) return err('focusedNodeId must be a string or null');
        r.board.focusedNodeId = raw.focusedNodeId === null ? null : str(raw.focusedNodeId, 120)!;
        break;
      }
      case 'set_layer': {
        const bad = keys(['layer']); if (bad) return err(bad);
        const layer = str(raw.layer, 40);
        if (!layer) return err('layer required');
        r.board.layer = layer;
        break;
      }
      case 'drop_ghost':
      case 'dismiss_ghost': {
        const bad = keys(['ghostId']); if (bad) return err(bad);
        // CONTRACT §2: only a human reveals or folds a ghost; an agent never reveals its own (or anyone's) proposal.
        if (!human) return err('only a human drops or dismisses ghosts', 403);
        const gid = typeof raw.ghostId === 'string' ? raw.ghostId : '';
        const i = r.ghosts.findIndex((g) => g.id === gid);
        if (i < 0) return err('no such ghost', 404);
        const [g] = r.ghosts.splice(i, 1);
        if (act === 'drop_ghost') {
          const card: Ghost = { ...g!, state: 'live', revealedBy: by };
          r.board.droppedCards.push(card);
          if (r.board.droppedCards.length > DROPPED_MAX) r.board.droppedCards.shift();
          this.save(r);
          this.frame(r, 'ghost_drop', { ghostId: gid, card, by, rev: r.rev });
        } else {
          this.save(r);
          this.frame(r, 'ghost_dismiss', { ghostId: gid, by, rev: r.rev });
        }
        return { ok: true, value: { rev: r.rev } };
      }
      case 'decision_pick': {
        const bad = keys(['decisionId', 'pick']); if (bad) return err(bad);
        if (!human) return err('only a human picks a decision', 403);
        const id = typeof raw.decisionId === 'string' && ID.test(raw.decisionId) ? raw.decisionId : null;
        const pick = str(raw.pick, 40);
        if (!id || !pick) return err('decision_pick needs decisionId and pick');
        const d: Decision = { pick, by, peerId, ts: this.now() };
        r.board.decisions[id] = d;
        this.save(r);
        this.frame(r, 'decision', { decisionId: id, ...d, rev: r.rev });
        return { ok: true, value: { rev: r.rev } };
      }
      case 'loro_update': {
        const bad = keys(['update']); if (bad) return err(bad);
        if (typeof raw.update !== 'string' || !/^[A-Za-z0-9+/=]{4,}$/.test(raw.update) || raw.update.length > 350_000) return err('update must be base64 (<= 256 KiB)');
        // Relayed, not stored: the board snapshot (PUT /api/boards/:board) stays the durable copy.
        this.frame(r, 'sync', { action: 'loro_update', update: raw.update, peerId, by }, false);
        return { ok: true, value: { rev: r.rev } };
      }
      default:
        return err('action must be set_focus, set_layer, drop_ghost, dismiss_ghost, decision_pick or loro_update');
    }
    this.save(r);
    this.frame(r, 'sync', { action: act, by, peerId, rev: r.rev, board: { layer: r.board.layer, focusedNodeId: r.board.focusedNodeId } });
    return { ok: true, value: { rev: r.rev } };
  }

  // ---------- ingest (bots, webhooks, Hermes) ----------
  ingest(board: string, actor: Actor, raw: unknown, opts: { trigger?: boolean } = {}): Ok<Obj> {
    const p = parseIngest(raw);
    if (!p.ok) return p;
    const v = p.value;
    // A scoped token is its bot: the payload cannot claim another bot's name (or its ghost budget).
    if (actor.kind === 'bot' && v.bot && v.bot !== actor.bot) return err('bot does not match the token', 403);
    const bot = actor.kind === 'bot' ? actor.bot : (v.bot ?? 'webhook');
    const source = `bot:${bot}`;
    const r = this.room(board);
    const ts = this.now();
    if (v.type === 'transcript') {
      const t: Transcript = { id: `tr_${ts.toString(36)}_${randomBytes(3).toString('hex')}`, speaker: v.speaker, text: v.text, final: v.final, ts: v.ts ?? ts, bot, untrusted: true, source };
      r.transcripts.push(t);
      if (r.transcripts.length > TRANSCRIPT_RING) r.transcripts.splice(0, r.transcripts.length - TRANSCRIPT_RING);
      if (t.final) this.save(r); // interim captions are relayed, not persisted on every word
      this.frame(r, 'transcript', t);
      if (opts.trigger !== false) {
        try { this.agent?.heard(board, t); } catch { /* the agent never fails an ingest */ }
      }
      return { ok: true, value: { id: t.id } };
    }
    // Ghost / artifact. An `id` may only name this bot's own unrevealed ghost (an update); anything else is a human's or another's card.
    let prev: Ghost | undefined;
    if (v.id) {
      const human = r.board.droppedCards.some((c) => c.id === v.id);
      prev = r.ghosts.find((g) => g.id === v.id);
      if (human || (prev && prev.bot !== bot)) return err('agents never edit human cards or other agents\' ghosts', 403);
      if (!prev && /^(card|human|live)[_:-]/.test(v.id)) return err('agents never edit human cards', 403);
    }
    if (!prev) {
      const mine = r.ghosts.filter((g) => g.bot === bot && g.state === 'ghost').length;
      if (mine >= GHOST_CAP) return err(`ghost cap: ${bot} already has ${GHOST_CAP} unrevealed ghosts; a human must drop or dismiss one first`, 429);
    }
    const g: Ghost = {
      id: prev?.id ?? v.id ?? `gh_${ts.toString(36)}_${randomBytes(4).toString('hex')}`,
      state: 'ghost', kind: v.kind, title: v.title,
      ...(v.body ? { body: v.body } : {}), ...(v.url ? { url: v.url } : {}), ...(v.html ? { html: v.html } : {}), ...(v.checks ? { checks: v.checks } : {}),
      done: doneGate(v.checks) && v.done !== false,
      bot, author: { peerId: source, kind: 'agent', name: bot }, untrusted: true, source, ts,
    };
    if (prev) r.ghosts[r.ghosts.indexOf(prev)] = g;
    else r.ghosts.push(g);
    this.save(r);
    this.frame(r, 'ghost', g);
    return { ok: true, value: { id: g.id, state: g.state, done: g.done, rev: r.rev } };
  }

  // ---------- HTTP ----------
  /** Route a matched `/api/room/:board/:op`; the caller has already authenticated and authorised `actor` for `op`. */
  async handle(req: Request, board: string, op: string, actor: Actor): Promise<Response> {
    const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
    const reply = (o: Ok<unknown>) => (o.ok ? json({ ok: true, ...(o.value as Obj) }) : json({ error: o.error, ...(o.status === 429 ? { limit: GHOST_CAP } : {}) }, o.status ?? 400));
    if (actor.kind === 'bot' && !BOT_OPS.includes(op)) return json({ error: 'token' }, 401);
    const body = async (): Promise<Ok<unknown>> => {
      const len = Number(req.headers.get('content-length') ?? 0);
      if (len > BODY_MAX) return err('body too large', 413);
      const text = await req.text();
      if (text.length > BODY_MAX) return err('body too large', 413);
      try { return { ok: true, value: JSON.parse(text) }; } catch { return err('body must be JSON'); }
    };
    if (op === 'state' && req.method === 'GET') return json(this.state(board));
    if (op === 'events' && req.method === 'GET') return this.stream(req, board, actor.kind === 'bot' ? actor.bot : undefined);
    if (req.method !== 'POST' && !(op === 'bots' && (req.method === 'GET' || req.method === 'DELETE'))) return json({ error: 'method' }, 405);
    if (op === 'bots' && req.method === 'GET') return json({ bots: this.loadBots(board).map((b) => ({ name: b.name, created: b.created })) });
    const b = await body();
    if (!b.ok) return reply(b);
    if (op === 'presence') return reply(this.presence(board, b.value));
    if (op === 'sync') return reply(this.sync(board, b.value));
    if (op === 'ingest') return reply(this.ingest(board, actor, b.value));
    if (op === 'ask') {
      if (!this.agent) return json({ error: 'no room agent on this server' }, 503);
      const o = this.agent.request(board, b.value);
      return o.ok ? json({ ok: true, ...o.value }, 202) : json({ error: o.error }, o.status ?? 400);
    }
    if (op === 'bots') {
      const o = b.value;
      if (!isObj(o) || only(o, ['name'])) return json({ error: 'body: {name}' }, 400);
      const name = str(o.name, 32);
      if (!name || !BOT_NAME.test(name)) return json({ error: 'name must match [a-z0-9][a-z0-9-]{0,31}' }, 400);
      if (req.method === 'DELETE') return this.revokeBot(board, name) ? json({ ok: true, revoked: name }) : json({ error: 'no such bot' }, 404);
      if (RESERVED_BOTS.includes(name)) return json({ error: `"${name}" is reserved for the room agent` }, 400);
      if (!this.loadBots(board).some((x) => x.name === name) && this.loadBots(board).length >= BOTS_MAX) return json({ error: `at most ${BOTS_MAX} bots per board` }, 429);
      const m = this.mintBot(board, name);
      // Shown once: only its sha256 is stored. Scope: BOT_OPS of this board.
      return json({ ok: true, ...m, scope: BOT_OPS.map((o) => `/api/room/${board}/${o}`) });
    }
    return json({ error: 'not found' }, 404);
  }
}
