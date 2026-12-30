// Grade superior onde os inimigos se posicionam. "Respira" (expande/contrai) e balança.
// Os inimigos pedem a posição ao vivo com slot(col, row, out).
export class Formation {
  constructor(world) {
    this.world = world;
    this.t = 0;
    this.cols = 10;
    this.rows = 5;
  }

  update(dt) { this.t += dt; }

  get spacing() { return Math.min(84, (this.world.width - 100) / this.cols); }

  slot(col, row, out = {}) {
    const sp = this.spacing;
    const breath = 1 + 0.05 * Math.sin(this.t * 1.1);
    const swayMax = Math.min(60, Math.max(0, (this.world.width - this.cols * sp) / 2 - 20));
    const sway = Math.sin(this.t * 0.45) * swayMax;
    out.x = this.world.width / 2 + sway + (col - (this.cols - 1) / 2) * sp * breath;
    out.y = 190 + row * sp * 0.9 * breath;
    return out;
  }
}
