import type { LoroDoc } from 'loro-crdt'
import { afterEach, describe, expect, it } from 'vitest'
import { memoryHub } from '../../src/net'
import { createRoom, joinRoom, type HostAuthority, type HostLease, type RoomOptions, type RoomSession } from '../../src/session'
import { memoryStore } from '../../src/store'
import { card, human, waitFor } from './helpers'

let open: RoomSession[] = []
afterEach(async () => { await Promise.all(open.map((s) => s.leave().catch(() => {}))); open = [] })

const cards = (s: RoomSession) => (s.doc.toJSON() as { cards?: Record<string, unknown> }).cards ?? {}
const edit = (s: RoomSession, f: (d: LoroDoc) => void) => { f(s.doc); s.doc.commit() }

/** plugin/canvas_server.py's Store lease, in memory, with a short lease. */
function memoryAuthority(leaseMs: number) {
  let h = { hostPeerId: null as string | null, epoch: 0, leaseUntil: 0 }
  let snap: Uint8Array | null = null
  const out = (granted: boolean): HostLease => ({ granted, ...h })
  const auth: HostAuthority = {
    async claim(peerId) {
      const now = Date.now()
      const granted = h.hostPeerId === null || h.hostPeerId === peerId || h.leaseUntil <= now
      if (granted) h = { hostPeerId: peerId, epoch: h.hostPeerId === peerId ? h.epoch : h.epoch + 1, leaseUntil: now + leaseMs }
      return out(granted)
    },
    async beat(peerId, epoch) {
      const granted = h.hostPeerId === peerId && h.epoch === epoch
      if (granted) h.leaseUntil = Date.now() + leaseMs
      return out(granted)
    },
    async getSnapshot() { return snap },
    async putSnapshot(peerId, epoch, s) {
      if (h.hostPeerId !== peerId || h.epoch !== epoch) return false
      snap = s
      return true
    },
  }
  return { auth, lease: () => h, expire: () => { h.leaseUntil = 0 } }
}

function setup(leaseMs = 300) {
  const hub = memoryHub()
  const a = memoryAuthority(leaseMs)
  const mk = (over: Partial<RoomOptions> = {}): RoomOptions => ({
    store: memoryStore(), net: async () => hub.join(), persistDebounceMs: 5, syncIntervalMs: 50,
    authority: a.auth, leaseBeatMs: 50, ...over,
  })
  const track = async (p: Promise<RoomSession>) => { const s = await p; open.push(s); return s }
  return { ...a, mk, track }
}

describe('host lease (RoomOptions.authority)', () => {
  it('a guest takes over when the host goes away, from the snapshot the host uploaded', async () => {
    const env = setup()
    const a = await env.track(createRoom(undefined, env.mk()))
    expect(a.isHost).toBe(true)
    edit(a, (d) => d.getMap('cards').set('before', card('before', human(a.peerId))))
    await a.flush() // persist + upload, as pagehide does
    const link = a.link('https://x')
    await a.leave()

    const b = await env.track(joinRoom(link, env.mk())) // a fresh browser: own identity, empty store
    expect(b.readOnly).toBe(true) // the lease has not lapsed yet
    await waitFor(() => !b.readOnly, 3000, 'takeover')
    expect(b.isHost).toBe(true)
    expect(env.lease()).toMatchObject({ hostPeerId: b.peerId, epoch: 2 })
    expect(cards(b)).toHaveProperty('before')
    expect(b.doc.getMap('meta').get('hostPeerId')).toBe(b.peerId)
  })

  it('a live host keeps the lease; its guests follow a new host after a takeover', async () => {
    const env = setup()
    const a = await env.track(createRoom(undefined, env.mk()))
    const link = a.link('https://x')
    const b = await env.track(joinRoom(link, env.mk()))
    const c = await env.track(joinRoom(link, env.mk()))
    await waitFor(() => !b.readOnly && !c.readOnly, 3000, 'guests synced')
    await new Promise((r) => setTimeout(r, 500)) // longer than the lease: A's beats keep it
    expect([a.isHost, b.isHost, c.isHost]).toEqual([true, false, false])

    await a.leave()
    await waitFor(() => (b.isHost || c.isHost) && !b.readOnly && !c.readOnly, 3000, 'one guest hosts, the other follows')
    const [host, guest] = b.isHost ? [b, c] : [c, b]
    expect(guest.isHost).toBe(false)
    expect(guest.status().hostPeerId).toBe(host.peerId)
    edit(guest, (d) => d.getMap('cards').set('g', card('g', human(guest.peerId))))
    await waitFor(() => 'g' in cards(host), 3000, 'guest edit reaches the new host')
  })

  it('a host whose beat is refused (fenced by a newer epoch) stops hosting', async () => {
    const env = setup()
    const a = await env.track(createRoom(undefined, env.mk()))
    expect(a.isHost).toBe(true)
    env.expire()
    expect((await env.auth.claim('someone-else')).granted).toBe(true) // e.g. A's tab was frozen past its lease
    await waitFor(() => !a.isHost, 3000, 'demoted')
    expect(a.readOnly).toBe(true)
    expect(() => edit(a, (d) => d.getMap('cards').set('late', 1))).toThrow(/readonly|detached/i)
  })

  it('without an authority the creator hosts and guests stay read-only after it leaves (invite rooms)', async () => {
    const env = setup()
    const a = await env.track(createRoom(undefined, env.mk({ authority: undefined })))
    const b = await env.track(joinRoom(a.link('https://x'), env.mk({ authority: undefined })))
    await waitFor(() => !b.readOnly, 3000)
    await a.leave()
    await waitFor(() => b.readOnly, 3000)
    await new Promise((r) => setTimeout(r, 400))
    expect([b.isHost, b.readOnly]).toEqual([false, true])
  })
})
