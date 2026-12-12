// All sound is tiny WebAudio beeps and chimes, synthesized on the spot — no audio files, no
// network. The AudioContext is created lazily on the first sound (after a user gesture, so the
// browser allows it); screenshot staging never creates one.

export function createSound() {
  let context = null;
  let muted = false;

  function ensure() {
    if (context === null) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return null;
      context = new AudioContextClass();
    }
    if (context.state === 'suspended') void context.resume();
    return context;
  }

  /** One short tone: frequency in Hz, length in seconds, triangle wave, fading out. */
  function tone(freq, seconds, when = 0, type = 'triangle', volume = 0.12) {
    if (muted) return;
    const ctx = ensure();
    if (ctx === null) return;
    const start = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + seconds + 0.02);
  }

  return {
    /** M toggles mute. */
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    /** A soft step tick as Pip slips into the next cell. */
    step() {
      tone(320, 0.05, 0, 'sine', 0.04);
    },
    /** Ember pickup: a bright two-note chime, rising with the combo. */
    ember(combo) {
      const base = 660 + Math.min(combo, 8) * 40;
      tone(base, 0.12, 0, 'triangle', 0.12);
      tone(base * 1.5, 0.18, 0.07, 'triangle', 0.1);
    },
    /** The exit gate swings open: a rising arpeggio. */
    gateOpen() {
      [523, 659, 784, 1047].forEach((freq, i) => tone(freq, 0.16, i * 0.08, 'triangle', 0.1));
    },
    /** Wisp touch: a low dull thud. */
    hit() {
      tone(140, 0.25, 0, 'sawtooth', 0.12);
      tone(90, 0.3, 0.05, 'sine', 0.14);
    },
    /** Level complete: a short fanfare. */
    level() {
      [523, 659, 784, 1047, 1319].forEach((freq, i) => tone(freq, 0.22, i * 0.09, 'triangle', 0.11));
    },
    /** Game over: three falling notes. */
    over() {
      [392, 311, 233].forEach((freq, i) => tone(freq, 0.3, i * 0.16, 'sine', 0.11));
    },
    /** Win: a long bright run. */
    win() {
      [523, 659, 784, 1047, 784, 1047, 1319].forEach((freq, i) => tone(freq, 0.25, i * 0.11, 'triangle', 0.11));
    },
  };
}
