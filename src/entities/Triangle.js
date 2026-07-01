import Phaser from 'phaser';
import { generateGrainyTexture } from '../utils/GrainyGradient.js';

// ---------------------------------------------------------------------------
// Triangle – red/orange wedge in the centre; static until unlocked
// ---------------------------------------------------------------------------

export const TRIANGLE_CFG = {
  size: 50,
  frictionAir: 0.02,
  restitution: 0.85,
  friction: 0.01,
  density: 0.003,
  driftStrength: 0.00006,
};

const RED_PALETTE = [
  { r: 220, g: 40, b: 20 },
  { r: 255, g: 140, b: 40 },
  { r: 255, g: 210, b: 100 },
  { r: 180, g: 25, b: 15 },
];

const TEX_SIZE = 128;

export class Triangle {
  constructor(scene, x, y) {
    this.scene = scene;
    this.unlocked = false;
    this.spawnX = x;
    this.spawnY = y;

    // Velocity tracking for deformation
    this._prevVx = 0;
    this._prevVy = 0;
    this._squash = 0;   // current squash amount (smoothed)
    this._moveAngle = 0;

    this.body = this._createBody(x, y, true);
    this._calcTexOffset();

    // -- grainy gradient sprite (triangle-shaped texture, point-up) --
    this._textureKey = generateGrainyTexture(scene, 0, {
      palette: RED_PALETTE,
      baseColor: 'rgba(36, 8, 4, 1)',
      shape: 'triangle',
    });
    this._baseScale = (TRIANGLE_CFG.size * 2.2) / TEX_SIZE;

    this.sprite = scene.add.image(x, y, this._textureKey);
    this.sprite.setScale(this._baseScale);
    this.sprite.setDepth(6);

    // gfx alias for GameScene tweens
    this.gfx = this.sprite;
  }

  /** Compute rotation offset between texture (vertex 0 at -PI/2) and body. */
  _calcTexOffset() {
    const v0 = this.body.vertices[0];
    const a0 = Math.atan2(
      v0.y - this.body.position.y,
      v0.x - this.body.position.x,
    );
    this._texAngleOffset = a0 - (-Math.PI / 2);
  }

  _createBody(x, y, isStatic) {
    const opts = {
      isStatic,
      label: 'triangle',
      restitution: TRIANGLE_CFG.restitution,
      friction: TRIANGLE_CFG.friction,
      frictionAir: TRIANGLE_CFG.frictionAir,
      density: TRIANGLE_CFG.density,
    };

    const body = this.scene.matter.add.polygon(x, y, 3, TRIANGLE_CFG.size, opts);
    body.triangle = this;
    for (const part of body.parts) {
      part.triangle = this;
      part.label = 'triangle';
    }
    return body;
  }

  unlock() {
    if (this.unlocked) return;
    this.unlocked = true;

    const cx = this.body.position.x;
    const cy = this.body.position.y;
    this.scene.matter.world.remove(this.body);
    this.body = this._createBody(cx, cy, false);
    this._calcTexOffset();

    const base = this._baseScale;
    this.scene.tweens.add({
      targets: this.sprite,
      scaleX: base * 1.3,
      scaleY: base * 1.3,
      duration: 150,
      yoyo: true,
      ease: 'Sine.easeOut',
      onComplete: () => { if (this.sprite) this.sprite.setScale(base); },
    });
  }

  isHitOnFlatSide(dropBody) {
    return dropBody.position.y > this.body.position.y;
  }

  update() {
    const bx = this.body.position.x;
    const by = this.body.position.y;

    this.sprite.setPosition(bx, by);
    this.sprite.setRotation(this.body.angle + this._texAngleOffset);

    if (!this.unlocked) return;

    const vx = this.body.velocity.x;
    const vy = this.body.velocity.y;
    const speed = Math.sqrt(vx * vx + vy * vy);

    // Impact detection → squash excitation (low threshold for slow pushes)
    const dvx = vx - this._prevVx;
    const dvy = vy - this._prevVy;
    const impulse = Math.sqrt(dvx * dvx + dvy * dvy);
    if (impulse > 0.08) {
      this._squash = Math.min(impulse * 0.12, 0.18);
    }
    this._prevVx = vx;
    this._prevVy = vy;

    // Smooth squash decay
    this._squash *= 0.94;

    // Stretch along movement direction (strong response to low speeds)
    const stretch = Math.min(speed * 0.06, 0.15);

    // Direction tracking (sluggish)
    if (speed > 0.2) {
      const target = Math.atan2(vy, vx);
      let diff = target - this._moveAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this._moveAngle += diff * 0.06;
    }

    // Apply deformation as scale (stretch along movement + squash on impact)
    const sx = this._baseScale * (1 + stretch + this._squash);
    const sy = this._baseScale * (1 - stretch * 0.5 - this._squash * 0.6);
    this.sprite.setScale(sx, sy);
  }
}
