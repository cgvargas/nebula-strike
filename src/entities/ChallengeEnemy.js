import { Drone } from './Drone.js';
import { Interceptor } from './Interceptor.js';
import { evalPath, pathAngle } from '../systems/Paths.js';

// Inimigos da fase de bônus: seguem uma trajetória coreografada e saem da tela.
// Não atiram nem causam dano (harmless). Reaproveitam o visual das classes base.
const runner = (Base) => class extends Base {
  constructor(o) {
    super(o);
    this.runner = true; this.harmless = true;
    this.segs = o.segs; this.dur = o.dur;
  }

  update(dt) {
    this.px = this.x; this.py = this.y;
    this.time += dt;
    this.flash = Math.max(0, this.flash - dt * 8);
    if (this.state === 'waiting') {
      this.delay -= dt;
      if (this.delay > 0) return;
      this.state = 'challenge'; this.t = 0;
      const p = evalPath(this.segs, 0);
      this.x = this.px = p.x; this.y = this.py = p.y;
      return;
    }
    this.t += dt / this.dur;
    if (this.t >= 1) { this.dead = true; this.escaped = true; return; }
    const p = evalPath(this.segs, this.t);
    this.x = p.x; this.y = p.y;
    this.angle = pathAngle(this.segs, this.t);
  }
};

export const ChallengeDrone = runner(Drone);
export const ChallengeInterceptor = runner(Interceptor);
