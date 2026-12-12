// The game's rules and state, with no drawing and no browser in it: Pip the firefly, the maze,
// the embers, the exit gate, the drifting wisps, levels, the timer, moves, lives and score, and
// the fog-of-war map of explored cells. step() advances one fixed step and returns what happened
// as bit flags, so the caller can react without the world knowing about screens or sound.
// Nothing here allocates after createWorld returns, and nothing here touches window or document,
// so Node can import this file and play a whole level headlessly.

import { LEVEL_SIZES, FINAL_LEVEL, LIVES, MAZE_AREA, PLAYER, SCORE, embersForLevel, wispsForLevel, wispSpeedForLevel } from './config.js';
import { createRandom, randomInt } from './random.js';
import { bfsDistances, bfsPath, cellIndex, generateMaze, inBounds, isOpen, openNeighbours } from './maze.js';

export const EVENT_EMBER = 1;
export const EVENT_HIT = 2;
export const EVENT_EXIT_OPEN = 4;
export const EVENT_LEVEL = 8;
export const EVENT_OVER = 16;
export const EVENT_WIN = 32;

export const STATUS_PLAYING = 'playing';
export const STATUS_LEVEL = 'level';
export const STATUS_OVER = 'over';
export const STATUS_WIN = 'win';

/** Where Pip starts every level: the maze's top-left corner. */
const START = { x: 0, y: 0 };

export function createWorld(seed) {
  let random = createRandom(seed);
  const state = {
    seed,
    status: STATUS_PLAYING,
    level: 1,
    endless: false,
    maze: null,
    origin: { x: 0, y: 0, cell: 32 },
    player: { cx: 0, cy: 0, fromX: 0, fromY: 0, toX: 0, toY: 0, progress: 1, moving: false, invulnerable: 0 },
    embers: [],
    embersTotal: 0,
    embersGot: 0,
    exit: { x: 0, y: 0, open: false },
    wisps: [],
    explored: new Uint8Array(0),
    lives: LIVES,
    timer: 0,
    levelTime: 0,
    moves: 0,
    score: 0,
    levelBonus: 0,
  };
  // The click-to-walk route, as cells still to step into; empty when walking by keys.
  let path = [];

  function layoutMaze() {
    const maze = state.maze;
    const cell = Math.max(10, Math.floor(Math.min(MAZE_AREA.width / maze.cols, MAZE_AREA.height / maze.rows)));
    state.origin = {
      x: MAZE_AREA.x + (MAZE_AREA.width - cell * maze.cols) / 2,
      y: MAZE_AREA.y + (MAZE_AREA.height - cell * maze.rows) / 2,
      cell,
    };
  }

  /** Mark a cell and its neighbours explored: Pip's lantern light spills one cell around. */
  function markExplored(x, y) {
    const maze = state.maze;
    const mark = (mx, my) => {
      if (inBounds(maze, mx, my)) state.explored[cellIndex(maze, mx, my)] = 1;
    };
    mark(x, y);
    mark(x + 1, y);
    mark(x - 1, y);
    mark(x, y + 1);
    mark(x, y - 1);
  }

  function placeEmbers(dist) {
    const maze = state.maze;
    const count = embersForLevel(state.level);
    const candidates = [];
    for (let y = 0; y < maze.rows; y += 1) {
      for (let x = 0; x < maze.cols; x += 1) {
        const d = dist[cellIndex(maze, x, y)];
        if (d >= 5 && !(x === state.exit.x && y === state.exit.y) && !(x === START.x && y === START.y)) {
          candidates.push({ x, y, d });
        }
      }
    }
    // Spread the embers out: shuffle, then take the farthest-apart ones greedily.
    for (let i = candidates.length - 1; i > 0; i -= 1) {
      const j = randomInt(random, i + 1);
      [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
    }
    const picked = [];
    for (const candidate of candidates) {
      if (picked.length >= count) break;
      if (picked.every((p) => Math.abs(p.x - candidate.x) + Math.abs(p.y - candidate.y) >= 3)) picked.push(candidate);
    }
    for (const candidate of candidates) {
      if (picked.length >= count) break;
      if (!picked.includes(candidate)) picked.push(candidate);
    }
    state.embers = picked.map((p) => ({ x: p.x, y: p.y, taken: false }));
    state.embersTotal = state.embers.length;
    state.embersGot = 0;
  }

  function placeWisps(dist) {
    const maze = state.maze;
    const count = wispsForLevel(state.level);
    const speed = wispSpeedForLevel(state.level);
    const candidates = [];
    for (let y = 0; y < maze.rows; y += 1) {
      for (let x = 0; x < maze.cols; x += 1) {
        const d = dist[cellIndex(maze, x, y)];
        if (d >= 8 && !(x === state.exit.x && y === state.exit.y) && !(x === START.x && y === START.y)) {
          candidates.push({ x, y });
        }
      }
    }
    for (let i = candidates.length - 1; i > 0; i -= 1) {
      const j = randomInt(random, i + 1);
      [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
    }
    state.wisps = candidates.slice(0, count).map((c) => {
      const options = openNeighbours(maze, c.x, c.y);
      const first = options.length > 0 ? options[0] : null;
      return {
        cx: c.x, cy: c.y,
        fromX: c.x, fromY: c.y,
        toX: first ? first.x : c.x, toY: first ? first.y : c.y,
        progress: 0, moving: first !== null, speed,
      };
    });
  }

  function generateLevel(level) {
    const size = LEVEL_SIZES[Math.min(level - 1, LEVEL_SIZES.length - 1)];
    const maze = generateMaze(size, size, random);
    state.maze = maze;
    state.explored = new Uint8Array(size * size);
    const { dist, farthest } = bfsDistances(maze, START.x, START.y);
    state.exit = { x: farthest.x, y: farthest.y, open: false };
    placeEmbers(dist);
    placeWisps(dist);
    layoutMaze();
    const player = state.player;
    player.cx = START.x;
    player.cy = START.y;
    player.fromX = START.x;
    player.fromY = START.y;
    player.toX = START.x;
    player.toY = START.y;
    player.progress = 1;
    player.moving = false;
    player.invulnerable = 0;
    path = [];
    state.levelTime = 0;
    markExplored(START.x, START.y);
  }

  function reset() {
    random = createRandom(seed);
    state.status = STATUS_PLAYING;
    state.level = 1;
    state.endless = false;
    state.lives = LIVES;
    state.timer = 0;
    state.moves = 0;
    state.score = 0;
    state.levelBonus = 0;
    generateLevel(1);
  }

  /** The next level after a level-complete screen: the win screen after the final level. */
  function startNextLevel() {
    if (state.level >= FINAL_LEVEL && !state.endless) {
      state.status = STATUS_WIN;
      return;
    }
    state.level += 1;
    state.status = STATUS_PLAYING;
    generateLevel(state.level);
  }

  /** From the win screen: keep going, levels past the final one, score still counting. */
  function startEndless() {
    state.endless = true;
    state.level += 1;
    state.status = STATUS_PLAYING;
    generateLevel(state.level);
  }

  /** Click-to-walk: route Pip to (x, y) along the shortest open corridor. */
  function setPathTarget(x, y) {
    if (state.status !== STATUS_PLAYING) return;
    if (!inBounds(state.maze, x, y)) return;
    const route = bfsPath(state.maze, state.player.cx, state.player.cy, x, y);
    path = route.slice(1);
  }

  function playerCellPosition() {
    const p = state.player;
    if (!p.moving) return { x: p.cx, y: p.cy };
    const t = p.progress;
    return { x: p.fromX + (p.toX - p.fromX) * t, y: p.fromY + (p.toY - p.fromY) * t };
  }

  function wispCellPosition(wisp) {
    if (!wisp.moving) return { x: wisp.cx, y: wisp.cy };
    const t = wisp.progress;
    return { x: wisp.fromX + (wisp.toX - wisp.fromX) * t, y: wisp.fromY + (wisp.toY - wisp.fromY) * t };
  }

  /** Pixel centre of a cell position (fractional while walking), in field coordinates. */
  function cellToPixel(pos) {
    const o = state.origin;
    return { x: o.x + (pos.x + 0.5) * o.cell, y: o.y + (pos.y + 0.5) * o.cell };
  }

  function playerPixel() {
    return cellToPixel(playerCellPosition());
  }

  function tryStep(dx, dy) {
    const maze = state.maze;
    const p = state.player;
    if (p.moving) return false;
    const nx = p.cx + dx;
    const ny = p.cy + dy;
    // Wall bits N/E/S/W are 1/2/4/8; the direction index matches that order.
    const direction = dy === -1 ? 0 : dx === 1 ? 1 : dy === 1 ? 2 : 3;
    if (!isOpen(maze, p.cx, p.cy, { wall: [1, 2, 4, 8][direction] }) || !inBounds(maze, nx, ny)) return false;
    p.fromX = p.cx;
    p.fromY = p.cy;
    p.toX = nx;
    p.toY = ny;
    p.progress = 0;
    p.moving = true;
    return true;
  }

  function arrivePlayer() {
    const p = state.player;
    p.cx = p.toX;
    p.cy = p.toY;
    p.moving = false;
    p.progress = 1;
    state.moves += 1;
    markExplored(p.cx, p.cy);
    let events = 0;
    for (const ember of state.embers) {
      if (!ember.taken && ember.x === p.cx && ember.y === p.cy) {
        ember.taken = true;
        state.embersGot += 1;
        state.score += SCORE.ember;
        events |= EVENT_EMBER;
        if (state.embersGot === state.embersTotal) {
          state.exit.open = true;
          events |= EVENT_EXIT_OPEN;
        }
      }
    }
    if (state.exit.open && p.cx === state.exit.x && p.cy === state.exit.y) {
      const timeBonus = Math.max(0, Math.round((SCORE.parSeconds - state.levelTime) * SCORE.timeBonusPerSecond));
      state.levelBonus = SCORE.levelBonus + timeBonus;
      state.score += state.levelBonus;
      state.status = STATUS_LEVEL;
      events |= EVENT_LEVEL;
    }
    return events;
  }

  function moveWisps(dt) {
    const maze = state.maze;
    for (const wisp of state.wisps) {
      if (!wisp.moving) {
        const options = openNeighbours(maze, wisp.cx, wisp.cy);
        if (options.length === 0) continue;
        const next = options[randomInt(random, options.length)];
        wisp.fromX = wisp.cx;
        wisp.fromY = wisp.cy;
        wisp.toX = next.x;
        wisp.toY = next.y;
        wisp.progress = 0;
        wisp.moving = true;
        continue;
      }
      wisp.progress += dt * wisp.speed;
      if (wisp.progress < 1) continue;
      wisp.cx = wisp.toX;
      wisp.cy = wisp.toY;
      wisp.progress = 0;
      // At the new cell: keep drifting, preferring not to turn straight back.
      const options = openNeighbours(maze, wisp.cx, wisp.cy);
      const forward = options.filter((o) => !(o.x === wisp.fromX && o.y === wisp.fromY));
      const choices = forward.length > 0 ? forward : options;
      if (choices.length === 0) {
        wisp.moving = false;
        continue;
      }
      const next = choices[randomInt(random, choices.length)];
      wisp.fromX = wisp.cx;
      wisp.fromY = wisp.cy;
      wisp.toX = next.x;
      wisp.toY = next.y;
      wisp.progress = 0;
      wisp.moving = true;
    }
  }

  function checkWispHit() {
    const p = state.player;
    if (p.invulnerable > 0) return 0;
    const pp = playerCellPosition();
    for (const wisp of state.wisps) {
      const wp = wispCellPosition(wisp);
      const dx = pp.x - wp.x;
      const dy = pp.y - wp.y;
      if (dx * dx + dy * dy < 0.38 * 0.38) {
        state.lives -= 1;
        p.cx = START.x;
        p.cy = START.y;
        p.fromX = START.x;
        p.fromY = START.y;
        p.toX = START.x;
        p.toY = START.y;
        p.progress = 1;
        p.moving = false;
        p.invulnerable = PLAYER.invulnerable;
        path = [];
        markExplored(START.x, START.y);
        if (state.lives <= 0) {
          state.status = STATUS_OVER;
          return EVENT_HIT | EVENT_OVER;
        }
        return EVENT_HIT;
      }
    }
    return 0;
  }

  /**
   * One fixed step. `dir` is the held keyboard direction { dx, dy } or null; a held key wins
   * over a click-to-walk route, which is dropped the moment a key steers.
   */
  function step(dt, dir) {
    if (state.status !== STATUS_PLAYING) return 0;
    let events = 0;
    state.timer += dt;
    state.levelTime += dt;
    const p = state.player;
    if (p.invulnerable > 0) p.invulnerable = Math.max(0, p.invulnerable - dt);

    if (dir && (dir.dx !== 0 || dir.dy !== 0)) {
      path = [];
      tryStep(dir.dx, dir.dy);
    } else if (!p.moving && path.length > 0) {
      const next = path[0];
      const dx = next.x - p.cx;
      const dy = next.y - p.cy;
      if (tryStep(dx, dy)) path.shift();
      else path = [];
    }

    if (p.moving) {
      p.progress += dt * PLAYER.speed;
      if (p.progress >= 1) events |= arrivePlayer();
    }

    moveWisps(dt);
    events |= checkWispHit();
    return events;
  }

  reset();
  return {
    state, reset, step, setPathTarget, startNextLevel, startEndless,
    playerPixel, playerCellPosition, wispCellPosition, cellToPixel,
  };
}
