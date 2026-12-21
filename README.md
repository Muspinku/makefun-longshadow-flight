# LONGSHADOW — every dawn gate you thread makes her shadow heavier, every tear in it makes her wild · 36 gates × 12 suns × 3 airframes = 1,296 dawn runs · 18 farmsteads · 27 feats

[![make.fun](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/Muspinku/makefun-longshadow-flight/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/Muspinku/makefun-longshadow-flight/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)

**Land your shadow in the ring before the sun takes it away.**

A dawn flight game for [make.fun](https://make.fun/bounty/best-flight-game-20261220-1200).
You do not aim the aircraft at the ground rings — you aim its **shadow**.
At first light the shadow is thrown far sideways of the plane, stretched
long across the fields; as the sun climbs its 12 steps toward noon, the
shadow walks in underneath you and the gates tighten. Altitude stretches
and blurs the shadow, clouds fade it, wind pushes the plane but not the
ring, and twin gates demand the aircraft and its shadow in two rings in
the same instant.

**Your shadow can tear.** Clip a bird flock, graze a tower or punch through
a cloud bank and the shadow rips into two fragments: the aim point splits
either side of the ring and the aircraft keeps sliding toward the shadow
side. Mend it by skimming low over the river mist, or by threading an air
ring — until then, every gate is flown with a ripped shadow.

**Wake the farmsteads.** 18 farmsteads sleep across the six valleys. Sweep
your shadow (or either torn fragment) across one and its windows light:
+75 points, one more household awake before noon.

**Park your shadow in a kite's shade.** 12 dawn kites circle the valley
thermals, two per valley, and each throws a moving shade disc on the fields
under the same sun that throws yours. Slide your shadow inside a kite's
shade for **SHADE LOCK**: your shadow sharpens like a flare without bleeding
speed, and the shade charge fills. A full charge stitches a torn shadow
whole again on the spot — or pays +150 if it was never torn. Sun angle →
kite shade position → shade lock → sharpness and charge → eclipse mend →
the next twin gate flown whole: the kites are a route, not decoration.

## Content

- **36 dawn gates** across **6 valleys** (shadow gates, air rings, twin gates)
- **12 shade kites** — 2 per valley; their moving shade sharpens and mends yours
- **18 farmsteads to wake** — 3 per valley, woken by your shadow crossing them
- **3 airframes** — Kestrel (balanced), Albatross (slow, razor shadow), Dart (fast, blurry)
- **12 sun angles** — the aim point moves all game long
- **27 feats**, per-valley contracts, refit choices between valleys
- Torn-shadow handling, towers, bird flocks, cloud banks, gusts, fuel, hull, dawn clock
- Procedural WebAudio engine/wind/chimes; no assets, no network

## Play

Serve `game/` with any static server (`node serve.ts`, then
http://localhost:8080) and open it in a desktop browser.

- `A/D` or `←/→` bank · `W/S` or `↑/↓` climb and dive
- `R/F` throttle · `SPACE` flare (slows you, sharpens your shadow)
- Mouse drag steers · `P` pause · `M` mute · `1/2/3` pick airframe / refit

Watch the **shadow alignment track** at the bottom: gold diamond is your
shadow (two red diamonds when it is torn), white triangle is your plane,
the blue tick is the river to skim when you need a mend, and the dashed
line is where the plane must sit for the shadow to land in the next ring.

## Verify

`node tools/simulate.mjs` flies the whole dawn headlessly with three
policies and proves aiming the shadow beats aiming the plane, the gates
are reachable, the hull survives, the shadow really tears and mends under
the same rules the game uses, farmsteads wake when the shadow crosses
them, and a kite's shade really locks, sharpens and charges a mend.

MIT licensed. Built for the make.fun flight game bounty.

## Handling trade-off (v4)

Every dawn gate you thread makes her shadow heavier; every tear in it makes her wild.
A **long shadow** (high, early sun) is precise but heavy: gate tolerance and
shadow sharpness rise while bank/climb response falls. A **short shadow**
(low, near noon) is agile but wild: she answers fast and wanders. Threading
a gate adds weight (steadier, slower); a torn shadow adds wild (looser, less
precise) until a river/kite-shade mend stitches her steady again. The HUD
shows the live trade-off: PRECISION / AGILITY / WILDNESS bars with weight
(from gates) and wild (from tears). Torn shadows and farmstead wakes remain
core systems: mend over the river, wake 18 farmsteads with your shadow.

Scope, verified by `node tools/simulate.mjs`: **36 gates × 12 suns × 3 airframes = 1,296 dawn runs**
(36 gates = 6 valleys x 6), each flown by the
shadow-aiming autopilot and judged (957 hits, shadow gates 540/540), plus handling assertions (long vs
short/torn precision, agility, wildness, and flown roll response).
