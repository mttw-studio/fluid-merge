// ---------------------------------------------------------------------------
// Game-wide constants – tweak these to tune feel & difficulty
// ---------------------------------------------------------------------------

export const GAME = {
  width: 800,
  height: 600,
};

// Thick border frame around the play area
export const FRAME = {
  thickness: 40,           // border thickness in px
  color: 0x334455,         // base frame colour
  weakSpotCount: 5,        // total weak spots (1 real + N-1 fakes)
  weakSpotLength: 60,      // length of each weak-spot zone in px
  weakSpotColor: 0x4a6070, // slightly different tint for weak spots
  crackColor: 0xaaddff,    // micro-crack line colour
  crackFadeDistance: 120,   // distance at which micro-cracks start appearing
  breakVelocity: 4,        // minimum velocity to break through the real spot
  pullDistance: 150,        // distance at which the sog (pull) starts
  pullStrength: 0.0006,    // pull-force multiplier
};

// Droplet physics & rendering
export const DROPLET = {
  count: 6,                // initial number of droplets
  baseRadius: 10,          // radius of a single starting droplet
  color: 0x33aaff,         // droplet fill colour
  glowColor: 0x66ccff,     // outer glow tint
  frictionAir: 0.0005,     // near-zero drag → droplets glide indefinitely
  restitution: 0.98,       // near-perfect bounce off walls
  friction: 0.02,
  density: 0.002,
  mergeImpulseFactor: 0.5, // fraction of combined momentum kept after merge
  driftStrength: 0.00008,  // random sideways force applied each frame while moving
  driftSpeedThreshold: 0.5,// min speed to trigger drift (ignore when nearly still)
  minSpawnDistance: 100,    // minimum px between spawned droplets
};

// Nudge (anstupsen) mechanic
export const NUDGE = {
  innerRadius: 10,         // clicks closer than this are ignored (on the drop)
  outerRadius: 80,         // max distance that still nudges
  maxForce: 0.045,         // impulse at closest distance (stronger to compensate low friction)
  minForce: 0.008,         // impulse at outerRadius edge
  wobbleAngle: 0.25,       // max random angle deviation in radians (~14°)
};

// Visual juice
export const FX = {
  mergePulseDuration: 250, // ms for squash-stretch after merge
  mergePulseScale: 1.35,   // peak scale during pulse
};
