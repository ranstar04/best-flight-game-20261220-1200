// Ember Valley: the fixed geography the courier flies over.
// Coordinates are metres in a flat local frame: x east, z north, y up.
// The runway runs north from the origin; the courier rings loop the valley
// and bring the pilot back for a southbound final approach.

export const RUNWAY = { x: 0, z0: -420, z1: 420, halfWidth: 26, heading: 0 };

export const RINGS = [
  { x: 0,     y: 150, z: 1500,  r: 62, name: 'River Gate' },
  { x: 620,   y: 210, z: 2900,  r: 58, name: 'Mill Bend' },
  { x: 1550,  y: 300, z: 3900,  r: 56, name: 'Pine Shoulder' },
  { x: 2100,  y: 430, z: 5400,  r: 54, name: 'Ember Ridge' },
  { x: 1200,  y: 520, z: 6800,  r: 54, name: 'Cloud Shelf' },
  { x: -300,  y: 460, z: 7400,  r: 56, name: 'Heron Lake' },
  { x: -1500, y: 340, z: 6100,  r: 58, name: 'Vine Terraces' },
  { x: -1250, y: 230, z: 3800,  r: 60, name: 'Homeward Arch' },
];

// Deterministic hash so the patchwork fields are the same every flight.
export function hash2(a, b) {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = (h ^ (h >> 13)) | 0;
  h = Math.imul(h, 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

// Rolling height of the valley floor; flat near the runway and the river.
export function groundHeight(x, z) {
  const ridge = Math.max(0, (Math.abs(x) - 1900) / 900);
  const hills = Math.sin(x * 0.0011 + z * 0.0006) * 26 + Math.cos(z * 0.0013 - x * 0.0004) * 20;
  const riverFlat = Math.min(1, Math.abs(x - riverX(z)) / 260);
  const stripFlat = Math.min(1, Math.max(0, (Math.hypot(x, z) - 700) / 900));
  return Math.max(0, ridge * ridge * 340 + hills * riverFlat * stripFlat);
}

// The river snakes north through the valley, east of the strip.
export function riverX(z) {
  return 420 + Math.sin(z * 0.00055) * 520 + Math.sin(z * 0.0017 + 1.3) * 130;
}

// A lakeside town: little lit houses clustered by Heron Lake and the mill.
export const HOUSES = (() => {
  const out = [];
  const clusters = [
    { x: 700, z: 2750, n: 26, spread: 260 },
    { x: -520, z: 7150, n: 34, spread: 340 },
    { x: 240, z: -900, n: 20, spread: 300 },
    { x: -1650, z: 5900, n: 18, spread: 240 },
  ];
  for (const c of clusters) {
    for (let i = 0; i < c.n; i++) {
      const a = hash2(c.x + i * 7, c.z - i * 3) * Math.PI * 2;
      const d = hash2(i * 13, c.x) * c.spread;
      out.push({
        x: c.x + Math.cos(a) * d,
        z: c.z + Math.sin(a) * d,
        w: 16 + hash2(i, c.z) * 22,
        h: 10 + hash2(c.x, i) * 16,
        hue: hash2(i * 3, c.z * 2),
      });
    }
  }
  return out;
})();

// Pine trees scattered on the slopes, denser away from the valley floor.
export const PINES = (() => {
  const out = [];
  for (let i = 0; i < 900; i++) {
    const x = (hash2(i, 11) - 0.5) * 7600;
    const z = hash2(i, 29) * 9800 - 1600;
    if (Math.abs(x) < 500 && Math.abs(z) < 900) continue;      // keep the strip clear
    if (Math.abs(x - riverX(z)) < 90) continue;                 // keep the river clear
    if (Math.abs(x) < 1500 && hash2(i, 47) < 0.72) continue;    // fields stay open
    out.push({ x, z, s: 0.8 + hash2(i, 61) * 0.9 });
  }
  return out;
})();

// Dusk clouds drifting slowly east, at courier altitude and above.
export const CLOUDS = (() => {
  const out = [];
  for (let i = 0; i < 46; i++) {
    out.push({
      x: (hash2(i, 71) - 0.5) * 9000,
      y: 620 + hash2(i, 83) * 700,
      z: hash2(i, 97) * 11000 - 1800,
      s: 180 + hash2(i, 103) * 340,
      drift: 2 + hash2(i, 109) * 4,
    });
  }
  return out;
})();

export function bearingTo(from, to) {
  const deg = Math.atan2(to.x - from.x, to.z - from.z) * 180 / Math.PI;
  return (deg + 360) % 360;
}

export function distanceTo(from, to) {
  return Math.hypot(to.x - from.x, to.z - from.z);
}
