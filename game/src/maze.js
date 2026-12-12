// The maze itself: generation by recursive backtracker (iterative, seeded), and breadth-first
// search over the open corridors — the same search the click-to-walk autopilot and the level
// layout both use. No browser in here: Node can import this file and check a maze directly.

// Wall bits on a cell. A wall stands between two cells when both sides agree it is there;
// generation carves matching pairs, so checking one side is enough.
export const WALL_N = 1;
export const WALL_E = 2;
export const WALL_S = 4;
export const WALL_W = 8;

// [dx, dy, wall on this cell, wall on the neighbour]
export const DIRECTIONS = [
  { dx: 0, dy: -1, wall: WALL_N, opposite: WALL_S, name: 'north' },
  { dx: 1, dy: 0, wall: WALL_E, opposite: WALL_W, name: 'east' },
  { dx: 0, dy: 1, wall: WALL_S, opposite: WALL_N, name: 'south' },
  { dx: -1, dy: 0, wall: WALL_W, opposite: WALL_E, name: 'west' },
];

export function cellIndex(maze, x, y) {
  return y * maze.cols + x;
}

export function inBounds(maze, x, y) {
  return x >= 0 && y >= 0 && x < maze.cols && y < maze.rows;
}

/** True when the corridor from (x, y) toward `direction` is open (no wall). */
export function isOpen(maze, x, y, direction) {
  if (!inBounds(maze, x, y)) return false;
  return (maze.walls[cellIndex(maze, x, y)] & direction.wall) === 0;
}

/** Every open neighbour of (x, y), as { x, y, direction }. */
export function openNeighbours(maze, x, y) {
  const found = [];
  for (const direction of DIRECTIONS) {
    const nx = x + direction.dx;
    const ny = y + direction.dy;
    if (isOpen(maze, x, y, direction) && inBounds(maze, nx, ny)) {
      found.push({ x: nx, y: ny, direction });
    }
  }
  return found;
}

/**
 * Generate a perfect maze (every cell reachable, exactly one route between any two) with the
 * recursive-backtracker algorithm, driven by `random`. The same seed always carves the same maze.
 */
export function generateMaze(cols, rows, random) {
  const walls = new Uint8Array(cols * rows).fill(WALL_N | WALL_E | WALL_S | WALL_W);
  const visited = new Uint8Array(cols * rows);
  const maze = { cols, rows, walls };
  const stack = [{ x: 0, y: 0 }];
  visited[0] = 1;
  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const unvisited = [];
    for (const direction of DIRECTIONS) {
      const nx = current.x + direction.dx;
      const ny = current.y + direction.dy;
      if (inBounds(maze, nx, ny) && !visited[cellIndex(maze, nx, ny)]) {
        unvisited.push(direction);
      }
    }
    if (unvisited.length === 0) {
      stack.pop();
      continue;
    }
    const direction = unvisited[Math.floor(random() * unvisited.length)];
    const nx = current.x + direction.dx;
    const ny = current.y + direction.dy;
    walls[cellIndex(maze, current.x, current.y)] &= ~direction.wall;
    walls[cellIndex(maze, nx, ny)] &= ~direction.opposite;
    visited[cellIndex(maze, nx, ny)] = 1;
    stack.push({ x: nx, y: ny });
  }
  return maze;
}

/**
 * Breadth-first distances from (sx, sy) over the open corridors: -1 where unreachable
 * (never, in a perfect maze), 0 at the start. Also the farthest cell, for placing the exit.
 */
export function bfsDistances(maze, sx, sy) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [{ x: sx, y: sy }];
  dist[cellIndex(maze, sx, sy)] = 0;
  let farthest = { x: sx, y: sy, distance: 0 };
  for (let head = 0; head < queue.length; head += 1) {
    const cell = queue[head];
    const d = dist[cellIndex(maze, cell.x, cell.y)];
    for (const next of openNeighbours(maze, cell.x, cell.y)) {
      if (dist[cellIndex(maze, next.x, next.y)] !== -1) continue;
      dist[cellIndex(maze, next.x, next.y)] = d + 1;
      if (d + 1 > farthest.distance) farthest = { x: next.x, y: next.y, distance: d + 1 };
      queue.push(next);
    }
  }
  return { dist, farthest };
}

/**
 * The shortest corridor route from (sx, sy) to (tx, ty), as a list of cells starting with the
 * start cell; an empty list when no route exists.
 */
export function bfsPath(maze, sx, sy, tx, ty) {
  if (sx === tx && sy === ty) return [{ x: sx, y: sy }];
  const prev = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [{ x: sx, y: sy }];
  prev[cellIndex(maze, sx, sy)] = cellIndex(maze, sx, sy);
  for (let head = 0; head < queue.length; head += 1) {
    const cell = queue[head];
    for (const next of openNeighbours(maze, cell.x, cell.y)) {
      const ni = cellIndex(maze, next.x, next.y);
      if (prev[ni] !== -1) continue;
      prev[ni] = cellIndex(maze, cell.x, cell.y);
      if (next.x === tx && next.y === ty) {
        const path = [{ x: tx, y: ty }];
        let at = ni;
        while (at !== cellIndex(maze, sx, sy)) {
          at = prev[at];
          path.push({ x: at % maze.cols, y: Math.floor(at / maze.cols) });
        }
        path.reverse();
        return path;
      }
      queue.push(next);
    }
  }
  return [];
}

/** A compact string of the maze layout: identical for identical mazes, for determinism checks. */
export function serializeMaze(maze) {
  let out = '';
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      out += maze.walls[cellIndex(maze, x, y)].toString(16);
    }
    out += '\n';
  }
  return out;
}
