/**
 * Physics Control Center snapshot: a normal Ripple board (`id: physics`) whose `snapshot` field holds the
 * sci-fi `physics-snapshot/1` payload. Riding the board store means ripple-sync mirrors it to GCP with
 * CAS and nothing under /api/hq/* is involved.
 */
export const PHYSICS_BOARD = 'physics';

export interface PhysicsSnapshot {
  schema: 'physics-snapshot/1';
  board: 'physics';
  atlas: { layers: string[]; items: unknown[]; links: unknown[] };
  telemetry: { climbs: Record<string, unknown>; burn: unknown; distance_to_target: unknown[] };
  decisions: unknown[];
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Returns the snapshot inside a board's JSON text, or null when absent or malformed. */
export function physicsFromBoard(text: string): PhysicsSnapshot | null {
  let b: unknown;
  try { b = JSON.parse(text); } catch { return null; }
  if (!isObj(b) || b.v !== 1 || b.id !== PHYSICS_BOARD || !isObj(b.snapshot)) return null;
  const s = b.snapshot;
  if (s.schema !== 'physics-snapshot/1' || s.board !== PHYSICS_BOARD) return null;
  if (!isObj(s.atlas) || !Array.isArray(s.atlas.items) || !Array.isArray(s.atlas.links)) return null;
  if (!isObj(s.telemetry) || !isObj(s.telemetry.climbs) || !Array.isArray(s.decisions)) return null;
  return s as unknown as PhysicsSnapshot;
}

/** Wraps a snapshot as board v1 JSON, ready for PUT /api/boards/physics. */
export function physicsBoard(s: PhysicsSnapshot): string {
  return JSON.stringify({ v: 1, id: PHYSICS_BOARD, name: 'Physics Control Center', snapshot: s });
}
