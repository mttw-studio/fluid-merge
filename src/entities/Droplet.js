import { DROPLET, FX } from '../config.js';
import { generateGrainyTexture, PALETTES } from '../utils/GrainyGradient.js';

// ---------------------------------------------------------------------------
// Droplet – viscous fluid blob with gentle, slow surface deformation
//
// Only 2 low-order modes (ellipse + slight triangle) with heavy damping.
// The shape stays mostly round and deforms subtly on impact, then slowly
// relaxes back — like a thick gel or cosmetic bubble in macro footage.
// ---------------------------------------------------------------------------

const SEGMENTS = 36;
const TEX_SIZE = 128;

function createModes() {
  return [
    { // mode 2: elliptical squeeze — the dominant visible deformation
      n: 2,
      amp: 0,
      vel: 0,
      phase: Math.random() * Math.PI * 2,
      stiffness: 0.8,
      damping: 0.965,
    },
    { // mode 3: subtle asymmetry
      n: 3,
      amp: 0,
      vel: 0,
      phase: Math.random() * Math.PI * 2,
      stiffness: 1.4,
      damping: 0.945,
    },
  ];
}

export class Droplet {
  static _nextPalette = 0;

  constructor(scene, x, y, radius = DROPLET.baseRadius) {
    this.scene = scene;
    this.radius = radius;
    this.alive = true;

    this._modes = createModes();
    this._stretch = 0;
    this._moveAngle = 0;
    this._prevVx = 0;
    this._prevVy = 0;
    this.nudgedAt = 0; // timestamp of last player nudge

    this.body = scene.matter.add.circle(x, y, radius, {
      frictionAir: DROPLET.frictionAir,
      restitution: DROPLET.restitution,
      friction: DROPLET.friction,
      density: DROPLET.density,
      label: 'droplet',
    });
    this.body.droplet = this;

    // -- grainy gradient sprite --
    this._paletteIdx = Droplet._nextPalette++ % PALETTES.length;
    this._textureKey = generateGrainyTexture(scene, this._paletteIdx);
    this._baseScale = (radius * 2.6) / TEX_SIZE;

    this.sprite = scene.add.image(x, y, this._textureKey);
    this.sprite.setScale(this._baseScale);
    this.sprite.setDepth(6);

    // -- glow layer (wobbly outline drawn behind the gradient) --
    this.gfx = scene.add.graphics();
    this.gfx.setDepth(5);
  }

  // ---- oscillation ---------------------------------------------------------

  _excite(impactAngle, strength) {
    for (const m of this._modes) {
      const coupling = Math.cos(m.n * impactAngle + m.phase);
      m.vel += coupling * strength * 0.04;
    }
  }

  _stepModes(dt) {
    for (const m of this._modes) {
      const accel = -m.stiffness * m.amp;
      m.vel += accel * dt;
      m.vel *= m.damping;
      m.amp += m.vel * dt;
      m.amp = Math.max(-0.10, Math.min(0.10, m.amp));
    }
  }

  // ---- shape ---------------------------------------------------------------

  _shapeRadius(localAngle) {
    const r = this.radius;
    const s = this._stretch;

    const cosA = Math.cos(localAngle);
    const sinA = Math.sin(localAngle);
    const elongation = 1 + s * 0.3 * cosA;
    const pinch = cosA < 0
      ? 1 - s * 0.2 * (1 - Math.abs(sinA)) * (-cosA)
      : 1;

    let fr = r * elongation * pinch;

    for (const m of this._modes) {
      fr += r * m.amp * Math.cos(m.n * localAngle + m.phase);
    }

    return Math.max(fr, r * 0.5);
  }

  // ---- drawing -------------------------------------------------------------

  _drawGlowBlob(g, rOffset, color, alpha) {
    g.fillStyle(color, alpha);
    g.beginPath();
    for (let i = 0; i <= SEGMENTS; i++) {
      const a = (i / SEGMENTS) * Math.PI * 2;
      const r = this._shapeRadius(a) + rOffset;
      if (i === 0) g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.closePath();
    g.fillPath();
  }

  _drawDroplet() {
    const bx = this.body.position.x;
    const by = this.body.position.y;
    const s = this._stretch;

    // Approximate the dominant wobble mode (n=2 ellipse) as scale
    const mode2 = this._modes[0];
    const wobbleX = 1 + mode2.amp * 0.8;
    const wobbleY = 1 - mode2.amp * 0.8;

    // -- gradient sprite: position, rotate, stretch + wobble --
    this.sprite.setPosition(bx, by);
    this.sprite.setRotation(this._moveAngle);
    this.sprite.setScale(
      this._baseScale * (1 + s * 0.3) * wobbleX,
      this._baseScale * (1 - s * 0.12) * wobbleY,
    );

    // -- wobbly glow behind the sprite (uses full _shapeRadius for detail) --
    const g = this.gfx;
    g.clear();
    g.setPosition(bx, by);
    g.setRotation(this._moveAngle);

    this._drawGlowBlob(g, 6, DROPLET.glowColor, 0.15);
    this._drawGlowBlob(g, 2, DROPLET.glowColor, 0.08);
  }

  // ---- update --------------------------------------------------------------

  update() {
    if (!this.alive) return;

    const vx = this.body.velocity.x;
    const vy = this.body.velocity.y;
    const speed = Math.sqrt(vx * vx + vy * vy);

    // Impulse detection → gentle mode excitation
    const dvx = vx - this._prevVx;
    const dvy = vy - this._prevVy;
    const impulse = Math.sqrt(dvx * dvx + dvy * dvy);
    if (impulse > 0.2) {
      const impactAngle = Math.atan2(dvy, dvx) - this._moveAngle;
      this._excite(impactAngle, Math.min(impulse, 4));
    }
    this._prevVx = vx;
    this._prevVy = vy;

    this._stepModes(0.1);

    const stretchTarget = Math.min(speed * 0.05, 0.5);
    this._stretch += (stretchTarget - this._stretch) * 0.05;

    if (speed > 0.5) {
      const targetAngle = Math.atan2(vy, vx);
      let diff = targetAngle - this._moveAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this._moveAngle += diff * 0.04;
    }

    this._drawDroplet();
  }

  /**
   * Excite oscillation modes along the merge contact axis.
   */
  exciteMerge(contactAngle) {
    const localAngle = contactAngle - this._moveAngle;
    for (const m of this._modes) {
      const coupling = Math.cos(m.n * localAngle + m.phase);
      const strength = m.n === 2 ? 0.08 : 0.03;
      m.amp = coupling * strength;
    }

    // Scale pulse: quick expand, slow contract — applied to both layers
    const spriteBase = this._baseScale;

    this.scene.tweens.add({
      targets: this.gfx,
      scaleX: FX.mergePulseScale,
      scaleY: FX.mergePulseScale,
      duration: 180,
      ease: 'Quad.easeOut',
      onComplete: () => {
        this.scene.tweens.add({
          targets: this.gfx,
          scaleX: 1,
          scaleY: 1,
          duration: 700,
          ease: 'Sine.easeInOut',
        });
      },
    });

    this.scene.tweens.add({
      targets: this.sprite,
      scaleX: spriteBase * FX.mergePulseScale,
      scaleY: spriteBase * FX.mergePulseScale,
      duration: 180,
      ease: 'Quad.easeOut',
      onComplete: () => {
        this.scene.tweens.add({
          targets: this.sprite,
          scaleX: spriteBase,
          scaleY: spriteBase,
          duration: 700,
          ease: 'Sine.easeInOut',
        });
      },
    });
  }

  destroy() {
    this.alive = false;
    this.scene.matter.world.remove(this.body);
    this.gfx.destroy();
    this.sprite.destroy();
    if (this.scene.textures.exists(this._textureKey)) {
      this.scene.textures.remove(this._textureKey);
    }
  }
}
