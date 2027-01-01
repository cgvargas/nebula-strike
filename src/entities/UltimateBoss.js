import { Config } from '../core/Config.js';
import { Settings } from '../core/Settings.js';
import { clamp, lerp } from '../core/Math.js';
import { Bullet } from './Bullet.js';
import { DragonArt } from '../render/DragonArt.js';

// Boss Ultimate: Dragão Chinês / Serpente Cósmica com 4 barras de vida e cores diferentes.
// Ao quebrar cada barra (1, 2 e 3), sai de cena para dar lugar aos Bosses 1, 2 e 3; ao vencer a 4ª barra, explode em cascata.
export class UltimateBoss {
  constructor(world, stage = 0, coop = false) {
    const U = Config.ultimate;
    this.isBoss = true;
    this.isUltimate = true;
    this.kind = 'ultimate';
    this.id = 3; // usa a tonalidade mais intensa/sombria da música
    this.name = U.name;
    this.sub = U.sub;
    this.stage = stage;            // 0 (Esmeralda), 1 (Solar), 2 (Carmesim), 3 (Cósmica · Final)
    this.totalStages = U.stages.length;
    this.st = U.stages[stage];

    const hpMul = Settings.diff().bossHp * (coop ? Config.coop.bossHpMul : 1);
    this.maxHp = Math.round(this.st.hp * hpMul);
    this.hp = this.maxHp;
    this.shownHp = this.maxHp;
    this.color = this.st.color;
    this.color2 = this.st.accent;
    this.pointsVal = U.pointsPerStage + (stage === this.totalStages - 1 ? U.finalBonus : 0);
    this.explosionSize = 3.2;
    this.shake = 1.0;
    this.phase = stage + 1;
    this.dead = false;
    this.harmless = false;

    // Cria os segmentos da serpente (0 = cabeça; n-1 = cauda)
    const cx = world.width / 2, startY = -120;
    this.segDist = U.segDist;
    this.segments = Array.from({ length: U.segments }, (_, i) => ({
      x: cx,
      y: startY - i * U.segDist,
      px: cx,
      py: startY - i * U.segDist,
      angle: Math.PI / 2,
      radius: i === 0 ? 44 : Math.max(15, 31 - i * 0.9),
      flash: 0,
    }));

    this.x = this.px = cx;
    this.y = this.py = startY;
    this.radius = 44;

    this.state = 'entering'; // entering | fighting | retreating
    this.t = 0;
    this.time = 0;
    this.patT = 0;
    this.pattern = 0;
    this.fireCd = 0.6;
    this.bodyCd = 1.2;
    this.fireFlash = 0;
    this.retreatDone = false;
  }

  get alive() { return !this.dead && this.state !== 'waiting'; }

  points() { return this.pointsVal; }

  // Para a barra de vida do HUD mostrar as 3 barras coloridas.
  get stageInfo() {
    return {
      index: this.stage,
      total: this.totalStages,
      label: this.st.label,
      stages: Config.ultimate.stages,
    };
  }

  // Recebe dano (segIdx 0 = cabeça = 100%; corpo = bodyDamageMul).
  hit(dmg, segIdx = 0) {
    if (this.state === 'entering') dmg *= 0.25;
    if (this.state === 'retreating') return 'hit';
    if (segIdx > 0) dmg *= Config.ultimate.bodyDamageMul;
    this.hp = Math.max(0, this.hp - dmg);
    if (this.segments[segIdx]) this.segments[segIdx].flash = 1;
    this.segments[0].flash = Math.max(this.segments[0].flash, 0.35);

    if (this.hp <= 0) {
      if (this.stage < this.totalStages - 1) {
        // Ainda restam barras: recua serpenteando para fora da tela e chama o Boss 1!
        this.state = 'retreating';
        this.t = 0;
        return 'retreat';
      }
      this.dead = true;
      return 'dead';
    }
    return 'hit';
  }

  // Testa se um círculo (tiro/míssil) acertou algum segmento; retorna o índice ou -1.
  hitCircle(cx, cy, cr) {
    if (!this.alive || this.state === 'retreating') return -1;
    for (let i = 0; i < this.segments.length; i++) {
      const s = this.segments[i], rr = s.radius + cr;
      const dx = cx - s.x, dy = cy - s.y;
      if (dx * dx + dy * dy < rr * rr) return i;
    }
    return -1;
  }

  // Calcula o ponto de impacto do laser vertical contínuo contra cabeça ou corpo.
  laserHit(x, y0) {
    if (!this.alive || this.state === 'retreating') return { hit: false, y: 0, segIdx: -1 };
    let best = { hit: false, y: 0, segIdx: -1 };
    for (let i = 0; i < this.segments.length; i++) {
      const s = this.segments[i];
      const r = s.radius + Config.laser.width * 0.45;
      const dx = x - s.x;
      if (Math.abs(dx) > r) continue;
      const dy = Math.sqrt(r * r - dx * dx);
      const contact = s.y + dy * 0.65;
      if (contact <= y0 && contact > best.y) best = { hit: true, y: Math.max(0, contact), segIdx: i };
    }
    return best;
  }

  shoot(ctx, x, y, angle, speed, color = this.st.color) {
    const sp = speed * Settings.diff().bullet;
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

  // Atualiza a cadeia de segmentos (follow-the-leader mantendo distância exata).
  _followChain() {
    const segs = this.segments;
    for (let i = 1; i < segs.length; i++) {
      const prev = segs[i - 1], cur = segs[i];
      const dx = prev.x - cur.x, dy = prev.y - cur.y;
      const dist = Math.hypot(dx, dy) || 0.001;
      const targetAngle = Math.atan2(dy, dx);
      cur.angle = targetAngle;
      if (dist > this.segDist) {
        cur.x = prev.x - Math.cos(targetAngle) * this.segDist;
        cur.y = prev.y - Math.sin(targetAngle) * this.segDist;
      }
    }
  }

  update(dt, ctx) {
    const W = ctx.world.width, H = ctx.world.height;
    const head = this.segments[0];
    for (const s of this.segments) {
      s.px = s.x; s.py = s.y;
      s.flash = Math.max(0, s.flash - dt * 9);
    }
    this.time += dt;
    this.fireFlash = Math.max(0, this.fireFlash - dt * 6);
    if (this.shownHp > this.hp) this.shownHp = Math.max(this.hp, this.shownHp - this.maxHp * 0.36 * dt);

    const prevX = head.x, prevY = head.y;

    if (this.state === 'entering') {
      // desce sinuosamente do topo como um dragão chinês comprido
      this.t += dt;
      const prog = Math.min(1, this.t / 3.4);
      const targetX = W / 2 + Math.sin(this.t * 2.8) * Math.min(340, W * 0.32);
      const targetY = lerp(-120, Math.max(250, H * 0.28), prog);
      head.x = targetX;
      head.y = targetY;
      if (prog >= 1) { this.state = 'fighting'; this.t = 0; this.fireCd = 0.5; this.bodyCd = 1.1; }
    } else if (this.state === 'retreating') {
      // recua serpenteando para cima até o último segmento sumir da tela
      this.t += dt;
      head.x += Math.sin(this.t * 7) * 380 * dt;
      head.y -= 520 * dt;
      const tail = this.segments[this.segments.length - 1];
      if (tail.y < -160) this.retreatDone = true;
    } else {
      // movimento sinuoso contínuo em figura-8 / ondas de dragão
      const spd = this.st.speed;
      this.t += dt * spd;
      const rx = Math.max(180, W * 0.36);
      const ry = Math.max(95, H * 0.14);
      const baseY = Math.max(255, H * 0.27);
      const tx = W / 2 + Math.sin(this.t * 1.15) * rx;
      const ty = baseY + Math.sin(this.t * 2.3) * ry + Math.cos(this.t * 0.85) * 34;
      head.x = lerp(head.x, clamp(tx, 90, W - 90), Math.min(1, dt * 4.5));
      head.y = lerp(head.y, clamp(ty, 165, H * 0.48), Math.min(1, dt * 4.5));

      this._attack(dt, ctx);
    }

    const mvx = head.x - prevX, mvy = head.y - prevY;
    if (Math.hypot(mvx, mvy) > 0.2) head.angle = Math.atan2(mvy, mvx);
    this._followChain();

    this.x = this.px = head.x;
    this.y = this.py = head.y;
  }

  _attack(dt, ctx) {
    const head = this.segments[0];
    const st = this.stage;
    this.patT += dt;
    this.fireCd -= dt;
    this.bodyCd -= dt;

    // disparo da cabeça (fica mais intenso nos níveis 2 e 3)
    if (this.fireCd <= 0) {
      if (st === 0) {
        // Nível 1 (Esmeralda): leque moderado de 3 orbes jade
        this.fireCd = 0.72;
        const a = this.aim(ctx, head.x, head.y);
        for (const off of [-0.26, 0, 0.26]) this.shoot(ctx, head.x, head.y, a + off, 300, this.st.color);
      } else if (st === 1) {
        // Nível 2 (Solar): alterna salva dupla rápida e leque de 5 orbes de fogo
        this.pattern = (this.pattern + 1) % 3;
        const a = this.aim(ctx, head.x, head.y);
        if (this.pattern === 0) {
          this.fireCd = 0.6;
          for (let i = -2; i <= 2; i++) this.shoot(ctx, head.x, head.y, a + i * 0.2, 315, this.st.accent);
        } else {
          this.fireCd = 0.34;
          for (const off of [-0.08, 0.08]) this.shoot(ctx, head.x, head.y, a + off, 355, this.st.color);
        }
      } else if (st === 2) {
        // Nível 3 (Carmesim): rajada senoidal contínua + leque flamejante periódico
        this.pattern = (this.pattern + 1) % 6;
        if (this.pattern === 0) {
          this.fireCd = 0.5;
          for (let i = 0; i < 8; i++) {
            this.shoot(ctx, head.x, head.y, Math.PI / 2 + (i - 3.5) * 0.28, 320, this.st.accent);
          }
        } else {
          this.fireCd = 0.2;
          const a = this.aim(ctx, head.x, head.y) + Math.sin(this.time * 5.2) * 0.28;
          this.shoot(ctx, head.x, head.y, a, 360, this.st.color);
        }
      } else {
        // Nível 4 (Cósmica · BATALHA FINAL): anel radial + rajada dupla senoidal ciano/magenta
        this.pattern = (this.pattern + 1) % 7;
        if (this.pattern === 0) {
          this.fireCd = 0.46;
          const n = 10, off = this.time * 0.9;
          for (let i = 0; i < n; i++) {
            this.shoot(ctx, head.x, head.y, off + i * (Math.PI * 2 / n), 300, i % 2 ? this.st.accent : this.st.color);
          }
        } else {
          this.fireCd = 0.19;
          const sw = Math.sin(this.time * 5.6) * 0.34;
          const a = this.aim(ctx, head.x, head.y);
          this.shoot(ctx, head.x, head.y, a + sw, 365, this.st.color);
          this.shoot(ctx, head.x, head.y, a - sw, 365, this.st.accent);
        }
      }
      ctx.ev.emit('enemyFire');
    }

    // disparos saindo dos segmentos do corpo (cria visual incrível de dragão vivo!)
    if (this.bodyCd <= 0) {
      this.bodyCd = st === 0 ? 1.55 : st === 1 ? 1.05 : st === 2 ? 0.78 : 0.62;
      const count = st === 0 ? 1 : st === 1 ? 2 : st === 2 ? 3 : 4;
      for (let k = 0; k < count; k++) {
        const idx = 3 + ((Math.floor(this.time * 3) + k * 4) % (this.segments.length - 5));
        const seg = this.segments[idx];
        this.shoot(ctx, seg.x, seg.y, this.aim(ctx, seg.x, seg.y), 255 + st * 28, k % 2 ? this.st.accent : this.st.color);
      }
    }
  }

  render(ctx, alpha) {
    // desenha da cauda até a cabeça para a cabeça ficar sempre por cima!
    const segs = this.segments;
    for (let i = segs.length - 1; i >= 1; i--) {
      const s = segs[i];
      DragonArt.drawSegment(ctx, { ...s, x: lerp(s.px, s.x, alpha), y: lerp(s.py, s.y, alpha) }, i, segs.length, this.st, this.time);
    }
    const h = segs[0];
    DragonArt.drawHead(ctx, { ...h, x: lerp(h.px, h.x, alpha), y: lerp(h.py, h.y, alpha) }, this.st, this.time, this.fireFlash);
  }
}
