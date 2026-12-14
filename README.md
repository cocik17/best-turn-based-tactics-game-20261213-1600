# 🔥 Emberfall Tactics

[![Best Turn-Based Tactics Game](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![Rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/cocik17/best-turn-based-tactics-game-20261213-1600/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![Reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/cocik17/best-turn-based-tactics-game-20261213-1600/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

A complete turn-based tactics campaign in the browser, built for the
[make.fun best turn-based tactics game bounty](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600).
New to make.fun? Join with my referral: https://make.fun/r/ydyxtegc

**16 missions · 10 classes · 14 foe types · 6 terrain types · 6 biomes · 4 objective types**

Lead a growing squad across the Ember Meadow, the Amberwood, the Frostreach,
the Sunscar Dunes, the Mirelands and the Cinder Wastes. Rout ambushes, seize
thrones, survive assaults, and slay champions — ending with the Ash Dragon
itself. Every mission earns up to ★★★, and cleared missions unlock the next
stretch of the campaign map.

## How to play

Open `game/index.html` in a desktop browser — no build step, no network.

1. Pick a mission on the campaign map.
2. Click a blue-ringed unit. Blue tiles are where it can move (terrain costs
   apply), red tiles are its strike range from anywhere it can reach.
3. Click a tile to move, then click a red-ringed foe to see the **attack
   forecast** — damage, hit %, crit %, splash, and the counterattack you
   would eat. Click **Strike!** (or the foe again) to commit.
4. The Cleric heals green-ringed allies instead. **Wait** holds position.
5. **End Turn** hands over to the enemy AI, which hunts kills, prefers cover,
   and advances on your line. Forts and thrones heal whoever holds them.

Keyboard: `Enter`/`Space` ends the turn, `Esc` cancels selection.

## The squad — 10 classes

| Class | Ability | Role |
|---|---|---|
| Knight | Aegis Wall (−3 damage taken) | Front-line tank |
| Archer | Longshot (range 2–3) | Back-line damage |
| Mage | Ember Cross (cross-shaped splash) | Area damage |
| Cleric | Mend (heal 14) | Healer / smiter |
| Cavalier | Charge (+4 damage after moving 4+) | Fast striker, move 7 |
| Rogue | Assassinate (35% crit, forest-walk) | Glass cannon |
| Lancer | Piercing Line (hits the foe behind) | Formation breaker |
| Sage | Starfall (3×3 blast, range 2–3) | Fragile artillery |
| Paladin | Dawn Aura (adjacent allies −2 damage, +6 HP per kill) | Guardian |
| Warlock | Soul Siphon (lifesteal + poison) | Drain caster |

Classes join across the campaign (Cavalier in Mission 2, Rogue in 4, Lancer
in 6, Sage in 8, Paladin in 10, Warlock in 12) and stay in your squad.

## The enemy — 14 foe types

Goblin, Orc Brute, Dark Archer, Cultist, Warg Rider, Bone Knight,
Necromancer, Ogre, flying Wyvern, poison-hexing Hex Shaman, life-draining
Revenant, stone-skinned flying Gargoyle, aura-guarded Dread Knight, and the
Ash Dragon boss — each with its own
stats, range, and silhouette. Bosses are marked with a gold star.

## Terrain matters

- **Forest** — +2 DEF, +15 avoid, costs 2 move (Rogues slip through for 1)
- **Mountain** — +3 DEF, +10 avoid, costs 3 move (Cavalry cannot enter)
- **Fort / Throne** — +3 DEF, +10 avoid, heals 6 HP per turn
- **Water / lava** — impassable except over **bridges**; flyers ignore it all

Hit chance, crits, counterattacks, and terrain cover are all shown in the
forecast and explained in the battle log ("misses — Forest cover +15 avoid").

## Structure

- `game/index.html` — page, layout, and styles
- `game/js/data.js` — classes, foes, terrain, biomes, and all 16 missions
- `game/js/engine.js` — movement (Dijkstra over terrain costs), combat,
  forecasts, enemy AI, objectives, win/lose
- `game/js/render.js` — canvas board, terrain art, unit sprites, overlays
- `game/js/ui.js` — campaign map, roster, battle panel, result screen, input
- `game/js/sfx.js` — WebAudio sound effects, no audio files
- `screenshots/` — cover battle, campaign map, roster, victory screen

Vanilla HTML/CSS/JS, zero dependencies, zero network requests.
