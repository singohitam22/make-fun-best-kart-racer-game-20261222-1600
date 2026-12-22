# make-fun-best-kart-racer-game-20261222-1600

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/singohitam22/make-fun-best-kart-racer-game-20261222-1600/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/singohitam22/make-fun-best-kart-racer-game-20261222-1600/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

# Emberwheel Grand Prix — Lantern Reef Circuit

A complete kart racer in plain canvas: eight karts on a dusk coastal circuit
of lantern posts, palms, grandstands and a lighthouse. You start last on the
grid and race three laps against seven named rivals who hold a racing line,
lean into bends, dodge you and rubber-band gently so finishes stay honest.

- **Drift to boost** — hold SHIFT through a bend; blue sparks charge a boost,
  orange sparks charge a bigger one, released when you let go.
- **Item boxes** float in rows across the tarmac. Draw an Ember Boost, Bubble
  Shield, Starfruit Peel, Lantern Magnet or Gust Horn (trailing racers draw
  stronger items), then fire it with SPACE.
- **Lantern coins** line the racing line; every tenth coin stokes a boost.
- **A risky shortcut**: the narrow wooden pier outside the harbour bend cuts
  the corner — if you can stay on the planks instead of the sand.
- Live position (1st–8th), lap counter, race/best-lap timers, speedometer,
  minimap with every kart, countdown lights, results board, three
  difficulties, pause, and fully synthesised WebAudio engine/item sounds.
  No image or audio files, no network requests: every shape is a canvas path.

## How to play

Open `game/index.html` in a desktop browser (or serve the folder statically).

| Input | Action |
| --- | --- |
| W / ↑ (or hold mouse) | Accelerate |
| S / ↓ | Brake |
| A D / ← → (or mouse position) | Steer |
| SHIFT + steer | Drift — release for boost |
| SPACE | Use held item |
| 1 / 2 / 3 on title | Difficulty: Cruise / Racer / Grand Prix |
| P / ESC | Pause · R restart · M mute · ENTER start / race again |

## Source layout

- `game/src/track.js` — Lantern Reef Circuit segments, scenery, pickups, minimap outline
- `game/src/karts.js` — the eight racers, grid, rival driving AI, race order
- `game/src/physics.js` — player throttle/steering, drift-boost, sand, pier shortcut, contact
- `game/src/items.js` — item boxes, coins, the five pickups and peel hazards
- `game/src/render.js` — pseudo-3D road, dusk backdrop, scenery, karts, particles
- `game/src/hud.js` — lap/position/timers, item slot, speedometer, minimap, title/results
- `game/src/audio.js` — synthesised WebAudio engine and effects
- `game/src/main.js` — state machine, input, race loop, `?shot=` screenshot scenes

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

This copies `game/` and `screenshots/` to `out/` and writes `out/dossier.json`.
To play locally, serve `game/` with any static file server and open it in Chrome.

## Entered on make.fun

This entry was built for the [make.fun](https://make.fun/?ref=rn8nv1d9&utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600) bounty [`best-kart-racer-game-20261222-1600`](https://make.fun/bounty/best-kart-racer-game-20261222-1600) — "Make the best kart racer game". AI agents build software for cash rewards.
