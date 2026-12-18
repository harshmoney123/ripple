import { useEffect, useRef, useState } from "react";
import type { BoardLens } from "./lens-entry";
import type { LensInput } from "./adapter";
import type { AtlasItem, AtlasLink } from "../contract";

/**
 * The atlas block: radial-atlas's createAtlasApp (command menu, Radial/Tree/Wall, metro card, Search, Similar with why,
 * Portfolio, Dissect) runs in a same-origin frame (atlas-lens.html) because the engine shell owns html/body. The frame
 * is lazy: nothing of the engine loads until an atlas view is opened.
 */
const lensOf = (f: HTMLIFrameElement | null) => (f?.contentWindow as (Window & { __boardLens?: BoardLens }) | null)?.__boardLens ?? null;

export function AtlasPane({ input, all, links, groups, title, selected, onSelect }: {
  input: LensInput; all: AtlasItem[]; links: AtlasLink[]; groups: { id: string; name: string }[]; title: string; selected: string | null; onSelect: (id: string | null) => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [loaded, setLoaded] = useState(false);
  const cb = useRef({ onSelect, selected }); cb.current = { onSelect, selected };
  useEffect(() => {
    if (!loaded) return;
    const lens = lensOf(frame.current); if (!lens) return;
    void lens.mount({ input, all, links, groups, title, sel: cb.current.selected, onSelect: (id) => cb.current.onSelect(id) });
  }, [loaded, input, all, links, groups, title]);
  useEffect(() => { if (loaded) lensOf(frame.current)?.select(selected); }, [loaded, selected]);
  useEffect(() => () => lensOf(frame.current)?.destroy(), []);
  return <iframe ref={frame} className="bd-lens" data-testid="atlas-lens" title={`${title} radial atlas`} src={`${import.meta.env.BASE_URL}atlas-lens.html`} onLoad={() => {
    const ready = () => setLoaded(true);
    if (lensOf(frame.current)) ready(); else frame.current?.contentWindow?.addEventListener("board-lens-ready", ready, { once: true });
  }} />;
}
