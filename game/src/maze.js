// Lantern Maze — maze generation (recursive backtracker) and BFS.
// Grids are arrays of rows: 1 = wall, 0 = open floor. Sizes are odd.
// Cells live on odd coordinates; even coordinates are walls between them.

import { shuffle } from './random.js';

export const WALL = 1;
export const FLOOR = 0;

const DIRS = [
  { x: 0, y: -2 },
  { x: 2, y: 0 },
  { x: 0, y: 2 },
  { x: -2, y: 0 },
];

// Recursive-backtracker carve starting at (1, 1). Every floor cell is
// reachable from every other floor cell by construction.
export function generateMaze(size, rng) {
  const grid = [];
  for (let y = 0; y < size; y++) {
    grid.push(new Array(size).fill(WALL));
  }
  const stack = [{ x: 1, y: 1 }];
  grid[1][1] = FLOOR;
  while (stack.length > 0) {
    const cur = stack[stack.length - 1];
    const options = [];
    for (const d of shuffle(rng, DIRS.slice())) {
      const nx = cur.x + d.x;
      const ny = cur.y + d.y;
      if (nx > 0 && nx < size - 1 && ny > 0 && ny < size - 1 && grid[ny][nx] === WALL) {
        options.push({ x: nx, y: ny, wx: cur.x + d.x / 2, wy: cur.y + d.y / 2 });
      }
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const next = options[0];
    grid[next.wy][next.wx] = FLOOR;
    grid[next.y][next.x] = FLOOR;
    stack.push({ x: next.x, y: next.y });
  }
  return grid;
}

export function inBounds(grid, x, y) {
  return y >= 0 && y < grid.length && x >= 0 && x < grid[0].length;
}

export function isOpen(grid, x, y) {
  return inBounds(grid, x, y) && grid[y][x] === FLOOR;
}

// Breadth-first distances from (sx, sy) over open cells.
// Returns a 2D array of distances (-1 = unreachable / wall).
export function bfsDistances(grid, sx, sy) {
  const h = grid.length;
  const w = grid[0].length;
  const dist = [];
  for (let y = 0; y < h; y++) dist.push(new Array(w).fill(-1));
  if (!isOpen(grid, sx, sy)) return dist;
  const queue = [{ x: sx, y: sy }];
  dist[sy][sx] = 0;
  let head = 0;
  while (head < queue.length) {
    const c = queue[head++];
    const d = dist[c.y][c.x];
    for (const step of [
      { x: 0, y: -1 },
      { x: 1, y: 0 },
      { x: 0, y: 1 },
      { x: -1, y: 0 },
    ]) {
      const nx = c.x + step.x;
      const ny = c.y + step.y;
      if (isOpen(grid, nx, ny) && dist[ny][nx] === -1) {
        dist[ny][nx] = d + 1;
        queue.push({ x: nx, y: ny });
      }
    }
  }
  return dist;
}

// Shortest open route from (sx, sy) to (tx, ty) as a list of cells,
// not including the start cell. Empty array when unreachable.
export function findPath(grid, sx, sy, tx, ty) {
  if (!isOpen(grid, tx, ty)) return [];
  const h = grid.length;
  const w = grid[0].length;
  const prev = [];
  for (let y = 0; y < h; y++) prev.push(new Array(w).fill(null));
  const queue = [{ x: sx, y: sy }];
  prev[sy][sx] = { x: sx, y: sy };
  let head = 0;
  let found = false;
  while (head < queue.length) {
    const c = queue[head++];
    if (c.x === tx && c.y === ty) {
      found = true;
      break;
    }
    for (const step of [
      { x: 0, y: -1 },
      { x: 1, y: 0 },
      { x: 0, y: 1 },
      { x: -1, y: 0 },
    ]) {
      const nx = c.x + step.x;
      const ny = c.y + step.y;
      if (isOpen(grid, nx, ny) && prev[ny][nx] === null) {
        prev[ny][nx] = c;
        queue.push({ x: nx, y: ny });
      }
    }
  }
  if (!found) return [];
  const path = [];
  let cur = { x: tx, y: ty };
  while (!(cur.x === sx && cur.y === sy)) {
    path.push(cur);
    cur = prev[cur.y][cur.x];
  }
  path.reverse();
  return path;
}

// The open cell farthest (by BFS) from (sx, sy). Used for the exit gate.
export function farthestCell(grid, sx, sy) {
  const dist = bfsDistances(grid, sx, sy);
  let best = { x: sx, y: sy };
  let bestD = -1;
  for (let y = 0; y < grid.length; y++) {
    for (let x = 0; x < grid[0].length; x++) {
      if (dist[y][x] > bestD) {
        bestD = dist[y][x];
        best = { x, y };
      }
    }
  }
  return best;
}

// The farthest open cell with at least two open neighbours — i.e. not a
// dead end. The exit gate goes here, mid-corridor, so a wisp can never
// sit in the only cell that leads out with Pip on one side and the gate
// on the other and no way past it in a 1-wide passage.
export function farthestJunction(grid, sx, sy) {
  const dist = bfsDistances(grid, sx, sy);
  let best = null;
  let bestD = -1;
  for (let y = 0; y < grid.length; y++) {
    for (let x = 0; x < grid[0].length; x++) {
      if (dist[y][x] < 0) continue;
      let neighbours = 0;
      for (const d of [
        { x: 0, y: -1 },
        { x: 1, y: 0 },
        { x: 0, y: 1 },
        { x: -1, y: 0 },
      ]) {
        if (isOpen(grid, x + d.x, y + d.y)) neighbours++;
      }
      if (neighbours < 2) continue;
      if (dist[y][x] > bestD) {
        bestD = dist[y][x];
        best = { x, y };
      }
    }
  }
  return best || farthestCell(grid, sx, sy);
}

// Serialize a grid to one string (for byte-identical checks).
export function serializeGrid(grid) {
  return grid.map((row) => row.join('')).join('\n');
}
