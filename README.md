# Lantern Maze

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/error0702/best-maze-game-20261212-1200/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/error0702/best-maze-game-20261212-1200/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

Pip the firefly carries the last lantern into the dark. Guide Pip through a procedurally
generated maze, gather every ember, then slip out through the glowing exit gate — while
drifting wisps prowl the corridors and one touch costs a lantern.

## How to play

- **Move:** arrow keys or WASD, step by step — or **click any corridor** and Pip walks
  there along the shortest open route.
- **Goal:** collect all the embers on the level. The exit gate opens only then; reach it
  to clear the level.
- **Hazards:** wisps drift the corridors. Touching one costs a life and sends Pip back to
  the start. You have 3 lives.
- **The map fills as you go:** the minimap (and Pip's lantern light) only shows cells you
  have explored. The exit appears on the map once you have seen it.
- **Levels:** each level is a bigger maze (11×11, 15×15, 19×19, 21×21, 23×23) with more
  embers and more, faster wisps. Clear all five to win — then keep going endless.
- **Keys:** `P` / `Esc` pause, `M` mute, `R` restart from the win screen, `Space` confirm.
- **Scored:** the run is timed and counted (timer, moves, score). A wrong turn costs time;
  beating a level's par time pays a bonus. Best score and fastest clear are kept in
  localStorage.

## How to run locally

No build step, no dependencies, no network: the game is plain static files under `game/`.

```sh
# any static server works, for example:
python3 -m http.server 8080 --directory game
# then open http://localhost:8080
```

`?seed=N` fixes the maze layout; `?shot=start|play|end&seed=N` stages a screenshot scene.

## Structure

- `game/src/config.js` — tuning numbers, palette, level sizes
- `game/src/random.js` — seeded RNG (mulberry32)
- `game/src/maze.js` — maze generation (recursive backtracker) and BFS
- `game/src/world.js` — state: movement, embers, wisps, exit, levels, timer, explored map
- `game/src/render.js` — canvas drawing: maze, lantern light, minimap, HUD, screens
- `game/src/input.js` — keyboard + click-to-walk
- `game/src/sound.js` — WebAudio beeps and chimes, synthesized, no audio files
- `game/src/shots.js` — `?shot=` scenes, staged by a BFS autopilot playing the real rules
- `game/src/main.js` — boot, fixed-step loop, screens, best score

Original game, art, sounds and names — no libraries, no copied assets.
