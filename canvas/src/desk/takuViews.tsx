import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { parseEnvelope, Sequencer, type Envelope, type Stroke } from "@ripple/review/events";
import { strokePath } from "../cards/ink";
import {
  ELEMENT_FAMILIES,
  elementMeta,
  mountElement,
  renderElementsTable,
  type ElementSpec,
  type ElementState,
} from "./vendor/orbitals/elements.js";
import "./vendor/orbitals/orbitals.base.css";
import "./vendor/orbitals/jarvis.css";
import "./vendor/orbitals/glass.css";
import {
  TAKU_ORBITALS_MOMENTS,
  TAKU_ORBITALS_THEME,
  TakuOrbitalsView,
  takuOrbitalsBus,
} from "./takuOrbitals";
import {
  fetchMirrorSlot,
  MIRROR_SLOT_BY_KEY,
  MIRROR_SLOTS,
  resolveMirrorBase,
  type MirrorConnectionState,
  type MirrorSlotSpec,
} from "./takuMirror";
import "./taku.css";

export type TakuViewKind = "feed" | "orbitals" | "mirror" | "elements" | "aodl" | "ink" | "tailnet";

// --- Shared Taku Desk context + deterministic ink bus (`window.__takuFilm.setInkProgress`) ---

type InkListener = (p01: number) => void;

class TakuInkBus {
  private progress = 0.68;
  private listeners = new Set<InkListener>();

  get(): number {
    return this.progress;
  }

  set(p01: number) {
    const next = Math.max(0, Math.min(1, Number.isFinite(p01) ? p01 : 0));
    this.progress = next;
    for (const fn of this.listeners) fn(next);
  }

  subscribe(fn: InkListener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
}

export const takuInkBus = new TakuInkBus();

interface TakuDeskContextValue {
  expandCanvas: () => void;
  summonOrbitals: () => void;
  gotoWorkspace: (wsId: string) => void;
  openWidget: () => void;
}

const TakuDeskCtx = createContext<TakuDeskContextValue>({
  expandCanvas: () => {},
  summonOrbitals: () => {},
  gotoWorkspace: () => {},
  openWidget: () => {},
});

export function TakuProvider({
  expandCanvas,
  summonOrbitals,
  gotoWorkspace,
  openWidget,
  children,
}: TakuDeskContextValue & { children: ReactNode }) {
  const value = useMemo(
    () => ({ expandCanvas, summonOrbitals, gotoWorkspace, openWidget }),
    [expandCanvas, summonOrbitals, gotoWorkspace, openWidget],
  );
  return <TakuDeskCtx.Provider value={value}>{children}</TakuDeskCtx.Provider>;
}

// ============================================================================
// 1. WS1 Left: Authentic Taku Light-Glass Feed (`taku.feed-card/1`)
// ============================================================================

function TakuFeedView() {
  const { expandCanvas, summonOrbitals, gotoWorkspace } = useContext(TakuDeskCtx);
  const [checkedIn, setCheckedIn] = useState(false);
  const [prState, setPrState] = useState<"ready" | "approved">("ready");
  const [sparkleNote, setSparkleNote] = useState("“Check my flight, triage PR #89, and check if the bridge is safe.”");

  return (
    <div className="tk-pane tk-feed-pane" data-chrome data-scroll data-testid="taku-feed">
      <div className="tk-feed-stack">
        <div className="tk-feed-header">
          <div>
            <span className="tk-kicker">taku.feed-card/1 · Pearl Glass</span>
            <h2>Morning Brief</h2>
          </div>
          <span className="tk-pill is-ok">
            <i className="tk-dot" />
            Display 0 Clear
          </span>
        </div>

        {/* Card 1: Morning Flight */}
        <article className="tk-card" data-card-schema="taku.feed-card/1" data-testid="feed-card-flight">
          <div className="tk-between">
            <div className="tk-mvo-row">
              <span className="tk-pill is-blue">MATTER · Flight</span>
              <span className="tk-pill">VIEW · Boarding</span>
              <span className="tk-pill is-mention">OP · Gate B14</span>
            </div>
            <span className="tk-pill is-ok">
              <i className="tk-dot" />
              On Time
            </span>
          </div>

          <div className="tk-flight-route">
            <div>
              <div className="tk-flight-code">SFO</div>
              <span className="tk-mono" style={{ fontSize: 11, color: "var(--dk-ink-3)" }}>10:45 PDT</span>
            </div>
            <div className="tk-flight-line">
              <span>UA 1842 · Gate B14</span>
              <div className="tk-flight-bar" />
              <span>Boarding 10:15 · TSA 9m</span>
            </div>
            <div style={{ textAlign: "right" }}>
              <div className="tk-flight-code">NRT</div>
              <span className="tk-mono" style={{ fontSize: 11, color: "var(--dk-ink-3)" }}>+1 14:20 JST</span>
            </div>
          </div>

          <div className="tk-between">
            <span className="tk-card-sub">3 Orbitals backers · LFM3-1.7B + Haiku + Gemini 3 Pro verified</span>
            <div className="tk-row">
              <button type="button" className="tk-btn is-blue" onClick={() => setCheckedIn((v) => !v)}>
                {checkedIn ? "Pass Ready ✓" : "Boarding Pass"}
              </button>
              <button type="button" className="tk-btn" onClick={() => gotoWorkspace("ws-monitors")}>
                Display 4 ↗
              </button>
            </div>
          </div>
        </article>

        {/* Card 2: PR #89 Review */}
        <article className="tk-card" data-card-schema="taku.feed-card/1" data-testid="feed-card-pr89">
          <div className="tk-between">
            <div className="tk-mvo-row">
              <span className="tk-pill is-brand">MATTER · PR #89</span>
              <span className="tk-pill">VIEW · Diff &amp; CI</span>
              <span className="tk-pill is-mention">OP · Review Gate</span>
            </div>
            <span className="tk-pill is-ok">14/14 Green</span>
          </div>

          <h3 className="tk-card-title">Display-0 fail-closed guard + mobile feed padding</h3>
          <p className="tk-card-sub">
            Socratic Council verified cold-boot <span className="tk-mono">DISPLAY_0_GUARDED</span> refusal. UIAutomator2
            queued the mobile safe-area tweak on virtual Display 2.
          </p>

          <div className="tk-between">
            <div className="tk-row">
              <button
                type="button"
                className={`tk-btn ${prState === "approved" ? "is-coral" : "is-primary"}`}
                onClick={() => setPrState((s) => (s === "approved" ? "ready" : "approved"))}
              >
                {prState === "approved" ? "Approved ✓" : "Approve PR #89"}
              </button>
              <button type="button" className="tk-btn" onClick={() => gotoWorkspace("ws-ink")}>
                Annotate w/ S-Pen
              </button>
            </div>
            <span className="tk-mono" style={{ fontSize: 11, color: "var(--dk-ink-3)" }}>kvnloo/taku-os</span>
          </div>
        </article>

        {/* Card 3: Oura Ring 4 + WHOOP 5.0 MG Recovery Brief */}
        <article className="tk-card" data-card-schema="taku.feed-card/1" data-testid="feed-card-biometrics">
          <div className="tk-between">
            <div className="tk-mvo-row">
              <span className="tk-pill is-ok">MATTER · Recovery</span>
              <span className="tk-pill">VIEW · Readiness</span>
              <span className="tk-pill">OP · Pace Day</span>
            </div>
            <span className="tk-mono" style={{ fontSize: 11, color: "var(--dk-ink-3)" }}>Oura 4 · WHOOP 5.0 MG</span>
          </div>

          <div className="tk-bio-grid">
            <div className="tk-bio-stat">
              <strong>88</strong>
              <span>Oura Readiness</span>
            </div>
            <div className="tk-bio-stat">
              <strong style={{ color: "#1c7d42" }}>84%</strong>
              <span>WHOOP Recovery</span>
            </div>
            <div className="tk-bio-stat">
              <strong>71 ms</strong>
              <span>HRV · 1h 54m deep</span>
            </div>
          </div>

          <p className="tk-card-sub">
            Pre-flight recovery is green. System-One auto-shifted your 2:00 PM sync so boarding stays unhurried.
          </p>
        </article>
      </div>

      {/* Bottom #1b1b1b Sparkle Voice Bar */}
      <div className="tk-sparkle-bar" data-testid="taku-sparkle-bar">
        <span className="tk-sparkle-glyph" aria-hidden>✦</span>
        <span className="tk-sparkle-text" title={sparkleNote}>{sparkleNote}</span>
        <div className="tk-sparkle-actions">
          <button
            type="button"
            className="tk-sparkle-btn"
            onClick={() => {
              setSparkleNote("Expanded spatial overview · 5 Taku workspaces");
              expandCanvas();
            }}
          >
            Expand Canvas
          </button>
          <button
            type="button"
            className="tk-sparkle-btn is-accent"
            onClick={() => {
              setSparkleNote("Orbitals summoned · Socratic Council & Context Board v2");
              takuOrbitalsBus.seek(TAKU_ORBITALS_MOMENTS.council);
              summonOrbitals();
            }}
          >
            Summon Orbitals
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 2. WS2: Virtual Monitors (`z0live-bridge` client + Display-0 guard)
// ============================================================================

function MirrorOfflineFrame({ slot }: { slot: MirrorSlotSpec }) {
  return (
    <div className="tk-android-frame" data-testid={`mirror-standin-${slot.key}`}>
      <div className="tk-android-status">
        <span>08:42 · Virtual Display {slot.displayId}</span>
        <span>Android 15 · 1080×2400</span>
      </div>
      <div className="tk-android-body">
        <div className="tk-android-appbar">
          <div>
            <b>{slot.appName}</b>
            <div className="tk-mono" style={{ fontSize: 10.5, color: "#64748b" }}>{slot.packageName}</div>
          </div>
          <span className="tk-pill is-blue">Virtual Screen</span>
        </div>

        {slot.key === "display-2" && (
          <>
            <div className="tk-android-bubble">
              <b>@alex:</b> Did the fail-closed Display-0 check make it into PR #89?
            </div>
            <div className="tk-android-bubble is-accent">
              <b>Draft (held for owner tap):</b> {slot.taskSummary}
            </div>
          </>
        )}

        {slot.key === "display-3" && (
          <>
            <div className="tk-android-bubble is-ok">
              <b>CI Matrix · 14 / 14 Passing</b>
              <div className="tk-mono" style={{ fontSize: 11, marginTop: 4 }}>
                ✓ typecheck  ✓ vitest (48)  ✓ display-0-guard  ✓ build:plugin
              </div>
            </div>
            <div className="tk-android-bubble">{slot.taskSummary}</div>
          </>
        )}

        {slot.key === "display-4" && (
          <>
            <div className="tk-android-bubble" style={{ borderColor: "rgba(0,95,185,0.28)", background: "rgba(0,95,185,0.06)" }}>
              <b>United UA 1842 · Gate B14</b> · Boarding 10:15 · On Time
            </div>
            <div className="tk-android-bubble">
              <b>Calendar Shift:</b> 2:00 PM Design Sync moved to Thu 10:00 AM
            </div>
          </>
        )}

        {slot.key === "display-5" && (
          <>
            <div className="tk-android-bubble is-accent">
              <b>UIAutomator2 Loop · Virtual Display 5</b>
              <div className="tk-mono" style={{ fontSize: 11, marginTop: 4 }}>
                inspect(390×844) → patch(safe-area-inset) → diff(0px overflow)
              </div>
            </div>
            <div className="tk-android-bubble is-ok">{slot.taskSummary}</div>
          </>
        )}

        {slot.key === "display-6" && (
          <>
            <div className="tk-android-bubble is-ok">
              <b>Elements BYO Build · Virtual Display 6</b>
              <div className="tk-mono" style={{ fontSize: 11, marginTop: 4 }}>
                tsc -b ✓ · vitest 102/102 ✓ · vite build ✓
              </div>
            </div>
            <div className="tk-android-bubble">{slot.taskSummary}</div>
          </>
        )}

        {slot.key === "display-7" && (
          <>
            <div className="tk-android-bubble" style={{ borderColor: "rgba(15,118,110,0.3)", background: "rgba(15,118,110,0.06)" }}>
              <b>85&quot; Samsung Tizen TV · Radial Atlas</b>
              <div className="tk-mono" style={{ fontSize: 11, marginTop: 4 }}>
                Warp classifier: ad-break → Denon AVR muted · board pinned
              </div>
            </div>
            <div className="tk-android-bubble">{slot.taskSummary}</div>
          </>
        )}

        <div className="tk-android-foot">
          <span>{slot.statusLine}</span>
          <span>/v1/mirror/{slot.key}/stream</span>
        </div>
      </div>
    </div>
  );
}

function TakuMirrorView({ slotKey }: { slotKey?: string }) {
  const slot = (slotKey ? MIRROR_SLOT_BY_KEY[slotKey] : null) ?? MIRROR_SLOTS[0]!;
  const mirrorBase = useMemo(() => resolveMirrorBase(), []);
  const [conn, setConn] = useState<MirrorConnectionState>(() => ({
    mode: "offline",
    slotKey: slot.key,
    displayId: slot.displayId,
    streamUrl: null,
    statusUrl: null,
    errorCode: "MIRROR_UNAVAILABLE",
    message: "Stand-in · Offline Preview",
  }));

  useEffect(() => {
    let alive = true;
    void fetchMirrorSlot(mirrorBase, slot.key).then((next) => {
      if (alive) setConn(next);
    });
    if (!mirrorBase) return () => { alive = false; };
    // z0live-bridge re-checks display identity every 5 s while streaming
    const id = window.setInterval(() => {
      void fetchMirrorSlot(mirrorBase, slot.key).then((next) => {
        if (alive) setConn(next);
      });
    }, 5000);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, [mirrorBase, slot.key]);

  return (
    <div className="tk-pane tk-mirror-pane" data-chrome data-scroll data-testid={`taku-mirror-${slot.key}`}>
      <div className="tk-between">
        <div className="tk-row">
          <span className="tk-pill is-ok" data-testid="display-0-protected-badge">
            <i className="tk-dot" />
            Display 0: Protected
          </span>
          <span className="tk-pill is-dark">Display {conn.displayId ?? slot.displayId}</span>
        </div>
        {conn.mode === "live" ? (
          <span className="tk-pill is-ok">Live MJPEG</span>
        ) : conn.mode === "refused" ? (
          <span className="tk-pill is-err">{conn.errorCode}</span>
        ) : (
          <span className="tk-pill is-warn">Stand-in · Offline Preview</span>
        )}
      </div>

      <div className="tk-mirror-stage">
        {conn.mode === "live" && conn.streamUrl ? (
          <img className="tk-mirror-mjpeg" src={conn.streamUrl} alt={`${slot.title} live MJPEG`} />
        ) : conn.mode === "refused" ? (
          <div className="tk-mirror-refused" role="alert">
            <span className="tk-pill is-err">{conn.errorCode}</span>
            <strong>Stream Refused Fail-Closed</strong>
            <span>{conn.message}</span>
          </div>
        ) : (
          <MirrorOfflineFrame slot={slot} />
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 3. WS3 Left: Elements (`t3code`) Brain & TypeSafe Jev
// ============================================================================

const BYO_PROVIDERS = [
  { name: "Claude Code", detail: "Opus 4.6 + Haiku 4.5 · Anthropic", badge: "SUB", tone: "is-brand", dot: "is-brand" },
  { name: "Codex", detail: "GPT-5.2 Codex · OpenAI", badge: "SUB", tone: "is-ok", dot: "" },
  { name: "Gemini", detail: "Gemini 3 Pro + 3 Flash · Google", badge: "SUB / FREE", tone: "is-blue", dot: "is-blue" },
  { name: "Hermes ACP", detail: "Persistent worker harness & tools", badge: "LOCAL", tone: "is-warn", dot: "is-warn" },
  { name: "S25 NPU LFM3-1.7B", detail: "On-device Liquid NPU · 0 ms hop", badge: "NPU", tone: "is-ok", dot: "" },
  { name: "groot JEPA", detail: "Latent world-model pre-classifier", badge: "LOCAL", tone: "is-concept", dot: "is-violet" },
] as const;

function TakuElementsBrainView() {
  const { gotoWorkspace } = useContext(TakuDeskCtx);
  return (
    <div className="tk-pane" data-chrome data-scroll data-testid="taku-elements">
      <div className="tk-between">
        <div>
          <span className="tk-kicker">Elements (t3code) · BYO Subscription Runtime</span>
          <h2 style={{ margin: "2px 0 0", font: "600 20px/1.15 var(--dk-font-display)" }}>
            Personal Model Mesh &amp; System-One
          </h2>
        </div>
        <span className="tk-pill is-ok">
          <i className="tk-dot" />
          6 Providers Live
        </span>
      </div>

      {/* TypeSafe Jev System-One Hero */}
      <section className="tk-jev-hero" data-testid="jev-card">
        <div className="tk-between">
          <span className="tk-pill is-brand">TypeSafe Jev · System-One Router</span>
          <span className="tk-mono" style={{ fontSize: 11, color: "#4b5260" }}>Magpie /v1/systemone</span>
        </div>
        <div className="tk-jev-metrics">
          <div className="tk-jev-metric">
            <strong>267.6 ms</strong>
            <span>p50 Latency</span>
          </div>
          <div className="tk-jev-metric">
            <strong style={{ color: "#1c7d42" }}>95.1%</strong>
            <span>Intent Acc</span>
          </div>
          <div className="tk-jev-metric">
            <strong style={{ color: "#005fb9" }}>0 cloud</strong>
            <span>Fast-Path Hops</span>
          </div>
        </div>
        <p className="tk-card-sub" style={{ fontSize: 12.5 }}>
          Routes voice utterances deterministically between on-device NPU drafts, BYO frontier subscriptions, and
          isolated Display 2–5 actions with zero API-key lock-in.
        </p>
      </section>

      {/* BYO Providers Grid */}
      <section style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <div className="tk-between">
          <span className="tk-kicker">BYO Subscription &amp; Local NPU Providers</span>
          <span className="tk-mono" style={{ fontSize: 11, color: "var(--dk-ink-3)" }}>Zero markup · your own seats</span>
        </div>
        <div className="tk-provider-grid">
          {BYO_PROVIDERS.map((p) => (
            <div key={p.name} className="tk-provider-card">
              <div className="tk-between">
                <span className="tk-row" style={{ gap: 6 }}>
                  <i className={`tk-dot ${p.dot}`} />
                  <b>{p.name}</b>
                </span>
                <span className={`tk-pill ${p.tone}`}>{p.badge}</span>
              </div>
              <small>{p.detail}</small>
            </div>
          ))}
        </div>
      </section>

      {/* Fast-loop pipeline card */}
      <section className="tk-card" style={{ padding: "12px 14px" }}>
        <div className="tk-between">
          <span className="tk-kicker">Fast-Loop Voice → Action Pipeline</span>
          <button type="button" className="tk-pill-btn" onClick={() => gotoWorkspace("ws-monitors")}>
            Inspect Displays 2–5 ↗
          </button>
        </div>
        <div className="tk-pipeline">
          <div className="tk-pipe-step">
            <b>1. Call STT</b>
            <span>Streaming voice</span>
          </div>
          <div className="tk-pipe-step">
            <b>2. TypeSafe Jev</b>
            <span>267.6ms route</span>
          </div>
          <div className="tk-pipe-step">
            <b>3. Orbitals</b>
            <span>Parallel verify</span>
          </div>
          <div className="tk-pipe-step">
            <b>4. UIAutomator2</b>
            <span>Display 2..5</span>
          </div>
        </div>
      </section>
    </div>
  );
}

// ============================================================================
// 4. WS3 Right: REAL `@kvnloo/orbitals/elements` 15-Topology AODL Periodic Table
// ============================================================================

const AODL_LIVE_SPECS: ElementSpec[] = ELEMENT_FAMILIES.flatMap((fam) =>
  fam.ids.map((id): ElementSpec => {
    const state: ElementState =
      id === "council" || id === "parallel" || id === "blackboard" || id === "craid" || id === "solo" || id === "pipeline"
        ? "running"
        : id === "supervisor" || id === "star" || id === "hierarchy"
          ? "claimed"
          : id === "swarm" || id === "hybrid"
            ? "paused"
            : "running";
    const provider =
      id === "solo"
        ? "local"
        : id === "council" || id === "craid" || id === "blackboard"
          ? "multi"
          : id === "parallel" || id === "star"
            ? "anthropic"
            : id === "pipeline" || id === "hierarchy"
              ? "openai"
              : "google";
    const effort = id === "council" || id === "craid" ? "max" : id === "solo" ? "min" : "high";
    return { id, state, provider, effort };
  }),
);

function TakuAodlPeriodicView() {
  const [selected, setSelected] = useState<string>("council");
  const stageRef = useRef<HTMLDivElement>(null);
  const tableRef = useRef<HTMLDivElement>(null);

  const selectedSpec = useMemo(
    () => AODL_LIVE_SPECS.find((s) => s.id === selected) ?? AODL_LIVE_SPECS[0]!,
    [selected],
  );
  const meta = useMemo(() => elementMeta(selected), [selected]);

  // Mount live animated `mountElement` from real `@kvnloo/orbitals/elements`
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    el.innerHTML = "";
    const mounted = mountElement(el, {
      spec: selectedSpec,
      theme: TAKU_ORBITALS_THEME,
      size: 224,
      labels: true,
      showOrbits: true,
      showStatusBadge: true,
      fps: 24,
    });
    return () => mounted.destroy();
  }, [selectedSpec]);

  // Render full 15-topology (+ C(RAID)) periodic table via real `renderElementsTable`
  const tableHtml = useMemo(
    () =>
      renderElementsTable(AODL_LIVE_SPECS, 3.2, {
        theme: TAKU_ORBITALS_THEME,
        selected,
        interactive: true,
        showOrbits: false,
      }),
    [selected],
  );

  // Wire click selection on any rendered `.lk-el-card[data-element]`
  useEffect(() => {
    const el = tableRef.current;
    if (!el) return;
    const onClick = (e: MouseEvent) => {
      const card = (e.target as HTMLElement | null)?.closest<HTMLElement>("[data-element]");
      const id = card?.dataset.element;
      if (id) setSelected(id);
    };
    el.addEventListener("click", onClick);
    return () => el.removeEventListener("click", onClick);
  }, []);

  return (
    <div className="tk-pane" data-chrome data-scroll data-testid="taku-aodl">
      <div className="tk-between">
        <div>
          <span className="tk-kicker">@kvnloo/orbitals/elements · AODL Periodic Table</span>
          <h2 style={{ margin: "2px 0 0", font: "600 20px/1.15 var(--dk-font-display)" }}>
            15 AODL Topologies + C(RAID) Hybrid
          </h2>
        </div>
        <span className="tk-pill is-brand">Live SVG Choreography</span>
      </div>

      {/* Live animated element stage inspector */}
      <div className="tk-aodl-inspector" data-testid="aodl-inspector">
        <div ref={stageRef} className="tk-aodl-stage-host" />
        <div style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 0 }}>
          <div className="tk-row">
            <span className="tk-pill is-dark">{meta.number} · {meta.symbol}</span>
            <span className="tk-pill is-brand">{meta.tier}</span>
            <span className="tk-pill is-ok">{selectedSpec.state}</span>
          </div>
          <h3 className="tk-card-title">{meta.label}</h3>
          <p className="tk-card-sub">{meta.description}</p>
          <div className="tk-row">
            {meta.hotl.kinds.map((k) => (
              <span key={k} className="tk-pill">{k}</span>
            ))}
            {meta.hotl.fanIn && <span className="tk-pill is-blue">fan-in: {meta.hotl.fanIn}</span>}
          </div>
        </div>
      </div>

      {/* Full periodic table rendered directly by real `renderElementsTable` */}
      <div
        ref={tableRef}
        className="tk-aodl-table-host"
        data-testid="aodl-table"
        dangerouslySetInnerHTML={{ __html: tableHtml }}
      />
    </div>
  );
}

// ============================================================================
// 5. WS4: S-Pen & Voice (`perfect-freehand` + real `ripple.review/v1` events)
// ============================================================================

interface InkStrokeItem {
  id: string;
  color: string;
  size: number;
  points: [number, number, number][];
}

// Scripted S-Pen demo strokes (normalized 0..1 coordinates aligned directly over the centered PR #89 Feed card)
const SCRIPTED_INK_STROKES: { color: string; size: number; pts: [number, number, number][] }[] = [
  // Coral lasso around the "Target: 390×844 bottom inset · 0px clip" row on the card
  {
    color: "#ff713e",
    size: 6,
    pts: Array.from({ length: 30 }, (_, i) => {
      const a = (i / 29) * Math.PI * 2 - 0.25;
      return [0.36 + Math.cos(a) * 0.23, 0.615 + Math.sin(a) * 0.055, 0.45 + 0.32 * Math.sin(i * 0.35)];
    }),
  },
  // Blue underline + callout arrow pointing onto the "Virtual Display 2" badge on the card
  {
    color: "#005fb9",
    size: 5.5,
    pts: [
      [0.64, 0.655, 0.42],
      [0.7, 0.653, 0.64],
      [0.76, 0.65, 0.72],
      [0.82, 0.645, 0.66],
      [0.86, 0.625, 0.5],
    ],
  },
];

function buildScriptedStrokes(progress: number, w: number, h: number): InkStrokeItem[] {
  if (progress <= 0.01) return [];
  const totalPts = SCRIPTED_INK_STROKES.reduce((sum, s) => sum + s.pts.length, 0);
  let remaining = Math.max(2, Math.round(totalPts * progress));
  const out: InkStrokeItem[] = [];
  for (let si = 0; si < SCRIPTED_INK_STROKES.length && remaining > 0; si++) {
    const s = SCRIPTED_INK_STROKES[si]!;
    const take = Math.min(s.pts.length, remaining);
    remaining -= take;
    if (take >= 2) {
      out.push({
        id: `spen-script-${si + 1}`,
        color: s.color,
        size: s.size,
        points: s.pts.slice(0, take).map(([nx, ny, pr]) => [nx * w, ny * h, pr]),
      });
    }
  }
  return out;
}

function TakuInkView() {
  const surfaceRef = useRef<HTMLDivElement>(null);
  const seqRef = useRef<Sequencer | null>(null);
  if (!seqRef.current) {
    seqRef.current = new Sequencer("taku-spen-session", "s25-ultra-spen", 1, 0);
  }

  const [inkProgress, setInkProgress] = useState<number>(() => takuInkBus.get());
  const [userStrokes, setUserStrokes] = useState<InkStrokeItem[]>([]);
  const [activeStroke, setActiveStroke] = useState<InkStrokeItem | null>(null);
  const [color, setColor] = useState<string>("#ff713e");
  const [events, setEvents] = useState<Envelope[]>(() => {
    const seq = seqRef.current!;
    const initialStroke: Stroke = {
      stroke_id: "spen-script-1",
      tool: "pen",
      points: SCRIPTED_INK_STROKES[0]!.pts.slice(0, 12).map(([x, y]) => ({ x: Number(x.toFixed(3)), y: Number(y.toFixed(3)) })),
      pressure: SCRIPTED_INK_STROKES[0]!.pts.slice(0, 12).map(([, , p]) => Number(p.toFixed(2))),
      pointer_type: "pen",
      color: "#ff713e",
      width: 7,
    };
    const e1 = seq.make("annotation_delta", "cap-pr89-card", { stroke: initialStroke });
    const e2 = seq.make("utterance", "cap-pr89-card", {
      utterance_id: "utt-1",
      card_id: "feed-card-pr89",
      candidate_id: null,
      t0: 0,
      text: "Tighten bottom safe-area inset here on Display 2.",
      words: [
        { w: "Tighten", start: 0, end: 0.35 },
        { w: "bottom", start: 0.35, end: 0.7 },
        { w: "padding", start: 0.7, end: 1.1 },
      ],
      focus: { label: "PR #89 mobile padding", ids: [89], confidence: 0.94, reason: "pen-lasso" },
      restatement: "Apply 390×844 safe-area padding fix on virtual Display 2.",
      confirmed: true,
      rule: false,
    });
    const e3 = seq.make("decision_pick", "cap-pr89-card", {
      card_id: "feed-card-pr89",
      pick: "run-display-2",
      reason: "Keep Display 0 clear while UIAutomator2 validates padding",
    });
    return [e1, e2, e3];
  });

  useEffect(() => {
    return takuInkBus.subscribe((p) => {
      setInkProgress(p);
    });
  }, []);

  const emitEvent = useCallback((env: Envelope) => {
    const parsed = parseEnvelope(env);
    if (parsed.ok) {
      setEvents((prev) => [parsed.event, ...prev].slice(0, 14));
    }
  }, []);

  const getSize = () => {
    const r = surfaceRef.current?.getBoundingClientRect();
    return { w: r?.width || 620, h: r?.height || 400 };
  };

  const toLocal = (e: React.PointerEvent<HTMLDivElement>): [number, number, number] => {
    const r = e.currentTarget.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top, e.pressure > 0 ? e.pressure : 0.5];
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toLocal(e);
    setActiveStroke({ id: `spen-${Date.now()}`, color, size: 7, points: [pt] });
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activeStroke) return;
    e.stopPropagation();
    const pt = toLocal(e);
    setActiveStroke((cur) => (cur ? { ...cur, points: [...cur.points, pt] } : null));
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activeStroke) return;
    e.stopPropagation();
    const done = activeStroke;
    setActiveStroke(null);
    if (done.points.length >= 2) {
      setUserStrokes((prev) => [...prev, done]);
      const { w, h } = getSize();
      const stroke: Stroke = {
        stroke_id: done.id,
        tool: "pen",
        points: done.points.map(([x, y]) => ({
          x: Number(Math.max(-0.4, Math.min(1.4, x / w)).toFixed(3)),
          y: Number(Math.max(-0.4, Math.min(1.4, y / h)).toFixed(3)),
        })),
        pressure: done.points.map(([, , p]) => Number(p.toFixed(2))),
        pointer_type: e.pointerType === "pen" || e.pointerType === "touch" ? e.pointerType : "mouse",
        color: done.color,
        width: done.size,
      };
      emitEvent(seqRef.current!.make("annotation_delta", "cap-pr89-card", { stroke }));
    }
  };

  const emitGate = () => {
    emitEvent(
      seqRef.current!.make("decision_pick", "cap-pr89-card", {
        card_id: "feed-card-pr89",
        pick: "approve-display-2",
        reason: "Owner approved background UIAutomator2 run",
      }),
    );
  };

  const emitDeclare = () => {
    emitEvent(
      seqRef.current!.make("utterance", "cap-pr89-card", {
        utterance_id: `utt-${Date.now()}`,
        card_id: "feed-card-pr89",
        candidate_id: null,
        t0: Date.now(),
        text: "Ship after Display 2 screenshot passes with zero overlap.",
        words: [{ w: "Ship", start: 0, end: 0.3 }],
        focus: { label: "PR #89", ids: [89], confidence: 0.96, reason: "voice-declare" },
        restatement: "Gate merge on Display 2 zero-overlap screenshot verification.",
        confirmed: true,
        rule: false,
      }),
    );
  };

  const scripted = useMemo(() => buildScriptedStrokes(inkProgress, 640, 410), [inkProgress]);
  const allStrokes = [...scripted, ...userStrokes, ...(activeStroke ? [activeStroke] : [])];

  return (
    <div className="tk-pane" data-chrome data-scroll data-testid="taku-ink">
      <div className="tk-between">
        <div>
          <span className="tk-kicker">perfect-freehand · ripple.review/v1 Protocol</span>
          <h2 style={{ margin: "2px 0 0", font: "600 20px/1.15 var(--dk-font-display)" }}>
            S-Pen Annotation &amp; Voice Intent Receipt
          </h2>
        </div>
        <div className="tk-row">
          <button
            type="button"
            className={`tk-pill-btn${color === "#ff713e" ? " is-on" : ""}`}
            onClick={() => setColor("#ff713e")}
          >
            Coral Ink
          </button>
          <button
            type="button"
            className={`tk-pill-btn${color === "#005fb9" ? " is-on" : ""}`}
            onClick={() => setColor("#005fb9")}
          >
            Blue Ink
          </button>
          <button type="button" className="tk-pill-btn" onClick={emitGate}>
            + Emit Gate
          </button>
          <button type="button" className="tk-pill-btn" onClick={emitDeclare}>
            + Emit Declare
          </button>
          <button
            type="button"
            className="tk-pill-btn"
            onClick={() => {
              setUserStrokes([]);
              takuInkBus.set(0);
            }}
          >
            Clear
          </button>
        </div>
      </div>

      <div className="tk-ink-layout">
        {/* Left: Live S-Pen drawing canvas over a Taku Feed card */}
        <div className="tk-ink-stage-card">
          <div
            ref={surfaceRef}
            className="tk-ink-surface"
            data-testid="ink-surface"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
          >
            <div className="tk-ink-card-underlay">
              <article className="tk-card">
                <div className="tk-between">
                  <div className="tk-mvo-row">
                    <span className="tk-pill is-brand">MATTER · PR #89</span>
                    <span className="tk-pill">VIEW · Mobile Feed</span>
                    <span className="tk-pill is-mention">OP · S-Pen Review</span>
                  </div>
                  <span className="tk-pill is-ok">Display 2 Ready</span>
                </div>
                <h3 className="tk-card-title">Mobile Safe-Area Padding &amp; Display-0 Guard</h3>
                <p className="tk-card-sub">
                  Draw directly on this card with S-Pen, mouse, or touch. Every stroke compiles through{" "}
                  <span className="tk-mono">perfect-freehand</span> and emits a validated{" "}
                  <span className="tk-mono">ripple.review/v1</span> envelope.
                </p>
                <div className="tk-between" style={{ paddingTop: 6, borderTop: "1px solid rgba(0,0,0,0.08)" }}>
                  <span className="tk-mono" style={{ fontSize: 12 }}>Target: 390×844 bottom inset · 0px clip</span>
                  <span className="tk-pill is-blue">Virtual Display 2</span>
                </div>
              </article>
            </div>

            <svg className="tk-ink-svg" viewBox="0 0 640 410" preserveAspectRatio="none" aria-label="S-Pen strokes">
              {allStrokes.map((s) => (
                <path key={s.id} d={strokePath(s.points, s.size)} fill={s.color} fillOpacity={0.86} />
              ))}
            </svg>
          </div>

          <div
            className="tk-between"
            style={{ padding: "8px 14px", borderTop: "1px solid rgba(0,0,0,0.08)", background: "#ffffff" }}
          >
            <span className="tk-mono" style={{ fontSize: 11.5, color: "#5f6672" }}>
              Stroke progress: {Math.round(inkProgress * 100)}% · {allStrokes.length} live stroke(s)
            </span>
            <input
              type="range"
              className="tk-scrub"
              aria-label="Scripted S-Pen stroke progress"
              min={0}
              max={1}
              step={0.02}
              value={inkProgress}
              onChange={(e) => takuInkBus.set(Number(e.target.value))}
            />
          </div>
        </div>

        {/* Right: Validated `ripple.review/v1` Event Receipt Log */}
        <div className="tk-card" style={{ minHeight: 0, overflow: "hidden" }}>
          <div className="tk-between">
            <span className="tk-kicker">Validated Event Receipts</span>
            <span className="tk-pill is-ok">{events.length} ripple.review/v1</span>
          </div>
          <div className="tk-event-log" data-testid="ink-event-log">
            {events.map((ev) => (
              <div key={`${ev.generation}:${ev.sequence}`} className="tk-event-row">
                <div className="tk-between">
                  <div className="tk-row" style={{ gap: 5 }}>
                    <span className="tk-pill is-dark">#{ev.sequence}</span>
                    <span className={`tk-pill ${ev.action === "gate" ? "is-brand" : ev.action === "declare" ? "is-blue" : "is-ok"}`}>
                      {ev.action ?? "meta"}
                    </span>
                    <span className="tk-mono" style={{ fontSize: 11 }}>{ev.event_type}</span>
                  </div>
                  <span className="tk-mono" style={{ fontSize: 10.5, color: "#64748b" }}>{ev.schema_version}</span>
                </div>
                <code>
                  device={ev.source_device} · capture={ev.capture_id} ·{" "}
                  {ev.event_type === "annotation_delta"
                    ? `points=${((ev.payload as { stroke?: Stroke }).stroke?.points.length ?? 0)} pen`
                    : ev.event_type === "decision_pick"
                      ? `pick=${String((ev.payload as { pick?: string }).pick)}`
                      : `text="${String((ev.payload as { text?: string }).text ?? "").slice(0, 64)}"`}
                </code>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 6. WS5: Tailnet Mesh (Multi-Canvas Sync Surface — ZERO private hosts/IPs)
// ============================================================================

const TAILNET_DEVICES = [
  {
    id: "s25-ultra",
    icon: "📱",
    name: "Galaxy S25 Ultra",
    role: "Primary Handset · Taku OS",
    status: "Online · Display 0 + Virtual 2..5",
    detail: "Runs local LFM3-1.7B NPU, TypeSafe Jev router, and isolated virtual monitors for background UIAutomator2 actions.",
    badge: "Active Hub",
    tone: "is-ok",
    concept: false,
  },
  {
    id: "tizen-tv",
    icon: "📺",
    name: '85" Samsung Tizen TV',
    role: "z0live-tv + radial-atlas",
    status: "Synced · Living Room Canvas",
    detail: "Renders radial-atlas ambient spatial canvas & voice subtitles over encrypted WireGuard tailnet sync.",
    badge: "Wall Canvas",
    tone: "is-blue",
    concept: false,
  },
  {
    id: "lenovo-tab",
    icon: "🖊",
    name: "Lenovo Tab TB350FU",
    role: "Ripple Desk + S-Pen Companion",
    status: "Synced · Loro CRDT",
    detail: "Dedicated tabletop tiling review surface for multi-window PR triage, AODL inspection, and freehand annotations.",
    badge: "Ink Surface",
    tone: "is-brand",
    concept: false,
  },
  {
    id: "wearables",
    icon: "⌚",
    name: "Oura Ring 4 / WHOOP 5.0 MG",
    role: "Biometric Context Stream",
    status: "Synced · Readiness 88 / 84%",
    detail: "Feeds calm recovery & sleep telemetry directly into Taku Morning Feed pacing without cloud polling loops.",
    badge: "Biometrics",
    tone: "is-ok",
    concept: false,
  },
  {
    id: "car-driving",
    icon: "🚗",
    name: "Car Driving Mode",
    role: "Eyes-Free Voice-Only Orbitals",
    status: "Audio-only brief · zero cards while moving",
    detail: "Hands-free spoken Orbitals summaries with barge-in interrupts and auto-deferral of visual NEEDS YOU decisions until parked.",
    badge: "Concept",
    tone: "is-concept",
    concept: true,
  },
] as const;

function TakuTailnetView() {
  return (
    <div className="tk-pane" data-chrome data-scroll data-testid="taku-tailnet">
      <div className="tk-between">
        <div>
          <span className="tk-kicker">Encrypted WireGuard Tailnet · Multi-Canvas Loro Sync</span>
          <h2 style={{ margin: "2px 0 0", font: "600 22px/1.15 var(--dk-font-display)" }}>
            One Personal Surface Across Every Screen
          </h2>
        </div>
        <div className="tk-row">
          <span className="tk-pill is-ok">
            <i className="tk-dot" />
            4 Devices Live
          </span>
          <span className="tk-pill is-concept">1 Concept</span>
        </div>
      </div>

      <div className="tk-card" style={{ padding: "12px 16px" }}>
        <div className="tk-between">
          <span className="tk-mono" style={{ fontSize: 12 }}>
            Mesh Topology: S25 Ultra (Display 0 + Virtual 2..5) ⇄ Tizen 85&quot; TV ⇄ Lenovo Tab TB350FU ⇄ Biometrics
          </span>
          <span className="tk-pill is-mention">Zero cloud relay · P2P CRDT</span>
        </div>
      </div>

      <div className="tk-mesh-grid">
        {TAILNET_DEVICES.map((d) => (
          <article key={d.id} className={`tk-device-card${d.concept ? " is-concept" : ""}`} data-device={d.id}>
            <div className="tk-device-head">
              <div className="tk-row">
                <span className="tk-device-icon" aria-hidden>{d.icon}</span>
                <div>
                  <h3 className="tk-card-title" style={{ fontSize: 16 }}>{d.name}</h3>
                  <div className="tk-mono" style={{ fontSize: 11, color: "var(--dk-ink-3)" }}>{d.role}</div>
                </div>
              </div>
              <span className={`tk-pill ${d.tone}`}>{d.badge}</span>
            </div>
            <p className="tk-card-sub">{d.detail}</p>
            <div className="tk-between" style={{ marginTop: "auto", paddingTop: 6, borderTop: "1px solid var(--dk-hairline)" }}>
              <span className="tk-mono" style={{ fontSize: 11, color: d.concept ? "#6d28d9" : "#1c7d42" }}>
                {d.status}
              </span>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// Dispatcher used by `windows.tsx` & mobile stage
// ============================================================================

export function TakuWindowBody({
  view,
  slotKey,
  compact = false,
}: {
  view: TakuViewKind;
  slotKey?: string;
  compact?: boolean;
}) {
  switch (view) {
    case "feed":
      return <TakuFeedView />;
    case "orbitals":
      return <TakuOrbitalsView compact={compact} />;
    case "mirror":
      return <TakuMirrorView slotKey={slotKey} />;
    case "elements":
      return <TakuElementsBrainView />;
    case "aodl":
      return <TakuAodlPeriodicView />;
    case "ink":
      return <TakuInkView />;
    case "tailnet":
      return <TakuTailnetView />;
  }
}
