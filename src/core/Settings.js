import { Config } from './Config.js';
import { Storage } from './Storage.js';

// Configurações do jogo (persistidas). Os valores são aplicados sobre o Config em apply().
const DEFAULTS = { players: 1, difficulty: 1, lives: 3, autoFire: false, volume: 5, music: true, bloom: true, shake: true };
const SHAKE_MAX = 22;

// Perfis de dificuldade: multiplicadores sobre as ondas. Edite aqui para balancear.
export const DIFFICULTIES = [
  { name: 'FÁCIL',   interval: 1.4, bullet: 0.85, attackers: -1, speed: 0.9, capture: 0.35, bossHp: 0.75 },
  { name: 'NORMAL',  interval: 1.0, bullet: 1.0,  attackers: 0,  speed: 1.0, capture: 0.5,  bossHp: 1.0 },
  { name: 'DIFÍCIL', interval: 0.7, bullet: 1.15, attackers: 1,  speed: 1.1, capture: 0.7,  bossHp: 1.35 },
];

export const Settings = {
  data: { ...DEFAULTS, ...Storage.get('settings', {}) },
  onApply: null,   // callback (ex.: atualizar volume do áudio)

  get(k) { return this.data[k]; },
  set(k, v) { this.data[k] = v; Storage.set('settings', this.data); this.apply(); },

  // Avança (dir = 1) ou retrocede (dir = -1) entre os valores permitidos.
  cycle(k, values, dir = 1) {
    const i = Math.max(0, values.indexOf(this.data[k]));
    this.set(k, values[(i + dir + values.length) % values.length]);
  },

  diff() { return DIFFICULTIES[this.data.difficulty] || DIFFICULTIES[1]; },

  apply() {
    Config.audio.master = this.data.volume / 10;
    Config.fx.bloom = this.data.bloom;
    Config.fx.shakeMax = this.data.shake ? SHAKE_MAX : 0;
    Config.player.lives = this.data.lives;
    this.onApply?.();
  },
};

Settings.apply();
