// Drawing only: the world's state and the current screen in, pixels out. The 1280x720 playfield
// is scaled to fit the window and centred, the margin filled with the backdrop colour. The maze
// is drawn in the dark with Pip's lantern light: only explored cells show their floors and
// embers, walls read as raised stone, and a radial glow follows the firefly. The side panel
// holds the minimap, which fills in cell by cell as Pip explores. Canvas text for the HUD and
// the panels; text that holds a number is rebuilt only when the number changes.
import { FIELD, FONT, HUD, LIVES, MAZE_AREA, PALETTE, SIDE_PANEL } from './config.js';
import { WALL_E, WALL_N, WALL_S, WALL_W, cellIndex } from './maze.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_LEVEL = 'level';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

/** The panel's width; its height grows with its lines: room for the title, the lines and the prompt. */
const PANEL = { width: 640, top: 150, line: 34, bottom: 76 };
const MINIMAP = { size: 264, gap: 10 };

function cachedLabel(prefix) {
  let value = null;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

function formatTime(seconds) {
  const total = Math.floor(seconds);
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return `${minutes}:${secs < 10 ? '0' : ''}${secs}`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const timerLabel = cachedLabel('Time ');
  const movesLabel = cachedLabel('Moves ');
  const levelLabel = cachedLabel('Level ');
  const embersLabel = cachedLabel('Embers ');
  const scoreLabel = cachedLabel('Score ');
  const bestLabel = cachedLabel('Best ');
  const finalScoreLabel = cachedLabel('Score ');
  const finalTimeLabel = cachedLabel('Time ');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  window.addEventListener('resize', resize);
  resize();

  const fonts = new Map();
  function text(value, x, y, size, color, align) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function circle(x, y, radius, color) {
    context.fillStyle = color;
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  }

  /** A soft glow: concentric fading circles, cheap and no gradients to allocate per frame. */
  function glow(x, y, radius, color, alpha) {
    for (let i = 4; i >= 1; i -= 1) {
      context.globalAlpha = alpha * (0.25 + 0.15 * (4 - i));
      circle(x, y, (radius * i) / 4, color);
    }
    context.globalAlpha = 1;
  }

  function drawMaze(state, world) {
    const maze = state.maze;
    const o = state.origin;
    const cell = o.cell;
    // Floors: explored cells lit, the rest swallowed by the dark.
    for (let y = 0; y < maze.rows; y += 1) {
      for (let x = 0; x < maze.cols; x += 1) {
        const explored = state.explored[cellIndex(maze, x, y)] === 1;
        context.fillStyle = explored ? PALETTE.floorSeen : PALETTE.wallDark;
        context.fillRect(o.x + x * cell, o.y + y * cell, cell, cell);
      }
    }
    // Walls: raised stone bars along every wall edge, with a lighter top edge.
    const thick = Math.max(3, Math.round(cell * 0.16));
    for (let y = 0; y < maze.rows; y += 1) {
      for (let x = 0; x < maze.cols; x += 1) {
        const walls = maze.walls[cellIndex(maze, x, y)];
        const px = o.x + x * cell;
        const py = o.y + y * cell;
        const explored = state.explored[cellIndex(maze, x, y)] === 1;
        const near = explored
          || (x > 0 && state.explored[cellIndex(maze, x - 1, y)] === 1)
          || (x + 1 < maze.cols && state.explored[cellIndex(maze, x + 1, y)] === 1)
          || (y > 0 && state.explored[cellIndex(maze, x, y - 1)] === 1)
          || (y + 1 < maze.rows && state.explored[cellIndex(maze, x, y + 1)] === 1);
        if (!near) continue;
        context.fillStyle = explored ? PALETTE.wall : PALETTE.wallDark;
        if (walls & WALL_N) context.fillRect(px, py, cell, thick);
        if (walls & WALL_S) context.fillRect(px, py + cell - thick, cell, thick);
        if (walls & WALL_W) context.fillRect(px, py, thick, cell);
        if (walls & WALL_E) context.fillRect(px + cell - thick, py, thick, cell);
        if (explored && (walls & WALL_N)) {
          context.fillStyle = PALETTE.wallTop;
          context.fillRect(px, py, cell, Math.max(1, Math.round(thick / 3)));
        }
      }
    }
    // Embers: only where Pip's light has been, flickering like small flames.
    const flicker = 0.75 + 0.25 * Math.sin(state.timer * 6);
    for (const ember of state.embers) {
      if (ember.taken) continue;
      if (state.explored[cellIndex(maze, ember.x, ember.y)] !== 1) continue;
      const cx = o.x + (ember.x + 0.5) * cell;
      const cy = o.y + (ember.y + 0.5) * cell;
      const r = cell * 0.22;
      glow(cx, cy, r * 2.6, PALETTE.ember, 0.5 * flicker);
      circle(cx, cy, r, PALETTE.ember);
      circle(cx, cy - r * 0.25, r * 0.5, PALETTE.emberCore);
    }
    // The exit gate: a doorway at the far end, dim and barred while shut, blazing when open.
    const exitSeen = state.explored[cellIndex(maze, state.exit.x, state.exit.y)] === 1;
    if (exitSeen) {
      const cx = o.x + (state.exit.x + 0.5) * cell;
      const cy = o.y + (state.exit.y + 0.5) * cell;
      const w = cell * 0.72;
      const h = cell * 0.84;
      if (state.exit.open) {
        glow(cx, cy, cell * 1.6, PALETTE.exitGlow, 0.55 * flicker);
        context.fillStyle = PALETTE.exitOpen;
        context.fillRect(cx - w / 2, cy - h / 2, w, h);
        context.fillStyle = '#0a0d16';
        context.fillRect(cx - w / 4, cy - h / 4, w / 2, h / 2);
        text('EXIT', cx, cy - h / 2 - 6, Math.max(11, Math.round(cell * 0.28)), PALETTE.exitOpen, 'center');
      } else {
        context.fillStyle = PALETTE.exitClosed;
        context.fillRect(cx - w / 2, cy - h / 2, w, h);
        context.fillStyle = PALETTE.wallDark;
        for (let i = -1; i <= 1; i += 1) context.fillRect(cx + i * (w / 3) - 1, cy - h / 2, 2, h);
        text('EXIT', cx, cy - h / 2 - 6, Math.max(11, Math.round(cell * 0.28)), PALETTE.muted, 'center');
      }
    }
    // Wisps: violet drifters, seen only where the map already reaches.
    for (const wisp of state.wisps) {
      const pos = world.wispCellPosition(wisp);
      const wx = Math.floor(pos.x);
      const wy = Math.floor(pos.y);
      if (wx < 0 || wy < 0 || wx >= maze.cols || wy >= maze.rows) continue;
      if (state.explored[cellIndex(maze, wx, wy)] !== 1) continue;
      const pixel = world.cellToPixel(pos);
      const r = cell * 0.24;
      glow(pixel.x, pixel.y, r * 2.4, PALETTE.wisp, 0.5);
      circle(pixel.x, pixel.y, r, PALETTE.wisp);
      circle(pixel.x - r * 0.3, pixel.y - r * 0.3, r * 0.35, PALETTE.wispCore);
    }
    // Pip: a little firefly with a lantern glow, blinking while invulnerable after a hit.
    const player = state.player;
    if (player.invulnerable === 0 || Math.floor(player.invulnerable * 10) % 2 === 1) {
      const pixel = world.playerPixel();
      const r = cell * 0.26;
      glow(pixel.x, pixel.y, cell * 1.5, PALETTE.player, 0.6);
      circle(pixel.x, pixel.y, r, PALETTE.player);
      circle(pixel.x, pixel.y - r * 0.2, r * 0.45, PALETTE.playerGlow);
      // Two tiny wings, catching the light.
      context.fillStyle = 'rgba(255, 243, 176, 0.75)';
      context.beginPath();
      context.ellipse(pixel.x - r * 0.9, pixel.y - r * 0.5, r * 0.45, r * 0.22, -0.5, 0, Math.PI * 2);
      context.ellipse(pixel.x + r * 0.9, pixel.y - r * 0.5, r * 0.45, r * 0.22, 0.5, 0, Math.PI * 2);
      context.fill();
    }
    // The lantern light: darkness closes in beyond a few cells of Pip.
    const playerPixel = world.playerPixel();
    const lightRadius = cell * 3.6;
    const gradient = context.createRadialGradient(playerPixel.x, playerPixel.y, lightRadius * 0.45, playerPixel.x, playerPixel.y, lightRadius * 1.9);
    gradient.addColorStop(0, 'rgba(5, 7, 14, 0)');
    gradient.addColorStop(0.55, 'rgba(5, 7, 14, 0.25)');
    gradient.addColorStop(1, 'rgba(5, 7, 14, 0.88)');
    context.fillStyle = gradient;
    context.fillRect(o.x - cell, o.y - cell, maze.cols * cell + cell * 2, maze.rows * cell + cell * 2);
  }

  function drawMinimap(state) {
    const maze = state.maze;
    const px = SIDE_PANEL.x + (SIDE_PANEL.width - MINIMAP.size) / 2;
    const py = SIDE_PANEL.y + 44;
    const cell = MINIMAP.size / Math.max(maze.cols, maze.rows);
    const w = cell * maze.cols;
    const h = cell * maze.rows;
    const ox = px + (MINIMAP.size - w) / 2;
    const oy = py + (MINIMAP.size - h) / 2;
    context.fillStyle = PALETTE.minimapUnexplored;
    context.fillRect(ox, oy, w, h);
    for (let y = 0; y < maze.rows; y += 1) {
      for (let x = 0; x < maze.cols; x += 1) {
        if (state.explored[cellIndex(maze, x, y)] !== 1) continue;
        context.fillStyle = PALETTE.minimapFloor;
        context.fillRect(ox + x * cell, oy + y * cell, Math.ceil(cell), Math.ceil(cell));
      }
    }
    // Embers already found on the map, as amber dots.
    for (const ember of state.embers) {
      if (ember.taken) continue;
      if (state.explored[cellIndex(maze, ember.x, ember.y)] !== 1) continue;
      context.fillStyle = PALETTE.ember;
      context.beginPath();
      context.arc(ox + (ember.x + 0.5) * cell, oy + (ember.y + 0.5) * cell, Math.max(2, cell * 0.28), 0, Math.PI * 2);
      context.fill();
    }
    // The exit, once Pip has seen it.
    if (state.explored[cellIndex(maze, state.exit.x, state.exit.y)] === 1) {
      context.fillStyle = state.exit.open ? PALETTE.exitOpen : PALETTE.exitClosed;
      context.fillRect(ox + state.exit.x * cell, oy + state.exit.y * cell, Math.ceil(cell), Math.ceil(cell));
    }
    // Pip, bright and centred on the map.
    const pos = state.player;
    context.fillStyle = PALETTE.playerGlow;
    context.beginPath();
    context.arc(ox + (pos.cx + 0.5) * cell, oy + (pos.cy + 0.5) * cell, Math.max(3, cell * 0.4), 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(ox - 1, oy - 1, w + 2, h + 2);
  }

  function drawSidePanel(state, best) {
    context.fillStyle = PALETTE.panel;
    context.fillRect(SIDE_PANEL.x, SIDE_PANEL.y, SIDE_PANEL.width, SIDE_PANEL.height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(SIDE_PANEL.x, SIDE_PANEL.y, SIDE_PANEL.width, SIDE_PANEL.height);
    context.textBaseline = 'top';
    text('MAP — fills as you explore', SIDE_PANEL.x + SIDE_PANEL.width / 2, SIDE_PANEL.y + 14, 17, PALETTE.text, 'center');
    drawMinimap(state);
    const legendY = SIDE_PANEL.y + 44 + MINIMAP.size + 18;
    text('●  Pip (you)      ●  Ember', SIDE_PANEL.x + 20, legendY, 16, PALETTE.muted, 'left');
    text('■  Exit gate      ✦  Wisp — keep away', SIDE_PANEL.x + 20, legendY + 26, 16, PALETTE.muted, 'left');
    const helpY = legendY + 66;
    text('HOW TO PLAY', SIDE_PANEL.x + 20, helpY, 16, PALETTE.text, 'left');
    const help = [
      'Arrows / WASD — walk',
      'Click a corridor — walk there',
      'Gather every ember,',
      'then reach the glowing exit.',
      'Wisps cost a life. P pauses.',
      'M mutes the chimes.',
    ];
    for (let i = 0; i < help.length; i += 1) {
      text(help[i], SIDE_PANEL.x + 20, helpY + 26 + i * 22, 15, PALETTE.muted, 'left');
    }
    text(bestLabel(best), SIDE_PANEL.x + 20, SIDE_PANEL.y + SIDE_PANEL.height - 30, 16, PALETTE.accent, 'left');
  }

  function drawHud(state) {
    context.textBaseline = 'top';
    text('🏮 LANTERN MAZE', 36, 22, 30, PALETTE.accent, 'left');
    text(timerLabel(formatTime(state.timer)), 420, 24, 26, PALETTE.text, 'left');
    text(movesLabel(state.moves), 620, 24, 26, PALETTE.text, 'left');
    text(levelLabel(state.level), 800, 24, 26, PALETTE.text, 'left');
    text(embersLabel(`${state.embersGot}/${state.embersTotal}`), 950, 24, 26, state.exit.open ? PALETTE.exitOpen : PALETTE.text, 'left');
    text(scoreLabel(state.score), 1120, 24, 26, PALETTE.text, 'left');
    // Lives, as little lanterns along the top-right of the maze area.
    const firstLife = MAZE_AREA.x + MAZE_AREA.width - LIVES * 30;
    for (let life = 0; life < LIVES; life += 1) {
      const cx = firstLife + life * 30 + 12;
      if (life < state.lives) {
        glow(cx, 40, 14, PALETTE.player, 0.5);
        circle(cx, 40, 7, PALETTE.player);
      } else {
        context.strokeStyle = PALETTE.muted;
        context.lineWidth = 2;
        context.beginPath();
        context.arc(cx, 40, 7, 0, Math.PI * 2);
        context.stroke();
      }
    }
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(5, 7, 14, 0.72)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 78, 46, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 21, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 38, 23, PALETTE.accent, 'center');
  }

  const TITLE_LINES = [
    'Pip the firefly carries the last lantern into the dark.',
    'Gather every ember, then slip out through the glowing gate.',
    'Wisps drift the corridors — one touch costs a lantern.',
    'Arrows / WASD to walk, or click a corridor to stroll there.',
    'The map fills in as you explore. P pauses. M mutes.',
    '',
  ];

  /** Paint one frame: the maze and its light, the HUD, the side panel, then a screen panel. */
  function draw(world, screen, best) {
    const state = world.state;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    drawMaze(state, world);
    drawSidePanel(state, best);
    drawHud(state);
    if (screen === SCREEN_TITLE) {
      drawPanel('🏮 LANTERN MAZE', TITLE_LINES, 'Press Space or click to begin');
    } else if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The wisps wait for you.'], 'Press P or Space to keep going');
    } else if (screen === SCREEN_LEVEL) {
      drawPanel(`Level ${state.level} clear!`, [
        `Embers gathered: ${state.embersGot}/${state.embersTotal}`,
        `Level bonus: +${state.levelBonus}   ${finalTimeLabel(formatTime(state.levelTime))}`,
        state.level >= 5 && !state.endless ? 'That was the last maze…' : `Next: a bigger, darker maze.`,
      ], 'Press Space for the next level');
    } else if (screen === SCREEN_OVER) {
      drawPanel('The lantern went out', [
        `You reached level ${state.level} with ${finalScoreLabel(state.score)}.`,
        `Best score: ${best}.`,
        '',
      ], 'Press Space to try again');
    } else if (screen === SCREEN_WIN) {
      drawPanel('🌟 Every maze lit!', [
        `All five mazes cleared in ${finalTimeLabel(formatTime(state.timer))}.`,
        `Final score: ${state.score}. Best: ${best}.`,
        'The dark has nothing left to hide.',
      ], 'Press Space to play endless — or R to start over');
    }
  }

  return { draw, resize };
}
