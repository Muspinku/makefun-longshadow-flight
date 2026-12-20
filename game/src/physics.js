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

// A high plane casts a big, pale, forgiving shadow; a low plane a small,
// dark, precise one. Sharpness scales the gate radius that counts.
export function shadowSharpness(alt, airframeSharp, lensBonus, inCloud, flaring) {
  let s = airframeSharp + lensBonus;
  s *= 1.18 - (alt - ALT_MIN) / (ALT_MAX - ALT_MIN) * 0.42;
  if (inCloud) s *= 0.55;
  if (flaring) s *= 1.45;
  return Math.max(0.35, s);
}

export function judgeGate(gate, plane, shadowX, sharpness) {
  const r = gate.radius * sharpness;
  const shadowErr = Math.abs(shadowX - gate.x);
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

export function stepFlight(plane, input, dt, airframe, wind, gust) {
  const agility = airframe.agility * (plane.rudderBonus || 1);
  plane.bank += ((input.roll * 0.9) - plane.bank) * Math.min(1, dt * 5);
  plane.x += (plane.bank * 0.85 * agility + wind + gust) * dt;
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
