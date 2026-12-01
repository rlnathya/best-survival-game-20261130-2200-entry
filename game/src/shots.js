// Screenshot staging for EMBERFALL. Each scene builds its frame from the real
// game — real crafting, real building, real wolf spawns, real rendering —
// then freezes it, so the screenshot is what the game truly looks like.
// ?shot=day|night|craft|dawn with ?seed=.
import { WORLD, NODE_HP } from './config.js';
import { createInput, clearPressed } from './input.js';
import { createGame, startPlay, showBanner, sayLine, showToast } from './game.js';
import { craftRecipe } from './craft.js';
import { placeBuilding } from './build.js';
import { makeWolf } from './wolf.js';
import { stepGame } from './game.js';
import { addFloater, spawnBurst } from './particles.js';
import { nearestNode } from './world.js';

const STEP = 1 / 60;

function settle(game, seconds) {
  const input = createInput();
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    stepGame(game, input, STEP);
    clearPressed(input);
  }
}

function give(game, inv) {
  for (const key of Object.keys(inv)) game.player.inv[key] = inv[key];
}

// Hide one world node at an exact spot (staging only — the node is still
// part of the real island in normal play). Used when a node happens to sit
// behind a translucent HUD panel and shows through as a smudge.
function hideNodeAt(game, x, y) {
  for (const n of game.world.nodes) {
    if (n.alive && Math.abs(n.x - x) < 6 && Math.abs(n.y - y) < 6) n.alive = false;
  }
}

// Plant one extra node for a staged scene — a real node, drawn by the real
// renderer, placed where the frame is empty (never behind a panel/banner).
function stageNode(game, kind, x, y) {
  game.world.nodes.push({
    kind, x, y, hp: NODE_HP[kind], maxHp: NODE_HP[kind],
    sway: 0.7, alive: true, respawnIn: 0,
  });
}

function findTreeNear(game, x, y) {
  let best = null, bestD = Infinity;
  for (const n of game.world.nodes) {
    if (!n.alive || n.kind !== 'tree') continue;
    const d = Math.hypot(n.x - x, n.y - y);
    if (d < bestD) { best = n; bestD = d; }
  }
  return best;
}

function stageDay(game) {
  // COVER: bright midday, Mara chopping by the campfire, walls and torches up,
  // two wolf silhouettes at the forest edge, the dusk banner overhead.
  game.world.day = 2; game.world.time = 30; game.world.phase = 'day'; game.world.weather = 'clear';
  give(game, { wood: 24, stone: 9, berry: 6, fiber: 5, meat: 2, herb: 2, flint: 1, honey: 1 });
  // v5: four nodes sit in the top strip behind the translucent HUD panels
  // (berry 1290,989 hangs off the left panel's edge like a smudge; berry
  // 1421,988 and fiber 1259,990 sit behind the centre banner; tree 991,969
  // behind the left panel). Hide them so the cover's top bar reads clean.
  hideNodeAt(game, 1290, 989);
  hideNodeAt(game, 1421, 988);
  hideNodeAt(game, 1259, 990);
  hideNodeAt(game, 991, 969);
  placeBuilding(game, 'wall', WORLD.campX - 120, WORLD.campY - 60);
  placeBuilding(game, 'wall', WORLD.campX - 120, WORLD.campY + 30);
  placeBuilding(game, 'wall', WORLD.campX + 120, WORLD.campY - 60);
  placeBuilding(game, 'torch', WORLD.campX - 90, WORLD.campY + 120);
  placeBuilding(game, 'torch', WORLD.campX + 90, WORLD.campY + 120);
  placeBuilding(game, 'spike', WORLD.campX - 60, WORLD.campY - 130);
  const tree = findTreeNear(game, WORLD.campX + 130, WORLD.campY + 60);
  let chopX = 0, chopY = 0;
  if (tree) {
    chopX = tree.x; chopY = tree.y;
    game.player.x = tree.x - 58; game.player.y = tree.y + 10;
    game.player.facing = 0;
    game.player.attackFlash = 0.18; game.player.swingTimer = 0.18;
    addFloater(game.particles, tree.x, tree.y - 40, '+2 WOOD', '#ffffff');
    spawnBurst(game.particles, tree.x, tree.y - 10, '#7ec850', 10, 150, 0.5, 4, 260);
  }
  // Two wolves watching from open ground BELOW the banner — never behind a
  // panel. v2 hid one behind the banner and one at the frame's edge.
  const w1 = makeWolf(game, game.player.x + 260, game.player.y + 60, false);
  const w2 = makeWolf(game, game.player.x - 280, game.player.y + 110, false);
  game.world.wolves.push(w1, w2);
  game.player.hp = 5; game.player.hunger = 82;
  game.world.stats.woodChopped = 14; game.world.stats.wolvesSlain = 2;
  showBanner(game, 'THE PACK STIRS AT DUSK', 'Chop wood. Build. Be ready when the light dies.', 999);
  sayLine(game, 'Day 2 — The fire held last night. Today I build higher walls.', 999);
  settle(game, 0.4);
  // Clear the "BUILT!" floaters from staging so only the chop reads on screen.
  game.particles.floaters.length = 0;
  if (tree) addFloater(game.particles, chopX, chopY - 40, '+2 WOOD', '#ffffff');
  // v5: the staged frame is frozen (main.js never steps after staging), so
  // re-assert the swing here and it stays visible: Mara mid-chop, axe arc
  // out, fresh wood chips flying. The old 0.18 s flash died during settle.
  // Facing is re-asserted too: settle re-aims Mara at the default mouse
  // position (upper-left), which put the arc on the wrong side of the tree.
  if (tree) {
    game.player.facing = 0;
    game.player.attackFlash = 0.18; game.player.swingTimer = 0.18;
    spawnBurst(game.particles, tree.x, tree.y - 10, '#7ec850', 10, 150, 0.5, 4, 260);
  }
  // Re-assert the staged banner/dialog after settling (steps tick them down).
  showBanner(game, 'THE PACK STIRS AT DUSK', 'Chop wood. Build. Be ready when the light dies.', 999);
  sayLine(game, 'Day 2 — The fire held last night. Today I build higher walls.', 999);
}

function stageNight(game) {
  // NIGHT 3: rain, firelight, ASH the grey alpha with his pack at the edge of
  // the light, a red telegraph lane, Mara behind her wall with a torch.
  game.world.day = 3; game.world.time = 78; game.world.phase = 'night'; game.world.weather = 'rain';
  give(game, { wood: 20, stone: 10, berry: 4, fiber: 4, meat: 3, herb: 3, flint: 2, honey: 0 });
  // Walls, torches and spikes ring the fire — all below the banner line.
  placeBuilding(game, 'wall', WORLD.campX - 180, WORLD.campY - 40);
  placeBuilding(game, 'wall', WORLD.campX + 180, WORLD.campY - 40);
  placeBuilding(game, 'torch', WORLD.campX - 120, WORLD.campY + 120);
  // v6: the right torch moves off the symmetric spot (1420,1420) to
  // (1360,1500) — at the old spot its flame + embers sat 54 px from ASH's
  // warn "!" disc and crowded it; here the gap is 109 px (probe). The spot
  // is clear of nodes, buildings and the red lunge lane.
  placeBuilding(game, 'torch', 1360, 1500);
  placeBuilding(game, 'spike', WORLD.campX - 120, WORLD.campY);
  placeBuilding(game, 'spike', WORLD.campX + 120, WORLD.campY);
  game.player.x = WORLD.campX - 70; game.player.y = WORLD.campY + 70;
  game.player.hasTorch = true;
  game.player.hp = 4; game.player.hunger = 58;
  game.world.stats.nightsSurvived = 2; game.world.stats.wolvesSlain = 6;
  // The alpha and his pack, staged at the firelight's edge, below the banner.
  // v4: ASH stands DOWN-RIGHT of the fire at (1460,1520) — the most open
  // ground in the frame (248 px from the nearest tree at seed 7; the v3 spot
  // put a tree trunk 65 px behind his body). His red lunge lane runs up-left
  // across open ground to Mara, his name pill sits clear below the banner and
  // above the dialog box. w2 moves down-right with him so the pack stays 2-2.
  // v7: the pack is 2-2-1 — w4 (890,1530) watches from the dark lower-left,
  // so the threat reads on both sides of the frame, not just the right.
  const alpha = makeWolf(game, 1460, 1520, true);
  alpha.name = 'ASH, THE GREY ALPHA'; alpha.hp = 26; alpha.maxHp = 40;
  alpha.state = 'warn'; alpha.warnT = 0.7; alpha.stateT = 0;
  const w1 = makeWolf(game, WORLD.campX - 240, WORLD.campY - 80, false);
  const w2 = makeWolf(game, 1600, 1500, false);
  const w3 = makeWolf(game, WORLD.campX - 300, WORLD.campY + 170, false);
  // v7: a fourth pack wolf fills the dark lower-left void (screen ~300,520 —
  // minimap above-left, dialog box below, nothing between). World (890,1530)
  // is clear of nodes (206 px to the nearest fiber) and buildings (323 px
  // to the nearest torch) by probe; the threat panel counts wolves live, so
  // it reads "WOLVES OUT: 5" on its own. Staging only — real night spawns
  // are untouched.
  const w4 = makeWolf(game, 890, 1530, false);
  game.world.wolves.push(alpha, w1, w2, w3, w4);
  game.world.nightSpawned = true;
  showBanner(game, 'ASH, THE GREY ALPHA IS HERE', 'Watch the red lane — dodge the lunge!', 999);
  sayLine(game, 'ASH is coming. The grey alpha hunts at dusk. Keep the wall between us.', 999);
  settle(game, 0.25);
  // Clear the "BUILT!" floaters so they never pile onto the boss bar.
  game.particles.floaters.length = 0;
  showBanner(game, 'ASH, THE GREY ALPHA IS HERE', 'Watch the red lane — dodge the lunge!', 999);
  sayLine(game, 'ASH is coming. The grey alpha hunts at dusk. Keep the wall between us.', 999);
  // Keep the alpha mid-warning after settling.
  alpha.state = 'warn'; alpha.warnT = 0.7;
}

function stageCraft(game) {
  // CRAFTING: the panel open at the campfire, workbench built, a fresh axe
  // crafted and the feat toast still on screen.
  game.world.day = 2; game.world.time = 26; game.world.phase = 'day'; game.world.weather = 'clear';
  give(game, { wood: 16, stone: 10, berry: 7, fiber: 6, meat: 3, herb: 4, flint: 2, honey: 1 });
  // Workbench, wall and torch on the LEFT of the campfire, clear of the panel.
  placeBuilding(game, 'workbench', WORLD.campX - 160, WORLD.campY + 60);
  placeBuilding(game, 'wall', WORLD.campX - 130, WORLD.campY - 80);
  placeBuilding(game, 'torch', WORLD.campX - 200, WORLD.campY - 40);
  // v6: the left-middle grass (screen x 120..380, y 440..560) reads as a
  // void — minimap below, feat pills above, nothing between. Plant a tree
  // and a berry bush there. Both spots are clear of nodes, buildings, the
  // minimap and the dialog box (probe).
  stageNode(game, 'tree', 800, 1500);
  stageNode(game, 'berry', 950, 1540);
  game.player.x = WORLD.campX - 40; game.player.y = WORLD.campY + 70;
  game.player.facing = Math.PI / 4;
  const axe = { id: 'axe', name: 'STONE AXE', cost: { wood: 3, stone: 2 }, needs: null, gives: { axe: 1 } };
  const res = craftRecipe(axe, game.player.inv, game.stash, game.world.buildings);
  if (res.ok) {
    game.flags.axeCrafted = true;
    game.world.stats.recipesCrafted += 1;
  }
  game.craftOpen = true;
  game.selectedRecipe = 0;
  game.player.hp = 5; game.player.hunger = 88;
  sayLine(game, 'Day 2 — A real axe. The trees will fall twice as fast now.', 999);
  settle(game, 0.3);
  game.craftOpen = true;
  // v8: re-assert the facing after settling — settle re-aims Mara at the
  // default mouse position (up-right), which put her idle axe head over the
  // "C" of the CAMPFIRE label. Down-right keeps the axe clear of the label.
  game.player.facing = Math.PI / 4;
  game.particles.floaters.length = 0;
  // Drop the generic start banner: the craft panel + toasts carry this frame,
  // and the banner's right edge used to hide under the panel.
  game.banner = null;
  // The real FEAT UNLOCKED toast fires from unlockFeats during settle; only
  // the crafted line is staged by hand, once.
  if (res.ok) showToast(game, 'CRAFTED: STONE AXE', '#ffd166');
  sayLine(game, 'Day 2 — A real axe. The trees will fall twice as fast now.', 999);
}

function stageDawn(game) {
  // DAWN OF DAY 5: pink-gold sky, morning fog, the signal fire smoking on the
  // beach, and the rescue ship on the horizon. One more night to go.
  game.world.day = 5; game.world.time = 96; game.world.phase = 'dawn'; game.world.weather = 'fog';
  give(game, { wood: 34, stone: 14, berry: 5, fiber: 4, meat: 2, herb: 3, flint: 2, honey: 1 });
  placeBuilding(game, 'signal', 1560, 2140);
  placeBuilding(game, 'wall', 1380, 2120);
  placeBuilding(game, 'torch', 1420, 2200);
  // v4: one spike and one more torch guard the signal fire, so the "built"
  // side of the dawn frame reads as a defended camp, not one lonely fire.
  // Both spots were checked clear of nodes at seed 7.
  // v6: the spike moves (1600,2200) -> (1700,2200) — at the old spot its
  // first triangle hid the final "E" of the SIGNAL FIRE label (crop 3x);
  // here it sits ~77 px clear of the label's right end (probe). NOTE: the
  // first v6 try (1680,2240) silently failed to place — canPlaceAt rejects
  // y > beachY-40 = 2210 after the 46 px grid snap (2240 snaps to 2254).
  // (1700,2200) snaps to (1702,2208), inside the limit, and is clear of
  // nodes, the signal fire and the torch (probe).
  placeBuilding(game, 'spike', 1700, 2200);
  placeBuilding(game, 'torch', 1660, 2140);
  // v6: the hash-driven beach props leave a real hole in the mid-right sand
  // (world x 1610..1910, y 2280..2350 — columns 1610/1680/1890 draw no
  // row-1 prop and almost no row-2 prop, probe). Plant three staged props
  // in the hole: shell, starfish, driftwood. Each spot is clear of the
  // nearest hash prop (>=26 px), of the RESCUE SHIP label above y 480, and
  // of the dialog box and the ship (probe). Drawn by render.js from
  // world.stagedBeach; empty in normal play, so gameplay is untouched.
  game.world.stagedBeach = [
    { kind: 'shell', x: 1610, y: 2300 },
    { kind: 'starfish', x: 1810, y: 2300 },
    { kind: 'driftwood', x: 1860, y: 2290 },
  ];
  // v5: the upper grass half still reads empty — its few nodes are small
  // (fiber tufts) or hide behind the banner. Plant five real nodes in the
  // free grass: three above the banner, two in the lower-left grass. Each
  // spot was checked clear of existing nodes, panels and the banner (probe).
  stageNode(game, 'tree', 1210, 1960);
  stageNode(game, 'berry', 1460, 1950);
  stageNode(game, 'tree', 1710, 1960);
  stageNode(game, 'tree', 960, 2190);
  stageNode(game, 'berry', 1150, 2150);
  game.player.x = 1450; game.player.y = 2210;
  // v8: Mara faces the signal fire (and the ship beyond it) instead of
  // straight down — her scarf tail now streams behind her toward the
  // camera, and she reads as watching the rescue, not the sand.
  game.player.facing = Math.atan2(2140 - 2210, 1560 - 1450);
  game.player.hp = 5; game.player.hunger = 74;
  game.world.stats.nightsSurvived = 4; game.world.stats.wolvesSlain = 14; game.world.stats.alphasSlain = 1;
  game.flags.ashSlain = true;
  game.feats.unlocked = ['first-axe', 'first-wall', 'first-torch', 'first-meal', 'first-night', 'woodcutter', 'stonebreaker', 'berry-rush', 'honey-hunter', 'herbalist', 'builder', 'alpha-slayer', 'night3', 'signal-keeper'];
  showBanner(game, 'DAY 5 — THE SHIP IS COMING', 'One more night. Hold the fire until dawn.', 999);
  sayLine(game, 'Day 5 — One more night. The ship is coming.', 999);
  settle(game, 0.4);
  game.particles.floaters.length = 0;
  showBanner(game, 'DAY 5 — THE SHIP IS COMING', 'One more night. Hold the fire until dawn.', 999);
  sayLine(game, 'Day 5 — One more night. The ship is coming.', 999);
  // v8: re-assert the facing AFTER settling — settle re-aims Mara at the
  // default mouse position (up-left, -1.73 rad), which undid the
  // toward-the-fire facing set before it. Same pattern as stageDay v5.
  game.player.facing = Math.atan2(2140 - 2210, 1560 - 1450);
}

export function stageShot(name, game) {
  game.screen = 'play';
  startPlay(game);
  if (name === 'night') stageNight(game);
  else if (name === 'craft') stageCraft(game);
  else if (name === 'dawn') stageDawn(game);
  else stageDay(game);
  return game;
}
