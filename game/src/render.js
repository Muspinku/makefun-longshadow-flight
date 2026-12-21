// Canvas renderer: dawn sky, perspective farmland, the aircraft, its long
// shadow, gates ahead, and a dense instrument HUD. Everything is drawn from
// live game state; screenshots are real frames of this code.
import { AIRFRAMES, FEATS, GATE_TYPES, SUN_STEPS, VALLEYS } from "./config.js";
import { kiteAt, kiteShadeX, lanternBonus, riverXAt, handlingProfile, storyLine } from "./physics.js";

export function panel(ctx, x, y, w, h, alpha = 0.72) {
  ctx.save();
  ctx.fillStyle = `rgba(16,14,38,${alpha})`;
  ctx.strokeStyle = "rgba(255,209,102,0.55)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function text(ctx, str, x, y, size, color = "#fff7e6", align = "left", weight = 700) {
  ctx.save();
  ctx.font = `${weight} ${size}px "Trebuchet MS", Verdana, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.shadowColor = "rgba(0,0,0,0.65)";
  ctx.shadowBlur = 3;
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
  ctx.restore();
}

// Word-wrap one emergent story sentence into a panel; returns lines drawn.
export function wrapText(ctx, str, x, y, maxW, size, color, lineH, maxLines = 3) {
  ctx.save();
  ctx.font = `700 ${size}px "Trebuchet MS", Verdana, sans-serif`;
  const words = String(str).split(" ");
  const lines = [];
  let line = "";
  for (const word of words) {
    if (line && ctx.measureText(`${line} ${word}`).width > maxW) { lines.push(line); line = word; }
    else line = line ? `${line} ${word}` : word;
  }
  if (line) lines.push(line);
  ctx.restore();
  lines.slice(0, maxLines).forEach((l, i) => text(ctx, l, x, y + i * lineH, size, color, "left", 700));
  return Math.min(lines.length, maxLines);
}

export function bar(ctx, x, y, w, h, frac, color, label, value) {
  ctx.save();
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  ctx.beginPath(); ctx.roundRect(x, y, w, h, h / 2); ctx.fill();
  ctx.fillStyle = color;
  const fw = Math.max(0, Math.min(1, frac)) * w;
  if (fw > 2) { ctx.beginPath(); ctx.roundRect(x, y, fw, h, h / 2); ctx.fill(); }
  ctx.restore();
  text(ctx, label, x, y - 11, 10.5, "#ffe9bd", "left", 800);
  text(ctx, value, x + w, y - 9, 11, "#ffffff", "right", 800);
}

function horizonY(H) { return H * 0.40; }

// Project a world lateral position x (-1.6..1.6) at distance ahead to screen.
// At distance 0 the mapping matches the plane/shadow mapping exactly, so a
// shadow that visually sits in a ground ring really is judged inside it.
export function project(state, W, H, x, distAhead) {
  const t = 150 / (150 + Math.max(0, distAhead));
  const camShift = state.plane.x * 0.35 * (1 - t);
  const sx = W / 2 + (x - camShift) * W * 0.27 * (0.22 + 0.78 * t) / Math.max(0.22, t) * t;
  const sy = horizonY(H) + (H * 1.04 - horizonY(H)) * Math.pow(t, 1.3);
  return { x: sx, y: sy, t };
}

export function altScreenY(alt, H) {
  return H * 0.80 - ((alt - 40) / 390) * H * 0.38;
}

export function planeScreen(state, W, H) {
  const p = state.plane;
  return {
    x: W / 2 + p.x * W * 0.27,
    y: altScreenY(p.alt, H) + Math.sin(state.time * 2.2) * 2.5,
  };
}

export function shadowScreen(state, W, H) {
  return { x: W / 2 + state.shadowX * W * 0.27, y: H * 0.755 };
}

function drawSky(ctx, state, W, H) {
  const valley = VALLEYS[state.valleyIndex];
  const g = ctx.createLinearGradient(0, 0, 0, horizonY(H) * 1.25);
  g.addColorStop(0, valley.sky[0]);
  g.addColorStop(0.62, valley.sky[1]);
  g.addColorStop(1, valley.sky[2]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, horizonY(H) + 2);
  // Stars fading as dawn breaks.
  ctx.save();
  const starAlpha = Math.max(0, 0.8 - state.sunStep * 0.09);
  ctx.fillStyle = `rgba(255,255,255,${starAlpha})`;
  for (let i = 0; i < 70; i++) {
    const sx = (i * 173.3) % W;
    const sy = (i * 97.7) % (H * 0.3);
    ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.restore();
  // The sun: low at first light, climbing its 12 steps toward noon.
  const climb = state.sunStep / (SUN_STEPS - 1);
  const sunX = W / 2 - valley.sunDir * W * (0.36 - climb * 0.16);
  const sunY = horizonY(H) - 8 - climb * H * 0.30;
  const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, H * 0.55);
  glow.addColorStop(0, "rgba(255,236,170,0.95)");
  glow.addColorStop(0.25, "rgba(255,180,92,0.45)");
  glow.addColorStop(1, "rgba(255,150,80,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, horizonY(H) + 4);
  ctx.save();
  ctx.fillStyle = "#fff3c4";
  ctx.beginPath(); ctx.arc(sunX, sunY, H * 0.045 + climb * 6, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "rgba(255,220,150,0.5)";
  ctx.lineWidth = 3;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + state.time * 0.02;
    ctx.beginPath();
    ctx.moveTo(sunX + Math.cos(a) * H * 0.06, sunY + Math.sin(a) * H * 0.06);
    ctx.lineTo(sunX + Math.cos(a) * H * 0.10, sunY + Math.sin(a) * H * 0.10);
    ctx.stroke();
  }
  ctx.restore();
  // Soft sun rays fanning across the dawn, opposite the shadow's throw.
  ctx.save();
  ctx.lineCap = "round";
  for (let i = 0; i < 5; i++) {
    const spread = (i - 2) * 0.16;
    ctx.strokeStyle = `rgba(255,214,140,${0.10 - Math.abs(i - 2) * 0.018})`;
    ctx.lineWidth = H * (0.055 - Math.abs(i - 2) * 0.008);
    ctx.beginPath();
    ctx.moveTo(sunX, sunY);
    ctx.lineTo(sunX + valley.sunDir * W * 0.85, sunY + H * (0.34 + spread));
    ctx.stroke();
  }
  ctx.restore();
  // Layered mountain ridges.
  for (let layer = 0; layer < 2; layer++) {
    ctx.save();
    ctx.fillStyle = valley.mountain;
    ctx.globalAlpha = layer === 0 ? 0.55 : 0.9;
    ctx.beginPath();
    ctx.moveTo(0, horizonY(H));
    for (let i = 0; i <= 16; i++) {
      const mx = (i / 16) * W;
      const peak = Math.abs(Math.sin(i * 2.7 + layer * 5 + state.valleyIndex)) * H * (0.13 - layer * 0.045);
      ctx.lineTo(mx, horizonY(H) - peak - layer * 4);
    }
    ctx.lineTo(W, horizonY(H));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function drawFields(ctx, state, W, H) {
  const valley = VALLEYS[state.valleyIndex];
  const base = ctx.createLinearGradient(0, horizonY(H), 0, H);
  base.addColorStop(0, valley.field[2]);
  base.addColorStop(1, valley.field[0]);
  ctx.fillStyle = base;
  ctx.fillRect(0, horizonY(H), W, H - horizonY(H));
  const rowDepth = 170;
  const scroll = state.plane.dist % rowDepth;
  const rowBase = Math.floor(state.plane.dist / rowDepth);
  for (let row = 15; row >= 0; row--) {
    const d0 = row * rowDepth - scroll;
    const d1 = d0 + rowDepth;
    for (let col = -8; col < 8; col++) {
      const x0 = col * 0.55;
      const x1 = x0 + 0.55;
      const a = project(state, W, H, x0, Math.max(0, d0));
      const b = project(state, W, H, x1, Math.max(0, d0));
      const c = project(state, W, H, x1, d1);
      const d = project(state, W, H, x0, d1);
      ctx.fillStyle = valley.field[Math.abs(rowBase + row + col * 2) % valley.field.length];
      ctx.beginPath();
      ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "rgba(60,50,20,0.25)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
  // Ploughed furrows raking across the fields, so the ground has grain and
  // the long shadow has something to stretch over.
  ctx.save();
  ctx.strokeStyle = "rgba(46,64,22,0.20)";
  ctx.lineCap = "round";
  for (let d = 40; d < 2200; d += 85) {
    const t = 150 / (150 + d);
    ctx.lineWidth = Math.max(1, 3.2 * t);
    ctx.beginPath();
    for (let x = -1.8; x <= 1.81; x += 0.3) {
      const p = project(state, W, H, x, d + Math.sin(x * 2.1) * 26);
      if (x === -1.8) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
  }
  ctx.restore();
  // Rolling contour bands so the valley floor reads as hills, not a chess
  // board: broad sine swells raking diagonally across the fields.
  ctx.save();
  for (let band = 0; band < 7; band++) {
    const dBase = 160 + band * 320 - (state.plane.dist % 320);
    ctx.strokeStyle = band % 2 ? "rgba(255,236,170,0.07)" : "rgba(38,52,20,0.09)";
    ctx.lineWidth = 15 - band * 1.4;
    ctx.beginPath();
    for (let x = -1.9; x <= 1.91; x += 0.19) {
      const p = project(state, W, H, x, Math.max(0, dBase + Math.sin(x * 1.7 + band * 2.3) * 150));
      if (x === -1.9) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
  }
  ctx.restore();
  // Dawn warmth pooling on the sun side of the valley floor.
  ctx.save();
  const sunSideX = valley.sunDir < 0 ? W : 0;
  const warm = ctx.createLinearGradient(sunSideX, 0, W - sunSideX, 0);
  warm.addColorStop(0, "rgba(255,176,92,0.20)");
  warm.addColorStop(0.55, "rgba(255,176,92,0)");
  ctx.fillStyle = warm;
  ctx.fillRect(0, horizonY(H), W, H - horizonY(H));
  ctx.restore();
  // River winding through the valley and a dirt road beside it. The river's
  // centre line is riverXAt() from physics: skim it low to mend a torn
  // shadow in its mist.
  for (const [offset, color, width] of [[0.62, valley.river, 11], [-0.78, "#cbb27a", 7]]) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineCap = "round";
    for (let d = 2200; d > 0; d -= 130) {
      const wx = offset === 0.62
        ? riverXAt(d + state.plane.dist)
        : offset + Math.sin((d + state.plane.dist) / 620 + offset * 4) * 0.22;
      const wx2 = offset === 0.62
        ? riverXAt(Math.max(0, d - 130) + state.plane.dist)
        : offset + Math.sin((d - 130 + state.plane.dist) / 620 + offset * 4) * 0.22;
      const p1 = project(state, W, H, wx, d);
      const p2 = project(state, W, H, wx2, Math.max(0, d - 130));
      ctx.lineWidth = Math.max(1, width * p1.t * 2.2);
      ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
    }
    ctx.restore();
  }
  if (state.showRunway) drawRunway(ctx, state, W, H);
}

function drawRunway(ctx, state, W, H) {
  const near = project(state, W, H, 0.95, 60);
  const far = project(state, W, H, 0.95, 1500);
  const wNear = W * 0.075;
  const wFar = W * 0.008;
  ctx.save();
  ctx.fillStyle = "#3c4048";
  ctx.beginPath();
  ctx.moveTo(near.x - wNear, near.y); ctx.lineTo(near.x + wNear, near.y);
  ctx.lineTo(far.x + wFar, far.y); ctx.lineTo(far.x - wFar, far.y);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "#ffffff";
  ctx.setLineDash([14, 12]);
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(near.x, near.y); ctx.lineTo(far.x, far.y); ctx.stroke();
  ctx.setLineDash([]);
  for (let i = 0; i < 6; i++) {
    const t = i / 6;
    const lx = near.x - wNear + (far.x - wFar - (near.x - wNear)) * t;
    const rx = near.x + wNear + (far.x + wFar - (near.x + wNear)) * t;
    const ly = near.y + (far.y - near.y) * t;
    ctx.fillStyle = "#ffd166";
    ctx.beginPath(); ctx.arc(lx, ly, 4 - t * 2.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(rx, ly, 4 - t * 2.4, 0, Math.PI * 2); ctx.fill();
  }
  text(ctx, "NOONSHADOW STRIP", far.x, far.y - 16, 13, "#ffffff", "center", 800);
  ctx.restore();
}

function drawScenery(ctx, state, W, H) {
  const items = state.world.scenery
    .map((s) => ({ ...s, rel: s.dist - (state.plane.dist % 9000) }))
    .filter((s) => s.rel > 30 && s.rel < 2100)
    .sort((a, b) => b.rel - a.rel);
  for (const s of items) {
    const p = project(state, W, H, s.x, s.rel);
    const size = 34 * p.t * s.s * (H / 480);
    if (size < 2) continue;
    ctx.save();
    ctx.translate(p.x, p.y);
    if (s.kind === "tree") {
      ctx.fillStyle = "#5a4028";
      ctx.fillRect(-size * 0.05, -size * 0.5, size * 0.1, size * 0.5);
      ctx.fillStyle = "#2f6b33";
      ctx.beginPath(); ctx.arc(0, -size * 0.72, size * 0.42, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#3d8542";
      ctx.beginPath(); ctx.arc(-size * 0.2, -size * 0.55, size * 0.3, 0, Math.PI * 2); ctx.fill();
    } else if (s.kind === "hay") {
      ctx.fillStyle = "#e3c15c";
      ctx.beginPath(); ctx.ellipse(0, -size * 0.18, size * 0.34, size * 0.22, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#b8933a"; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(0, -size * 0.18, size * 0.2, size * 0.13, 0, 0, Math.PI * 2); ctx.stroke();
    } else {
      const w = size * (s.kind === "barn" ? 1.1 : 0.8);
      const h = size * (s.kind === "silo" ? 1.5 : 0.62);
      ctx.fillStyle = s.kind === "barn" ? "#a63d2f" : s.kind === "silo" ? "#b8bcc4" : "#e8dcc3";
      ctx.fillRect(-w / 2, -h, w, h);
      ctx.fillStyle = "#5e3a2e";
      ctx.beginPath();
      ctx.moveTo(-w / 2 - 3, -h); ctx.lineTo(0, -h - size * 0.34); ctx.lineTo(w / 2 + 3, -h);
      ctx.closePath(); ctx.fill();
      if (s.lit) {
        ctx.fillStyle = "#ffd166";
        ctx.fillRect(-w * 0.28, -h * 0.66, Math.max(2, size * 0.13), Math.max(2, size * 0.13));
        ctx.fillRect(w * 0.12, -h * 0.66, Math.max(2, size * 0.13), Math.max(2, size * 0.13));
      }
    }
    ctx.restore();
  }
}

// 18 farmsteads, 3 per valley. Asleep: dark windows, long dawn shadow of
// its own. Woken by your shadow sweeping over it: every window lit, halo
// on the yard, chimney smoke up. The counter lives in the HUD.
function drawFarmsteads(ctx, state, W, H) {
  const valley = VALLEYS[state.valleyIndex];
  const farms = [...state.world.farmsteads]
    .map((f) => ({ ...f, rel: f.dist - state.plane.dist }))
    .filter((f) => f.rel > -40 && f.rel < 2100)
    .sort((a, b) => b.rel - a.rel);
  for (const farm of farms) {
    const p = project(state, W, H, farm.x, Math.max(0, farm.rel));
    const s = p.t * (H / 480);
    if (s < 0.04) continue;
    ctx.save();
    ctx.translate(p.x, p.y);
    // The farmstead's own long shadow, thrown the same way as yours.
    ctx.fillStyle = "rgba(29,24,54,0.35)";
    ctx.beginPath();
    ctx.ellipse(valley.sunDir * 62 * s, 3 * s, 74 * s, 9 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    if (farm.woken) {
      const halo = ctx.createRadialGradient(0, -18 * s, 4, 0, -18 * s, 95 * s);
      halo.addColorStop(0, "rgba(255,209,102,0.55)");
      halo.addColorStop(1, "rgba(255,209,102,0)");
      ctx.fillStyle = halo;
      ctx.beginPath(); ctx.arc(0, -18 * s, 95 * s, 0, Math.PI * 2); ctx.fill();
    }
    // Barn, house and silo cluster.
    const houseW = 78 * s, houseH = 44 * s;
    ctx.fillStyle = "#a63d2f";
    ctx.fillRect(-houseW * 1.05, -houseH * 0.82, houseW * 0.72, houseH * 0.82);
    ctx.fillStyle = "#5e3a2e";
    ctx.beginPath();
    ctx.moveTo(-houseW * 1.1, -houseH * 0.82);
    ctx.lineTo(-houseW * 0.69, -houseH * 1.22);
    ctx.lineTo(-houseW * 0.28, -houseH * 0.82);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#e8dcc3";
    ctx.fillRect(-houseW / 2, -houseH, houseW, houseH);
    ctx.fillStyle = "#7a4a35";
    ctx.beginPath();
    ctx.moveTo(-houseW / 2 - 5 * s, -houseH);
    ctx.lineTo(0, -houseH - 20 * s);
    ctx.lineTo(houseW / 2 + 5 * s, -houseH);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#b8bcc4";
    ctx.fillRect(houseW * 0.62, -houseH * 1.45, 15 * s, houseH * 1.45);
    ctx.fillStyle = "#8d929c";
    ctx.beginPath(); ctx.arc(houseW * 0.62 + 7.5 * s, -houseH * 1.45, 7.5 * s, Math.PI, 0); ctx.fill();
    // Windows: dark asleep, gold awake. Door and chimney smoke when woken.
    ctx.fillStyle = farm.woken ? "#ffd166" : "#2b2440";
    for (const wx of [-0.34, -0.08, 0.20]) {
      ctx.fillRect(wx * houseW, -houseH * 0.72, Math.max(2, 9 * s), Math.max(2, 11 * s));
    }
    ctx.fillStyle = farm.woken ? "#ffb35c" : "#3a2c22";
    ctx.fillRect(-4 * s, -houseH * 0.52, 9 * s, houseH * 0.52);
    if (farm.woken) {
      ctx.strokeStyle = "rgba(255,247,230,0.75)";
      ctx.lineWidth = Math.max(1.2, 3 * s);
      ctx.beginPath();
      ctx.moveTo(houseW * 0.3, -houseH - 14 * s);
      ctx.quadraticCurveTo(houseW * 0.42, -houseH - 34 * s, houseW * 0.3 + Math.sin(state.time * 2 + farm.phase) * 6 * s, -houseH - 52 * s);
      ctx.stroke();
    }
    // Emotional stakes, readable in one glance: asleep = still waiting for
    // your shadow before noon; woken = a lantern lit for you on the yard.
    if (s > 0.30 && farm.rel < 1000) {
      text(ctx, farm.remembered ? "STILL LIT FROM LAST DAWN" : farm.woken ? "LANTERN LIT FOR YOU" : "WAITING FOR YOUR SHADOW",
        0, -houseH - 34 * s, Math.max(11, 17 * s), farm.woken ? "#ffd166" : "#cfd2ff", "center", 900);
    }
    if (farm.woken) {
      const flicker = 0.85 + Math.sin(state.time * 7 + farm.phase) * 0.15;
      const glow = ctx.createRadialGradient(houseW * 0.85, -houseH * 0.9, 2, houseW * 0.85, -houseH * 0.9, 34 * s * flicker);
      glow.addColorStop(0, "rgba(255,220,140,0.95)");
      glow.addColorStop(1, "rgba(255,180,84,0)");
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(houseW * 0.85, -houseH * 0.9, 34 * s * flicker, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#fff3c4";
      ctx.beginPath(); ctx.arc(houseW * 0.85, -houseH * 0.9, Math.max(2.5, 6 * s), 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
}

// LANTERN CHAIN: glowing lanterns strung in an arc from every woken
// farmstead toward the next gate — the valley literally lights her way,
// and the ring at the end of the chain is wider (+6% per link, physics).
function drawLanternChain(ctx, state, W, H) {
  const chain = state.lanternChain || 0;
  if (!chain || !state.nextGate) return;
  const gate = state.nextGate;
  const gateRel = gate.dist - state.plane.dist;
  if (gateRel < -60 || gateRel > 2300) return;
  const end = project(state, W, H, gate.x, Math.max(0, gateRel));
  const woken = state.world.farmsteads.filter((f) => f.woken);
  ctx.save();
  for (const farm of woken) {
    const rel = farm.dist - state.plane.dist;
    const start = project(state, W, H, farm.x, Math.max(0, rel));
    const lift = Math.min(190, 60 + Math.abs(end.x - start.x) * 0.22);
    const midX = (start.x + end.x) / 2;
    const midY = Math.min(start.y, end.y) - lift;
    ctx.strokeStyle = "rgba(255,209,102,0.55)";
    ctx.lineWidth = 3.2;
    ctx.setLineDash([2, 7]);
    ctx.beginPath();
    ctx.moveTo(start.x, start.y - 30 * start.t * (H / 480));
    ctx.quadraticCurveTo(midX, midY, end.x, end.y - 26 * end.t * (H / 480));
    ctx.stroke();
    ctx.setLineDash([]);
    // Lanterns along the arc, one glowing bead per link-step.
    for (let i = 1; i <= 7; i++) {
      const u = i / 8;
      const bx = (1 - u) * (1 - u) * start.x + 2 * (1 - u) * u * midX + u * u * end.x;
      const by = (1 - u) * (1 - u) * (start.y - 30 * start.t * (H / 480))
        + 2 * (1 - u) * u * midY + u * u * (end.y - 26 * end.t * (H / 480));
      const r = 7 + Math.sin(state.time * 6 + i * 1.3 + farm.phase) * 1.6;
      const glow = ctx.createRadialGradient(bx, by, 1, bx, by, r * 3.4);
      glow.addColorStop(0, "rgba(255,226,150,0.95)");
      glow.addColorStop(1, "rgba(255,180,84,0)");
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(bx, by, r * 3.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#fff3c4";
      ctx.beginPath(); ctx.arc(bx, by, r * 0.55, 0, Math.PI * 2); ctx.fill();
    }
  }
  text(ctx, lanternBonus(chain).label, end.x, end.y - 64 * end.t * (H / 480) - 18,
    15, "#ffd166", "center", 900);
  ctx.restore();
}

function drawGate(ctx, state, W, H, gate) {
  const rel = gate.dist - state.plane.dist;
  if (rel < -60 || rel > 2300) return;
  const spec = GATE_TYPES[gate.type];
  const ground = project(state, W, H, gate.x, Math.max(0, rel));
  const rx = Math.max(7, gate.radius * W * 0.27 * (0.12 + 0.88 * ground.t) * 3.25);
  const isNext = state.nextGate === gate;
  const pulse = isNext ? 1 + Math.sin(state.time * 5) * 0.05 : 1;
  ctx.save();
  if (gate.judged) ctx.globalAlpha = 0.35;
  else if (!isNext) ctx.globalAlpha = 0.5;
  // Light pillar so the gate reads from far away.
  const pillar = ctx.createLinearGradient(0, ground.y - H * 0.46 * ground.t, 0, ground.y);
  pillar.addColorStop(0, "rgba(255,255,255,0)");
  pillar.addColorStop(1, spec.color + "88");
  ctx.fillStyle = pillar;
  ctx.fillRect(ground.x - rx * 0.42, ground.y - H * 0.46 * ground.t, rx * 0.84, H * 0.46 * ground.t);
  if (gate.type !== "air") {
    // Halo first, then the ring, then the bullseye the shadow must cover.
    ctx.strokeStyle = (gate.result === "hit" ? "#7CFC9A" : spec.color) + "55";
    ctx.lineWidth = Math.max(5, 22 * ground.t);
    ctx.beginPath();
    ctx.ellipse(ground.x, ground.y, rx * pulse, rx * 0.40 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = gate.result === "hit" ? "#7CFC9A" : spec.color;
    ctx.lineWidth = Math.max(3, 11 * ground.t);
    ctx.beginPath();
    ctx.ellipse(ground.x, ground.y, rx * pulse, rx * 0.40 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.85)";
    ctx.lineWidth = Math.max(1.2, 3 * ground.t);
    ctx.beginPath();
    ctx.ellipse(ground.x, ground.y, rx * 0.52 * pulse, rx * 0.21 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.ellipse(ground.x, ground.y, Math.max(2, rx * 0.09), Math.max(1.2, rx * 0.045), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (gate.type !== "shadow") {
    const altY = altScreenY(gate.alt, H);
    const ringY = horizonY(H) + (altY - horizonY(H)) * ground.t;
    const rr = rx * 0.82 * pulse;
    ctx.strokeStyle = gate.result === "hit" ? "#7CFC9A" : spec.color;
    ctx.lineWidth = Math.max(2, 8 * ground.t);
    ctx.beginPath(); ctx.arc(ground.x, ringY, rr, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.8)";
    ctx.lineWidth = Math.max(1, 2.5 * ground.t);
    ctx.beginPath(); ctx.arc(ground.x, ringY, rr * 0.8, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const a = state.time * 1.6 + (i * Math.PI) / 2;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(ground.x + Math.cos(a) * rr, ringY + Math.sin(a) * rr, Math.max(1.5, 4 * ground.t), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (isNext && rel > 0 && state.mode === "play") {
    // Label rides above the ring itself, clear of cloud banks and the plane.
    const altY = altScreenY(gate.alt, H);
    const ringTop = gate.type === "shadow"
      ? ground.y - rx * 0.40
      : horizonY(H) + (altY - horizonY(H)) * ground.t - rx * 0.82;
    const labelY = Math.max(92, ringTop - 44);
    const labelX = Math.max(210, Math.min(W - 380, ground.x + (state.plane.x > gate.x ? -155 : 155)));
    panel(ctx, labelX - 98, labelY - 16, 196, 32, 0.78);
    text(ctx, `${spec.label} · ${Math.max(0, Math.round(rel))} m`, labelX, labelY, 15, spec.color, "center", 900);
    ctx.strokeStyle = spec.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(labelX, labelY + 16);
    ctx.lineTo(ground.x, ringTop + 4);
    ctx.stroke();
  }
  ctx.restore();
}

function drawObstacles(ctx, state, W, H) {
  for (const ob of state.world.obstacles) {
    const rel = ob.dist - state.plane.dist;
    if (rel < -40 || rel > 2100) continue;
    const p = project(state, W, H, ob.x, Math.max(0, rel));
    const s = p.t * (H / 480);
    ctx.save();
    if (ob.kind === "tower") {
      const th = ob.height * 0.55 * s;
      ctx.strokeStyle = "#4a3b52";
      ctx.lineWidth = Math.max(1.5, 5 * s);
      ctx.beginPath();
      ctx.moveTo(p.x - 16 * s, p.y); ctx.lineTo(p.x, p.y - th);
      ctx.lineTo(p.x + 16 * s, p.y);
      ctx.moveTo(p.x - 11 * s, p.y - th * 0.45); ctx.lineTo(p.x + 11 * s, p.y - th * 0.45);
      ctx.moveTo(p.x - 6 * s, p.y - th * 0.75); ctx.lineTo(p.x + 6 * s, p.y - th * 0.75);
      ctx.stroke();
      const blink = Math.sin(state.time * 4 + ob.phase) > 0;
      ctx.fillStyle = blink ? "#ff4444" : "#771111";
      ctx.beginPath(); ctx.arc(p.x, p.y - th - 4 * s, Math.max(2, 5 * s), 0, Math.PI * 2); ctx.fill();
      if (rel < 700 && rel > 0) text(ctx, "TOWER", p.x, p.y - th - 20 * s, 11, "#ffb3b3", "center", 800);
    } else if (ob.kind === "birds") {
      const altY = altScreenY(ob.alt, H);
      const by = horizonY(H) + (altY - horizonY(H)) * p.t;
      ctx.strokeStyle = "#2b2440";
      ctx.lineWidth = Math.max(1.2, 3 * s);
      for (let i = 0; i < 7; i++) {
        const bx = p.x + (i - 3) * 26 * s + Math.sin(state.time * 3 + i) * 4 * s;
        const byy = by + Math.abs(i - 3) * 9 * s + Math.sin(state.time * 6 + i * 1.7) * 3 * s;
        const flap = Math.sin(state.time * 11 + i * 2.1) * 7 * s;
        ctx.beginPath();
        ctx.moveTo(bx - 11 * s, byy - flap);
        ctx.quadraticCurveTo(bx, byy + 4 * s, bx + 11 * s, byy - flap);
        ctx.stroke();
      }
    } else {
      const altY = altScreenY(ob.alt, H);
      const cy = horizonY(H) + (altY - horizonY(H)) * p.t;
      ctx.fillStyle = "rgba(255,244,230,0.88)";
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.ellipse(p.x + (i - 2) * 42 * s, cy + Math.sin(i * 2.4) * 10 * s,
          (52 - Math.abs(i - 2) * 9) * s, 20 * s, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = "rgba(255,190,140,0.5)";
      ctx.beginPath();
      ctx.ellipse(p.x, cy + 14 * s, 86 * s, 13 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

// Rear chase view of the aircraft; also used, flattened and darkened, as its
// shadow silhouette on the fields below.
export function drawPlaneShape(ctx, x, y, scale, bank, airframe, shadowMode, alpha, stretch = 1, rotExtra = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(bank * (shadowMode ? 0.25 : 0.55) + rotExtra);
  // Shadow silhouettes stretch sideways along the sun's throw: at first
  // light the shadow is far longer than the aircraft that casts it.
  ctx.scale(scale * stretch, scale * (shadowMode ? 0.6 : 1));
  ctx.globalAlpha = alpha;
  const paint = shadowMode ? "#1d1836" : airframe.paint;
  const stripe = shadowMode ? "#1d1836" : airframe.stripe;
  // Main wing.
  ctx.fillStyle = paint;
  ctx.beginPath();
  ctx.moveTo(-96, 6); ctx.lineTo(-30, -8); ctx.lineTo(30, -8); ctx.lineTo(96, 6);
  ctx.lineTo(88, 16); ctx.lineTo(28, 8); ctx.lineTo(-28, 8); ctx.lineTo(-88, 16);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = stripe;
  ctx.fillRect(-96, 4, 34, 5);
  ctx.fillRect(62, 4, 34, 5);
  // Fuselage.
  ctx.fillStyle = paint;
  ctx.beginPath(); ctx.ellipse(0, 2, shadowMode ? 12.5 : 17, 42, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = stripe;
  ctx.beginPath(); ctx.ellipse(0, 16, 17, 7, 0, 0, Math.PI); ctx.fill();
  // Tailplane and fin.
  ctx.fillStyle = paint;
  ctx.beginPath();
  ctx.moveTo(-40, 38); ctx.lineTo(40, 38); ctx.lineTo(34, 47); ctx.lineTo(-34, 47);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-4, 22); ctx.lineTo(4, 22); ctx.lineTo(6, 48); ctx.lineTo(-6, 48);
  ctx.closePath(); ctx.fill();
  if (!shadowMode) {
    // Canopy with dawn glint.
    const canopy = ctx.createLinearGradient(-10, -30, 10, 4);
    canopy.addColorStop(0, "#bfe9ff");
    canopy.addColorStop(0.5, "#2c5f8a");
    canopy.addColorStop(1, "#173a5e");
    ctx.fillStyle = canopy;
    ctx.beginPath(); ctx.ellipse(0, -12, 10.5, 19, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.beginPath(); ctx.ellipse(-4, -20, 3.4, 8, -0.3, 0, Math.PI * 2); ctx.fill();
    // Propeller disc at the nose (top of frame in chase view).
    ctx.fillStyle = "rgba(240,240,255,0.20)";
    ctx.beginPath(); ctx.ellipse(0, -42, 34, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.45)";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, -42, 34, 7, 0, 0, Math.PI * 2); ctx.stroke();
    // Navigation lights.
    ctx.fillStyle = "#ff4444";
    ctx.beginPath(); ctx.arc(-95, 9, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#44ff88";
    ctx.beginPath(); ctx.arc(95, 9, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.arc(0, 48, 3.4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// Dawn kites: fork-tailed raptors circling the thermals. Each throws a
// moving shade disc on the fields; park your shadow in it for SHADE LOCK.
function drawKites(ctx, state, W, H) {
  const valley = VALLEYS[state.valleyIndex];
  const u = H / 480;
  for (const kite of state.world.kites || []) {
    const rel = kite.dist - state.plane.dist;
    if (rel < -160 || rel > 1900) continue;
    const k = kiteAt(kite, state.time);
    const shadeX = kiteShadeX(kite, state.time, state.sunStep, valley.sunDir);
    const ground = project(state, W, H, shadeX, Math.max(0, rel));
    const discRx = Math.max(14, 0.22 * W * 0.27 * (0.25 + 0.75 * ground.t) * 1.18);
    ctx.save();
    ctx.fillStyle = state.inShade && Math.abs(rel) < 700
      ? "rgba(38,32,86,0.52)" : "rgba(38,32,86,0.36)";
    ctx.beginPath();
    ctx.ellipse(ground.x, ground.y, discRx, discRx * 0.30, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(160,170,255,0.85)";
    ctx.lineWidth = Math.max(1.5, 3 * ground.t);
    ctx.setLineDash([9, 7]);
    ctx.beginPath();
    ctx.ellipse(ground.x, ground.y, discRx, discRx * 0.30, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
    if (state.mode === "play" && !state.inShade && rel > -40 && rel < 750) {
      const lx = Math.max(120, Math.min(W - 380, ground.x - discRx * 0.55));
      const ly = ground.y - discRx * 0.30 - 20;
      panel(ctx, lx - 58, ly - 12, 116, 24, 0.72);
      text(ctx, "KITE SHADE", lx, ly, 12, "#cdd4ff", "center", 900);
    }
    // The kite itself, banking around its thermal anchor.
    const body = project(state, W, H, k.x, Math.max(0, rel));
    const altY = altScreenY(k.alt, H);
    const by = horizonY(H) + (altY - horizonY(H)) * body.t;
    const s = (0.30 + 0.62 * body.t) * u;
    const flap = Math.sin(state.time * 2.6 + kite.phase) * 10 * s;
    ctx.save();
    ctx.translate(body.x, by);
    ctx.rotate(Math.cos(state.time * 0.45 + kite.phase) * 0.38);
    ctx.fillStyle = "#173f3a";
    ctx.beginPath(); // swept wings
    ctx.moveTo(-58 * s, -flap); ctx.lineTo(-14 * s, 2 * s); ctx.lineTo(14 * s, 2 * s);
    ctx.lineTo(58 * s, -flap); ctx.lineTo(40 * s, 10 * s); ctx.lineTo(10 * s, 8 * s);
    ctx.lineTo(-10 * s, 8 * s); ctx.lineTo(-40 * s, 10 * s);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#1f5a50";
    ctx.beginPath(); ctx.ellipse(0, 2 * s, 9 * s, 24 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#2a7a6a"; // head tucked into the body line, pale cap
    ctx.beginPath(); ctx.ellipse(0, -19 * s, 6 * s, 9 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#f4f1de";
    ctx.beginPath(); ctx.ellipse(0, -24 * s, 4.5 * s, 4 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#173f3a"; // forked tail
    ctx.lineWidth = 6 * s;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, 22 * s); ctx.lineTo(-15 * s, 40 * s);
    ctx.moveTo(0, 22 * s); ctx.lineTo(15 * s, 40 * s);
    ctx.stroke();
    ctx.restore();
    // Dashed sun line kite -> shade, same grammar as plane -> shadow.
    ctx.save();
    ctx.strokeStyle = "rgba(190,200,255,0.55)";
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 7]);
    ctx.beginPath(); ctx.moveTo(body.x, by + 14 * s); ctx.lineTo(ground.x, ground.y); ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }
}

function drawPlaneAndShadow(ctx, state, W, H) {
  const airframe = AIRFRAMES[state.airframeIndex];
  const valley = VALLEYS[state.valleyIndex];
  const pp = planeScreen(state, W, H);
  const sp = shadowScreen(state, W, H);
  const u = H / 480;
  const frags = state.shadowFrag && state.shadowFrag.length ? state.shadowFrag : [state.shadowX];
  const fragScreen = frags.map((f) => W / 2 + f * W * 0.27);
  // Sun rays from aircraft to each shadow fragment: the mechanic in lines.
  ctx.save();
  ctx.strokeStyle = "rgba(255,224,150,0.8)";
  ctx.lineWidth = 2;
  ctx.setLineDash([7, 7]);
  for (const fx of fragScreen) {
    ctx.beginPath(); ctx.moveTo(pp.x, pp.y + 18 * u); ctx.lineTo(fx, sp.y); ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();
  // The long shadow itself: stretched hard sideways at first light, easing
  // toward the aircraft's own size as the sun climbs its 12 steps.
  const climb = Math.min(1, Math.max(0, state.sunStep / (SUN_STEPS - 1)));
  const stretch = 1.92 - climb * 0.78;
  // The throw is diagonal: at first light the shadow rakes long across the
  // fields toward the viewer on the sun-opposite side, flattening by noon.
  const shadowRot = valley.sunDir * 0.27 * (1 - climb * 0.55);
  const shadowScale = (0.74 + state.plane.alt / 430 * 0.28) * u;
  const shadowAlpha = Math.max(0.36, Math.min(0.70, 0.55 * state.sharpness));
  // Dark streak on the ground from beneath the plane to the shadow's tip,
  // so the throw reads even where the silhouette thins out.
  const tipX = sp.x + valley.sunDir * 132 * stretch * u * (1 - climb * 0.45);
  const tipY = sp.y + 40 * u * (1 - climb * 0.6);
  for (const [widen, aMul] of [[1.5, 0.24], [0.8, 0.5]]) {
    ctx.save();
    ctx.fillStyle = `rgba(29,24,54,${shadowAlpha * aMul})`;
    ctx.beginPath();
    ctx.moveTo(pp.x, sp.y - 13 * u * widen);
    ctx.lineTo(tipX, tipY - 3 * u * widen);
    ctx.lineTo(tipX + valley.sunDir * 26 * u, tipY + 4 * u);
    ctx.lineTo(pp.x, sp.y + 15 * u * widen);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  if (state.torn && fragScreen.length === 2) {
    // Two ripped halves, canted apart, wisps of shadow between them.
    fragScreen.forEach((fx, i) => {
      const cant = (i === 0 ? -0.5 : 0.5) + state.plane.bank;
      drawPlaneShape(ctx, fx, sp.y, shadowScale * 0.9, cant, airframe, true,
        Math.min(0.95, shadowAlpha + 0.32), stretch * 0.95,
        (i === 0 ? -0.16 : 0.16));
    });
    ctx.save();
    ctx.strokeStyle = `rgba(29,24,54,${shadowAlpha})`;
    ctx.lineWidth = 5;
    ctx.setLineDash([4, 7]);
    ctx.beginPath();
    ctx.moveTo(fragScreen[0] + 30 * u, sp.y - 4 * u);
    ctx.quadraticCurveTo(sp.x, sp.y - 26 * u, fragScreen[1] - 30 * u, sp.y - 4 * u);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  } else {
    drawPlaneShape(ctx, sp.x, sp.y, shadowScale, state.plane.bank, airframe, true,
      Math.min(0.78, shadowAlpha + 0.1), stretch, shadowRot);
  }
  drawPlaneShape(ctx, pp.x, pp.y, 1.24 * u, state.plane.bank, airframe, false, 1);
  if (state.plane.flaring) {
    text(ctx, "FLARE!", pp.x, pp.y - 58 * u, 16, "#7CFC9A", "center", 900);
  }
  // Shadow label, parked clear of the aircraft with a leader to the shadow.
  if (state.mode === "play") {
  const tornLabel = state.torn && fragScreen.length === 2;
  const gate = state.nextGate;
  const aligned = gate && gate.type !== "air" && gate.dist - state.plane.dist < 220
    && Math.abs(state.shadowX - gate.x) <= gate.radius * state.sharpness;
  const labelText = tornLabel ? "YOUR SHADOW — TORN IN TWO"
    : aligned ? "YOUR SHADOW ↓ IN THE RING" : "YOUR SHADOW";
  const labelW = tornLabel ? 218 : aligned ? 196 : 124;
  const labelX = Math.max(190, Math.min(W - 400,
    tornLabel ? sp.x : sp.x + valley.sunDir * 185 * u));
  const labelY = sp.y - 40 * u;
  ctx.save();
  ctx.strokeStyle = "rgba(255,209,102,0.85)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(labelX, labelY + 13);
  ctx.lineTo(sp.x, sp.y - 12 * u);
  ctx.stroke();
  ctx.restore();
  panel(ctx, labelX - labelW / 2, labelY - 13, labelW, 26, 0.72);
  text(ctx, labelText, labelX, labelY, 13, tornLabel ? "#ff8f8f" : "#ffd166", "center", 900);
  }
}

function drawParticles(ctx, state) {
  for (const p of state.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

function drawHUD(ctx, state, W, H) {
  const valley = VALLEYS[state.valleyIndex];
  const p = state.plane;
  // Top strip only: title/valley, big lit instruments, score. The centre of
  // the frame belongs to the plane, its shadow and the ring.
  panel(ctx, 12, 10, 312, 56);
  text(ctx, "LONGSHADOW", 24, 28, 21, "#ffd166", "left", 900);
  text(ctx, `Valley ${state.valleyIndex + 1}/6 · ${valley.name}`, 24, 50, 13, "#ffffff", "left", 700);
  for (let i = 0; i < 6; i++) {
    const gate = state.world.gates[i];
    ctx.save();
    ctx.fillStyle = gate.result === "hit" ? "#7CFC9A"
      : gate.result === "half" ? "#ffb35c"
      : gate.judged ? "#8a86a8" : GATE_TYPES[gate.type].color;
    ctx.beginPath(); ctx.arc(238 + i * 15, 28, 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  text(ctx, `gates ${state.gatesHit}/36`, 238, 50, 12, "#ffe9bd", "left", 800);
  panel(ctx, W / 2 - 215, 10, 430, 56);
  text(ctx, `ALT ${Math.round(p.alt)} m`, W / 2 - 196, 30, 21, "#4cc9f0", "left", 900);
  text(ctx, `SPD ${Math.round(p.speed)} kt`, W / 2 - 58, 30, 21, "#ffd166", "left", 900);
  text(ctx, `HDG ${String(Math.round(p.heading)).padStart(3, "0")}°`, W / 2 + 92, 30, 21, "#ffffff", "left", 900);
  text(ctx, `sun ${Math.min(12, Math.floor(state.sunStep) + 1)}/12 · shadow ${state.sharpness.toFixed(2)}x${state.inShade ? " SHADE LOCK" : ""} · wind ${state.windNow >= 0 ? "→" : "←"} ${Math.abs(state.windNow * 40).toFixed(0)} kt`,
    W / 2, 52, 12.5, state.inShade ? "#7CFC9A" : "#ffe9bd", "center", 800);
  panel(ctx, W - 324, 10, 312, 56);
  text(ctx, `SCORE ${state.score.toLocaleString("en-US")}`, W - 24, 28, 20, "#ffffff", "right", 900);
  const dawnMin = Math.max(0, state.dawnLeft);
  text(ctx, state.combo > 1 ? `COMBO x${state.combo}` : "combo ready", W - 24, 50, 13,
    state.combo > 1 ? "#ff5d8f" : "#cfd2ff", "right", 800);
  text(ctx, `NOON IN ${Math.floor(dawnMin / 60)}:${String(Math.floor(dawnMin % 60)).padStart(2, "0")} — shadow dies`,
    W - 312, 50, 12, "#ffe9bd", "left", 800);
  // Right rail, four lines: contract, farmsteads, feats, shade charge.
  panel(ctx, W - 262, 76, 250, 186);
  text(ctx, "CONTRACT", W - 248, 92, 12, "#ffd166", "left", 900);
  text(ctx, valley.contract, W - 248, 110, 12, "#ffffff", "left", 700);
  text(ctx, `${Math.min(state.contractCount, valley.contractNeed)}/${valley.contractNeed} · ${valley.town}`,
    W - 248, 128, 12, state.contractDone ? "#7CFC9A" : "#cfd2ff", "left", 700);
  text(ctx, `FARMSTEADS LIT ${(state.farmWoken || 0) + (state.rememberedLit || 0)}/18`, W - 248, 150, 12, "#ffd166", "left", 900);
  // HANDLING TRADE-OFF panel: long = precise/heavy, short/torn = agile/wild.
  const handling = handlingProfile(state.plane, state.sunStep);
  panel(ctx, 12, 76, 316, 190, 0.80);
  text(ctx, "HANDLING TRADE-OFF", 24, 92, 12, "#cfd2ff", "left", 800);
  text(ctx, handling.label, 24, 114, 20, state.plane.torn ? "#ff8f8f" : "#ffd166", "left", 900);
  bar(ctx, 24, 148, 292, 10, Math.min(1, handling.precisionMul / 1.35), "#7CFC9A", "PRECISION", `${handling.precisionMul.toFixed(2)}x`);
  bar(ctx, 24, 178, 292, 10, Math.min(1, handling.agilityMul / 1.42), "#4cc9f0", "AGILITY", `${handling.agilityMul.toFixed(2)}x`);
  bar(ctx, 24, 208, 292, 10, Math.min(1, handling.wildness / 1.8), "#ff8f8f", "WILDNESS", `${handling.wildness.toFixed(2)}x`);
  text(ctx, `weight ${handling.weight}/8 from gates \u00b7 wild ${handling.wild}/6 from tears`, 24, 232, 11.5, "#ffe9bd", "left", 700);
  text(ctx, handling.scar.scars > 0
    ? `scar x${handling.scar.scars} from earlier dawns: agility up, precision down`
    : "no scars yet \u00b7 a tear today changes tomorrow",
    24, 250, 11, handling.scar.scars > 0 ? "#ff8f8f" : "#8a86a8", "left", 800);

  for (let i = 0; i < 3; i++) {
    ctx.save();
    ctx.fillStyle = state.world.farmsteads[i].woken ? "#ffd166" : "rgba(255,255,255,0.25)";
    ctx.beginPath(); ctx.arc(W - 54 + i * 19, 150, 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  text(ctx, `FEATS ${state.feats.size}/${FEATS.length}${state.lastFeat ? ` · ★ ${state.lastFeat}` : ""}`,
    W - 248, 166, 12, "#ffe9bd", "left", 800);
  text(ctx, (state.lanternChain || 0) > 0
    ? `LANTERN CHAIN x${state.lanternChain} · NEXT GATE +${state.lanternChain * 6}%`
    : `LANTERN CHAIN DARK · ${Math.max(0, 18 - state.farmWoken - (state.rememberedLit || 0))} still waiting`,
    W - 248, 184, 11.5, (state.lanternChain || 0) > 0 ? "#ffd166" : "#8a86a8", "left", 900);
  bar(ctx, W - 248, 212, 222, 10, (state.shadeCharge || 0) / 100,
    state.inShade ? "#7CFC9A" : "#8f9bff", "KITE SHADE CHARGE",
    state.torn ? "full = mend" : `${Math.round(state.shadeCharge || 0)}%`);
  // Dawn memory: what earlier runs left burning, and what they scarred.
  text(ctx, `DAWN #${state.dawnNumber || 1} \u00b7 MEMORY ${state.rememberedLit || 0}/18 STILL LIT`,
    W - 248, 240, 11.5, "#ffd166", "left", 900);
  text(ctx, (state.memory?.scars || 0) > 0
    ? `SHADOW SCAR x${state.memory.scars} \u00b7 mend heals one`
    : "shadow unscarred \u00b7 tears scar tomorrow",
    W - 248, 256, 11, (state.memory?.scars || 0) > 0 ? "#ff8f8f" : "#8a86a8", "left", 800);
  // Bottom-left bars: throttle, fuel, hull.
  panel(ctx, 12, H - 108, 250, 100);
  bar(ctx, 24, H - 76, 226, 11, p.throttle, "#ffd166", "THROTTLE  R/F", `${Math.round(p.throttle * 100)}%`);
  bar(ctx, 24, H - 46, 226, 11, state.fuel / state.fuelMax, "#4cc9f0", "FUEL", `${Math.max(0, Math.round(state.fuel))}`);
  bar(ctx, 24, H - 16, 226, 11, state.hull / state.hullMax, state.hull < 30 ? "#ff4444" : "#7CFC9A",
    "HULL", `${Math.max(0, Math.round(state.hull))}`);
  // Emergent story strip: the sentence this run is writing, live.
  const story = storyLine({
    dawn: state.dawnNumber, farmWoken: state.farmWoken, remembered: state.rememberedLit,
    tornCount: state.tornCount, mendCount: state.mendCount, gatesHit: state.gatesHit,
    lanternBest: state.lanternBest, scars: state.memory?.scars,
    lastWakeTown: state.lastWakeTown, lastTearTown: state.lastTearTown,
  });
  const storyW = Math.min(560, W - 560);
  panel(ctx, W / 2 - storyW / 2, H - 158, storyW, 66, 0.78);
  text(ctx, "THIS DAWN'S STORY", W / 2 - storyW / 2 + 14, H - 146, 10.5, "#ffd166", "left", 900);
  wrapText(ctx, story, W / 2 - storyW / 2 + 14, H - 130, storyW - 28, 12, "#fff7e6", 15, 3);
  // Bottom-center shadow alignment track: gate vs shadow vs ideal plane spot.
  const trackW = Math.min(560, W - 560);
  const trackX = W / 2 - trackW / 2;
  panel(ctx, trackX, H - 84, trackW, 74);
  text(ctx, "SHADOW ALIGNMENT", trackX + 24, H - 76, 12, "#ffd166", "left", 900);
  text(ctx, state.torn ? "◆◆ TORN shadow   ▲ plane" : "◆ shadow   ▲ plane",
    trackX + trackW - 24, H - 76, 11, state.torn ? "#ff8f8f" : "#ffe9bd", "right", 800);
  const toTrack = (wx) => trackX + 24 + ((wx + 1.25) / 2.5) * (trackW - 48);
  ctx.save();
  ctx.strokeStyle = "rgba(255,255,255,0.35)";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(trackX + 24, H - 48); ctx.lineTo(trackX + trackW - 24, H - 48); ctx.stroke();
  ctx.restore();
  if (state.nextGate) {
    const gate = state.nextGate;
    const spec = GATE_TYPES[gate.type];
    const gx = toTrack(gate.x);
    const gw = (gate.radius * state.sharpness / 2.5) * (trackW - 48);
    ctx.save();
    ctx.fillStyle = spec.color + "66";
    ctx.fillRect(gx - gw, H - 62, gw * 2, 28);
    ctx.strokeStyle = spec.color;
    ctx.lineWidth = 2;
    ctx.strokeRect(gx - gw, H - 62, gw * 2, 28);
    ctx.restore();
    text(ctx, spec.label, gx, H - 20, 11, spec.color, "center", 900);
    if (gate.type !== "air") {
      const idealX = toTrack(gate.x - (state.shadowX - p.x));
      ctx.save();
      ctx.strokeStyle = "#ffffff";
      ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(idealX, H - 66); ctx.lineTo(idealX, H - 32); ctx.stroke();
      ctx.restore();
    }
  }
  const riverTrackX = toTrack(riverXAt(p.dist + 300));
  ctx.save();
  ctx.strokeStyle = "#4cc9f0";
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(riverTrackX, H - 62); ctx.lineTo(riverTrackX, H - 34); ctx.stroke();
  ctx.restore();
  text(ctx, "river", riverTrackX, H - 20, 10, "#4cc9f0", "center", 800);
  const frags = state.shadowFrag && state.shadowFrag.length ? state.shadowFrag : [state.shadowX];
  ctx.save();
  ctx.fillStyle = state.torn ? "#ff8f8f" : "#ffd166";
  for (const frag of frags) {
    const sx = toTrack(frag);
    ctx.beginPath();
    ctx.moveTo(sx, H - 64); ctx.lineTo(sx + 9, H - 48); ctx.lineTo(sx, H - 32); ctx.lineTo(sx - 9, H - 48);
    ctx.closePath(); ctx.fill();
  }
  const px = toTrack(p.x);
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.moveTo(px, H - 66); ctx.lineTo(px + 8, H - 52); ctx.lineTo(px - 8, H - 52);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  // Bottom-right: controls in two lines, shadow state loud and clear.
  panel(ctx, W - 262, H - 84, 250, 74);
  text(ctx, state.torn ? "SHADOW TORN — river or kite shade" : "shadow whole ✓",
    W - 248, H - 68, 13, state.torn ? "#ff8f8f" : "#7CFC9A", "left", 900);
  text(ctx, "A/D bank · W/S climb · R/F throttle", W - 248, H - 48, 12, "#ffffff", "left", 700);
  text(ctx, "SPACE flare · mouse drag · P pause", W - 248, H - 30, 12, "#cfd2ff", "left", 700);
  text(ctx, state.flareCooldown > 0 ? `flare in ${state.flareCooldown.toFixed(0)}s` : "flare READY",
    W - 248, H - 14, 11.5, state.flareCooldown > 0 ? "#8a86a8" : "#7CFC9A", "left", 800);
}

export function drawScene(ctx, state, W, H) {
  ctx.save();
  if (state.shake > 0) {
    ctx.translate((Math.random() - 0.5) * state.shake * 14, (Math.random() - 0.5) * state.shake * 10);
  }
  drawSky(ctx, state, W, H);
  drawFields(ctx, state, W, H);
  drawScenery(ctx, state, W, H);
  drawFarmsteads(ctx, state, W, H);
  drawObstacles(ctx, state, W, H);
  const upcoming = state.world.gates.filter((g) => !g.judged).slice(0, 2);
  const gates = [...upcoming].sort((a, b) => b.dist - a.dist);
  for (const gate of gates) drawGate(ctx, state, W, H, gate);
  drawLanternChain(ctx, state, W, H);
  drawKites(ctx, state, W, H);
  drawPlaneAndShadow(ctx, state, W, H);
  drawParticles(ctx, state);
  ctx.restore();
  if (state.inCloud) {
    ctx.save();
    ctx.fillStyle = "rgba(255,246,235,0.34)";
    ctx.fillRect(0, 0, W, H);
    text(ctx, "IN CLOUD — YOUR SHADOW IS FADING", W / 2, H * 0.2, 20, "#ffffff", "center", 900);
    ctx.restore();
  }
  if (state.mode === "play") drawHUD(ctx, state, W, H);
  if (state.mode === "play" && state.banner && state.bannerT > 0) {
    panel(ctx, W / 2 - 290, H * 0.115, 580, 46, 0.78);
    ctx.save();
    ctx.font = `900 24px "Trebuchet MS", Verdana, sans-serif`;
    const bannerSize = Math.min(24, (560 / Math.max(1, ctx.measureText(state.banner).width)) * 24);
    ctx.restore();
    text(ctx, state.banner, W / 2, H * 0.115 + 23, Math.min(22, bannerSize), "#ffd166", "center", 900);
  }
  // Vignette.
  const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, W * 0.72);
  v.addColorStop(0, "rgba(0,0,0,0)");
  v.addColorStop(1, "rgba(10,6,30,0.42)");
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, H);
}
