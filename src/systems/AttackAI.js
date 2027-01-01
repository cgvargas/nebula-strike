import { rand, pick } from '../core/Math.js';

// Decide quando e quem mergulha. Só começa quando toda a formação já entrou.
export class AttackAI {
  constructor() { this.timer = 2; }

  reset() { this.timer = 2; }

  update(dt, enemies, player, world, params, rules) {
    if (enemies.some((e) => e.isBoss)) return;
    const busy = ['formation', 'attacking', 'returning', 'capturing', 'beaming', 'escorting'];
    if (!enemies.every((e) => busy.includes(e.state))) return;
    this.timer -= dt;
    if (this.timer > 0) return;

    const attackers = enemies.filter((e) => e.state === 'attacking' || e.state === 'capturing' || e.state === 'beaming').length;
    if (attackers >= params.maxAttackers) { this.timer = 0.4; return; }
    const ready = enemies.filter((e) => e.state === 'formation');
    if (!ready.length) { this.timer = 0.5; return; }

    const attacker = pick(ready);
    const livePlayers = Array.isArray(player) ? player.filter((pl) => pl.alive) : (player ? [player] : []);
    const target = livePlayers.length ? pick(livePlayers) : (Array.isArray(player) ? player[0] : player);
    attacker.startAttack(target, world, params, rules);

    // Sempre que um Commander descer (ataque ou captura), puxa até 2 naves inferiores à frente dele.
    if (attacker.kind === 'commander' && (attacker.state === 'attacking' || attacker.state === 'capturing')) {
      const escorts = ready
        .filter((e) => e !== attacker && e.kind !== 'commander' && e.state === 'formation')
        .sort((a, b) => {
          // prioriza Interceptors e proximidade horizontal com o Commander
          const prioA = a.kind === 'interceptor' ? 0 : 180;
          const prioB = b.kind === 'interceptor' ? 0 : 180;
          return (prioA + Math.abs(a.x - attacker.x)) - (prioB + Math.abs(b.x - attacker.x));
        })
        .slice(0, 2);
      const offsets = escorts.length === 2 ? [-54, 54] : [0];
      escorts.forEach((e, i) => e.startEscort(attacker, offsets[i], 58, params));
    }

    this.timer = rand(params.interval[0], params.interval[1]);
  }
}
