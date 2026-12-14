// Emberfall Tactics — screens (campaign, roster, result), battle panel, input, boot.
"use strict";

const $ = id => document.getElementById(id);
let rosterReturn = "campaign";

function showScreen(name) {
  state.screen = name;
  for (const s of ["campaign", "battle", "roster", "result"]) {
    $("screen-" + s).style.display = s === name ? "block" : "none";
  }
  if (name === "campaign") renderCampaign();
  if (name === "roster") renderRoster();
}

// ---------- Campaign map ----------
// 16 nodes in a snake: top row left to right, bottom row right to left.
const NODE_POS = [];
for (let i = 0; i < 16; i++) {
  const col = i < 8 ? i : 15 - i;
  NODE_POS.push([70 + col * 124, i < 8 ? 148 : 412]);
}

function renderCampaign() {
  const wrap = $("campaign-map");
  wrap.innerHTML = "";
  let d = "";
  NODE_POS.forEach((p, i) => { d += (i === 0 ? "M" : "L") + p[0] + " " + p[1] + " "; });
  const svgWrap = document.createElement("div");
  svgWrap.innerHTML = "<svg viewBox='0 0 1010 560' class='campaign-path'><path d='" + d +
    "' fill='none' stroke='#e8b93e' stroke-width='5' stroke-dasharray='12 9' stroke-linecap='round'/></svg>";
  wrap.appendChild(svgWrap);

  MISSIONS.forEach((m, i) => {
    const unlocked = i < state.progress.unlocked;
    const stars = state.progress.stars[i];
    const node = document.createElement("button");
    node.className = "mission-node" + (unlocked ? "" : " locked") + (stars > 0 ? " cleared" : "");
    node.style.left = NODE_POS[i][0] + "px";
    node.style.top = NODE_POS[i][1] + "px";
    node.innerHTML =
      "<span class='node-num'>" + (unlocked ? (i + 1) : "🔒") + "</span>" +
      "<span class='node-name'>" + m.name + "</span>" +
      "<span class='node-meta'>" + BIOMES[m.biome].label + " · " + OBJECTIVE_TEXT[m.objective] + "</span>" +
      "<span class='node-stars'>" + "★".repeat(stars) + "☆".repeat(3 - stars) + "</span>";
    node.title = m.brief;
    if (unlocked) node.addEventListener("click", () => { ensureAudio(); startMission(i); });
    wrap.appendChild(node);
  });
  const cleared = state.progress.stars.filter(s => s > 0).length;
  const totalStars = state.progress.stars.reduce((a, b) => a + b, 0);
  $("campaign-progress").textContent =
    "Missions cleared " + cleared + " / " + MISSIONS.length + " · Stars " + totalStars + " / " + (MISSIONS.length * 3) +
    " · Squad of " + Object.keys(CLASSES).length + " classes vs " + Object.keys(FOES).length + " foe types";
}

// ---------- Roster ----------
function spriteCanvas(unitLike, size) {
  const c = document.createElement("canvas");
  c.width = size; c.height = size;
  const ctx = c.getContext("2d");
  const fake = Object.assign({}, unitLike, { px: 0, py: 0, lungeX: 0, lungeY: 0, hp: unitLike.hp, maxhp: unitLike.hp, side: "player", acted: false, flash: 0, boss: false, fly: false });
  ctx.save();
  ctx.translate(size / 2 - TILE / 2, size / 2 - TILE / 2 + 3);
  drawUnit(ctx, fake);
  ctx.restore();
  return c;
}

function statBar(label, value, max) {
  return "<div class='stat-row'><span>" + label + "</span><div class='stat-bar'><div style='width:" +
    Math.round(value / max * 100) + "%'></div></div><b>" + value + "</b></div>";
}

function renderRoster() {
  const grid = $("roster-grid");
  grid.innerHTML = "";
  for (const keyName of Object.keys(CLASSES)) {
    const c = CLASSES[keyName];
    const card = document.createElement("div");
    card.className = "class-card";
    card.appendChild(spriteCanvas(c, 76));
    const body = document.createElement("div");
    body.innerHTML =
      "<h3>" + c.name + "</h3>" +
      "<div class='ability'>" + c.ability + " · joins Mission " + c.joins + "</div>" +
      statBar("HP", c.hp, 32) + statBar("ATK", c.atk, 14) + statBar("DEF", c.def, 8) +
      statBar("SPD", c.spd, 12) + statBar("MOV", c.move, 7) +
      "<div class='range-line'>Range " + c.range[0] + "–" + c.range[1] + " · Crit " + c.crit + "%</div>" +
      "<p>" + c.desc + "</p>";
    card.appendChild(body);
    grid.appendChild(card);
  }
  const foeRow = $("foe-row");
  foeRow.innerHTML = "";
  for (const keyName of Object.keys(FOES)) {
    const f = FOES[keyName];
    const chip = document.createElement("div");
    chip.className = "foe-chip";
    const fake = Object.assign({}, f, { side: "enemy" });
    chip.appendChild(spriteCanvas(fake, 58));
    const label = document.createElement("div");
    label.innerHTML = "<b>" + f.name + "</b><span>HP " + f.hp + " · ATK " + f.atk +
      (f.fly ? " · FLY" : "") + (f.dot ? " · POISON" : "") + (f.lifesteal ? " · DRAIN" : "") +
      (f.aura ? " · AURA" : "") + "</span>";
    chip.appendChild(label);
    foeRow.appendChild(chip);
  }
}

// ---------- Battle panel ----------
function refreshBattleUI() {
  if (!state.mission) return;
  const m = state.mission;
  $("battle-title").textContent = "Mission " + (state.missionIdx + 1) + " — " + m.name;
  $("battle-objective").textContent = "Objective: " + objectiveLabel() + " · " + BIOMES[m.biome].label;
  $("counter-turn").textContent = state.turn;
  $("counter-phase").textContent = state.phase === "player" ? "YOUR PHASE" : state.phase === "enemy" ? "ENEMY PHASE" : "BATTLE OVER";
  $("counter-phase").className = "phase-" + state.phase;
  $("counter-allies").textContent = alive("player").length;
  $("counter-foes").textContent = alive("enemy").length;
  $("btn-end-turn").disabled = state.phase !== "player" || state.busy;

  const panel = $("unit-panel");
  const u = state.selected;
  const foe = state.pendingTarget;
  if (u && foe) {
    const f = forecast(u, foe);
    panel.innerHTML =
      "<h3>⚔ Attack forecast</h3>" +
      "<div class='forecast-line'><b>" + u.name + "</b> → <b>" + foe.name + "</b></div>" +
      "<div class='forecast-grid'>" +
      "<span>Damage</span><b>" + f.dmg + (f.dmg >= foe.hp ? " (lethal!)" : "") + "</b>" +
      "<span>Hit</span><b>" + f.hit + "%</b>" +
      "<span>Crit</span><b>" + f.crit + "%</b>" +
      (u.aoe ? "<span>Splash</span><b>" + (u.aoe === "cross" ? "cross" : "3×3") + " at 60%</b>" : "") +
      (u.pierce ? "<span>Pierce</span><b>foe behind at 70%</b>" : "") +
      (u.lifesteal ? "<span>Siphon</span><b>drains " + Math.round(u.lifesteal * 100) + "% as HP</b>" : "") +
      (u.dot ? "<span>Poison</span><b>" + u.dot + " HP a turn</b>" : "") +
      (u.healOnKill ? "<span>On kill</span><b>+" + u.healOnKill + " HP</b>" : "") +
      (f.counter ? "<span>Counter</span><b>" + f.counter.dmg + " dmg · " + f.counter.hit + "% hit</b>"
                 : "<span>Counter</span><b>none</b>") +
      "</div>" +
      "<div class='panel-buttons'><button id='btn-confirm-attack' class='btn btn-attack'>Strike!</button>" +
      "<button id='btn-cancel-attack' class='btn'>Back</button></div>";
    $("btn-confirm-attack").addEventListener("click", () => { ensureAudio(); attackTarget(foe); });
    $("btn-cancel-attack").addEventListener("click", () => { state.pendingTarget = null; refreshBattleUI(); });
  } else if (u) {
    const t = terrainAt(u.x, u.y);
    panel.innerHTML =
      "<h3>" + u.name + "</h3>" +
      "<div class='ability'>" + (u.ability || "") + "</div>" +
      "<div class='forecast-grid'>" +
      "<span>HP</span><b>" + u.hp + " / " + u.maxhp + "</b>" +
      "<span>ATK / DEF</span><b>" + u.atk + " / " + u.def + "</b>" +
      "<span>Move / Range</span><b>" + u.move + " / " + u.range[0] + "–" + u.range[1] + "</b>" +
      "<span>Ground</span><b>" + t.name + (t.def ? " (+" + t.def + " DEF" : "") + (t.avoid ? ", +" + t.avoid + " avoid)" : t.def ? ")" : "") + "</b>" +
      "</div>" +
      "<p class='hint'>" + (state.targets.length ? "Click a red-ringed foe to preview damage." :
        state.healTargets.length ? "Click a green-ringed ally to heal." :
        u.moved ? "No target in range." : "Blue tiles: move. Red tiles: strike range.") + "</p>" +
      "<div class='panel-buttons'><button id='btn-wait' class='btn btn-wait'>Wait</button>" +
      "<button id='btn-deselect' class='btn'>Cancel</button></div>";
    $("btn-wait").addEventListener("click", () => { ensureAudio(); waitSelected(); });
    $("btn-deselect").addEventListener("click", () => deselect());
  } else {
    const ready = alive("player").filter(p => !p.acted).length;
    panel.innerHTML =
      "<h3>Command</h3>" +
      "<p class='hint'>" + (state.phase === "player"
        ? ready + " of " + alive("player").length + " units ready. Click a blue-ringed unit to move and strike. Forest and forts grant defense; mountains slow everyone but flyers."
        : "The enemy moves…") + "</p>" +
      "<div class='legend'>" +
      "<span><i class='sw move'></i>Move</span><span><i class='sw atk'></i>Strike range</span>" +
      "<span><i class='sw ally'></i>Your squad</span><span><i class='sw foe'></i>Foes</span></div>";
  }
  renderLog();
}

function renderLog() {
  const el = $("battle-log");
  if (el) el.innerHTML = state.log.map(l => "<div>" + l + "</div>").join("");
}

// ---------- Result ----------
function showResult() {
  const r = state.result;
  if (!r) return;
  showScreen("result");
  $("result-title").textContent = r.won ? "VICTORY" : "DEFEAT";
  $("result-title").className = r.won ? "won" : "lost";
  $("result-stars").textContent = r.won ? "★".repeat(r.stars) + "☆".repeat(3 - r.stars) : "";
  $("result-sub").textContent = r.won
    ? "Mission " + (state.missionIdx + 1) + " — " + state.mission.name + " cleared!" +
      (state.missionIdx + 1 < MISSIONS.length ? " Mission " + (state.missionIdx + 2) + " unlocked." : " The Emberfall is over. The realm is free!")
    : "Your squad has fallen on Mission " + (state.missionIdx + 1) + " — " + state.mission.name + ". Regroup and try again.";
  $("result-stats").innerHTML =
    "<div><span>Turns taken</span><b>" + r.turns + "</b></div>" +
    "<div><span>Foes slain</span><b>" + r.kills + "</b></div>" +
    "<div><span>Units lost</span><b>" + r.losses + "</b></div>" +
    "<div><span>Survivors</span><b>" + r.survivors + "</b></div>" +
    "<div><span>Damage dealt</span><b>" + r.damage + "</b></div>" +
    "<div><span>Healing done</span><b>" + r.healing + "</b></div>";
  $("btn-next-mission").style.display = r.won && state.missionIdx + 1 < MISSIONS.length ? "inline-block" : "none";
}

// ---------- Input ----------
function boardTileFromEvent(ev) {
  const rect = $("board").getBoundingClientRect();
  const x = Math.floor((ev.clientX - rect.left) / rect.width * GRID_W);
  const y = Math.floor((ev.clientY - rect.top) / rect.height * GRID_H);
  return inGrid(x, y) ? { x, y } : null;
}

async function onBoardClick(ev) {
  ensureAudio();
  if (state.phase !== "player" || state.busy) return;
  const tile = boardTileFromEvent(ev);
  if (!tile) return;
  const clicked = unitAt(tile.x, tile.y);
  const u = state.selected;
  if (u) {
    if (clicked && state.targets.includes(clicked)) {
      if (state.pendingTarget === clicked) { await attackTarget(clicked); }
      else { state.pendingTarget = clicked; refreshBattleUI(); }
      return;
    }
    if (clicked && state.healTargets.includes(clicked)) { await healTarget(clicked); return; }
    if (!u.moved && state.moveTiles.has(key(tile.x, tile.y)) && !(clicked && clicked !== u)) {
      state.pendingTarget = null;
      await moveSelectedTo(tile.x, tile.y);
      return;
    }
  }
  if (clicked && clicked.side === "player" && !clicked.acted) { selectUnit(clicked); return; }
  if (clicked) {
    // Inspect any unit in the panel without selecting it for orders.
    state.selected = null;
    state.pendingTarget = null;
    state.moveTiles = new Map();
    state.attackTiles = new Set();
    state.targets = [];
    state.healTargets = [];
    const t = terrainAt(clicked.x, clicked.y);
    $("unit-panel").innerHTML =
      "<h3>" + clicked.name + (clicked.boss ? " ★" : "") + "</h3>" +
      "<div class='forecast-grid'>" +
      "<span>HP</span><b>" + clicked.hp + " / " + clicked.maxhp + "</b>" +
      "<span>ATK / DEF</span><b>" + clicked.atk + " / " + clicked.def + "</b>" +
      "<span>Move / Range</span><b>" + clicked.move + " / " + clicked.range[0] + "–" + clicked.range[1] + "</b>" +
      "<span>Ground</span><b>" + t.name + (t.def ? " (+" + t.def + " DEF)" : "") + "</b></div>" +
      "<p class='hint'>" + (clicked.side === "enemy" ? "Plan around its " + clicked.move + "-tile move and " + clicked.range[1] + "-tile reach." : "Already acted this turn.") + "</p>";
    return;
  }
  deselect();
}

function boot() {
  boardCtx = $("board").getContext("2d");
  $("board").addEventListener("click", onBoardClick);
  $("board").addEventListener("mousemove", ev => { state.hover = boardTileFromEvent(ev); });
  $("board").addEventListener("mouseleave", () => { state.hover = null; });
  $("btn-end-turn").addEventListener("click", () => { ensureAudio(); endTurn(); });
  $("btn-to-campaign").addEventListener("click", () => showScreen("campaign"));
  $("btn-restart").addEventListener("click", () => startMission(state.missionIdx));
  $("btn-battle-roster").addEventListener("click", () => { rosterReturn = "battle"; showScreen("roster"); });
  $("btn-campaign-roster").addEventListener("click", () => { rosterReturn = "campaign"; showScreen("roster"); });
  $("btn-roster-back").addEventListener("click", () => showScreen(rosterReturn));
  $("btn-result-campaign").addEventListener("click", () => showScreen("campaign"));
  $("btn-result-retry").addEventListener("click", () => startMission(state.missionIdx));
  $("btn-next-mission").addEventListener("click", () => startMission(state.missionIdx + 1));
  document.addEventListener("keydown", ev => {
    if (state.screen !== "battle") return;
    if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); ensureAudio(); endTurn(); }
    if (ev.key === "Escape") deselect();
  });
  showScreen("campaign");
  renderLoop();
}

// Small public API: handy for automated playtests and curious players alike.
window.EMBER = { state, startMission, selectUnit, moveSelectedTo, attackTarget, healTarget, endTurn, showScreen, showResult, refreshBattleUI, MISSIONS, CLASSES, FOES };

document.addEventListener("DOMContentLoaded", boot);
