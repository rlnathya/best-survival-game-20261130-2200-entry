// Building for EMBERFALL: six building kinds, ghost preview with snap-to-grid,
// and the effects each one has (light, blocking, spikes, cooking, rescue).
import { BUILD_COSTS, BUILD_NAMES, BUILD_HP, WORLD } from './config.js';
import { hasCost, payCost } from './craft.js';
import { spawnBurst, addFloater } from './particles.js';
import { playBuild } from './audio.js';

export const BUILD_KINDS = ['campfire', 'wall', 'torch', 'spike', 'workbench', 'signal'];
export const BUILD_GRID = 46;

export function snapToGrid(v) { return Math.round(v / BUILD_GRID) * BUILD_GRID; }

export function canPlaceAt(world, kind, x, y) {
  if (x < 80 || x > WORLD.width - 80 || y < 80 || y > WORLD.beachY - 40) return false;
  for (const b of world.buildings) {
    if (Math.hypot(b.x - x, b.y - y) < 40) return false;
  }
  return true;
}

export function placeBuilding(game, kind, x, y) {
  const world = game.world;
  const cost = BUILD_COSTS[kind];
  if (!cost) return { ok: false, reason: 'UNKNOWN BUILDING' };
  if (!hasCost(game.player.inv, cost)) return { ok: false, reason: 'NOT ENOUGH RESOURCES' };
  const gx = snapToGrid(x), gy = snapToGrid(y);
  if (!canPlaceAt(world, kind, gx, gy)) return { ok: false, reason: 'NO ROOM HERE' };
  payCost(game.player.inv, cost);
  const b = { kind, x: gx, y: gy, hp: BUILD_HP[kind], maxHp: BUILD_HP[kind], lit: kind === 'campfire' || kind === 'torch' };
  world.buildings.push(b);
  world.stats.buildingsPlaced += 1;
  if (kind === 'wall') game.flags.wallBuilt = true;
  if (kind === 'torch') game.flags.torchBuilt = true;
  if (kind === 'signal') { world.signalBuilt = true; lightSignalFire(game, b); }
  spawnBurst(game.particles, gx, gy, '#ffb347', 12, 130, 0.5, 4, 200);
  addFloater(game.particles, gx, gy - 30, `${BUILD_NAMES[kind]} BUILT!`, '#8fd14f');
  playBuild(game.audio);
  game.events.push({ type: 'built', kind, building: b });
  return { ok: true, reason: BUILD_NAMES[kind] };
}

export function lightSignalFire(game, building) {
  const world = game.world;
  world.signalLit = true;
  if (building) building.lit = true;
  addFloater(game.particles, building ? building.x : WORLD.campX, (building ? building.y : WORLD.campY) - 40, 'SIGNAL FIRE LIT!', '#ffd166');
  game.events.push({ type: 'signal-lit' });
}

export function buildingsOfKind(world, kind) {
  return world.buildings.filter((b) => b.kind === kind);
}

export function lightRadiusAt(game, x, y) {
  // How much light reaches a point: campfires, torches and Mara's own torch.
  const world = game.world;
  let light = 0;
  for (const b of world.buildings) {
    if (b.kind === 'campfire' && b.lit) light = Math.max(light, 260 - Math.hypot(b.x - x, b.y - y) * 0.9);
    if (b.kind === 'torch' && b.lit) light = Math.max(light, 170 - Math.hypot(b.x - x, b.y - y) * 0.9);
    if (b.kind === 'signal' && b.lit) light = Math.max(light, 320 - Math.hypot(b.x - x, b.y - y) * 0.9);
  }
  const p = game.player;
  const d = Math.hypot(p.x - x, p.y - y);
  if (p.hasFlintTorch) light = Math.max(light, 230 - d * 0.9);
  else if (p.hasTorch) light = Math.max(light, 170 - d * 0.9);
  else light = Math.max(light, 90 - d * 0.9);
  if (world.weather === 'rain') light *= 0.8;
  return Math.max(0, light);
}
