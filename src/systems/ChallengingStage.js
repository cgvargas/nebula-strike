import { Config } from '../core/Config.js';
import { makeSpline } from './Paths.js';
import { ChallengeDrone, ChallengeInterceptor } from '../entities/ChallengeEnemy.js';

// Fase de bônus (Challenging Stage): 5 esquadrões de 8 em coreografias fixas, sem tiros inimigos.
// Premia precisão: combo multiplica os pontos por abate e acertar tudo dá bônus "perfeito".
// Para criar novas coreografias, adicione uma lista de waypoints (frações da tela) em PATTERNS.
const PATTERNS = [
  // zigue-zague descendo
  [[0.15, -0.05], [0.2, 0.18], [0.8, 0.3], [0.2, 0.45], [0.8, 0.6], [0.5, 0.8], [0.5, 1.1]],
  // laço no meio da tela
  [[0.5, -0.05], [0.5, 0.25], [0.8, 0.4], [0.5, 0.6], [0.2, 0.4], [0.5, 0.25], [0.5, 0.55], [0.85, 1.1]],
  // varredura lateral em arco
  [[-0.1, 0.25], [0.3, 0.1], [0.7, 0.2], [0.9, 0.38], [0.6, 0.5], [1.1, 0.7]],
  // espiral para o centro
  [[-0.1, 0.1], [0.5, 0.12], [0.85, 0.3], [0.5, 0.5], [0.2, 0.35], [0.45, 0.28], [0.5, 0.6], [0.5, 1.1]],
  // cruzamento em S
  [[0.9, -0.05], [0.9, 0.3], [0.2, 0.5], [0.8, 0.7], [0.3, 0.95], [0.3, 1.1]],
];

export class ChallengingStage {
  constructor(wave) {
    this.wave = wave;
    this.total = 0; this.hits = 0; this.streak = 0; this.best = 0;
  }

  get multiplier() { return Math.min(5, 1 + Math.floor(this.streak / 4)); }

  // Retorna os pontos do abate (com combo) e registra o acerto.
  onKill() {
    const pts = Config.challenge.points * this.multiplier;
    this.hits++; this.streak++; this.best = Math.max(this.best, this.streak);
    return pts;
  }

  onEscape() { this.streak = 0; } // inimigo escapou: combo zerado

  result() {
    const perfect = this.hits === this.total;
    const stageNo = Math.max(1, Math.ceil(this.wave / Config.challenge.interval));
    const bonus = perfect ? Config.challenge.perfectBonus * stageNo : this.hits * Config.challenge.points;
    return { hits: this.hits, total: this.total, perfect, bonus, best: this.best };
  }

  spawn(world, enemies) {
    const { width: w, height: h } = world;
    const stageNo = Math.max(1, Math.ceil(this.wave / Config.challenge.interval));
    const dur = Math.max(3.6, 5.6 * Math.pow(0.95, stageNo - 1));
    PATTERNS.forEach((pat, g) => {
      const mirror = g % 2 ? -1 : 1;
      const pts = pat.map(([fx, fy]) => ({ x: w / 2 + mirror * (fx - 0.5) * w, y: fy * h }));
      const segs = makeSpline(pts);
      const Cls = g % 2 ? ChallengeInterceptor : ChallengeDrone;
      for (let k = 0; k < 8; k++) {
        // cada nave recebe uma cópia independente da trajetória
        const own = segs.map((s) => s.map((p) => ({ x: p.x, y: p.y })));
        enemies.push(new Cls({ delay: g * 2.6 + k * 0.22, segs: own, dur }));
        this.total++;
      }
    });
  }
}
