import { GlowCache } from './GlowCache.js';

// Desenho vetorial das naves.
// Jogador: frente para cima (-y). Inimigos: frente para baixo (+y); `angle` = 0 olhando para baixo.
// Todas as funções desenham em (x, y) e aceitam opts { t, ... }.
// Novos modelos entram aqui como novas funções draw*.

function metal(ctx, y0, y1, c0, c1, c2) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, c0); g.addColorStop(0.5, c1); g.addColorStop(1, c2);
  return g;
}
function poly(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}
function neonStroke(ctx, color, w = 2) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke();
  ctx.restore();
}
// Chama de propulsor apontando para a direção (0, dirY).
function flame(ctx, x, y, dirY, len, w, color) {
  const g = ctx.createLinearGradient(0, y, 0, y + dirY * len);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.3, color); g.addColorStop(1, color + '00');
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(x - w, y); ctx.lineTo(x + w, y); ctx.lineTo(x, y + dirY * len);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  GlowCache.draw(ctx, x, y + dirY * 4, w * 3.2, color, 0.7);
}

export const PLAYER_PALETTE = {
  normal:   { neon: '#33e6ff', hull: ['#e8f2ff', '#8da4c4', '#3a4663'], cockpit: '#9ff6ff', flame: '#4dd2ff' },
  p2:       { neon: '#ff334b', hull: ['#ffe6ea', '#c94154', '#5c121e'], cockpit: '#ffd34d', flame: '#ffd34d' },
  captured: { neon: '#ff3d6e', hull: ['#ffe3ea', '#c48d9b', '#633a46'], cockpit: '#ff9fb5', flame: '#ff4d7a' },
};

const DRONE = { neon: '#7dff5a', hull: ['#eaffe0', '#80ad76', '#2b4a2a'], eye: '#d4ff9e', flame: '#7dff5a' };
const INTER = { neon: '#ff8a2a', hull: ['#fff0e0', '#b38b6b', '#4a3020'], eye: '#ffd08a', flame: '#ff8a2a' };
const CMD_OK = { neon: '#33e6ff', hull: ['#e6f6ff', '#7d9fc0', '#2a3a5a'], eye: '#bff8ff', flame: '#33e6ff' };
const CMD_BROKEN = { neon: '#ff3d6e', hull: ['#ffe6ee', '#b9809a', '#5a2a45'], eye: '#ffb0c6', flame: '#ff3d6e' };

// Canvas auxiliar para hit-flash: desenha a nave, pinta de branco só onde há pixels da nave
// (source-atop) e só então compõe no canvas principal. Sem isso o fundo também ficaria branco.
const scratch = document.createElement('canvas');
scratch.width = scratch.height = 640;
const sctx = scratch.getContext('2d');
const FLASH_SIZE = 320; // área lógica coberta (unidades do mundo), centrada na nave

export const ShipArt = {
  // Míssil teleguiado: corpo apontando para +x (gira com `angle`), chama atrás.
  drawMissile(ctx, x, y, o = {}) {
    const { angle = 0, t = 0, scale = 1 } = o;
    ctx.save();
    ctx.translate(x, y); ctx.rotate(angle); ctx.scale(scale, scale);
    const len = 24 + 9 * Math.sin(t * 55);
    const fg = ctx.createLinearGradient(-12, 0, -12 - len, 0);
    fg.addColorStop(0, '#ffffff'); fg.addColorStop(0.3, '#ffb347'); fg.addColorStop(1, '#ff6a1a00');
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = fg;
    ctx.beginPath(); ctx.moveTo(-12, -4); ctx.lineTo(-12 - len, 0); ctx.lineTo(-12, 4); ctx.closePath(); ctx.fill();
    ctx.restore();
    GlowCache.draw(ctx, -13, 0, 18, '#ffb347', 0.75);
    ctx.fillStyle = '#7a8aa8'; // aletas
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(-5, s * 3); ctx.lineTo(-15, s * 10); ctx.lineTo(-11, s * 3); ctx.closePath(); ctx.fill(); }
    const bg = ctx.createLinearGradient(0, -4, 0, 4);
    bg.addColorStop(0, '#f2f6ff'); bg.addColorStop(0.5, '#9fb0cc'); bg.addColorStop(1, '#4a5a78');
    ctx.fillStyle = bg;
    ctx.fillRect(-12, -3.5, 22, 7);
    ctx.fillStyle = '#ff4d4d'; // ogiva
    ctx.beginPath(); ctx.moveTo(10, -3.5); ctx.lineTo(19, 0); ctx.lineTo(10, 3.5); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffb347'; ctx.fillRect(-2, -3.5, 3, 7); // faixa
    ctx.restore();
  },

  flashed(ctx, x, y, flash, draw) {
    if (flash <= 0.01) { ctx.save(); ctx.translate(x, y); draw(ctx); ctx.restore(); return; }
    sctx.setTransform(1, 0, 0, 1, 0, 0);
    sctx.globalCompositeOperation = 'source-over'; sctx.globalAlpha = 1;
    sctx.clearRect(0, 0, 640, 640);
    sctx.setTransform(2, 0, 0, 2, 320, 320);
    draw(sctx);
    sctx.setTransform(1, 0, 0, 1, 0, 0);
    sctx.globalCompositeOperation = 'source-atop';
    sctx.globalAlpha = Math.min(1, flash * 1.4);
    sctx.fillStyle = '#fff';
    sctx.fillRect(0, 0, 640, 640);
    sctx.globalCompositeOperation = 'source-over'; sctx.globalAlpha = 1;
    ctx.drawImage(scratch, x - FLASH_SIZE / 2, y - FLASH_SIZE / 2, FLASH_SIZE, FLASH_SIZE);
  },

  drawPlayer(ctx, x, y, o = {}) {
    if (o.style === 1) return this.drawPlayer2(ctx, x, y, o);
    const { t = 0, thrust = 1, bank = 0, palette = 'normal', scale = 1 } = o;
    const P = PLAYER_PALETTE[palette];
    const pulse = 0.8 + 0.2 * Math.sin(t * 40);

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    for (const sx of [-11, 11]) flame(ctx, sx, 14, 1, (26 + 18 * thrust) * pulse, 5, P.flame);

    const wing = 1 - Math.abs(bank) * 0.12;
    for (const s of [-1, 1]) {
      const lean = bank * 4 * s;
      ctx.save();
      ctx.scale(s * wing, 1);
      ctx.fillStyle = metal(ctx, -10, 24, P.hull[0], P.hull[1], P.hull[2]);
      poly(ctx, [[6, -6], [30 + lean, 20], [27 + lean, 26], [12, 18], [7, 10]]); ctx.fill();
      ctx.beginPath(); ctx.moveTo(10, 4); ctx.lineTo(28 + lean, 22); neonStroke(ctx, P.neon, 2);
      ctx.fillStyle = '#2a3350'; ctx.fillRect(26 + lean, 8, 4, 16);
      ctx.restore();
    }

    ctx.fillStyle = metal(ctx, -38, 24, P.hull[0], P.hull[1], P.hull[2]);
    poly(ctx, [[0, -40], [8, -14], [10, 14], [5, 24], [-5, 24], [-10, 14], [-8, -14]]); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -36); ctx.lineTo(0, 18); neonStroke(ctx, P.neon + 'aa', 1.5);

    const cg = ctx.createLinearGradient(0, -22, 0, -2);
    cg.addColorStop(0, '#ffffff'); cg.addColorStop(0.4, P.cockpit); cg.addColorStop(1, P.neon);
    ctx.fillStyle = cg;
    ctx.beginPath(); ctx.ellipse(0, -12, 4.5, 10, 0, 0, Math.PI * 2); ctx.fill();
    GlowCache.draw(ctx, 0, -12, 18, P.neon, 0.55);
    ctx.restore();
  },

  // Jogador 2: nave vermelha, asas invertidas (para a frente), fogo amarelo e canhões duplos centrais.
  drawPlayer2(ctx, x, y, o = {}) {
    const { t = 0, thrust = 1, bank = 0, palette = 'p2', scale = 1 } = o;
    const P = palette === 'captured' ? PLAYER_PALETTE.captured : PLAYER_PALETTE.p2;
    const pulse = 0.8 + 0.2 * Math.sin(t * 42);

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    // propulsores de fogo amarelo
    for (const sx of [-11, 11]) flame(ctx, sx, 16, 1, (28 + 18 * thrust) * pulse, 5.5, P.flame);

    const wing = 1 - Math.abs(bank) * 0.12;
    for (const s of [-1, 1]) {
      const lean = bank * 4 * s;
      ctx.save();
      ctx.scale(s * wing, 1);
      // asa invertida (aponta para a frente!)
      ctx.fillStyle = metal(ctx, -26, 22, P.hull[0], P.hull[1], P.hull[2]);
      poly(ctx, [[9, 18], [32 + lean, -16], [25 + lean, -24], [11, 0], [8, 12]]); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(12, 10); ctx.lineTo(29 + lean, -19); neonStroke(ctx, P.neon, 2.2);
      // canard / estabilizador traseiro pequeno
      ctx.fillStyle = metal(ctx, 12, 26, P.hull[1], P.hull[2], P.hull[2]);
      poly(ctx, [[8, 14], [19, 25], [14, 28], [6, 22]]); ctx.fill();
      // ponta energética da asa invertida
      GlowCache.draw(ctx, 29 + lean, -20, 12, P.flame, 0.55);
      ctx.restore();
    }

    // fuselagem angular mais robusta + canhões duplos bem próximos (±7px)
    ctx.fillStyle = metal(ctx, -38, 24, P.hull[0], P.hull[1], P.hull[2]);
    poly(ctx, [[0, -38], [10, -18], [12, 16], [6, 26], [-6, 26], [-12, 16], [-10, -18]]); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.1; ctx.stroke();
    // canhões gêmeos frontais
    ctx.fillStyle = '#3d151d';
    ctx.fillRect(-9.5, -42, 4, 20);
    ctx.fillRect(5.5, -42, 4, 20);
    GlowCache.draw(ctx, -7.5, -42, 8, P.flame, 0.45);
    GlowCache.draw(ctx, 7.5, -42, 8, P.flame, 0.45);

    ctx.beginPath(); ctx.moveTo(0, -34); ctx.lineTo(0, 20); neonStroke(ctx, P.neon + 'cc', 1.6);

    // cockpit dourado/âmbar iluminado
    const cg = ctx.createLinearGradient(0, -22, 0, -2);
    cg.addColorStop(0, '#ffffff'); cg.addColorStop(0.4, P.cockpit); cg.addColorStop(1, P.neon);
    ctx.fillStyle = cg;
    ctx.beginPath(); ctx.ellipse(0, -12, 5, 10, 0, 0, Math.PI * 2); ctx.fill();
    GlowCache.draw(ctx, 0, -12, 18, P.flame, 0.5);
    ctx.restore();
  },

  // ---------- Inimigos (frente para baixo) ----------

  drawDrone(ctx, x, y, o = {}) {
    const { t = 0, angle = 0 } = o, P = DRONE;
    const flap = Math.sin(t * 16) * 0.3;
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
    flame(ctx, 0, -9, -1, 14 + 8 * Math.sin(t * 35), 3.5, P.flame);
    for (const s of [-1, 1]) { // asas articuladas (batem)
      ctx.save(); ctx.scale(s, 1); ctx.translate(5, -1); ctx.rotate(flap);
      ctx.fillStyle = metal(ctx, -16, 6, P.hull[0], P.hull[1], P.hull[2]);
      poly(ctx, [[0, 5], [27, -10], [22, -17], [0, -8]]); ctx.fill();
      ctx.beginPath(); ctx.moveTo(2, 1); ctx.lineTo(25, -11); neonStroke(ctx, P.neon, 1.8);
      ctx.restore();
    }
    ctx.fillStyle = metal(ctx, -12, 24, P.hull[0], P.hull[1], P.hull[2]);
    poly(ctx, [[0, 24], [6, 6], [8, -10], [0, -6], [-8, -10], [-6, 6]]); ctx.fill();
    neonStroke(ctx, P.neon + '88', 1.2);
    ctx.fillStyle = P.eye;
    ctx.beginPath(); ctx.ellipse(0, 6, 3.4, 5, 0, 0, 6.2832); ctx.fill();
    GlowCache.draw(ctx, 0, 6, 15, P.neon, 0.6);
    ctx.restore();
  },

  drawInterceptor(ctx, x, y, o = {}) {
    const { t = 0, angle = 0, fire = 0 } = o, P = INTER;
    const flex = Math.sin(t * 6) * 0.06;
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
    for (const sx of [-5, 5]) flame(ctx, sx, -17, -1, 18 + 9 * Math.sin(t * 33 + sx), 3.2, P.flame);
    for (const s of [-1, 1]) {
      ctx.save(); ctx.scale(s, 1); ctx.translate(6, 4); ctx.rotate(flex);
      ctx.fillStyle = metal(ctx, -22, 10, P.hull[0], P.hull[1], P.hull[2]);
      poly(ctx, [[0, 6], [31, -4], [36, -22], [9, -14], [0, -8]]); ctx.fill();
      ctx.beginPath(); ctx.moveTo(3, 0); ctx.lineTo(33, -17); neonStroke(ctx, P.neon, 2);
      // canhão da asa (acende ao disparar)
      ctx.fillStyle = '#3a2a22'; ctx.fillRect(28, -6, 4, 22);
      GlowCache.draw(ctx, 30, 16, 8 + 14 * fire, '#ff5a3c', 0.5 + 0.5 * fire);
      ctx.restore();
    }
    ctx.fillStyle = metal(ctx, -18, 30, P.hull[0], P.hull[1], P.hull[2]);
    poly(ctx, [[0, 30], [6, 10], [10, -12], [4, -18], [-4, -18], [-10, -12], [-6, 10]]); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.3)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, 26); ctx.lineTo(0, -12); neonStroke(ctx, P.neon + 'aa', 1.4);
    ctx.fillStyle = P.eye;
    ctx.beginPath(); ctx.ellipse(0, 9, 3.6, 7, 0, 0, 6.2832); ctx.fill();
    GlowCache.draw(ctx, 0, 9, 17, P.neon, 0.6);
    ctx.restore();
  },

  // o.shield: true enquanto tem o escudo (azul). Sem escudo: paleta vermelha/magenta com energia pulsante.
  drawCommander(ctx, x, y, o = {}) {
    const { t = 0, angle = 0, shield = true, shieldPct = 1 } = o, P = shield ? CMD_OK : CMD_BROKEN;
    const flap = Math.sin(t * 3.2) * 0.12;
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
    if (!shield) GlowCache.draw(ctx, 0, 0, 60 + 8 * Math.sin(t * 12), P.neon, 0.35 + 0.2 * Math.sin(t * 9));
    for (const sx of [-9, 9]) flame(ctx, sx, -24, -1, 22 + 10 * Math.sin(t * 30 + sx), 4.5, P.flame);
    for (const s of [-1, 1]) {
      ctx.save(); ctx.scale(s, 1); ctx.translate(12, -2); ctx.rotate(flap);
      ctx.fillStyle = metal(ctx, -30, 14, P.hull[0], P.hull[1], P.hull[2]);
      poly(ctx, [[0, 12], [38, -6], [46, -30], [14, -26], [0, -14]]); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.3)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(4, 4); ctx.lineTo(42, -26); neonStroke(ctx, P.neon, 2.2);
      ctx.fillStyle = '#243049'; poly(ctx, [[18, -2], [30, -8], [30, -16], [18, -12]]); ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = metal(ctx, -24, 36, P.hull[0], P.hull[1], P.hull[2]);
    poly(ctx, [[0, 36], [12, 14], [18, -8], [10, -24], [-10, -24], [-18, -8], [-12, 14]]); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1.2; ctx.stroke();
    // crista blindada
    ctx.fillStyle = metal(ctx, -30, -6, P.hull[1], P.hull[2], P.hull[2]);
    poly(ctx, [[0, -8], [8, -26], [0, -34], [-8, -26]]); ctx.fill();
    neonStroke(ctx, P.neon + 'cc', 1.5);
    // olho central
    const eg = ctx.createRadialGradient(0, 8, 1, 0, 8, 10);
    eg.addColorStop(0, '#ffffff'); eg.addColorStop(0.5, P.eye); eg.addColorStop(1, P.neon);
    ctx.fillStyle = eg; ctx.beginPath(); ctx.ellipse(0, 8, 7, 10, 0, 0, 6.2832); ctx.fill();
    GlowCache.draw(ctx, 0, 8, 28, P.neon, 0.65);

    if (shield) { // domo de escudo com cor e arco de energia proporcionais à durabilidade restante
      const sc = shieldPct > 0.55 ? '#33e6ff' : shieldPct > 0.28 ? '#ffd34d' : '#ff6a2a';
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const sg = ctx.createRadialGradient(0, 4, 20, 0, 4, 50);
      sg.addColorStop(0, sc + '00'); sg.addColorStop(1, sc + '55');
      ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(0, 4, 50, 0, 6.2832); ctx.fill();
      // contorno tracejado giratório (fica mais fraco conforme o escudo cai)
      ctx.strokeStyle = sc; ctx.lineWidth = 1.6 + 1.4 * shieldPct;
      ctx.globalAlpha = 0.4 + 0.35 * shieldPct + 0.15 * Math.sin(t * 7);
      ctx.setLineDash([16, 10]); ctx.lineDashOffset = -t * 40;
      ctx.beginPath(); ctx.arc(0, 4, 50, 0, 6.2832); ctx.stroke();
      ctx.setLineDash([]);
      // arco sólido indicando a carga exata do escudo
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = sc; ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(0, 4, 55, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * shieldPct);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  },

  // ---------- Bosses (naves gigantes) ----------

  drawBoss(ctx, x, y, o = {}) {
    const id = o.id || 0;
    if (id === 0) this.drawTitanBoss(ctx, x, y, o);
    else if (id === 1) this.drawValkyrieBoss(ctx, x, y, o);
    else this.drawEclipseBoss(ctx, x, y, o);
  },

  // Boss 1: TITAN MK-IV — Encouraçado pesado com canhões gêmeos e núcleo de reator.
  drawTitanBoss(ctx, x, y, o = {}) {
    const { t = 0, phase = 1, fire = 0 } = o;
    const p2 = phase >= 2;
    const neon = p2 ? '#ff5a2a' : '#33e6ff';
    const eye = p2 ? '#ffd2a8' : '#b8f7ff';
    const hull = p2 ? ['#ffe4da', '#8e5a50', '#3a2220'] : ['#e4f1ff', '#6a82a2', '#26324d'];
    const pulse = 0.8 + 0.2 * Math.sin(t * (p2 ? 16 : 8));
    ctx.save(); ctx.translate(x, y);

    if (p2) GlowCache.draw(ctx, 0, 0, 128 + 14 * pulse, neon, 0.28);
    // propulsores superiores
    for (const sx of [-54, -22, 22, 54]) flame(ctx, sx, -52, -1, (26 + 14 * pulse) * (sx === -22 || sx === 22 ? 1.2 : 0.9), 7, neon);

    // asas blindadas + torres de canhões gêmeos
    for (const s of [-1, 1]) {
      ctx.save(); ctx.scale(s, 1);
      ctx.fillStyle = metal(ctx, -48, 42, hull[0], hull[1], hull[2]);
      poly(ctx, [[18, -38], [68, -46], [108, -16], [116, 22], [86, 48], [62, 34], [24, 30]]); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(28, -26); ctx.lineTo(100, -10); ctx.lineTo(106, 22); neonStroke(ctx, neon, 2.4);
      // canhão pesado lateral
      ctx.fillStyle = '#1e273a'; ctx.fillRect(68, 22, 18, 44);
      ctx.fillStyle = neon; ctx.fillRect(72, 26, 4, 34);
      GlowCache.draw(ctx, 77, 66, 16 + 18 * fire, neon, 0.55 + 0.45 * fire);
      // placa superior
      ctx.fillStyle = metal(ctx, -38, 12, hull[1], hull[2], '#141a2b');
      poly(ctx, [[34, -20], [82, -18], [88, 10], [42, 14]]); ctx.fill();
      neonStroke(ctx, neon + '88', 1.2);
      ctx.restore();
    }

    // casco central maciço
    ctx.fillStyle = metal(ctx, -60, 62, hull[0], hull[1], hull[2]);
    poly(ctx, [[0, 66], [30, 48], [46, 16], [42, -36], [22, -58], [-22, -58], [-42, -36], [-46, 16], [-30, 48]]); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -52); ctx.lineTo(0, 58); neonStroke(ctx, neon + 'cc', 2);

    // mandíbulas / canhão central
    for (const s of [-1, 1]) {
      ctx.fillStyle = '#1a2335';
      poly(ctx, [[s * 14, 42], [s * 28, 34], [s * 24, 68], [s * 12, 62]]); ctx.fill();
      ctx.strokeStyle = neon; ctx.lineWidth = 1.5; ctx.stroke();
    }

    // reator central pulsante
    const eg = ctx.createRadialGradient(0, 4, 4, 0, 4, 24);
    eg.addColorStop(0, '#ffffff'); eg.addColorStop(0.45, eye); eg.addColorStop(1, neon);
    ctx.fillStyle = eg;
    ctx.beginPath(); ctx.arc(0, 4, 20 * (0.94 + 0.08 * pulse), 0, 6.2832); ctx.fill();
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = neon; ctx.lineWidth = 2.4; ctx.setLineDash([10, 8]); ctx.lineDashOffset = -t * (p2 ? 90 : 45);
    ctx.beginPath(); ctx.arc(0, 4, 30, 0, 6.2832); ctx.stroke();
    ctx.restore();
    GlowCache.draw(ctx, 0, 4, 52 * pulse, neon, 0.72);
    ctx.restore();
  },

  // Boss 2: VALKYRIE PRISM — Nave-mãe geométrica com anel giratório e 4 emissores orbitais.
  drawValkyrieBoss(ctx, x, y, o = {}) {
    const { t = 0, phase = 1, fire = 0 } = o;
    const p2 = phase >= 2;
    const neon = p2 ? '#ffd34d' : '#c45aff';
    const sub = p2 ? '#ff4d88' : '#33e6ff';
    const hull = p2 ? ['#fff5d6', '#a88450', '#3d2a18'] : ['#f3e8ff', '#8064a8', '#2a1d44'];
    const rot = t * (p2 ? 2.1 : 1.0);
    ctx.save(); ctx.translate(x, y);

    if (p2) GlowCache.draw(ctx, 0, 0, 134, neon, 0.28);
    // anel energético giratório externo
    ctx.save();
    ctx.rotate(rot);
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = neon; ctx.lineWidth = 3;
    ctx.setLineDash([34, 18]);
    ctx.beginPath(); ctx.arc(0, 0, 86, 0, 6.2832); ctx.stroke();
    ctx.strokeStyle = sub; ctx.lineWidth = 2;
    ctx.setLineDash([16, 22]);
    ctx.beginPath(); ctx.arc(0, 0, 74, 0, 6.2832); ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // 4 braços/emissores orbitais
    for (let i = 0; i < 4; i++) {
      const a = rot + i * Math.PI / 2;
      const ox = Math.cos(a) * 86, oy = Math.sin(a) * 86;
      ctx.save(); ctx.translate(ox, oy); ctx.rotate(a);
      ctx.fillStyle = metal(ctx, -14, 14, hull[0], hull[1], hull[2]);
      poly(ctx, [[16, 0], [-8, -14], [-14, 0], [-8, 14]]); ctx.fill();
      neonStroke(ctx, sub, 1.8);
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, 5, 0, 6.2832); ctx.fill();
      ctx.restore();
      GlowCache.draw(ctx, ox, oy, 22 + 12 * fire, i % 2 ? neon : sub, 0.65);
    }

    // asas em prisma (X)
    for (const s of [-1, 1]) {
      ctx.save(); ctx.scale(s, 1);
      ctx.fillStyle = metal(ctx, -56, 56, hull[0], hull[1], hull[2]);
      poly(ctx, [[14, -10], [72, -52], [58, -14], [108, 0], [58, 14], [74, 52], [14, 12]]); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.32)'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(22, -6); ctx.lineTo(66, -42); ctx.moveTo(22, 6); ctx.lineTo(66, 42); neonStroke(ctx, neon, 2);
      ctx.restore();
    }

    // núcleo cristalino em losango
    ctx.fillStyle = metal(ctx, -58, 58, hull[0], hull[1], hull[2]);
    poly(ctx, [[0, -60], [34, 0], [0, 60], [-34, 0]]); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 1.5; ctx.stroke();
    const cg = ctx.createRadialGradient(0, 0, 3, 0, 0, 26);
    cg.addColorStop(0, '#ffffff'); cg.addColorStop(0.45, sub); cg.addColorStop(1, neon);
    ctx.fillStyle = cg; poly(ctx, [[0, -28], [18, 0], [0, 28], [-18, 0]]); ctx.fill();
    GlowCache.draw(ctx, 0, 0, 56, neon, 0.72);
    ctx.restore();
  },

  // Boss 3: ECLIPSE OVERLORD — Fortaleza espacial com lâminas, coroa de energia e canhão central.
  drawEclipseBoss(ctx, x, y, o = {}) {
    const { t = 0, phase = 1, fire = 0 } = o;
    const p2 = phase >= 2;
    const neon = p2 ? '#8ff3ff' : '#ff3d6e';
    const acc = p2 ? '#ff3d9a' : '#ffd34d';
    const hull = p2 ? ['#eefaff', '#6b859e', '#1c2b3c'] : ['#ffe8ee', '#8c4c60', '#2b1220'];
    const pulse = 0.8 + 0.2 * Math.sin(t * (p2 ? 18 : 10));
    const wingFlex = Math.sin(t * 2.5) * 0.05;
    ctx.save(); ctx.translate(x, y);

    // halo eclipse
    GlowCache.draw(ctx, 0, -4, 152, neon, p2 ? 0.36 : 0.28);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = acc; ctx.lineWidth = 2.6;
    ctx.setLineDash([24, 12]); ctx.lineDashOffset = t * (p2 ? 110 : 50);
    ctx.beginPath(); ctx.arc(0, -6, 68, Math.PI, 0); ctx.stroke();
    ctx.restore();

    // propulsores quádruplos grandes
    for (const sx of [-72, -32, 32, 72]) flame(ctx, sx, -56, -1, 30 + 18 * pulse, 8, acc);

    // lâminas laterais gigantes articuladas
    for (const s of [-1, 1]) {
      ctx.save(); ctx.scale(s, 1); ctx.translate(30, 0); ctx.rotate(wingFlex);
      ctx.fillStyle = metal(ctx, -60, 60, hull[0], hull[1], hull[2]);
      poly(ctx, [[0, -42], [46, -64], [108, -34], [122, 16], [88, 72], [58, 44], [24, 34]]); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(14, -30); ctx.lineTo(100, -24); ctx.lineTo(84, 62); neonStroke(ctx, neon, 2.4);
      // ponta energética da lâmina
      GlowCache.draw(ctx, 88, 66, 20 + 16 * fire, acc, 0.7);
      // respiradouro interno
      ctx.fillStyle = '#1b1420'; poly(ctx, [[22, -16], [68, -12], [62, 14], [22, 10]]); ctx.fill();
      ctx.beginPath(); ctx.moveTo(26, -3); ctx.lineTo(62, 0); neonStroke(ctx, acc, 2);
      ctx.restore();
    }

    // casco da fortaleza + coroa
    ctx.fillStyle = metal(ctx, -68, 74, hull[0], hull[1], hull[2]);
    poly(ctx, [[0, 76], [28, 56], [50, 22], [46, -34], [30, -64], [12, -52], [0, -72], [-12, -52], [-30, -64], [-46, -34], [-50, 22], [-28, 56]]); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 1.6; ctx.stroke();
    // linhas mestras
    ctx.beginPath(); ctx.moveTo(0, -68); ctx.lineTo(0, 68); neonStroke(ctx, neon, 2);

    // canhão orbital de plasma no núcleo
    const rg = ctx.createRadialGradient(0, 12, 4, 0, 12, 30);
    rg.addColorStop(0, '#ffffff'); rg.addColorStop(0.35, acc); rg.addColorStop(1, neon);
    ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(0, 12, 24 * (0.94 + 0.1 * pulse), 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#070812'; ctx.beginPath(); ctx.arc(0, 12, 11, 0, 6.2832); ctx.fill(); // efeito eclipse!
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.8; ctx.stroke();
    GlowCache.draw(ctx, 0, 12, 64 * pulse, neon, 0.78);
    ctx.restore();
  },
};
