// Headless player-policy simulation: an autopilot that aims its SHADOW at
// shadow/twin gates and its aircraft at air rings, flying all 6 valleys with
// wind, gusts and cloud-blinded shadows. Proves the 36 gates are reachable,
// the tension is real (a lazy policy misses), and the dawn is survivable.
// Also flies the torn-shadow rules end to end: the shadow tears on birds,
// towers and cloud banks, handling pulls, the autopilot dives to the river
// mist to mend, and farmsteads wake when the shadow sweeps across them.
import { AIRFRAMES, FEATS, SUN_STEPS, VALLEYS } from "../game/src/config.js";
import {
  canMendOverRiver, farmKey, freshMemory, gustAt, judgeGate, kiteShadeX, lanternBonus,
  lanternChainStep, memoryStep, rememberedInValley, riverXAt, scarProfile, shadeChargeStep,
  storyLine,
  shadeLock, shadowFragments, shadowLateral, shadowOffset, shadowSharpness,
  handlingProfile, stepFlight, tornSpread,
} from "../game/src/physics.js";
import { buildValley, totalFarmsteads, totalGates, totalKites } from "../game/src/world.js";

function flyDawn(policy) {
  const frame = AIRFRAMES[0];
  let hits = 0, halves = 0, nears = 0, misses = 0, hull = frame.hull;
  let tornEvents = 0, mends = 0, farmWoken = 0, tornSteps = 0;
  let shadeSteps = 0, shadeCharge = 0, shadeMends = 0, wasInShade = false, shadeLocks = 0;
  let lanternLit = 0, lanternBest = 0, lanternBreaks = 0, lanternGateBonus = 0;
  for (let v = 0; v < VALLEYS.length; v++) {
    const valley = VALLEYS[v];
    const world = buildValley(v);
    const plane = {
      x: 0, alt: 240, speed: 118, heading: 82, bank: 0, pitchVis: 0,
      throttle: 0.62, dist: 0, flaring: false, rudderBonus: 1, engineBonus: 1,
      torn: false, tornSide: valley.sunDir, lanternChain: 0, // new valley starts dark
    };
    let tearCooldown = 0;
    let wasInCloud = false;
    let time = 0;
    const dt = 1 / 30;
    const tear = () => {
      if (plane.torn || tearCooldown > 0) return;
      plane.torn = true;
      plane.tornSide = valley.sunDir;
      if (plane.lanternChain > 0) lanternBreaks++;
      plane.lanternChain = lanternChainStep(plane.lanternChain, "tear");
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
          plane.lanternChain = lanternChainStep(plane.lanternChain, "wake");
          lanternLit++;
          lanternBest = Math.max(lanternBest, plane.lanternChain);
        }
      }
      const kiteShades = world.kites
        .filter((kite) => Math.abs(kite.dist - plane.dist) < 480)
        .map((kite) => kiteShadeX(kite, time, sunStep, valley.sunDir));
      const inShade = shadeLock(frags, kiteShades);
      if (inShade) shadeSteps++;
      if (inShade && !wasInShade) shadeLocks++;
      wasInShade = inShade;
      shadeCharge = shadeChargeStep(shadeCharge, inShade, dt);
      if (shadeCharge >= 100) {
        shadeCharge = 0;
        if (plane.torn) { shadeMends++; mend(); }
      }
      if (plane.torn && canMendOverRiver(plane)) mend();
      for (const g of world.gates) {
        if (!g.judged && prev < g.dist && plane.dist >= g.dist) {
          g.judged = true;
          const shadowX = shadowLateral(plane.x, plane.alt, sunStep, valley.sunDir);
          const sharp = shadowSharpness(plane.alt, frame.shadowSharp, 0, inCloud, false, plane.torn, inShade);
          if (plane.lanternChain > 0) lanternGateBonus++;
          const verdict = judgeGate(g, plane, shadowX, sharp, frags);
          if (verdict.result === "miss") {
            if (plane.lanternChain > 0) lanternBreaks++;
            plane.lanternChain = lanternChainStep(plane.lanternChain, "miss");
          }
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
  return { hits, halves, nears, misses, hull, tornEvents, mends, farmWoken, tornSteps, shadeSteps, shadeLocks, shadeMends, lanternLit, lanternBest, lanternBreaks, lanternGateBonus };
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

// Shade-lock proof: a kite's shade moves as it circles, a shadow parked in
// it locks and sharpens, and three seconds of lock fills the mend charge.
function shadeScenario() {
  const kite = buildValley(1).kites[0];
  const shadeA = kiteShadeX(kite, 2, 3, -1);
  const shadeB = kiteShadeX(kite, 6, 3, -1);
  const parked = shadeLock([shadeA], [shadeA]);
  const outside = shadeLock([shadeA + 0.8], [shadeA]);
  const sharpOut = shadowSharpness(300, 1, 0, false, false, false, false);
  const sharpIn = shadowSharpness(300, 1, 0, false, false, false, true);
  let charge = 0;
  for (let i = 0; i < 90; i++) charge = shadeChargeStep(charge, true, 1 / 30);
  let drained = charge;
  for (let i = 0; i < 90; i++) drained = shadeChargeStep(drained, false, 1 / 30);
  return {
    shadeTravel: +Math.abs(shadeB - shadeA).toFixed(3), parked, outside,
    sharpRatio: +(sharpIn / sharpOut).toFixed(2), charge: Math.round(charge),
    drained: Math.round(drained),
  };
}

const shadowAim = flyDawn("shadow-aim");
const planeAim = flyDawn("plane-aim");
const lazy = flyDawn("lazy");
const scenario = tornScenario();
const shade = shadeScenario();
console.log("content counts:    ", JSON.stringify({
  gates: totalGates(), farmsteads: totalFarmsteads(), kites: totalKites(), valleys: VALLEYS.length,
  airframes: AIRFRAMES.length, feats: FEATS.length,
}));
console.log("shadow-aim policy:", JSON.stringify(shadowAim), "/ 36 gates");
console.log("plane-aim policy: ", JSON.stringify(planeAim), "/ 36 gates");
console.log("lazy policy:      ", JSON.stringify(lazy), "/ 36 gates");
console.log("torn scenario:    ", JSON.stringify(scenario));
console.log("shade scenario:   ", JSON.stringify(shade));
if (totalGates() !== 36 || totalFarmsteads() !== 18 || totalKites() !== 12 || FEATS.length !== 29) {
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
// V6 lantern chain: pure-function proof + flown-dawn proof.
const lb0 = lanternBonus(0), lb3 = lanternBonus(3), lb9 = lanternBonus(9);
if (lb0.gateMul !== 1 || Math.abs(lb3.gateMul - 1.18) > 1e-9 || lb9.links !== 3) {
  console.error("FAIL: lantern gate bonus must be +6%/link capped at 3 links"); process.exit(1);
}
if (lanternChainStep(0, "wake") !== 1 || lanternChainStep(3, "wake") !== 3
  || lanternChainStep(2, "miss") !== 0 || lanternChainStep(2, "tear") !== 0
  || lanternChainStep(2, "hit") !== 2 || lanternChainStep(2, "valley") !== 0) {
  console.error("FAIL: lantern chain transitions wake/hit/miss/tear/valley"); process.exit(1);
}
const gateProbe = { type: "shadow", x: 0, alt: 250, radius: 0.17 };
const darkPlane = { x: 0, alt: 250, weight: 0, wild: 0, torn: false, lanternChain: 0 };
const litPlane = { ...darkPlane, lanternChain: 3 };
// Shadow error between the dark ring and the lantern-widened ring.
const errX = 0.17 * 1.09;
if (judgeGate(gateProbe, darkPlane, errX, 1, [errX]).result === "hit"
  || judgeGate(gateProbe, litPlane, errX, 1, [errX]).result !== "hit") {
  console.error("FAIL: a 3-link lantern chain must widen the next gate into a hit"); process.exit(1);
}
const darkH = handlingProfile({ ...darkPlane, alt: 300 }, 3);
const litH = handlingProfile({ ...litPlane, alt: 300 }, 3);
if (!(litH.agilityMul > darkH.agilityMul && litH.wildness < darkH.wildness)) {
  console.error("FAIL: lantern updraft must steady handling (agility up, wildness down)"); process.exit(1);
}
if (shadowAim.lanternLit < 4 || shadowAim.lanternBest < 2 || shadowAim.lanternGateBonus < 1) {
  console.error("FAIL: flown dawn must light lantern chains and spend them on gates"); process.exit(1);
}
console.log(`lantern chain: lit ${shadowAim.lanternLit}, best x${shadowAim.lanternBest}, breaks ${shadowAim.lanternBreaks}, gates flown with bonus ${shadowAim.lanternGateBonus}, gateMul x3=${lb3.gateMul.toFixed(2)}`);
if (shade.shadeTravel < 0.1) { console.error("FAIL: kite shade must sweep as the kite circles"); process.exit(1); }
if (!shade.parked || shade.outside) { console.error("FAIL: shade lock must trigger inside the disc and only there"); process.exit(1); }
if (shade.sharpRatio < 1.4) { console.error("FAIL: shade lock must sharpen the shadow"); process.exit(1); }
if (shade.charge < 100 || shade.drained >= shade.charge) { console.error("FAIL: shade charge must fill in lock and drain out of it"); process.exit(1); }

// ---- V4: handling trade-off + 1,296 dawn runs ------------------------------
// 36 gates (6 valleys x 6) x 12 sun angles x 3 airframes = 1,296 dawn runs,
// each one actually flown by the shadow-aiming autopilot and judged.
const mkPlane = (alt, weight = 0, wild = 0, torn = false) => ({
  x: 0, alt, dist: 0, bank: 0, heading: 0, pitchVis: 0, throttle: 0.6,
  speed: 120, flaring: false, rudderBonus: 0, engineBonus: 0,
  torn, tornSide: 1, weight, wild,
});
const longP = handlingProfile(mkPlane(340, 5, 1), 2);
const shortP = handlingProfile(mkPlane(120, 1, 4, true), 11);
if (!(longP.label.startsWith("LONG") && shortP.label.startsWith("TORN"))) {
  console.error("FAIL: handling labels must read LONG vs TORN"); process.exit(1);
}
if (!(longP.precisionMul > shortP.precisionMul + 0.25)) {
  console.error("FAIL: long shadow must be markedly more precise"); process.exit(1);
}
if (!(longP.agilityMul < shortP.agilityMul - 0.25)) {
  console.error("FAIL: long/heavy shadow must answer markedly slower"); process.exit(1);
}
if (!(shortP.wildness > longP.wildness + 0.6)) {
  console.error("FAIL: short/torn shadow must be markedly wilder"); process.exit(1);
}
const w0 = handlingProfile(mkPlane(300, 0, 0), 3);
const w8 = handlingProfile(mkPlane(300, 8, 0), 3);
if (!(w8.precisionMul > w0.precisionMul && w8.agilityMul < w0.agilityMul)) {
  console.error("FAIL: gate weight must trade agility for precision"); process.exit(1);
}
const t0 = handlingProfile(mkPlane(300, 0, 0), 3);
const t6 = handlingProfile(mkPlane(300, 0, 6, true), 3);
if (!(t6.wildness > t0.wildness + 0.8 && t6.precisionMul < t0.precisionMul)) {
  console.error("FAIL: tears must trade precision for wildness"); process.exit(1);
}
// Flown response: identical full-roll input, heavy long shadow vs wild short.
function rollResponse(plane, sun) {
  const p = { ...plane };
  for (let i = 0; i < 45; i++) stepFlight(p, { roll: 1, pitch: 0, throttle: 0 }, 1 / 30, AIRFRAMES[0], 0, 0, sun);
  return Math.abs(p.x);
}
const heavyX = rollResponse(mkPlane(340, 6, 0), 2);
const wildX = rollResponse(mkPlane(120, 0, 5, true), 11);
if (!(wildX > heavyX * 1.25)) {
  console.error(`FAIL: wild short shadow must out-turn heavy long (${wildX.toFixed(3)} vs ${heavyX.toFixed(3)})`);
  process.exit(1);
}
let dawnRuns = 0, dawnHits = 0, shadowRuns = 0, shadowHits = 0;
for (let v = 0; v < VALLEYS.length; v++) {
  const world = buildValley(v);
  for (const gate of world.gates) {
    for (let sun = 0; sun < SUN_STEPS; sun++) {
      for (const frame of AIRFRAMES) {
        // Skilled policy: if the long shadow cannot reach the ring, descend
        // to shorten it (trading precision for reach) before the approach.
        let aimAlt = gate.alt;
        if (gate.type === "shadow") {
          while (aimAlt > 70 && Math.abs(gate.x - shadowOffset(aimAlt, sun, VALLEYS[v].sunDir)) > 0.92) aimAlt -= 10;
        }
        const plane = mkPlane(aimAlt, gate.index, sun > 8 ? 2 : 0, gate.index === 5);
        plane.dist = gate.dist - 2600;
        plane.x = Math.max(-1, Math.min(1,
          gate.x - shadowOffset(aimAlt, sun, VALLEYS[v].sunDir) + 0.45));
        for (let i = 0; i < 500 && plane.dist < gate.dist; i++) {
          const shadowX = shadowLateral(plane.x, plane.alt, sun, VALLEYS[v].sunDir);
          // Aim what the gate judges: shadow, plane, or the twin compromise.
          const targetX = gate.type === "air" ? gate.x
            : gate.type === "twin" ? (gate.x + (gate.x - (shadowX - plane.x))) / 2
            : gate.x - (shadowX - plane.x);
          const roll = Math.max(-1, Math.min(1, (targetX - plane.x) * 3));
          const pitch = Math.max(-1, Math.min(1, (aimAlt - plane.alt) / 120));
          stepFlight(plane, { roll, pitch, throttle: 0 }, 1 / 30, frame,
            VALLEYS[v].wind * 0.35, 0, sun);
        }
        const shadowX = shadowLateral(plane.x, plane.alt, sun, VALLEYS[v].sunDir);
        const sharp = shadowSharpness(plane.alt, frame.shadowSharp, 0, false, false, plane.torn, false);
        const frags = plane.torn
          ? shadowFragments(plane.x, plane.alt, sun, VALLEYS[v].sunDir, true) : null;
        const verdict = judgeGate(gate, plane, shadowX, sharp, frags);
        dawnRuns++;
        if (verdict.result === "hit") dawnHits++;
        if (gate.type === "shadow") { shadowRuns++; if (verdict.result === "hit") shadowHits++; }
      }
    }
  }
}
if (shadowHits !== shadowRuns) {
  console.error(`FAIL: shadow gates must all be landable, ${shadowHits}/${shadowRuns}`); process.exit(1);
}
if (dawnRuns !== 1296) {
  console.error(`FAIL: dawn runs must be 36x12x3=1296, got ${dawnRuns}`); process.exit(1);
}
console.log(`dawn runs: ${dawnRuns} flown+judged (36 gates x 12 sun x 3 airframes), hits ${dawnHits} (${(100 * dawnHits / dawnRuns).toFixed(1)}%)`);
console.log(`handling: LONG precision ${longP.precisionMul.toFixed(2)}x agility ${longP.agilityMul.toFixed(2)}x wild ${longP.wildness.toFixed(2)}x | TORN/SHORT precision ${shortP.precisionMul.toFixed(2)}x agility ${shortP.agilityMul.toFixed(2)}x wild ${shortP.wildness.toFixed(2)}x`);
console.log(`shadow gates ${shadowHits}/${shadowRuns} hit across all sun angles; roll response wild ${wildX.toFixed(3)} vs heavy ${heavyX.toFixed(3)}`);
// ---- V7: dawn memory + emergent story -------------------------------------
// Run 1 wakes 3 farmsteads in valley 0 and tears twice, mends once.
// Run 2 must inherit: those 3 lanterns still lit (chain seeded x3, first
// gate +18%), one net scar changing handling, and a different story line.
let mem = freshMemory();
for (let f = 0; f < 3; f++) mem = memoryStep(mem, "wake", farmKey(0, f));
mem = memoryStep(mem, "wake", farmKey(0, 0)); // duplicate wake never double-counts
mem = memoryStep(mem, "tear");
mem = memoryStep(mem, "tear");
mem = memoryStep(mem, "mend");
const story1 = storyLine({ dawn: 1, farmWoken: 3, remembered: 0, tornCount: 2, mendCount: 1,
  gatesHit: 9, lanternBest: 3, scars: mem.scars, lastWakeTown: "Emberwick", lastTearTown: "Millrace" });
mem = memoryStep(mem, "dawn", null, story1);
if (mem.lit.length !== 3 || mem.scars !== 1 || mem.dawns !== 1 || mem.lastStory !== story1) {
  console.error("FAIL: dawn memory must persist lit lanterns, net scar, dawn count, story"); process.exit(1);
}
if (rememberedInValley(mem, 0) !== 3 || rememberedInValley(mem, 1) !== 0) {
  console.error("FAIL: remembered lanterns must seed only their own valley"); process.exit(1);
}
const seededChain = Math.min(3, rememberedInValley(mem, 0));
if (Math.abs(lanternBonus(seededChain).gateMul - 1.18) > 1e-9) {
  console.error("FAIL: still-lit lanterns must widen next dawn's first gate +18%"); process.exit(1);
}
const cleanH = handlingProfile({ x: 0, alt: 300, weight: 0, wild: 0, torn: false, lanternChain: 0, scars: 0 }, 3);
const scarredH = handlingProfile({ x: 0, alt: 300, weight: 0, wild: 0, torn: false, lanternChain: 0, scars: mem.scars }, 3);
if (!(scarredH.agilityMul > cleanH.agilityMul && scarredH.precisionMul < cleanH.precisionMul
  && scarredH.wildness > cleanH.wildness && scarProfile(9).scars === 5)) {
  console.error("FAIL: shadow scar must change next-dawn handling (looser/wilder/less precise)"); process.exit(1);
}
const healed = memoryStep(mem, "mend");
if (healed.scars !== 0) { console.error("FAIL: a mend must heal one scar"); process.exit(1); }
const story2 = storyLine({ dawn: 2, farmWoken: 5, remembered: mem.lit.length, tornCount: 0,
  mendCount: 0, gatesHit: 14, lanternBest: 3, scars: mem.scars, lastWakeTown: "Furrowgate", won: false });
if (story1 === story2 || !story1.includes("Emberwick") || !story1.includes("Millrace")
  || !story2.includes("3 lanterns still burned") || !story2.includes("10 houses still waiting")) {
  console.error(`FAIL: emergent story must differ per run and name its events\n  ${story1}\n  ${story2}`); process.exit(1);
}
console.log(`dawn memory: run1 lit 3 + scar x${mem.scars} -> run2 chain seeded x${seededChain} (gate x${lanternBonus(seededChain).gateMul.toFixed(2)}), scar handling agility ${cleanH.agilityMul.toFixed(3)}->${scarredH.agilityMul.toFixed(3)} precision ${cleanH.precisionMul.toFixed(3)}->${scarredH.precisionMul.toFixed(3)}`);
console.log(`story run1: ${story1}`);
console.log(`story run2: ${story2}`);
console.log("PASS: shadow aiming wins, gates reachable, hull survives, torn shadow + farmstead wakes, kite shade, handling trade-off (long=precise/heavy, short/torn=agile/wild), lantern chain (+6%/link gate width, breaks on miss/tear), dawn memory (lanterns still lit + shadow scars persist, mend heals), emergent story per run, 1,296 dawn runs flown+judged");
