// Banana Surf Game — fully synthesised audio. No sample files: layered noise,
// filters, oscillators and envelopes built with the Web Audio API.

const PAD_NOTES = {
  cove: [130.81, 196.0, 329.63, 392.0],
  reactor: [65.41, 98.0, 130.81, 155.56],
  orbital: [110.0, 164.81, 246.94, 329.63],
  cirrus: [123.47, 185.0, 277.18, 369.99],
  zenith: [98.0, 146.83, 220.0, 293.66],
  glacier: [146.83, 220.0, 329.63, 440.0],
  sakura: [174.61, 261.63, 349.23, 440.0],
  solar: [164.81, 246.94, 329.63, 493.88],
  violet: [103.83, 155.56, 246.94, 311.13],
  mint: [138.59, 207.65, 311.13, 415.3],
  ember: [82.41, 123.47, 185.0, 246.94],
  aurora: [130.81, 196.0, 293.66, 440.0],
  storm: [73.42, 110.0, 164.81, 220.0],
  opal: [155.56, 233.08, 349.23, 466.16],
  cosmic: [87.31, 130.81, 207.65, 311.13],
  midnight: [65.41, 98.0, 146.83, 196.0],
  nebula: [110.0, 164.81, 246.94, 369.99],
  eclipse: [73.42, 110.0, 174.61, 261.63],
};

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.muted = false;
    this.volumes = { master: 0.8, sfx: 0.85, ambient: 0.65 };
    this.theme = 'cove';
    this.stepFlip = false;
    this._surfTarget = 0;
  }

  init() {
    if (this.ctx) { this.ctx.resume?.().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
      this._build();
      this.ready = true;
    } catch (err) {
      console.warn('[audio] init failed', err);
      this.ctx = null;
    }
  }

  resume() { this.ctx?.resume?.().catch(() => {}); }

  setVolumes(v) {
    Object.assign(this.volumes, v);
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    const m = this.muted ? 0 : this.volumes.master;
    this.master.gain.setTargetAtTime(m, t, 0.03);
    this.sfx.gain.setTargetAtTime(this.volumes.sfx, t, 0.03);
    this.amb.gain.setTargetAtTime(this.volumes.ambient, t, 0.03);
  }

  setMuted(m) {
    this.muted = m;
    this.setVolumes(this.volumes);
  }

  setTheme(theme) {
    this.theme = theme;
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    const notes = PAD_NOTES[theme] || PAD_NOTES.cove;
    this.padOscs.forEach((osc, i) => osc.frequency.setTargetAtTime(notes[i % notes.length], t, 0.6));
    this.padFilter.frequency.setTargetAtTime(theme === 'reactor' ? 320 : theme === 'orbital' ? 640 : 520, t, 0.5);
    this.oceanGain.gain.setTargetAtTime(theme === 'orbital' ? 0.032 : theme === 'reactor' ? 0.05 : 0.075, t, 0.5);
  }

  _noiseBuffer(seconds = 2.2) {
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  _build() {
    const c = this.ctx;
    this.master = c.createGain();
    this.master.gain.value = this.volumes.master;
    this.master.connect(c.destination);
    this.sfx = c.createGain(); this.sfx.gain.value = this.volumes.sfx; this.sfx.connect(this.master);
    this.amb = c.createGain(); this.amb.gain.value = this.volumes.ambient; this.amb.connect(this.master);
    this.noise = this._noiseBuffer(2.4);

    // ── Ocean / wind / pad bed ──────────────────────────────────────────────
    const loopNoise = (filterType, freq, q, gainVal, detune = 0) => {
      const src = c.createBufferSource(); src.buffer = this.noise; src.loop = true; src.playbackRate.value = 1 + detune;
      const f = c.createBiquadFilter(); f.type = filterType; f.frequency.value = freq; f.Q.value = q;
      const g = c.createGain(); g.gain.value = gainVal;
      src.connect(f).connect(g); g.connect(this.amb);
      src.start();
      return { src, f, g };
    };
    const ocean = loopNoise('lowpass', 430, 0.6, 0.07);
    this.oceanGain = ocean.g;
    const lfo1 = c.createOscillator(); lfo1.frequency.value = 0.1;
    const lfo1g = c.createGain(); lfo1g.gain.value = 0.032;
    lfo1.connect(lfo1g).connect(ocean.g.gain); lfo1.start();
    const lfo2 = c.createOscillator(); lfo2.frequency.value = 0.17;
    const lfo2g = c.createGain(); lfo2g.gain.value = 110;
    lfo2.connect(lfo2g).connect(ocean.f.frequency); lfo2.start();

    const wind = loopNoise('bandpass', 640, 0.5, 0.022, 0.07);
    this.windGain = wind.g;
    const lfo3 = c.createOscillator(); lfo3.frequency.value = 0.063;
    const lfo3g = c.createGain(); lfo3g.gain.value = 0.013;
    lfo3.connect(lfo3g).connect(wind.g.gain); lfo3.start();
    const lfo4 = c.createOscillator(); lfo4.frequency.value = 0.041;
    const lfo4g = c.createGain(); lfo4g.gain.value = 190;
    lfo4.connect(lfo4g).connect(wind.f.frequency); lfo4.start();

    // Ambient synth pad (four detuned oscillators into a low-pass)
    this.padFilter = c.createBiquadFilter(); this.padFilter.type = 'lowpass'; this.padFilter.frequency.value = 520; this.padFilter.Q.value = 0.7;
    this.padGain = c.createGain(); this.padGain.gain.value = 0.0;
    this.padGain.gain.setTargetAtTime(0.035, c.currentTime, 2.0);
    this.padFilter.connect(this.padGain).connect(this.amb);
    this.padOscs = [];
    const notes = PAD_NOTES.cove;
    for (let i = 0; i < 4; i++) {
      const osc = c.createOscillator();
      osc.type = i % 2 ? 'triangle' : 'sawtooth';
      osc.frequency.value = notes[i];
      osc.detune.value = (i - 1.5) * 7;
      const g = c.createGain(); g.gain.value = i % 2 ? 0.5 : 0.22;
      osc.connect(g).connect(this.padFilter);
      osc.start();
      this.padOscs.push(osc);
    }
    const padLfo = c.createOscillator(); padLfo.frequency.value = 0.07;
    const padLfoG = c.createGain(); padLfoG.gain.value = 0.012;
    padLfo.connect(padLfoG).connect(this.padGain.gain); padLfo.start();

    // ── Surf glide layer ────────────────────────────────────────────────────
    const surfSrc = c.createBufferSource(); surfSrc.buffer = this.noise; surfSrc.loop = true; surfSrc.playbackRate.value = 0.93;
    this.surfFilter = c.createBiquadFilter(); this.surfFilter.type = 'bandpass'; this.surfFilter.frequency.value = 760; this.surfFilter.Q.value = 0.72;
    this.surfGain = c.createGain(); this.surfGain.gain.value = 0;
    surfSrc.connect(this.surfFilter).connect(this.surfGain).connect(this.sfx); surfSrc.start();

    const hissSrc = c.createBufferSource(); hissSrc.buffer = this.noise; hissSrc.loop = true; hissSrc.playbackRate.value = 1.37;
    const hissFilter = c.createBiquadFilter(); hissFilter.type = 'highpass'; hissFilter.frequency.value = 2600;
    this.hissGain = c.createGain(); this.hissGain.gain.value = 0;
    hissSrc.connect(hissFilter).connect(this.hissGain).connect(this.sfx); hissSrc.start();

    // Air rush when flying fast (not on ramp)
    const rushSrc = c.createBufferSource(); rushSrc.buffer = this.noise; rushSrc.loop = true; rushSrc.playbackRate.value = 1.11;
    const rushFilter = c.createBiquadFilter(); rushFilter.type = 'bandpass'; rushFilter.frequency.value = 1150; rushFilter.Q.value = 0.45;
    this.rushGain = c.createGain(); this.rushGain.gain.value = 0;
    rushSrc.connect(rushFilter).connect(this.rushGain).connect(this.sfx); rushSrc.start();

    this.setTheme(this.theme);
  }

  /** Called every frame. */
  update(dt, state) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    const active = !!state.active;
    const speed = state.speed || 0;
    const sf = Math.max(0, Math.min(1, speed / 1700));
    const ramp = active && state.onRamp;
    const air = active && !state.onGround && !state.onRamp;
    this.surfGain.gain.setTargetAtTime(ramp ? 0.055 + sf * 0.24 : 0, t, ramp ? 0.07 : 0.12);
    this.hissGain.gain.setTargetAtTime(ramp ? 0.012 + sf * 0.055 : 0, t, 0.1);
    this.surfFilter.frequency.setTargetAtTime(620 + sf * 1250, t, 0.12);
    this.rushGain.gain.setTargetAtTime(air ? Math.max(0, (speed - 320) / 1800) * 0.24 : 0, t, 0.12);
    this.windGain.gain.setTargetAtTime(0.02 + (active ? sf * 0.03 : 0), t, 0.3);
  }

  // ── Synth primitives ──────────────────────────────────────────────────────
  _tone({ freq = 440, endFreq = null, dur = 0.2, gain = 0.15, type = 'sine', delay = 0, attack = 0.008, lowpass = null }) {
    if (!this.ready) return;
    const c = this.ctx, t0 = c.currentTime + delay;
    const osc = c.createOscillator(); osc.type = type; osc.frequency.setValueAtTime(freq, t0);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    let node = osc;
    if (lowpass) {
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lowpass;
      node.connect(f); node = f;
    }
    node.connect(g).connect(this.sfx);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }

  _noise({ dur = 0.15, gain = 0.2, type = 'bandpass', freq = 800, endFreq = null, q = 0.9, delay = 0, attack = 0.005, rate = 1 }) {
    if (!this.ready) return;
    const c = this.ctx, t0 = c.currentTime + delay;
    const src = c.createBufferSource(); src.buffer = this.noise; src.loop = true; src.playbackRate.value = rate;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t0); f.Q.value = q;
    if (endFreq) f.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f).connect(g).connect(this.sfx);
    src.start(t0, Math.random() * 1.5); src.stop(t0 + dur + 0.05);
  }

  // ── Game sounds ───────────────────────────────────────────────────────────
  ui() { this._tone({ freq: 520, endFreq: 660, dur: 0.06, gain: 0.055, type: 'square', lowpass: 1800 }); }
  uiHover() { this._tone({ freq: 880, dur: 0.035, gain: 0.022, type: 'triangle' }); }

  footstep(onRamp = false, speed = 250) {
    this.stepFlip = !this.stepFlip;
    const base = onRamp ? 230 : 170;
    const f = base + (this.stepFlip ? 18 : 0) + Math.random() * 26;
    this._noise({ dur: 0.085, gain: 0.16 + Math.min(speed, 500) * 0.00012, type: 'bandpass', freq: f, q: 1.2, rate: 0.82 + Math.random() * 0.2 });
    this._tone({ freq: f * 0.52, endFreq: f * 0.34, dur: 0.07, gain: 0.1, type: 'sine' });
  }

  jump() {
    this._noise({ dur: 0.16, gain: 0.11, type: 'bandpass', freq: 700, endFreq: 1900, q: 0.8, rate: 1.1 });
    this._tone({ freq: 180, endFreq: 260, dur: 0.12, gain: 0.06, type: 'triangle' });
  }

  land(strength = 1) {
    const s = Math.min(1.4, 0.4 + strength);
    this._tone({ freq: 130, endFreq: 46, dur: 0.2, gain: 0.24 * s, type: 'sine' });
    this._noise({ dur: 0.13, gain: 0.16 * s, type: 'lowpass', freq: 420, q: 0.6, rate: 0.8 });
  }

  fall() {
    this._tone({ freq: 420, endFreq: 70, dur: 0.5, gain: 0.16, type: 'sawtooth', lowpass: 900 });
    this._noise({ dur: 0.5, gain: 0.12, type: 'bandpass', freq: 1400, endFreq: 220, q: 0.7 });
  }

  respawn() {
    this._tone({ freq: 220, endFreq: 780, dur: 0.32, gain: 0.11, type: 'triangle' });
    this._tone({ freq: 440, endFreq: 1560, dur: 0.28, gain: 0.05, type: 'sine', delay: 0.05 });
  }

  start() {
    this._tone({ freq: 660, dur: 0.1, gain: 0.11, type: 'triangle' });
    this._tone({ freq: 990, dur: 0.22, gain: 0.12, type: 'triangle', delay: 0.1 });
  }

  split() {
    this._tone({ freq: 880, dur: 0.26, gain: 0.11, type: 'triangle' });
    this._tone({ freq: 1318.5, dur: 0.4, gain: 0.11, type: 'triangle', delay: 0.075 });
    this._tone({ freq: 1760, dur: 0.32, gain: 0.045, type: 'sine', delay: 0.13 });
  }

  finish() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
    notes.forEach((f, i) => {
      this._tone({ freq: f, dur: 0.75, gain: 0.13, type: 'triangle', delay: i * 0.075, attack: 0.012 });
      this._tone({ freq: f * 0.5, dur: 0.6, gain: 0.055, type: 'sine', delay: i * 0.075 });
    });
    this._tone({ freq: 130.81, dur: 1.5, gain: 0.22, type: 'triangle', delay: 0.0, attack: 0.03 });
    this._tone({ freq: 196.0, dur: 1.5, gain: 0.14, type: 'sine', delay: 0.0, attack: 0.03 });
    this._noise({ dur: 1.1, gain: 0.05, type: 'highpass', freq: 5200, delay: 0.35, attack: 0.12 });
  }

  record() {
    [1567.98, 2093.0, 2637.02].forEach((f, i) => this._tone({ freq: f, dur: 0.5, gain: 0.07, type: 'sine', delay: 0.55 + i * 0.07 }));
  }

  slash() {
    this._noise({ dur: 0.34, gain: 0.17, type: 'bandpass', freq: 1900, endFreq: 420, q: 1.15, rate: 1.4 });
    this._tone({ freq: 2400, endFreq: 1600, dur: 0.16, gain: 0.035, type: 'sine' });
  }

  pad() {
    this._tone({ freq: 170, endFreq: 560, dur: 0.36, gain: 0.2, type: 'sine' });
    this._tone({ freq: 340, endFreq: 980, dur: 0.28, gain: 0.1, type: 'triangle', delay: 0.03 });
    this._noise({ dur: 0.24, gain: 0.1, type: 'bandpass', freq: 850, endFreq: 2500, q: 0.7, rate: 1.15 });
  }

  peel() {
    this._noise({ dur: 0.16, gain: 0.12, type: 'bandpass', freq: 720, endFreq: 2000, q: 2.2, rate: 1.3 });
    this._noise({ dur: 0.13, gain: 0.1, type: 'bandpass', freq: 1500, endFreq: 620, q: 3.0, delay: 0.13, rate: 1.1 });
    this._tone({ freq: 420, endFreq: 780, dur: 0.17, gain: 0.09, type: 'triangle', delay: 0.05 });
  }

  toss() {
    this._noise({ dur: 0.36, gain: 0.11, type: 'bandpass', freq: 480, endFreq: 2300, q: 0.8, rate: 1.2 });
    this._tone({ freq: 260, endFreq: 660, dur: 0.3, gain: 0.1, type: 'triangle' });
    this._noise({ dur: 0.12, gain: 0.14, type: 'lowpass', freq: 520, q: 0.7, delay: 0.78, rate: 0.8 });
    this._tone({ freq: 760, endFreq: 470, dur: 0.2, gain: 0.09, type: 'sine', delay: 0.8 });
  }

  balance() {
    this._tone({ freq: 420, endFreq: 780, dur: 0.2, gain: 0.1, type: 'triangle' });
    this._tone({ freq: 780, endFreq: 520, dur: 0.24, gain: 0.08, type: 'sine', delay: 0.18 });
    this._tone({ freq: 990, dur: 0.12, gain: 0.04, type: 'triangle', delay: 0.36 });
  }

  flip() {
    this._noise({ dur: 0.34, gain: 0.12, type: 'bandpass', freq: 420, endFreq: 2100, q: 0.85, rate: 1.3 });
    this._tone({ freq: 520, endFreq: 820, dur: 0.22, gain: 0.085, type: 'triangle' });
    this._tone({ freq: 820, endFreq: 500, dur: 0.26, gain: 0.075, type: 'sine', delay: 0.22 });
  }

  shimmy() {
    for (let i = 0; i < 4; i++) {
      this._noise({ dur: 0.07, gain: 0.085, type: 'bandpass', freq: 1300 + i * 190, endFreq: 900 + i * 130, q: 2.4, delay: i * 0.085, rate: 1.25 });
    }
    this._tone({ freq: 720, endFreq: 960, dur: 0.34, gain: 0.045, type: 'sine', delay: 0.04 });
  }

  chop() {
    this._noise({ dur: 0.22, gain: 0.15, type: 'highpass', freq: 1700, endFreq: 650, q: 1.0, rate: 1.5 });
    this._tone({ freq: 1500, endFreq: 860, dur: 0.16, gain: 0.065, type: 'square', lowpass: 2600 });
    this._noise({ dur: 0.1, gain: 0.1, type: 'lowpass', freq: 430, q: 0.8, delay: 0.15, rate: 0.8 });
  }

  rocket() {
    this._noise({ dur: 0.5, gain: 0.13, type: 'bandpass', freq: 520, endFreq: 2600, q: 0.9, rate: 1.35 });
    this._tone({ freq: 220, endFreq: 880, dur: 0.38, gain: 0.1, type: 'sawtooth', lowpass: 1500 });
    this._tone({ freq: 880, endFreq: 1320, dur: 0.22, gain: 0.06, type: 'triangle', delay: 0.24 });
    this._noise({ dur: 0.2, gain: 0.08, type: 'highpass', freq: 2400, delay: 0.3, rate: 1.2 });
  }

  combo(level = 1) {
    const notes = level >= 2 ? [659.25, 783.99, 987.77, 1318.51] : [587.33, 739.99, 880];
    notes.forEach((f, i) => this._tone({ freq: f, dur: 0.26, gain: 0.062, type: 'triangle', delay: i * 0.07 }));
    this._noise({ dur: 0.3, gain: 0.05, type: 'highpass', freq: 4200, delay: 0.05 });
  }

  styleMax() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this._tone({ freq: f, dur: 0.34, gain: 0.055, type: 'sine', delay: i * 0.06 }));
  }

  spam() {
    this._tone({ freq: 240, endFreq: 110, dur: 0.24, gain: 0.13, type: 'square', lowpass: 900 });
    this._tone({ freq: 170, endFreq: 85, dur: 0.26, gain: 0.1, type: 'sawtooth', lowpass: 650, delay: 0.08 });
    this._noise({ dur: 0.14, gain: 0.07, type: 'lowpass', freq: 380, q: 0.8, rate: 0.75 });
  }

  error() {
    this._tone({ freq: 200, endFreq: 140, dur: 0.2, gain: 0.12, type: 'square', lowpass: 800 });
  }
}

export const audio = new AudioEngine();
