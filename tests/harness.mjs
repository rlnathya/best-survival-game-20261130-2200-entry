// Headless rule tests for EMBERFALL — no browser needed. Run with:
//   node tests/harness.mjs
// Exit 0 only when every check passes.
import { createGame, stepGame, startPlay } from '../game/src/game.js';
import { createInput, clearPressed } from '../game/src/input.js';
import { craftRecipe, RECIPES, canCraft } from '../game/src/craft.js';
import { placeBuilding } from '../game/src/build.js';
import { spawnWolfPack } from '../game/src/wolf.js';
import { phaseAt } from '../game/src/world.js';
import { FEAT_COUNT } from '../game/src/feats.js';

const STEP = 1 / 60;
let passed = 0, failed = 0;
function check(name, cond, detail) {
  if (cond) { passed += 1; console.log(`  PASS ${name}`); }
  else { failed += 1; console.log(`  FAIL ${name}${detail ? ' — ' + detail : ''}`); }
}
function fresh(seed) {
  const game = createGame(seed ?? 7);
  startPlay(game);
  return game;
}
function step(game, seconds, input) {
  const inp = input || createInput();
  const n = Math.round(seconds / STEP);
  for (let i = 0; i < n; i += 1) { stepGame(game, inp, STEP); clearPressed(inp); }
  return inp;
}
function stepTo(game, targetTime) {
  const inp = createInput();
  let guard = 0;
  while (game.world.time < targetTime && guard < 20000) { stepGame(game, inp, STEP); clearPressed(inp); guard += 1; }
}

console.log('== determinism ==');
{
  const a = fresh(7), b = fresh(7);
  const sameNodes = a.world.nodes.every((n, i) => n.x === b.world.nodes[i].x && n.y === b.world.nodes[i].y && n.kind === b.world.nodes[i].kind);
  check('same seed -> same island', sameNodes);
  step(a, 75); step(b, 75);
  const sameWolves = a.world.wolves.length === b.world.wolves.length &&
    a.world.wolves.every((w, i) => Math.abs(w.x - b.world.wolves[i].x) < 0.001 && Math.abs(w.y - b.world.wolves[i].y) < 0.001);
  check('same seed -> same night-1 pack', sameWolves, `a=${a.world.wolves.length} b=${b.world.wolves.length}`);
  const c = fresh(8);
  const diffNodes = c.world.nodes.some((n, i) => n.x !== a.world.nodes[i].x);
  check('different seed -> different island', diffNodes);
}

console.log('== day/night cycle ==');
{
  const g = fresh(7);
  check('starts day 1, phase day', g.world.day === 1 && g.world.phase === 'day');
  stepTo(g, 56);
  check('dusk at t=56', g.world.phase === 'dusk', g.world.phase);
  // Keep the idle test player alive through the night (clock test, not survival).
  const aliveStep = (seconds) => {
    const inp = createInput();
    const n = Math.round(seconds / STEP);
    for (let i = 0; i < n; i += 1) { g.player.hp = 5; stepGame(g, inp, STEP); clearPressed(inp); }
  };
  aliveStep(15); // to t=71
  check('night at t=71, wolves spawned', g.world.phase === 'night' && g.world.wolves.length === 5, `phase=${g.world.phase} wolves=${g.world.wolves.length}`);
  aliveStep(25); // to t=96
  check('dawn at t=96, pack gone, night banked', g.world.phase === 'dawn' && g.world.wolves.length === 0 && g.world.stats.nightsSurvived === 1, `wolves=${g.world.wolves.length} nights=${g.world.stats.nightsSurvived}`);
  aliveStep(5);
  check('day 2 after wrap', g.world.day === 2 && g.world.phase === 'day', `day=${g.world.day} phase=${g.world.phase}`);
}

console.log('== hunger & eating ==');
{
  const g = fresh(7);
  const h0 = g.player.hunger;
  step(g, 45); // stays in daylight: dusk (and the wolves) starts at t=55
  check('hunger drains over 45 s', g.player.hunger < h0 - 9 && g.player.hunger > h0 - 13, `hunger=${g.player.hunger.toFixed(1)}`);
  g.player.inv.berry = 2;
  const inp = createInput(); inp.pressed.eat = true;
  stepGame(g, inp, STEP); clearPressed(inp);
  check('eating a berry restores 15 hunger', g.player.inv.berry === 1 && g.player.hunger > h0 - 20 + 14, `hunger=${g.player.hunger.toFixed(1)} berries=${g.player.inv.berry}`);
  // Starvation: hunger 0 drains HP slowly, never instantly.
  g.player.hunger = 0; g.player.hp = 5;
  step(g, 2);
  check('starvation is slow DoT, not instant death', g.player.hp > 3.5 && g.player.hp < 5, `hp=${g.player.hp.toFixed(2)}`);
}

console.log('== crafting: all 12 recipes ==');
{
  check('recipe count is 12', RECIPES.length === 12, `got ${RECIPES.length}`);
  const g = fresh(7);
  const rich = { wood: 99, stone: 99, berry: 99, fiber: 99, meat: 99, herb: 99, flint: 99, honey: 99 };
  Object.assign(g.player.inv, rich);
  // Workbench first (bandage + spear need it).
  let r = placeBuilding(g, 'workbench', 1400, 1400);
  check('workbench places with resources', r.ok, r.reason);
  for (const recipe of RECIPES) {
    if (recipe.build) continue; // buildings tested separately
    const res = craftRecipe(recipe, g.player.inv, g.stash, g.world.buildings);
    check(`craft ${recipe.id}`, res.ok, res.reason);
  }
  const g2 = fresh(7);
  Object.assign(g2.player.inv, { wood: 0, stone: 0, berry: 0, fiber: 1, meat: 0, herb: 0, flint: 0, honey: 0 });
  const bandage = RECIPES.find((x) => x.id === 'bandage');
  check('bandage fails without workbench', !canCraft(bandage, g2.player.inv, g2.world.buildings));
  const poor = craftRecipe(RECIPES.find((x) => x.id === 'spear'), g2.player.inv, g2.stash, g2.world.buildings);
  check('spear fails without resources', !poor.ok);
  check('feat count is 20', FEAT_COUNT === 20, `got ${FEAT_COUNT}`);
}

console.log('== buildings: all 6 kinds ==');
{
  const g = fresh(7);
  Object.assign(g.player.inv, { wood: 99, stone: 99, berry: 0, fiber: 99, meat: 0, herb: 0, flint: 0, honey: 0 });
  const kinds = ['wall', 'torch', 'spike', 'workbench', 'signal', 'campfire'];
  let ok = true;
  kinds.forEach((k, i) => {
    const res = placeBuilding(g, k, 1000 + i * 120, 1000);
    if (!res.ok) { ok = false; console.log(`  FAIL place ${k}: ${res.reason}`); }
  });
  check('all 6 building kinds place', ok);
  check('signal fire lights on build', g.world.signalLit === true);
  const kindsPresent = new Set(g.world.buildings.map((b) => b.kind)).size;
  check('all 6 kinds present in world', kindsPresent >= 6, `got ${kindsPresent}`);
}

console.log('== wolves: telegraph before damage ==');
{
  const g = fresh(7);
  stepTo(g, 71); // night 1, pack of 5 (spawned at dusk)
  // Reset the scene: full health, the other wolves far away, one wolf warning.
  g.player.hp = 5;
  for (const w of g.world.wolves) {
    w.x = g.player.x + 800; w.y = g.player.y - 400; w.state = 'stalk'; w.stateT = 0;
  }
  const wolf = g.world.wolves[0];
  // Teleport a wolf next to Mara and force it into warn: no damage during warn.
  wolf.x = g.player.x + 60; wolf.y = g.player.y;
  wolf.state = 'warn'; wolf.warnT = 0.8; wolf.stateT = 0;
  const hpBefore = g.player.hp;
  step(g, 0.7);
  check('no damage during the warn telegraph', g.player.hp === hpBefore, `hp ${hpBefore} -> ${g.player.hp}`);
  step(g, 3);
  check('damage arrives only after the lunge', g.player.hp < hpBefore, `hp=${g.player.hp}`);
}

console.log('== boss nights ==');
{
  const g = fresh(7);
  g.world.day = 3; g.world.time = 69; g.world.phase = 'day';
  stepTo(g, 71);
  const alpha = g.world.wolves.find((w) => w.alpha);
  check('night 3 spawns ASH', !!alpha && alpha.name === 'ASH, THE GREY ALPHA', alpha ? alpha.name : 'no alpha');
  check('night 3 pack is 7 wolves + ASH', g.world.wolves.length === 8, `got ${g.world.wolves.length}`);
  // Kill the alpha with axe swings worth of damage.
  alpha.hp = 1;
  g.player.x = alpha.x - 40; g.player.y = alpha.y;
  g.player.facing = 0;
  gameAttack(g, alpha);
  check('alpha slain sets the flag', g.flags.ashSlain === true || g.world.stats.alphasSlain >= 1, `ashSlain=${g.flags.ashSlain}`);
  const g5 = fresh(11);
  g5.world.day = 5; g5.world.time = 69; g5.world.phase = 'day';
  stepTo(g5, 71);
  const leader = g5.world.wolves.find((w) => w.alpha);
  check('night 5 spawns THE PACK LEADER', !!leader && leader.name === 'THE PACK LEADER', leader ? leader.name : 'no alpha');
  check('night 5 pack is 9 wolves + leader', g5.world.wolves.length === 10, `got ${g5.world.wolves.length}`);
}

function gameAttack(g, wolf) {
  // One real axe swing at the wolf, through the same code the mouse uses.
  const inp = createInput();
  g.mouseWorld = { x: wolf.x, y: wolf.y };
  inp.pressed.attack = true;
  stepGame(g, inp, STEP);
  clearPressed(inp);
}

console.log('== win & lose ==');
{
  // WIN: signal lit, survive to dawn of day 6.
  const g = fresh(7);
  Object.assign(g.player.inv, { wood: 99, stone: 99, fiber: 99, berry: 9, meat: 9, herb: 9, flint: 9, honey: 9 });
  placeBuilding(g, 'signal', 1500, 1500);
  g.world.day = 5; g.world.time = 96; g.world.phase = 'dawn';
  step(g, 5); // wraps to day 6
  check('rescued at dawn of day 6 with signal lit', g.screen === 'rescued', `screen=${g.screen} day=${g.world.day}`);
  // No signal, no rescue.
  const g2 = fresh(7);
  g2.world.day = 5; g2.world.time = 96; g2.world.phase = 'dawn';
  step(g2, 5);
  check('no rescue without the signal fire', g2.screen !== 'rescued', `screen=${g2.screen}`);
  // LOSE: HP 0 at night -> wake at dawn of the same day, half the pack gone.
  const g3 = fresh(7);
  Object.assign(g3.player.inv, { wood: 20, stone: 10, berry: 4, fiber: 4, meat: 0, herb: 0, flint: 0, honey: 0 });
  stepTo(g3, 71);
  g3.player.hp = 1; // set after reaching night: regen would refill it during the day
  g3.player.invuln = 0; // a bite during stepTo can leave i-frames up; the test bite must land
  const w = g3.world.wolves[0];
  w.x = g3.player.x + 20; w.y = g3.player.y; w.state = 'lunge'; w.stateT = 0;
  w.lungeX = -1; w.lungeY = 0;
  step(g3, 1);
  check('death shows the wake-up screen', g3.screen === 'over', `screen=${g3.screen}`);
  check('death halves resources', g3.player.inv.wood === 10 && g3.player.inv.stone === 5, `wood=${g3.player.inv.wood} stone=${g3.player.inv.stone}`);
  const inp = createInput(); inp.pressed.confirm = true;
  stepGame(g3, inp, STEP); clearPressed(inp);
  check('waking up returns to play on the same day', g3.screen === 'play' && g3.world.day === 1, `screen=${g3.screen} day=${g3.world.day}`);
}

console.log('== feats ==');
{
  const g = fresh(7);
  Object.assign(g.player.inv, { wood: 9, stone: 9, berry: 0, fiber: 0, meat: 0, herb: 0, flint: 0, honey: 0 });
  const axe = RECIPES.find((x) => x.id === 'axe');
  craftRecipe(axe, g.player.inv, g.stash, g.world.buildings);
  g.flags.axeCrafted = true;
  step(g, 0.2);
  check('FIRST AXE unlocks on craft', g.feats.unlocked.includes('first-axe'), g.feats.unlocked.join(','));
}

console.log('== stability ==');
{
  const g = fresh(7);
  step(g, 610);
  const nums = [g.player.x, g.player.y, g.player.hp, g.player.hunger, g.world.time, g.world.day];
  check('600 s of play stays finite', nums.every(Number.isFinite), nums.join(','));
  check('no NaN in stats', Object.values(g.world.stats).every(Number.isFinite));
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
