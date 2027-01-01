import { Config } from '../core/Config.js';
import { clamp, approach, lerp, easeInOutSine } from '../core/Math.js';
import { ShipArt } from '../render/ShipArt.js';
import { GlowCache } from '../render/GlowCache.js';
import { Bullet } from './Bullet.js';

// Nave do jogador. `ships` guarda os deslocamentos laterais de cada casco:
// [0] = simples; [-D, +D] = Dual Fighter. Tiro, hitbox e largura derivam disso.
// Acoplagem: `dock` anima o casco antigo para -D e o resgatado voando até +D.
export class Player {
  constructor(world, id = 0, homeX = null) {
    this.world = world;
    this.id = id;
    this.homeX = homeX;
    this.y = world.height - 130;
    this.style = 0; // 0 = Jogador 1 (azul); 1 = Jogador 2 (vermelha, asas invertidas, tiro duplo)
    this.laser = { ammo: 1, active: false, cd: 0, wait: 0, locked: false, beams: [] };
    this.reset();
  }

  reset() {
    this.x = this.homeX ?? this.world.width / 2; this.px = this.x;
    this.vx = 0; this.cool = 0; this.time = 0; this.flash = 0;
    this.ships = [0];
    this.alive = true;
    this.invuln = 0;
    this.dock = null;
    this.justDocked = false;
  }

  get dual() { return this.ships.length > 1; }
  get vulnerable() { return this.alive && this.invuln <= 0; }

  // Deslocamentos atuais dos cascos (considera a animação de acoplagem).
  get offsets() {
    if (this.dock) return [-Config.capture.dualOffset * easeInOutSine(this.dock.t)];
    return this.ships;
  }

  // Hitbox em círculos (um por casco). `idx` identifica qual casco foi atingido.
  get hitCircles() { return this.alive ? this.offsets.map((o, idx) => ({ x: this.x + o, y: this.y, r: 16, idx })) : []; }

  get halfWidth() { return 30 + Math.max(...this.offsets.map(Math.abs)); }

  destroy() { this.alive = false; this.dock = null; }
  respawn() { this.reset(); this.invuln = Config.player.invuln; }

  // Perde só um casco da nave dupla (sem perder vida). Retorna a posição do casco perdido.
  loseShip(idx) {
    const lostX = this.x + this.ships[idx];
    this.x += this.ships[1 - idx];
    this.px = this.x;
    this.ships = [0];
    this.invuln = 1.6;
    return { x: lostX, y: this.y };
  }

  startDock(sx, sy) {
    if (!this.alive || this.dock || this.dual) return false;
    this.dock = { sx, sy, t: 0 };
    return true;
  }

  update(dt, input, bullets) {
    if (!this.alive) return 0;
    const p = Config.player;
    this.time += dt;
    this.invuln = Math.max(0, this.invuln - dt);
    if (this.dock) {
      this.dock.t += dt / Config.capture.dockDur;
      if (this.dock.t >= 1) {
        const D = Config.capture.dualOffset;
        this.ships = [-D, D]; this.dock = null; this.justDocked = true;
      }
    }
    this.px = this.x;
    const axis = input.axisX;
    if (axis) this.vx = clamp(this.vx + axis * p.accel * dt, -p.maxSpeed, p.maxSpeed);
    else this.vx = approach(this.vx, 0, p.friction * dt);
    const hw = this.halfWidth;
    this.x = clamp(this.x + this.vx * dt, hw, this.world.width - hw);
    if (this.x === hw || this.x === this.world.width - hw) this.vx = 0;

    this.flash = Math.max(0, this.flash - dt * 6);
    this.cool -= dt;
    if (input.firing && this.cool <= 0) {
      this.cool = p.fireRate;
      let fired = 0;
      if (this.style === 1) {
        // Jogador 2: 2 tiros paralelos bem próximos em cada casco
        for (const o of this.offsets) {
          for (const d of [-7, 7]) {
            bullets.push(new Bullet(this.x + o + d, this.y - 44, 0, -p.bulletSpeed, 'player', '#ffae33', 1, this.id));
            fired++;
          }
        }
      } else {
        for (const o of this.offsets) {
          bullets.push(new Bullet(this.x + o, this.y - 44, 0, -p.bulletSpeed, 'player', '#44ddff', 1, this.id));
          fired++;
        }
      }
      return fired; // número de projéteis disparados
    }
    return 0;
  }

  render(ctx, alpha) {
    if (!this.alive) return;
    if (this.invuln > 0 && Math.floor(this.time * 14) % 2 === 0) ctx.globalAlpha = 0.35;
    const x = this.px + (this.x - this.px) * alpha;
    const bank = this.vx / Config.player.maxSpeed;
    const opts = { t: this.time, thrust: 0.6 + Math.abs(bank) * 0.4, bank, style: this.style };
    for (const o of this.offsets) {
      ShipArt.flashed(ctx, x + o, this.y, this.flash, (c) => ShipArt.drawPlayer(c, 0, 0, opts));
    }
    if (this.dock) { // nave resgatada voando até o lado da principal
      const e = easeInOutSine(this.dock.t);
      const ix = lerp(this.dock.sx, x + Config.capture.dualOffset, e), iy = lerp(this.dock.sy, this.y, e);
      GlowCache.draw(ctx, ix, iy, 30 + 40 * (1 - e), this.style === 1 ? '#ff334b' : '#33e6ff', 0.6);
      ctx.save();
      ctx.translate(ix, iy); ctx.rotate((1 - e) * Math.PI * 4);
      ShipArt.drawPlayer(ctx, 0, 0, opts);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
}
