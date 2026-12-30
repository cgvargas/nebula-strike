import { Config } from '../core/Config.js';
import { Storage } from '../core/Storage.js';

// Contexto Web Audio + volume master + mudo (persistido).
// O navegador só libera áudio após um gesto do usuário: inicializamos no 1º clique/tecla.
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noise = null;
    this.muted = Storage.get('muted', false);
    const unlock = () => this._init();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
  }

  _init() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : Config.audio.master;
      const comp = this.ctx.createDynamicsCompressor(); // evita estouro quando há muitas explosões
      this.master.connect(comp); comp.connect(this.ctx.destination);
      const len = this.ctx.sampleRate * 2;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  get ready() { return !!this.ctx && this.ctx.state === 'running'; }

  // Reaplica o volume (ao mudar nas configurações).
  refresh() {
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : Config.audio.master, this.ctx.currentTime, 0.02);
  }

  toggleMute() {
    this.muted = !this.muted;
    Storage.set('muted', this.muted);
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : Config.audio.master, this.ctx.currentTime, 0.02);
    return this.muted;
  }
}
