import { Config } from '../core/Config.js';
import { lerp, rand } from '../core/Math.js';
import { evalPath, pathAngle, retarget, makeEntry, makeAttack, makeReturn } from '../systems/Paths.js';
import { GlowCache } from '../render/GlowCache.js';
import { ShipArt } from '../render/ShipArt.js';

// Base dos inimigos. Estados: waiting -> entering -> formation <-> attacking -> returning -> formation
// Subclasses definem: kind, hp, radius, attackDur, color, art(ctx, opts) e (opcional) attackTick/startAttack.
export class Enemy {
  constructor({ formation, col, row, delay = 0, side = 1, variant = 0, entryDur = Config.enemy.entryDur }) {
    this.formation = formation;
    this.col = col; this.row = row;
    this.delay = delay; this.side = side; this.variant = variant; this.entryDur = entryDur;
    this.state = 'waiting';
    this.x = this.px = -300; this.y = this.py = -300;
    this.angle = 0;
    this.t = 0; this.dur = 1; this.segs = null;
    this.time = rand(0, 10);
    this.flash = 0; this.fireFlash = 0;
    this.dead = false;
    this.bulletSpeed = Config.enemy.bulletSpeed;
    this.speed = 1;
    this._slot = { x: 0, y: 0 };
    this.hp = 1; this.radius = 20; this.attackDur = 3; this.kind = 'drone'; this.color = '#7dff5a'; this.glowR = 38;
    this.explosionSize = 1; this.shake = 0.25;
    this.liveDy = -110;       // de que lado do slot a curva final chega (-110 = por cima)
    this.faceDown = false;    // força o ângulo 0 durante o retorno
    this.leader = null;       // Commander sendo escoltado (quando state === 'escorting')
    this.escortOff = null;    // { lx, ly } relativos ao líder (ly > 0 = à frente)
  }

  get alive() { return !this.dead && this.state !== 'waiting'; } // alvo válido
  get inFormation() { return this.state === 'formation'; }

  points() { const [f, d] = Config.points[this.kind]; return this.state === 'formation' ? f : d; }

  hit(dmg) {
    this.hp -= dmg; this.flash = 1;
    if (this.hp <= 0) { this.dead = true; return 'dead'; }
    return 'hit';
  }

  startAttack(player, world, params, rules) {
    this.leader = null; this.escortOff = null;
    this.bulletSpeed = params.bulletSpeed;
    this.speed = params.speed;
    this.segs = makeAttack(this, player, world);
    this.t = 0; this.dur = this.attackDur / this.speed;
    this.state = 'attacking';
    this.shots = 0;
  }

  // Acompanha um Commander descendo em ataque/captura, posicionada à frente em formação V.
  startEscort(leader, lx, ly, params) {
    this.leader = leader;
    this.escortOff = { lx, ly };
    this.bulletSpeed = params.bulletSpeed;
    this.speed = params.speed;
    this.state = 'escorting';
    this.shots = 0;
  }

  // Quando o líder morre ou liga o raio trator, a escolta continua descendo suavemente e sai pela base.
  _releaseEscort(ctx) {
    const { x, y } = this, h = ctx.world.height;
    const dx = this.escortOff ? this.escortOff.lx * 2.2 : 0;
    const p0 = { x, y };
    const p1 = { x: x + dx * 0.4, y: y + 120 };
    const p2 = { x: x + dx * 0.8, y: h * 0.88 };
    const p3 = { x: x + dx, y: h + 90 };
    this.leader = null; this.escortOff = null;
    this.segs = [[p0, p1, p2, p3]];
    this.t = 0; this.dur = 1.25 / this.speed;
    this.state = 'attacking';
  }

  attackTick() {}

  _place(p, snap = false) {
    this.x = p.x; this.y = p.y;
    if (snap) { this.px = this.x; this.py = this.y; }
  }

  _live() { retarget(this.segs, this.formation.slot(this.col, this.row, this._slot), this.liveDy); }

  update(dt, ctx) {
    this.px = this.x; this.py = this.y;
    this.time += dt;
    this.flash = Math.max(0, this.flash - dt * 8);
    this.fireFlash = Math.max(0, this.fireFlash - dt * 5);

    switch (this.state) {
      case 'waiting':
        this.delay -= dt;
        if (this.delay <= 0) {
          this.segs = makeEntry(ctx.world.width, ctx.world.height, this.side, this.variant);
          this.t = 0; this.dur = this.entryDur; this.state = 'entering';
          this._live();
          this._place(evalPath(this.segs, 0), true);
        }
        break;

      case 'entering':
      case 'returning': {
        this.t += dt / this.dur;
        this._live();
        if (this.t >= 1) {
          this.state = 'formation';
          this.faceDown = false; this.liveDy = -110;
          this._place(this.formation.slot(this.col, this.row, this._slot));
          this.angle = 0;
        } else {
          this._place(evalPath(this.segs, this.t));
          this.angle = this.faceDown ? 0 : pathAngle(this.segs, this.t);
        }
        break;
      }

      case 'formation': {
        this._place(this.formation.slot(this.col, this.row, this._slot));
        this.angle = lerp(this.angle, 0, Math.min(1, dt * 10));
        break;
      }

      case 'escorting': {
        const L = this.leader;
        if (!L || L.dead || (L.state !== 'attacking' && L.state !== 'capturing')) {
          this._releaseEscort(ctx);
          break;
        }
        const a = L.angle, { lx, ly } = this.escortOff;
        // eixo frente (angle=0 -> (0, +1)) e direita ((+1, 0))
        const tx = L.x + Math.cos(a) * lx - Math.sin(a) * ly;
        const ty = L.y + Math.sin(a) * lx + Math.cos(a) * ly;
        const k = Math.min(1, dt * 7.5);
        this.x = lerp(this.x, tx, k);
        this.y = lerp(this.y, ty, k);
        this.angle = lerp(this.angle, a, Math.min(1, dt * 9));
        // Interceptor escoltando pode disparar uma vez durante o mergulho
        if (L.state === 'attacking' && L.t > 0.25 && L.t < 0.7) {
          this.t = L.t;
          this.attackTick(dt, ctx);
        }
        break;
      }

      case 'attacking':
        this.t += dt / this.dur;
        if (this.t >= 1) {
          const s = this.formation.slot(this.col, this.row, this._slot);
          this.segs = makeReturn(s, Math.random() < 0.5 ? 1 : -1);
          this.t = 0; this.dur = 1.3; this.state = 'returning';
          this._place(evalPath(this.segs, 0), true);
        } else {
          this._place(evalPath(this.segs, this.t));
          this.angle = pathAngle(this.segs, this.t);
          this.attackTick(dt, ctx);
        }
        break;
    }
  }

  art() {}

  render(ctx, alpha) {
    if (this.state === 'waiting') return;
    const x = lerp(this.px, this.x, alpha), y = lerp(this.py, this.y, alpha);
    GlowCache.draw(ctx, x, y, this.glowR, this.color, 0.28);
    const o = { t: this.time, angle: this.angle, fire: this.fireFlash };
    ShipArt.flashed(ctx, x, y, this.flash, (c) => this.art(c, o));
  }
}
