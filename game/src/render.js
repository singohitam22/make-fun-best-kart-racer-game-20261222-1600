// render.js — draws the Lantern Reef Circuit: dusk sky, sea and mountains,
// the pseudo-3D segmented road, roadside scenery, item boxes, coins, karts
// and particles. All shapes are canvas paths; there are no image files.

import {
  SEGMENT_LENGTH, RUMBLE_LENGTH, ROAD_WIDTH, CAMERA_HEIGHT, CAMERA_DEPTH,
  DRAW_DISTANCE, PIER, seededRandom,
} from './track.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;
const HORIZON = 330;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

function polygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, colour) {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
  ctx.closePath(); ctx.fill();
}

function project(p, cameraX, cameraY, cameraZ) {
  p.camera.x = (p.world.x || 0) - cameraX;
  p.camera.y = (p.world.y || 0) - cameraY;
  p.camera.z = (p.world.z || 0) - cameraZ;
  p.screen.scale = CAMERA_DEPTH / Math.max(1, p.camera.z);
  p.screen.x = Math.round(VIEW_W / 2 + (p.screen.scale * p.camera.x * VIEW_W) / 2);
  p.screen.y = Math.round(VIEW_H / 2 - (p.screen.scale * p.camera.y * VIEW_H) / 2);
  p.screen.w = Math.round((p.screen.scale * ROAD_WIDTH * VIEW_W) / 2);
}

// ---------------------------------------------------------------- sky & sea
export function drawBackdrop(ctx, state) {
  const sky = ctx.createLinearGradient(0, 0, 0, HORIZON + 60);
  sky.addColorStop(0, '#2b1b5e');
  sky.addColorStop(0.45, '#7a2e6d');
  sky.addColorStop(0.78, '#e85d4f');
  sky.addColorStop(1, '#ffb35c');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Early stars in the violet band.
  ctx.fillStyle = 'rgba(255,246,220,0.85)';
  for (let i = 0; i < 70; i++) {
    const sx = seededRandom(i * 17 + 3) * VIEW_W;
    const sy = seededRandom(i * 29 + 5) * 150;
    const r = seededRandom(i * 7) * 1.6 + 0.5;
    ctx.globalAlpha = 0.35 + seededRandom(i * 11) * 0.6;
    ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  // The big low sun, drifting slightly against the bends (parallax).
  const sunX = VIEW_W * 0.68 - (state.skyOffset % 2400) * 0.06;
  const sunGlow = ctx.createRadialGradient(sunX, 268, 10, sunX, 268, 240);
  sunGlow.addColorStop(0, 'rgba(255,214,120,0.95)');
  sunGlow.addColorStop(0.35, 'rgba(255,150,80,0.45)');
  sunGlow.addColorStop(1, 'rgba(255,120,70,0)');
  ctx.fillStyle = sunGlow;
  ctx.fillRect(sunX - 260, 0, 520, 540);
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath(); ctx.arc(sunX, 268, 62, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff0c0';
  ctx.beginPath(); ctx.arc(sunX, 268, 48, 0, Math.PI * 2); ctx.fill();

  // Layered clouds, warm undersides.
  for (let i = 0; i < 9; i++) {
    const cx = ((seededRandom(i * 41) * 1600 - state.skyOffset * (0.12 + i * 0.02)) % 1600 + 1600) % 1600 - 160;
    const cy = 46 + seededRandom(i * 53) * 150;
    const s = 0.7 + seededRandom(i * 61) * 0.9;
    ctx.fillStyle = 'rgba(255,170,140,0.5)';
    for (const [ox, oy, r] of [[0, 0, 42], [46, 6, 32], [-48, 8, 30], [8, -16, 30]]) {
      ctx.beginPath(); ctx.ellipse(cx + ox * s, cy + oy * s, r * s, r * 0.42 * s, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = 'rgba(90,45,110,0.55)';
    ctx.beginPath(); ctx.ellipse(cx, cy + 14 * s, 62 * s, 15 * s, 0, 0, Math.PI * 2); ctx.fill();
  }

  // Mountain silhouettes, two parallax ridges.
  drawRidge(ctx, state.hillOffset * 0.35, 318, 120, '#4a2560', 7);
  drawRidge(ctx, state.hillOffset * 0.7, 338, 84, '#341a4d', 11);

  // The sea either side of the circuit causeway, catching the sunset.
  const sea = ctx.createLinearGradient(0, HORIZON, 0, VIEW_H);
  sea.addColorStop(0, '#c95f63');
  sea.addColorStop(0.25, '#7e3a68');
  sea.addColorStop(1, '#2c1e52');
  ctx.fillStyle = sea;
  ctx.fillRect(0, HORIZON, VIEW_W, VIEW_H - HORIZON);
  ctx.strokeStyle = 'rgba(255,205,140,0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    const y = HORIZON + 8 + i * i * 0.55;
    const wob = Math.sin(state.time * 1.4 + i * 2.3) * 22;
    const x = sunX - 130 + seededRandom(i * 13) * 260 + wob;
    ctx.globalAlpha = clamp(0.55 - i * 0.016, 0.06, 0.55);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 34 + seededRandom(i * 19) * 60, y); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // Sandy causeway the road sits on.
  ctx.fillStyle = '#8a5a44';
  ctx.fillRect(0, HORIZON + 26, VIEW_W, VIEW_H - HORIZON);
}

function drawRidge(ctx, offset, baseY, height, colour, seedBase) {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(0, baseY);
  const step = 160;
  const shift = ((offset % step) + step) % step;
  for (let x = -step; x <= VIEW_W + step; x += step) {
    const peak = baseY - height * (0.45 + seededRandom(seedBase + Math.round((x + offset) / step)) * 0.75);
    ctx.lineTo(x - shift + step / 2, peak);
    ctx.lineTo(x - shift + step, baseY - height * 0.18);
  }
  ctx.lineTo(VIEW_W, baseY + 40); ctx.lineTo(0, baseY + 40);
  ctx.closePath(); ctx.fill();
}

// ------------------------------------------------------------------- road
const ROAD_COLOURS = {
  light: { road: '#5b5266', grass: '#c98d5a', rumble: '#e8e3da', lane: '#ffe9b8' },
  dark:  { road: '#524a5e', grass: '#bd814f', rumble: '#c73e4e', lane: null },
  start: { road: '#6a6076', grass: '#c98d5a', rumble: '#22242e', lane: '#ffffff' },
};

function drawRoadSegment(ctx, seg, x1, y1, w1, x2, y2, w2) {
  const band = Math.floor(seg.index / RUMBLE_LENGTH) % 2 === 0 ? 'light' : 'dark';
  const c = seg.index === 0 || seg.index === 1 ? ROAD_COLOURS.start : ROAD_COLOURS[band];
  const r1 = w1 / 7, r2 = w2 / 7;
  // Sea beyond the causeway, sandy verge, rumble strips, then tarmac.
  ctx.fillStyle = band === 'light' ? '#7e3a68' : '#74355f';
  ctx.fillRect(0, y2, VIEW_W, y1 - y2);
  const sand1 = w1 * 2.35, sand2 = w2 * 2.35;
  polygon(ctx, x1 - sand1, y1, x1 + sand1, y1, x2 + sand2, y2, x2 - sand2, y2, c.grass);
  polygon(ctx, x1 - w1 - r1, y1, x1 - w1, y1, x2 - w2, y2, x2 - w2 - r2, y2, c.rumble);
  polygon(ctx, x1 + w1 + r1, y1, x1 + w1, y1, x2 + w2, y2, x2 + w2 + r2, y2, c.rumble);
  polygon(ctx, x1 - w1, y1, x1 + w1, y1, x2 + w2, y2, x2 - w2, y2, c.road);
  // Wooden pier shortcut strip outside the right rumble on the harbour bend.
  if (seg.index >= PIER.firstSegment && seg.index <= PIER.lastSegment) {
    const px1 = x1 + w1 * PIER.innerX, px2 = x2 + w2 * PIER.innerX;
    const pw1 = w1 * (PIER.outerX - PIER.innerX), pw2 = w2 * (PIER.outerX - PIER.innerX);
    polygon(ctx, px1, y1, px1 + pw1, y1, px2 + pw2, y2, px2, y2, band === 'light' ? '#9a6b42' : '#8a5f39');
    ctx.strokeStyle = 'rgba(70,45,25,0.6)'; ctx.lineWidth = Math.max(1, w1 / 160);
    ctx.beginPath(); ctx.moveTo(px1 + pw1 * 0.5, y1); ctx.lineTo(px2 + pw2 * 0.5, y2); ctx.stroke();
    // Pier posts dropping toward the water.
    if (seg.index % 4 === 0) {
      ctx.fillStyle = '#6e4a2c';
      ctx.fillRect(px1 + pw1 - 3, y1, 6, Math.max(4, w1 / 9));
    }
  }
  // Lane dashes.
  if (c.lane) {
    const l1 = w1 / 44, l2 = w2 / 44;
    for (const laneX of [-0.5, 0, 0.5]) {
      polygon(ctx,
        x1 + w1 * laneX - l1, y1, x1 + w1 * laneX + l1, y1,
        x2 + w2 * laneX + l2, y2, x2 + w2 * laneX - l2, y2, c.lane);
    }
  }
  // Checkered start/finish line across the tarmac.
  if (seg.index === 0) {
    const cols = 10;
    for (let i = 0; i < cols; i++) {
      const t1 = -1 + (2 * i) / cols, t2 = -1 + (2 * (i + 1)) / cols;
      polygon(ctx, x1 + w1 * t1, y1, x1 + w1 * t2, y1, x2 + w2 * t2, y2, x2 + w2 * t1, y2,
        i % 2 === 0 ? '#f5f2ea' : '#1d1f28');
    }
  }
  // Distance fog toward the dusk horizon.
  if (seg.fog > 0.02) {
    ctx.globalAlpha = seg.fog;
    ctx.fillStyle = '#e88a5f';
    ctx.fillRect(0, y2, VIEW_W, y1 - y2);
    ctx.globalAlpha = 1;
  }
}

// Project every visible segment; returns them nearest-first for object pass.
export function projectRoad(ctx, state, track) {
  const { segments, trackLength } = track;
  const player = state.player;
  const baseSegment = segments[Math.floor(player.z / SEGMENT_LENGTH) % segments.length];
  const basePercent = (player.z % SEGMENT_LENGTH) / SEGMENT_LENGTH;
  const playerY = lerp(baseSegment.p1.world.y, baseSegment.p2.world.y, basePercent);
  const cameraY = CAMERA_HEIGHT + playerY;
  const cameraZ = player.z - CAMERA_HEIGHT * CAMERA_DEPTH;
  const cameraX = player.x * ROAD_WIDTH;

  let maxY = VIEW_H;
  let x = 0;
  let dx = -(baseSegment.curve * basePercent);
  const visible = [];

  for (let n = 0; n < DRAW_DISTANCE; n++) {
    const seg = segments[(baseSegment.index + n) % segments.length];
    seg.looped = seg.index < baseSegment.index;
    seg.fog = Math.pow(n / DRAW_DISTANCE, 2) * 0.72;
    seg.clip = maxY;
    const zOffset = seg.looped ? trackLength : 0;
    seg.p1.world.x = x;
    seg.p2.world.x = x + dx;
    const savedZ1 = seg.p1.world.z, savedZ2 = seg.p2.world.z;
    seg.p1.world.z += zOffset; seg.p2.world.z += zOffset;
    project(seg.p1, cameraX, cameraY, cameraZ);
    project(seg.p2, cameraX, cameraY, cameraZ);
    seg.p1.world.z = savedZ1; seg.p2.world.z = savedZ2;
    x += dx; dx += seg.curve;
    if (seg.p1.camera.z <= CAMERA_DEPTH || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= maxY) {
      seg.hidden = true;
      continue;
    }
    seg.hidden = false;
    drawRoadSegment(ctx, seg, seg.p1.screen.x, seg.p1.screen.y, seg.p1.screen.w,
      seg.p2.screen.x, seg.p2.screen.y, seg.p2.screen.w);
    maxY = seg.p1.screen.y;
    visible.push(seg);
  }
  return { visible, baseSegment, playerY };
}

// Screen position of anything at loop-distance z and lateral x.
export function locateOnRoad(track, visible, z, x) {
  const segIndex = Math.floor(z / SEGMENT_LENGTH) % track.segments.length;
  const seg = visible.find((s) => s.index === segIndex);
  if (!seg || seg.hidden) return null;
  const percent = (z % SEGMENT_LENGTH) / SEGMENT_LENGTH;
  const scale = lerp(seg.p1.screen.scale, seg.p2.screen.scale, percent);
  const roadX = lerp(seg.p1.screen.x, seg.p2.screen.x, percent);
  const roadY = lerp(seg.p1.screen.y, seg.p2.screen.y, percent);
  const roadW = lerp(seg.p1.screen.w, seg.p2.screen.w, percent);
  return { x: roadX + roadW * x, y: roadY, scale, roadW, clip: seg.clip, segment: seg };
}

// ------------------------------------------------------------- roadside art
// Each sprite is drawn with its feet at (x, y); `s` is its height in pixels.
function drawLantern(ctx, x, y, s, time, seed) {
  const glow = 0.75 + Math.sin(time * 3 + seed) * 0.25;
  ctx.strokeStyle = '#3a2b3f'; ctx.lineWidth = Math.max(1.5, s * 0.045);
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - s * 0.92); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - s * 0.16, y - s * 0.92); ctx.lineTo(x + s * 0.16, y - s * 0.92); ctx.stroke();
  const r = s * 0.155;
  const halo = ctx.createRadialGradient(x, y - s * 0.72, 1, x, y - s * 0.72, r * 3.2);
  halo.addColorStop(0, `rgba(255,196,92,${0.55 * glow})`);
  halo.addColorStop(1, 'rgba(255,160,70,0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(x, y - s * 0.72, r * 3.2, 0, Math.PI * 2); ctx.fill();
  // Round paper lantern: warm globe with horizontal ribs and caps.
  ctx.fillStyle = '#ffdf9e';
  ctx.beginPath(); ctx.ellipse(x, y - s * 0.72, r, r * 0.92, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(199,62,78,0.75)'; ctx.lineWidth = Math.max(1, s * 0.022);
  for (const t of [-0.55, 0, 0.55]) {
    ctx.beginPath();
    ctx.ellipse(x, y - s * 0.72 + t * r * 0.92, r * Math.sqrt(1 - t * t * 0.8), r * 0.30, 0, 0, Math.PI);
    ctx.stroke();
  }
  ctx.fillStyle = '#c73e4e';
  ctx.fillRect(x - r * 0.42, y - s * 0.72 - r * 1.02, r * 0.84, r * 0.24);
  ctx.fillRect(x - r * 0.42, y - s * 0.72 + r * 0.80, r * 0.84, r * 0.24);
  ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = Math.max(1, s * 0.025);
  ctx.beginPath(); ctx.moveTo(x, y - s * 0.72 + r * 1.04); ctx.lineTo(x, y - s * 0.72 + r * 1.45); ctx.stroke();
}

function drawPalm(ctx, x, y, s, seed) {
  const lean = (seededRandom(seed) - 0.5) * s * 0.5;
  ctx.strokeStyle = '#6e4a2c'; ctx.lineWidth = Math.max(2, s * 0.07); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + lean * 0.4, y - s * 0.55, x + lean, y - s * 0.92); ctx.stroke();
  ctx.strokeStyle = '#2e7d4f'; ctx.lineWidth = Math.max(2, s * 0.05);
  for (let i = 0; i < 7; i++) {
    const a = Math.PI * (0.08 + i * 0.14);
    const ex = x + lean + Math.cos(a) * s * 0.55 * (i < 3.5 ? -1 : 1) * 0.9;
    const ey = y - s * 0.92 - Math.sin(a) * s * 0.34 + s * 0.16;
    ctx.beginPath(); ctx.moveTo(x + lean, y - s * 0.92);
    ctx.quadraticCurveTo(x + lean + (ex - x - lean) * 0.5, ey - s * 0.16, ex, ey); ctx.stroke();
  }
  ctx.fillStyle = '#8a5a2e';
  ctx.beginPath(); ctx.arc(x + lean - s * 0.06, y - s * 0.88, s * 0.055, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + lean + s * 0.06, y - s * 0.86, s * 0.055, 0, Math.PI * 2); ctx.fill();
}

function drawGrandstand(ctx, x, y, s, seed) {
  const w = s * 1.9, h = s * 0.95;
  ctx.fillStyle = '#4a3555'; ctx.fillRect(x - w / 2, y - h, w, h);
  ctx.fillStyle = '#6b4a7a'; ctx.fillRect(x - w / 2, y - h, w, h * 0.16);
  // Crowd: rows of coloured dots.
  const crowd = ['#ffd23f', '#ff5d8f', '#2fd4c4', '#f2f2f2', '#ff7a2f', '#4f8ff7'];
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 18; col++) {
      ctx.fillStyle = crowd[Math.floor(seededRandom(seed + row * 31 + col * 7) * crowd.length)];
      ctx.beginPath();
      ctx.arc(x - w / 2 + (col + 0.5) * (w / 18), y - h * 0.72 + row * h * 0.14, Math.max(1.2, s * 0.028), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = '#ffd98a';
  ctx.fillRect(x - w / 2, y - h - s * 0.07, w, s * 0.07);
  ctx.fillStyle = '#3a2b3f';
  ctx.font = `bold ${Math.max(7, s * 0.11)}px Trebuchet MS, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('EMBERWHEEL GP', x, y - h - s * 0.005);
}

function drawLighthouse(ctx, x, y, s, time) {
  const w = s * 0.34;
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i % 2 ? '#c73e4e' : '#f5f2ea';
    const segW = w * (1 - i * 0.09);
    ctx.fillRect(x - segW / 2, y - s * (i + 1) * 0.17, segW, s * 0.17);
  }
  ctx.fillStyle = '#2c2438';
  ctx.fillRect(x - w * 0.34, y - s * 0.98, w * 0.68, s * 0.13);
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath(); ctx.arc(x, y - s * 0.915, s * 0.045, 0, Math.PI * 2); ctx.fill();
  // Rotating beam.
  const a = time * 0.7;
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath();
  ctx.moveTo(x, y - s * 0.915);
  ctx.lineTo(x + Math.cos(a) * s * 1.7, y - s * 0.915 + Math.sin(a) * s * 0.35 - s * 0.12);
  ctx.lineTo(x + Math.cos(a) * s * 1.7, y - s * 0.915 + Math.sin(a) * s * 0.35 + s * 0.12);
  ctx.closePath(); ctx.fill();
  ctx.globalAlpha = 1;
}

function drawSprite(ctx, sprite, x, y, s, time) {
  if (s < 4) return;
  switch (sprite.kind) {
    case 'lantern': drawLantern(ctx, x, y, s, time, sprite.seed); break;
    case 'palm': drawPalm(ctx, x, y, s * 1.25, sprite.seed); break;
    case 'grandstand': drawGrandstand(ctx, x, y, s, sprite.seed); break;
    case 'lighthouse': drawLighthouse(ctx, x, y, s, time); break;
    case 'rock': {
      ctx.fillStyle = '#5d5468';
      ctx.beginPath();
      ctx.moveTo(x - s * 0.5, y); ctx.lineTo(x - s * 0.28, y - s * 0.42);
      ctx.lineTo(x + s * 0.1, y - s * 0.58); ctx.lineTo(x + s * 0.48, y - s * 0.2);
      ctx.lineTo(x + s * 0.52, y); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#776b87';
      ctx.beginPath();
      ctx.moveTo(x - s * 0.28, y - s * 0.42); ctx.lineTo(x + s * 0.1, y - s * 0.58);
      ctx.lineTo(x + s * 0.16, y - s * 0.2); ctx.lineTo(x - s * 0.1, y - s * 0.18);
      ctx.closePath(); ctx.fill();
      break;
    }
    case 'pine': {
      ctx.fillStyle = '#4a3421'; ctx.fillRect(x - s * 0.04, y - s * 0.3, s * 0.08, s * 0.3);
      ctx.fillStyle = '#1f5c40';
      for (let i = 0; i < 3; i++) {
        const w = s * (0.62 - i * 0.16), top = y - s * (0.55 + i * 0.3);
        ctx.beginPath();
        ctx.moveTo(x - w / 2, top + s * 0.34); ctx.lineTo(x, top); ctx.lineTo(x + w / 2, top + s * 0.34);
        ctx.closePath(); ctx.fill();
      }
      break;
    }
    case 'bannerFlag': {
      const hue = ['#ff5d8f', '#2fd4c4', '#ffd23f', '#ff7a2f'][sprite.seed % 4];
      ctx.strokeStyle = '#3a2b3f'; ctx.lineWidth = Math.max(1.5, s * 0.04);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - s); ctx.stroke();
      ctx.fillStyle = hue;
      const wave = Math.sin(time * 4 + sprite.seed) * s * 0.05;
      ctx.beginPath();
      ctx.moveTo(x, y - s); ctx.lineTo(x + s * 0.52, y - s * 0.88 + wave); ctx.lineTo(x, y - s * 0.72);
      ctx.closePath(); ctx.fill();
      break;
    }
    case 'windmill': {
      ctx.fillStyle = '#e8dcc4';
      ctx.beginPath();
      ctx.moveTo(x - s * 0.2, y); ctx.lineTo(x - s * 0.1, y - s * 0.72);
      ctx.lineTo(x + s * 0.1, y - s * 0.72); ctx.lineTo(x + s * 0.2, y);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#8a5a2e'; ctx.lineWidth = Math.max(2, s * 0.045);
      for (let i = 0; i < 4; i++) {
        const a = time * 0.9 + i * Math.PI / 2;
        ctx.beginPath(); ctx.moveTo(x, y - s * 0.72);
        ctx.lineTo(x + Math.cos(a) * s * 0.42, y - s * 0.72 + Math.sin(a) * s * 0.42); ctx.stroke();
      }
      break;
    }
    default: break;
  }
}

// ------------------------------------------------------- arch & pickups
// The checkered finish arch spanning the road at segment 0.
export function drawFinishArch(ctx, seg) {
  if (!seg || seg.hidden) return;
  const { x, y, w } = seg.p1.screen;
  const postH = w * 1.05;
  const postW = Math.max(3, w * 0.07);
  for (const side of [-1, 1]) {
    const px = x + side * w * 1.14;
    // Striped posts.
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 ? '#1d1f28' : '#f5f2ea';
      ctx.fillRect(px - postW / 2, y - postH + (postH / 6) * i, postW, postH / 6);
    }
    // Lantern ball on each post top.
    ctx.fillStyle = '#ffdf9e';
    ctx.beginPath(); ctx.arc(px, y - postH - postW * 0.7, postW * 0.85, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#c73e4e'; ctx.lineWidth = Math.max(1, postW * 0.18);
    ctx.beginPath(); ctx.arc(px, y - postH - postW * 0.7, postW * 0.85, 0, Math.PI * 2); ctx.stroke();
  }
  // Banner beam with checker trim and the race name.
  const beamH = Math.max(10, w * 0.30);
  const beamY = y - postH - beamH;
  const beamX1 = x - w * 1.22, beamX2 = x + w * 1.22;
  ctx.fillStyle = '#2c1e52';
  ctx.fillRect(beamX1, beamY, beamX2 - beamX1, beamH);
  const sq = beamH / 2.6;
  for (let i = 0; i < Math.floor((beamX2 - beamX1) / sq); i++) {
    ctx.fillStyle = i % 2 ? '#f5f2ea' : '#1d1f28';
    ctx.fillRect(beamX1 + i * sq, beamY, sq, sq * 0.62);
    ctx.fillStyle = i % 2 ? '#1d1f28' : '#f5f2ea';
    ctx.fillRect(beamX1 + i * sq, beamY + beamH - sq * 0.62, sq, sq * 0.62);
  }
  if (w > 60) {
    ctx.fillStyle = '#ffd98a';
    ctx.font = `900 ${Math.max(11, beamH * 0.52)}px Trebuchet MS, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('FINISH · EMBERWHEEL GP', x, beamY + beamH / 2 + 1);
    ctx.textBaseline = 'alphabetic';
  }
}

function drawItemBox(ctx, x, y, size, time, seed) {
  const bob = Math.sin(time * 3.2 + seed) * size * 0.10;
  const cy = y - size * 0.85 + bob;
  const s = size;
  // Glow + shadow.
  ctx.fillStyle = 'rgba(20,12,30,0.35)';
  ctx.beginPath(); ctx.ellipse(x, y, s * 0.42, s * 0.13, 0, 0, Math.PI * 2); ctx.fill();
  const halo = ctx.createRadialGradient(x, cy, 1, x, cy, s * 1.15);
  halo.addColorStop(0, 'rgba(255,190,90,0.5)');
  halo.addColorStop(1, 'rgba(255,150,70,0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(x, cy, s * 1.15, 0, Math.PI * 2); ctx.fill();
  // Translucent amber cube, slowly tumbling.
  const squash = 0.82 + Math.abs(Math.sin(time * 2.2 + seed)) * 0.18;
  ctx.save();
  ctx.translate(x, cy); ctx.scale(squash, 1);
  const grad = ctx.createLinearGradient(-s / 2, -s / 2, s / 2, s / 2);
  grad.addColorStop(0, 'rgba(255,224,150,0.95)');
  grad.addColorStop(0.55, 'rgba(255,160,70,0.9)');
  grad.addColorStop(1, 'rgba(232,93,79,0.92)');
  ctx.fillStyle = grad;
  const r = s * 0.16;
  ctx.beginPath(); ctx.roundRect(-s / 2, -s / 2, s, s, r); ctx.fill();
  ctx.strokeStyle = '#fff3d6'; ctx.lineWidth = Math.max(1.5, s * 0.05); ctx.stroke();
  // Glowing star emblem (original mark, not a question mark).
  ctx.fillStyle = '#fff8e6';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? s * 0.30 : s * 0.13;
    const px = Math.cos(a) * rad, py = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawCoin(ctx, x, y, size, time, seed) {
  const spin = Math.abs(Math.cos(time * 4 + seed));
  const cy = y - size * 0.62 + Math.sin(time * 3 + seed) * size * 0.08;
  ctx.fillStyle = 'rgba(20,12,30,0.3)';
  ctx.beginPath(); ctx.ellipse(x, y, size * 0.3, size * 0.1, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd23f';
  ctx.beginPath(); ctx.ellipse(x, cy, Math.max(1.5, size * 0.34 * spin), size * 0.42, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#b97d10'; ctx.lineWidth = Math.max(1, size * 0.06); ctx.stroke();
  if (spin > 0.45) {
    ctx.fillStyle = '#fff0b0';
    ctx.beginPath(); ctx.ellipse(x, cy, size * 0.16 * spin, size * 0.24, 0, 0, Math.PI * 2); ctx.fill();
  }
}

function drawPeel(ctx, x, y, size) {
  ctx.fillStyle = '#ffe14d';
  for (const a of [-0.7, 0, 0.7]) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(a);
    ctx.beginPath();
    ctx.ellipse(0, -size * 0.22, size * 0.13, size * 0.30, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.restore();
  }
  ctx.fillStyle = '#7ac74f';
  ctx.fillRect(x - size * 0.05, y - size * 0.34, size * 0.1, size * 0.16);
}

// ------------------------------------------------------------------- karts
// Rear three-quarter kart: fat rear tyres, bodywork, seat, driver with
// helmet, exhausts that flame on boost, name plate for rivals.
export function drawKart(ctx, racer, x, y, size, opts = {}) {
  const { body, trim, helmet, skin } = racer.def;
  const w = size, h = size * 0.82;
  const lean = (racer.steerVisual || 0) * 0.05 + (racer.driftAngle || 0) * 0.38;
  const bounce = Math.sin(racer.wobble || 0) * h * 0.012 * clamp((racer.speed || 0) / 9000, 0, 1);

  // Ground shadow.
  ctx.fillStyle = 'rgba(18,10,28,0.42)';
  ctx.beginPath(); ctx.ellipse(x, y, w * 0.52, h * 0.11, 0, 0, Math.PI * 2); ctx.fill();

  ctx.save();
  ctx.translate(x, y + bounce);
  ctx.rotate(lean);

  // Boost flames from twin exhausts.
  if (racer.boostTimer > 0) {
    for (const side of [-1, 1]) {
      const fx = side * w * 0.17, fy = -h * 0.20;
      const flameLen = h * (0.55 + Math.random() * 0.3);
      const grad = ctx.createLinearGradient(fx, fy, fx, fy + flameLen);
      grad.addColorStop(0, '#fff3b0'); grad.addColorStop(0.4, '#ffb35c'); grad.addColorStop(1, 'rgba(232,93,79,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(fx - w * 0.055, fy); ctx.lineTo(fx + w * 0.055, fy);
      ctx.lineTo(fx, fy + flameLen); ctx.closePath(); ctx.fill();
    }
  }

  // Rear tyres with hubcaps.
  for (const side of [-1, 1]) {
    const tx = side * w * 0.40, tw = w * 0.20, th = h * 0.42;
    ctx.fillStyle = '#1d1f28';
    ctx.beginPath(); ctx.roundRect(tx - tw / 2, -th, tw, th, tw * 0.32); ctx.fill();
    ctx.fillStyle = '#333a45';
    ctx.beginPath(); ctx.roundRect(tx - tw / 2, -th, tw, th * 0.3, tw * 0.3); ctx.fill();
    ctx.fillStyle = '#cfd6e4';
    ctx.beginPath(); ctx.arc(tx, -th * 0.42, tw * 0.26, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = trim;
    ctx.beginPath(); ctx.arc(tx, -th * 0.42, tw * 0.13, 0, Math.PI * 2); ctx.fill();
  }
  // Front tyres peeking out, turned with steering.
  for (const side of [-1, 1]) {
    const tx = side * w * 0.44 + (racer.steerVisual || 0) * w * 0.03;
    ctx.fillStyle = '#262a36';
    ctx.beginPath(); ctx.roundRect(tx - w * 0.055, -h * 0.52, w * 0.11, h * 0.30, w * 0.04); ctx.fill();
  }

  // Bodywork: rear wing, engine cover, side pods.
  ctx.fillStyle = trim;
  ctx.beginPath(); ctx.roundRect(-w * 0.40, -h * 0.80, w * 0.80, h * 0.11, h * 0.05); ctx.fill();
  ctx.fillRect(-w * 0.30, -h * 0.68, w * 0.07, h * 0.20);
  ctx.fillRect(w * 0.23, -h * 0.68, w * 0.07, h * 0.20);
  const bodyGrad = ctx.createLinearGradient(0, -h * 0.7, 0, 0);
  bodyGrad.addColorStop(0, body); bodyGrad.addColorStop(1, trim);
  ctx.fillStyle = bodyGrad;
  ctx.beginPath(); ctx.roundRect(-w * 0.40, -h * 0.55, w * 0.80, h * 0.42, h * 0.16); ctx.fill();
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.roundRect(-w * 0.52, -h * 0.40, w * 0.20, h * 0.26, h * 0.1); ctx.fill();
  ctx.beginPath(); ctx.roundRect(w * 0.32, -h * 0.40, w * 0.20, h * 0.26, h * 0.1); ctx.fill();
  // Racing stripe + exhaust pipes.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(-w * 0.07, -h * 0.55, w * 0.14, h * 0.40);
  ctx.fillStyle = '#9aa5b8';
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.arc(side * w * 0.17, -h * 0.20, w * 0.05, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2c2438';
    ctx.beginPath(); ctx.arc(side * w * 0.17, -h * 0.20, w * 0.03, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#9aa5b8';
  }

  // Driver: suit, arms angled down to the wheel, helmet with colour cap.
  ctx.fillStyle = trim;
  ctx.beginPath(); ctx.roundRect(-w * 0.145, -h * 0.84, w * 0.29, h * 0.36, h * 0.13); ctx.fill();
  ctx.strokeStyle = trim; ctx.lineWidth = w * 0.062; ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * w * 0.13, -h * 0.76);
    ctx.quadraticCurveTo(side * w * 0.24, -h * 0.70, side * w * 0.21, -h * 0.56);
    ctx.stroke();
    ctx.fillStyle = skin;
    ctx.beginPath(); ctx.arc(side * w * 0.21, -h * 0.56, w * 0.04, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = helmet;
  ctx.beginPath(); ctx.arc(0, -h * 0.95, w * 0.128, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.arc(0, -h * 0.95, w * 0.128, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();
  ctx.fillStyle = trim;
  ctx.fillRect(-w * 0.128, -h * 0.985, w * 0.256, h * 0.035);
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.beginPath(); ctx.ellipse(-w * 0.045, -h * 1.015, w * 0.036, w * 0.022, -0.6, 0, Math.PI * 2); ctx.fill();

  // Bubble shield.
  if (racer.shieldTimer > 0) {
    ctx.strokeStyle = 'rgba(140,220,255,0.9)'; ctx.lineWidth = Math.max(2, w * 0.02);
    ctx.fillStyle = 'rgba(120,200,255,0.16)';
    ctx.beginPath(); ctx.ellipse(0, -h * 0.52, w * 0.62, h * 0.68, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
  ctx.restore();

  // Rival name plate.
  if (opts.showName && w > 46) {
    ctx.font = `900 ${clamp(w * 0.17, 11, 21)}px Trebuchet MS, sans-serif`;
    ctx.textAlign = 'center';
    const label = racer.def.name;
    const tw = ctx.measureText(label).width + 14;
    ctx.fillStyle = 'rgba(28,16,48,0.72)';
    ctx.beginPath(); ctx.roundRect(x - tw / 2, y - h * 1.32, tw, clamp(w * 0.24, 16, 27), 8); ctx.fill();
    ctx.fillStyle = '#ffe9c9';
    ctx.fillText(label, x, y - h * 1.32 + clamp(w * 0.24, 16, 27) * 0.72);
  }
}

// --------------------------------------------------------------- particles
export function spawnParticles(state, x, y, count, colours, speed, life, size, gravity = 300) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.35 + Math.random() * 0.85);
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.45,
      life: life * (0.6 + Math.random() * 0.7), age: 0,
      size: size * (0.6 + Math.random() * 0.9),
      colour: colours[Math.floor(Math.random() * colours.length)],
      gravity,
    });
  }
  if (state.particles.length > 420) state.particles.splice(0, state.particles.length - 420);
}

export function updateAndDrawParticles(ctx, state, dt) {
  state.particles = state.particles.filter((p) => (p.age += dt) < p.life);
  for (const p of state.particles) {
    p.vy += p.gravity * dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    ctx.globalAlpha = clamp(1 - p.age / p.life, 0, 1);
    ctx.fillStyle = p.colour;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ------------------------------------------------------------ whole scene
// Draw order: backdrop, road (far segments are clipped by hills), then
// objects far-to-near so nearer karts overlap distant scenery correctly.
export function drawScene(ctx, state, track, dt) {
  drawBackdrop(ctx, state);
  const { visible } = projectRoad(ctx, state, track);
  const player = state.player;

  // Finish arch belongs to segment 0; draw it in depth order below.
  const archSegment = visible.find((s) => s.index === 0);

  for (let i = visible.length - 1; i >= 0; i--) {
    const seg = visible[i];
    const scale = seg.p1.screen.scale;
    // Roadside scenery.
    for (const sprite of seg.sprites) {
      const sx = seg.p1.screen.x + scale * sprite.offset * ROAD_WIDTH * VIEW_W / 2;
      const size = seg.p1.screen.w * 0.52 * sprite.scale;
      if (sx > -size * 2 && sx < VIEW_W + size * 2) {
        ctx.save();
        ctx.beginPath(); ctx.rect(0, 0, VIEW_W, seg.clip); ctx.clip();
        drawSprite(ctx, sprite, sx, seg.p1.screen.y, size, state.time);
        ctx.restore();
      }
    }
    if (seg === archSegment) drawFinishArch(ctx, seg);
    // Item boxes and coins sitting on this segment.
    for (const box of seg.itemBoxes) {
      if (box.taken) continue;
      const spot = locateOnRoad(track, visible, seg.z + SEGMENT_LENGTH / 2, box.x);
      if (spot) drawItemBox(ctx, spot.x, spot.y, clamp(spot.roadW * 0.165, 5, 82), state.time, seg.index + box.x * 10);
    }
    for (const coin of seg.coins) {
      if (coin.taken) continue;
      const spot = locateOnRoad(track, visible, seg.z + SEGMENT_LENGTH / 2, coin.x);
      if (spot) drawCoin(ctx, spot.x, spot.y, clamp(spot.roadW * 0.125, 3, 46), state.time, seg.index * 3 + coin.x * 7);
    }
    // Dropped peels.
    for (const hazard of state.hazards) {
      const hz = ((hazard.progress % track.trackLength) + track.trackLength) % track.trackLength;
      if (Math.floor(hz / SEGMENT_LENGTH) === seg.index) {
        const spot = locateOnRoad(track, visible, hz, hazard.x);
        if (spot) drawPeel(ctx, spot.x, spot.y, clamp(spot.roadW * 0.24, 5, 84));
      }
    }
    // Rival karts on this segment.
    for (const rival of state.rivals) {
      if (Math.floor(rival.z / SEGMENT_LENGTH) % track.segments.length !== seg.index) continue;
      const gap = rival.progress - player.progress;
      if (gap < -1400 || gap > DRAW_DISTANCE * SEGMENT_LENGTH) continue;
      const spot = locateOnRoad(track, visible, rival.z, rival.x);
      if (!spot) continue;
      const size = clamp(spot.roadW * 0.44, 8, 330);
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, VIEW_W, Math.max(spot.clip, spot.y)); ctx.clip();
      drawKart(ctx, rival, spot.x, spot.y, size, { showName: true });
      ctx.restore();
    }
  }

  // Your kart, big at the bottom centre, leaning with steering and drift.
  const playerScreenX = VIEW_W / 2 + player.steerVisual * 26 + (state.drifting ? state.driftDirection * 34 : 0);
  const playerScreenY = VIEW_H - 58 + Math.sin(state.time * 22) * clamp(player.speed / MAX_SPEED_REF, 0, 1) * 2.2;
  drawKart(ctx, player, playerScreenX, playerScreenY, 300, {});
  state.playerScreen = { x: playerScreenX, y: playerScreenY };

  updateAndDrawParticles(ctx, state, dt);
}

const MAX_SPEED_REF = 9200;
