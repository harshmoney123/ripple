/**
 * Sandboxed Shared Room Agent ("Ripple") tests: triggers, hq/symlink sandboxing, ghost cap,
 * concurrency/dedupe, artifact reply parsing, and /ask + bot-SSE enforcement. 100% offline.
 */
import { afterAll, describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { RoomHub } from '../server/room';
import { addressesRipple, boardSummary, parseReply, RoomAgent, type AgentRequest } from '../server/room-agent';

const TMP = mkdtempSync(join(tmpdir(), 'ripple-agent-test-'));
afterAll(() => rmSync(TMP, { recursive: true, force: true }));

function fixture(name: string) {
  const dir = join(TMP, name);
  const roomsDir = join(dir, 'rooms');
  const boardsDir = join(dir, 'boards');
  mkdirSync(roomsDir, { recursive: true });
  mkdirSync(boardsDir, { recursive: true });
  writeFileSync(join(boardsDir, 'physics.json'), JSON.stringify({
    id: 'physics',
    name: 'Physics Control Center',
    snapshot: {
      schema: 'physics-snapshot/1',
      telemetry: { distance_to_target: [{ climb: 'santa', metric: 'score', current: 221, target: 215, unit: 'pts', pct_to_target: 92 }] },
      decisions: [{ id: 'dec-1', status: 'open', title: 'Run n=131 packing sweep', owner: 'Harsha', why: 'Best leverage' }],
      atlas: { items: [{ name: 'Santa 2026', kind: 'project', lane: 'L1', status: 'active', desc: 'Packing climb' }] },
    },
  }));
  writeFileSync(join(boardsDir, 'hq.json'), JSON.stringify({ id: 'hq', name: 'PRIVATE HQ SECRET', secret: 'TOP_SECRET_DO_NOT_READ' }));
  const hub = new RoomHub(roomsDir);
  return { dir, roomsDir, boardsDir, hub };
}

describe('addressesRipple()', () => {
  test('matches explicit @ripple / hey ripple / leading ripple only; ignores ordinary talk', () => {
    expect(addressesRipple('@ripple summarize the packing climb')).toBe(true);
    expect(addressesRipple('Hey Ripple, what is our best score?')).toBe(true);
    expect(addressesRipple('ok ripple chart this')).toBe(true);
    expect(addressesRipple('Ripple: list open decisions')).toBe(true);
    expect(addressesRipple('Let us talk about ripple effects in the lattice')).toBe(false);
    expect(addressesRipple('Harsha, can you share the board?')).toBe(false);
  });
});

describe('boardSummary() sandbox', () => {
  test('summarizes physics snapshot and refuses hq and symlinks unconditionally', () => {
    const { boardsDir, dir } = fixture('sandbox');
    const summary = boardSummary(boardsDir, 'physics');
    expect(summary).toContain('Physics Control Center');
    expect(summary).toContain('Santa 2026');
    expect(summary).toContain('Run n=131 packing sweep');
    // private hq board is unconditionally empty
    expect(boardSummary(boardsDir, 'hq')).toBe('');
    expect(summary).not.toContain('TOP_SECRET_DO_NOT_READ');
    // symlink escape is refused
    const secretFile = join(dir, 'outside.json');
    writeFileSync(secretFile, JSON.stringify({ title: 'OUTSIDE_SECRET' }));
    symlinkSync(secretFile, join(boardsDir, 'escape.json'));
    const esc = boardSummary(boardsDir, 'escape');
    expect(esc).not.toContain('OUTSIDE_SECRET');
  });
});

describe('parseReply()', () => {
  test('parses valid ghost, artifact, fenced JSON, and plain fallback safely', () => {
    expect(parseReply('{"type":"ghost","kind":"metric","title":"Score","body":"221 pts"}')).toEqual({
      type: 'ghost', kind: 'metric', title: 'Score', body: '221 pts',
    });
    expect(parseReply('```json\n{"type":"artifact","kind":"artifact","title":"Chart","html":"<svg></svg>"}\n```')).toEqual({
      type: 'artifact', title: 'Chart', html: '<svg></svg>',
    });
    expect(parseReply('Plain summary line')).toEqual({
      type: 'ghost', kind: 'note', title: 'Ripple', body: 'Plain summary line',
    });
  });
});

describe('RoomAgent lifecycle + CONTRACT §2', () => {
  test('transcript trigger responds only when addressed, posts ghost as bot:ripple, stays silent on normal talk', async () => {
    const { hub, boardsDir } = fixture('trigger');
    const calls: AgentRequest[] = [];
    const agent = new RoomAgent(hub, {
      boardsDir,
      responder: async (req) => {
        calls.push(req);
        return { type: 'ghost', kind: 'proposal', title: 'Packing next step', body: 'Run n=131 sweep.' };
      },
    });
    hub.agent = agent;

    // Ordinary human talk -> silent
    hub.ingest('physics', { kind: 'bot', bot: 'meet' }, { type: 'transcript', speaker: 'Harsha', text: 'Looks good to me', final: true });
    // Non-final addressed transcript -> silent until final
    hub.ingest('physics', { kind: 'bot', bot: 'meet' }, { type: 'transcript', speaker: 'Harsha', text: '@ripple check score', final: false });
    await agent.idle();
    expect(calls.length).toBe(0);

    // Final addressed transcript -> responds with a ghost card
    hub.ingest('physics', { kind: 'bot', bot: 'meet' }, { type: 'transcript', speaker: 'Harsha', text: 'Hey Ripple, what is our packing score?', final: true });
    await agent.idle();
    expect(calls.length).toBe(1);
    expect(calls[0]!.context).toContain('Physics Control Center');
    const st = hub.state('physics');
    expect(st.ghosts.length).toBe(1);
    expect(st.ghosts[0]!.bot).toBe('ripple');
    expect(st.ghosts[0]!.state).toBe('ghost');
    expect(st.ghosts[0]!.untrusted).toBe(true);
    expect(st.ghosts[0]!.title).toBe('Packing next step');
  });

  test('/ask records prompt, dedupes repeats, enforces 429 concurrency and 3-ghost cap, refuses hq and bots', async () => {
    const { hub, boardsDir } = fixture('ask');
    let now = 1_000_000;
    let release!: () => void;
    let calls = 0;
    const agent = new RoomAgent(hub, {
      boardsDir,
      now: () => now,
      responder: async () => {
        calls++;
        if (calls === 1) await new Promise<void>((r) => { release = r; });
        return { type: 'ghost', kind: 'note', title: `Answer ${calls}`, body: `Body ${calls}` };
      },
    });
    hub.agent = agent;

    // hq refused
    expect(agent.request('hq', { peerId: 'h1', prompt: 'hi' })).toEqual({ ok: false, error: 'not found', status: 404 });
    // external bot cannot mint reserved name 'ripple'
    const mintRipple = await hub.handle(new Request('http://x/api/room/physics/bots', { method: 'POST', body: '{"name":"ripple"}' }), 'physics', 'bots', { kind: 'room' });
    expect(mintRipple.status).toBe(400);

    // First ask starts asynchronously
    const r1 = agent.request('physics', { peerId: 'h1', name: 'John', prompt: 'What is open?' });
    expect(r1.ok).toBe(true);
    // Duplicate within 10s dedupes without second call
    const dup = agent.request('physics', { peerId: 'h1', name: 'John', prompt: '  what is open?! ' });
    expect(dup.ok && dup.value.status).toBe('duplicate');
    // Different prompt while in-flight gets 429 busy
    const busy = agent.request('physics', { peerId: 'h1', name: 'John', prompt: 'Second question' });
    expect(busy.ok).toBe(false);
    if (!busy.ok) expect(busy.status).toBe(429);

    // wait a tick for deferred responder to start and bind release
    for (let i = 0; i < 50 && !release; i++) await new Promise((r) => setTimeout(r, 5));
    release();
    await agent.idle();
    expect(calls).toBe(1);

    // Fill remaining 2 ghost slots -> 4th ask hits cap cleanly without calling LLM
    now += 20_000;
    await agent.ask('physics', 'Q2', 'John');
    now += 20_000;
    await agent.ask('physics', 'Q3', 'John');
    expect(hub.state('physics').ghosts.filter((g) => g.bot === 'ripple').length).toBe(3);

    now += 20_000;
    const capped = await agent.ask('physics', 'Q4', 'John');
    expect(capped).toBe('capped');
    expect(calls).toBe(3);
  });
});
