// Juice: floating text, chips of wood and leaf, campfire embers, hit sparks,
// screen shake and damage flashes. Pure data in, draw calls out — the
// simulation never reads the canvas, so the harness can step particles too.
export function createParticles() {
  return { list: [], floaters: [], shake: 0, shakeX: 0, shakeY: 0, flash: 0 };
}

export function spawnBurst(p, x, y, color, count, speed, life, size, gravity) {
  for (let i = 0; i < count; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.4 + Math.random() * 0.8);
    p.list.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.3,
      life: life * (0.6 + Math.random() * 0.7), maxLife: life,
      color, size: size * (0.6 + Math.random() * 0.8), gravity: gravity ?? 220,
    });
  }
  if (p.list.length > 420) p.list.splice(0, p.list.length - 420);
}

export function spawnEmber(p, x, y, count) {
  for (let i = 0; i < count; i += 1) {
    p.list.push({
      x: x + (Math.random() - 0.5) * 26, y: y + (Math.random() - 0.5) * 8,
      vx: (Math.random() - 0.5) * 14, vy: -34 - Math.random() * 42,
      life: 0.9 + Math.random() * 0.9, maxLife: 1.6,
      color: Math.random() < 0.5 ? '#ffb347' : '#ff7a2f', size: 2 + Math.random() * 2.5, gravity: -30,
    });
  }
}

export function addFloater(p, x, y, text, color) {
  p.floaters.push({ x, y, text, color: color || '#ffffff', life: 1.15, maxLife: 1.15 });
  if (p.floaters.length > 24) p.floaters.shift();
}

export function addShake(p, amount) { p.shake = Math.min(16, p.shake + amount); }
export function addFlash(p, amount) { p.flash = Math.max(p.flash, amount); }

export function updateParticles(p, dt) {
  for (let i = p.list.length - 1; i >= 0; i -= 1) {
    const pt = p.list[i];
    pt.life -= dt;
    if (pt.life <= 0) { p.list.splice(i, 1); continue; }
    pt.vy += pt.gravity * dt;
    pt.x += pt.vx * dt; pt.y += pt.vy * dt;
  }
  for (let i = p.floaters.length - 1; i >= 0; i -= 1) {
    const f = p.floaters[i];
    f.life -= dt; f.y -= 34 * dt;
    if (f.life <= 0) p.floaters.splice(i, 1);
  }
  if (p.shake > 0) {
    p.shake = Math.max(0, p.shake - dt * 34);
    p.shakeX = (Math.random() - 0.5) * p.shake;
    p.shakeY = (Math.random() - 0.5) * p.shake;
  } else { p.shakeX = 0; p.shakeY = 0; }
  if (p.flash > 0) p.flash = Math.max(0, p.flash - dt * 2.4);
}
