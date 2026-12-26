// Every sound is made with oscillators and noise. There are no audio files.
import { $, SIGHT } from './tuning.js';
import { progress, saveProgress } from './progress.js';

export const sound = {
  ctx: null, out: null, noiseBuf: null,
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.out = this.ctx.createGain();
      this.out.connect(this.ctx.destination);
      const len = this.ctx.sampleRate;
      this.noiseBuf = this.ctx.createBuffer(1, len, len);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    this.out.gain.value = progress.muted ? 0 : 0.45;
    if (this.ctx.state === 'suspended') this.ctx.resume();
  },
  tone(freq, dur, { type = 'sine', vol = 0.2, to = 0, at = 0 } = {}) {
    const c = this.ctx, t = c.currentTime + at;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.out);
    o.start(t);
    o.stop(t + dur + 0.05);
  },
  noise(dur, { vol = 0.2, freq = 1000, q = 0.8, at = 0 } = {}) {
    const c = this.ctx, t = c.currentTime + at;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.out);
    src.start(t);
    src.stop(t + dur + 0.05);
  },
  play(name, dist = 0) {
    if (!this.ctx || progress.muted) return;
    const v = name === 'star' ? 1 : 1 - dist / 22;   // quieter with distance (a star passes its number instead)
    if (v <= 0.02) return;
    const seq = (notes, step, opts) => notes.forEach((f, i) => this.tone(f, opts.dur, { ...opts, at: i * step }));
    switch (name) {
      case 'coin': this.tone(988, 0.09, { type: 'square', vol: 0.07 }); this.tone(1480, 0.16, { type: 'square', vol: 0.07, at: 0.07 }); break;
      case 'open': seq([523, 659, 784, 1047], 0.1, { type: 'triangle', vol: 0.18, dur: 0.3 }); break;
      case 'hurt': this.noise(0.2, { vol: 0.35, freq: 700 }); this.tone(180, 0.28, { type: 'sawtooth', vol: 0.12, to: 70 }); break;
      case 'spikes': this.noise(0.12, { vol: 0.25 * v, freq: 3200, q: 2 }); break;
      case 'click': this.tone(1400, 0.04, { type: 'square', vol: 0.05 * v }); break;
      case 'fire': this.tone(720, 0.3, { type: 'sawtooth', vol: 0.09 * v, to: 180 }); break;
      case 'charge': this.tone(260, SIGHT.charge, { vol: 0.12 * v, to: 900 }); break;
      case 'alert': this.tone(880, 0.09, { type: 'square', vol: 0.07 * v }); this.tone(660, 0.12, { type: 'square', vol: 0.07 * v, at: 0.1 }); break;
      case 'dash': this.noise(0.22, { vol: 0.18, freq: 1800, q: 0.6 }); break;
      case 'dodge': this.tone(1200, 0.14, { vol: 0.1, to: 1900 }); break;
      case 'potion': seq([520, 700, 900], 0.06, { vol: 0.12, dur: 0.12 }); break;
      case 'win': seq([523, 659, 784, 1047, 1319], 0.12, { type: 'triangle', vol: 0.18, dur: 0.36 }); break;
      case 'lose': seq([440, 370, 311, 220], 0.16, { type: 'triangle', vol: 0.18, dur: 0.4 }); break;
      case 'throw': this.noise(0.14, { vol: 0.12, freq: 900, q: 0.7 }); break;
      case 'pebble': this.tone(1900, 0.05, { type: 'triangle', vol: 0.2 * v }); this.tone(1500, 0.05, { type: 'triangle', vol: 0.14 * v, at: 0.09 }); this.tone(1700, 0.04, { type: 'triangle', vol: 0.09 * v, at: 0.16 }); break;
      case 'way': seq([740, 880, 1109], 0.07, { vol: 0.09, dur: 0.18 }); break;
      case 'star': this.tone(1047 * 2 ** ((dist || 0) / 4), 0.22, { type: 'triangle', vol: 0.14 }); break;
      case 'ui': this.tone(660, 0.05, { type: 'triangle', vol: 0.08 }); break;
      default: break;
    }
  },
};
export function setMuted(muted) {
  progress.muted = muted;
  saveProgress();
  if (sound.out) sound.out.gain.value = muted ? 0 : 0.45;
  const b = $('btnSound');
  b.textContent = muted ? 'Sound off' : 'Sound on';
  b.setAttribute('aria-pressed', String(!muted));
}
