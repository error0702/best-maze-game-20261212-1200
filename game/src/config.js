// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical area;
// the renderer scales it to the window, so no rule below depends on the screen size.

// The maze sits left, the minimap and side panel sit right.
export const FIELD = { width: 1280, height: 720 };
export const MAZE_AREA = { x: 36, y: 84, width: 884, height: 612 };
export const SIDE_PANEL = { x: 944, y: 84, width: 300, height: 612 };
export const HUD = { y: 0, height: 72 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const PLAYER = {
  /** Cells crossed per second while walking. */
  speed: 6.5,
  /** Seconds of safety after a wisp knocks Pip back to the start. */
  invulnerable: 2,
};

export const LIVES = 3;

/** Maze sizes by level: bigger, longer corridors every level. */
export const LEVEL_SIZES = [11, 15, 19, 21, 23, 25];
/** The last level before the win screen; after it the run can go endless. */
export const FINAL_LEVEL = 5;

/** Embers to gather on a level: 4 + level. */
export function embersForLevel(level) {
  return 4 + level;
}

/** Drifting wisps (moving hazards) on a level: one per level, at least one. */
export function wispsForLevel(level) {
  return Math.max(1, level);
}

/** A wisp's speed in cells per second: faster every level, always well below Pip's pace. */
export function wispSpeedForLevel(level) {
  return 1.0 + 0.22 * level;
}

export const SCORE = {
  ember: 50,
  levelBonus: 200,
  /** Points per second left under the level par time. */
  timeBonusPerSecond: 10,
  /** Par time per level, in seconds: beating it pays the time bonus. */
  parSeconds: 75,
};

export const PALETTE = {
  backdrop: '#0a0d16',
  panel: '#12172a',
  panelEdge: '#2a3352',
  floor: '#1a2138',
  floorSeen: '#232c4a',
  wall: '#3d4a73',
  wallTop: '#5a6b9e',
  wallDark: '#141a2e',
  ember: '#ffb347',
  emberCore: '#ffe9a8',
  exitClosed: '#3f6d8e',
  exitOpen: '#7CFC9A',
  exitGlow: '#4ade80',
  player: '#ffd76a',
  playerGlow: '#fff3b0',
  wisp: '#b78cff',
  wispCore: '#e6d4ff',
  text: '#eef1f5',
  muted: '#8b93a3',
  accent: '#ffb347',
  danger: '#ff6b6b',
  minimapWall: '#4a5878',
  minimapFloor: '#2c3a5e',
  minimapUnexplored: '#0d1120',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best run is kept between visits (this browser only). */
export const BEST_KEY = 'lantern-maze.best';
