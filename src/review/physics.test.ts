import { describe, expect, test } from 'bun:test';
import { physicsBoard, physicsFromBoard, type PhysicsSnapshot } from './physics';

const snap: PhysicsSnapshot = {
  schema: 'physics-snapshot/1', board: 'physics',
  atlas: { layers: ['crm', 'project'], items: [], links: [] },
  telemetry: { climbs: { vqcc: {} }, burn: {}, distance_to_target: [] },
  decisions: [],
};

describe('physics board', () => {
  test('round-trips and fits the board id and size rules', () => {
    const text = physicsBoard(snap);
    expect(physicsFromBoard(text)).toEqual(snap);
    expect(text.length).toBeLessThan(1 << 20);
  });
  test('rejects other boards, other schemas and junk', () => {
    expect(physicsFromBoard('nope')).toBeNull();
    expect(physicsFromBoard(JSON.stringify({ v: 1, id: 'other', snapshot: snap }))).toBeNull();
    expect(physicsFromBoard(JSON.stringify({ v: 1, id: 'physics', snapshot: { ...snap, schema: 'x' } }))).toBeNull();
    expect(physicsFromBoard(JSON.stringify({ v: 1, id: 'physics' }))).toBeNull();
  });
});
