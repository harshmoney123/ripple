/**
 * Type declarations for vendored `@kvnloo/orbitals/adapters/jarvis-orb` v0.3.0.
 * Provenance: copied verbatim from `kvnloo/orbitals@v0.3.0` (dist/adapters/jarvis-orb.js, MIT License;
 * bundles TheStack-ai/jarvis-orb and three.js).
 */

export const ENTRY_REACTION: Record<string, string>;
export const FX_REACTION: Record<string, string>;
export const JARVIS_MOOD: Record<string, string>;
export const LOOKS: Record<string, Record<string, unknown>>;
export const MOODS: Record<string, Record<string, unknown>>;
export const REACTIONS: Record<string, Record<string, unknown>>;
export const SPREAD: number;

export const jarvisOrbAdapter: {
  name: string;
  ethos: string;
  drawsPlanets: boolean;
  modeOf(state: string): string;
  pad(size: number): number;
  clearCache(): void;
  marks(state: string, t: number, opts: Record<string, unknown>): string;
};

export function jarvisRenderer(): "webgl" | "vector";
export function setJarvisRenderer(mode: "auto" | "vector"): void;
export function moodOf(state: string): string;
export function frameOf(state: string, t: number, opts?: Record<string, unknown>): Record<string, unknown>;
export function eventsOf(fx?: unknown[]): unknown[];
