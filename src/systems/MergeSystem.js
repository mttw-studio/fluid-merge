import { DROPLET } from '../config.js';
import { Droplet } from '../entities/Droplet.js';

// ---------------------------------------------------------------------------
// MergeSystem – detects droplet-droplet collisions and fuses them
// ---------------------------------------------------------------------------
export class MergeSystem {
  /**
   * @param {Phaser.Scene} scene
   * @param {() => Droplet[]} getDroplets
   * @param {(merged: Droplet, consumed: [Droplet, Droplet]) => void} onMerge
   */
  constructor(scene, getDroplets, onMerge) {
    this.scene = scene;
    this.getDroplets = getDroplets;
    this.onMerge = onMerge;

    // Set to avoid processing the same pair twice in one frame
    this._pending = new Set();

    scene.matter.world.on('collisionstart', (event) => {
      for (const pair of event.pairs) {
        this._handlePair(pair.bodyA, pair.bodyB);
      }
    });
  }

  _handlePair(bodyA, bodyB) {
    const a = bodyA.droplet;
    const b = bodyB.droplet;

    // Both must be living droplets
    if (!(a instanceof Droplet) || !(b instanceof Droplet)) return;
    if (!a.alive || !b.alive) return;

    // Deduplicate within the same frame
    const key = Math.min(bodyA.id, bodyB.id) + ':' + Math.max(bodyA.id, bodyB.id);
    if (this._pending.has(key)) return;
    this._pending.add(key);

    // Schedule merge for after physics step (avoid mutating world mid-step)
    this.scene.time.delayedCall(0, () => {
      this._pending.delete(key);
      if (!a.alive || !b.alive) return;
      this._merge(a, b);
    });
  }

  _merge(a, b) {
    // New radius: area-additive  (A_new = A_a + A_b)
    const newRadius = Math.sqrt(a.radius * a.radius + b.radius * b.radius);

    // Weighted centre position
    const wa = a.radius * a.radius; // weight by area
    const wb = b.radius * b.radius;
    const total = wa + wb;
    const cx = (a.body.position.x * wa + b.body.position.x * wb) / total;
    const cy = (a.body.position.y * wa + b.body.position.y * wb) / total;

    // Combined momentum (velocity × mass proxy)
    const vx = (a.body.velocity.x * wa + b.body.velocity.x * wb) / total;
    const vy = (a.body.velocity.y * wa + b.body.velocity.y * wb) / total;

    // Destroy originals
    a.destroy();
    b.destroy();

    // Spawn merged droplet
    const merged = new Droplet(this.scene, cx, cy, newRadius);

    // Apply inherited momentum
    this.scene.matter.setVelocity(
      merged.body,
      vx * DROPLET.mergeImpulseFactor,
      vy * DROPLET.mergeImpulseFactor,
    );

    merged.playMergePulse();
    this.onMerge(merged, [a, b]);
  }
}
