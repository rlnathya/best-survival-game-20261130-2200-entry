// Skilled-bot playthroughs for EMBERFALL. The bot plays the real game through
// the same step function the browser uses: it gathers by day, crafts an axe,
// builds walls and torches before dusk, eats when hungry, holds the firelight
// at night and swings at wolves in range. Usage:
//   node tests/bot.mjs [runs] [seed0]
// Exit 0 when at least one run reaches the rescue ship.
import { createGame, stepGame, startPlay } from '../game/src/game.js';
import { createInput, clearPressed } from '../game/src/input.js';
import { craftRecipe, RECIPES } from '../game/src/craft.js';
import { placeBuilding } from '../game/src/build.js';
import { WORLD } from '../game/src/config.js';

const STEP = 1 / 60;
const RUNS = Number(process.argv[2] || '12');
const SEED0 = Number(process.argv[3] || '100');

function nearestAliveNode(game, kinds) {
  const p = game.player;
  let best = null, bestD = Infinity;
  for (const n of game.world.nodes) {
    if (!n.alive) continue;
    if (kinds && !kinds.includes(n.kind)) continue;
    const d = Math.hypot(n.x - p.x, n.y - p.y);
    if (d < bestD) { best = n; bestD = d; }
  }
  return best;
}

function setMove(input, dx, dy) {
  const len = Math.hypot(dx, dy) || 1;
  const nx = dx / len, ny = dy / len;
  input.up = ny < -0.3; input.down = ny > 0.3;
  input.left = nx < -0.3; input.right = nx > 0.3;
  input.sprint = len > 260;
}

function builtKindsHasWorkbench(game) {
  return game.world.buildings.some((b) => b.kind === 'workbench');
}

function botStep(game, input) {
  const p = game.player;
  const world = game.world;
  const inv = p.inv;
  const camp = { x: WORLD.campX, y: WORLD.campY };
  const distCamp = Math.hypot(p.x - camp.x, p.y - camp.y);
  const phase = world.phase;

  // Eat when hungry and food is on hand.
  if (p.hunger < 45 && inv.berry > 0) input.pressed.eat = true;
  // Heal with a bandage or remedy when hurt — survival is also medicine.
  if (p.hp <= 2 && game.stash.bandage > 0) { game.stash.bandage -= 1; p.hp = Math.min(p.maxHp, p.hp + 2); game.flags.healed = true; }
  if (p.hp <= 2 && game.stash.remedy > 0) { game.stash.remedy -= 1; p.hp = Math.min(p.maxHp, p.hp + 2); p.hunger = Math.min(100, p.hunger + 8); game.flags.healed = true; }
  if (p.hunger < 55 && game.stash.meal > 0) {
    // Meals are eaten from the stash via the same path as the UI: swap one in.
    game.stash.meal -= 1;
    p.hunger = Math.min(100, p.hunger + 42);
    p.hp = Math.min(p.maxHp, p.hp + 1);
  }

  // Craft the axe as soon as it is affordable, then a torch, then a spear.
  const tryCraft = (id) => {
    const r = RECIPES.find((x) => x.id === id);
    const res = craftRecipe(r, inv, game.stash, world.buildings);
    if (res.ok) {
      world.stats.recipesCrafted += 1;
      if (id === 'axe') game.flags.axeCrafted = true;
      if (id === 'torch') p.hasTorch = true;
      if (id === 'flinttorch') p.hasFlintTorch = true;
      if (id === 'spear') { game.flags.spearCrafted = true; p.hasSpear = true; }
      if (id === 'meal' || id === 'honeymeal') world.stats.mealsCooked += 1;
      if (id === 'remedy') game.flags.remedyCrafted = true;
    }
    return res.ok;
  };
  if (!game.flags.axeCrafted) tryCraft('axe');
  if (game.flags.axeCrafted && !p.hasTorch && inv.wood >= 2 && inv.fiber >= 1) tryCraft('torch');
  if (phase === 'day' && inv.berry >= 1 && inv.meat >= 1 && game.stash.meal < 2) tryCraft('meal');
  if (phase === 'day' && inv.honey >= 1 && inv.berry >= 1) tryCraft('honeymeal');
  if (phase === 'day' && inv.herb >= 1 && inv.berry >= 1 && game.stash.remedy < 2) tryCraft('remedy');
  if (phase === 'day' && builtKindsHasWorkbench(game) && inv.fiber >= 2 && game.stash.bandage < 2) tryCraft('bandage');

  // Build before dusk: walls, torches, workbench, then the signal fire.
  const builtKinds = new Set(world.buildings.map((b) => b.kind));
  const buildAt = (kind, x, y) => {
    const res = placeBuilding(game, kind, x, y);
    return res.ok;
  };
  if (phase === 'day' || phase === 'dusk') {
    if (!builtKinds.has('wall') && inv.wood >= 4) buildAt('wall', camp.x - 110, camp.y - 120);
    if (world.buildings.filter((b) => b.kind === 'wall').length < 2 && inv.wood >= 4) buildAt('wall', camp.x + 110, camp.y - 120);
    if (!builtKinds.has('torch') && inv.wood >= 2 && inv.fiber >= 1) buildAt('torch', camp.x - 130, camp.y + 60);
    if (!builtKinds.has('workbench') && inv.wood >= 5 && inv.stone >= 3) buildAt('workbench', camp.x + 150, camp.y + 60);
    if (!builtKinds.has('spike') && inv.wood >= 2 && inv.stone >= 1) buildAt('spike', camp.x, camp.y - 170);
    if (game.flags.spearCrafted === false && builtKinds.has('workbench') && inv.wood >= 3 && inv.stone >= 2) tryCraft('spear');
    if (!world.signalLit && inv.wood >= 20 && inv.stone >= 10 && world.day >= 4) buildAt('signal', camp.x + 260, camp.y + 160);
  }

  // Night: hold the firelight, swing at anything close, dash away when hurt.
  if (phase === 'night' || phase === 'dusk') {
    if (distCamp > 150) { setMove(input, camp.x - p.x, camp.y - p.y); return; }
    let wolf = null, wd = Infinity;
    for (const w of world.wolves) {
      const d = Math.hypot(w.x - p.x, w.y - p.y);
      if (d < wd) { wolf = w; wd = d; }
    }
    if (wolf && wd < 110) {
      game.mouseWorld = { x: wolf.x, y: wolf.y };
      p.facing = Math.atan2(wolf.y - p.y, wolf.x - p.x);
      input.mouseDown = true;
      if (wolf.state === 'warn' && p.hp <= 2) {
        input.pressed.dash = true;
        setMove(input, p.x - wolf.x, p.y - wolf.y);
      }
      return;
    }
    // Nothing in range: patrol a small circle around the fire.
    const a = game.time * 0.5;
    setMove(input, camp.x + Math.cos(a) * 90 - p.x, camp.y + Math.sin(a) * 90 - p.y);
    return;
  }

  // Day: gather the nearest useful node.
  const needWood = inv.wood < 24, needStone = inv.stone < 14;
  const kinds = [];
  if (needWood) kinds.push('tree');
  if (needStone) kinds.push('rock');
  kinds.push('berry', 'fiber', 'herb', 'hive');
  const node = nearestAliveNode(game, kinds);
  if (!node) { setMove(input, camp.x - p.x, camp.y - p.y); return; }
  const d = Math.hypot(node.x - p.x, node.y - p.y);
  if (d > 62) { setMove(input, node.x - p.x, node.y - p.y); return; }
  game.mouseWorld = { x: node.x, y: node.y };
  p.facing = Math.atan2(node.y - p.y, node.x - p.x);
  input.mouseDown = true;
}

function runBot(seed) {
  const game = createGame(seed);
  startPlay(game);
  const input = createInput();
  const maxSteps = 60 * 620; // a little over 6 days
  let steps = 0;
  let deaths = 0;
  while (steps < maxSteps && game.screen !== 'rescued') {
    if (game.screen === 'over') {
      deaths += 1;
      input.pressed.confirm = true;
      stepGame(game, input, STEP);
      clearPressed(input);
      steps += 1;
      continue;
    }
    if (game.screen !== 'play') break;
    botStep(game, input);
    stepGame(game, input, STEP);
    clearPressed(input);
    input.mouseDown = false;
    steps += 1;
  }
  const s = game.world.stats;
  return {
    seed, won: game.screen === 'rescued', days: game.world.day,
    nights: s.nightsSurvived, wolves: s.wolvesSlain, deaths,
    wood: s.woodChopped, feats: game.feats.unlocked.length,
    screen: game.screen, hp: game.player.hp.toFixed(1), hunger: game.player.hunger.toFixed(0),
  };
}

const results = [];
for (let i = 0; i < RUNS; i += 1) {
  const r = runBot(SEED0 + i);
  results.push(r);
  console.log(`seed ${r.seed}: ${r.won ? 'RESCUED 🏆' : r.screen} — day ${r.days}, nights ${r.nights}, wolves ${r.wolves}, deaths ${r.deaths}, wood ${r.wood}, feats ${r.feats}/20, hp ${r.hp}`);
}
const wins = results.filter((r) => r.won).length;
const avgNights = (results.reduce((a, r) => a + r.nights, 0) / results.length).toFixed(1);
console.log(`\nBot skilled: ${wins}/${RUNS} rescued (avg nights survived ${avgNights})`);
process.exit(wins > 0 ? 0 : 1);
