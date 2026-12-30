import { Settings } from '../core/Settings.js';

// Trilha sonora 100% procedural (Web Audio API) com agendador lookahead (timing firme).
// Modos: 'normal' (pulso espacial sutil) e 'boss' (música épica cyber-orquestral).
// Cada boss pode usar uma tonalidade diferente (variant 0, 1, 2).
const midiHz = (m) => 440 * Math.pow(2, (m - 69) / 12);

// Progressão épica (semitons relativos à tônica): Dm - Bb - Gm - A  /  Dm - C - Bb - A
const BOSS_ROOTS = [50, 52, 53, 47]; // D3, E3, F3, B2 (Ultimate sombrio e épico!)
const BOSS_CHORDS = [
  [0, 3, 7],   // i   (Dm)
  [-4, 0, 3],  // bVI (Bb)
  [-7, -4, 0], // iv  (Gm)
  [-5, -1, 2], // V   (A)
  [0, 3, 7],   // i   (Dm)
  [-2, 2, 5],  // bVII(C)
  [-4, 0, 3],  // bVI (Bb)
  [-5, -1, 2], // V   (A)
];

// Melodia épica (em semicolcheias, 16 passos por compasso; null = pausa).
const BOSS_LEAD = [
  [12, 12, null, 12, 15, null, 14, 12, 10, null, 12, null, 7, null, null, null],
  [8, null, 8, 12, 15, null, 14, 12, 15, null, 14, null, 12, null, 10, null],
  [7, null, 10, null, 14, null, 12, 10, 7, null, 10, 12, 14, null, null, null],
  [14, null, 13, 14, 17, null, 16, 14, 13, null, 9, null, 7, null, 9, 10],
  [12, 12, null, 15, 19, null, 17, 15, 14, null, 12, null, 15, null, 14, 12],
  [10, null, 14, null, 17, null, 15, 14, 10, null, 12, 14, 15, null, null, null],
  [15, null, 14, 12, 15, null, 14, 12, 8, null, 12, null, 15, null, 17, 15],
  [14, 13, 14, 16, 17, null, 16, 14, 13, null, 14, 16, 17, null, 19, null],
];

// Arpejo atmosférico da fase normal (mais calmo).
const NORM_CHORDS = [
  [0, 3, 7, 12],
  [-4, 0, 3, 7],
  [-2, 2, 5, 10],
  [-5, -1, 2, 7],
];

export class Music {
  constructor(engine) {
    this.e = engine;
    this.gain = null;
    this.mode = null;       // null | 'normal' | 'boss'
    this.variant = 0;       // 0, 1, 2 (boss)
    this.intensity = 1;     // 1 = fase 1, 2 = fase 2 (mais rápida/brilhante)
    this.paused = false;
    this.step = 0;
    this.nextTime = 0;
    this._timer = null;
  }

  _ensureBus() {
    if (!this.e.ready) return false;
    if (!this.gain) {
      this.gain = this.e.ctx.createGain();
      this.gain.gain.value = 0.0001;
      this.gain.connect(this.e.master);
    }
    return true;
  }

  play(mode, variant = 0) {
    if (this.mode === mode && this.variant === variant && this._timer) return;
    this.mode = mode;
    this.variant = variant;
    this.intensity = 1;
    this.step = 0;
    if (this.e.ready) this.nextTime = this.e.ctx.currentTime + 0.05;
    if (!this._timer) this._timer = setInterval(() => this._tick(), 45);
    this._applyGain();
  }

  setIntensity(level) {
    this.intensity = level;
    this._applyGain();
  }

  setPaused(p) {
    this.paused = p;
    this._applyGain();
  }

  stop() {
    this.mode = null;
    this._applyGain();
  }

  refresh() { this._applyGain(); }

  _applyGain() {
    if (!this.gain || !this.e.ctx) return;
    const on = this.mode && !this.paused && Settings.get('music');
    const target = !on ? 0.0001 : this.mode === 'boss' ? 0.5 : 0.24;
    this.gain.gain.setTargetAtTime(target, this.e.ctx.currentTime, 0.18);
  }

  _bpm() {
    if (this.mode === 'boss') {
      if (this.variant >= 3) return this.intensity >= 2 ? 156 : 148;
      return this.intensity >= 2 ? 148 : 138;
    }
    return 118;
  }

  _tick() {
    if (!this.mode || this.paused || !Settings.get('music')) return;
    if (!this._ensureBus()) return;
    const c = this.e.ctx;
    this._applyGain();
    if (this.nextTime < c.currentTime - 0.1) this.nextTime = c.currentTime + 0.04;
    const stepDur = 60 / this._bpm() / 4; // semicolcheia
    while (this.nextTime < c.currentTime + 0.15) {
      if (this.mode === 'boss') this._bossStep(this.step, this.nextTime, stepDur);
      else this._normalStep(this.step, this.nextTime, stepDur);
      this.nextTime += stepDur;
      this.step++;
    }
  }

  // ---- Instrumentos ----
  _osc(t, freq, dur, { type = 'sawtooth', vol = 0.1, cutoff = 1800, q = 1, attack = 0.01, slide = 0 } = {}) {
    const c = this.e.ctx;
    const o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t + dur);
    f.type = 'lowpass'; f.frequency.setValueAtTime(cutoff, t); f.Q.value = q;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f); f.connect(g); g.connect(this.gain);
    o.start(t); o.stop(t + dur + 0.04);
  }

  _kick(t, vol = 0.55) {
    this._osc(t, 155, 0.22, { type: 'sine', vol, cutoff: 400, attack: 0.003, slide: 38 });
    this._osc(t, 320, 0.03, { type: 'triangle', vol: vol * 0.25, cutoff: 1200, attack: 0.001, slide: 90 });
  }

  _noiseHit(t, dur, vol, type, f0, f1) {
    const c = this.e.ctx;
    const s = c.createBufferSource(); s.buffer = this.e.noise;
    const f = c.createBiquadFilter(); f.type = type;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(60, f1), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.gain);
    s.start(t, Math.random() * 1.2, dur + 0.04);
  }

  _snare(t, vol = 0.22) {
    this._noiseHit(t, 0.16, vol, 'bandpass', 2400, 900);
    this._osc(t, 210, 0.09, { type: 'triangle', vol: vol * 0.5, cutoff: 800, attack: 0.002, slide: 110 });
  }

  _hat(t, vol = 0.06, open = false) {
    this._noiseHit(t, open ? 0.12 : 0.04, vol, 'highpass', 7500, 9500);
  }

  _pad(t, notes, dur, cutoff) {
    for (const m of notes) {
      const f = midiHz(m);
      this._osc(t, f * 0.996, dur, { type: 'sawtooth', vol: 0.055, cutoff, attack: 0.08 });
      this._osc(t, f * 1.004, dur, { type: 'sawtooth', vol: 0.055, cutoff, attack: 0.08 });
    }
  }

  // ---- Sequência ÉPICA do Boss ----
  _bossStep(step, t, d) {
    const bar = Math.floor(step / 16) % BOSS_CHORDS.length;
    const s = step % 16;
    const root = BOSS_ROOTS[this.variant % BOSS_ROOTS.length];
    const chord = BOSS_CHORDS[bar];
    const hot = this.intensity >= 2;

    // Kick marcante (estilo cyber-orchestral pesado)
    if (s === 0 || s === 6 || s === 8 || (hot && (s === 3 || s === 14)) || (!hot && s === 12)) this._kick(t, hot ? 0.58 : 0.5);
    // Snare forte no 2 e 4 (+ rufos no fim da frase)
    if (s === 4 || s === 12 || (bar % 4 === 3 && (s === 14 || s === 15))) this._snare(t, s >= 14 ? 0.18 : 0.25);
    // Hi-hat em semicolcheias
    this._hat(t, s % 4 === 2 ? 0.09 : 0.04, s === 14 && hot);

    // Baixo ostinato pulsante em oitavas (D2/D3)
    const bassRoot = root - 12 + chord[0];
    const oct = s % 4 === 2 ? 12 : s % 8 === 7 ? 7 : 0;
    const bassAccent = s % 4 === 0 ? 0.2 : 0.14;
    this._osc(t, midiHz(bassRoot + oct), d * 0.85, { type: 'sawtooth', vol: bassAccent, cutoff: hot ? 980 : 640, q: 2.5, attack: 0.005 });

    // Pad orquestral sombrio (1 acorde por compasso)
    if (s === 0) {
      this._pad(t, chord.map((n) => root + n), d * 16.5, hot ? 1600 : 1000);
    }

    // Arpejo dramático de apoio (entra na fase 2)
    if (hot && s % 2 === 0) {
      const n = root + 12 + chord[(s / 2) % chord.length];
      this._osc(t, midiHz(n), d * 1.4, { type: 'square', vol: 0.045, cutoff: 2600, attack: 0.006 });
    }

    // Tema principal (Brass / Lead épico)
    const leadNote = BOSS_LEAD[bar][s];
    if (leadNote !== null) {
      const f = midiHz(root + leadNote);
      const dur = d * (hot ? 2.2 : 2.5);
      this._osc(t, f, dur, { type: 'sawtooth', vol: 0.11, cutoff: hot ? 3400 : 2500, q: 1.5, attack: 0.012 });
      this._osc(t, f * 1.005, dur, { type: 'square', vol: 0.045, cutoff: 2200, attack: 0.018 });
      if (hot) this._osc(t, f * 0.5, dur, { type: 'sawtooth', vol: 0.07, cutoff: 1400, attack: 0.015 }); // dobra em oitava grave
    }
  }

  // ---- Sequência espacial leve das fases normais ----
  _normalStep(step, t, d) {
    const bar = Math.floor(step / 16) % NORM_CHORDS.length;
    const s = step % 16;
    const root = 50; // D3
    const chord = NORM_CHORDS[bar];

    if (s === 0 || s === 8) this._kick(t, 0.28);
    if (s % 4 === 2) this._hat(t, 0.025);
    if (s % 4 === 0) {
      this._osc(t, midiHz(root - 12 + chord[0]), d * 3.5, { type: 'triangle', vol: 0.13, cutoff: 420, attack: 0.02 });
    }
    if (s % 2 === 0) {
      const idx = (s / 2) % chord.length;
      const note = root + 12 + chord[idx];
      this._osc(t, midiHz(note), d * 1.7, { type: 'sine', vol: 0.045, cutoff: 1800, attack: 0.01 });
    }
    if (s === 0) this._pad(t, chord.slice(0, 3).map((n) => root + n), d * 16, 650);
  }
}
