/** `DeskHost` on the real page: what is under the hand, and how to click, orbit and highlight it. */
import type { DeskHost, Target } from "./controller";
import { HAND_3D_EVENT, HAND_POINTER_ID, type Hand3DDetail } from "./events";

export interface DeskActions {
  pan(dx: number, dy: number): void;
  zoom(factor: number, clientX: number, clientY: number): void;
  focus(windowId: string): void;
  presence(at: { x: number; y: number } | null): void;
}

const CLICKABLE = "button,a[href],input,select,textarea,label,summary,[role=button],[role=menuitem],[role=tab]";
const HOVER_CLASS = "dk-cam-hover";

export function createDomHost(desk: DeskActions): DeskHost {
  let hovered: Element | null = null;
  const send = (t: Target, detail: Hand3DDetail) => (t.el as Element | undefined)?.dispatchEvent(new CustomEvent<Hand3DDetail>(HAND_3D_EVENT, { detail }));

  return {
    viewport: () => ({ width: window.innerWidth, height: window.innerHeight }),
    hitTest(x, y) {
      const el = document.elementFromPoint(x, y);
      const glb = el?.closest('[data-testid="glb"]');
      if (glb) return { kind: "glb", el: glb };
      // Chrome (bars, menus, panels) never pans the canvas, matching what a mouse does there.
      if (el?.closest(`${CLICKABLE},[data-chrome]`)) return { kind: "ui", el };
      return { kind: "canvas" };
    },
    pan: desk.pan,
    zoom: desk.zoom,
    orbit: (t, yaw, pitch) => send(t, { yaw, pitch, dolly: 1 }),
    dolly: (t, dolly) => send(t, { yaw: 0, pitch: 0, dolly }),
    click(x, y) {
      const el = document.elementFromPoint(x, y);
      if (!el) return;
      const win = el.closest<HTMLElement>("[data-win]")?.dataset.win;
      const control = el.closest(CLICKABLE);
      if (win && !control) desk.focus(win);
      const target = control ?? el;
      const at = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, button: 0 };
      // A 3D canvas captures the pointer on pointerdown, which throws for a synthetic one.
      if (!el.closest('[data-testid="glb"]')) {
        const pointer = { ...at, pointerId: HAND_POINTER_ID, pointerType: "mouse", isPrimary: true };
        target.dispatchEvent(new PointerEvent("pointerdown", { ...pointer, buttons: 1 }));
        target.dispatchEvent(new PointerEvent("pointerup", pointer));
      }
      if (target instanceof HTMLElement && target.matches("input,select,textarea")) target.focus();
      target.dispatchEvent(new MouseEvent("click", at));
    },
    hover(at) {
      const under = at ? document.elementFromPoint(at.x, at.y) : null;
      // Canvas-drawn UI (Radial Atlas) only learns about hover from pointer moves.
      if (at && under instanceof HTMLCanvasElement) {
        under.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, clientX: at.x, clientY: at.y, pointerId: HAND_POINTER_ID, pointerType: "mouse" }));
      }
      const next = under?.closest(CLICKABLE) ?? null;
      if (next === hovered) return;
      hovered?.classList.remove(HOVER_CLASS);
      next?.classList.add(HOVER_CLASS);
      hovered = next;
    },
    presence: desk.presence,
  };
}
