// Lantern Maze — WebAudio synthesized sound effects.
// Beeps and chimes only; no audio files, no libraries, no network.
// The AudioContext is created lazily on the first user gesture.

let ctx = null;
let muted = false;

function audio() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  return ctx;
}

function tone(freq, durMs, type, gain, whenMs) {
  if (muted) return;
  const ac = audio();
  if (!ac) return;
  if (ac.state === 'suspended') ac.resume();
  const t0 = ac.currentTime + (whenMs || 0) / 1000;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain || 0.12, t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + durMs / 1000);
  osc.connect(g);
  g.connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + durMs / 1000 + 0.05);
}

export function setMuted(m) {
  muted = !!m;
}

export function isMuted() {
  return muted;
}

export function sfx(name) {
  if (muted) return;
  switch (name) {
    case 'ember':
      tone(880, 120, 'sine', 0.12);
      tone(1318, 180, 'sine', 0.1, 70);
      break;
    case 'step':
      tone(220, 40, 'triangle', 0.04);
      break;
    case 'hit':
      tone(160, 220, 'sawtooth', 0.14);
      tone(110, 260, 'sawtooth', 0.12, 60);
      break;
    case 'open':
      tone(523, 140, 'sine', 0.11);
      tone(659, 140, 'sine', 0.11, 90);
      tone(784, 220, 'sine', 0.11, 180);
      break;
    case 'clear':
      tone(523, 150, 'sine', 0.12);
      tone(659, 150, 'sine', 0.12, 120);
      tone(784, 150, 'sine', 0.12, 240);
      tone(1046, 320, 'sine', 0.12, 360);
      break;
    case 'over':
      tone(392, 200, 'triangle', 0.12);
      tone(311, 200, 'triangle', 0.12, 160);
      tone(233, 420, 'triangle', 0.12, 320);
      break;
    case 'win':
      tone(523, 160, 'sine', 0.12);
      tone(659, 160, 'sine', 0.12, 130);
      tone(784, 160, 'sine', 0.12, 260);
      tone(1046, 160, 'sine', 0.12, 390);
      tone(1318, 420, 'sine', 0.12, 520);
      break;
    case 'click':
      tone(660, 60, 'sine', 0.08);
      break;
    default:
      break;
  }
}
