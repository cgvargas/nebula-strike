import { Settings, DIFFICULTIES, GAME_MODES, INPUT_DEVICES } from '../core/Settings.js';
import { DEVICE_LABELS } from '../core/PlayerInput.js';
import { Background } from '../render/Background.js';
import { glassPanel, text, pill, Button } from '../ui/Ui.js';

// Configurações do jogo (persistidas em localStorage).
// Inclui modo (1J / 2J Alternados / 2J Co-op), controles por jogador (Teclado+Mouse / Controle Xbox) e vibração.
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const ROWS = [
  { key: 'mode',       label: 'MODO DE JOGO',     values: [0, 1, 2],       fmt: (v) => GAME_MODES[v] || GAME_MODES[0] },
  { key: 'p1Input',    label: 'CONTROLE J1',      values: INPUT_DEVICES,   fmt: (v) => DEVICE_LABELS[v] || v },
  { key: 'p2Input',    label: 'CONTROLE J2',      values: INPUT_DEVICES,   fmt: (v) => DEVICE_LABELS[v] || v },
  { key: 'difficulty', label: 'DIFICULDADE',      values: [0, 1, 2],       fmt: (v) => DIFFICULTIES[v].name },
  { key: 'lives',      label: 'VIDAS INICIAIS',   values: [2, 3, 4, 5],    fmt: String },
  { key: 'autoFire',   label: 'TIRO AUTOMÁTICO',  values: [false, true],   fmt: (v) => (v ? 'LIGADO' : 'DESLIGADO') },
  { key: 'volume',     label: 'VOLUME',           values: range(0, 10),    fmt: (v) => `${v * 10}%` },
  { key: 'music',      label: 'MÚSICA',           values: [false, true],   fmt: (v) => (v ? 'LIGADA' : 'DESLIGADA') },
  { key: 'rumble',     label: 'VIBRAÇÃO (XBOX)',  values: [false, true],   fmt: (v) => (v ? 'LIGADA' : 'DESLIGADA') },
  { key: 'bloom',      label: 'EFEITO BLOOM',     values: [false, true],   fmt: (v) => (v ? 'LIGADO' : 'DESLIGADO') },
  { key: 'shake',      label: 'TREMOR DE TELA',   values: [false, true],   fmt: (v) => (v ? 'LIGADO' : 'DESLIGADO') },
];
const ROW_H = 44, GAP = 8;

export class SettingsScene {
  enter(game) {
    this.game = game;
    this.r = game.renderer;
    this.bg = new Background(this.r.width, this.r.height);
    this.bg.speedMul = 1.2;
    this.back = new Button('VOLTAR', { w: 300, h: 54, primary: true });
    this.sel = 0;
    this.t = 0;
    this.r.onResize = (w, h) => this.bg.resize(w, h);
    Settings.onApply = () => { this.game.audio?.refresh(); this.game.music?.refresh(); };
  }

  exit() { this.r.onResize = null; }

  rowRect(i) {
    const W = this.r.width, H = this.r.height, w = Math.min(760, W - 60);
    return { x: W / 2 - w / 2, y: H * 0.21 + i * (ROW_H + GAP), w, h: ROW_H };
  }

  change(row, dir) {
    Settings.cycle(row.key, row.values, dir);
    if (row.key === 'volume') this.game.events.emit('playerFire'); // prévia do volume
    if (row.key === 'rumble' && Settings.get('rumble')) this.game.pads?.rumbleAll(0.4, 0.5, 160);
  }

  update(dt) {
    const { input, pads } = this.game;
    this.t += dt;
    this.bg.update(dt);
    const m = this.r.toWorld(input.mouse.x, input.mouse.y);
    const click = input.wasPressed('fire');

    if (m.x !== this._mx || m.y !== this._my) {
      ROWS.forEach((_, i) => { const q = this.rowRect(i); if (m.x >= q.x && m.x <= q.x + q.w && m.y >= q.y && m.y <= q.y + q.h) this.sel = i; });
      if (this.back.contains(m)) this.sel = ROWS.length;
    }
    this._mx = m.x; this._my = m.y;

    const n = ROWS.length + 1;
    if (input.wasPressed('up') || pads?.anyPressed('up')) this.sel = (this.sel + n - 1) % n;
    if (input.wasPressed('down') || pads?.anyPressed('down')) this.sel = (this.sel + 1) % n;
    const row = ROWS[this.sel];
    if (row) {
      if (input.wasPressed('left') || pads?.anyPressed('left')) this.change(row, -1);
      if (input.wasPressed('right') || input.wasPressed('start') || pads?.anyPressed('right') || pads?.anyPressed('confirm')) this.change(row, 1);
    } else if (input.wasPressed('start') || pads?.anyPressed('confirm')) { this.game.change('menu'); return; }

    if (click) {
      if (this.back.contains(m)) { this.game.change('menu'); return; }
      ROWS.forEach((rw, i) => {
        const q = this.rowRect(i);
        if (m.y < q.y || m.y > q.y + q.h || m.x < q.x + q.w - 360 || m.x > q.x + q.w) return;
        this.sel = i;
        this.change(rw, m.x < q.x + q.w - 180 ? -1 : 1);
      });
    }
    if (input.wasPressed('pause') || pads?.anyPressed('back')) this.game.change('menu');
  }

  arrow(ctx, x, y, dir, lit) {
    ctx.fillStyle = lit ? '#33e6ff' : '#5b7898';
    ctx.beginPath();
    ctx.moveTo(x + dir * 8, y); ctx.lineTo(x - dir * 6, y - 9); ctx.lineTo(x - dir * 6, y + 9);
    ctx.closePath(); ctx.fill();
  }

  render(ctx) {
    const r = this.r, W = r.width, H = r.height, cx = W / 2;
    r.clear();
    this.bg.render(ctx);
    const m = r.toWorld(this.game.input.mouse.x, this.game.input.mouse.y);
    const pads = this.game.pads;

    text(ctx, 'CONFIGURAÇÕES', cx, H * 0.115, { size: 48, weight: 800, align: 'center', spacing: 6, glow: 28, glowColor: '#33e6ff' });
    // status em tempo real dos controles Xbox
    const c1 = !!pads?.connected[0], c2 = !!pads?.connected[1];
    pill(ctx, cx - 155, H * 0.165, `CTRL 1: ${c1 ? 'CONECTADO' : 'AUSENTE'}`, c1 ? '#7dff9a' : '#7f9bb8');
    pill(ctx, cx + 155, H * 0.165, `CTRL 2: ${c2 ? 'CONECTADO' : 'AUSENTE'}`, c2 ? '#7dff9a' : '#7f9bb8');

    ROWS.forEach((row, i) => {
      const q = this.rowRect(i), on = i === this.sel;
      glassPanel(ctx, q.x, q.y, q.w, q.h, { r: 13, tint: on ? '#33e6ff' : '#9fb4ff', strength: on ? 1.5 : 1 });
      text(ctx, row.label, q.x + 24, q.y + 29, { size: 15, weight: 700, color: on ? '#fff' : '#b9d2ee', spacing: 2.5 });
      const vx = q.x + q.w - 180;
      text(ctx, row.fmt(Settings.get(row.key)), vx, q.y + 29, { size: 16, weight: 800, color: '#9ff6ff', align: 'center', spacing: 1 });
      this.arrow(ctx, q.x + q.w - 348, q.y + q.h / 2, -1, on);
      this.arrow(ctx, q.x + q.w - 22, q.y + q.h / 2, 1, on);
    });
    const by = H * 0.21 + ROWS.length * (ROW_H + GAP) + 38;
    this.back.place(cx, by).draw(ctx, m, this.sel === ROWS.length);
    text(ctx, 'W/S ou D-PAD navegar · A/D ou clique alterar · ESC/B voltar', cx, H - 22, { size: 13, weight: 600, color: '#7f9bb8', align: 'center', spacing: 2 });
    r.bloom();
  }
}
