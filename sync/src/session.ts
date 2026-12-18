/**
 * RoomSession: one joined room. Loro doc sync over Trystero, host authority and
 * persistence, read-only when the host is gone, presence, blobs, agent path.
 * With a HostAuthority (the Hermes plugin), hosting is a fenced lease: when the host goes
 * away, a guest takes the lease over and hosts from the snapshot the authority kept.
 *
 * Wire protocol (all actions on the one Trystero room, CONTRACT §4):
 *  hello    JSON  {v, tid, pub, host, agents: AgentCert[], sig}   identity handshake, per connection
 *  doc      bytes + metadata {k: "u"|"snap", pub, sig}            Loro update / host snapshot, signed by a human key
 *  sync     JSON  {vv, reply}                                      version-vector anti-entropy (reconnect/resync)
 *  agentup  request: bytes + {cert, sig} -> {ok, reason?}          agent update, sent only to the host
 *  appup    request: bytes + {pub, sig} -> {ok, reason?}           a human's app card / call write, only to the host
 *                                                                 (v2 rules, docs/APPS.md §3; peers drop any other
 *                                                                 update that changes appCards/appCalls)
 *  presence JSON  Presence                                         not in the doc
 *  blobq    request {sha} -> {has}                                 blob holder discovery
 *  blobc    request {sha, i} -> bytes                              one 64 KiB chunk
 */
import { LoroDoc, VersionVector } from 'loro-crdt'
import { concatBytes, fromB64u, toB64u, utf8 } from './b64'
import { BlobStore, fetchBlob, type BlobNet } from './blobs'
import {
  loadOrCreateIdentity, peerIdFromPub, verify, verifyAgentCert,
  type AgentCert, type AgentIdentity, type HumanIdentity,
} from './identity'
import { APP_ID, deriveRoomKeys, inviteLink, newSecret, parseInvite, type RoomKeys } from './invite'
import type { Author, BlobRef, Presence } from './model'
import { trysteroNet, type Json, type Net } from './net'
import { checkAgentUpdate, checkAppUpdate, touchesApps } from './rules'
import { defaultStore, type KV } from './store'
import type { AgentVerdict, BridgeClient, RoomStatus, RoomTransport } from './transport'
import { fetchIceServers } from './turn'

export type RoomOptions = {
  store?: KV
  identity?: HumanIdentity
  /** Nostr relays for signalling (default: Trystero's public list). */
  relayUrls?: string[]
  /** Override the default public STUN list. */
  iceServers?: RTCIceServer[]
  /** Base URL of turn-worker; when set, TURN servers are fetched and appended. */
  turnUrl?: string
  /** "relay" forces TURN-only ICE. Default: direct first, TURN fallback. */
  iceTransportPolicy?: RTCIceTransportPolicy
  /** Inject a network (tests). Default: Trystero Nostr strategy. */
  net?: (keys: RoomKeys) => Promise<Net>
  name?: string
  color?: string
  persistDebounceMs?: number
  /** Guest -> host version-vector check interval (ms). 0 disables. */
  syncIntervalMs?: number
  /** Host only: called with every persisted snapshot (optional bridge `persist`, §4). */
  onPersist?: (snapshot: Uint8Array) => void
  /**
   * A server every pane of this room shares (the Hermes plugin). With it, hosting is a lease
   * instead of "whoever created the room": any pane may take over once the host is gone, starting
   * from the snapshot the host kept uploading. Without it (invite rooms), the creator hosts.
   */
  authority?: HostAuthority
  /** With `authority`: how often the host renews its lease and a hostless guest tries to claim it (ms). */
  leaseBeatMs?: number
}

/** The host lease as the authority sees it: `epoch` changes with each new holder. */
export type HostLease = { granted: boolean; hostPeerId: string | null; epoch: number; leaseUntil: number }

export interface HostAuthority {
  /** Granted when nobody holds the lease, it lapsed, or `peerId` already holds it. */
  claim(peerId: string): Promise<HostLease>
  /** Renew; refused once another peer holds the lease (a new epoch). */
  beat(peerId: string, epoch: number): Promise<HostLease>
  /** The last snapshot a host uploaded, or null. */
  getSnapshot(): Promise<Uint8Array | null>
  /** Store the room's snapshot; false once `epoch` is no longer current. `keepalive`: the page is going away. */
  putSnapshot(peerId: string, epoch: number, snapshot: Uint8Array, keepalive?: boolean): Promise<boolean>
}

export type { AgentVerdict }
export type AgentRejection = { agentPeerId: string; ownerPeerId: string; reason: string; at: number }

type PeerInfo = { tid: string; peerId: string; pub: string; host: boolean; agents: Set<string> }
type HostRecord = { hostPeerId: string; snapshot: Uint8Array; at: number }
type HelloMsg = { v: 0; tid: string; pub: string; host: boolean; agents: AgentCert[]; sig: string }

const DOC_DOMAIN = 'hermes-room/doc/v0'
const AGENT_DOMAIN = 'hermes-room/agent-update/v0'
const HELLO_DOMAIN = 'hermes-room/hello/v0'
const APP_DOMAIN = 'hermes-room/app-update/v0'
const MAX_INTENT_BYTES = 8 * 1024

const hostKey = (roomId: string) => `room/${roomId}/host`
const pinKey = (roomId: string) => `room/${roomId}/pin`

/** With an authority: the host uploads its snapshot at most this often (and once more on pagehide). */
const UPLOAD_MS = 2000

const PALETTE = ['#e8590c', '#1c7ed6', '#2f9e44', '#ae3ec9', '#f08c00', '#0c8599', '#e03131']

export async function createRoom(secret?: string, opts: RoomOptions = {}): Promise<RoomSession> {
  return RoomSession.open(secret ?? newSecret(), true, opts)
}

export async function joinRoom(link: string, opts: RoomOptions = {}): Promise<RoomSession> {
  return RoomSession.open(parseInvite(link), false, opts)
}

export class RoomSession implements RoomTransport {
  readonly doc = new LoroDoc()
  readonly blobs: BlobStore
  /** The tab's own owner's Hermes, when paired (CONTRACT §5); set by the page. */
  bridge?: BridgeClient
  private peers = new Map<string, PeerInfo>()
  private hostTid: string | null = null
  private synced: boolean
  private presences = new Map<string, { p: Presence; tid: string }>()
  /** agent presence that arrived before the hello carrying its certificate was verified (key: tid|agentPeerId) */
  private pendingAgentPresence = new Map<string, Presence>()
  private me: Presence
  /** presence records of this tab's own agents (published through this tab) */
  private ownAgents = new Map<string, Presence>()
  private agents = new Map<string, AgentIdentity>()
  private statusCbs = new Set<(s: RoomStatus) => void>()
  private presenceCbs = new Set<(p: Presence[]) => void>()
  private rejectCbs = new Set<(r: AgentRejection) => void>()
  private inflight = new Map<string, Promise<Uint8Array>>()
  private persistTimer: ReturnType<typeof setTimeout> | null = null
  private presenceTimer: ReturnType<typeof setTimeout> | null = null
  private syncTimer: ReturnType<typeof setInterval> | null = null
  private cleanups: (() => void)[] = []
  private closed = false
  private lastStatus = ''
  private ch!: ReturnType<RoomSession['channels']>
  /** With an authority: the lease term this tab hosts under (fences its beats and uploads). */
  private epoch = 0
  private leaseTimer: ReturnType<typeof setInterval> | null = null
  private leaseBusy = false
  private uploadTimer: ReturnType<typeof setTimeout> | null = null
  private lastUpload = 0
  /** The last snapshot we turned down (we hosted, or it came from a peer we had not pinned yet). */
  private heldSnap: { bytes: Uint8Array; from: string; signer: string } | null = null

  private constructor(
    readonly keys: RoomKeys,
    readonly identity: HumanIdentity,
    private host: boolean,
    private hostPeerId: string | null,
    private store: KV,
    private net: Net,
    private opts: RoomOptions,
  ) {
    this.blobs = new BlobStore(store)
    this.synced = host
    this.me = {
      peerId: identity.peerId, kind: 'human', name: opts.name ?? identity.peerId.slice(0, 6),
      color: opts.color ?? PALETTE[identity.peerId.charCodeAt(0) % PALETTE.length],
      cursor: null, selection: [], viewport: null, status: { text: '' }, headsDown: false,
    }
  }

  static async open(secret: string, create: boolean, opts: RoomOptions): Promise<RoomSession> {
    const keys = await deriveRoomKeys(secret)
    const store = opts.store ?? defaultStore()
    const identity = opts.identity ?? (await loadOrCreateIdentity(store))
    const saved = await store.get<HostRecord>(hostKey(keys.roomId))
    const lease = opts.authority ? await opts.authority.claim(identity.peerId) : null
    const isHost = lease ? lease.granted : create || saved?.hostPeerId === identity.peerId
    const pin = isHost ? identity.peerId : lease ? lease.hostPeerId : ((await store.get<string>(pinKey(keys.roomId))) ?? null)
    // A leased host starts from the authority's snapshot (this browser's own copy only if it has none).
    const start = !isHost ? undefined
      : lease ? ((await opts.authority!.getSnapshot().catch(() => null)) ?? saved?.snapshot)
      : saved?.hostPeerId === identity.peerId ? saved.snapshot : undefined
    let net: Net
    if (opts.net) net = await opts.net(keys)
    else {
      const turnServers = opts.turnUrl ? await fetchIceServers(opts.turnUrl, keys.roomId) : []
      net = await trysteroNet({ appId: APP_ID, roomId: keys.roomId, password: keys.password, relayUrls: opts.relayUrls, iceServers: opts.iceServers, turnServers, iceTransportPolicy: opts.iceTransportPolicy })
    }
    const s = new RoomSession(keys, identity, isHost, pin, store, net, opts)
    if (isHost) {
      s.epoch = lease?.epoch ?? 0
      if (start) s.safeImport(start)
      s.markHost()
      await s.persistNow()
    } else {
      s.doc.detach() // read-only until the host's snapshot arrives
    }
    s.start()
    return s
  }

  // ---- RoomTransport ---------------------------------------------------------------------------
  get isHost() { return this.host }
  get roomId() { return this.keys.roomId }
  get peerId() { return this.identity.peerId }
  get secret() { return this.keys.secret }
  get readOnly() { return !this.isHost && !(this.hostTid && this.synced) }
  get self() { return { peerId: this.peerId, name: this.me.name, color: this.me.color } }
  getDoc() { return this.doc }
  close() { void this.leave() }
  link(origin: string) { return inviteLink(origin, this.keys.secret) }
  getNet() { return this.net }

  status(): RoomStatus {
    return {
      roomId: this.roomId, peerId: this.peerId, isHost: this.isHost, readOnly: this.readOnly,
      hostPresent: this.isHost || !!this.hostTid, hostPeerId: this.hostPeerId,
      peers: this.peers.size, synced: this.synced,
    }
  }

  onStatus(cb: (s: RoomStatus) => void) { this.statusCbs.add(cb); cb(this.status()); return () => { this.statusCbs.delete(cb) } }
  onPresence(cb: (p: Presence[]) => void) { this.presenceCbs.add(cb); cb(this.presenceList()); return () => { this.presenceCbs.delete(cb) } }
  /** Host only: agent updates the host refused, with the rule that failed. */
  onAgentReject(cb: (r: AgentRejection) => void) { this.rejectCbs.add(cb); return () => { this.rejectCbs.delete(cb) } }

  /** Merge into and broadcast our presence; a record for one of our own agents (`p.peerId`) goes out as that agent's. */
  setPresence(p: Partial<Presence>) {
    if (p.peerId !== undefined && p.peerId !== this.peerId) {
      if (this.agents.has(p.peerId)) this.setAgentPresence(p.peerId, p)
      return
    }
    Object.assign(this.me, p, { peerId: this.peerId, kind: 'human' })
    this.emitPresence()
    if (this.presenceTimer) return
    this.presenceTimer = setTimeout(() => { this.presenceTimer = null; this.sendPresence(this.me) }, 16)
  }

  putBlob(bytes: Uint8Array, mime: string): Promise<BlobRef> { return this.blobs.put(bytes, mime) }

  getBlob(ref: BlobRef, onProgress?: (done: number, total: number) => void): Promise<Uint8Array> {
    let p = this.inflight.get(ref.sha256)
    if (!p) {
      p = fetchBlob(this.blobs, this.blobNet(), ref, { onProgress }).finally(() => this.inflight.delete(ref.sha256))
      this.inflight.set(ref.sha256, p)
    }
    return p
  }

  /** RoomTransport write path for this tab's own agent (registered with `agent()`): host-checked. */
  agentCommit(agent: Author, fn: (doc: LoroDoc) => void): Promise<AgentVerdict> {
    const identity = this.agents.get(agent.peerId)
    if (!identity) return Promise.resolve({ ok: false, reason: `agent ${agent.peerId} is not registered on this tab` })
    return this.commitAsAgent(identity, fn)
  }

  private async commitAsAgent(identity: AgentIdentity, fn: (doc: LoroDoc) => void): Promise<AgentVerdict> {
    if (this.readOnly) return { ok: false, reason: 'host offline: room is read-only' }
    const fork = this.doc.fork()
    fn(fork)
    fork.commit()
    return this.submitAgentUpdate(identity, fork.export({ mode: 'update', from: this.doc.oplogVersion() }))
  }

  /**
   * App cards and calls (docs/APPS.md §3): apply `fn` to a fork and send the delta to the host, which checks
   * the v2 rules with this tab's peer as the writer. The local doc changes only when the host accepts.
   */
  appCommit(fn: (doc: LoroDoc) => void): Promise<AgentVerdict> {
    // One at a time: each write forks after the previous one landed, so `running` then `ok` stay causal
    // (two forks of one version would tie in Loro's last-writer-wins and either could win).
    const run = this.appChain.then(() => this.appCommitNow(fn))
    this.appChain = run.catch(() => {})
    return run
  }
  private appChain: Promise<unknown> = Promise.resolve()

  private async appCommitNow(fn: (doc: LoroDoc) => void): Promise<AgentVerdict> {
    if (this.readOnly) return { ok: false, reason: 'host offline: room is read-only' }
    const fork = this.doc.fork()
    fn(fork)
    fork.commit()
    const update = fork.export({ mode: 'update', from: this.doc.oplogVersion() })
    const sig = toB64u(await this.identity.sign(this.appBytes(update)))
    const meta = { pub: this.identity.pub, sig } as unknown as Json
    if (this.isHost) return (await this.onAppUpdate(update, meta)) as AgentVerdict
    if (!this.hostTid) return { ok: false, reason: 'host offline: room is read-only' }
    await this.sendChain
    let r: AgentVerdict
    try { r = (await this.ch.appup.request(update, { target: this.hostTid, metadata: meta, timeoutMs: 10_000 })) as AgentVerdict }
    catch (e) { return { ok: false, reason: `host unreachable: ${String((e as Error)?.message ?? e)}` } }
    if (r?.ok) this.safeImport(update)
    return r?.ok ? { ok: true } : { ok: false, reason: String((r as { reason?: unknown })?.reason ?? 'rejected') }
  }

  private appBytes(update: Uint8Array) { return concatBytes(utf8(`${APP_DOMAIN}\n${this.roomId}\n`), update) }

  /** Host: verify the human signature, then the v2 rules with the signer as the writer, then apply + relay. */
  private async onAppUpdate(bytes: Uint8Array, m?: Json): Promise<Json> {
    if (!this.isHost) return { ok: false, reason: 'not the host' }
    const { pub, sig } = (m ?? {}) as { pub?: unknown; sig?: unknown }
    if (!(bytes instanceof Uint8Array) || typeof pub !== 'string' || typeof sig !== 'string') return { ok: false, reason: 'malformed app update' }
    if (!(await verify(pub, sig, this.appBytes(bytes)))) return { ok: false, reason: 'bad signature' }
    const writer = peerIdFromPub(pub)
    const res = checkAppUpdate(this.doc, bytes, writer)
    if (!res.ok) {
      this.appRejects.push({ writer, reason: res.reason, at: Date.now() })
      this.appRejectCbs.forEach((cb) => cb({ writer, reason: res.reason, at: Date.now() }))
      return { ok: false, reason: res.reason }
    }
    this.doc.import(bytes)
    void this.broadcastUpdate(bytes)
    return { ok: true }
  }

  /** Host only: app writes the host refused (who signed, which v2 rule). */
  readonly appRejects: { writer: string; reason: string; at: number }[] = []
  private appRejectCbs = new Set<(r: { writer: string; reason: string; at: number }) => void>()
  onAppReject(cb: (r: { writer: string; reason: string; at: number }) => void) { this.appRejectCbs.add(cb); return () => { this.appRejectCbs.delete(cb) } }

  private setAgentPresence(agentPeerId: string, p: Partial<Presence>) {
    const prev = this.ownAgents.get(agentPeerId)
    const rec: Presence = {
      name: 'agent', color: this.me.color, cursor: null, selection: [], viewport: null, status: { text: '' }, headsDown: false,
      ...prev, ...p, peerId: agentPeerId, kind: 'agent', ownerPeerId: this.peerId,
    }
    this.ownAgents.set(agentPeerId, rec)
    this.emitPresence()
    this.sendPresence(rec)
  }

  /** Register an agent sub-identity this tab speaks for, and get its (rule-checked) write path. */
  agent(identity: AgentIdentity) {
    if (identity.ownerPeerId !== this.peerId) throw new Error('agent is not owned by this identity')
    this.agents.set(identity.peerId, identity)
    for (const tid of this.peers.keys()) void this.sendHello(tid)
    return {
      identity,
      /** Apply `fn` to a fork, then submit the delta to the host. Local doc changes only if accepted. */
      commit: (fn: (doc: LoroDoc) => void): Promise<AgentVerdict> => this.commitAsAgent(identity, fn),
      /** Submit a raw Loro update as this agent (e.g. produced by a headless Hermes). */
      submit: (update: Uint8Array) => this.submitAgentUpdate(identity, update),
      setPresence: (p: Partial<Presence>) => this.setAgentPresence(identity.peerId, p),
    }
  }

  /** Ask every peer for anything we are missing. */
  resync() { for (const tid of this.peers.keys()) this.sendSync(tid, true) }

  /** Host: write the snapshot now (also runs on a debounce after every change). */
  async flush() { if (this.isHost) { await this.persistNow(); await this.upload() } }

  async leave() {
    if (this.closed) return
    await this.flush()
    this.closed = true
    this.cleanups.forEach((f) => f())
    if (this.syncTimer) clearInterval(this.syncTimer)
    if (this.leaseTimer) clearInterval(this.leaseTimer)
    if (this.uploadTimer) clearTimeout(this.uploadTimer)
    if (this.persistTimer) clearTimeout(this.persistTimer)
    if (this.presenceTimer) clearTimeout(this.presenceTimer)
    await this.net.leave()
  }

  // ---- wiring --------------------------------------------------------------------------------------
  private channels() {
    const n = this.net
    return {
      hello: n.message<Json>('hello'),
      doc: n.message<Uint8Array>('doc'),
      sync: n.message<Json>('sync'),
      presence: n.message<Json>('presence'),
      agentup: n.request<Uint8Array, Json>('agentup'),
      appup: n.request<Uint8Array, Json>('appup'),
      blobq: n.request<Json, Json>('blobq'),
      blobc: n.request<Json, Uint8Array>('blobc'),
      intent: n.message<Json>('intent'),
    }
  }

  /**
   * Send a small JSON note to one peer (by peerId), off the doc: e.g. a click inside an app card, for the card
   * owner's agent. False when that peer is not connected. Never an approval: receivers treat it as untrusted.
   */
  sendIntent(peerId: string, data: Json): boolean {
    const p = [...this.peers.values()].find((x) => x.peerId === peerId)
    if (!p || JSON.stringify(data).length > MAX_INTENT_BYTES) return false
    void this.ch.intent.send(data, { target: p.tid }).catch(() => {})
    return true
  }

  /** Notes peers sent with `sendIntent`; `from` is the sender's peerId as proven by its signed hello. */
  onIntent(cb: (data: Json, from: string) => void): () => void {
    this.intentListeners.add(cb)
    return () => this.intentListeners.delete(cb)
  }
  private intentListeners = new Set<(data: Json, from: string) => void>()

  private onIntentMsg(d: Json, tid: string) {
    const p = this.peers.get(tid)
    if (!p || this.closed || JSON.stringify(d ?? null).length > MAX_INTENT_BYTES) return
    for (const cb of this.intentListeners) cb(d, p.peerId)
  }

  private start() {
    const ch = (this.ch = this.channels())
    const c = this.cleanups
    c.push(this.doc.subscribeLocalUpdates((u) => { if (!this.closed) void this.broadcastUpdate(u) }))
    c.push(this.doc.subscribe(() => this.schedulePersist()))
    c.push(this.net.onPeerJoin((tid) => void this.sendHello(tid)))
    c.push(this.net.onPeerLeave((tid) => this.onLeave(tid)))
    c.push(ch.hello.onMessage((d, from) => void this.onHello(d, from)))
    c.push(ch.doc.onMessage((d, from, m) => void this.inOrder(from, () => this.onDoc(d, from, m))))
    c.push(ch.sync.onMessage((d, from) => this.onSync(d, from)))
    c.push(ch.presence.onMessage((d, from) => this.onPresenceMsg(d, from)))
    c.push(ch.agentup.onRequest((d, from, m) => this.inOrder(from, () => this.onAgentUpdate(d, m))))
    c.push(ch.appup.onRequest((d, from, m) => this.inOrder(from, () => this.onAppUpdate(d, m))))
    c.push(ch.intent.onMessage((d, from) => this.onIntentMsg(d, from)))
    c.push(ch.blobq.onRequest(async (d) => ({ has: await this.blobs.has(String((d as { sha?: unknown })?.sha)) })))
    c.push(ch.blobc.onRequest(async (d) => {
      const { sha, i } = (d ?? {}) as { sha?: unknown; i?: unknown }
      const chunk = typeof sha === 'string' && typeof i === 'number' ? await this.blobs.getChunk(sha, i) : undefined
      if (!chunk) throw new Error('not found')
      return chunk
    }))
    const iv = this.opts.syncIntervalMs ?? 10_000
    if (iv > 0) this.syncTimer = setInterval(() => { if (this.hostTid) this.sendSync(this.hostTid, true) }, iv)
    if (this.opts.authority) this.leaseTimer = setInterval(() => void this.tickLease(), this.opts.leaseBeatMs ?? 5000)
    if (typeof addEventListener === 'function') {
      const onHide = () => { if (this.isHost) { void this.persistNow(); void this.upload(true) } }
      addEventListener('pagehide', onHide)
      c.push(() => removeEventListener('pagehide', onHide))
    }
    this.emitStatus()
  }

  private helloBytes(tid: string, host: boolean, agentPubs: string[]) {
    return utf8(`${HELLO_DOMAIN}\n${this.roomId}\n${tid}\n${host ? 1 : 0}\n${agentPubs.join(',')}`)
  }

  private async sendHello(tid: string) {
    const agents = [...this.agents.values()].map((a) => a.cert)
    const sig = await this.identity.sign(this.helloBytes(this.net.selfId, this.isHost, agents.map((a) => a.agentPub)))
    const msg: HelloMsg = { v: 0, tid: this.net.selfId, pub: this.identity.pub, host: this.isHost, agents, sig: toB64u(sig) }
    await this.ch.hello.send(msg as unknown as Json, { target: tid }).catch(() => {})
  }

  private async onHello(d: Json, from: string) {
    const h = d as unknown as HelloMsg
    if (!h || typeof h !== 'object' || h.tid !== from || typeof h.pub !== 'string' || typeof h.sig !== 'string' || !Array.isArray(h.agents)) return
    if (!(await verify(h.pub, h.sig, this.helloBytes(from, !!h.host, h.agents.map((a) => a?.agentPub))))) return
    const agents = new Set<string>()
    for (const cert of h.agents) {
      const v = await verifyAgentCert(cert)
      if (v && v.ownerPeerId === peerIdFromPub(h.pub)) agents.add(v.agentPeerId)
    }
    if (this.closed) return
    const first = !this.peers.has(from)
    this.peers.set(from, { tid: from, peerId: peerIdFromPub(h.pub), pub: h.pub, host: !!h.host, agents })
    if (from === this.hostTid && !h.host) { this.hostTid = null; this.synced = false } // our host lost its lease
    let late = false
    for (const a of agents) {
      const p = this.pendingAgentPresence.get(`${from}|${a}`)
      if (p) { this.pendingAgentPresence.delete(`${from}|${a}`); this.presences.set(a, { p, tid: from }); late = true }
    }
    if (late) this.emitPresence()
    if (first) {
      // The host answers every new connection with a full snapshot; the guest
      // only treats a peer as host once that signed snapshot arrives (onDoc).
      if (this.isHost) await this.sendSnapshot(from)
      this.sendPresenceTo(from)
      this.sendSync(from, true)
    }
    this.emitStatus()
  }

  private onLeave(tid: string) {
    this.peers.delete(tid)
    for (const k of this.pendingAgentPresence.keys()) if (k.startsWith(`${tid}|`)) this.pendingAgentPresence.delete(k)
    let changed = false
    for (const [k, v] of this.presences) if (v.tid === tid) { this.presences.delete(k); changed = true }
    if (changed) this.emitPresence()
    if (tid === this.hostTid) this.hostTid = null
    if (this.heldSnap?.from === tid) this.heldSnap = null
    this.emitStatus()
  }

  private docBytes(kind: string, payload: Uint8Array) {
    return concatBytes(utf8(`${DOC_DOMAIN}\n${this.roomId}\n${kind}\n`), payload)
  }

  private async signedDocSend(kind: 'u' | 'snap', bytes: Uint8Array, target?: string) {
    const sig = toB64u(await this.identity.sign(this.docBytes(kind, bytes)))
    await this.ch.doc.send(bytes, { target: target ?? null, metadata: { k: kind, pub: this.identity.pub, sig } }).catch(() => {})
  }

  /** Doc sends are serialized so peers (and the host's rule check) see our updates in causal order. */
  private sendChain: Promise<unknown> = Promise.resolve()
  private broadcastUpdate(u: Uint8Array) {
    const p = this.sendChain.then(() => this.signedDocSend('u', u))
    this.sendChain = p
    return p
  }

  private sendSnapshot(tid: string) { return this.signedDocSend('snap', this.doc.export({ mode: 'snapshot' }), tid) }

  private async onDoc(bytes: Uint8Array, from: string, m?: Json) {
    const meta = m as { k?: unknown; pub?: unknown; sig?: unknown } | undefined
    if (!(bytes instanceof Uint8Array) || !meta || (meta.k !== 'u' && meta.k !== 'snap') || typeof meta.pub !== 'string' || typeof meta.sig !== 'string') return
    if (!(await verify(meta.pub, meta.sig, this.docBytes(meta.k, bytes)))) return
    const signer = peerIdFromPub(meta.pub)
    if (this.closed) return
    if (meta.k === 'snap') {
      let claimed: unknown
      try { const t = new LoroDoc(); t.import(bytes); claimed = t.getMap('meta').get('hostPeerId') } catch { return }
      if (claimed !== signer) return
      // Not ours to take now, but the authority may name this signer the host later (repin).
      if (this.isHost || (this.hostPeerId && signer !== this.hostPeerId)) {
        if (this.opts.authority) this.heldSnap = { bytes, from, signer }
        return
      }
      await this.acceptSnapshot(bytes, from, signer)
      return
    }
    // App cards and calls change only through the host's `appup` check (docs/APPS.md §3): an update that
    // touches them is imported only when the host signed it, i.e. after the host accepted it.
    if (signer !== this.hostPeerId || this.isHost) {
      if (touchesApps(this.doc, bytes)) { console.warn('[hermes-room] app write not via the host dropped', signer); return }
    }
    this.safeImport(bytes)
  }

  /** A host's signed snapshot: import it and treat its sender as the host. */
  private async acceptSnapshot(bytes: Uint8Array, from: string, signer: string) {
    this.heldSnap = null
    this.safeImport(bytes)
    if (!this.hostPeerId) { this.hostPeerId = signer; await this.store.set(pinKey(this.roomId), signer) }
    this.synced = true
    this.hostTid = from
    this.emitStatus()
  }

  /**
   * One sender's doc, agent and app writes are handled in the order they arrived. Signature checks are async
   * (WebCrypto runs off-thread), so without this an agent write sent right after a human edit can finish its
   * check first and be refused for history the host has not imported yet.
   */
  private inOrder<T>(from: string, fn: () => Promise<T>): Promise<T> {
    const run = (this.inbound.get(from) ?? Promise.resolve()).then(fn)
    const tail = run.catch(() => {})
    this.inbound.set(from, tail)
    void tail.then(() => { if (this.inbound.get(from) === tail) this.inbound.delete(from) })
    return run
  }
  private inbound = new Map<string, Promise<unknown>>()

  private safeImport(bytes: Uint8Array) {
    try { this.doc.import(bytes) } catch (e) { console.warn('[hermes-room] bad update dropped', e) }
  }

  private sendSync(tid: string, reply: boolean) {
    void this.ch.sync.send({ vv: toB64u(this.doc.oplogVersion().encode()), reply }, { target: tid }).catch(() => {})
  }

  private onSync(d: Json, from: string) {
    const { vv, reply } = (d ?? {}) as { vv?: unknown; reply?: unknown }
    if (typeof vv !== 'string' || !this.peers.has(from)) return
    let theirs: VersionVector
    try { theirs = VersionVector.decode(fromB64u(vv)) } catch { return }
    const cmp = this.doc.oplogVersion().compare(theirs)
    if (cmp === 1 || cmp === undefined) void this.signedDocSend('u', this.doc.export({ mode: 'update', from: theirs }), from)
    if ((cmp === -1 || cmp === undefined) && reply === true) this.sendSync(from, false)
  }

  // ---- agents ------------------------------------------------------------------------------------
  private agentBytes(update: Uint8Array) { return concatBytes(utf8(`${AGENT_DOMAIN}\n${this.roomId}\n`), update) }

  private async submitAgentUpdate(identity: AgentIdentity, update: Uint8Array): Promise<AgentVerdict> {
    const sig = toB64u(await identity.sign(this.agentBytes(update)))
    const meta = { cert: identity.cert, sig } as unknown as Json
    if (this.isHost) return (await this.onAgentUpdate(update, meta)) as AgentVerdict
    if (!this.hostTid) return { ok: false, reason: 'host offline: room is read-only' }
    await this.sendChain // our own human edits the agent's fork builds on must reach the host first
    let r: AgentVerdict
    try { r = (await this.ch.agentup.request(update, { target: this.hostTid, metadata: meta, timeoutMs: 10_000 })) as AgentVerdict }
    catch (e) { return { ok: false, reason: `host unreachable: ${String((e as Error)?.message ?? e)}` } }
    if (r?.ok) this.safeImport(update)
    return r?.ok ? { ok: true } : { ok: false, reason: String((r as { reason?: unknown })?.reason ?? 'rejected') }
  }

  /** Host: verify the agent's signature and certificate, then the §2 rules, then apply + relay. */
  private async onAgentUpdate(bytes: Uint8Array, m?: Json): Promise<Json> {
    const reject = (reason: string, a?: { agentPeerId: string; ownerPeerId: string }) => {
      const r: AgentRejection = { agentPeerId: a?.agentPeerId ?? '?', ownerPeerId: a?.ownerPeerId ?? '?', reason, at: Date.now() }
      this.rejectCbs.forEach((cb) => cb(r))
      return { ok: false, reason }
    }
    if (!this.isHost) return { ok: false, reason: 'not the host' }
    if (!(bytes instanceof Uint8Array)) return reject('update must be bytes')
    const { cert, sig } = (m ?? {}) as { cert?: unknown; sig?: unknown }
    const who = await verifyAgentCert(cert)
    if (!who) return reject('invalid agent certificate')
    if (typeof sig !== 'string' || !(await verify((cert as AgentCert).agentPub, sig, this.agentBytes(bytes)))) return reject('bad agent signature', who)
    const res = checkAgentUpdate(this.doc, bytes, { peerId: who.agentPeerId, ownerPeerId: who.ownerPeerId })
    if (!res.ok) return reject(res.reason, who)
    this.doc.import(bytes) // synchronous with the check: no interleaving
    void this.broadcastUpdate(bytes)
    return { ok: true }
  }

  // ---- presence ----------------------------------------------------------------------------------
  /** Everyone, own records first (RoomTransport: the list includes this tab's own human and agents). */
  private presenceList() { return [{ ...this.me }, ...this.ownAgents.values(), ...[...this.presences.values()].map((v) => v.p)] }
  private emitPresence() { const l = this.presenceList(); this.presenceCbs.forEach((cb) => cb(l)) }
  private sendPresence(p: Presence, target?: string) { void this.ch.presence.send(p as unknown as Json, { target: target ?? null }).catch(() => {}) }
  private sendPresenceTo(tid: string) {
    this.sendPresence(this.me, tid)
    for (const a of this.ownAgents.values()) this.sendPresence(a, tid)
  }

  private onPresenceMsg(d: Json, from: string) {
    const sender = this.peers.get(from)
    const p = d as unknown as Presence
    if (!sender || !p || typeof p !== 'object' || typeof p.peerId !== 'string' || typeof p.name !== 'string') return
    const ok = (p.kind === 'human' && p.peerId === sender.peerId) || (p.kind === 'agent' && sender.agents.has(p.peerId))
    if (!ok) {
      // an agent registered a moment ago: its presence can overtake the (async-verified) hello naming it
      if (p.kind === 'agent' && this.pendingAgentPresence.size < 64) this.pendingAgentPresence.set(`${from}|${p.peerId}`, p)
      return
    }
    this.presences.set(p.peerId, { p, tid: from })
    this.emitPresence()
  }

  // ---- blobs -------------------------------------------------------------------------------------
  private blobNet(): BlobNet {
    return {
      peers: () => [...this.peers.keys()],
      has: async (tid, sha) => !!((await this.ch.blobq.request({ sha }, { target: tid, timeoutMs: 5000 })) as { has?: boolean })?.has,
      chunk: (tid, sha, i) => this.ch.blobc.request({ sha, i }, { target: tid, timeoutMs: 20_000 }),
    }
  }

  // ---- host lease (with an authority) ------------------------------------------------------------
  /** Every leaseBeatMs: the host renews its lease; a guest with no host tries to take it over. */
  private async tickLease() {
    const auth = this.opts.authority
    if (!auth || this.closed || this.leaseBusy) return
    this.leaseBusy = true
    try {
      if (this.isHost) {
        const lease = await auth.beat(this.peerId, this.epoch)
        if (!lease.granted && !this.closed) this.demote(lease.hostPeerId)
      } else if (!this.hostTid) {
        const lease = await auth.claim(this.peerId)
        if (this.closed) return
        if (lease.granted) await this.promote(lease.epoch)
        else this.repin(lease.hostPeerId)
      }
    } catch {
      // the server is unreachable: keep the current role and try again next tick
    } finally {
      this.leaseBusy = false
    }
  }

  /** The authority granted us the lease: host from the latest state we can reach. */
  private async promote(epoch: number) {
    const saved = await this.store.get<HostRecord>(hostKey(this.roomId))
    const snap = (await this.opts.authority!.getSnapshot().catch(() => null)) ?? saved?.snapshot
    if (this.closed) return
    if (snap) this.safeImport(snap) // CRDT merge with whatever the last host already sent us
    this.host = true
    this.epoch = epoch
    this.hostPeerId = this.peerId
    this.hostTid = null
    this.heldSnap = null
    this.synced = true
    this.emitStatus() // attaches the doc before we write to it
    this.markHost()
    await this.persistNow()
    for (const tid of this.peers.keys()) { void this.sendHello(tid); void this.sendSnapshot(tid) }
  }

  /** Our lease went to another peer: stop writing as host and follow the one the authority names. */
  private demote(hostPeerId: string | null) {
    this.host = false
    this.epoch = 0
    this.synced = false
    this.hostTid = null
    if (this.persistTimer) { clearTimeout(this.persistTimer); this.persistTimer = null }
    if (this.uploadTimer) { clearTimeout(this.uploadTimer); this.uploadTimer = null }
    for (const tid of this.peers.keys()) void this.sendHello(tid)
    this.repin(hostPeerId)
    this.emitStatus()
  }

  /** Follow the host the authority names, taking its snapshot if it already reached us. */
  private repin(hostPeerId: string | null) {
    if (!hostPeerId || hostPeerId === this.hostPeerId) return
    this.hostPeerId = hostPeerId
    const held = this.heldSnap
    if (held?.signer === hostPeerId) void this.acceptSnapshot(held.bytes, held.from, held.signer)
  }

  private markHost() {
    const meta = this.doc.getMap('meta')
    if (meta.get('hostPeerId') !== this.peerId) { meta.set('hostPeerId', this.peerId); this.doc.commit() }
  }

  /** Host: keep the authority's snapshot current, at most once per UPLOAD_MS. */
  private scheduleUpload() {
    if (!this.opts.authority || this.uploadTimer) return
    const wait = Math.max(0, this.lastUpload + UPLOAD_MS - Date.now())
    this.uploadTimer = setTimeout(() => { this.uploadTimer = null; void this.upload() }, wait)
  }

  private async upload(keepalive = false) {
    const auth = this.opts.authority
    if (!auth || !this.isHost) return
    this.lastUpload = Date.now()
    const ok = await auth.putSnapshot(this.peerId, this.epoch, this.doc.export({ mode: 'snapshot' }), keepalive).catch(() => true)
    if (!ok) void this.tickLease() // fenced: another peer holds the lease now
  }

  // ---- host persistence --------------------------------------------------------------------------
  private schedulePersist() {
    if (!this.isHost || this.persistTimer) return
    this.persistTimer = setTimeout(() => { this.persistTimer = null; void this.persistNow() }, this.opts.persistDebounceMs ?? 150)
  }

  private async persistNow() {
    if (!this.isHost) return
    const snapshot = this.doc.export({ mode: 'snapshot' })
    await this.store.set(hostKey(this.roomId), { hostPeerId: this.peerId, snapshot, at: Date.now() } satisfies HostRecord)
    this.opts.onPersist?.(snapshot)
    this.scheduleUpload()
  }

  // ---- status ------------------------------------------------------------------------------------
  private emitStatus() {
    const ro = this.readOnly
    if (ro && !this.doc.isDetached()) this.doc.detach()
    if (!ro && this.doc.isDetached()) this.doc.attach()
    const s = this.status()
    const key = JSON.stringify(s)
    if (key === this.lastStatus) return
    this.lastStatus = key
    this.statusCbs.forEach((cb) => cb(s))
  }
}
