# Tasks

Build order from SPEC. One step per session; run `npm run check` before closing a step.

- [x] 1. Shell, registry, ranks, store, settings sheet, Worlds, Notebook theme, PWA + build, Demo game
- [x] 1a. Manual check on iPad (2026-11-30: looks good)
- [x] 1b. Public repo papolinar/training-arcade, Pages via Actions: https://papolinar.github.io/training-arcade/
- [x] 2. Writing: port Trace Time; extract DrawSurface + raster scoring into `core/draw` (2026-11-30, `npm run check` green)
  - Source to port: public repo papolinar/papolinar-trace-time, `src/tracer.js` (pointer capture, palm rejection, coverage × precision scoring at 0.35 scale), `src/strokes.js` (stroke-order demo), `src/data.js` (categories, sentence bank, Easy .17 / Normal .12 / Hard .08).
  - Keep the "Show me" stroke demo and its setting (PLAN.md decision 9). Use the core Skip button, not a second one.
  - Rounds carry `group` = category; Name items come from the global Name setting.
  - Drop `.nojekyll` from build.mjs and its build test (Pages via Actions doesn't need it; upload skips it anyway).
- [ ] 2a. Manual check on iPad with Apple Pencil (list in PLAN.md step 2 notes / session summary), then commit + push
- [ ] 3. Math
- [ ] 4. Typing (on-screen keyboard component)
- [ ] 5. Spelling (DrawSurface, speech, parent review)
- [ ] 6. Coloring (DrawSurface, brush, habit metrics)
- [ ] 7. Rhythm (audio scheduler, calibration, feedback strip)
- [ ] 8. Blocks and Platformer themes, performance pass, on-device QA
