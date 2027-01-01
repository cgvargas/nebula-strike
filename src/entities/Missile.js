import { Config } from '../core/Config.js';
import { clamp, lerp } from '../core/Math.js';
import { ShipArt } from '../render/ShipArt.js';

const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// Míssil teleguiado: sai em leque, acelera e curva (taxa de giro limitada) em direção ao alvo.
export class Missile {
  constructor(x, y, side, pid = -1) {
    this.x = this.px = x; this.y = this.py = y;
    this.angle = -Math.PI / 2 + side * 0.55;   // sobe abrindo para o lado
    this.speed = Config.missile.speed0;
    this.t = 0; this.time = Math.random() * 10;
    this.target = null;
    this.pid = pid;
    this.radius = 9;
    this.dead = false;
  }

  // Escolhe o inimigo mais próximo que ainda não é alvo do míssil irmão.
  pickTarget(enemies, taken = new Set()) {
    let best = null, bd = Infinity;
    for (const e of enemies) {
      if (e.dead || !e.alive || taken.has(e)) continue;
      const d = (e.x - this.x) ** 2 + (e.y - this.y) ** 2;
      if (d < bd) { bd = d; best = e; }
    }
    this.target = best;
    if (best) taken.add(best);
  }

  update(dt, enemies, world) {
    const M = Config.missile;
    this.px = this.x; this.py = this.y;
    this.t += dt; this.time += dt;
    if (!this.target || this.target.dead || !this.target.alive) this.pickTarget(enemies);
    if (this.target) {
      const desired = Math.atan2(this.target.y - this.y, this.target.x - this.x);
      const rate = (this.t < 0.18 ? 2.2 : M.turn) * dt;
      this.angle += clamp(wrapAngle(desired - this.angle), -rate, rate);
    }
    this.speed = Math.min(M.speedMax, M.speed0 + this.t * M.accel);
    this.x += Math.cos(this.angle) * this.speed * dt;
    this.y += Math.sin(this.angle) * this.speed * dt;
    if (this.t > 5 || this.y < -100 || this.y > world.height + 100 || this.x < -100 || this.x > world.width + 100) this.dead = true;
  }

  render(ctx, alpha) {
    ShipArt.drawMissile(ctx, lerp(this.px, this.x, alpha), lerp(this.py, this.y, alpha), { angle: this.angle, t: this.time });
  }
}
