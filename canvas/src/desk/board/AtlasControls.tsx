/**
 * Shared control primitives in the radial-atlas language (atlas-engine/src/ui/style.css): `.sortbtn` + anchored
 * `.sortmenu` spring popup, the `.views` sliding-key switch, and the `.shm/.shc` sheet (bottom sheet <900px,
 * floating card >=900px). Every button, popup and sheet in the board engine goes through these.
 */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

/** Light buzz on press; atlas-engine's own haptic vocabulary when it loads, navigator.vibrate otherwise. */
export function buzz(kind = "touch") {
  try {
    // @ts-expect-error untyped ES module
    void import("atlas-engine/ui/gestures").then((m: { haptic?: (k: string) => void }) => m.haptic?.(kind)).catch(() => navigator.vibrate?.(8));
  } catch { navigator.vibrate?.(8); }
}

export const useNarrow = (px = 900) => {
  const [n, setN] = useState(() => (typeof window === "undefined" ? false : window.innerWidth < px));
  useEffect(() => { const f = () => setN(window.innerWidth < px); window.addEventListener("resize", f); return () => window.removeEventListener("resize", f); }, [px]);
  return n;
};

const Chev = () => <svg viewBox="0 0 10 10" aria-hidden="true"><path d="M1.5 3.5 5 7l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>;

export interface Opt { id: string; label: string; count?: number | string; hint?: string }

/** `.sortbtn` trigger (mono kicker + active value + chevron) that owns an anchored `.sortmenu` popup. Tap outside / Esc dismiss. */
export function SortBtn({ kicker, value, options, active, onPick, testid, dim }: { kicker: string; value: string; options: Opt[]; active: string; onPick: (id: string) => void; testid: string; dim?: boolean }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setOpen(false); } };
    document.addEventListener("pointerdown", away, true); window.addEventListener("keydown", esc, true);
    return () => { document.removeEventListener("pointerdown", away, true); window.removeEventListener("keydown", esc, true); };
  }, [open]);
  return (
    <span className="bd-anchor" ref={box}>
      <button type="button" className={`sortbtn${open ? " open" : ""}${dim ? " dim" : ""}`} data-testid={testid} aria-haspopup="menu" aria-expanded={open} onClick={() => { buzz("touch"); setOpen((o) => !o); }}>
        <span className="sk">{kicker}</span><b>{value}</b><Chev />
      </button>
      <div className={`sortmenu${open ? " on" : ""}`} role="menu" aria-hidden={!open} data-testid={`${testid}-menu`}>
        {options.map((o) => (
          <button key={o.id} type="button" role="menuitemradio" aria-checked={o.id === active} tabIndex={open ? 0 : -1} className={o.id === active ? "on" : ""} data-opt={o.id} onClick={() => { buzz("select"); onPick(o.id); setOpen(false); }}>
            <b>{o.label}</b>{o.count != null && <small>{o.count}</small>}
          </button>
        ))}
      </div>
    </span>
  );
}

/** `.views` sliding-key switch (2-4 segments). */
export function Views({ items, active, onPick, label }: { items: Opt[]; active: string; onPick: (id: string) => void; label: string }) {
  const i = Math.max(0, items.findIndex((x) => x.id === active));
  return (
    <div className="views bd-views" role="radiogroup" aria-label={label} style={{ gridTemplateColumns: `repeat(${items.length}, 1fr)` }}>
      <i className="vk" style={{ width: `calc((100% - 6px) / ${items.length})`, transform: `translateX(${i * 100}%)` }} />
      {items.map((o) => <button key={o.id} type="button" role="radio" aria-checked={o.id === active} className={o.id === active ? "on" : ""} onClick={() => { buzz("select"); onPick(o.id); }}>{o.label}{o.count != null && <small>{o.count}</small>}</button>)}
    </div>
  );
}

export function Chip({ children, onClick, testid, accent }: { children: ReactNode; onClick: () => void; testid?: string; accent?: boolean }) {
  return <button type="button" className={`chip bd-chip${accent ? " x" : ""}`} data-testid={testid} onClick={() => { buzz("touch"); onClick(); }}>{children}</button>;
}

/** Rising bottom sheet on phones (`.shm`), floating card on desktop (`.shc`). Esc / scrim / x close. */
export function Sheet({ open, title, kicker, onClose, children, testid }: { open: boolean; title: string; kicker?: string; onClose: () => void; children: ReactNode; testid: string }) {
  const narrow = useNarrow();
  const [shown, setShown] = useState(false);
  useLayoutEffect(() => { if (open) { const r = requestAnimationFrame(() => setShown(true)); return () => cancelAnimationFrame(r); } setShown(false); }, [open]);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", esc); return () => window.removeEventListener("keydown", esc);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <>
      {narrow && <div className={`bd-scrim${shown ? " on" : ""}`} onClick={onClose} />}
      <aside className={`${narrow ? "shm" : "shc"} bd-sheet${shown ? " on" : ""}`} role="dialog" aria-label={title} data-testid={testid}>
        {narrow && <i className="bd-grab" aria-hidden="true" />}
        <header><div>{kicker && <small className="sk">{kicker}</small>}<h3>{title}</h3></div><button type="button" className="bd-x" aria-label="Close" data-testid={`${testid}-close`} onClick={onClose}>×</button></header>
        <div className="bd-sheet-body">{children}</div>
      </aside>
    </>
  );
}
