import { GlowCache } from './GlowCache.js';

// Desenho vetorial do Boss Ultimate (Dragão Chinês / Serpente Cósmica).
// Cada função desenha em coordenadas locais com frente apontando para +x (rotaciona com `angle`).
function poly(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}

export const DragonArt = {
  // Segmento do corpo (com escamas, barbatana dorsal, garras em índices escolhidos e hit-flash local).
  drawSegment(ctx, seg, idx, total, st, t) {
    const { x, y, angle, radius: r, flash } = seg;
    const isTail = idx === total - 1;
    const hasClaws = idx === 4 || idx === 11;
    const pulse = 0.8 + 0.2 * Math.sin(t * 10 - idx * 0.6);

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    // brilho sutil ao redor do corpo
    if (idx % 2 === 0 || isTail) GlowCache.draw(ctx, 0, 0, r * (isTail ? 2.4 : 1.75), st.color, isTail ? 0.5 : 0.22);

    // cauda flamejante emplumada
    if (isTail) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const fl = 44 + 18 * Math.sin(t * 18);
      const fg = ctx.createLinearGradient(0, 0, -fl, 0);
      fg.addColorStop(0, '#ffffff'); fg.addColorStop(0.35, st.accent); fg.addColorStop(1, st.color + '00');
      ctx.fillStyle = fg;
      poly(ctx, [[4, -14], [-fl, 0], [4, 14]]); ctx.fill();
      ctx.strokeStyle = st.color; ctx.lineWidth = 2.5;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(2, s * 6);
        ctx.quadraticCurveTo(-fl * 0.45, s * (22 + 6 * Math.sin(t * 12)), -fl * 0.85, s * 10);
        ctx.stroke();
      }
      ctx.restore();
    }

    // garras / patas estilizadas de dragão chinês
    if (hasClaws) {
      for (const s of [-1, 1]) {
        ctx.save();
        ctx.scale(1, s);
        const sway = Math.sin(t * 7 + idx) * 0.14;
        ctx.translate(0, r * 0.72);
        ctx.rotate(sway);
        ctx.fillStyle = st.scale[1];
        poly(ctx, [[6, -3], [-6, 18], [4, 24], [14, 14]]); ctx.fill();
        ctx.strokeStyle = st.accent; ctx.lineWidth = 1.8; ctx.stroke();
        // 3 garras douradas
        ctx.strokeStyle = st.accent; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
        for (const ox of [-2, 4, 10]) {
          ctx.beginPath(); ctx.moveTo(ox, 19); ctx.lineTo(ox + 4, 29); ctx.stroke();
        }
        ctx.restore();
      }
    }

    // barbatanas laterais ondulantes (dão o visual clássico de dragão oriental)
    const fin = Math.sin(t * 12 - idx * 0.8) * 3;
    ctx.strokeStyle = st.accent + 'cc';
    ctx.lineWidth = 2;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(r * 0.15, s * r * 0.75);
      ctx.quadraticCurveTo(-r * 0.5, s * (r * 1.25 + fin), -r * 1.05, s * r * 0.65);
      ctx.stroke();
    }

    // corpo escamado com gradiente metálico
    const g = ctx.createLinearGradient(0, -r, 0, r);
    g.addColorStop(0, st.scale[0]);
    g.addColorStop(0.5, st.scale[1]);
    g.addColorStop(1, st.scale[2]);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(0, 0, r * 1.15, r * 0.92, 0, 0, 6.2832); ctx.fill();
    ctx.strokeStyle = st.color; ctx.lineWidth = 2; ctx.stroke();

    // escama ventral clara + detalhe neon dorsal
    ctx.fillStyle = st.belly; ctx.globalAlpha = 0.55;
    ctx.beginPath(); ctx.ellipse(r * 0.1, 0, r * 0.62, r * 0.32, 0, 0, 6.2832); ctx.fill();
    ctx.globalAlpha = 1;

    // crista dorsal brilhante
    ctx.fillStyle = st.accent;
    poly(ctx, [[r * 0.45, 0], [-r * 0.2, -r * 0.28 * pulse], [-r * 0.72, 0], [-r * 0.2, r * 0.28 * pulse]]); ctx.fill();

    // hit-flash branco no segmento atingido
    if (flash > 0.02) {
      ctx.globalAlpha = Math.min(1, flash * 1.3);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.ellipse(0, 0, r * 1.15, r * 0.92, 0, 0, 6.2832); ctx.fill();
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  },

  // Cabeça majestosa de dragão chinês (com chifres, bigodes longos ondulando, mandíbula e olhos flamejantes).
  drawHead(ctx, seg, st, t, fire = 0) {
    const { x, y, angle, radius: r, flash } = seg;
    const pulse = 0.85 + 0.15 * Math.sin(t * 14);

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    GlowCache.draw(ctx, 8, 0, r * 2.25, st.color, 0.35 + 0.18 * fire);

    // juba flamejante atrás da cabeça
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 6; i++) {
      const a = (i / 5 - 0.5) * 1.7 + Math.sin(t * 12 + i) * 0.08;
      const len = r * (1.25 + 0.25 * Math.sin(t * 16 + i * 2));
      ctx.strokeStyle = i % 2 ? st.accent : st.color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-r * 0.1, Math.sin(a) * r * 0.45);
      ctx.lineTo(-Math.cos(a) * len, Math.sin(a) * len * 0.9);
      ctx.stroke();
    }
    ctx.restore();

    // chifres longos de dragão oriental
    for (const s of [-1, 1]) {
      ctx.save(); ctx.scale(1, s);
      ctx.fillStyle = st.accent;
      poly(ctx, [[-4, 18], [-22, 34], [-58, 42], [-44, 24], [-64, 22], [-34, 14]]); ctx.fill();
      ctx.strokeStyle = '#fff5cc'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.restore();
    }

    // crânio / focinho comprido
    const hg = ctx.createLinearGradient(0, -r * 0.9, 0, r * 0.9);
    hg.addColorStop(0, st.scale[0]);
    hg.addColorStop(0.5, st.scale[1]);
    hg.addColorStop(1, st.scale[2]);
    ctx.fillStyle = hg;
    poly(ctx, [[r * 1.15, -14], [r * 1.32, 0], [r * 1.15, 14], [r * 0.35, r * 0.72], [-r * 0.7, r * 0.88], [-r * 0.85, 0], [-r * 0.7, -r * 0.88], [r * 0.35, -r * 0.72]]);
    ctx.fill();
    ctx.strokeStyle = st.color; ctx.lineWidth = 2.6; ctx.stroke();

    // presas / dentes de luz
    ctx.fillStyle = '#ffffff';
    for (const s of [-1, 1]) {
      poly(ctx, [[r * 0.82, s * 10], [r * 1.12, s * 19], [r * 0.92, s * 6]]); ctx.fill();
    }

    // detalhes dourados do focinho
    ctx.strokeStyle = st.accent; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(-r * 0.55, 0); ctx.lineTo(r * 1.05, 0); ctx.stroke();
    ctx.beginPath(); ctx.arc(r * 0.45, 0, 9 * pulse, 0, 6.2832); ctx.fillStyle = st.accent; ctx.fill();

    // olhos flamejantes
    for (const s of [-1, 1]) {
      ctx.fillStyle = '#070812';
      poly(ctx, [[4, s * 10], [22, s * 17], [14, s * 28], [-6, s * 22]]); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.ellipse(9, s * 18, 5, 3.2, s * 0.3, 0, 6.2832); ctx.fill();
      GlowCache.draw(ctx, 10, s * 18, 18 * pulse, st.accent, 0.9);
    }

    // boca energética quando dispara
    GlowCache.draw(ctx, r * 1.25, 0, 18 + 26 * fire, st.color, 0.65 + 0.35 * fire);

    // bigodes compridos ondulando (assinatura de dragão chinês!)
    ctx.save();
    ctx.strokeStyle = st.accent;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    for (const s of [-1, 1]) {
      const w1 = Math.sin(t * 9 + s) * 14, w2 = Math.cos(t * 7 + s) * 18;
      ctx.beginPath();
      ctx.moveTo(r * 1.0, s * 12);
      ctx.bezierCurveTo(r * 1.5, s * 36 + w1, r * 0.9, s * 66 + w2, r * 0.3, s * 86 + w1);
      ctx.stroke();
    }
    ctx.restore();

    if (flash > 0.02) {
      ctx.globalAlpha = Math.min(1, flash * 1.3);
      ctx.fillStyle = '#ffffff';
      poly(ctx, [[r * 1.15, -14], [r * 1.32, 0], [r * 1.15, 14], [r * 0.35, r * 0.72], [-r * 0.7, r * 0.88], [-r * 0.85, 0], [-r * 0.7, -r * 0.88], [r * 0.35, -r * 0.72]]);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  },
};
