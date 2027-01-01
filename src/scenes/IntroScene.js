import { clamp, lerp, easeOutCubic } from '../core/Math.js';
import { Background } from '../render/Background.js';
import { ShipArt } from '../render/ShipArt.js';
import { GlowCache } from '../render/GlowCache.js';
import { Bullet } from '../entities/Bullet.js';
import { Particles } from '../systems/Particles.js';
import { makeSpline, evalPath, pathAngle } from '../systems/Paths.js';
import { text } from '../ui/Ui.js';

// Apresentação inicial (cinemática, ~25 s, pode ser pulada com qualquer tecla/clique):
// texto de abertura -> nave entra -> esquadrão inimigo é abatido -> título NEBULA STRIKE.
// A primeira tela espera um clique/tecla, o que também libera o áudio do navegador.
const LINES = [
  { t: 0.0, d: 3.4, a: 'ANO 2187', b: 'SETOR 7  ·  FRONTEIRA DA NEBULOSA' },
  { t: 3.6, d: 3.4, a: 'A FROTA INVASORA ROMPEU O PORTAL' },
  { t: 7.2, d: 3.4, a: 'A COLÔNIA ESTÁ INDEFESA' },
  { t: 10.8, d: 2.8, a: 'SÓ RESTA UMA NAVE' },
];
const SHIP_IN = 13.2, ENEMY_T0 = 15.0, FIRE_END = 19.2, TITLE_T = 19.8;
const KINDS = ['drone', 'interceptor', 'drone', 'commander', 'interceptor', 'drone', 'commander'];

export class IntroScene {
  enter(game) {
    this.game = game;
    this.r = game.renderer;
    this.ev = game.events;
    this.bg = new Background(this.r.width, this.r.height);
    this.particles = new Particles(1500);
    this.state = 'wait';
    this.t = 0; this.w = 0;
    this.bullets = []; this.actors = [];
    this.shotT = 0; this.slam = -1; this.flash = 0; this.trailT = 0;
    this.ship = { x: this.r.width / 2, y: this.r.height + 150 };
    this.r.onResize = (w, h) => this.bg.resize(w, h);
  }

  exit() { this.r.onResize = null; }

  begin() {
    this.state = 'play'; this.t = 0;
    const W = this.r.width, H = this.r.height;
    this.actors = KINDS.map((kind, i) => {
      const side = i % 2 ? 1 : -1;
      const pts = [[side < 0 ? -0.12 : 1.12, 0.06 + 0.03 * i], [0.5 + side * 0.28, 0.2 + 0.02 * i], [0.5 - side * 0.22, 0.3], [0.5 + side * 0.06 * (i % 3), 0.27]]
        .map(([fx, fy]) => ({ x: fx * W, y: fy * H }));
      const start = ENEMY_T0 + i * 0.5, dur = 3.0;
      return { kind, segs: makeSpline(pts), start, dur, killAt: start + dur * 0.78, dead: false, time: i };
    });
  }

  finish() { this.game.change('menu'); }

  update(dt) {
    const { input } = this.game, W = this.r.width, H = this.r.height;
    this.w += dt;
    this.bg.update(dt);
    this.particles.update(dt);
    this.r.updateShake(dt);

    const anyPad = this.game.pads?.anyPressed('confirm') || this.game.pads?.anyPressed('back') || this.game.pads?.anyPressed('fire');
    if (this.state === 'wait') {
      this.bg.speedMul = 1;
      if (input.anyPressed || anyPad) this.begin();
      return;
    }
    if ((input.anyPressed || anyPad) && this.t > 0.3) { this.finish(); return; }
    this.t += dt;
    const t = this.t;
    this.bg.speedMul = t < SHIP_IN ? 1 + t * 0.05 : 1.7;

    // nave do jogador
    if (t >= SHIP_IN) {
      const k = easeOutCubic(clamp((t - SHIP_IN) / 2, 0, 1));
      this.ship.y = lerp(H + 150, H * 0.72, k);
      this.ship.x = W / 2 + Math.sin(t * 1.3) * W * 0.16 * clamp((t - 14.2) / 1.5, 0, 1);
      this.trailT -= dt;
      if (this.trailT <= 0) {
        this.trailT = 0.014;
        for (const sx of [-11, 11]) this.particles.spawn({ type: 'glow', x: this.ship.x + sx, y: this.ship.y + 30, vy: 200,
          life: 0.35, size: 10, color: '#4dd2ff', alpha: 0.55 });
      }
    }
    // disparos
    if (t > ENEMY_T0 + 0.2 && t < FIRE_END) {
      this.shotT -= dt;
      if (this.shotT <= 0) {
        this.shotT = 0.2;
        this.bullets.push(new Bullet(this.ship.x, this.ship.y - 44, 0, -1300, 'player'));
        this.ev.emit('playerFire');
      }
    }
    for (const b of this.bullets) b.update(dt, { width: W, height: H });
    this.bullets = this.bullets.filter((b) => !b.dead);

    // inimigos coreografados (abatidos em momentos fixos)
    for (const a of this.actors) {
      if (a.dead || t < a.start) continue;
      a.time += dt;
      if (t >= a.killAt) {
        const u = clamp((a.killAt - a.start) / a.dur, 0, 0.999), p = evalPath(a.segs, u);
        a.dead = true;
        const big = a.kind === 'commander';
        this.particles.explosion(p.x, p.y, big ? 1.5 : 1, big ? '#33e6ff' : '#ff8a2a');
        this.r.addShake(big ? 0.4 : 0.22);
        this.ev.emit('enemyKilled', { size: big ? 1.5 : 1 });
      }
    }

    // título
    if (this.slam < 0 && t >= TITLE_T) {
      this.slam = 0; this.flash = 1;
      this.r.addShake(0.9);
      this.ev.emit('enemyKilled', { size: 2 });
      const cx = W / 2, cy = H * 0.32;
      for (let i = 0; i < 3; i++) this.particles.shockwave(cx, cy, 300 + i * 160, i === 1 ? '#ff3d9a' : '#33e6ff');
      this.particles.explosion(cx, cy, 1.6, '#33e6ff');
    }
    if (this.slam >= 0) {
      this.slam += dt;
      this.flash = Math.max(0, this.flash - dt * 2.5);
      if (this.slam > 6) this.finish();
    }
  }

  title(ctx, cx, cy, scale, alpha) {
    const W = this.r.width, ts = Math.min(104, W * 0.095);
    ctx.save();
    ctx.translate(cx, cy); ctx.scale(scale, scale); ctx.globalAlpha = alpha;
    text(ctx, 'NEBULA', 0, 0, { size: ts, weight: 900, align: 'center', spacing: ts * 0.12, glow: 40, glowColor: '#33e6ff' });
    text(ctx, 'STRIKE', 0, ts * 0.95, { size: ts, weight: 900, color: '#9ff6ff', align: 'center', spacing: ts * 0.12, glow: 40, glowColor: '#ff3d9a' });
    ctx.restore();
  }

  render(ctx, alpha) {
    const r = this.r, W = r.width, H = r.height, cx = W / 2, t = this.t;
    r.clear();
    this.bg.render(ctx);

    if (this.state === 'wait') {
      this.title(ctx, cx, H * 0.36, 1, 0.35);
      ctx.globalAlpha = 0.5 + 0.5 * Math.sin(this.w * 3);
      text(ctx, 'CLIQUE OU PRESSIONE UMA TECLA PARA INICIAR', cx, H * 0.62, { size: 22, weight: 700, color: '#cfe6ff', align: 'center', spacing: 4 });
      ctx.globalAlpha = 1;
      text(ctx, 'ative o som para a melhor experiência', cx, H * 0.62 + 34, { size: 15, color: '#7f9bb8', align: 'center', spacing: 2 });
      text(ctx, 'PRODUZIDO POR  CGVargas', cx, H - 64, { size: 18, weight: 700, color: '#9ff6ff', align: 'center', spacing: 4, glow: 14, glowColor: '#33e6ff' });
      text(ctx, 'Feito por IA', cx, H - 36, { size: 14, weight: 600, color: '#7f9bb8', align: 'center', spacing: 3 });
      return;
    }

    // texto de abertura
    for (const L of LINES) {
      const u = t - L.t;
      if (u < 0 || u > L.d) continue;
      ctx.globalAlpha = Math.min(1, u / 0.7, (L.d - u) / 0.7);
      text(ctx, L.a, cx, H * 0.45, { size: Math.min(46, W * 0.05), weight: 800, align: 'center', spacing: 6, glow: 24, glowColor: '#33e6ff' });
      if (L.b) text(ctx, L.b, cx, H * 0.45 + 44, { size: 20, weight: 600, color: '#8fb2d6', align: 'center', spacing: 5 });
    }
    ctx.globalAlpha = 1;

    // inimigos coreografados
    for (const a of this.actors) {
      if (a.dead || t < a.start) continue;
      const u = clamp((t - a.start) / a.dur, 0, 0.999), p = evalPath(a.segs, u);
      const o = { t: a.time, angle: pathAngle(a.segs, u), shield: true };
      GlowCache.draw(ctx, p.x, p.y, a.kind === 'commander' ? 56 : 38, a.kind === 'commander' ? '#33e6ff' : a.kind === 'drone' ? '#7dff5a' : '#ff8a2a', 0.28);
      if (a.kind === 'drone') ShipArt.drawDrone(ctx, p.x, p.y, o);
      else if (a.kind === 'interceptor') ShipArt.drawInterceptor(ctx, p.x, p.y, o);
      else ShipArt.drawCommander(ctx, p.x, p.y, o);
    }
    for (const b of this.bullets) b.render(ctx, alpha);
    if (t >= SHIP_IN) ShipArt.drawPlayer(ctx, this.ship.x, this.ship.y, { t, thrust: 1, bank: Math.cos(t * 1.3) * 0.5 });

    // título (batida) + partículas + bloom
    this.particles.render(ctx);
    if (this.slam >= 0) {
      const k = this.slam, sc = 1 + 1.2 * Math.max(0, 1 - k * 3.2) ** 2;
      this.title(ctx, cx, H * 0.34, sc, Math.min(1, k * 6));
      if (k > 1.6) {
        ctx.globalAlpha = 0.5 + 0.5 * Math.sin(this.w * 4);
        text(ctx, 'PRESSIONE QUALQUER TECLA', cx, H * 0.62, { size: 24, weight: 700, color: '#cfe6ff', align: 'center', spacing: 5 });
        ctx.globalAlpha = 1;
      }
    }
    r.bloom();
    if (this.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${this.flash * 0.85})`; ctx.fillRect(0, 0, W, H); }

    // barras de cinema + dica de pular
    const bar = H * 0.09 * easeOutCubic(clamp(t / 1.2, 0, 1));
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, bar); ctx.fillRect(0, H - bar, W, bar);
    text(ctx, 'QUALQUER TECLA: PULAR', W - 24, H - bar - 14, { size: 13, weight: 600, color: 'rgba(159,200,235,0.55)', align: 'right', spacing: 2 });
  }
}
