import { Config } from '../core/Config.js';
import { GlowCache } from '../render/GlowCache.js';

// Feixe laser contínuo do jogador (usado apenas contra Bosses, tecla ESPAÇO).
// Desenha aura aditiva, núcleo branco pulsante, ondas de energia e explosão de impacto no casco.
export const LaserBeam = {
  // Calcula o Y onde o feixe vertical em `x` (partindo de `y0` para cima) atinge o Boss, ou 0 se errar.
  hitY(x, y0, boss) {
    if (!boss || boss.dead || !boss.alive) return { hit: false, y: 0, segIdx: -1 };
    if (boss.laserHit) return boss.laserHit(x, y0);
    const r = boss.radius + Config.laser.width * 0.45;
    const dx = x - boss.x;
    if (Math.abs(dx) > r) return { hit: false, y: 0, segIdx: -1 };
    const dy = Math.sqrt(r * r - dx * dx);
    const contact = boss.y + dy * 0.72; // encosta um pouco dentro da silhueta para parecer colisão real
    if (contact > y0) return { hit: false, y: 0, segIdx: -1 };
    return { hit: true, y: Math.max(0, contact), segIdx: 0 };
  },

  render(ctx, x, y0, endY, hitting, t) {
    const pulse = 0.88 + 0.16 * Math.sin(t * 58) + 0.08 * Math.sin(t * 113);
    const w = Config.laser.width * pulse;
    const h = y0 - endY;
    if (h <= 0) return;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // 1. aura larga suave
    const gOut = ctx.createLinearGradient(x - w * 2.1, 0, x + w * 2.1, 0);
    gOut.addColorStop(0, 'rgba(51,230,255,0)');
    gOut.addColorStop(0.5, 'rgba(51,230,255,0.45)');
    gOut.addColorStop(1, 'rgba(51,230,255,0)');
    ctx.fillStyle = gOut;
    ctx.fillRect(x - w * 2.1, endY, w * 4.2, h);

    // 2. corpo médio brilhante
    const gMid = ctx.createLinearGradient(x - w * 0.85, 0, x + w * 0.85, 0);
    gMid.addColorStop(0, 'rgba(110,245,255,0)');
    gMid.addColorStop(0.3, 'rgba(110,245,255,0.85)');
    gMid.addColorStop(0.5, 'rgba(255,255,255,1)');
    gMid.addColorStop(0.7, 'rgba(110,245,255,0.85)');
    gMid.addColorStop(1, 'rgba(110,245,255,0)');
    ctx.fillStyle = gMid;
    ctx.fillRect(x - w * 0.85, endY, w * 1.7, h);

    // 3. núcleo sólido branco quente
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x - w * 0.28, endY, w * 0.56, h);

    // 4. filamentos helicoidais de energia subindo pelo feixe
    ctx.strokeStyle = 'rgba(200,252,255,0.8)';
    ctx.lineWidth = 2;
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      for (let y = y0; y >= endY; y -= 26) {
        const ox = Math.sin((y0 - y) * 0.045 - t * 32) * w * 0.72 * dir;
        if (y === y0) ctx.moveTo(x + ox, y);
        else ctx.lineTo(x + ox, y);
      }
      ctx.stroke();
    }

    // 5. anel / flash na boca do canhão da nave
    GlowCache.draw(ctx, x, y0, 34 * pulse, '#8ff3ff', 0.9);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(x, y0, w * 0.85, w * 0.48, 0, 0, 6.2832); ctx.fill();

    // 6. efeito de impacto contínuo no ponto de contato com o boss
    if (hitting) {
      const r = 46 * pulse;
      GlowCache.draw(ctx, x, endY, r * 1.55, '#33e6ff', 0.95);
      GlowCache.draw(ctx, x, endY, r * 0.8, '#ffffff', 1);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.ellipse(x, endY, w * 2.2 * pulse, w * 0.85 * pulse, 0, 0, 6.2832); ctx.stroke();
      ctx.strokeStyle = '#8ff3ff';
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        const a = Math.PI * 0.15 + Math.random() * Math.PI * 0.7;
        const len = 18 + Math.random() * 34;
        ctx.beginPath();
        ctx.moveTo(x, endY);
        ctx.lineTo(x + Math.cos(a) * len * (i % 2 ? 1 : -1), endY + Math.sin(a) * len * 0.8);
        ctx.stroke();
      }
    }
    ctx.restore();
  },
};
