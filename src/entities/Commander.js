import { Config } from '../core/Config.js';
import { Settings } from '../core/Settings.js';
import { clamp, rand } from '../core/Math.js';
import { Enemy } from './Enemy.js';
import { ShipArt } from '../render/ShipArt.js';
import { TractorBeam } from '../systems/TractorBeam.js';
import { evalPath, pathAngle, makeCaptureDive, makeHome } from '../systems/Paths.js';

// Escudo reforçado: arma normal demora para quebrar (`commanderShieldHp` + `commanderHullHp`),
// mas um míssil teleguiado atravessa o escudo e destrói o Commander na hora.
// Ao atacar, pode tentar capturar a nave do jogador com o raio trator.
// Estados extras: 'capturing' (descendo até o ponto do raio) e 'beaming' (raio ligado).
export class Commander extends Enemy {
  constructor(opts) {
    super(opts);
    this.kind = 'commander';
    this.shieldMax = Config.enemy.commanderShieldHp;
    this.hullHp = Config.enemy.commanderHullHp;
    this.hp = this.shieldMax + this.hullHp;
    this.radius = 30; this.attackDur = 3.8;
    this.color = '#33e6ff'; this.glowR = 56; this.explosionSize = 1.5; this.shake = 0.4;
    this.captive = null;       // CapturedShip carregada
    this.beamAmount = 0; this.beamLen = 500; this.beamT = 0; this.retract = 0; this.beamOn = false;
  }

  get shield() { return this.hp > this.hullHp; }
  get shieldPct() { return Math.max(0, Math.min(1, (this.hp - this.hullHp) / this.shieldMax)); }

  hit(dmg) {
    const had = this.shield;
    const r = super.hit(dmg);
    if (r === 'hit' && had) {
      if (!this.shield) { this.color = '#ff3d6e'; return 'shieldBreak'; } // escudo acabou de quebrar!
      return 'shield'; // escudo ainda ativo, absorveu o tiro
    }
    return r;
  }

  startAttack(player, world, params, rules) {
    if (rules?.canCapture && Math.random() < Settings.diff().capture) {
      rules.canCapture = false;
      this.speed = params.speed;
      this.beamLen = TractorBeam.length(world);
      const tx = clamp(player.x + rand(-120, 120), 140, world.width - 140);
      this.segs = makeCaptureDive(this, tx, world.height * Config.capture.stopY);
      this.t = 0; this.dur = 2.2 / this.speed;
      this.state = 'capturing';
      this.beamAmount = 0; this.beamT = 0; this.retract = 0;
      return;
    }
    super.startAttack(player, world, params, rules);
  }

  update(dt, ctx) {
    if (this.state === 'capturing' || this.state === 'beaming') return this._captureUpdate(dt, ctx);
    super.update(dt, ctx);
  }

  _captureUpdate(dt, ctx) {
    this.px = this.x; this.py = this.y;
    this.time += dt;
    this.flash = Math.max(0, this.flash - dt * 8);

    if (this.state === 'capturing') {
      this.t += dt / this.dur;
      if (this.t >= 1) {
        this.state = 'beaming'; this.beamT = 0; this.angle = 0;
        this.beamOn = true; ctx.ev.emit('beamOn');
      } else {
        const p = evalPath(this.segs, this.t);
        this.x = p.x; this.y = p.y;
        this.angle = pathAngle(this.segs, this.t) * (1 - this.t); // endireita ao chegar
      }
      return;
    }

    // beaming: estende, mantém e recolhe o raio
    this.beamT += dt;
    this.angle = 0;
    const extend = Math.min(1, this.beamT / 0.7);
    const pulling = this.captive && this.captive.state === 'pulled';
    const done = !pulling && (this.captive || this.beamT > Config.capture.beamTime);
    if (done) this.retract += dt / 0.5;
    this.beamAmount = extend * (1 - Math.min(1, this.retract));
    if (this.retract >= 1) this.goHome(ctx);
  }

  goHome(ctx) {
    this.beamAmount = 0;
    if (this.beamOn) { this.beamOn = false; ctx.ev.emit('beamOff'); }
    this.segs = makeHome(this, this.formation.slot(this.col, this.row, this._slot));
    this.liveDy = 110; this.faceDown = true;
    this.t = 0; this.dur = 1.8; this.state = 'returning';
  }

  art(ctx, o) { ShipArt.drawCommander(ctx, 0, 0, { ...o, shield: this.shield, shieldPct: this.shieldPct }); }
}
