// karts.js — the eight racers of the Emberwheel Grand Prix.
// You are the ember-orange kart starting last on the grid; seven rivals with
// their own colours, helmets, names and driving habits race the same loop.

export const RACER_DEFS = [
  { name: 'YOU',   body: '#ff7a2f', trim: '#c2410c', helmet: '#fff3d6', skin: '#8a5a3b' },
  { name: 'MIRA',  body: '#2fd4c4', trim: '#0b6e63', helmet: '#e8fffb', skin: '#c98a5e' },
  { name: 'JUNIPER', body: '#7ac74f', trim: '#2e6b1e', helmet: '#f4ffd8', skin: '#6e4525' },
  { name: 'SOLENNE', body: '#ffd23f', trim: '#b97d10', helmet: '#fff8e1', skin: '#e0aa7e' },
  { name: 'BRAM',  body: '#4f8ff7', trim: '#1d3f8f', helmet: '#eaf2ff', skin: '#a06a42' },
  { name: 'VESPER', body: '#b06ee8', trim: '#5b2a8f', helmet: '#f6ecff', skin: '#7a4b2d' },
  { name: 'CORAL', body: '#ff5d8f', trim: '#a11c4d', helmet: '#fff0f5', skin: '#d99a6c' },
  { name: 'TIBO',  body: '#f2f2f2', trim: '#333a45', helmet: '#ffd23f', skin: '#5d3a22' },
];

export const MAX_SPEED = 9200;          // world units per second, flat out
export const BOOST_SPEED = 12400;       // with an ember boost lit

// One racer's live state. `progress` is total distance raced (laps included),
// which is what race position is sorted by; `z` is position on the loop.
export function makeRacer(def, gridSlot) {
  return {
    def, gridSlot,
    isPlayer: gridSlot === 7,
    progress: 0, z: 0, x: 0,            // x: -1..1 across the tarmac (beyond = off-road)
    speed: 0, steerVisual: 0, driftAngle: 0,
    lap: 1, finished: false, finishTime: 0,
    spinTimer: 0, spinCooldown: 0, shieldTimer: 0, boostTimer: 0,
    skill: 1.02 - gridSlot * 0.012,     // front of the grid is a touch quicker
    laneSeed: gridSlot * 1.618,
    wobble: 0,
  };
}

// Grid slots: two columns, front pair nearest the finish arch. You start
// last (slot 7), so every rival is visible ahead of you on the grid.
export function gridPlacement(slot, trackLength) {
  const row = Math.floor(slot / 2);                 // 0 = front row
  const column = slot % 2 === 0 ? -0.42 : 0.42;
  const distanceBeforeLine = 1500 + row * 1150;     // player ~4950 before the line
  return { z: trackLength - distanceBeforeLine, x: column, progress: -distanceBeforeLine };
}

// Drive one rival for dt seconds: follow a racing line that leans into the
// coming curve, wobble a little, dodge the player, and rubber-band gently
// so the pack stays a race instead of a parade.
export function driveRival(rival, dt, ctx) {
  const { segments, segmentAt, player, difficulty, raceTime } = ctx;
  if (rival.spinTimer > 0) {
    rival.spinTimer -= dt;
    rival.speed = Math.max(0, rival.speed - 5200 * dt);
  } else {
    const ahead = segmentAt(segments, rival.z + 2600);
    const curveHere = segmentAt(segments, rival.z).curve;
    // Racing line: sit inside the next bend, drift across on straights.
    let targetX = Math.max(-0.72, Math.min(0.72, -ahead.curve * 0.16));
    targetX += Math.sin(raceTime * 0.35 + rival.laneSeed * 3.1) * 0.22;
    // Give the player room when alongside instead of driving through them.
    const dz = rival.progress - player.progress;
    if (Math.abs(dz) < 900 && Math.abs(rival.x - player.x) < 0.55) {
      targetX = player.x + (rival.x >= player.x ? 0.75 : -0.75);
    }
    const steerRate = 1.15 * dt;
    rival.x += Math.max(-steerRate, Math.min(steerRate, targetX - rival.x));
    rival.steerVisual = Math.max(-1, Math.min(1, (targetX - rival.x) * 2.2));
    rival.driftAngle = Math.abs(curveHere) > 2.6 && rival.speed > MAX_SPEED * 0.55
      ? Math.sign(curveHere) * 0.35 : rival.driftAngle * 0.9;

    // Cornering speed: sharp bends force a lift; skill/difficulty scale it.
    const cornerLimit = MAX_SPEED * (1 - Math.min(0.42, Math.abs(ahead.curve) * 0.085));
    let target = Math.min(MAX_SPEED * rival.skill * difficulty, cornerLimit * (0.94 + rival.skill * 0.08));
    // Gentle rubber-banding around the player keeps finishes honest.
    const gap = rival.progress - player.progress;
    if (gap > 26000) target *= 0.93;
    else if (gap < -26000) target *= 1.06;
    if (rival.boostTimer > 0) { rival.boostTimer -= dt; target = BOOST_SPEED * 0.94; }
    const accel = rival.speed < target ? 3400 : 6800;
    rival.speed += Math.max(-accel * dt, Math.min(accel * dt, target - rival.speed));
  }
  rival.wobble += dt * (4 + rival.speed / 1400);
  rival.progress += rival.speed * dt;
  rival.z = ((rival.progress % ctx.trackLength) + ctx.trackLength) % ctx.trackLength;
  if (rival.shieldTimer > 0) rival.shieldTimer -= dt;
  if (rival.spinCooldown > 0) rival.spinCooldown -= dt;
}

// Live race order: sorted copy of racers, leader first.
export function raceOrder(racers) {
  return [...racers].sort((a, b) => b.progress - a.progress);
}

export function positionOf(racers, racer) {
  return raceOrder(racers).indexOf(racer) + 1;
}

export const ORDINALS = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];
