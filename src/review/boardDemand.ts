/**
 * Generic demand-driven real-time telemetry signaling for ANY Ripple meeting board.
 *
 * Ripple holds zero project credentials or domain collectors. Instead, any external data
 * source (e.g. a project repo or local bridge) opens `GET /api/boards/:id/demand/stream`
 * over SSE and receives instant `refresh` signals whenever:
 *  1. A viewer reads board `:id` and its stored snapshot is stale (> staleMs),
 *  2. A viewer triggers `POST /api/boards/:id/refresh`, or
 *  3. At least one live viewer is currently in room `:id` (every activeIntervalMs).
 *
 * When zero viewers are watching board `:id`, zero refresh signals are emitted.
 */
const ENC = new TextEncoder();

export interface BoardDemandOpts {
  viewerCount: (boardId: string) => number;
  staleMs?: number;
  activeIntervalMs?: number;
  minSignalGapMs?: number;
  keepaliveMs?: number;
  now?: () => number;
}

export interface BoardDemandEvent {
  board: string;
  reason: 'view' | 'manual' | 'active_viewers';
  activeViewers: number;
  snapshotAgeMs: number | null;
  ts: number;
}

interface BoardChannel {
  id: string;
  clients: Set<ReadableStreamDefaultController<Uint8Array>>;
  lastViewedAt: number;
  lastSnapshotAt: number;
  lastSignalAt: number;
  lastPingAt: number;
  refreshRequestedAt: number;
}

export class BoardDemandHub {
  private readonly boards = new Map<string, BoardChannel>();
  private readonly viewerCount: (boardId: string) => number;
  private readonly staleMs: number;
  private readonly activeIntervalMs: number;
  private readonly minSignalGapMs: number;
  private readonly keepaliveMs: number;
  private readonly now: () => number;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(opts: BoardDemandOpts) {
    this.viewerCount = opts.viewerCount;
    this.staleMs = opts.staleMs ?? 12_000;
    this.activeIntervalMs = opts.activeIntervalMs ?? 15_000;
    this.minSignalGapMs = opts.minSignalGapMs ?? 4_000;
    this.keepaliveMs = opts.keepaliveMs ?? 20_000;
    this.now = opts.now ?? (() => Date.now());
  }

  private get(boardId: string): BoardChannel {
    let ch = this.boards.get(boardId);
    if (!ch) {
      ch = {
        id: boardId,
        clients: new Set(),
        lastViewedAt: 0,
        lastSnapshotAt: 0,
        lastSignalAt: 0,
        lastPingAt: 0,
        refreshRequestedAt: 0,
      };
      this.boards.set(boardId, ch);
    }
    return ch;
  }

  start() {
    if (this.timer) return;
    const step = Math.max(1_000, Math.min(5_000, this.activeIntervalMs));
    this.timer = setInterval(() => {
      this.tick();
    }, step);
    (this.timer as { unref?: () => void }).unref?.();
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    for (const ch of this.boards.values()) {
      for (const c of ch.clients) {
        try { c.close(); } catch {}
      }
      ch.clients.clear();
    }
  }

  private emit(ch: BoardChannel, event: string, payload: unknown): number {
    if (!ch.clients.size) return 0;
    const frame = ENC.encode(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
    let sent = 0;
    for (const c of [...ch.clients]) {
      try {
        c.enqueue(frame);
        sent++;
      } catch {
        ch.clients.delete(c);
      }
    }
    return sent;
  }

  private ping(ch: BoardChannel, now: number) {
    if (!ch.clients.size) return;
    ch.lastPingAt = now;
    const frame = ENC.encode(`: ping ${now}\n\n`);
    for (const c of [...ch.clients]) {
      try { c.enqueue(frame); } catch { ch.clients.delete(c); }
    }
  }

  private signal(ch: BoardChannel, reason: BoardDemandEvent['reason'], now: number): number {
    ch.lastSignalAt = now;
    const ev: BoardDemandEvent = {
      board: ch.id,
      reason,
      activeViewers: this.viewerCount(ch.id),
      snapshotAgeMs: ch.lastSnapshotAt ? Math.max(0, now - ch.lastSnapshotAt) : null,
      ts: now,
    };
    return this.emit(ch, 'refresh', ev);
  }

  onBoardPut(boardId: string, now = this.now()) {
    this.get(boardId).lastSnapshotAt = now;
  }

  onBoardRead(boardId: string, now = this.now()): number {
    const ch = this.get(boardId);
    ch.lastViewedAt = now;
    const stale = !ch.lastSnapshotAt || (now - ch.lastSnapshotAt) >= this.staleMs;
    const cooled = (now - ch.lastSignalAt) >= this.minSignalGapMs;
    if (stale && cooled) return this.signal(ch, 'view', now);
    return 0;
  }

  onRefreshRequest(boardId: string, now = this.now()): number {
    const ch = this.get(boardId);
    ch.refreshRequestedAt = now;
    if ((now - ch.lastSignalAt) < 1_500) return 0;
    return this.signal(ch, 'manual', now);
  }

  tick(now = this.now()): number {
    let totalSent = 0;
    for (const ch of this.boards.values()) {
      const viewers = this.viewerCount(ch.id);
      if (viewers > 0) {
        const stale = !ch.lastSnapshotAt || (now - ch.lastSnapshotAt) >= this.activeIntervalMs;
        const cooled = (now - ch.lastSignalAt) >= this.activeIntervalMs;
        if (stale && cooled) {
          totalSent += this.signal(ch, 'active_viewers', now);
          continue;
        }
      }
      const lastActivity = Math.max(ch.lastSignalAt, ch.lastPingAt);
      if (ch.clients.size && (now - lastActivity) >= this.keepaliveMs) {
        this.ping(ch, now);
      }
    }
    return totalSent;
  }

  status(boardId: string, now = this.now()) {
    const ch = this.boards.get(boardId);
    const lastSnapshotAt = ch?.lastSnapshotAt || 0;
    return {
      board: boardId,
      activeViewers: this.viewerCount(boardId),
      bridgeClients: ch?.clients.size ?? 0,
      lastViewedAt: ch?.lastViewedAt || null,
      lastSnapshotAt: lastSnapshotAt || null,
      snapshotAgeMs: lastSnapshotAt ? Math.max(0, now - lastSnapshotAt) : null,
      refreshRequestedAt: ch?.refreshRequestedAt || null,
      staleMs: this.staleMs,
      activeIntervalMs: this.activeIntervalMs,
    };
  }

  stream(boardId: string, req: Request): Response {
    this.start();
    const ch = this.get(boardId);
    let ctrl: ReadableStreamDefaultController<Uint8Array> | null = null;
    const body = new ReadableStream<Uint8Array>({
      start: (c) => {
        ctrl = c;
        ch.clients.add(c);
        const now = this.now();
        ch.lastPingAt = now;
        try {
          c.enqueue(ENC.encode(`event: hello\ndata: ${JSON.stringify(this.status(boardId, now))}\n\n`));
          if (this.viewerCount(boardId) > 0 && (!ch.lastSnapshotAt || now - ch.lastSnapshotAt >= this.staleMs)) {
            this.signal(ch, 'active_viewers', now);
          }
        } catch {
          ch.clients.delete(c);
        }
      },
      cancel: () => {
        if (ctrl) ch.clients.delete(ctrl);
      },
    });
    req.signal.addEventListener('abort', () => {
      if (ctrl) ch.clients.delete(ctrl);
      try { ctrl?.close(); } catch {}
    }, { once: true });
    return new Response(body, {
      headers: {
        'content-type': 'text/event-stream',
        'cache-control': 'no-cache, no-transform',
        connection: 'keep-alive',
        'x-accel-buffering': 'no',
      },
    });
  }
}
