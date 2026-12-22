// track.js — the Lantern Reef Circuit: segment-built pseudo-3D road.
// The circuit is a closed loop of short segments. Each segment knows its
// curve, its height, the scenery standing beside it, and any pickups on it.
// Everything here is deterministic: the same circuit every race.

export const SEGMENT_LENGTH = 200;      // world units per segment
export const RUMBLE_LENGTH = 3;         // segments per red/white rumble band
export const ROAD_WIDTH = 2100;         // half-width of the tarmac, world units
export const CAMERA_HEIGHT = 1180;
export const CAMERA_DEPTH = 0.84;       // 1 / tan(field-of-view / 2)
export const DRAW_DISTANCE = 92;        // segments drawn ahead of the kart
export const TOTAL_LAPS = 3;

// The wooden pier shortcut: a narrow plank strip outside the right edge
// through the harbour bend. Riding it skips the slow sand, but it is thin.
export const PIER = { firstSegment: 500, lastSegment: 548, innerX: 1.04, outerX: 1.62 };

const easeInOut = (a, b, t) => a + (b - a) * (t * t * (3 - 2 * t));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function makeSegment(index, curve, y1, y2) {
  return {
    index, curve,
    p1: { world: { x: 0, y: y1, z: index * SEGMENT_LENGTH }, camera: {}, screen: {} },
    p2: { world: { x: 0, y: y2, z: (index + 1) * SEGMENT_LENGTH }, camera: {}, screen: {} },
    sprites: [],        // roadside scenery: { kind, offset, scale, seed }
    itemBoxes: [],      // floating item boxes: { x, taken, respawnAt }
    coins: [],          // lantern coins: { x, taken }
    fog: 0, looped: false, clip: 0,
    get z() { return this.p1.world.z; },
  };
}

// Append one stretch of road: ease the curve/height in, hold, ease out.
function addRoad(segments, enter, hold, leave, curve, hill) {
  const startY = segments.length ? segments[segments.length - 1].p2.world.y : 0;
  const endY = startY + hill * SEGMENT_LENGTH;
  const total = enter + hold + leave;
  for (let n = 0; n < enter; n++) {
    const i = segments.length;
    segments.push(makeSegment(i, easeInOut(0, curve, n / enter),
      easeInOut(startY, endY, n / total), easeInOut(startY, endY, (n + 1) / total)));
  }
  for (let n = 0; n < hold; n++) {
    const i = segments.length;
    segments.push(makeSegment(i, curve,
      easeInOut(startY, endY, (enter + n) / total), easeInOut(startY, endY, (enter + n + 1) / total)));
  }
  for (let n = 0; n < leave; n++) {
    const i = segments.length;
    segments.push(makeSegment(i, easeInOut(curve, 0, n / leave),
      easeInOut(startY, endY, (enter + hold + n) / total), easeInOut(startY, endY, (enter + hold + n + 1) / total)));
  }
}

// Deterministic pseudo-random from an integer seed (stable scenery).
export function seededRandom(seed) {
  let t = (seed + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

// Dress one segment's verges: palms, lanterns, rocks, flags, grandstands.
function decorateSegment(seg) {
  const i = seg.index, r = seededRandom(i * 31 + 7);
  // Lantern posts line both edges the whole way round — the circuit's namesake.
  if (i % 6 === 0) seg.sprites.push({ kind: 'lantern', offset: -1.28, scale: 1, seed: i });
  if (i % 6 === 3) seg.sprites.push({ kind: 'lantern', offset: 1.28, scale: 1, seed: i + 500 });
  if (i % 9 === 4) seg.sprites.push({ kind: 'palm', offset: r > 0.5 ? 1.9 + r : -1.9 - r, scale: 0.9 + r * 0.5, seed: i });
  if (i % 13 === 6) seg.sprites.push({ kind: 'rock', offset: r > 0.5 ? 2.6 : -2.6, scale: 0.8 + r, seed: i });
  if (i % 17 === 8) seg.sprites.push({ kind: 'bannerFlag', offset: r > 0.5 ? 1.55 : -1.55, scale: 1, seed: i });
  if (i % 23 === 11) seg.sprites.push({ kind: 'pine', offset: r > 0.5 ? 3.1 : -3.1, scale: 1 + r * 0.6, seed: i });
  // Grandstands packed with dotted crowds near the start/finish straight.
  if (i >= 6 && i <= 42 && i % 6 === 0) seg.sprites.push({ kind: 'grandstand', offset: -3.4, scale: 0.9, seed: i });
  if (i >= 12 && i <= 48 && i % 6 === 3) seg.sprites.push({ kind: 'grandstand', offset: 3.4, scale: 0.9, seed: i + 900 });
  // The old lighthouse watches over the harbour bend.
  if (i === 524) seg.sprites.push({ kind: 'lighthouse', offset: 4.6, scale: 1.7, seed: i });
  if (i === 150) seg.sprites.push({ kind: 'windmill', offset: -4.2, scale: 1.3, seed: i });
}

// Item boxes float in rows of four across the tarmac; coins arc in lines.
function placePickups(segments) {
  for (let i = 14; i < segments.length - 90; i += 52) {
    for (const x of [-0.66, -0.22, 0.22, 0.66]) {
      segments[i].itemBoxes.push({ x, taken: false, respawnAt: 0 });
    }
  }
  for (let i = 30; i < segments.length; i += 38) {
    const baseX = [-0.55, 0, 0.55][Math.floor(i / 38) % 3];
    for (let k = 0; k < 5; k++) {
      const seg = segments[(i + k * 2) % segments.length];
      seg.coins.push({ x: clamp(baseX + Math.sin(k * 0.9) * 0.18, -0.85, 0.85), taken: false });
    }
  }
}

// Build the whole Lantern Reef Circuit and return it with its length.
// Shape: start straight past the grandstands, a climbing left sweeper,
// harbour esses, the pier shortcut bend, a downhill plunge, final hairpin.
export function buildTrack() {
  const segments = [];
  addRoad(segments, 25, 25, 25, 0, 0);        // start/finish straight
  addRoad(segments, 40, 40, 40, -2.2, 14);    // climbing left sweeper
  addRoad(segments, 30, 30, 30, 1.6, 8);      // crest right
  addRoad(segments, 35, 35, 35, -3.4, -6);    // harbour esses, left
  addRoad(segments, 35, 35, 35, 3.2, -4);     // harbour esses, right
  addRoad(segments, 30, 50, 30, 2.6, 0);      // pier bend (shortcut outside)
  addRoad(segments, 40, 40, 40, -1.8, 18);    // climb to the lantern hill
  addRoad(segments, 25, 25, 25, 0, -26);      // downhill plunge
  addRoad(segments, 45, 45, 45, 4.2, -4);     // final hairpin right
  addRoad(segments, 30, 30, 30, -2.0, 0);     // run to the line
  // Close the loop smoothly: blend the last heights back to zero.
  const lastY = segments[segments.length - 1].p2.world.y;
  const blend = 40;
  for (let n = 0; n < blend && n < segments.length; n++) {
    const seg = segments[segments.length - 1 - n];
    const t = n / blend;
    seg.p2.world.y = easeInOut(0, seg.p2.world.y, t);
    seg.p1.world.y = easeInOut(0, seg.p1.world.y, t);
  }
  void lastY;
  for (const seg of segments) decorateSegment(seg);
  placePickups(segments);
  const trackLength = segments.length * SEGMENT_LENGTH;
  return { segments, trackLength };
}

export function segmentAt(segments, z) {
  const n = segments.length;
  const idx = Math.floor(z / SEGMENT_LENGTH) % n;
  return segments[(idx + n) % n];
}

// Is this spot on the narrow wooden pier shortcut?
export function onPier(segmentIndex, x) {
  return segmentIndex >= PIER.firstSegment && segmentIndex <= PIER.lastSegment &&
    x >= PIER.innerX && x <= PIER.outerX;
}

// A hand-shaped outline of the circuit for the minimap (closed loop points,
// normalised to 0..1). Shaped like the real lap: long harbour lobe, hairpin.
export const MINIMAP_POINTS = [
  [0.50, 0.92], [0.34, 0.90], [0.20, 0.80], [0.13, 0.64], [0.17, 0.47],
  [0.30, 0.38], [0.27, 0.24], [0.38, 0.12], [0.55, 0.09], [0.68, 0.17],
  [0.66, 0.32], [0.78, 0.42], [0.88, 0.55], [0.86, 0.72], [0.72, 0.85],
  [0.60, 0.82], [0.58, 0.92],
];

// Map a racer's loop position (0..1 of a lap) onto the minimap outline.
export function minimapPoint(fraction) {
  const pts = MINIMAP_POINTS;
  const f = ((fraction % 1) + 1) % 1;
  const scaled = f * pts.length;
  const i = Math.floor(scaled) % pts.length;
  const j = (i + 1) % pts.length;
  const t = scaled - Math.floor(scaled);
  return [pts[i][0] + (pts[j][0] - pts[i][0]) * t, pts[i][1] + (pts[j][1] - pts[i][1]) * t];
}
