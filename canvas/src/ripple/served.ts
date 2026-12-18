/**
 * Ripple served by `bin/ripple-review` (server/serve.ts): one server, one token model with the
 * visual review (ripple #8). The server marks the page (`<meta name="ripple-review">`), and then:
 *
 * - Token: `web/auth.ts`, the review page's own module. `#t=<hex>` (Dash's stage link) goes to
 *   sessionStorage, leaves the address bar, and rides as a bearer header on same-origin fetches.
 *   Loopback mode has no token, and this is a no-op.
 * - Room: `GET /api/room` (a data route, so it needs the token) gives the session's invite
 *   secret and relays. With no room yet, this page creates one (this tab hosts) and registers
 *   it with `POST /api/room`. The first registration wins, and a page that loses the race joins
 *   the winner. The secret never goes in the URL. With a host lease (`BootOptions.authority`, the
 *   Hermes plugin) the page registers a fresh secret first and joins whichever one won.
 * - Events: the same `ripple.review/v1` envelopes as the review page, from the same device id
 *   (`ripple.device.<channel>`, so `dash-…` under `?channel=dash`), with the manifest's
 *   session id and the next generation for that device, POSTed in batches to `/api/events`.
 *   The agent loop reads them from `data/events.jsonl`.
 * - https: the room keys use WebCrypto, which plain-http pages off loopback do not get; such a
 *   page says so (the server writes the dock/canvas links only when it runs with TLS).
 */
import { newSecret, type HostAuthority, type HostLease } from "@kvnloo/ripple-sync";
import { Sequencer, type Envelope } from "@ripple/review/events";
import { initToken, stored } from "@ripple/web/auth";
import { openRoom, type BootOptions, type RoomBoot } from "./boot";

/** Where the page runs; tags its device id and events. `hermes`/`web`: the Hermes plugin's panes and browser tabs. */
export type Channel = "dash" | "desktop" | "hermes" | "web";

export type Served = {
  boot: RoomBoot;
  channel: Channel;
  device: string;
  sequencer: Sequencer;
  /** Queue a Ripple event for the server's event store (batched; retried until stored). */
  post(e: Envelope): void;
};

export function servedByReview(doc: Document = document): boolean {
  return !!doc.querySelector('meta[name="ripple-review"]');
}

export function channelOf(search: string): Channel {
  const c = new URLSearchParams(search).get("channel");
  return c === "dash" || c === "hermes" || c === "web" ? c : "desktop";
}

type RoomInfo = { secret: string | null; relay: string[] };

async function getJson<T>(path: string): Promise<T> {
  const r = await fetch(path);
  if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`);
  return (await r.json()) as T;
}

const writeHeaders = { "content-type": "application/json", "x-ripple": "1" };

/**
 * A host lease and snapshot store on a Ripple server (server/serve.ts or the Hermes plugin's
 * plugin/canvas_server.py): `POST /api/host/claim|beat` and `GET|PUT /api/snapshot`. `baseUrl`
 * is "" for same-origin pages; `token` is sent as a bearer header (never in a URL) when given.
 * Same-origin pages that ran `initToken()` already carry the token on every fetch.
 */
export function serverAuthority(baseUrl = "", token = ""): HostAuthority {
  const base = baseUrl.replace(/\/+$/, "");
  const auth: Record<string, string> = token ? { authorization: `Bearer ${token}` } : {};
  const lease = async (path: string, body: unknown): Promise<HostLease> => {
    const r = await fetch(`${base}${path}`, { method: "POST", headers: { ...writeHeaders, ...auth }, body: JSON.stringify(body) });
    // 409 is a fenced answer (another holder): it still carries the lease as the server sees it.
    if (r.status === 409) {
      const b = (await r.json().catch(() => null)) as Partial<HostLease> | null;
      return { granted: false, hostPeerId: b?.hostPeerId ?? null, epoch: b?.epoch ?? -1, leaseUntil: b?.leaseUntil ?? 0 };
    }
    if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`);
    return (await r.json()) as HostLease;
  };
  return {
    claim: (peerId) => lease("/api/host/claim", { peerId }),
    beat: (peerId, epoch) => lease("/api/host/beat", { peerId, epoch }),
    async getSnapshot() {
      const r = await fetch(`${base}/api/snapshot`, { headers: auth });
      if (r.status === 204) return null;
      if (!r.ok) throw new Error(`/api/snapshot: HTTP ${r.status}`);
      return new Uint8Array(await r.arrayBuffer());
    },
    async putSnapshot(peerId, epoch, snapshot, keepalive) {
      const r = await fetch(`${base}/api/snapshot?peerId=${encodeURIComponent(peerId)}&epoch=${epoch}`, {
        method: "PUT", headers: { "x-ripple": "1", "content-type": "application/octet-stream", ...auth },
        body: new Blob([snapshot as BlobPart]),
        keepalive: !!keepalive && snapshot.byteLength < 60_000, // browsers cap keepalive bodies at 64 KiB
      });
      if (r.status === 409) return false;
      if (!r.ok) throw new Error(`/api/snapshot: HTTP ${r.status}`);
      return true;
    },
  };
}

export async function openServed(o: BootOptions): Promise<Served> {
  initToken();
  // Room keys and peer identity use WebCrypto, which plain-http pages off loopback do not get.
  if (!globalThis.isSecureContext || !globalThis.crypto?.subtle)
    throw new Error("the canvas needs https here (plain http on the tailnet is not a secure context): start bin/ripple-review with --tls-cert/--tls-key, e.g. from `tailscale cert`");
  const channel = channelOf(location.search);
  const device = stored(`ripple.device.${channel}`, () => `${channel}-${Math.random().toString(36).slice(2, 8)}`);
  const [manifest, prior, room] = await Promise.all([
    getJson<{ session_id: string }>("/manifest.json"),
    getJson<Envelope[]>("/api/events"),
    getJson<RoomInfo>("/api/room"),
  ]);
  const generation = prior.filter((e) => e.source_device === device).reduce((g, e) => Math.max(g, e.generation), 0) + 1;
  const sequencer = new Sequencer(manifest.session_id, device, generation);

  const opts: BootOptions = { ...o, relayUrls: o.relayUrls ?? (room.relay.length ? room.relay : undefined) };
  const register = async (secret: string) => {
    const r = await fetch("/api/room", { method: "POST", headers: writeHeaders, body: JSON.stringify({ secret }) });
    const won = (await r.json().catch(() => null)) as { secret?: string } | null;
    if (!r.ok || !won?.secret) throw new Error(`could not register the room: HTTP ${r.status}`);
    return won.secret;
  };
  // With a host lease the server decides who hosts, so register first and every page joins one room.
  const secret = room.secret ?? (o.authority ? await register(newSecret()) : null);
  let boot = await openRoom({ ...opts, roomLink: secret ? `#${secret}` : undefined });
  if (!secret && boot.session) {
    const won = await register(boot.session.secret);
    if (won !== boot.session.secret) {
      boot.session.close(); // another page registered first: join that room instead
      boot = await openRoom({ ...opts, roomLink: `#${won}` });
    }
  }
  // Sharing happens through the server's stage links (they carry the token), not an invite secret.
  boot = { ...boot, inviteLink: undefined };

  const outbox: Envelope[] = [];
  let timer = 0;
  const flush = async () => {
    timer = 0;
    if (!outbox.length) return;
    const batch = outbox.splice(0, outbox.length);
    try {
      const r = await fetch("/api/events", { method: "POST", headers: writeHeaders, body: JSON.stringify(batch) });
      if (!r.ok) throw new Error(String(r.status));
    } catch {
      outbox.unshift(...batch); // the server dedupes by (session, device, generation, sequence)
      timer = window.setTimeout(() => void flush(), 1500);
    }
  };
  const post = (e: Envelope) => {
    outbox.push(e);
    if (!timer) timer = window.setTimeout(() => void flush(), 250);
  };
  return { boot, channel, device, sequencer, post };
}
