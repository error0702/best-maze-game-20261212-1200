// Lantern Maze — screenshot staging (?shot=start|play|end&seed=N).
// A BFS autopilot plays the real rules: it walks Pip along shortest open
// routes to the embers, collecting them for real, and steps around wisps.
// When the staged scene is fully rendered the game sets
// window.__shotReady = true so a screenshot can be taken.

import { createWorld, movePlayer, updateWorld, embersLeft, pathTo, wispAt, hitPlayer } from './world.js';
import { findPath, isOpen } from './maze.js';

// One autopilot step: walk toward the nearest remaining ember, or toward
// the exit once every ember is taken. Cautious mode plays it safe: if the
// next cell holds a wisp, wait a beat or two for it to drift on; if it
// does not (a wisp cornered in a pocket cannot leave while Pip waits at
// its mouth), walk right back to the start corner and hold there a while
// — far from the pocket, so the wisp has room and time to wander out —
// then come back and try again. Bold mode ignores wisps entirely.
export function autopilotStep(world, cautious) {
  if (world.status !== 'playing') return false;
  // Hold: stand still for a few beats after a detour, so a wisp has time
  // to wander out of the corridor before Pip comes back.
  if (world._hold > 0) {
    world._hold--;
    updateWorld(world, 400);
    return true;
  }
  // Detour: walk back to the start corner, giving a cornered wisp the
  // whole maze to wander off into.
  if (world._detour) {
    const path = pathTo(world, world._detour.x, world._detour.y);
    if (path.length === 0) {
      world._detour = null;
      world._hold = 5;
      updateWorld(world, 120);
      return true;
    }
    const next = path[0];
    if (wispAt(world, next.x, next.y)) {
      updateWorld(world, 400);
      return true;
    }
    movePlayer(world, next.x - world.player.x, next.y - world.player.y);
    updateWorld(world, 120);
    return true;
  }
  let target = null;
  if (embersLeft(world) > 0) {
    let best = null;
    let bestLen = Infinity;
    for (const e of world.embers) {
      if (e.taken) continue;
      const p = pathTo(world, e.x, e.y);
      if (p.length > 0 && p.length < bestLen) {
        bestLen = p.length;
        best = p;
      }
    }
    target = best;
  } else {
    target = findPath(world.grid, world.player.x, world.player.y, world.exit.x, world.exit.y);
  }
  if (!target || target.length === 0) return false;
  const next = target[0];
  if (cautious && wispAt(world, next.x, next.y)) {
    const cell = world.player.x + ',' + world.player.y;
    if (world._waitCell !== cell) {
      world._waitCell = cell;
      world._waitStreak = 0;
    }
    world._waitStreak = (world._waitStreak || 0) + 1;
    if (world._waitStreak > 8) {
      // A passing wisp drifts on within a beat or two; only a wisp that
      // is still here after a long wait is cornered — then detour.
      world._waitStreak = 0;
      world._detour = { x: 1, y: 1 };
      updateWorld(world, 120);
      return true;
    }
    updateWorld(world, 400);
    return true;
  }
  world._waitStreak = 0;
  const moved = movePlayer(world, next.x - world.player.x, next.y - world.player.y);
  updateWorld(world, 120);
  return moved;
}

// Play the autopilot for up to maxSteps steps. Returns the world.
function runAutopilot(world, maxSteps, cautious) {
  for (let i = 0; i < maxSteps; i++) {
    if (world.status !== 'playing') break;
    if (!autopilotStep(world, cautious)) break;
  }
  return world;
}

// Stage a scene. Returns { world, screen } for the shell to render.
// - start: the title screen over a fresh level 1.
// - play: mid-game, some embers collected, Pip partway to the next one.
// - end: the game-over screen after three real wisp hits.
export function stageShot(shot, seed) {
  let world = createWorld(0, seed);
  if (shot === 'start') {
    return { world, screen: 'title' };
  }
  if (shot === 'play') {
    // Collect all but one ember, then walk a few steps toward the last.
    const total = world.embers.length;
    let guard = 0;
    while (embersLeft(world) > 1 && guard < 4000) {
      guard++;
      if (!autopilotStep(world, true)) break;
    }
    let extra = 0;
    while (extra < 6 && world.status === 'playing' && embersLeft(world) > 0) {
      extra++;
      autopilotStep(world, true);
    }
    return { world, screen: 'playing' };
  }
  if (shot === 'end') {
    // Bold play: ignore wisps until the hits come. If a level gets cleared
    // along the way, keep going on the next one with lives carried over.
    // If the maze is kind and no hit lands in the step budget, force the
    // remaining hits through the real collision handler so the screen is
    // genuine.
    let guard = 0;
    while (world.status !== 'game-over' && guard < 20000) {
      guard++;
      if (world.status === 'level-clear' || world.status === 'win') {
        const lives = world.lives;
        const score = world.score;
        const moves = world.moves;
        world = createWorld(world.levelIndex + 1, seed);
        world.lives = lives;
        world.score = score;
        world.moves = moves;
        continue;
      }
      if (!autopilotStep(world, false)) {
        // Stuck somewhere bold: restart the level and try again.
        const lives = world.lives;
        const score = world.score;
        const fresh = createWorld(world.levelIndex, seed + guard);
        fresh.lives = lives;
        fresh.score = score;
        world = fresh;
      }
    }
    let force = 0;
    while (world.status === 'playing' && force < 3) {
      force++;
      const w = world.wisps[0];
      if (w) {
        w.x = world.player.x;
        w.y = world.player.y;
      }
      world.invulnerableMs = 0;
      hitPlayer(world);
    }
    return { world, screen: world.status === 'game-over' ? 'game-over' : 'playing' };
  }
  return { world, screen: 'title' };
}

// Parse ?shot= and ?seed= from the page URL. Returns null when absent.
export function parseShotParams(search) {
  const params = new URLSearchParams(search || '');
  const shot = params.get('shot');
  if (!shot) return null;
  const seed = parseInt(params.get('seed') || '1', 10);
  return { shot, seed: Number.isFinite(seed) ? seed : 1 };
}
