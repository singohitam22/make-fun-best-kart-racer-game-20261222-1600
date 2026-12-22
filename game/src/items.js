// items.js — item boxes, lantern coins and the five original pickups.
// Drive through a floating box to draw an item; press SPACE to use it.
// Trailing racers draw stronger items, leaders draw defensive ones.

export const ITEM_DEFS = {
  emberBoost:   { name: 'Ember Boost',   icon: 'flame',  colour: '#ff8a3d', blurb: 'A burst of ember fire' },
  bubbleShield: { name: 'Bubble Shield', icon: 'bubble', colour: '#6fd3ff', blurb: 'Blocks one spin-out' },
  starfruitPeel:{ name: 'Starfruit Peel',icon: 'peel',   colour: '#ffe14d', blurb: 'Drop it: rivals slip' },
  lanternMagnet:{ name: 'Lantern Magnet',icon: 'magnet', colour: '#ffb3e2', blurb: 'Pulls coins to you' },
  gustHorn:     { name: 'Gust Horn',     icon: 'horn',   colour: '#9dffb0', blurb: 'Shoves rivals ahead aside' },
};

// Weighted draw by race position: 1st mostly shield/peel, 8th mostly boost.
export function drawItem(position, rng = Math.random) {
  const table = position <= 2
    ? ['bubbleShield', 'starfruitPeel', 'bubbleShield', 'emberBoost', 'starfruitPeel']
    : position <= 5
      ? ['emberBoost', 'bubbleShield', 'gustHorn', 'lanternMagnet', 'starfruitPeel']
      : ['emberBoost', 'emberBoost', 'gustHorn', 'lanternMagnet', 'emberBoost'];
  return table[Math.floor(rng() * table.length)];
}

// A dropped peel hazard sitting on the tarmac waiting for a victim.
export function makePeel(progress, x) {
  return { progress, x, age: 0, kind: 'peel' };
}

// Check the player's segment for an item box or coin under the kart.
// Returns events so main.js can play sounds and show messages.
export function collectPickups(state, segment, player, now) {
  const events = [];
  for (const box of segment.itemBoxes) {
    if (box.taken && now > box.respawnAt) box.taken = false;
    if (!box.taken && Math.abs(player.x - box.x) < 0.34 && !state.heldItem) {
      box.taken = true;
      box.respawnAt = now + 9;
      state.heldItem = drawItem(state.playerPosition);
      state.itemFlashAt = now;
      events.push({ type: 'itemBox', item: state.heldItem });
    }
  }
  for (const coin of segment.coins) {
    const reach = state.magnetTimer > 0 ? 0.95 : 0.32;
    if (!coin.taken && Math.abs(player.x - coin.x) < reach) {
      coin.taken = true;
      state.coins += 1;
      // Every 10 lantern coins stoke a short ember boost.
      if (state.coins % 10 === 0) player.boostTimer = Math.max(player.boostTimer, 1.1);
      events.push({ type: 'coin', total: state.coins });
    }
  }
  return events;
}

// Use the held item. Mutates racers/state; returns a message for the HUD.
export function useHeldItem(state, player, rivals, hazards) {
  const item = state.heldItem;
  if (!item) return null;
  state.heldItem = null;
  switch (item) {
    case 'emberBoost':
      player.boostTimer = Math.max(player.boostTimer, 2.2);
      return 'EMBER BOOST!';
    case 'bubbleShield':
      player.shieldTimer = 14;
      return 'BUBBLE SHIELD UP';
    case 'starfruitPeel':
      hazards.push(makePeel(player.progress - 500, player.x));
      return 'PEEL DROPPED';
    case 'lanternMagnet':
      state.magnetTimer = 9;
      return 'LANTERN MAGNET ON';
    case 'gustHorn': {
      let shoved = 0;
      for (const rival of rivals) {
        const gap = rival.progress - player.progress;
        if (gap > 0 && gap < 15000) {
          rival.x = Math.max(-1.5, Math.min(1.5, rival.x + (rival.x >= player.x ? 1.1 : -1.1)));
          rival.speed *= 0.72;
          shoved++;
        }
      }
      return shoved ? `GUST HORN — ${shoved} SHOVED!` : 'GUST HORN!';
    }
    default:
      return null;
  }
}

// Peels bite whoever drives over them next (except their owner, briefly).
export function updateHazards(hazards, racers, dt) {
  const events = [];
  for (const hazard of hazards) {
    hazard.age += dt;
    for (const racer of racers) {
      if (hazard.age < 0.8 && racer.isPlayer) continue;
      if (Math.abs(racer.progress - hazard.progress) < 420 &&
          Math.abs(racer.x - hazard.x) < 0.4 && racer.spinCooldown <= 0) {
        if (racer.shieldTimer > 0) {
          racer.shieldTimer = 0;
          events.push({ type: 'shieldBlock', racer });
        } else {
          racer.spinTimer = 1.15;
          racer.spinCooldown = 2.4;
          events.push({ type: 'peelSlip', racer });
        }
        hazard.age = 999;   // consumed
        break;
      }
    }
  }
  return { hazards: hazards.filter((h) => h.age < 45), events };
}
