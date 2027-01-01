import { Settings } from './Settings.js';

// Adaptador unificado de entrada por jogador.
// device: 'kb' (Teclado + Mouse), 'pad0' (Controle 1 Xbox) ou 'pad1' (Controle 2 Xbox).
export const DEVICE_LABELS = {
  kb: 'TECLADO + MOUSE',
  pad0: 'CONTROLE 1 (XBOX)',
  pad1: 'CONTROLE 2 (XBOX)',
};

export const DEVICE_SHORT = {
  kb: 'KB+M',
  pad0: 'CTRL 1',
  pad1: 'CTRL 2',
};

export class PlayerInput {
  constructor(input, pads, device = 'kb') {
    this.input = input;
    this.pads = pads;
    this.device = device;
    this.autoFire = !!Settings.get('autoFire');
  }

  get padIdx() {
    if (this.device === 'pad0') return 0;
    if (this.device === 'pad1') return 1;
    return -1;
  }

  get axisX() {
    const pi = this.padIdx;
    if (pi >= 0) return this.pads?.getState(pi).axisX || 0;
    return this.input.axisX;
  }

  get firing() {
    const pi = this.padIdx;
    const raw = pi >= 0 ? !!this.pads?.getState(pi).fire : this.input.isDown('fire');
    return raw || this.autoFire;
  }

  get holdingLaser() {
    const pi = this.padIdx;
    if (pi >= 0) return !!this.pads?.getState(pi).laser;
    return this.input.isDown('laser');
  }

  // Deve ser chamado uma vez por passo de simulação.
  pollActions() {
    const pi = this.padIdx;
    if (pi >= 0) {
      if (this.pads?.wasPressed(pi, 'autoFire')) this.autoFire = !this.autoFire;
      return {
        missile: !!this.pads?.wasPressed(pi, 'missile'),
        bomb: !!this.pads?.wasPressed(pi, 'bomb'),
      };
    }
    if (this.input.wasPressed('autoFire')) this.autoFire = !this.autoFire;
    return {
      missile: this.input.wasPressed('missile'),
      bomb: this.input.wasPressed('bomb'),
    };
  }

  rumble(weak, strong, duration) {
    const pi = this.padIdx;
    if (pi >= 0) this.pads?.rumble(pi, weak, strong, duration);
  }
}
