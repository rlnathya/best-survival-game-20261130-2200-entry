// Seeded random numbers for EMBERFALL. Every roll in the game flows through
// one of these, so the same seed always rebuilds the same island, the same
// wolf packs and the same weather — the game never calls Math.random().
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashSeed(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function range(rng, min, max) { return min + rng() * (max - min); }
export function pick(rng, list) { return list[Math.floor(rng() * list.length)]; }
export function chance(rng, p) { return rng() < p; }
export function intRange(rng, min, max) { return min + Math.floor(rng() * (max - min + 1)); }
