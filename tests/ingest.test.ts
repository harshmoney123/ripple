/**
 * RoomHub rules without HTTP: docs/CONTRACT.md §2 for agents and bots (ghost-only, <=3 unrevealed ghosts per bot,
 * the done gate, never touching human cards or decisions, untrusted envelopes) plus presence, persistence and caps.
 *
 *   bun test tests/ingest.test.ts
 */
import { afterAll, describe, expect, test } from 'bun:test';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ARTIFACT_MAX, doneGate, GHOST_CAP, parseIngest, PEER_TTL_MS, RoomHub, TRANSCRIPT_RING } from '../server/room';

const TMP = mkdtempSync(join(tmpdir(), 'ripple-ingest-test-'));
afterAll(() => rmSync(TMP, { recursive: true, force: true }));
let n = 0;
const hub = (now: () => number = Date.now) => {
  const dir = join(TMP, `h${n++}`);
  return { hub: new RoomHub(dir, now), dir };
};
const bot = (name: string) => ({ kind: 'bot' as const, bot: name });
const room = { kind: 'room' as const };
const fail = (r: { ok: boolean; status?: number; error?: string }) => (r.ok ? 200 : r.status ?? 400);

describe('parseIngest', () => {
  test('the done gate: done needs checks.passed === checks.total > 0', () => {
    expect(doneGate(undefined)).toBe(false);
    expect(doneGate({ passed: 0, total: 0 })).toBe(false);
    expect(doneGate({ passed: 1, total: 2 })).toBe(false);
    expect(doneGate({ passed: 2, total: 2 })).toBe(true);
    expect(fail(parseIngest({ type: 'ghost', title: 'x', done: true }))).toBe(422);
    expect(fail(parseIngest({ type: 'ghost', title: 'x', done: true, checks: { passed: 0, total: 0 } }))).toBe(422);
    expect(fail(parseIngest({ type: 'ghost', title: 'x', done: true, checks: { passed: 1, total: 2 } }))).toBe(422);
    expect(fail(parseIngest({ type: 'ghost', title: 'x', done: true, checks: { passed: 2, total: 2 } }))).toBe(200);
  });

  test('check items recompute passed/total (a bot cannot over-claim)', () => {
    const p = parseIngest({ type: 'ghost', title: 'x', checks: { passed: 9, total: 9, items: [{ name: 'a', ok: true }, { name: 'b', ok: false }] } });
    expect(p.ok && p.value.type === 'ghost' && p.value.checks).toMatchObject({ passed: 1, total: 2 });
    expect(fail(parseIngest({ type: 'ghost', title: 'x', done: true, checks: { passed: 9, total: 9, items: [{ name: 'a', ok: false }] } }))).toBe(422);
  });

  test('only ghosts: any other state is 403', () => {
    for (const state of ['live', 'done', 'human'] as const) expect(fail(parseIngest({ type: 'ghost', title: 'x', state }))).toBe(403);
    expect(fail(parseIngest({ type: 'ghost', title: 'x', state: 'ghost' }))).toBe(200);
  });

  test('strict shape: unknown fields, bad kinds, non-http urls, oversized artifacts', () => {
    expect(parseIngest({ type: 'ghost', title: 'x', author: { kind: 'human' } })).toMatchObject({ ok: false, error: 'unknown field: author' });
    expect(fail(parseIngest({ type: 'ghost', title: 'x', kind: 'decision' }))).toBe(400);
    expect(fail(parseIngest({ type: 'ghost', title: 'x', url: 'javascript:alert(1)' }))).toBe(400);
    expect(fail(parseIngest({ type: 'ghost', title: 'x', url: 'https://example.com/a' }))).toBe(200);
    expect(fail(parseIngest({ type: 'artifact', title: 'big', html: 'x'.repeat(ARTIFACT_MAX + 1) }))).toBe(413);
    expect(fail(parseIngest({ type: 'artifact', title: 'ok', html: '<p>hi</p>' }))).toBe(200);
    expect(fail(parseIngest({ type: 'vote', title: 'x' }))).toBe(400);
    expect(fail(parseIngest({ type: 'transcript', speaker: 'A' }))).toBe(400);
  });
});

describe('ghost budget and ownership', () => {
  test(`a bot holds at most ${GHOST_CAP} unrevealed ghosts; others have their own budget; a drop or dismiss frees a slot`, () => {
    const { hub: h } = hub();
    const ids: string[] = [];
    for (let i = 0; i < GHOST_CAP; i++) {
      const r = h.ingest('b', bot('meet'), { type: 'ghost', title: `g${i}` });
      expect(r.ok).toBe(true);
      if (r.ok) ids.push(r.value.id as string);
    }
    const over = h.ingest('b', bot('meet'), { type: 'ghost', title: 'g3' });
    expect(fail(over)).toBe(429);
    expect(h.ingest('b', bot('hermes'), { type: 'ghost', title: 'h0' }).ok).toBe(true);
    // updating your own ghost does not count against the cap
    expect(h.ingest('b', bot('meet'), { type: 'ghost', id: ids[0], title: 'g0 v2' }).ok).toBe(true);
    expect(h.state('b').ghosts.find((g) => g.id === ids[0])?.title).toBe('g0 v2');
    expect(h.sync('b', { peerId: 'ada', action: 'dismiss_ghost', ghostId: ids[1] }).ok).toBe(true);
    expect(h.ingest('b', bot('meet'), { type: 'ghost', title: 'g4' }).ok).toBe(true);
    expect(fail(h.ingest('b', bot('meet'), { type: 'ghost', title: 'g5' }))).toBe(429);
    expect(h.sync('b', { peerId: 'ada', action: 'drop_ghost', ghostId: ids[2] }).ok).toBe(true);
    expect(h.ingest('b', bot('meet'), { type: 'ghost', title: 'g6' }).ok).toBe(true);
  });

  test('never another bot\'s ghost, a dropped (human) card, or a card_/human_/live_ id', () => {
    const { hub: h } = hub();
    const a = h.ingest('b', bot('meet'), { type: 'ghost', title: 'mine' });
    if (!a.ok) throw new Error(a.error);
    const id = a.value.id as string;
    expect(fail(h.ingest('b', bot('other'), { type: 'ghost', id, title: 'hijack' }))).toBe(403);
    expect(h.sync('b', { peerId: 'ada', name: 'Ada', action: 'drop_ghost', ghostId: id }).ok).toBe(true);
    expect(fail(h.ingest('b', bot('meet'), { type: 'ghost', id, title: 'edit the human card' }))).toBe(403);
    for (const bad of ['card_1', 'human_1', 'live_1']) expect(fail(h.ingest('b', bot('meet'), { type: 'ghost', id: bad, title: 'x' }))).toBe(403);
    const dropped = h.state('b').board.droppedCards.find((c) => c.id === id);
    expect(dropped).toMatchObject({ title: 'mine', state: 'live' });
  });

  test('a scoped token cannot claim another bot name; the webhook actor may name itself', () => {
    const { hub: h } = hub();
    expect(fail(h.ingest('b', bot('meet'), { type: 'transcript', speaker: 'A', text: 'x', bot: 'hermes' }))).toBe(403);
    const r = h.ingest('b', room, { type: 'ghost', title: 'x', bot: 'curl' });
    expect(r.ok).toBe(true);
    expect(h.state('b').ghosts[0]).toMatchObject({ bot: 'curl', source: 'bot:curl', author: { kind: 'agent', name: 'curl' } });
  });

  test('done on a ghost only when the gate passes; done:false keeps it open', () => {
    const { hub: h } = hub();
    const ok = h.ingest('b', bot('m'), { type: 'ghost', title: 'a', checks: { passed: 3, total: 3 } });
    const off = h.ingest('b', bot('m'), { type: 'ghost', title: 'b', checks: { passed: 3, total: 3 }, done: false });
    const part = h.ingest('b', bot('m'), { type: 'ghost', title: 'c', checks: { passed: 2, total: 3 } });
    expect(ok.ok && ok.value.done).toBe(true);
    expect(off.ok && off.value.done).toBe(false);
    expect(part.ok && part.value.done).toBe(false);
    expect(h.state('b').ghosts.every((g) => g.state === 'ghost' && g.untrusted === true)).toBe(true);
  });
});

describe('transcripts', () => {
  test(`untrusted envelope and a ring of ${TRANSCRIPT_RING}`, () => {
    const { hub: h } = hub();
    for (let i = 0; i < TRANSCRIPT_RING + 25; i++) {
      expect(h.ingest('b', bot('meet'), { type: 'transcript', speaker: 'S', text: `line ${i}` }).ok).toBe(true);
    }
    const t = h.state('b').transcripts;
    expect(t.length).toBe(TRANSCRIPT_RING);
    expect(t[0]!.text).toBe('line 25');
    expect(t.at(-1)).toMatchObject({ text: `line ${TRANSCRIPT_RING + 24}`, untrusted: true, source: 'bot:meet', bot: 'meet' });
  });
});

describe('humans only', () => {
  test('an agent peer cannot drop, dismiss, pick a decision or present', () => {
    const { hub: h } = hub();
    const g = h.ingest('b', bot('meet'), { type: 'ghost', title: 'x' });
    if (!g.ok) throw new Error(g.error);
    expect(h.presence('b', { peerId: 'agent1', name: 'Hermes', role: 'agent' }).ok).toBe(true);
    expect(fail(h.sync('b', { peerId: 'agent1', action: 'drop_ghost', ghostId: g.value.id }))).toBe(403);
    expect(fail(h.sync('b', { peerId: 'agent1', action: 'dismiss_ghost', ghostId: g.value.id }))).toBe(403);
    expect(fail(h.sync('b', { peerId: 'agent1', action: 'decision_pick', decisionId: 'd', pick: 'yes' }))).toBe(403);
    h.presence('b', { peerId: 'agent1', presenting: true });
    expect(h.state('b').board.presenterPeerId).toBeNull();
    expect(fail(h.sync('b', { peerId: 'ada', action: 'drop_ghost', ghostId: 'gh_nope' }))).toBe(404);
  });
});

describe('presence and persistence', () => {
  test(`peers expire after ${PEER_TTL_MS / 1000}s without a heartbeat; cursors are clamped`, () => {
    let t = 1_000_000;
    const { hub: h } = hub(() => t);
    h.presence('b', { peerId: 'a', name: 'Ada', cursor: { x: -3, y: 0.25 } });
    h.presence('b', { peerId: 'c', name: 'Cy' });
    expect(h.state('b').peers.find((p) => p.peerId === 'a')?.cursor).toEqual({ x: 0, y: 0.25 });
    t += PEER_TTL_MS - 1000;
    h.presence('b', { peerId: 'c' });
    t += 2000;
    expect(h.state('b').peers.map((p) => p.peerId)).toEqual(['c']);
    expect(fail(h.presence('b', { peerId: 'bad id!' }))).toBe(400);
  });

  test('decisions and dropped cards survive a restart; the room file is 0600', () => {
    const { hub: h, dir } = hub();
    const g = h.ingest('b', bot('meet'), { type: 'ghost', title: 'keep' });
    if (!g.ok) throw new Error(g.error);
    h.presence('b', { peerId: 'ada', name: 'Ada' });
    expect(h.sync('b', { peerId: 'ada', action: 'decision_pick', decisionId: 'ship', pick: 'yes' }).ok).toBe(true);
    expect(h.sync('b', { peerId: 'ada', action: 'drop_ghost', ghostId: g.value.id }).ok).toBe(true);
    expect(statSync(join(dir, 'b.json')).mode & 0o777).toBe(0o600);
    const again = new RoomHub(dir).state('b');
    expect(again.board.decisions.ship).toMatchObject({ pick: 'yes', by: 'Ada' });
    expect(again.board.droppedCards.map((c) => c.title)).toEqual(['keep']);
    expect(again.peers).toEqual([]);
  });

  test('bot tokens: rpb_ prefix, sha256 at rest, rotate on re-mint, revoke', () => {
    const { hub: h } = hub();
    const { token } = h.mintBot('b', 'meet');
    expect(h.botFor('b', token)).toBe('meet');
    expect(h.botFor('other', token)).toBeNull();
    expect(h.botFor('b', token.slice(4))).toBeNull();
    expect(h.botFor('b', `${token}x`)).toBeNull();
    const { token: t2 } = h.mintBot('b', 'meet');
    expect(h.botFor('b', token)).toBeNull();
    expect(h.botFor('b', t2)).toBe('meet');
    expect(h.revokeBot('b', 'meet')).toBe(true);
    expect(h.botFor('b', t2)).toBeNull();
    expect(h.revokeBot('b', 'meet')).toBe(false);
  });
});

describe('handle()', () => {
  const req = (body: string, method = 'POST') => new Request('http://x/api/room/b/ingest', { method, body, headers: { 'content-type': 'application/json' } });
  test('a body over the cap is 413; non-JSON is 400; GET ingest is 405; bot actors only reach ingest + state + events', async () => {
    const { hub: h } = hub();
    expect((await h.handle(req('x'.repeat(600 * 1024)), 'b', 'ingest', room)).status).toBe(413);
    expect((await h.handle(req('{nope'), 'b', 'ingest', room)).status).toBe(400);
    expect((await h.handle(new Request('http://x/api/room/b/ingest'), 'b', 'ingest', room)).status).toBe(405);
    const evRes = await h.handle(new Request('http://x/api/room/b/events'), 'b', 'events', bot('meet'));
    expect(evRes.status).toBe(200);
    await evRes.body?.cancel();
    for (const op of ['ask', 'presence', 'sync', 'bots']) {
      expect((await h.handle(req('{}'), 'b', op, bot('meet'))).status).toBe(401);
    }
    const r = await h.handle(req(JSON.stringify({ type: 'ghost', title: 'x' })), 'b', 'ingest', bot('meet'));
    expect(r.status).toBe(200);
    const fourth = [1, 2, 3].map(() => h.handle(req(JSON.stringify({ type: 'ghost', title: 'y' })), 'b', 'ingest', bot('meet')));
    const statuses = (await Promise.all(fourth)).map((x) => x.status);
    expect(statuses).toEqual([200, 200, 429]);
  });
});
