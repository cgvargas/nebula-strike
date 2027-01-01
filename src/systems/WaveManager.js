import { Config } from '../core/Config.js';
import { Settings } from '../core/Settings.js';
import { Commander } from '../entities/Commander.js';
import { Interceptor } from '../entities/Interceptor.js';
import { Drone } from '../entities/Drone.js';
import { Boss } from '../entities/Boss.js';
import { UltimateBoss } from '../entities/UltimateBoss.js';
import { ChallengingStage } from './ChallengingStage.js';

// Sequência: 3 ondas normais -> Bônus -> Boss 1 (ondas 1-5), 3 -> Bônus -> Boss 2 (6-10),
//            3 -> Bônus -> Boss 3 (11-15), e em seguida Boss Ultimate (onda 16).
export class WaveManager {
  constructor(world, formation, events, coop = false) {
    this.world = world; this.formation = formation; this.ev = events;
    this.coop = coop;
    this.wave = 0;
    this.state = 'intermission';
    this.stage = null;        // ChallengingStage ativo (fase de bônus)
    this.boss = null;         // Boss ou UltimateBoss ativo
    this.ultActive = false;   // true durante todo o confronto Ultimate (serpente + Boss 1)
    this.ultStage = 0;        // 0, 1 ou 2 (qual barra de vida da serpente)
    this.timer = 1.2;
  }

  isChallenging(wave = this.wave) {
    const C = Config.challenge;
    return wave >= C.firstWave && wave < Config.ultimate.wave && (wave - C.firstWave) % C.interval === 0;
  }

  isUltimateWave(wave = this.wave) { return wave === Config.ultimate.wave; }

  // Ondas de Boss: 5 (Boss 1), 10 (Boss 2), 15 (Boss 3).
  isBossWave(wave = this.wave) {
    if (this.isUltimateWave(wave)) return false;
    const B = Config.boss;
    return wave >= B.firstWave && wave < Config.ultimate.wave && (wave - B.firstWave) % B.interval === 0;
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

  // Spawna a serpente Ultimate no estágio atual (0, 1 ou 2) — chamado após o alerta "PERIGO".
  spawnUltimate(enemies, stage = this.ultStage) {
    this.ultActive = true;
    this.ultStage = stage;
    this.boss = new UltimateBoss(this.world, stage, this.coop);
    enemies.push(this.boss);
    this.state = 'active';
    this.ev.emit('ultimateSpawn', { wave: this.wave, boss: this.boss, stage });
  }

  // Spawna o Boss guardião correspondente ao estágio que recuou (0->Boss 1, 1->Boss 2, 2->Boss 3).
  spawnUltimateGuard(enemies, stage = 0) {
    const defs = Config.boss.defs;
    const def = defs[stage % defs.length];
    this.boss = new Boss(def, this.world, 0, this.coop);
    enemies.push(this.boss);
    this.state = 'active';
    this.ev.emit('waveStart', { wave: this.wave, challenge: false, boss: this.boss, guard: true });
  }

  update(dt, enemies) {
    // O fluxo do Boss Ultimate (alerta -> serpente -> recuo -> Boss 1 -> retorno) é conduzido por PlayScene.
    if (this.state === 'ultimate_alert' || this.state === 'ultimate_finale') return;
    if (this.state === 'intermission') {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.wave++;
        this.stage = null; this.boss = null;
        if (this.isUltimateWave()) {
          this.ultActive = true;
          this.ultStage = 0;
          this.state = 'ultimate_alert';
          this.ev.emit('ultimatePrepare', { wave: this.wave, stage: 0 });
          return;
        }
        if (this.isChallenging()) {
          this.stage = new ChallengingStage(this.wave);
          this.stage.spawn(this.world, enemies);
        } else if (this.isBossWave()) {
          const { def, cycle } = this.bossInfo();
          this.boss = new Boss(def, this.world, cycle, this.coop);
          enemies.push(this.boss);
        } else {
          this.spawn(enemies);
        }
        this.state = 'active';
        this.ev.emit('waveStart', { wave: this.wave, challenge: !!this.stage, boss: this.boss });
      }
    } else if (enemies.length === 0) {
      if (this.ultActive && this.boss && !this.boss.isUltimate) {
        // O Boss guardião (1, 2 ou 3) morreu -> dispara alerta e traz a serpente na próxima barra!
        this.boss = null;
        this.ultStage++;
        this.state = 'ultimate_alert';
        this.ev.emit('ultimatePrepare', { wave: this.wave, stage: this.ultStage });
        return;
      }
      if (this.ultActive && this.boss && this.boss.isUltimate && this.boss.retreatDone) {
        // A serpente recuou -> entra o próximo Boss (1, 2 ou 3)!
        const stage = this.ultStage;
        this.boss = null;
        this.spawnUltimateGuard(enemies, stage);
        return;
      }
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
