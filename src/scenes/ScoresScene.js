import { Storage } from '../core/Storage.js';
import { Background } from '../render/Background.js';
import { glassPanel, text, Button } from '../ui/Ui.js';

// Tabela de recordes (top 10): nome de 4 caracteres, pontuação e onda.
export class ScoresScene {
  enter(game) {
    this.game = game;
    this.r = game.renderer;
    this.bg = new Background(this.r.width, this.r.height);
    this.bg.speedMul = 1.2;
    this.back = new Button('VOLTAR', { w: 320, h: 60, primary: true });
    this.scores = Storage.getScores();
    this.t = 0;
    this.r.onResize = (w, h) => this.bg.resize(w, h);
  }

  exit() { this.r.onResize = null; }

  update(dt) {
    const { input } = this.game;
    this.t += dt;
    this.bg.update(dt);
    const m = this.r.toWorld(input.mouse.x, input.mouse.y), pads = this.game.pads;
    if (input.wasPressed('pause') || input.wasPressed('start') || pads?.anyPressed('confirm') || pads?.anyPressed('back') || (input.wasPressed('fire') && this.back.contains(m))) this.game.change('menu');
  }

  render(ctx) {
    const r = this.r, W = r.width, H = r.height, cx = W / 2;
    r.clear();
    this.bg.render(ctx);
    const m = r.toWorld(this.game.input.mouse.x, this.game.input.mouse.y);

    text(ctx, 'RECORDES', cx, H * 0.14, { size: 54, weight: 800, align: 'center', spacing: 6, glow: 28, glowColor: '#ffd34d' });
    const pw = Math.min(680, W - 60), x = cx - pw / 2, top = H * 0.19, rowH = 54;
    glassPanel(ctx, x, top, pw, 56 + rowH * 10 + 16, { r: 24, tint: '#ffd34d' });
    text(ctx, '#', x + 34, top + 38, { size: 14, weight: 700, color: '#8fb2d6', spacing: 3 });
    text(ctx, 'NOME', x + 110, top + 38, { size: 14, weight: 700, color: '#8fb2d6', spacing: 3 });
    text(ctx, 'PONTOS', x + pw - 150, top + 38, { size: 14, weight: 700, color: '#8fb2d6', align: 'right', spacing: 3 });
    text(ctx, 'ONDA', x + pw - 34, top + 38, { size: 14, weight: 700, color: '#8fb2d6', align: 'right', spacing: 3 });
    for (let i = 0; i < 10; i++) {
      const e = this.scores[i], y = top + 56 + i * rowH + 36;
      const col = i === 0 ? '#ffd34d' : i < 3 ? '#9ff6ff' : '#d8ecff';
      text(ctx, String(i + 1).padStart(2, '0'), x + 34, y, { size: 24, weight: 800, color: col });
      text(ctx, e ? e.name : '----', x + 110, y, { size: 26, weight: 800, color: e ? col : '#4a5f7a', spacing: 6 });
      text(ctx, e ? e.score.toLocaleString('pt-BR') : '0', x + pw - 150, y, { size: 26, weight: 700, color: e ? col : '#4a5f7a', align: 'right' });
      text(ctx, e ? String(e.wave) : '-', x + pw - 34, y, { size: 22, weight: 600, color: e ? '#9fb4ff' : '#4a5f7a', align: 'right' });
    }
    this.back.place(cx, top + 56 + rowH * 10 + 16 + 64).draw(ctx, m, true);
    r.bloom();
  }
}
