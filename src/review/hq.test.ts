import { Database } from 'bun:sqlite';
import { afterAll, describe, expect, test } from 'bun:test';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { classifyStream, collectHqSnapshot, isOwnerAction, executeHqAction, readTranscript, type HqConfig } from '../../server/hq';

const root = mkdtempSync(join(tmpdir(), 'ripple-hq-test-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));

function makeFixture(): HqConfig {
  const dir = mkdtempSync(join(root, 'case-'));
  const sessionDir = join(dir, 'session');
  const boardsDir = join(sessionDir, 'data', 'boards');
  const hermesHome = join(dir, 'hermes');
  const t3DbPath = join(dir, 't3.sqlite');
  mkdirSync(boardsDir, { recursive: true });
  mkdirSync(join(hermesHome, 'profiles', 'tek'), { recursive: true });

  writeFileSync(join(boardsDir, 'hq.json'), JSON.stringify({ v: 1, id: 'hq', name: 'Kevin · Command HQ', workspaces: [{}, {}], windows: { a: {}, b: {} } }));
  writeFileSync(join(boardsDir, 'limitless-body-twin.json'), JSON.stringify({ v: 1, id: 'limitless-body-twin', name: 'Limitless Body Twin', workspaces: [{}], windows: { a: {} } }));

  // Fixture T3 sqlite
  const t3 = new Database(t3DbPath);
  t3.exec(`
    CREATE TABLE orchestration_v2_projection_threads (thread_id TEXT, title TEXT, updated_at TEXT, archived_at TEXT, deleted_at TEXT, payload_json TEXT);
    CREATE TABLE orchestration_v2_projection_runs (thread_id TEXT, ordinal INTEGER, status TEXT);
    CREATE TABLE orchestration_v2_projection_messages (thread_id TEXT, role TEXT, search_text TEXT, payload_json TEXT, created_at TEXT);
    CREATE TABLE orchestration_v2_projection_turn_items (thread_id TEXT, type TEXT, payload_json TEXT, updated_at TEXT);
    CREATE TABLE projection_thread_pull_requests (thread_id TEXT, url TEXT, snapshot_json TEXT);
  `);
  const nowIso = new Date().toISOString();
  t3.run(
    `INSERT INTO orchestration_v2_projection_threads VALUES (?,?,?,?,?,?)`,
    'th-1',
    'Elements App UX Redesign',
    nowIso,
    null,
    null,
    JSON.stringify({ modelSelection: { model: 'gemini-4-neon' }, lineage: { parentThreadId: null } }),
  );
  t3.run(
    `INSERT INTO orchestration_v2_projection_threads VALUES (?,?,?,?,?,?)`,
    'thread:subagent:skip',
    'Subagent should be filtered out',
    nowIso,
    null,
    null,
    JSON.stringify({}),
  );
  t3.run(`INSERT INTO orchestration_v2_projection_runs VALUES (?,?,?)`, 'th-1', 1, 'running');
  t3.run(`INSERT INTO orchestration_v2_projection_messages VALUES (?,?,?,?,?)`, 'th-1', 'user', null, JSON.stringify({ text: 'Fix the liquid glass card' }), nowIso);
  t3.run(`INSERT INTO orchestration_v2_projection_turn_items VALUES (?,?,?,?)`, 'th-1', 'user_message', JSON.stringify({ text: 'Fix the liquid glass card' }), nowIso);
  t3.run(`INSERT INTO orchestration_v2_projection_turn_items VALUES (?,?,?,?)`, 'th-1', 'assistant_message', JSON.stringify({ text: 'Shipped PR #128 cleanly.' }), nowIso);
  t3.run(`INSERT INTO projection_thread_pull_requests VALUES (?,?,?)`, 'th-1', 'https://github.com/kvnloo/elements/pull/128', JSON.stringify({ state: 'open' }));
  t3.close();

  // Fixture Hermes profile state.db
  const hdb = new Database(join(hermesHome, 'profiles', 'tek', 'state.db'));
  hdb.exec(`
    CREATE TABLE sessions (id TEXT, title TEXT, source TEXT, started_at REAL, ended_at REAL, last_activity_at REAL, message_count INTEGER, hidden INTEGER, archived INTEGER);
    CREATE TABLE messages (id INTEGER PRIMARY KEY AUTOINCREMENT, session_id TEXT, role TEXT, content TEXT, timestamp REAL);
  `);
  const nowSec = Date.now() / 1000;
  hdb.run(`INSERT INTO sessions VALUES (?,?,?,?,?,?,?,?,?)`, 's-1', 'Ripple desk deployment check', 'telegram', nowSec - 600, nowSec - 300, nowSec - 300, 4, 0, 0);
  hdb.run(`INSERT INTO messages (session_id, role, content, timestamp) VALUES (?,?,?,?)`, 's-1', 'user', 'Is Ripple ready?', nowSec - 500);
  hdb.run(`INSERT INTO messages (session_id, role, content, timestamp) VALUES (?,?,?,?)`, 's-1', 'assistant', 'Ready to merge PR #25. Should I proceed?', nowSec - 300);
  hdb.close();

  // Fixture Kanban DB (WAL mode to match real Hermes kanban.db)
  const kdb = new Database(join(hermesHome, 'kanban.db'));
  kdb.exec(`PRAGMA journal_mode=WAL;
    CREATE TABLE tasks (id TEXT, title TEXT, status TEXT, assignee TEXT, priority INTEGER, created_at REAL, started_at REAL, last_heartbeat_at REAL, last_failure_error TEXT, block_kind TEXT);
    CREATE TABLE task_comments (id INTEGER PRIMARY KEY AUTOINCREMENT, task_id TEXT, body TEXT, created_at REAL);
  `);
  kdb.run(`INSERT INTO tasks VALUES (?,?,?,?,?,?,?,?,?,?)`, 't_aa11bb22', 'Approve Ripple HQ deploy', 'blocked', 'pc', 95, nowSec - 120, nowSec - 120, nowSec - 60, null, 'needs_input');
  kdb.run(`INSERT INTO task_comments (task_id, body, created_at) VALUES (?,?,?)`, 't_aa11bb22', 'Waiting on Kevin approval to deploy.', nowSec - 60);
  kdb.run(`INSERT INTO tasks VALUES (?,?,?,?,?,?,?,?,?,?)`, 't_cc33dd44', 'Run creature film render', 'running', 'director', 80, nowSec - 30, nowSec - 30, nowSec - 10, null, null);
  kdb.close();

  return { sessionDir, boardsDir, hermesHome, t3DbPath, disableExternal: true, t3BaseUrl: 'https://studio.test', t3EnvId: 'env-1' };
}

describe('Ripple HQ backend', () => {
  test('classifyStream routes Kevin product streams deterministically', () => {
    expect(classifyStream('Elements Android APK liquid glass')).toBe('elements');
    expect(classifyStream('Ripple spatial desk board switcher')).toBe('ripple');
    expect(classifyStream('Radial Atlas & z0live TV view')).toBe('z0live');
    expect(classifyStream('Limitless body twin smartscale')).toBe('limitless');
    expect(classifyStream('Dream-loop Director creature film')).toBe('director');
    expect(classifyStream('Home routing seat pacer', 'kvnloo/home')).toBe('fleet');
  });

  test('collectHqSnapshot aggregates live T3, Hermes, Kanban, and Boards accurately', () => {
    const cfg = makeFixture();
    const snap = collectHqSnapshot(cfg);
    expect(snap.v).toBe(1);
    expect(snap.threads.length).toBe(1);
    expect(snap.threads[0]!.id).toBe('th-1');
    expect(snap.threads[0]!.status).toBe('running');
    expect(snap.threads[0]!.stream).toBe('elements');
    expect(snap.threads[0]!.url).toBe('https://studio.test/env-1/th-1');
    expect(snap.hermes.length).toBe(1);
    expect(snap.hermes[0]!.waitingOnKevin).toBe(true);
    expect(snap.kanban.running.length).toBe(1);
    expect(snap.kanban.blocked.length).toBe(1);
    expect(snap.kanban.blocked[0]!.ownerAction).toBe(true);
    expect(snap.decidedAction.kind).toBe('kanban');
    expect(snap.decidedAction.taskId).toBe('t_aa11bb22');
    expect(snap.boards.map((b) => b.id)).toEqual(['hq', 'limitless-body-twin']);
  });

  test('readTranscript reads both T3 and Hermes transcripts cleanly', () => {
    const cfg = makeFixture();
    const t3 = readTranscript(cfg, { harness: 't3', id: 'th-1' });
    expect(t3.ok).toBe(true);
    if (t3.ok) expect(t3.messages.length).toBe(2);

    const hm = readTranscript(cfg, { harness: 'hermes', id: 's-1', profile: 'tek' });
    expect(hm.ok).toBe(true);
    if (hm.ok) {
      expect(hm.messages.length).toBe(2);
      expect(hm.messages[1]!.text).toContain('Should I proceed?');
    }
  });

  test('executeHqAction captures to queue and validates untrusted inputs', () => {
    const cfg = makeFixture();
    const cap = executeHqAction(cfg, { kind: 'capture', target: 'queue', line: 'Ship Elements PR #128' });
    expect(cap.ok).toBe(true);
    const snap = collectHqSnapshot(cfg);
    expect(snap.recentCaptures.length).toBe(1);
    expect(snap.recentCaptures[0]!.line).toContain('Ship Elements PR #128');

    const badTask = executeHqAction(cfg, { kind: 'kanban_unblock', taskId: '; rm -rf /', board: 'default' });
    expect(badTask.ok).toBe(false);
    const badBoard = executeHqAction(cfg, { kind: 'kanban_unblock', taskId: 't_aa11bb22', board: '../../etc' });
    expect(badBoard.ok).toBe(false);
  });

  test('degrades cleanly when local databases are absent', () => {
    const emptyDir = join(root, 'empty');
    mkdirSync(emptyDir, { recursive: true });
    const snap = collectHqSnapshot({
      sessionDir: emptyDir,
      boardsDir: emptyDir,
      t3DbPath: join(emptyDir, 'missing.sqlite'),
      hermesHome: join(emptyDir, 'missing-hermes'),
      disableExternal: true,
    });
    expect(snap.threads).toEqual([]);
    expect(snap.hermes).toEqual([]);
    expect(snap.kanban.blocked).toEqual([]);
    expect(snap.decidedAction.kind).toBe('clear');
  });
});

describe('isOwnerAction', () => {
  test('flags real owner waits', () => {
    expect(isOwnerAction('blocked', 'needs_input', 'Approve deploy', '')).toBe(true);
    expect(isOwnerAction('blocked', '', 'Merge ripple #31', 'Kevin to confirm')).toBe(true);
  });
  test('ignores CI / acceptance / already-approved / unmatched triage', () => {
    expect(isOwnerAction('blocked', '', 'Merge x', 'PR acceptance missing')).toBe(false);
    expect(isOwnerAction('blocked', 'needs_input', 'x', 'Not sent to Kevin (unmatched_triage)')).toBe(false);
    expect(isOwnerAction('blocked', '', 'Merge x', 'Kevin APPROVED, merging')).toBe(false);
    expect(isOwnerAction('running', 'needs_input', 'x', '')).toBe(false);
  });
  test('ignores every false-positive log dump seen on the live 2026-12-08 boards', () => {
    const dumps = [
      'BLOCKED: Paused by Kevin: stop all tasks',
      'Paused: Kevin said stop all tasks until further notice',
      'PR acceptance failure: contract red for Kevin',
      "You don't need to ask Kevin, proceed",
      'Kevin: no decision needed here',
      'stale_lock: worker pid 123 lost; Kevin may reclaim',
      'provider rate-limited, Kevin to confirm later',
      'quota wall hit; waiting for Kevin approval window',
      'owner admission closed; merge deferred',
      'Disk floor reached; Kevin approval needed to prune',
      "resurfaced to Kevin's Telegram",
      'KEVIN (via Neon) says go',
      'ITEM 3 DONE; Kevin may merge',
      'Review: passes; ok to merge',
      'Correction from tek: Kevin approved earlier',
    ];
    for (const d of dumps) expect({ d, v: isOwnerAction('blocked', 'needs_input', 'Merge thing', d) }).toEqual({ d, v: false });
  });
  test('a blocked card older than 48h never counts as an owner action', () => {
    expect(isOwnerAction('blocked', 'needs_input', 'Approve deploy', 'Kevin to confirm', 60)).toBe(true);
    expect(isOwnerAction('blocked', 'needs_input', 'Approve deploy', 'Kevin to confirm', 2880)).toBe(true);
    expect(isOwnerAction('blocked', 'needs_input', 'Approve deploy', 'Kevin to confirm', 2881)).toBe(false);
    expect(isOwnerAction('blocked', 'needs_input', 'Approve deploy', 'Kevin to confirm', 305 * 60)).toBe(false);
  });
});
