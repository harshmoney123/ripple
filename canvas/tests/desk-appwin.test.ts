import { describe, expect, it } from "vitest";
import { LocalAppRoom } from "../src/desk/appwin";

describe("Desk ephemeral-ui AppWindow room", () => {
  it("stores content-addressed HTML blobs, cards, and calls in memory", async () => {
    const room = new LocalAppRoom();
    const bytes = new TextEncoder().encode("<!doctype html><div>ephemeral-ui</div>");
    const blob = await room.putBlob(bytes, "text/html");
    expect(blob.size).toBe(bytes.byteLength);
    expect(blob.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(await room.getBlob(blob)).toEqual(bytes);

    let changes = 0;
    const stop = room.onChange(() => {
      changes += 1;
    });
    room.putCard({
      id: "app-counter",
      type: "app",
      x: 0,
      y: 0,
      w: 480,
      h: 360,
      createdAt: 0,
      rev: 1,
      state: "live",
      author: { peerId: "desk", kind: "human", name: "desk" },
      data: {
        title: "Counter",
        source: "ephemeral-ui",
        app: { id: "counter", kind: "ephemeral-ui" },
        html: blob,
        csp: {},
        tools: [],
        runsOn: { peerId: "desk", name: "desk", machine: "this desk" },
        calls: [],
      },
    });
    stop();

    expect(changes).toBe(1);
    expect(room.cards()).toHaveLength(1);
    expect(room.card("app-counter")?.data.source).toBe("ephemeral-ui");
  });
});
