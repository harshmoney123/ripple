import { expect, test, type Page } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// North-star board: token prompt on 401, graph, evidence drawer, no overflow, no console errors, at desktop and phone.
// Uses the committed live fixture so it never depends on what the publisher last wrote.
const SNAP = JSON.parse(readFileSync(join(import.meta.dirname, "fixtures", "physics-live-snapshot.json"), "utf8"));
const OUT = process.env.RIPPLE_SHOTS || join(import.meta.dirname, "..", ".dream-loop", "board");
mkdirSync(OUT, { recursive: true });
const TOKEN = "good-token";

const watch = (page: Page, errs: string[]) => {
  page.on("console", (m) => { if (m.type() === "error" && !/WebGL|GPU|swiftshader|Failed to load resource/i.test(m.text())) errs.push(m.text()); });
  page.on("pageerror", (e) => errs.push(String(e)));
};
const overflow = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const shot = async (p: Page, n: string) => { await p.waitForTimeout(450); await p.screenshot({ path: join(OUT, `${n}-${p.viewportSize()!.width}.png`) }); };
const pickView = async (p: Page, name: string) => { await p.getByTestId("view-btn").click(); await p.getByTestId("view-btn-menu").getByRole("menuitemradio", { name: new RegExp(`^${name}`) }).click(); };
async function routes(page: Page, needToken: boolean) {
  const body = JSON.stringify({ v: 1, id: "physics", name: "physics", snapshot: SNAP });
  await page.route(/\/api\/boards\/physics(\?.*)?$/, (r) => {
    const ok = !needToken || new URL(r.request().url()).searchParams.get("t") === TOKEN || r.request().headers()["authorization"] === `Bearer ${TOKEN}`;
    return ok ? r.fulfill({ body, contentType: "application/json" }) : r.fulfill({ status: 401, body: JSON.stringify({ error: "token" }), contentType: "application/json" });
  });
  await page.route(/\/api\/boards\/physics\/refresh(\?.*)?$/, (r) => r.fulfill({ status: 202, body: "{}", contentType: "application/json" }));
  await page.route("**/api/desk/voice-events*", (r) => r.fulfill({ body: ": ok\n\n", contentType: "text/event-stream" }));
}

for (const vp of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test.describe(`north-star board @${vp.width}`, () => {
    test.use({ viewport: vp });

    test("a private board asks for the token, refuses a bad one, opens with the right one", async ({ page }) => {
      const errs: string[] = []; watch(page, errs);
      await routes(page, true);
      await page.goto("/?mode=desk&board=physics&test=1");
      await expect(page.getByTestId("room-access")).toBeVisible();
      await expect(page.getByTestId("board")).toHaveCount(0);
      await shot(page, "ns-token-prompt");
      await page.getByTestId("room-token").fill("nope");
      await page.getByTestId("room-unlock").click();
      await expect(page.getByTestId("room-error")).toBeVisible();
      await shot(page, "ns-token-refused");
      await page.getByTestId("room-token").fill(TOKEN);
      await page.getByTestId("room-unlock").click();
      await expect(page.getByTestId("board")).toBeVisible();
      expect(await overflow(page)).toBeLessThanOrEqual(0);
      expect(errs).toEqual([]);
    });

    test("an invite link carries the token in the fragment, signs in and scrubs it", async ({ page }) => {
      const errs: string[] = []; watch(page, errs);
      await routes(page, true);
      await page.goto(`/?mode=desk&board=physics&test=1#t=${TOKEN}`);
      await expect(page.getByTestId("board")).toBeVisible();
      expect(page.url()).not.toContain(TOKEN);
      expect(await page.evaluate(() => sessionStorage.getItem("ripple_t"))).toBe(TOKEN);
      expect(errs).toEqual([]);
    });

    test("overview, causal graph, leaderboard, atlas and the evidence drawer", async ({ page }) => {
      const errs: string[] = []; watch(page, errs);
      await routes(page, false);
      await page.goto("/?mode=desk&board=physics&test=1");
      await expect(page.getByTestId("board")).toBeVisible();
      await page.waitForTimeout(400);

      // overview: runway is its own budget, spend is actual, hollow stays hollow
      const body = page.locator("body");
      await expect(body).toContainText("Actual spend by track");
      await expect(body).toContainText("$2,692");
      await expect(body).toContainText("separate from the $5k Stage-1 cap");
      expect(await body.innerText()).not.toMatch(/\bNaN\b|undefined|\$1,897/);
      await shot(page, "ns-overview");

      // evidence drawer: in-flow beside the content from 960px up, a bottom sheet below it; never clipped by the dock
      await page.getByTestId("evidence-btn").click();
      const ev = page.getByTestId("evidence");
      await expect(ev).toBeVisible();
      const eb = (await ev.boundingBox())!;
      if (vp.width >= 960) {
        const main = (await page.getByTestId("board").boundingBox())!;
        expect(eb.x + eb.width).toBeLessThanOrEqual(vp.width + 1);
        expect(eb.x).toBeGreaterThan(main.x + 200); // beside the content, not over it
      }
      await shot(page, "ns-evidence");
      await page.getByTestId("evidence-close").click();
      await expect(ev).toHaveCount(0);

      // causal graph: click a node, inline inspector appears, unrelated nodes dim
      await pickView(page, "Causal Graph");
      await expect(page.getByTestId("graph-causal-graph")).toBeVisible();
      await expect(page.getByTestId("graph-edge")).toHaveCount(4);
      await page.getByTestId("graph-node-spend").click();
      await expect(page.getByTestId("graph-inspector")).toBeVisible();
      await expect(page.getByTestId("graph-node-spend")).toHaveAttribute("aria-pressed", "true");
      await expect(page.getByTestId("graph-node-model")).toHaveAttribute("data-lit", "0");
      await shot(page, "ns-graph-selected");
      await page.getByTestId("graph-focus-quality").click();
      await shot(page, "ns-graph-focus");
      // the phone scrolls the graph inside its own container, never the page
      expect(await overflow(page)).toBeLessThanOrEqual(0);

      await pickView(page, "Leaderboard");
      await expect(page.getByTestId("chart-pareto").locator("svg").first()).toBeVisible();
      await expect(body).toContainText("Leaderboard reference");
      await shot(page, "ns-leaderboard");

      await pickView(page, "Atlas");
      await expect(page.getByTestId("atlas-lens")).toBeVisible();
      await shot(page, "ns-atlas");

      expect(await overflow(page)).toBeLessThanOrEqual(0);
      expect(errs).toEqual([]);
    });

    test("the bottom dock never covers content", async ({ page }) => {
      await routes(page, false);
      await page.goto("/?mode=desk&board=physics&test=1");
      await expect(page.getByTestId("board")).toBeVisible();
      await pickView(page, "Standings");
      const dock = page.getByTestId("view-btn");
      const dockTop = (await dock.boundingBox())!.y;
      const last = page.getByTestId("data-row").last();
      await last.scrollIntoViewIfNeeded();
      expect((await last.boundingBox())!.y + (await last.boundingBox())!.height).toBeLessThanOrEqual(dockTop + 1);
    });
  });
}
