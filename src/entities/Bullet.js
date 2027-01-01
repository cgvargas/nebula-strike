import { GlowCache, hex6 } from '../render/GlowCache.js';

// Tiro (do jogador ou inimigo). `owner` permite colisões distintas depois.
export class Bullet {
  constructor(x, y, vx, vy, owner = 'player', color = '#44ddff', damage = 1, pid = -1) {
    this.x = x; this.y = y; this.px = x; this.py = y;
    this.vx = vx; this.vy = vy;
    this.owner = owner; this.color = hex6(color); this.damage = damage;
    this.pid = pid;
    this.radius = 5;
    this.dead = false;
  }

  update(dt, world) {
    this.px = this.x; this.py = this.y;
    this.x += this.vx * dt; this.y += this.vy * dt;
    if (this.y < -60 || this.y > world.height + 60 || this.x < -60 || this.x > world.width + 60) this.dead = true;
  }

  render(ctx, alpha) {
    const x = this.px + (this.x - this.px) * alpha;
    const y = this.py + (this.y - this.py) * alpha;
    if (this.owner === 'enemy') { // orbe energético
      GlowCache.draw(ctx, x, y, 28, this.color, 0.95);
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(x, y, 4, 0, 6.2832); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      return;
    }
    ctx.globalCompositeOperation = 'lighter';
    GlowCache.draw(ctx, x, y, 22, this.color, 0.9);
    const g = ctx.createLinearGradient(x, y - 22, x, y + 22);
    g.addColorStop(0, this.color + '00'); g.addColorStop(0.5, '#ffffff'); g.addColorStop(1, this.color + '00');
    ctx.fillStyle = g;
    ctx.fillRect(x - 2.5, y - 22, 5, 44);
    ctx.globalCompositeOperation = 'source-over';
  }
}
