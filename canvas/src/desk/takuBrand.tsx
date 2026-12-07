import type { CSSProperties } from "react";

/**
 * Co-brand identity system for `Ripple × Taku OS`.
 *
 * Harmonizes:
 *  - Ripple's concentric spatial wave geometry (infinite zoom rings from core intent dot)
 *  - Taku OS's authentic brand mark (`Taku-OS/taku-os` `taku_brand_mark.xml`, Apache-2.0):
 *    obsidian squircle `#16140F`, warm pearl ribbon `#FFFDFA`, and signature vermilion orb `#FF5A1F`.
 */
export const RIPPLE_TAKU_BRAND = {
  name: "Ripple × Taku OS",
  shortName: "Ripple × Taku",
  tagline: "Infinite Phone OS",
  takuCoral: "#FF5A1F",
  takuObsidian: "#16140F",
  takuPearl: "#FFFDFA",
  rippleCyan: "#5BB8D4",
  rippleHolo: "#8EE4FF",
} as const;

/** Crisp geometric Ripple concentric spatial wave mark. */
export function RippleMark({
  size = 20,
  tone = "pearl",
  className,
}: {
  size?: number;
  tone?: "pearl" | "glass";
  className?: string;
}) {
  const outer = tone === "glass" ? "rgba(142,228,255,0.42)" : "rgba(22,20,15,0.22)";
  const mid = tone === "glass" ? "rgba(142,228,255,0.78)" : "rgba(22,20,15,0.56)";
  const core = tone === "glass" ? "#8EE4FF" : "#16140F";
  const accent = RIPPLE_TAKU_BRAND.takuCoral;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      aria-hidden="true"
      data-brand-mark="ripple"
    >
      <circle cx="16" cy="16" r="13.2" stroke={outer} strokeWidth="1.6" strokeDasharray="3.2 2.4" />
      <circle cx="16" cy="16" r="8.6" stroke={mid} strokeWidth="1.8" />
      <circle cx="16" cy="16" r="3.6" fill={core} />
      <circle cx="24.5" cy="9.5" r="2.2" fill={accent} />
    </svg>
  );
}

/**
 * Authentic Taku OS brand mark derived directly from `Taku-OS/taku-os`
 * `system/memory/res/drawable/taku_brand_mark.xml` (Apache-2.0).
 */
export function TakuOsMark({
  size = 20,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 512 512"
      fill="none"
      className={className}
      aria-hidden="true"
      data-brand-mark="taku-os"
    >
      <rect width="512" height="512" rx="112" fill="#16140F" />
      <path
        fill="#FFFDFA"
        d="M260.639 86.75C257.84 86.7986 254.531 89.561 247.918 95.0887L73.2966 241.042C71.6147 242.449 70.7739 243.152 70.1706 244.013C69.6363 244.777 69.2413 245.628 69.0023 246.528C68.7324 247.545 68.7365 248.641 68.7453 250.835L69.208 365.415C69.2427 374.035 69.2604 378.346 71.028 380.519C72.5648 382.407 74.8853 383.486 77.3201 383.445C80.1211 383.395 83.4282 380.631 90.0421 375.102L264.663 229.149C266.345 227.744 267.187 227.041 267.79 226.18C268.324 225.417 268.721 224.564 268.96 223.664C269.231 222.647 269.223 221.551 269.214 219.36L268.752 104.778C268.716 96.1596 268.7 91.8485 266.931 89.6751C265.395 87.7862 263.075 86.7079 260.639 86.75Z"
      />
      <circle cx="375" cy="305" r="99" fill="#FF5A1F" />
    </svg>
  );
}

/** Unified `Ripple × Taku OS` app icon: concentric ripple rings radiating from Taku's `#FF5A1F` coral orb. */
export function RippleTakuAppIcon({
  size = 40,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-label="Ripple × Taku OS app icon"
      data-brand-mark="ripple-taku-icon"
    >
      <defs>
        <linearGradient id="rt-bg" x1="8" y1="4" x2="58" y2="62" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1E2233" />
          <stop offset="55%" stopColor="#141310" />
          <stop offset="100%" stopColor="#0C0D12" />
        </linearGradient>
        <radialGradient id="rt-glow" cx="72%" cy="62%" r="54%">
          <stop offset="0%" stopColor="#FF5A1F" stopOpacity="0.42" />
          <stop offset="60%" stopColor="#8EE4FF" stopOpacity="0.14" />
          <stop offset="100%" stopColor="#16140F" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x="1" y="1" width="62" height="62" rx="15" fill="url(#rt-bg)" stroke="rgba(255,255,255,0.18)" strokeWidth="1.2" />
      <rect x="1" y="1" width="62" height="62" rx="15" fill="url(#rt-glow)" />
      {/* Concentric Ripple rings emanating from the Taku orb */}
      <circle cx="44" cy="39" r="24" stroke="rgba(142,228,255,0.22)" strokeWidth="1.2" strokeDasharray="3 3" />
      <circle cx="44" cy="39" r="17" stroke="rgba(142,228,255,0.44)" strokeWidth="1.3" />
      {/* Taku diagonal pearl wedge */}
      <path
        fill="#FFFDFA"
        d="M32.2 12.2C31.7 12.2 31.1 12.7 30.1 13.5L11.8 28.8C11.1 29.4 11 30 11 30.9L11.1 44.8C11.1 46.1 11.4 46.7 12.3 46.7C12.8 46.7 13.4 46.2 14.4 45.4L32.7 30.1C33.4 29.5 33.5 28.9 33.5 28L33.4 14.1C33.4 12.8 33.1 12.2 32.2 12.2Z"
      />
      {/* Signature Taku #FF5A1F coral orb */}
      <circle cx="44" cy="39" r="10.8" fill="#FF5A1F" />
    </svg>
  );
}

/**
 * Reusable `Ripple × Taku OS` co-branded lockup pill / header wordmark.
 */
export function RippleTakuLockup({
  variant = "pearl",
  showTag = false,
  className = "",
  style,
}: {
  variant?: "pearl" | "glass" | "compact";
  showTag?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  const isGlass = variant === "glass";
  const iconSize = variant === "compact" ? 16 : 18;
  return (
    <span
      className={`rt-lockup is-${variant}${className ? ` ${className}` : ""}`}
      data-testid="ripple-taku-lockup"
      style={style}
    >
      <RippleMark size={iconSize} tone={isGlass ? "glass" : "pearl"} />
      <span className="rt-word">Ripple</span>
      <span className="rt-cross" aria-hidden="true">×</span>
      <TakuOsMark size={iconSize} />
      <span className="rt-word">Taku OS</span>
      {showTag && <span className="rt-subtag">Concept</span>}
    </span>
  );
}

/** Data-URI SVG favicon for the `Ripple × Taku OS` browser tab. */
export const RIPPLE_TAKU_FAVICON_DATA_URI =
  "data:image/svg+xml," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="#16140F"/><circle cx="44" cy="39" r="22" fill="none" stroke="#8EE4FF" stroke-opacity="0.35" stroke-width="2" stroke-dasharray="4 3"/><circle cx="44" cy="39" r="15.5" fill="none" stroke="#8EE4FF" stroke-opacity="0.6" stroke-width="2"/><path fill="#FFFDFA" d="M32.2 12.2C31.7 12.2 31.1 12.7 30.1 13.5L11.8 28.8C11.1 29.4 11 30 11 30.9L11.1 44.8C11.1 46.1 11.4 46.7 12.3 46.7C12.8 46.7 13.4 46.2 14.4 45.4L32.7 30.1C33.4 29.5 33.5 28.9 33.5 28L33.4 14.1C33.4 12.8 33.1 12.2 32.2 12.2Z"/><circle cx="44" cy="39" r="10.8" fill="#FF5A1F"/></svg>`,
  );
