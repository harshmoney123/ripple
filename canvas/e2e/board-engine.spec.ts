import { expect, test, type Page } from "@playwright/test";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

// Generic board engine. `board=physics` is just one board: its snapshot (live publisher output when this box has it,
// else the committed fixture) is served at /api/boards/<id>; a second board/1 board proves nothing is hardcoded.
const REAL = join(homedir(), ".local/state/research-network-kb/live_physics_snapshot.json");
const SNAP = existsSync(REAL) ? readFileSync(REAL, "utf8") : readFileSync(join(import.meta.dirname, "fixtures", "physics-snapshot.json"), "utf8");
const OUT = join(import.meta.dirname, "..", ".dream-loop", "board");
mkdirSync(OUT, { recursive: true });

const GENERIC = {
  schema: "board/1", id: "weather", title: "Harbour Weather", as_of: new Date().toISOString(),
  views: [
    { id: "now", title: "Now", blocks: [
      { t: "kpis", items: [{ id: "w", label: "Wind", value: { v: 14, prov: "measured", src: "buoy" }, fmt: "num", sub: "knots" }, { id: "t", label: "Tide", value: { v: null, prov: "unknown" } }] },
      { t: "table", id: "stations", title: "Stations", columns: [{ id: "n", label: "Station" }, { id: "g", label: "Gust", fmt: "num", num: true, phone: true }, { id: "p", label: "Pressure", fmt: "int", num: true, phone: true }],
        rows: [{ id: "a", cells: { n: "Pier A", g: 22, p: 1011 } }, { id: "b", cells: { n: "Pier B", g: { v: null, prov: "unknown" }, p: 1009 }, tone: "bad" }] },
    ] },
    { id: "trend", title: "Trend", blocks: [{ t: "chart", id: "c", kind: "line", title: "Pressure", x: { label: "hour" }, y: { label: "hPa" }, series: [{ name: "a", points: [{ x: 1, y: 1010 }, { x: 2, y: 1012 }, { x: 3, y: null }] }] }] },
  ],
};

async function open(page: Page, errs: string[], id = "physics", payload: unknown = JSON.parse(SNAP)) {
  page.on("console", (m) => { if (m.type() === "error" && !/WebGL|GPU|swiftshader/i.test(m.text())) errs.push(m.text()); });
  page.on("pageerror", (e) => errs.push(String(e)));
  const body = JSON.stringify({ v: 1, id, name: id, snapshot: payload });
  await page.route(`**/api/boards/${id}`, (r) => (r.request().method() === "GET" ? r.fulfill({ body, contentType: "application/json" }) : r.continue()));
  await page.route(`**/api/boards/${id}/refresh`, (r) => r.fulfill({ status: 202, body: "{}", contentType: "application/json" }));
  await page.route("**/api/desk/voice-events*", (r) => r.fulfill({ body: ": ok\n\n", contentType: "text/event-stream" }));
  await page.goto(`/?mode=desk&board=${id}&test=1`);
  await expect(page.getByTestId("board")).toBeVisible();
  await page.waitForTimeout(500);
}
const overflow = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const shot = async (p: Page, n: string) => { await p.waitForTimeout(450); return p.screenshot({ path: join(OUT, `${n}-${p.viewportSize()!.width}.png`) }); };
const pickView = async (p: Page, name: string) => { await p.getByTestId("view-btn").click(); await p.getByTestId("view-btn-menu").getByRole("menuitemradio", { name: new RegExp(`^${name}`) }).click(); };

for (const vp of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test(`a board/1 board that is not physics renders from data alone @${vp.width}`, async ({ page }) => {
    const errs: string[] = [];
    await page.setViewportSize(vp);
    await open(page, errs, "weather", GENERIC);
    await expect(page.getByTestId("board-title")).toHaveText("Harbour Weather"); // from the payload, never the engine
    await expect(page.getByTestId("kpi").first()).toContainText("14");
    await expect(page.getByTestId("kpi").nth(1)).toContainText("—"); // hollow, never 0
    expect(await page.getByTestId("data-row").count()).toBe(2);
    await shot(page, "generic-now");
    await page.getByTestId("data-row").nth(1).click();
    await expect(page.getByTestId("row-sheet")).toBeVisible();
    await page.keyboard.press("Escape"); await expect(page.getByTestId("row-sheet")).toHaveCount(0);
    await pickView(page, "Trend"); await expect(page.getByTestId("chart-c").locator("svg").first()).toBeVisible();
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    expect(await page.locator("body").innerText()).not.toMatch(/physics|kaggle|\bple\b/i);
    expect(errs).toEqual([]);
  });

  test(`physics board on the generic engine: views, popups, sheets, live pill @${vp.width}`, async ({ page }) => {
    const errs: string[] = [];
    await page.setViewportSize(vp);
    await open(page, errs);
    const live = !!JSON.parse(SNAP).live;
    expect(await page.locator("body").innerText()).not.toContain("No snapshot");
    await expect(page.getByTestId("live-pill")).toContainText(/LIVE · \d+\w+ ago/);
    await shot(page, "overview");
    await expect(page.getByRole("tab")).toHaveCount(0); // the 7-tab dock is gone
    await page.getByTestId("view-btn").click();
    await expect(page.getByTestId("view-btn-menu")).toBeVisible(); await shot(page, "view-popup");
    expect(await page.getByTestId("view-btn-menu").getByRole("menuitemradio").count()).toBeGreaterThanOrEqual(live ? 5 : 2);
    await page.keyboard.press("Escape"); await expect(page.getByTestId("view-btn-menu")).toBeHidden();
    const req = page.waitForRequest((r) => /\/api\/boards\/physics\/refresh$/.test(r.url()) && r.method() === "POST");
    await page.getByTestId("live-pill").click(); await req;
    if (live) {
      await pickView(page, "Leaderboard");
      await expect(page.getByTestId("chart-pareto").locator("svg").first()).toBeVisible();
      await page.getByTestId("sort-btn").click(); await shot(page, "sort-popup");
      await page.getByTestId("sort-btn-menu").getByRole("menuitemradio").nth(1).click();
      expect(await page.locator("body").innerText()).not.toMatch(/\bNaN\b|undefined|\bple-task-/i);
      await pickView(page, "Runs");
      await page.getByTestId("data-row").first().click(); await expect(page.getByTestId("row-sheet")).toBeVisible(); await shot(page, "fleet-sheet"); await page.keyboard.press("Escape");
      await page.getByTestId("evidence-btn").click(); await expect(page.getByTestId("evidence")).toBeVisible(); await page.keyboard.press("Escape");
    }
    await pickView(page, "Decisions");
    expect(await page.getByTestId("decision").count()).toBeGreaterThan(0); await shot(page, "decisions");
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    expect(errs).toEqual([]);
  });

  test(`atlas view: LAYERS popup, tall stage, voice focus, reset @${vp.width}`, async ({ page }) => {
    const errs: string[] = [];
    await page.setViewportSize(vp);
    await open(page, errs);
    await pickView(page, "Atlas");
    const lens = page.getByTestId("atlas-lens");
    await expect(lens).toBeVisible();
    await expect(page.frameLocator("[data-testid=atlas-lens]").locator("canvas").first()).toBeVisible({ timeout: 15000 });
    await page.waitForTimeout(1200);
    expect((await lens.boundingBox())!.height / vp.height).toBeGreaterThanOrEqual(0.8);
    await shot(page, "atlas");
    await page.getByTestId("layers-btn").click(); await shot(page, "layers-popup");
    await page.getByTestId("layers-btn-menu").getByRole("menuitemradio").nth(1).click();
    await expect(page.getByTestId("reset-chip")).toBeVisible(); await page.waitForTimeout(1200); await shot(page, "atlas-layer");
    await page.getByTestId("reset-chip").click(); await expect(page.getByTestId("reset-chip")).toHaveCount(0);
    await page.waitForTimeout(1200);
    const name = JSON.parse(SNAP).atlas.items[0].name as string;
    await page.evaluate((n) => window.__board!.run({ verb: "focus_card", target: n }), name);
    await expect(page.frameLocator("[data-testid=atlas-lens]").getByTestId("drawer")).toBeVisible({ timeout: 8000 });
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    expect(errs).toEqual([]);
  });
}
