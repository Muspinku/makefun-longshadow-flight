// Title, valley-complete upgrade choice, pause and dawn results overlays,
// drawn over the live scene so every screenshot still shows the game itself.
import { AIRFRAMES, FEATS, UPGRADES, VALLEYS } from "./config.js";
import { drawPlaneShape, panel, text, wrapText } from "./render.js";

export function drawTitle(ctx, state, W, H) {
  ctx.save();
  ctx.fillStyle = "rgba(14,10,40,0.45)";
  ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 430, 20, 860, 134, 0.82);
  text(ctx, "LONGSHADOW", W / 2, 58, 54, "#ffd166", "center", 900);
  text(ctx, "Eighteen farmsteads wait for your shadow before noon takes it \u2014 wake one, they light a lantern",
    W / 2, 96, 17, "#ffffff", "center", 700);
  text(ctx, "36 gates \u00d7 12 suns \u00d7 3 airframes = 1,296 dawn runs \u00b7 18 farmsteads \u00b7 29 feats",
    W / 2, 120, 14.5, "#4cc9f0", "center", 800);
  text(ctx, (state.rememberedLit || 0) > 0
    ? `Dawn #${state.dawnNumber || 1} \u00b7 ${state.rememberedLit}/18 lanterns still lit from your last dawn \u00b7 shadow scar x${state.memory?.scars || 0}`
    : "Lanterns you light stay lit next dawn \u00b7 every tear scars how she flies \u00b7 mend heals a scar",
    W / 2, 141, 13.5, "#ff8f8f", "center", 800);
  if (state.memory?.lastStory) {
    panel(ctx, W / 2 - 430, H - 258, 860, 52, 0.82);
    text(ctx, "LAST DAWN'S STORY", W / 2 - 414, H - 244, 10.5, "#ffd166", "left", 900);
    wrapText(ctx, state.memory.lastStory, W / 2 - 414, H - 228, 828, 12.5, "#fff7e6", 15, 2);
  }
  // Airframe cards; the selected one is lit.
  AIRFRAMES.forEach((frame, i) => {
    const x = W / 2 - 430 + i * 292;
    const selected = state.airframeIndex === i;
    panel(ctx, x, H - 196, 276, 128, selected ? 0.92 : 0.68);
    if (selected) {
      ctx.save();
      ctx.strokeStyle = "#ffd166";
      ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.roundRect(x, H - 196, 276, 128, 10); ctx.stroke();
      ctx.restore();
    }
    drawPlaneShape(ctx, x + 138, H - 152, 0.62, i === 1 ? -0.25 : 0.18, frame, false, 1);
    text(ctx, `${i + 1} · ${frame.name}`, x + 138, H - 104, 16, selected ? "#ffd166" : "#ffffff", "center", 900);
    text(ctx, frame.role, x + 138, H - 84, 12.5, "#cfd2ff", "center", 700);
  });
  panel(ctx, W / 2 - 430, H - 58, 860, 44, 0.82);
  text(ctx, "ENTER — fly at first light      A/D bank · W/S climb · R/F throttle · SPACE flare (sharpens your shadow)",
    W / 2, H - 36, 15, "#ffffff", "center", 800);
  ctx.restore();
}

export function drawUpgrade(ctx, state, W, H) {
  const valley = VALLEYS[state.valleyIndex];
  ctx.save();
  ctx.fillStyle = "rgba(14,10,40,0.5)";
  ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 430, 30, 860, 104, 0.86);
  text(ctx, `${valley.name} wakes beneath you`, W / 2, 66, 34, "#ffd166", "center", 900);
  text(ctx, `Score ${state.score.toLocaleString("en-US")} · gates ${state.gatesHit}/36 · farmsteads woken ${state.farmWoken}/18 · feats ${state.feats.size}/${FEATS.length} · sun step ${Math.min(12, Math.floor(state.sunStep) + 1)}/12`,
    W / 2, 102, 16, "#ffffff", "center", 700);
  text(ctx, "Choose one refit before the next valley — press 1, 2 or 3", W / 2, 126, 14, "#4cc9f0", "center", 800);
  state.upgradeChoices.forEach((upgrade, i) => {
    const x = W / 2 - 430 + i * 292;
    panel(ctx, x, H - 210, 276, 142, 0.9);
    text(ctx, String(i + 1), x + 138, H - 182, 30, "#ffd166", "center", 900);
    text(ctx, upgrade.name, x + 138, H - 144, 19, "#ffffff", "center", 900);
    const words = upgrade.desc.split(" ");
    let line = "";
    let ly = H - 116;
    for (const word of words) {
      if ((line + word).length > 30) {
        text(ctx, line.trim(), x + 138, ly, 13, "#cfd2ff", "center", 700);
        ly += 19; line = "";
      }
      line += word + " ";
    }
    if (line.trim()) text(ctx, line.trim(), x + 138, ly, 13, "#cfd2ff", "center", 700);
  });
  ctx.restore();
}

export function drawResults(ctx, state, W, H) {
  ctx.save();
  ctx.fillStyle = "rgba(14,10,40,0.52)";
  ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 360, 34, 720, H - 84, 0.88);
  const won = state.mode === "won";
  text(ctx, won ? "THE SUN IS UP. THE SHADOW RESTS." : "FORCED DOWN AT DAWN",
    W / 2, 78, 30, won ? "#ffd166" : "#ff8f8f", "center", 900);
  text(ctx, state.endReason, W / 2, 106, 15, "#ffffff", "center", 700);
  if (state.story) wrapText(ctx, state.story, W / 2 - 330, 124, 660, 12.5, "#ffe9bd", 15, 3);
  const grade = state.score >= 5200 ? "S" : state.score >= 3900 ? "A"
    : state.score >= 2600 ? "B" : state.score >= 1400 ? "C" : "D";
  text(ctx, grade, W / 2 - 240, 196, 96, "#ff5d8f", "center", 900);
  text(ctx, "DAWN GRADE", W / 2 - 240, 254, 13, "#cfd2ff", "center", 800);
  const rows = [
    ["Final score", state.score.toLocaleString("en-US")],
    ["Dawn gates landed", `${state.gatesHit} / 36`],
    ["Farmsteads woken this dawn", `${state.farmWoken} / 18`],
    ["Lanterns lit / best chain", `${state.lanternLit || 0} / x${state.lanternBest || 0}`],
    ["Still lit tomorrow / shadow scars", `${state.memory?.lit?.length || 0} / 18 \u00b7 scar x${state.memory?.scars || 0}`],
    ["Twin gates threaded", String(state.twinHit)],
    ["Best combo", `x${state.bestCombo}`],
    ["Shadow torn / mended", `${state.tornCount || 0} / ${state.mendCount || 0}`],
    ["Kite shade locks / eclipse mends", `${state.shadeLocks || 0} / ${state.shadeMends || 0}`],
    ["Feats earned", `${state.feats.size} / ${FEATS.length}`],
    ["Valleys woken", `${state.valleysDone} / 6`],
  ];
  rows.forEach(([label, value], i) => {
    const y = 168 + i * 26;
    text(ctx, label, W / 2 - 110, y, 16, "#cfd2ff", "left", 700);
    text(ctx, value, W / 2 + 300, y, 17, "#ffffff", "right", 900);
  });
  const earned = [...state.feats].slice(0, 6);
  text(ctx, earned.length ? `★ ${earned.join(" · ")}` : "No feats this dawn — the shadow waits.",
    W / 2, H - 96, 13.5, "#ffe9bd", "center", 700);
  text(ctx, "ENTER — fly the next dawn      1/2/3 — change airframe",
    W / 2, H - 66, 15, "#4cc9f0", "center", 800);
  ctx.restore();
}

export function drawPause(ctx, W, H) {
  ctx.save();
  ctx.fillStyle = "rgba(14,10,40,0.55)";
  ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 260, H / 2 - 92, 520, 184, 0.9);
  text(ctx, "PAUSED AT FIRST LIGHT", W / 2, H / 2 - 52, 26, "#ffd166", "center", 900);
  text(ctx, "A/D or ←/→ bank · W/S or ↑/↓ climb and dive", W / 2, H / 2 - 12, 15, "#ffffff", "center", 700);
  text(ctx, "R/F throttle · SPACE flare · mouse drag steers", W / 2, H / 2 + 16, 15, "#ffffff", "center", 700);
  text(ctx, "P resume · M mute · land the shadow, not the plane", W / 2, H / 2 + 48, 14, "#4cc9f0", "center", 800);
  ctx.restore();
}

export function upgradeChoicesFor(valleyIndex) {
  // Deterministic rotation so every valley offers a real, different choice.
  return [0, 1, 2].map((i) => UPGRADES[(valleyIndex * 2 + i * 2) % UPGRADES.length]);
}
