// LONGSHADOW content tables. Every number in the entry title is counted from
// these tables: 6 valleys x 6 gates = 36 dawn gates, 6 valleys x 2 dawn
// kites = 12 shade kites, 6 valleys x 3 farmsteads = 18 farmsteads to wake,
// 3 airframes, 12 sun angle steps across the dawn, 29 feats.

export const SUN_STEPS = 12; // sun climbs one step every half valley
export const GATES_PER_VALLEY = 6;
export const FARMSTEADS_PER_VALLEY = 3; // shadow wakes them, windows light
export const KITES_PER_VALLEY = 2; // dawn kites whose shade sharpens yours

export const AIRFRAMES = [
  {
    id: "kestrel", name: "KESTREL K-2", role: "Balanced dawn runner",
    speed: 1.0, agility: 1.0, shadowSharp: 1.0, hull: 100, fuel: 100,
    paint: "#e8572a", stripe: "#ffd166", blurb: "Honest shadow, honest rudder.",
  },
  {
    id: "albatross", name: "ALBATROSS A-9", role: "Slow, razor-sharp shadow",
    speed: 0.82, agility: 0.8, shadowSharp: 1.35, hull: 120, fuel: 130,
    paint: "#2a9d8f", stripe: "#f4f1de", blurb: "A shadow you could thread a needle with.",
  },
  {
    id: "dart", name: "DART D-1", role: "Fast, twitchy, blurry shadow",
    speed: 1.28, agility: 1.35, shadowSharp: 0.72, hull: 80, fuel: 85,
    paint: "#4361ee", stripe: "#ffcf56", blurb: "Arrives early. Aims approximately.",
  },
];

// sunDir: which way the shadow falls (-1 = west of the plane, +1 = east).
// As the sun climbs the 12 steps, the shadow offset shrinks toward the plane
// and the gates tighten, so the last valley is flown almost shadowless.
export const VALLEYS = [
  {
    name: "First Light Fields", sunDir: -1, wind: 0.04, gateRadius: 0.20,
    contract: "Wake 2 farmsteads with your shadow", contractNeed: 2, contractKind: "farm",
    sky: ["#2b2a5e", "#b84a6e", "#ffb35c"], field: ["#7a9a3d", "#a8b545", "#5d8438", "#c9a227"],
    mountain: "#3d3566", river: "#4cc9f0", town: "Emberwick",
  },
  {
    name: "Riverbend Terraces", sunDir: -1, wind: 0.08, gateRadius: 0.185,
    contract: "Thread 2 twin gates over the river", contractNeed: 2, contractKind: "twin",
    sky: ["#35356e", "#c75b6e", "#ffc46b"], field: ["#6f9a44", "#b5bd4e", "#87a83e", "#d9b23a"],
    mountain: "#463b70", river: "#38b6d9", town: "Millrace",
  },
  {
    name: "The Long Furrows", sunDir: 1, wind: 0.11, gateRadius: 0.17,
    contract: "Land 5 shadow gates in one dawn", contractNeed: 5, contractKind: "shadow",
    sky: ["#3d3a78", "#d96c5f", "#ffd07a"], field: ["#86a83e", "#c2b84a", "#6d9440", "#e0bc42"],
    mountain: "#50447c", river: "#4cc9f0", town: "Furrowgate",
  },
  {
    name: "Cinder Flats", sunDir: 1, wind: 0.15, gateRadius: 0.16,
    contract: "Clear 3 air rings above the flats", contractNeed: 3, contractKind: "air",
    sky: ["#474086", "#e07a52", "#ffda8a"], field: ["#9aa544", "#cbb54e", "#7d9a42", "#e8c84e"],
    mountain: "#5a4d88", river: "#5fd0e8", town: "Cinderford",
  },
  {
    name: "Bellweather Downs", sunDir: -1, wind: 0.19, gateRadius: 0.15,
    contract: "Ring both twin gates, no hull damage", contractNeed: 2, contractKind: "twin", noDamage: true,
    sky: ["#514a94", "#e8894f", "#ffe39a"], field: ["#8fae46", "#d3bd52", "#759c44", "#f0d058"],
    mountain: "#65579a", river: "#6fd8ec", town: "Bellweather",
  },
  {
    name: "Noonshadow Vale", sunDir: -1, wind: 0.23, gateRadius: 0.14,
    contract: "Land the final shadow before noon", contractNeed: 4, contractKind: "shadow",
    sky: ["#5b55a4", "#f0984a", "#ffecaa"], field: ["#97b44a", "#dbc35a", "#7fa348", "#f6d862"],
    mountain: "#7063a8", river: "#82e0f0", town: "Noonshadow",
  },
];

export const FEATS = [
  "First Shadow", "Twin Threader", "Combo x3", "Combo x5", "Combo x8",
  "Low and Long", "High Noon Aim", "Flare Save", "Near Miss Artist",
  "Farm Waker", "River Threader", "Furrow Runner", "Cinder Clearer",
  "Bell Ringer", "Noonshadow", "Untouched Valley", "Fuel Miser",
  "Torn Shadow", "Cloud Blind", "Tower Grazer", "Shadow Mended",
  "Perfect Valley", "Shadow Sniper", "Full Dawn",
  "Shade Lock", "Kite Shepherd", "Eclipse Mend", "Lantern Chain", "Still Lit",
];

export const UPGRADES = [
  { id: "lens", name: "Shadow Lens", desc: "+18% shadow sharpness: gates forgive more" },
  { id: "hull", name: "Riveted Hull", desc: "+30 hull, patched and proud" },
  { id: "tank", name: "Dawn Tank", desc: "+35 fuel for the long morning" },
  { id: "rudder", name: "Feather Rudder", desc: "+20% agility against the wind" },
  { id: "engine", name: "Sunrise Engine", desc: "+12% speed, dawn clock feels slower" },
  { id: "flare", name: "Flare Chute", desc: "Flare recharges twice as fast" },
];

export const GATE_TYPES = {
  shadow: { label: "SHADOW GATE", color: "#ffd166", points: 100 },
  air: { label: "AIR RING", color: "#4cc9f0", points: 120 },
  twin: { label: "TWIN GATE", color: "#ff5d8f", points: 250 },
};
