import { bezier, clamp, rand } from '../core/Math.js';

// Trajetórias como listas de segmentos de Bézier cúbica: [p0, p1, p2, p3].
// O parâmetro u (0..1) percorre todos os segmentos com o mesmo peso.
const P = (x, y) => ({ x, y });
const smoothC1 = (prev) => P(2 * prev[3].x - prev[2].x, 2 * prev[3].y - prev[2].y); // continuidade suave

export function evalPath(segs, u) {
  const n = segs.length;
  const f = clamp(u, 0, 0.99999) * n;
  const i = Math.floor(f), s = segs[i];
  return bezier(s[0], s[1], s[2], s[3], f - i);
}

// Ângulo da nave (0 = olhando para baixo) segundo a tangente da curva.
export function pathAngle(segs, u) {
  const a = evalPath(segs, u - 0.012), b = evalPath(segs, u + 0.012);
  return Math.atan2(-(b.x - a.x), b.y - a.y);
}

// O último segmento termina no slot da formação (que se move): reajustado a cada frame.
export function retarget(segs, slot, dy = -110) {
  const s = segs[segs.length - 1];
  s[3].x = slot.x; s[3].y = slot.y;
  s[2].x = slot.x; s[2].y = slot.y + dy;
}

// Descida do Commander até o ponto onde liga o raio trator.
export function makeCaptureDive(e, tx, stopY) {
  const s = e.x < tx ? -1 : 1;
  return [[P(e.x, e.y), P(e.x + s * 120, e.y + 120), P(tx, stopY - 220), P(tx, stopY)]];
}

// Spline suave (Catmull-Rom convertida em Béziers) passando por todos os pontos {x, y}.
export function makeSpline(pts) {
  const p = [pts[0], ...pts, pts[pts.length - 1]];
  const segs = [];
  for (let i = 1; i < p.length - 2; i++) {
    const a = p[i - 1], b = p[i], c = p[i + 1], d = p[i + 2];
    segs.push([P(b.x, b.y), P(b.x + (c.x - a.x) / 6, b.y + (c.y - a.y) / 6),
      P(c.x - (d.x - b.x) / 6, c.y - (d.y - b.y) / 6), P(c.x, c.y)]);
  }
  return segs;
}

// Volta ao slot vindo de baixo (após o raio). Use retarget(..., +110) para atualizar.
export function makeHome(e, slot) {
  return [[P(e.x, e.y), P(e.x, e.y - 160), P(slot.x, slot.y + 180), P(slot.x, slot.y)]];
}

// Entrada na tela: duas curvas e um segmento final até o slot. side = ±1, variant = 0 ou 1.
export function makeEntry(w, h, side, variant) {
  const cx = w / 2, s = side;
  let A, B;
  if (variant === 0) {          // mergulha pelo topo, faz curva larga e sobe em laço
    A = [P(cx + s * 0.28 * w, -70), P(cx + s * 0.28 * w, 0.35 * h), P(cx + s * 0.05 * w, 0.62 * h), P(cx - s * 0.22 * w, 0.55 * h)];
    B = [A[3], smoothC1(A), P(cx - s * 0.34 * w, 0.30 * h), P(cx - s * 0.12 * w, 0.28 * h)];
  } else {                      // entra pela lateral, arco sobre a tela e desce
    A = [P(cx + s * 0.62 * w, 0.12 * h), P(cx + s * 0.30 * w, 0.04 * h), P(cx - s * 0.10 * w, 0.15 * h), P(cx - s * 0.15 * w, 0.38 * h)];
    B = [A[3], smoothC1(A), P(cx + s * 0.15 * w, 0.55 * h), P(cx + s * 0.20 * w, 0.38 * h)];
  }
  const C = [B[3], smoothC1(B), P(0, 0), P(0, 0)];
  return [A, B, C];
}

// Mergulho de ataque: laço lateral, descida até o jogador e saída pela base.
export function makeAttack(e, player, world) {
  const { x, y } = e, w = world.width, h = world.height;
  const s = (x < w / 2 ? 1 : -1) * (Math.random() < 0.25 ? -1 : 1);
  const tx = clamp(player.x + rand(-70, 70), 70, w - 70);
  const A = [P(x, y), P(x + s * 40, y - 70), P(x + s * 190, y - 30), P(x + s * 190, y + 120)];
  const B = [A[3], smoothC1(A), P(tx + s * 120, h * 0.5), P(tx, h * 0.66)];
  const C = [B[3], smoothC1(B), P(tx + rand(-160, 160), h * 0.92), P(tx + rand(-240, 240), h + 100)];
  return [A, B, C];
}

// Retorno: reaparece no topo (na coluna do slot) e desce até ele.
export function makeReturn(slot, side) {
  return [[P(slot.x, -60), P(slot.x + side * 80, slot.y * 0.4), P(slot.x, slot.y - 80), P(slot.x, slot.y)]];
}
