// Crafting and the inventory for EMBERFALL. Twelve real recipes — the exact
// twelve the title promises — plus eating. A recipe is data; the game only
// asks canCraft / craftRecipe, so the harness can test every one headlessly.
import { FOOD } from './config.js';

export const RECIPES = [
  { id: 'axe', name: 'STONE AXE', desc: 'Chop 2x faster', cost: { wood: 3, stone: 2 }, needs: null, gives: { axe: 1 } },
  { id: 'torch', name: 'TORCH', desc: 'Carry light with you', cost: { wood: 2, fiber: 1 }, needs: null, gives: { torchItem: 1 } },
  { id: 'flinttorch', name: 'FLINT TORCH', desc: 'Brighter, wider light', cost: { wood: 2, flint: 1 }, needs: null, gives: { flintTorchItem: 1 } },
  { id: 'meal', name: 'COOKED MEAL', desc: '+42 hunger, +1 HP', cost: { berry: 1, meat: 1 }, needs: 'campfire', gives: { meal: 1 } },
  { id: 'honeymeal', name: 'HONEY MEAL', desc: '+55 hunger, +1 HP', cost: { honey: 1, berry: 1 }, needs: 'campfire', gives: { honeymeal: 1 } },
  { id: 'remedy', name: 'HERBAL REMEDY', desc: '+2 HP, +8 hunger', cost: { herb: 1, berry: 1 }, needs: null, gives: { remedy: 1 } },
  { id: 'bandage', name: 'BANDAGE', desc: '+2 HP instantly', cost: { fiber: 2 }, needs: 'workbench', gives: { bandage: 1 } },
  { id: 'spear', name: 'SPEAR', desc: 'Longer reach, +1 damage', cost: { wood: 3, stone: 2 }, needs: 'workbench', gives: { spear: 1 } },
  { id: 'wall', name: 'WOODEN WALL', desc: 'Blocks the wolves', cost: { wood: 4 }, needs: null, gives: { wall: 1 }, build: 'wall' },
  { id: 'spike', name: 'SPIKE TRAP', desc: 'Hurts wolves that step in', cost: { wood: 2, stone: 1 }, needs: null, gives: { spike: 1 }, build: 'spike' },
  { id: 'workbench', name: 'WORKBENCH', desc: 'Unlocks spear + bandage', cost: { wood: 5, stone: 3 }, needs: null, gives: { workbench: 1 }, build: 'workbench' },
  { id: 'signal', name: 'SIGNAL FIRE', desc: 'Call the rescue ship', cost: { wood: 20, stone: 10 }, needs: null, gives: { signal: 1 }, build: 'signal' },
];

export const RECIPE_COUNT = RECIPES.length;

export function emptyInventory() {
  return { wood: 0, stone: 0, berry: 0, fiber: 0, meat: 0, herb: 0, flint: 0, honey: 0 };
}

export function emptyStash() {
  return { axe: 0, torchItem: 0, flintTorchItem: 0, meal: 0, honeymeal: 0, remedy: 0, bandage: 0, spear: 0, wall: 0, spike: 0, workbench: 0, signal: 0 };
}

export function hasCost(inv, cost) {
  for (const key of Object.keys(cost)) if ((inv[key] || 0) < cost[key]) return false;
  return true;
}

export function payCost(inv, cost) {
  for (const key of Object.keys(cost)) inv[key] -= cost[key];
}

export function needsMet(recipe, buildings) {
  if (!recipe.needs) return true;
  return buildings.some((b) => b.kind === recipe.needs);
}

export function canCraft(recipe, inv, buildings) {
  return hasCost(inv, recipe.cost) && needsMet(recipe, buildings);
}

// Craft one recipe. Returns { ok, reason } — never throws on a bad craft.
export function craftRecipe(recipe, inv, stash, buildings) {
  if (!hasCost(inv, recipe.cost)) return { ok: false, reason: 'NOT ENOUGH RESOURCES' };
  if (!needsMet(recipe, buildings)) {
    return { ok: false, reason: recipe.needs === 'campfire' ? 'NEEDS A CAMPFIRE NEARBY' : 'NEEDS A WORKBENCH NEARBY' };
  }
  payCost(inv, recipe.cost);
  for (const key of Object.keys(recipe.gives)) stash[key] = (stash[key] || 0) + recipe.gives[key];
  return { ok: true, reason: '' };
}

export function eatFood(player, stash, kind) {
  const food = FOOD[kind];
  if (!food) return { ok: false, reason: 'NOT FOOD' };
  if (kind === 'berry') {
    if (player.inv.berry <= 0) return { ok: false, reason: 'NO BERRIES' };
    player.inv.berry -= 1;
  } else {
    if ((stash[kind] || 0) <= 0) return { ok: false, reason: 'NONE LEFT' };
    stash[kind] -= 1;
  }
  player.hunger = Math.min(100, player.hunger + food.hunger);
  player.hp = Math.min(player.maxHp, player.hp + food.hp);
  return { ok: true, reason: food.label };
}

export function inventoryTotal(inv) {
  return Object.values(inv).reduce((a, b) => a + b, 0);
}
