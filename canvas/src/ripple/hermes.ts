/**
 * Ripple hosted by the Hermes plugin (plugin/canvas_server.py marks the page
 * `<meta name="ripple-host" content="hermes">`). One room, any number of panes:
 *
 * - talk(text): the owner's typed or spoken turn. It lands on the canvas as the owner's text
 *   card and goes to `POST /api/turn`; the plugin sends it to the Hermes session on screen.
 * - replies: `GET /api/agent?after=<seq>`, polled. Each reply is written as a ghost card from
 *   the owner's Hermes (CONTRACT §2: agents create ghosts only, host-checked) and then accepted
 *   by this tab, because the owner asked for it. Every open pane may write it: the card id is the
 *   reply's seq (`te-hermes-<seq>`), a key in the room's map, so concurrent writes converge on one
 *   card. `meta.agentSeq` records the last reply placed, in the doc itself, so a reload, a new
 *   pane or a new host only places newer replies (a removed card is not brought back).
 * - host lease (`hermesAuthority`): the plugin's `/api/host/*` and `/api/snapshot` routes let any
 *   pane host the room, so it stays writable after the pane that created it closes.
 * - The framing host (../host/protocol.ts) hears `{ripple: "close"}` (Esc) and
 *   `{ripple: "resolved"}` (a declare or gate from the dock), and closes an ephemeral widget.
 */
import type { HostAuthority } from "@kvnloo/ripple-sync";
import { serverAuthority } from "./served";
import type { Card } from "@kvnloo/ripple-sync/model";
import { ask, onHost } from "../host/frame";
import { agentWrite } from "../model/agentWrite";
import type { RoomBoot } from "./boot";

export function hostedByHermes(doc: Document = document): boolean {
  return doc.querySelector('meta[name="ripple-host"]')?.getAttribute("content") === "hermes";
}

type Reply = { seq: number; text: string; turn: string | null };
const write = { "content-type": "application/json", "x-ripple": "1" };
const W = 320;
const GAP = 24;

/** Text cards grow with their text (no auto-height in the canvas yet). */
const heightOf = (text: string) => Math.min(480, 56 + 20 * Math.ceil(text.length / 38));

/** Below everything on the board, at its left edge: talk reads top to bottom. */
function nextRow(cards: ReadonlyMap<string, Card>): { x: number; y: number } {
  let x = Infinity, y = 0;
  for (const c of cards.values()) {
    if (c.state === "ghost" || c.parentId) continue;
    x = Math.min(x, c.x);
    y = Math.max(y, c.y + c.h + GAP);
  }
  return { x: Number.isFinite(x) ? x : 0, y };
}

/** The plugin's host lease and snapshot store (plugin/canvas_server.py). Bearer token: web/auth.ts. */
export function hermesAuthority(): HostAuthority {
  return serverAuthority("");
}

export type HermesLink = { talk(text: string): Promise<void>; stop(): void };

export function linkHermes(boot: RoomBoot, channel: string): HermesLink {
  const { room, transport, me, agent } = boot;
  let busy = false;
  const placed = () => room.meta().agentSeq ?? -1;
  // A hidden pane (host said so: tab away, zone minimized) stops polling; any other open pane on
  // the doc still places replies, and this one catches up from `agentSeq` when it shows again.
  let hidden = false;
  const offHost = onHost((m) => { if (m.ripple === "visible") { hidden = !m.on; if (m.on) void poll(); } });
  const place = async (r: Reply) => {
    const id = `te-hermes-${r.seq}`;
    if (!room.card(id)) {
      const turn = r.turn ? room.card(`te-turn-${r.turn}`) : undefined;
      const at = turn ? { x: turn.x + turn.w + GAP, y: turn.y } : nextRow(room.cards());
      await agentWrite(room, transport, agent!, (rm) => rm.create(agent!, {
        id, type: "text", ...at, w: W, h: heightOf(r.text), state: "ghost", data: { text: r.text },
      }));
      room.accept(me, id);
    }
    if (r.seq > placed()) room.setMeta(me, "agentSeq", r.seq);
  };
  const poll = async () => {
    // Writing a reply needs a host; while there is none (a takeover in progress) replies wait.
    if (busy || hidden || !agent || transport.readOnly) return;
    busy = true;
    try {
      const res = await fetch(`/api/agent?after=${placed()}`);
      if (!res.ok) return;
      const { items } = (await res.json()) as { items: Reply[] };
      for (const r of items) {
        if (r.seq <= placed()) continue; // another pane placed it meanwhile
        try { await place(r); } catch (e) { console.warn("ripple: reply not placed, retrying", e); break; }
      }
    } catch { /* server restarting: next tick */ } finally { busy = false; }
  };
  void poll();
  const timer = window.setInterval(() => void poll(), 1000);

  const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") ask({ ripple: "close" }); };
  window.addEventListener("keydown", onKey);

  return {
    async talk(text: string) {
      const turn = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      room.create(me, { id: `te-turn-${turn}`, type: "text", ...nextRow(room.cards()), w: W, h: heightOf(text), data: { text } });
      const r = await fetch("/api/turn", { method: "POST", headers: write, body: JSON.stringify({ id: turn, text, channel }) });
      if (!r.ok) throw new Error(`could not reach Hermes: HTTP ${r.status}`);
    },
    stop() { window.clearInterval(timer); window.removeEventListener("keydown", onKey); offHost(); },
  };
}
