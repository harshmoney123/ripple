import { expect, it } from "vitest";
import { createRoom, joinRoom, memoryHub, memoryStore } from "@kvnloo/ripple-sync";
import { roomWarning } from "../src/app/roomWarning";

it("distinguishes initial sync from disconnection and clears the warning on host return", async () => {
  const hub = memoryHub();
  const net = async () => hub.join();
  const store = memoryStore();
  const host = await createRoom(undefined, { store, net });
  const link = host.link("https://ripple.example");
  const guest = await joinRoom(link, { net, store: memoryStore() });
  let again: typeof host | undefined;
  let message = "";
  const off = guest.onStatus((s) => { message = roomWarning(s); });
  try {
    expect(roomWarning({ readOnly: true, synced: false })).toBe("Waiting for host · read-only");
    await expect.poll(() => guest.readOnly).toBe(false);
    await host.leave();
    await expect.poll(() => message).toBe("Host offline · read-only");
    again = await joinRoom(link, { store, net });
    await expect.poll(() => message).toBe("");
    expect(guest.readOnly).toBe(false);
  } finally {
    off();
    await guest.leave();
    await again?.leave();
    if (!again) await host.leave();
  }
});
