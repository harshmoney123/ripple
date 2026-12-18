/**
 * The unified multiplayer desk, end to end against the real server: two browsers on
 * `bin/ripple-review SESSION --host 127.0.0.1` (server/serve.ts + server/room.ts) open
 * `/?mode=desk&board=physics` and share one room. Loopback needs no token and is a secure context;
 * every POST still carries `x-ripple: 1`.
 *
 * Covers: presence (2 peers), a decision picked in A shows live in B, a transcript line and a bot
 * ghost posted to /ingest reach both, Drop in A reveals the ghost in B, the invite sheet's tabs and
 * its "Send test ghost" button, and no console errors, at 1440x900 and 390x844.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { RELAY_PORT } from "../playwright.config";

const REPO = join(import.meta.dirname, "..", "..");
const SNAPSHOT = JSON.parse(readFileSync(join(import.meta.dirname, "fixtures", "physics-snapshot.json"), "utf8"));
const VIEWPORTS = [{ width: 1440, height: 900 }, { width: 390, height: 844 }];

type Server = { proc: ChildProcess; base: string; log: () => string };

const freePort = () => new Promise<number>((res, rej) => {
  const s = createServer();
  s.once("error", rej);
  s.listen(0, "127.0.0.1", () => { const p = (s.address() as { port: number }).port; s.close(() => res(p)); });
});

/** bin/ripple-review on a scratch session holding the physics fixture; resolves once it is listening. */
async function startServer(): Promise<Server> {
  const session = mkdtempSync(join(tmpdir(), "ripple-mp-desk-"));
  writeFileSync(join(session, "manifest.json"), JSON.stringify({ session_id: `mp-desk-${Date.now()}`, title: "Multiplayer desk e2e", built: new Date().toISOString(), cards: [] }));
  mkdirSync(join(session, "data", "boards"), { recursive: true });
  writeFileSync(join(session, "data", "boards", "physics.json"), JSON.stringify({ v: 1, id: "physics", name: "Physics Control Center", snapshot: SNAPSHOT }));
  const port = await freePort();
  // RIPPLE_CANVAS_BUILD=0: playwright.config.ts's web server already built canvas/dist.
  const proc = spawn(join(REPO, "bin/ripple-review"), [session, "--host", "127.0.0.1", "--port", String(port), "--no-whisper", "--relay", `ws://127.0.0.1:${RELAY_PORT}`], {
    cwd: REPO, env: { ...process.env, RIPPLE_CANVAS_BUILD: "0" }, stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  proc.stdout!.on("data", (d) => (log += d));
  proc.stderr!.on("data", (d) => (log += d));
  await expect.poll(() => existsSync(join(session, "URL.txt")) || proc.exitCode !== null, { timeout: 30_000 }).toBe(true);
  if (proc.exitCode !== null) throw new Error(`ripple-review exited ${proc.exitCode}:\n${log}`);
  return { proc, base: `http://127.0.0.1:${port}`, log: () => log };
}

async function openDesk(browser: Browser, base: string, viewport: { width: number; height: number }, name: string) {
  const ctx = await browser.newContext({ viewport, hasTouch: viewport.width < 700 });
  // A stable display name per context, so B can see who picked.
  await ctx.addInitScript((n) => { try { localStorage.setItem("ripple.room.name", n); } catch { /* ignore */ } }, name);
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("response", (r) => { if (r.status() >= 400 && r.url().startsWith(base)) errors.push(`${r.status()} ${r.url()}`); });
  await page.goto(`${base}/?mode=desk&board=physics`);
  await expect(page.getByTestId("board")).toBeVisible();
  await expect(page.getByTestId("room-presence")).toHaveAttribute("data-connected", "1");
  // the presence bar sits in the board top bar, outside .dk: it must carry its own token scope (an unscoped bar renders with gap:0, no pill chrome)
  await expect(page.getByTestId("room-presence")).toHaveCSS("column-gap", "8px");
  await expect(page.getByTestId("room-invite")).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  return { ctx, page, errors };
}

// page.request resolves relative paths against the config baseURL (vite preview), so go absolute.
const post = (page: Page, path: string, data: unknown, headers: Record<string, string> = {}) =>
  page.request.post(new URL(path, page.url()).href, { data, headers: { "x-ripple": "1", ...headers } });

/** No two of these overlap, and each stays inside the viewport. */
async function noOverlap(page: Page, ids: string[]) {
  const boxes = (await Promise.all(ids.map(async (id) => {
    const l = page.getByTestId(id).first();
    return (await l.isVisible()) ? { id, b: (await l.boundingBox())! } : null;
  }))).filter((x): x is { id: string; b: { x: number; y: number; width: number; height: number } } => !!x);
  const vp = page.viewportSize()!;
  for (const { id, b } of boxes) {
    expect(b.x, `${id} left edge`).toBeGreaterThanOrEqual(-1);
    expect(b.x + b.width, `${id} right edge`).toBeLessThanOrEqual(vp.width + 1);
  }
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i]!.b, c = boxes[j]!.b;
    const hit = a.x < c.x + c.width - 1 && c.x < a.x + a.width - 1 && a.y < c.y + c.height - 1 && c.y < a.y + a.height - 1;
    expect(hit, `${boxes[i]!.id} overlaps ${boxes[j]!.id}`).toBe(false);
  }
}

for (const vp of VIEWPORTS) {
  test(`multiplayer desk @${vp.width}: presence, live decision, transcript + ghost, drop, invite`, async ({ browser }) => {
    const srv = await startServer();
    const ctxs: BrowserContext[] = [];
    try {
      const A = await openDesk(browser, srv.base, vp, "Ada Lovelace");
      ctxs.push(A.ctx);
      const B = await openDesk(browser, srv.base, vp, "Bea Bot");
      ctxs.push(B.ctx);

      // presence: each sees the other
      await expect(A.page.getByTestId("room-peers")).toHaveAttribute("data-count", "1");
      await expect(B.page.getByTestId("room-peers")).toHaveAttribute("data-count", "1");
      await expect(B.page.getByTestId("room-peer")).toContainText("Ada Lovelace");

      // a decision picked in A shows live in B
      for (const p of [A.page, B.page]) { await p.getByTestId("view-btn").click(); await p.getByTestId("view-btn-menu").getByRole("menuitemradio", { name: /^Decisions/ }).click(); }
      const decA = A.page.getByTestId("decision").first();
      const action = decA.locator(".bd-acts button").first();
      const kind = (await action.textContent())!.trim();
      await action.click();
      await expect(action).toHaveAttribute("aria-pressed", "true");
      const pickB = B.page.getByTestId("decision").first().getByTestId("decision-pick");
      await expect(pickB).toContainText(kind);
      await expect(pickB).toContainText("Ada Lovelace");

      // a transcript line (session caller) and a scoped bot's ghost reach both
      expect((await post(A.page, "/api/room/physics/ingest", { type: "transcript", speaker: "Grace", text: "Ship the sync gate", final: true })).ok()).toBe(true);
      const minted = await (await post(A.page, "/api/room/physics/bots", { name: "meet" })).json();
      expect(minted.token).toMatch(/^rpb_/);
      const bot = { authorization: `Bearer ${minted.token}` };
      // (scoping of rpb_ tokens away from /api/boards, /api/hq and admin routes is asserted in token mode
      // by tests/room.test.ts; loopback has no session token to scope against)
      const g = await post(A.page, "/api/room/physics/ingest", { type: "ghost", kind: "note", title: "Gate the sync on checks", body: "From the meeting." }, bot);
      expect(g.ok()).toBe(true);
      for (const p of [A.page, B.page]) {
        await expect(p.getByTestId("room-transcript")).toContainText("Ship the sync gate");
        await expect(p.getByTestId("room-ghost")).toHaveCount(1);
        await expect(p.getByTestId("room-ghost")).toContainText("Gate the sync on checks");
      }
      await noOverlap(A.page, ["room-presence", "room-strip", "decision"]);

      // Drop in A reveals it in B, and the ghost leaves both trays
      await A.page.getByTestId("room-ghost-drop").click();
      for (const p of [A.page, B.page]) {
        await expect(p.getByTestId("room-ghost")).toHaveCount(0);
        await expect(p.getByTestId("room-dropped-count")).toHaveText("1");
      }
      await B.page.getByTestId("room-dropped-toggle").click();
      await expect(B.page.getByTestId("room-dropped-card")).toContainText("Gate the sync on checks");
      await expect(B.page.getByTestId("room-dropped-card")).toContainText("dropped by Ada Lovelace");

      // invite sheet: share, bot, Hermes tabs; Send test ghost lands in B's tray
      await A.page.getByTestId("room-invite").click();
      const sheet = A.page.getByTestId("room-invite-sheet");
      await expect(sheet).toBeVisible();
      await expect(A.page.getByTestId("room-share-link")).toHaveValue(`${srv.base}/?mode=desk&board=physics`);
      await A.page.getByTestId("room-tab-hermes").click();
      await expect(A.page.getByTestId("room-hermes-cmd")).toContainText("hermes ripple join");
      await A.page.getByTestId("room-tab-bot").click();
      await expect(A.page.getByTestId("room-ingest-url")).toHaveValue(`${srv.base}/api/room/physics/ingest`);
      const box = (await sheet.locator("section").boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(vp.width + 1);
      await A.page.getByTestId("room-test-ghost").click();
      await expect(A.page.getByTestId("room-note")).toContainText("Test ghost sent");
      await expect(B.page.getByTestId("room-ghost")).toHaveCount(1);
      await expect(B.page.getByTestId("room-ghost")).toContainText("Test ghost");
      await A.page.getByTestId("room-invite-close").click();
      await expect(sheet).toHaveCount(0);

      // Ask @ripple toggle opens compact bar without overlapping viewport; submitting records transcript
      await A.page.getByTestId("room-ask-toggle").click();
      await expect(A.page.getByTestId("room-ask-input")).toBeVisible();
      await A.page.getByTestId("room-ask-input").fill("Summarize the active physics climb");
      await A.page.getByTestId("room-ask-send").click();
      await expect(B.page.getByTestId("room-transcript")).toContainText("Summarize the active physics climb");
      await A.page.getByTestId("room-ask-toggle").click();

      expect(A.errors, srv.log()).toEqual([]);
      expect(B.errors, srv.log()).toEqual([]);
    } finally {
      await Promise.all(ctxs.map((c) => c.close()));
      srv.proc.kill();
    }
  });
}

for (const vp of VIEWPORTS) {
  test(`physics v2 follow @${vp.width}: B follows A across board views`, async ({ browser }) => {
    const srv = await startServer();
    const ctxs: BrowserContext[] = [];
    try {
      const A = await openDesk(browser, srv.base, vp, "Ada Lovelace"); ctxs.push(A.ctx);
      const B = await openDesk(browser, srv.base, vp, "Bea Bot"); ctxs.push(B.ctx);
      const mode = (p: Page) => p.getByTestId("board");
      // generic board: both land on the same first view; the VIEW popup lists data-driven views
      const view = (p: Page) => mode(p).getAttribute("data-view");
      const first = await view(A.page);
      expect(first).toBeTruthy();
      await expect(mode(B.page)).toHaveAttribute("data-view", first!);
      await expect(B.page.getByTestId("room-peer")).toContainText("Ada Lovelace");
      await B.page.getByTestId("room-follow").click();
      // A switches to another view via the VIEW popup: B (following) lands on the same view
      const pickNth = async (p: Page, n: number) => { await p.getByTestId("view-btn").click(); await p.getByTestId("view-btn-menu").getByRole("menuitemradio").nth(n).click(); };
      await pickNth(A.page, 1);
      const second = await view(A.page);
      expect(second).not.toBe(first);
      await expect(mode(B.page)).toHaveAttribute("data-view", second!);
      // A goes back to the first view: B mirrors it
      await pickNth(A.page, 0);
      await expect(mode(A.page)).toHaveAttribute("data-view", first!);
      await expect(mode(B.page)).toHaveAttribute("data-view", first!);
      await shot2(A.page, `v2-now-${vp.width}`);
      await expect.poll(() => A.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      expect(A.errors, srv.log()).toEqual([]);
      expect(B.errors, srv.log()).toEqual([]);
    } finally {
      await Promise.all(ctxs.map((c) => c.close()));
      srv.proc.kill();
    }
  });
}

const shot2 = (page: Page, n: string) => { const d = join(import.meta.dirname, "..", ".dream-loop", "physics"); mkdirSync(d, { recursive: true }); return page.screenshot({ path: join(d, `${n}.png`) }); };
