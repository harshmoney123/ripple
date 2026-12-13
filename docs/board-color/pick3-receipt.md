# Pick-of-3 receipt (board colour + attention)
Directions (same live physics snapshot, 1440x900 + 390x844; overview, graph, atlas), shown blind as X/Y/Z to two independent critics, scored /50:
- A "Cobalt-Gold editorial" (this PR): critic1 40, critic2 31 -> 71
- B "Jewel Atlas" (sans display, tinted surfaces, full-chroma lanes): critic1 34, critic2 39 -> 73
- C "Quiet Signal" (near-mono, state-only hue): critic1 28, critic2 30 -> 58
Split verdict A vs B (critic1 ranked A first, critic2 ranked B first); C last for both ("still black/gold/green").
Kept A: narrower colour budget fits "intentional, not rainbow". B's lessons for follow-up: bold-sans headings read better at phone size; blue KPI numerals can compete with gold.
Gate: ui_gate.mjs desktop+mobile against the PR build served with the live snapshot (no --ignore-404 added) -> PASS, 0 violations.
