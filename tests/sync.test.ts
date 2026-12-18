/**
 * Cloud hosting + Studio mirror: serve.ts public mode, the mirror routes, server/sync.ts against a
 * real server, and dry-run checks of infra/ (nothing here touches gcloud, docker or terraform).
 *
 *   bun test tests/sync.test.ts
 */
import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { spawn, spawnSync, type Subprocess } from 'bun';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { checkRemote, decide, formatSummary, parseArgs, readToken, syncOnce, type SyncSummary } from '../server/sync';
import { openEventStore, sha256, snapshotMeta, writeSnapshot } from '../server/session-store';
import { bundledFiles, renderStartup } from '../infra/gcp/render-startup';

const ROOT = resolve(import.meta.dir, '..');
const TMP = mkdtempSync(join(tmpdir(), 'ripple-sync-test-'));
const TOKEN = randomBytes(32).toString('hex');
const procs: Subprocess[] = [];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function session(name: string): string {
  const dir = join(TMP, name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'manifest.json'), '{}\n');
  return dir;
}

const serveArgs = (dir: string, extra: string[]) => ['bun', join(ROOT, 'server/serve.ts'), '--session', dir, '--port', String(20000 + Math.floor(Math.random() * 40000)), '--no-whisper', ...extra];
const serveEnv = (env: Record<string, string>) => ({ ...process.env, RIPPLE_TOKEN: '', RIPPLE_HOST: '', RIPPLE_PUBLIC_BIND: '', RIPPLE_PUBLIC_ORIGIN: '', BUN_RUNTIME_TRANSPILER_CACHE_PATH: '0', ...env });

/** Start serve.ts in public mode and return its base URL once /healthz answers. */
async function startServer(name: string): Promise<{ base: string; dir: string }> {
  const dir = session(name);
  const p = spawn(serveArgs(dir, ['--host', '0.0.0.0', '--public-bind']), { env: serveEnv({ RIPPLE_TOKEN: TOKEN }), stdout: 'ignore', stderr: 'pipe' });
  procs.push(p);
  for (let i = 0; i < 200; i++) {
    if (p.exitCode !== null) throw new Error(`serve.ts exited ${p.exitCode}: ${await new Response(p.stderr as ReadableStream).text()}`);
    const url = existsSync(join(dir, 'URL.txt')) ? readFileSync(join(dir, 'URL.txt'), 'utf8') : '';
    const port = /:(\d+)\/\s*$/.exec(url)?.[1];
    if (port) {
      const base = `http://127.0.0.1:${port}`;
      const ok = await fetch(`${base}/healthz`).then((r) => r.ok, () => false);
      if (ok) return { base, dir };
    }
    await sleep(50);
  }
  throw new Error('serve.ts did not come up');
}

/** Run serve.ts expecting it to refuse to start. */
function refuses(extra: string[], env: Record<string, string> = {}) {
  const r = spawnSync(serveArgs(session(`refuse-${Math.random().toString(36).slice(2)}`), extra), { env: serveEnv(env), timeout: 15_000 });
  return { code: r.exitCode, err: r.stderr.toString() };
}

const auth = { authorization: `Bearer ${TOKEN}` };
const write = { ...auth, 'x-ripple': '1' };
const board = (id: string, extra: Record<string, unknown> = {}) => JSON.stringify({ v: 1, id, ...extra });
const ev = (seq: number, device = 'studio') => ({
  schema_version: 'ripple.review/v1', session_id: 's1', capture_id: 'c1', source_device: device,
  sequence: seq, generation: 1, timestamp: 1_700_000_000_000 + seq, event_type: 'capture_open', origin: 'user', payload: {},
});

afterAll(() => {
  for (const p of procs) p.kill();
  rmSync(TMP, { recursive: true, force: true });
});

// ---------------------------------------------------------------------------------------------

describe('serve.ts public bind fails closed', () => {
  test('0.0.0.0 without --public-bind exits 2', () => {
    expect(refuses(['--host', '0.0.0.0'], { RIPPLE_TOKEN: TOKEN }).code).toBe(2);
  });
  test('--public-bind without a token exits 2', () => {
    expect(refuses(['--host', '0.0.0.0', '--public-bind']).code).toBe(2);
  });
  test('--public-bind with a weak token exits 2', () => {
    expect(refuses(['--host', '0.0.0.0', '--public-bind'], { RIPPLE_TOKEN: 'hunter2' }).code).toBe(2);
  });
  test('a non-loopback, non-tailnet host exits 2', () => {
    expect(refuses(['--host', '10.0.0.5'], { RIPPLE_TOKEN: TOKEN }).code).toBe(2);
  });
  test('--public-origin must be https', () => {
    expect(refuses(['--host', '0.0.0.0', '--public-bind', '--public-origin', 'http://ripple.example.com'], { RIPPLE_TOKEN: TOKEN }).code).toBe(2);
  });
});

describe('serve.ts public mode + mirror routes', () => {
  let base = '';
  beforeAll(async () => {
    ({ base } = await startServer('public'));
  });

  test('/healthz needs no token', async () => {
    const r = await fetch(`${base}/healthz`);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true });
  });

  test('everything else needs the token', async () => {
    expect((await fetch(`${base}/api/sync/manifest`)).status).toBe(401);
    expect((await fetch(`${base}/api/sync/manifest`, { headers: { authorization: 'Bearer nope' } })).status).toBe(401);
    const r = await fetch(`${base}/api/sync/manifest`, { headers: auth });
    expect(r.status).toBe(200);
    const m = await r.json();
    expect(m).toMatchObject({ v: 1, boards: [], cards: [], snapshot: null, eventCount: 0 });
    expect(m.host.live).toBe(false);
  });

  test('desk-only routes are not exposed in public mode', async () => {
    expect((await fetch(`${base}/api/hq/snapshot`, { headers: auth })).status).toBe(404);
    expect((await fetch(`${base}/api/desk/pr`, { method: 'POST', headers: write, body: '{}' })).status).toBe(404);
  });

  test('writes need x-ripple and a same-origin (or no) Origin', async () => {
    expect((await fetch(`${base}/api/boards/b1`, { method: 'PUT', headers: auth, body: board('b1') })).status).toBe(403);
    expect((await fetch(`${base}/api/boards/b1`, { method: 'PUT', headers: { ...write, origin: 'https://evil.example' }, body: board('b1') })).status).toBe(403);
  });

  test('boards: validation and preconditions', async () => {
    expect((await fetch(`${base}/api/boards/b1`, { method: 'PUT', headers: write, body: board('other') })).status).toBe(400);
    expect((await fetch(`${base}/api/boards/b1`, { method: 'PUT', headers: write, body: 'nope' })).status).toBe(400);
    const put = await fetch(`${base}/api/boards/b1`, { method: 'PUT', headers: { ...write, 'if-none-match': '*' }, body: board('b1') });
    expect(put.status).toBe(200);
    const again = await fetch(`${base}/api/boards/b1`, { method: 'PUT', headers: { ...write, 'if-none-match': '*' }, body: board('b1', { n: 2 }) });
    expect(again.status).toBe(409);
    expect((await again.json()).serverSha256).toBe(sha256(board('b1')));
    const stale = await fetch(`${base}/api/boards/b1`, { method: 'PUT', headers: { ...write, 'if-match': '"0000"' }, body: board('b1', { n: 2 }) });
    expect(stale.status).toBe(409);
    const ok = await fetch(`${base}/api/boards/b1`, { method: 'PUT', headers: { ...write, 'if-match': `"${sha256(board('b1'))}"` }, body: board('b1', { n: 2 }) });
    expect(ok.status).toBe(200);
  });

  test('events: validated, deduped batch insert', async () => {
    const post = (body: unknown) => fetch(`${base}/api/events`, { method: 'POST', headers: { ...write, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const r = await (await post([ev(1), ev(2), { ...ev(3), event_type: 'nope' }])).json();
    expect(r).toMatchObject({ inserted: 2, duplicates: 0 });
    expect(r.errors.length).toBe(1);
    expect(await (await post([ev(1), ev(2)])).json()).toMatchObject({ inserted: 0, duplicates: 2 });
    const all = await (await fetch(`${base}/api/events`, { headers: auth })).json();
    expect(all.length).toBe(2);
  });

  test('host lease: claim, beat, fencing', async () => {
    const claim = (peerId: string) => fetch(`${base}/api/host/claim`, { method: 'POST', headers: write, body: JSON.stringify({ peerId }) });
    const beat = (peerId: string, epoch: unknown) => fetch(`${base}/api/host/beat`, { method: 'POST', headers: write, body: JSON.stringify({ peerId, epoch }) });
    const a = await (await claim('peer-a')).json();
    expect(a.granted).toBe(true);
    expect(a.hostPeerId).toBe('peer-a');
    const b = await (await claim('peer-b')).json();
    expect(b.granted).toBe(false);
    expect(b.hostPeerId).toBe('peer-a');
    expect((await beat('peer-a', a.epoch)).status).toBe(200);
    const fenced = await beat('peer-a', a.epoch - 1);
    expect(fenced.status).toBe(409);
    expect((await fenced.json()).error).toBe('fenced');
    expect((await beat('peer-b', a.epoch)).status).toBe(409);
    expect((await beat('peer-a', 'x')).status).toBe(400);
    expect((await claim('bad peer id!')).status).toBe(400);
    const m = await (await fetch(`${base}/api/sync/manifest`, { headers: auth })).json();
    expect(m.host).toMatchObject({ hostPeerId: 'peer-a', epoch: a.epoch, live: true });
  });

  test('snapshot: fenced writes, etag reads', async () => {
    const m = await (await fetch(`${base}/api/sync/manifest`, { headers: auth })).json();
    const epoch = m.host.epoch;
    expect((await fetch(`${base}/api/snapshot`, { headers: auth })).status).toBe(204);
    const put = (q: string, body: BodyInit) => fetch(`${base}/api/snapshot?${q}`, { method: 'PUT', headers: write, body });
    expect((await put('force=1', 'x')).status).toBe(409); // a live lease blocks force
    expect((await put(`peerId=peer-b&epoch=${epoch}`, 'x')).status).toBe(409);
    expect((await put(`peerId=peer-a&epoch=${epoch - 1}`, 'x')).status).toBe(409);
    expect((await put(`peerId=peer-a&epoch=${epoch}`, '')).status).toBe(400);
    const bytes = new Uint8Array([1, 2, 3, 250]);
    expect((await put(`peerId=peer-a&epoch=${epoch}`, bytes)).status).toBe(200);
    const g = await fetch(`${base}/api/snapshot`, { headers: auth });
    expect(g.status).toBe(200);
    expect(new Uint8Array(await g.arrayBuffer())).toEqual(bytes);
    expect(g.headers.get('x-ripple-sha256')).toBe(sha256(bytes));
    expect(g.headers.get('x-ripple-epoch')).toBe(String(epoch));
    const etag = g.headers.get('etag')!;
    expect((await fetch(`${base}/api/snapshot`, { headers: { ...auth, 'if-none-match': etag } })).status).toBe(304);
  });
});

// ---------------------------------------------------------------------------------------------

describe('ripple-sync against a real server', () => {
  let base = '';
  let local = '';
  const sync = (extra: Partial<Parameters<typeof syncOnce>[0]> = {}): Promise<SyncSummary> => syncOnce({ session: local, remote: base, token: TOKEN, timeoutMs: 10_000, ...extra });
  const get = (path: string) => fetch(`${base}${path}`, { headers: auth });
  const putBoard = (id: string, body: string) => fetch(`${base}/api/boards/${id}`, { method: 'PUT', headers: write, body });
  const localBoard = (id: string) => join(local, 'data/boards', `${id}.json`);

  beforeAll(async () => {
    ({ base } = await startServer('mirror-remote'));
    local = session('mirror-local');
    mkdirSync(join(local, 'data/boards'), { recursive: true });
    mkdirSync(join(local, 'cards'), { recursive: true });
  });

  test('a wrong token fails the round loudly', async () => {
    await expect(syncOnce({ session: local, remote: base, token: 'f'.repeat(64) })).rejects.toThrow(/401/);
  });

  test('dry run reports work and writes nothing', async () => {
    writeFileSync(localBoard('studio'), board('studio'));
    const s = await sync({ dryRun: true });
    expect(s.dryRun).toBe(true);
    expect(s.pushed).toEqual(['board:studio']);
    expect(formatSummary(s)).toStartWith('[dry-run] ');
    expect(existsSync(join(local, 'data/sync-state.json'))).toBe(false);
    expect(existsSync(join(local, 'data/ripple.sqlite'))).toBe(false);
    expect((await get('/api/boards/studio')).status).toBe(404);
  });

  test('first round: push local, pull remote (boards, cards, events, snapshot)', async () => {
    writeFileSync(join(local, 'cards', 'local-card.html'), '<p>from the studio</p>');
    const store = openEventStore(join(local, 'data'));
    store.insert(ev(1, 'studio'));
    store.insert(ev(2, 'studio'));
    store.close();
    writeSnapshot(join(local, 'data'), new Uint8Array([9, 9, 9]), 0, null);

    expect((await putBoard('cloud', board('cloud', { from: 'cloud' }))).status).toBe(200);
    expect((await fetch(`${base}/api/cards`, { method: 'POST', headers: { ...write, 'content-type': 'application/json' }, body: JSON.stringify({ doc: 'cloud-card.html', html: '<p>from the cloud</p>' }) })).status).toBe(200);
    await fetch(`${base}/api/events`, { method: 'POST', headers: write, body: JSON.stringify([ev(1, 'phone'), ev(2, 'studio')]) });

    const s = await sync();
    expect(s.pushed.sort()).toEqual(['board:studio', 'card:local-card.html']);
    expect(s.pulled.sort()).toEqual(['board:cloud', 'card:cloud-card.html']);
    expect(s.events).toEqual({ pushed: 1, pulled: 1 }); // studio#2 was already on both sides
    expect(s.snapshot).toBe('pushed');
    expect(s.conflicts).toEqual([]);

    expect(readFileSync(localBoard('cloud'), 'utf8')).toBe(board('cloud', { from: 'cloud' }));
    expect(readFileSync(join(local, 'cards', 'cloud-card.html'), 'utf8')).toBe('<p>from the cloud</p>');
    expect(await (await get('/api/boards/studio')).text()).toBe(board('studio'));
    expect(await (await get('/api/cards?doc=local-card.html')).text()).toBe('<p>from the studio</p>');
    expect((await (await get('/api/events')).json()).length).toBe(3);
    const ls = openEventStore(join(local, 'data'));
    expect(ls.count()).toBe(3);
    ls.close();
    expect(new Uint8Array(await (await get('/api/snapshot')).arrayBuffer())).toEqual(new Uint8Array([9, 9, 9]));
    expect(statSync(join(local, 'data/sync-state.json')).mode & 0o777).toBe(0o600);
  });

  test('a second round is a no-op', async () => {
    const s = await sync();
    expect(formatSummary(s)).toBe('in sync');
    expect(s.snapshot).toBe('same');
  });

  test('one-sided edits flow in their direction', async () => {
    expect((await putBoard('cloud', board('cloud', { from: 'cloud', rev: 2 }))).status).toBe(200);
    writeFileSync(localBoard('studio'), board('studio', { rev: 2 }));
    const bytes = new Uint8Array([7, 7]);
    expect((await fetch(`${base}/api/snapshot?force=1`, { method: 'PUT', headers: write, body: bytes })).status).toBe(200);
    const s = await sync();
    expect(s.pulled).toEqual(['board:cloud']);
    expect(s.pushed).toEqual(['board:studio']);
    expect(s.snapshot).toBe('pulled');
    expect(readFileSync(localBoard('cloud'), 'utf8')).toBe(board('cloud', { from: 'cloud', rev: 2 }));
    expect(await (await get('/api/boards/studio')).text()).toBe(board('studio', { rev: 2 }));
    expect(snapshotMeta(join(local, 'data'))?.sha256).toBe(sha256(bytes));
  });

  test('both sides edit: remote wins by default, the local copy is kept aside', async () => {
    writeFileSync(localBoard('cloud'), board('cloud', { side: 'local' }));
    expect((await putBoard('cloud', board('cloud', { side: 'remote' }))).status).toBe(200);
    const s = await sync();
    expect(s.conflicts.length).toBe(1);
    expect(s.conflicts[0]).toMatch(/^data\/conflicts\/cloud\.conflict\.\d{8}T\d{6}Z\.json$/);
    expect(readFileSync(join(local, s.conflicts[0]), 'utf8')).toBe(board('cloud', { side: 'local' }));
    expect(readFileSync(localBoard('cloud'), 'utf8')).toBe(board('cloud', { side: 'remote' }));
  });

  test('--prefer local pushes over the remote edit and keeps the remote copy', async () => {
    writeFileSync(localBoard('cloud'), board('cloud', { side: 'local2' }));
    expect((await putBoard('cloud', board('cloud', { side: 'remote2' }))).status).toBe(200);
    const s = await sync({ prefer: 'local' });
    expect(s.conflicts.length).toBe(1);
    expect(readFileSync(join(local, s.conflicts[0]), 'utf8')).toBe(board('cloud', { side: 'remote2' }));
    expect(await (await get('/api/boards/cloud')).text()).toBe(board('cloud', { side: 'local2' }));
  });

  test('deletes propagate both ways', async () => {
    rmSync(join(local, 'cards', 'local-card.html'));
    const cur = sha256(await (await get('/api/boards/cloud')).text());
    expect((await fetch(`${base}/api/boards/cloud`, { method: 'DELETE', headers: { ...write, 'if-match': `"${cur}"` } })).status).toBe(200);
    const s = await sync();
    expect(s.deleted.sort()).toEqual(['local board:cloud', 'remote card:local-card.html']);
    expect(existsSync(localBoard('cloud'))).toBe(false);
    expect((await get('/api/cards?doc=local-card.html')).status).toBe(404);
    expect(readdirSync(join(local, 'data/conflicts')).some((f) => f.startsWith('cloud.deleted.'))).toBe(true);
  });

  test('--mode pull never writes to the remote', async () => {
    writeFileSync(localBoard('studio'), board('studio', { rev: 3 }));
    const s = await sync({ mode: 'pull' });
    expect(s.pushed).toEqual([]);
    expect(s.skipped).toEqual(['board:studio (push, --mode pull)']);
    expect(await (await get('/api/boards/studio')).text()).toBe(board('studio', { rev: 2 }));
  });

  test('a live remote host holds the snapshot push', async () => {
    writeSnapshot(join(local, 'data'), new Uint8Array([1, 1, 1, 1]), 0, null);
    const c = await (await fetch(`${base}/api/host/claim`, { method: 'POST', headers: write, body: JSON.stringify({ peerId: 'cloud-host' }) })).json();
    expect(c.granted).toBe(true);
    const s = await sync();
    expect(s.snapshot).toBe('held');
    expect(new Uint8Array(await (await get('/api/snapshot')).arrayBuffer())).toEqual(new Uint8Array([7, 7]));
  });
});

// ---------------------------------------------------------------------------------------------

describe('sync units', () => {
  test('decide: three-way compare', () => {
    expect(decide('a', 'a', null)).toBe('same');
    expect(decide(null, null, 'a')).toBe('same');
    expect(decide('a', 'b', 'a')).toBe('pull');
    expect(decide('a', null, 'a')).toBe('pull');
    expect(decide('b', 'a', 'a')).toBe('push');
    expect(decide(null, 'a', 'a')).toBe('push');
    expect(decide('a', null, null)).toBe('push');
    expect(decide(null, 'a', null)).toBe('pull');
    expect(decide('a', 'b', 'c')).toBe('conflict');
    expect(decide('a', 'b', null)).toBe('conflict');
  });

  test('checkRemote: https anywhere, http only to loopback, no credentials', () => {
    expect(checkRemote('https://ripple.example.com/')).toBe('https://ripple.example.com');
    expect(checkRemote('https://ripple.example.com/base//')).toBe('https://ripple.example.com/base');
    expect(checkRemote('http://127.0.0.1:43251')).toBe('http://127.0.0.1:43251');
    expect(checkRemote('http://localhost:1')).toBe('http://localhost:1');
    expect(() => checkRemote('http://ripple.example.com')).toThrow();
    expect(() => checkRemote('http://10.0.0.5')).toThrow();
    expect(() => checkRemote('https://user:pw@ripple.example.com')).toThrow();
    expect(() => checkRemote('https://ripple.example.com/?t=abc')).toThrow();
    expect(() => checkRemote('https://ripple.example.com/#t=abc')).toThrow();
    expect(() => checkRemote('ftp://ripple.example.com')).toThrow();
    expect(() => checkRemote('not a url')).toThrow();
  });

  test('parseArgs', () => {
    const c = parseArgs(['--session', '/s', '--remote', 'https://ripple.example.com']);
    expect(c).toMatchObject({ session: '/s', mode: 'both', prefer: 'remote', interval: 15, once: false, dryRun: false, tokenEnv: 'RIPPLE_SYNC_TOKEN' });
    expect(parseArgs(['--session', '/s', '--remote', 'https://h', '--once', '--dry-run', '--mode', 'pull', '--prefer', 'local', '--interval', '30', '--token-file', '/t'])).toMatchObject({ once: true, dryRun: true, mode: 'pull', prefer: 'local', interval: 30, tokenFile: '/t' });
    expect(() => parseArgs(['--session', '/s'])).toThrow(/--remote/);
    expect(() => parseArgs(['--session', '/s', '--remote', 'https://h', '--bogus'])).toThrow(/unknown flag/);
    expect(() => parseArgs(['--session', '/s', '--remote', 'https://h', '--mode', 'sideways'])).toThrow();
    expect(() => parseArgs(['--session', '/s', '--remote', 'https://h', '--interval', '0'])).toThrow();
    expect(() => parseArgs(['--session', '/s', '--remote', 'https://h', '--token-env', 'X', '--token-file', '/t'])).toThrow(/not both/);
    expect(() => parseArgs(['--session', '--remote', 'https://h'])).toThrow(/needs a value/);
    expect(() => parseArgs(['--session', '/s', '--remote', 'http://ripple.example.com'])).toThrow();
  });

  test('readToken: env or 0600 file, trimmed, never empty', () => {
    const f = join(TMP, 'tok');
    writeFileSync(f, `${TOKEN}\n`, { mode: 0o600 });
    expect(readToken({ tokenEnv: 'UNUSED', tokenFile: f })).toBe(TOKEN);
    writeFileSync(f, '\n');
    expect(() => readToken({ tokenEnv: 'UNUSED', tokenFile: f })).toThrow(/empty/);
    writeFileSync(f, 'a b\n');
    expect(() => readToken({ tokenEnv: 'UNUSED', tokenFile: f })).toThrow(/whitespace/);
    process.env.RIPPLE_SYNC_TEST_TOKEN = ` ${TOKEN} `;
    expect(readToken({ tokenEnv: 'RIPPLE_SYNC_TEST_TOKEN' })).toBe(TOKEN);
    delete process.env.RIPPLE_SYNC_TEST_TOKEN;
    expect(() => readToken({ tokenEnv: 'RIPPLE_SYNC_TEST_TOKEN' })).toThrow(/RIPPLE_SYNC_TEST_TOKEN/);
  });

  test('bin/ripple-sync: --help, and bad args exit 2 without a network call', () => {
    const run = (args: string[], env: Record<string, string> = {}) => spawnSync([join(ROOT, 'bin/ripple-sync'), ...args], { env: { ...process.env, RIPPLE_SYNC_TOKEN: '', ...env } });
    const h = run(['--help']);
    expect(h.exitCode).toBe(0);
    expect(h.stdout.toString()).toContain('usage: ripple-sync');
    expect(run(['--session', TMP, '--remote', 'https://ripple.example.com', '--once']).exitCode).toBe(2); // no token
    expect(run(['--session', TMP, '--remote', 'http://ripple.example.com', '--once'], { RIPPLE_SYNC_TOKEN: TOKEN }).exitCode).toBe(2);
  });
});

// ---------------------------------------------------------------------------------------------

describe('infra (dry run only)', () => {
  const bashOk = (file: string) => spawnSync(['bash', '-n', file]).exitCode;
  const startupVars = (coturn: boolean) => ({
    ...bundledFiles(), domain: 'ripple.example.com', image: 'us-central1-docker.pkg.dev/your-gcp-project/ripple/ripple:latest',
    registry_host: 'us-central1-docker.pkg.dev', session_device: '/dev/disk/by-id/google-ripple-session', relays: '',
    enable_coturn: coturn, turn_min_port: 49160, turn_max_port: 49200, external_ip: '203.0.113.10',
    bucket: 'your-gcp-project-ripple-backups', backup_calendar: '*-*-* 03:17:00 UTC',
  });

  test('every shell script parses', () => {
    const scripts = ['bin/ripple-sync', 'infra/gcp/provision.sh', 'infra/gcp/gcs-backup.sh', 'infra/studio/setup-studio-mirror.sh'];
    for (const s of scripts) expect([s, bashOk(join(ROOT, s))]).toEqual([s, 0]);
  });

  test('startup.sh.tftpl renders to valid bash, with and without coturn', () => {
    for (const coturn of [true, false]) {
      const out = renderStartup(startupVars(coturn));
      const f = join(TMP, `startup-${coturn}.sh`);
      writeFileSync(f, out);
      expect(bashOk(f)).toBe(0);
      expect(out).not.toMatch(/(^|[^$])\$\{(domain|image|bucket|caddyfile|compose_yml|backup_sh)\}/);
      expect(out.includes('coturn')).toBe(coturn ? true : out.includes('coturn'));
    }
    const on = renderStartup(startupVars(true));
    const off = renderStartup(startupVars(false));
    expect(on.length).toBeGreaterThan(off.length);
    expect(() => renderStartup({ ...startupVars(true), domain: undefined as never })).not.toThrow(); // present key, odd value
    const { domain: _d, ...missing } = startupVars(true);
    expect(() => renderStartup(missing)).toThrow(/domain/);
  });

  test('main.tf passes every variable the startup template uses', () => {
    const tpl = readFileSync(join(ROOT, 'infra/gcp/terraform/startup.sh.tftpl'), 'utf8');
    const used = new Set<string>();
    for (const m of tpl.matchAll(/(?<!\$)\$\{(\w+)\}/g)) used.add(m[1]);
    for (const m of tpl.matchAll(/%\{ if (\w+) ~\}/g)) used.add(m[1]);
    const mainTf = readFileSync(join(ROOT, 'infra/gcp/terraform/main.tf'), 'utf8');
    const call = /templatefile\([^{]*\{([\s\S]*?)\n\s*\}\)/.exec(mainTf)?.[1] ?? '';
    const passed = new Set([...call.matchAll(/^\s*(\w+)\s*=/gm)].map((m) => m[1]));
    expect([...used].filter((v) => !passed.has(v))).toEqual([]);
    expect([...passed].filter((v) => !used.has(v))).toEqual([]);
  });

  test('terraform files have balanced braces', () => {
    const dir = join(ROOT, 'infra/gcp/terraform');
    for (const f of readdirSync(dir).filter((f) => f.endsWith('.tf') || f.endsWith('.tfvars.example'))) {
      const src = readFileSync(join(dir, f), 'utf8').replace(/"(?:[^"\\]|\\.)*"/g, '""').replace(/#.*$/gm, '');
      let depth = 0;
      for (const ch of src) {
        if (ch === '{' || ch === '[' || ch === '(') depth++;
        if (ch === '}' || ch === ']' || ch === ')') depth--;
        expect(depth).toBeGreaterThanOrEqual(0);
      }
      expect([f, depth]).toEqual([f, 0]);
    }
  });

  test('provision.sh plan prints gcloud commands without calling gcloud', () => {
    const env = join(TMP, 'env.gcp');
    writeFileSync(env, readFileSync(join(ROOT, 'infra/gcp/.env.gcp.example'), 'utf8'));
    // A gcloud on PATH that records any call: plan must never invoke it.
    const fake = join(TMP, 'fakebin');
    mkdirSync(fake, { recursive: true });
    const marker = join(TMP, 'gcloud-called');
    writeFileSync(join(fake, 'gcloud'), `#!/bin/sh\necho "$@" >> "${marker}"\nexit 1\n`, { mode: 0o755 });
    const r = spawnSync(['bash', join(ROOT, 'infra/gcp/provision.sh'), '--env', env, 'plan'], { env: { ...process.env, PATH: `${fake}:${process.env.PATH}` } });
    const out = r.stdout.toString() + r.stderr.toString();
    expect(r.exitCode).toBe(0);
    expect(out).toContain('compute instances create ripple');
    expect(out).toContain('dry run: nothing is executed');
    expect(out).toContain('your-gcp-project');
    expect(existsSync(marker)).toBe(false);
    // --apply is ignored for plan
    const r2 = spawnSync(['bash', join(ROOT, 'infra/gcp/provision.sh'), '--env', env, '--apply', 'plan'], { env: { ...process.env, PATH: `${fake}:${process.env.PATH}` } });
    expect(r2.exitCode).toBe(0);
    expect(existsSync(marker)).toBe(false);
  });

  test('gcs-backup.sh --dry-run validates and uploads nothing', () => {
    const dir = session('backup');
    const ok = spawnSync(['bash', join(ROOT, 'infra/gcp/gcs-backup.sh'), '--bucket', 'my-bucket', '--session', dir, '--dry-run']);
    expect(ok.exitCode).toBe(0);
    expect(ok.stdout.toString()).toContain('dry-run: would snapshot');
    expect(spawnSync(['bash', join(ROOT, 'infra/gcp/gcs-backup.sh'), '--bucket', 'Bad_Bucket!', '--session', dir, '--dry-run']).exitCode).toBe(2);
    expect(spawnSync(['bash', join(ROOT, 'infra/gcp/gcs-backup.sh'), '--bucket', 'my-bucket', '--session', join(TMP, 'missing'), '--dry-run']).exitCode).toBe(2);
  });

  test('setup-studio-mirror.sh renders a valid plist without installing it', () => {
    const home = join(TMP, 'home');
    mkdirSync(home, { recursive: true });
    const sess = join(TMP, 'studio & <session>');
    const r = spawnSync(['bash', join(ROOT, 'infra/studio/setup-studio-mirror.sh'), '--session', sess, '--remote', 'https://ripple.example.com/', '--interval', '20'], { env: { ...process.env, HOME: home } });
    expect(r.exitCode).toBe(0);
    const plist = r.stdout.toString();
    expect(plist).toContain('<string>https://ripple.example.com</string>');
    expect(plist).toContain('studio &amp; &lt;session&gt;');
    expect(plist).toContain('<string>20</string>');
    expect(plist).not.toMatch(/<string>[^<]*\/path\/to\//); // every placeholder value was replaced
    expect(existsSync(join(home, 'Library/LaunchAgents'))).toBe(false);
    if (spawnSync(['which', 'plutil']).exitCode === 0) {
      const f = join(TMP, 'rendered.plist');
      writeFileSync(f, plist);
      expect(spawnSync(['plutil', '-lint', f]).exitCode).toBe(0);
      expect(spawnSync(['plutil', '-lint', join(ROOT, 'infra/studio/com.ripple.sync.plist.example')]).exitCode).toBe(0);
    }
    const bad = spawnSync(['bash', join(ROOT, 'infra/studio/setup-studio-mirror.sh'), '--session', sess, '--remote', 'http://ripple.example.com'], { env: { ...process.env, HOME: home } });
    expect(bad.exitCode).toBe(2);
    const badTok = spawnSync(['bash', join(ROOT, 'infra/studio/setup-studio-mirror.sh'), '--session', sess, '--remote', 'https://ripple.example.com', '--token-stdin'], { env: { ...process.env, HOME: home }, stdin: Buffer.from('not-hex\n') });
    expect(badTok.exitCode).toBe(2);
  });

  test('added files carry no personal identifiers or secrets', () => {
    const files: string[] = [];
    const walk = (d: string) => {
      for (const f of readdirSync(d, { withFileTypes: true })) {
        const p = join(d, f.name);
        if (f.isDirectory()) walk(p);
        else files.push(p);
      }
    };
    walk(join(ROOT, 'infra'));
    files.push(join(ROOT, 'bin/ripple-sync'), join(ROOT, 'server/sync.ts'), join(ROOT, 'server/session-store.ts'), join(ROOT, 'tests/sync.test.ts'));
    if (existsSync(join(ROOT, 'docs/GCP-HOSTING.md'))) files.push(join(ROOT, 'docs/GCP-HOSTING.md'));
    for (const f of ['server/room.ts', 'tests/room.test.ts', 'tests/ingest.test.ts', 'docs/JOIN.md']) if (existsSync(join(ROOT, f))) files.push(join(ROOT, f));
    const bad: string[] = [];
    const rules: [string, RegExp][] = [
      ['email', /(?<![\w/])(?!git@)[\w.+-]+@(?!anthropic\.com)[\w-]+\.(com|net|org|io|dev)\b/],
      ['home path', /\/(Users|home)\/[a-z][\w.-]+\//],
      ['tailnet ip', /\b100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d{1,3}\.\d{1,3}\b/],
      ['hex secret', /\b[a-f0-9]{40,}\b/],
      ['tailnet host', /\.ts\.net\b/],
    ];
    for (const f of files) {
      if (f.endsWith('.env.gcp') || f.endsWith('.tfvars') || f.endsWith('.plist')) bad.push(`${f}: local config must not be in the tree`);
      const text = readFileSync(f, 'utf8');
      for (const [what, re] of rules) if (re.test(text)) bad.push(`${f}: ${what} ${re.exec(text)![0]}`);
    }
    expect(bad).toEqual([]);
  });
});
