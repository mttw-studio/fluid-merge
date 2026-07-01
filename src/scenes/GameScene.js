import Phaser from 'phaser';
import { GAME, DROPLET, FRAME } from '../config.js';
import { Droplet } from '../entities/Droplet.js';
import { Triangle, TRIANGLE_CFG } from '../entities/Triangle.js';
import { NudgeSystem } from '../systems/NudgeSystem.js';
import { MergeSystem } from '../systems/MergeSystem.js';
import { FrameSystem } from '../systems/FrameSystem.js';
import { VfxSystem } from '../systems/VfxSystem.js';
import { generateBackgroundTexture } from '../utils/GrainyGradient.js';

// ---------------------------------------------------------------------------
// GameScene – orchestrates phases, spawns droplets, wires systems together
// ---------------------------------------------------------------------------
export class GameScene extends Phaser.Scene {
  constructor() {
    super({ key: 'GameScene' });
  }

  create() {
    /** @type {Droplet[]} */
    this.droplets = [];
    this.phase = 'merge'; // 'merge' | 'break' | 'win'

    // -- grainy gradient background --
    const bgKey = generateBackgroundTexture(this, GAME.width, GAME.height, {
      baseColor: 'rgba(130, 135, 140, 1)',
      palette: [
        { r: 165, g: 170, b: 178 },
        { r: 150, g: 155, b: 165 },
        { r: 175, g: 180, b: 188 },
        { r: 158, g: 163, b: 172 },
      ],
    });
    this.add.image(GAME.width / 2, GAME.height / 2, bgKey).setDepth(-10);

    // -- red triangle in the centre (static until unlocked) --
    this.triangle = new Triangle(this, GAME.width / 2, GAME.height / 2);

    // -- systems --
    this.vfx = new VfxSystem(this);

    this.frameSystem = new FrameSystem(this, this.vfx);

    this.nudgeSystem = new NudgeSystem(this, () => this.droplets);

    this.mergeSystem = new MergeSystem(
      this,
      () => this.droplets,
      (merged, consumed) => this._onMerge(merged, consumed),
    );

    // -- collision listener --
    this.matter.world.on('collisionstart', (event) => {
      for (const pair of event.pairs) {
        this._handleCollision(pair.bodyA, pair.bodyB);
      }
    });

    // -- spawn initial droplets --
    this._spawnDroplets();

    // -- HUD --
    this.phaseText = this.add.text(GAME.width / 2, 14, '', {
      fontFamily: 'monospace',
      fontSize: '14px',
      color: '#889aaa',
    }).setOrigin(0.5, 0).setDepth(30);

    this._updateHUD();
  }

  // ---- spawning -----------------------------------------------------------

  _spawnDroplets() {
    const margin = FRAME.thickness + DROPLET.baseRadius + 20;
    const maxX = GAME.width - margin;
    const maxY = GAME.height - margin;
    const centreX = GAME.width / 2;
    const centreY = GAME.height / 2;
    const triangleClearance = 80; // keep droplets away from the triangle
    const positions = [];

    for (let i = 0; i < DROPLET.count; i++) {
      let x, y, attempts = 0;
      do {
        x = Phaser.Math.Between(margin, maxX);
        y = Phaser.Math.Between(margin, maxY);
        attempts++;
      } while (
        attempts < 200 &&
        (positions.some(
          (p) => Phaser.Math.Distance.Between(x, y, p.x, p.y) < DROPLET.minSpawnDistance,
        ) ||
        Phaser.Math.Distance.Between(x, y, centreX, centreY) < triangleClearance)
      );
      positions.push({ x, y });

      const drop = new Droplet(this, x, y);

      // Give each droplet a strong initial velocity — they bounce off walls
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.0 + Math.random() * 1.0;
      this.matter.setVelocity(drop.body, Math.cos(angle) * speed, Math.sin(angle) * speed);

      this.droplets.push(drop);
    }
  }

  // ---- merge callback -----------------------------------------------------

  _onMerge(merged, consumed) {
    this.droplets = this.droplets.filter((d) => d.alive);
    this.droplets.push(merged);

    if (this.droplets.length === 1) {
      this.phase = 'break';
      // Unlock triangle immediately
      this.triangle.unlock();
    }

    this._updateHUD();
  }

  // ---- unified collision handler ------------------------------------------

  _handleCollision(bodyA, bodyB) {
    if (this.phase !== 'break') return;

    // --- Breakthrough: triangle tip hits weak spot ---
    const sensorBody = (bodyA.label || '').startsWith('weakspot') ? bodyA
      : (bodyB.label || '').startsWith('weakspot') ? bodyB : null;
    const triBody = (bodyA.triangle) ? bodyA
      : (bodyB.triangle) ? bodyB : null;

    if (sensorBody && triBody && triBody.triangle && triBody.triangle.unlocked) {
      if (this.frameSystem.checkBreakthrough(sensorBody, triBody)) {
        this._win();
      }
    }
  }

  // ---- win ----------------------------------------------------------------

  _win() {
    this.phase = 'win';
    this._updateHUD();

    // Fade out triangle
    this.tweens.add({
      targets: this.triangle.sprite,
      alpha: 0,
      duration: 600,
      ease: 'Sine.easeOut',
    });

    // Fade out droplet (both glow layer and gradient sprite)
    const drop = this.droplets[0];
    if (drop) {
      this.tweens.add({
        targets: [drop.gfx, drop.sprite],
        scaleX: 0,
        scaleY: 0,
        alpha: 0,
        duration: 600,
        ease: 'Back.easeIn',
      });
    }

    this.time.delayedCall(1000, () => {
      this.add.text(GAME.width / 2, GAME.height / 2, 'DURCHBRUCH!\nKlicke zum Neustarten', {
        fontFamily: 'monospace',
        fontSize: '22px',
        color: '#ffffff',
        align: 'center',
      }).setOrigin(0.5).setDepth(50);

      this.input.once('pointerdown', () => {
        this.scene.restart();
      });
    });
  }

  // ---- HUD ----------------------------------------------------------------

  _updateHUD() {
    const msgs = {
      merge: `Tropfen: ${this.droplets.length} – Anstupsen & verschmelzen!`,
      break: 'Stoße das Dreieck mit einer Spitze zur Sollbruchstelle!',
      win: '',
    };
    this.phaseText.setText(msgs[this.phase] || '');
  }

  // ---- frame update -------------------------------------------------------

  update() {
    for (const d of this.droplets) {
      d.update();
      // Apply random drift perpendicular to velocity while moving
      if (d.alive) {
        const vx = d.body.velocity.x;
        const vy = d.body.velocity.y;
        const speed = Math.sqrt(vx * vx + vy * vy);

        // Minimum speed enforcement — re-boost if too slow
        if (speed < 0.8) {
          const a = Math.random() * Math.PI * 2;
          this.matter.setVelocity(d.body, Math.cos(a) * 1.2, Math.sin(a) * 1.2);
        } else if (speed > DROPLET.driftSpeedThreshold) {
          // Perpendicular drift while moving → curved paths
          const sign = Math.random() < 0.5 ? 1 : -1;
          const perpX = -vy / speed * sign;
          const perpY = vx / speed * sign;
          this.matter.applyForce(d.body, {
            x: perpX * DROPLET.driftStrength,
            y: perpY * DROPLET.driftStrength,
          });
        }
      }
    }

    this.triangle.update();

    if (this.triangle.unlocked) {
      const tb = this.triangle.body;
      const tvx = tb.velocity.x;
      const tvy = tb.velocity.y;
      const tSpeed = Math.sqrt(tvx * tvx + tvy * tvy);

      // Random drift while moving
      if (tSpeed > 0.5) {
        const sign = Math.random() < 0.5 ? 1 : -1;
        this.matter.applyForce(tb, {
          x: (-tvy / tSpeed * sign) * TRIANGLE_CFG.driftStrength,
          y: (tvx / tSpeed * sign) * TRIANGLE_CFG.driftStrength,
        });
      }

      // Wall repulsion + corner recovery
      const T = FRAME.thickness;
      const margin = T + 50;
      const repulse = 0.00012;
      const tx = tb.position.x;
      const ty = tb.position.y;
      let fx = 0, fy = 0;

      const nearLeft   = tx < margin;
      const nearRight  = tx > GAME.width - margin;
      const nearTop    = ty < margin;
      const nearBottom = ty > GAME.height - margin;

      if (nearLeft)   fx += repulse * (1 - (tx - T) / 50);
      if (nearRight)  fx -= repulse * (1 - (GAME.width - T - tx) / 50);
      if (nearTop)    fy += repulse * (1 - (ty - T) / 50);
      if (nearBottom) fy -= repulse * (1 - (GAME.height - T - ty) / 50);

      // Corner: near two walls at once → stronger pull towards centre
      if ((nearLeft || nearRight) && (nearTop || nearBottom)) {
        const cx = GAME.width / 2 - tx;
        const cy = GAME.height / 2 - ty;
        const cd = Math.sqrt(cx * cx + cy * cy);
        if (cd > 1) {
          const cornerPull = 0.00025;
          fx += (cx / cd) * cornerPull;
          fy += (cy / cd) * cornerPull;
        }
      }

      if (fx !== 0 || fy !== 0) {
        this.matter.applyForce(tb, { x: fx, y: fy });
      }
    }

    // Update VFX (particles, shards, etc.)
    this.vfx.update();

    // Sog + crack visuals always target the triangle in break phase
    if (this.phase === 'break') {
      this.frameSystem.update(this.triangle);
    } else {
      this.frameSystem.update(null);
    }
  }
}
