/**
 * Ripple visual-review local server. Loopback only; no outbound network, except the room agent's
 * model call, which happens only when a model backend is configured (server/room-agent.ts).
 *
 *   bun server/serve.ts --session /abs/session-dir [--port 43251] [--host 100.x.y.z]
 *                       [--tls-cert F --tls-key F [--public-host name.tailnet.ts.net]] [--relay wss://…]
 *
 * Loopback by default (no token). `--host <tailnet 100.x address>` is an explicit opt-in for
 * Dash: every data route then needs the session's review token (bearer header, or `?t=` where
 * a header can't be sent), and the server writes DASH-LINK.txt with the artifact-stage link
 * Dash opens in its stage WebView (`http://100.x:port/#t=<token>`).
 *
 * The same server also serves the built canvas (canvas/dist): `/?mode=dock` and `/?mode=canvas`
 * are stage links too (DASH-DOCK.txt, DASH-CANVAS.txt). The canvas shell and its /assets are
 * public like the review shell; the room it opens is a data route (GET/POST /api/room, token).
 * The canvas needs a secure context (its room keys use WebCrypto, which browsers and Android
 * WebView withhold from plain-http non-loopback pages), so on the tailnet those two links are
 * written only with TLS: `--tls-cert/--tls-key` (e.g. from `tailscale cert`), and `--public-host`
 * for the certificate's name. TLS also gives the review page its microphone back.
 *
 * Public (GCP) mode: `--public-bind --host 0.0.0.0 [--public-origin https://ripple.example.com]` binds every
 * interface behind a TLS reverse proxy (infra/gcp). It fails closed: the flag is required and RIPPLE_TOKEN must be
 * set to 32+ lowercase hex chars (no generated token). `GET /healthz` is the only unauthenticated data route; the
 * mirror routes (`/api/sync/manifest`, `/api/host/claim|beat`, `/api/snapshot`) serve server/sync.ts. See
 * docs/GCP-HOSTING.md.
 *
 * Session dir (private, outside git): manifest.json, media/, data/ripple.sqlite,
 * data/events.jsonl (export the agent loop reads), agent-queue.jsonl (notes),
 * cards/*.html (ephemeral-ui exports the agent sends; shown sandboxed, see src/review/cards.ts).
 */
import { spawn } from 'node:child_process';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, normalize, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { physicsFromBoard } from '../src/review/physics';
import { BoardDemandHub } from '../src/review/boardDemand';
import { CARD_CSP, docTitle, isDocName, LIMITS, withSizeReporter, type CardDoc } from '../src/review/cards';
import { bridgeStatus } from './hermes-bridge';
import {
  atomicWrite, beatLease, BOARD_ID, boardEntries, cardEntries, checkBoard, claimLease, leaseLive, MAX_SNAPSHOT,
  openEventStore, PEER_ID, precondition, readLease, sha256, snapshotMeta, writeSnapshot,
} from './session-store';
import { collectHqSnapshot, executeHqAction, readTranscript, type HqConfig } from './hq';
import { confirmation, enrich, parseCommand, parseState, VoiceHub } from './voice';
import { BOT_OPS, requestToken, ROOM_PATH, RoomHub } from './room';
import { RoomAgent } from './room-agent';

const args = process.argv.slice(2);
const arg = (k: string, d?: string) => {
  const i = args.indexOf(k);
  return i >= 0 ? args[i + 1] : d;
};
const SESSION = resolve(arg('--session', process.env.RIPPLE_SESSION ?? '')!);
if (!SESSION || !existsSync(join(SESSION, 'manifest.json'))) {
  console.error(`no manifest.json in session dir ${SESSION}`);
  process.exit(2);
}
const ROOT = resolve(import.meta.dir, '..');
const DATA = join(SESSION, 'data');
mkdirSync(join(DATA, 'tmp'), { recursive: true }); // uploaded audio only, deleted after each request
mkdirSync(join(DATA, 'worker-tmp'), { recursive: true }); // library scratch of the STT worker
const NO_WHISPER = args.includes('--no-whisper');
const HOST = arg('--host', process.env.RIPPLE_HOST ?? '127.0.0.1')!;
const LOOPBACK = HOST === '127.0.0.1' || HOST === 'localhost';
const TAILNET = /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d{1,3}\.\d{1,3}$/.test(HOST);
/** Public (cloud) mode: an explicit opt-in to bind every interface behind a TLS proxy. Fails closed. */
const PUBLIC_BIND = args.includes('--public-bind') || process.env.RIPPLE_PUBLIC_BIND === '1';
const WILDCARD = HOST === '0.0.0.0' || HOST === '::';
/** `hq` is the private operator board: in public mode it is not listed, served, mirrored or given a Room. */
const privateBoard = (id: string) => PUBLIC_BIND && WILDCARD && id === 'hq';
if (WILDCARD) {
  if (!PUBLIC_BIND) {
    console.error(`refusing to bind ${HOST}: all interfaces needs --public-bind (or RIPPLE_PUBLIC_BIND=1)`);
    process.exit(2);
  }
  if (!/^[a-f0-9]{32,64}$/.test(process.env.RIPPLE_TOKEN ?? '')) {
    console.error('--public-bind needs RIPPLE_TOKEN set to 32-64 lowercase hex chars (e.g. `openssl rand -hex 32`)');
    process.exit(2);
  }
} else if (!LOOPBACK && !TAILNET) {
  console.error(`refusing to bind ${HOST}: loopback or a tailnet 100.64/10 address only (or --public-bind with 0.0.0.0 / ::)`);
  process.exit(2);
}
/** The https origin a proxy serves this server at (links + the CSRF origin check). */
const PUBLIC_ORIGIN = (arg('--public-origin', process.env.RIPPLE_PUBLIC_ORIGIN) ?? '').replace(/\/$/, '') || null;
if (PUBLIC_ORIGIN && !/^https:\/\/[A-Za-z0-9.-]+(:\d{1,5})?$/.test(PUBLIC_ORIGIN)) {
  console.error(`--public-origin must be https://host[:port]: ${PUBLIC_ORIGIN}`);
  process.exit(2);
}
// Review token: tailnet and public mode. Fresh per server start unless RIPPLE_TOKEN is set; 0600 on disk.
const TOKEN = LOOPBACK ? '' : (process.env.RIPPLE_TOKEN ?? randomBytes(16).toString('hex'));
if (TOKEN && !/^[a-f0-9]{16,64}$/.test(TOKEN)) {
  console.error('RIPPLE_TOKEN must be 16-64 lowercase hex chars (Dash stage links require it)');
  process.exit(2);
}
if (TOKEN) writeFileSync(join(SESSION, '.token'), TOKEN + '\n', { mode: 0o600 });
// TLS (optional): a secure context for the canvas (WebCrypto) and the review page's microphone.
const TLS_CERT = arg('--tls-cert', process.env.RIPPLE_TLS_CERT);
const TLS_KEY = arg('--tls-key', process.env.RIPPLE_TLS_KEY);
if (!!TLS_CERT !== !!TLS_KEY || (TLS_CERT && (!existsSync(TLS_CERT) || !existsSync(TLS_KEY!)))) {
  console.error('--tls-cert and --tls-key go together and must exist');
  process.exit(2);
}
const SCHEME = TLS_CERT ? 'https' : 'http';
/** Hostname in the links (the certificate's name, e.g. box.tailnet.ts.net); the bind address stays HOST. */
const PUBLIC_HOST = arg('--public-host', process.env.RIPPLE_PUBLIC_HOST ?? (WILDCARD ? (PUBLIC_ORIGIN ? new URL(PUBLIC_ORIGIN).hostname : '127.0.0.1') : HOST))!;
// Wildcard binds sit behind a TLS proxy: the link host is the proxy's name, not the bind address.
if (!/^[\w.-]+$/.test(PUBLIC_HOST) || (!WILDCARD && PUBLIC_HOST !== HOST && SCHEME !== 'https')) {
  // Dash's isStageUrl takes http only for loopback / tailnet IPs; a name needs https
  console.error(`--public-host must be a hostname and needs --tls-cert/--tls-key: ${PUBLIC_HOST}`);
  process.exit(2);
}
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
/** Read-only token for one card doc: the frame's URL never carries the review token. */
const cardToken = (doc: string) => (TOKEN ? createHmac('sha256', TOKEN).update('card:' + doc).digest('hex').slice(0, 32) : '');
function authed(req: Request, url: URL): boolean {
  if (!TOKEN) return true;
  const h = req.headers.get('authorization') ?? '';
  const t = h.startsWith('Bearer ') ? h.slice(7) : (url.searchParams.get('t') ?? '');
  return same(t, TOKEN);
}
const CARDS = join(SESSION, 'cards');
mkdirSync(CARDS, { recursive: true });

// ---------- the canvas (dock + canvas sizes of one Ripple room) ----------
const CANVAS = join(ROOT, 'canvas', 'dist');
/** Nostr relays the canvas signals through (`--relay ws://…`, repeatable, or RIPPLE_RELAY=a,b). Empty: Trystero's public list. */
const RELAYS = [...args.flatMap((a, i) => (args[i - 1] === '--relay' ? [a] : [])), ...(process.env.RIPPLE_RELAY ?? '').split(',')]
  .map((r) => r.trim())
  .filter(Boolean);
for (const r of RELAYS)
  if (!/^wss?:\/\/[^\s/]+(\/\S*)?$/.test(r)) {
    console.error(`--relay must be a ws:// or wss:// URL: ${r}`);
    process.exit(2);
  }
/**
 * Desk assets: `--assets name=/abs/dir` (repeatable) serves a directory read-only at `/tiles/<name>/…` behind the
 * review token (DZI pyramids, posters, video; GET with Range). Boards: `<session>/data/boards/<id>.json`.
 */
const ASSETS = new Map<string, string>();
args.forEach((a, i) => {
  if (args[i - 1] !== '--assets') return;
  const m = /^([a-z0-9-]{1,32})=(\/.+)$/.exec(a);
  if (!m || !existsSync(m[2]!)) {
    console.error(`--assets name=/abs/dir (existing dir): ${a}`);
    process.exit(2);
  }
  ASSETS.set(m[1]!, resolve(m[2]!));
});
const BOARDS = join(DATA, 'boards');
mkdirSync(BOARDS, { recursive: true });

/** Static file with Range support (video seeks) and a long cache: tiles never change under a name. */
async function serveAsset(req: Request, base: string, rel: string): Promise<Response> {
  const p = normalize(join(base, rel === '' ? 'index.html' : rel)); // `/pretotypes/` is the staged game's index
  if (!p.startsWith(base + '/') || /\/\./.test(p.slice(base.length)) || !existsSync(p) || !statSync(p).isFile()) return new Response('not found', { status: 404 });
  const f = Bun.file(p);
  const headers: Record<string, string> = { 'content-type': ct(p), 'cache-control': 'private, max-age=86400', 'accept-ranges': 'bytes', 'x-content-type-options': 'nosniff' };
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') ?? '');
  if (!range || (!range[1] && !range[2])) return new Response(f, { headers });
  const size = f.size;
  const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
  const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
  if (start > end || start >= size) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
  return new Response(f.slice(start, end + 1), { status: 206, headers: { ...headers, 'content-range': `bytes ${start}-${end}/${size}`, 'content-length': String(end - start + 1) } });
}

/** The session's room: an invite secret (32 bytes, base64url), first registered wins; 0600, survives restarts. */
const ROOM_FILE = join(SESSION, '.room');
const isSecret = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]{43}$/.test(v);
let roomSecret: string | null = (() => {
  try {
    const v = readFileSync(ROOM_FILE, 'utf8').trim();
    return isSecret(v) ? v : null;
  } catch {
    return null;
  }
})();
/** The canvas page, marked so it knows it runs on this server (token, /api/room, /api/events). */
function serveCanvasShell(): Response {
  const p = join(CANVAS, 'index.html');
  if (!existsSync(p)) return new Response('canvas not built: run `npm ci` in sync/ and canvas/, then bin/ripple-review again', { status: 503 });
  const html = readFileSync(p, 'utf8').replace('<head>', '<head>\n    <meta name="ripple-review" content="1" />');
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } });
}

// ---------- hosted ephemeral-ui cards ----------
const docCache = new Map<string, { mtime: number; size: number; info: CardDoc }>();
function listCards(): CardDoc[] {
  const out: CardDoc[] = [];
  for (const f of readdirSync(CARDS)) {
    if (!isDocName(f)) continue;
    const st = statSync(join(CARDS, f));
    if (!st.isFile() || st.size > LIMITS.html) continue;
    const hit = docCache.get(f);
    if (hit && hit.mtime === st.mtimeMs && hit.size === st.size) {
      out.push(hit.info);
      continue;
    }
    const buf = readFileSync(join(CARDS, f));
    const info: CardDoc = { doc: f, title: docTitle(buf.subarray(0, 4096).toString('utf8'), f.replace(/\.html$/, '')), bytes: st.size, mtime: Math.round(st.mtimeMs), sha256: createHash('sha256').update(buf).digest('hex') };
    docCache.set(f, { mtime: st.mtimeMs, size: st.size, info });
    out.push(info);
  }
  return out.sort((a, b) => a.mtime - b.mtime || (a.doc < b.doc ? -1 : 1));
}
function serveCard(doc: string): Response {
  if (!isDocName(doc) || !existsSync(join(CARDS, doc))) return new Response('not found', { status: 404 });
  const html = withSizeReporter(readFileSync(join(CARDS, doc), 'utf8'));
  return new Response(html, {
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': CARD_CSP, 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' },
  });
}

// ---------- store (server/session-store.ts: one layout for this server and server/sync.ts) ----------
const events = openEventStore(DATA);

// ---------- transcription worker ----------
type Pending = { resolve: (v: unknown) => void };
const pending = new Map<string, Pending>();
let worker: ReturnType<typeof spawn> | null = null;
let workerReady = false;
let workerInfo: unknown = null;
function startWorker() {
  if (NO_WHISPER) return;
  // Dedicated STT venv (faster-whisper) by default; RIPPLE_PYTHON overrides. Clean env, offline model cache.
  const py = process.env.RIPPLE_PYTHON || join(process.env.HOME ?? '', '.local/share/ripple/stt-venv/bin/python');
  const env = { HOME: process.env.HOME ?? '', PATH: '/usr/bin:/bin', TMPDIR: join(DATA, 'worker-tmp'), HF_HUB_OFFLINE: '1' };
  worker = spawn(py, [join(ROOT, 'server/transcribe_worker.py')], { env, stdio: ['pipe', 'pipe', 'inherit'] });
  worker.on('error', (e) => console.error('whisper worker failed to start', py, e.message));
  const rl = createInterface({ input: worker.stdout! });
  rl.on('line', (line) => {
    let m: Record<string, unknown>;
    try {
      m = JSON.parse(line);
    } catch {
      return;
    }
    if (m.ready) {
      workerReady = true;
      workerInfo = m;
      console.log('whisper ready', m.model);
      return;
    }
    const p = pending.get(String(m.id));
    if (p) {
      pending.delete(String(m.id));
      p.resolve(m);
    }
  });
  worker.on('exit', (c) => {
    workerReady = false;
    console.error('whisper worker exited', c);
  });
}
startWorker();
let partialInFlight = false;

function transcribe(path: string): Promise<Record<string, unknown>> {
  return new Promise((res) => {
    if (!worker || !workerReady) return res({ error: 'transcriber not ready' });
    const id = crypto.randomUUID();
    const timer = setTimeout(() => {
      pending.delete(id);
      res({ error: 'timeout' });
    }, 120_000);
    pending.set(id, { resolve: (v) => (clearTimeout(timer), res(v as Record<string, unknown>)) });
    worker.stdin!.write(JSON.stringify({ id, path }) + '\n');
  });
}

// ---------- http ----------
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const CT: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.bin': 'application/octet-stream', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.dzi': 'application/xml', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.pdf': 'application/pdf', '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg', '.md': 'text/plain; charset=utf-8', '.txt': 'text/plain; charset=utf-8' };
const ct = (p: string) => CT[p.slice(p.lastIndexOf('.'))] ?? 'application/octet-stream';

function serveFile(base: string, rel: string): Response {
  const p = normalize(join(base, rel));
  if (!p.startsWith(base + '/') || !existsSync(p) || /\/\./.test(p.slice(base.length))) return new Response('not found', { status: 404 });
  return new Response(Bun.file(p), { headers: { 'content-type': ct(p), 'cache-control': 'no-store' } });
}

let PORT = Number(arg('--port', process.env.RIPPLE_PORT ?? '43251'));

function guard(req: Request): Response | null {
  // CSRF / cross-origin guard: loopback pages of this server only.
  if (req.method === 'GET') return null;
  if (req.headers.get('x-ripple') !== '1') return json({ error: 'missing x-ripple header' }, 403);
  const origin = req.headers.get('origin');
  if (!origin || origin === PUBLIC_ORIGIN) return null;
  // Public mode: only the proxy's origin. Loopback pages are not this server's pages there.
  if (WILDCARD) return origin === `${SCHEME}://${PUBLIC_HOST}:${PORT}` ? null : json({ error: 'origin' }, 403);
  if (!/^https?:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin) && origin !== `${SCHEME}://${HOST}:${PORT}` && origin !== `${SCHEME}://${PUBLIC_HOST}:${PORT}`) return json({ error: 'origin' }, 403);
  return null;
}

import { jarvis } from './jarvis';

async function handle(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const g = guard(req);
  if (g) return g;
  const path = url.pathname;
  if (path.startsWith('/api/desk/jarvis/')) {
    if (HOST !== '127.0.0.1' || PUBLIC_ORIGIN) return new Response(null, {status:404});
    return jarvis(req, path.slice('/api/desk/jarvis/'.length), `${SCHEME}://${HOST}:${PORT}`);
  }
  // Liveness for the proxy / Docker HEALTHCHECK / load balancer: no session data, no token.
  if (path === '/healthz' && (req.method === 'GET' || req.method === 'HEAD')) return json({ ok: true });
  const size = url.searchParams.get('mode');
  if (path === '/' && (size === 'dock' || size === 'canvas' || size === 'desk')) return serveCanvasShell();
  // A board link (`/?board=<id>`) opens the canvas board app; `mode=review` keeps the review page.
  if ((path === '/' || path === '/index.html') && url.searchParams.has('board') && size !== 'review') return serveCanvasShell();
  if (path === '/' || path === '/index.html') return serveFile(join(ROOT, 'web'), 'index.html');
  if (path.startsWith('/assets/')) return serveFile(join(CANVAS, 'assets'), path.slice(8));
  if (path === '/atlas-lens.html') return serveFile(CANVAS, 'atlas-lens.html'); // the Physics atlas lens frame (radial-atlas owns its own html/body)
  if (path === '/share.json') return json(null); // atlas-engine probes this for a share config; none here, and a 404 would be a console error
  if (path.startsWith('/dist/')) return serveFile(join(ROOT, 'web', 'dist'), path.slice(6));
  if (path === '/favicon.ico') return new Response(null, { status: 204 });
  if (path === '/style.css') return serveFile(join(ROOT, 'web'), 'style.css');
  // Card frames authenticate with their own per-doc token (or the review token from a host tool).
  if (path.startsWith('/cards/') && req.method === 'GET') {
    const doc = decodeURIComponent(path.slice(7));
    if (TOKEN && !authed(req, url) && !same(url.searchParams.get('t') ?? '', cardToken(doc))) return json({ error: 'token' }, 401);
    return serveCard(doc);
  }
  // Desk assets. A page iframed from here (web/pdf windows) fetches its own sub-resources without a header or `?t=`,
  // so a valid token on a /tiles request also sets a cookie that only /tiles requests accept (read-only, same-site).
  // `/pretotypes/` is the same family: the live pretotypes are staged at `--assets pretotypes=<dir>` and iframed same-origin.
  const pre = path.startsWith('/pretotypes/') ? '/pretotypes/' : '/tiles/';
  if ((path.startsWith('/tiles/') || pre === '/pretotypes/') && (req.method === 'GET' || req.method === 'HEAD')) {
    const tilesCookie = TOKEN ? createHmac('sha256', TOKEN).update('tiles').digest('hex') : '';
    const has = TOKEN ? /(?:^|; )ripple_tiles=([a-f0-9]+)/.exec(req.headers.get('cookie') ?? '')?.[1] : '';
    const viaCookie = !!TOKEN && !!has && same(has, tilesCookie);
    if (!viaCookie && !authed(req, url)) return json({ error: 'token' }, 401);
    const [name, ...rest] = (pre === '/pretotypes/' ? `pretotypes/${decodeURIComponent(path.slice(12))}` : decodeURIComponent(path.slice(7))).split('/');
    const base = ASSETS.get(name ?? '');
    const res = base ? await serveAsset(req, base, rest.join('/')) : new Response('not found', { status: 404 });
    if (TOKEN && !viaCookie && res.ok) res.headers.append('set-cookie', `ripple_tiles=${tilesCookie}; Path=${pre}; HttpOnly; SameSite=Strict${SCHEME === 'https' || PUBLIC_ORIGIN ? '; Secure' : ''}`);
    return res;
  }
  // Multiplayer Room: humans hold the room token (the review token: Bearer, `?t=` or `?token=`), bots a scoped
  // `rpb_` token minted per board that opens that board's /ingest, /state and read-only /events and nothing else
  // (not /ask, /sync, /presence, /api/boards, hq or admin).
  const roomM = ROOM_PATH.exec(path);
  if (roomM) {
    const board = decodeURIComponent(roomM[1]!), op = roomM[2]!;
    if (!BOARD_ID.test(board)) return json({ error: 'bad board id' }, 400);
    // hq is the private operator board: it does not exist in public mode, whatever token is presented.
    if (privateBoard(board)) return json({ error: 'desk-local: not served in public mode' }, 404);
    const tok = requestToken(req, url);
    const bot = tok.startsWith('rpb_') ? rooms.botFor(board, tok) : null;
    if (bot) {
      if (!BOT_OPS.includes(op)) return json({ error: 'token' }, 401);
      if (op === 'events') server?.timeout(req, 0);
      return rooms.handle(req, board, op, { kind: 'bot', bot });
    }
    // /ask is for humans: a bot-shaped token is refused even on a tokenless loopback desk.
    if (op === 'ask' && tok.startsWith('rpb_')) return json({ error: 'token' }, 401);
    if (TOKEN && !same(tok, TOKEN)) return json({ error: 'token' }, 401);
    if (op === 'events') {
      server?.timeout(req, 0);
      boardDemand.onBoardRead(board);
    }
    return rooms.handle(req, board, op, { kind: 'room' });
  }
  // Everything below reads or writes the session: tailnet mode needs the review token.
  if (!authed(req, url)) return json({ error: 'token' }, 401);
  // Public mode hosts the Room and its mirror, not the Spatial Desk's machine-local actions (gh, hermes CLI).
  if (PUBLIC_BIND && WILDCARD && (path.startsWith('/api/hq/') || path === '/api/desk/pr')) return json({ error: 'desk-local: not served in public mode' }, 404);
  if (path === '/manifest.json') return serveFile(SESSION, 'manifest.json');
  if (path.startsWith('/media/')) return serveFile(join(SESSION, 'media'), decodeURIComponent(path.slice(7)));
  if (path === '/api/boards' && req.method === 'GET') {
    const list = readdirSync(BOARDS).filter((f) => f.endsWith('.json') && BOARD_ID.test(f.slice(0, -5)) && !privateBoard(f.slice(0, -5))).map((f) => {
      try { return { id: f.slice(0, -5), name: String(JSON.parse(readFileSync(join(BOARDS, f), 'utf8')).name ?? f) }; } catch { return { id: f.slice(0, -5), name: f }; }
    });
    return json(list);
  }
  const demandM = /^\/api\/boards\/([^/]+)\/(demand(?:\/stream)?|refresh)$/.exec(path);
  if (demandM) {
    const id = decodeURIComponent(demandM[1]!);
    const op = demandM[2]!;
    if (!BOARD_ID.test(id)) return json({ error: 'board id' }, 400);
    if (privateBoard(id)) return json({ error: 'desk-local: not served in public mode' }, 404);
    if (op === 'demand/stream' && req.method === 'GET') {
      server?.timeout(req, 0);
      return boardDemand.stream(id, req);
    }
    if (op === 'demand' && req.method === 'GET') return json(boardDemand.status(id));
    if (op === 'refresh' && req.method === 'POST') {
      const emitted = boardDemand.onRefreshRequest(id);
      return json({ ok: true, emitted, ...boardDemand.status(id) });
    }
    return new Response('method not allowed', { status: 405 });
  }
  const boardM = /^\/api\/boards\/([^/]+)$/.exec(path);
  if (boardM) {
    const id = decodeURIComponent(boardM[1]!);
    if (!BOARD_ID.test(id)) return json({ error: 'board id' }, 400);
    if (privateBoard(id)) return json({ error: 'desk-local: not served in public mode' }, 404);
    const file = join(BOARDS, `${id}.json`);
    const current = () => (existsSync(file) ? sha256(readFileSync(file)) : null);
    if (req.method === 'GET') {
      const isSync = req.headers.get('x-ripple-sync') === '1' || (req.headers.get('user-agent') ?? '').startsWith('Bun/');
      if (!isSync) boardDemand.onBoardRead(id);
      if (!existsSync(file)) return json({ error: 'no such board' }, 404);
      const buf = readFileSync(file);
      return new Response(buf, { headers: { 'content-type': 'application/json', 'cache-control': 'no-store', etag: `"${sha256(buf)}"` } });
    }
    if (req.method === 'PUT') {
      const text = await req.text();
      const bad = checkBoard(id, text);
      if (bad) return json({ error: bad }, bad === 'board too large' ? 413 : 400);
      // Optional compare-and-swap (the mirror sync): If-Match <sha256> | *, If-None-Match *.
      const serverSha256 = current();
      if (precondition(req, serverSha256)) return json({ conflict: true, serverSha256 }, 409);
      atomicWrite(file, text);
      boardDemand.onBoardPut(id);
      // Peers in this board's Multiplayer Room reload the Decision Deck from the new snapshot.
      rooms.broadcast(id, 'snapshot_updated', { sha256: sha256(text) });
      return json({ saved: id, bytes: Buffer.byteLength(text), sha256: sha256(text) });
    }
    if (req.method === 'DELETE') {
      const serverSha256 = current();
      if (precondition(req, serverSha256)) return json({ conflict: true, serverSha256 }, 409);
      rmSync(file, { force: true });
      return json({ removed: id });
    }
  }
  // Physics Control Center: the snapshot is a plain board, so this read route is public-mode safe (not /api/hq).
  if (path === '/api/desk/physics-snapshot' && req.method === 'GET') {
    boardDemand.onBoardRead('physics');
    const file = join(BOARDS, 'physics.json');
    const snap = existsSync(file) ? physicsFromBoard(readFileSync(file, 'utf8')) : null;
    return snap ? json(snap) : json({ error: 'no physics snapshot; PUT /api/boards/physics' }, 404);
  }
  if (path === '/api/status')
    return json({ whisper: { ready: workerReady, info: workerInfo, disabled: NO_WHISPER }, bridge: bridgeStatus(), session: SESSION, port: PORT, host: HOST, token: !!TOKEN });
  if (path === '/api/events' && req.method === 'GET') {
    return json(events.all());
  }
  if (path === '/api/events' && req.method === 'POST') {
    const body = (await req.json().catch(() => null)) as unknown;
    const list = Array.isArray(body) ? body : [body];
    if (list.length > 500) return json({ error: 'batch too large' }, 413);
    let inserted = 0;
    const errors: string[] = [];
    for (const raw of list) {
      const r = events.insert(raw);
      if (!r.ok) errors.push(r.error);
      else if (r.fresh) inserted++;
    }
    return json({ inserted, duplicates: list.length - inserted - errors.length, errors });
  }
  if (path === '/api/transcribe' && req.method === 'POST') {
    const partial = url.searchParams.get('partial') === '1';
    if (partial && partialInFlight) return json({ skipped: 'busy' });
    const buf = new Uint8Array(await req.arrayBuffer());
    if (buf.length === 0 || buf.length > 25 * 1024 * 1024) return json({ error: 'audio size' }, 413);
    const ext = (req.headers.get('content-type') ?? '').includes('wav') ? 'wav' : 'webm';
    const f = join(DATA, 'tmp', `${crypto.randomUUID()}.${ext}`);
    writeFileSync(f, buf);
    if (partial) partialInFlight = true;
    try {
      const out = await transcribe(f);
      return json({ ...out, partial });
    } finally {
      if (partial) partialInFlight = false;
      rmSync(f, { force: true }); // audio is never retained
    }
  }
  if (path === '/api/notes' && req.method === 'POST') {
    const note = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!note || typeof note.line !== 'string') return json({ error: 'note.line required' }, 400);
    const rec = { ...note, queued_at: new Date().toISOString(), bridge: bridgeStatus().mode };
    appendFileSync(join(SESSION, 'agent-queue.jsonl'), JSON.stringify(rec) + '\n');
    return json({ queued: true, bridge: bridgeStatus() });
  }
  if (path === '/api/room' && req.method === 'GET') return json({ secret: roomSecret, relay: RELAYS });
  if (path === '/api/room' && req.method === 'POST') {
    // The first page to open the canvas creates the room (that tab hosts) and registers it here;
    // every later page (desktop canvas, Dash dock) joins it. First wins: a loser gets the winner back.
    const b = (await req.json().catch(() => null)) as { secret?: unknown } | null;
    if (!b || !isSecret(b.secret)) return json({ error: 'secret (32 bytes, base64url) required' }, 400);
    if (!roomSecret) {
      roomSecret = b.secret;
      writeFileSync(ROOM_FILE, roomSecret + '\n', { mode: 0o600 });
    }
    return json({ secret: roomSecret, relay: RELAYS, registered: roomSecret === b.secret });
  }
  if (path === '/api/cards' && req.method === 'GET') {
    // `?doc=<name>`: the stored HTML byte for byte (the mirror sync), as inert text. Otherwise the list.
    const doc = url.searchParams.get('doc');
    if (doc !== null) {
      if (!isDocName(doc) || !existsSync(join(CARDS, doc))) return json({ error: 'no such card' }, 404);
      const buf = readFileSync(join(CARDS, doc));
      return new Response(buf, {
        headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'content-security-policy': 'sandbox', etag: `"${sha256(buf)}"` },
      });
    }
    return json(listCards().map((c) => (TOKEN ? { ...c, t: cardToken(c.doc) } : c)));
  }
  if (path === '/api/cards' && req.method === 'POST') {
    // Agent push over loopback (same guard as every write). Writing a file into cards/ works too.
    const b = (await req.json().catch(() => null)) as { doc?: unknown; html?: unknown } | null;
    if (!b || !isDocName(b.doc) || typeof b.html !== 'string') return json({ error: 'doc (name.html) and html required' }, 400);
    if (Buffer.byteLength(b.html) > LIMITS.html) return json({ error: 'html too large' }, 413);
    const target = join(CARDS, b.doc);
    const serverSha256 = existsSync(target) ? sha256(readFileSync(target)) : null;
    if (precondition(req, serverSha256)) return json({ conflict: true, serverSha256 }, 409);
    atomicWrite(target, b.html);
    return json({ stored: listCards().find((c) => c.doc === b.doc) });
  }
  if (path === '/api/cards' && req.method === 'DELETE') {
    const doc = url.searchParams.get('doc');
    if (!isDocName(doc)) return json({ error: 'doc' }, 400);
    const target = join(CARDS, doc);
    const serverSha256 = existsSync(target) ? sha256(readFileSync(target)) : null;
    if (precondition(req, serverSha256)) return json({ conflict: true, serverSha256 }, 409);
    rmSync(target, { force: true });
    return json({ removed: doc });
  }
  // ---------- mirror sync (server/sync.ts) + host lease, see docs/GCP-HOSTING.md ----------
  if (path === '/api/sync/manifest' && req.method === 'GET') {
    const l = readLease(DATA);
    return json({
      v: 1,
      boards: boardEntries(BOARDS).filter((e) => !privateBoard(e.id)),
      cards: cardEntries(CARDS),
      snapshot: snapshotMeta(DATA),
      eventCount: events.count(),
      host: { ...l, live: leaseLive(l) },
    });
  }
  if ((path === '/api/host/claim' || path === '/api/host/beat') && req.method === 'POST') {
    const b = (await req.json().catch(() => null)) as { peerId?: unknown; epoch?: unknown } | null;
    if (!b || typeof b.peerId !== 'string' || !PEER_ID.test(b.peerId)) return json({ error: 'peerId ([\\w.:-]{1,128}) required' }, 400);
    if (path === '/api/host/claim') {
      const { granted, ...l } = claimLease(DATA, b.peerId);
      return json({ ...l, granted });
    }
    if (!Number.isInteger(b.epoch)) return json({ error: 'epoch (integer) required' }, 400);
    const { ok, ...l } = beatLease(DATA, b.peerId, b.epoch as number);
    return ok ? json(l) : json({ error: 'fenced', ...l }, 409);
  }
  if (path === '/api/snapshot' && (req.method === 'GET' || req.method === 'HEAD')) {
    const m = snapshotMeta(DATA);
    if (!m) return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
    const headers = { 'content-type': 'application/octet-stream', 'cache-control': 'no-store', etag: `"${m.sha256}"`, 'x-ripple-epoch': String(m.epoch), 'x-ripple-sha256': m.sha256 };
    if ((req.headers.get('if-none-match') ?? '').replace(/^W\//, '').replace(/"/g, '') === m.sha256) return new Response(null, { status: 304, headers });
    return new Response(req.method === 'HEAD' ? null : Bun.file(join(DATA, 'snapshot.bin')), { headers });
  }
  if (path === '/api/snapshot' && req.method === 'PUT') {
    const len = Number(req.headers.get('content-length') ?? 0);
    if (len > MAX_SNAPSHOT) return json({ error: 'snapshot too large' }, 413);
    const peerId = url.searchParams.get('peerId') ?? '';
    const epoch = Number(url.searchParams.get('epoch'));
    const force = url.searchParams.get('force') === '1';
    const l = readLease(DATA);
    // Fencing: the live lease holder at the current epoch writes; `force=1` (the mirror) only while no lease is live.
    const holder = leaseLive(l) && l.hostPeerId === peerId && l.epoch === epoch;
    if (!holder && !(force && !leaseLive(l))) return json({ error: force ? 'lease held' : 'fenced', ...l }, 409);
    const buf = new Uint8Array(await req.arrayBuffer());
    if (buf.length > MAX_SNAPSHOT) return json({ error: 'snapshot too large' }, 413);
    if (buf.length === 0) return json({ error: 'empty snapshot' }, 400);
    const m = writeSnapshot(DATA, buf, l.epoch, holder ? peerId : null);
    return json({ saved: true, ...m });
  }
  // ---------- voice bus (z0live -> desk), see server/voice.ts ----------
  if (path === '/api/desk/voice-events' && req.method === 'GET') {
    server?.timeout(req, 0); // SSE: no idle cutoff (Bun's default is 10 s)
    return voice.stream(req);
  }
  if (path === '/api/desk/voice-state' && req.method === 'GET') return json({ state: voice.state, clients: voice.size, last: voice.last });
  if (path === '/api/desk/voice-state' && req.method === 'POST') {
    const s = parseState(await req.json().catch(() => null));
    if (!s.ok) return json({ error: s.error }, 400);
    voice.publishState(s.value);
    return json({ ok: true, clients: voice.size });
  }
  if (path === '/api/desk/voice-command' && req.method === 'POST') {
    const c = parseCommand(await req.json().catch(() => null));
    if (!c.ok) return json({ error: c.error }, 400);
    const cfg: HqConfig = { sessionDir: SESSION, boardsDir: BOARDS };
    const cmd = enrich(c.value, () => { try { return collectHqSnapshot(cfg).decidedAction; } catch { return null; } });
    const wait = Math.max(0, Math.min(5000, Number(url.searchParams.get('wait') ?? 2500) || 0));
    const { delivered, ack } = await voice.command(cmd, wait);
    const say = ack?.said ?? (ack && !ack.ok ? 'Ripple could not do that.' : confirmation(cmd, delivered));
    return json({ ok: ack ? ack.ok : delivered > 0, id: cmd.id, delivered, applied: !!ack?.ok, ack, command: cmd, say });
  }
  if (path === '/api/desk/pr' && req.method === 'GET') {
    const repo = url.searchParams.get('repo') ?? '', n = Number(url.searchParams.get('n')), view = url.searchParams.get('view') === 'diff' ? 'diff' : 'summary';
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo) || !Number.isInteger(n) || n < 1) return json({ error: 'repo and n required' }, 400);
    const r = await prView(repo, n, view);
    return new Response(r.text, { status: r.status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
  }
  if (path === '/api/desk/voice-ack' && req.method === 'POST') {
    const matched = voice.ack(await req.json().catch(() => null));
    return json({ ok: true, matched });
  }
  if (path === '/api/hq/snapshot' && req.method === 'GET') {
    const cfg: HqConfig = { sessionDir: SESSION, boardsDir: BOARDS };
    return json(collectHqSnapshot(cfg));
  }
  if (path === '/api/hq/transcript' && req.method === 'GET') {
    const cfg: HqConfig = { sessionDir: SESSION, boardsDir: BOARDS };
    const harness = url.searchParams.get('harness') ?? '';
    const id = url.searchParams.get('id') ?? '';
    const profile = url.searchParams.get('profile') ?? undefined;
    const r = readTranscript(cfg, { harness, id, profile });
    return r.ok ? json(r) : json({ error: r.error }, 400);
  }
  if (path === '/api/hq/action' && req.method === 'POST') {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return json({ error: 'JSON body required' }, 400);
    const cfg: HqConfig = { sessionDir: SESSION, boardsDir: BOARDS };
    const r = executeHqAction(cfg, body);
    return r.ok ? json(r) : json({ error: r.error }, r.status ?? 400);
  }
  if (path === '/api/export.jsonl') {
    const p = join(DATA, 'events.jsonl');
    return new Response(existsSync(p) ? readFileSync(p) : '', { headers: { 'content-type': 'application/x-ndjson' } });
  }
  return new Response('not found', { status: 404 });
}

const voice = new VoiceHub();
const rooms = new RoomHub(join(DATA, 'rooms'));
rooms.agent = new RoomAgent(rooms, { boardsDir: BOARDS });
const boardDemand = new BoardDemandHub({ viewerCount: (id) => rooms.viewerCount(id) });
/** A PR, readable on the desk (GitHub refuses to be iframed): `gh pr view` as markdown, or `gh pr diff`. Cached 60 s. */
const prMemo = new Map<string, { at: number; text: string; status: number }>();
async function prView(repo: string, n: number, view: 'diff' | 'summary'): Promise<{ text: string; status: number }> {
  const key = `${repo}#${n}:${view}`, hit = prMemo.get(key);
  if (hit && Date.now() - hit.at < 60_000) return hit;
  const argv = view === 'diff'
    ? ['gh', 'pr', 'diff', String(n), '--repo', repo]
    : ['gh', 'pr', 'view', String(n), '--repo', repo, '--json', 'number,title,state,isDraft,author,headRefName,baseRefName,additions,deletions,changedFiles,statusCheckRollup,url,body'];
  const p = Bun.spawn(argv, { stdout: 'pipe', stderr: 'pipe' });
  const timer = setTimeout(() => p.kill(), 20_000);
  const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
  clearTimeout(timer);
  let r: { text: string; status: number };
  if (code !== 0) r = { text: `could not load ${repo}#${n}: ${err.trim().split('\n')[0] ?? code}`, status: 502 };
  else if (view === 'diff') r = { text: out.slice(0, 400_000), status: 200 };
  else {
    const j = JSON.parse(out) as { number: number; title: string; state: string; isDraft: boolean; author?: { login?: string }; headRefName: string; baseRefName: string; additions: number; deletions: number; changedFiles: number; url: string; body?: string; statusCheckRollup?: { name?: string; context?: string; conclusion?: string; state?: string }[] };
    const checks = (j.statusCheckRollup ?? []).map((c) => `- ${(c.conclusion ?? c.state ?? '?').toLowerCase()} · ${c.name ?? c.context ?? ''}`);
    r = { status: 200, text: [`# ${j.title}`, `**${repo}#${j.number}** · ${j.isDraft ? 'draft' : j.state.toLowerCase()} · ${j.author?.login ?? ''} · \`${j.headRefName}\` → \`${j.baseRefName}\``, `+${j.additions} −${j.deletions} in ${j.changedFiles} files`, '', checks.length ? `## Checks\n${checks.join('\n')}` : '', '', (j.body ?? '').slice(0, 20_000)].join('\n') };
  }
  prMemo.set(key, { at: Date.now(), ...r });
  return r;
}
let server: ReturnType<typeof Bun.serve> | null = null;
for (let i = 0; i < 20 && !server; i++) {
  try {
    server = Bun.serve({ hostname: HOST, port: PORT, fetch: handle, ...(TLS_CERT ? { tls: { cert: Bun.file(TLS_CERT), key: Bun.file(TLS_KEY!) } } : {}) });
  } catch {
    PORT++;
  }
}
if (!server) {
  console.error('no free port');
  process.exit(3);
}
const ORIGIN = PUBLIC_ORIGIN ?? `${SCHEME}://${PUBLIC_HOST}:${PORT}`;
const SECURE = ORIGIN.startsWith('https:');
writeFileSync(join(SESSION, 'URL.txt'), `${ORIGIN}/\n`);
if (TOKEN) {
  // What Dash opens: paste the link in a chat reply (Dash shows "Open in stage") or send the deep link.
  const link = `${ORIGIN}/#t=${TOKEN}`;
  writeFileSync(join(SESSION, 'DASH-LINK.txt'), `${link}\ndash://stage?url=${encodeURIComponent(link)}\n`, { mode: 0o600 });
  // The canvas, docked and full size: same server, same token, path `/` so Dash's STAGE_RE matches.
  // Plain http on the tailnet is not a secure context, so the canvas could not open its room there.
  // The spatial desk: one link per saved board (private: the token is the key).
  if (SECURE) {
    const boards = readdirSync(BOARDS).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));
    writeFileSync(join(SESSION, 'DESK-LINKS.txt'), [...new Set(['hq', 'dirt-to-ai', ...boards])].filter((b) => !privateBoard(b)).map((b) => `${b}  ${ORIGIN}/?mode=desk&board=${b}#t=${TOKEN}`).join('\n') + '\n', { mode: 0o600 });
  }
  for (const [file, m] of [['DASH-DOCK.txt', 'dock'], ['DASH-CANVAS.txt', 'canvas']] as const) {
    const l = `${ORIGIN}/?mode=${m}#t=${TOKEN}`;
    if (SECURE) writeFileSync(join(SESSION, file), `${l}\ndash://stage?url=${encodeURIComponent(l)}\n`, { mode: 0o600 });
    else rmSync(join(SESSION, file), { force: true });
  }
  if (!SECURE) console.error('no DASH-DOCK.txt / DASH-CANVAS.txt: the canvas needs https on the tailnet (--tls-cert/--tls-key, e.g. from `tailscale cert`)');
}
if (!existsSync(join(CANVAS, 'index.html'))) console.error('canvas/dist missing: the dock and canvas links answer 503 until it is built');
console.log(`ripple review on ${ORIGIN}/  session=${SESSION}  bridge=${bridgeStatus().mode}${TOKEN ? `  token in ${join(SESSION, '.token')}, Dash links in DASH-LINK.txt (review)${SECURE ? ', DASH-DOCK.txt, DASH-CANVAS.txt (canvas)' : ''}` : ''}${PUBLIC_BIND && WILDCARD ? `  public-bind ${HOST}` : ''}${RELAYS.length ? `  relay=${RELAYS.join(',')}` : ''}`);
