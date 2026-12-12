// Lantern Maze — world state: movement, embers, wisps, exit, levels, timer.
// Pure logic: no DOM, no canvas, no Audio. Safe to load in Node for
// headless simulation. The browser shell (main.js) drives it on a timer.

import { levelSpec, PLAYER, SCORING } from './config.js';
import { mulberry32, randInt, shuffle } from './random.js';
import { generateMaze, isOpen, bfsDistances, findPath, farthestJunction, FLOOR } from './maze.js';

export const START = { x: 1, y: 1 };

function key(x, y) {
  return x + ',' + y;
}

// Build one level. seed fixes the maze; levelIndex picks the spec.
export function createWorld(levelIndex, seed) {
  const spec = levelSpec(levelIndex);
  const rng = mulberry32(seed + levelIndex * 7919);
  const grid = generateMaze(spec.size, rng);
  const dist = bfsDistances(grid, START.x, START.y);

  // Exit: the farthest junction from the start (never a dead end — see
  // farthestJunction: a gate at the end of a 1-wide pocket can be blocked
  // by a single wisp with no way past it).
  const exit = farthestJunction(grid, START.x, START.y);

  // Embers: open cells a good walk from the start, spread apart.
  const candidates = [];
  for (let y = 1; y < spec.size - 1; y++) {
    for (let x = 1; x < spec.size - 1; x++) {
      if (grid[y][x] !== FLOOR) continue;
      if (dist[y][x] < 6) continue;
      if (x === exit.x && y === exit.y) continue;
      candidates.push({ x, y, d: dist[y][x] });
    }
  }
  shuffle(rng, candidates);
  const embers = [];
  for (const c of candidates) {
    if (embers.length >= spec.embers) break;
    let tooClose = false;
    for (const e of embers) {
      if (Math.abs(e.x - c.x) + Math.abs(e.y - c.y) < 3) {
        tooClose = true;
        break;
      }
    }
    if (!tooClose) embers.push({ x: c.x, y: c.y, taken: false });
  }
  // Fallback: if the spread rule starved us, take whatever is left.
  for (const c of candidates) {
    if (embers.length >= spec.embers) break;
    if (!embers.some((e) => e.x === c.x && e.y === c.y)) {
      embers.push({ x: c.x, y: c.y, taken: false });
    }
  }

  // Wisps: open cells well away from the start, not on embers or the exit,
  // not in a dead end (a wisp that starts in a pocket camps the way), and
  // not in the exit's approach (within 3 steps of the gate — a wisp there
  // would block the only way out).
  const exitDist = bfsDistances(grid, exit.x, exit.y);
  const wispSpots = [];
  for (let y = 1; y < spec.size - 1; y++) {
    for (let x = 1; x < spec.size - 1; x++) {
      if (grid[y][x] !== FLOOR) continue;
      if (dist[y][x] < 6) continue;
      if (x === exit.x && y === exit.y) continue;
      if (exitDist[y][x] <= 3) continue;
      if (embers.some((e) => e.x === x && e.y === y)) continue;
      let exits = 0;
      for (const d of [
        { x: 0, y: -1 },
        { x: 1, y: 0 },
        { x: 0, y: 1 },
        { x: -1, y: 0 },
      ]) {
        if (grid[y + d.y] && grid[y + d.y][x + d.x] === FLOOR) exits++;
      }
      if (exits < 2) continue;
      wispSpots.push({ x, y });
    }
  }
  shuffle(rng, wispSpots);
  const wisps = [];
  for (let i = 0; i < spec.wisps && i < wispSpots.length; i++) {
    wisps.push({
      x: wispSpots[i].x,
      y: wispSpots[i].y,
      px: wispSpots[i].x,
      py: wispSpots[i].y,
      ms: spec.wispMs,
      timer: randInt(rng, 0, spec.wispMs),
      dir: { x: 0, y: 0 },
    });
  }

  const world = {
    levelIndex,
    level: levelIndex + 1,
    endless: levelIndex >= 5,
    seed,
    spec,
    grid,
    size: spec.size,
    exitDist,
    player: { x: START.x, y: START.y },
    embers,
    exit: { x: exit.x, y: exit.y },
    wisps,
    lives: PLAYER.lives,
    moves: 0,
    timeMs: 0,
    score: 0,
    status: 'playing', // playing | level-clear | game-over | win
    explored: new Set(),
    invulnerableMs: 0,
    events: [], // one-frame event notes for sound/render: 'ember' | 'hit' | 'clear' | 'open'
  };
  revealAround(world);
  return world;
}

// Mark cells within lantern light as explored (fog of war).
export function revealAround(world) {
  const r = PLAYER.lanternRadius;
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      if (Math.abs(dx) + Math.abs(dy) > r) continue;
      const x = world.player.x + dx;
      const y = world.player.y + dy;
      if (x >= 0 && y >= 0 && x < world.size && y < world.size) {
        world.explored.add(key(x, y));
      }
    }
  }
}

export function embersLeft(world) {
  let n = 0;
  for (const e of world.embers) if (!e.taken) n++;
  return n;
}

export function exitOpen(world) {
  return embersLeft(world) === 0;
}

export function wispAt(world, x, y) {
  return world.wisps.some((w) => w.x === x && w.y === y);
}

// Advance timers by dt milliseconds. Moves wisps, ticks the clock,
// and clears the brief post-hit invulnerability.
export function updateWorld(world, dt) {
  if (world.status !== 'playing') return;
  world.timeMs += dt;
  if (world.invulnerableMs > 0) world.invulnerableMs -= dt;
  for (const w of world.wisps) {
    w.timer -= dt;
    if (w.timer > 0) continue;
    // Jitter the interval (±20%) so a wisp's steps never phase-lock with
    // Pip's wait-and-retreat rhythm at a chokepoint.
    w.timer += w.ms * (0.8 + Math.random() * 0.4);
    stepWisp(world, w);
    if (world.status !== 'playing') return;
  }
}

// One wisp step: drift to a random open neighbour, avoiding an immediate
// about-face when another way exists. Two cells are sacred ground and a
// wisp never steps onto them: Pip's cell (a drifting wisp that could
// blunder onto a standing player would make every corridor a coin flip —
// the hazard is Pip walking into a wisp) and the exit gate itself.
// Wisps prefer open corridors over dead ends, so they rarely settle in a
// pocket. A wisp with nowhere else to go holds its ground until Pip
// steps back and frees the way out.
function stepWisp(world, w) {
  const dirs = [
    { x: 0, y: -1 },
    { x: 1, y: 0 },
    { x: 0, y: 1 },
    { x: -1, y: 0 },
  ];
  const options = [];
  for (const d of dirs) {
    const nx = w.x + d.x;
    const ny = w.y + d.y;
    if (!isOpen(world.grid, nx, ny)) continue;
    if (nx === world.player.x && ny === world.player.y) continue;
    if (nx === world.exit.x && ny === world.exit.y) continue;
    options.push(d);
  }
  // Avoid an immediate about-face when another way exists: the wisp
  // patrols in long straight runs instead of bouncing back and forth in
  // one corridor, so it covers the maze and clears out of Pip's way.
  if (options.length > 1) {
    const forward = options.filter((d) => !(d.x === -w.dir.x && d.y === -w.dir.y));
    if (forward.length > 0) {
      options.length = 0;
      options.push(...forward);
    }
  }
  if (options.length === 0) {
    // Cornered with nowhere to go (Pip at the only way out, the gate on
    // the other side): slip across the gate itself to escape. The gate is
    // a junction, so the wisp steps straight out the other side next
    // move — it never camps there. Without this, a wisp caught between
    // Pip and the gate in a 1-wide pocket could never leave, and Pip
    // could never get past it.
    if (
      isOpen(world.grid, world.exit.x, world.exit.y) &&
      Math.abs(world.exit.x - w.x) + Math.abs(world.exit.y - w.y) === 1
    ) {
      const d = { x: world.exit.x - w.x, y: world.exit.y - w.y };
      w.px = w.x;
      w.py = w.y;
      w.x += d.x;
      w.y += d.y;
      w.dir = d;
    }
    return;
  }
  // Prefer steps that are not dead ends.
  const open = options.filter((d) => {
    const nx = w.x + d.x;
    const ny = w.y + d.y;
    let exits = 0;
    for (const e of dirs) {
      if (isOpen(world.grid, nx + e.x, ny + e.y)) exits++;
    }
    return exits > 1;
  });
  const pool = open.length > 0 ? open : options;
  const d = pool[Math.floor(Math.random() * pool.length)];
  w.px = w.x;
  w.py = w.y;
  w.x += d.x;
  w.y += d.y;
  w.dir = d;
}

// Try to step Pip by (dx, dy). Returns true when Pip actually moved.
// Handles ember pickup, the exit gate, and walking into a wisp.
export function movePlayer(world, dx, dy) {
  if (world.status !== 'playing') return false;
  const nx = world.player.x + dx;
  const ny = world.player.y + dy;
  if (!isOpen(world.grid, nx, ny)) return false;
  world.player.x = nx;
  world.player.y = ny;
  world.moves += 1;
  revealAround(world);

  for (const e of world.embers) {
    if (!e.taken && e.x === nx && e.y === ny) {
      e.taken = true;
      world.score += SCORING.ember;
      world.events.push('ember');
      if (exitOpen(world)) world.events.push('open');
    }
  }

  if (nx === world.exit.x && ny === world.exit.y) {
    if (exitOpen(world)) {
      clearLevel(world);
      return true;
    }
    world.events.push('locked');
  }

  if (wispAt(world, nx, ny)) {
    hitPlayer(world);
  }
  return true;
}

// Losing a life: back to the start, brief invulnerability. At zero lives
// the run is over.
export function hitPlayer(world) {
  if (world.status !== 'playing') return;
  if (world.invulnerableMs > 0) return;
  world.lives -= 1;
  world.events.push('hit');
  world.player.x = START.x;
  world.player.y = START.y;
  world.invulnerableMs = 1200;
  revealAround(world);
  if (world.lives <= 0) {
    world.status = 'game-over';
  }
}

function clearLevel(world) {
  const timeSec = world.timeMs / 1000;
  const parBonus = Math.max(0, Math.round((world.spec.par - timeSec) * SCORING.parBonusPerSecond));
  world.score += SCORING.levelClear + parBonus;
  world.status = world.levelIndex >= 4 && !world.endless ? 'win' : 'level-clear';
  world.events.push('clear');
  world.lastClear = { timeSec, parBonus };
}

// Shortest route for click-to-walk, from Pip to (tx, ty).
export function pathTo(world, tx, ty) {
  return findPath(world.grid, world.player.x, world.player.y, tx, ty);
}

// Drain the one-frame event notes (sound/render consume them).
export function drainEvents(world) {
  const out = world.events;
  world.events = [];
  return out;
}
