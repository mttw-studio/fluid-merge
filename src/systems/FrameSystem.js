import Phaser from 'phaser';
import { GAME, FRAME } from '../config.js';
import { generateFrameTexture } from '../utils/GrainyGradient.js';

// ---------------------------------------------------------------------------
// FrameSystem – thick border with weak spots (one real, rest fake)
// ---------------------------------------------------------------------------

/**
 * A weak-spot descriptor.
 * @typedef {{ side: 'top'|'bottom'|'left'|'right', offset: number, real: boolean, body: MatterJS.BodyType }} WeakSpot
 */

export class FrameSystem {
  /**
   * @param {Phaser.Scene} scene
   * @param {import('./VfxSystem.js').VfxSystem} [vfx]
   */
  constructor(scene, vfx) {
    this.scene = scene;
    this.vfx = vfx || null;
    /** @type {WeakSpot[]} */
    this.weakSpots = [];
    this.gfx = scene.add.graphics();
    this.crackGfx = scene.add.graphics();
    this.crackGfx.setDepth(10);
    this.broken = false;

    this._buildWalls();
    this._placeWeakSpots();
    this._draw();
  }

  // ---- build static wall bodies ------------------------------------------

  _buildWalls() {
    const W = GAME.width;
    const H = GAME.height;
    const T = FRAME.thickness;
    const half = T / 2;
    const opts = { isStatic: true, label: 'wall', restitution: 0.5 };

    // top, bottom, left, right – plain rectangles
    this.scene.matter.add.rectangle(W / 2, half, W, T, opts);
    this.scene.matter.add.rectangle(W / 2, H - half, W, T, opts);
    this.scene.matter.add.rectangle(half, H / 2, T, H, opts);
    this.scene.matter.add.rectangle(W - half, H / 2, T, H, opts);
  }

  // ---- weak-spot placement -----------------------------------------------

  _placeWeakSpots() {
    const sides = ['top', 'bottom', 'left', 'right'];
    const chosen = [];

    // Pick random positions on random sides for each weak spot
    for (let i = 0; i < FRAME.weakSpotCount; i++) {
      const side = Phaser.Utils.Array.GetRandom(sides);
      const range = (side === 'top' || side === 'bottom') ? GAME.width : GAME.height;
      const margin = FRAME.thickness + FRAME.weakSpotLength;
      const offset = Phaser.Math.Between(margin, range - margin);
      chosen.push({ side, offset });
    }

    // One random spot is the real one
    const realIndex = Phaser.Math.Between(0, chosen.length - 1);

    for (let i = 0; i < chosen.length; i++) {
      const { side, offset } = chosen[i];
      const real = i === realIndex;
      const ws = this._createWeakSpot(side, offset, real);
      this.weakSpots.push(ws);
    }
  }

  /**
   * Returns the world-coordinate centre and size of a weak spot
   * plus a sensor body positioned there.
   */
  _createWeakSpot(side, offset, real) {
    const T = FRAME.thickness;
    let x, y, w, h;

    switch (side) {
      case 'top':
        x = offset; y = T / 2; w = FRAME.weakSpotLength; h = T; break;
      case 'bottom':
        x = offset; y = GAME.height - T / 2; w = FRAME.weakSpotLength; h = T; break;
      case 'left':
        x = T / 2; y = offset; w = T; h = FRAME.weakSpotLength; break;
      case 'right':
        x = GAME.width - T / 2; y = offset; w = T; h = FRAME.weakSpotLength; break;
    }

    // Sensor body – used for detecting whether the drop hits this zone
    const body = this.scene.matter.add.rectangle(x, y, w, h, {
      isStatic: true,
      isSensor: true,
      label: real ? 'weakspot_real' : 'weakspot_fake',
    });

    return { side, offset, real, body, x, y, w, h };
  }

  // ---- rendering ----------------------------------------------------------

  _draw() {
    const W = GAME.width;
    const H = GAME.height;
    const T = FRAME.thickness;

    // Grainy gradient frame with transparent centre
    const texKey = generateFrameTexture(this.scene, W, H, T, {
      baseColor: 'rgba(8, 14, 28, 1)',
      palette: [
        { r: 15, g: 25, b: 55 },
        { r: 10, g: 20, b: 45 },
        { r: 20, g: 30, b: 60 },
        { r: 12, g: 22, b: 50 },
      ],
    });

    this.frameImage = this.scene.add.image(W / 2, H / 2, texKey);
    this.frameImage.setDepth(0);

    // Draw weak-spot zones (slightly lighter tint)
    const g = this.gfx;
    g.clear();
    g.setDepth(1);
    for (const ws of this.weakSpots) {
      g.fillStyle(FRAME.weakSpotColor, 1);
      g.fillRect(ws.x - ws.w / 2, ws.y - ws.h / 2, ws.w, ws.h);
    }
  }

  // ---- per-frame update: sog + micro-cracks ------------------------------

  /**
   * Call each frame with the entity (droplet or triangle) to apply pull + cracks.
   * Entity must have a `.body` property with `.position`.
   * @param {{ body: MatterJS.BodyType, alive?: boolean } | null} entity
   */
  update(entity) {
    this.crackGfx.clear();
    if (!entity || this.broken) return;
    // Droplets have .alive, triangles don't – skip dead droplets
    if (entity.alive === false) return;

    const dx = entity.body.position.x;
    const dy = entity.body.position.y;

    for (const ws of this.weakSpots) {
      const distX = ws.x - dx;
      const distY = ws.y - dy;
      const dist = Math.sqrt(distX * distX + distY * distY);

      if (!ws.real) continue; // fakes do nothing special

      // -- Sog (pull) effect --
      if (dist < FRAME.pullDistance && dist > 1) {
        const strength = FRAME.pullStrength * (1 - dist / FRAME.pullDistance);
        this.scene.matter.applyForce(entity.body, {
          x: (distX / dist) * strength,
          y: (distY / dist) * strength,
        });
      }

      // -- Micro-cracks --
      if (dist < FRAME.crackFadeDistance) {
        const alpha = 0.6 * (1 - dist / FRAME.crackFadeDistance);
        this._drawCracks(ws, alpha);
      }
    }
  }

  _drawCracks(ws, alpha) {
    const g = this.crackGfx;
    g.lineStyle(1, FRAME.crackColor, alpha);

    const cx = ws.x;
    const cy = ws.y;
    const len = FRAME.weakSpotLength * 0.4;

    // A few procedural crack lines radiating from centre
    const rng = new Phaser.Math.RandomDataGenerator([ws.offset.toString()]);
    for (let i = 0; i < 5; i++) {
      const angle = rng.realInRange(0, Math.PI * 2);
      const l = rng.realInRange(len * 0.3, len);
      g.beginPath();
      g.moveTo(cx, cy);
      g.lineTo(cx + Math.cos(angle) * l, cy + Math.sin(angle) * l);
      g.strokePath();
    }
  }

  // ---- breakout check -----------------------------------------------------

  /**
   * Call from collision handler to test if the entity broke through.
   * @param {MatterJS.BodyType} wallBody – the sensor body hit
   * @param {MatterJS.BodyType} entityBody – the Matter body that hit it (triangle)
   * @returns {boolean}
   */
  checkBreakthrough(wallBody, entityBody) {
    if (this.broken) return false;
    if (wallBody.label !== 'weakspot_real') return false;

    this.broken = true;
    this._animateBreak(wallBody);
    return true;
  }

  _animateBreak(body) {
    const ws = this.weakSpots.find((w) => w.body === body);
    if (!ws) return;

    // Erase the weak-spot zone visually (cover with background colour)
    const punchGfx = this.scene.add.graphics();
    punchGfx.setDepth(2);
    punchGfx.fillStyle(0x82878c, 1); // match light-grey background
    punchGfx.fillRect(ws.x - ws.w / 2 - 2, ws.y - ws.h / 2 - 2, ws.w + 4, ws.h + 4);

    // Play full VFX breakthrough if available
    if (this.vfx) {
      this.vfx.playBreakthrough(ws);
    }
  }
}
