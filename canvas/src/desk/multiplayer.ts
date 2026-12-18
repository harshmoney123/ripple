/**
 * Multiplayer Room client for the Spatial Desk (server/room.ts, `/api/room/:board/*`).
 *
 * One board = one room. This tab joins with the review token it already holds (web/auth.ts), then:
 * - streams `/events` (SSE): presence, cursors, transcripts, ghost cards, drops, decisions, sync, snapshot_updated;
 * - heartbeats presence every 10s (the server forgets a peer after 25s) and leaves on pagehide;
 * - sends its cursor at most every 60ms, as fractions of the stage (0..1), so peers at other sizes line up;
 * - reconnects with exponential backoff and resumes from the last event id (`?after=`).
 *
 * Inert (no network at all) unless the page is served by `bin/ripple-review`, the board is not the private `hq`
 * board, there is no `?solo`, and the browser has EventSource. Agents and bots never act through this client:
 * they only propose ghost cards via `/ingest`; a human drops or dismisses them here.
 */
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { currentToken, stored, withT } from "@ripple/web/auth";
import { servedByReview } from "../ripple/served";

export type Peer = {
  peerId: string; name: string; role: "human" | "agent"; color: string;
  cursor: { x: number; y: number } | null; layer?: string; focusedNodeId?: string | null; lens?: string; zoom?: number; presenting?: boolean; seen: number;
};
export type Checks = { passed: number; total: number; items?: { label: string; ok: boolean }[] };
export type Ghost = {
  id: string; state: "ghost" | "live"; kind: string; title: string; body?: string; url?: string; html?: string;
  checks?: Checks; done: boolean; bot: string; author: { peerId: string; kind: "agent"; name: string };
  untrusted: true; source: string; ts: number; revealedBy?: string;
};
export type Transcript = { id: string; speaker: string; text: string; final: boolean; ts: number; bot: string; untrusted: true; source: string };
export type RoomDecision = { pick: string; by: string; peerId: string; ts: number };
export type Self = { peerId: string; name: string; color: string };
export type AgentStatus = { bot: string; state: "thinking" | "idle" | "error" | "capped"; detail?: string; ts: number };

export type RoomState = {
  enabled: boolean;
  connected: boolean;
  self: Self;
  peers: Peer[];
  ghosts: Ghost[];
  transcripts: Transcript[];
  decisions: Record<string, RoomDecision>;
  dropped: Ghost[];
  layer: string | null;
  focusedNodeId: string | null;
  presenterPeerId: string | null;
  rev: number;
  /** Bumped on every `snapshot_updated`; a board reloads its snapshot when this changes. */
  snapshotSeq: number;
  agentStatus: AgentStatus | null;
  askOpen: boolean;
};

const H = { "content-type": "application/json", "x-ripple": "1" } as const;
const PALETTE = ["#5fd3dc", "#ffbf4d", "#9be36b", "#ff8fa3", "#b49cff", "#7aa2f7", "#f7a072", "#6ee7b7"];
const ADJ = ["Amber", "Cobalt", "Quiet", "Swift", "Lunar", "Coral", "Moss", "Ivory"];
const NOUN = ["Heron", "Fox", "Lark", "Otter", "Wren", "Lynx", "Finch", "Hare"];
const pickOf = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)]!;
const HEARTBEAT_MS = 10_000;
const CURSOR_MS = 60;
const NAME_MAX = 40;

/** Whether this page may join a room for `board` (see the header). */
export function roomEnabled(board: string, opts: { hq?: boolean } = {}): boolean {
  if (typeof window === "undefined" || typeof EventSource === "undefined") return false;
  if (opts.hq || board === "hq" || !/^[a-z0-9][a-z0-9-]{0,63}$/i.test(board)) return false;
  if (new URLSearchParams(location.search).has("solo")) return false;
  return servedByReview();
}

export function loadSelf(): Self {
  const peerId = stored("ripple.room.peer", () => `h-${Math.random().toString(36).slice(2, 10)}`);
  const name = stored("ripple.room.name", () => `${pickOf(ADJ)} ${pickOf(NOUN)}`).slice(0, NAME_MAX);
  const raw = stored("ripple.room.color", () => pickOf(PALETTE));
  return { peerId, name, color: /^#[0-9a-f]{6}$/i.test(raw) ? raw : PALETTE[0]! };
}

export class RoomClient {
  readonly board: string;
  private s: RoomState;
  private subs = new Set<() => void>();
  private es: EventSource | null = null;
  private lastSeq = 0;
  private backoff = 1000;
  private timers: number[] = [];
  private retry = 0;
  private cursorAt = 0;
  private cursorPending: { x: number; y: number } | null | undefined;
  private cursorTimer = 0;
  private stopped = true;
  private offPagehide: (() => void) | null = null;

  constructor(board: string, enabled: boolean) {
    this.board = board;
    this.s = {
      enabled, connected: false, self: loadSelf(), peers: [], ghosts: [], transcripts: [], decisions: {}, dropped: [],
      layer: null, focusedNodeId: null, presenterPeerId: null, rev: 0, snapshotSeq: 0, agentStatus: null, askOpen: false,
    };
  }

  // ---------- store ----------
  get = (): RoomState => this.s;
  subscribe = (f: () => void): (() => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; };
  private set(p: Partial<RoomState>) { this.s = { ...this.s, ...p }; for (const f of this.subs) f(); }
  private url(op: string) { return `/api/room/${encodeURIComponent(this.board)}/${op}`; }

  // ---------- lifecycle ----------
  start(): void {
    if (!this.s.enabled || !this.stopped) return;
    this.stopped = false;
    this.connect();
    void this.heartbeat();
    this.timers.push(window.setInterval(() => void this.heartbeat(), HEARTBEAT_MS));
    const leave = () => { void fetch(this.url("presence"), { method: "POST", headers: H, body: JSON.stringify({ peerId: this.s.self.peerId, leave: true }), keepalive: true }).catch(() => {}); };
    window.addEventListener("pagehide", leave);
    this.offPagehide = () => window.removeEventListener("pagehide", leave);
  }

  stop(): void {
    if (this.stopped) return;
    this.stopped = true;
    this.es?.close(); this.es = null;
    for (const t of this.timers) window.clearInterval(t);
    this.timers = [];
    window.clearTimeout(this.retry); window.clearTimeout(this.cursorTimer);
    this.offPagehide?.(); this.offPagehide = null;
    void this.post("presence", { peerId: this.s.self.peerId, leave: true });
    this.set({ connected: false });
  }

  private connect() {
    if (this.stopped) return;
    const after = this.lastSeq ? `?after=${this.lastSeq}` : "";
    // EventSource cannot carry a header: the token rides as `?t=` (withT). It is never logged.
    const es = new EventSource(withT(this.url("events") + after));
    this.es = es;
    const on = (name: string, f: (d: any) => void) => es.addEventListener(name, (e) => {
      const m = e as MessageEvent<string>;
      const id = Number(m.lastEventId);
      if (Number.isFinite(id) && id > this.lastSeq) this.lastSeq = id;
      let d: unknown;
      try { d = JSON.parse(m.data); } catch { return; }
      f(d);
    });
    es.onopen = () => { this.backoff = 1000; this.set({ connected: true }); };
    es.onerror = () => {
      this.set({ connected: false });
      // The browser retries a dropped stream by itself (retry: 1500); a refused one (401/404) closes, and we back off.
      if (es.readyState === EventSource.CLOSED) {
        es.close();
        if (this.es === es) this.es = null;
        window.clearTimeout(this.retry);
        this.retry = window.setTimeout(() => this.connect(), this.backoff);
        this.backoff = Math.min(30_000, this.backoff * 2);
      }
    };
    on("init", (d) => this.applyState(d));
    on("presence", (d) => this.set({ peers: Array.isArray(d.peers) ? d.peers : this.s.peers, ...(d.presenterPeerId !== undefined ? { presenterPeerId: d.presenterPeerId } : {}) }));
    on("cursor", (d) => this.set({ peers: this.s.peers.map((p) => (p.peerId === d.peerId ? { ...p, cursor: d.cursor } : p)) }));
    on("transcript", (t: Transcript) => {
      const rest = this.s.transcripts.filter((x) => x.id !== t.id);
      this.set({ transcripts: [...rest, t].slice(-200) });
    });
    on("ghost", (g: Ghost) => {
      const i = this.s.ghosts.findIndex((x) => x.id === g.id);
      this.set({ ghosts: i < 0 ? [...this.s.ghosts, g] : this.s.ghosts.map((x) => (x.id === g.id ? g : x)) });
    });
    on("ghost_drop", (d) => this.set({
      ghosts: this.s.ghosts.filter((x) => x.id !== d.ghostId),
      dropped: [...this.s.dropped.filter((x) => x.id !== d.ghostId), d.card as Ghost],
      rev: d.rev ?? this.s.rev,
    }));
    on("ghost_dismiss", (d) => this.set({ ghosts: this.s.ghosts.filter((x) => x.id !== d.ghostId), rev: d.rev ?? this.s.rev }));
    on("decision", (d) => this.set({ decisions: { ...this.s.decisions, [d.decisionId]: { pick: d.pick, by: d.by, peerId: d.peerId, ts: d.ts } }, rev: d.rev ?? this.s.rev }));
    on("sync", (d) => {
      if (d.board && typeof d.board === "object") this.set({ layer: d.board.layer ?? null, focusedNodeId: d.board.focusedNodeId ?? null, rev: d.rev ?? this.s.rev });
    });
    on("snapshot_updated", () => this.set({ snapshotSeq: this.s.snapshotSeq + 1 }));
    on("agent_status", (d) => {
      if (d && typeof d.state === "string") {
        this.set({ agentStatus: { bot: String(d.bot ?? "ripple"), state: d.state, ...(typeof d.detail === "string" ? { detail: d.detail } : {}), ts: Number(d.ts) || Date.now() } });
      }
    });
  }

  private applyState(d: any) {
    if (!d || typeof d !== "object") return;
    const b = d.board ?? {};
    this.set({
      peers: Array.isArray(d.peers) ? d.peers : [],
      ghosts: Array.isArray(d.ghosts) ? d.ghosts : [],
      transcripts: Array.isArray(d.transcripts) ? d.transcripts : [],
      decisions: b.decisions && typeof b.decisions === "object" ? b.decisions : {},
      dropped: Array.isArray(b.droppedCards) ? b.droppedCards : [],
      layer: b.layer ?? null, focusedNodeId: b.focusedNodeId ?? null, presenterPeerId: b.presenterPeerId ?? null,
      rev: Number(d.rev) || 0,
    });
  }

  // ---------- writes ----------
  private async post(op: string, body: unknown): Promise<any> {
    try {
      const r = await fetch(this.url(op), { method: "POST", headers: H, body: JSON.stringify(body), keepalive: op === "presence" });
      const j = await r.json().catch(() => ({}));
      return r.ok ? j : { error: j?.error ?? `HTTP ${r.status}`, status: r.status };
    } catch (e) {
      return { error: String(e) };
    }
  }

  private heartbeat() {
    const { peerId, name, color } = this.s.self;
    return this.post("presence", { peerId, name, color, role: "human", ...this.here });
  }

  private here: { layer?: string; focusedNodeId?: string | null; lens?: string; zoom?: number } = {};
  /** Where this human is looking (layer, lens, zoom depth, focused node). Shared through presence so others can Follow. */
  where(w: { layer?: string; focusedNodeId?: string | null; lens?: string; zoom?: number }): void {
    const next = { ...this.here, ...w };
    const h = this.here;
    if (next.layer === h.layer && next.focusedNodeId === h.focusedNodeId && next.lens === h.lens && next.zoom === h.zoom) return;
    this.here = next;
    if (this.s.enabled && !this.stopped) void this.heartbeat();
  }

  /** Cursor as fractions of the shared stage, or null when it leaves. Throttled to one POST per 60ms. */
  cursor(c: { x: number; y: number } | null): void {
    if (!this.s.enabled || this.stopped) return;
    this.cursorPending = c;
    const wait = this.cursorAt + CURSOR_MS - Date.now();
    if (wait > 0) { if (!this.cursorTimer) this.cursorTimer = window.setTimeout(() => { this.cursorTimer = 0; this.flushCursor(); }, wait); return; }
    this.flushCursor();
  }
  private flushCursor() {
    if (this.cursorPending === undefined) return;
    const cursor = this.cursorPending; this.cursorPending = undefined; this.cursorAt = Date.now();
    void this.post("presence", { peerId: this.s.self.peerId, cursor });
  }

  setName(raw: string): void {
    const name = raw.replace(/\s+/g, " ").trim().slice(0, NAME_MAX);
    if (!name) return;
    try { localStorage.setItem("ripple.room.name", name); } catch { /* private mode */ }
    this.set({ self: { ...this.s.self, name } });
    if (this.s.enabled && !this.stopped) void this.heartbeat();
  }

  private sync(action: string, extra: Record<string, unknown>) {
    return this.post("sync", { peerId: this.s.self.peerId, name: this.s.self.name, action, ...extra });
  }
  pick(decisionId: string, pick: string) { return this.s.enabled ? this.sync("decision_pick", { decisionId, pick }) : Promise.resolve(null); }
  drop(ghostId: string) { return this.sync("drop_ghost", { ghostId }); }
  dismiss(ghostId: string) { return this.sync("dismiss_ghost", { ghostId }); }
  setFocus(focusedNodeId: string | null) { return this.s.enabled ? this.sync("set_focus", { focusedNodeId }) : Promise.resolve(null); }
  setLayer(layer: string) { return this.s.enabled ? this.sync("set_layer", { layer }) : Promise.resolve(null); }

  setAskOpen(open: boolean) { this.set({ askOpen: open }); }
  toggleAsk() { this.set({ askOpen: !this.s.askOpen }); }

  /** Ask the sandboxed Shared Room Agent ("Ripple"). Canvas + chat only; replies arrive as Ghost Cards. */
  ask(prompt: string): Promise<{ ok?: boolean; id?: string; status?: string; error?: string }> {
    const clean = prompt.trim().slice(0, 2000);
    if (!clean || !this.s.enabled) return Promise.resolve({ error: "prompt required" });
    return this.post("ask", { peerId: this.s.self.peerId, name: this.s.self.name, prompt: clean });
  }

  /** Mint a scoped bot token (ingest + state of this board only). Shown once in the sheet; never logged. */
  async mintBot(name: string): Promise<{ token?: string; error?: string }> {
    const r = await this.post("bots", { name });
    return r?.token ? { token: r.token as string } : { error: r?.error ?? "could not mint a token" };
  }

  /** The webhook path end to end: a harmless note ghost proposed through /ingest, as a bot would. */
  testGhost() {
    return this.post("ingest", {
      type: "ghost", kind: "note", bot: "webhook", title: "Test ghost",
      body: "Sent from the invite sheet. Drop it to reveal it on everyone's desk, or dismiss it.",
    });
  }

  // ---------- links (shown in the invite sheet only) ----------
  origin(): string { return location.origin; }
  ingestUrl(): string { return `${location.origin}${this.url("ingest")}`; }
  shareLink(): string {
    const t = currentToken();
    return `${location.origin}/?mode=desk&board=${encodeURIComponent(this.board)}${t ? `#t=${t}` : ""}`;
  }
  hasToken(): boolean { return !!currentToken(); }
}

/** One RoomClient per mounted board; started on mount, stopped (leave) on unmount. */
export function useRoom(board: string, opts: { hq?: boolean } = {}): { room: RoomClient; state: RoomState } {
  const enabled = roomEnabled(board, opts);
  const room = useMemo(() => new RoomClient(board, enabled), [board, enabled]);
  useEffect(() => { room.start(); return () => room.stop(); }, [room]);
  const state = useSyncExternalStore(room.subscribe, room.get, room.get);
  return { room, state };
}
