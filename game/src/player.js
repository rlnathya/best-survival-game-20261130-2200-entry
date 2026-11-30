// Mara, the cartographer. Movement, the axe swing, gathering, dashing, hunger
// and health. Damage always arrives through hurtPlayer, which the wolf AI
// only calls after its warn telegraph has played — no death without warning.
import { WORLD, PLAYER, NODE_YIELD, FOOD } from './config.js';
import { moveVector } from './input.js';
import { nearestNode } from './world.js';
import { spawnBurst, addFloater, addShake, addFlash } from './particles.js';
import { playChop, playPickup, playHurt, playEat } from './audio.js';

export function createPlayer() {
  return {
    x: WORLD.campX, y: WORLD.campY + 90, vx: 0, vy: 0,
    facing: -Math.PI / 2, moving: false, walkPhase: 0,
    hp: PLAYER.maxHp, maxHp: PLAYER.maxHp, hunger: 100,
    inv: { wood: 0, stone: 0, berry: 0, fiber: 0, meat: 0, herb: 0, flint: 0, honey: 0 },
    swingTimer: 0, swingCooldown: 0, dashTimer: 0, dashCooldown: 0, invuln: 0,
    hasTorch: false, hasFlintTorch: false, hasSpear: false,
    berryStreak: 0, berryStreakTimer: 0, speedBoost: 0,
    attackFlash: 0,
  };
}

export function hurtPlayer(game, amount, sourceX, sourceY) {
  const p = game.player;
  if (p.invuln > 0 || game.screen !== 'play') return false;
  p.hp -= amount;
  p.invuln = 0.9;
  addShake(game.particles, 9);
  addFlash(game.particles, 0.55);
  addFloater(game.particles, p.x, p.y - 30, `-${amount} HP`, '#ff5a5a');
  playHurt(game.audio);
  if (p.hp <= 0) {
    p.hp = 0;
    game.events.push({ type: 'died', x: sourceX, y: sourceY });
  }
  return true;
}

export function healPlayer(p, amount) {
  p.hp = Math.min(p.maxHp, p.hp + amount);
}

export function updatePlayer(game, input, dt) {
  const p = game.player;
  const world = game.world;
  if (p.swingCooldown > 0) p.swingCooldown -= dt;
  if (p.dashCooldown > 0) p.dashCooldown -= dt;
  if (p.invuln > 0) p.invuln -= dt;
  if (p.berryStreakTimer > 0) { p.berryStreakTimer -= dt; if (p.berryStreakTimer <= 0) p.berryStreak = 0; }
  if (p.speedBoost > 0) p.speedBoost -= dt;
  if (p.attackFlash > 0) p.attackFlash -= dt;

  // Hunger: always draining, faster when sprinting or fighting.
  const moving = input.up || input.down || input.left || input.right;
  let drain = PLAYER.hungerDrain;
  if (input.sprint && moving) drain = PLAYER.hungerDrainSprint;
  if (p.swingTimer > 0) drain += PLAYER.hungerDrainFight;
  p.hunger = Math.max(0, p.hunger - drain * dt);
  // Health regens above 50% hunger — but never while a wolf is closing in.
  const inCombat = game.world.wolves.some((w) => w.hp > 0 && Math.hypot(w.x - p.x, w.y - p.y) < 160);
  if (p.hunger > 50 && p.hp < p.maxHp && !inCombat) p.hp = Math.min(p.maxHp, p.hp + PLAYER.regenHpPerSec * dt);
  if (p.hunger <= 0) {
    p.hp -= PLAYER.starveHpPerSec * dt;
    if (p.hp <= 0) { p.hp = 0; game.events.push({ type: 'died', x: p.x, y: p.y }); }
  }

  // Dash: a short burst with brief invulnerability (Ember Dash).
  if (input.pressed.dash && p.dashCooldown <= 0 && moving) {
    const v = moveVector(input);
    p.dashTimer = PLAYER.dashTime;
    p.dashCooldown = PLAYER.dashCooldown;
    p.invuln = Math.max(p.invuln, PLAYER.dashInvuln);
    p.vx = v.x * PLAYER.dashSpeed; p.vy = v.y * PLAYER.dashSpeed;
    spawnBurst(game.particles, p.x, p.y, '#ffb347', 8, 120, 0.4, 3, 0);
  }
  if (p.dashTimer > 0) {
    p.dashTimer -= dt;
  } else {
    const v = moveVector(input);
    let speed = input.sprint && moving ? PLAYER.sprintSpeed : PLAYER.speed;
    if (p.speedBoost > 0) speed *= 1.2;
    p.vx = v.x * speed; p.vy = v.y * speed;
    p.moving = moving;
    if (moving) { p.facing = Math.atan2(v.y, v.x); p.walkPhase += dt * 9; }
  }
  p.x = Math.max(24, Math.min(WORLD.width - 24, p.x + p.vx * dt));
  p.y = Math.max(24, Math.min(WORLD.height - 24, p.y + p.vy * dt));

  // Face the mouse when it is far from the player (aiming the swing).
  if (input.mouseX !== undefined && game.mouseWorld) {
    const dx = game.mouseWorld.x - p.x, dy = game.mouseWorld.y - p.y;
    if (Math.hypot(dx, dy) > 70) p.facing = Math.atan2(dy, dx);
  }

  // Swing the axe / spear: hits the nearest node or wolf inside the arc.
  if ((input.pressed.attack || (input.mouseDown && p.swingCooldown <= 0)) && p.swingCooldown <= 0) {
    swingAxe(game);
  }
  if (p.swingTimer > 0) p.swingTimer -= dt;

  // Eat a berry with F (quick food), or from the hotbar.
  if (input.pressed.eat) eatBerry(game);

  // Rabbits hop away from the player; the player can catch one with a swing.
  for (const r of world.rabbits) {
    const d = Math.hypot(r.x - p.x, r.y - p.y);
    if (d < 120) {
      r.fleeX = (r.x - p.x) / (d || 1); r.fleeY = (r.y - p.y) / (d || 1);
      r.x += r.fleeX * 150 * dt; r.y += r.fleeY * 150 * dt;
    }
    r.hop += dt * 6;
  }
}

export function swingAxe(game) {
  const p = game.player;
  const world = game.world;
  p.swingCooldown = PLAYER.swingCooldown;
  p.swingTimer = 0.18;
  p.attackFlash = 0.18;
  const range = p.hasSpear ? PLAYER.spearRange : PLAYER.swingRange;
  const damage = p.hasSpear ? PLAYER.spearDamage : PLAYER.axeDamage;

  // Wolves first — a swing that lands on a wolf is a hit the player feels.
  let hitWolf = null, hitD = range + 30;
  for (const w of world.wolves) {
    if (w.hp <= 0) continue;
    const d = Math.hypot(w.x - p.x, w.y - p.y);
    const ang = Math.abs(angleDiff(Math.atan2(w.y - p.y, w.x - p.x), p.facing));
    if (d < hitD && ang < PLAYER.swingArc) { hitWolf = w; hitD = d; }
  }
  if (hitWolf) {
    hitWolf.hp -= damage;
    hitWolf.flash = 0.15;
    hitWolf.x += Math.cos(p.facing) * 26; hitWolf.y += Math.sin(p.facing) * 26;
    spawnBurst(game.particles, hitWolf.x, hitWolf.y, '#ff6b6b', 10, 160, 0.4, 3, 200);
    addFloater(game.particles, hitWolf.x, hitWolf.y - 24, `-${damage}`, '#ffd166');
    addShake(game.particles, 3);
    playChop(game.audio);
    game.events.push({ type: 'hit-wolf', wolf: hitWolf });
    return;
  }

  // Then the nearest gatherable node inside the arc.
  const node = nearestNode(world, p.x + Math.cos(p.facing) * 34, p.y + Math.sin(p.facing) * 34, range + 26);
  if (node) {
    chopNode(game, node);
    return;
  }

  // A swing at nothing still whooshes — the arc is visible either way.
  playChop(game.audio);
}

export function chopNode(game, node) {
  const p = game.player;
  const world = game.world;
  const axeBonus = (game.stash.axe > 0 || p.inv.axe) ? 2 : 1;
  node.hp -= axeBonus;
  node.sway = 1;
  const kind = NODE_YIELD[node.kind];
  const colors = { tree: '#7ec850', rock: '#b9c2cc', berry: '#e5486f', fiber: '#8fd14f', herb: '#4fc98a', hive: '#f7b500' };
  spawnBurst(game.particles, node.x, node.y - 10, colors[node.kind] || '#ffffff', 9, 150, 0.5, 4, 260);
  playChop(game.audio);
  if (node.hp > 0) return;
  node.alive = false;
  node.respawnIn = 0;
  let amount = node.kind === 'tree' ? 2 : 1;
  if (node.kind === 'tree') amount = 2;
  p.inv[kind] = (p.inv[kind] || 0) + amount;
  addFloater(game.particles, node.x, node.y - 30, `+${amount} ${kind.toUpperCase()}`, '#ffffff');
  playPickup(game.audio);
  if (node.kind === 'tree') world.stats.woodChopped += amount;
  if (node.kind === 'rock') {
    world.stats.stoneMined += amount;
    if (world.rng() < 0.3) { p.inv.flint += 1; addFloater(game.particles, node.x, node.y - 52, '+1 FLINT', '#d8dee6'); }
  }
  if (node.kind === 'berry') world.stats.berriesPicked += amount;
  if (node.kind === 'hive') {
    world.stats.honeyGathered += amount;
    // Bees sting: honey is rich food, but it costs a little blood.
    addFloater(game.particles, node.x, node.y - 52, 'BEES! -1 HP', '#ffb347');
    hurtPlayer(game, 1, node.x, node.y);
  }
  game.events.push({ type: 'gathered', kind, node });
}

export function eatBerry(game) {
  const p = game.player;
  if (p.inv.berry <= 0) return false;
  p.inv.berry -= 1;
  p.hunger = Math.min(100, p.hunger + FOOD.berry.hunger);
  p.berryStreak += 1;
  p.berryStreakTimer = 6;
  worldStatsEat(game);
  if (p.berryStreak >= 3) { p.speedBoost = 10; addFloater(game.particles, p.x, p.y - 34, 'BERRY RUSH! +20% SPEED', '#8fd14f'); p.berryStreak = 0; }
  addFloater(game.particles, p.x, p.y - 30, '+15 HUNGER', '#e5486f');
  playEat(game.audio);
  return true;
}

function worldStatsEat(game) { game.world.stats.berriesEaten += 1; }

export function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}
