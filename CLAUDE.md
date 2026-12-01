# Avani Ramayana game – rules
Browser 3D open-world game (Avani Ramayana) set in Kolar. I'm a beginner; be brief.
Stack: TypeScript strict, Vite, Three.js, Vitest. No new packages without asking.
Layers: core → engine → systems → data → ui. Lower layers never import higher.
Systems talk via EventBus. Services via registry, not singletons.
All tunable numbers in src/data or config. No magic numbers, no `any`.
One responsibility per file, < 300 lines. Every system has dispose().
Write unit tests for pure logic.
Work style: change only files needed for the task. Show a short plan first,
then code. End with: how to test + a one-line commit message.
Status: Phase 4A. Done: G1-G10, People upgrade parts 1-5 (bodies, hero, roles, natural movement, LOD). Next: playtest + Phase 4B.