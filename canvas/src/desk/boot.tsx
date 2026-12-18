import { createRoot } from "react-dom/client";
import { initToken, withT } from "@ripple/web/auth";
import { toBoard } from "./board/compat";
import { Desk, pickTheme } from "./Desk";
import { openBoard, pickStore } from "./store";
import { installSurfaceSync } from "./surfaceSync";
import { RIPPLE_TAKU_BRAND, RIPPLE_TAKU_FAVICON_DATA_URI } from "./takuBrand";
import { TakuPhoneInfinity } from "./takuPhoneInfinity";

function applyRippleTakuDocumentBrand() {
  if (typeof document === "undefined") return;
  document.title = `${RIPPLE_TAKU_BRAND.name} — ${RIPPLE_TAKU_BRAND.tagline}`;
  let icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (!icon) {
    icon = document.createElement("link");
    icon.rel = "icon";
    document.head.appendChild(icon);
  }
  icon.type = "image/svg+xml";
  icon.href = RIPPLE_TAKU_FAVICON_DATA_URI;
}

/**
 * The spatial desk page: `/?mode=desk&board=<id>#t=<token>`. No Loro room, no relay: a board is its owner's desk,
 * stored on the server that serves it (token-guarded) or, off the server, in localStorage.
 *   ?board=<id>              which board (default pretotypes; unknown ids that have a seed are created from it)
 *   ?board=taku&infinity=1   full-bleed infinite Phone OS canvas with OG WebGL Jarvis Orbitals
 *   ?test=1                  exposes window.__desk for the specs
 *   ?z0live=<origin>#z0token=<device token>   pair with z0live Cast / Follow Me (surfaceSync.ts; stored once)
 */
export async function mountDesk(root: HTMLElement) {
  installSurfaceSync(); // before initToken, which drops the whole #hash (incl. #z0token=)
  initToken();
  const q = new URLSearchParams(location.search);
  const want = q.get("board");
  const boardId = want ?? "pretotypes";
  if (boardId === "taku") applyRippleTakuDocumentBrand();
  if (boardId === "taku" && q.get("infinity") === "1") {
    createRoot(root).render(<TakuPhoneInfinity film={q.has("film")} />);
    return;
  }
  if (want && (want === "physics" || (await isDataBoard(want)))) { // a data board (board/1, or a legacy snapshot the compat shim adapts): rendered by the generic engine
    const { BoardApp } = await import("./board/BoardApp");
    createRoot(root).render(<BoardApp boardId={want} test={q.has("test")} />);
    return;
  }
  const store = await pickStore();
  const board = await openBoard(store, boardId);
  if (isHqBoard(board) && q.get("view") !== "windows") {
    const { AttentionStage } = await import("./attention/Stage");
    const theme = pickTheme(board.id);
    createRoot(root).render(<AttentionStage boardId={board.id} boardName={board.name} theme={theme === "taku" ? "a" : theme} />);
    return;
  }
  createRoot(root).render(<Desk initial={board} store={store} test={q.has("test")} film={q.has("film")} />);
}

/** Does GET /api/boards/:id hold something the board engine can draw (board/1 or a shimmed legacy snapshot)? Window-layout boards say no. */
async function isDataBoard(id: string): Promise<boolean> {
  try {
    const r = await fetch(withT(`/api/boards/${encodeURIComponent(id)}`), { cache: "no-store" });
    if (r.status === 401) return true; // locked room: the board app asks for the token itself
    if (!r.ok) return false;
    const j = await r.json();
    return toBoard(j?.snapshot ?? j, id) !== null;
  } catch { return false; }
}

/** An HQ board is one whose windows render live HQ views; those open on the attention stage (`?view=windows` = tiled desk). */
export function isHqBoard(board: { windows: Record<string, { props?: Record<string, unknown> }> }): boolean {
  return Object.values(board.windows).some((w) => typeof w.props?.hqView === "string");
}
