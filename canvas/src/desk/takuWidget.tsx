import { useEffect, useRef, useState } from "react";
import { mountVoiceOrb } from "./vendor/orbitals/orbitals.js";
import { RIPPLE_TAKU_BRAND, RippleTakuAppIcon, RippleTakuLockup } from "./takuBrand";
import {
  TAKU_ORBITALS_LANES,
  takuOrbitalsBus,
  takuOrbitalsScenario,
  takuThemeForOrb,
  type OrbFamily,
} from "./takuOrbitals";

/**
 * Standalone Home Widget Mode (`?board=taku&widget=1`):
 * Calm Android launcher-style Taku Home Widget + Feed strip over pearl glass,
 * with a real `@kvnloo/orbitals` live Voice Orb + active model dots and a 1-tap
 * "Expand Infinite Canvas" button that smoothly transitions into the full spatial Desk.
 */
export function TakuWidget({ onExpand }: { onExpand: () => void }) {
  const orbRef = useRef<HTMLDivElement>(null);
  const [orbFamily, setOrbFamily] = useState<OrbFamily>(() => takuOrbitalsBus.get().orbFamily);
  const [time, setTime] = useState<number>(() => takuOrbitalsBus.get().time);

  useEffect(() => {
    return takuOrbitalsBus.subscribe((snap) => {
      setOrbFamily(snap.orbFamily);
      setTime(snap.time);
    });
  }, []);

  useEffect(() => {
    const el = orbRef.current;
    if (!el) return;
    el.innerHTML = "";
    const view = takuOrbitalsScenario.viewAt(time);
    const orb = mountVoiceOrb(el, {
      theme: takuThemeForOrb(orbFamily),
      orb: orbFamily,
      state: view.call.state || "thinking",
      size: 62,
      fps: 24,
    });
    orb.seek(time);
    return () => orb.destroy();
  }, [orbFamily, time]);

  const view = takuOrbitalsScenario.viewAt(time);
  const caption = takuOrbitalsScenario.captionAt(time).text;
  const activeModels = TAKU_ORBITALS_LANES.slice(0, 5);
  const theme = takuThemeForOrb(orbFamily);

  return (
    <div
      className="tk-widget-backdrop"
      data-chrome
      data-scroll
      data-testid="taku-widget"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="tk-widget-shell">
        <div className="tk-widget-statusbar">
          <span>08:42</span>
          <span>S25 Ultra · {RIPPLE_TAKU_BRAND.name} · Display 0</span>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginTop: 4 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
            <RippleTakuAppIcon size={32} />
            <RippleTakuLockup variant="compact" showTag />
          </div>
          <span className="tk-pill is-ok">Display 0 Clear</span>
        </div>

        <div className="tk-widget-clock">
          <strong>8:42</strong>
          <span>Monday · Pearl Sky · 62°F San Francisco</span>
        </div>

        {/* Mini Live Orbitals Voice Orb + active model dots */}
        <section className="tk-widget-orb-card" data-testid="widget-orbitals-card">
          <div ref={orbRef} className="tk-widget-orb-host" aria-label="Live Taku Orbitals Voice Orb" />
          <div style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
            <div className="tk-between">
              <span className="tk-pill is-brand">Orbitals · {view.call.state}</span>
              <span className="tk-pill is-ok">Display 0 Clear</span>
            </div>
            <div style={{ fontSize: 13.5, fontWeight: 600, color: "#1b1b1b", lineHeight: 1.3 }}>{caption}</div>
            <div className="tk-widget-model-dots">
              {activeModels.map((m) => (
                <span key={m.id} className="tk-widget-mdot">
                  <i style={{ background: theme.providers[m.provider ?? "local"] ?? theme.accent }} />
                  {m.label?.split(" ")[0]}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* 2 Live Taku Feed Items */}
        <article className="tk-card" data-testid="widget-feed-flight">
          <div className="tk-between">
            <span className="tk-pill is-blue">UA 1842 · Gate B14</span>
            <span className="tk-pill is-ok">
              <i className="tk-dot" />
              On Time
            </span>
          </div>
          <h3 className="tk-card-title">SFO → NRT · Boarding 10:15</h3>
          <p className="tk-card-sub">TSA wait 9 min · 3 Orbitals models verified gate &amp; boarding time.</p>
        </article>

        <article className="tk-card" data-testid="widget-feed-pr89">
          <div className="tk-between">
            <span className="tk-pill is-brand">PR #89 · kvnloo/ripple</span>
            <span className="tk-pill is-ok">14/14 Green</span>
          </div>
          <h3 className="tk-card-title">Display-0 Guard Verified Fail-Closed</h3>
          <p className="tk-card-sub">UIAutomator2 mobile padding run ready on Virtual Display 2.</p>
        </article>

        {/* 1-Tap Expand Infinite Canvas & Phone-Infinity Mode Buttons */}
        <button type="button" className="tk-widget-expand" data-testid="widget-expand-canvas" onClick={onExpand}>
          <span className="tk-expand-accent" aria-hidden />
          Expand Infinite Canvas
        </button>
        <button
          type="button"
          className="tk-widget-expand"
          style={{ marginTop: 8, background: "rgba(255,255,255,0.78)", color: "#14161d", border: "1px solid rgba(255,255,255,0.92)" }}
          data-testid="widget-open-phone-infinity"
          onClick={() => {
            const url = new URL(location.href);
            url.searchParams.set("mode", "desk");
            url.searchParams.set("board", "taku");
            url.searchParams.set("infinity", "1");
            url.searchParams.delete("widget");
            location.href = url.toString();
          }}
        >
          <span className="tk-expand-accent" style={{ background: "#5bb8d4" }} aria-hidden />
          Open Phone Infinity · WebGL Orbitals
        </button>
      </div>
    </div>
  );
}
