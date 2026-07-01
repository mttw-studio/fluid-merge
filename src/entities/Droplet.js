import { DROPLET, FX } from '../config.js';

// ---------------------------------------------------------------------------
// Droplet – viscous fluid blob with gentle, slow surface deformation
//
// Only 2 low-order modes (ellipse + slight triangle) with heavy damping.
// The shape stays mostly round and deforms subtly on impact, then slowly
// relaxes back — like a thick gel or cosmetic bubble in macro footage.
// ---------------------------------------------------------------------------

const SEGMENTS = 36;

function createModes() {
  return [
    { // mode 2: elliptical squeeze — the dominant visible deformation
      n: 2,
      amp: 0,
      vel: 0,
      phase: Math.random() * Math.PI * 2,
      stiffness: 0.8,
      damping: 0.965,  // very slow ring-down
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
  constructor(scene, x, y, radius = DROPLET.baseRadius) {
    this.scene = scene;
    this.radius = radius;
    this.alive = true;

    this._modes = createModes();
    this._stretch = 0;
    this._moveAngle = 0;
    this._prevVx = 0;
    this._prevVy = 0;

    this.body = scene.matter.add.circle(x, y, radius, {
      frictionAir: DROPLET.frictionAir,
      restitution: DROPLET.restitution,
      friction: DROPLET.friction,
      density: DROPLET.density,
      label: 'droplet',
    });
    this.body.droplet = this;

    this.gfx = scene.add.graphics();
  }

  // ---- oscillation ---------------------------------------------------------

  _excite(impactAngle, strength) {
    for (const m of this._modes) {
      const coupling = Math.cos(m.n * impactAngle + m.phase);
      // Gentle excitation — capped low so it never looks frantic
      m.vel += coupling * strength * 0.04;
    }
  }

  _stepModes(dt) {
    for (const m of this._modes) {
      const accel = -m.stiffness * m.amp;
      m.vel += accel * dt;
      m.vel *= m.damping;
      m.amp += m.vel * dt;
      // Tight clamp: max ~10% radius deviation
      m.amp = Math.max(-0.10, Math.min(0.10, m.amp));
    }
  }

  // ---- shape ---------------------------------------------------------------

  _shapeRadius(localAngle) {
    const r = this.radius;
    const s = this._stretch;

    // Soft teardrop: very subtle elongation along travel axis
    const cosA = Math.cos(localAngle);
    const sinA = Math.sin(localAngle);
    const elongation = 1 + s * 0.3 * cosA;
    const pinch = cosA < 0
      ? 1 - s * 0.2 * (1 - Math.abs(sinA)) * (-cosA)
      : 1;

    let fr = r * elongation * pinch;

    // Modal wobble (subtle)
    for (const m of this._modes) {
      fr += r * m.amp * Math.cos(m.n * localAngle + m.phase);
    }

    return Math.max(fr, r * 0.5);
  }

  // ---- drawing -------------------------------------------------------------

  _drawBlob(g, rOffset, color, alpha) {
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
    const g = this.gfx;
    g.clear();
    g.setRotation(this._moveAngle);

    // soft glow
    this._drawBlob(g, 4, DROPLET.glowColor, 0.08);

    // main body
    this._drawBlob(g, 0, DROPLET.color, 0.80);
    this._drawBlob(g, -1, 0x55bbff, 0.12);

    // specular highlights (fixed relative to drop, not world)
    const hr = this.radius * 0.30;
    g.fillStyle(0xffffff, 0.28);
    g.fillEllipse(this.radius * 0.1, -this.radius * 0.15, hr * 1.2, hr * 0.6);
    g.fillStyle(0xffffff, 0.12);
    g.fillEllipse(-this.radius * 0.12, this.radius * 0.18, hr * 0.4, hr * 0.35);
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

    // Step oscillation — slow time scale
    this._stepModes(0.1);

    // Teardrop stretch: very gentle, slow follow
    const stretchTarget = Math.min(speed * 0.05, 0.5);
    this._stretch += (stretchTarget - this._stretch) * 0.05;

    // Direction tracking: very sluggish so the shape doesn't spin
    if (speed > 0.5) {
      const targetAngle = Math.atan2(vy, vx);
      let diff = targetAngle - this._moveAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this._moveAngle += diff * 0.04; // very slow turn
    }

    this.gfx.setPosition(this.body.position.x, this.body.position.y);
    this._drawDroplet();
  }

  playMergePulse() {
    // Gentle excitation on merge
    for (const m of this._modes) {
      m.vel += (Math.random() - 0.5) * 0.3;
    }
    this.scene.tweens.add({
      targets: this.gfx,
      scaleX: FX.mergePulseScale,
      scaleY: FX.mergePulseScale,
      duration: FX.mergePulseDuration / 2,
      yoyo: true,
      ease: 'Sine.easeOut',
      onComplete: () => {
        if (this.gfx) this.gfx.setScale(1);
      },
    });
  }

  destroy() {
    this.alive = false;
    this.scene.matter.world.remove(this.body);
    this.gfx.destroy();
  }
}
