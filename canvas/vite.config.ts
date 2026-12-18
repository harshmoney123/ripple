import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import wasm from "vite-plugin-wasm";
import { fileURLToPath } from "node:url";

export default defineConfig({
  plugins: [react(), wasm()],
  // ../sync is linked (file:../sync) and has its own node_modules: one loro-crdt / React for the whole page
  resolve: {
    dedupe: ["loro-crdt", "react", "react-dom"],
    // ripple's own visual-review core (src/review): the event envelope the dock speaks
    // and the review page's token module (web/auth.ts): one token model when ripple-review serves the canvas
    alias: {
      "@ripple/review": fileURLToPath(new URL("../src/review", import.meta.url)),
      "@ripple/web": fileURLToPath(new URL("../web", import.meta.url)),
    },
  },
  build: {
    target: "es2022",
    // index.html: the canvas (every pane frames it); app.html: the web app host around it (src/hosts/web.tsx)
    rollupOptions: { input: { index: fileURLToPath(new URL("index.html", import.meta.url)), app: fileURLToPath(new URL("app.html", import.meta.url)), "atlas-lens": fileURLToPath(new URL("atlas-lens.html", import.meta.url)) } },
  },
  server: { port: 5173, strictPort: true, fs: { allow: [".."] } },
  preview: { port: 4173, strictPort: true },
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
  },
} as never);
