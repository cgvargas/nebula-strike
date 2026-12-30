import { glassPanel, text, Button } from './Ui.js';

// Telas sobrepostas ao jogo: pausa, entrada de nome (4 caracteres) e game over.
function dim(ctx, r, a = 0.55) { ctx.fillStyle = `rgba(2,4,14,${a})`; ctx.fillRect(0, 0, r.width, r.height); }

export function drawPause(ctx, r, buttons, mouse) {
  dim(ctx, r);
  const cx = r.width / 2, cy = r.height / 2, w = 480, h = 360;
  glassPanel(ctx, cx - w / 2, cy - h / 2, w, h, { r: 26, strength: 1.2 });
  text(ctx, 'PAUSADO', cx, cy - h / 2 + 90, { size: 56, weight: 800, align: 'center', spacing: 6, glow: 28, glowColor: '#33e6ff' });
  buttons[0].place(cx, cy + 10).draw(ctx, mouse);
  buttons[1].place(cx, cy + 90).draw(ctx, mouse);
  text(ctx, 'P ou Esc para continuar', cx, cy + h / 2 - 22, { size: 14, weight: 500, color: '#7f9bb8', align: 'center', spacing: 1 });
}

// Entrada de nome estilo arcade: 4 casas. e = { label, score, text, t, rank }
export function drawNameEntry(ctx, r, e) {
  dim(ctx, r, 0.72);
  const cx = r.width / 2, cy = r.height / 2, w = 620, h = 460, top = cy - h / 2;
  glassPanel(ctx, cx - w / 2, top, w, h, { r: 28, tint: '#ffd34d', strength: 1.3 });
  text(ctx, 'NOVO RECORDE!', cx, top + 80, { size: 48, weight: 800, color: '#ffd34d', align: 'center', spacing: 5, glow: 26, glowColor: '#ffb300' });
  if (e.label) text(ctx, e.label, cx, top + 124, { size: 22, weight: 700, color: '#9fdcff', align: 'center', spacing: 4 });
  text(ctx, e.score.toLocaleString('pt-BR'), cx, top + 180, { size: 44, weight: 800, align: 'center' });
  text(ctx, 'DIGITE 4 CARACTERES', cx, top + 228, { size: 16, weight: 700, color: '#8fb2d6', align: 'center', spacing: 4 });

  const bw = 74, gap = 16, total = 4 * bw + 3 * gap, x0 = cx - total / 2, y0 = top + 252;
  for (let i = 0; i < 4; i++) {
    const x = x0 + i * (bw + gap), active = i === e.text.length;
    glassPanel(ctx, x, y0, bw, 92, { r: 14, tint: active ? '#33e6ff' : '#9fb4ff', strength: active ? 1.5 : 1 });
    const ch = e.text[i];
    if (ch) text(ctx, ch, x + bw / 2, y0 + 66, { size: 58, weight: 800, align: 'center', glow: 14, glowColor: '#33e6ff' });
    else if (active && Math.floor(e.t * 2.5) % 2 === 0) {
      ctx.fillStyle = '#33e6ff'; ctx.fillRect(x + 18, y0 + 72, bw - 36, 5);
    }
  }
  const ok = e.text.length === 4;
  text(ctx, ok ? 'ENTER  para confirmar' : 'letras A-Z e números 0-9', cx, top + 394, { size: 20, weight: 700, color: ok ? '#7dff9a' : '#9fc8eb', align: 'center', spacing: 2 });
  text(ctx, 'BACKSPACE apaga', cx, top + 426, { size: 14, weight: 500, color: '#7f9bb8', align: 'center', spacing: 2 });
}

// st = { rows: [[rótulo, valor], ...], newRecord, title? }
export function drawGameOver(ctx, r, st, buttons, mouse, t) {
  const k = Math.min(1, t / 0.5);
  ctx.save();
  ctx.globalAlpha = k;
  dim(ctx, r, 0.65);
  const cx = r.width / 2, cy = r.height / 2, w = 640, h = 520, top = cy - h / 2;
  glassPanel(ctx, cx - w / 2, top, w, h, { r: 28, tint: '#ff3d6e', strength: 1.3 });
  text(ctx, 'GAME OVER', cx, top + 84, { size: 60, weight: 800, color: '#ff6a88', align: 'center', spacing: 6, glow: 30, glowColor: '#ff3d6e' });

  st.rows.forEach(([a, b], i) => {
    const y = top + 150 + i * 44;
    text(ctx, a, cx - w / 2 + 50, y, { size: 16, weight: 700, color: '#8fb2d6', spacing: 3 });
    text(ctx, b, cx + w / 2 - 50, y, { size: 26, weight: 700, align: 'right' });
  });
  if (st.newRecord) text(ctx, '★ NOVO RECORDE! ★', cx, top + 150 + st.rows.length * 44 + 10, { size: 24, weight: 800, color: '#ffd34d', align: 'center', spacing: 3, glow: 18, glowColor: '#ffb300' });

  if (t > 0.8) {
    buttons[0].place(cx - 152, top + h - 54).draw(ctx, mouse);
    buttons[1].place(cx + 152, top + h - 54).draw(ctx, mouse);
  }
  ctx.restore();
}

export function makePauseButtons() {
  return [new Button('CONTINUAR', { w: 320, primary: true }), new Button('MENU PRINCIPAL', { w: 320 })];
}
export function makeGameOverButtons() {
  return [new Button('JOGAR NOVAMENTE', { w: 280, primary: true }), new Button('MENU', { w: 280 })];
}
