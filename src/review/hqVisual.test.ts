import { Database } from 'bun:sqlite';
import { describe, expect, it } from 'bun:test';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { artifactSources, ciFromRollup, jpegSize, newestImage, parsePrVisual, readKanbanPulse, readT3Pulse } from '../../server/hqVisual';

describe('hqVisual', () => {
  it('maps the CI rollup to a light', () => {
    expect(ciFromRollup('SUCCESS')).toBe('pass');
    expect(ciFromRollup('FAILURE')).toBe('fail');
    expect(ciFromRollup('ERROR')).toBe('fail');
    expect(ciFromRollup('PENDING')).toBe('pending');
    expect(ciFromRollup(null)).toBe('none');
  });

  it('parses a GraphQL PR into diff shape + verdict facts', () => {
    const v = parsePrVisual({
      url: 'u', additions: 12, deletions: 3, changedFiles: 2, reviewDecision: null, mergeable: 'MERGEABLE',
      files: { nodes: [{ path: 'a.ts', additions: 10, deletions: 1 }, { path: 'b.ts', additions: 2, deletions: 2 }] },
      commits: { nodes: [{ commit: { statusCheckRollup: { state: 'SUCCESS' } } }] },
    });
    expect(v).toEqual({ additions: 12, deletions: 3, changedFiles: 2, files: [{ path: 'a.ts', additions: 10, deletions: 1 }, { path: 'b.ts', additions: 2, deletions: 2 }], ci: 'pass', reviewDecision: '', mergeable: 'MERGEABLE' });
    expect(parsePrVisual({ url: 'u' }).ci).toBe('none');
  });

  it('reads a T3 plan as milestone pills and the newest action as the pulse', () => {
    const db = new Database(':memory:');
    db.run('CREATE TABLE orchestration_v2_projection_turn_items (thread_id TEXT, type TEXT, payload_json TEXT)');
    const ins = db.prepare('INSERT INTO orchestration_v2_projection_turn_items VALUES (?,?,?)');
    ins.run('t1', 'dynamic_tool', JSON.stringify({ toolName: 'update_steps', input: { steps: [{ title: 'read code', status: 'done' }, { title: 'write stage', status: 'in_progress' }] } }));
    ins.run('t1', 'file_change', JSON.stringify({ fileName: '/x/canvas/src/desk/attention/Stage.tsx' }));
    const p = readT3Pulse(db, 't1')!;
    expect(p.pulse).toBe('edit Stage.tsx');
    expect(p.milestones).toEqual([{ label: 'read code', done: true }, { label: 'write stage', done: false }]);
    expect(readT3Pulse(db, 'nope')).toBeUndefined();
  });

  it('reads kanban events as a trail with the latest heartbeat note as the pulse', () => {
    const db = new Database(':memory:');
    db.run('CREATE TABLE task_events (id INTEGER PRIMARY KEY, task_id TEXT, kind TEXT, payload TEXT)');
    const ins = db.prepare('INSERT INTO task_events (task_id, kind, payload) VALUES (?,?,?)');
    ins.run('t', 'claimed', null);
    ins.run('t', 'spawned', null);
    ins.run('t', 'heartbeat', JSON.stringify({ note: 'rendering frames' }));
    ins.run('t', 'commented', null);
    const p = readKanbanPulse(db, 't')!;
    expect(p.pulse).toBe('rendering frames');
    expect(p.milestones.map((m) => m.label)).toEqual(['claimed', 'spawned', 'heartbeat', 'comment']);
    expect(p.milestones.at(-1)!.done).toBe(false);
  });

  it('finds the newest image and parses JPEG size', () => {
    const d = mkdtempSync(join(tmpdir(), 'hqv-'));
    writeFileSync(join(d, 'old.png'), Buffer.alloc(4096));
    writeFileSync(join(d, 'notes.txt'), Buffer.alloc(4096));
    expect(newestImage(d)!.path.endsWith('old.png')).toBe(true);
    // minimal SOF0 header: FFD8, FFC0 len=17, precision 8, h=480, w=640
    const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x01, 0xe0, 0x02, 0x80, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(jpegSize(jpg)).toEqual({ w: 640, h: 480 });
  });

  it('artifact sources come from env when set', () => {
    expect(artifactSources('/s', 'render:Render frames=/r;mirror:Taku mirror=/m;bogus')).toEqual([
      { kind: 'render', title: 'Render frames', dir: '/r' },
      { kind: 'mirror', title: 'Taku mirror', dir: '/m' },
    ]);
    expect(artifactSources('/s', undefined)[0]!.dir).toBe('/s/media');
  });
});
