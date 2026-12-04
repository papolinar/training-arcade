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
- [x] 2a. Manual check on iPad with Apple Pencil (2026-11-30: all looks good), committed + pushed (9bb9bc2)
- [x] 3. Rhythm (moved ahead of Math, 2026-11-30, `npm run check` green): audio scheduler, calibration, feedback strip. Requirements REQ-36..51 in PLAN.md
  - [x] Plan + open questions approved
  - [x] Core: audio output gain, calibration store, `action` setting type, clock seam
  - [x] `src/games/rhythm/`: content, timing (match/score/rush-drag), scheduler, round UI, calibration, strip
  - [x] Unit tests (`rhythm.test.js`) + WebKit e2e (`rhythm.spec.js`), `npm run check` green
- [x] 3a. Manual check on iPad over the local network (2026-11-30): note heads moved onto their beats with red tap lines, visuals follow heard time, 4-beat count-in added to calibration; committed + pushed
  - [ ] Airplane-mode check on the installed app (needs the HTTPS deploy)
- [x] 8a. Blocks and Platformer themes (moved ahead of Math, 2026-11-30). REQ-52..62 in PLAN.md
  - [x] Plan + open questions approved
  - [x] Core: frame tokens out of app.css, theme sound packs, theme-aware stickers
  - [x] `themes/blocks.js` (generated textures, pixel font) and `themes/platformer.js` (sky, hills, blocks, chiptune, S sparkle)
  - [x] Unit + WebKit e2e tests, screenshots per theme, `npm run check` green
  - [x] Reviewed and approved (2026-11-30); committed + pushed
- [x] 4. Math (2026-12-03). REQ-65..81 in PLAN.md
  - [x] Plan + open questions approved (2026-12-03)
  - [x] `src/games/math/`: problem generation (pure), tries + scoring (pure), pad, pictures, hints, timer, round UI
  - [x] Unit tests (`math.test.js`) + WebKit e2e (`math.spec.js`) at iPad and iPhone, all three themes
  - [x] `npm run check` green; summary + iPad checklist for the user
  - [x] Manual check on iPad (2026-12-03); committed
- [ ] 5. Typing (on-screen keyboard component)
- [ ] 6. Spelling (DrawSurface, speech, parent review)
- [ ] 7. Coloring (DrawSurface, brush, habit metrics)
- [ ] 8. Performance pass, on-device QA (themes done in 8a)
