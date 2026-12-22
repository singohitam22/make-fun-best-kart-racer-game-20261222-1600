// hud.js — everything drawn over the race: lap counter, live position,
// race timer, held-item slot, coin count, speedometer, minimap with every
// kart as a coloured dot, countdown lights, messages, title and results.

import { VIEW_W, VIEW_H } from './render.js';
import { TOTAL_LAPS, minimapPoint } from './track.js';
import { ORDINALS } from './karts.js';
import { ITEM_DEFS } from './items.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function formatTime(seconds) {
  if (!isFinite(seconds) || seconds < 0) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

function panel(ctx, x, y, w, h, radius = 14) {
  ctx.fillStyle = 'rgba(26,15,46,0.78)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, radius); ctx.fill();
  ctx.strokeStyle = 'rgba(255,183,92,0.55)'; ctx.lineWidth = 2; ctx.stroke();
}

function bigLabel(ctx, text, x, y, size, colour = '#fff3d6', align = 'left') {
  ctx.font = `900 ${size}px Trebuchet MS, sans-serif`;
  ctx.textAlign = align;
  ctx.lineWidth = Math.max(3, size / 9);
  ctx.strokeStyle = 'rgba(24,12,40,0.9)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y);
}

// Draw the held item's icon inside its HUD slot.
export function drawItemIcon(ctx, itemKey, cx, cy, size) {
  const def = ITEM_DEFS[itemKey];
  if (!def) return;
  ctx.save();
  ctx.translate(cx, cy);
  const s = size;
  switch (def.icon) {
    case 'flame': {
      const grad = ctx.createLinearGradient(0, s * 0.5, 0, -s * 0.55);
      grad.addColorStop(0, '#e85d4f'); grad.addColorStop(0.6, '#ff8a3d'); grad.addColorStop(1, '#ffd23f');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.55);
      ctx.quadraticCurveTo(s * 0.42, -s * 0.05, s * 0.30, s * 0.32);
      ctx.quadraticCurveTo(s * 0.16, s * 0.55, 0, s * 0.55);
      ctx.quadraticCurveTo(-s * 0.16, s * 0.55, -s * 0.30, s * 0.32);
      ctx.quadraticCurveTo(-s * 0.42, -s * 0.05, 0, -s * 0.55);
      ctx.fill();
      ctx.fillStyle = '#fff3b0';
      ctx.beginPath(); ctx.ellipse(0, s * 0.28, s * 0.13, s * 0.22, 0, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'bubble': {
      ctx.strokeStyle = '#6fd3ff'; ctx.lineWidth = s * 0.09;
      ctx.fillStyle = 'rgba(111,211,255,0.25)';
      ctx.beginPath(); ctx.arc(0, 0, s * 0.42, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath(); ctx.ellipse(-s * 0.16, -s * 0.18, s * 0.11, s * 0.06, -0.7, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'peel': {
      ctx.fillStyle = '#ffe14d';
      for (const a of [-0.75, 0, 0.75]) {
        ctx.save(); ctx.rotate(a);
        ctx.beginPath(); ctx.ellipse(0, -s * 0.2, s * 0.13, s * 0.34, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#7ac74f';
      ctx.fillRect(-s * 0.05, -s * 0.42, s * 0.1, s * 0.18);
      break;
    }
    case 'magnet': {
      ctx.strokeStyle = '#ff5d8f'; ctx.lineWidth = s * 0.22; ctx.lineCap = 'butt';
      ctx.beginPath(); ctx.arc(0, -s * 0.02, s * 0.30, Math.PI, 0); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-s * 0.30, -s * 0.02); ctx.lineTo(-s * 0.30, s * 0.34); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(s * 0.30, -s * 0.02); ctx.lineTo(s * 0.30, s * 0.34); ctx.stroke();
      ctx.fillStyle = '#f2f2f2';
      ctx.fillRect(-s * 0.41, s * 0.22, s * 0.22, s * 0.16);
      ctx.fillRect(s * 0.19, s * 0.22, s * 0.22, s * 0.16);
      break;
    }
    case 'horn': {
      ctx.fillStyle = '#9dffb0';
      ctx.beginPath();
      ctx.moveTo(-s * 0.38, -s * 0.12); ctx.lineTo(s * 0.28, -s * 0.42);
      ctx.lineTo(s * 0.28, s * 0.42); ctx.lineTo(-s * 0.38, s * 0.12);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#2e6b1e';
      ctx.beginPath(); ctx.ellipse(s * 0.28, 0, s * 0.10, s * 0.42, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#d8ffd8'; ctx.lineWidth = s * 0.07;
      for (const r of [0.18, 0.30]) {
        ctx.beginPath(); ctx.arc(s * 0.30, 0, s * r, -0.9, 0.9); ctx.stroke();
      }
      break;
    }
    default: break;
  }
  ctx.restore();
}

// The always-on race HUD. Lap and position are deliberately huge: they must
// stay readable when the whole frame is shrunk to a thumbnail.
export function drawHud(ctx, state, track) {
  const player = state.player;

  // Top-left: lap counter + timers.
  panel(ctx, 18, 16, 300, 118);
  bigLabel(ctx, `LAP ${Math.min(player.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, 36, 72, 52, '#ffd98a');
  ctx.font = '700 21px Trebuchet MS, sans-serif'; ctx.textAlign = 'left';
  ctx.fillStyle = '#ffe9c9';
  ctx.fillText(`TIME  ${formatTime(state.raceTime)}`, 38, 104);
  ctx.fillStyle = '#cdbcf0';
  ctx.fillText(`BEST  ${formatTime(state.bestLap)}`, 178, 104);

  // Top-right: live position, enormous.
  panel(ctx, VIEW_W - 318, 16, 300, 118);
  const ordinal = ORDINALS[state.playerPosition - 1];
  bigLabel(ctx, ordinal, VIEW_W - 168, 92, 76,
    state.playerPosition === 1 ? '#ffd23f' : '#fff3d6', 'center');
  ctx.font = '800 19px Trebuchet MS, sans-serif'; ctx.textAlign = 'center';
  ctx.fillStyle = '#cdbcf0';
  ctx.fillText(`of 8  ·  ${state.difficultyName}`, VIEW_W - 168, 120);

  // Left-middle: held item slot.
  const slotX = 18, slotY = 150, slotS = 122;
  panel(ctx, slotX, slotY, slotS, slotS + 34);
  ctx.font = '800 15px Trebuchet MS, sans-serif'; ctx.textAlign = 'center';
  ctx.fillStyle = '#cdbcf0';
  ctx.fillText('ITEM · SPACE', slotX + slotS / 2, slotY + 22);
  if (state.heldItem) {
    const flash = state.time - state.itemFlashAt < 0.45;
    ctx.fillStyle = flash ? 'rgba(255,210,63,0.4)' : 'rgba(255,255,255,0.08)';
    ctx.beginPath(); ctx.roundRect(slotX + 10, slotY + 30, slotS - 20, slotS - 26, 12); ctx.fill();
    drawItemIcon(ctx, state.heldItem, slotX + slotS / 2, slotY + 30 + (slotS - 26) / 2, 62);
    ctx.font = '900 14px Trebuchet MS, sans-serif';
    ctx.fillStyle = ITEM_DEFS[state.heldItem].colour;
    ctx.fillText(ITEM_DEFS[state.heldItem].name.toUpperCase(), slotX + slotS / 2, slotY + slotS + 24);
  } else {
    ctx.strokeStyle = 'rgba(205,188,240,0.5)'; ctx.lineWidth = 2; ctx.setLineDash([7, 6]);
    ctx.beginPath(); ctx.roundRect(slotX + 10, slotY + 30, slotS - 20, slotS - 26, 12); ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = '700 15px Trebuchet MS, sans-serif'; ctx.fillStyle = '#cdbcf0';
    ctx.fillText('grab a box!', slotX + slotS / 2, slotY + 74);
  }

  // Coins under the item slot.
  panel(ctx, 18, 318, 150, 46, 12);
  ctx.fillStyle = '#ffd23f';
  ctx.beginPath(); ctx.ellipse(48, 341, 11, 14, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#b97d10'; ctx.lineWidth = 2; ctx.stroke();
  bigLabel(ctx, `× ${state.coins}`, 70, 354, 28, '#ffe9c9');

  // Bottom-right: speedometer arc.
  const speedKmh = Math.round((player.speed / 9200) * 148);
  const cx = VIEW_W - 128, cy = VIEW_H - 108, r = 86;
  panel(ctx, cx - 104, cy - 104, 208, 196, 18);
  ctx.lineWidth = 13; ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(205,188,240,0.28)';
  ctx.beginPath(); ctx.arc(cx, cy, r - 16, Math.PI * 0.78, Math.PI * 2.22); ctx.stroke();
  const frac = clamp(player.speed / 12400, 0, 1);
  ctx.strokeStyle = player.boostTimer > 0 ? '#ff8a3d' : '#2fd4c4';
  ctx.beginPath(); ctx.arc(cx, cy, r - 16, Math.PI * 0.78, Math.PI * (0.78 + 1.44 * frac)); ctx.stroke();
  bigLabel(ctx, `${speedKmh}`, cx, cy + 16, 52, '#fff3d6', 'center');
  ctx.font = '800 17px Trebuchet MS, sans-serif'; ctx.textAlign = 'center';
  ctx.fillStyle = '#cdbcf0';
  ctx.fillText('km/h', cx, cy + 42);
  if (state.drifting) {
    bigLabel(ctx, state.driftCharge > 1.5 ? 'DRIFT BOOST!!' : state.driftCharge > 0.65 ? 'DRIFT BOOST!' : 'DRIFTING',
      cx, cy - 58, 24, state.driftCharge > 0.65 ? '#ffb35c' : '#9adfff', 'center');
  } else if (player.boostTimer > 0) {
    bigLabel(ctx, 'BOOST!', cx, cy - 58, 26, '#ff8a3d', 'center');
  }

  drawMinimap(ctx, state, track);

  // Centre message banner (item use, lap calls, shortcut note).
  if (state.message && state.time < state.messageUntil) {
    const alpha = clamp((state.messageUntil - state.time) / 0.4, 0, 1);
    ctx.globalAlpha = alpha;
    bigLabel(ctx, state.message, VIEW_W / 2, 196, 46, '#ffd98a', 'center');
    ctx.globalAlpha = 1;
  }
  if (state.onShortcut) {
    bigLabel(ctx, 'PIER SHORTCUT!', VIEW_W / 2, VIEW_H - 168, 30, '#9dffb0', 'center');
  }
}

// Minimap: circuit outline with a dot per kart; you are the big orange ring.
export function drawMinimap(ctx, state, track) {
  const mx = VIEW_W - 252, my = 150, mw = 234, mh = 196;
  panel(ctx, mx, my, mw, mh, 16);
  ctx.font = '800 15px Trebuchet MS, sans-serif'; ctx.textAlign = 'left';
  ctx.fillStyle = '#cdbcf0';
  ctx.fillText('LANTERN REEF', mx + 14, my + 24);
  const px = (f) => mx + 16 + f * (mw - 32);
  const py = (f) => my + 34 + f * (mh - 48);
  // Track ribbon.
  ctx.lineJoin = 'round';
  for (const [width, colour] of [[13, 'rgba(20,12,36,0.85)'], [8, '#8f86a8']]) {
    ctx.strokeStyle = colour; ctx.lineWidth = width;
    ctx.beginPath();
    for (let i = 0; i <= 60; i++) {
      const [fx, fy] = minimapPoint(i / 60);
      if (i === 0) ctx.moveTo(px(fx), py(fy)); else ctx.lineTo(px(fx), py(fy));
    }
    ctx.closePath(); ctx.stroke();
  }
  // Start/finish tick.
  const [sx, sy] = minimapPoint(0);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(px(sx) - 2, py(sy) - 8, 4, 16);
  // Rivals, then you on top.
  for (const rival of state.rivals) {
    const [fx, fy] = minimapPoint(rival.z / track.trackLength);
    ctx.fillStyle = rival.def.body;
    ctx.beginPath(); ctx.arc(px(fx), py(fy), 6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#1c1233'; ctx.lineWidth = 1.6; ctx.stroke();
  }
  const [fx, fy] = minimapPoint(state.player.z / track.trackLength);
  ctx.fillStyle = '#ff7a2f';
  ctx.beginPath(); ctx.arc(px(fx), py(fy), 9, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.stroke();
}

// Countdown: three red lanterns, then GO. `count` is 3,2,1 or 0 for GO.
export function drawCountdown(ctx, count) {
  for (let i = 0; i < 3; i++) {
    const cx = VIEW_W / 2 + (i - 1) * 92, cy = 116;
    const lit = count > 0 && i >= 3 - count;
    const go = count === 0;
    ctx.fillStyle = 'rgba(26,15,46,0.8)';
    ctx.beginPath(); ctx.arc(cx, cy, 40, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = go ? '#51e07a' : lit ? '#ff4757' : 'rgba(255,255,255,0.18)';
    ctx.beginPath(); ctx.arc(cx, cy, 31, 0, Math.PI * 2); ctx.fill();
    if (lit || go) {
      const halo = ctx.createRadialGradient(cx, cy, 4, cx, cy, 72);
      halo.addColorStop(0, go ? 'rgba(81,224,122,0.5)' : 'rgba(255,71,87,0.5)');
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo;
      ctx.beginPath(); ctx.arc(cx, cy, 72, 0, Math.PI * 2); ctx.fill();
    }
  }
  bigLabel(ctx, count === 0 ? 'GO!' : `${count}`, VIEW_W / 2, 312, 76,
    count === 0 ? '#51e07a' : '#fff3d6', 'center');
}

// Title screen over the live grid scene.
export function drawTitle(ctx, state) {
  ctx.fillStyle = 'rgba(20,10,40,0.42)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  bigLabel(ctx, 'EMBERWHEEL', VIEW_W / 2, 168, 96, '#ffd98a', 'center');
  bigLabel(ctx, 'GRAND PRIX', VIEW_W / 2, 252, 96, '#ff8a3d', 'center');
  ctx.font = '800 27px Trebuchet MS, sans-serif'; ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9c9';
  ctx.fillText('Lantern Reef Circuit · 3 laps · 8 karts · drift for boost, grab item boxes', VIEW_W / 2, 298);

  // Difficulty buttons (clickable; main.js hit-tests the same rectangles).
  const labels = ['1 · CRUISE', '2 · RACER', '3 · GRAND PRIX'];
  labels.forEach((label, i) => {
    const bx = VIEW_W / 2 - 330 + i * 228, by = 336, bw = 204, bh = 58;
    const active = state.difficultyIndex === i;
    ctx.fillStyle = active ? '#ff7a2f' : 'rgba(26,15,46,0.85)';
    ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 14); ctx.fill();
    ctx.strokeStyle = active ? '#ffd98a' : 'rgba(255,183,92,0.5)'; ctx.lineWidth = 3; ctx.stroke();
    ctx.font = '900 23px Trebuchet MS, sans-serif';
    ctx.fillStyle = active ? '#2c1e52' : '#ffe9c9';
    ctx.fillText(label, bx + bw / 2, by + 38);
  });

  const pulse = 0.72 + Math.sin(state.time * 4) * 0.28;
  ctx.globalAlpha = pulse;
  bigLabel(ctx, 'PRESS ENTER OR CLICK TO RACE', VIEW_W / 2, 472, 40, '#ffffff', 'center');
  ctx.globalAlpha = 1;
  ctx.font = '700 22px Trebuchet MS, sans-serif';
  ctx.fillStyle = '#e6d9ff';
  ctx.fillText('WASD / arrows drive · SHIFT drift (release for boost) · SPACE item · P pause · M mute', VIEW_W / 2, 516);
  ctx.fillText('Tip: the wooden pier outside the harbour bend is a risky shortcut.', VIEW_W / 2, 550);
}

// Results board once you cross the line on lap 3.
export function drawResults(ctx, state, order) {
  ctx.fillStyle = 'rgba(20,10,40,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, VIEW_W / 2 - 320, 84, 640, 520, 22);
  const place = state.finalPosition;
  bigLabel(ctx, place === 1 ? 'YOU WIN!' : `FINISHED ${ORDINALS[place - 1]}`, VIEW_W / 2, 168, 64,
    place === 1 ? '#ffd23f' : '#fff3d6', 'center');
  ctx.font = '800 24px Trebuchet MS, sans-serif'; ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9c9';
  ctx.fillText(`Your time ${formatTime(state.finishTime)} · best lap ${formatTime(state.bestLap)} · coins × ${state.coins}`,
    VIEW_W / 2, 208);
  order.forEach((racer, i) => {
    const y = 258 + i * 40;
    const isYou = racer.isPlayer;
    if (isYou) {
      ctx.fillStyle = 'rgba(255,122,47,0.28)';
      ctx.beginPath(); ctx.roundRect(VIEW_W / 2 - 280, y - 28, 560, 36, 10); ctx.fill();
    }
    ctx.fillStyle = racer.def.body;
    ctx.beginPath(); ctx.arc(VIEW_W / 2 - 238, y - 9, 12, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#1c1233'; ctx.lineWidth = 2; ctx.stroke();
    ctx.font = '900 24px Trebuchet MS, sans-serif'; ctx.textAlign = 'left';
    ctx.fillStyle = isYou ? '#ffd98a' : '#f2e9ff';
    ctx.fillText(`${ORDINALS[i]}   ${racer.def.name}`, VIEW_W / 2 - 210, y);
    ctx.textAlign = 'right';
    ctx.fillText(racer.finished ? formatTime(racer.finishTime) : 'racing…', VIEW_W / 2 + 258, y);
  });
  const pulse = 0.72 + Math.sin(state.time * 4) * 0.28;
  ctx.globalAlpha = pulse;
  bigLabel(ctx, 'ENTER / CLICK — RACE AGAIN', VIEW_W / 2, 578, 30, '#ffffff', 'center');
  ctx.globalAlpha = 1;
}

export function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(20,10,40,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  bigLabel(ctx, 'PAUSED', VIEW_W / 2, 330, 84, '#fff3d6', 'center');
  ctx.font = '700 25px Trebuchet MS, sans-serif'; ctx.textAlign = 'center';
  ctx.fillStyle = '#e6d9ff';
  ctx.fillText('P or ESC to resume · R to restart the race', VIEW_W / 2, 382);
}
