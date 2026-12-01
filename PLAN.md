# Training Arcade — Plan

Source of truth: the implementation spec (SPEC), kept locally and out of git because it has personal details. This file holds the current step, its requirements, and decisions. Status: **step 1 done (2026-11-30), waiting for review before step 2.**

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
