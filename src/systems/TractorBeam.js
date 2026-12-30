import { Config } from '../core/Config.js';
import { GlowCache } from '../render/GlowCache.js';

// Raio trator cônico: preenchimento em gradiente, bordas onduladas (distorção),
// anéis de energia concêntricos subindo em direção ao Commander e fachos tracejados.
// Usa cmd.x, cmd.y, cmd.beamAmount (0..1) e cmd.beamLen.
const hw = (s) => 14 + s * Config.capture.beamSpread; // meia-largura a s unidades do vértice

export const TractorBeam = {
  halfWidth: hw,

  // Comprimento total do raio: do Commander (parado em stopY) até a altura da nave do jogador.
  length(world) { return world.height - 116 - world.height * Config.capture.stopY; },

  contains(cmd, x, y) {
    const s = y - (cmd.y + 26), L = cmd.beamLen * cmd.beamAmount;
    return s > 0 && s < L && Math.abs(x - cmd.x) < hw(s) * 0.85;
  },

  render(ctx, cmd, t) {
    const a = cmd.beamAmount;
    if (a <= 0.01) return;
    const x0 = cmd.x, y0 = cmd.y + 26, L = cmd.beamLen * a;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // cone
    const g = ctx.createLinearGradient(0, y0, 0, y0 + L);
    g.addColorStop(0, 'rgba(143,243,255,0.55)');
    g.addColorStop(0.5, 'rgba(120,150,255,0.22)');
    g.addColorStop(1, 'rgba(182,108,255,0.06)');
    const N = 24;
    const wob = (s) => Math.sin(s * 0.045 - t * 9) * 4 * (s / L + 0.2); // distorção das bordas
    ctx.fillStyle = g;
    ctx.beginPath();
    for (let i = 0; i <= N; i++) { const s = L * i / N; ctx.lineTo(x0 - hw(s) + wob(s), y0 + s); }
    for (let i = N; i >= 0; i--) { const s = L * i / N; ctx.lineTo(x0 + hw(s) + wob(s + 40), y0 + s); }
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(190,240,255,0.55)'; ctx.lineWidth = 1.8; ctx.stroke();

    // fachos de luz descendo
    ctx.lineWidth = 1.5; ctx.setLineDash([22, 26]);
    for (let k = 0; k < 6; k++) {
      const f = (k + 0.5) / 3 - 1;
      ctx.strokeStyle = `rgba(200,240,255,${0.16 + 0.1 * Math.sin(t * 5 + k)})`;
      ctx.lineDashOffset = -t * 180 - k * 9;
      ctx.beginPath(); ctx.moveTo(x0 + f * hw(0), y0); ctx.lineTo(x0 + f * hw(L), y0 + L); ctx.stroke();
    }
    ctx.setLineDash([]);

    // anéis concêntricos subindo (efeito de sucção)
    const spacing = 44, off = spacing - ((t * 150) % spacing);
    for (let s = off, k = 0; s < L; s += spacing, k++) {
      const w = hw(s), fade = Math.min(1, (L - s) / 120) * Math.min(1, s / 30);
      ctx.globalAlpha = fade * 0.85;
      ctx.strokeStyle = k % 2 ? '#8ff3ff' : '#c49bff';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.ellipse(x0, y0 + s, w, w * 0.2, 0, 0, 6.2832); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    GlowCache.draw(ctx, x0, y0, 64 * a, '#8ff3ff', 0.8);
  },
};
