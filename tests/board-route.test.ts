/**
 * Board link routing and token handling: `GET /?board=<id>` opens the canvas board app, `/` keeps the review page,
 * the board API stays token-guarded (401 → the Room Access card), hq stays 404 in public mode, and the client
 * accepts a token as `#t=`, `#token=`, `?t=` or `?token=` and scrubs only the token from the address.
 *
 *   bun test tests/board-route.test.ts
 */
import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { spawn, type Subprocess } from 'bun';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { extractToken } from '../web/auth';

const ROOT = resolve(import.meta.dir, '..');
const TMP = mkdtempSync(join(tmpdir(), 'ripple-board-route-'));
const TOKEN = randomBytes(32).toString('hex');
let proc: Subprocess | null = null;
let base = '';
const logs: string[] = [];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function drain(s: ReadableStream<Uint8Array> | null | undefined) {
  if (!s) return;
  const dec = new TextDecoder();
  for await (const chunk of s as unknown as AsyncIterable<Uint8Array>) logs.push(dec.decode(chunk));
}

beforeAll(async () => {
  const dir = join(TMP, 'sess');
  mkdirSync(join(dir, 'data/boards'), { recursive: true });
  writeFileSync(join(dir, 'manifest.json'), '{}\n');
  for (const b of ['hq', 'physics']) writeFileSync(join(dir, `data/boards/${b}.json`), JSON.stringify({ id: b, nodes: [] }));
  const port = String(20000 + Math.floor(Math.random() * 40000));
  proc = spawn(['bun', join(ROOT, 'server/serve.ts'), '--session', dir, '--port', port, '--no-whisper', '--host', '0.0.0.0', '--public-bind'], {
    env: { ...process.env, RIPPLE_TOKEN: TOKEN, RIPPLE_HOST: '', RIPPLE_PUBLIC_BIND: '', RIPPLE_PUBLIC_ORIGIN: '', BUN_RUNTIME_TRANSPILER_CACHE_PATH: '0' },
    stdout: 'pipe', stderr: 'pipe',
  });
  void drain(proc.stdout as ReadableStream<Uint8Array>);
  void drain(proc.stderr as ReadableStream<Uint8Array>);
  for (let i = 0; i < 200; i++) {
    if (proc.exitCode !== null) throw new Error(`serve.ts exited ${proc.exitCode}: ${logs.join('')}`);
    const url = existsSync(join(dir, 'URL.txt')) ? readFileSync(join(dir, 'URL.txt'), 'utf8') : '';
    const got = /:(\d+)\/\s*$/.exec(url)?.[1];
    if (got && (await fetch(`http://127.0.0.1:${got}/healthz`).then((r) => r.ok, () => false))) { base = `http://127.0.0.1:${got}`; return; }
    await sleep(50);
  }
  throw new Error('serve.ts did not come up');
});
afterAll(() => { proc?.kill(); rmSync(TMP, { recursive: true, force: true }); });

const bearer = { authorization: `Bearer ${TOKEN}` };

describe('board link routing', () => {
  test('/?board=<id> serves the canvas shell, with or without a token (the page shows the access card itself)', async () => {
    for (const q of ['/?board=physics', '/index.html?board=physics', '/?board=physics&mode=desk']) {
      const r = await fetch(`${base}${q}`);
      const body = await r.text();
      // The bun job runs without a canvas build, so the canvas route answers 503 there; it must never fall through to the review page.
      if (existsSync(join(ROOT, 'canvas', 'dist', 'index.html'))) {
        expect(r.status).toBe(200);
        expect(body).toContain('name="ripple-review"');
      } else {
        expect(r.status).toBe(503);
        expect(body).toContain('canvas not built');
      }
    }
  });
  test('/ without a board keeps the review page, and mode=review keeps it even with a board', async () => {
    for (const q of ['/', '/?board=physics&mode=review']) {
      const html = await (await fetch(`${base}${q}`)).text();
      expect(html).not.toContain('name="ripple-review"');
    }
  });
  test('the board API is token guarded: 401 without, 200 with; healthz is the only open route', async () => {
    expect((await fetch(`${base}/api/boards/physics`)).status).toBe(401);
    expect((await fetch(`${base}/api/boards/physics`, { headers: { authorization: 'Bearer nope' } })).status).toBe(401);
    expect((await fetch(`${base}/api/boards/physics`, { headers: bearer })).status).toBe(200);
    expect((await fetch(`${base}/healthz`)).status).toBe(200);
  });
  test('hq is 404 in public mode even with a valid token; writes need x-ripple: 1', async () => {
    expect((await fetch(`${base}/api/boards/hq`, { headers: bearer })).status).toBe(404);
    const w = await fetch(`${base}/api/room/physics/ingest`, { method: 'POST', headers: { ...bearer, 'content-type': 'application/json' }, body: '{}' });
    expect(w.status).toBe(403);
  });
});

describe('client token parsing', () => {
  const cases: [string, string, string][] = [
    ['http://h/?board=physics#t=abc', 'abc', '/?board=physics'],
    ['http://h/?board=physics#token=abc', 'abc', '/?board=physics'],
    ['http://h/?board=physics&t=abc', 'abc', '/?board=physics'],
    ['http://h/?board=physics&token=abc&mode=desk', 'abc', '/?board=physics&mode=desk'],
    ['http://h/?board=physics&mode=desk#t=abc&view=graph', 'abc', '/?board=physics&mode=desk#view=graph'],
  ];
  for (const [href, token, clean] of cases) test(`${href} → token + scrubbed address`, () => {
    expect(extractToken(href)).toEqual({ token, clean });
  });
  test('no token leaves the address alone', () => {
    expect(extractToken('http://h/?board=physics&mode=desk')).toEqual({ token: '', clean: '/?board=physics&mode=desk' });
  });
});
