// main.js — Emberwheel Grand Prix game loop and state machine.
// States: title → countdown → racing → finished (plus pause). Also hosts the
// deterministic ?shot=grid|race|drift|finish scenes used for screenshots:
// each one arranges a real race state, then renders it with the normal HUD.

import { buildTrack, segmentAt, TOTAL_LAPS, SEGMENT_LENGTH } from './track.js';
import { RACER_DEFS, makeRacer, gridPlacement, driveRival, raceOrder, positionOf } from './karts.js';
import { collectPickups, useHeldItem, updateHazards } from './items.js';
import { drivePlayer, collideWithRivals } from './physics.js';
import { drawScene, spawnParticles, VIEW_W, VIEW_H } from './render.js';
import { drawHud, drawCountdown, drawTitle, drawResults, drawPaused } from './hud.js';
import { KartAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const track = buildTrack();
const audio = new KartAudio();

const DIFFICULTIES = [
  { name: 'CRUISE', factor: 0.90 },
  { name: 'RACER', factor: 0.99 },
  { name: 'GRAND PRIX', factor: 1.07 },
];

const state = {
  phase: 'title',            // title | countdown | racing | finished
  paused: false,
  time: 0,                   // wall-clock for animation
  raceTime: 0,
  countdown: 3.6,
  lastCountBeep: 4,
  difficultyIndex: 1,
  difficultyName: DIFFICULTIES[1].name,
  player: null, rivals: [], racers: [],
  playerPosition: 8,
  heldItem: null, itemFlashAt: -9,
  coins: 0, magnetTimer: 0,
  hazards: [], particles: [],
  drifting: false, driftCharge: 0, driftDirection: 1,
  mouseSteer: null, onShortcut: false,
  message: '', messageUntil: 0,
  skyOffset: 0, hillOffset: 0,
  lapStartedAt: 0, bestLap: Infinity, lastLapTime: 0,
  finishTime: 0, finalPosition: 8,
  playerScreen: { x: VIEW_W / 2, y: VIEW_H - 58 },
  shotMode: null,
};

const input = { up: false, down: false, left: false, right: false, drift: false };

function showMessage(text, seconds = 2.0) {
  state.message = text;
  state.messageUntil = state.time + seconds;
}

// Put every kart back on the grid and clear the race bookkeeping.
function resetRace() {
  state.racers = RACER_DEFS.map((_, slot) => {
    // You (defs[0], ember orange) start last; rivals fill the front slots.
    const def = slot === 7 ? RACER_DEFS[0] : RACER_DEFS[slot + 1];
    const racer = makeRacer(def, slot);
    const place = gridPlacement(slot, track.trackLength);
    racer.z = place.z; racer.x = place.x; racer.progress = place.progress;
    return racer;
  });
  state.player = state.racers[7];
  state.rivals = state.racers.slice(0, 7);
  state.playerPosition = 8;
  state.raceTime = 0; state.lapStartedAt = 0;
  state.bestLap = Infinity; state.lastLapTime = 0;
  state.heldItem = null; state.coins = 0; state.magnetTimer = 0;
  state.hazards = []; state.particles = [];
  state.drifting = false; state.driftCharge = 0;
  state.finishTime = 0; state.finalPosition = 8;
  for (const seg of track.segments) {
    for (const box of seg.itemBoxes) box.taken = false;
    for (const coin of seg.coins) coin.taken = false;
  }
}

function startCountdown() {
  resetRace();
  state.phase = 'countdown';
  state.countdown = 3.6;
  state.lastCountBeep = 4;
  state.paused = false;
}

// ------------------------------------------------------------------- input
const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ShiftLeft: 'drift', ShiftRight: 'drift',
};

window.addEventListener('keydown', (event) => {
  audio.unlock();
  if (KEYMAP[event.code]) { input[KEYMAP[event.code]] = true; event.preventDefault(); }
  if (event.code === 'Space') { event.preventDefault(); tryUseItem(); }
  if (event.code === 'Enter') advancePhase();
  if (event.code === 'KeyP' || event.code === 'Escape') {
    if (state.phase === 'racing' || state.phase === 'countdown') state.paused = !state.paused;
  }
  if (event.code === 'KeyR' && (state.phase === 'racing' || state.paused)) startCountdown();
  if (event.code === 'KeyM') showMessage(audio.toggleMute() ? 'SOUND OFF' : 'SOUND ON', 1.2);
  if (state.phase === 'title' && ['Digit1', 'Digit2', 'Digit3'].includes(event.code)) {
    setDifficulty(Number(event.code.slice(-1)) - 1);
  }
});
window.addEventListener('keyup', (event) => {
  if (KEYMAP[event.code]) input[KEYMAP[event.code]] = false;
});

canvas.addEventListener('pointermove', (event) => {
  const rect = canvas.getBoundingClientRect();
  const fx = (event.clientX - rect.left) / rect.width;
  state.mouseSteer = Math.max(-1, Math.min(1, (fx - 0.5) * 2.4));
  if (Math.abs(state.mouseSteer) < 0.14) state.mouseSteer = 0;
});
canvas.addEventListener('pointerleave', () => { state.mouseSteer = null; });
canvas.addEventListener('pointerdown', (event) => {
  audio.unlock();
  const rect = canvas.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width) * VIEW_W;
  const y = ((event.clientY - rect.top) / rect.height) * VIEW_H;
  if (state.phase === 'title') {
    for (let i = 0; i < 3; i++) {
      const bx = VIEW_W / 2 - 330 + i * 228;
      if (x >= bx && x <= bx + 204 && y >= 336 && y <= 394) { setDifficulty(i); return; }
    }
    startCountdown();
  } else if (state.phase === 'finished') {
    startCountdown();
  } else if (state.phase === 'racing') {
    input.up = true;   // hold the mouse to accelerate
  }
});
window.addEventListener('pointerup', () => { if (state.phase === 'racing') input.up = false; });

function setDifficulty(index) {
  state.difficultyIndex = index;
  state.difficultyName = DIFFICULTIES[index].name;
}

function advancePhase() {
  if (state.phase === 'title' || state.phase === 'finished') startCountdown();
}

function tryUseItem() {
  if (state.phase !== 'racing' || state.paused) return;
  const held = state.heldItem;
  const message = useHeldItem(state, state.player, state.rivals, state.hazards);
  if (!message) return;
  showMessage(message, 1.8);
  if (held === 'emberBoost') audio.boost();
  else if (held === 'bubbleShield') audio.shield();
  else if (held === 'gustHorn') audio.horn();
  else if (held === 'lanternMagnet') audio.pickup();
  else audio.coin();
}

// ------------------------------------------------------------------ update
function syncPlayerZ() {
  const p = state.player;
  p.z = ((p.progress % track.trackLength) + track.trackLength) % track.trackLength;
}

function updateRacing(dt) {
  const player = state.player;
  state.raceTime += dt;
  if (state.magnetTimer > 0) state.magnetTimer -= dt;

  const segment = segmentAt(track.segments, player.z);
  const prevProgress = player.progress;
  const events = drivePlayer(player, state, input, dt, segment);
  syncPlayerZ();

  // Lap bookkeeping: crossing a multiple of the track length after the
  // opening run to the line completes a lap.
  const prevLapIndex = Math.floor(prevProgress / track.trackLength);
  const lapIndex = Math.floor(player.progress / track.trackLength);
  if (lapIndex > prevLapIndex && prevProgress > 0) {
    const lapTime = state.raceTime - state.lapStartedAt;
    if (player.lap >= 1 && lapTime > 5) {
      state.lastLapTime = lapTime;
      state.bestLap = Math.min(state.bestLap, lapTime);
    }
    player.lap += 1;
    state.lapStartedAt = state.raceTime;
    if (player.lap > TOTAL_LAPS) {
      finishRace();
    } else {
      showMessage(player.lap === TOTAL_LAPS ? 'FINAL LAP!' : `LAP ${player.lap}`, 2.2);
      audio.lapChime();
    }
  }

  // Rivals.
  for (const rival of state.rivals) {
    driveRival(rival, dt, {
      segments: track.segments, segmentAt, player,
      difficulty: DIFFICULTIES[state.difficultyIndex].factor,
      raceTime: state.raceTime, trackLength: track.trackLength,
    });
    const rivalLap = Math.floor(Math.max(0, rival.progress) / track.trackLength) + 1;
    rival.lap = rivalLap;
    if (!rival.finished && rival.progress >= TOTAL_LAPS * track.trackLength) {
      rival.finished = true;
      rival.finishTime = state.raceTime;
    }
  }
  state.playerPosition = positionOf(state.racers, player);

  // Pickups, contact, hazards.
  for (const event of collectPickups(state, segment, player, state.time)) {
    if (event.type === 'itemBox') { audio.pickup(); showMessage('ITEM BOX!', 1.1); }
    if (event.type === 'coin') audio.coin();
  }
  for (const event of collideWithRivals(player, state.rivals)) {
    if (event.type === 'playerSpun') { audio.hit(); showMessage('SPUN OUT!', 1.6); }
    if (event.type === 'rivalSpun') { audio.hit(); showMessage(`${event.rival.def.name} SPUN!`, 1.6); }
  }
  const hazardResult = updateHazards(state.hazards, state.racers, dt);
  state.hazards = hazardResult.hazards;
  for (const event of hazardResult.events) {
    if (event.racer.isPlayer) { audio.slip(); showMessage('PEEL SLIP!', 1.6); }
    else showMessage(`${event.racer.def.name} SLIPPED!`, 1.6);
  }

  // Drift / boost feedback: sparks at the rear tyres, exhaust particles.
  const { x: px, y: py } = state.playerScreen;
  if (state.drifting && events.driftTier !== undefined) {
    const colours = events.driftTier === 2 ? ['#ffb35c', '#ff8a3d', '#fff3b0']
      : events.driftTier === 1 ? ['#6fd3ff', '#bdeaff', '#ffffff'] : ['#cfd6e4', '#ffffff'];
    spawnParticles(state, px - 118, py - 12, 3, colours, 190, 0.45, 4.5, 500);
    spawnParticles(state, px + 118, py - 12, 3, colours, 190, 0.45, 4.5, 500);
  }
  if (events.releasedBoost) { audio.driftRelease(events.releasedBoost); audio.boost(); }
  if (events.offRoad && player.speed > 2400) {
    spawnParticles(state, px, py - 6, 2, ['#d9a066', '#b97d4f'], 150, 0.6, 5, 420);
  }
  if (player.boostTimer > 0) {
    spawnParticles(state, px, py - 26, 2, ['#ffb35c', '#ff7a2f'], 120, 0.35, 5, -60);
  }

  // Parallax backdrop drift with the bends.
  const speedPercent = player.speed / 9200;
  state.skyOffset += segment.curve * speedPercent * dt * 900;
  state.hillOffset += segment.curve * speedPercent * dt * 1600;
  audio.setEngine(speedPercent, state.drifting, player.boostTimer > 0);
}

function finishRace() {
  const player = state.player;
  player.finished = true;
  state.finishTime = state.raceTime;
  player.finishTime = state.raceTime;
  state.finalPosition = positionOf(state.racers, player);
  state.phase = 'finished';
  audio.fanfare();
  audio.silenceEngine();
  spawnParticles(state, VIEW_W / 2, 240, 130,
    ['#ffd23f', '#ff5d8f', '#2fd4c4', '#ff7a2f', '#f2f2f2'], 430, 1.9, 5.5, 520);
}

function update(dt) {
  state.time += dt;
  if (state.paused) return;
  if (state.phase === 'countdown') {
    state.countdown -= dt;
    const count = Math.ceil(state.countdown - 0.6);
    if (count >= 0 && count < state.lastCountBeep) {
      state.lastCountBeep = count;
      audio.countBeep(count === 0);
      if (count === 0) showMessage('GO!', 1.0);
    }
    // Karts rev on the grid; rivals creep as the lights drop.
    if (state.countdown <= 0.6) {
      state.phase = 'racing';
      state.raceTime = 0;
      state.lapStartedAt = 0;
    }
  } else if (state.phase === 'racing' || state.phase === 'finished') {
    if (state.phase === 'racing') updateRacing(dt);
    else {
      // Victory roll: keep cruising slowly behind the results board.
      state.player.speed = Math.max(2400, state.player.speed - 1800 * dt);
      state.player.progress += state.player.speed * dt;
      syncPlayerZ();
      for (const rival of state.rivals) {
        driveRival(rival, dt, {
          segments: track.segments, segmentAt, player: state.player,
          difficulty: DIFFICULTIES[state.difficultyIndex].factor,
          raceTime: state.raceTime, trackLength: track.trackLength,
        });
      }
    }
  }
}

// ------------------------------------------------------- screenshot scenes
// ?shot=grid|race|drift|finish arranges a genuine race state (real karts,
// real HUD, real track) and holds it still for a deterministic screenshot.
function placeRacer(racer, progress, x, speed) {
  racer.progress = progress;
  racer.x = x;
  racer.speed = speed;
  racer.z = ((progress % track.trackLength) + track.trackLength) % track.trackLength;
  racer.wobble = racer.gridSlot * 2.4;
}

function setupShot(mode) {
  resetRace();
  state.shotMode = mode;
  state.phase = 'racing';
  const L = track.trackLength;
  const player = state.player;

  if (mode === 'grid') {
    state.phase = 'countdown';
    state.countdown = 2.6;               // shows "2" with two red lanterns
    state.player.x = 0.22;               // camera offset reveals both grid columns
    state.raceTime = 0;
    state.playerPosition = 8;
    return;
  }
  if (mode === 'race') {
    // Lap 2, running 3rd, chasing two rivals toward an item-box row.
    const base = L + 316 * SEGMENT_LENGTH;      // just before boxes at seg 326
    placeRacer(player, base, -0.18, 8600);
    player.lap = 2;
    placeRacer(state.rivals[0], base + 2100, 0.34, 8800);
    placeRacer(state.rivals[3], base + 3900, -0.42, 9000);
    state.rivals.forEach((r, i) => { if (i !== 0 && i !== 3) placeRacer(r, base - 3200 - i * 2600, [-0.5, 0.45, -0.2, 0.6, -0.62][i % 5], 8200); });
    state.heldItem = 'emberBoost';
    state.coins = 7;
    state.raceTime = 41.6; state.bestLap = 38.4;
    showMessage('ITEM BOX AHEAD!', 99);
  } else if (mode === 'drift') {
    // Lap 2, 2nd place, mid-drift with orange sparks around a bend.
    const base = L + 214 * SEGMENT_LENGTH;      // boxes at seg 222 ahead
    placeRacer(player, base, 0.30, 8900);
    player.lap = 2;
    player.steerVisual = 0.9;
    player.driftAngle = 0.58;
    state.drifting = true; state.driftCharge = 1.8; state.driftDirection = 1;
    placeRacer(state.rivals[4], base + 2500, -0.36, 8700);
    state.rivals.forEach((r, i) => { if (i !== 4) placeRacer(r, base - 3600 - i * 2800, [0.5, -0.45, 0.15, -0.6, 0, 0.62, -0.25][i], 8100); });
    state.heldItem = 'gustHorn';
    state.coins = 12;
    state.raceTime = 47.2; state.bestLap = 39.1;
    // Pre-seed drift sparks so the still frame shows them.
    for (let i = 0; i < 80; i++) {
      spawnParticles(state, VIEW_W / 2 - 170 + Math.random() * 340, VIEW_H - 84 + Math.random() * 40,
        1, ['#ffb35c', '#ff8a3d', '#fff3b0', '#6fd3ff'], 60, 99, 6, 0);
    }
    for (const p of state.particles) { p.vx *= 0.2; p.vy = -Math.random() * 46; }
  } else if (mode === 'finish') {
    // Final lap, leading, finish arch dead ahead with confetti falling.
    const base = 3 * L - 3400;
    placeRacer(player, base, 0.05, 9050);
    player.lap = 3;
    player.boostTimer = 1.4;
    placeRacer(state.rivals[1], base - 1750, -0.55, 8900);
    placeRacer(state.rivals[5], base - 2900, 0.58, 8800);
    state.rivals.forEach((r, i) => { if (i !== 1 && i !== 5) placeRacer(r, base - 5200 - i * 3000, [-0.4, 0.5, -0.15, 0.65, -0.6][i % 5], 8300); });
    state.heldItem = 'bubbleShield';
    player.shieldTimer = 9;
    state.coins = 18;
    state.raceTime = 96.8; state.bestLap = 36.9;
    showMessage('FINAL LAP!', 99);
    for (let i = 0; i < 90; i++) {
      spawnParticles(state, Math.random() * VIEW_W, 90 + Math.random() * 330,
        1, ['#ffd23f', '#ff5d8f', '#2fd4c4', '#ff7a2f', '#f2f2f2'], 30, 99, 4.6, 0);
    }
    for (const p of state.particles) { p.vx *= 0.3; p.vy = 26 + Math.random() * 40; }
  }
  state.playerPosition = positionOf(state.racers, player);
  syncPlayerZ();
}

// -------------------------------------------------------------------- loop
function render(dt) {
  drawScene(ctx, state, track, dt);
  if (state.phase === 'title') {
    drawHud(ctx, state, track);
    drawTitle(ctx, state);
  } else {
    drawHud(ctx, state, track);
    if (state.phase === 'countdown') {
      drawCountdown(ctx, Math.max(0, Math.ceil(state.countdown - 0.6)));
    }
    if (state.phase === 'finished') drawResults(ctx, state, raceOrder(state.racers));
    if (state.paused) drawPaused(ctx);
  }
}

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
resetRace();
if (shot && ['grid', 'race', 'drift', 'finish'].includes(shot)) {
  // Fill the viewport exactly so screenshots are the game frame itself.
  document.body.style.display = 'block';
  const stage = document.getElementById('stage');
  stage.style.width = '100vw'; stage.style.padding = '0';
  document.getElementById('touch-note').style.display = 'none';
  canvas.style.borderRadius = '0'; canvas.style.boxShadow = 'none';
  setupShot(shot);
  // Hold the arranged state perfectly still; just repaint the same frame.
  state.time = 12.5;
  if (shot === 'grid') state.message = '';
  render(0);
  window.__shotReady = true;
} else {
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    render(dt);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
