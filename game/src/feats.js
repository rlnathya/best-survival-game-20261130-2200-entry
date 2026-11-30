// Twenty feats for EMBERFALL — the exact twenty the title promises. Each
// feat is a small predicate over the game state; unlockFeat scans them all
// after every meaningful event and returns the newly unlocked ones (for
// toasts and the feat fanfare).
export const FEATS = [
  { id: 'first-axe', name: 'FIRST AXE', desc: 'Craft a stone axe', test: (g) => g.stash.axe > 0 || g.flags.axeCrafted },
  { id: 'first-wall', name: 'FIRST WALL', desc: 'Build a wooden wall', test: (g) => g.flags.wallBuilt },
  { id: 'first-torch', name: 'FIRST TORCH', desc: 'Build a torch', test: (g) => g.flags.torchBuilt },
  { id: 'first-meal', name: 'FIRST MEAL', desc: 'Cook a meal at the campfire', test: (g) => g.world.stats.mealsCooked > 0 },
  { id: 'first-night', name: 'FIRST NIGHT', desc: 'Survive night 1', test: (g) => g.world.stats.nightsSurvived >= 1 },
  { id: 'woodcutter', name: 'WOODCUTTER', desc: 'Chop 20 wood in total', test: (g) => g.world.stats.woodChopped >= 20 },
  { id: 'stonebreaker', name: 'STONEBREAKER', desc: 'Mine 15 stone in total', test: (g) => g.world.stats.stoneMined >= 15 },
  { id: 'berry-rush', name: 'BERRY RUSH', desc: 'Eat 5 berries', test: (g) => g.world.stats.berriesEaten >= 5 },
  { id: 'honey-hunter', name: 'HONEY HUNTER', desc: 'Gather honey from a hive', test: (g) => g.world.stats.honeyGathered >= 1 },
  { id: 'herbalist', name: 'HERBALIST', desc: 'Craft a herbal remedy', test: (g) => g.flags.remedyCrafted },
  { id: 'healer', name: 'HEALER', desc: 'Use a bandage or remedy', test: (g) => g.flags.healed },
  { id: 'spearman', name: 'SPEARMAN', desc: 'Craft a spear', test: (g) => g.stash.spear > 0 || g.flags.spearCrafted },
  { id: 'builder', name: 'BUILDER', desc: 'Place 3 buildings', test: (g) => g.world.stats.buildingsPlaced >= 3 },
  { id: 'master-builder', name: 'MASTER BUILDER', desc: 'Have all 6 building kinds', test: (g) => new Set(g.world.buildings.map((b) => b.kind)).size >= 6 },
  { id: 'alpha-slayer', name: 'ALPHA SLAYER', desc: 'Defeat ASH, the grey alpha', test: (g) => g.flags.ashSlain },
  { id: 'pack-slayer', name: 'PACK LEADER SLAYER', desc: 'Defeat the Pack Leader', test: (g) => g.flags.packLeaderSlain },
  { id: 'night3', name: 'NIGHT 3 SURVIVOR', desc: 'Survive the night of ASH', test: (g) => g.world.stats.nightsSurvived >= 3 },
  { id: 'night5', name: 'NIGHT 5 SURVIVOR', desc: 'Survive the final night', test: (g) => g.world.stats.nightsSurvived >= 5 },
  { id: 'signal-keeper', name: 'SIGNAL KEEPER', desc: 'Light the signal fire', test: (g) => g.world.signalLit },
  { id: 'rescued', name: 'RESCUED', desc: 'Sail home at dawn of day 6', test: (g) => g.screen === 'rescued' },
];

export const FEAT_COUNT = FEATS.length;

export function createFeatState() { return { unlocked: [], flags: {} }; }

export function unlockFeats(game) {
  const fresh = [];
  for (const feat of FEATS) {
    if (game.feats.unlocked.includes(feat.id)) continue;
    let ok = false;
    try { ok = feat.test(game); } catch (err) { ok = false; }
    if (ok) { game.feats.unlocked.push(feat.id); fresh.push(feat); }
  }
  return fresh;
}

export function featById(id) { return FEATS.find((f) => f.id === id); }
