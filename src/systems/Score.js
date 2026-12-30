import { Storage } from '../core/Storage.js';

// Pontuação e recorde. (Combos e multiplicadores da fase de bônus entram na Etapa 6.)
export class Score {
  constructor() { this.high = Storage.getHighScore(); this.reset(); }
  reset() { this.value = 0; this.multiplier = 1; this.newRecord = false; }
  add(points) {
    this.value += Math.round(points * this.multiplier);
    if (this.value > this.high) { this.high = this.value; this.newRecord = true; }
  }
  commit() { Storage.submitScore(this.value); }
}
