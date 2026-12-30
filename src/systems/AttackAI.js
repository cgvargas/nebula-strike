import { rand, pick } from '../core/Math.js';

// Decide quando e quem mergulha. Só começa quando toda a formação já entrou.
export class AttackAI {
  constructor() { this.timer = 2; }

  reset() { this.timer = 2; }

  update(dt, enemies, player, world, params, rules) {
    if (enemies.some((e) => e.isBoss)) return;
    const busy = ['formation', 'attacking', 'returning', 'capturing', 'beaming'];
    if (!enemies.every((e) => busy.includes(e.state))) return;
    this.timer -= dt;
    if (this.timer > 0) return;

    const attackers = enemies.filter((e) => e.state === 'attacking' || e.state === 'capturing' || e.state === 'beaming').length;
    if (attackers >= params.maxAttackers) { this.timer = 0.4; return; }
    const ready = enemies.filter((e) => e.state === 'formation');
    if (!ready.length) { this.timer = 0.5; return; }

    pick(ready).startAttack(player, world, params, rules);
    this.timer = rand(params.interval[0], params.interval[1]);
  }
}
