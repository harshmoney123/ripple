import { isBoard, type Board } from "../contract";
import { isPhysicsSnapshot, physicsToBoard } from "./physicsSnapshot";

/** Any known payload -> `board/1`, or null when the payload is not a board. `board/1` passes through untouched. */
export function toBoard(payload: unknown, id: string, name?: string): Board | null {
  if (isBoard(payload)) return payload;
  if (isPhysicsSnapshot(payload)) { const b = physicsToBoard(payload); return { ...b, id, title: name || b.title }; }
  return null;
}
