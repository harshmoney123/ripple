import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { HqSnapshot } from "../hqTypes";
import { crystal, emit, parseCommand, parseInput, parseStatus, verbFromText, type Crystal, type InputEvent, type VoiceCommand, type VoiceStatus, type Zoom } from "./bus";
import { AttentionCard } from "./cards";
import { connectStageVoice, prRef } from "../voiceBridge";
import { arrange, rank, resolveTarget, step, TIER_LABEL, type AttentionItem } from "./score";
import "../ui/tokens.css";
import "./stage.css";

/**
 * The attention-first HQ: the whole viewport is live visual state, ranked by what needs Kevin.
 * Control lives in voice (ripple:* events), one-thumb gestures (swipe the spotlight, tap a tile) and a
 * whisper-thin top edge bar that only appears on hover / voice "controls" / a tap on the edge.
 */
type Theme = "a" | "b" | "c";
interface Intent { text: string; source: InputEvent["source"]; crystal: Crystal; targetId: string | null; at: number }

declare global {
  interface Window {
    __HQ_SNAPSHOT__?: HqSnapshot;
    __rippleStage?: { run(c: VoiceCommand): string; input(e: InputEvent): void; items(): AttentionItem[]; spotlight(): string | null };
  }
}

const DISMISS_KEY = "ripple.stage.dismissed";
const PIN_KEY = "ripple.stage.pinned";
const load = (k: string): string[] => { try { const v = JSON.parse(sessionStorage.getItem(k) ?? "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, 200) : []; } catch { return []; } };
const save = (k: string, v: string[]) => { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };

function boardHref(id: string, extra?: Record<string, string>): string {
  const u = new URL(location.href);
  u.searchParams.set("mode", "desk");
  u.searchParams.set("board", id);
  for (const [k, v] of Object.entries(extra ?? {})) u.searchParams.set(k, v);
  return u.toString();
}

/** Run a state change inside a view transition (cards glide to their new rank instead of popping). */
function glide(fn: () => void) {
  const d = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  if (d.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches && document.visibilityState === "visible") d.startViewTransition(() => flushSync(fn));
  else fn();
}

export function AttentionStage({ boardId, boardName, theme: theme0 }: { boardId: string; boardName: string; theme: Theme }) {
  const [snap, setSnap] = useState<HqSnapshot | null>(() => window.__HQ_SNAPSHOT__ ?? null);
  const [error, setError] = useState<string | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [pinned, setPinned] = useState<string[]>(() => load(PIN_KEY));
  const [dismissed, setDismissed] = useState<Set<string>>(() => new Set(load(DISMISS_KEY)));
  const [zoom, setZoom] = useState<Zoom>("focus");
  const [controls, setControls] = useState(false);
  const [theme, setTheme] = useState<Theme>(theme0);
  const [voice, setVoice] = useState<VoiceStatus | null>(null);
  const [levels, setLevels] = useState<number[]>(() => Array(18).fill(0));
  const [intent, setIntent] = useState<Intent | null>(null);
  const [ack, setAck] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const lastHeard = useRef("");

  // ---- live data ----
  const refresh = useCallback(async () => {
    if (window.__HQ_SNAPSHOT__) return;
    try {
      const r = await fetch("/api/hq/snapshot");
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const data = (await r.json()) as HqSnapshot;
      glide(() => { setSnap(data); setError(null); });
    } catch (e) {
      setError(e instanceof Error ? e.message : "offline");
    }
  }, []);
  useEffect(() => {
    void refresh();
    const id = window.setInterval(() => void refresh(), 15_000);
    const vis = () => { if (document.visibilityState === "visible") void refresh(); };
    document.addEventListener("visibilitychange", vis);
    return () => { window.clearInterval(id); document.removeEventListener("visibilitychange", vis); };
  }, [refresh]);

  const items = useMemo(() => rank(snap), [snap]);
  const arr = useMemo(() => arrange(items, { focusId, pinned, dismissed }), [items, focusId, pinned, dismissed]);
  const spot = arr.spotlight;
  const live = useMemo(() => items.filter((i) => !dismissed.has(i.id)), [items, dismissed]);

  const latest = useRef({ items, live, spot, dismissed, pinned });
  latest.current = { items, live, spot, dismissed, pinned };

  // ---- verbs (voice, typed, gestures, keys all land here) ----
  const runCmd = useCallback((c: VoiceCommand): { ok: boolean; said: string } => {
    const { live: L, spot: S, dismissed: D, pinned: P } = latest.current;
    const target = c.target ? resolveTarget(L, c.target) : S?.id ?? null;
    const item = target ? L.find((i) => i.id === target) : undefined;
    let said = "";
    let ok = true;
    switch (c.verb) {
      case "focus_card":
        if (item) { glide(() => setFocusId(item.id)); said = `Showing ${item.title}.`; } else { ok = false; said = `I couldn't find ${c.target ?? "that"}.`; }
        break;
      case "open_diff":
        if (item?.pr) { glide(() => { setFocusId(item.id); setZoom("detail"); }); said = `Diff for ${item.pr.repo} #${item.pr.number}.`; } else { ok = false; said = "No diff for that."; }
        break;
      case "open_pr":
        if (item?.url) {
          glide(() => setFocusId(item.id));
          const w = window.open(item.url, "_blank", "noopener");
          said = w ? `Opened ${item.title}.` : `Showing ${item.title}; the browser blocked the new tab.`;
        } else {
          // Not in the snapshot yet (fresh PR): still say something true, and open it when the browser lets us.
          const ref = prRef(c.target ?? "", c.url);
          if (ref) {
            const w = window.open(`https://github.com/${ref.repo}/pull/${ref.number}`, "_blank", "noopener");
            said = w ? `Opened ${ref.repo.split("/")[1]} PR ${ref.number}.` : `${ref.repo.split("/")[1]} PR ${ref.number} isn't on the stage yet and the browser blocked the new tab.`;
          } else { ok = false; said = "Nothing to open."; }
        }
        break;
      case "switch_board":
        if (c.board || c.target) { said = `Switching to ${c.board ?? c.target}.`; const b = (c.board ?? c.target)!; window.setTimeout(() => { location.href = boardHref(b); }, 60); } else { ok = false; said = "Which board?"; }
        break;
      case "zoom":
        glide(() => setZoom(c.level ?? "focus")); said = `${c.level ?? "focus"} view.`;
        break;
      case "pin_artifact":
        if (item) {
          const next = P.includes(item.id) ? P.filter((x) => x !== item.id) : [...P, item.id].slice(-4);
          save(PIN_KEY, next); glide(() => setPinned(next)); said = P.includes(item.id) ? `Unpinned ${item.title}.` : `Pinned ${item.title}.`;
        } else { ok = false; said = "Nothing to pin."; }
        break;
      case "dismiss_card":
        if (item) {
          const next = new Set(D); next.add(item.id); save(DISMISS_KEY, [...next]);
          glide(() => { setDismissed(next); setFocusId((f) => (f === item.id ? null : f)); }); said = `Dismissed ${item.title}.`;
        } else { ok = false; said = "Nothing to dismiss."; }
        break;
      case "spotlight_next_attention": {
        const nx = step(L, S?.id, 1, D);
        const it = L.find((i) => i.id === nx);
        if (it) { glide(() => setFocusId(it.id)); said = `${TIER_LABEL[it.tier]}: ${it.title}.`; } else { ok = false; said = "All clear."; }
        break;
      }
      case "show_controls":
        setControls(true); said = "Controls.";
        break;
    }
    setAck(said);
    emit("ripple:voice-ack", { verb: c.verb, ok, said });
    return { ok, said };
  }, []);
  const run = useCallback((c: VoiceCommand): string => runCmd(c).said, [runCmd]);

  // The stage is the HQ's only surface, so it owns the voice bus subscription (the Desk's useVoiceBridge never mounts here).
  useEffect(() => connectStageVoice(runCmd), [runCmd]);

  // ---- universal input: any partial (voice / typed / T3 / gaze) reacts in the next frame ----
  const input = useCallback((e: InputEvent) => {
    const targetId = resolveTarget(latest.current.live, e.text);
    const cmd = e.final ? verbFromText(e.text) : null;
    const locked = !!cmd || (e.final === true && (e.confidence ?? 0.85) >= 0.8 && !!targetId);
    flushSync(() => setIntent({ text: e.text, source: e.source, crystal: crystal(e, locked), targetId, at: performance.now() }));
    if (cmd) run(cmd);
    else if (e.final && targetId) run({ verb: "focus_card", target: targetId });
  }, [run]);

  useEffect(() => {
    const onInput = (ev: Event) => { const e = parseInput((ev as CustomEvent).detail); if (e) input(e); };
    const onCmd = (ev: Event) => { const c = parseCommand((ev as CustomEvent).detail); if (c) run(c); };
    const onStatus = (ev: Event) => {
      const s = parseStatus((ev as CustomEvent).detail);
      if (!s) return;
      const heardKey = `${s.heard ?? ""}|${s.phase === "hearing" || s.phase === "listening" ? "p" : "f"}`;
      if (s.heard && heardKey !== lastHeard.current) {
        lastHeard.current = heardKey;
        input({ source: "voice", text: s.heard, final: s.phase !== "hearing" && s.phase !== "listening" });
      }
      setVoice(s);
      setLevels((l) => [...l.slice(1), s.level ?? (s.phase === "hearing" || s.phase === "speaking" ? 0.5 : 0.04)]);
    };
    window.addEventListener("ripple:input", onInput);
    window.addEventListener("ripple:voice-command", onCmd);
    window.addEventListener("ripple:voice-status", onStatus);
    window.__rippleStage = { run, input, items: () => latest.current.live, spotlight: () => latest.current.spot?.id ?? null };
    return () => {
      window.removeEventListener("ripple:input", onInput);
      window.removeEventListener("ripple:voice-command", onCmd);
      window.removeEventListener("ripple:voice-status", onStatus);
      delete window.__rippleStage;
    };
  }, [input, run]);

  // intent fades unless it locked into a focus; ack clears
  useEffect(() => {
    if (!intent) return;
    const t = window.setTimeout(() => setIntent(null), intent.crystal === "solid" ? 2400 : 4000);
    return () => window.clearTimeout(t);
  }, [intent]);
  useEffect(() => { if (!ack) return; const t = window.setTimeout(() => setAck(null), 3200); return () => window.clearTimeout(t); }, [ack]);

  // reaction timestamp for the <200ms budget (read by the e2e spec)
  useLayoutEffect(() => {
    if (intent && root.current) root.current.dataset.reactMs = String(Math.round(performance.now() - intent.at));
  }, [intent]);

  // spotlight changes are published for surface sync
  const lastSpot = useRef<string | null>(null);
  useEffect(() => {
    if (!spot || spot.id === lastSpot.current) return;
    lastSpot.current = spot.id;
    emit("ripple:stage-focus", { id: spot.id, kind: spot.kind, title: spot.title, url: spot.url, tier: spot.tier });
  }, [spot]);

  // ---- edge bar: summoned by hover at the top edge, a tap on the edge, "." or voice ----
  const hideT = useRef(0);
  const summon = useCallback(() => { setControls(true); window.clearTimeout(hideT.current); }, []);
  const release = useCallback(() => { window.clearTimeout(hideT.current); hideT.current = window.setTimeout(() => setControls(false), 2600); }, []);
  useEffect(() => { if (controls) release(); }, [controls, release]);
  useEffect(() => {
    const onMove = (e: PointerEvent) => { if (e.pointerType === "mouse" && e.clientY <= 8) summon(); };
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.metaKey || e.ctrlKey) return;
      if (e.key === ".") setControls((c) => !c);
      else if (e.key === "Escape") { setControls(false); glide(() => { setFocusId(null); setZoom("focus"); }); }
      else if (e.key === "j" || e.key === "ArrowRight") run({ verb: "spotlight_next_attention" });
      else if (e.key === "k" || e.key === "ArrowLeft") { const p = step(latest.current.live, latest.current.spot?.id, -1, latest.current.dismissed); if (p) glide(() => setFocusId(p)); }
      else if (e.key === "1" || e.key === "2" || e.key === "3") glide(() => setZoom((["overview", "focus", "detail"] as const)[Number(e.key) - 1]!));
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("pointermove", onMove); window.removeEventListener("keydown", onKey); };
  }, [run, summon]);

  // ---- one-thumb gestures on the spotlight: swipe = next/prev, swipe down = dismiss, double-tap = detail ----
  const swipe = useRef<{ x: number; y: number; t: number } | null>(null);
  const lastTap = useRef(0);
  const onSpotDown = (e: React.PointerEvent) => { swipe.current = { x: e.clientX, y: e.clientY, t: performance.now() }; };
  const onSpotUp = (e: React.PointerEvent) => {
    const s = swipe.current; swipe.current = null;
    if (!s) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      const p = step(latest.current.live, latest.current.spot?.id, dx < 0 ? 1 : -1, latest.current.dismissed);
      if (p) glide(() => setFocusId(p));
    } else if (dy > 90 && Math.abs(dy) > Math.abs(dx) * 1.6 && e.pointerType !== "mouse") {
      run({ verb: "dismiss_card" });
    } else if (Math.abs(dx) < 8 && Math.abs(dy) < 8) {
      const now = performance.now();
      if (now - lastTap.current < 320) glide(() => setZoom((z) => (z === "detail" ? "focus" : "detail")));
      lastTap.current = now;
    }
  };

  const pick = useCallback((id: string) => glide(() => setFocusId(id)), []);
  const crystalOf = (id: string) => (intent?.targetId === id ? intent.crystal : undefined);
  const s = snap?.summary;
  const tierCounts = useMemo(() => { const c = [0, 0, 0, 0, 0, 0]; for (const i of live) c[i.tier]++; return c; }, [live]);
  const phase = voice?.phase ?? "offline";
  const caption = intent?.text ?? (phase === "speaking" ? voice?.said : voice?.heard) ?? ack ?? "";

  return (
    <div className="dk at-stage" ref={root} data-testid="attention-stage" data-board={boardId} data-theme={theme} data-zoom={zoom} data-spotlight={spot?.id ?? ""}>
      {/* whisper-thin edge: 3px of light, the bar exists only when summoned */}
      <div className={`at-edge${controls ? " is-open" : ""}`} data-chrome onPointerEnter={summon} onPointerLeave={release} onClick={summon}>
        <div className="at-edge-line" aria-hidden />
        <nav className="at-bar" aria-label="Desk controls" aria-hidden={!controls}>
          <b className="at-bar-name">{boardName}</b>
          <span className="at-bar-meta">{s ? `${s.runningWorkers + s.runningThreads} live · ${s.openPrs} PRs · ${s.servicesUp}/${s.servicesTotal} up` : error ?? "connecting"}</span>
          <span className="at-bar-zoom" role="group" aria-label="Zoom">
            {(["overview", "focus", "detail"] as const).map((z) => (
              <button key={z} type="button" tabIndex={controls ? 0 : -1} className={zoom === z ? "is-on" : ""} onClick={() => glide(() => setZoom(z))}>{z}</button>
            ))}
          </span>
          <button type="button" tabIndex={controls ? 0 : -1} onClick={() => setTheme((t) => (t === "a" ? "b" : t === "b" ? "c" : "a"))}>theme</button>
          {dismissed.size > 0 && <button type="button" tabIndex={controls ? 0 : -1} onClick={() => { save(DISMISS_KEY, []); glide(() => setDismissed(new Set())); }}>restore {dismissed.size}</button>}
          <a href={boardHref(boardId, { view: "windows" })} tabIndex={controls ? 0 : -1}>windows</a>
        </nav>
      </div>

      {/* tier heat: a 2px ribbon on the left edge, one glance tells the day's mood */}
      <div className="at-heat" aria-label={`${tierCounts[1]} need you, ${tierCounts[2]} failed, ${tierCounts[3]} fresh, ${tierCounts[4]} live`}>
        {[1, 2, 3, 4, 5].map((t) => <i key={t} className={`t${t}`} style={{ flexGrow: tierCounts[t] }} />)}
      </div>

      <main className="at-main">
        {spot ? (
          <section className="at-spot" aria-label="Spotlight" onPointerDown={onSpotDown} onPointerUp={onSpotUp}>
            <AttentionCard item={spot} size={zoom === "overview" ? "tile" : "hero"} crystal={crystalOf(spot.id)} related={live.filter((i) => i.id !== spot.id && i.stream === spot.stream)} />
          </section>
        ) : (
          <section className="at-spot is-empty" aria-label="Spotlight">
            <div className="at-calm">{error ? `HQ offline · ${error}` : snap ? "All clear. Nothing needs you." : "Waking the HQ…"}</div>
          </section>
        )}
        <section className="at-rest" aria-label="Ranked by attention">
          {arr.pinned.map((i) => <AttentionCard key={i.id} item={i} size={zoom === "overview" ? "chip" : "tile"} crystal={crystalOf(i.id)} onPick={pick} />)}
          {arr.rest.slice(0, zoom === "overview" ? 80 : 47).map((i) => <AttentionCard key={i.id} item={i} size={zoom === "overview" ? "chip" : "tile"} crystal={crystalOf(i.id)} onPick={pick} />)}
        </section>
      </main>

      {/* ambient voice: an orb + waveform + the live caption; never wider than it needs to be */}
      <div className={`at-voice p-${phase}${caption ? " has-cap" : ""}`} data-chrome data-testid="voice-pill" role="status" aria-live="polite">
        <i className="at-orb" />
        <span className="at-wave" aria-hidden>{levels.map((l, i) => <b key={i} style={{ transform: `scaleY(${0.12 + l * 0.88})` }} />)}</span>
        {caption && <span className={`at-caption c-${intent?.crystal ?? "solid"}`}>{intent && <em>{intent.source}</em>}{caption}</span>}
        {voice?.delegation && <span className="at-deleg" title={voice.delegation.status}>→ {voice.delegation.title}</span>}
      </div>
    </div>
  );
}
