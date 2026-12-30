import { Config } from '../core/Config.js';
import { clamp } from '../core/Math.js';

// Cuida do canvas: preenche a janela, DPR, câmera (shake) e bloom pós-processado.
// Mundo: altura fixa (Config.world.height); largura = altura * proporção da janela.
export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.bloomCanvas = document.createElement('canvas');
    this.bctx = this.bloomCanvas.getContext('2d', { alpha: false });
    this.width = 900;
    this.height = Config.world.height;
    this.scale = 1;
    this.shake = { x: 0, y: 0 };
    this.trauma = 0;
    this._shakeT = 0;
    this.onResize = null;
    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth, h = window.innerHeight;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    const k = Config.fx.bloomScale;
    this.bloomCanvas.width = Math.ceil(this.canvas.width / k);
    this.bloomCanvas.height = Math.ceil(this.canvas.height / k);

    const aspect = clamp(w / h, Config.world.minAspect, Config.world.maxAspect);
    this.height = Config.world.height;
    this.width = Math.round(this.height * aspect);
    this.scale = this.canvas.height / this.height;
    this.onResize?.(this.width, this.height);
  }

  // Converte pixels da janela (mouse) para coordenadas do mundo lógico.
  toWorld(cx, cy) {
    const k = this.canvas.width / window.innerWidth;
    return { x: cx * k / this.scale, y: cy * k / this.scale };
  }

  // --- Screen shake: trauma (0..1) decai; deslocamento ~ trauma² (sutil e proporcional) ---
  addShake(amount) { this.trauma = Math.min(1, this.trauma + amount); }

  updateShake(dt) {
    this._shakeT += dt;
    this.trauma = Math.max(0, this.trauma - dt * 1.8);
    const s = this.trauma * this.trauma * Config.fx.shakeMax, t = this._shakeT;
    this.shake.x = s * (Math.sin(t * 47) + 0.5 * Math.sin(t * 83 + 1)) / 1.5;
    this.shake.y = s * (Math.sin(t * 53 + 2) + 0.5 * Math.sin(t * 91)) / 1.5;
  }

  begin() {
    const { ctx } = this;
    ctx.setTransform(this.scale, 0, 0, this.scale, this.shake.x * this.scale, this.shake.y * this.scale);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  clear(color = '#02030a') {
    const { ctx } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    this.begin();
  }

  // Bloom: reduz o frame, desfoca/realça os brilhos e soma de volta (aditivo).
  // Chame depois de desenhar o mundo e antes da HUD.
  bloom(strength = Config.fx.bloomStrength) {
    if (!Config.fx.bloom) return;
    const { ctx, bctx, bloomCanvas: b, canvas: c } = this;
    bctx.setTransform(1, 0, 0, 1, 0, 0);
    bctx.filter = 'blur(2px) brightness(1.1) contrast(1.4)'; // ignorado se não suportado
    bctx.drawImage(c, 0, 0, b.width, b.height);
    bctx.filter = 'none';
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = strength;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(b, 0, 0, c.width, c.height);
    this.begin();
  }
}
