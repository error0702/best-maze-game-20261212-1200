// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between six screens: title, play, paused, level-complete, game over and win.
//
// ?seed=N fixes the maze layout. ?shot=start|play|end (with &seed=N) stages that scene instead
// of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, LIVES, STEP } from './config.js';
import { createWorld, EVENT_EMBER, EVENT_EXIT_OPEN, EVENT_HIT, EVENT_LEVEL, EVENT_OVER, STATUS_WIN } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_LEVEL, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { createSound } from './sound.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;
/** Fastest full clear (five mazes), in seconds, kept beside the best score. */
const BEST_TIME_KEY = 'lantern-maze.best-time';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);
const sound = createSound();

function readNumber(key) {
  try {
    return Number.parseFloat(window.localStorage.getItem(key) ?? '') || 0;
  } catch {
    return 0;
  }
}

function saveNumber(key, value) {
  try {
    window.localStorage.setItem(key, String(value));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, (x, y) => {
    // A click inside the maze sets a walk target; anywhere else is a plain confirm press.
    const o = world.state.origin;
    const maze = world.state.maze;
    const cx = Math.floor((x - o.x) / o.cell);
    const cy = Math.floor((y - o.y) / o.cell);
    if (cx < 0 || cy < 0 || cx >= maze.cols || cy >= maze.rows) return false;
    world.setPathTarget(cx, cy);
    return true;
  });
  let screen = SCREEN_TITLE;
  let best = readNumber(BEST_KEY);
  let bestTime = readNumber(BEST_TIME_KEY);
  let accumulator = 0;
  let last = performance.now();
  let lastMoves = 0;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function saveBestScore() {
    if (world.state.score > best) {
      best = world.state.score;
      saveNumber(BEST_KEY, best);
    }
  }

  function saveBestTime() {
    if (world.state.status === STATUS_WIN && (bestTime === 0 || world.state.timer < bestTime)) {
      bestTime = world.state.timer;
      saveNumber(BEST_TIME_KEY, bestTime);
    }
  }

  function startGame() {
    world.reset();
    lastMoves = 0;
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce(`Playing. Level 1. ${LIVES} lives. Gather the embers, then find the exit.`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    saveBestScore();
    sound.over();
    announce(`Game over. Score ${world.state.score}. Best ${best}.`);
  }

  function winGame() {
    screen = SCREEN_WIN;
    saveBestScore();
    saveBestTime();
    sound.win();
    announce(`Every maze lit. Score ${world.state.score}. Best ${best}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = sound.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM && screen === SCREEN_TITLE) startGame();
    else if (actions & ACTION_CONFIRM && screen === SCREEN_OVER) startGame();
    else if (actions & ACTION_CONFIRM && screen === SCREEN_LEVEL) {
      world.startNextLevel();
      if (world.state.status === STATUS_WIN) winGame();
      else {
        screen = SCREEN_PLAY;
        announce(`Level ${world.state.level}.`);
      }
    } else if (actions & ACTION_CONFIRM && screen === SCREEN_WIN) {
      world.startEndless();
      screen = SCREEN_PLAY;
      announce(`Endless level ${world.state.level}.`);
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step() {
    const events = world.step(STEP, input.direction());
    if (world.state.moves > lastMoves) {
      lastMoves = world.state.moves;
      sound.step();
    }
    if (events & EVENT_EMBER) {
      sound.ember(world.state.embersGot);
      announce(`Ember ${world.state.embersGot} of ${world.state.embersTotal}.`);
    }
    if (events & EVENT_EXIT_OPEN) {
      sound.gateOpen();
      announce('The exit gate is open. Reach it!');
    }
    if (events & EVENT_HIT) {
      sound.hit();
      announce(world.state.lives === 1 ? 'A wisp caught you. 1 life left.' : `A wisp caught you. ${world.state.lives} lives left.`);
    }
    if (events & EVENT_LEVEL) {
      screen = SCREEN_LEVEL;
      sound.level();
      announce(`Level ${world.state.level} clear. Bonus ${world.state.levelBonus}.`);
    } else if (events & EVENT_OVER) {
      endGame();
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world, screen, best);
  }

  // R restarts from the win screen; leaving the tab pauses a running game.
  window.addEventListener('keydown', (event) => {
    if (event.code === 'KeyR' && screen === SCREEN_WIN) startGame();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Lantern Maze. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
