// EMBERFALL — Five Nights to Rescue. Shared tuning constants.
// One job per file: this file only holds numbers and names, no logic.
export const WORLD = { width: 2600, height: 2600, beachY: 2250, waterY: 2440, campX: 1300, campY: 1300 };
export const VIEW = { width: 1280, height: 720 };
export const DAY_LENGTH = 100; // seconds per full day
export const PHASES = { dayEnd: 55, duskEnd: 70, nightEnd: 95 }; // night 70..95, dawn 95..100
export const TOTAL_NIGHTS = 5;
export const PLAYER = {
  speed: 185, sprintSpeed: 245, radius: 16,
  maxHp: 5, maxHunger: 100,
  hungerDrain: 0.24, hungerDrainSprint: 0.5, hungerDrainFight: 0.05,
  regenHpPerSec: 0.18, starveHpPerSec: 0.5,
  swingCooldown: 0.55, swingRange: 62, swingArc: 1.9,
  axeDamage: 2, spearDamage: 3, spearRange: 86,
  dashCooldown: 5, dashTime: 0.22, dashSpeed: 560, dashInvuln: 0.6,
};
export const NODE_HP = { tree: 3, rock: 3, berry: 2, fiber: 1, herb: 1, hive: 2 };
export const NODE_YIELD = { tree: 'wood', rock: 'stone', berry: 'berry', fiber: 'fiber', herb: 'herb', hive: 'honey' };
export const RESOURCE_NAMES = { wood: 'WOOD', stone: 'STONE', berry: 'BERRY', fiber: 'FIBER', meat: 'MEAT', herb: 'HERB', flint: 'FLINT', honey: 'HONEY' };
export const RESOURCE_COLORS = { wood: '#b5772f', stone: '#9aa3ad', berry: '#e5486f', fiber: '#8fd14f', meat: '#e07a4f', herb: '#4fc98a', flint: '#d8dee6', honey: '#f7b500' };
export const FOOD = {
  berry: { hunger: 15, hp: 0, label: 'BERRY' },
  meal: { hunger: 42, hp: 1, label: 'COOKED MEAL' },
  honeymeal: { hunger: 55, hp: 1, label: 'HONEY MEAL' },
  remedy: { hunger: 8, hp: 2, label: 'HERBAL REMEDY' },
  bandage: { hunger: 0, hp: 2, label: 'BANDAGE' },
};
export const WOLF = {
  hp: 6, alphaHp: 40, packLeaderHp: 54,
  speed: 120, alphaSpeed: 140,
  biteDamage: 1, alphaBiteDamage: 2,
  warnTime: 0.65, lungeTime: 0.45, restTime: 1.1, attackRange: 34, sightRange: 560,
};
export const WEATHERS = ['clear', 'rain', 'fog'];
export const BUILD_COSTS = {
  campfire: { wood: 5, stone: 2 },
  wall: { wood: 4 },
  torch: { wood: 2, fiber: 1 },
  spike: { wood: 2, stone: 1 },
  workbench: { wood: 5, stone: 3 },
  signal: { wood: 20, stone: 10 },
};
export const BUILD_NAMES = { campfire: 'CAMPFIRE', wall: 'WOODEN WALL', torch: 'TORCH', spike: 'SPIKE TRAP', workbench: 'WORKBENCH', signal: 'SIGNAL FIRE' };
export const BUILD_HP = { campfire: 40, wall: 18, torch: 8, spike: 10, workbench: 30, signal: 60 };
export const LIGHT_RADIUS = { campfire: 260, torch: 170, flintTorch: 230, player: 90 };
export const HOTBAR = ['wood', 'stone', 'berry', 'fiber', 'meat', 'honey'];
