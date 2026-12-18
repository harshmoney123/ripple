/**
 * Voice bus for the desk: z0live (or anything holding the review token) drives the canvas and
 * projects its live call state onto it.
 *
 *   POST /api/desk/voice-command  {verb, target?, level?, board?, url?, title?}  -> validated, broadcast, ack awaited
 *   POST /api/desk/voice-state    {phase, heard?, said?, level?, delegation?}     -> broadcast (latest kept)
 *   POST /api/desk/voice-ack      {id, ok, said?}                                -> resolves the waiting command
 *   GET  /api/desk/voice-events   text/event-stream (`?t=` works: EventSource cannot send headers)
 *
 * Events are pushed the moment they arrive (no polling); a reconnecting client gets the latest
 * state at once plus any commands it missed (Last-Event-ID), so the big screen is never stale.
 */

export const VERBS = ['focus_card', 'open_diff', 'open_pr', 'switch_board', 'zoom', 'pin_artifact', 'dismiss_card', 'spotlight_next_attention', 'show_controls'] as const;
export type Verb = (typeof VERBS)[number];
export const LEVELS = ['overview', 'focus', 'detail'] as const;
export type Level = (typeof LEVELS)[number];
export const PHASES = ['idle', 'listening', 'hearing', 'thinking', 'speaking', 'offline'] as const;
export type Phase = (typeof PHASES)[number];

export interface VoiceCommand {
  id: string;
  verb: Verb;
  target?: string;
  level?: Level;
  board?: string;
  url?: string;
  title?: string;
  /** What the voice said, for the ribbon (optional). */
  utterance?: string;
  at: number;
}

export interface VoiceState {
  phase: Phase;
  heard?: string;
  said?: string;
  level?: number;
  delegation?: { id: string; title: string; status?: string } | null;
  session?: string;
  /** Where the input came from: every input shows instantly, not only voice (Kevin 2026-12-06). */
  source?: 'voice' | 'typed' | 't3';
  /** `heard` is a live partial that will be revised. */
  partial?: boolean;
  at: number;
}

export interface VoiceAck { id: string; ok: boolean; said?: string; by?: string }

type Ok<T> = { ok: true; value: T } | { ok: false; error: string };

const str = (v: unknown, max: number): string | undefined => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);
const KEYS_CMD = new Set(['verb', 'target', 'level', 'board', 'url', 'title', 'utterance', 'id']);
const KEYS_STATE = new Set(['phase', 'heard', 'said', 'level', 'delegation', 'session', 'source', 'partial', 'at']);

/** Strict: unknown keys or a missing required argument are refused, the way z0live's tool schemas are. */
export function parseCommand(body: unknown, now = Date.now(), id: string = crypto.randomUUID()): Ok<VoiceCommand> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { ok: false, error: 'JSON object required' };
  const b = body as Record<string, unknown>;
  const extra = Object.keys(b).filter((k) => !KEYS_CMD.has(k));
  if (extra.length) return { ok: false, error: `unknown field: ${extra.join(', ')}` };
  const verb = b.verb as Verb;
  if (!VERBS.includes(verb)) return { ok: false, error: `verb must be one of ${VERBS.join('|')}` };
  const cmd: VoiceCommand = { id: str(b.id, 64) ?? id, verb, at: now };
  const target = str(b.target, 200), board = str(b.board, 80), url = str(b.url, 2000), title = str(b.title, 200), utterance = str(b.utterance, 500);
  if (target) cmd.target = target;
  if (board) cmd.board = board;
  if (title) cmd.title = title;
  if (utterance) cmd.utterance = utterance;
  if (url) {
    if (!/^(https:\/\/|\/)/.test(url)) return { ok: false, error: 'url must be https:// or a same-origin path' };
    cmd.url = url;
  }
  if (b.level !== undefined) {
    if (!LEVELS.includes(b.level as Level)) return { ok: false, error: `level must be one of ${LEVELS.join('|')}` };
    cmd.level = b.level as Level;
  }
  if (verb === 'zoom' && !cmd.level) return { ok: false, error: 'zoom needs level' };
  if (verb === 'switch_board' && !cmd.board && !cmd.target) return { ok: false, error: 'switch_board needs board' };
  if ((verb === 'focus_card' || verb === 'open_diff' || verb === 'open_pr') && !cmd.target && !cmd.url) return { ok: false, error: `${verb} needs target` };
  if (verb === 'pin_artifact' && !cmd.url && !cmd.target) return { ok: false, error: 'pin_artifact needs url or target' };
  if (verb === 'switch_board' && cmd.board && !/^[a-z0-9][a-z0-9 _-]{0,79}$/i.test(cmd.board)) return { ok: false, error: 'board' };
  return { ok: true, value: cmd };
}

export function parseState(body: unknown, now = Date.now()): Ok<VoiceState> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { ok: false, error: 'JSON object required' };
  const b = body as Record<string, unknown>;
  const extra = Object.keys(b).filter((k) => !KEYS_STATE.has(k));
  if (extra.length) return { ok: false, error: `unknown field: ${extra.join(', ')}` };
  if (!PHASES.includes(b.phase as Phase)) return { ok: false, error: `phase must be one of ${PHASES.join('|')}` };
  const s: VoiceState = { phase: b.phase as Phase, at: typeof b.at === 'number' && Number.isFinite(b.at) ? b.at : now };
  const heard = str(b.heard, 500), said = str(b.said, 500), session = str(b.session, 100);
  if (heard) s.heard = heard;
  if (said) s.said = said;
  if (session) s.session = session;
  if (b.source !== undefined) {
    if (b.source !== 'voice' && b.source !== 'typed' && b.source !== 't3') return { ok: false, error: 'source must be voice|typed|t3' };
    s.source = b.source;
  }
  if (typeof b.partial === 'boolean') s.partial = b.partial;
  if (typeof b.level === 'number' && Number.isFinite(b.level)) s.level = Math.max(0, Math.min(1, b.level));
  if (b.delegation === null) s.delegation = null;
  else if (b.delegation !== undefined) {
    const d = b.delegation as Record<string, unknown>;
    const id = str(d?.id, 100), title = str(d?.title, 200);
    if (!id || !title) return { ok: false, error: 'delegation needs id and title' };
    s.delegation = { id, title, ...(str(d.status, 40) ? { status: str(d.status, 40)! } : {}) };
  }
  return { ok: true, value: s };
}

/** "PR 26", "ripple#26", "kvnloo/ripple#26", a github PR url -> {repo, number}. */
export function parsePrRef(target: string, defaultRepo = 'kvnloo/ripple'): { repo: string; number: number } | null {
  const t = target.trim();
  let m = /github\.com\/([\w.-]+\/[\w.-]+)\/pull\/(\d+)/i.exec(t);
  if (m) return { repo: m[1]!, number: Number(m[2]) };
  m = /^(?:pr:)?([\w.-]+\/[\w.-]+)#(\d+)$/i.exec(t);
  if (m) return { repo: m[1]!, number: Number(m[2]) };
  m = /^(?:pr:)?([\w.-]+)#(\d+)$/i.exec(t);
  if (m) return { repo: `kvnloo/${m[1]}`, number: Number(m[2]) };
  m = /(?:^|\b)(?:([\w.-]+)\s+)?(?:pr|pull request|#)\s*#?\s*(\d+)\b/i.exec(t) ?? /^#?(\d+)$/.exec(t);
  if (m) {
    const [num, word] = m.length === 3 ? [m[2], m[1]] : [m[1], undefined];
    const repo = word && !/^(the|open|show|put|pr|pull|request|on|to|focus|diff|zoom|into|at)$/i.test(word) ? `kvnloo/${word.toLowerCase()}` : defaultRepo;
    return { repo, number: Number(num) };
  }
  return null;
}

/** One sentence z0live can speak when no desk answered for itself. */
export function confirmation(c: VoiceCommand, delivered: number): string {
  if (!delivered) return 'Ripple got it, but no desk is open to show it.';
  const what = (c.verb === 'open_pr' || c.verb === 'open_diff' ? c.title ?? c.target : c.target ?? c.board ?? c.title ?? c.url) ?? '';
  switch (c.verb) {
    case 'focus_card': return `Focused ${what} on Ripple.`;
    case 'open_diff': return `The ${what} diff is on Ripple.`;
    case 'open_pr': return `${what} is on Ripple.`;
    case 'switch_board': return `Switched Ripple to ${what}.`;
    case 'zoom': return c.level === 'overview' ? 'Zoomed Ripple out to the overview.' : c.level === 'detail' ? 'Zoomed Ripple into the detail.' : 'Ripple is focused on the current workspace.';
    case 'pin_artifact': return `Pinned ${what || 'it'} on Ripple.`;
    case 'dismiss_card': return what ? `Dismissed ${what}.` : 'Dismissed it.';
    case 'spotlight_next_attention': return 'Ripple is showing what needs you next.';
    case 'show_controls': return 'Ripple controls are showing.';
  }
}

export interface Client { send(chunk: string): void; close(): void }

/** In-memory fan-out. One instance per server; tests make their own. */
export class VoiceHub {
  private clients = new Set<Client>();
  private seq = 0;
  private ring: { seq: number; frame: string }[] = [];
  private waiting = new Map<string, (a: VoiceAck) => void>();
  state: VoiceState = { phase: 'offline', at: 0 };
  last: VoiceCommand | null = null;
  constructor(private keep = 50) {}

  get size() { return this.clients.size; }

  private frame(event: string, data: unknown) {
    const seq = ++this.seq;
    const frame = `id: ${seq}\nevent: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    return { seq, frame };
  }

  private fan(frame: string) {
    for (const c of this.clients) {
      try { c.send(frame); } catch { this.clients.delete(c); }
    }
  }

  /** Attach a client; replays the latest state and every command after `lastId`. */
  attach(c: Client, lastId?: number): () => void {
    c.send(`retry: 1500\n: ripple voice bus\n\n`);
    if (this.state.at) c.send(`event: state\ndata: ${JSON.stringify(this.state)}\n\n`);
    if (lastId !== undefined && Number.isFinite(lastId)) for (const r of this.ring) if (r.seq > lastId) c.send(r.frame);
    this.clients.add(c);
    return () => this.clients.delete(c);
  }

  publishState(s: VoiceState) {
    this.state = s;
    this.fan(this.frame('state', s).frame);
  }

  /** Broadcast a command and wait (bounded) for the first desk to say it applied it. */
  async command(c: VoiceCommand, waitMs = 2500): Promise<{ delivered: number; ack: VoiceAck | null }> {
    this.last = c;
    const f = this.frame('command', c);
    this.ring.push(f);
    if (this.ring.length > this.keep) this.ring.shift();
    const delivered = this.clients.size;
    if (!delivered || waitMs <= 0) { this.fan(f.frame); return { delivered, ack: null }; }
    const ack = new Promise<VoiceAck | null>((res) => {
      const t = setTimeout(() => { this.waiting.delete(c.id); res(null); }, waitMs);
      this.waiting.set(c.id, (a) => { clearTimeout(t); this.waiting.delete(c.id); res(a); });
    });
    this.fan(f.frame);
    return { delivered, ack: await ack };
  }

  ack(body: unknown): boolean {
    const b = body as Record<string, unknown> | null;
    const id = str(b?.id, 64);
    if (!id || typeof b?.ok !== 'boolean') return false;
    const a: VoiceAck = { id, ok: b.ok, ...(str(b.said, 300) ? { said: str(b.said, 300)! } : {}), ...(str(b.by, 40) ? { by: str(b.by, 40)! } : {}) };
    this.fan(this.frame('ack', a).frame);
    const w = this.waiting.get(id);
    if (w) w(a);
    return !!w;
  }

  /** A text/event-stream Response wired to this hub (heartbeat keeps proxies and Safari from idling it out). */
  stream(req: Request): Response {
    const enc = new TextEncoder();
    const lastRaw = req.headers.get('last-event-id') ?? new URL(req.url).searchParams.get('after');
    let detach = () => {}, beat: ReturnType<typeof setInterval> | undefined;
    const body = new ReadableStream<Uint8Array>({
      start: (ctl) => {
        const client: Client = { send: (s) => ctl.enqueue(enc.encode(s)), close: () => { try { ctl.close(); } catch {} } };
        detach = this.attach(client, lastRaw ? Number(lastRaw) : undefined);
        beat = setInterval(() => { try { ctl.enqueue(enc.encode(`: beat\n\n`)); } catch { detach(); clearInterval(beat); } }, 15000);
        req.signal?.addEventListener('abort', () => { detach(); clearInterval(beat); client.close(); });
      },
      cancel: () => { detach(); clearInterval(beat); },
    });
    return new Response(body, { headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no', connection: 'keep-alive' } });
  }
}

/**
 * Server-side enrichment: verbs that need data the desk might not have yet. `open_pr`/`open_diff`
 * get a canonical PR url; `spotlight_next_attention` gets HQ's decided action.
 */
export function enrich(c: VoiceCommand, next?: () => { title: string; url?: string; why?: string; kind?: string } | null): VoiceCommand {
  if ((c.verb === 'open_pr' || c.verb === 'open_diff') && !c.url && c.target) {
    const pr = parsePrRef(c.target);
    if (pr) {
      c.url = `https://github.com/${pr.repo}/pull/${pr.number}${c.verb === 'open_diff' ? '/files' : ''}`;
      c.title ??= `${pr.repo.split('/')[1]} PR ${pr.number}`;
      c.target = `pr:${pr.repo}#${pr.number}`;
    }
  }
  if (c.verb === 'spotlight_next_attention' && next) {
    const a = next();
    if (a) {
      c.title ??= a.title;
      if (a.url && !c.url) c.url = a.url;
    }
  }
  return c;
}
