// Emberfall Tactics — battle engine: movement, combat, enemy AI, objectives.
"use strict";

const state = {
  screen: "campaign",          // campaign | battle | roster | victory | defeat
  progress: { unlocked: 1, stars: new Array(MISSIONS.length).fill(0) },
  missionIdx: 0,
  mission: null,
  turn: 1,
  phase: "player",             // player | enemy | over
  units: [],
  selected: null,              // unit object
  moveTiles: new Map(),        // "x,y" -> {cost, path:[{x,y}]}
  attackTiles: new Set(),      // union of tiles the selected unit could strike
  targets: [],                 // foes the selected unit can hit from where it stands
  healTargets: [],
  pendingTarget: null,         // foe awaiting attack confirmation (forecast shown)
  hover: null,
  log: [],
  stats: { kills: 0, losses: 0, damage: 0, healing: 0 },
  busy: false,
  result: null,
};

const key = (x, y) => x + "," + y;
const inGrid = (x, y) => x >= 0 && y >= 0 && x < GRID_W && y < GRID_H;
const manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);
const unitAt = (x, y) => state.units.find(u => u.hp > 0 && u.x === x && u.y === y) || null;
const alive = side => state.units.filter(u => u.hp > 0 && u.side === side);
const terrainAt = (x, y) => TERRAIN[state.mission.map[y][x]];
const sleep = ms => new Promise(r => setTimeout(r, ms));

function logLine(text) {
  state.log.unshift(text);
  if (state.log.length > 7) state.log.pop();
  renderLog();
}

function makeUnit(side, typeKey, x, y, boss) {
  const base = side === "player" ? CLASSES[typeKey] : FOES[typeKey];
  const u = Object.assign({}, base, {
    side, type: typeKey, x, y, boss: !!boss,
    hp: base.hp, maxhp: base.hp, moved: false, acted: false, poison: 0,
    px: x, py: y, flash: 0, lungeX: 0, lungeY: 0,
  });
  if (boss && typeKey !== "dragon") { u.hp = u.maxhp = Math.round(base.hp * 1.5); u.atk += 2; }
  return u;
}

function startMission(idx) {
  state.missionIdx = idx;
  state.mission = MISSIONS[idx];
  state.turn = 1;
  state.phase = "player";
  state.selected = null;
  state.pendingTarget = null;
  state.log = [];
  state.stats = { kills: 0, losses: 0, damage: 0, healing: 0 };
  state.result = null;
  state.units = [];
  const m = state.mission;
  // Deploy the party down the west edge, two columns deep.
  m.party.forEach((cls, i) => {
    const x = i % 2 === 0 ? 1 : 2;
    const y = Math.min(GRID_H - 1, 1 + Math.floor(i / 2) * 2);
    state.units.push(makeUnit("player", cls, x, y, false));
  });
  m.foes.forEach(f => state.units.push(makeUnit("enemy", f[0], f[1], f[2], f[3] === "boss")));
  state.screen = "battle";
  showScreen("battle");
  logLine("Mission " + (idx + 1) + ": " + m.name + " — " + objectiveLabel() + ".");
  refreshBattleUI();
}

function objectiveLabel() {
  const m = state.mission;
  if (m.objective === "survive") return "Survive " + m.turns + " turns (turn " + state.turn + " of " + m.turns + ")";
  return OBJECTIVE_TEXT[m.objective];
}

// Dijkstra over terrain costs. Allies can be passed through, foes block.
function computeMoveTiles(unit) {
  const tiles = new Map();
  const startK = key(unit.x, unit.y);
  tiles.set(startK, { cost: 0, path: [{ x: unit.x, y: unit.y }] });
  const frontier = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    const curTile = tiles.get(key(cur.x, cur.y));
    if (!curTile || cur.cost > curTile.cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inGrid(nx, ny)) continue;
      const occ = unitAt(nx, ny);
      if (occ && occ.side !== unit.side) continue;
      let step = terrainAt(nx, ny).cost;
      if (unit.fly) step = 1;
      else if (unit.forestWalk && state.mission.map[ny][nx] === "F") step = 1;
      else if (unit.type === "cavalier" && state.mission.map[ny][nx] === "M") step = 99;
      if (step >= 99) continue;
      const nc = cur.cost + step;
      if (nc > unit.move) continue;
      const k = key(nx, ny);
      if (!tiles.has(k) || nc < tiles.get(k).cost) {
        tiles.set(k, { cost: nc, path: curTile.path.concat([{ x: nx, y: ny }]) });
        frontier.push({ x: nx, y: ny, cost: nc });
      }
    }
  }
  // Cannot stop on an occupied tile (except own start).
  for (const k of Array.from(tiles.keys())) {
    const [x, y] = k.split(",").map(Number);
    const occ = unitAt(x, y);
    if (occ && occ !== unit) tiles.delete(k);
  }
  return tiles;
}

function attackTilesFrom(unit, x, y) {
  const out = [];
  for (let tx = 0; tx < GRID_W; tx++)
    for (let ty = 0; ty < GRID_H; ty++) {
      const d = manhattan(x, y, tx, ty);
      if (d >= unit.range[0] && d <= unit.range[1]) out.push(key(tx, ty));
    }
  return out;
}

function selectUnit(unit) {
  state.selected = unit;
  state.pendingTarget = null;
  state.moveTiles = unit.moved ? new Map([[key(unit.x, unit.y), { cost: 0, path: [{ x: unit.x, y: unit.y }] }]])
                               : computeMoveTiles(unit);
  state.attackTiles = new Set();
  for (const k of state.moveTiles.keys()) {
    const [x, y] = k.split(",").map(Number);
    for (const ak of attackTilesFrom(unit, x, y)) state.attackTiles.add(ak);
  }
  refreshTargets();
  refreshBattleUI();
}

function refreshTargets() {
  const u = state.selected;
  state.targets = [];
  state.healTargets = [];
  if (!u || u.acted) return;
  for (const foe of alive("enemy")) {
    const d = manhattan(u.x, u.y, foe.x, foe.y);
    if (d >= u.range[0] && d <= u.range[1]) state.targets.push(foe);
  }
  if (u.heal) {
    for (const ally of alive("player")) {
      if (ally === u || ally.hp >= ally.maxhp) continue;
      if (manhattan(u.x, u.y, ally.x, ally.y) <= 2) state.healTargets.push(ally);
    }
  }
}

function deselect() {
  state.selected = null;
  state.pendingTarget = null;
  state.moveTiles = new Map();
  state.attackTiles = new Set();
  state.targets = [];
  state.healTargets = [];
  refreshBattleUI();
}

// Dawn Aura / dread aura: an ally with `aura` beside the defender blunts every hit by 2.
function auraGuard(defender) {
  return alive(defender.side).some(u => u !== defender && u.aura &&
    manhattan(u.x, u.y, defender.x, defender.y) === 1) ? 2 : 0;
}

// Damage preview: what the attacker deals, hit chance, crit, and the counter.
function forecast(attacker, defender) {
  const tDef = terrainAt(defender.x, defender.y);
  let dmg = attacker.atk - defender.def - tDef.def;
  if (defender.type === "knight") dmg -= 3;
  dmg -= auraGuard(defender);
  if (attacker.type === "cavalier" && attacker.chargeBonus) dmg += 4;
  dmg = Math.max(1, dmg);
  let hit = 92 + (attacker.spd - defender.spd) * 2 - tDef.avoid;
  hit = Math.max(55, Math.min(100, hit));
  const out = { dmg, hit, crit: attacker.crit, counter: null };
  const d = manhattan(attacker.x, attacker.y, defender.x, defender.y);
  if (defender.hp > dmg && d >= defender.range[0] && d <= defender.range[1] && !defender.heal) {
    const aDef = terrainAt(attacker.x, attacker.y);
    let cdmg = defender.atk - attacker.def - aDef.def;
    if (attacker.type === "knight") cdmg -= 3;
    cdmg -= auraGuard(attacker);
    cdmg = Math.max(1, cdmg);
    let chit = 92 + (defender.spd - attacker.spd) * 2 - aDef.avoid;
    chit = Math.max(55, Math.min(100, chit));
    out.counter = { dmg: cdmg, hit: chit, crit: defender.crit };
  }
  return out;
}

async function animateMove(unit, path) {
  for (let i = 1; i < path.length; i++) {
    const from = path[i - 1], to = path[i];
    const steps = 6;
    for (let s = 1; s <= steps; s++) {
      unit.px = from.x + (to.x - from.x) * s / steps;
      unit.py = from.y + (to.y - from.y) * s / steps;
      await sleep(16);
    }
  }
  unit.x = path[path.length - 1].x;
  unit.y = path[path.length - 1].y;
  unit.px = unit.x; unit.py = unit.y;
}

async function moveSelectedTo(x, y) {
  const u = state.selected;
  const tile = state.moveTiles.get(key(x, y));
  if (!u || !tile || state.busy) return false;
  state.busy = true;
  sfxMove();
  const dist = tile.path.length - 1;
  await animateMove(u, tile.path);
  u.moved = true;
  u.chargeBonus = u.type === "cavalier" && dist >= 4;
  state.moveTiles = new Map([[key(u.x, u.y), { cost: 0, path: [{ x: u.x, y: u.y }] }]]);
  state.attackTiles = new Set(attackTilesFrom(u, u.x, u.y));
  refreshTargets();
  state.busy = false;
  refreshBattleUI();
  return true;
}

function aoeTiles(unit, tx, ty) {
  if (unit.aoe === "cross") return [[tx, ty], [tx + 1, ty], [tx - 1, ty], [tx, ty + 1], [tx, ty - 1]];
  if (unit.aoe === "blast") {
    const out = [];
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) out.push([tx + dx, ty + dy]);
    return out;
  }
  return [[tx, ty]];
}

async function strike(attacker, defender, scale) {
  const f = forecast(attacker, defender);
  const dmg = Math.max(1, Math.round(f.dmg * (scale || 1)));
  attacker.lungeX = Math.sign(defender.x - attacker.x) * 0.35;
  attacker.lungeY = Math.sign(defender.y - attacker.y) * 0.35;
  await sleep(130);
  attacker.lungeX = 0; attacker.lungeY = 0;
  if (Math.random() * 100 > f.hit) {
    addFloater(defender.x, defender.y, "MISS", "#cfd8e3");
    const cover = terrainAt(defender.x, defender.y);
    logLine(attacker.name + " misses " + defender.name + (cover.avoid ? " — " + cover.name + " cover +" + cover.avoid + " avoid." : "."));
    sfxMiss();
    return { hit: false, killed: false };
  }
  const crit = Math.random() * 100 < f.crit;
  const dealt = crit ? Math.round(dmg * 1.6) : dmg;
  defender.hp = Math.max(0, defender.hp - dealt);
  defender.flash = 1;
  addFloater(defender.x, defender.y, (crit ? "CRIT " : "") + "-" + dealt, crit ? "#ffd23e" : "#ff7a5c");
  logLine(attacker.name + (crit ? " crits " : " hits ") + defender.name + " for " + dealt + (defender.hp <= 0 ? " — slain!" : " (" + defender.hp + " HP left)."));
  sfxHit(crit);
  if (attacker.side === "player") state.stats.damage += dealt;
  // Soul Siphon / revenant hunger: drain part of the damage back as HP.
  if (attacker.lifesteal && attacker.hp > 0) {
    const drained = Math.min(attacker.maxhp - attacker.hp, Math.floor(dealt * attacker.lifesteal));
    if (drained > 0) {
      attacker.hp += drained;
      addFloater(attacker.x, attacker.y, "+" + drained, "#c792ea");
      if (attacker.side === "player") state.stats.healing += drained;
      logLine(attacker.name + " siphons " + drained + " HP from the wound.");
    }
  }
  // Poison hex: a surviving defender keeps taking damage each turn.
  if (attacker.dot && defender.hp > 0 && !defender.poison) {
    defender.poison = attacker.dot;
    addFloater(defender.x, defender.y, "POISON", "#9be15d");
    logLine(defender.name + " is poisoned (" + attacker.dot + " HP a turn).");
  }
  // Dawn Aura's mercy: the Paladin is restored by every foe felled.
  if (attacker.healOnKill && defender.hp <= 0 && attacker.hp > 0) {
    const restored = Math.min(attacker.healOnKill, attacker.maxhp - attacker.hp);
    if (restored > 0) {
      attacker.hp += restored;
      addFloater(attacker.x, attacker.y, "+" + restored, "#ffd23e");
      if (attacker.side === "player") state.stats.healing += restored;
      logLine(attacker.name + " is restored by the dawn (+" + restored + " HP).");
    }
  }
  if (defender.hp <= 0) {
    if (defender.side === "enemy") state.stats.kills++;
    else state.stats.losses++;
    await sleep(260);
  } else {
    await sleep(200);
  }
  return { hit: true, killed: defender.hp <= 0 };
}

async function performAttack(attacker, defender) {
  // Main strike, splash for AoE / pierce, then counterattack if able.
  const main = await strike(attacker, defender, 1);
  if (attacker.aoe) {
    for (const [tx, ty] of aoeTiles(attacker, defender.x, defender.y)) {
      if (tx === defender.x && ty === defender.y) continue;
      const splash = unitAt(tx, ty);
      if (splash && splash.side !== attacker.side) await strike(attacker, splash, 0.6);
    }
  }
  if (attacker.pierce) {
    const bx = defender.x + Math.sign(defender.x - attacker.x);
    const by = defender.y + Math.sign(defender.y - attacker.y);
    const behind = inGrid(bx, by) ? unitAt(bx, by) : null;
    if (behind && behind.side !== attacker.side) await strike(attacker, behind, 0.7);
  }
  if (!main.killed && defender.hp > 0) {
    const d = manhattan(attacker.x, attacker.y, defender.x, defender.y);
    if (d >= defender.range[0] && d <= defender.range[1] && !defender.heal) {
      await sleep(160);
      await strike(defender, attacker, 1);
    }
  }
  attacker.acted = true;
  attacker.chargeBonus = false;
}

async function attackTarget(defender) {
  const u = state.selected;
  if (!u || state.busy) return;
  state.busy = true;
  state.pendingTarget = null;
  await performAttack(u, defender);
  state.busy = false;
  deselect();
  checkBattleEnd();
  refreshBattleUI();
}

async function healTarget(ally) {
  const u = state.selected;
  if (!u || state.busy) return;
  state.busy = true;
  const amount = Math.min(u.heal, ally.maxhp - ally.hp);
  ally.hp += amount;
  state.stats.healing += amount;
  addFloater(ally.x, ally.y, "+" + amount, "#7be495");
  logLine(u.name + " mends " + ally.name + " for " + amount + " HP.");
  sfxHeal();
  u.acted = true;
  await sleep(320);
  state.busy = false;
  deselect();
  refreshBattleUI();
}

function waitSelected() {
  const u = state.selected;
  if (!u) return;
  u.acted = true;
  logLine(u.name + " holds position" + (terrainAt(u.x, u.y).def ? " on " + terrainAt(u.x, u.y).name + " (+" + terrainAt(u.x, u.y).def + " DEF)." : "."));
  deselect();
  checkBattleEnd();
}

// ---- Enemy AI: take the best kill/damage available, else advance. ----
function aiPlan(unit) {
  const tiles = computeMoveTiles(unit);
  let best = null;
  for (const [k, tile] of tiles) {
    const [x, y] = k.split(",").map(Number);
    for (const target of alive("player")) {
      const d = manhattan(x, y, target.x, target.y);
      if (d < unit.range[0] || d > unit.range[1]) continue;
      const ghost = Object.assign({}, unit, { x, y });
      const f = forecast(ghost, target);
      let score = f.dmg * f.hit / 100 + f.crit * 0.15;
      if (f.dmg >= target.hp) score += 60;                    // secure the kill
      if (f.counter) score -= f.counter.dmg * f.counter.hit / 160;
      score += terrainAt(x, y).def * 1.5;                     // prefer cover
      if (!best || score > best.score) best = { score, path: tile.path, target };
    }
  }
  if (best) return best;
  // No attack in reach: advance toward the nearest player unit.
  let bestTile = null;
  for (const [k, tile] of tiles) {
    const [x, y] = k.split(",").map(Number);
    let nearest = 99;
    for (const target of alive("player")) nearest = Math.min(nearest, manhattan(x, y, target.x, target.y));
    const score = -nearest * 10 + terrainAt(x, y).def * 2 - tile.cost * 0.1;
    if (!bestTile || score > bestTile.score) bestTile = { score, path: tile.path, target: null };
  }
  return bestTile;
}

// Poison ticks at the start of the poisoned side's phase; it can kill.
function tickPoison(side) {
  for (const u of alive(side)) {
    if (!u.poison) continue;
    u.hp = Math.max(0, u.hp - u.poison);
    u.flash = 1;
    addFloater(u.x, u.y, "-" + u.poison + " poison", "#9be15d");
    logLine(u.name + " suffers " + u.poison + " poison damage" + (u.hp <= 0 ? " — slain!" : " (" + u.hp + " HP left)."));
    if (u.hp <= 0) {
      if (u.side === "enemy") state.stats.kills++;
      else state.stats.losses++;
    }
  }
}

async function endTurn() {
  if (state.phase !== "player" || state.busy) return;
  deselect();
  state.phase = "enemy";
  refreshBattleUI();
  logLine("— Enemy phase, turn " + state.turn + " —");
  tickPoison("enemy");
  if (checkBattleEnd()) return;
  await sleep(420);
  for (const foe of alive("enemy")) {
    if (state.phase === "over") return;
    if (foe.hp <= 0) continue;
    const plan = aiPlan(foe);
    if (plan && plan.path.length > 1) await animateMove(foe, plan.path);
    foe.moved = true;
    if (plan && plan.target && plan.target.hp > 0) {
      await performAttack(foe, plan.target);
    }
    foe.acted = true;
    refreshBattleUI();
    if (checkBattleEnd()) return;
    await sleep(180);
  }
  // New player turn: fort healing, reset flags, survive check.
  state.turn++;
  for (const u of state.units) {
    u.moved = false; u.acted = false; u.chargeBonus = false;
    if (u.hp > 0 && terrainAt(u.x, u.y).heal) {
      const amount = Math.min(6, u.maxhp - u.hp);
      if (amount > 0) { u.hp += amount; addFloater(u.x, u.y, "+" + amount, "#7be495"); }
    }
  }
  state.phase = "player";
  tickPoison("player");
  logLine("— Turn " + state.turn + ": your move —");
  sfxTurn();
  if (!checkBattleEnd()) refreshBattleUI();
}

function checkBattleEnd() {
  if (state.phase === "over") return true;
  const m = state.mission;
  const playersLeft = alive("player").length;
  const foesLeft = alive("enemy").length;
  let won = false, lost = false;
  if (playersLeft === 0) lost = true;
  else if (m.objective === "rout" && foesLeft === 0) won = true;
  else if (m.objective === "boss" && !state.units.some(u => u.boss && u.hp > 0)) won = true;
  else if (m.objective === "survive" && state.turn > m.turns) won = true;
  else if (m.objective === "seize") {
    won = alive("player").some(u => state.mission.map[u.y][u.x] === "X" && u.acted);
  }
  if (!won && !lost) return false;
  state.phase = "over";
  const stars = won ? Math.max(1, 3 - (state.stats.losses > 0 ? 1 : 0) - (state.turn > m.par ? 1 : 0)) : 0;
  state.result = { won, stars, turns: state.turn, kills: state.stats.kills, losses: state.stats.losses,
                   damage: state.stats.damage, healing: state.stats.healing,
                   survivors: playersLeft, foesLeft };
  if (won) {
    state.progress.stars[state.missionIdx] = Math.max(state.progress.stars[state.missionIdx], stars);
    state.progress.unlocked = Math.max(state.progress.unlocked, Math.min(MISSIONS.length, state.missionIdx + 2));
    sfxVictory();
  } else {
    sfxDefeat();
  }
  setTimeout(() => showResult(), 650);
  return true;
}
