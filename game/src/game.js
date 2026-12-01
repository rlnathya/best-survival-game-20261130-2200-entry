// EMBERFALL — the game itself. This file owns the game object and the one
// step function every mode (browser play, bot, screenshot staging, harness)
// runs: createGame, stepGame. Rendering lives in render.js, rules in the
// other modules; this file only wires them together.
import { DAY_LENGTH, TOTAL_NIGHTS, WORLD, PLAYER } from './config.js';
import { createWorld, advanceClock, applyDawn, nearestNode } from './world.js';
import { createPlayer, updatePlayer, chopNode } from './player.js';
import { updateWolves, spawnWolfPack, clearWolvesAtDawn } from './wolf.js';
import { createParticles, updateParticles, addFloater, spawnEmber } from './particles.js';
import { createAudio, playDawn, playDusk, playFeat, playFire } from './audio.js';
import { createFeatState, unlockFeats } from './feats.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSE = 'pause';
export const SCREEN_OVER = 'over';
export const SCREEN_RESCUED = 'rescued';

const MARA_LINES = {
  intro: 'Day 1 — The ship is gone. The rescue comes at dawn of day 6. Five nights. I can do this.',
  dusk1: 'Dusk already. The wolves will come when the light dies. Stay near the fire.',
  dawn: (day) => `Day ${day} — I survived the night. The fire held. The ship is one dawn closer.`,
  ash: 'ASH is coming. The grey alpha hunts at dusk. Keep the wall between us.',
  packLeader: 'The Pack Leader. The whole forest is howling. One more night — then the ship.',
  signal: 'The signal fire is lit! If I live to dawn, the ship will see the smoke.',
  rescued: 'The ship! The ship is coming! Five nights, and I am going home.',
  death: 'Darkness… no. Not yet. I wake at dawn — half my pack lost, but alive.',
};

export function createGame(seed) {
  const world = createWorld(seed);
  const game = {
    seed,
    world,
    player: createPlayer(),
    particles: createParticles(),
    audio: createAudio(),
    feats: createFeatState(),
    flags: { axeCrafted: false, wallBuilt: false, torchBuilt: false, spearCrafted: false, remedyCrafted: false, healed: false, ashSlain: false, packLeaderSlain: false },
    stash: { axe: 0, torchItem: 0, flintTorchItem: 0, meal: 0, honeymeal: 0, remedy: 0, bandage: 0, spear: 0, wall: 0, spike: 0, workbench: 0, signal: 0 },
    screen: SCREEN_TITLE,
    paused: false,
    events: [],
    banner: null, // { text, sub, t, max }
    toasts: [], // { text, color, t }
    dialog: { text: MARA_LINES.intro, t: 9 },
    logLines: [MARA_LINES.intro],
    animTime: 0,
    craftOpen: false, buildMode: false, buildKind: 'wall',
    selectedRecipe: 0, hotbarSel: 1,
    mouseWorld: { x: WORLD.campX, y: WORLD.campY },
    uiRects: { craft: [], buttons: [] },
    time: 0,
    overReason: '',
    best: 0,
  };
  return game;
}

export function showBanner(game, text, sub, seconds) {
  game.banner = { text, sub: sub || '', t: seconds || 3, max: seconds || 3 };
}

export function showToast(game, text, color) {
  game.toasts.push({ text, color: color || '#ffd166', t: 3.2 });
  if (game.toasts.length > 5) game.toasts.shift();
}

export function sayLine(game, text, seconds) {
  game.dialog = { text, t: seconds || 6 };
  game.logLines.push(text);
  if (game.logLines.length > 12) game.logLines.shift();
}

function applyUnlocks(game) {
  const fresh = unlockFeats(game);
  for (const feat of fresh) {
    showToast(game, `FEAT UNLOCKED: ${feat.name}`, '#8fd14f');
    playFeat(game.audio);
  }
}

function handleDeath(game) {
  const p = game.player;
  const world = game.world;
  world.stats.deaths += 1;
  // Mara wakes at dawn of the same day: half her pack is gone, but she lives.
  for (const key of Object.keys(p.inv)) p.inv[key] = Math.floor(p.inv[key] / 2);
  p.hp = p.maxHp;
  p.hunger = 60;
  p.x = WORLD.campX; p.y = WORLD.campY + 90;
  world.time = 8;
  world.phase = 'day';
  world.wolves.length = 0;
  world.nightSpawned = false;
  game.craftOpen = false; game.buildMode = false;
  game.screen = SCREEN_OVER;
  game.overReason = 'THE WOLVES GOT YOU…';
  sayLine(game, MARA_LINES.death, 7);
}

export function stepGame(game, input, dt) {
  game.time += dt;
  game.animTime += dt;
  if (game.banner && game.banner.t > 0) game.banner.t -= dt;
  if (game.dialog.t > 0) game.dialog.t -= dt;
  for (let i = game.toasts.length - 1; i >= 0; i -= 1) {
    game.toasts[i].t -= dt;
    if (game.toasts[i].t <= 0) game.toasts.splice(i, 1);
  }

  if (game.screen === SCREEN_TITLE) {
    // The title screen idles over a living camp: embers rise, birds cross.
    updateParticles(game.particles, dt);
    if (input.pressed.confirm || input.pressed.attack) startPlay(game);
    return;
  }
  if (game.screen === SCREEN_OVER) {
    updateParticles(game.particles, dt);
    if (input.pressed.confirm || input.pressed.attack) {
      game.screen = SCREEN_PLAY;
      sayLine(game, `Day ${game.world.day} — Back on my feet. The fire is still lit.`, 5);
    }
    return;
  }
  if (game.screen === SCREEN_RESCUED) {
    updateParticles(game.particles, dt);
    if (input.pressed.confirm) game.screen = SCREEN_TITLE;
    return;
  }
  if (game.screen !== SCREEN_PLAY) return;

  if (input.pressed.pause) { game.screen = SCREEN_PAUSE; game.paused = true; return; }
  if (input.mute !== undefined && input.pressed && input.mute) game.audio.muted = !game.audio.muted;

  // Craft panel (Q) and build mode (B) toggle.
  if (input.pressed.craft) { game.craftOpen = !game.craftOpen; game.buildMode = false; }
  if (input.pressed.build) {
    game.buildMode = !game.buildMode; game.craftOpen = false;
    if (game.buildMode) showToast(game, 'BUILD MODE — click to place. 1-6 pick a building.', '#8fd14f');
  }
  if (input.hotbar > 0) {
    if (game.buildMode) {
      const kinds = ['wall', 'torch', 'spike', 'campfire', 'workbench', 'signal'];
      game.buildKind = kinds[input.hotbar - 1] || game.buildKind;
    } else {
      game.hotbarSel = input.hotbar;
    }
  }

  // Interact (E): gather the nearest node within reach.
  if (input.pressed.interact) {
    const node = nearestNode(game.world, game.player.x, game.player.y, 84);
    if (node) chopNode(game, node);
  }

  const events = advanceClock(game.world, dt);
  if (events.dusk) {
    playDusk(game.audio);
    const night = game.world.day;
    if (night === 3) sayLine(game, MARA_LINES.ash, 7);
    else if (night === 5) sayLine(game, MARA_LINES.packLeader, 7);
    else if (night === 1) sayLine(game, MARA_LINES.dusk1, 7);
    showBanner(game, 'THE PACK STIRS AT DUSK', night >= 3 ? 'Wolves are coming — hold the firelight' : 'Get to the campfire before dark', 3.5);
    // The pack leaves the treeline at dusk, so the pressure starts before dark.
    if (!game.world.nightSpawned) {
      game.world.nightSpawned = true;
      game.world.nightCount = game.world.day;
      const pack = spawnWolfPack(game, game.world.day);
      const alpha = pack.find((w) => w.alpha);
      if (alpha) showBanner(game, `${alpha.name} IS HERE`, 'The alpha hunts tonight — watch for the red zone', 4);
    }
  }
  if (events.night && !game.world.nightSpawned) {
    game.world.nightSpawned = true;
    game.world.nightCount = game.world.day;
    const pack = spawnWolfPack(game, game.world.day);
    const alpha = pack.find((w) => w.alpha);
    if (alpha) showBanner(game, `${alpha.name} IS HERE`, 'The alpha hunts tonight — watch for the red zone', 4);
    else showBanner(game, `NIGHT ${game.world.day} — THE WOLVES ARE HERE`, `${pack.length} wolves in the dark`, 3);
  }
  if (events.dawn) {
    const regrown = applyDawn(game.world);
    clearWolvesAtDawn(game);
    playDawn(game.audio);
    showBanner(game, `DAWN OF DAY ${game.world.day}`, `Night ${game.world.stats.nightsSurvived} survived — the island stirs again`, 3.5);
    sayLine(game, MARA_LINES.dawn(game.world.day), 7);
    if (game.world.stats.nightsSurvived >= 1) addFloater(game.particles, game.player.x, game.player.y - 40, 'NIGHT SURVIVED', '#ffd166');
  }
  if (events.newDay) {
    // Dawn of day 6 with the signal lit: the rescue ship comes.
    if (game.world.day >= TOTAL_NIGHTS + 1 && game.world.signalLit) {
      game.screen = SCREEN_RESCUED;
      sayLine(game, MARA_LINES.rescued, 10);
      showBanner(game, 'RESCUED!', 'The ship saw the smoke at dawn', 6);
      game.best = Math.max(game.best, game.feats.unlocked.length);
      applyUnlocks(game);
      return;
    }
    if (game.world.day > TOTAL_NIGHTS + 1) {
      showBanner(game, `DAY ${game.world.day} — STILL HERE`, 'The signal fire is not lit yet!', 3.5);
    }
  }

  updatePlayer(game, input, dt);
  updateWolves(game, dt);
  updateParticles(game.particles, dt);

  // Campfire embers, always rising while the fire burns.
  const fire = game.world.buildings.find((b) => b.kind === 'campfire' && b.lit);
  if (fire && game.animTime % 0.12 < dt) spawnEmber(game.particles, fire.x, fire.y - 8, 1);
  const signal = game.world.buildings.find((b) => b.kind === 'signal' && b.lit);
  if (signal && game.animTime % 0.09 < dt) spawnEmber(game.particles, signal.x, signal.y - 14, 2);
  // v8: the fire crackle (playFire) was imported and never called — the
  // campfire was silent. A soft crackle every ~2.4 s while Mara stands
  // near a lit fire. Audio only; nothing about the game changes.
  const nearFire = (fire && Math.hypot(game.player.x - fire.x, game.player.y - fire.y) < 340) ||
    (signal && Math.hypot(game.player.x - signal.x, game.player.y - signal.y) < 340);
  if (nearFire && game.animTime % 2.4 < dt) playFire(game.audio);

  // Drain the queued events.
  for (const ev of game.events) {
    if (ev.type === 'died') handleDeath(game);
    if (ev.type === 'alpha') sayLine(game, ev.wolf.name.startsWith('ASH') ? MARA_LINES.ash : MARA_LINES.packLeader, 7);
    if (ev.type === 'signal-lit') sayLine(game, MARA_LINES.signal, 7);
  }
  game.events.length = 0;
  applyUnlocks(game);
}

export function startPlay(game) {
  game.screen = SCREEN_PLAY;
  game.paused = false;
  showBanner(game, 'EMBERFALL', 'Gather by day. Survive the wolves by night.', 3.5);
}
