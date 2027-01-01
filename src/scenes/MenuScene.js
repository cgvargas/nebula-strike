import { rand } from '../core/Math.js';
import { Settings, GAME_MODES, INPUT_DEVICES } from '../core/Settings.js';
import { DEVICE_LABELS } from '../core/PlayerInput.js';
import { Storage } from '../core/Storage.js';
import { Background } from '../render/Background.js';
import { ShipArt } from '../render/ShipArt.js';
import { GlowCache } from '../render/GlowCache.js';
import { Particles } from '../systems/Particles.js';
import { Hud } from '../ui/Hud.js';
import { glassPanel, text, Button } from '../ui/Ui.js';

// Menu principal: título neon, nave orbitando ao fundo, JOGAR / JOGADORES / CONFIGURAÇÕES / RECORDES.
export class MenuScene {
  enter(game) {
    this.game = game;
    this.r = game.renderer;
    this.bg = new Background(this.r.width, this.r.height);
    this.bg.speedMul = 1.5;
    this.particles = new Particles(800);
    this.hud = this.hud || new Hud();
    this.buttons = [
      new Button('JOGAR', { w: 430, h: 54, primary: true }),
      new Button('', { w: 430, h: 54 }),
      new Button('', { w: 430, h: 54 }),
      new Button('CONFIGURAÇÕES', { w: 430, h: 54 }),
      new Button('RECORDES', { w: 430, h: 54 }),
    ];
    this.sel = 0;
    this.t = 0;
    this.trailT = 0;
    this.high = Storage.getHighScore();
    this.game.music?.stop();
    this.r.onResize = (w, h) => this.bg.resize(w, h);
  }

  exit() { this.r.onResize = null; }

  // posição/profundidade da nave na órbita
  orbit(t) {
    const W = this.r.width, H = this.r.height;
    const th = t * 0.9, R = Math.min(W * 0.34, 330);
    return { x: W / 2 + Math.cos(th) * R, y: H * 0.4 + Math.sin(th) * R * 0.3, depth: Math.sin(th), bank: -Math.sin(th) };
  }

  activate(i, dir = 1) {
    const g = this.game;
    if (i === 0) g.change('play');
    else if (i === 1) Settings.cycle('mode', [0, 1, 2], dir);
    else if (i === 2) Settings.cycle('p1Input', INPUT_DEVICES, dir);
    else if (i === 3) g.change('settings');
    else g.change('scores');
  }

  update(dt) {
    const { input, audio } = this.game;
    this.t += dt;
    this.bg.update(dt);
    this.particles.update(dt);
    this.r.updateShake(dt);

    const o = this.orbit(this.t);
    this.trailT -= dt;
    if (this.trailT <= 0) {
      this.trailT = 0.02;
      const s = 0.85 + 0.35 * o.depth;
      this.particles.spawn({ type: 'glow', x: o.x + rand(-4, 4), y: o.y + 28 * s, vx: -o.bank * 40, vy: rand(30, 90),
        life: rand(0.3, 0.55), size: rand(7, 13) * s, color: '#4dd2ff', alpha: 0.5 });
    }

    const m = this.r.toWorld(input.mouse.x, input.mouse.y);
    const click = input.wasPressed('fire');
    const pads = this.game.pads;
    if (input.wasPressed('mute') || pads?.anyPressed('mute') || (click && this.hud.hitMute(m))) audio?.toggleMute();

    // navegação: mouse (passar/clicar), teclado (W/S, setas, Enter/Espaço) ou controle Xbox
    this.buttons.forEach((b, i) => { if (b.contains(m) && (m.x !== this._mx || m.y !== this._my)) this.sel = i; });
    this._mx = m.x; this._my = m.y;
    const n = this.buttons.length;
    if (input.wasPressed('up') || pads?.anyPressed('up')) this.sel = (this.sel + n - 1) % n;
    if (input.wasPressed('down') || pads?.anyPressed('down')) this.sel = (this.sel + 1) % n;
    if (this.sel === 1 || this.sel === 2) {
      if (input.wasPressed('left') || pads?.anyPressed('left')) this.activate(this.sel, -1);
      if (input.wasPressed('right') || pads?.anyPressed('right')) this.activate(this.sel, 1);
    }
    if (input.wasPressed('start') || pads?.anyPressed('confirm')) this.activate(this.sel);
    if (click) this.buttons.forEach((b, i) => { if (b.contains(m)) this.activate(i); });
  }

  drawShip(ctx, o) {
    const s = 0.85 + 0.35 * o.depth;
    GlowCache.draw(ctx, o.x, o.y, 90 * s, '#33e6ff', 0.35);
    ctx.save();
    ctx.translate(o.x, o.y); ctx.rotate(o.bank * 0.25); ctx.scale(s, s);
    ShipArt.drawPlayer(ctx, 0, 0, { t: this.t, thrust: 0.9, bank: o.bank * 0.8 });
    ctx.restore();
  }

  render(ctx) {
    const r = this.r, W = r.width, H = r.height, cx = W / 2;
    r.clear();
    this.bg.render(ctx);
    const o = this.orbit(this.t);

    if (o.depth < 0) this.drawShip(ctx, o);              // atrás do título
    const ts = Math.min(104, W * 0.095);
    text(ctx, 'NEBULA', cx, H * 0.17, { size: ts, weight: 900, align: 'center', spacing: ts * 0.12, glow: 40, glowColor: '#33e6ff' });
    text(ctx, 'STRIKE', cx, H * 0.17 + ts * 0.95, { size: ts, weight: 900, color: '#9ff6ff', align: 'center', spacing: ts * 0.12, glow: 40, glowColor: '#ff3d9a' });
    text(ctx, "SHOOT 'EM UP ESPACIAL", cx, H * 0.17 + ts * 1.55, { size: 18, weight: 600, color: '#8fb2d6', align: 'center', spacing: 8 });
    if (o.depth >= 0) this.drawShip(ctx, o);             // na frente do título

    this.particles.render(ctx);
    r.bloom();

    const m = r.toWorld(this.game.input.mouse.x, this.game.input.mouse.y);
    text(ctx, `RECORDE  ${this.high.toLocaleString('pt-BR')}`, cx, H * 0.495, { size: 22, weight: 700, color: '#ffd34d', align: 'center', spacing: 3 });
    this.buttons[1].label = `MODO: ${GAME_MODES[Settings.get('mode')] || '1 JOGADOR'}`;
    this.buttons[2].label = `J1: ${DEVICE_LABELS[Settings.get('p1Input')] || 'TECLADO + MOUSE'}`;
    this.buttons.forEach((b, i) => b.place(cx, H * 0.555 + i * 66).draw(ctx, m, i === this.sel));

    const pw = Math.min(760, W - 60), ph = 58, py = H - 20 - ph;
    glassPanel(ctx, cx - pw / 2, py, pw, ph, { r: 18 });
    text(ctx, 'A/D ou XBOX mover · MOUSE/A atirar · DIR/B mísseis · ESPAÇO/X laser · P/START pausa',
      cx, py + 35, { size: Math.min(14, pw / 52), weight: 600, color: '#cfe6ff', align: 'center', spacing: 1 });

    const padOk = this.game.pads?.anyConnected;
    text(ctx, 'CGVargas', 26, H - 46, { size: 18, weight: 800, color: '#9ff6ff', spacing: 2, glow: 10, glowColor: '#33e6ff' });
    text(ctx, padOk ? 'Feito por IA  ·  🎮 CTRL ON' : 'Feito por IA', 26, H - 24, { size: 13, weight: 600, color: padOk ? '#7dff9a' : '#7f9bb8', spacing: 1.5 });

    this.hud.drawMute(ctx, W, H, !!this.game.audio?.muted, m);
  }
}
