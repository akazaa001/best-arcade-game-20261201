// Synthesized sound: no audio files, just oscillators shaped into short
// arcade blips. The context is created on the first user gesture, every call
// is safe before that, and M mutes. A quiet two-note reef hum loops in play.

export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let humTimer = 0;

  function ensure() {
    if (ctx || muted) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.32;
      master.connect(ctx.destination);
    } catch {
      ctx = null;
    }
  }

  function tone(freq, endFreq, seconds, type, volume, delay = 0) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + seconds);
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    osc.connect(gain).connect(master);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.02);
  }

  function noise(seconds, volume, delay = 0) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1400;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    src.connect(filter).connect(gain).connect(master);
    src.start(t0);
  }

  return {
    unlock() {
      ensure();
      if (ctx && ctx.state === 'suspended') ctx.resume();
    },
    toggleMute() {
      muted = !muted;
      if (!muted) ensure();
      return muted;
    },
    get muted() {
      return muted;
    },
    shoot() {
      tone(880, 420, 0.07, 'square', 0.05);
    },
    kill(comboStep) {
      const base = 320 + Math.min(12, comboStep) * 45;
      tone(base, base * 2.1, 0.14, 'triangle', 0.16);
      noise(0.08, 0.07);
    },
    pickup() {
      tone(990, 1480, 0.1, 'sine', 0.14);
      tone(1480, 1980, 0.12, 'sine', 0.1, 0.06);
    },
    dash() {
      noise(0.16, 0.1);
      tone(240, 720, 0.16, 'sawtooth', 0.04);
    },
    hurt() {
      tone(220, 55, 0.35, 'sawtooth', 0.22);
      noise(0.25, 0.18);
    },
    waveClear() {
      [523, 659, 784, 1046].forEach((f, i) => tone(f, f, 0.16, 'triangle', 0.14, i * 0.09));
    },
    boss() {
      tone(98, 98, 0.5, 'sawtooth', 0.2);
      tone(104, 104, 0.5, 'sawtooth', 0.2, 0.08);
    },
    gameOver() {
      [392, 330, 262, 196].forEach((f, i) => tone(f, f * 0.94, 0.28, 'triangle', 0.16, i * 0.18));
    },
    hum(dt, intensity) {
      if (!ctx || muted) return;
      humTimer -= dt;
      if (humTimer <= 0) {
        humTimer = 0.42;
        const scale = [220, 262, 330, 392, 330, 262];
        const note = scale[Math.floor(performance.now() / 420) % scale.length];
        tone(note, note, 0.34, 'sine', 0.028 + intensity * 0.02);
      }
    },
  };
}
