// Lantern Maze — tuning numbers, palette and level table.
// Plain values only; no imports, no DOM access, safe to load in Node.

export const CELL = 28; // pixels per maze cell on the main canvas

export const LEVELS = [
  { size: 11, embers: 3, wisps: 1, wispMs: 520, par: 45 },
  { size: 15, embers: 4, wisps: 2, wispMs: 470, par: 75 },
  { size: 19, embers: 5, wisps: 2, wispMs: 420, par: 110 },
  { size: 21, embers: 6, wisps: 3, wispMs: 380, par: 140 },
  { size: 23, embers: 7, wisps: 3, wispMs: 340, par: 180 },
];

// Endless mode keeps growing past level 5: same 23x23 board, more wisps.
export function levelSpec(index) {
  if (index < LEVELS.length) return LEVELS[index];
  const extra = index - LEVELS.length + 1;
  return {
    size: 23,
    embers: 7 + Math.min(extra, 3),
    wisps: 3 + Math.min(extra, 2),
    wispMs: Math.max(240, 340 - extra * 20),
    par: 180,
  };
}

export const PALETTE = {
  page: '#0b0e1a',
  panel: '#12172b',
  panelEdge: '#2a3352',
  floor: '#161d33',
  floorSeen: '#1d2542',
  wall: '#2e3a5e',
  wallEdge: '#3d4c74',
  text: '#e8ecf7',
  dim: '#8b93b0',
  gold: '#ffb347',
  ember: '#ffd76a',
  emberCore: '#fff3c4',
  exit: '#4ade80',
  exitDim: '#2c7a4b',
  wisp: '#b388ff',
  wispCore: '#e3d1ff',
  pip: '#ffe9a8',
  pipGlow: 'rgba(255, 179, 71, 0.55)',
  danger: '#ff6b6b',
};

export const SCORING = {
  ember: 100,
  levelClear: 250,
  parBonusPerSecond: 10,
  wispDeathPenalty: 0,
};

export const PLAYER = {
  lives: 3,
  lanternRadius: 4, // Manhattan radius of bright light around Pip
  moveCooldownMs: 110, // ms between steps while a key is held / auto-walking
};

export const STORAGE_KEYS = {
  bestScore: 'lantern-maze-best-score',
  bestTime: 'lantern-maze-best-time',
};
