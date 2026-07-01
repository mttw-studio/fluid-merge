import Phaser from 'phaser';
import { DROPLET } from '../config.js';

// ---------------------------------------------------------------------------
// VfxSystem – particle bursts, merge blobs, breakthrough shards
// ---------------------------------------------------------------------------

export class VfxSystem {
  /** @param {Phaser.Scene} scene */
  constructor(scene) {
    this.scene = scene;
    /** @type {Array<(dt: number) => boolean>} active effect updaters (return false to remove) */
    this._effects = [];
  }

  // ---- per-frame -----------------------------------------------------------

  update() {
    this._effects = this._effects.filter((fn) => fn(0.016));
  }

  // ---- merge: two blobs pull together and pop into one --------------------

  /**
   * Animate two droplets flowing towards each other before the actual merge.
   * Returns a Promise that resolves when the visual animation is done.
   * @param {import('../entities/Droplet.js').Droplet} a
   * @param {import('../entities/Droplet.js').Droplet} b
   * @param {{ x: number, y: number }} target – merge centre
   * @param {number} duration – ms
   */
  playMergeFlow(a, b, target, duration = 280) {
    return new Promise((resolve) => {
      const startAx = a.body.position.x;
      const startAy = a.body.position.y;
      const startBx = b.body.position.x;
      const startBy = b.body.position.y;
      const startAr = a.radius;
      const startBr = b.radius;

      // Ghost graphics that slide towards each other (originals hidden)
      const ghostA = this.scene.add.graphics();
      const ghostB = this.scene.add.graphics();
      ghostA.setDepth(8);
      ghostB.setDepth(8);

      a.gfx.setVisible(false);
      b.gfx.setVisible(false);

      let elapsed = 0;

      this._effects.push((dt) => {
        elapsed += dt * 1000;
        const t = Math.min(elapsed / duration, 1);
        // Ease: smooth step
        const e = t * t * (3 - 2 * t);

        // Positions slide towards merge centre
        const ax = Phaser.Math.Linear(startAx, target.x, e);
        const ay = Phaser.Math.Linear(startAy, target.y, e);
        const bx = Phaser.Math.Linear(startBx, target.x, e);
        const by = Phaser.Math.Linear(startBy, target.y, e);

        // Radii shrink as they approach
        const ar = Phaser.Math.Linear(startAr, startAr * 0.4, e);
        const br = Phaser.Math.Linear(startBr, startBr * 0.4, e);

        // Alpha fades slightly at the end
        const alpha = 1 - e * 0.3;

        ghostA.clear();
        ghostA.fillStyle(DROPLET.glowColor, 0.12 * alpha);
        ghostA.fillCircle(ax, ay, ar + 4);
        ghostA.fillStyle(DROPLET.color, 0.8 * alpha);
        ghostA.fillCircle(ax, ay, ar);

        ghostB.clear();
        ghostB.fillStyle(DROPLET.glowColor, 0.12 * alpha);
        ghostB.fillCircle(bx, by, br + 4);
        ghostB.fillStyle(DROPLET.color, 0.8 * alpha);
        ghostB.fillCircle(bx, by, br);

        if (t >= 1) {
          ghostA.destroy();
          ghostB.destroy();
          resolve();
          return false; // remove from effects
        }
        return true;
      });
    });
  }

  // ---- merge pop: particle burst at merge point ---------------------------

  /**
   * Spawn tiny droplet particles flying outward from a merge.
   * @param {number} x
   * @param {number} y
   * @param {number} radius – merged droplet radius (scales particle count)
   */
  playMergeParticles(x, y, radius) {
    const count = 6 + Math.floor(radius * 0.4);

    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const speed = 40 + Math.random() * 60;
      const size = 1.5 + Math.random() * 2.5;
      const lifetime = 300 + Math.random() * 250;

      const px = x;
      const py = y;
      const vx = Math.cos(angle) * speed;
      const vy = Math.sin(angle) * speed;

      const gfx = this.scene.add.graphics();
      gfx.setDepth(9);
      let elapsed = 0;

      this._effects.push((dt) => {
        elapsed += dt * 1000;
        const t = elapsed / lifetime;
        if (t >= 1) {
          gfx.destroy();
          return false;
        }

        const alpha = 1 - t;
        const curX = px + vx * t;
        const curY = py + vy * t;
        const curSize = size * (1 - t * 0.5);

        gfx.clear();
        gfx.fillStyle(DROPLET.glowColor, alpha * 0.6);
        gfx.fillCircle(curX, curY, curSize + 1);
        gfx.fillStyle(0xffffff, alpha * 0.4);
        gfx.fillCircle(curX, curY, curSize * 0.6);

        return true;
      });
    }
  }

  // ---- breakthrough: frame shatters into shards ---------------------------

  /**
   * Explode the weak-spot zone into shards + shockwave.
   * @param {{ x: number, y: number, w: number, h: number, side: string }} ws
   */
  playBreakthrough(ws) {
    // --- shockwave ring ---
    const ring = this.scene.add.graphics();
    ring.setDepth(25);
    let ringElapsed = 0;
    const ringDuration = 500;

    this._effects.push((dt) => {
      ringElapsed += dt * 1000;
      const t = ringElapsed / ringDuration;
      if (t >= 1) {
        ring.destroy();
        return false;
      }

      const r = 20 + t * 120;
      const alpha = (1 - t) * 0.6;
      const lineW = (1 - t) * 4 + 1;

      ring.clear();
      ring.lineStyle(lineW, 0xffffff, alpha);
      ring.strokeCircle(ws.x, ws.y, r);

      return true;
    });

    // --- flying shards ---
    const shardCount = 8 + Math.floor(Math.random() * 5);
    for (let i = 0; i < shardCount; i++) {
      this._spawnShard(ws);
    }

    // --- bright flash ---
    const flash = this.scene.add.graphics();
    flash.setDepth(24);
    flash.fillStyle(0xffffff, 0.9);
    flash.fillCircle(ws.x, ws.y, 30);
    let flashElapsed = 0;

    this._effects.push((dt) => {
      flashElapsed += dt * 1000;
      const t = flashElapsed / 350;
      if (t >= 1) {
        flash.destroy();
        return false;
      }
      flash.clear();
      flash.fillStyle(0xffffff, 0.9 * (1 - t));
      flash.fillCircle(ws.x, ws.y, 30 + t * 20);
      return true;
    });

    // --- sparks ---
    for (let i = 0; i < 12; i++) {
      this._spawnSpark(ws.x, ws.y);
    }
  }

  _spawnShard(ws) {
    // Determine outward direction based on wall side
    let baseAngle;
    switch (ws.side) {
      case 'top':    baseAngle = Math.PI / 2; break;   // fly downward
      case 'bottom': baseAngle = -Math.PI / 2; break;  // fly upward
      case 'left':   baseAngle = 0; break;              // fly right
      case 'right':  baseAngle = Math.PI; break;        // fly left
    }

    const angle = baseAngle + (Math.random() - 0.5) * 1.2;
    const speed = 80 + Math.random() * 120;
    const rotSpeed = (Math.random() - 0.5) * 8;
    const w = 4 + Math.random() * 10;
    const h = 3 + Math.random() * 6;
    const lifetime = 500 + Math.random() * 400;

    const startX = ws.x + (Math.random() - 0.5) * ws.w;
    const startY = ws.y + (Math.random() - 0.5) * ws.h;

    const gfx = this.scene.add.graphics();
    gfx.setDepth(22);
    let elapsed = 0;
    let rot = Math.random() * Math.PI;

    this._effects.push((dt) => {
      elapsed += dt * 1000;
      const t = elapsed / lifetime;
      if (t >= 1) {
        gfx.destroy();
        return false;
      }

      const alpha = 1 - t * t; // ease out
      const x = startX + Math.cos(angle) * speed * t;
      const y = startY + Math.sin(angle) * speed * t + 40 * t * t; // slight gravity
      rot += rotSpeed * dt;

      gfx.clear();
      gfx.save();
      gfx.setPosition(x, y);
      gfx.setRotation(rot);

      // Shard: a small rectangle with frame colour
      gfx.fillStyle(0x556677, alpha);
      gfx.fillRect(-w / 2, -h / 2, w, h);
      // Bright edge
      gfx.fillStyle(0xaaccdd, alpha * 0.5);
      gfx.fillRect(-w / 2, -h / 2, w, 1.5);

      return true;
    });
  }

  _spawnSpark(cx, cy) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 60 + Math.random() * 100;
    const lifetime = 200 + Math.random() * 200;
    const size = 1 + Math.random() * 1.5;

    const gfx = this.scene.add.graphics();
    gfx.setDepth(26);
    let elapsed = 0;

    this._effects.push((dt) => {
      elapsed += dt * 1000;
      const t = elapsed / lifetime;
      if (t >= 1) {
        gfx.destroy();
        return false;
      }

      const x = cx + Math.cos(angle) * speed * t;
      const y = cy + Math.sin(angle) * speed * t;
      const alpha = (1 - t);

      gfx.clear();
      gfx.fillStyle(0xffffff, alpha);
      gfx.fillCircle(x, y, size * (1 - t * 0.5));
      gfx.fillStyle(0xaaddff, alpha * 0.5);
      gfx.fillCircle(x, y, size * 1.5 * (1 - t * 0.5));

      return true;
    });
  }
}
