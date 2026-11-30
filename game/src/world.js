// The island of Emberfall: terrain, resource nodes, the day/night clock and
// the weather. This file owns the world state and the clock; it never draws.
import { WORLD, DAY_LENGTH, PHASES, NODE_HP, NODE_YIELD, TOTAL_NIGHTS, WOLF } from './config.js';
import { mulberry32, range, intRange, pick } from './random.js';

export const NODE_KINDS = ['tree', 'rock', 'berry', 'fiber', 'herb', 'hive'];

export function phaseAt(t) {
  if (t < PHASES.dayEnd) return 'day';
  if (t < PHASES.duskEnd) return 'dusk';
  if (t < PHASES.nightEnd) return 'night';
  return 'dawn';
}

export function clockLabel(day, t) {
  const hour = 6 + (t / DAY_LENGTH) * 24;
  const h = Math.floor(hour) % 24;
  const m = Math.floor((hour - Math.floor(hour)) * 60);
  return `DAY ${day} — ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function weatherForDay(rng, day) {
  if (day >= 3 && rng() < 0.45) return 'rain';
  if (day >= 2 && rng() < 0.3) return 'fog';
  return 'clear';
}

export function createWorld(seed) {
  const rng = mulberry32(seed);
  const world = {
    seed, rng,
    day: 1, time: 8, phase: 'day', weather: 'clear',
    nodes: [], rabbits: [], buildings: [], wolves: [],
    campfireLit: true, signalLit: false, signalBuilt: false,
    nightSpawned: false, nightCount: 0, alphaSpawnedTonight: false,
    rainDrops: [], fireflies: [], birds: [],
    stats: {
      woodChopped: 0, stoneMined: 0, berriesPicked: 0, mealsCooked: 0,
      wolvesSlain: 0, alphasSlain: 0, nightsSurvived: 0, deaths: 0,
      buildingsPlaced: 0, recipesCrafted: 0, honeyGathered: 0, berriesEaten: 0,
    },
  };
  scatterNodes(world);
  scatterRabbits(world, 6);
  // Mara's first campfire, lit from the wreckage — the heart of the camp.
  world.buildings.push({ kind: 'campfire', x: WORLD.campX, y: WORLD.campY, hp: 40, maxHp: 40, lit: true });
  for (let i = 0; i < 90; i += 1) {
    world.rainDrops.push({ x: rng() * WORLD.width, y: rng() * WORLD.height, speed: 620 + rng() * 260 });
  }
  for (let i = 0; i < 40; i += 1) {
    world.fireflies.push({ x: WORLD.campX + (rng() - 0.5) * 1400, y: WORLD.campY + (rng() - 0.5) * 1400, phase: rng() * Math.PI * 2 });
  }
  for (let i = 0; i < 5; i += 1) {
    world.birds.push({ x: rng() * WORLD.width, y: rng() * WORLD.height, vx: 40 + rng() * 40, phase: rng() * 6 });
  }
  return world;
}

function farFromCamp(x, y, min) {
  const dx = x - WORLD.campX, dy = y - WORLD.campY;
  return Math.hypot(dx, dy) >= min;
}

function scatterNodes(world) {
  const rng = world.rng;
  const plan = [
    ['tree', 34], ['rock', 20], ['berry', 16], ['fiber', 18], ['herb', 10], ['hive', 5],
  ];
  for (const [kind, count] of plan) {
    for (let i = 0; i < count; i += 1) {
      let x = 0, y = 0, tries = 0;
      do {
        x = 120 + rng() * (WORLD.width - 240);
        y = 120 + rng() * (WORLD.beachY - 260);
        tries += 1;
      } while (!farFromCamp(x, y, 190) && tries < 20);
      world.nodes.push({
        kind, x, y, hp: NODE_HP[kind], maxHp: NODE_HP[kind],
        sway: rng() * Math.PI * 2, alive: true, respawnIn: 0,
      });
    }
  }
}

export function scatterRabbits(world, count) {
  const rng = world.rng;
  for (let i = 0; i < count; i += 1) {
    const a = rng() * Math.PI * 2, d = 260 + rng() * 620;
    world.rabbits.push({
      x: WORLD.campX + Math.cos(a) * d, y: WORLD.campY + Math.sin(a) * d,
      hp: 1, hop: rng() * 2, dir: rng() * Math.PI * 2, fleeX: 0, fleeY: 0,
    });
  }
}

export function nodeYieldKind(node) { return NODE_YIELD[node.kind]; }

// Advance the clock by dt seconds. Returns event flags the game reacts to:
// dusk (wolves stir), night (packs arrive), dawn (a night survived / rescue).
export function advanceClock(world, dt) {
  const events = { dusk: false, night: false, dawn: false, newDay: false };
  const prevPhase = world.phase;
  world.time += dt;
  if (world.time >= DAY_LENGTH) {
    world.time -= DAY_LENGTH;
    world.day += 1;
    events.newDay = true;
    world.weather = weatherForDay(world.rng, world.day);
    world.nightSpawned = false;
    world.alphaSpawnedTonight = false;
  }
  world.phase = phaseAt(world.time);
  if (prevPhase !== 'dusk' && world.phase === 'dusk') events.dusk = true;
  if (prevPhase !== 'night' && world.phase === 'night') events.night = true;
  if (prevPhase !== 'dawn' && world.phase === 'dawn') events.dawn = true;
  return events;
}

// At dawn, a survived night is banked, some nodes grow back, rabbits return.
export function applyDawn(world) {
  world.stats.nightsSurvived += 1;
  let regrown = 0;
  for (const node of world.nodes) {
    if (!node.alive && world.rng() < 0.45) {
      node.alive = true; node.hp = node.maxHp; regrown += 1;
    }
  }
  if (world.rabbits.length < 6) scatterRabbits(world, 6 - world.rabbits.length);
  return regrown;
}

export function wolvesForNight(night) {
  if (night <= 0) return 0;
  return 4 + night; // night 1: 5 wolves, night 5: 9 wolves (v2 reverted: 3+night
  // overshot the bot to 20/24 rescued — the ease comes from wolf speed instead)
}

export function alphaForNight(night) {
  if (night === 3) return { name: 'ASH, THE GREY ALPHA', hp: WOLF.alphaHp };
  if (night === 5) return { name: 'THE PACK LEADER', hp: WOLF.packLeaderHp };
  return null;
}

export function isNightNumber(world) { return Math.min(world.day, TOTAL_NIGHTS + 2); }

export function fireRadius(world) {
  let radius = 260;
  if (world.weather === 'rain') radius = Math.floor(radius * 0.8);
  return radius;
}

export function nearestNode(world, x, y, maxDist) {
  let best = null, bestD = maxDist;
  for (const node of world.nodes) {
    if (!node.alive) continue;
    const d = Math.hypot(node.x - x, node.y - y);
    if (d < bestD) { best = node; bestD = d; }
  }
  return best;
}

export function buildingAt(world, x, y, maxDist) {
  let best = null, bestD = maxDist;
  for (const b of world.buildings) {
    const d = Math.hypot(b.x - x, b.y - y);
    if (d < bestD) { best = b; bestD = d; }
  }
  return best;
}
