import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// ripple is MIT: production dependencies must be permissive (MIT, Apache-2.0, BSD, ISC).
const ALLOWED = new Set(["MIT", "Apache-2.0", "BSD-2-Clause", "BSD-3-Clause", "ISC", "0BSD"]);
// Owner-authored exception: kvnloo/radial-atlas (the atlas-engine renderer) is GPL-3.0-only. Kevin asked for it by name on the physics
// board (card t_b98e83d5). Ship it only after he relicenses it or accepts a GPL desk bundle; every OTHER dependency still has to be permissive.
const OWNER_EXCEPTIONS = new Set(["atlas-engine"]);
const root = join(import.meta.dirname, "..");

function prodTree(): Map<string, string> {
  const out = execFileSync("npm", ["ls", "--omit=dev", "--all", "--json", "--long"], { cwd: root, encoding: "utf8", maxBuffer: 64 << 20 });
  const seen = new Map<string, string>();
  const walk = (deps: Record<string, { path?: string; dependencies?: Record<string, unknown> }> | undefined) => {
    for (const [name, d] of Object.entries(deps ?? {})) {
      if (seen.has(name) || !d.path) continue;
      const pkg = JSON.parse(readFileSync(join(d.path, "package.json"), "utf8"));
      const lic = typeof pkg.license === "string" ? pkg.license : pkg.license?.type ?? "UNKNOWN";
      seen.set(name, lic);
      // follow production edges only: a linked workspace package (../sync) reports its devDependencies too
      const prod = new Set(Object.keys({ ...pkg.dependencies, ...pkg.optionalDependencies, ...pkg.peerDependencies }));
      walk(Object.fromEntries(Object.entries(d.dependencies ?? {}).filter(([n]) => prod.has(n))) as never);
    }
  };
  walk(JSON.parse(out).dependencies);
  return seen;
}

describe("dependency licences (ripple is MIT)", () => {
  const tree = prodTree();
  it("every production dependency is permissive", () => {
    const bad = [...tree].filter(([name, lic]) => !OWNER_EXCEPTIONS.has(name) && !lic.replace(/[()]/g, "").split(/\s+OR\s+/).some((l) => ALLOWED.has(l.trim())));
    expect(bad).toEqual([]);
    expect(tree.size).toBeGreaterThan(3);
  });
  it("no tldraw SDK in the default dependency tree", () => {
    expect([...tree.keys()].filter((n) => n === "tldraw" || n.startsWith("@tldraw/"))).toEqual([]);
  });
  it("direct dependencies are the decided stack", () => {
    const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
    expect(Object.keys(pkg.dependencies).sort()).toEqual(["@kvnloo/canvas-wm", "@kvnloo/ripple-sync", "@mediapipe/tasks-vision", "@xyflow/react", "atlas-engine", "loro-crdt", "perfect-freehand", "react", "react-dom", "three"]);
    expect(pkg.dependencies["@xyflow/react"]).toMatch(/^\^13\./);
    expect(pkg.dependencies["@kvnloo/ripple-sync"]).toBe("file:../sync");
    // sync (P2P transport, host authority) brings only Loro and Trystero
    const sync = JSON.parse(readFileSync(join(root, "..", "sync", "package.json"), "utf8"));
    expect(Object.keys(sync.dependencies).sort()).toEqual(["loro-crdt", "trystero"]);
    expect(tree.get("trystero")).toBe("MIT");
  });
});
