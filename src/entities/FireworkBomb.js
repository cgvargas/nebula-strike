import { Config } from '../core/Config.js';
import { lerp } from '../core/Math.js';
import { GlowCache } from '../render/GlowCache.js';

// Explosivo prêmio da Fase de Bônus (>79%): sobe lentamente estilo fogos de artifício até o centro da tela.
export class FireworkBomb {
  constructor(x, y, world, pid = -1) {
    this.x = this.px = x;
    this.y = this.py = y;
    this.tx = world.width / 2;
    this.ty = world.height * 0.45;
    this.pid = pid;
    this.t = 0;
    this.angle = -Math.PI / 2;
    this.dead = false;
    this.exploded = false;
  }

  update(dt) {
    this.px = this.x;
    this.py = this.y;
    this.t += dt;
    const dx = this.tx - this.x, dy = this.ty - this.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 18) {
      this.x = this.tx;
      this.y = this.ty;
      this.exploded = true;
      this.dead = true;
      return;
    }
    const sp = Config.bomb.riseSpeed;
    const dirX = dx / dist, dirY = dy / dist;
    // leve serpenteio estilo foguete de artifício subindo
    const wob = Math.sin(this.t * 11) * 55;
    const vx = dirX * sp - dirY * wob;
    const vy = dirY * sp + dirX * wob;
    this.x += vx * dt;
    this.y += vy * dt;
    this.angle = Math.atan2(vy, vx);
  }

  render(ctx, alpha) {
    const x = lerp(this.px, this.x, alpha), y = lerp(this.py, this.y, alpha);
    const pulse = 0.85 + 0.2 * Math.sin(this.t * 28);

    GlowCache.draw(ctx, x, y, 44 * pulse, '#ffd34d', 0.85);
    GlowCache.draw(ctx, x, y, 24 * pulse, '#ff2bd6', 0.7);

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(this.angle);

    // cauda luminosa de fogos
    ctx.globalCompositeOperation = 'lighter';
    const fg = ctx.createLinearGradient(-8, 0, -48 * pulse, 0);
    fg.addColorStop(0, '#ffffff');
    fg.addColorStop(0.35, '#ffd34d');
    fg.addColorStop(1, '#ff2bd600');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-8, -6); ctx.lineTo(-48 * pulse, 0); ctx.lineTo(-8, 6);
    ctx.closePath(); ctx.fill();

    // corpo do foguete estelar
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#fff5d6';
    ctx.beginPath();
    ctx.moveTo(18, 0); ctx.lineTo(-6, -8); ctx.lineTo(-10, 0); ctx.lineTo(-6, 8);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 2; ctx.stroke();

    // anel energético giratório
    ctx.globalCompositeOperation = 'lighter';
    ctx.rotate(this.t * 7);
    ctx.strokeStyle = '#ff2bd6'; ctx.lineWidth = 2;
    ctx.setLineDash([7, 5]);
    ctx.beginPath(); ctx.arc(0, 0, 16, 0, 6.2832); ctx.stroke();
    ctx.restore();
  }
}
