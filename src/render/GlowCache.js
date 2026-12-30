// Sprites de brilho pré-renderizados (evita shadowBlur por frame).
// Uso: glow.draw(ctx, x, y, raio, '#4df', alpha)  -- com 'lighter' ativo.
const cache = new Map();

// Garante '#rrggbb' (aceita '#rgb'). Evita hex inválido ao concatenar alfa ('#4df'+'00').
export function hex6(c) {
  return c.length === 4 ? '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3] : c;
}

function make(color, size = 128) {
  color = hex6(color);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, color);
  grad.addColorStop(0.25, color + '99');
  grad.addColorStop(0.6, color + '22');
  grad.addColorStop(1, color + '00');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

export const GlowCache = {
  // color deve ser '#rrggbb'
  get(color) {
    color = hex6(color);
    let s = cache.get(color);
    if (!s) { s = make(color); cache.set(color, s); }
    return s;
  },
  draw(ctx, x, y, radius, color, alpha = 1) {
    const prevOp = ctx.globalCompositeOperation, prevA = ctx.globalAlpha;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha;
    ctx.drawImage(this.get(color), x - radius, y - radius, radius * 2, radius * 2);
    ctx.globalCompositeOperation = prevOp;
    ctx.globalAlpha = prevA;
  },
};
