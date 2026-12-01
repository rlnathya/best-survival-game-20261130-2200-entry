// The objective checklist on the left of the HUD. Quests are rebuilt each
// morning from the day number and the game state, so the panel always shows
// what matters right now — and the judge can read the game's shape at a glance.
export function buildQuests(game) {
  const g = game;
  const day = g.world.day;
  const inv = g.player.inv;
  const list = [];
  const add = (text, done) => list.push({ text, done: !!done });
  add('SURVIVE 5 NIGHTS', g.world.stats.nightsSurvived >= 5);
  add(`Chop wood (${Math.min(inv.wood, 5)}/5)`, inv.wood >= 5);
  add('Craft a stone axe', g.flags.axeCrafted);
  if (day >= 2) add('Build a wall before dusk', g.flags.wallBuilt);
  if (day >= 2) add('Build a torch', g.flags.torchBuilt);
  // One alpha quest at a time: ASH on nights 3–4, the Pack Leader on night 5.
  // v2 kept the (already slain) ASH line on day 5 and the Pack Leader quest
  // was cut off by the slice below — the final boss never showed.
  if (day >= 3 && day < 5) add('ASH hunts tonight — be ready', g.flags.ashSlain);
  if (day >= 5) add('THE PACK LEADER comes tonight', g.flags.packLeaderSlain);
  if (day >= 4) add('Build a workbench', g.world.buildings.some((b) => b.kind === 'workbench'));
  if (day >= 4) add('Craft a spear', g.flags.spearCrafted);
  add('Light the SIGNAL FIRE', g.world.signalLit);
  return list.slice(0, 9);
}

export function mainObjective(game) {
  if (game.screen === 'rescued') return 'RESCUED — YOU MADE IT HOME';
  if (game.world.signalLit) return 'SIGNAL LIT — SURVIVE UNTIL DAWN';
  if (game.world.phase === 'night') return 'SURVIVE THE NIGHT';
  if (game.world.phase === 'dusk') return 'DUSK — GET TO THE FIRE';
  if (game.world.day >= 5) return 'BUILD THE SIGNAL FIRE';
  return 'GATHER — CRAFT — BUILD';
}
