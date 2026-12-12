# 🏮 Lantern Maze

[![best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/error0702/best-maze-game-20261212-1200/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/error0702/best-maze-game-20261212-1200/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

Pip the firefly carries the last lantern into the dark. Guide Pip through procedurally generated mazes, gather every ember, then slip out through the glowing exit gate. Drifting wisps prowl the corridors — one touch costs a life.

## How to play

- **Move:** Arrow keys or WASD, step by step. Or click any corridor and Pip walks there along the shortest open route.
- **Goal:** Collect ALL embers on the level. The exit gate opens only then — reach it to clear the level.
- **Hazards:** Wisps drift the corridors. Touching one costs a life and sends Pip back to the start. You have 3 lives.
- **Fog of war:** The minimap and Pip's lantern light only show cells already explored. The exit appears on the map once seen.
- **Levels:** 5 levels, each a bigger maze — 11×11, 15×15, 19×19, 21×21, 23×23 — with more embers and more, faster wisps. Clear all five to win, then endless mode continues.
- **Keys:** P / Esc pause, M mute, R restart from the win screen, Space confirm.
- **Scoring:** Timed and counted — timer, moves and score are tracked. Beating a level's par time pays a bonus. Best score and fastest clear are kept in localStorage.

## Screens

Title, pause, level-clear, game-over, win, and endless — with a HUD showing time, moves, level, embers x/y, lives and score, plus a minimap that fills in as you explore.

## Tech

Plain static files, no build step, no dependencies. Seeded RNG (mulberry32) — `?seed=N` fixes the maze layout. Mazes are generated with a recursive backtracker. Audio is WebAudio synthesized beeps and chimes only — no audio files, no libraries, no network requests, no binary assets in `game/`.

Screenshot staging: `?shot=start|play|end&seed=N` stages a scene, and the game sets `window.__shotReady = true` when the staged scene is fully rendered. Staging is done by a BFS autopilot that plays the real rules.

## Run it

Open `game/index.html` in a browser, or serve the folder:

```sh
python3 -m http.server --directory game 8000
```

The entrypoint for the bounty harness is `main.ts` — it copies `game/` + `screenshots/` into `$MAKEFUN_OUTPUT_DIR` and writes a `dossier.json` describing the screenshots.
