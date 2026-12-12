// Lantern Maze — boot, fixed-step loop, screens, best score.
// Browser only. The world logic lives in world.js and stays testable.

import { CELL, PALETTE, PLAYER, STORAGE_KEYS } from './config.js';
import { createWorld, movePlayer, updateWorld, drainEvents, pathTo, embersLeft, exitOpen } from './world.js';
import { drawMaze, drawMinimap, updateHud, formatTime } from './render.js';
import { createInput } from './input.js';
import { sfx, setMuted, isMuted } from './sound.js';
import { stageShot, parseShotParams } from './shots.js';

const $ = (id) => document.getElementById(id);

function loadBest() {
  try {
    return {
      score: parseInt(localStorage.getItem(STORAGE_KEYS.bestScore) || '0', 10) || 0,
      time: parseInt(localStorage.getItem(STORAGE_KEYS.bestTime) || '0', 10) || 0,
    };
  } catch {
    return { score: 0, time: 0 };
  }
}

function saveBest(score, timeMs) {
  try {
    const best = loadBest();
    if (score > best.score) localStorage.setItem(STORAGE_KEYS.bestScore, String(score));
    if (timeMs > 0 && (best.time === 0 || timeMs < best.time)) {
      localStorage.setItem(STORAGE_KEYS.bestTime, String(timeMs));
    }
  } catch {
    // Private mode / no storage: best score just stays in memory.
  }
}

function main() {
  const canvas = $('game');
  const ctx = canvas.getContext('2d');
  const mapCanvas = $('minimap');
  const mapCtx = mapCanvas.getContext('2d');
  const hud = {
    time: $('hud-time'),
    moves: $('hud-moves'),
    level: $('hud-level'),
    embers: $('hud-embers'),
    lives: $('hud-lives'),
    score: $('hud-score'),
  };
  const screens = {
    title: $('screen-title'),
    pause: $('screen-pause'),
    'level-clear': $('screen-clear'),
    'game-over': $('screen-over'),
    win: $('screen-win'),
    endless: $('screen-endless'),
  };
  const best = loadBest();
  $('best-score').textContent = String(best.score);
  $('best-time').textContent = best.time ? formatTime(best.time) : '—';

  const shotParams = parseShotParams(window.location.search);
  let world = null;
  let screen = 'title'; // title | playing | pause | level-clear | game-over | win | endless
  let seed = 1;
  let autoPath = [];
  let lastStepAt = 0;

  // Show exactly one overlay screen; 'playing' hides them all.
  function showScreen(name) {
    screen = name;
    for (const k of Object.keys(screens)) {
      screens[k].classList.toggle('hidden', k !== name);
    }
  }

  function startLevel(levelIndex, keepScore) {
    const prevScore = keepScore && world ? world.score : 0;
    const prevLives = keepScore && world ? world.lives : PLAYER.lives;
    world = createWorld(levelIndex, seed);
    world.score = prevScore;
    world.lives = prevLives;
    autoPath = [];
    canvas.width = world.size * CELL;
    canvas.height = world.size * CELL;
    showScreen('playing');
  }

  function startGame() {
    seed = Math.floor(Math.random() * 100000) + 1;
    startLevel(0, false);
    sfx('click');
  }

  function nextLevel() {
    const idx = world.levelIndex + 1;
    if (idx >= 5 && !world.endless) {
      // Won all five: show the win screen, endless continues from there.
      showScreen('win');
      saveBest(world.score, world.timeMs);
      sfx('win');
      return;
    }
    startLevel(idx, true);
  }

  function enterEndless() {
    startLevel(5, true);
    showScreen('endless');
    setTimeout(() => {
      if (screen === 'endless') showScreen('playing');
    }, 1800);
  }

  function handleEvents() {
    for (const ev of drainEvents(world)) {
      if (ev === 'ember') sfx('ember');
      if (ev === 'hit') sfx('hit');
      if (ev === 'open') sfx('open');
      if (ev === 'clear') {
        sfx('clear');
        saveBest(world.score, world.timeMs);
        if (world.status === 'win') {
          $('win-score').textContent = String(world.score);
          $('win-time').textContent = formatTime(world.timeMs);
          showScreen('win');
        } else {
          $('clear-level').textContent = String(world.level);
          $('clear-bonus').textContent = world.lastClear ? String(world.lastClear.parBonus) : '0';
          $('clear-score').textContent = String(world.score);
          showScreen('level-clear');
        }
      }
    }
    if (world.status === 'game-over') {
      $('over-level').textContent = String(world.level);
      $('over-score').textContent = String(world.score);
      saveBest(world.score, world.timeMs);
      sfx('over');
      showScreen('game-over');
    }
  }

  function stepPlayer(dx, dy) {
    if (screen !== 'playing' || !world) return;
    autoPath = [];
    if (movePlayer(world, dx, dy)) sfx('step');
    handleEvents();
  }

  // The HUD mute button dispatches this; the M key does the same.
  document.addEventListener('lantern-mute-toggle', () => {
    setMuted(!isMuted());
    $('mute-state').textContent = isMuted() ? 'Muted' : 'Sound on';
  });

  const input = createInput(canvas, {
    onStep: (dx, dy) => stepPlayer(dx, dy),
    onPause: () => {
      if (screen === 'playing') {
        showScreen('pause');
        sfx('click');
      } else if (screen === 'pause') {
        showScreen('playing');
        sfx('click');
      }
    },
    onMute: () => {
      setMuted(!isMuted());
      $('mute-state').textContent = isMuted() ? 'Muted' : 'Sound on';
    },
    onConfirm: () => {
      if (screen === 'title') startGame();
      else if (screen === 'level-clear') nextLevel();
      else if (screen === 'game-over') startGame();
      else if (screen === 'win') enterEndless();
      else if (screen === 'endless') showScreen('playing');
    },
    onRestart: () => {
      if (screen === 'win' || screen === 'game-over') startGame();
    },
    onClickCell: (cx, cy) => {
      if (screen !== 'playing' || !world) return;
      if (cx === world.player.x && cy === world.player.y) return;
      autoPath = pathTo(world, cx, cy);
    },
    isPlaying: () => screen === 'playing' && !!world && world.status === 'playing',
  });

  // Staged screenshots: render the scene once, then signal readiness.
  if (shotParams) {
    seed = shotParams.seed;
    const staged = stageShot(shotParams.shot, seed);
    world = staged.world;
    canvas.width = world.size * CELL;
    canvas.height = world.size * CELL;
    if (staged.screen === 'title') {
      showScreen('title');
      $('best-score').textContent = String(loadBest().score);
    } else if (staged.screen === 'game-over') {
      $('over-level').textContent = String(world.level);
      $('over-score').textContent = String(world.score);
      showScreen('game-over');
    } else {
      showScreen('playing');
    }
    updateHud(hud, world);
    drawMaze(ctx, world);
    drawMinimap(mapCtx, world);
    window.__shotReady = true;
    return;
  }

  // Normal play: fixed-step loop.
  startLevel(0, false);
  showScreen('title');
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(100, now - last);
    last = now;
    input.tick(now, PLAYER.moveCooldownMs);
    if (screen === 'playing' && world) {
      updateWorld(world, dt);
      // Auto-walk the click-to-walk queue, one step per cooldown.
      if (autoPath.length > 0 && now - lastStepAt >= PLAYER.moveCooldownMs) {
        lastStepAt = now;
        const next = autoPath[0];
        const dx = next.x - world.player.x;
        const dy = next.y - world.player.y;
        if (movePlayer(world, dx, dy)) {
          autoPath.shift();
          sfx('step');
        } else {
          autoPath = [];
        }
        handleEvents();
      }
      handleEvents();
      updateHud(hud, world);
      drawMaze(ctx, world);
      drawMinimap(mapCtx, world);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

document.addEventListener('DOMContentLoaded', main);
