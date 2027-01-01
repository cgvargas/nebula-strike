import { rand } from '../core/Math.js';

// Efeitos sonoros 100% procedurais. Reage a eventos do jogo (game.events):
//   playerFire, enemyHit, enemyKilled {size}, playerHit
// Etapas futuras adicionam: tractorBeam, dockFanfare, shieldHit etc. como novos métodos + eventos.
export class Sfx {
  constructor(engine, events) {
    this.e = engine;
    events.on('playerFire', () => this.laser());
    events.on('enemyHit', () => this.hit());
    events.on('enemyKilled', (d) => this.explosion(d?.size ?? 1));
    events.on('playerHit', () => this.playerHit());
    events.on('shieldHit', () => this.shieldHit());
    events.on('enemyFire', () => this.enemyLaser());
    events.on('beamOn', () => this.beamOn());
    events.on('beamOff', () => this.beamOff());
    events.on('captured', () => this.captured());
    events.on('rescued', () => this.rescued());
    events.on('dockStart', () => this.dockFanfare());
    events.on('perfect', () => this.dockFanfare());
    events.on('missileLaunch', () => this.missileLaunch());
    events.on('missileHit', () => this.missileHit());
    events.on('missileReady', () => this.missileReady());
    events.on('bossAlert', () => this.bossAlert());
    events.on('bossPhase', () => this.bossPhase());
    events.on('bossDefeated', () => this.bossDefeated());
    events.on('laserOn', () => this.laserBeamOn());
    events.on('laserOff', () => this.laserBeamOff());
    events.on('ultimateAlert', () => this.ultimateAlert());
    events.on('ultimateRetreat', () => this.ultimateRetreat());
    events.on('fireworkLaunch', () => this.fireworkLaunch());
    events.on('fireworkBoom', () => this.fireworkBoom());
    this.hum = null;
    this.laserNode = null;
  }

  // Oscilador com varredura exponencial de frequência.
  tone({ type = 'sine', f0, f1 = f0, dur = 0.2, vol = 0.2, cutoff = 0, delay = 0 }) {
    const a = this.e; if (!a.ready) return;
    const c = a.ctx, t = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    if (cutoff) {
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff;
      o.connect(f); f.connect(g);
    } else o.connect(g);
    g.connect(a.master);
    o.start(t); o.stop(t + dur + 0.03);
  }

  // Ruído filtrado com varredura de corte.
  noise({ dur = 0.3, vol = 0.3, type = 'lowpass', f0 = 2000, f1 = 200, q = 1, delay = 0 }) {
    const a = this.e; if (!a.ready) return;
    const c = a.ctx, t = c.currentTime + delay;
    const s = c.createBufferSource(); s.buffer = a.noise;
    const f = c.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(a.master);
    s.start(t, rand(0, 1.5), dur + 0.05);
  }

  laser() {
    const j = rand(0.95, 1.05);
    this.tone({ type: 'sawtooth', f0: 1900 * j, f1: 420, dur: 0.13, vol: 0.05, cutoff: 3500 });
    this.tone({ type: 'sine', f0: 1000 * j, f1: 220, dur: 0.15, vol: 0.07 });
  }

  hit() {
    this.noise({ dur: 0.07, vol: 0.12, type: 'highpass', f0: 3000, f1: 6000 });
    this.tone({ type: 'triangle', f0: 380, f1: 180, dur: 0.07, vol: 0.08 });
  }

  explosion(size = 1) {
    const d = 0.45 + 0.4 * size, v = Math.min(0.55, 0.28 + 0.15 * size);
    this.noise({ dur: d, vol: v, type: 'lowpass', f0: 2200, f1: 70, q: 0.7 });          // corpo grave de ruído
    this.tone({ type: 'sine', f0: 130, f1: 28, dur: d + 0.15, vol: v });                // pancada subgrave
    this.noise({ dur: 0.18, vol: 0.14, type: 'highpass', f0: 2500, f1: 8000 });         // estalo metálico
  }

  // impacto em escudo: "ping" metálico + estalo de energia
  shieldHit() {
    this.tone({ type: 'sine', f0: 1500, f1: 800, dur: 0.25, vol: 0.12 });
    this.tone({ type: 'square', f0: 700, f1: 300, dur: 0.12, vol: 0.05, cutoff: 2500 });
    this.noise({ dur: 0.15, vol: 0.15, type: 'bandpass', f0: 4000, f1: 1500, q: 3 });
  }

  enemyLaser() {
    this.tone({ type: 'square', f0: 620, f1: 180, dur: 0.18, vol: 0.04, cutoff: 1800 });
  }

  // Zumbido do raio trator: serras levemente desafinadas, filtro modulado por LFO e varredura oscilante.
  beamOn() {
    const a = this.e; if (!a.ready || this.hum) return;
    const c = a.ctx, t = c.currentTime;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 0.4);
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700; f.Q.value = 6;
    const o1 = c.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 92;
    const o2 = c.createOscillator(); o2.type = 'square'; o2.frequency.value = 95.5;
    const lfo = c.createOscillator(); lfo.frequency.value = 7;
    const lg = c.createGain(); lg.gain.value = 450; lfo.connect(lg); lg.connect(f.frequency);
    const sw = c.createOscillator(); sw.type = 'sine'; sw.frequency.value = 420;
    const lfo2 = c.createOscillator(); lfo2.frequency.value = 0.9;
    const l2 = c.createGain(); l2.gain.value = 260; lfo2.connect(l2); l2.connect(sw.frequency);
    const sg = c.createGain(); sg.gain.value = 0.45;
    o1.connect(f); o2.connect(f); f.connect(g); sw.connect(sg); sg.connect(g); g.connect(a.master);
    const nodes = [o1, o2, lfo, sw, lfo2];
    nodes.forEach((n) => n.start(t));
    this.hum = { g, nodes };
  }

  beamOff() {
    if (!this.hum) return;
    const { g, nodes } = this.hum, c = this.e.ctx, t = c.currentTime;
    g.gain.cancelScheduledValues(t);
    g.gain.setTargetAtTime(0.0001, t, 0.08);
    nodes.forEach((n) => n.stop(t + 0.5));
    this.hum = null;
  }

  captured() {
    this.tone({ type: 'sine', f0: 1300, f1: 120, dur: 1.0, vol: 0.16 });
    this.tone({ type: 'sawtooth', f0: 640, f1: 60, dur: 0.9, vol: 0.08, cutoff: 1500 });
    this.noise({ dur: 0.7, vol: 0.2, type: 'bandpass', f0: 3000, f1: 300, q: 2 });
  }

  rescued() {
    this.tone({ type: 'sine', f0: 400, f1: 1800, dur: 0.5, vol: 0.12 });
    this.noise({ dur: 0.3, vol: 0.12, type: 'highpass', f0: 4000, f1: 9000 });
  }

  // Fanfarra de acoplagem da nave dupla: arpejo ascendente + acorde final.
  dockFanfare() {
    [523.25, 659.25, 783.99, 1046.5].forEach((n, i) => {
      this.tone({ type: 'square', f0: n, f1: n * 0.995, dur: 0.22, vol: 0.06, cutoff: 3200, delay: i * 0.11 });
    });
    [523.25, 659.25, 783.99, 1046.5].forEach((n) => {
      this.tone({ type: 'triangle', f0: n, f1: n, dur: 0.8, vol: 0.07, delay: 0.46 });
    });
    this.noise({ dur: 0.5, vol: 0.1, type: 'highpass', f0: 5000, f1: 10000, delay: 0.46 });
  }

  missileLaunch() {
    this.noise({ dur: 0.55, vol: 0.2, type: 'bandpass', f0: 500, f1: 2800, q: 1.4 });
    this.tone({ type: 'sawtooth', f0: 160, f1: 540, dur: 0.45, vol: 0.07, cutoff: 1600 });
  }

  missileHit() {
    this.explosion(0.9);
    this.tone({ type: 'square', f0: 900, f1: 200, dur: 0.12, vol: 0.05, cutoff: 2500 });
  }

  missileReady() {
    this.tone({ type: 'sine', f0: 880, f1: 1100, dur: 0.18, vol: 0.1 });
    this.tone({ type: 'sine', f0: 1320, f1: 1320, dur: 0.3, vol: 0.1, delay: 0.12 });
  }

  bossAlert() {
    for (let i = 0; i < 3; i++) {
      this.tone({ type: 'sawtooth', f0: 220, f1: 140, dur: 0.34, vol: 0.08, cutoff: 900, delay: i * 0.45 });
      this.tone({ type: 'square', f0: 440, f1: 280, dur: 0.25, vol: 0.05, cutoff: 1400, delay: i * 0.45 });
    }
  }

  bossPhase() {
    this.explosion(1.6);
    this.tone({ type: 'sawtooth', f0: 110, f1: 520, dur: 0.65, vol: 0.1, cutoff: 2200 });
    this.tone({ type: 'square', f0: 880, f1: 1320, dur: 0.35, vol: 0.06, cutoff: 3000, delay: 0.2 });
  }

  bossDefeated() {
    for (let i = 0; i < 5; i++) {
      const d = i * 0.22;
      this.noise({ dur: 0.7, vol: 0.36, type: 'lowpass', f0: 2600 - i * 250, f1: 60, delay: d });
      this.tone({ type: 'sine', f0: 150 - i * 15, f1: 28, dur: 0.75, vol: 0.35, delay: d });
    }
    this.tone({ type: 'triangle', f0: 523.25, f1: 523.25, dur: 1.0, vol: 0.08, delay: 0.9 });
    this.tone({ type: 'triangle', f0: 659.25, f1: 659.25, dur: 1.0, vol: 0.08, delay: 1.02 });
    this.tone({ type: 'triangle', f0: 783.99, f1: 783.99, dur: 1.1, vol: 0.08, delay: 1.14 });
    this.tone({ type: 'triangle', f0: 1046.5, f1: 1046.5, dur: 1.3, vol: 0.09, delay: 1.26 });
  }

  // Zumbido contínuo do feixe de laser contra o Boss.
  laserBeamOn() {
    const a = this.e; if (!a.ready || this.laserNode) return;
    const c = a.ctx, t = c.currentTime;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.095, t + 0.08);
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2400; f.Q.value = 2.5;
    const o1 = c.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 185;
    const o2 = c.createOscillator(); o2.type = 'square'; o2.frequency.value = 372;
    const o3 = c.createOscillator(); o3.type = 'sine'; o3.frequency.value = 740;
    const lfo = c.createOscillator(); lfo.frequency.value = 24;
    const lg = c.createGain(); lg.gain.value = 600; lfo.connect(lg); lg.connect(f.frequency);
    o1.connect(f); o2.connect(f); o3.connect(f); f.connect(g); g.connect(a.master);
    const nodes = [o1, o2, o3, lfo];
    nodes.forEach((n) => n.start(t));
    this.laserNode = { g, nodes };
  }

  laserBeamOff() {
    if (!this.laserNode) return;
    const { g, nodes } = this.laserNode, c = this.e.ctx, t = c.currentTime;
    g.gain.cancelScheduledValues(t);
    g.gain.setTargetAtTime(0.0001, t, 0.04);
    nodes.forEach((n) => n.stop(t + 0.25));
    this.laserNode = null;
  }

  // Som de terror / alarme de alerta para a chegada do Boss Ultimate.
  ultimateAlert() {
    // 4 pulsos de sirene grave distorcida + batida cardíaca subgrave opressiva
    for (let i = 0; i < 4; i++) {
      const d = i * 0.72;
      this.tone({ type: 'sawtooth', f0: 520, f1: 190, dur: 0.56, vol: 0.095, cutoff: 1350, delay: d });
      this.tone({ type: 'square', f0: 260, f1: 95, dur: 0.58, vol: 0.06, cutoff: 820, delay: d });
      this.tone({ type: 'sine', f0: 92, f1: 30, dur: 0.28, vol: 0.36, delay: d });
      this.tone({ type: 'sine', f0: 76, f1: 26, dur: 0.24, vol: 0.28, delay: d + 0.22 });
    }
    // rugido / estática de terror de fundo
    this.noise({ dur: 2.8, vol: 0.14, type: 'bandpass', f0: 420, f1: 1600, q: 2.2 });
    this.tone({ type: 'sawtooth', f0: 58, f1: 42, dur: 2.8, vol: 0.11, cutoff: 260 });
  }

  // Rugido metálico / energia escapando quando a serpente recua entre as barras de vida.
  ultimateRetreat() {
    this.explosion(1.9);
    this.tone({ type: 'sawtooth', f0: 360, f1: 68, dur: 1.15, vol: 0.11, cutoff: 1600 });
    this.noise({ dur: 1.1, vol: 0.22, type: 'bandpass', f0: 1800, f1: 320, q: 1.6 });
  }

  // Assobio ascendente do foguete / explosivo subindo lentamente ao centro da tela.
  fireworkLaunch() {
    this.tone({ type: 'sine', f0: 360, f1: 1450, dur: 1.35, vol: 0.085 });
    this.noise({ dur: 1.25, vol: 0.12, type: 'bandpass', f0: 1200, f1: 4200, q: 2.2 });
  }

  // Explosão colossal de fogos de artifício no centro da tela.
  fireworkBoom() {
    this.noise({ dur: 1.3, vol: 0.48, type: 'lowpass', f0: 2800, f1: 55, q: 0.7 });
    this.tone({ type: 'sine', f0: 155, f1: 24, dur: 1.2, vol: 0.42 });
    // estalos cintilantes de fogos de artifício
    for (let i = 0; i < 6; i++) {
      this.noise({ dur: 0.22, vol: 0.14, type: 'highpass', f0: 3200, f1: 9500, delay: 0.06 + i * 0.09 });
      this.tone({ type: 'triangle', f0: 1200 + i * 180, f1: 450, dur: 0.16, vol: 0.05, delay: 0.06 + i * 0.09 });
    }
  }

  playerHit() {
    this.tone({ type: 'sawtooth', f0: 260, f1: 40, dur: 0.5, vol: 0.2, cutoff: 1200 });
    this.noise({ dur: 0.5, vol: 0.4, type: 'lowpass', f0: 1800, f1: 60 });
  }
}
