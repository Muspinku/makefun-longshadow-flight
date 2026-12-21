// Deterministic valley generation: the same seed always lays out the same
// 36 gates, towers, bird flocks and cloud banks, so a dawn can be learned.
import { FARMSTEADS_PER_VALLEY, GATES_PER_VALLEY, KITES_PER_VALLEY, VALLEYS } from "./config.js";

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Gate type pattern per valley: shadow gates teach the core verb first,
// air rings and twin gates layer on as the sun climbs.
const PATTERNS = [
  ["shadow", "shadow", "air", "shadow", "shadow", "twin"],
  ["shadow", "air", "twin", "shadow", "air", "twin"],
  ["shadow", "shadow", "twin", "air", "shadow", "twin"],
  ["air", "shadow", "air", "twin", "shadow", "twin"],
  ["shadow", "twin", "air", "shadow", "twin", "twin"],
  ["twin", "shadow", "air", "twin", "shadow", "twin"],
];

export function buildValley(valleyIndex, seed = 20261220) {
  const rng = mulberry32(seed + valleyIndex * 7919);
  const valley = VALLEYS[valleyIndex];
  const gates = [];
  let dist = 900;
  for (let i = 0; i < GATES_PER_VALLEY; i++) {
    const type = PATTERNS[valleyIndex][i];
    gates.push({
      index: i, type, dist,
      x: (rng() * 2 - 1) * 0.72,
      alt: 130 + Math.floor(rng() * 220),
      radius: valley.gateRadius,
      judged: false, result: null,
    });
    dist += 1150 + Math.floor(rng() * 350);
  }
  const obstacles = [];
  for (let d = 650; d < dist; d += 520 + Math.floor(rng() * 420)) {
    const kind = rng() < 0.45 ? "tower" : rng() < 0.75 ? "birds" : "cloud";
    obstacles.push({
      kind, dist: d, x: (rng() * 2 - 1) * 0.85,
      height: kind === "tower" ? 120 + Math.floor(rng() * 200) : 0,
      alt: kind === "birds" ? 120 + Math.floor(rng() * 240) : 240 + Math.floor(rng() * 140),
      hit: false, phase: rng() * Math.PI * 2,
    });
  }
  const scenery = [];
  for (let i = 0; i < 90; i++) {
    scenery.push({
      dist: Math.floor(rng() * (dist + 1600)),
      x: (rng() * 2 - 1) * 1.6,
      kind: ["tree", "house", "barn", "silo", "hay"][Math.floor(rng() * 5)],
      s: 0.7 + rng() * 0.9, lit: rng() < 0.6,
    });
  }
  // 3 farmsteads per valley, 18 across the dawn, on their own seed stream
  // so gate/obstacle layout never shifts when they are tuned. A farmstead
  // wakes when the shadow (or either torn fragment) sweeps across it.
  const farmRng = mulberry32(seed + valleyIndex * 104729 + 17);
  const farmsteads = [];
  for (let i = 0; i < FARMSTEADS_PER_VALLEY; i++) {
    farmsteads.push({
      index: i,
      dist: Math.floor((dist + 700) * (0.20 + i * 0.30) + (farmRng() * 2 - 1) * 260),
      x: (farmRng() * 2 - 1) * 0.92,
      woken: false, phase: farmRng() * Math.PI * 2,
    });
  }
  // 2 dawn kites per valley, 12 across the dawn, on their own seed stream.
  // Each kite circles a thermal anchor; its moving ground shade is where a
  // pilot parks their own shadow to sharpen it (see physics shadeLock).
  const kiteRng = mulberry32(seed + valleyIndex * 31337 + 91);
  const kites = [];
  for (let i = 0; i < KITES_PER_VALLEY; i++) {
    kites.push({
      index: i,
      dist: Math.floor((dist + 700) * (0.34 + i * 0.42) + (kiteRng() * 2 - 1) * 300),
      x: (kiteRng() * 2 - 1) * 0.55,
      alt: 300 + Math.floor(kiteRng() * 80),
      phase: kiteRng() * Math.PI * 2,
      orbit: 0.24 + kiteRng() * 0.12,
    });
  }
  return { gates, obstacles, scenery, farmsteads, kites, length: dist + 700 };
}

export function totalKites() {
  return VALLEYS.length * KITES_PER_VALLEY;
}

export function totalGates() {
  return VALLEYS.length * GATES_PER_VALLEY;
}

export function totalFarmsteads() {
  return VALLEYS.length * FARMSTEADS_PER_VALLEY;
}
