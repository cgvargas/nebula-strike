import { Config } from '../core/Config.js';
import { Settings } from '../core/Settings.js';
import { clamp, lerp, easeOutCubic, rand } from '../core/Math.js';
import { Bullet } from './Bullet.js';
import { GlowCache } from '../render/GlowCache.js';
import { ShipArt } from '../render/ShipArt.js';

// Entidade Boss: nave grande com barra de vida, 2 fases (<50% HP) e padrões de TIRO CONTÍNUO.
// Os 3 modelos (id 0, 1, 2) têm arte, paleta e coreografia de tiros próprios.
export class Boss {
  constructor(def, world, cycle = 0, coop = false) {
    this.def = def;
    this.id = def.id;
    this.name = def.name;
    this.sub = def.sub;
    this.kind = 'boss';
    this.isBoss = true;
    const hpMul = Settings.diff().bossHp * (1 + cycle * Config.boss.hpScalePerCycle) * (coop ? Config.coop.bossHpMul : 1);
    this.maxHp = Math.round(def.hp * hpMul);
    this.hp = this.maxHp;
    this.shownHp = this.maxHp; // barra fantasma (anima o dano sofrido)
    this.radius = def.radius;
    this.color = def.color;
    this.color2 = def.color2;
    this.pointsVal = Math.round(def.points * (1 + cycle * 0.4));
    this.explosionSize = 2.8;
    this.shake = 0.9;

    this.x = this.px = world.width / 2;
    this.y = this.py = -160;
    this.targetY = Math.max(220, world.height * 0.22);
    this.state = 'entering'; // entering | fighting | phaseShift
    this.phase = 1;
    this.t = 0;
    this.time = 0;
    this.flash = 0;
    this.fireFlash = 0;
    this.pattern = 0;
    this.patT = 0;
    this.fireCd = 0.2;
    this.seq = 0;         // contador para sequências alternadas
    this.shiftT = 0;
    this.spin = 0;
    this.dead = false;
    this.harmless = false;
  }

  get alive() { return !this.dead && this.state !== 'waiting'; }

  points() { return this.pointsVal; }

  hit(dmg) {
    if (this.state === 'entering') dmg *= 0.25; // blindado na chegada dramática
    this.hp = Math.max(0, this.hp - dmg);
    this.flash = 1;
    if (this.hp <= 0) { this.dead = true; return 'dead'; }
    if (this.phase === 1 && this.hp <= this.maxHp * 0.5) {
      this.phase = 2;
      this.color = this.color2;
      this.state = 'phaseShift';
      this.shiftT = 0.85;
      this.patT = 0;
      this.fireCd = 0.25;
      return 'phase';
    }
    return 'hit';
  }

  // Disparo auxiliar com velocidade escalada pela dificuldade e fase.
  shoot(ctx, x, y, angle, speed, color = this.color) {
    const sp = speed * (this.phase >= 2 ? 1.14 : 1) * Settings.diff().bullet;
    const b = new Bullet(x, y, Math.cos(angle) * sp, Math.sin(angle) * sp, 'enemy', color);
    b.radius = 6;
    ctx.bullets.push(b);
    this.fireFlash = 1;
  }

  aim(ctx, x, y) {
    const list = ctx.players ? ctx.players.filter((pl) => pl.alive) : (ctx.player?.alive ? [ctx.player] : []);
    if (!list.length) return Math.PI / 2;
    let p = list[0], bd = Infinity;
    for (const pl of list) { const d = (pl.x - x) ** 2 + (pl.y - y) ** 2; if (d < bd) { bd = d; p = pl; } }
    return Math.atan2(p.y - y, p.x - x);
  }

  update(dt, ctx) {
    this.px = this.x; this.py = this.y;
    this.time += dt;
    this.flash = Math.max(0, this.flash - dt * 9);
    this.fireFlash = Math.max(0, this.fireFlash - dt * 6);
    // barra fantasma acompanha o HP suavemente
    if (this.shownHp > this.hp) this.shownHp = Math.max(this.hp, this.shownHp - this.maxHp * 0.32 * dt);

    const W = ctx.world.width;
    const margin = Math.max(150, this.radius + 70);
    const sway = Math.max(80, W / 2 - margin);

    if (this.state === 'entering') {
      this.t += dt / 2.2;
      this.y = lerp(-160, this.targetY, easeOutCubic(clamp(this.t, 0, 1)));
      this.x = W / 2;
      if (this.t >= 1) { this.state = 'fighting'; this.t = 0; this.patT = 0; this.fireCd = 0.55; }
      return;
    }

    if (this.state === 'phaseShift') {
      this.shiftT -= dt;
      this.x += rand(-4, 4);
      if (this.shiftT <= 0) { this.state = 'fighting'; this.fireCd = 0.15; }
      return;
    }

    // movimento contínuo pela parte superior (Boss 1 mais calmo para facilitar leitura)
    const spd = this.id === 0 ? (this.phase >= 2 ? 0.62 : 0.4) : (this.phase >= 2 ? 0.85 : 0.55);
    this.t += dt * spd;
    this.x = clamp(W / 2 + Math.sin(this.t) * sway, margin, W - margin);
    this.y = this.targetY + Math.sin(this.t * 2.1) * 26;

    // padrões contínuos de ataque
    this.patT += dt;
    this.fireCd -= dt;
    if (this.id === 0) this._titanAttack(dt, ctx);
    else if (this.id === 1) this._valkyrieAttack(dt, ctx);
    else this._eclipseAttack(dt, ctx);
  }

  // ---- Boss 1: TITAN MK-IV (mais lento, cadenciado e com 3 sequências distintas) ----
  _titanAttack(dt, ctx) {
    const p2 = this.phase >= 2;
    const durs = [3.6, 3.4, 3.0];
    if (this.patT >= durs[this.pattern]) {
      this.pattern = (this.pattern + 1) % 3;
      this.patT = 0;
      this.seq = 0;
      this.fireCd = p2 ? 0.42 : 0.58; // respiro entre sequências
      return;
    }
    if (this.fireCd > 0) return;

    if (this.pattern === 0) {
      // Sequência 1: salva dupla lenta em grupos de 3 com pausa curta
      const burstIdx = this.seq % 3;
      this.seq++;
      this.fireCd = burstIdx === 2 ? (p2 ? 0.68 : 0.88) : (p2 ? 0.28 : 0.38);
      const tilt = (burstIdx - 1) * 0.1;
      this.shoot(ctx, this.x - 77, this.y + 66, Math.PI / 2 - tilt, 285);
      this.shoot(ctx, this.x + 77, this.y + 66, Math.PI / 2 + tilt, 285);
    } else if (this.pattern === 1) {
      // Sequência 2: leque aberto e lento com corredores largos para desviar
      this.fireCd = p2 ? 0.52 : 0.68;
      const n = p2 ? 5 : 3, spread = p2 ? 1.25 : 0.92;
      const off = (this.seq % 2 === 0 ? -0.09 : 0.09);
      this.seq++;
      for (let i = 0; i < n; i++) {
        const a = Math.PI / 2 + off + (i / (n - 1) - 0.5) * spread;
        this.shoot(ctx, this.x, this.y + 52, a, 255, p2 ? '#ff8a2a' : '#66f0ff');
      }
    } else {
      // Sequência 3: tiro único escalonado (esquerda -> centro -> direita -> centro)
      this.fireCd = p2 ? 0.2 : 0.27;
      const slots = [-77, 0, 77, 0];
      const ox = slots[this.seq % slots.length];
      this.seq++;
      const a = ox === 0 ? this.aim(ctx, this.x, this.y + 60) : Math.PI / 2 + Math.sign(ox) * 0.06;
      this.shoot(ctx, this.x + ox, this.y + 62, a, 305, p2 ? '#ff8a2a' : '#8ff3ff');
    }
    ctx.ev.emit('enemyFire');
  }

  // ---- Boss 2: VALKYRIE PRISM (equilibrado: espirais mais abertas, cortinas espaçadas e emissores alternados) ----
  _valkyrieAttack(dt, ctx) {
    const p2 = this.phase >= 2;
    const durs = [3.8, 3.2, 2.6];
    if (this.patT >= durs[this.pattern]) {
      this.pattern = (this.pattern + 1) % 3;
      this.patT = 0;
      this.fireCd = p2 ? 0.42 : 0.52;
      return;
    }
    this.spin += dt * (p2 ? 2.0 : 1.35);
    if (this.fireCd > 0) return;

    if (this.pattern === 0) {
      // espiral mais aberta e legível
      this.fireCd = p2 ? 0.16 : 0.21;
      const arms = p2 ? 3 : 2;
      for (let i = 0; i < arms; i++) {
        const a = this.spin + i * (Math.PI * 2 / arms);
        this.shoot(ctx, this.x + Math.cos(a) * 38, this.y + Math.sin(a) * 38, a, 280, i % 2 ? this.color : (p2 ? '#ff4d88' : '#33e6ff'));
      }
      if (p2) {
        const a = -this.spin * 1.1;
        this.shoot(ctx, this.x, this.y, a, 250, '#ffffff');
      }
    } else if (this.pattern === 1) {
      // cortina descendo com vão claro e maior intervalo
      this.fireCd = p2 ? 0.52 : 0.64;
      const n = p2 ? 6 : 5, gap = Math.floor(Math.sin(this.patT * 2.0) * 1.4 + n / 2);
      for (let i = 0; i < n; i++) {
        if (i === gap) continue;
        const a = Math.PI / 2 + (i - (n - 1) / 2) * 0.18;
        this.shoot(ctx, this.x + (i - (n - 1) / 2) * 28, this.y + 42, a, 310);
      }
    } else {
      // 2 emissores orbitais alternados por vez (em vez de 4 juntos)
      this.fireCd = p2 ? 0.54 : 0.68;
      this.seq = (this.seq + 1) % 2;
      for (let i = this.seq; i < 4; i += 2) {
        const oa = this.time * (p2 ? 2.1 : 1.0) + i * Math.PI / 2;
        const ox = this.x + Math.cos(oa) * 84, oy = this.y + Math.sin(oa) * 84;
        this.shoot(ctx, ox, oy, this.aim(ctx, ox, oy), 360, i % 2 ? this.color : '#33e6ff');
      }
    }
    ctx.ev.emit('enemyFire');
  }

  // ---- Boss 3: ECLIPSE OVERLORD ----
  _eclipseAttack(dt, ctx) {
    const p2 = this.phase >= 2;
    const durs = [3.8, 3.0, 2.8];
    if (this.patT >= durs[this.pattern]) { this.pattern = (this.pattern + 1) % 3; this.patT = 0; this.fireCd = 0.25; }
    if (this.fireCd > 0) return;

    if (this.pattern === 0) {
      // "mangueira" contínua senoidal (fase 2: varredura dupla!)
      this.fireCd = p2 ? 0.075 : 0.095;
      const sweep = Math.sin(this.patT * 3.1) * 0.72;
      this.shoot(ctx, this.x, this.y + 62, Math.PI / 2 + sweep, 410);
      if (p2) this.shoot(ctx, this.x, this.y + 62, Math.PI / 2 - sweep, 410, '#ff3d9a');
    } else if (this.pattern === 1) {
      // anéis radiais contínuos
      this.fireCd = p2 ? 0.42 : 0.56;
      const n = p2 ? 14 : 10, off = this.patT * 0.85;
      for (let i = 0; i < n; i++) {
        const a = off + i * (Math.PI * 2 / n);
        this.shoot(ctx, this.x, this.y + 12, a, 300, i % 2 ? this.color : (p2 ? '#ff3d9a' : '#ffd34d'));
      }
    } else {
      // 3 fluxos contínuos paralelos (centro mirado + 2 lâminas laterais)
      this.fireCd = p2 ? 0.12 : 0.16;
      const a = this.aim(ctx, this.x, this.y + 52);
      this.shoot(ctx, this.x, this.y + 60, a, 460, p2 ? '#ffffff' : this.color);
      this.shoot(ctx, this.x - 88, this.y + 66, Math.PI / 2 + 0.12, 390, p2 ? '#ff3d9a' : '#ffd34d');
      this.shoot(ctx, this.x + 88, this.y + 66, Math.PI / 2 - 0.12, 390, p2 ? '#ff3d9a' : '#ffd34d');
    }
    ctx.ev.emit('enemyFire');
  }

  render(ctx, alpha) {
    const x = lerp(this.px, this.x, alpha), y = lerp(this.py, this.y, alpha);
    GlowCache.draw(ctx, x, y, this.radius * 1.65, this.color, this.phase >= 2 ? 0.36 : 0.24);
    const o = { id: this.id, t: this.time, phase: this.phase, fire: this.fireFlash };
    ShipArt.flashed(ctx, x, y, this.flash, (c) => ShipArt.drawBoss(c, 0, 0, o));
  }
}
