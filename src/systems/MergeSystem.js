import { DROPLET } from '../config.js';
import { Droplet } from '../entities/Droplet.js';

// ---------------------------------------------------------------------------
// MergeSystem – detects droplet-droplet collisions and fuses them
//
// Real fluid merge: contact → membrane dissolves → instant connection →
// combined shape wobbles as it relaxes into a sphere. No particles, no flash.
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

    if (!(a instanceof Droplet) || !(b instanceof Droplet)) return;
    if (!a.alive || !b.alive) return;

    // Only merge if at least one droplet was recently nudged by the player
    const now = this.scene.time.now;
    const nudgeWindow = 3000; // ms — how long a nudge "counts"
    const aNudged = (now - a.nudgedAt) < nudgeWindow;
    const bNudged = (now - b.nudgedAt) < nudgeWindow;
    if (!aNudged && !bNudged) return;

    const key = Math.min(bodyA.id, bodyB.id) + ':' + Math.max(bodyA.id, bodyB.id);
    if (this._pending.has(key)) return;
    this._pending.add(key);

    this.scene.time.delayedCall(0, () => {
      this._pending.delete(key);
      if (!a.alive || !b.alive) return;
      this._merge(a, b);
    });
  }

  _merge(a, b) {
    const wa = a.radius * a.radius;
    const wb = b.radius * b.radius;
    const total = wa + wb;
    const newRadius = Math.sqrt(wa + wb);

    // Merge point: at the contact between the two, biased towards the larger one
    const cx = (a.body.position.x * wa + b.body.position.x * wb) / total;
    const cy = (a.body.position.y * wa + b.body.position.y * wb) / total;

    // Combined momentum
    const vx = (a.body.velocity.x * wa + b.body.velocity.x * wb) / total;
    const vy = (a.body.velocity.y * wa + b.body.velocity.y * wb) / total;

    // The direction along which the two droplets met — this excites the wobble
    const contactAngle = Math.atan2(
      b.body.position.y - a.body.position.y,
      b.body.position.x - a.body.position.x,
    );

    // Destroy originals
    a.destroy();
    b.destroy();

    // Spawn merged droplet instantly at contact point
    const merged = new Droplet(this.scene, cx, cy, newRadius);

    this.scene.matter.setVelocity(
      merged.body,
      vx * DROPLET.mergeImpulseFactor,
      vy * DROPLET.mergeImpulseFactor,
    );

    // Excite the wobble modes along the contact axis —
    // the merged blob is elongated along the merge direction and relaxes into a sphere
    merged.exciteMerge(contactAngle);

    this.onMerge(merged, [a, b]);
  }
}
