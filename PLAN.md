# Training Arcade — Plan

Source of truth: the implementation spec (SPEC), kept locally and out of git because it has personal details. This file holds the current step, its requirements, and decisions. Status: **step 2 (Writing) done and checked on iPad with Pencil (2026-11-30). Step 3 (Rhythm, moved ahead of Math) done and checked on iPad (2026-11-30); airplane-mode check pending on the deployed app. Step 8 themes (Blocks, Platformer), moved ahead of Math: done and approved (2026-11-30). Step 4 Math done and checked on iPad (2026-12-03). Step 7 Coloring is current (moved ahead of Typing and Spelling); requirements approved 2026-12-03, built, checked on iPad (2026-12-03), committed. Typing and Spelling come next.**

## Step 1 goal

A working shell with one stub Demo game that proves the module contract end to end: home → game home → round → results card → next round → World done → New World. Installable, offline, built to `dist/` by one script.

## Step 1 requirements

| ID | Requirement | Test |
| --- | --- | --- |
| REQ-01 | `rankOf(score)` uses only `RANKS` in `core/ranks.js` (S≥95, A≥85, B≥75, C≥65, D) | unit |
| REQ-02 | `registerGame(def)` checks the contract (id, title, settings, newWorld, mount, unmount); `listGames()` keeps order; module code runs only when the game opens | unit |
| REQ-03 | Store: every key prefixed `arc_`, reads/writes in try/catch, in-memory fallback when storage throws, `arc_schema` version with a migration hook | unit |
| REQ-04 | Setting resolves per-game → global → game default; "Use all-games setting" clears the override | unit |
| REQ-05 | Changing a content setting (length, level) mid-World doesn't change the World; sheet shows "applies to your next world" | unit + e2e |
| REQ-06 | Seeded RNG: same seed → same sequence; World rounds are identical after reload | unit |
| REQ-07 | World = `{seed, createdAt, rounds, best, detail, cfgSnapshot}`; saved after every round and on `visibilitychange`; best keeps the max; World score = mean of best over played rounds | unit |
| REQ-08 | New World asks "Start a new world? Your scores here will reset."; long-press skips the question; resets only that game | unit + e2e |
| REQ-09 | Results card (core, same for every game): rank sticker with pop, message, "Score N out of 100", one feedback line, Again + Next | e2e |
| REQ-10 | Home: one card per game with World rank, progress bar, "N of M done"; World done → "All done! You got A rank" and New World becomes the main button | e2e |
| REQ-11 | Settings sheet from the gear: home shows All games; inside a game, tabs This game / All games. Theme, Session length, Sound (on/off, volume), Fingers can draw, Name, Backup | e2e |
| REQ-12 | Backup: export settings + Worlds as a JSON file; import validates and restores | unit + e2e |
| REQ-13 | Notebook theme: all colours/fonts are CSS custom properties from `themes/notebook.js`; games and core UI read tokens only | lint-style test (no hex colours outside `themes/`) |
| REQ-14 | Build writes `dist/index.html` (JS, CSS, fonts inlined), `sw.js`, `manifest.webmanifest`, icons 180/512. No external URLs in `dist/` | build test |
| REQ-15 | SW: cache-first for app files, cache name includes build hash, deletes old caches on activate, "Update ready, tap to reload" toast, never reloads by itself | e2e |
| REQ-16 | `dist/index.html` opened from `file://` runs without the SW | e2e |
| REQ-17 | Playwright WebKit at iPad (820×1180, both orientations) and iPhone (390×844): offline boot, play a Demo round, reload mid-World resumes, New World resets only Demo | e2e |
| REQ-18 | `dist/` total < 600 KB; home interactive < 1.5 s on the local test run | build + e2e |
| REQ-19 | Tap targets ≥ 44 px (main ones 56–72); no zoom, selection or callouts; `prefers-reduced-motion` respected | e2e |
| REQ-20 | `core/audio.js`: one AudioContext, unlocked on first tap; tap / correct / rank sfx from oscillators; obeys Sound setting | unit (gain logic) |

## Files for step 1

```
package.json            devDeps only: esbuild, vitest, @playwright/test, @fontsource/andika, @fontsource/fredoka
build.mjs               esbuild bundle → inline into dist/index.html; hash; write sw.js + manifest; copy icons
scripts/serve.mjs       tiny static server for e2e (no deps)
scripts/icons.mjs       renders src/assets/icon.svg → PNG 180/512 once via Playwright (PNGs committed)
src/index.html          shell markup, <style> base
src/main.js             registerGame lines + boot
src/core/               app.js registry.js ranks.js store.js settings.js world.js rng.js themes.js audio.js sw-client.js
src/core/ui/            sticker.js result-card.js progress.js toast.js button.js sheet.js confirm.js
src/themes/notebook.js
src/games/demo/         index.js content.js
src/assets/fonts/       Andika 400/700, Fredoka (Latin subset woff2) + OFL.txt
test/unit/*.test.js     Vitest
test/e2e/*.spec.js      Playwright WebKit
.github/workflows/pages.yml   uploads committed dist/ to Pages (no build in CI)
```

## Decisions (approved 2026-11-30)

- **Lazy games in one file:** esbuild without code splitting keeps `import()` modules in the same bundle but defers running them until first open. So: one cached HTML, lazy init. Games register with `registerGame(() => import('./games/x/index.js'), meta)`; the home card needs only `meta` (id, title, icon).
- **Ranks:** drop the spec's per-game `ranks` override (conflicts with "thresholds only in ranks.js"). If a game ever needs its own table, it goes in `ranks.js` keyed by game id.
- **Contract additions:** `newWorld(cfg, rng, memory)`; `ctx.memory.get/set` (game-scoped data that outlives Worlds, key `arc_mem_<id>`: Spelling weak words, Rhythm calibration lives in `arc_calib`); `finish(score, detail)` stores `detail` per round in the World (Rhythm trend, Writing categories). Rounds may carry a `group` field for category scores.
- **Round order:** rounds play in order; Skip leaves a round open and it comes back after the others (as Trace Time does). World rank shows once any round is played (mean of played rounds).
- **Fonts:** Andika for reading/tracing text, Fredoka for headings and buttons. Taken from the `@fontsource` npm packages at dev time (OFL), Latin subset, inlined as base64.
- **Notebook look:** paper background, blue rules, red margin line, gold star stickers. The current Trace Time frame (grass/dirt/stone, pixel font) becomes reference for the Blocks theme in step 8, with generic names only.
- **Demo game:** hidden unless the URL has `?demo`. Each round shows a target to tap plus test buttons (score 100 / 80 / 50 / 0) so e2e tests can drive every rank.
- **Repo:** `git init` + `ai-init-repo` (per global rules) before the first file. Pages via Actions workflow because Pages can't serve `/dist` from a branch.

## Open questions (all defaults approved 2026-11-30)

Contradictions (decision in brackets):

1. Per-game `ranks` override in SPEC vs "thresholds only in ranks.js". [Drop the override.]
2. GitHub Pages serves only `/` or `/docs` from a branch, not `/dist`. [Actions workflow uploads committed `dist/`; free on a public repo.]
3. "Notebook = Trace Time look", but Trace Time's frame is blocky (grass/dirt, pixel font, ore badges); only the sheet is paper. [Notebook = all-paper look; blocky look moves to Blocks.]
4. Storage key: `world.<gameId>` (Worlds section) vs `arc_world_<gameId>` (Storage keys). [`arc_world_<gameId>`.]
5. "Each module loads lazily" vs "everything inlined in one index.html". [Lazy init inside one bundle, as above.]

Gaps:

6. `newWorld(cfg, rng)` can't see past data, but Spelling must re-weight weak words and Rhythm shows a trend. [Add `memory` + per-round `detail`, as above.]
7. Is Name a content setting? Trace Time rebuilt the name items at once; SPEC says content changes wait for New World. [Name updates Writing's name items immediately, scores for them reset.]
8. Settings uses a native text field for Name (grown-up only). The "never focus a native input" rule applies to the Typing game. [Yes, Typing only.]
9. Writing's "Show me" stroke-order demo and its setting aren't in SPEC's keep-list. [Keep both in step 2.]
10. App icon: none supplied. [I draw an original SVG and render the 180/512 PNGs once with Playwright.]
11. Audio isn't in the step-1 list, but the results card needs sounds and Sound is a step-1 setting. [Minimal `audio.js` in step 1.]
12. Writing "Long = all" is 82 items, well past ~10 min. [Keep as SPEC says.]
13. Defaults: Sound on at 70 %, Fingers can draw on (as Trace Time). [As stated.]

Dev-time downloads (npm, one time): esbuild, vitest, @playwright/test + WebKit, @fontsource/andika, @fontsource/fredoka. Nothing is fetched at runtime.

## Step 1 notes

- In-app title is "Training Arcade", or "<Name>'s Training Arcade" once Name is set. The child's name is not in the code, because the repo is public.
- Skip lives in the core round bar for every game. Writing (step 2) should use it rather than add its own.
- Round results card is core (`core/ui/result-card.js`); a game's `finish(score, { feedback })` supplies the one feedback line.
- Export uses the iOS share sheet when available, else a file download.
- Commands: `npm test` (unit + build checks), `npm run test:e2e` (build + WebKit), `npm run check` (all), `npm run dev` (build + serve on :5173).

## Step 2 goal

Writing game, ported from Trace Time (public repo papolinar/papolinar-trace-time, MIT, same owner). Drawing input and raster scoring move to `src/core/draw/` so Spelling (step 5) and Coloring (step 6) reuse them.

## Step 2 requirements

| ID | Requirement | Test |
| --- | --- | --- |
| REQ-21 | `newWorld` builds rounds category by category (capitals, lowercase, numbers, punctuation, my name, silly sentences), items picked with the seeded RNG; every round has `group` = category id | unit |
| REQ-22 | Round counts: Quick 16 (4/4/3/2/1/2), Standard 31 (8/8/5/4/2/4), Long = all 82 (26/26/10/11/3/6); same seed → same World | unit |
| REQ-23 | Letter and number items are "A  A  A"; punctuation items carry the "Find the …" hint; sentences come from Trace Time's bank | unit |
| REQ-24 | Name rounds store no text; they trace the current global Name. Changing Name clears the scores of name rounds only | unit + e2e |
| REQ-25 | `core/draw` DrawSurface: pointer capture, coalesced points, Undo, Clear, `hasInk`; Pencil-first palm rejection: once a pen is seen, touches are ignored; a touch stroke started just before the pen lands is dropped; "Fingers can draw" off → touches ignored | unit (input rules) + e2e |
| REQ-26 | `core/draw` raster scoring: coverage = traced letter pixels ÷ letter pixels (ink widened by tolerance); precision = ink inside the widened letter ÷ all ink; score = round(100 × min(1, cov/0.95)^1.2 × min(1, prec/0.93)) | unit (pure mask functions, no canvas) |
| REQ-27 | Scoring runs at 0.35 scale; tolerance = font size × Picky (Easy .17 / Normal .12 / Hard .08); Picky changes scoring only, applies at once (not a content setting) | unit |
| REQ-28 | After Done: orange overlay = missed letter, red = ink outside; Done with no ink shows "Trace the gray letters first!" and does not score | e2e |
| REQ-29 | Results via core card and shared ranks only (no Trace Time thresholds); feedback line names the weaker side (e.g. "Trace all of each letter" / "Stay inside the letters") | unit + e2e |
| REQ-30 | "Show me" stroke-order demo for single letters/numbers (Trace Time `strokes.js`), auto-plays when setting "Show me first" is on (default on); button hidden for items without strokes | e2e |
| REQ-31 | Sheet colours (paper, rules, guide fill/dash, ink, demo, missed, outside) come from theme tokens; no hex outside `themes/` | lint-style test (existing) |
| REQ-32 | Rotation/resize re-lays out the sheet (ink clears, as in Trace Time); Skip is the core button; World resumes after reload | e2e |
| REQ-33 | Writing home card shows per-category scores (via `groupScores`) | e2e |
| REQ-34 | Playwright WebKit, iPad portrait/landscape + iPhone: trace one item with synthetic pen strokes, Done, see the results card with a rank | e2e |
| REQ-35 | `build.mjs` no longer writes `.nojekyll`; build test updated | build test |

## Step 2 files

```
src/core/draw/surface.js     DrawSurface: layered canvases, DPR sizing, pointer capture, coalesced points, undo/clear, lock
src/core/draw/pen-rules.js   Pencil-first palm rejection (pure)
src/core/draw/raster.js      compareMasks + coverageScore (pure), rasterize / paintOverlay / strokePath (canvas)
src/games/writing/index.js   module contract, round UI (Show me, Undo, Clear, Done)
src/games/writing/content.js categories, items per length, tolerances, score goals, punctuation, sentences
src/games/writing/rounds.js  World building, trace text, feedback line, home-card summary (pure)
src/games/writing/sheet.js   ruled-sheet layout, guide drawing, letter masks
src/games/writing/strokes.js stroke-order data (copied from Trace Time)
src/games/writing/demo.js    "Show me" animation
src/games/writing/icon.js    pencil icon (home card + module)
test/unit/draw.test.js, test/unit/writing.test.js, test/e2e/writing.spec.js
```

## Step 2 decisions (approved 2026-11-30)

- **No Name set:** name rounds stay in the World and say "Ask a grown-up to add your name in Settings"; he can Skip them.
- **Live rounds (core):** instead of a game hook, a round spec may carry `live: '<settingKey>'`. `worlds.record` stores the setting's value in `world.live[i]`; `worlds.load` clears the score of any live round whose setting has changed since. Works on the home card without loading the game. `createWorlds(store, { settingValue })` gets values from settings.
- **Picky and Show me first** are Writing-only settings, not content settings: they apply at once.
- **Rotation** re-lays out the sheet and clears the ink (as Trace Time).
- **Sheet colours:** new required theme tokens `--rule-top --rule-mid --guide-fill --guide-dash --demo --demo-halo --demo-dot --demo-edge`; canvases read tokens through `readTokens()` in `core/themes.js`. Scoring masks draw in plain black (alpha only).
- **Palm rejection** state lives for the app session (once the Pencil is seen, fingers stay off), as in Trace Time.
- **Icons:** undo, clear, check added to `core/ui/icons.js`.

## Step 2 notes

- Playwright's WebKit reports glyph ink bounds as the full advance width, so in test screenshots the "Show me" strokes sit left of the letter. Trace Time used the same maths and lined up in real Safari; check this on the iPad.
- Tests: 25 unit tests (`draw.test.js`, `writing.test.js`), 9 e2e tests × 3 viewports (`writing.spec.js`). `npm run check` passes. `dist/` 195 KB.

## Step 3 goal

Rhythm game: listen to a 4/4 pattern (ta, ti-ti, shh, ta-a), then tap it back on one big pad. Score by timing; tell him whether he rushes or drags. All sound synthesized on the shared AudioContext.

## Step 3 requirements (approved 2026-11-30)

| ID | Requirement | Test |
| --- | --- | --- |
| REQ-36 | `content.js` has hand-written patterns per level: L1 ta+shh (all 15 one-bar patterns that have a note), L2 adds ti-ti (30), L3 adds ta-a (all 28 possible), L4 two bars mixing all (30). Every bar adds up to 4 beats | unit |
| REQ-37 | `newWorld` picks Quick 6 / Standard 10 / Long 16 patterns with the seeded RNG, no repeat until the level's list is used up; same seed → same World | unit |
| REQ-38 | Pattern → onsets in beats (ta 1 onset, ti-ti 2, shh 0, ta-a 1 held 2 beats); onsets → seconds from tempo | unit |
| REQ-39 | Round timeline: count-in bar (accent on 1), Listen bar(s) on woodblock, count-in bar, Your-turn bar(s); quiet metronome throughout; events go out through a look-ahead scheduler on `ctx.audio.context` | unit (scheduler window) |
| REQ-40 | Tap input: pointerdown on the pad, or any hardware key (no key repeat); time = event `timeStamp` mapped onto the AudioContext clock, minus the calibrated latency | unit (mapping) + e2e |
| REQ-41 | Matching: each tap pairs with at most one onset, closest pairs first; a pair counts only inside the OK window; unpaired onsets are Miss, unpaired taps are extra | unit |
| REQ-42 | Windows Perfect ≤ 40 / Good ≤ 80 / OK ≤ 130 ms; Picky Easy ×1.3, Hard ×0.75 | unit |
| REQ-43 | Score = round(100 × mean credit (1 / 0.8 / 0.5 / 0)) − 5 per extra tap, clamped 0–100; returned through `ctx.finish(score, detail)`; no rank logic in the game | unit |
| REQ-44 | Rushing/dragging: mean signed offset of paired taps > 25 ms and ≥ 60 % of them on the same side → "You're rushing: about N ms early. Wait for the beat!" / "You're dragging: about N ms late. Get ready sooner!", N rounded to 10 ms; else "Right on the beat!" | unit |
| REQ-45 | Screen: four beat cells per bar; every note head sits on its onset with a red tap line that lights when the note is due; a playhead sweeping on the heard audio time (output latency removed); phase label (Listen / Get ready / Your turn!) | unit (heard time) + e2e |
| REQ-46 | After the round, a feedback strip shows target onsets and taps on one line (Perfect/Good/OK/Miss/extra colours from theme tokens) above the results card | e2e |
| REQ-47 | Calibration "Tap along to 8 clicks" after a 4-beat count-in (1 2 3 4 shown and heard, as in the lessons): median offset of matched taps, needs ≥ 5 taps, clamped ±250 ms; stored in `arc_calib` per device type (ipad / iphone / other) through the core store; runs before the first round when this device has no value, and from Settings | unit + e2e |
| REQ-48 | Game home shows the trend from per-round `detail` (`summarize(world)`), e.g. "Timing so far: 2 early, 5 on the beat, 1 late" | unit |
| REQ-49 | Settings: Level 1–4 (content, default 1), Tempo 50–120 BPM (default 72, applies at once), Picky Easy/Normal/Hard (default Normal) | unit |
| REQ-50 | Rhythm sounds obey Sound and Volume; unmount stops every scheduled sound and timer | unit + e2e |
| REQ-51 | Playwright WebKit, iPad portrait/landscape + iPhone: play one round with a controlled clock, see the strip and the results card; calibration flow; reload mid-World resumes | e2e |

## Step 3 core changes (done)

- `core/audio.js`: expose the master gain (`audio.output`) so game sounds follow Sound/Volume.
- `core/calibration.js`: `arc_calib` = `{ ipad: ms, iphone: ms, other: ms }`, given to games as `ctx.calibration`.
- Settings sheet: new `action` setting type (a button) so Rhythm can offer "Calibrate taps".
- Test seam: the game reads time through a small clock object; e2e sets `window.__arcTestClock` before boot.

## Step 3 decisions (approved 2026-11-30)

- Level 1 uses all 15 ta/shh patterns (Long = 16 rounds repeats one). Level 3 has all 28 possible ta-a bars.
- Picky Easy / Normal / Hard (×1.3 / ×1 / ×0.75) added as a Rhythm setting.
- Calibration: one value per device type (ipad / iphone / other) for screen and keys alike. First open runs it before the round; "Skip" stores 0 so it doesn't ask again (redo from Settings → Tap timing → Calibrate).
- Trend on the game home counts early / on the beat / late rounds from each round's best-score `detail`.
- Tempo and Picky apply at once; Level waits for New World.
- Rhythm sets `navigator.audioSession.type = 'playback'` (Safari 17+) so the iPad silent switch doesn't mute the game. This pauses other audio apps while Rhythm is open.

## Step 3 files

```
src/core/calibration.js        arc_calib per device type
src/games/rhythm/index.js      module contract, round flow, Settings calibration sheet
src/games/rhythm/content.js    patterns per level, windows, credits, tempo, calibration constants
src/games/rhythm/pattern.js    parse patterns, onsets, World rounds (pure)
src/games/rhythm/timing.js     matching, grades, score, rushing/dragging, calibration median, trend (pure)
src/games/rhythm/timeline.js   round timeline + look-ahead scheduler (pure)
src/games/rhythm/clock.js      audio clock, event timeStamp → audio time
src/games/rhythm/sounds.js     synthesized click / count-in / woodblock
src/games/rhythm/notation.js   beat boxes, note icons, playheads
src/games/rhythm/strip.js      after-round feedback strip
src/games/rhythm/calibrate.js  "Tap along to 8 clicks"
src/games/rhythm/input.js      pad pointerdown + hardware keys
test/unit/rhythm.test.js, test/e2e/rhythm.spec.js
```

## Step 3 notes

- Tests: 29 unit tests (`rhythm.test.js`), 7 e2e tests × 3 viewports (`rhythm.spec.js`) with a controlled clock. `npm run check` passes (90 unit, 93 e2e). `dist/` 218 KB.
- iPad review 1 (2026-11-30): visuals felt early. Two causes: notes were centred in their beat box while the beat starts at the box's left edge, and the playhead ran on scheduling time, ahead of the speaker by the output latency. Fixed: heads sit on their onsets with red tap lines; visuals use `clock.heardNow()`.
- Not tested automatically: real audio timing, the `getOutputTimestamp` mapping on a real iPad, and how the taps feel. Check on the device.

## Step 8 goal (themes only; moved ahead of Math, 2026-11-30)

Two more themes, Blocks and Platformer, selectable in Settings (global, overridable per game) and switching live, even mid-round. Original art only, "inspired by" blocky-voxel and 8-bit-platformer styles: no names, characters, sprites, logos, fonts or sounds from any game or brand, anywhere (code, comments, assets, theme names, commits). The performance pass and on-device QA of step 8 come later.

## Step 8 requirements (approved 2026-11-30)

| ID | Requirement | Test |
| --- | --- | --- |
| REQ-52 | `themes/blocks.js` and `themes/platformer.js` define every required token; Theme options list Notebook, Blocks, Platformer; unknown id falls back to Notebook | unit |
| REQ-53 | Practice areas look the same in every theme: Writing sheet tokens (`--paper`, `--rule*`, `--guide-*`, `--demo*`) and the Rhythm lane colours match Notebook; text pairs (`--ink`/`--surface`, `--ink`/`--paper`, `--ink-soft`/`--surface`) ≥ 4.5:1, button labels on faces ≥ 3:1 | unit (contrast maths) |
| REQ-54 | The frame comes from theme tokens, not from `app.css`: page background, card surface, button edge and corner shape. Notebook looks as before | unit + e2e |
| REQ-55 | Blocks textures (grass, dirt, stone) are generated SVG from a seeded pixel grid in `themes/`: deterministic, colours from the theme's palette only, no files, no network | unit |
| REQ-56 | Blocks: square corners, chunky borders with a stepped pixel edge on buttons, pixel-style (stepped) rank stickers, bundled pixel display font (SIL OFL, Latin subset, notice in `assets/fonts/OFL.txt`); reading text stays Andika | unit + build test |
| REQ-57 | Platformer: sky gradient, rounded hills, a brick row and star-blocks of our own design (generated SVG), round coin-style stickers; rank S gets a twinkling sparkle (still under `prefers-reduced-motion`) | e2e |
| REQ-58 | Theme sound packs: a theme may replace sound effects; Platformer uses square-wave chiptune notes from oscillators (own note sequences); missing effects fall back to the defaults; Sound and Volume still apply | unit |
| REQ-59 | Sticker shape follows the theme, including stickers already on screen when the theme changes | e2e |
| REQ-60 | Theme setting: global default Notebook, per-game override, "Use all-games setting" clears it; switching applies at once (screens under the open sheet restyle, stickers included) and the World carries on | unit + e2e |
| REQ-61 | Playwright WebKit, iPad portrait/landscape + iPhone: each theme applies on home, game home, a Writing round, a Rhythm round and the results card; key text stays readable (computed contrast); screenshots saved | e2e |
| REQ-62 | `dist/` < 600 KB including the new font; no external URLs; colours only in `themes/` (existing source-rule test) | build test |

## Step 8 decisions (approved 2026-11-30)

- Blocks headings and buttons use the pixel font "Jersey 10" (`@fontsource/jersey-10`, OFL, Latin subset, `size-adjust: 125%`); reading text stays Andika. Platformer keeps Fredoka.
- Platformer blocks carry a star, not a question mark. Blocks keeps the default sounds; only Platformer has its own pack.
- New required tokens: `--frame-bg` (the whole page background as layered CSS), `--btn-bevel`, `--soft` (shadow blur factor; 0 = hard pixel shadows), `--radius-pill`, `--radius-small`, `--radius-knob`, `--sticker-tilt`, `--sparkle`, `--sparkle-display`.
- Practice-area tokens (`PRACTICE_TOKENS` in `core/themes.js`) are copied from Notebook into every theme, so tracing looks and scores the same.
- Theme art is generated SVG in `src/themes/` (`svg-art.js` helpers): Blocks from seeded 16×16 pixel grids, Platformer from hand-written vector shapes. No image files.
- Sticker shapes live in each theme (`sticker.face`, `sticker.ring`); `applyTheme` writes them into one shared hidden `<svg>` and stickers draw them with `<use>`, so a theme switch reshapes stickers already on screen.
- Sound packs: `theme.sounds` replaces effects by name (`notesFor`); notes may carry a 5th field, the peak level (square waves at 0.16–0.22).
- `font-synthesis: none` on body: fonts ship only in the weights used, so no fake bold.

## Step 8 files

```
src/themes/blocks.js          tokens, seeded grass/dirt/stone/cloud grids, stepped sticker
src/themes/platformer.js      tokens, sky/hills/bricks/star-block SVG, coin sticker, chiptune pack
src/themes/svg-art.js         svgUrl, pixelGridSvg, weightedPick, pickTokens
src/assets/fonts/jersey-10-latin-400-normal.woff2  (+ notice in OFL.txt)
src/core/themes.js            new tokens, PRACTICE_TOKENS, sticker defs, contrast()
src/core/audio.js             notesFor, setPack, per-note level
src/core/ui/sticker.js        <use> shapes, S sparkles
src/styles/app.css            frame from --frame-bg, radii/shadows/bevel from tokens, Jersey 10 @font-face
test/unit/themes.test.js, test/e2e/themes.spec.js
```

## Step 8 notes

- Tests: 14 unit tests (`themes.test.js`) + 1 build test, 11 e2e tests × 3 viewports (`themes.spec.js`, computed-contrast checks and screenshots in `test-results/theme-shots/`). `npm run check` passes (107 unit, 126 e2e). `dist/` 247 KB.
- Rounds have no Settings button, so a theme can't be changed in the middle of a round from the UI. The switch is live everywhere Settings opens (home, game home, under the open sheet). Decided 2026-11-30: no gear in the round bar; themes change from home or the game home.
- Not tested automatically: how the chiptune sounds and the pixel font look on the real iPad.
- Seen in screenshots, not changed (all themes): on iPhone the "Again" label on the results card touches its button edge.

## Small changes (standing session)

| ID | Requirement | Test |
| --- | --- | --- |
| REQ-63 | Rhythm strip: an extra tap is an X (not a dot) in its own `--extra` colour (a practice token, same in every theme), unlike every grade, tap dot and accent in Notebook, Blocks and Platformer; the legend matches. "Good" uses its own `--grade-good` practice token (Notebook blue), so all five legend colours differ in every theme | unit + e2e |
| REQ-64 | Platformer: the floating brick and star blocks are DOM decoration behind every screen (`pointer-events: none`). A tap on bare background over a block bumps it (bump sound); every 8–12 block taps (about 1 in 10, counted across blocks) a star coin of our own design rises, sparkles and fades (coin chime). Taps on controls, cards and rounds never reach the blocks; nothing is prevented. Sound setting and `prefers-reduced-motion` (no movement) apply; other themes have no blocks | unit + e2e |
| REQ-101 | Overscroll easter eggs: each theme has a scene above and below the stage (the screens and frame). They are real page content: the page rests on the stage, dragging past its top or bottom reveals a scene, and letting go springs back (stage taller than the screen scrolls freely inside); rounds hide them. Notebook: doodle patterns and a Cool S above, a "Do your best!" sticky note with a smiley and kids' crayon drawings below. Blocks: a pixel bird flapping past clouds above, cave pockets with five kinds of rare gem blocks below. Platformer: a kid in a propeller cap fishing from a cloud above, two pipes leading to a big spinning "50" star coin below. Scenes take no taps, use only theme-file colours and our own art, and stop animating under reduced motion | unit + e2e |

- Themes may carry `decor(layer, { play })` → unmount; `core/app.js` mounts it in one `.theme-decor` layer when the theme changes.
- e2e for REQ-64 uses an 844 px tall iPhone viewport (installed app); in Safari's 664 px tab the block row sits behind the Rhythm card.
- Overscroll scenes (`core/ui/overscroll.js`): first try put them outside the page; the iPad's bounce paints only the background colour there, so they never showed (seen on device 2026-12-03). Now `#stage` wraps `#app` and carries the frame and Platformer blocks; scenes sit before and after it in the page flow, and a scroll/touch-end watcher springs the page back to the stage.

## Step 4 goal (Math, after themes)

Math game, BC Grade 2: one round is a set of 5 problems answered on a big on-screen number pad. Level 1–4 sets the number ranges; operation toggles add × and ÷, always shown with a picture. Hints (ten-frame, base-ten blocks) are free. Scored per set by tries.

## Step 4 requirements (approved 2026-12-03)

| ID | Requirement | Test |
| --- | --- | --- |
| REQ-65 | Settings: Level 1–4 (content, default 2); toggles Add, Subtract, Multiply, Divide (content, default Add + Subtract on; all off → Add only); Beat the clock (default off, applies at once) | unit |
| REQ-66 | `newWorld` builds Quick 3 / Standard 5 / Long 8 sets of 5 problems from the seeded RNG; each problem stores op, numbers, answer, form and picture layout; same seed → same World, so a resumed World is identical | unit |
| REQ-67 | + and − ranges. L1: facts to 10. L2: facts to 20; in each set ⌈2/5 × its ± problems⌉ bridge 10 (8 + 5, 13 − 5). L3: 2-digit ± 1-digit and 2-digit ± tens, results ≤ 100, no regrouping. L4: 2-digit ± 2-digit, results ≤ 100, with regrouping | unit |
| REQ-68 | L4 missing-number: in each set ⌈2/5 × its ± problems⌉ are `a + ? = c`, `? + b = c` or `c − ? = b`, with totals 11–20 | unit |
| REQ-69 | × as equal groups or an array: L1 2–3 groups of 1–5; L2–4 2–5 groups of 1–5. ÷ as sharing onto plates, no remainders, at least 1 each: L1 total ≤ 10 between 2; L2–3 total ≤ 20 between 2–5; L4 total ≤ 25 between 2–5 | unit |
| REQ-70 | No negative numbers anywhere; no problem repeats within a World. If an operation's pool is smaller than the World needs (e.g. only × at L1, Long), it repeats only after the pool is used up | unit |
| REQ-71 | Each set spreads its 5 problems across the enabled operations as evenly as possible, in shuffled order | unit |
| REQ-72 | × and ÷ always show their picture (dots in groups or an array; cookies and plates) next to the number sentence; inline SVG, colours from theme tokens | unit (layout) + e2e |
| REQ-73 | Number pad 0–9, ⌫, ✓ (keys ≥ 64 px on iPad, ≥ 56 on iPhone); the game never focuses a native input; up to 3 digits; ✓ does nothing when empty; hardware 0–9, Backspace, Enter work, key repeat ignored | e2e |
| REQ-74 | Tries: right → check mark, sound, next problem after a short pause. First wrong → "Try again", entry clears. Second wrong → the answer shows with its picture and a Next button | unit (try state) + e2e |
| REQ-75 | Hint button: ten-frame(s) when all numbers ≤ 20, base-ten blocks when larger; for × skip-count labels on the groups, for ÷ the cookies dealt onto the plates. Hints never change the score | unit + e2e |
| REQ-76 | Score per set: first try 1, second try 0.5, else 0; score = round(100 × sum / 5) via `ctx.finish(score, { feedback, detail })`; feedback e.g. "4 right first try, 1 on the second try"; no rank logic in the game | unit |
| REQ-77 | Beat the clock on: a countdown bar per problem (20 s at L1–2, 30 s at L3–4, paused while the answer is shown); running out counts as a wrong try. Off: no timer on screen | unit + e2e |
| REQ-78 | Game home shows `summarize(world)`, e.g. "Right first try: 18 of 25" | unit |
| REQ-79 | Looks right in Notebook, Blocks, Platformer: tokens only (existing source-rule test), pad and sentence text pass the contrast check | e2e |
| REQ-80 | Playwright WebKit, iPad portrait/landscape + iPhone: one set via the pad (right, wrong then right, wrong twice → answer shown), hint opens, results card; hardware keys; reload mid-World shows the same problems | e2e |
| REQ-81 | Unmount clears timers and key listeners | e2e |

## Step 4 decisions (open questions, defaults approved 2026-12-03)

1. Zero: allowed as an operand? [No zero operands; 0 allowed as an answer, e.g. 7 − 7.]
2. L4 missing-number size: the spec's example is a fact to 20 (8 + ? = 15). [Missing-number problems use facts to 20, not 2-digit regrouping.]
3. Beat the clock rules aren't in the spec. [Per-problem bar as REQ-77; a time-out is a wrong try.]
4. × at L4 "up to 5 × 5" equals L2's "2–5 groups of 1–5". [Same range; only ÷ grows to 25.]
5. ÷ picture shows the answer only after sharing. [Cookies in a pile + empty plates; Hint or the reveal deals them out.]
6. Small pools (only × at L1 has 10 facts, Long needs 40). [Repeat after the pool is used up, REQ-70.]

## Step 4 files

```
src/games/math/index.js      module contract, settings, set flow (tries, hint, reveal, timer)
src/games/math/content.js    sets per length, level tables for × and ÷, timer seconds, credits
src/games/math/problems.js   pools per level, no-repeat dealer, set slots, World rounds (pure)
src/games/math/scoring.js    tries, set score, feedback line, home summary (pure)
src/games/math/countdown.js  pausable Beat-the-clock countdown (pure)
src/games/math/pictures.js   groups, arrays, plates, ten-frames, base-ten blocks as SVG strings
src/games/math/pad.js        number pad + hardware keys
src/games/math/icon.js, style.css
src/core/ui/icons.js         + backspace, hint
test/unit/math.test.js, test/e2e/math.spec.js (contrast helpers moved to test/e2e/helpers.js)
```

## Step 4 notes

- Tests: 22 unit tests (`math.test.js`), 10 e2e tests × 3 viewports (`math.spec.js`), screenshots per theme in `test-results/math-shots/`. `npm run check` passes (134 unit, 177 e2e). `dist/` 270 KB.
- Hint button says just "Hint" (the kind is in `data-kind`); longer labels wrapped on iPhone.
- Dots, blocks and cookies use practice tokens (`--grade-good` blue, `--miss` orange), so the two colours stay apart in every theme (Platformer's red accent was too close to orange).
- Short portrait screens (≤ 760 px tall, iPhone in a Safari tab): 56 px keys, Hint moves next to the progress dots, the "Problem N of 5" text hides (the dots show it).
- A correct answer moves on after 0.9 s; a shown answer waits for Next (or Enter).
- `decor.spec.js` REQ-64 (coin within 12 taps) failed once on iPhone under full parallel load and passed on rerun; looks timing-related, not Math.
- Not tested automatically: how the pad feels on the iPad, the Beat-the-clock pace, and whether the pictures are clear at a glance.

## Step 7 goal (Coloring, moved ahead of Typing and Spelling, 2026-12-03)

Coloring game: one round is one original line-art picture coloured with a grainy pencil brush from a 12-colour tray. Scored on coverage and staying inside, plus three colouring habits (edge first, same-direction strokes, no gaps) coached live and after the round. Reuses `core/draw`.

## Step 7 requirements (approved 2026-12-03, eraser added)

| ID | Requirement | Test |
| --- | --- | --- |
| REQ-82 | Settings: Level 1–3 (content, default 1); Picky Easy / Normal / Hard (default Normal, applies at once, scoring only) | unit |
| REQ-83 | `newWorld` picks Quick 2 / Standard 3 / Long 5 pictures for the level with the seeded RNG, no repeats in a World; same seed → same World | unit |
| REQ-84 | Pictures are original SVG paths in `content.js` on a square 1000-unit page. Each level has at least 5 pictures: L1 one big region, thick outline; L2 2–3 regions; L3 4–6 smaller regions, thin outline. Regions are listed in paint order; a region's area is its path minus the regions painted after it | unit (region counts, line widths, every region has area) |
| REQ-85 | Each region shows a small suggested-colour dot; the tray has 12 crayon colours (content, in `content.js`; build test allow list updated); the chosen colour never changes the score | unit + e2e |
| REQ-86 | DrawSurface extensions, Writing unchanged: per-stroke style captured at stroke start, pointer pressure stored per point, optional custom stroke painter, layers above the ink (no pointer events), optional "keep strokes on resize" that scales them with a square page | unit + existing Writing e2e |
| REQ-87 | Pencil brush: paper-grain texture fixed to the page, Pencil pressure sets opacity (fingers and mouse use a fixed middle opacity), strokes layer and darken where they overlap; ink is not clipped, the outline is drawn above the ink so it stays crisp | e2e (pixels: grain varies, pressure changes alpha) |
| REQ-88 | Undo removes the last stroke; no fill bucket, no Clear. Done with no ink shows "Colour the picture first!" and does not score | e2e |
| REQ-89 | Coverage = solid ink pixels inside the regions' visible area (outline excluded) ÷ that area; precision = ink inside the regions + outline + Picky band ÷ all ink. Grain and pressure don't affect scoring. Raster at 0.35 scale | unit (pure masks) |
| REQ-90 | Base = 100 × min(1, cov/0.95)^1.2 × min(1, prec/0.97); final = round(0.85 × base + 5 × habits passed) | unit |
| REQ-91 | Habit "edge first": in a region, the first strokes (first 25 % of its ink length, at least 1 stroke) keep ≥ 70 % of their points within 6 px inside the border; passes when most coloured regions pass | unit |
| REQ-92 | Habit "same direction": stroke segment angles (axial, length-weighted) have low spread and few reversals (back-and-forth) per 100 px of ink; scribbling fails with "Try slow strokes going the same way" | unit |
| REQ-93 | Habit "no gaps": white holes inside a region larger than 1 % of its area (ignoring a thin strip along the border) are found and ringed on the overlay; passes when there are none | unit |
| REQ-94 | After Done: Writing's orange (missed) / red (outside) overlay plus gap rings; results via `ctx.finish(score, { feedback, detail })`; feedback names the weakest part (coverage, staying inside, or a habit tip); no rank logic in the game | unit + e2e |
| REQ-95 | Live coaching while colouring, at most once per picture per habit: scribbling well past the limit → "Try slow strokes going the same way"; a region started in the middle → "Try tracing the edge first". Small bubble, hides by itself | unit (triggers) + e2e |
| REQ-96 | Layout: square page as large as fits; tray beside the page in landscape, below in portrait/iPhone; swatches ≥ 44 px (56 on iPad), selected one marked; rotation keeps the colouring (strokes scale) | e2e |
| REQ-97 | Page stays white with dark outlines in Notebook, Blocks, Platformer; UI colours from theme tokens only (source-rule test); outline vs page passes the contrast check | e2e |
| REQ-98 | Game home `summarize(world)`: pictures done and habits earned, e.g. "Habits: edge 2, smooth 1, no gaps 3" | unit |
| REQ-100 | Eraser: a tool in the tray next to the crayons; eraser strokes remove ink (pencil and earlier strokes) along their path, Undo removes them like any stroke; erased ink doesn't count for coverage or precision; eraser strokes are ignored by the habit checks | unit (masks) + e2e |
| REQ-99 | Playwright WebKit, iPad portrait/landscape + iPhone: colour one picture with synthetic pen strokes (pressure), Undo, Done, overlay + results card; reload mid-World shows the same picture; Next round ready in < 1 s | e2e |

## Step 7 decisions (defaults approved 2026-12-03)

1. Crossing an inner line (stem colour into the apple) isn't counted by the spec's precision (only ink outside all regions). [Follow the spec: only the outer border counts. Inner lines are coached, not scored.]
2. Picky band sizes aren't given. [Easy 12 / Normal 8 / Hard 4 units on the 1000-unit page, i.e. about 7 / 5 / 2 px on the iPad page.]
3. Pencil width isn't given. [Per level: L1 26, L2 20, L3 14 units (about 16 / 12 / 9 px on iPad). No width picker. Eraser is wider: 1.5 × the pencil.]
4. Gap fringe: an uncoloured thin strip along the whole border would count as one huge "hole". [Ignore pixels within 4 units of the border when finding gaps; the orange overlay still shows them.]
5. Habit thresholds (spread, reversals, 70 %) are guesses. [Ship them as constants in `content.js`; tune after the iPad check.]
6. 12 colours. [Red, orange, yellow, lime, green, sky, blue, purple, pink, peach, brown, grey; no black so outlines stay readable.]
7. Rotation: Writing clears ink on rotate; losing a colouring would hurt more. [Keep and scale strokes on Coloring's square page.]
8. Pictures: 5 per level, all original simple shapes (e.g. L1 apple, star, balloon, heart, fish; L2 adds parts like leaf + stem; L3 house, rocket, tree, butterfly, ...). [As listed; I draw them as simple geometric paths.]
9. Eraser (added by the maintainer). [Round tool next to Undo; cuts ink along its path, 1.5 × the pencil width; erased ink doesn't score; eraser strokes don't count for habits.]
10. Pictures are polygons (curves sampled by `shapes.js`), not SVG path strings, so Node tests can check regions with point-in-polygon. `toSvgPath` exports them.
11. "Edge first" window: a region's first strokes up to 80 % of its border length (not a share of all ink, which overshoots on big regions). Near = within half the pencil + 9 units of the border (the stroke edge within about 6 px).
12. A line hidden under a later region is not drawn (the water line doesn't show through the hull); masks use the same visible lines.

## Step 7 files

```
src/core/draw/surface.js      + per-stroke style/type, pressure per point, `paint` painter, `layersAbove`, `resizeStrokes: 'scale'`, `onStrokeEnd`, `strokeRecords`
src/core/ui/icons.js          + eraser
src/games/coloring/index.js   module contract, settings, round UI (page, tray, eraser, Undo, Done, live tip)
src/games/coloring/content.js pictures (15, 5 per level), 12 crayons, widths, Picky bands, habit and tip constants
src/games/coloring/shapes.js  polygons, smooth curves, star, heart, labelAt (pure)
src/games/coloring/habits.js  label grid + distance, edge first, same direction, gaps, live coach (pure)
src/games/coloring/scoring.js World rounds, base/final score, feedback, summary (pure)
src/games/coloring/brush.js   grain dab brush with pressure, eraser
src/games/coloring/page.js    paper, dots, outlines, scoring masks, label grid, gap rings
src/games/coloring/icon.js, style.css
test/unit/coloring.test.js, test/e2e/coloring.spec.js; build.test.js allow-lists coloring/content.js for crayon hex colours
```

## Step 7 notes

- Tests: 20 unit tests (`coloring.test.js`), 10 e2e tests × 3 viewports (`coloring.spec.js`), screenshots per theme in `test-results/coloring-shots/`. `npm run check` passes (154 unit, 207 e2e). `dist/` 292 KB.
- iPhone: the round frame leaves about 304 px, so the tray is 6 × 2 at 44 px and the eraser sits with Undo and Done.
- With four games, the iPhone home cards cover the Platformer block row; `decor.spec.js` now taps a block on the Rhythm game home when the home screen has none.
- `coloring.spec.js` REQ-95 (live tip) failed once on iPhone during a slow full run and passed on 4 reruns; cause unknown.
- Not tested automatically: Pencil pressure range and grain feel, palm rejection while colouring, whether the habit thresholds feel fair.
