/**
 * Voice bridge: z0live drives the desk, and the desk shows what z0live is hearing and doing.
 *
 * Server side is `server/voice.ts` (POST /api/desk/voice-command|voice-state, SSE /api/desk/voice-events).
 * This file is the client half:
 *  - one EventSource per desk tab (token in `?t=`: EventSource cannot send headers);
 *  - every `state` event becomes `window` CustomEvent `ripple:voice-status` (the Attention stage's
 *    bottom-edge pill listens, t_9ef2a912) and React state for the fallback ribbon;
 *  - every `command` event becomes `ripple:voice-command`. If the stage answers with `ripple:voice-ack`
 *    we relay its sentence; if no stage is mounted (or it stays quiet), `planVoiceCommand` turns the verb
 *    into canvas-wm commands here, and we ack with our own sentence. Either way the ack goes back to the
 *    server so z0live can speak one honest sentence.
 */
import { useEffect, useRef, useState } from "react";
import type { Board, Command, Win } from "@kvnloo/canvas-wm";
import { withT } from "@ripple/web/auth";

export type VoiceVerb = "focus_card" | "open_diff" | "open_pr" | "switch_board" | "zoom" | "pin_artifact" | "dismiss_card" | "spotlight_next_attention" | "show_controls";
export type VoicePhase = "idle" | "listening" | "hearing" | "thinking" | "speaking" | "offline";

export interface VoiceCommand {
  id: string;
  verb: VoiceVerb;
  target?: string;
  level?: "overview" | "focus" | "detail";
  board?: string;
  url?: string;
  title?: string;
  utterance?: string;
  at?: number;
}

export interface VoiceStatus {
  phase: VoicePhase;
  level?: number;
  heard?: string;
  said?: string;
  delegation?: { id: string; title: string; status?: string } | null;
  source?: "voice" | "typed" | "t3";
  partial?: boolean;
  at?: number;
}

export interface VoicePlan {
  ok: boolean;
  commands: Command[];
  /** Navigate here after acking (board switch reloads the desk). */
  href?: string;
  said: string;
}

const VOICE_WS = "ws-voice";
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9#]+/g, " ").trim();

/** Spoken names for HQ's fixed windows ("open agent logs" -> the transcript reader). */
const ALIASES: [RegExp, string][] = [
  [/\b(agent )?logs?\b|\btranscripts?\b|\breader\b/, "hq-reader"],
  [/\bchats?\b|\binbox\b/, "hq-inbox"],
  [/\bprs?\b|\bpull requests?\b|\bshipyard\b/, "hq-shipyard"],
  [/\bfinish( line)?\b|\battention\b|\bneeds you\b/, "hq-finish"],
  [/\bpulse\b|\bright now\b/, "hq-pulse"],
  [/\bstreams?\b|\btracks?\b/, "hq-streams"],
  [/\bboards?\b/, "hq-boards"],
];

/** "PR 26", "elements PR 12", "pr:kvnloo/ripple#26", a github url -> repo + number. Mirrors server/voice.ts parsePrRef. */
export function prRef(target = "", url = ""): { repo: string; number: number } | null {
  const m = /github\.com\/([\w.-]+\/[\w.-]+)\/pull\/(\d+)/i.exec(url) ?? /github\.com\/([\w.-]+\/[\w.-]+)\/pull\/(\d+)/i.exec(target)
    ?? /^(?:pr:)?([\w.-]+\/[\w.-]+)#(\d+)$/i.exec(target.trim());
  if (m) return { repo: m[1]!, number: Number(m[2]) };
  const s = /^(?:pr:)?([\w.-]+)#(\d+)$/i.exec(target.trim());
  if (s) return { repo: `kvnloo/${s[1]}`, number: Number(s[2]) };
  const w = /(?:([\w.-]+)\s+)?(?:pr|pull request)\s*#?\s*(\d+)\b/i.exec(target);
  if (w) return { repo: w[1] && !/^(the|open|show|put|on|to|focus|diff)$/i.test(w[1]) ? `kvnloo/${w[1].toLowerCase()}` : "kvnloo/ripple", number: Number(w[2]) };
  return null;
}

/** Find a window by id, spoken alias, HQ view, or title words. */
export function findWindow(board: Board, target: string): Win | undefined {
  const t = target.trim();
  if (!t) return undefined;
  const byId = board.windows[t] ?? board.windows[t.replace(/^(card|win|window):/, "")];
  if (byId) return byId;
  const n = norm(t);
  const wins = Object.values(board.windows);
  const pr = prRef(t);
  if (pr) {
    const hit = wins.find((w) => w.id === prWinId(pr.repo, pr.number, "pr") || w.id === prWinId(pr.repo, pr.number, "diff"));
    if (hit) return hit;
  }
  for (const [re, id] of ALIASES) if (re.test(n) && board.windows[id]) return board.windows[id];
  const hv = wins.find((w) => typeof w.props?.hqView === "string" && norm(String(w.props.hqView)) === n);
  if (hv) return hv;
  const words = n.split(" ").filter((x) => x.length > 1 && !["the", "on", "ripple", "card", "window", "show", "open"].includes(x));
  if (!words.length) return undefined;
  let best: { w: Win; score: number } | undefined;
  for (const w of wins) {
    const title = norm(`${w.title} ${w.src ?? ""}`);
    const score = words.filter((x) => title.includes(x)).length / words.length;
    if (score > (best?.score ?? 0)) best = { w, score };
  }
  return best && best.score >= 0.5 ? best.w : undefined;
}

const prWinId = (repo: string, n: number, kind: "pr" | "diff") => `voice-${kind}-${repo.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-${n}`;
const wsIndex = (board: Board, winId: string) => board.workspaces.findIndex((w) => w.order.includes(winId));

/** Go to the window's workspace, focus it, fill the screen with it. */
function show(board: Board, id: string): Command[] {
  const i = wsIndex(board, id);
  return [...(i >= 0 ? [{ t: "goto", ws: i + 1 } as Command] : []), { t: "focus", to: { id } }, { t: "view", to: "window" }];
}

/** Put a new window in the Voice workspace (made on first use) and show it; an existing one is just shown. */
function pin(board: Board, win: Win): Command[] {
  if (board.windows[win.id]) return show(board, win.id);
  const has = board.workspaces.some((w) => w.id === VOICE_WS);
  const n = board.workspaces.length;
  return [
    ...(has ? [] : [{ t: "newWorkspace", id: VOICE_WS, name: "Voice", kind: "review", layout: "master-stack" } as Command]),
    { t: "goto", ws: has ? board.workspaces.findIndex((w) => w.id === VOICE_WS) + 1 : n + 1 },
    { t: "open", win, ws: VOICE_WS },
    { t: "focus", to: { id: win.id } },
    { t: "view", to: "window" },
  ];
}

const KIND_BY_EXT: Record<string, Win["kind"]> = { png: "image", jpg: "image", jpeg: "image", webp: "image", gif: "image", svg: "image", mp4: "video", webm: "video", mov: "video", pdf: "pdf", md: "markdown", glb: "glb", mp3: "audio", ts: "code", tsx: "code", py: "code", json: "code", txt: "code", diff: "code", patch: "code" };
export function artifactWin(url: string, title?: string): Win {
  const ext = /\.([a-z0-9]+)(?:[?#].*)?$/i.exec(url)?.[1]?.toLowerCase() ?? "";
  const kind = KIND_BY_EXT[ext] ?? "web";
  const id = `voice-pin-${url.replace(/^https?:\/\//, "").replace(/[^a-z0-9]+/gi, "-").toLowerCase().slice(-48)}`;
  return { id, kind, title: title ?? url.split("/").filter(Boolean).pop() ?? url, src: url, props: kind === "code" ? { lang: ext === "patch" ? "diff" : ext } : {} };
}

/**
 * Pure: one voice verb -> canvas-wm commands (+ the sentence to speak). `boards` are the saved boards
 * (GET /api/boards) plus the seeds, for switch_board.
 */
export function planVoiceCommand(c: VoiceCommand, board: Board, boards: { id: string; name: string }[] = []): VoicePlan {
  const no = (said: string): VoicePlan => ({ ok: false, commands: [], said });
  switch (c.verb) {
    case "zoom": {
      const to = c.level === "overview" ? "overview" : c.level === "detail" ? "window" : "workspace";
      const w = c.target && c.level !== "overview" ? findWindow(board, c.target) : undefined;
      if (c.target && c.level !== "overview" && !w) return no(`I couldn't find ${c.target} on this board.`);
      if (w) return { ok: true, commands: [...show(board, w.id).slice(0, -1), { t: "view", to }], said: `Zoomed into ${w.title}.` };
      return { ok: true, commands: [{ t: "view", to }], said: c.level === "overview" ? "Zoomed out to everything." : c.level === "detail" ? "Zoomed into the focused card." : "Fitted the workspace." };
    }
    case "focus_card": {
      const w = findWindow(board, c.target ?? "");
      if (w) return { ok: true, commands: show(board, w.id), said: `Focused ${w.title}.` };
      const ws = board.workspaces.findIndex((x) => norm(x.name) === norm(c.target ?? "") || norm(c.target ?? "").includes(norm(x.name)));
      if (ws >= 0) return { ok: true, commands: [{ t: "goto", ws: ws + 1 }, { t: "view", to: "workspace" }], said: `Showing ${board.workspaces[ws]!.name}.` };
      if (prRef(c.target ?? "", c.url)) return planVoiceCommand({ ...c, verb: "open_pr" }, board, boards);
      return no(`I couldn't find ${c.target} on this board.`);
    }
    case "open_pr":
    case "open_diff": {
      const pr = prRef(c.target, c.url);
      if (!pr) return no(`I couldn't tell which PR ${c.target ?? ""} is.`);
      const kind = c.verb === "open_diff" ? "diff" : "pr";
      const name = `${pr.repo.split("/")[1]} PR ${pr.number}`;
      const win: Win = kind === "diff"
        ? { id: prWinId(pr.repo, pr.number, "diff"), kind: "code", title: `${name} · diff`, src: `/api/desk/pr?repo=${encodeURIComponent(pr.repo)}&n=${pr.number}&view=diff`, props: { lang: "diff" } }
        : { id: prWinId(pr.repo, pr.number, "pr"), kind: "markdown", title: name, src: `/api/desk/pr?repo=${encodeURIComponent(pr.repo)}&n=${pr.number}&view=summary` };
      return { ok: true, commands: pin(board, win), said: kind === "diff" ? `The ${name} diff is up.` : `${name} is up.` };
    }
    case "pin_artifact": {
      const url = c.url ?? (/^(https:\/\/|\/)/.test(c.target ?? "") ? c.target! : "");
      if (!url) {
        const w = findWindow(board, c.target ?? "");
        return w ? { ok: true, commands: show(board, w.id), said: `${w.title} is up.` } : no(`I couldn't find ${c.target}.`);
      }
      const win = artifactWin(url, c.title);
      return { ok: true, commands: pin(board, win), said: `Pinned ${win.title}.` };
    }
    case "dismiss_card": {
      const ws = board.workspaces.find((w) => w.id === board.active);
      const w = c.target ? findWindow(board, c.target) : ws?.focus ? board.windows[ws.focus] : undefined;
      if (!w) return no(c.target ? `I couldn't find ${c.target}.` : "Nothing is focused to dismiss.");
      return { ok: true, commands: [{ t: "close", id: w.id }], said: `Dismissed ${w.title}.` };
    }
    case "switch_board": {
      const want = norm(c.board ?? c.target ?? "");
      const ws = board.workspaces.findIndex((x) => norm(x.name) === want || want.includes(norm(x.name)) && norm(x.name).length > 2);
      if (ws >= 0) return { ok: true, commands: [{ t: "goto", ws: ws + 1 }, { t: "view", to: "workspace" }], said: `Showing ${board.workspaces[ws]!.name}.` };
      const slug = want.replace(/ /g, "-");
      const hit = boards.find((b) => b.id === slug || norm(b.name) === want)
        ?? boards.find((b) => b.id.includes(slug) || norm(b.name).includes(want) || want.split(" ").every((x) => norm(`${b.id} ${b.name}`).includes(x)));
      if (!hit) return no(`There's no board called ${c.board ?? c.target}.`);
      if (hit.id === board.id) return { ok: true, commands: [{ t: "view", to: "overview" }], said: `Already on ${hit.name}.` };
      const u = new URL(location.href);
      u.searchParams.set("mode", "desk");
      u.searchParams.set("board", hit.id);
      return { ok: true, commands: [], href: u.toString(), said: `Switching to ${hit.name}.` };
    }
    case "spotlight_next_attention": {
      const pr = prRef("", c.url);
      if (pr) return { ...planVoiceCommand({ ...c, verb: "open_pr", target: `${pr.repo}#${pr.number}` }, board, boards), said: `Next up: ${c.title ?? `PR ${pr.number}`}.` };
      const finish = board.windows["hq-finish"];
      if (finish) return { ok: true, commands: show(board, finish.id), said: c.title ? `Next up: ${c.title}.` : "Here's what needs you." };
      return no("Nothing is waiting on you.");
    }
    case "show_controls":
      return { ok: true, commands: [], said: "Controls are up." };
  }
}

export interface BridgeOptions {
  /** Only HQ-style desks listen; tests and demos may turn it off. */
  enabled: boolean;
  board: () => Board;
  dispatch: (c: Command) => void;
  boards?: () => { id: string; name: string }[];
  /** How long the Attention stage gets to answer before the bridge acts itself. */
  stageWaitMs?: number;
}

type StageWindow = Window & { __rippleStage?: { run(cmd: unknown): unknown } };

/** Post a JSON body the way the desk's other writes do (CSRF header; bearer comes from the patched fetch). */
const post = (path: string, body: unknown) =>
  fetch(path, { method: "POST", headers: { "content-type": "application/json", "x-ripple": "1" }, body: JSON.stringify(body) }).catch(() => undefined);

/** Run one command: the stage first (if mounted), the bridge's own plan otherwise. Resolves with the ack sent. */
export function runVoiceCommand(cmd: VoiceCommand, o: BridgeOptions, w: StageWindow = window): Promise<{ ok: boolean; said: string; by: string; href?: string }> {
  return new Promise((done) => {
    let settled = false;
    const finish = (r: { ok: boolean; said: string; by: string; href?: string }) => {
      if (settled) return;
      settled = true;
      w.removeEventListener("ripple:voice-ack", onAck as EventListener);
      done(r);
    };
    const onAck = (e: CustomEvent<{ verb?: string; ok?: boolean; said?: string; id?: string }>) => {
      const d = e.detail ?? {};
      if (d.id ? d.id !== cmd.id : d.verb !== cmd.verb) return;
      finish({ ok: !!d.ok, said: d.said ?? (d.ok ? "Done." : "Ripple could not do that."), by: "stage" });
    };
    w.addEventListener("ripple:voice-ack", onAck as EventListener);
    w.dispatchEvent(new CustomEvent("ripple:voice-command", { detail: { ...cmd } }));
    const self = () => {
      const plan = planVoiceCommand(cmd, o.board(), o.boards?.() ?? []);
      for (const c of plan.commands) o.dispatch(c);
      finish({ ok: plan.ok, said: plan.said, by: "bridge", href: plan.href });
    };
    if (!w.__rippleStage) queueMicrotask(self);
    else setTimeout(self, o.stageWaitMs ?? 600);
  });
}

/** Subscribe the desk to the voice bus. Returns the live call state for the edge ribbon. */
export function useVoiceBridge(o: BridgeOptions): VoiceStatus & { connected: boolean } {
  const [status, setStatus] = useState<VoiceStatus>({ phase: "offline" });
  const [connected, setConnected] = useState(false);
  const opts = useRef(o);
  opts.current = o;
  useEffect(() => {
    if (!o.enabled || typeof EventSource === "undefined") return;
    const es = new EventSource(withT("/api/desk/voice-events"));
    const queue: VoiceCommand[] = [];
    let busy = false;
    const pump = async () => {
      if (busy) return;
      busy = true;
      while (queue.length) {
        const cmd = queue.shift()!;
        const r = await runVoiceCommand(cmd, opts.current);
        await post("/api/desk/voice-ack", { id: cmd.id, ok: r.ok, said: r.said, by: r.by });
        if (r.href) { location.href = r.href; break; }
      }
      busy = false;
    };
    es.onopen = () => setConnected(true);
    es.onerror = () => setConnected(false);
    es.addEventListener("state", (e) => {
      const s = JSON.parse((e as MessageEvent).data) as VoiceStatus;
      setStatus(s);
      window.dispatchEvent(new CustomEvent("ripple:voice-status", { detail: { ...s, at: s.at ?? Date.now() } }));
    });
    es.addEventListener("command", (e) => {
      const c = JSON.parse((e as MessageEvent).data) as VoiceCommand;
      if (Date.now() - (c.at ?? Date.now()) > 30_000) return; // a replay of something long done
      queue.push(c);
      void pump();
    });
    return () => { es.close(); setConnected(false); };
  }, [o.enabled]);
  return { ...status, connected };
}

/**
 * Stage-side subscription: the Attention stage (board=hq) has no `<Desk>`, so it never mounted `useVoiceBridge`
 * and the server saw `clients: 0`. This opens the same SSE bus, republishes `state` as `ripple:voice-status`,
 * runs each fresh `command` through the stage's own `run` and posts the ack (`by: "stage"`). Returns a closer.
 */
export function connectStageVoice(run: (c: VoiceCommand) => { ok: boolean; said: string }, onConnection?: (up: boolean) => void): () => void {
  if (typeof EventSource === "undefined") return () => undefined;
  const es = new EventSource(withT("/api/desk/voice-events"));
  es.onopen = () => onConnection?.(true);
  es.onerror = () => onConnection?.(false);
  es.addEventListener("state", (e) => {
    try {
      const s = JSON.parse((e as MessageEvent).data) as VoiceStatus;
      window.dispatchEvent(new CustomEvent("ripple:voice-status", { detail: { ...s, at: s.at ?? Date.now() } }));
    } catch { /* malformed frame */ }
  });
  es.addEventListener("command", (e) => {
    let c: VoiceCommand;
    try { c = JSON.parse((e as MessageEvent).data) as VoiceCommand; } catch { return; }
    if (Date.now() - (c.at ?? Date.now()) > 30_000) return; // replay of something long done
    let r: { ok: boolean; said: string };
    try { r = run(c); } catch (err) { r = { ok: false, said: err instanceof Error ? err.message : "Ripple could not do that." }; }
    void post("/api/desk/voice-ack", { id: c.id, ok: r.ok, said: r.said, by: "stage" });
  });
  return () => { es.close(); onConnection?.(false); };
}
