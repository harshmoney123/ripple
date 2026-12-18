// radial-atlas (kvnloo/radial-atlas) used as shipped: only its public createAtlasApp({root, adapter}) + api.
// Runs inside atlas-lens.html (an iframe of the board) because the engine shell owns html/body/#atlas.
// @ts-expect-error untyped ES module
import { createAtlasApp } from "atlas-engine/app/app";
// @ts-expect-error untyped ES module
import { haptic } from "atlas-engine/ui/gestures";
import "../../../../node_modules/atlas-engine/src/ui/fonts.css";
import "../../../../node_modules/atlas-engine/src/ui/style.css";
import "./lens.css";
import { buildLensAdapter, buildLensItems, type LensInput } from "./adapter";
import type { AtlasItem, AtlasLink } from "../contract";

export interface LensPayload { input: LensInput; all: AtlasItem[]; links: AtlasLink[]; groups: { id: string; name: string }[]; title: string; sel: string | null; onSelect(id: string | null): void }
export interface EngineApi { A: { setLit(i: string[] | null): void; setCrossLinks(l: unknown[] | null): void; flyToIds(i: string[], ms?: number): void; fitAll(ms?: number): void }; state: { sel: string | null; layout: string }; select(id: string, o?: object): void; sheetTo(s: string): void; destroy(): void; setLayout(m: string): void }
export interface BoardLens { mount(p: LensPayload): Promise<void>; select(id: string | null): void; destroy(): void; api(): EngineApi | null; ready: boolean }

let eng: EngineApi | null = null, poll = 0, last: string | null = null, gen = 0;
const lens: BoardLens = {
  ready: false,
  api: () => eng,
  async mount(p) {
    const my = ++gen;
    lens.destroy();
    document.body.innerHTML = ""; // a clean shell per data set (layer / filter changes the atlas)
    const adapter = buildLensAdapter({ input: p.input, all: p.all, links: p.links, groups: p.groups, title: p.title, haptic });
    const items = buildLensItems(p.input, p.links);
    const api: EngineApi = await createAtlasApp({ root: document.body, adapter: { ...adapter, data: async () => ({ items }) } });
    if (my !== gen) { api.destroy(); return; }
    eng = api; last = null; lens.ready = true;
    if (p.sel && items.some((i) => i.id === p.sel)) api.select(p.sel, { fly: true, view: "track" });
    last = api.state.sel;
    poll = window.setInterval(() => { const s = eng?.state.sel ?? null; if (s !== last) { last = s; p.onSelect(s); } }, 120);
  },
  select(id) {
    if (!eng || id === (eng.state.sel ?? null)) return;
    last = id;
    if (id) eng.select(id, { fly: true, view: "track" });
    else { eng.A.setLit(null); eng.A.setCrossLinks(null); eng.A.fitAll(650); eng.sheetTo("peek"); }
  },
  destroy() { clearInterval(poll); try { eng?.destroy(); } catch { /* already gone */ } eng = null; lens.ready = false; },
};
(window as unknown as { __boardLens: BoardLens }).__boardLens = lens;
window.dispatchEvent(new Event("board-lens-ready"));
