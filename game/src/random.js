// A small seeded random number generator, so a city built from a seed always
// comes out the same way. The game uses one of these per world, seeded from the
// ?seed= parameter, which is what makes the screenshots deterministic.

export function createRandom(seed) {
  // mulberry32: tiny, fast, and good enough for placing buildings and traffic.
  let a = seed >>> 0;
  if (a === 0) a = 0x9e3779b9;
  function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  return {
    next,
    // A float in [min, max).
    range(min, max) {
      return min + next() * (max - min);
    },
    // An integer in [min, max] (both ends included).
    int(min, max) {
      return min + Math.floor(next() * (max - min + 1));
    },
    // One element of an array, picked uniformly.
    pick(list) {
      return list[Math.floor(next() * list.length)];
    },
    // True with probability p (0..1).
    chance(p) {
      return next() < p;
    },
  };
}

// A deterministic hash of a string, used to seed a world from a name.
export function hashSeed(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
