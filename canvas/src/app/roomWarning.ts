import type { RoomStatus } from "@kvnloo/ripple-sync/transport";

export function roomWarning(status: Pick<RoomStatus, "readOnly" | "synced"> | null): string {
  if (!status?.readOnly) return "";
  return status.synced ? "Host offline · read-only" : "Waiting for host · read-only";
}
