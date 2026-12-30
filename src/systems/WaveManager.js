import { Config } from '../core/Config.js';
import { Settings } from '../core/Settings.js';
import { Commander } from '../entities/Commander.js';
import { Interceptor } from '../entities/Interceptor.js';
import { Drone } from '../entities/Drone.js';
import { Boss } from '../entities/Boss.js';
import { ChallengingStage } from './ChallengingStage.js';

// Controla ondas: normais, Fase de Bônus (3, 6, 9...) e Bosses (4, 7, 10, 13... — 3 arquétipos).
export class WaveManager {
  constructor(world, formation, events) {
    this.world = world; this.formation = formation; this.ev = events;
    this.wave = 0;
    this.state = 'intermission';
    this.stage = null;        // ChallengingStage ativo (fase de bônus)
    this.boss = null;         // Boss ativo
    this.timer = 1.2;
  }

  isChallenging(wave = this.wave) { return wave > 0 && wave % 3 === 0; }

  // Ondas de Boss: firstWave (4), firstWave + interval (7), 10, 13...
  isBossWave(wave = this.wave) {
    const B = Config.boss;
    return wave >= B.firstWave && (wave - B.firstWave) % B.interval === 0;
  }

  // Retorna { def, cycle } para uma onda de Boss.
  bossInfo(wave = this.wave) {
    const B = Config.boss, idx = Math.floor((wave - B.firstWave) / B.interval);
    return { def: B.defs[idx % B.defs.length], cycle: Math.floor(idx / B.defs.length) };
  }

  // Parâmetros de dificuldade da onda atual.
  get params() {
    const W = Config.waves, w = this.wave, D = Settings.diff();
    const scale = Math.max(W.minIntervalScale, Math.pow(W.intervalScale, w - 1));
    return {
      interval: [W.attackInterval[0] * scale * D.interval, W.attackInterval[1] * scale * D.interval],
      maxAttackers: Math.max(1, Math.min(W.maxAttackers, W.baseAttackers + Math.floor((w - 1) / 2)) + D.attackers),
      bulletSpeed: Math.min(Config.enemy.bulletMax, Config.enemy.bulletSpeed + 18 * (w - 1)) * D.bullet,
      speed: Math.min(1.5, 1 + 0.04 * (w - 1)) * D.speed,
    };
  }

  update(dt, enemies) {
    if (this.state === 'intermission') {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.wave++;
        this.stage = null; this.boss = null;
        if (this.isChallenging()) {
          this.stage = new ChallengingStage(this.wave);
          this.stage.spawn(this.world, enemies);
        } else if (this.isBossWave()) {
          const { def, cycle } = this.bossInfo();
          this.boss = new Boss(def, this.world, cycle);
          enemies.push(this.boss);
        } else {
          this.spawn(enemies);
        }
        this.state = 'active';
        this.ev.emit('waveStart', { wave: this.wave, challenge: !!this.stage, boss: this.boss });
      }
    } else if (enemies.length === 0) {
      this.state = 'intermission';
      if (this.stage) {
        this.timer = Config.challenge.clearDelay;
        const result = this.stage.result();
        this.stage = null;
        this.ev.emit('challengeEnd', { wave: this.wave, ...result });
      } else if (this.boss) {
        this.timer = Config.boss.clearDelay;
        const defeated = this.boss;
        this.boss = null;
        this.ev.emit('bossEnd', { wave: this.wave, boss: defeated });
      } else {
        this.timer = Config.waves.clearDelay;
        this.ev.emit('waveCleared', { wave: this.wave });
      }
    }
  }

  // 40 inimigos em 4 esquadrões (8 / 12 / 10 / 10), cada um com lado e padrão de entrada próprios.
  spawn(enemies) {
    const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
    const edges = [1, 2, 7, 8], mid = [3, 4, 5, 6];
    const groups = [
      [...mid.map((c) => [Commander, c, 0]), ...mid.map((c) => [Interceptor, c, 1])],
      [...edges.map((c) => [Interceptor, c, 1]), ...range(1, 8).map((c) => [Interceptor, c, 2])],
      range(0, 9).map((c) => [Drone, c, 3]),
      range(0, 9).map((c) => [Drone, c, 4]),
    ];
    const entryDur = Math.max(1.8, Config.enemy.entryDur * Math.pow(0.97, this.wave - 1));
    groups.forEach((g, gi) => {
      g.forEach(([Cls, col, row], k) => {
        enemies.push(new Cls({
          formation: this.formation, col, row,
          delay: gi * Config.enemy.groupGap + k * Config.enemy.stagger,
          side: gi % 2 ? 1 : -1, variant: gi >= 2 ? 1 : 0, entryDur,
        }));
      });
    });
  }
}
