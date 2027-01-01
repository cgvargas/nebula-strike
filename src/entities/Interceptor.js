import { Enemy } from './Enemy.js';
import { Bullet } from './Bullet.js';
import { ShipArt } from '../render/ShipArt.js';

// Atira em mergulho (tiros mirados no jogador). 1 HP.
export class Interceptor extends Enemy {
  constructor(opts) {
    super(opts);
    this.kind = 'interceptor'; this.hp = 1; this.radius = 23; this.attackDur = 3.2;
    this.color = '#ff8a2a'; this.explosionSize = 1; this.shake = 0.25;
    this.fireCd = 0.3; this.shots = 0;
  }

  attackTick(dt, ctx) {
    this.fireCd -= dt;
    const list = ctx.players ? ctx.players.filter((pl) => pl.alive) : (ctx.player?.alive ? [ctx.player] : []);
    if (this.t < 0.22 || this.t > 0.72 || this.fireCd > 0 || this.shots >= 3 || !list.length) return;
    let p = list[0], bd = Infinity;
    for (const pl of list) { const d = (pl.x - this.x) ** 2 + (pl.y - this.y) ** 2; if (d < bd) { bd = d; p = pl; } }
    const dx = p.x - this.x, dy = p.y - this.y;
    if (dy < 80) return; // já passou do jogador
    this.fireCd = 0.45; this.shots++; this.fireFlash = 1;
    const len = Math.hypot(dx, dy), sp = this.bulletSpeed;
    ctx.bullets.push(new Bullet(this.x, this.y + 22, dx / len * sp, dy / len * sp, 'enemy', '#ff5a3c'));
    ctx.ev.emit('enemyFire');
  }

  art(ctx, o) { ShipArt.drawInterceptor(ctx, 0, 0, o); }
}
