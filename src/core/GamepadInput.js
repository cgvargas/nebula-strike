import { Settings } from './Settings.js';

// Leitura nativa da Gamepad API (controles Xbox 360 / One / Series e licenciados XInput).
// Layout 'standard':
//   axes[0] = analógico esq. X  |  axes[1] = analógico esq. Y
//   buttons: 0=A, 1=B, 2=X, 3=Y, 4=LB, 5=RB, 6=LT, 7=RT, 8=View, 9=Start,
//            12=D-Pad Up, 13=D-Pad Down, 14=D-Pad Left, 15=D-Pad Right
const DEADZONE = 0.22;
const NAV_DZ = 0.55;

const emptyState = () => ({
  axisX: 0,
  fire: false,
  missile: false,
  bomb: false,
  laser: false,
  autoFire: false,
  pause: false,
  mute: false,
  up: false,
  down: false,
  left: false,
  right: false,
  confirm: false,
  back: false,
});

export class GamepadInput {
  constructor() {
    this.states = [emptyState(), emptyState()];
    this.prev = [emptyState(), emptyState()];
    this.connected = [false, false];
    this.names = ['', ''];
    window.addEventListener('gamepadconnected', () => this.poll());
    window.addEventListener('gamepaddisconnected', () => this.poll());
  }

  _rawPads() {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return [];
    try {
      const list = navigator.getGamepads();
      return list ? Array.from(list).filter(Boolean) : [];
    } catch {
      return [];
    }
  }

  // Deve ser chamado uma vez por frame/passo fixo antes de ler ações.
  poll() {
    const pads = this._rawPads();
    for (let i = 0; i < 2; i++) {
      this.prev[i] = this.states[i];
      const pad = pads[i];
      if (!pad) {
        this.connected[i] = false;
        this.names[i] = '';
        this.states[i] = emptyState();
        continue;
      }
      this.connected[i] = true;
      this.names[i] = pad.id || `Controle ${i + 1}`;
      const btn = (idx) => !!pad.buttons?.[idx]?.pressed;
      const val = (idx) => pad.buttons?.[idx]?.value || 0;
      const ax0 = pad.axes?.[0] || 0;
      const ax1 = pad.axes?.[1] || 0;
      let axisX = Math.abs(ax0) > DEADZONE ? Math.max(-1, Math.min(1, (ax0 - Math.sign(ax0) * DEADZONE) / (1 - DEADZONE))) : 0;
      if (btn(14)) axisX = -1;
      if (btn(15)) axisX = 1;

      this.states[i] = {
        axisX,
        fire: btn(0) || val(7) > 0.3,          // A ou RT
        missile: btn(1) || btn(5),             // B ou RB
        bomb: btn(4),                          // LB: explosivo de fogos
        laser: btn(2) || val(6) > 0.3,         // X ou LT
        autoFire: btn(3),                      // Y
        pause: btn(9),                         // Start / Menu
        mute: btn(8),                          // View / Back
        up: btn(12) || ax1 < -NAV_DZ,
        down: btn(13) || ax1 > NAV_DZ,
        left: btn(14) || ax0 < -NAV_DZ,
        right: btn(15) || ax0 > NAV_DZ,
        confirm: btn(0) || btn(9),             // A ou Start
        back: btn(1),                          // B
      };
    }
  }

  getState(padIdx) { return this.states[padIdx] || emptyState(); }

  wasPressed(padIdx, action) {
    const s = this.states[padIdx], p = this.prev[padIdx];
    return !!(s && s[action] && !(p && p[action]));
  }

  // Qualquer controle conectado pressionou uma ação (útil nos menus/pause/intro).
  anyPressed(action) {
    return this.wasPressed(0, action) || this.wasPressed(1, action);
  }

  get anyConnected() { return this.connected[0] || this.connected[1]; }

  // Vibração opcional (rumble) compatível com controles Xbox One / Series e licenciados.
  rumble(padIdx, weak = 0.4, strong = 0.6, duration = 180) {
    if (!Settings.get('rumble')) return;
    const pad = this._rawPads()[padIdx];
    const act = pad?.vibrationActuator;
    if (!act || typeof act.playEffect !== 'function') return;
    try {
      act.playEffect('dual-rumble', {
        startDelay: 0,
        duration,
        weakMagnitude: Math.max(0, Math.min(1, weak)),
        strongMagnitude: Math.max(0, Math.min(1, strong)),
      }).catch?.(() => {});
    } catch { /* ignora se o navegador não suportar */ }
  }

  rumbleAll(weak = 0.4, strong = 0.6, duration = 180) {
    for (let i = 0; i < 2; i++) if (this.connected[i]) this.rumble(i, weak, strong, duration);
  }
}
