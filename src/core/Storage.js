import { Config } from './Config.js';

// Wrapper seguro de localStorage (funciona mesmo se estiver bloqueado).
const key = (k) => Config.storage.prefix + k;
const TABLE_SIZE = 10;

export const Storage = {
  get(k, fallback = null) {
    try {
      const raw = localStorage.getItem(key(k));
      return raw === null ? fallback : JSON.parse(raw);
    } catch { return fallback; }
  },
  set(k, value) {
    try { localStorage.setItem(key(k), JSON.stringify(value)); } catch { /* ignora */ }
  },

  // ---- Placar (top 10): [{ name: 'ABCD', score, wave }] ordenado do maior para o menor ----
  getScores() { return this.get('scores', []); },

  getHighScore() {
    const s = this.getScores();
    return Math.max(this.get('highscore', 0), s.length ? s[0].score : 0);
  },

  // A pontuação entra na tabela?
  qualifies(score) {
    if (score <= 0) return false;
    const s = this.getScores();
    return s.length < TABLE_SIZE || score > s[s.length - 1].score;
  },

  // Insere e retorna a posição (0 = primeiro lugar) ou -1 se ficou de fora.
  addScore(entry) {
    const list = [...this.getScores(), entry].sort((a, b) => b.score - a.score).slice(0, TABLE_SIZE);
    this.set('scores', list);
    return list.indexOf(entry);
  },
};
