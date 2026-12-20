# LONGSHADOW

[![make.fun](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/Muspinku/makefun-longshadow-flight/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/Muspinku/makefun-longshadow-flight/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)

**Land your shadow in the ring before the sun takes it away.**

A dawn flight game for [make.fun](https://make.fun/bounty/best-flight-game-20261220-1200).
You do not aim the aircraft at the ground rings — you aim its **shadow**.
At first light the shadow is thrown far sideways of the plane; as the sun
climbs its 12 steps toward noon, the shadow walks in underneath you and the
gates tighten. Altitude stretches and blurs the shadow, clouds fade it,
wind pushes the plane but not the ring, and twin gates demand the aircraft
and its shadow in two rings in the same instant.

## Content

- **36 dawn gates** across **6 valleys** (shadow gates, air rings, twin gates)
- **3 airframes** — Kestrel (balanced), Albatross (slow, razor shadow), Dart (fast, blurry)
- **12 sun angles** — the aim point moves all game long
- **24 feats**, per-valley contracts, refit choices between valleys
- Towers, bird flocks, cloud banks, gusts, fuel, hull, dawn clock
- Procedural WebAudio engine/wind/chimes; no assets, no network

## Play

Serve `game/` with any static server (`node serve.ts`, then
http://localhost:8080) and open it in a desktop browser.

- `A/D` or `←/→` bank · `W/S` or `↑/↓` climb and dive
- `R/F` throttle · `SPACE` flare (slows you, sharpens your shadow)
- Mouse drag steers · `P` pause · `M` mute · `1/2/3` pick airframe / refit

Watch the **shadow alignment track** at the bottom: gold diamond is your
shadow, white triangle is your plane, the dashed line is where the plane
must sit for the shadow to land in the next ring.

## Verify

`node tools/simulate.mjs` flies the whole dawn headlessly with three
policies and proves aiming the shadow beats aiming the plane, the gates
are reachable, and the hull survives.

MIT licensed. Built for the make.fun flight game bounty.
