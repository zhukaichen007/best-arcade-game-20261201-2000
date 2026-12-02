// All of Ember Orbit's sounds, synthesized with WebAudio: no audio files, no
// network, nothing to load. The context is created on the player's first
// gesture (a browser will not let sound start before one), and every call is
// a no-op until then, or while muted.
export function createSound() {
  let ctx = null;
  let noise = null;
  let muted = false;

  function ensure() {
    if (ctx !== null) return ctx;
    try {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContext) return null;
      ctx = new AudioContext();
      const length = Math.floor(ctx.sampleRate * 0.25);
      noise = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    } catch {
      ctx = null;
    }
    return ctx;
  }

  /** A short oscillator note that slides from `from` Hz to `to` Hz. */
  function tone(from, to, seconds, type, gain, when = 0) {
    const audio = ensure();
    if (audio === null || muted) return;
    const t0 = audio.currentTime + when;
    const osc = audio.createOscillator();
    const amp = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(from, 1), t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(to, 1), t0 + seconds);
    amp.gain.setValueAtTime(gain, t0);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    osc.connect(amp);
    amp.connect(audio.destination);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.02);
  }

  /** A burst of filtered noise, for the dash whoosh. */
  function swoosh() {
    const audio = ensure();
    if (audio === null || muted || noise === null) return;
    const t0 = audio.currentTime;
    const source = audio.createBufferSource();
    source.buffer = noise;
    const filter = audio.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(400, t0);
    filter.frequency.exponentialRampToValueAtTime(3200, t0 + 0.14);
    const amp = audio.createGain();
    amp.gain.setValueAtTime(0.22, t0);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16);
    source.connect(filter);
    filter.connect(amp);
    amp.connect(audio.destination);
    source.start(t0);
    source.stop(t0 + 0.18);
  }

  return {
    /** Call from any user gesture so the browser unlocks sound. */
    unlock() {
      const audio = ensure();
      if (audio !== null && audio.state === 'suspended') audio.resume().catch(() => {});
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    get muted() {
      return muted;
    },
    dash() {
      swoosh();
    },
    /** A shatter pops higher the longer the combo runs. */
    shatter(combo) {
      const lift = 1 + Math.min(combo, 8) * 0.07;
      tone(520 * lift, 130, 0.14, 'square', 0.16);
      tone(1040 * lift, 260, 0.1, 'sine', 0.1);
    },
    /** An ember pickup pings, a little higher each time in a row. */
    pickup(streak) {
      const base = 660 * Math.pow(1.059, Math.min(streak, 12));
      tone(base, base * 1.5, 0.12, 'sine', 0.14);
    },
    graze() {
      tone(1400, 1900, 0.08, 'sine', 0.08);
    },
    stun() {
      tone(220, 90, 0.22, 'sawtooth', 0.14);
    },
    emberHit() {
      tone(160, 45, 0.4, 'sawtooth', 0.22);
      tone(90, 40, 0.5, 'triangle', 0.2, 0.02);
    },
    waveClear() {
      [523, 659, 784, 1047].forEach((freq, i) => tone(freq, freq, 0.16, 'triangle', 0.14, i * 0.09));
    },
    gameOver() {
      [392, 330, 262, 196].forEach((freq, i) => tone(freq, freq * 0.94, 0.3, 'triangle', 0.16, i * 0.16));
    },
    start() {
      [262, 392, 523].forEach((freq, i) => tone(freq, freq, 0.12, 'triangle', 0.12, i * 0.07));
    },
  };
}
