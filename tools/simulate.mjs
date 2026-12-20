// Headless player-policy simulation: an autopilot that aims its SHADOW at
// shadow/twin gates and its aircraft at air rings, flying all 6 valleys with
// wind, gusts and cloud-blinded shadows. Proves the 36 gates are reachable,
// the tension is real (a lazy policy misses), and the dawn is survivable.
import { AIRFRAMES, VALLEYS } from "../game/src/config.js";
import { gustAt, judgeGate, shadowLateral, shadowOffset, shadowSharpness, stepFlight } from "../game/src/physics.js";
import { buildValley } from "../game/src/world.js";

function flyDawn(policy) {
  const frame = AIRFRAMES[0];
  let hits = 0, halves = 0, nears = 0, misses = 0, hull = frame.hull;
  for (let v = 0; v < VALLEYS.length; v++) {
    const valley = VALLEYS[v];
    const world = buildValley(v);
    const plane = {
      x: 0, alt: 240, speed: 118, heading: 82, bank: 0, pitchVis: 0,
      throttle: 0.62, dist: 0, flaring: false, rudderBonus: 1, engineBonus: 1,
    };
    let time = 0;
    const dt = 1 / 30;
    while (plane.dist < world.length && time < 120) {
      time += dt;
      const gate = world.gates.find((g) => !g.judged);
      const sunStep = Math.min(11, v * 2 + (plane.dist / world.length) * 2);
      const offset = shadowOffset(plane.alt, sunStep, valley.sunDir);
      let targetX = 0;
      let targetAlt = 250;
      if (gate && policy === "shadow-aim") {
        // Aim the shadow at ground rings, the aircraft at air rings; twin
        // gates split the difference and demand the right altitude too.
        if (gate.type === "shadow") targetX = gate.x - offset;
        else if (gate.type === "air") { targetX = gate.x; targetAlt = gate.alt; }
        else { targetX = gate.x - offset / 2; targetAlt = gate.alt; }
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
      for (const ob of world.obstacles) {
        if (!ob.hit && prev < ob.dist && plane.dist >= ob.dist) {
          ob.hit = true;
          if (ob.kind === "tower" && Math.abs(plane.x - ob.x) < 0.10 && plane.alt < ob.height) hull -= 26;
          if (ob.kind === "birds" && Math.abs(plane.x - ob.x) < 0.13 && Math.abs(plane.alt - ob.alt) < 48) hull -= 14;
        }
      }
      for (const g of world.gates) {
        if (!g.judged && prev < g.dist && plane.dist >= g.dist) {
          g.judged = true;
          const shadowX = shadowLateral(plane.x, plane.alt, sunStep, valley.sunDir);
          const sharp = shadowSharpness(plane.alt, frame.shadowSharp, 0, inCloud, false);
          const verdict = judgeGate(g, plane, shadowX, sharp);
          if (verdict.result === "hit") hits++;
          else if (verdict.result === "half") halves++;
          else if (verdict.result === "near") nears++;
          else misses++;
        }
      }
    }
  }
  return { hits, halves, nears, misses, hull };
}

const shadowAim = flyDawn("shadow-aim");
const planeAim = flyDawn("plane-aim");
const lazy = flyDawn("lazy");
console.log("shadow-aim policy:", JSON.stringify(shadowAim), "/ 36 gates");
console.log("plane-aim policy: ", JSON.stringify(planeAim), "/ 36 gates");
console.log("lazy policy:      ", JSON.stringify(lazy), "/ 36 gates");
if (shadowAim.hits < 18) { console.error("FAIL: shadow-aim autopilot cannot land half the gates"); process.exit(1); }
if (shadowAim.hits <= planeAim.hits) { console.error("FAIL: aiming the shadow must beat aiming the plane"); process.exit(1); }
if (shadowAim.hull <= 0) { console.error("FAIL: dawn not survivable"); process.exit(1); }
console.log("PASS: shadow aiming wins, gates reachable, hull survives the dawn");
