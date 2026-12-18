/**
 * Multiplayer Room over HTTP: serve.ts in public mode with the room routes, scoped bot tokens, SSE fan-out
 * and the hq / token-leak guarantees. Pure RoomHub rules (ghost cap, done gate, ring) are in tests/ingest.test.ts.
 *
 *   bun test tests/room.test.ts
 */
import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { spawn, type Subprocess } from 'bun';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dir, '..');
const TMP = mkdtempSync(join(tmpdir(), 'ripple-room-test-'));
const TOKEN = randomBytes(32).toString('hex');
const procs: Subprocess[] = [];
const logs: string[] = [];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function drain(s: ReadableStream<Uint8Array> | null | undefined) {
  if (!s) return;
  const dec = new TextDecoder();
  for await (const chunk of s as unknown as AsyncIterable<Uint8Array>) logs.push(dec.decode(chunk));
}

async function startServer(name: string): Promise<{ base: string; dir: string }> {
  const dir = join(TMP, name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'manifest.json'), '{}\n');
  // a private hq board and a public one exist on disk: only the public one may ever be served
  mkdirSync(join(dir, 'data/boards'), { recursive: true });
  for (const b of ['hq', 'physics']) writeFileSync(join(dir, `data/boards/${b}.json`), JSON.stringify({ id: b, nodes: [] }));
  const port = String(20000 + Math.floor(Math.random() * 40000));
  const p = spawn(['bun', join(ROOT, 'server/serve.ts'), '--session', dir, '--port', port, '--no-whisper', '--host', '0.0.0.0', '--public-bind'], {
    env: { ...process.env, RIPPLE_TOKEN: TOKEN, RIPPLE_HOST: '', RIPPLE_PUBLIC_BIND: '', RIPPLE_PUBLIC_ORIGIN: '', BUN_RUNTIME_TRANSPILER_CACHE_PATH: '0' },
    stdout: 'pipe', stderr: 'pipe',
  });
  procs.push(p);
  void drain(p.stdout as ReadableStream<Uint8Array>);
  void drain(p.stderr as ReadableStream<Uint8Array>);
  for (let i = 0; i < 200; i++) {
    if (p.exitCode !== null) throw new Error(`serve.ts exited ${p.exitCode}: ${logs.join('')}`);
    const url = existsSync(join(dir, 'URL.txt')) ? readFileSync(join(dir, 'URL.txt'), 'utf8') : '';
    const got = /:(\d+)\/\s*$/.exec(url)?.[1];
    if (got) {
      const base = `http://127.0.0.1:${got}`;
      if (await fetch(`${base}/healthz`).then((r) => r.ok, () => false)) return { base, dir };
    }
    await sleep(50);
  }
  throw new Error('serve.ts did not come up');
}

/** An SSE subscription that records frames; `next(event)` resolves on the first matching frame after `from`. */
function subscribe(url: string) {
  const ctl = new AbortController();
  const frames: { event: string; data: any }[] = [];
  const ready = (async () => {
    const res = await fetch(url, { signal: ctl.signal });
    if (!res.ok || !res.body) throw new Error(`events ${res.status}`);
    void (async () => {
      const dec = new TextDecoder();
      let buf = '';
      try {
        for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
          buf += dec.decode(chunk, { stream: true });
          let i: number;
          while ((i = buf.indexOf('\n\n')) >= 0) {
            const block = buf.slice(0, i); buf = buf.slice(i + 2);
            const event = /^event: (.*)$/m.exec(block)?.[1];
            const data = /^data: (.*)$/m.exec(block)?.[1];
            if (event && data) frames.push({ event, data: JSON.parse(data) });
          }
        }
      } catch { /* aborted */ }
    })();
    return res;
  })();
  const next = async (event: string, pred: (d: any) => boolean = () => true, ms = 5000) => {
    for (let t = 0; t < ms; t += 20) {
      const f = frames.find((x) => x.event === event && pred(x.data));
      if (f) return f.data;
      await sleep(20);
    }
    throw new Error(`no ${event} frame; saw ${frames.map((f) => f.event).join(',')}`);
  };
  return { ready, frames, next, close: () => ctl.abort() };
}

const auth = { authorization: `Bearer ${TOKEN}` };
const write = { ...auth, 'x-ripple': '1', 'content-type': 'application/json' };
const botHdr = (tok: string) => ({ authorization: `Bearer ${tok}`, 'x-ripple': '1', 'content-type': 'application/json' });

let base = '', dir = '';
beforeAll(async () => { ({ base, dir } = await startServer('room')); });
afterAll(() => { for (const p of procs) p.kill(); rmSync(TMP, { recursive: true, force: true }); });

const post = (path: string, body: unknown, headers: Record<string, string> = write) =>
  fetch(`${base}${path}`, { method: 'POST', headers, body: JSON.stringify(body) });

async function mint(board: string, name: string): Promise<string> {
  const r = await post(`/api/room/${board}/bots`, { name });
  expect(r.status).toBe(200);
  const j = await r.json() as { token: string; scope: string[] };
  expect(j.token).toMatch(/^rpb_[a-f0-9]{48}$/);
  expect(j.scope).toEqual([`/api/room/${board}/ingest`, `/api/room/${board}/state`, `/api/room/${board}/events`]);
  return j.token;
}

describe('room auth', () => {
  test('hq is 404 on every op in public mode, even with the room token', async () => {
    for (const op of ['state', 'events', 'presence', 'sync', 'ingest', 'bots', 'ask']) {
      const r = op === 'state' || op === 'events' || op === 'bots'
        ? await fetch(`${base}/api/room/hq/${op}`, { headers: auth })
        : await post(`/api/room/hq/${op}`, { peerId: 'a' });
      expect(r.status).toBe(404);
      await r.body?.cancel();
    }
    expect((await fetch(`${base}/api/hq/snapshot`, { headers: auth })).status).toBe(404);
    // nor served, listed or mirrored as a board
    expect((await fetch(`${base}/api/boards/hq`, { headers: auth })).status).toBe(404);
    const put = await fetch(`${base}/api/boards/hq`, { method: 'PUT', headers: { ...write, 'content-type': 'application/json' }, body: '{}' });
    expect(put.status).toBe(404);
    const list = await (await fetch(`${base}/api/boards`, { headers: auth })).json();
    expect(JSON.stringify(list)).toContain('physics');
    expect(JSON.stringify(list)).not.toContain('"hq"');
    const man = await fetch(`${base}/api/sync/manifest`, { headers: auth });
    if (man.ok) expect(((await man.json()).boards ?? []).map((b: { id: string }) => b.id)).not.toContain('hq');
    else await man.body?.cancel();
  });

  test('no token: 401; bad board id: 400; Bearer, ?t= and ?token= are all accepted', async () => {
    expect((await fetch(`${base}/api/room/physics/state`)).status).toBe(401);
    expect((await fetch(`${base}/api/room/physics/state?t=${'0'.repeat(64)}`)).status).toBe(401);
    expect((await fetch(`${base}/api/room/bad%20id/state`, { headers: auth })).status).toBe(400);
    expect((await fetch(`${base}/api/room/physics/state`, { headers: auth })).status).toBe(200);
    expect((await fetch(`${base}/api/room/physics/state?t=${TOKEN}`)).status).toBe(200);
    expect((await fetch(`${base}/api/room/physics/state?token=${TOKEN}`)).status).toBe(200);
  });

  test('writes need x-ripple (CSRF guard), even for bots', async () => {
    const r = await fetch(`${base}/api/room/physics/presence`, { method: 'POST', headers: auth, body: '{"peerId":"a"}' });
    expect(r.status).toBe(403);
  });

  test('minting needs the room token; only the sha256 is stored, mode 0600', async () => {
    expect((await post('/api/room/physics/bots', { name: 'meet' }, { 'x-ripple': '1' })).status).toBe(401);
    expect((await post('/api/room/physics/bots', { name: 'Bad Name' })).status).toBe(400);
    const tok = await mint('physics', 'meet');
    const f = join(dir, 'data', 'rooms', 'physics.bots.json');
    expect(statSync(f).mode & 0o777).toBe(0o600);
    const text = readFileSync(f, 'utf8');
    expect(text).not.toContain(tok);
    expect(text).not.toContain(tok.slice(4));
    const list = await (await fetch(`${base}/api/room/physics/bots`, { headers: auth })).json() as { bots: { name: string }[] };
    expect(list.bots.map((b) => b.name)).toContain('meet');
    expect(JSON.stringify(list)).not.toContain('sha256');
  });

  test('a bot token opens ingest + state + read-only events of its board and nothing else', async () => {
    const tok = await mint('physics', 'scope');
    expect((await post('/api/room/physics/ingest', { type: 'transcript', speaker: 'A', text: 'hello' }, botHdr(tok))).status).toBe(200);
    expect((await fetch(`${base}/api/room/physics/state`, { headers: { authorization: `Bearer ${tok}` } })).status).toBe(200);
    expect((await fetch(`${base}/api/room/physics/state?token=${tok}`)).status).toBe(200);
    // read-only SSE stream is allowed for the bot's own board
    const botSse = await fetch(`${base}/api/room/physics/events`, { headers: { authorization: `Bearer ${tok}` } });
    expect(botSse.status).toBe(200);
    await botSse.body?.cancel();
    // not the other room ops (ask, presence, sync, bots)
    expect((await post('/api/room/physics/ask', { peerId: 'x', prompt: 'hi' }, botHdr(tok))).status).toBe(401);
    expect((await post('/api/room/physics/presence', { peerId: 'x' }, botHdr(tok))).status).toBe(401);
    expect((await post('/api/room/physics/sync', { peerId: 'x', action: 'set_layer', layer: 'a' }, botHdr(tok))).status).toBe(401);
    expect((await post('/api/room/physics/bots', { name: 'evil' }, botHdr(tok))).status).toBe(401);
    expect((await fetch(`${base}/api/room/physics/bots`, { headers: { authorization: `Bearer ${tok}` } })).status).toBe(401);
    // not the session, boards, hq or admin
    for (const p of ['/api/boards', '/api/boards/physics', '/api/hq/snapshot', '/manifest.json', '/api/sync/manifest', '/api/voice/events']) {
      expect([401, 404]).toContain((await fetch(`${base}${p}`, { headers: { authorization: `Bearer ${tok}` } })).status);
      expect((await fetch(`${base}${p}`, { headers: { authorization: `Bearer ${tok}` } })).status).not.toBe(200);
    }
    expect((await fetch(`${base}/api/boards/physics`, { method: 'PUT', headers: botHdr(tok), body: '{"v":1,"id":"physics"}' })).status).toBe(401);
    // not another board's room
    expect((await post('/api/room/other/ingest', { type: 'transcript', speaker: 'A', text: 'x' }, botHdr(tok))).status).toBe(401);
  });

  test('rotating or revoking a bot kills its old token', async () => {
    const t1 = await mint('physics', 'rot');
    const t2 = await mint('physics', 'rot');
    expect(t2).not.toBe(t1);
    const msg = { type: 'transcript', speaker: 'A', text: 'x' };
    expect((await post('/api/room/physics/ingest', msg, botHdr(t1))).status).toBe(401);
    expect((await post('/api/room/physics/ingest', msg, botHdr(t2))).status).toBe(200);
    const del = await fetch(`${base}/api/room/physics/bots`, { method: 'DELETE', headers: write, body: JSON.stringify({ name: 'rot' }) });
    expect(del.status).toBe(200);
    expect((await post('/api/room/physics/ingest', msg, botHdr(t2))).status).toBe(401);
  });

  test('a bot cannot claim another bot name or publish a live card', async () => {
    const tok = await mint('physics', 'claim');
    expect((await post('/api/room/physics/ingest', { type: 'ghost', title: 'x', bot: 'someone' }, botHdr(tok))).status).toBe(403);
    expect((await post('/api/room/physics/ingest', { type: 'ghost', title: 'x', state: 'live' }, botHdr(tok))).status).toBe(403);
    expect((await post('/api/room/physics/ingest', { type: 'ghost', title: 'x', done: true }, botHdr(tok))).status).toBe(422);
  });

  test('bodies over the cap are 413', async () => {
    const r = await post('/api/room/physics/ingest', { type: 'artifact', title: 'big', html: 'x'.repeat(700 * 1024) });
    expect(r.status).toBe(413);
  });
});

describe('room fan-out over SSE', () => {
  test('two peers see presence, transcript, ghost, drop, decision and snapshot_updated', async () => {
    const A = subscribe(`${base}/api/room/physics/events?t=${TOKEN}`);
    const B = subscribe(`${base}/api/room/physics/events?token=${TOKEN}`);
    await Promise.all([A.ready, B.ready]);
    const init = await B.next('init');
    expect(init.board).toBeDefined();
    expect(Array.isArray(init.ghosts)).toBe(true);

    expect((await post('/api/room/physics/presence', { peerId: 'pa', name: 'Ada', color: '#ff8800', role: 'human' })).status).toBe(200);
    expect((await post('/api/room/physics/presence', { peerId: 'pb', name: 'Bob', color: '#0088ff' })).status).toBe(200);
    const pres = await A.next('presence', (d) => d.peers.length >= 2);
    expect(pres.peers.map((p: any) => p.name).sort()).toEqual(['Ada', 'Bob']);
    expect((await post('/api/room/physics/presence', { peerId: 'pa', cursor: { x: 0.5, y: 2 } })).status).toBe(200);
    expect((await B.next('cursor')).cursor).toEqual({ x: 0.5, y: 1 });

    const tok = await mint('physics', 'meet-sse');
    expect((await post('/api/room/physics/ingest', { type: 'transcript', speaker: 'Grace', text: 'ship the lease?' }, botHdr(tok))).status).toBe(200);
    const tr = await B.next('transcript', (d) => d.text === 'ship the lease?');
    expect(tr).toMatchObject({ untrusted: true, source: 'bot:meet-sse', bot: 'meet-sse' });

    const g = await post('/api/room/physics/ingest', { type: 'ghost', title: 'Lease check', kind: 'proposal', checks: { passed: 2, total: 2 }, done: true }, botHdr(tok));
    expect(g.status).toBe(200);
    const { id } = await g.json() as { id: string };
    const ghostA = await A.next('ghost', (d) => d.id === id);
    expect(ghostA).toMatchObject({ state: 'ghost', done: true, untrusted: true, author: { kind: 'agent' } });
    await B.next('ghost', (d) => d.id === id);

    expect((await post('/api/room/physics/sync', { peerId: 'pa', action: 'drop_ghost', ghostId: id })).status).toBe(200);
    const drop = await B.next('ghost_drop', (d) => d.ghostId === id);
    expect(drop.card).toMatchObject({ id, state: 'live', revealedBy: 'Ada' });

    expect((await post('/api/room/physics/sync', { peerId: 'pb', action: 'decision_pick', decisionId: 'lease', pick: 'yes' })).status).toBe(200);
    expect(await A.next('decision', (d) => d.decisionId === 'lease')).toMatchObject({ pick: 'yes', by: 'Bob' });

    const put = await fetch(`${base}/api/boards/physics`, { method: 'PUT', headers: write, body: JSON.stringify({ v: 1, id: 'physics' }) });
    expect(put.status).toBe(200);
    expect((await B.next('snapshot_updated')).sha256).toMatch(/^[a-f0-9]{64}$/);

    const st = await (await fetch(`${base}/api/room/physics/state`, { headers: auth })).json() as any;
    expect(st.board.decisions.lease.pick).toBe('yes');
    expect(st.board.droppedCards.some((c: any) => c.id === id)).toBe(true);
    expect(st.ghosts.some((x: any) => x.id === id)).toBe(false);
    expect(statSync(join(dir, 'data', 'rooms', 'physics.json')).mode & 0o777).toBe(0o600);

    expect((await post('/api/room/physics/presence', { peerId: 'pb', leave: true })).status).toBe(200);
    await A.next('presence', (d) => d.peers.length === 1);
    A.close(); B.close();
  });
});

describe('no token in logs', () => {
  test('server output never contains the room token or a bot token', async () => {
    const tok = await mint('physics', 'leak');
    await post('/api/room/physics/ingest', { type: 'transcript', speaker: 'A', text: 'x' }, botHdr(tok));
    await fetch(`${base}/api/room/physics/state?token=${tok}`);
    await fetch(`${base}/api/room/physics/state?t=${TOKEN}`);
    await sleep(200);
    const out = logs.join('');
    expect(out).not.toContain(TOKEN);
    expect(out).not.toContain(tok);
  });
});
