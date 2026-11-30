// The wolves of Emberfall. A wolf stalks, warns (! + growl, at least 0.8 s),
// lunges, then rests — every bite is telegraphed, so no death ever comes
// without warning. Alphas are bigger, tougher, and hunt in three waves.
import { WOLF, WORLD } from './config.js';
import { wolvesForNight, alphaForNight } from './world.js';
import { spawnBurst, addFloater, addShake } from './particles.js';
import { playGrowl, playWolfDie } from './audio.js';
import { hurtPlayer } from './player.js';

export function spawnWolfPack(game, night) {
  const world = game.world;
  const count = wolvesForNight(night);
  const alpha = alphaForNight(night);
  const spawned = [];
  for (let i = 0; i < count; i += 1) {
    const a = world.rng() * Math.PI * 2;
    const d = 700 + world.rng() * 260;
    spawned.push(makeWolf(game, WORLD.campX + Math.cos(a) * d, WORLD.campY + Math.sin(a) * d, false));
  }
  if (alpha && !world.alphaSpawnedTonight) {
    world.alphaSpawnedTonight = true;
    const a = world.rng() * Math.PI * 2;
    const w = makeWolf(game, WORLD.campX + Math.cos(a) * 820, WORLD.campY + Math.sin(a) * 820, true);
    w.name = alpha.name;
    w.hp = alpha.hp; w.maxHp = alpha.hp;
    spawned.push(w);
    game.events.push({ type: 'alpha', wolf: w });
  }
  world.wolves.push(...spawned);
  return spawned;
}

export function makeWolf(game, x, y, isAlpha) {
  return {
    x, y, hp: isAlpha ? WOLF.alphaHp : WOLF.hp, maxHp: isAlpha ? WOLF.alphaHp : WOLF.hp,
    alpha: isAlpha, name: isAlpha ? 'ALPHA' : 'WOLF',
    state: 'stalk', stateT: 0, warnT: 0, lungeX: 0, lungeY: 0,
    speed: isAlpha ? WOLF.alphaSpeed : WOLF.speed + game.world.rng() * 14,
    flash: 0, growled: false, wave: 1,
  };
}

function nearestBuildingOfKind(world, kind, x, y) {
  let best = null, bestD = Infinity;
  for (const b of world.buildings) {
    if (b.kind !== kind) continue;
    const d = Math.hypot(b.x - x, b.y - y);
    if (d < bestD) { best = b; bestD = d; }
  }
  return best;
}

function blockedByWall(world, x, y) {
  for (const b of world.buildings) {
    if (b.kind !== 'wall') continue;
    if (Math.abs(b.x - x) < 34 && Math.abs(b.y - y) < 34) return b;
  }
  return null;
}

function stepOnSpike(game, wolf) {
  const world = game.world;
  for (const b of world.buildings) {
    if (b.kind !== 'spike') continue;
    if (Math.hypot(b.x - wolf.x, b.y - wolf.y) < 30) {
      wolf.hp -= 2;
      wolf.flash = 0.15;
      spawnBurst(game.particles, wolf.x, wolf.y, '#ff6b6b', 8, 140, 0.4, 3, 200);
      addFloater(game.particles, wolf.x, wolf.y - 22, '-2 SPIKE', '#ffd166');
      if (wolf.hp <= 0) game.events.push({ type: 'wolf-died', wolf, bySpike: true });
      break;
    }
  }
}

export function updateWolves(game, dt) {
  const world = game.world;
  const p = game.player;
  for (const wolf of world.wolves) {
    if (wolf.hp <= 0) continue;
    if (wolf.flash > 0) wolf.flash -= dt;
    wolf.stateT += dt;
    const dx = p.x - wolf.x, dy = p.y - wolf.y;
    const dist = Math.hypot(dx, dy) || 1;
    const fire = nearestBuildingOfKind(world, 'campfire', wolf.x, wolf.y);
    const fireDist = fire ? Math.hypot(fire.x - wolf.x, fire.y - wolf.y) : Infinity;
    const lightEdge = 240;

    if (wolf.state === 'stalk') {
      // Wolves circle the firelight's edge and close in on Mara.
      const target = dist < 420 ? { x: p.x, y: p.y } : { x: WORLD.campX, y: WORLD.campY };
      const tx = target.x - wolf.x, ty = target.y - wolf.y;
      const td = Math.hypot(tx, ty) || 1;
      let speed = wolf.speed;
      if (fireDist < lightEdge && !wolf.alpha) speed *= 0.75; // firelight makes them hesitate
      const wall = blockedByWall(world, wolf.x + (tx / td) * speed * dt, wolf.y + (ty / td) * speed * dt);
      if (!wall) { wolf.x += (tx / td) * speed * dt; wolf.y += (ty / td) * speed * dt; }
      else if (wolf.stateT > 1.5) { wall.hp -= 2; wolf.stateT = 0; if (wall.hp <= 0) world.buildings.splice(world.buildings.indexOf(wall), 1); }
      stepOnSpike(game, wolf);
      if (dist < 150 && wolf.stateT > 1.2) {
        wolf.state = 'warn'; wolf.stateT = 0; wolf.warnT = WOLF.warnTime;
        if (!wolf.growled) { playGrowl(game.audio); wolf.growled = true; }
        game.events.push({ type: 'wolf-warn', wolf });
        // Pack attack: packmates near Mara join the warning together, so the
        // bites come in a wave instead of one polite wolf at a time.
        for (const other of world.wolves) {
          if (other === wolf || other.hp <= 0 || other.state !== 'stalk') continue;
          if (Math.hypot(other.x - p.x, other.y - p.y) < 280) {
            other.state = 'warn'; other.stateT = 0; other.warnT = WOLF.warnTime;
            if (!other.growled) { playGrowl(game.audio); other.growled = true; }
          }
        }
      }
    } else if (wolf.state === 'warn') {
      // Telegraph: "!" over the wolf, a red lunge line, a growl. No bite yet.
      wolf.warnT -= dt;
      if (wolf.warnT <= 0) {
        wolf.state = 'lunge'; wolf.stateT = 0;
        wolf.lungeX = dx / dist; wolf.lungeY = dy / dist;
      }
    } else if (wolf.state === 'lunge') {
      const speed = 460;
      wolf.x += wolf.lungeX * speed * dt;
      wolf.y += wolf.lungeY * speed * dt;
      stepOnSpike(game, wolf);
      if (Math.hypot(p.x - wolf.x, p.y - wolf.y) < WOLF.attackRange) {
        hurtPlayer(game, wolf.alpha ? WOLF.alphaBiteDamage : WOLF.biteDamage, wolf.x, wolf.y);
        wolf.state = 'rest'; wolf.stateT = 0;
      } else if (wolf.stateT > WOLF.lungeTime) { wolf.state = 'rest'; wolf.stateT = 0; }
    } else if (wolf.state === 'rest') {
      if (wolf.stateT > WOLF.restTime) { wolf.state = 'stalk'; wolf.stateT = 0; wolf.growled = false; }
    }
    wolf.x = Math.max(20, Math.min(WORLD.width - 20, wolf.x));
    wolf.y = Math.max(20, Math.min(WORLD.height - 20, wolf.y));
  }
  // Remove the dead, count the kills, and bank the alpha flags.
  for (let i = world.wolves.length - 1; i >= 0; i -= 1) {
    const w = world.wolves[i];
    if (w.hp > 0) continue;
    world.wolves.splice(i, 1);
    world.stats.wolvesSlain += 1;
    spawnBurst(game.particles, w.x, w.y, '#9aa3ad', 14, 170, 0.6, 4, 240);
    addFloater(game.particles, w.x, w.y - 26, w.alpha ? 'ALPHA DOWN!' : '+1 WOLF DOWN', '#ffd166');
    playWolfDie(game.audio);
    game.events.push({ type: 'wolf-died', wolf: w, bySpike: false });
    if (w.alpha) {
      world.stats.alphasSlain += 1;
      if (w.name.startsWith('ASH')) game.flags.ashSlain = true;
      if (w.name.startsWith('THE PACK')) game.flags.packLeaderSlain = true;
    }
  }
}

// At dawn the pack melts back into the forest.
export function clearWolvesAtDawn(game) {
  game.world.wolves.length = 0;
}
