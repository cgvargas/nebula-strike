import { Config } from '../core/Config.js';
import { rand, pick } from '../core/Math.js';
import { GlowCache } from '../render/GlowCache.js';

const easeOut = (t) => 1 - (1 - t) * (1 - t) * (1 - t);

// Sistema de partículas com pool (zero alocação por frame).
// Tipos: 'spark' (faísca/estilhaço), 'glow' (brilho/propulsor), 'smoke' (fumaça luminosa), 'ring' (onda de choque).
export class Particles {
  constructor(max = Config.fx.particlesMax) {
    this.max = max;
    this.pool = Array.from({ length: max }, () => ({ on: false }));
    this.cursor = 0;
  }

  spawn(o) {
    let p = null;
    for (let k = 0; k < this.max; k++) {
      const i = (this.cursor + k) % this.max;
      if (!this.pool[i].on) { p = this.pool[i]; this.cursor = i + 1; break; }
    }
    if (!p) { p = this.pool[this.cursor]; this.cursor = (this.cursor + 1) % this.max; } // reaproveita o mais antigo
    p.on = true; p.type = 'glow'; p.x = 0; p.y = 0; p.vx = 0; p.vy = 0;
    p.life = 1; p.size = 4; p.grow = 0; p.drag = 0; p.gravity = 0; p.color = '#ffffff'; p.alpha = 1;
    Object.assign(p, o);
    p.max = p.life;
    return p;
  }

  update(dt) {
    for (const p of this.pool) {
      if (!p.on) continue;
      p.life -= dt;
      if (p.life <= 0) { p.on = false; continue; }
      const d = Math.max(0, 1 - p.drag * dt);
      p.vx *= d; p.vy = p.vy * d + p.gravity * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
  }

  render(ctx) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (const p of this.pool) {
      if (!p.on) continue;
      const t = p.life / p.max; // 1 -> 0
      switch (p.type) {
        case 'spark':
          ctx.globalAlpha = Math.min(1, t * 1.5) * p.alpha;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = p.size * (0.4 + t * 0.6);
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035);
          ctx.stroke();
          break;
        case 'ring': {
          const r = p.size + p.grow * easeOut(1 - t);
          ctx.globalAlpha = t * p.alpha;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 1.5 + 9 * t;
          ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 6.2832); ctx.stroke();
          break;
        }
        case 'smoke': {
          const r = p.size + p.grow * (1 - t);
          ctx.globalAlpha = t * 0.45 * p.alpha;
          ctx.drawImage(GlowCache.get(p.color), p.x - r, p.y - r, r * 2, r * 2);
          break;
        }
        default: { // glow
          const r = p.size + p.grow * (1 - t);
          ctx.globalAlpha = t * p.alpha;
          ctx.drawImage(GlowCache.get(p.color), p.x - r, p.y - r, r * 2, r * 2);
        }
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  // ---------- Efeitos prontos ----------

  // size: 0.5 (pequena) .. 1 (inimigo) .. 2 (boss/jogador)
  explosion(x, y, size = 1, color = '#ff9a3c') {
    const hot = ['#ffffff', '#ffe2a8', color];
    this.spawn({ type: 'glow', x, y, size: 110 * size, grow: 60 * size, life: 0.28, color: '#ffffff', alpha: 1 });
    this.spawn({ type: 'glow', x, y, size: 90 * size, grow: 120 * size, life: 0.5, color, alpha: 0.9 });
    // ondas de choque circulares
    this.spawn({ type: 'ring', x, y, size: 10, grow: 130 * size, life: 0.5, color, alpha: 0.9 });
    this.spawn({ type: 'ring', x, y, size: 6, grow: 85 * size, life: 0.35, color: '#ffffff', alpha: 0.7 });
    // faíscas metálicas
    const n = Math.round(22 * size);
    for (let i = 0; i < n; i++) {
      const a = rand(0, 6.2832), s = rand(180, 760) * Math.sqrt(size);
      this.spawn({ type: 'spark', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(0.35, 0.95),
        drag: 2.4, gravity: 120, size: rand(1.5, 3.5), color: pick(hot) });
    }
    // fumaça luminosa
    const m = Math.round(7 * size);
    for (let i = 0; i < m; i++) {
      const a = rand(0, 6.2832), s = rand(30, 150);
      this.spawn({ type: 'smoke', x: x + rand(-10, 10), y: y + rand(-10, 10), vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        life: rand(0.6, 1.3), drag: 1.8, size: rand(25, 45) * size, grow: rand(40, 80) * size,
        color: pick([color, '#ff4a1a', '#7a2cff']), alpha: 0.8 });
    }
  }

  // Impacto de laser em inimigo/escudo.
  hit(x, y, color = '#9ff6ff', dir = 1) {
    this.spawn({ type: 'glow', x, y, size: 26, life: 0.12, color: '#ffffff', alpha: 0.9 });
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI / 2 * dir + rand(-1.1, 1.1), s = rand(160, 460);
      this.spawn({ type: 'spark', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(0.15, 0.35),
        drag: 3, size: rand(1.2, 2.4), color });
    }
  }

  shockwave(x, y, radius = 160, color = '#33e6ff') {
    this.spawn({ type: 'ring', x, y, size: 8, grow: radius, life: 0.6, color, alpha: 0.9 });
  }

  clear() { for (const p of this.pool) p.on = false; }
}
