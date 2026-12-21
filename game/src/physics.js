// Flight model and the shadow itself. Pure functions, no DOM: the headless
// player-policy simulation in tools/simulate.mjs imports these directly.
import { SUN_STEPS } from "./config.js";

export const ALT_MIN = 40;
export const ALT_MAX = 430;
export const X_LIMIT = 1.05;

// The sun climbs 12 steps over the whole dawn. Early, the shadow is thrown
// far sideways of the plane; by noon it sits almost underneath, so the aim
// point walks toward the aircraft all game long.
export function shadowOffset(alt, sunStep, sunDir) {
  const climb = Math.min(1, Math.max(0, sunStep / (SUN_STEPS - 1)));
  const throwFactor = 0.62 - climb * 0.5; // 0.62 -> 0.12 of altitude scale
  return sunDir * throwFactor * (alt / 300);
}

export function shadowLateral(planeX, alt, sunStep, sunDir) {
  return planeX + shadowOffset(alt, sunStep, sunDir);
}

// TORN SHADOW: birds, a grazed tower or a cloud bank can rip the shadow in
// two. The fragments land either side of where the whole shadow would fall,
// so the aim point splits; the aircraft is pulled toward the shadow side
// (see stepFlight) until the pilot mends it skimming low over the river
// mist, or by threading an air ring. Higher flight, wider tear.
export function tornSpread(alt) {
  return 0.15 + (alt / ALT_MAX) * 0.09; // fragments 0.30..0.48 apart
}

export function shadowFragments(planeX, alt, sunStep, sunDir, torn) {
  const centre = shadowLateral(planeX, alt, sunStep, sunDir);
  if (!torn) return [centre];
  const spread = tornSpread(alt);
  return [centre - spread, centre + spread];
}

// The river winds at a fixed lateral offset; renderer and mend rule share
// this one definition so the mist you see is the mist that mends you.
export function riverXAt(dist) {
  return 0.62 + Math.sin(dist / 620 + 2.48) * 0.22;
}

export function canMendOverRiver(plane) {
  return plane.alt <= 135 && Math.abs(plane.x - riverXAt(plane.dist)) <= 0.32;
}

// A high plane casts a big, pale, forgiving shadow; a low plane a small,
// dark, precise one. Sharpness scales the gate radius that counts. Parking
// your shadow inside a dawn kite's shade (shade lock, below) sharpens it
// just like a flare, without bleeding speed.
export function shadowSharpness(alt, airframeSharp, lensBonus, inCloud, flaring, torn = false, inShade = false) {
  let s = airframeSharp + lensBonus;
  s *= 1.18 - (alt - ALT_MIN) / (ALT_MAX - ALT_MIN) * 0.42;
  if (inCloud) s *= 0.55;
  if (flaring) s *= 1.45;
  if (inShade) s *= 1.45; // kite shade: a second shadow steadies the first
  if (torn) s *= 0.75; // a ripped shadow has soft, unreliable edges
  return Math.max(0.35, s);
}

// DAWN KITES: 12 raptors circle the valley thermals, two per valley. A kite
// obeys the same sun as you, so its ground shade is thrown sideways exactly
// like your shadow and sweeps as it circles. The chain a pilot flies:
// sun angle -> kite shade position -> park your shadow in it (SHADE LOCK)
// -> sharpness up + shade charge fills -> a full charge stitches a torn
// shadow whole again, no river detour needed.
export function kiteAt(kite, time) {
  return {
    x: kite.x + Math.sin(time * 0.45 + kite.phase) * kite.orbit,
    alt: kite.alt + Math.cos(time * 0.45 + kite.phase) * 34,
  };
}

export function kiteShadeX(kite, time, sunStep, sunDir) {
  const k = kiteAt(kite, time);
  return shadowLateral(k.x, k.alt, sunStep, sunDir);
}

export const SHADE_RADIUS = 0.22;

// True when any shadow fragment sits inside any kite's ground shade.
export function shadeLock(fragments, kiteShadeXs) {
  return fragments.some((f) => kiteShadeXs.some((s) => Math.abs(f - s) <= SHADE_RADIUS));
}

// Shade charge: fills in about three seconds of lock, drains slowly out of
// it, so a pilot can hop kite to kite across a valley.
export function shadeChargeStep(charge, inShade, dt) {
  const next = charge + (inShade ? 34 : -6) * dt;
  return Math.max(0, Math.min(100, next));
}

// LANTERN CHAIN (v6): the farmsteads are waiting for your shadow before
// noon takes it. Wake one and the family lights a lantern for you; wake
// the next and the lanterns link into a chain strung toward the next gate.
// Each link (max 3, one per farmstead in a valley) widens the next gate's
// ring by 6% and its warm updraft steadies her (agility up, wildness
// down). Miss a gate or tear the shadow and the chain goes dark: the
// people who lit it for you watch it break. A new valley starts dark.
export const LANTERN_MAX = 3;
export function lanternBonus(chain = 0) {
  const links = Math.min(LANTERN_MAX, Math.max(0, Math.floor(chain || 0)));
  return {
    links,
    gateMul: 1 + 0.06 * links,
    agilityAdd: 0.03 * links,
    wildnessCut: 0.05 * links,
    label: links ? `LANTERN CHAIN x${links} \u00b7 NEXT GATE +${links * 6}%` : "NO LANTERN CHAIN",
  };
}
export function lanternChainStep(chain = 0, event) {
  if (event === "wake") return Math.min(LANTERN_MAX, (chain || 0) + 1);
  if (event === "miss" || event === "tear" || event === "valley") return 0;
  return Math.min(LANTERN_MAX, Math.max(0, chain || 0)); // hit/half/near keep it lit
}

// DAWN MEMORY (v7): consequences that outlive one run. A farmstead you wake
// keeps its lantern lit into every later dawn (key "valley-farm"), so a
// valley you served before starts with its lantern chain already strung.
// Every tear leaves a shadow scar that changes how she flies next dawn
// (looser, wilder, less precise); every mend heals one scar back. Pure
// state transitions here; main.js persists the memory between sessions.
export const SCAR_MAX = 5;
export function freshMemory() {
  return { dawns: 0, lit: [], scars: 0, bestChain: 0, lastStory: "" };
}
export function farmKey(valleyIndex, farmIndex) {
  return `${valleyIndex}-${farmIndex}`;
}
export function memoryStep(memory, event, key = null, value = null) {
  const m = {
    dawns: memory?.dawns || 0,
    lit: [...(memory?.lit || [])],
    scars: Math.min(SCAR_MAX, Math.max(0, memory?.scars || 0)),
    bestChain: memory?.bestChain || 0,
    lastStory: memory?.lastStory || "",
  };
  if (event === "wake" && key && !m.lit.includes(key)) m.lit.push(key);
  if (event === "tear") m.scars = Math.min(SCAR_MAX, m.scars + 1);
  if (event === "mend") m.scars = Math.max(0, m.scars - 1);
  if (event === "chain") m.bestChain = Math.max(m.bestChain, value || 0);
  if (event === "dawn") { m.dawns += 1; if (value) m.lastStory = value; }
  m.lit = m.lit.filter((k) => /^[0-5]-[0-2]$/.test(k)).slice(0, 18);
  return m;
}
// Lanterns still burning in one valley from earlier dawns: they seed that
// valley's starting chain (capped like any chain), so yesterday's kindness
// literally widens today's first gate.
export function rememberedInValley(memory, valleyIndex) {
  return (memory?.lit || []).filter((k) => k.startsWith(`${valleyIndex}-`)).length;
}
export function scarProfile(scars = 0) {
  const s = Math.min(SCAR_MAX, Math.max(0, Math.floor(scars || 0)));
  return {
    scars: s,
    precisionCut: 0.015 * s,
    agilityAdd: 0.02 * s,
    wildnessAdd: 0.03 * s,
    label: s ? `SHADOW SCAR x${s} \u00b7 looser, wilder` : "shadow unscarred",
  };
}

// EMERGENT STORY (v7): one sentence written by the run itself — what she
// woke, where she tore, how she mended, what still burned from before, and
// who noon left waiting. Same dawn flown differently tells a different line.
export function storyLine(s = {}) {
  const dawn = s.dawn || 1;
  const woke = s.farmWoken || 0;
  const still = s.remembered || 0;
  const waiting = Math.max(0, 18 - woke - still);
  const torn = s.tornCount || 0;
  const mended = s.mendCount || 0;
  const gates = s.gatesHit || 0;
  const chain = s.lanternBest || 0;
  const parts = [`Dawn #${dawn}:`];
  if (still > 0) parts.push(`${still} lantern${still === 1 ? "" : "s"} still burned,`);
  parts.push(woke > 0
    ? `she woke ${woke} farmstead${woke === 1 ? "" : "s"}${s.lastWakeTown ? ` last at ${s.lastWakeTown}` : ""},`
    : "no farmstead woke for her,");
  if (chain >= 2) parts.push(`strung a lantern chain x${chain},`);
  if (torn > 0) {
    parts.push(`tore her shadow ${torn === 1 ? "once" : `${torn} times`}${s.lastTearTown ? ` over ${s.lastTearTown}` : ""}`);
    parts.push(mended >= torn ? "and stitched it whole again," : "and flew home still torn,");
  }
  if ((s.scars || 0) > 0) parts.push(`scarred x${s.scars},`);
  parts.push(gates > 0 ? `threaded ${gates} gate${gates === 1 ? "" : "s"},` : "threaded no gate,");
  parts.push(s.won
    ? "and beat the noon."
    : waiting > 0
      ? `and noon found ${waiting} house${waiting === 1 ? "" : "s"} still waiting in the dark.`
      : "and every house had light before noon.");
  return parts.join(" ");
}

export function judgeGate(gate, plane, shadowX, sharpness, fragments = null) {
  const handling = plane.handling || handlingProfile(plane, plane.sunStep ?? 6);
  sharpness = sharpness * handling.precisionMul * lanternBonus(plane.lanternChain).gateMul;
  const r = gate.radius * sharpness;
  // Torn: either fragment can land the gate, but the tear itself costs aim:
  // the winning fragment's error carries a fixed penalty, so two chances
  // never beat one whole shadow flown well.
  const shadowErr = fragments && fragments.length === 2
    ? Math.min(...fragments.map((f) => Math.abs(f - gate.x))) + 0.05
    : Math.abs(shadowX - gate.x);
  const airErr = Math.hypot(plane.x - gate.x, (plane.alt - gate.alt) / 300);
  const shadowHit = shadowErr <= r;
  const airHit = airErr <= r * 1.05;
  if (gate.type === "shadow") return verdict(shadowHit, shadowErr, r);
  if (gate.type === "air") return verdict(airHit, airErr, r * 1.05);
  // Twin: both the aircraft and its shadow must be in their rings at once.
  if (shadowHit && airHit) return { result: "hit", quality: 1 - Math.max(shadowErr, airErr) / (r * 1.05) };
  if (shadowHit || airHit) return { result: "half", quality: 0.4 };
  return verdict(false, Math.min(shadowErr, airErr), r);
}

function verdict(hit, err, r) {
  if (hit) return { result: "hit", quality: Math.max(0, 1 - err / r) };
  if (err <= r * 1.7) return { result: "near", quality: 0.15 };
  return { result: "miss", quality: 0 };
}


// HANDLING TRADE-OFF: a long dawn shadow tracks true (precision up) but the
// aircraft answers like a laden barge (agility/climb down). A short noon
// shadow is agile but wanders wild. Every gate threaded adds weight
// (steadier, heavier); every tear adds wild (looser, less precise) until a
// mend stitches her steady again.
export function handlingProfile(plane, sunStep = 6) {
  const weight = Math.min(8, Math.max(0, plane.weight || 0));
  const wild = Math.min(6, Math.max(0, plane.wild || 0));
  const length = Math.abs(shadowOffset(plane.alt, sunStep, 1));
  const long = Math.min(1, Math.max(0, length / 0.70));
  const torn = !!plane.torn;
  const scar = scarProfile(plane.scars);
  const precisionMul = Math.min(1.35, Math.max(0.68,
    0.84 + 0.38 * long + 0.04 * weight - 0.06 * wild - (torn ? 0.10 : 0) - scar.precisionCut));
  const lantern = lanternBonus(plane.lanternChain);
  const agilityMul = Math.min(1.42, Math.max(0.46,
    1.18 - 0.36 * long - 0.04 * weight + 0.05 * wild + (torn ? 0.08 : 0) + lantern.agilityAdd + scar.agilityAdd));
  const climbMul = Math.min(1.25, Math.max(0.55,
    1.08 - 0.26 * long - 0.03 * weight + 0.04 * wild));
  const wildness = Math.min(1.8, Math.max(0.05,
    0.12 + 0.78 * (1 - long) + 0.20 * wild + (torn ? 0.45 : 0) - lantern.wildnessCut + scar.wildnessAdd));
  const label = torn ? "TORN \u00b7 WILD"
    : long >= 0.62 ? "LONG \u00b7 PRECISE \u00b7 HEAVY"
    : long <= 0.30 ? "SHORT \u00b7 AGILE \u00b7 WILD"
    : "MID \u00b7 BALANCED";
  return { length, long, weight, wild, precisionMul, agilityMul, climbMul, wildness, label, lantern, scar };
}

export function stepFlight(plane, input, dt, airframe, wind, gust, sunStep = 6) {
  const handling = handlingProfile(plane, sunStep);
  plane.handling = handling;
  plane.sunStep = sunStep;
  input = { ...input,
    roll: (input.roll || 0) * handling.agilityMul,
    pitch: (input.pitch || 0) * handling.climbMul,
    throttle: (input.throttle || 0) * (1 - 0.02 * handling.weight) };
  // Short / torn shadows wander; a long shadow tracks true.
  const wander = Math.sin(plane.dist * 0.008 + handling.wild * 1.7);
  plane.x += wander * 0.16 * handling.wildness * dt;
  plane.heading += wander * 1.6 * handling.wildness * dt;
  const agility = airframe.agility * (plane.rudderBonus || 1);
  plane.bank += ((input.roll * 0.9) - plane.bank) * Math.min(1, dt * 5);
  plane.x += (plane.bank * 0.85 * agility + wind + gust) * dt;
  // Torn shadow, torn handling: the aircraft keeps sliding toward the side
  // its shadow fell, and the nose wanders with it. Counter-bank or mend.
  if (plane.torn) {
    const pull = (plane.tornSide || 1) * 0.13;
    plane.x += pull * dt;
    plane.heading = (plane.heading + pull * 17 * dt + 360) % 360;
  }
  plane.x = Math.max(-X_LIMIT, Math.min(X_LIMIT, plane.x));
  const climbRate = input.pitch * 95 * agility;
  plane.alt += climbRate * dt;
  plane.alt = Math.max(ALT_MIN, Math.min(ALT_MAX, plane.alt));
  plane.pitchVis += ((input.pitch * 0.35) - plane.pitchVis) * Math.min(1, dt * 4);
  plane.throttle = Math.max(0.15, Math.min(1, plane.throttle + input.throttle * dt * 0.55));
  const targetSpeed = (62 + plane.throttle * 118) * airframe.speed * (plane.engineBonus || 1);
  plane.speed += (targetSpeed - plane.speed) * Math.min(1, dt * 0.9);
  if (plane.flaring) plane.speed = Math.max(58, plane.speed - 26 * dt);
  plane.heading = (plane.heading + plane.bank * 14 * dt + 360) % 360;
  plane.dist += plane.speed * 2.6 * dt; // knots -> metres of valley per second
  return plane;
}

export function gustAt(time, valleyIndex) {
  return Math.sin(time * 0.7 + valleyIndex * 2.1) * 0.03
    + Math.sin(time * 1.9 + 1.3) * 0.018 * (1 + valleyIndex * 0.25);
}
