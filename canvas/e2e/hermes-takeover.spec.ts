/**
 * The Hermes plugin's room outlives the pane that hosted it (plugin/canvas_server.py's
 * host lease). Pane A hosts and gets an agent card; A's browser goes away; pane B, a fresh
 * browser with nothing in storage, takes over within the lease (15 s) plus one claim retry (5 s),
 * starts from A's last uploaded snapshot, and takes new agent cards.
 */
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";

const REPO = join(import.meta.dirname, "..", "..");
const PLUGIN = join(REPO, "plugin");
const PORT = 43482;
const BASE = `http://127.0.0.1:${PORT}`;
const TAKEOVER_MS = 15_000 + 5_000 + 10_000; // lease + claim retry + slack

let proc: ChildProcess;
let home: string;
let token: string;
const state = (f: string) => join(home, "ripple", f);
const canvasUrl = () => `${BASE}/?mode=canvas&channel=web&test=1#t=${token}`;

/** The agent's `ripple_put` tool, run the way Hermes runs it: another process, same files. */
function ripplePut(text: string) {
  const code = `import importlib.util, sys
spec = importlib.util.spec_from_file_location("ripple_plugin", sys.argv[1], submodule_search_locations=[])
m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
print(m.ripple_put({"text": sys.argv[2]}))`;
  const r = spawnSync("python3", ["-c", code, join(PLUGIN, "canvas_tools.py"), text], { env: { ...process.env, HERMES_HOME: home }, encoding: "utf8" });
  if (r.status !== 0) throw new Error(r.stderr);
  expect(JSON.parse(r.stdout)).toMatchObject({ ok: true });
}

type Win = { __ripple?: { transport: { readOnly?: boolean; isHost?: boolean }; room: { cards(): Map<string, { data: { text?: string } }> } } };
const readOnly = (p: Page) => p.evaluate(() => (window as unknown as Win).__ripple?.transport.readOnly ?? null);
const isHost = (p: Page) => p.evaluate(() => (window as unknown as Win).__ripple?.transport.isHost ?? null);
const cardsWith = (p: Page, text: string) => p.evaluate((t) =>
  [...((window as unknown as Win).__ripple?.room.cards().values() ?? [])].filter((c) => c.data.text === t).length, text);

test.beforeAll(async () => {
  home = mkdtempSync(join(tmpdir(), "ripple-takeover-"));
  proc = spawn("python3", [join(PLUGIN, "canvas_server.py"), "--port", String(PORT), "--relay", "ws://127.0.0.1:7448"], {
    env: { ...process.env, HERMES_HOME: home }, stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  proc.stdout!.on("data", (d) => (log += d));
  proc.stderr!.on("data", (d) => (log += d));
  await expect.poll(() => existsSync(state("launch.json")) || proc.exitCode !== null, { timeout: 15_000 }).toBe(true);
  if (proc.exitCode !== null) throw new Error(`canvas_server exited ${proc.exitCode}:\n${log}`);
  token = JSON.parse(readFileSync(state("launch.json"), "utf8")).token;
});

test.afterAll(() => { proc?.kill(); });

test("a fresh pane takes over the room after the hosting pane's browser is gone", async ({ browser }) => {
  test.setTimeout(TAKEOVER_MS + 60_000);

  const ctxA = await browser.newContext();
  const a = await ctxA.newPage();
  await a.goto(canvasUrl());
  await expect.poll(() => isHost(a), { timeout: 20_000 }).toBe(true);
  expect(await readOnly(a)).toBe(false);

  ripplePut("before the host left");
  await expect(a.locator(".react-flow__node", { hasText: "before the host left" })).toBeVisible({ timeout: 10_000 });
  // the host keeps the server's snapshot current (throttled to one upload per 2 s)
  await expect.poll(() => existsSync(state("snapshot.bin")), { timeout: 10_000 }).toBe(true);
  await a.waitForTimeout(2_500);
  await ctxA.close();

  const ctxB = await browser.newContext(); // nothing in storage: a new identity, no local snapshot
  const b = await ctxB.newPage();
  await b.goto(canvasUrl());
  await expect.poll(() => readOnly(b), { timeout: TAKEOVER_MS, intervals: [500] }).toBe(false);
  expect(await isHost(b)).toBe(true);
  const host = JSON.parse(readFileSync(state("host.json"), "utf8"));
  expect(host.epoch).toBe(2);

  // A's card came over once: from the snapshot, not replayed again from agent.jsonl
  await expect(b.locator(".react-flow__node", { hasText: "before the host left" })).toHaveCount(1, { timeout: 10_000 });
  expect(await cardsWith(b, "before the host left")).toBe(1);

  ripplePut("after the takeover");
  await expect(b.locator(".react-flow__node", { hasText: "after the takeover" })).toBeVisible({ timeout: 10_000 });
  await b.waitForTimeout(2_000); // a few more polls: nothing is placed twice
  expect(await cardsWith(b, "before the host left")).toBe(1);
  expect(await cardsWith(b, "after the takeover")).toBe(1);
  await ctxB.close();
});
