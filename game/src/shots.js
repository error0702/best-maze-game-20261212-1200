// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules forward from
// a fresh world for a fixed number of steps, steered by a simple autopilot (breadth-first search
// to the nearest ember, then to the exit gate), so the frame is what a short game really looks
// like and the same seed always gives the same frame. The end scene's pilot is reckless: when a
// wisp drifts close it walks toward it, so the run ends the way a hurried player's does.
import { STEP } from './config.js';
import { EVENT_LEVEL, EVENT_OVER, STATUS_LEVEL, STATUS_OVER, STATUS_WIN } from './world.js';
import { bfsPath } from './maze.js';
import { SCREEN_LEVEL, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

const START_SECONDS = 8;
const PLAY_SECONDS = 14;
const END_LIMIT_SECONDS = 600;

/** The nearest untaken ember by corridor length, else the exit once it is open. */
function autopilotTarget(state) {
  const maze = state.maze;
  const player = state.player;
  let best = null;
  let bestLength = Infinity;
  for (const ember of state.embers) {
    if (ember.taken) continue;
    const route = bfsPath(maze, player.cx, player.cy, ember.x, ember.y);
    if (route.length > 0 && route.length < bestLength) {
      bestLength = route.length;
      best = route;
    }
  }
  if (best !== null) return best;
  if (state.exit.open) return bfsPath(maze, player.cx, player.cy, state.exit.x, state.exit.y);
  return [];
}

/** The first step of the route to the autopilot's target, as { dx, dy }. */
function autopilotStep(state) {
  const route = autopilotTarget(state);
  if (route.length < 2) return { dx: 0, dy: 0 };
  const player = state.player;
  return { dx: route[1].x - player.cx, dy: route[1].y - player.cy };
}

/** The reckless pilot: a wisp within two cells draws it in; otherwise it plays like the rest. */
function recklessStep(state) {
  const player = state.player;
  let nearest = null;
  let nearestDistance = Infinity;
  for (const wisp of state.wisps) {
    const distance = Math.abs(wisp.cx - player.cx) + Math.abs(wisp.cy - player.cy);
    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearest = wisp;
    }
  }
  if (nearest !== null && nearestDistance <= 2) {
    const dx = Math.sign(nearest.cx - player.cx);
    const dy = Math.sign(nearest.cy - player.cy);
    // Step toward the wisp on the axis with the bigger gap.
    if (Math.abs(nearest.cx - player.cx) >= Math.abs(nearest.cy - player.cy)) return { dx, dy: 0 };
    return { dx: 0, dy };
  }
  return autopilotStep(state);
}

function runFor(world, seconds, stepFn) {
  for (let index = 0; index < seconds / STEP; index += 1) {
    const events = world.step(STEP, stepFn(world.state));
    if (events & EVENT_OVER) return true;
    if (events & EVENT_LEVEL) return false;
  }
  return false;
}

/**
 * The end scene keeps playing level after level until the run ends: on each level-clear it
 * steps into the next maze, so the frame is the game over a reckless run really reaches.
 */
function runUntilOver(world, stepFn) {
  for (let index = 0; index < END_LIMIT_SECONDS / STEP; index += 1) {
    const events = world.step(STEP, stepFn(world.state));
    if (events & EVENT_OVER) return 'over';
    if (events & EVENT_LEVEL) {
      world.startNextLevel();
      if (world.state.status === STATUS_WIN) return 'win';
    }
  }
  return 'time';
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start) and return the
 * screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end') {
    runFor(world, START_SECONDS, autopilotStep);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'end') {
    const outcome = runUntilOver(world, recklessStep);
    if (outcome === 'over') return { screen: SCREEN_OVER, best: world.state.score };
    if (outcome === 'win') return { screen: SCREEN_WIN, best: world.state.score };
    return { screen: world.state.status === STATUS_LEVEL ? SCREEN_LEVEL : SCREEN_PLAY, best: world.state.score };
  }
  runFor(world, PLAY_SECONDS, autopilotStep);
  if (world.state.status === STATUS_LEVEL) return { screen: SCREEN_LEVEL, best: world.state.score };
  if (world.state.status === STATUS_OVER) return { screen: SCREEN_OVER, best: world.state.score };
  return { screen: SCREEN_PLAY, best: world.state.score };
}
