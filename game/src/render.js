// Lantern Maze — canvas drawing: maze, lantern light, minimap, HUD, screens.
// Browser only (needs document/canvas). The world object stays pure.

import { CELL, PALETTE, PLAYER } from './config.js';
import { embersLeft, exitOpen } from './world.js';

function cellKey(x, y) {
  return x + ',' + y;
}

// Draw the maze with fog of war: explored cells are dim, cells inside
// Pip's lantern light are bright, unexplored cells stay black.
export function drawMaze(ctx, world) {
  const size = world.size;
  const px = size * CELL;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, px, px);
  const r = PLAYER.lanternRadius;
  const lit = new Set();
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      if (Math.abs(dx) + Math.abs(dy) <= r) {
        lit.add(cellKey(world.player.x + dx, world.player.y + dy));
      }
    }
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const k = cellKey(x, y);
      const isLit = lit.has(k);
      const seen = world.explored.has(k);
      if (!seen && !isLit) continue;
      const cx = x * CELL;
      const cy = y * CELL;
      if (world.grid[y][x] === 1) {
        ctx.fillStyle = isLit ? PALETTE.wall : PALETTE.wallEdge;
        ctx.fillRect(cx, cy, CELL, CELL);
        ctx.fillStyle = isLit ? PALETTE.wallEdge : '#232c48';
        ctx.fillRect(cx + 1, cy + 1, CELL - 2, CELL - 2);
      } else {
        ctx.fillStyle = isLit ? PALETTE.floorSeen : PALETTE.floor;
        ctx.fillRect(cx, cy, CELL, CELL);
      }
    }
  }

  // Exit gate: glowing green once open, dim outline while locked.
  const ex = world.exit;
  const exitSeen = world.explored.has(cellKey(ex.x, ex.y));
  if (exitSeen) {
    const open = exitOpen(world);
    ctx.fillStyle = open ? PALETTE.exit : PALETTE.exitDim;
    const pad = open ? 4 : 8;
    ctx.fillRect(ex.x * CELL + pad, ex.y * CELL + pad, CELL - pad * 2, CELL - pad * 2);
    if (open) {
      ctx.strokeStyle = PALETTE.exit;
      ctx.lineWidth = 2;
      ctx.strokeRect(ex.x * CELL + 2, ex.y * CELL + 2, CELL - 4, CELL - 4);
    }
  }

  // Embers: warm dots with a bright core, only where Pip has looked.
  for (const e of world.embers) {
    if (e.taken) continue;
    if (!world.explored.has(cellKey(e.x, e.y))) continue;
    const cx = e.x * CELL + CELL / 2;
    const cy = e.y * CELL + CELL / 2;
    const pulse = 3 + Math.sin(Date.now() / 280 + e.x + e.y) * 1.5;
    ctx.fillStyle = PALETTE.ember;
    ctx.beginPath();
    ctx.arc(cx, cy, 6 + pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.emberCore;
    ctx.beginPath();
    ctx.arc(cx, cy, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Wisps: drifting purple orbs, visible only in explored light.
  for (const w of world.wisps) {
    if (!world.explored.has(cellKey(w.x, w.y))) continue;
    const cx = w.x * CELL + CELL / 2;
    const cy = w.y * CELL + CELL / 2;
    const bob = Math.sin(Date.now() / 200 + w.x * 2) * 2;
    ctx.fillStyle = PALETTE.wisp;
    ctx.beginPath();
    ctx.arc(cx, cy + bob, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.wispCore;
    ctx.beginPath();
    ctx.arc(cx - 2, cy + bob - 2, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Pip: the firefly, with a soft lantern glow around him.
  const pxp = world.player.x * CELL + CELL / 2;
  const pyp = world.player.y * CELL + CELL / 2;
  const glow = ctx.createRadialGradient(pxp, pyp, 4, pxp, pyp, CELL * 2.6);
  glow.addColorStop(0, PALETTE.pipGlow);
  glow.addColorStop(1, 'rgba(255, 179, 71, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(pxp - CELL * 2.6, pyp - CELL * 2.6, CELL * 5.2, CELL * 5.2);
  const blink = world.invulnerableMs > 0 && Math.floor(Date.now() / 120) % 2 === 0;
  if (!blink) {
    ctx.fillStyle = PALETTE.pip;
    ctx.beginPath();
    ctx.arc(pxp, pyp, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7a5b12';
    ctx.beginPath();
    ctx.arc(pxp + 3, pyp - 3, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

// Minimap: explored cells only; the exit shows once seen.
export function drawMinimap(ctx, world) {
  const size = world.size;
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const cw = w / size;
  const ch = h / size;
  ctx.fillStyle = '#05070f';
  ctx.fillRect(0, 0, w, h);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!world.explored.has(cellKey(x, y))) continue;
      ctx.fillStyle = world.grid[y][x] === 1 ? '#3d4c74' : '#8b93b0';
      ctx.fillRect(x * cw, y * ch, Math.ceil(cw), Math.ceil(ch));
    }
  }
  const ex = world.exit;
  if (world.explored.has(cellKey(ex.x, ex.y))) {
    ctx.fillStyle = exitOpen(world) ? PALETTE.exit : PALETTE.exitDim;
    ctx.fillRect(ex.x * cw, ex.y * ch, Math.ceil(cw), Math.ceil(ch));
  }
  for (const e of world.embers) {
    if (e.taken) continue;
    if (!world.explored.has(cellKey(e.x, e.y))) continue;
    ctx.fillStyle = PALETTE.ember;
    ctx.fillRect(e.x * cw, e.y * ch, Math.ceil(cw), Math.ceil(ch));
  }
  ctx.fillStyle = PALETTE.pip;
  ctx.beginPath();
  ctx.arc(
    (world.player.x + 0.5) * cw,
    (world.player.y + 0.5) * ch,
    Math.max(2.5, cw),
    0,
    Math.PI * 2
  );
  ctx.fill();
}

// HUD text: time, moves, level, embers x/y, lives, score.
export function formatTime(ms) {
  const s = Math.floor(ms / 1000);
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

export function updateHud(els, world) {
  els.time.textContent = formatTime(world.timeMs);
  els.moves.textContent = String(world.moves);
  els.level.textContent = world.endless ? '∞ ' + world.level : String(world.level);
  els.embers.textContent = world.embers.length - embersLeft(world) + '/' + world.embers.length;
  els.lives.textContent = '●'.repeat(Math.max(0, world.lives)) + '○'.repeat(Math.max(0, 3 - world.lives));
  els.score.textContent = String(world.score);
}
