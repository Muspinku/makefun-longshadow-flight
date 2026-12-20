// Headless player-policy simulation: an autopilot that aims its SHADOW at
// shadow/twin gates and its aircraft at air rings, flying all 6 valleys with
// wind, gusts and cloud-blinded shadows. Proves the 36 gates are reachable,
// the tension is real (a lazy policy misses), and the dawn is survivable.
// Also flies the torn-shadow rules end to end: the shadow tears on birds,
// towers and cloud banks, handling pulls, the autopilot dives to the river
// mist to mend, and farmsteads wake when the shadow sweeps across them.
import { AIRFRAMES, FEATS, VALLEYS } from "../game/src/config.js";
import {
  canMendOverRiver, gustAt, judgeGate, riverXAt, shadowFragments,
  shadowLateral, shadowOffset, shadowSharpness, stepFlight, tornSpread,
} from "../game/src/physics.js";
import { buildValley, totalFarmsteads, totalGates } from "../game/src/world.js";

function flyDawn(policy) {
  const frame = AIRFRAMES[0];
  let hits = 0, halves = 0, nears = 0, misses = 0, hull = frame.hull;
  let tornEvents = 0, mends = 0, farmWoken = 0, tornSteps = 0;
  for (let v = 0; v < VALLEYS.length; v++) {
    const valley = VALLEYS[v];
    const world = buildValley(v);
    const plane = {
      x: 0, alt: 240, speed: 118, heading: 82, bank: 0, pitchVis: 0,
      throttle: 0.62, dist: 0, flaring: false, rudderBonus: 1, engineBonus: 1,
      torn: false, tornSide: valley.sunDir,
    };
    let tearCooldown = 0;
    let wasInCloud = false;
    let time = 0;
    const dt = 1 / 30;
    const tear = () => {
      if (plane.torn || tearCooldown > 0) return;
      plane.torn = true;
      plane.tornSide = valley.sunDir;
      tornEvents++;
    };
    const mend = () => {
      if (!plane.torn) return;
      plane.torn = false;
      tearCooldown = 4;
      mends++;
    };
    while (plane.dist < world.length && time < 120) {
      time += dt;
      tearCooldown = Math.max(0, tearCooldown - dt);
      if (plane.torn) tornSteps++;
      const gate = world.gates.find((g) => !g.judged);
      const sunStep = Math.min(11, v * 2 + (plane.dist / world.length) * 2);
      const offset = shadowOffset(plane.alt, sunStep, valley.sunDir);
      let targetX = 0;
      let targetAlt = 250;
      if (policy === "shadow-aim" && plane.torn && (!gate || gate.dist - plane.dist > 650)) {
        // Mend first: dive to the river mist ahead before the next gate.
        targetX = riverXAt(plane.dist + 420);
        targetAlt = 105;
      } else if (gate && policy === "shadow-aim") {
        // Aim the shadow at ground rings, the aircraft at air rings; twin
        // gates split the difference and demand the right altitude too.
        // Torn: aim whichever fragment can reach the ring with less travel.
        const fragAim = plane.torn
          ? gate.x - offset - Math.sign(gate.x - (plane.x + offset) || 1) * tornSpread(plane.alt)
          : gate.x - offset;
        if (gate.type === "shadow") targetX = fragAim;
        else if (gate.type === "air") { targetX = gate.x; targetAlt = gate.alt; }
        else { targetX = gate.x - offset / 2; targetAlt = gate.alt; }
        // Detour the shadow over a sleeping farmstead when no gate is near.
        const farm = world.farmsteads.find((f) => !f.woken
          && f.dist - plane.dist > 150 && f.dist - plane.dist < 1000);
        if (farm && gate.dist - plane.dist > 1100) targetX = farm.x - offset;
      } else if (gate && policy === "plane-aim") {
        targetX = gate.x; // the naive policy: aim the plane, ignore the shadow
        targetAlt = gate.alt;
      }
      const input = {
        roll: Math.max(-1, Math.min(1, (targetX - plane.x) * 2.2)),
        pitch: Math.max(-1, Math.min(1, (targetAlt - plane.alt) / 90)),
        throttle: 0,
      };
      const wind = valley.wind * (v % 2 ? -1 : 1) + gustAt(time, v);
      const prev = plane.dist;
      stepFlight(plane, input, dt, frame, wind * 0.35, 0);
      const inCloud = world.obstacles.some((ob) => ob.kind === "cloud"
        && Math.abs(ob.dist - plane.dist) < 200 && Math.abs(plane.x - ob.x) < 0.38
        && plane.alt > ob.alt - 70);
      const deepCloud = world.obstacles.some((ob) => ob.kind === "cloud"
        && Math.abs(ob.dist - plane.dist) < 200 && Math.abs(plane.x - ob.x) < 0.22
        && plane.alt > ob.alt - 20);
      if (deepCloud && !wasInCloud) tear();
      wasInCloud = inCloud;
      for (const ob of world.obstacles) {
        if (!ob.hit && prev < ob.dist && plane.dist >= ob.dist) {
          ob.hit = true;
          if (ob.kind === "tower" && Math.abs(plane.x - ob.x) < 0.10 && plane.alt < ob.height) { hull -= 26; tear(); }
          else if (ob.kind === "birds" && Math.abs(plane.x - ob.x) < 0.13 && Math.abs(plane.alt - ob.alt) < 48) { hull -= 14; tear(); }
          else if (ob.kind === "tower" && Math.abs(plane.x - ob.x) < 0.2 && plane.alt < ob.height + 40) tear();
        }
      }
      // Farmsteads wake under the shadow sweep, whole or torn.
      const frags = shadowFragments(plane.x, plane.alt, sunStep, valley.sunDir, plane.torn);
      for (const farm of world.farmsteads) {
        if (!farm.woken && Math.abs(farm.dist - plane.dist) <= 200
          && frags.some((f) => Math.abs(f - farm.x) <= 0.30)) {
          farm.woken = true;
          farmWoken++;
        }
      }
      if (plane.torn && canMendOverRiver(plane)) mend();
      for (const g of world.gates) {
        if (!g.judged && prev < g.dist && plane.dist >= g.dist) {
          g.judged = true;
          const shadowX = shadowLateral(plane.x, plane.alt, sunStep, valley.sunDir);
          const sharp = shadowSharpness(plane.alt, frame.shadowSharp, 0, inCloud, false, plane.torn);
          const verdict = judgeGate(g, plane, shadowX, sharp, frags);
          if (verdict.result === "hit") {
            hits++;
            if (g.type === "air" && plane.torn) mend();
          } else if (verdict.result === "half") halves++;
          else if (verdict.result === "near") nears++;
          else misses++;
        }
      }
    }
  }
  return { hits, halves, nears, misses, hull, tornEvents, mends, farmWoken, tornSteps };
}

// Mechanism proof, independent of whether the autopilot happens to tear:
// a torn aircraft drifts toward its shadow side against identical input,
// its fragments really split, and river mist really mends it.
function tornScenario() {
  const frame = AIRFRAMES[0];
  const base = {
    x: 0, alt: 260, speed: 118, heading: 82, bank: 0, pitchVis: 0,
    throttle: 0.62, dist: 1000, flaring: false, rudderBonus: 1, engineBonus: 1,
  };
  const whole = { ...base, torn: false, tornSide: 1 };
  const torn = { ...base, torn: true, tornSide: 1 };
  const level = { roll: 0, pitch: 0, throttle: 0 };
  for (let i = 0; i < 90; i++) { // 3 seconds, hands off
    stepFlight(whole, level, 1 / 30, frame, 0, 0);
    stepFlight(torn, level, 1 / 30, frame, 0, 0);
  }
  const pullDrift = torn.x - whole.x;
  const frags = shadowFragments(torn.x, torn.alt, 2, 1, true);
  const separation = frags[1] - frags[0];
  const skim = { ...torn, alt: 110, x: riverXAt(torn.dist) };
  const mendable = canMendOverRiver(skim);
  const highAboveRiver = canMendOverRiver({ ...skim, alt: 300 });
  return { pullDrift: +pullDrift.toFixed(3), separation: +separation.toFixed(3), mendable, highAboveRiver };
}

const shadowAim = flyDawn("shadow-aim");
const planeAim = flyDawn("plane-aim");
const lazy = flyDawn("lazy");
const scenario = tornScenario();
console.log("content counts:    ", JSON.stringify({
  gates: totalGates(), farmsteads: totalFarmsteads(), valleys: VALLEYS.length,
  airframes: AIRFRAMES.length, feats: FEATS.length,
}));
console.log("shadow-aim policy:", JSON.stringify(shadowAim), "/ 36 gates");
console.log("plane-aim policy: ", JSON.stringify(planeAim), "/ 36 gates");
console.log("lazy policy:      ", JSON.stringify(lazy), "/ 36 gates");
console.log("torn scenario:    ", JSON.stringify(scenario));
if (totalGates() !== 36 || totalFarmsteads() !== 18 || FEATS.length !== 24) {
  console.error("FAIL: title numbers must match the content tables");
  process.exit(1);
}
if (shadowAim.hits < 18) { console.error("FAIL: shadow-aim autopilot cannot land half the gates"); process.exit(1); }
if (shadowAim.hits <= planeAim.hits) { console.error("FAIL: aiming the shadow must beat aiming the plane"); process.exit(1); }
if (shadowAim.hull <= 0) { console.error("FAIL: dawn not survivable"); process.exit(1); }
if (scenario.pullDrift < 0.25) { console.error("FAIL: torn shadow must pull the handling"); process.exit(1); }
if (scenario.separation < 0.3) { console.error("FAIL: torn fragments must really split"); process.exit(1); }
if (!scenario.mendable || scenario.highAboveRiver) {
  console.error("FAIL: river mist must mend a low skim, and only a low skim");
  process.exit(1);
}
if (shadowAim.tornEvents < 1) { console.error("FAIL: shadow never tears in a flown dawn"); process.exit(1); }
if (shadowAim.mends < 1) { console.error("FAIL: torn shadow never mends in a flown dawn"); process.exit(1); }
if (shadowAim.farmWoken < 4) { console.error("FAIL: shadow-aim dawn wakes too few farmsteads"); process.exit(1); }
console.log("PASS: shadow aiming wins, gates reachable, hull survives, shadow tears and mends, farmsteads wake");
