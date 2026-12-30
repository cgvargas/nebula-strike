// Utilitários de UI: painéis "glass", rótulos e botões desenhados no canvas.
export const FONT = 'system-ui, "Segoe UI", Roboto, sans-serif';

export function roundRectPath(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Painel translúcido estilo glassmorphism sci-fi (base escura + brilho vítreo + borda neon).
export function glassPanel(ctx, x, y, w, h, { r = 16, tint = '#33e6ff', strength = 1 } = {}) {
  ctx.save();
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = `rgba(8,16,36,${0.55 * strength})`;
  ctx.fill();
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, 'rgba(255,255,255,0.16)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.04)');
  g.addColorStop(1, 'rgba(255,255,255,0.08)');
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = tint + '77'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1; // reflexo no topo
  ctx.beginPath(); ctx.moveTo(x + r, y + 2); ctx.lineTo(x + w - r, y + 2); ctx.stroke();
  ctx.restore();
}

export function text(ctx, str, x, y, { size = 20, weight = 600, color = '#fff', align = 'left', spacing = 0, glow = 0, glowColor = color } = {}) {
  ctx.save();
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${spacing}px`;
  if (glow) { ctx.shadowColor = glowColor; ctx.shadowBlur = glow; }
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
  ctx.restore();
}

export function pill(ctx, cx, cy, str, tint = '#33e6ff') {
  ctx.save();
  ctx.font = `700 15px ${FONT}`;
  const w = ctx.measureText(str).width + 36, h = 30;
  ctx.restore();
  glassPanel(ctx, cx - w / 2, cy - h / 2, w, h, { r: h / 2, tint });
  text(ctx, str, cx, cy + 5, { size: 15, weight: 700, color: tint, align: 'center', spacing: 1 });
}

export class Button {
  constructor(label, { w = 320, h = 60, primary = false } = {}) {
    this.label = label; this.w = w; this.h = h; this.primary = primary;
    this.x = -9999; this.y = -9999;
  }
  place(cx, cy) { this.x = cx - this.w / 2; this.y = cy - this.h / 2; return this; }
  contains(p) { return p.x >= this.x && p.x <= this.x + this.w && p.y >= this.y && p.y <= this.y + this.h; }
  draw(ctx, mouse, selected = false) {
    const hover = this.contains(mouse) || selected;
    const tint = this.primary ? '#33e6ff' : '#9fb4ff';
    glassPanel(ctx, this.x, this.y, this.w, this.h, { r: 18, tint, strength: hover ? 1.4 : 1 });
    if (hover || this.primary) {
      ctx.save();
      roundRectPath(ctx, this.x, this.y, this.w, this.h, 18);
      ctx.fillStyle = hover ? 'rgba(51,230,255,0.22)' : 'rgba(51,230,255,0.08)';
      ctx.fill(); ctx.restore();
    }
    text(ctx, this.label, this.x + this.w / 2, this.y + this.h / 2 + 8,
      { size: 22, weight: 700, color: hover ? '#fff' : '#d8ecff', align: 'center', spacing: 2, glow: hover ? 14 : 0, glowColor: tint });
  }
}

// Ícone de alto-falante (com X quando mudo).
export function speakerIcon(ctx, cx, cy, muted, color = '#d8ecff') {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = color; ctx.strokeStyle = color; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-11, -5); ctx.lineTo(-5, -5); ctx.lineTo(3, -12); ctx.lineTo(3, 12); ctx.lineTo(-5, 5); ctx.lineTo(-11, 5);
  ctx.closePath(); ctx.fill();
  if (muted) {
    ctx.strokeStyle = '#ff5a7a';
    ctx.beginPath(); ctx.moveTo(8, -6); ctx.lineTo(18, 6); ctx.moveTo(18, -6); ctx.lineTo(8, 6); ctx.stroke();
  } else {
    ctx.beginPath(); ctx.arc(3, 0, 8, -0.9, 0.9); ctx.stroke();
    ctx.beginPath(); ctx.arc(3, 0, 14, -0.9, 0.9); ctx.stroke();
  }
  ctx.restore();
}
