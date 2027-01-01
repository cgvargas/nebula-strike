import { ShipArt } from '../render/ShipArt.js';
import { Config } from '../core/Config.js';
import { glassPanel, roundRectPath, text, pill, speakerIcon } from './Ui.js';

const fmt = (n) => Math.round(n).toLocaleString('pt-BR');

// HUD minimalista e translúcida (glassmorphism).
// Suporta tanto 1 jogador / 2J Alternados quanto 2J Co-op (HUD dividida J1 azul / J2 vermelho!).
export class Hud {
  constructor() {
    this.shown = [0, 0];                  // pontuação exibida (contagem animada por jogador)
    this.muteRect = { x: 0, y: 0, w: 52, h: 52 };
  }

  reset(score = 0) { this.shown = [score, 0]; }

  update(dt, scores) {
    const arr = Array.isArray(scores) ? scores : [scores];
    for (let i = 0; i < arr.length; i++) {
      const d = arr[i] - this.shown[i];
      this.shown[i] = Math.abs(d) < 1 ? arr[i] : this.shown[i] + d * Math.min(1, dt * 10);
    }
  }

  hitMute(p) {
    const m = this.muteRect;
    return p.x >= m.x && p.x <= m.x + m.w && p.y >= m.y && p.y <= m.y + m.h;
  }

  // Botão de mudo (também usado no menu).
  drawMute(ctx, W, H, muted, mouse, customY = null) {
    const m = this.muteRect;
    m.x = W - 20 - m.w;
    m.y = customY !== null ? customY : H - 20 - m.h;
    glassPanel(ctx, m.x, m.y, m.w, m.h, { r: 16, tint: muted ? '#ff5a7a' : '#33e6ff', strength: this.hitMute(mouse) ? 1.5 : 1 });
    speakerIcon(ctx, m.x + m.w / 2 - 3, m.y + m.h / 2, muted);
    text(ctx, 'M', m.x + m.w / 2, m.y - 8, { size: 12, color: '#7f9bb8', align: 'center', spacing: 2 });
  }

  stat(ctx, x, y, w, label, value, tint, align = 'left') {
    const h = 60;
    glassPanel(ctx, x, y, w, h, { tint });
    const tx = align === 'center' ? x + w / 2 : align === 'right' ? x + w - 18 : x + 18;
    text(ctx, label, tx, y + 21, { size: 12, weight: 700, color: tint, align, spacing: 3 });
    text(ctx, value, tx, y + 49, { size: 28, weight: 700, color: '#fff', align });
  }

  // Painel de mísseis: 2 slots (pares) + progresso de Commanders abatidos para o próximo par.
  missilePanel(ctx, x, y, m, hint = 'BOTÃO DIREITO') {
    const w = 228, h = 60;
    glassPanel(ctx, x, y, w, h, { tint: '#ffb347' });
    text(ctx, 'MÍSSEIS', x + 16, y + 22, { size: 12, weight: 700, color: '#ffb347', spacing: 3 });
    const need = Config.missile.killsPerPair;
    text(ctx, m.pairs >= Config.missile.maxPairs ? 'CHEIO' : `TOPO ${m.progress}/${need}`, x + 16, y + 46,
      { size: 15, weight: 600, color: '#ffe2b0', spacing: 1 });
    for (let k = 0; k < Config.missile.maxPairs; k++) {
      const cx = x + 140 + k * 50;
      ctx.globalAlpha = m.pairs > k ? 1 : 0.22;
      for (const s of [-1, 1]) ShipArt.drawMissile(ctx, cx + s * 8, y + 30, { angle: -Math.PI / 2, t: m.t, scale: 0.78 });
    }
    ctx.globalAlpha = 1;
    if (m.pairs > 0 && hint) text(ctx, hint, x + w / 2, y - 8, { size: 11, weight: 700, color: '#ffb347', align: 'center', spacing: 2 });
  }

  // Painel do laser contínuo (exibido apenas durante lutas de Boss).
  laserPanel(ctx, x, y, l, hint = 'ESPAÇO (SEGURE)') {
    const w = 176, h = 60, pct = Math.max(0, Math.min(1, l.ammo));
    const tint = l.active ? '#ffffff' : pct > 0.15 ? '#33e6ff' : '#ff5a7a';
    glassPanel(ctx, x, y, w, h, { tint, strength: l.active ? 1.4 : 1 });
    text(ctx, 'LASER', x + 16, y + 22, { size: 12, weight: 700, color: tint, spacing: 3 });
    text(ctx, `${Math.round(pct * 100)}%`, x + w - 16, y + 22, { size: 12, weight: 700, color: '#cfe6ff', align: 'right' });
    const bx = x + 16, by = y + 34, bw = w - 32, bh = 12;
    ctx.save();
    roundRectPath(ctx, bx, by, bw, bh, 6);
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fill();
    ctx.clip();
    const g = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    g.addColorStop(0, pct > 0.15 ? '#33e6ff' : '#ff3d6e');
    g.addColorStop(1, '#ffffff');
    ctx.fillStyle = g;
    ctx.fillRect(bx, by, bw * pct, bh);
    ctx.restore();
    if (pct > 0.05 && hint) text(ctx, hint, x + w / 2, y - 8, { size: 11, weight: 700, color: '#8ff3ff', align: 'center', spacing: 2 });
  }

  // Painel da Bomba Estelar (prêmio >79% na Fase de Bônus).
  bombPanel(ctx, x, y, count, hint = 'Q') {
    const w = 104, h = 60;
    glassPanel(ctx, x, y, w, h, { tint: '#ff2bd6', strength: 1.25 });
    text(ctx, 'FOGOS', x + w / 2, y + 21, { size: 11, weight: 800, color: '#ffd34d', align: 'center', spacing: 2 });
    text(ctx, `★ ${count}`, x + w / 2, y + 48, { size: 22, weight: 800, color: '#ffffff', align: 'center', glow: 12, glowColor: '#ff2bd6' });
    if (hint) text(ctx, hint, x + w / 2, y - 8, { size: 11, weight: 700, color: '#ffd34d', align: 'center', spacing: 2 });
  }

  // Bloco compacto de status de um jogador no rodapé (usado no modo Co-op).
  coopPlayerBar(ctx, p, x, H, right = false) {
    const tint = p.style === 1 ? '#ff334b' : '#33e6ff';
    const reserve = Math.max(0, p.lives - (p.alive ? 1 : 0));
    const out = p.lives <= 0 && !p.alive;
    const lw = Math.max(118, 28 + reserve * 36);
    const mw = 96;
    const lasW = p.laser ? 86 : 0;
    const bmbW = p.bombs > 0 ? 74 : 0;
    const gap = 8;
    const total = lw + gap + mw + (lasW ? gap + lasW : 0) + (bmbW ? gap + bmbW : 0);
    const startX = right ? x - total : x;
    const y = H - 20 - 58;

    glassPanel(ctx, startX, y, lw, 58, { r: 14, tint });
    if (out) text(ctx, 'ELIMINADO', startX + lw / 2, y + 35, { size: 11, weight: 800, color: '#ff5a7a', align: 'center', spacing: 1.5 });
    else if (reserve === 0) text(ctx, 'ÚLTIMA VIDA', startX + lw / 2, y + 35, { size: 11, weight: 700, color: '#ffd34d', align: 'center', spacing: 1 });
    else {
      for (let i = 0; i < reserve; i++) {
        ShipArt.drawPlayer(ctx, startX + 26 + i * 34, y + 29, { scale: 0.34, thrust: 0.2, style: p.style });
      }
    }
    text(ctx, `J${p.id + 1} · ${p.deviceShort}`, startX + lw / 2, y - 8, { size: 11, weight: 700, color: tint, align: 'center', spacing: 1.5 });

    const mx = startX + lw + gap;
    glassPanel(ctx, mx, y, mw, 58, { r: 14, tint: '#ffb347' });
    text(ctx, `M ${p.missiles.pairs}/2`, mx + mw / 2, y + 21, { size: 11, weight: 700, color: '#ffb347', align: 'center', spacing: 1 });
    for (let k = 0; k < 2; k++) {
      ctx.globalAlpha = p.missiles.pairs > k ? 1 : 0.22;
      ShipArt.drawMissile(ctx, mx + 30 + k * 36, y + 40, { angle: -Math.PI / 2, t: p.missiles.t, scale: 0.62 });
    }
    ctx.globalAlpha = 1;

    if (p.laser) {
      const lx = mx + mw + gap, pct = Math.max(0, Math.min(1, p.laser.ammo));
      glassPanel(ctx, lx, y, lasW, 58, { r: 14, tint: p.laser.active ? '#ffffff' : '#33e6ff' });
      text(ctx, 'LASER', lx + lasW / 2, y + 21, { size: 11, weight: 700, color: '#8ff3ff', align: 'center', spacing: 1 });
      ctx.save();
      roundRectPath(ctx, lx + 12, y + 32, lasW - 24, 12, 5);
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fill(); ctx.clip();
      ctx.fillStyle = pct > 0.15 ? '#33e6ff' : '#ff3d6e';
      ctx.fillRect(lx + 12, y + 32, (lasW - 24) * pct, 12);
      ctx.restore();
    }

    if (p.bombs > 0) {
      const bx = mx + mw + (lasW ? gap + lasW : 0) + gap;
      glassPanel(ctx, bx, y, bmbW, 58, { r: 14, tint: '#ff2bd6' });
      text(ctx, p.deviceShort.startsWith('CTRL') ? 'LB' : 'Q', bx + bmbW / 2, y + 21, { size: 11, weight: 800, color: '#ffd34d', align: 'center', spacing: 1 });
      text(ctx, `★ ${p.bombs}`, bx + bmbW / 2, y + 46, { size: 19, weight: 800, color: '#fff', align: 'center' });
    }
  }

  // Barra de vida do Boss (normal: barra única; Ultimate: 4 barras com cores diferentes!).
  bossBar(ctx, W, boss) {
    if (boss.isUltimate) return this.ultimateBar(ctx, W, boss);
    const w = Math.min(640, W - 400), h = 22, x = W / 2 - w / 2, y = 120;
    const pct = Math.max(0, boss.hp / boss.maxHp);
    const ghost = Math.max(pct, boss.shownHp / boss.maxHp);
    const tint = boss.phase >= 2 ? boss.color2 : boss.color;

    glassPanel(ctx, x - 16, y - 28, w + 32, h + 40, { r: 16, tint, strength: 1.25 });
    text(ctx, `${boss.name}`, x, y - 8, { size: 15, weight: 800, color: '#fff', spacing: 3, glow: 10, glowColor: tint });
    text(ctx, boss.phase >= 2 ? 'FASE 2 · SOBRECARGA' : boss.sub, x + w, y - 8,
      { size: 12, weight: 700, color: boss.phase >= 2 ? '#ffd34d' : tint, align: 'right', spacing: 2 });

    ctx.save();
    roundRectPath(ctx, x, y, w, h, 8);
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fill();
    ctx.clip();
    ctx.fillStyle = 'rgba(255,210,190,0.65)';
    ctx.fillRect(x, y, w * ghost, h);
    const g = ctx.createLinearGradient(x, y, x + w, y);
    if (boss.phase >= 2) { g.addColorStop(0, '#ff3d6e'); g.addColorStop(1, tint); }
    else { g.addColorStop(0, tint); g.addColorStop(1, '#ffffff'); }
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w * pct, h);
    ctx.fillStyle = 'rgba(5,10,24,0.45)';
    for (const q of [0.25, 0.5, 0.75]) ctx.fillRect(x + w * q - 1, y, 2, h);
    ctx.restore();

    ctx.save();
    roundRectPath(ctx, x, y, w, h, 8);
    ctx.strokeStyle = tint + 'bb'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.restore();
  }

  // Barra múltipla do Boss Ultimate (4 níveis de vida com cores diferentes).
  ultimateBar(ctx, W, boss) {
    const info = boss.stageInfo;
    const totalW = Math.min(780, W - 340), gap = 9, barH = 22;
    const segW = (totalW - gap * (info.total - 1)) / info.total;
    const x0 = W / 2 - totalW / 2, y = 120;
    const curSt = info.stages[info.index];

    glassPanel(ctx, x0 - 18, y - 30, totalW + 36, barH + 46, { r: 18, tint: curSt.color, strength: 1.35 });
    text(ctx, `★ ${boss.name}`, x0, y - 8, { size: 15, weight: 800, color: '#fff', spacing: 3, glow: 12, glowColor: curSt.color });
    text(ctx, `NÍVEL ${info.index + 1}/${info.total} · ${info.label}`, x0 + totalW, y - 8,
      { size: 13, weight: 800, color: curSt.color, align: 'right', spacing: 2, glow: 8, glowColor: curSt.color });

    for (let i = 0; i < info.total; i++) {
      const st = info.stages[i];
      const bx = x0 + i * (segW + gap);
      const isActive = i === info.index;
      const isDone = i < info.index;
      const pct = isDone ? 0 : isActive ? Math.max(0, boss.hp / boss.maxHp) : 1;
      const ghost = isActive ? Math.max(pct, boss.shownHp / boss.maxHp) : pct;

      ctx.save();
      roundRectPath(ctx, bx, y, segW, barH, 7);
      ctx.fillStyle = 'rgba(0,0,0,0.62)'; ctx.fill();
      ctx.clip();
      if (isActive && ghost > pct) {
        ctx.fillStyle = 'rgba(255,255,255,0.6)';
        ctx.fillRect(bx, y, segW * ghost, barH);
      }
      if (pct > 0) {
        const g = ctx.createLinearGradient(bx, 0, bx + segW, 0);
        g.addColorStop(0, st.color);
        g.addColorStop(1, st.accent);
        ctx.globalAlpha = isActive ? 1 : 0.42;
        ctx.fillStyle = g;
        ctx.fillRect(bx, y, segW * pct, barH);
      }
      ctx.restore();

      ctx.save();
      roundRectPath(ctx, bx, y, segW, barH, 7);
      ctx.strokeStyle = isDone ? 'rgba(120,130,150,0.35)' : isActive ? '#ffffffcc' : st.color + '88';
      ctx.lineWidth = isActive ? 2 : 1.2;
      ctx.stroke();
      ctx.restore();
    }
  }

  // Tela piscando + mensagem "PERIGO" mudando de cor na chegada/retorno do Boss Ultimate.
  drawDanger(ctx, W, H, d) {
    const t = d.t;
    const palette = ['#ff1a3c', '#ffd34d', '#ff2bd6', '#33e6ff', '#ff5a1a', '#ffffff'];
    const col = palette[Math.floor(t * 11) % palette.length];
    const strobe = 0.5 + 0.5 * Math.sin(t * 24);
    const pulse = 0.94 + 0.1 * Math.sin(t * 20);

    ctx.save();
    ctx.fillStyle = col;
    ctx.globalAlpha = 0.08 + strobe * 0.22;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 0.35 + strobe * 0.35;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, H * 0.31, W, H * 0.3);
    ctx.fillStyle = col;
    ctx.fillRect(0, H * 0.31, W, 8);
    ctx.fillRect(0, H * 0.61 - 8, W, 8);

    ctx.save();
    ctx.globalAlpha = 0.7;
    const off = (t * 240) % 60;
    for (let x = -60; x < W + 60; x += 60) {
      ctx.fillStyle = col;
      ctx.fillRect(x + off, H * 0.31 + 12, 26, 8);
      ctx.fillRect(x - off + 60, H * 0.61 - 20, 26, 8);
    }
    ctx.restore();

    const jx = (Math.random() - 0.5) * 8, jy = (Math.random() - 0.5) * 6;
    ctx.translate(W / 2 + jx, H * 0.465 + jy);
    ctx.scale(pulse, pulse);
    ctx.globalAlpha = 1;
    const sz = Math.min(118, W * 0.11);
    text(ctx, '⚠ PERIGO ⚠', 0, 12, { size: sz, weight: 900, color: col, align: 'center', spacing: 12, glow: 42, glowColor: col });
    text(ctx, d.sub || 'AMEAÇA SUPREMA DETECTADA', 0, 62, { size: 22, weight: 800, color: '#ffffff', align: 'center', spacing: 6, glow: 14, glowColor: col });
    ctx.restore();
  }

  render(ctx, s) {
    const { W, H } = s;
    ctx.save();
    ctx.textBaseline = 'alphabetic';

    for (const t of s.texts) {
      ctx.globalAlpha = t.life / t.max;
      text(ctx, t.text, t.x, t.y - (1 - t.life / t.max) * 30,
        { size: 22, weight: 800, color: t.color, align: 'center', glow: 10 });
    }
    ctx.globalAlpha = 1;

    const bonus = !!s.stage, bossOn = !!s.boss;

    if (s.coop) {
      // ---------- HUD 2 JOGADORES CO-OP ----------
      this.stat(ctx, 20, 16, 230, 'JOGADOR 1', fmt(this.shown[0]), '#33e6ff', 'left');
      this.stat(ctx, W - 20 - 230, 16, 230, 'JOGADOR 2', fmt(this.shown[1]), '#ff334b', 'right');
      this.stat(ctx, W / 2 - 190, 16, 200, 'RECORDE', fmt(s.high), '#ffd34d', 'center');
      this.stat(ctx, W / 2 + 22, 16, 168, bonus ? 'FASE' : bossOn ? 'ALERTA' : 'ONDA', bonus ? 'BÔNUS' : bossOn ? 'BOSS' : String(s.wave), bonus ? '#ff6aa0' : bossOn ? s.boss.color : '#9fb4ff', 'center');

      if (s.coopBars[0].dual) pill(ctx, 20 + 82, 16 + 60 + 24, '◆ NAVE DUPLA', '#33e6ff');
      if (s.coopBars[1].dual) pill(ctx, W - 20 - 82, 16 + 60 + 24, '◆ NAVE DUPLA', '#ff334b');
      if (s.stage) {
        const st = s.stage;
        pill(ctx, W / 2, 16 + 60 + 24, `ACERTOS ${st.hits}/${st.total}   COMBO x${st.multiplier}`, st.multiplier > 1 ? '#ffd34d' : '#9fb4ff');
      } else if (s.boss) {
        this.bossBar(ctx, W, s.boss);
      }

      this.coopPlayerBar(ctx, s.coopBars[0], 20, H, false);
      this.coopPlayerBar(ctx, s.coopBars[1], W - 20, H, true);
      text(ctx, `CO-OP  ·  P/START pausa  ·  M mudo  ·  FPS ${s.fps}`,
        W / 2, H - 14, { size: 12, weight: 500, color: 'rgba(159,200,235,0.5)', align: 'center', spacing: 1 });
      this.drawMute(ctx, W, H, s.muted, s.mouse, 16 + 60 + 48);
    } else {
      // ---------- HUD 1 JOGADOR / 2J ALTERNADOS ----------
      this.stat(ctx, 20, 16, 260, s.scoreLabel, fmt(this.shown[0]), s.playerStyle === 1 ? '#ff334b' : '#33e6ff');
      this.stat(ctx, W / 2 - 120, 16, 240, 'RECORDE', fmt(s.high), '#ffd34d', 'center');
      this.stat(ctx, W - 20 - 170, 16, 170, bonus ? 'FASE' : bossOn ? 'ALERTA' : 'ONDA', bonus ? 'BÔNUS' : bossOn ? 'BOSS' : String(s.wave), bonus ? '#ff6aa0' : bossOn ? s.boss.color : '#9fb4ff', 'center');

      if (s.other) pill(ctx, 20 + 130, 16 + 60 + 24, `${s.other.label}  ${fmt(s.other.value)}`, '#9fb4ff');
      if (s.dual) pill(ctx, W - 20 - 85, 16 + 60 + 24, '◆ NAVE DUPLA', s.playerStyle === 1 ? '#ff334b' : '#33e6ff');
      if (s.stage) {
        const st = s.stage;
        pill(ctx, W / 2, 16 + 60 + 24, `ACERTOS ${st.hits}/${st.total}   COMBO x${st.multiplier}`, st.multiplier > 1 ? '#ffd34d' : '#9fb4ff');
      } else if (s.boss) {
        this.bossBar(ctx, W, s.boss);
      }

      const reserve = Math.max(0, s.lives - (s.playerAlive ? 1 : 0));
      const lw = Math.max(110, 28 + reserve * 46);
      glassPanel(ctx, 20, H - 20 - 60, lw, 60, { tint: s.playerStyle === 1 ? '#ff334b' : '#33e6ff' });
      if (reserve === 0) text(ctx, 'SEM RESERVA', 20 + lw / 2, H - 20 - 24, { size: 12, weight: 700, color: '#ff8aa0', align: 'center', spacing: 2 });
      for (let i = 0; i < reserve; i++) ShipArt.drawPlayer(ctx, 20 + 36 + i * 46, H - 20 - 30, { scale: 0.42, thrust: 0.2, style: s.playerStyle || 0 });
      if (s.deviceShort) text(ctx, s.deviceShort, 20 + lw / 2, H - 20 - 60 - 8, { size: 11, weight: 700, color: '#9fc8eb', align: 'center', spacing: 2 });

      const isPad = s.deviceShort && s.deviceShort.startsWith('CTRL');
      this.missilePanel(ctx, 20 + lw + 14, H - 20 - 60, s.missiles, isPad ? 'B / RB' : 'BOTÃO DIREITO');
      let nextX = 20 + lw + 14 + 228 + 14;
      if (s.laser) {
        this.laserPanel(ctx, nextX, H - 20 - 60, s.laser, isPad ? 'X / LT' : 'ESPAÇO (SEGURE)');
        nextX += 176 + 14;
      }
      if (s.bombs > 0) {
        this.bombPanel(ctx, nextX, H - 20 - 60, s.bombs, isPad ? 'LB · FOGOS' : 'Q · FOGOS');
      }

      const extra = s.boss ? (isPad ? '  ·  X/LT laser' : '  ·  ESPAÇO laser') : '';
      const hint = isPad
        ? `ANALÓGICO/DPAD mover  ·  A/RT atirar  ·  B/RB mísseis${extra}  ·  Y auto-fire ${s.autoFire ? 'ON' : 'off'}  ·  START pausa  ·  FPS ${s.fps}`
        : `A/D mover  ·  Mouse atirar  ·  Botão direito mísseis${extra}  ·  F auto-fire ${s.autoFire ? 'ON' : 'off'}  ·  P pausa  ·  FPS ${s.fps}`;
      text(ctx, hint, W / 2, H - 14, { size: 12, weight: 500, color: 'rgba(159,200,235,0.5)', align: 'center', spacing: 1 });
      this.drawMute(ctx, W, H, s.muted, s.mouse);
    }

    if (s.danger) this.drawDanger(ctx, W, H, s.danger);
    else if (s.banner) {
      ctx.globalAlpha = Math.min(1, s.banner.t / 0.5);
      text(ctx, s.banner.text, W / 2, H * 0.42, { size: 64, weight: 800, color: '#fff', align: 'center', spacing: 4, glow: 34, glowColor: '#33e6ff' });
      if (s.banner.sub) text(ctx, s.banner.sub, W / 2, H * 0.42 + 50, { size: 24, weight: 600, color: '#9fdcff', align: 'center', spacing: 1 });
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }
}
