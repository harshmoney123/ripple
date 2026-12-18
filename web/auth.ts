/**
 * Review token on the client (tailnet mode; see server/serve.ts --host).
 *
 * Dash opens Ripple as an artifact-stage link, `http://100.x.y.z:<port>/#t=<token>`, inside a
 * WebView. The token rides in the fragment (never sent in the request line or Referer), is kept
 * in sessionStorage, removed from the address bar, and sent as a bearer header on every fetch.
 * Images use `?t=` because they cannot carry headers. Card frames never get this token: each doc
 * gets its own read-only token from GET /api/cards. On loopback there is no token and this is a no-op.
 */
let token = '';
let patched = false;

const KEYS = ['t', 'token'];

/**
 * Pull a token out of a URL. Accepts `#t=`, `#token=`, `?t=` and `?token=` (fragment wins) and returns the
 * address with every token parameter removed while keeping the rest (`board`, `mode`, `view`, ...).
 * Pure: no window access, so it is testable without a DOM.
 */
export function extractToken(href: string): { token: string; clean: string } {
  const u = new URL(href, 'http://x.invalid');
  const hash = new URLSearchParams(u.hash.slice(1));
  let found = '';
  for (const k of KEYS) {
    const v = hash.get(k);
    if (v && !found) found = v;
    hash.delete(k);
  }
  for (const k of KEYS) {
    const v = u.searchParams.get(k);
    if (v && !found) found = v;
    u.searchParams.delete(k);
  }
  const q = u.searchParams.toString();
  const h = hash.toString();
  return { token: found, clean: u.pathname + (q ? `?${q}` : '') + (h ? `#${h}` : '') };
}

function patchFetch(): void {
  if (patched) return;
  patched = true;
  // Every same-origin fetch carries the bearer header; nothing else changes in the app.
  const raw = window.fetch.bind(window);
  window.fetch = ((input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const same = url.startsWith('/') || url.startsWith(location.origin + '/');
    if (!same || !token) return raw(input, init);
    const headers = new Headers(init.headers ?? (input instanceof Request ? input.headers : undefined));
    headers.set('authorization', `Bearer ${token}`);
    return raw(input, { ...init, headers });
  }) as typeof fetch;
}

/** Set the room token by hand (the Room Access card): remembered for this tab, sent on every fetch from now on. */
export function setToken(t: string): string {
  token = t.trim();
  try {
    if (token) sessionStorage.setItem('ripple_t', token);
    else sessionStorage.removeItem('ripple_t');
  } catch {}
  if (token) patchFetch();
  return token;
}

export function initToken(): string {
  const { token: t, clean } = extractToken(location.href);
  if (t) {
    try {
      sessionStorage.setItem('ripple_t', t);
    } catch {}
    history.replaceState(null, '', clean);
  }
  try {
    token = t || sessionStorage.getItem('ripple_t') || '';
  } catch {
    token = t;
  }
  if (token) patchFetch();
  return token;
}

/** The room token, for the invite sheet's share link and curl lines. Never log it. */
export function currentToken(): string {
  return token;
}

/** Same-origin path + token, for URLs that cannot carry a header (img src). */
export function withT(u: string): string {
  if (!token || !u.startsWith('/')) return u;
  return `${u}${u.includes('?') ? '&' : '?'}t=${token}`;
}

/** Device ids: localStorage may be missing in a WebView or sandbox; never crash on it. */
export function stored(key: string, make: () => string): string {
  try {
    const v = localStorage.getItem(key);
    if (v) return v;
    const n = make();
    localStorage.setItem(key, n);
    return n;
  } catch {
    return make();
  }
}
