import { Enemy } from './Enemy.js';
import { ShipArt } from '../render/ShipArt.js';

// Rápido e ágil. 1 HP, não atira.
export class Drone extends Enemy {
  constructor(opts) {
    super(opts);
    this.kind = 'drone'; this.hp = 1; this.radius = 20; this.attackDur = 2.5;
    this.color = '#7dff5a'; this.explosionSize = 0.8; this.shake = 0.2;
  }
  art(ctx, o) { ShipArt.drawDrone(ctx, 0, 0, o); }
}
