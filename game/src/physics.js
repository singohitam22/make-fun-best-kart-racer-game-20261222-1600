// physics.js — how your kart moves: throttle, steering, drifting with a
// charged boost on release, sand slow-down, the pier shortcut, kart-to-kart
// contact and peel slips. Rivals use the simpler model in karts.js.

import { MAX_SPEED, BOOST_SPEED } from './karts.js';
import { onPier } from './track.js';

export const PLAYER_PHYSICS = {
  acceleration: 4600,       // world units / s^2 up to top speed
  braking: 9000,
  naturalDecel: 2600,
  offRoadDecel: 8200,
  offRoadLimit: 3100,       // sand caps your speed hard
  centrifugal: 0.31,        // bends push the kart outward
  steerRate: 2.05,          // x-units per second at full lock, full speed
};

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Advance the player one step. `input` = { up, down, left, right, drift }.
// Returns event flags for sound/particles: { driftTier, releasedBoost, ... }
export function drivePlayer(player, state, input, dt, segment) {
  const P = PLAYER_PHYSICS;
  const events = {};
  const speedPercent = player.speed / MAX_SPEED;
  const boosting = player.boostTimer > 0;
  if (boosting) player.boostTimer -= dt;
  if (player.shieldTimer > 0) player.shieldTimer -= dt;
  if (player.spinCooldown > 0) player.spinCooldown -= dt;

  if (player.spinTimer > 0) {
    player.spinTimer -= dt;
    player.speed = Math.max(0, player.speed - 7000 * dt);
    player.driftAngle += dt * 14;               // full spin-out twirl
    if (player.spinTimer <= 0) player.driftAngle = 0;
    player.progress += player.speed * dt;
    return events;
  }

  // Steering: sharper with speed, mouse position can blend in via state.
  let steer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (state.mouseSteer !== null && steer === 0) steer = state.mouseSteer;
  player.steerVisual += (steer - player.steerVisual) * Math.min(1, dt * 10);

  // Drift: hold SHIFT while steering at speed. The kart yaws, turns harder,
  // and charges a boost — blue sparks, then orange — released on letting go.
  const wantDrift = input.drift && steer !== 0 && player.speed > MAX_SPEED * 0.42;
  if (wantDrift) {
    if (!state.drifting) { state.drifting = true; state.driftCharge = 0; state.driftDirection = Math.sign(steer); }
    state.driftCharge += dt;
    player.driftAngle += ((state.driftDirection * 0.62) - player.driftAngle) * Math.min(1, dt * 7);
    events.driftTier = state.driftCharge > 1.5 ? 2 : state.driftCharge > 0.65 ? 1 : 0;
  } else if (state.drifting) {
    state.drifting = false;
    if (state.driftCharge > 1.5) { player.boostTimer = Math.max(player.boostTimer, 1.5); events.releasedBoost = 2; }
    else if (state.driftCharge > 0.65) { player.boostTimer = Math.max(player.boostTimer, 0.8); events.releasedBoost = 1; }
    state.driftCharge = 0;
    player.driftAngle *= 0.4;
  } else {
    player.driftAngle *= Math.max(0, 1 - dt * 8);
  }

  const turnBoost = state.drifting ? 1.55 : 1;
  const dx = dt * P.steerRate * speedPercent * turnBoost;
  player.x += steer * dx;
  // Centrifugal push: the bend throws you to the outside.
  player.x -= dx * speedPercent * segment.curve * P.centrifugal * (state.drifting ? 0.55 : 1);
  player.x = clamp(player.x, -2.35, 2.35);

  // Throttle / brake / coast, capped by boost, sand or the pier shortcut.
  const onRoad = Math.abs(player.x) <= 1;
  const onShortcut = onPier(segment.index, player.x);
  state.onShortcut = onShortcut;
  let topSpeed = boosting ? BOOST_SPEED : MAX_SPEED;
  if (!onRoad && !onShortcut) topSpeed = Math.min(topSpeed, P.offRoadLimit);
  if (input.up) player.speed += P.acceleration * dt * (boosting ? 1.5 : 1);
  else if (input.down) player.speed -= P.braking * dt;
  else player.speed -= P.naturalDecel * dt;
  if (!onRoad && !onShortcut && player.speed > P.offRoadLimit) {
    player.speed -= P.offRoadDecel * dt;
    events.offRoad = true;
  }
  player.speed = clamp(player.speed, 0, topSpeed);
  // The pier cuts the harbour bend: same speed carries you further.
  player.progress += player.speed * dt * (onShortcut ? 1.32 : 1);
  events.boosting = boosting;
  events.speedPercent = player.speed / MAX_SPEED;
  return events;
}

// Kart-to-kart contact: overlapping a rival at speed spins one of you out —
// unless you are shielded or boosting, in which case they spin instead.
export function collideWithRivals(player, rivals) {
  const events = [];
  for (const rival of rivals) {
    const dz = rival.progress - player.progress;
    if (Math.abs(dz) > 620 || Math.abs(rival.x - player.x) > 0.46) continue;
    if (player.boostTimer > 0 || player.shieldTimer > 0) {
      if (rival.spinCooldown <= 0 && rival.spinTimer <= 0) {
        rival.spinTimer = 1.05; rival.spinCooldown = 2.4;
        if (player.shieldTimer > 0 && player.boostTimer <= 0) player.shieldTimer = 0;
        events.push({ type: 'rivalSpun', rival });
      }
    } else if (player.spinCooldown <= 0 && player.spinTimer <= 0 && player.speed > 2600) {
      player.spinTimer = 1.05; player.spinCooldown = 2.4;
      player.speed *= 0.35;
      events.push({ type: 'playerSpun', rival });
    } else {
      // Gentle nudge apart at low speed instead of a spin.
      player.x += (player.x >= rival.x ? 1 : -1) * 0.012;
      rival.x += (rival.x >= player.x ? 1 : -1) * 0.012;
    }
  }
  return events;
}
