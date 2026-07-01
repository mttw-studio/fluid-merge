import Phaser from 'phaser';
import { NUDGE } from '../config.js';

// ---------------------------------------------------------------------------
// NudgeSystem – translates pointer events into physics impulses
// ---------------------------------------------------------------------------
export class NudgeSystem {
  /**
   * @param {Phaser.Scene} scene
   * @param {() => import('../entities/Droplet.js').Droplet[]} getDroplets
   */
  constructor(scene, getDroplets) {
    this.scene = scene;
    this.getDroplets = getDroplets;

    // Use Phaser's pointer events (wraps Pointer Events API internally)
    scene.input.on('pointerdown', (pointer) => this._onPointer(pointer));
  }

  _onPointer(pointer) {
    const px = pointer.x;
    const py = pointer.y;

    for (const drop of this.getDroplets()) {
      if (!drop.alive) continue;

      const bx = drop.body.position.x;
      const by = drop.body.position.y;
      const dx = bx - px;
      const dy = by - py;
      const dist = Math.sqrt(dx * dx + dy * dy);

      // Ignore clicks directly on the droplet or too far away
      if (dist < NUDGE.innerRadius || dist > NUDGE.outerRadius) continue;

      // Linear interpolation: close → strong, far → weak
      const t = (dist - NUDGE.innerRadius) / (NUDGE.outerRadius - NUDGE.innerRadius);
      const force = Phaser.Math.Linear(NUDGE.maxForce, NUDGE.minForce, t);

      // Direction: from click point towards droplet centre (push away)
      // Add random wobble so trajectory isn't perfectly straight
      const baseAngle = Math.atan2(dy, dx);
      const wobble = (Math.random() - 0.5) * 2 * NUDGE.wobbleAngle;
      const angle = baseAngle + wobble;

      drop.nudgedAt = this.scene.time.now;

      this.scene.matter.applyForce(drop.body, {
        x: Math.cos(angle) * force,
        y: Math.sin(angle) * force,
      });
    }
  }
}
