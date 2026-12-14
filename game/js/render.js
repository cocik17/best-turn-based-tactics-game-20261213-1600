// Emberfall Tactics — canvas rendering: terrain, unit sprites, overlays, floaters.
"use strict";

const TILE = 62;
let boardCtx = null;
const floaters = [];
let pulseT = 0;

function addFloater(x, y, text, color) {
  floaters.push({ x, y, text, color, born: performance.now() });
}

// Deterministic pseudo-random per tile so texture never flickers.
function tileRand(x, y, salt) {
  let n = (x * 374761393 + y * 668265263 + salt * 2246822519) >>> 0;
  n = (n ^ (n >> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

function drawTerrainTile(ctx, x, y, biome) {
  const ch = state.mission.map[y][x];
  const px = x * TILE, py = y * TILE;
  ctx.fillStyle = biome.plain[(x + y) % 2];
  ctx.fillRect(px, py, TILE, TILE);
  // Grass / ash speckles.
  ctx.fillStyle = "rgba(0,0,0,0.10)";
  for (let i = 0; i < 5; i++) {
    const sx = px + 6 + tileRand(x, y, i) * (TILE - 12);
    const sy = py + 6 + tileRand(x, y, i + 9) * (TILE - 12);
    ctx.fillRect(sx, sy, 3, 2);
  }
  if (ch === "F") {
    ctx.fillStyle = biome.forest;
    ctx.fillRect(px, py, TILE, TILE);
    for (let i = 0; i < 3; i++) {
      const tx = px + 12 + i * 19 + tileRand(x, y, i + 20) * 6;
      const ty = py + 14 + (i % 2) * 22 + tileRand(x, y, i + 30) * 6;
      ctx.fillStyle = "rgba(0,0,0,0.25)";
      ctx.beginPath(); ctx.ellipse(tx + 2, ty + 16, 11, 4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = biome.tree;
      ctx.beginPath();
      ctx.moveTo(tx, ty - 14); ctx.lineTo(tx + 12, ty + 8); ctx.lineTo(tx + 5, ty + 8);
      ctx.lineTo(tx + 13, ty + 18); ctx.lineTo(tx - 13, ty + 18); ctx.lineTo(tx - 5, ty + 8);
      ctx.lineTo(tx - 12, ty + 8); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#5e4630";
      ctx.fillRect(tx - 2, ty + 18, 4, 6);
    }
  } else if (ch === "M") {
    ctx.fillStyle = biome.mountain;
    ctx.beginPath();
    ctx.moveTo(px + 4, py + TILE - 6); ctx.lineTo(px + TILE / 2, py + 8); ctx.lineTo(px + TILE - 4, py + TILE - 6);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.beginPath();
    ctx.moveTo(px + TILE / 2 - 9, py + 24); ctx.lineTo(px + TILE / 2, py + 8); ctx.lineTo(px + TILE / 2 + 9, py + 24);
    ctx.lineTo(px + TILE / 2 + 3, py + 20); ctx.lineTo(px + TILE / 2 - 3, py + 26);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(0,0,0,0.18)";
    ctx.beginPath();
    ctx.moveTo(px + TILE / 2, py + 8); ctx.lineTo(px + TILE - 4, py + TILE - 6); ctx.lineTo(px + TILE / 2, py + TILE - 6);
    ctx.closePath(); ctx.fill();
  } else if (ch === "W") {
    ctx.fillStyle = biome.water;
    ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.lineWidth = 2;
    for (let i = 0; i < 2; i++) {
      const wy = py + 18 + i * 24 + tileRand(x, y, i + 40) * 8;
      ctx.beginPath();
      ctx.moveTo(px + 8, wy);
      ctx.quadraticCurveTo(px + 20, wy - 5, px + 32, wy);
      ctx.quadraticCurveTo(px + 44, wy + 5, px + TILE - 8, wy);
      ctx.stroke();
    }
  } else if (ch === "B") {
    ctx.fillStyle = biome.water;
    ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = biome.bridge;
    ctx.fillRect(px, py + 8, TILE, TILE - 16);
    ctx.strokeStyle = "rgba(0,0,0,0.3)";
    ctx.lineWidth = 2;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath(); ctx.moveTo(px + i * TILE / 4, py + 8); ctx.lineTo(px + i * TILE / 4, py + TILE - 8); ctx.stroke();
    }
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.fillRect(px, py + 8, TILE, 4); ctx.fillRect(px, py + TILE - 12, TILE, 4);
  } else if (ch === "T" || ch === "X") {
    ctx.fillStyle = biome.fort;
    ctx.fillRect(px + 3, py + 3, TILE - 6, TILE - 6);
    ctx.strokeStyle = "rgba(0,0,0,0.35)";
    ctx.lineWidth = 2;
    ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
    ctx.fillStyle = "rgba(0,0,0,0.22)";
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 5 + i * 15, py + 3, 8, 7);
    if (ch === "X") {
      // Golden throne with a pulsing star marker.
      ctx.fillStyle = "#8a6d1f";
      ctx.fillRect(px + TILE / 2 - 11, py + 14, 22, 30);
      ctx.fillStyle = "#e8b93e";
      ctx.fillRect(px + TILE / 2 - 8, py + 10, 16, 26);
      ctx.beginPath(); ctx.arc(px + TILE / 2, py + 12, 7, 0, Math.PI * 2); ctx.fill();
      const r = 9 + Math.sin(pulseT / 220) * 2;
      drawStar(ctx, px + TILE / 2, py + 30, r, "#fff3c4");
    } else {
      ctx.fillStyle = "#c23b2e";
      ctx.beginPath();
      ctx.moveTo(px + TILE / 2, py + 12); ctx.lineTo(px + TILE / 2 + 14, py + 18); ctx.lineTo(px + TILE / 2, py + 24);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#4a3a28";
      ctx.fillRect(px + TILE / 2 - 1, py + 10, 3, 30);
    }
  }
  ctx.strokeStyle = "rgba(20,26,18,0.22)";
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

function drawStar(ctx, cx, cy, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const ang = -Math.PI / 2 + i * Math.PI / 5;
    const rad = i % 2 === 0 ? r : r * 0.45;
    const x = cx + Math.cos(ang) * rad, y = cy + Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath(); ctx.fill();
}

// Distinct class silhouettes drawn as bold icons on a team-colored token.
function drawClassIcon(ctx, icon, cx, cy, s, ink) {
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  ctx.lineWidth = Math.max(2, s * 0.14);
  ctx.lineCap = "round";
  if (icon === "shield") {
    ctx.beginPath();
    ctx.moveTo(cx, cy - s); ctx.lineTo(cx + s * 0.8, cy - s * 0.6); ctx.lineTo(cx + s * 0.8, cy + s * 0.2);
    ctx.quadraticCurveTo(cx + s * 0.8, cy + s * 0.8, cx, cy + s);
    ctx.quadraticCurveTo(cx - s * 0.8, cy + s * 0.8, cx - s * 0.8, cy + s * 0.2);
    ctx.lineTo(cx - s * 0.8, cy - s * 0.6); ctx.closePath(); ctx.fill();
  } else if (icon === "bow") {
    ctx.beginPath(); ctx.arc(cx - s * 0.2, cy, s * 0.95, -1.15, 1.15); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + s * 0.32, cy - s * 0.82); ctx.lineTo(cx - s * 0.55, cy); ctx.lineTo(cx + s * 0.32, cy + s * 0.82);
    ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx - s * 0.55, cy); ctx.lineTo(cx + s, cy); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + s, cy); ctx.lineTo(cx + s * 0.6, cy - s * 0.28); ctx.lineTo(cx + s * 0.6, cy + s * 0.28);
    ctx.closePath(); ctx.fill();
  } else if (icon === "flame") {
    ctx.beginPath();
    ctx.moveTo(cx, cy - s);
    ctx.quadraticCurveTo(cx + s * 0.9, cy - s * 0.1, cx + s * 0.55, cy + s * 0.55);
    ctx.quadraticCurveTo(cx + s * 0.3, cy + s, cx, cy + s);
    ctx.quadraticCurveTo(cx - s * 0.3, cy + s, cx - s * 0.55, cy + s * 0.55);
    ctx.quadraticCurveTo(cx - s * 0.9, cy - s * 0.1, cx, cy - s);
    ctx.fill();
  } else if (icon === "cross") {
    ctx.fillRect(cx - s * 0.28, cy - s, s * 0.56, s * 2);
    ctx.fillRect(cx - s * 0.85, cy - s * 0.35, s * 1.7, s * 0.56);
  } else if (icon === "horse") {
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.7, cy + s);
    ctx.lineTo(cx - s * 0.35, cy - s * 0.2);
    ctx.lineTo(cx + s * 0.1, cy - s);
    ctx.lineTo(cx + s * 0.45, cy - s * 0.85);
    ctx.lineTo(cx + s * 0.95, cy - s * 0.35);
    ctx.lineTo(cx + s * 0.55, cy - s * 0.05);
    ctx.lineTo(cx + s * 0.35, cy + s);
    ctx.closePath(); ctx.fill();
  } else if (icon === "dagger") {
    ctx.beginPath();
    ctx.moveTo(cx + s * 0.85, cy - s * 0.95);
    ctx.lineTo(cx + s * 0.15, cy + s * 0.35);
    ctx.lineTo(cx - s * 0.25, cy + s * 0.05);
    ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(cx - s * 0.45, cy + s * 0.15); ctx.lineTo(cx + s * 0.05, cy + s * 0.65); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx - s * 0.2, cy + s * 0.45); ctx.lineTo(cx - s * 0.75, cy + s); ctx.stroke();
  } else if (icon === "lance") {
    ctx.beginPath(); ctx.moveTo(cx - s * 0.85, cy + s); ctx.lineTo(cx + s * 0.55, cy - s * 0.55); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + s, cy - s); ctx.lineTo(cx + s * 0.35, cy - s * 0.75); ctx.lineTo(cx + s * 0.7, cy - s * 0.35);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.85, cy + s); ctx.lineTo(cx - s * 0.2, cy + s * 0.75); ctx.lineTo(cx - s * 0.6, cy + s * 0.35);
    ctx.closePath(); ctx.fill();
  } else if (icon === "orb") {
    ctx.beginPath(); ctx.arc(cx, cy - s * 0.25, s * 0.62, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(cx, cy + s * 0.35); ctx.lineTo(cx, cy + s); ctx.stroke();
    drawStar(ctx, cx + s * 0.75, cy - s * 0.85, s * 0.32, ink);
  } else if (icon === "axe") {
    ctx.beginPath(); ctx.moveTo(cx - s * 0.6, cy + s); ctx.lineTo(cx + s * 0.45, cy - s * 0.7); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + s * 0.1, cy - s);
    ctx.quadraticCurveTo(cx + s * 1.05, cy - s * 0.55, cx + s * 0.8, cy + s * 0.25);
    ctx.quadraticCurveTo(cx + s * 0.35, cy - s * 0.15, cx + s * 0.1, cy - s);
    ctx.fill();
  } else if (icon === "wing") {
    ctx.beginPath();
    ctx.moveTo(cx - s, cy + s * 0.7);
    ctx.quadraticCurveTo(cx - s * 0.2, cy - s * 0.9, cx + s, cy - s);
    ctx.quadraticCurveTo(cx + s * 0.35, cy - s * 0.15, cx + s * 0.75, cy + s * 0.15);
    ctx.quadraticCurveTo(cx + s * 0.1, cy + s * 0.3, cx + s * 0.3, cy + s * 0.75);
    ctx.quadraticCurveTo(cx - s * 0.4, cy + s * 0.55, cx - s, cy + s * 0.7);
    ctx.fill();
  } else if (icon === "sun") {
    ctx.beginPath(); ctx.arc(cx, cy, s * 0.5, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * s * 0.68, cy + Math.sin(a) * s * 0.68);
      ctx.lineTo(cx + Math.cos(a) * s, cy + Math.sin(a) * s);
      ctx.stroke();
    }
  } else if (icon === "moon") {
    ctx.beginPath(); ctx.arc(cx, cy, s * 0.9, Math.PI * 0.35, Math.PI * 1.65); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx + s * 0.45, cy, s * 0.72, Math.PI * 1.5, Math.PI * 0.5, true); ctx.stroke();
    drawStar(ctx, cx + s * 0.72, cy - s * 0.72, s * 0.3, ink);
  } else if (icon === "hex") {
    drawStar(ctx, cx, cy, s * 0.95, ink);
    ctx.beginPath(); ctx.arc(cx, cy, s * 0.34, 0, Math.PI * 2); ctx.stroke();
  } else if (icon === "skull") {
    ctx.beginPath(); ctx.arc(cx, cy - s * 0.18, s * 0.78, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(cx - s * 0.42, cy + s * 0.42, s * 0.84, s * 0.5);
    ctx.save();
    ctx.fillStyle = "#2b2f36";
    ctx.beginPath(); ctx.arc(cx - s * 0.32, cy - s * 0.18, s * 0.2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + s * 0.32, cy - s * 0.18, s * 0.2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  } else if (icon === "dragon") {
    ctx.beginPath();
    ctx.moveTo(cx - s, cy + s * 0.8);
    ctx.quadraticCurveTo(cx - s * 0.9, cy - s * 0.6, cx - s * 0.15, cy - s * 0.35);
    ctx.lineTo(cx + s * 0.15, cy - s);
    ctx.lineTo(cx + s * 0.4, cy - s * 0.45);
    ctx.lineTo(cx + s, cy - s * 0.55);
    ctx.lineTo(cx + s * 0.65, cy);
    ctx.quadraticCurveTo(cx + s * 0.9, cy + s * 0.7, cx + s * 0.3, cy + s * 0.85);
    ctx.quadraticCurveTo(cx - s * 0.3, cy + s * 0.5, cx - s, cy + s * 0.8);
    ctx.fill();
  }
}

function drawUnit(ctx, unit) {
  if (unit.hp <= 0) return;
  const cx = (unit.px + unit.lungeX) * TILE + TILE / 2;
  const cy = (unit.py + unit.lungeY) * TILE + TILE / 2 - 3;
  const r = unit.boss ? 27 : 23;
  const dim = unit.side === "player" && unit.acted && state.phase === "player";
  ctx.save();
  if (dim) ctx.globalAlpha = 0.45;
  // Shadow + team ring.
  ctx.fillStyle = "rgba(0,0,0,0.30)";
  ctx.beginPath(); ctx.ellipse(cx, cy + r - 2, r * 0.85, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(cx, cy, r + 3, 0, Math.PI * 2);
  ctx.fillStyle = unit.side === "player" ? "#2e6fd8" : "#c23b2e";
  ctx.fill();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  const grad = ctx.createLinearGradient(cx, cy - r, cx, cy + r);
  grad.addColorStop(0, unit.color);
  grad.addColorStop(1, unit.dark);
  ctx.fillStyle = unit.flash > 0 ? "#ffffff" : grad;
  ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.45)";
  ctx.lineWidth = 2;
  ctx.stroke();
  drawClassIcon(ctx, unit.icon, cx, cy, r * 0.58, ["cleric", "boneknight", "paladin", "revenant"].includes(unit.type) ? "#8c2f26" : "#ffffff");
  if (unit.boss) drawStar(ctx, cx + r - 2, cy - r + 2, 10, "#ffd23e");
  if (unit.fly) {
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.font = "bold 11px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText("FLY", cx, cy + r + 12);
  }
  ctx.restore();
  // HP bar with number.
  const bw = 48, bx = cx - bw / 2, by = cy + r + 5;
  ctx.fillStyle = "rgba(10,14,10,0.75)";
  ctx.fillRect(bx - 1, by - 1, bw + 2, 11);
  const frac = unit.hp / unit.maxhp;
  ctx.fillStyle = frac > 0.5 ? "#57c84e" : frac > 0.25 ? "#e8b93e" : "#e04a3a";
  ctx.fillRect(bx, by, bw * frac, 9);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 10px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText(unit.hp + "/" + unit.maxhp, cx, by + 9);
}

function drawOverlays(ctx) {
  const sel = state.selected;
  if (sel && state.phase === "player") {
    // Attack union first (red), movement on top (blue), board stays readable.
    ctx.fillStyle = "rgba(224,60,44,0.30)";
    for (const k of state.attackTiles) {
      if (state.moveTiles.has(k)) continue;
      const [x, y] = k.split(",").map(Number);
      ctx.fillRect(x * TILE + 2, y * TILE + 2, TILE - 4, TILE - 4);
    }
    ctx.fillStyle = "rgba(52,120,230,0.42)";
    ctx.strokeStyle = "rgba(160,205,255,0.9)";
    ctx.lineWidth = 2;
    for (const k of state.moveTiles.keys()) {
      const [x, y] = k.split(",").map(Number);
      ctx.fillRect(x * TILE + 2, y * TILE + 2, TILE - 4, TILE - 4);
      ctx.strokeRect(x * TILE + 2, y * TILE + 2, TILE - 4, TILE - 4);
    }
    // Target markers.
    for (const foe of state.targets) {
      const cx = foe.x * TILE + TILE / 2, cy = foe.y * TILE + TILE / 2;
      ctx.strokeStyle = "#ff5040";
      ctx.lineWidth = 3;
      const rr = 27 + Math.sin(pulseT / 160) * 2.5;
      ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2); ctx.stroke();
      drawStar(ctx, cx + 24, cy - 24, 9, "#ff5040");
    }
    for (const ally of state.healTargets) {
      const cx = ally.x * TILE + TILE / 2, cy = ally.y * TILE + TILE / 2;
      ctx.strokeStyle = "#57e389";
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(cx, cy, 27, 0, Math.PI * 2); ctx.stroke();
    }
    // Selected ring.
    const sx = sel.x * TILE + TILE / 2, sy = sel.y * TILE + TILE / 2;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 5]);
    ctx.lineDashOffset = -pulseT / 40;
    ctx.beginPath(); ctx.arc(sx, sy, 30, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }
  if (state.hover && state.phase === "player") {
    ctx.strokeStyle = "rgba(255,255,255,0.85)";
    ctx.lineWidth = 2;
    ctx.strokeRect(state.hover.x * TILE + 1, state.hover.y * TILE + 1, TILE - 2, TILE - 2);
  }
}

function drawFloaters(ctx) {
  const now = performance.now();
  for (let i = floaters.length - 1; i >= 0; i--) {
    const f = floaters[i];
    const age = now - f.born;
    if (age > 1100) { floaters.splice(i, 1); continue; }
    const cx = f.x * TILE + TILE / 2;
    const cy = f.y * TILE + 8 - age / 22;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - age / 1100);
    ctx.font = "bold 21px Georgia, serif";
    ctx.textAlign = "center";
    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgba(0,0,0,0.7)";
    ctx.strokeText(f.text, cx, cy);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, cx, cy);
    ctx.restore();
  }
}

function drawBoard() {
  if (!boardCtx || !state.mission) return;
  const ctx = boardCtx;
  pulseT = performance.now();
  const biome = BIOMES[state.mission.biome];
  for (let y = 0; y < GRID_H; y++)
    for (let x = 0; x < GRID_W; x++) drawTerrainTile(ctx, x, y, biome);
  drawOverlays(ctx);
  const sorted = state.units.slice().sort((a, b) => a.py - b.py);
  for (const unit of sorted) {
    if (unit.flash > 0) unit.flash = Math.max(0, unit.flash - 0.08);
    drawUnit(ctx, unit);
  }
  drawFloaters(ctx);
}

function renderLoop() {
  if (state.screen === "battle") drawBoard();
  requestAnimationFrame(renderLoop);
}
