// Browser boot for EMBERFALL: canvas sizing, the fixed-timestep loop, mouse
// clicks (start button, craft rows, build placement), and the ?shot= staging
// hook the screenshots are taken from. The game itself lives in game.js.
import { VIEW, WORLD } from './config.js';
import { createGame, stepGame, startPlay, SCREEN_TITLE, SCREEN_PLAY, SCREEN_PAUSE } from './game.js';
import { createInput, attachInput, clearPressed } from './input.js';
import { drawGame } from './render.js';
import { hashSeed } from './random.js';
import { stageShot } from './shots.js';
import { craftRecipe, RECIPES } from './craft.js';
import { placeBuilding } from './build.js';
import { resumeAudio, playCraft, playBuild } from './audio.js';

const STEP = 1 / 60;

function parseQuery() {
  const q = new URLSearchParams(window.location.search);
  return { shot: q.get('shot') || '', seed: Number(q.get('seed') || '7') || 7 };
}

function fitCanvas(canvas) {
  const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
  canvas.style.width = `${Math.floor(VIEW.width * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW.height * scale)}px`;
}

function main() {
  const canvas = document.getElementById('game');
  const status = document.getElementById('status');
  canvas.width = VIEW.width; canvas.height = VIEW.height;
  const ctx = canvas.getContext('2d');
  fitCanvas(canvas);
  window.addEventListener('resize', () => fitCanvas(canvas));

  const { shot, seed } = parseQuery();
  const game = createGame(seed);
  const input = createInput();
  attachInput(input, window);
  // Test hook: the headless E2E driver reads the live game through this.
  window.__emberfall = game;

  // Mouse position in world coordinates, for aiming and build placement.
  function updateMouseWorld(event) {
    const rect = canvas.getBoundingClientRect();
    const sx = (event.clientX - rect.left) / rect.width * VIEW.width;
    const sy = (event.clientY - rect.top) / rect.height * VIEW.height;
    input.mouseX = sx; input.mouseY = sy;
    const camX = Math.max(VIEW.width / 2, Math.min(WORLD.width - VIEW.width / 2, game.player.x)) - VIEW.width / 2;
    const camY = Math.max(VIEW.height / 2, Math.min(WORLD.height - VIEW.height / 2, game.player.y)) - VIEW.height / 2;
    game.mouseWorld = { x: sx + camX, y: sy + camY };
  }
  canvas.addEventListener('mousemove', updateMouseWorld);
  canvas.addEventListener('mousedown', (event) => {
    resumeAudio(game.audio);
    updateMouseWorld(event);
    handleClick(game, input, event);
  });
  window.addEventListener('keydown', (event) => {
    // v8: resume on ANY key, not just mousedown — a keyboard-only player
    // (WASD + E) never clicked, so the context stayed suspended in stricter
    // browsers and every chop/pickup/growl was silent. Creating/resuming
    // inside the gesture keeps the context running for later tones.
    resumeAudio(game.audio);
    if (event.code === 'KeyM') game.audio.muted = !game.audio.muted;
    if (event.code === 'Enter' && game.screen === SCREEN_TITLE) startPlay(game);
  });

  let shotStaged = false;
  if (shot) {
    stageShot(shot, game);
    shotStaged = true;
  }

  let last = performance.now();
  let acc = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!shotStaged) {
      acc += dt;
      while (acc >= STEP) {
        if (game.screen === SCREEN_PAUSE && input.pressed.pause) {
          // Resume here and consume the press, or stepGame below would see
          // the same press and pause again in the same frame.
          game.screen = SCREEN_PLAY; game.paused = false; input.pressed.pause = false;
        }
        stepGame(game, input, STEP);
        clearPressed(input);
        acc -= STEP;
      }
      // Keep the status line fresh for screen readers.
      if (status && game.screen === SCREEN_PLAY) {
        status.textContent = `Day ${game.world.day}, ${game.world.phase}. Health ${Math.floor(game.player.hp)} of ${game.player.maxHp}, hunger ${Math.floor(game.player.hunger)}. Wolves out: ${game.world.wolves.length}.`;
      }
    }
    drawGame(ctx, game);
    if (shotStaged && !window.__shotReady) window.__shotReady = true;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

function handleClick(game, input, event) {
  const rect = document.getElementById('game').getBoundingClientRect();
  const x = (event.clientX - rect.left) / rect.width * VIEW.width;
  const y = (event.clientY - rect.top) / rect.height * VIEW.height;
  if (game.screen === SCREEN_TITLE) {
    for (const b of game.uiRects.buttons || []) {
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h && b.id === 'start') startPlay(game);
    }
    return;
  }
  if (game.screen !== SCREEN_PLAY) return;
  if (game.craftOpen) {
    for (const row of game.uiRects.craft || []) {
      if (x >= row.x && x <= row.x + row.w && y >= row.y && y <= row.y + row.h) {
        const res = craftRecipe(row.recipe, game.player.inv, game.stash, game.world.buildings);
        if (res.ok) {
          game.world.stats.recipesCrafted += 1;
          if (row.recipe.id === 'axe') game.flags.axeCrafted = true;
          if (row.recipe.id === 'torch') game.player.hasTorch = true;
          if (row.recipe.id === 'flinttorch') game.player.hasFlintTorch = true;
          if (row.recipe.id === 'spear') { game.flags.spearCrafted = true; game.player.hasSpear = true; }
          if (row.recipe.id === 'remedy') game.flags.remedyCrafted = true;
          if (row.recipe.id === 'meal' || row.recipe.id === 'honeymeal') game.world.stats.mealsCooked += 1;
          playCraft(game.audio);
        }
        return;
      }
    }
    return;
  }
  if (game.buildMode) {
    const res = placeBuilding(game, game.buildKind, game.mouseWorld.x, game.mouseWorld.y);
    if (res.ok) playBuild(game.audio);
    return;
  }
}

main();
