import { expect, test, type Page } from "@playwright/test";

// The HQ board opens on the attention stage: live visual state fills the viewport, chrome stays under 10%,
// and any input (voice partial, typed, T3) visibly reacts inside 200ms.
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const vis = (ci: string, files: [string, number, number][]) => ({
  additions: files.reduce((a, f) => a + f[1], 0), deletions: files.reduce((a, f) => a + f[2], 0), changedFiles: files.length,
  files: files.map(([path, additions, deletions]) => ({ path, additions, deletions })), ci, reviewDecision: "", mergeable: "MERGEABLE",
});
const pr = (repo: string, number: number, title: string, ageMin: number, visual: unknown) => ({ repo, number, title, url: `https://github.com/${repo}/pull/${number}`, isDraft: false, updatedAt: "2026-12-06T00:00:00Z", ageMin, stream: "ripple", visual });
const SNAP = {
  v: 1, generatedAt: "2026-12-06T00:00:00Z", streams: [],
  summary: { runningThreads: 1, runningWorkers: 1, openPrs: 4, needsKevin: 1, servicesUp: 3, servicesTotal: 3 },
  decidedAction: { kind: "none", title: "", why: "" },
  threads: [{ id: "th1", title: "Attention stage", model: "opus", status: "running", ageMin: 1, stream: "ripple", lastPreview: "", pulse: { pulse: "edit Stage.tsx", milestones: [{ label: "read code", done: true }, { label: "stage", done: false }, { label: "PR", done: false }] } }],
  hermes: [], services: [], boards: [], recentCaptures: [],
  prs: [
    pr("kvnloo/ripple", 26, "Command HQ", 30, vis("pass", [["canvas/src/desk/hq.tsx", 900, 10], ["server/hq.ts", 400, 4]])),
    pr("kvnloo/z0live", 294, "fingerprint approvals", 20, vis("fail", [["bin/z0live", 72, 0]])),
    pr("kvnloo/elements", 130, "sync orb", 40, vis("pending", [["orb-style.ts", 147, 7]])),
    pr("kvnloo/home", 677, "director", 3000, vis("pass", [["x.py", 1, 1]])),
  ],
  kanban: { running: [], boards: [], blocked: [{ id: "t_owner1", title: "Approve deploy", board: "z0live", assignee: "director", status: "blocked", priority: 0, ageMin: 3, stream: "ripple", blockKind: "needs_input", reason: "approve deploy", ownerAction: true }] },
  artifacts: [{ id: "artifact:render", kind: "render", title: "Render frames", source: "f.png", thumb: PNG, w: 16, h: 9, ageMin: 2, updatedAt: "" }],
};

async function openStage(page: Page) {
  await page.route("**/api/hq/snapshot", (r) => r.fulfill({ json: SNAP }));
  await page.goto("/?mode=desk&board=hq");
  await expect(page.getByTestId("attention-stage")).toBeVisible();
  await expect(page.locator(".at-card").first()).toBeVisible();
}

const chromePct = (page: Page) => page.evaluate(() => {
  let chrome = 0, total = 0;
  for (let y = 4; y < innerHeight; y += 8) for (let x = 4; x < innerWidth; x += 8) {
    total++;
    if (document.elementFromPoint(x, y)?.closest("header,nav,form,input,select,textarea,button,[role=toolbar],[data-chrome]")) chrome++;
  }
  return (100 * chrome) / total;
});

for (const [name, viewport] of [["desktop", { width: 1440, height: 900 }], ["mobile", { width: 390, height: 844 }]] as const) {
  test(`attention stage ${name}: ranked visual cards fill ≥90% of the viewport`, async ({ page }) => {
    await page.setViewportSize(viewport);
    // Playwright's cursor starts at (0,0) — inside the top-edge hover zone that (correctly) summons the control bar.
    // Park it mid-stage like a real pointer, so we measure the resting stage.
    await page.mouse.move(viewport.width / 2, viewport.height / 2);
    await openStage(page);
    await page.mouse.move(viewport.width / 2 + 1, viewport.height / 2);
    await expect(page.locator(".at-edge")).not.toHaveClass(/is-open/, { timeout: 6000 });
    // tier order: owner decision first, then red CI, then fresh artifact/diffs
    const tiers = await page.locator(".at-card").evaluateAll((els) => els.map((e) => Number((e as HTMLElement).dataset.tier)));
    expect(tiers[0]).toBe(1);
    expect([...tiers].sort((a, b) => a - b)).toEqual(tiers);
    await expect(page.locator(".at-hero")).toHaveAttribute("data-id", "card:t_owner1");
    // glanceable visuals render: diff bars, CI lights, the artifact frame, milestone pills
    await expect(page.locator(".at-tile .at-spark").first()).toBeVisible();
    await expect(page.locator(".at-ci.ci-fail")).toHaveCount(1);
    await expect(page.locator(".at-art img")).toHaveCount(1);
    await expect(page.locator(".at-miles li.done")).toHaveCount(1);
    expect(await chromePct(page)).toBeLessThanOrEqual(10);
    await expect(page.locator("button:visible")).toHaveCount(0);
    await page.screenshot({ path: `test-results/attention-${name}.png` });
  });
}

test("any input reacts inside 200ms and crystallizes ghost → solid", async ({ page }) => {
  await openStage(page);
  // a typed / T3 partial: ghost on the matched card + caption, next frame
  const ms = await page.evaluate(() => new Promise<number>((done) => {
    const t0 = performance.now();
    window.dispatchEvent(new CustomEvent("ripple:input", { detail: { source: "t3", text: "z0live 294", final: false } }));
    requestAnimationFrame(() => done(performance.now() - t0));
  }));
  expect(ms).toBeLessThan(200);
  await expect(page.locator('.at-card[data-id="pr:kvnloo/z0live#294"]')).toHaveAttribute("data-crystal", "ghost");
  await expect(page.locator(".at-caption")).toContainText("z0live 294");
  // voice partial with rising confidence → translucent
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("ripple:input", { detail: { source: "voice", text: "z0live 294", confidence: 0.6 } })));
  await expect(page.locator('.at-card[data-id="pr:kvnloo/z0live#294"]')).toHaveAttribute("data-crystal", "translucent");
  // final utterance locks it into the spotlight
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("ripple:input", { detail: { source: "voice", text: "show z0live 294", final: true, confidence: 0.92 } })));
  await expect(page.locator(".at-hero")).toHaveAttribute("data-id", "pr:kvnloo/z0live#294");
  await expect(page.locator(".at-hero")).toHaveAttribute("data-crystal", "solid");
  await expect(page.locator(".at-hero .at-files li")).toHaveCount(1);
});

test("voice verbs drive the stage and acks + focus events go back out", async ({ page }) => {
  await openStage(page);
  await page.evaluate(() => {
    (window as any).__out = [];
    for (const n of ["ripple:voice-ack", "ripple:stage-focus"]) window.addEventListener(n, (e) => (window as any).__out.push([n, (e as CustomEvent).detail]));
  });
  const send = (detail: unknown) => page.evaluate((d) => window.dispatchEvent(new CustomEvent("ripple:voice-command", { detail: d })), detail);
  await send({ verb: "spotlight_next_attention" });
  await expect(page.locator(".at-hero")).toHaveAttribute("data-tier", "2");
  await send({ verb: "focus_card", target: "PR 26" });
  await expect(page.locator(".at-hero")).toHaveAttribute("data-id", "pr:kvnloo/ripple#26");
  await send({ verb: "zoom", level: "overview" });
  await expect(page.getByTestId("attention-stage")).toHaveAttribute("data-zoom", "overview");
  await send({ verb: "dismiss_card", target: "PR 26" });
  await expect(page.locator('.at-card[data-id="pr:kvnloo/ripple#26"]')).toHaveCount(0);
  await send({ verb: "show_controls" });
  await expect(page.locator(".at-edge")).toHaveClass(/is-open/);
  await send({ verb: "rm -rf" }); // unknown verbs are ignored
  const out = await page.evaluate(() => (window as any).__out as [string, any][]);
  expect(out.filter(([n]) => n === "ripple:voice-ack").map(([, d]) => d.verb)).toEqual(["spotlight_next_attention", "focus_card", "zoom", "dismiss_card", "show_controls"]);
  expect(out.some(([n, d]) => n === "ripple:stage-focus" && d.id === "pr:kvnloo/ripple#26")).toBe(true);
});

test("voice status drives the ambient pill; ?view=windows keeps the tiled desk", async ({ page }) => {
  await openStage(page);
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("ripple:voice-status", { detail: { phase: "hearing", level: 0.8, heard: "what's next" } })));
  await expect(page.getByTestId("voice-pill")).toHaveClass(/p-hearing/);
  await expect(page.locator(".at-caption")).toContainText("what's next");
  await page.goto("/?mode=desk&board=hq&view=windows");
  await expect(page.getByTestId("desk")).toBeVisible();
});
