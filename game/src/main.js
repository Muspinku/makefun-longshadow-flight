// LONGSHADOW — land your shadow in the ring before the sun takes it away.
// State machine, input and the dawn itself: 6 valleys, 36 gates, one sunrise.
import { AIRFRAMES, FEATS, GATE_TYPES, SUN_STEPS, VALLEYS } from "./config.js";
import { gustAt, judgeGate, shadowLateral, shadowSharpness, stepFlight } from "./physics.js";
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
};

function freshPlane() {
  return {
    x: 0, alt: 240, speed: 118, heading: 82, bank: 0, pitchVis: 0,
    throttle: 0.62, dist: 0, flaring: false, rudderBonus: 1, engineBonus: 1,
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
  state.dawnLeft = 90;
  state.valleyDamage = false;
  state.valleyGatesHit = 0;
  state.showRunway = index === VALLEYS.length - 1;
  state.sunStep = Math.min(SUN_STEPS - 1, index * 2);
  if (!keepScore) {
    const frame = AIRFRAMES[state.airframeIndex];
    state.score = 0; state.combo = 0; state.bestCombo = 0;
    state.gatesHit = 0; state.twinHit = 0; state.valleysDone = 0;
    state.feats = new Set(); state.lastFeat = null; state.log = [];
    state.hullMax = frame.hull; state.hull = frame.hull;
    state.fuelMax = frame.fuel; state.fuel = frame.fuel;
    state.lensBonus = 0;
    state.flareRecharge = 9;
    state.plane.rudderBonus = 1; state.plane.engineBonus = 1;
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
}

function endGame(won, reason) {
  state.mode = won ? "won" : "lost";
  state.endReason = reason;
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

function judgeCrossedGate(gate) {
  gate.judged = true;
  const spec = GATE_TYPES[gate.type];
  const verdict = judgeGate(gate, state.plane, state.shadowX, state.sharpness);
  gate.result = verdict.result;
  if (verdict.result === "hit") {
    state.combo += 1;
    state.bestCombo = Math.max(state.bestCombo, state.combo);
    const points = Math.round((spec.points + verdict.quality * 80) * (1 + (state.combo - 1) * 0.15));
    state.score += points;
    state.gatesHit += 1;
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
    if (gate.type === VALLEYS[state.valleyIndex].contractKind
      || (gate.type === "twin" && VALLEYS[state.valleyIndex].contractKind !== "twin")) {
      state.contractCount += 1;
      if (!state.contractDone && state.contractCount >= VALLEYS[state.valleyIndex].contractNeed
        && !(VALLEYS[state.valleyIndex].noDamage && state.valleyDamage)) {
        state.contractDone = true;
        state.score += 300;
        log(`contract complete +300 · ${VALLEYS[state.valleyIndex].town} wakes`);
        banner("CONTRACT COMPLETE +300");
      }
    }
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
    log(`${spec.label} missed — watch the alignment track`);
    banner(`${spec.label} MISSED`, 1.6);
    audio.miss();
  }
}

function checkObstacles(prevDist) {
  state.inCloud = false;
  for (const ob of state.world.obstacles) {
    const rel = ob.dist - state.plane.dist;
    if (ob.kind === "cloud" && rel > -120 && rel < 260
      && Math.abs(state.plane.x - ob.x) < 0.38 && state.plane.alt > ob.alt - 70) {
      state.inCloud = true;
    }
    if (ob.hit || prevDist >= ob.dist || state.plane.dist < ob.dist) continue;
    ob.hit = true;
    if (ob.kind === "tower" && Math.abs(state.plane.x - ob.x) < 0.10 && state.plane.alt < ob.height) {
      damage(26, "clipped a tower — hull screaming");
      awardFeat("Tower Grazer");
    } else if (ob.kind === "birds" && Math.abs(state.plane.x - ob.x) < 0.13
      && Math.abs(state.plane.alt - ob.alt) < 48) {
      damage(14, "bird strike through the flock");
    } else if (ob.kind === "tower" && Math.abs(state.plane.x - ob.x) < 0.2 && state.plane.alt < ob.height + 40) {
      awardFeat("Tower Grazer");
      log("grazed a tower and lived");
    }
  }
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
  state.sharpness = shadowSharpness(
    state.plane.alt, AIRFRAMES[state.airframeIndex].shadowSharp,
    state.lensBonus, state.inCloud, state.plane.flaring,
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
  if (Math.abs(state.windNow) > 0.2) awardFeat("Wind Wrestler");
  state.flareCooldown = Math.max(0, state.flareCooldown - dt);
  if (state.flareTime > 0) {
    state.flareTime -= dt;
    state.plane.flaring = state.flareTime > 0;
  }
  stepFlight(state.plane, readInput(), dt, AIRFRAMES[state.airframeIndex], state.windNow * 0.35, 0);
  state.fuel -= (0.30 + state.plane.throttle * 0.34) * dt;
  state.dawnLeft -= dt;
  checkObstacles(prevDist);
  if (state.mode !== "play") return;
  updateDerived(dt);
  for (const gate of state.world.gates) {
    if (!gate.judged && prevDist < gate.dist && state.plane.dist >= gate.dist) {
      judgeCrossedGate(gate);
      updateDerived(0);
    }
  }
  if (state.fuel <= 0) return endGame(false, "Out of fuel at first light. Glide to the furrows and walk home.");
  if (state.dawnLeft <= 0) return endGame(false, "The sun took the shadow. Noon is no place for this game.");
  if (state.plane.dist >= state.world.length) {
    state.valleysDone = state.valleyIndex + 1;
    if (!state.valleyDamage) awardFeat("Untouched Valley");
    if (state.valleyGatesHit === 6) awardFeat("Perfect Valley");
    if (state.fuel > state.fuelMax * 0.55) awardFeat("Fuel Miser");
    if (state.dawnLeft > 45) awardFeat("Dawn Sprinter");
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
    + `Score ${state.score}.`;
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
  if (name === "title") {
    state.mode = "title";
    state.time = 4.2;
    state.plane.dist = 1500; state.plane.x = -0.12; state.plane.alt = 268;
    state.score = 0;
    updateDerived(0);
  } else if (name === "cover") {
    startValley(2, false);
    state.mode = "play";
    state.time = 9.4;
    const twin = state.world.gates[2];
    state.world.gates[0].judged = true; state.world.gates[0].result = "hit";
    state.world.gates[1].judged = true; state.world.gates[1].result = "hit";
    state.plane.dist = twin.dist - 300;
    state.plane.x = -0.24;
    state.plane.alt = twin.alt + 14;
    state.windNow = 0.11;
    state.plane.speed = 141; state.plane.heading = 84; state.plane.bank = -0.32;
    state.plane.throttle = 0.74;
    state.score = 2980; state.combo = 4; state.bestCombo = 4;
    state.gatesHit = 13; state.twinHit = 2; state.contractCount = 3;
    state.hull = 86; state.fuel = 72; state.dawnLeft = 64;
    state.feats = new Set(["First Shadow", "Twin Threader", "Combo x3", "Farm Waker"]);
    state.lastFeat = "Twin Threader";
    state.log = ["— The Long Furrows · Furrowgate", "SHADOW GATE landed +128 (combo x3)",
      "AIR RING landed +146 (combo x4)", "★ feat: Twin Threader", "twin gate ahead — plane AND shadow"];
    banner("TWIN GATE — PLANE AND SHADOW!", 99);
    updateDerived(0);
    burst(twin.x, 300, "#ff5d8f", 18);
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
    state.hull = 64; state.fuel = 38; state.dawnLeft = 41;
    state.feats = new Set(FEATS.slice(0, 14));
    state.lastFeat = "Bell Ringer";
    state.log = ["— Noonshadow Vale · Noonshadow", "TWIN GATE landed +312 (combo x6)",
      "★ feat: Bell Ringer", "runway in sight — shadow almost gone"];
    banner("NOONSHADOW — THE SHADOW IS ALMOST GONE!", 99);
    updateDerived(0);
    burst(twin.x, 380, "#ffd166", 18);
  } else if (name === "upgrade") {
    startValley(0, false);
    state.mode = "upgrade";
    state.time = 6.1;
    state.plane.dist = 2600; state.plane.x = 0.22; state.plane.alt = 292;
    state.score = 1320; state.gatesHit = 5; state.valleysDone = 1;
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
    state.feats = new Set(FEATS.slice(0, 17));
    state.endReason = "All six valleys woken, runway ahead, shadow folded neatly beneath you. +500";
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

window.__longshadow = { state, startGame, version: "1.0.0" };
