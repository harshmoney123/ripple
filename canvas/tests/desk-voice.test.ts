import { beforeAll, describe, expect, it, vi } from "vitest";
import { activeWorkspace, run, type Board, type Command } from "@kvnloo/canvas-wm";
import { hq } from "../src/desk/seeds";
import { artifactWin, connectStageVoice, findWindow, planVoiceCommand, prRef, runVoiceCommand, type VoiceCommand } from "../src/desk/voiceBridge";

beforeAll(() => {
  (globalThis as { location?: unknown }).location = new URL("https://studio.example.ts.net:43290/?mode=desk&board=hq");
});

const cmd = (c: Omit<VoiceCommand, "id">): VoiceCommand => ({ id: "c1", ...c });
const apply = (b: Board, cs: Command[]) => run(b, cs);
const BOARDS = [{ id: "hq", name: "Kevin · Command HQ" }, { id: "android-track", name: "Android Track" }, { id: "dirt-to-ai", name: "Dirt to AI" }];

describe("voice verbs -> canvas-wm commands", () => {
  it("zoom overview / focus / detail", () => {
    const b = hq();
    expect(planVoiceCommand(cmd({ verb: "zoom", level: "overview" }), b).commands).toEqual([{ t: "view", to: "overview" }]);
    expect(planVoiceCommand(cmd({ verb: "zoom", level: "focus" }), b).commands).toEqual([{ t: "view", to: "workspace" }]);
    expect(planVoiceCommand(cmd({ verb: "zoom", level: "detail" }), b).commands).toEqual([{ t: "view", to: "window" }]);
  });

  it("zoom detail with a target goes to that card first", () => {
    const b = hq();
    const p = planVoiceCommand(cmd({ verb: "zoom", level: "detail", target: "agent logs" }), b);
    const after = apply(b, p.commands);
    expect(activeWorkspace(after).focus).toBe("hq-reader");
    expect(p.commands.at(-1)).toEqual({ t: "view", to: "window" });
  });

  it("focus_card by spoken alias, id and title words", () => {
    const b = hq();
    expect(findWindow(b, "open agent logs")?.id).toBe("hq-reader");
    expect(findWindow(b, "hq-shipyard")?.id).toBe("hq-shipyard");
    expect(findWindow(b, "live pulse")?.id).toBe("hq-pulse");
    const p = planVoiceCommand(cmd({ verb: "focus_card", target: "the PRs" }), b);
    expect(p.ok).toBe(true);
    const after = apply(b, p.commands);
    expect(after.active).toBe("ws-shipyard");
    expect(activeWorkspace(after).focus).toBe("hq-shipyard");
  });

  it("focus_card that matches nothing says so and changes nothing", () => {
    const p = planVoiceCommand(cmd({ verb: "focus_card", target: "the moon" }), hq());
    expect(p).toMatchObject({ ok: false, commands: [], said: "I couldn't find the moon on this board." });
  });

  it("open_pr pins a readable PR card in a Voice workspace; repeating just re-focuses it", () => {
    const b = hq();
    const p = planVoiceCommand(cmd({ verb: "open_pr", target: "PR 26" }), b);
    expect(p.said).toBe("ripple PR 26 is up.");
    const after = apply(b, p.commands);
    const ws = after.workspaces.find((w) => w.id === "ws-voice")!;
    expect(ws.name).toBe("Voice");
    expect(after.active).toBe("ws-voice");
    const win = after.windows["voice-pr-kvnloo-ripple-26"]!;
    expect(win).toMatchObject({ kind: "markdown", src: "/api/desk/pr?repo=kvnloo%2Fripple&n=26&view=summary" });
    expect(activeWorkspace(after).focus).toBe(win.id);
    const again = planVoiceCommand(cmd({ verb: "open_pr", target: "pr:kvnloo/ripple#26" }), after);
    expect(again.commands.some((c) => c.t === "open" || c.t === "newWorkspace")).toBe(false);
  });

  it("open_diff shows the real diff as a code card", () => {
    const after = apply(hq(), planVoiceCommand(cmd({ verb: "open_diff", target: "elements PR 12" }), hq()).commands);
    expect(after.windows["voice-diff-kvnloo-elements-12"]).toMatchObject({ kind: "code", props: { lang: "diff" }, src: "/api/desk/pr?repo=kvnloo%2Felements&n=12&view=diff" });
  });

  it("pin_artifact infers the window kind", () => {
    expect(artifactWin("https://x.dev/shot.png").kind).toBe("image");
    expect(artifactWin("/tiles/perf/v.mp4").kind).toBe("video");
    expect(artifactWin("https://x.dev/run.patch").props).toEqual({ lang: "diff" });
    const after = apply(hq(), planVoiceCommand(cmd({ verb: "pin_artifact", url: "https://x.dev/shot.png", title: "Android build" }), hq()).commands);
    expect(Object.values(after.windows).find((w) => w.title === "Android build")?.kind).toBe("image");
  });

  it("dismiss_card closes the target, or the focused card", () => {
    const b = hq();
    const p = planVoiceCommand(cmd({ verb: "dismiss_card", target: "live pulse" }), b);
    expect(p.commands).toEqual([{ t: "close", id: "hq-pulse" }]);
    expect(apply(b, p.commands).windows["hq-pulse"]).toBeUndefined();
    const focused = activeWorkspace(b).focus;
    expect(planVoiceCommand(cmd({ verb: "dismiss_card" }), b).commands).toEqual(focused ? [{ t: "close", id: focused }] : []);
  });

  it("switch_board: workspace names first, then boards, never a made-up board", () => {
    const b = hq();
    const ws = planVoiceCommand(cmd({ verb: "switch_board", board: "streams" }), b, BOARDS);
    expect(apply(b, ws.commands).active).toBe("ws-streams");
    const other = planVoiceCommand(cmd({ verb: "switch_board", board: "android track" }), b, BOARDS);
    expect(other).toMatchObject({ ok: true, said: "Switching to Android Track." });
    expect(new URL(other.href!).searchParams.get("board")).toBe("android-track");
    expect(planVoiceCommand(cmd({ verb: "switch_board", board: "atlantis" }), b, BOARDS)).toMatchObject({ ok: false });
  });

  it("spotlight_next_attention opens the decided PR, else the Finish Line", () => {
    const b = hq();
    const pr = planVoiceCommand(cmd({ verb: "spotlight_next_attention", url: "https://github.com/kvnloo/ripple/pull/25", title: "Merge ripple#25" }), b);
    expect(pr.said).toBe("Next up: Merge ripple#25.");
    expect(apply(b, pr.commands).windows["voice-pr-kvnloo-ripple-25"]).toBeDefined();
    const fin = apply(b, planVoiceCommand(cmd({ verb: "spotlight_next_attention" }), b).commands);
    expect(activeWorkspace(fin).focus).toBe("hq-finish");
  });

  it("prRef mirrors the server parser", () => {
    expect(prRef("PR 26")).toEqual({ repo: "kvnloo/ripple", number: 26 });
    expect(prRef("z0live#293")).toEqual({ repo: "kvnloo/z0live", number: 293 });
    expect(prRef("", "https://github.com/kvnloo/elements/pull/7/files")).toEqual({ repo: "kvnloo/elements", number: 7 });
  });
});

describe("stage seam (t_9ef2a912)", () => {
  const opts = (b: Board, seen: Command[]) => ({ enabled: true, board: () => b, dispatch: (c: Command) => void seen.push(c), stageWaitMs: 50 });

  it("no stage mounted: the bridge applies the plan itself and still emits ripple:voice-command", async () => {
    const w = new EventTarget() as unknown as Window;
    const heard: unknown[] = [];
    w.addEventListener("ripple:voice-command", (e) => heard.push((e as CustomEvent).detail));
    const seen: Command[] = [];
    const r = await runVoiceCommand(cmd({ verb: "zoom", level: "overview" }), opts(hq(), seen), w);
    expect(heard).toEqual([{ id: "c1", verb: "zoom", level: "overview" }]);
    expect(seen).toEqual([{ t: "view", to: "overview" }]);
    expect(r).toMatchObject({ ok: true, by: "bridge" });
  });

  it("stage mounted and acks: its sentence wins and the bridge does not touch the board", async () => {
    const w = Object.assign(new EventTarget(), { __rippleStage: { run: () => {} } }) as unknown as Window;
    w.addEventListener("ripple:voice-command", (e) => {
      const d = (e as CustomEvent).detail;
      w.dispatchEvent(new CustomEvent("ripple:voice-ack", { detail: { verb: d.verb, ok: true, said: "PR 26 is in the spotlight." } }));
    });
    const seen: Command[] = [];
    const r = await runVoiceCommand(cmd({ verb: "open_pr", target: "PR 26" }), opts(hq(), seen), w);
    expect(r).toEqual({ ok: true, said: "PR 26 is in the spotlight.", by: "stage" });
    expect(seen).toEqual([]);
  });

  it("stage mounted but silent: the bridge acts after the wait", async () => {
    const w = Object.assign(new EventTarget(), { __rippleStage: { run: () => {} } }) as unknown as Window;
    const seen: Command[] = [];
    const r = await runVoiceCommand(cmd({ verb: "dismiss_card", target: "live pulse" }), opts(hq(), seen), w);
    expect(r.by).toBe("bridge");
    expect(seen).toEqual([{ t: "close", id: "hq-pulse" }]);
  });
});

describe("connectStageVoice (HQ stage subscribes to the voice bus)", () => {
  it("runs a fresh command, acks by stage, and ignores stale replays", async () => {
    const handlers: Record<string, (e: { data: string }) => void> = {};
    class FakeES { onopen: unknown; onerror: unknown; constructor(public url: string) { (FakeES as unknown as { last: FakeES }).last = this; } addEventListener(n: string, f: (e: { data: string }) => void) { handlers[n] = f; } close() {} }
    const g = globalThis as Record<string, unknown>;
    g.EventSource = FakeES;
    g.window = Object.assign(new EventTarget(), { location: g.location });
    const posts: unknown[] = [];
    g.fetch = vi.fn(async (_u: string, init: { body: string }) => { posts.push(JSON.parse(init.body)); return new Response("{}"); });
    const seen: string[] = [];
    const close = connectStageVoice((c) => { seen.push(c.verb); return { ok: true, said: "Done." }; });
    expect((FakeES as unknown as { last: FakeES }).last.url).toContain("/api/desk/voice-events");
    handlers.command!({ data: JSON.stringify({ id: "old", verb: "zoom", at: Date.now() - 60_000 }) });
    handlers.command!({ data: JSON.stringify({ id: "new", verb: "spotlight_next_attention", at: Date.now() }) });
    await Promise.resolve();
    expect(seen).toEqual(["spotlight_next_attention"]);
    expect(posts).toEqual([{ id: "new", ok: true, said: "Done.", by: "stage" }]);
    close();
  });
});
