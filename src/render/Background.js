import { rand } from '../core/Math.js';
import { GlowCache } from './GlowCache.js';

const LAYERS = [
  { density: 1 / 9000, speed: 18,  size: 1.1, alpha: 0.45, streak: 0.0 },
  { density: 1 / 16000, speed: 55,  size: 1.7, alpha: 0.75, streak: 0.012 },
  { density: 1 / 40000, speed: 140, size: 2.6, alpha: 1.0,  streak: 0.03 },
];
const NEBULA_COLORS = ['#3a1c8f', '#0b6a8f', '#8f1c6a', '#1c4f8f'];
const DUST_COLORS = ['#7fe8ff', '#b89cff', '#ffffff'];

// Fundo em parallax: estrelas em 3 profundidades, nebulosas à deriva e poeira
// cujo rastro estica com a velocidade (speedMul reage à onda atual).
export class Background {
  constructor(w, h) {
    this.speedMul = 1;      // defina >1 para dar sensação de aceleração
    this.time = 0;
    this.resize(w, h);
  }

  resize(w, h) {
    this.w = w; this.h = h;
    this.layers = LAYERS.map((L) => ({
      ...L,
      stars: Array.from({ length: Math.round(w * h * L.density) }, () => ({
        x: rand(0, w), y: rand(0, h), tw: rand(0, 6.28), tint: Math.random() < 0.2 ? '#bfe6ff' : '#ffffff',
      })),
    }));
    this.nebulae = Array.from({ length: 5 }, (_, i) => ({
      x: rand(0, w), y: rand(0, h), r: rand(260, 520),
      color: NEBULA_COLORS[i % NEBULA_COLORS.length], speed: rand(8, 16), alpha: rand(0.18, 0.32),
    }));
    this.dust = Array.from({ length: Math.round(w * h / 30000) }, () => ({
      x: rand(0, w), y: rand(0, h), speed: rand(180, 380), len: rand(10, 26),
      color: DUST_COLORS[Math.floor(rand(0, DUST_COLORS.length))], a: rand(0.12, 0.3),
    }));
  }

  update(dt) {
    this.time += dt;
    const m = this.speedMul, h = this.h;
    for (const n of this.nebulae) {
      n.y += n.speed * m * dt;
      if (n.y - n.r > h) { n.y = -n.r; n.x = rand(0, this.w); }
    }
    for (const L of this.layers) {
      for (const s of L.stars) { s.y += L.speed * m * dt; if (s.y > h) { s.y -= h; s.x = rand(0, this.w); } }
    }
    for (const d of this.dust) { d.y += d.speed * m * dt; if (d.y > h + d.len) { d.y = -d.len; d.x = rand(0, this.w); } }
  }

  render(ctx) {
    const { w, h } = this;
    // gradiente do vazio
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#02030c'); g.addColorStop(0.6, '#050818'); g.addColorStop(1, '#0a0620');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    for (const n of this.nebulae) GlowCache.draw(ctx, n.x, n.y, n.r, n.color, n.alpha);

    for (const L of this.layers) {
      const stretch = L.streak * this.speedMul * L.speed;
      for (const s of L.stars) {
        const tw = 0.7 + 0.3 * Math.sin(this.time * 2 + s.tw);
        ctx.globalAlpha = L.alpha * tw;
        ctx.fillStyle = s.tint;
        ctx.fillRect(s.x, s.y, L.size, L.size + stretch);
      }
    }
    ctx.globalCompositeOperation = 'lighter';
    for (const d of this.dust) {
      ctx.globalAlpha = d.a;
      ctx.fillStyle = d.color;
      ctx.fillRect(d.x, d.y - d.len * this.speedMul * 0.5, 1.5, d.len * this.speedMul);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }
}
