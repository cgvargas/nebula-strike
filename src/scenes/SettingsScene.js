import { Settings, DIFFICULTIES } from '../core/Settings.js';
import { Background } from '../render/Background.js';
import { glassPanel, text, Button } from '../ui/Ui.js';

// Configurações do jogo (persistidas em localStorage). Para adicionar uma opção, inclua uma linha em ROWS
// (e, se afetar o jogo, aplique-a em Settings.apply()).
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const ROWS = [
  { key: 'players', label: 'JOGADORES', values: [1, 2], fmt: (v) => (v === 1 ? '1 JOGADOR' : '2 JOGADORES (ALTERNADOS)') },
  { key: 'difficulty', label: 'DIFICULDADE', values: [0, 1, 2], fmt: (v) => DIFFICULTIES[v].name },
  { key: 'lives', label: 'VIDAS INICIAIS', values: [2, 3, 4, 5], fmt: String },
  { key: 'autoFire', label: 'TIRO AUTOMÁTICO', values: [false, true], fmt: (v) => (v ? 'LIGADO' : 'DESLIGADO') },
  { key: 'volume', label: 'VOLUME', values: range(0, 10), fmt: (v) => `${v * 10}%` },
  { key: 'music', label: 'MÚSICA', values: [false, true], fmt: (v) => (v ? 'LIGADA' : 'DESLIGADA') },
  { key: 'bloom', label: 'EFEITO BLOOM', values: [false, true], fmt: (v) => (v ? 'LIGADO' : 'DESLIGADO') },
  { key: 'shake', label: 'TREMOR DE TELA', values: [false, true], fmt: (v) => (v ? 'LIGADO' : 'DESLIGADO') },
];
const ROW_H = 52, GAP = 11;

export class SettingsScene {
  enter(game) {
    this.game = game;
    this.r = game.renderer;
    this.bg = new Background(this.r.width, this.r.height);
    this.bg.speedMul = 1.2;
    this.back = new Button('VOLTAR', { w: 320, h: 60, primary: true });
    this.sel = 0;
    this.t = 0;
    this.r.onResize = (w, h) => this.bg.resize(w, h);
    Settings.onApply = () => { this.game.audio?.refresh(); this.game.music?.refresh(); };
  }

  exit() { this.r.onResize = null; }

  rowRect(i) {
    const W = this.r.width, H = this.r.height, w = Math.min(720, W - 60);
    return { x: W / 2 - w / 2, y: H * 0.24 + i * (ROW_H + GAP), w, h: ROW_H };
  }

  change(row, dir) {
    Settings.cycle(row.key, row.values, dir);
    if (row.key === 'volume') this.game.events.emit('playerFire'); // prévia do volume
  }

  update(dt) {
    const { input } = this.game;
    this.t += dt;
    this.bg.update(dt);
    const m = this.r.toWorld(input.mouse.x, input.mouse.y);
    const click = input.wasPressed('fire');

    if (m.x !== this._mx || m.y !== this._my) {
      ROWS.forEach((_, i) => { const q = this.rowRect(i); if (m.x >= q.x && m.x <= q.x + q.w && m.y >= q.y && m.y <= q.y + q.h) this.sel = i; });
      if (this.back.contains(m)) this.sel = ROWS.length;
    }
    this._mx = m.x; this._my = m.y;

    const n = ROWS.length + 1;
    if (input.wasPressed('up')) this.sel = (this.sel + n - 1) % n;
    if (input.wasPressed('down')) this.sel = (this.sel + 1) % n;
    const row = ROWS[this.sel];
    if (row) {
      if (input.wasPressed('left')) this.change(row, -1);
      if (input.wasPressed('right') || input.wasPressed('start')) this.change(row, 1);
    } else if (input.wasPressed('start')) { this.game.change('menu'); return; }

    if (click) {
      if (this.back.contains(m)) { this.game.change('menu'); return; }
      ROWS.forEach((rw, i) => {
        const q = this.rowRect(i);
        if (m.y < q.y || m.y > q.y + q.h || m.x < q.x + q.w - 330 || m.x > q.x + q.w) return;
        this.sel = i;
        this.change(rw, m.x < q.x + q.w - 165 ? -1 : 1);   // metade esquerda: anterior; direita: próximo
      });
    }
    if (input.wasPressed('pause')) this.game.change('menu');
  }

  arrow(ctx, x, y, dir, lit) {
    ctx.fillStyle = lit ? '#33e6ff' : '#5b7898';
    ctx.beginPath();
    ctx.moveTo(x + dir * 9, y); ctx.lineTo(x - dir * 7, y - 11); ctx.lineTo(x - dir * 7, y + 11);
    ctx.closePath(); ctx.fill();
  }

  render(ctx) {
    const r = this.r, W = r.width, H = r.height, cx = W / 2;
    r.clear();
    this.bg.render(ctx);
    const m = r.toWorld(this.game.input.mouse.x, this.game.input.mouse.y);

    text(ctx, 'CONFIGURAÇÕES', cx, H * 0.15, { size: 54, weight: 800, align: 'center', spacing: 6, glow: 28, glowColor: '#33e6ff' });
    ROWS.forEach((row, i) => {
      const q = this.rowRect(i), on = i === this.sel;
      glassPanel(ctx, q.x, q.y, q.w, q.h, { r: 16, tint: on ? '#33e6ff' : '#9fb4ff', strength: on ? 1.5 : 1 });
      text(ctx, row.label, q.x + 26, q.y + 33, { size: 17, weight: 700, color: on ? '#fff' : '#b9d2ee', spacing: 3 });
      const vx = q.x + q.w - 165;
      text(ctx, row.fmt(Settings.get(row.key)), vx, q.y + 33, { size: 18, weight: 800, color: '#9ff6ff', align: 'center', spacing: 1 });
      this.arrow(ctx, q.x + q.w - 318, q.y + q.h / 2, -1, on);
      this.arrow(ctx, q.x + q.w - 22, q.y + q.h / 2, 1, on);
    });
    this.back.place(cx, H * 0.24 + ROWS.length * (ROW_H + GAP) + 50).draw(ctx, m, this.sel === ROWS.length);
    text(ctx, 'W/S navegar  ·  A/D ou clique alterar  ·  ESC voltar', cx, H - 30, { size: 14, weight: 600, color: '#7f9bb8', align: 'center', spacing: 2 });
    r.bloom();
  }
}
