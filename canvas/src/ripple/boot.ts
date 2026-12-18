/**
 * Open the room a Ripple (dock or canvas) shows: one transport, one LoroDoc, one
 * `Room` for the life of the page. Switching between dock and canvas never calls
 * this again; both sizes render the same `RoomBoot`.
 *
 * Default transport: sync's `RoomSession` (Trystero P2P, host authority,
 * IndexedDB persistence). No invite secret in the link → create a room (this tab
 * is the host); `#<secret>` → join it. `t: "bc" | "mem"` selects the local
 * BroadcastChannel / in-memory transports (tests and single-machine dev only).
 */
import {
  createRoom, idbStore, joinRoom, loadOrCreateAgentIdentity, loadOrCreateIdentity, parseInvite,
  type HostAuthority, type RoomSession,
} from "@kvnloo/ripple-sync";
import type { Author } from "@kvnloo/ripple-sync/model";
import type { RoomTransport } from "@kvnloo/ripple-sync/transport";
import { createBroadcastTransport } from "../model/broadcastTransport";
import { MemoryHub } from "../model/memoryTransport";
import { MockBridge } from "../model/mockBridge";
import { ensureMeta, Room } from "../model/room";

import type { Apps } from "../apps";

export type TransportKind = "p2p" | "bc" | "mem";

export type BootOptions = {
  /** Invite link `https://…/r#<secret>` (or just `#<secret>`). Absent: create a new room. */
  roomLink?: string;
  transport?: TransportKind;
  /** bc/mem only: room id. */
  roomId?: string;
  name?: string;
  /** Local identity slot (lets two tabs of one browser be two people). bc/mem: the peerId itself. */
  peer?: string;
  /** Nostr relays for signalling. A loopback relay also drops the public STUN list. */
  relayUrls?: string[];
  turnUrl?: string;
  /** Pair a stand-in for the owner's Hermes (`?bridge=mock`). */
  bridge?: "mock";
  /** Register this tab's own Hermes as the room's agent (the Hermes plugin's server: replies land as its cards). */
  agent?: "hermes";
  /** p2p only: a server that leases hosting to any pane (the Hermes plugin), so the room outlives its creator. */
  authority?: HostAuthority;
  title?: string;
};

export type RoomBoot = {
  transport: RoomTransport;
  room: Room;
  me: Author & { color: string };
  agent?: Author;
  bridge?: MockBridge;
  /** P2P only: the live session and its invite link. */
  session?: RoomSession;
  /** `<page url>#<secret>`: the page URL (query kept, e.g. `?relay=`) plus the invite secret (CONTRACT §4). */
  inviteLink?: (pageUrl: string) => string;
  /** MCP App cards (`../apps`), attached after the room opens. */
  apps?: Apps;
};

const COLORS = ["#e5484d", "#30a46c", "#0090ff", "#f76b15", "#8e4ec6", "#12a594"];
const colorOf = (id: string) => COLORS[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORS.length];

function randomPeer(): string {
  const b = crypto.getRandomValues(new Uint8Array(12));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").slice(0, 16);
}

const isLoopback = (u: string) => /^wss?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?(\/|$)/.test(u);

export function hasSecret(link: string | undefined): boolean {
  if (!link) return false;
  try { parseInvite(link); return true; } catch { return false; }
}

export async function openRoom(o: BootOptions = {}): Promise<RoomBoot> {
  const kind = o.transport ?? "p2p";
  if (kind !== "p2p") return openLocal(kind, o);

  const store = idbStore();
  const identity = await loadOrCreateIdentity(store, o.peer ? `identity/${o.peer}` : "identity/self");
  const name = o.name ?? `Guest ${identity.peerId.slice(0, 3)}`;
  const relayUrls = o.relayUrls?.length ? o.relayUrls : undefined;
  const opts = {
    store, identity, name, color: colorOf(identity.peerId), relayUrls, turnUrl: o.turnUrl, authority: o.authority,
    // tests and private relays on this machine: host candidates only, nothing leaves the box
    ...(relayUrls && relayUrls.every(isLoopback) ? { iceServers: [] as RTCIceServer[], syncIntervalMs: 1000, persistDebounceMs: 20 } : {}),
  };
  const session = hasSecret(o.roomLink) ? await joinRoom(o.roomLink!, opts) : await createRoom(undefined, opts);
  const me = { peerId: session.peerId, kind: "human" as const, name, color: opts.color };
  let agent: Author | undefined;
  let bridge: MockBridge | undefined;
  if (o.bridge === "mock" || o.agent === "hermes") {
    const aid = await loadOrCreateAgentIdentity(store, identity, "hermes");
    session.agent(aid);
    agent = { peerId: aid.peerId, kind: "agent", ownerPeerId: session.peerId, name: `${name}'s Hermes` };
    if (o.bridge === "mock") {
      bridge = new MockBridge({ peerId: aid.peerId, name: agent.name });
      session.bridge = bridge;
    }
  }
  const room = new Room(session.getDoc());
  if (session.isHost) ensureMeta(room, me, { phase: "diverge", title: o.title ?? "Room" });
  return { transport: session, room, me, agent, bridge, session, inviteLink: (pageUrl) => `${pageUrl.split("#")[0]}#${session.secret}` };
}

async function openLocal(kind: "bc" | "mem", o: BootOptions): Promise<RoomBoot> {
  const pid = o.peer ?? randomPeer();
  const name = o.name ?? `Guest ${pid.slice(0, 3)}`;
  const me = { peerId: pid, kind: "human" as const, name, color: colorOf(pid) };
  const bridge = o.bridge === "mock" ? new MockBridge({ peerId: `${pid}-hermes`, name: `${name}'s Hermes` }) : undefined;
  const agent: Author | undefined = bridge ? { peerId: bridge.agent.peerId, kind: "agent", ownerPeerId: pid, name: bridge.agent.name } : undefined;
  const roomId = o.roomId ?? "dev";
  const self = { peerId: pid, name, color: me.color };
  const transport: RoomTransport = kind === "mem"
    ? new MemoryHub().connect(self, { roomId, bridge })
    : createBroadcastTransport({ roomId, self, bridge });
  const room = new Room(transport.getDoc());
  // give a BroadcastChannel peer a moment to send its snapshot before seeding defaults
  await new Promise((r) => setTimeout(r, kind === "mem" ? 0 : 150));
  ensureMeta(room, me, { phase: "diverge", title: o.title ?? "Room" });
  return { transport, room, me, agent, bridge };
}

/**
 * Options from a page URL (`?t=&room=&name=&peer=&relay=&turn=&bridge=&title=`, invite secret in the fragment).
 * Size: `?mode=dock|canvas`; without it, `?channel=dash` (added by Dash's `forDash`) starts docked.
 */
export function optionsFromUrl(loc: Location = location): BootOptions & { mode?: "dock" | "canvas"; channel: "dash" | "desktop"; focus?: string } {
  const q = new URLSearchParams(loc.search);
  const t = q.get("t");
  const relay = q.getAll("relay").filter(Boolean);
  return {
    transport: t === "bc" || t === "mem" ? t : "p2p",
    roomId: q.get("room") ?? undefined,
    roomLink: loc.hash.length > 1 ? loc.href : undefined,
    name: q.get("name") ?? undefined,
    peer: q.get("peer") ?? undefined,
    relayUrls: relay.length ? relay : undefined,
    turnUrl: q.get("turn") ?? undefined,
    bridge: q.get("bridge") === "mock" ? "mock" : undefined,
    title: q.get("title") ?? undefined,
    mode: q.get("mode") === "dock" ? "dock" : q.get("mode") === "canvas" ? "canvas" : q.get("channel") === "dash" ? "dock" : undefined,
    channel: q.get("channel") === "dash" ? "dash" : "desktop",
    focus: q.get("focus") ?? undefined,
  };
}
