import { createRoot } from "react-dom/client";
import { initToken } from "@ripple/web/auth";
import { Desk } from "./Desk";
import { openBoard, pickStore } from "./store";
import { TakuPhoneInfinity } from "./takuPhoneInfinity";

/**
 * The spatial desk page: `/?mode=desk&board=<id>#t=<token>`. No Loro room, no relay: a board is its owner's desk,
 * stored on the server that serves it (token-guarded) or, off the server, in localStorage.
 *   ?board=<id>              which board (default pretotypes; unknown ids that have a seed are created from it)
 *   ?board=taku&infinity=1   full-bleed infinite Phone OS canvas with OG WebGL Jarvis Orbitals
 *   ?test=1                  exposes window.__desk for the specs
 */
export async function mountDesk(root: HTMLElement) {
  initToken();
  const q = new URLSearchParams(location.search);
  const boardId = q.get("board") ?? "pretotypes";
  if (boardId === "taku" && q.get("infinity") === "1") {
    createRoot(root).render(<TakuPhoneInfinity film={q.has("film")} />);
    return;
  }
  const store = await pickStore();
  const board = await openBoard(store, boardId);
  createRoot(root).render(<Desk initial={board} store={store} test={q.has("test")} film={q.has("film")} />);
}
