import Phaser from 'phaser';

// ---------------------------------------------------------------------------
// Triangle – red wedge in the centre; static until unlocked by merged droplet
// ---------------------------------------------------------------------------

export const TRIANGLE_CFG = {
  size: 38,              // radius (centre → vertex) for the polygon
  color: 0xcc3333,
  unlockedColor: 0xff5555,
  frictionAir: 0.02,
  restitution: 0.85,       // strong bounce off walls – escapes corners easily
  friction: 0.01,
  density: 0.003,
  driftStrength: 0.00006,  // random sideways drift while moving
};

export class Triangle {
  /**
   * @param {Phaser.Scene} scene
   * @param {number} x
   * @param {number} y
   */
  constructor(scene, x, y) {
    this.scene = scene;
    this.unlocked = false;
    this.spawnX = x;
    this.spawnY = y;

    // Create static triangle body (3-sided polygon, flat side at bottom)
    this.body = this._createBody(x, y, true);

    // Graphics
    this.gfx = scene.add.graphics();
    this.gfx.setDepth(5);
    this._draw();
  }

  /**
   * Create (or re-create) the Matter body.
   * @param {number} x
   * @param {number} y
   * @param {boolean} isStatic
   */
  _createBody(x, y, isStatic) {
    const opts = {
      isStatic,
      label: 'triangle',
      restitution: TRIANGLE_CFG.restitution,
      friction: TRIANGLE_CFG.friction,
      frictionAir: TRIANGLE_CFG.frictionAir,
      density: TRIANGLE_CFG.density,
    };

    // Phaser's polygon(x, y, sides, radius, options) creates an equilateral triangle
    const body = this.scene.matter.add.polygon(x, y, 3, TRIANGLE_CFG.size, opts);
    body.triangle = this; // back-ref for collision handler

    // Also tag all parts so collision detection finds us
    for (const part of body.parts) {
      part.triangle = this;
      part.label = 'triangle';
    }

    return body;
  }

  _draw() {
    const g = this.gfx;
    g.clear();

    const color = this.unlocked ? TRIANGLE_CFG.unlockedColor : TRIANGLE_CFG.color;
    const alpha = this.unlocked ? 0.95 : 0.7;

    // Draw using the actual body vertices for perfect alignment
    const verts = this.body.vertices;
    const bx = this.body.position.x;
    const by = this.body.position.y;

    g.fillStyle(color, alpha);
    g.lineStyle(2, 0xffffff, this.unlocked ? 0.5 : 0.15);

    g.beginPath();
    g.moveTo(verts[0].x - bx, verts[0].y - by);
    for (let i = 1; i < verts.length; i++) {
      g.lineTo(verts[i].x - bx, verts[i].y - by);
    }
    g.closePath();
    g.fillPath();
    g.strokePath();
  }

  /** Make the triangle movable by swapping static body for a dynamic one. */
  unlock() {
    if (this.unlocked) return;
    this.unlocked = true;

    // Remember current position
    const cx = this.body.position.x;
    const cy = this.body.position.y;

    // Remove old static body
    this.scene.matter.world.remove(this.body);

    // Create new dynamic body at the same position
    this.body = this._createBody(cx, cy, false);

    this._draw();

    // Brief flash effect
    this.scene.tweens.add({
      targets: this.gfx,
      scaleX: 1.3,
      scaleY: 1.3,
      duration: 150,
      yoyo: true,
      ease: 'Sine.easeOut',
      onComplete: () => {
        if (this.gfx) this.gfx.setScale(1);
      },
    });
  }

  /**
   * Check if the droplet hit roughly the flat (bottom) side of the triangle.
   * The flat side is the base — the droplet must approach from below the centroid.
   */
  isHitOnFlatSide(dropBody) {
    return dropBody.position.y > this.body.position.y;
  }

  /** Sync graphics to body position each frame. */
  update() {
    this.gfx.setPosition(this.body.position.x, this.body.position.y);
    this.gfx.setRotation(this.body.angle);
  }
}
