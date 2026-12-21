// LONGSHADOW — land your shadow in the ring before the sun takes it away.
// State machine, input and the dawn itself: 6 valleys, 36 gates, one sunrise.
import { AIRFRAMES, FEATS, GATE_TYPES, SUN_STEPS, VALLEYS } from "./config.js";
import {
  canMendOverRiver, farmKey, freshMemory, gustAt, handlingProfile, judgeGate, kiteShadeX,
  lanternBonus, lanternChainStep, memoryStep, rememberedInValley, shadeChargeStep,
  shadeLock, shadowFragments, shadowLateral, shadowSharpness, stepFlight, storyLine,
} from "./physics.js";
import { buildValley } from "./world.js";
import { drawScene, project } from "./render.js";
import { drawPause, drawResults, drawTitle, drawUpgrade, upgradeChoicesFor } from "./screens.js";
import { DawnAudio } from "./audio.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const statusEl = document.getElementById("status");
const audio = new DawnAudio();
const params = new URLSearchParams(location.search);
const shot = params.get("shot");

const state = {
  mode: "title", paused: false, time: 0, shake: 0,
  valleyIndex: 0, airframeIndex: 0, world: buildValley(0),
  plane: freshPlane(), shadowX: 0, sharpness: 1, sunStep: 0,
  score: 0, combo: 0, bestCombo: 0, gatesHit: 0, twinHit: 0,
  hull: 100, hullMax: 100, fuel: 100, fuelMax: 100, dawnLeft: 90,
  contractCount: 0, contractDone: false, valleysDone: 0,
  feats: new Set(), lastFeat: null, log: [], particles: [],
  banner: null, bannerT: 0, nextGate: null, inCloud: false,
  windNow: 0, flareCooldown: 0, flareTime: 0, lensBonus: 0,
  upgradeChoices: [], endReason: "", showRunway: false,
  valleyDamage: false, valleyGatesHit: 0,
  torn: false, tornSide: 1, weight: 0, wild: 0, sunStep: 6, handling: null, tearCooldown: 0, tornCount: 0, mendCount: 0,
  shadowFrag: [0], farmWoken: 0, valleyFarmWoken: 0,
  lanternChain: 0, lanternBest: 0, lanternLit: 0,
  inShade: false, shadeCharge: 0, shadeLocks: 0, shadeMends: 0,
  memory: loadMemory(), dawnNumber: 1, rememberedLit: 0,
  lastWakeTown: "", lastTearTown: "", story: "",
};

// DAWN MEMORY (v7): lanterns lit and shadow scars persist between dawns
// (and between sessions), so every run starts inside the consequences of
// the last one. Guarded storage: a blocked localStorage just means the
// valley forgets, never that the game breaks.
const MEMORY_KEY = "longshadow-dawn-memory-v7";
function loadMemory() {
  try {
    const raw = localStorage.getItem("longshadow-dawn-memory-v7");
    if (!raw) return freshMemory();
    const m = memoryStep(JSON.parse(raw), "noop");
    m.dawns = Math.max(0, Math.floor(JSON.parse(raw).dawns || 0));
    m.bestChain = Math.max(0, Math.floor(JSON.parse(raw).bestChain || 0));
    m.lastStory = String(JSON.parse(raw).lastStory || "").slice(0, 320);
    return m;
  } catch { return freshMemory(); }
}
function saveMemory() {
  try { localStorage.setItem(MEMORY_KEY, JSON.stringify(state.memory)); } catch { /* valley forgets */ }
}
function runStory(won = false) {
  return storyLine({
    dawn: state.dawnNumber, farmWoken: state.farmWoken,
    remembered: state.rememberedLit, tornCount: state.tornCount,
    mendCount: state.mendCount, gatesHit: state.gatesHit,
    lanternBest: state.lanternBest, scars: state.memory.scars,
    lastWakeTown: state.lastWakeTown, lastTearTown: state.lastTearTown, won,
  });
}

function freshPlane() {
  return {
    x: 0, alt: 240, speed: 118, heading: 82, bank: 0, pitchVis: 0,
    throttle: 0.62, dist: 0, flaring: false, rudderBonus: 1, engineBonus: 1,
    torn: false, tornSide: 1, lanternChain: 0, scars: 0,
  };
}

function log(line) {
  state.log.push(line);
  if (state.log.length > 8) state.log.shift();
}

function awardFeat(name) {
  if (!FEATS.includes(name) || state.feats.has(name)) return;
  state.feats.add(name);
  state.lastFeat = name;
  log(`★ feat: ${name}`);
  if (state.feats.size === FEATS.length) log("★ every feat under one dawn");
}

function banner(text, seconds = 2.6) {
  state.banner = text;
  state.bannerT = seconds;
}

function burst(worldX, distAhead, color, count = 26) {
  const p = project(state, canvas.width, canvas.height, worldX, Math.max(0, distAhead));
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = 40 + Math.random() * 150;
    state.particles.push({
      x: p.x, y: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 50,
      r: 2 + Math.random() * 3.5, life: 1, color,
    });
  }
}

function startValley(index, keepScore) {
  state.valleyIndex = index;
  state.world = buildValley(index);
  const keep = {
    rudderBonus: state.plane.rudderBonus, engineBonus: state.plane.engineBonus,
  };
  state.plane = { ...freshPlane(), ...keep };
  state.contractCount = 0;
  state.contractDone = false;
  state.torn = false; // the refit crew stitches the shadow between valleys
  state.tearCooldown = 0;
  state.valleyFarmWoken = 0;
  // Dawn memory: farmsteads lit on earlier dawns are still lit when she
  // returns — windows burning, lantern arc strung, chain already seeded.
  // They pay no points twice; what they give is a wider first gate.
  for (const farm of state.world.farmsteads) {
    if (state.memory.lit.includes(farmKey(index, farm.index))) {
      farm.woken = true;
      farm.remembered = true;
    }
  }
  state.lanternChain = Math.min(3, rememberedInValley(state.memory, index));
  state.plane.lanternChain = state.lanternChain;
  state.plane.scars = state.memory.scars;
  if (state.lanternChain > 0) {
    log(`${state.lanternChain} lantern${state.lanternChain === 1 ? "" : "s"} still lit in ${VALLEYS[index].town} — chain x${state.lanternChain} before you even arrive`);
  }
  state.dawnLeft = 90;
  state.valleyDamage = false;
  state.valleyGatesHit = 0;
  state.showRunway = index === VALLEYS.length - 1;
  state.sunStep = Math.min(SUN_STEPS - 1, index * 2);
  if (!keepScore) {
    const frame = AIRFRAMES[state.airframeIndex];
    state.score = 0; state.combo = 0; state.bestCombo = 0;
    state.gatesHit = 0; state.twinHit = 0; state.valleysDone = 0;
    state.farmWoken = 0; state.tornCount = 0; state.mendCount = 0;
    state.lanternBest = 0; state.lanternLit = 0;
    state.inShade = false; state.shadeCharge = 0; state.shadeLocks = 0; state.shadeMends = 0;
    state.feats = new Set(); state.lastFeat = null; state.log = [];
    state.hullMax = frame.hull; state.hull = frame.hull;
    state.fuelMax = frame.fuel; state.fuel = frame.fuel;
    state.lensBonus = 0;
    state.flareRecharge = 9;
    state.plane.rudderBonus = 1; state.plane.engineBonus = 1;
    // Snapshot the memory this dawn inherits, before she changes it.
    state.dawnNumber = state.memory.dawns + 1;
    state.rememberedLit = state.memory.lit.length;
    state.lastWakeTown = ""; state.lastTearTown = ""; state.story = "";
    state.lanternBest = Math.max(state.lanternBest, state.lanternChain);
  }
  log(`— ${VALLEYS[index].name} · ${VALLEYS[index].town}`);
  log(VALLEYS[index].contract);
  banner(`${VALLEYS[index].name.toUpperCase()} — sun step ${state.sunStep + 1}/12`, 3);
  updateDerived(0);
}

function startGame() {
  audio.start();
  state.mode = "play";
  state.paused = false;
  startValley(0, false);
  awardFeat("First Shadow"); // the first shadow is cast at takeoff; gates earn the rest
  state.feats.delete("First Shadow");
  state.lastFeat = null;
  if (state.rememberedLit > 0) {
    awardFeat("Still Lit");
    banner(`DAWN #${state.dawnNumber} — ${state.rememberedLit}/18 LANTERNS STILL LIT FOR HER`, 3.2);
    log(`dawn #${state.dawnNumber}: ${state.rememberedLit}/18 lanterns still lit${state.memory.scars ? ` · shadow scar x${state.memory.scars}` : ""}`);
  }
}

function endGame(won, reason) {
  if (state.mode === "won" || state.mode === "lost") return;
  state.mode = won ? "won" : "lost";
  state.endReason = reason;
  // The dawn writes itself into memory: tomorrow starts from here.
  state.story = runStory(won);
  state.memory = memoryStep(state.memory, "chain", null, state.lanternBest);
  state.memory = memoryStep(state.memory, "dawn", null, state.story);
  saveMemory();
  log(state.story);
  if (won) {
    awardFeat("Full Dawn");
    awardFeat("Noonshadow");
    audio.fanfare();
  } else {
    audio.miss();
  }
  log(reason);
}

function applyUpgrade(upgrade) {
  if (upgrade.id === "lens") state.lensBonus += 0.18;
  if (upgrade.id === "hull") { state.hullMax += 30; state.hull = Math.min(state.hullMax, state.hull + 45); }
  if (upgrade.id === "tank") { state.fuelMax += 35; state.fuel = Math.min(state.fuelMax, state.fuel + 45); }
  if (upgrade.id === "rudder") state.plane.rudderBonus *= 1.2;
  if (upgrade.id === "engine") state.plane.engineBonus *= 1.12;
  if (upgrade.id === "flare") state.flareRecharge = 4.5;
  log(`refit: ${upgrade.name}`);
  state.mode = "play";
  startValley(state.valleyIndex + 1, true);
}

function completeContractIfReady() {
  const valley = VALLEYS[state.valleyIndex];
  if (!state.contractDone && state.contractCount >= valley.contractNeed
    && !(valley.noDamage && state.valleyDamage)) {
    state.contractDone = true;
    state.score += 300;
    log(`contract complete +300 · ${valley.town} wakes`);
    banner("CONTRACT COMPLETE +300");
  }
}

// The shadow rips in two: aim splits, handling pulls toward the shadow
// side. Mend it skimming the river mist or threading an air ring.
function tearShadow(cause) {
  if (state.torn || state.tearCooldown > 0 || state.mode !== "play") return;
  state.torn = true;
  state.tornSide = VALLEYS[state.valleyIndex].sunDir;
  state.plane.torn = true;
  state.plane.tornSide = state.tornSide;
  state.tornCount += 1;
  state.lastTearTown = VALLEYS[state.valleyIndex].town;
  state.memory = memoryStep(state.memory, "tear"); // the scar outlives this dawn
  state.plane.scars = state.memory.scars;
  saveMemory();
  state.plane.wild = Math.min(6, (state.plane.wild || 0) + 1);
  awardFeat("Torn Shadow");
  state.shake = Math.max(state.shake, 0.7);
  if (state.lanternChain > 0) log("the lantern chain goes dark — torn shadow, broken promise");
  state.lanternChain = lanternChainStep(state.lanternChain, "tear");
  state.plane.lanternChain = 0;
  log(`shadow TORN by ${cause} — pulls ${state.tornSide > 0 ? "east" : "west"} · scar x${state.memory.scars} she carries into tomorrow`);
  banner("SHADOW TORN — WILD! mend it over the river", 2.8);
  audio.thud();
  updateDerived(0);
}

function mendShadow(cause) {
  if (!state.torn) return;
  state.torn = false;
  state.plane.torn = false;
  state.mendCount += 1;
  state.memory = memoryStep(state.memory, "mend"); // stitching heals one scar
  state.plane.scars = state.memory.scars;
  saveMemory();
  state.plane.wild = Math.max(0, (state.plane.wild || 0) - 1);
  state.plane.weight = Math.min(8, (state.plane.weight || 0) + 0.5);
  state.tearCooldown = 4; // river mist clings a while; no instant re-tear
  state.score += 50;
  awardFeat("Shadow Mended");
  log(`shadow mended ${cause} +50 — one shadow again`);
  banner("SHADOW MENDED +50 — stitched, heavier, precise", 1.8);
  burst(state.shadowX, 0, "#4cc9f0", 30);
  audio.gateHit(false);
  updateDerived(0);
}

// A farmstead wakes when the shadow sweeps across it: windows light, the
// valley counter climbs toward 18. Either torn fragment can do the waking.
function checkFarmsteads() {
  for (const farm of state.world.farmsteads) {
    if (farm.woken) continue;
    const rel = farm.dist - state.plane.dist;
    if (Math.abs(rel) > 200) continue;
    const swept = state.shadowFrag.some((f) => Math.abs(f - farm.x) <= 0.30);
    if (!swept) continue;
    farm.woken = true;
    state.farmWoken += 1;
    state.lastWakeTown = VALLEYS[state.valleyIndex].town;
    state.memory = memoryStep(state.memory, "wake", farmKey(state.valleyIndex, farm.index));
    saveMemory(); // this lantern stays lit next dawn
    // They were waiting for this shadow before noon: now they light a
    // lantern for her, and it links toward the next gate.
    state.lanternChain = lanternChainStep(state.lanternChain, "wake");
    state.plane.lanternChain = state.lanternChain;
    state.lanternLit += 1;
    state.lanternBest = Math.max(state.lanternBest, state.lanternChain);
    if (state.lanternChain >= 3) awardFeat("Lantern Chain");
    state.valleyFarmWoken += 1;
    state.score += 75;
    if (state.farmWoken >= 3) awardFeat("Farm Waker");
    if (VALLEYS[state.valleyIndex].contractKind === "farm") {
      state.contractCount += 1;
      completeContractIfReady();
    }
    log(`farmstead woken +75 · ${state.farmWoken}/18 · ${lanternBonus(state.lanternChain).label.toLowerCase()}`);
    banner(`THEY LIT A LANTERN FOR YOU — CHAIN x${state.lanternChain}, NEXT GATE +${state.lanternChain * 6}%, STILL LIT TOMORROW`, 2.2);
    burst(farm.x, Math.max(0, rel), "#ffd166", 22);
    audio.gateHit(false);
  }
}

function judgeCrossedGate(gate) {
  gate.judged = true;
  const spec = GATE_TYPES[gate.type];
  const verdict = judgeGate(gate, state.plane, state.shadowX, state.sharpness, state.shadowFrag);
  gate.result = verdict.result;
  if (verdict.result === "hit") {
    state.combo += 1;
    state.bestCombo = Math.max(state.bestCombo, state.combo);
    const points = Math.round((spec.points + verdict.quality * 80) * (1 + (state.combo - 1) * 0.15));
    state.score += points;
    state.gatesHit += 1;
    state.plane.weight = Math.min(8, (state.plane.weight || 0) + 1);
    log(`gate threaded \u2014 she flies heavier (weight ${state.plane.weight}/8, precision up, agility down)`);
    state.valleyGatesHit += 1;
    if (gate.type === "twin") { state.twinHit += 1; awardFeat("Twin Threader"); }
    if (state.gatesHit === 1) awardFeat("First Shadow");
    if (state.combo >= 3) awardFeat("Combo x3");
    if (state.combo >= 5) awardFeat("Combo x5");
    if (state.combo >= 8) awardFeat("Combo x8");
    if (state.plane.alt < 110) awardFeat("Low and Long");
    if (state.plane.alt > 360) awardFeat("High Noon Aim");
    if (verdict.quality > 0.88) awardFeat("Shadow Sniper");
    if (state.inCloud) awardFeat("Cloud Blind");
    const valleyFeats = ["Farm Waker", "River Threader", "Furrow Runner", "Cinder Clearer", "Bell Ringer", "Noonshadow"];
    if (state.valleyGatesHit >= 4) awardFeat(valleyFeats[state.valleyIndex]);
    const kind = VALLEYS[state.valleyIndex].contractKind;
    if (gate.type === kind || (gate.type === "twin" && kind !== "twin" && kind !== "farm")) {
      state.contractCount += 1;
      completeContractIfReady();
    }
    if (gate.type === "air" && state.torn) mendShadow("through the air ring");
    log(`${spec.label} landed +${points} (combo x${state.combo})`);
    banner(gate.type === "twin" ? "TWIN GATE — PLANE AND SHADOW!" : `${spec.label} LANDED +${points}`, 1.8);
    burst(gate.x, 0, spec.color, gate.type === "twin" ? 44 : 28);
    audio.gateHit(gate.type === "twin");
  } else if (verdict.result === "half") {
    state.score += 60;
    state.combo = 0;
    log("twin gate half-threaded +60 — both rings, one moment");
    banner("HALF A TWIN +60", 1.8);
    burst(gate.x, 0, "#ffb35c", 16);
    audio.nearMiss();
  } else if (verdict.result === "near") {
    state.score += 25;
    state.combo = 0;
    awardFeat("Near Miss Artist");
    log("near miss +25 — the shadow brushed the ring");
    banner("NEAR MISS +25", 1.6);
    audio.nearMiss();
  } else {
    state.combo = 0;
    if (state.lanternChain > 0) log("gate missed — the lantern chain breaks in the dark behind you");
    state.lanternChain = lanternChainStep(state.lanternChain, "miss");
    state.plane.lanternChain = 0;
    log(`${spec.label} missed — watch the alignment track`);
    banner(`${spec.label} MISSED`, 1.6);
    audio.miss();
  }
}

function checkObstacles(prevDist) {
  const wasInCloud = state.inCloud;
  state.inCloud = false;
  let deepCloud = false;
  for (const ob of state.world.obstacles) {
    const rel = ob.dist - state.plane.dist;
    if (ob.kind === "cloud" && rel > -120 && rel < 260
      && Math.abs(state.plane.x - ob.x) < 0.38 && state.plane.alt > ob.alt - 70) {
      state.inCloud = true;
      // Punching through the heart of a cloud bank shreds the shadow.
      if (Math.abs(state.plane.x - ob.x) < 0.22 && state.plane.alt > ob.alt - 20) deepCloud = true;
    }
    if (ob.hit || prevDist >= ob.dist || state.plane.dist < ob.dist) continue;
    ob.hit = true;
    if (ob.kind === "tower" && Math.abs(state.plane.x - ob.x) < 0.10 && state.plane.alt < ob.height) {
      damage(26, "clipped a tower — hull screaming");
      awardFeat("Tower Grazer");
      tearShadow("the tower");
    } else if (ob.kind === "birds" && Math.abs(state.plane.x - ob.x) < 0.13
      && Math.abs(state.plane.alt - ob.alt) < 48) {
      damage(14, "bird strike through the flock");
      tearShadow("the flock");
    } else if (ob.kind === "tower" && Math.abs(state.plane.x - ob.x) < 0.2 && state.plane.alt < ob.height + 40) {
      awardFeat("Tower Grazer");
      log("grazed a tower and lived");
      tearShadow("the tower graze");
    }
  }
  if (deepCloud && !wasInCloud) tearShadow("the cloud bank");
}

function damage(amount, why) {
  state.hull -= amount;
  state.valleyDamage = true;
  state.shake = 1;
  state.combo = 0;
  log(`${why} (-${amount} hull)`);
  banner("HULL DAMAGE!", 1.6);
  audio.thud();
  if (state.hull <= 0) endGame(false, "The hull gave out over the furrows. The shadow lands without you.");
}

function updateDerived(dt) {
  const valley = VALLEYS[state.valleyIndex];
  // Sun climbs smoothly: two steps per valley, twelve across the dawn.
  const progress = state.world ? Math.min(1, state.plane.dist / state.world.length) : 0;
  state.sunStep = Math.min(SUN_STEPS - 1, state.valleyIndex * 2 + progress * 2);
  state.shadowX = shadowLateral(state.plane.x, state.plane.alt, state.sunStep, valley.sunDir);
  state.shadowFrag = shadowFragments(
    state.plane.x, state.plane.alt, state.sunStep, valley.sunDir, state.torn,
  );
  // Shade lock: a fragment parked inside a nearby dawn kite's ground shade.
  const kiteShades = (state.world.kites || [])
    .filter((kite) => Math.abs(kite.dist - state.plane.dist) < 480)
    .map((kite) => kiteShadeX(kite, state.time, state.sunStep, valley.sunDir));
  state.inShade = shadeLock(state.shadowFrag, kiteShades);
  state.sharpness = shadowSharpness(
    state.plane.alt, AIRFRAMES[state.airframeIndex].shadowSharp,
    state.lensBonus, state.inCloud, state.plane.flaring, state.torn, state.inShade,
  );
  state.nextGate = state.world.gates.find((g) => !g.judged) || null;
  if (dt > 0) {
    state.bannerT = Math.max(0, state.bannerT - dt);
    state.shake = Math.max(0, state.shake - dt * 2.4);
    for (const p of state.particles) {
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 130 * dt; p.life -= dt * 0.9;
    }
    state.particles = state.particles.filter((p) => p.life > 0);
  }
}

const keys = new Set();
let pointer = null;

function readInput() {
  const input = { roll: 0, pitch: 0, throttle: 0 };
  if (keys.has("a") || keys.has("arrowleft")) input.roll -= 1;
  if (keys.has("d") || keys.has("arrowright")) input.roll += 1;
  if (keys.has("w") || keys.has("arrowup")) input.pitch += 1;
  if (keys.has("s") || keys.has("arrowdown")) input.pitch -= 1;
  if (keys.has("r")) input.throttle += 1;
  if (keys.has("f")) input.throttle -= 1;
  if (pointer) {
    const targetX = (pointer.x / canvas.width - 0.5) * 2.2;
    const targetAlt = 430 - (pointer.y / canvas.height) * 390;
    input.roll += Math.max(-1, Math.min(1, (targetX - state.plane.x) * 2.4));
    input.pitch += Math.max(-1, Math.min(1, (targetAlt - state.plane.alt) / 130));
  }
  return input;
}

function update(dt) {
  state.time += dt;
  if (state.mode === "title") {
    // Autopilot dawn patrol behind the title cards.
    state.plane.dist += 240 * dt;
    state.plane.x = Math.sin(state.time * 0.35) * 0.34;
    state.plane.alt = 255 + Math.sin(state.time * 0.5) * 55;
    state.plane.bank = Math.cos(state.time * 0.35) * 0.4;
    state.plane.heading = 82 + Math.sin(state.time * 0.35) * 14;
    if (state.plane.dist > state.world.length) state.world = buildValley(0);
    updateDerived(dt);
    return;
  }
  if (state.mode !== "play" || state.paused) { updateDerived(dt); return; }

  const valley = VALLEYS[state.valleyIndex];
  const prevDist = state.plane.dist;
  state.windNow = valley.wind * (state.valleyIndex % 2 ? -1 : 1) + gustAt(state.time, state.valleyIndex);
  state.flareCooldown = Math.max(0, state.flareCooldown - dt);
  state.tearCooldown = Math.max(0, state.tearCooldown - dt);
  if (state.flareTime > 0) {
    state.flareTime -= dt;
    state.plane.flaring = state.flareTime > 0;
  }
  stepFlight(state.plane, readInput(), dt, AIRFRAMES[state.airframeIndex], state.windNow * 0.35, 0, state.sunStep);
  state.fuel -= (0.30 + state.plane.throttle * 0.34) * dt;
  state.dawnLeft -= dt;
  checkObstacles(prevDist);
  if (state.mode !== "play") return;
  const wasInShade = state.inShade;
  updateDerived(dt);
  // Shade charge: lock sharpens the shadow now and banks a mend for later.
  if (state.inShade && !wasInShade) {
    state.shadeLocks += 1;
    awardFeat("Shade Lock");
    if (state.shadeLocks >= 3) awardFeat("Kite Shepherd");
    log(`SHADE LOCK ${state.shadeLocks} — kite shade sharpens your shadow`);
    banner("SHADE LOCK — shadow sharpened", 1.6);
  }
  state.shadeCharge = shadeChargeStep(state.shadeCharge, state.inShade, dt);
  if (state.shadeCharge >= 100) {
    state.shadeCharge = 0;
    if (state.torn) {
      state.shadeMends += 1;
      awardFeat("Eclipse Mend");
      mendShadow("stitched in kite shade");
    } else {
      state.score += 150;
      log("shade charge full +150 — the kites approve");
      banner("SHADE CHARGE FULL +150", 1.8);
      burst(state.shadowX, 0, "#8f9bff", 30);
    }
  }
  checkFarmsteads();
  if (state.torn && canMendOverRiver(state.plane)) mendShadow("in the river mist");
  for (const gate of state.world.gates) {
    if (!gate.judged && prevDist < gate.dist && state.plane.dist >= gate.dist) {
      judgeCrossedGate(gate);
      updateDerived(0);
    }
  }
  if (state.fuel <= 0) return endGame(false, "Out of fuel at first light. Glide to the furrows and walk home.");
  if (state.dawnLeft <= 0) return endGame(false, `Noon took the shadow. ${Math.max(0, 18 - state.farmWoken - state.rememberedLit)} farmsteads are still waiting in the dark.`);
  if (state.plane.dist >= state.world.length) {
    state.valleysDone = state.valleyIndex + 1;
    if (!state.valleyDamage) awardFeat("Untouched Valley");
    if (state.valleyGatesHit === 6) awardFeat("Perfect Valley");
    if (state.fuel > state.fuelMax * 0.55) awardFeat("Fuel Miser");
    if (state.valleyFarmWoken === 3) awardFeat("Farm Waker");
    log(`${valley.name} complete · ${state.valleyGatesHit}/6 gates`);
    if (state.valleyIndex >= VALLEYS.length - 1) {
      state.score += 500;
      endGame(true, "All six valleys woken, runway ahead, shadow folded neatly beneath you. +500");
    } else {
      state.upgradeChoices = upgradeChoicesFor(state.valleyIndex);
      state.mode = "upgrade";
      audio.fanfare();
    }
  }
  audio.update(state.plane.throttle, state.plane.speed, true);
  statusEl.textContent = `${valley.name}. Altitude ${Math.round(state.plane.alt)} metres, `
    + `speed ${Math.round(state.plane.speed)} knots, heading ${Math.round(state.plane.heading)} degrees. `
    + `Score ${state.score}. Dawn ${state.dawnNumber}. Farmsteads woken ${state.farmWoken} of 18, ${state.rememberedLit} lanterns still lit from earlier dawns, shadow scars ${state.memory.scars}, lantern chain ${state.lanternChain}. ${runStory(false)} Noon in ${Math.max(0, Math.ceil(state.dawnLeft))} seconds: the shadow dies at noon.`
    + (state.torn ? " Shadow torn in two: mend it low over the river." : "");
}

function render() {
  const W = canvas.width;
  const H = canvas.height;
  drawScene(ctx, state, W, H);
  if (state.mode === "title") drawTitle(ctx, state, W, H);
  else if (state.mode === "upgrade") drawUpgrade(ctx, state, W, H);
  else if (state.mode === "won" || state.mode === "lost") drawResults(ctx, state, W, H);
  else if (state.paused) drawPause(ctx, W, H);
}

function resize() {
  const dpr = Math.min(1.5, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
}
window.addEventListener("resize", resize);
resize();

window.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  if (["arrowleft", "arrowright", "arrowup", "arrowdown", " "].includes(key)) event.preventDefault();
  keys.add(key);
  if (key === "m") { log(audio.toggleMute() ? "sound off" : "sound on"); return; }
  if (state.mode === "title") {
    if (["1", "2", "3"].includes(key)) state.airframeIndex = Number(key) - 1;
    if (key === "enter") startGame();
    return;
  }
  if (state.mode === "upgrade") {
    if (["1", "2", "3"].includes(key)) applyUpgrade(state.upgradeChoices[Number(key) - 1]);
    return;
  }
  if (state.mode === "won" || state.mode === "lost") {
    if (["1", "2", "3"].includes(key)) { state.airframeIndex = Number(key) - 1; state.mode = "title"; startValley(0, false); }
    if (key === "enter") startGame();
    return;
  }
  if (key === "p") state.paused = !state.paused;
  if (key === " " && state.mode === "play" && state.flareCooldown <= 0) {
    state.flareTime = 2.2;
    state.plane.flaring = true;
    state.flareCooldown = state.flareRecharge || 9;
    awardFeat("Flare Save");
    log("flare: shadow sharpened, speed bleeding");
  }
});
window.addEventListener("keyup", (event) => keys.delete(event.key.toLowerCase()));
canvas.addEventListener("pointerdown", (event) => {
  audio.start();
  pointer = { x: event.clientX * (canvas.width / window.innerWidth), y: event.clientY * (canvas.height / window.innerHeight) };
  const W = canvas.width;
  const H = canvas.height;
  const cardIndex = Math.floor((pointer.x - (W / 2 - 430 * (W / 1280))) / (292 * (W / 1280)));
  if (state.mode === "title") {
    if (pointer.y > H - 200 * (H / 480) && pointer.y < H - 64 * (H / 480) && cardIndex >= 0 && cardIndex < 3) {
      state.airframeIndex = cardIndex;
    } else startGame();
  } else if (state.mode === "upgrade") {
    if (cardIndex >= 0 && cardIndex < 3) applyUpgrade(state.upgradeChoices[cardIndex]);
  } else if (state.mode === "won" || state.mode === "lost") {
    startGame();
  }
});
canvas.addEventListener("pointermove", (event) => {
  if (pointer) pointer = { x: event.clientX * (canvas.width / window.innerWidth), y: event.clientY * (canvas.height / window.innerHeight) };
});
window.addEventListener("pointerup", () => { pointer = null; });

// Composed, deterministic frames for screenshots: real renders of real state.
function composeShot(name) {
  // Every shot is dawn #4+: earlier dawns left 11 lanterns burning and
  // two scars on her shadow, so persistence is visible in every frame.
  state.memory = {
    dawns: 3, scars: 2, bestChain: 3,
    lit: ["0-0", "0-1", "0-2", "1-0", "1-1", "2-0", "2-1", "3-0", "3-2", "4-1", "5-0"],
    lastStory: "Dawn #3: 8 lanterns still burned from dawns before, she woke 3 farmsteads last at Cinderford, tore her shadow once over Millrace and stitched it whole again, carrying 2 scars into tomorrow, threaded 19 gates, and noon found 7 houses still waiting in the dark.",
  };
  if (name === "title") {
    state.dawnNumber = 4; state.rememberedLit = 11;
    state.mode = "title";
    state.time = 4.2;
    state.plane.dist = 1500; state.plane.x = -0.12; state.plane.alt = 268;
    state.score = 0;
    updateDerived(0);
  } else if (name === "cover") {
    // Hero frame: the whole shadow sits inside a giant ground ring, a dawn
    // kite's shade disc overlaps it (SHADE LOCK), the plane flies offset
    // up-sun — the mechanic in one glance, no panel clutter in the centre.
    startValley(1, false);
    state.mode = "play";
    state.time = 9.4;
    const gate = state.world.gates[3]; // shadow gate, Riverbend Terraces
    state.world.gates.forEach((g, i) => { if (i < 3) { g.judged = true; g.result = "hit"; } });
    gate.x = -0.05;
    state.plane.dist = gate.dist - 95;
    state.plane.alt = 315;
    state.windNow = 0.08;
    state.plane.speed = 141; state.plane.heading = 84; state.plane.bank = -0.30;
    state.plane.throttle = 0.74;
    state.score = 2980; state.combo = 4; state.bestCombo = 4;
    state.gatesHit = 13; state.twinHit = 2; state.contractCount = 1;
    state.hull = 86; state.fuel = 72; state.dawnLeft = 64;
    state.farmWoken = 2; state.valleyFarmWoken = 0;
    state.lanternChain = 2; state.plane.lanternChain = 2; state.lanternBest = 3; state.lanternLit = 2; state.plane.scars = 2; state.lastWakeTown = "Millrace"; state.lastTearTown = "Emberwick"; state.tornCount = 1; state.mendCount = 1;
    const farm = state.world.farmsteads[0];
    farm.dist = state.plane.dist + 55; farm.x = -1.08; farm.woken = true;
    state.world.farmsteads[1].dist = state.plane.dist + 620;
    state.world.farmsteads[1].x = 0.92;
    state.world.farmsteads[1].woken = true;
    state.world.farmsteads[2].dist = state.plane.dist + 1500;
    state.world.farmsteads[2].x = -0.35;
    // Park the plane so its shadow lands in the ring: plane sits up-sun of
    // the gate by exactly the shadow throw at this altitude and sun step.
    updateDerived(0);
    state.plane.x = gate.x - (state.shadowX - state.plane.x);
    // Place a dawn kite so its shade disc overlaps the shadow in the ring.
    const kite = state.world.kites[0];
    kite.dist = state.plane.dist + 95;
    kite.alt = 380;
    kite.orbit = 0.28;
    kite.phase = -state.time * 0.45; // kite at orbit centre this frame
    updateDerived(0);
    kite.x = (state.shadowX - 0.19) - (kiteShadeX(kite, state.time, state.sunStep, VALLEYS[1].sunDir) - kite.x);
    state.world.kites[1].dist = state.plane.dist + 2600;
    state.shadeCharge = 68; state.shadeLocks = 2;
    state.plane.weight = 5;
    state.plane.wild = 1;
    state.feats = new Set(["First Shadow", "Twin Threader", "Combo x3", "Farm Waker", "Shade Lock", "Still Lit"]);
    state.lastFeat = "Shade Lock";
    state.log = ["— Riverbend Terraces · Millrace", "TWIN GATE landed +312 (combo x4)",
      "11/18 lanterns still lit from dawns before · scar x2", "gate threaded — weight 5/8 · precision up, agility down"];
    banner("STILL LIT FROM LAST DAWN — THEY KEPT HER LANTERNS BURNING", 99);
    updateDerived(0);
    burst(gate.x, 95, "#ffd166", 16);
  } else if (name === "noon") {
    startValley(5, false);
    state.mode = "play";
    state.time = 11.2;
    const twin = state.world.gates[3];
    state.world.gates.forEach((g, i) => { if (i < 3) { g.judged = true; g.result = "hit"; } });
    state.plane.dist = twin.dist - 380;
    state.plane.x = -0.08;
    state.plane.alt = twin.alt + 12;
    state.plane.speed = 152; state.plane.heading = 88; state.plane.bank = 0.3;
    state.plane.throttle = 0.82;
    state.windNow = -0.21;
    state.score = 4710; state.combo = 6; state.bestCombo = 8;
    state.gatesHit = 27; state.twinHit = 7; state.contractCount = 3;
    state.farmWoken = 3; state.valleyFarmWoken = 1;
    state.tornCount = 2; state.mendCount = 2;
    state.shadeLocks = 5; state.shadeMends = 1; state.shadeCharge = 42;
    state.plane.weight = 6;
    state.plane.wild = 4;
    state.torn = true;
    state.plane.torn = true;
    state.plane.tornSide = 1;
    state.world.farmsteads[0].woken = true;
    state.hull = 64; state.fuel = 38; state.dawnLeft = 23;
    state.lanternChain = 0; state.plane.lanternChain = 0; state.lanternBest = 3; state.lanternLit = 3; state.plane.scars = 3; state.memory.scars = 3; state.lastWakeTown = "Bellweather"; state.lastTearTown = "Noonshadow";
    state.feats = new Set([...FEATS.slice(0, 14), "Shade Lock", "Kite Shepherd"]);
    state.lastFeat = "Bell Ringer";
    state.log = ["— Noonshadow Vale · Noonshadow", "TWIN GATE landed +312 (combo x6)",
      "★ feat: Bell Ringer", "tear — wild 4/6 · mend over the river to stitch her steady"];
    banner("NOON IS COMING — TORN SHADOW, LANTERN CHAIN DARK!", 99);
    updateDerived(0);
    burst(twin.x, 380, "#ffd166", 18);
  } else if (name === "upgrade") {
    startValley(0, false);
    state.mode = "upgrade";
    state.time = 6.1;
    state.plane.dist = 2600; state.plane.x = 0.22; state.plane.alt = 292;
    state.score = 1320; state.gatesHit = 5; state.valleysDone = 1;
    state.farmWoken = 3; state.valleyFarmWoken = 3;
    state.world.farmsteads.forEach((f) => { f.woken = true; });
    state.feats = new Set(["First Shadow", "Combo x3", "Farm Waker", "Untouched Valley"]);
    state.upgradeChoices = upgradeChoicesFor(0);
    state.log = ["First Light Fields complete · 5/6 gates", "contract complete +300 · Emberwick wakes"];
    updateDerived(0);
  } else if (name === "final") {
    startValley(5, false);
    state.mode = "won";
    state.time = 12.8;
    state.plane.dist = state.world.length - 900;
    state.plane.x = 0.42; state.plane.alt = 188; state.plane.speed = 96;
    state.plane.heading = 91; state.showRunway = true;
    state.score = 5640; state.gatesHit = 31; state.twinHit = 9;
    state.bestCombo = 8; state.valleysDone = 6;
    state.memory.lit = [...state.memory.lit, "2-2", "4-0", "4-2"]; state.rememberedLit = 14; state.farmWoken = 4; state.valleyFarmWoken = 2; state.lastWakeTown = "Noonshadow"; state.lastTearTown = "Cinderford";
    state.lanternChain = 2; state.plane.lanternChain = 2; state.lanternBest = 3; state.lanternLit = 4; state.plane.scars = 1; state.memory.scars = 1;
    state.tornCount = 3; state.mendCount = 3;
    state.shadeLocks = 8; state.shadeMends = 2;
    state.plane.weight = 8;
    state.plane.wild = 3;
    state.feats = new Set([...FEATS.slice(0, 15), "Torn Shadow", "Shadow Mended", "Shade Lock", "Kite Shepherd", "Eclipse Mend", "Lantern Chain", "Still Lit"]);
    state.endReason = "All six valleys woken, runway ahead, shadow folded neatly beneath you. +500";
    state.story = runStory(true);
    state.log = ["Noonshadow Vale complete · 6/6 gates", "★ feat: Full Dawn"];
    updateDerived(0);
  }
}

if (shot) composeShot(shot);
else { startValley(0, false); state.mode = "title"; }

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shot) update(dt);
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

window.__longshadow = { state, startGame, version: "7.0.0" };
