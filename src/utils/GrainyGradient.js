// ---------------------------------------------------------------------------
// GrainyGradient – generates canvas textures with radial gradients,
// screen-blended, overlaid with fine noise grain.
// ---------------------------------------------------------------------------

const PALETTES = [
  // Bright cyan + sky + white
  [
    { r: 50, g: 200, b: 240 },
    { r: 100, g: 230, b: 255 },
    { r: 210, g: 245, b: 255 },
    { r: 30, g: 160, b: 210 },
  ],
  // Light blue + aqua + frost
  [
    { r: 60, g: 150, b: 230 },
    { r: 50, g: 220, b: 245 },
    { r: 200, g: 240, b: 255 },
    { r: 80, g: 190, b: 230 },
  ],
  // Sky + electric cyan + ice
  [
    { r: 40, g: 170, b: 240 },
    { r: 80, g: 220, b: 255 },
    { r: 190, g: 240, b: 255 },
    { r: 50, g: 190, b: 220 },
  ],
  // Aqua + bright teal + white
  [
    { r: 30, g: 180, b: 220 },
    { r: 60, g: 230, b: 240 },
    { r: 180, g: 245, b: 255 },
    { r: 70, g: 200, b: 230 },
  ],
  // Cornflower + cyan + ice
  [
    { r: 80, g: 140, b: 240 },
    { r: 50, g: 210, b: 240 },
    { r: 220, g: 248, b: 255 },
    { r: 60, g: 180, b: 220 },
  ],
  // Light teal + sky + frost
  [
    { r: 40, g: 190, b: 220 },
    { r: 70, g: 230, b: 250 },
    { r: 200, g: 250, b: 255 },
    { r: 80, g: 200, b: 240 },
  ],
];

let _id = 0;

/**
 * Build a clip path on `ctx` for the given shape.
 * 'circle' (default) or 'triangle'.
 */
function _clipShape(ctx, cx, cy, R, shape) {
  ctx.beginPath();
  if (shape === 'triangle') {
    for (let i = 0; i < 3; i++) {
      const a = (i * 2 * Math.PI) / 3 - Math.PI / 2; // point-up, flat-bottom
      const tx = cx + Math.cos(a) * R;
      const ty = cy + Math.sin(a) * R;
      if (i === 0) ctx.moveTo(tx, ty);
      else ctx.lineTo(tx, ty);
    }
    ctx.closePath();
  } else {
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
  }
}

/**
 * Generate a 128×128 grainy-gradient canvas and register it as a Phaser
 * texture.  Returns the texture key.
 *
 * @param {Phaser.Scene} scene
 * @param {number} paletteIdx – index into the built-in blue PALETTES
 * @param {{ palette?: Array, baseColor?: string, shape?: 'circle'|'triangle' }} [opts]
 */
export function generateGrainyTexture(scene, paletteIdx, opts) {
  const size = 128;
  const key = `grainy_${_id++}`;

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const palette = (opts && opts.palette) || PALETTES[paletteIdx % PALETTES.length];
  const baseColor = (opts && opts.baseColor) || 'rgba(6, 18, 36, 1)';
  const shape = (opts && opts.shape) || 'circle';
  const cx = size / 2;
  const cy = size / 2;
  const R = size / 2;

  // 0) Clip to shape so nothing leaks outside
  ctx.save();
  _clipShape(ctx, cx, cy, R * 0.95, shape);
  ctx.clip();

  // 1) Solid base
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, size, size);

  // 2) Screen-blend gradient blobs
  ctx.globalCompositeOperation = 'screen';

  for (const col of palette) {
    const ox = cx + (Math.random() - 0.5) * R * 0.8;
    const oy = cy + (Math.random() - 0.5) * R * 0.8;
    const gr = R * (0.4 + Math.random() * 0.5);

    const grad = ctx.createRadialGradient(ox, oy, 0, ox, oy, gr);
    grad.addColorStop(0, `rgba(${col.r}, ${col.g}, ${col.b}, 1)`);
    grad.addColorStop(0.4, `rgba(${col.r}, ${col.g}, ${col.b}, 0.6)`);
    grad.addColorStop(1, `rgba(${col.r}, ${col.g}, ${col.b}, 0)`);

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  // 3) Grain noise
  ctx.globalCompositeOperation = 'source-over';
  const imageData = ctx.getImageData(0, 0, size, size);
  const d = imageData.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] > 10) {
      const n = (Math.random() - 0.5) * 18;
      d[i]     = Math.max(0, Math.min(255, d[i] + n));
      d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
      d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
    }
  }
  ctx.putImageData(imageData, 0, 0);

  ctx.restore(); // remove clip

  // 4) Soft edge fade (radial, works for both circles and triangles)
  ctx.globalCompositeOperation = 'destination-in';
  const innerR = shape === 'triangle' ? R * 0.3 : R * 0.45;
  const vg = ctx.createRadialGradient(cx, cy, innerR, cx, cy, R);
  vg.addColorStop(0, 'rgba(255,255,255,1)');
  vg.addColorStop(0.4, 'rgba(255,255,255,0.7)');
  vg.addColorStop(0.7, 'rgba(255,255,255,0.3)');
  vg.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, size, size);

  scene.textures.addCanvas(key, canvas);
  return key;
}

/**
 * Generate a full-size grainy gradient background texture.
 * Subtle, dark, with soft colour blobs and fine grain.
 *
 * @param {Phaser.Scene} scene
 * @param {number} w – canvas width
 * @param {number} h – canvas height
 * @param {{ palette: Array, baseColor: string }} opts
 */
export function generateBackgroundTexture(scene, w, h, opts) {
  const key = `grainy_bg_${_id++}`;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  const palette = opts.palette;
  const baseColor = opts.baseColor;

  // 1) Solid base
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, w, h);

  // 2) Screen-blend large soft gradient blobs
  ctx.globalCompositeOperation = 'screen';
  const maxDim = Math.max(w, h);

  for (const col of palette) {
    const ox = Math.random() * w;
    const oy = Math.random() * h;
    const gr = maxDim * (0.3 + Math.random() * 0.4);

    const grad = ctx.createRadialGradient(ox, oy, 0, ox, oy, gr);
    grad.addColorStop(0, `rgba(${col.r}, ${col.g}, ${col.b}, 0.7)`);
    grad.addColorStop(0.4, `rgba(${col.r}, ${col.g}, ${col.b}, 0.3)`);
    grad.addColorStop(1, `rgba(${col.r}, ${col.g}, ${col.b}, 0)`);

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }

  // 3) Subtle grain noise
  ctx.globalCompositeOperation = 'source-over';
  const imageData = ctx.getImageData(0, 0, w, h);
  const d = imageData.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * 6;
    d[i]     = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  ctx.putImageData(imageData, 0, 0);

  scene.textures.addCanvas(key, canvas);
  return key;
}

/**
 * Generate a frame-shaped grainy gradient (opaque border, transparent centre).
 *
 * @param {Phaser.Scene} scene
 * @param {number} w
 * @param {number} h
 * @param {number} thickness – border thickness
 * @param {{ palette: Array, baseColor: string }} opts
 */
export function generateFrameTexture(scene, w, h, thickness, opts) {
  const key = `grainy_frame_${_id++}`;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  const palette = opts.palette;
  const T = thickness;

  // 1) Solid base – entire canvas
  ctx.fillStyle = opts.baseColor;
  ctx.fillRect(0, 0, w, h);

  // 2) Screen-blend gradient blobs
  ctx.globalCompositeOperation = 'screen';
  const maxDim = Math.max(w, h);

  for (const col of palette) {
    const ox = Math.random() * w;
    const oy = Math.random() * h;
    const gr = maxDim * (0.25 + Math.random() * 0.35);

    const grad = ctx.createRadialGradient(ox, oy, 0, ox, oy, gr);
    grad.addColorStop(0, `rgba(${col.r}, ${col.g}, ${col.b}, 0.8)`);
    grad.addColorStop(0.4, `rgba(${col.r}, ${col.g}, ${col.b}, 0.35)`);
    grad.addColorStop(1, `rgba(${col.r}, ${col.g}, ${col.b}, 0)`);

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }

  // 3) Grain noise
  ctx.globalCompositeOperation = 'source-over';
  const imageData = ctx.getImageData(0, 0, w, h);
  const d = imageData.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * 10;
    d[i]     = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  ctx.putImageData(imageData, 0, 0);

  // 4) Cut out the centre (make it transparent)
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = 'rgba(255,255,255,1)';
  ctx.fillRect(T, T, w - T * 2, h - T * 2);

  scene.textures.addCanvas(key, canvas);
  return key;
}

export { PALETTES };
