import { Config } from './Config.js';
import { Events } from './Events.js';

// Núcleo: loop de passo fixo + gerenciador de cenas.
// Uma cena implementa: enter(game, data), exit(), update(dt), render(ctx, alpha).
// Cenas futuras (menu, jogo, game over, pause) só precisam ser registradas.
export class Game {
  constructor({ renderer, input }) {
    this.renderer = renderer;
    this.input = input;
    this.events = new Events();
    this.scenes = new Map();
    this.scene = null;
    this.acc = 0;
    this.last = 0;
    this.running = false;
    this.fps = 0;
    this._fpsAcc = 0; this._fpsFrames = 0;
    this._frame = this._frame.bind(this);
  }

  register(name, scene) { this.scenes.set(name, scene); return this; }

  change(name, data) {
    this.scene?.exit?.();
    this.scene = this.scenes.get(name);
    if (!this.scene) throw new Error(`Cena desconhecida: ${name}`);
    this.scene.enter?.(this, data);
  }

  start(first) {
    this.change(first);
    this.running = true;
    this.last = performance.now();
    requestAnimationFrame(this._frame);
  }

  _frame(now) {
    if (!this.running) return;
    let frame = (now - this.last) / 1000;
    this.last = now;
    frame = Math.min(frame, Config.loop.maxFrame);

    // FPS (média a cada 0.5 s)
    this._fpsAcc += frame; this._fpsFrames++;
    if (this._fpsAcc >= 0.5) {
      this.fps = Math.round(this._fpsFrames / this._fpsAcc);
      this._fpsAcc = 0; this._fpsFrames = 0;
    }

    const step = Config.loop.step;
    this.acc += frame;
    while (this.acc >= step) {
      this.pads?.poll();
      this.scene.update(step);
      this.input.endStep();
      this.acc -= step;
    }

    // alpha permite interpolar o desenho entre dois estados da simulação.
    this.scene.render(this.renderer.ctx, this.acc / step);
    requestAnimationFrame(this._frame);
  }
}
