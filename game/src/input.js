// Lantern Maze — keyboard + click-to-walk input.
// Browser only. Hands the game a step queue and pause/mute/confirm hooks.

const KEY_DIRS = {
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  w: { x: 0, y: -1 },
  s: { x: 0, y: 1 },
  a: { x: -1, y: 0 },
  d: { x: 1, y: 0 },
  W: { x: 0, y: -1 },
  S: { x: 0, y: 1 },
  A: { x: -1, y: 0 },
  D: { x: 1, y: 0 },
};

export function createInput(canvas, hooks) {
  // hooks: { onStep(dx,dy), onPause(), onMute(), onConfirm(), onRestart(),
  //          onClickCell(x,y), isPlaying() }
  let held = null;
  let heldAt = 0;

  function onKeyDown(ev) {
    if (ev.repeat) return;
    const k = ev.key;
    if (k === ' ' || k === 'Spacebar') {
      ev.preventDefault();
      hooks.onConfirm();
      return;
    }
    if (k === 'p' || k === 'P' || k === 'Escape') {
      hooks.onPause();
      return;
    }
    if (k === 'm' || k === 'M') {
      hooks.onMute();
      return;
    }
    if (k === 'r' || k === 'R') {
      hooks.onRestart();
      return;
    }
    const dir = KEY_DIRS[k];
    if (dir) {
      ev.preventDefault();
      held = dir;
      heldAt = performance.now();
      hooks.onStep(dir.x, dir.y);
    }
  }

  function onKeyUp(ev) {
    const dir = KEY_DIRS[ev.key];
    if (dir && held === dir) held = null;
  }

  function onClick(ev) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const cx = Math.floor(((ev.clientX - rect.left) * scaleX) / 28);
    const cy = Math.floor(((ev.clientY - rect.top) * scaleY) / 28);
    hooks.onClickCell(cx, cy);
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('click', onClick);

  // Held-key auto-repeat: one step per cooldown while a key stays down.
  // The main loop calls tick(now) every frame.
  return {
    tick(now, cooldownMs) {
      if (!held || !hooks.isPlaying()) return;
      if (now - heldAt >= cooldownMs) {
        heldAt = now;
        hooks.onStep(held.x, held.y);
      }
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      canvas.removeEventListener('click', onClick);
    },
  };
}
