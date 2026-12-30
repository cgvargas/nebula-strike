import { Config } from './Config.js';

// Mapeia teclas/mouse para ações nomeadas (Config.controls).
export class Input {
  constructor(target = window) {
    this.down = new Set();      // entradas atualmente pressionadas
    this.pressed = new Set();   // pressionadas desde o último passo (borda de subida)
    this.autoFire = false;
    this.mouse = { x: -1, y: -1 };   // posição em pixels da janela (para botões da UI)
    this.textMode = false;      // true: digitação de nome (captura caracteres, ignora atalhos)
    this.chars = [];            // fila de caracteres digitados ('\b' = backspace)

    const press = (code) => {
      if (!this.down.has(code)) this.pressed.add(code);
      this.down.add(code);
    };
    target.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      press(e.code);
      if (this.textMode && this.chars.length < 16) {
        if (e.key.length === 1 && /[a-zA-Z0-9]/.test(e.key)) this.chars.push(e.key.toUpperCase());
        else if (e.key === 'Backspace') this.chars.push('\b');
      }
      if (['Space', 'Escape', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Backspace'].includes(e.code)) e.preventDefault();
    });
    target.addEventListener('keyup', (e) => this.down.delete(e.code));
    target.addEventListener('mousemove', (e) => { this.mouse.x = e.clientX; this.mouse.y = e.clientY; });
    target.addEventListener('mousedown', (e) => {
      this.mouse.x = e.clientX; this.mouse.y = e.clientY;
      press('Mouse' + e.button);
    });
    target.addEventListener('mouseup', (e) => this.down.delete('Mouse' + e.button));
    target.addEventListener('contextmenu', (e) => e.preventDefault());
    // Perder o foco solta tudo (evita nave "presa" andando).
    target.addEventListener('blur', () => this.down.clear());
  }

  isDown(action) { return Config.controls[action].some((c) => this.down.has(c)); }

  // Verdadeiro uma vez por pressionamento (consumido em endStep).
  wasPressed(action) { return Config.controls[action].some((c) => this.pressed.has(c)); }

  // Pressionamento de uma tecla específica (event.code), ignorando o mapeamento de ações.
  rawPressed(code) { return this.pressed.has(code); }

  // Qualquer tecla/botão pressionado neste passo (usado para pular a introdução).
  get anyPressed() { return this.pressed.size > 0; }

  consumeChars() { const c = this.chars; this.chars = []; return c; }

  // Eixo horizontal suavizável: -1, 0 ou 1.
  get axisX() { return (this.isDown('right') ? 1 : 0) - (this.isDown('left') ? 1 : 0); }

  get firing() { return this.isDown('fire') || this.autoFire; }

  // Chamado pelo Game após cada passo de simulação.
  endStep() {
    if (!this.textMode && this.wasPressed('autoFire')) this.autoFire = !this.autoFire;
    this.pressed.clear();
  }
}
