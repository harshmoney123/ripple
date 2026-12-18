import { useEffect, useMemo, useState } from "react";
import type { AppBlobRef, AppCall, AppCard } from "@kvnloo/ripple-sync/model";
import { AppCardNode } from "../../../apps-host/src/AppCardNode.tsx";
import type { AppRoom, Viewer } from "../../../apps-host/src/types.ts";

/**
 * An `app` window: MCP Apps (SEP-1865) and ephemeral-ui cards as desk windows, rendered by apps-host's own `AppCardNode`.
 * The desk has no P2P room, so the room here is in memory: it holds the card and its HTML blob. Calls need the
 * owner's machine (`hermes ripple open` serves `/ripple-config.json` with a sandbox origin and a bridge); with no
 * sandbox origin the window says so instead of faking a view. The View never runs on the desk's own origin.
 */
const VIEWER: Viewer = { peerId: "desk", ownerPeerId: "desk", name: "desk", device: "desk", role: "room" };

export class LocalAppRoom implements AppRoom {
  readonly viewer = VIEWER;
  private cardMap = new Map<string, AppCard>();
  private callMap = new Map<string, AppCall>();
  private blobs = new Map<string, Uint8Array>();
  private subs = new Set<() => void>();
  private callSubs = new Set<(c: AppCall) => void>();

  cards() { return [...this.cardMap.values()]; }
  card(id: string) { return this.cardMap.get(id); }
  onChange(h: () => void) { this.subs.add(h); return () => { this.subs.delete(h); }; }
  putCard(c: AppCard) { this.cardMap.set(c.id, c); this.subs.forEach((f) => f()); }
  async getBlob(ref: AppBlobRef) {
    const b = this.blobs.get(ref.sha256);
    if (!b) throw new Error("blob not in this room");
    return b;
  }
  async putBlob(bytes: Uint8Array, mime: string): Promise<AppBlobRef> {
    const d = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
    const sha256 = [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, "0")).join("");
    this.blobs.set(sha256, bytes);
    return { sha256, size: bytes.length, mime };
  }
  calls() { return [...this.callMap.values()]; }
  call(id: string) { return this.callMap.get(id); }
  onCall(h: (c: AppCall) => void) { this.callSubs.add(h); return () => { this.callSubs.delete(h); }; }
  putCall(c: AppCall) { this.callMap.set(c.id, c); this.callSubs.forEach((f) => f(c)); this.subs.forEach((f) => f()); }
}

/** The one built-in app: a counter, as ephemeral-ui (pure HTML, no tools), so the window kind is demonstrable anywhere. */
const COUNTER_HTML = `<!doctype html><meta charset=utf-8><body style="margin:0;font:15px system-ui;background:#10151b;color:#d7dde5;display:grid;place-items:center;height:100vh">
<div style="text-align:center"><div id=n style="font-size:56px;font-weight:700">0</div><button id=b style="font:inherit;padding:8px 18px;border-radius:8px;border:1px solid #4a7bd0;background:#27406f;color:inherit">+1</button><p style="opacity:.6">ephemeral-ui app window</p></div>
<script>let n=0;b.onclick=()=>{n++;document.getElementById("n").textContent=n}</script>`;

async function fixture(room: LocalAppRoom, id: string): Promise<AppCard> {
  const html = await room.putBlob(new TextEncoder().encode(COUNTER_HTML), "text/html");
  return {
    id, type: "app", x: 0, y: 0, w: 480, h: 360, createdAt: 0, rev: 1, state: "live",
    author: { peerId: "desk", kind: "human", name: "desk" },
    data: { title: "Counter", source: "ephemeral-ui", app: { id: "counter", kind: "ephemeral-ui" }, html, csp: {}, tools: [], runsOn: { peerId: "desk", name: "desk", machine: "this desk" }, calls: [] },
  };
}

let sandbox: Promise<string | undefined> | undefined;
/** `/ripple-config.json`: only a page served by its owner's `hermes ripple open` has a sandbox origin. */
export const sandboxOrigin = (): Promise<string | undefined> =>
  (sandbox ??= fetch("/ripple-config.json").then((r) => (r.ok ? r.json() : {}), () => ({})).then((c: { sandboxOrigin?: string }) => c.sandboxOrigin));

export function AppWindow({ app, title }: { app: string; title: string }) {
  const room = useMemo(() => new LocalAppRoom(), []);
  const [card, setCard] = useState<AppCard>();
  const [origin, setOrigin] = useState<string | null | undefined>(undefined);
  useEffect(() => { void fixture(room, `app-${app}`).then((c) => { room.putCard(c); setCard(c); }); }, [room, app]);
  useEffect(() => { void sandboxOrigin().then((o) => setOrigin(o ?? null)); }, []);
  return (
    <div className="dk-app" data-testid={`app-${app}`} data-sandbox={origin ? "ready" : origin === null ? "none" : "probing"} data-scroll>
      {card && origin ? <AppCardNode card={card} room={room} sandboxOrigin={origin} />
        : <div className="dk-note"><b>{title}</b><br />{origin === null ? "This app runs in a sandbox on a separate origin. Open the desk with `hermes ripple open` to get one; static hosts have none." : "…"}</div>}
    </div>
  );
}
