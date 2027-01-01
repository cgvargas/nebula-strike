import { Config } from './Config.js';
import { Storage } from './Storage.js';

// Configurações do jogo (persistidas). Os valores são aplicados sobre o Config em apply().
// mode: 0 = '1 JOGADOR', 1 = '2J ALTERNADOS', 2 = '2J CO-OP' (simultâneos!)
const DEFAULTS = {
  mode: 0,
  players: 1,
  p1Input: 'kb',
  p2Input: 'pad0',
  difficulty: 1,
  lives: 3,
  autoFire: false,
  volume: 5,
  music: true,
  rumble: true,
  bloom: true,
  shake: true,
};
const SHAKE_MAX = 22;

export const GAME_MODES = ['1 JOGADOR', '2J ALTERNADOS', '2J CO-OP'];
export const INPUT_DEVICES = ['kb', 'pad0', 'pad1'];

// Perfis de dificuldade: multiplicadores sobre as ondas. Edite aqui para balancear.
export const DIFFICULTIES = [
  { name: 'FÁCIL',   interval: 1.4, bullet: 0.85, attackers: -1, speed: 0.9, capture: 0.35, bossHp: 0.75 },
  { name: 'NORMAL',  interval: 1.0, bullet: 1.0,  attackers: 0,  speed: 1.0, capture: 0.5,  bossHp: 1.0 },
  { name: 'DIFÍCIL', interval: 0.7, bullet: 1.15, attackers: 1,  speed: 1.1, capture: 0.7,  bossHp: 1.35 },
];

const saved = Storage.get('settings', {}) || {};
// Migração suave de saves antigos que só tinham `players` (1 ou 2)
if (saved.mode === undefined && saved.players === 2) saved.mode = 1;

export const Settings = {
  data: { ...DEFAULTS, ...saved },
  onApply: null,   // callback (ex.: atualizar volume do áudio)

  get(k) { return this.data[k]; },
  set(k, v) {
    this.data[k] = v;
    if (k === 'mode') this.data.players = v === 0 ? 1 : 2;
    if (k === 'players') this.data.mode = v === 1 ? 0 : (this.data.mode === 0 ? 1 : this.data.mode);
    // No modo Co-op, garante que os dois jogadores não fiquem no mesmo dispositivo
    if (this.data.mode === 2 && this.data.p1Input === this.data.p2Input) {
      if (k === 'p1Input') this.data.p2Input = INPUT_DEVICES.find((d) => d !== v) || 'pad0';
      else this.data.p1Input = INPUT_DEVICES.find((d) => d !== this.data.p2Input) || 'kb';
    }
    Storage.set('settings', this.data);
    this.apply();
  },

  // Avança (dir = 1) ou retrocede (dir = -1) entre os valores permitidos.
  cycle(k, values, dir = 1) {
    const i = Math.max(0, values.indexOf(this.data[k]));
    this.set(k, values[(i + dir + values.length) % values.length]);
  },

  get isCoop() { return this.data.mode === 2; },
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
