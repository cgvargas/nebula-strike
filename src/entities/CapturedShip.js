import { Config } from '../core/Config.js';
import { lerp, easeInOutSine } from '../core/Math.js';
import { ShipArt } from '../render/ShipArt.js';
import { GlowCache } from '../render/GlowCache.js';

// Nave do jogador capturada. Estados:
//  pulled : sobe em órbita (espiral) até ficar acima do Commander
//  held   : acompanha o Commander (inclusive nos mergulhos)
//  freed  : Commander morto em ataque -> cambalhota até o lado do jogador e acopla (Player.startDock)
export class CapturedShip {
  constructor(x, y, cmd, style = 0, ownerId = 0) {
    this.x = x; this.y = y; this.sx = x; this.sy = y;
    this.cmd = cmd;
    this.style = style;
    this.ownerId = ownerId;
    this.state = 'pulled';
    this.t = 0; this.time = 0; this.angle = 0;
    this.radius = 17;
    this.dead = false;
    this.palette = 'captured';
    this.hx = 0; this.hy = 0;
  }

  release() { // libertada
    this.state = 'freed'; this.palette = 'normal';
    this.sx = this.x; this.sy = this.y; this.t = 0;
    this.cmd.captive = null;
  }

  lose() { this.dead = true; this.cmd.captive = null; }

  update(dt, ctx) {
    this.time += dt;
    const { players, world } = ctx;
    const player = players ? players[this.ownerId] : ctx.player;
    switch (this.state) {
      case 'pulled': {
        this.t += dt / Config.capture.pullTime;
        const u = Math.min(1, this.t), e = easeInOutSine(u);
        const tx = this.cmd.x, ty = this.cmd.y - 54, th = u * Math.PI * 6, R = 70 * (1 - e);
        this.x = lerp(this.sx, tx, e) + Math.cos(th) * R;
        this.y = lerp(this.sy, ty, e) + Math.sin(th) * R * 0.45;
        this.angle = th;
        if (u >= 1) { this.state = 'held'; this.angle = 0; }
        break;
      }
      case 'held':
        this.x = this.cmd.x; this.y = this.cmd.y - 54 + Math.sin(this.time * 3) * 2;
        this.angle = 0;
        break;
      case 'freed': {
        this.t = Math.min(1, this.t + dt / 1.8);
        const u = this.t, e = easeInOutSine(u), s = Math.sin(Math.PI * u), D = Config.capture.dualOffset;
        this.hx = (player.alive ? player.x : world.width / 2) + D;
        this.hy = player.y - 160;
        const th = u * Math.PI * 4;
        this.x = lerp(this.sx, this.hx, e) + Math.cos(th) * 60 * s;
        this.y = lerp(this.sy, this.hy, e) + Math.sin(th) * 30 * s;
        this.angle = u * Math.PI * 4;
        if (u >= 1) {
          this.x = this.hx; this.y = this.hy + Math.sin(this.time * 4) * 3; this.angle = 0;
          if (player.startDock(this.x, this.y)) { this.dead = true; ctx.ev.emit('dockStart'); }
        }
        break;
      }
    }
  }

  render(ctx) {
    const glow = this.palette === 'captured' ? '#ff3d6e' : this.style === 1 ? '#ff334b' : '#33e6ff';
    GlowCache.draw(ctx, this.x, this.y, 52 + 6 * Math.sin(this.time * 8), glow, 0.45);
    ctx.save();
    ctx.translate(this.x, this.y); ctx.rotate(this.angle);
    ShipArt.drawPlayer(ctx, 0, 0, { t: this.time, palette: this.palette === 'captured' ? 'captured' : this.style === 1 ? 'p2' : 'normal', style: this.style, thrust: 0.5, scale: 0.92 });
    ctx.restore();
  }
}
