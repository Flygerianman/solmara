// Solmara's city: a 10x10 grid of blocks separated by roads, split into five
// districts, with named landmarks and solid buildings. Everything here is built
// from a seed, so the same seed always builds the same city.

import { BLOCK, BLOCKS, CITY_SIZE, PITCH, ROAD_W } from './config.js';

// District palettes: the ground, the building colours, and an accent used for
// signs and roofs. Each district has its own feel.
export const DISTRICTS = {
  harbor: {
    name: 'Harbor',
    ground: '#3a3f45',
    buildings: ['#5a6b7a', '#6b7a8c', '#4a5a68', '#7a8a99'],
    accent: '#e8c25a',
  },
  industrial: {
    name: 'Industrial',
    ground: '#3d3a36',
    buildings: ['#6b5a48', '#7a6a58', '#5a4a3c', '#8c7a64'],
    accent: '#d97b2b',
  },
  neon: {
    name: 'Neon Strip',
    ground: '#2e2a3d',
    buildings: ['#5a4a7a', '#7a4a6b', '#4a5a8c', '#8c4a5a'],
    accent: '#ff4fd8',
  },
  downtown: {
    name: 'Downtown',
    ground: '#33363d',
    buildings: ['#5a6a7a', '#6a7a8c', '#4a5a6a', '#7a8a9c'],
    accent: '#5ac8e8',
  },
  oldtown: {
    name: 'Old Town',
    ground: '#3d3a30',
    buildings: ['#7a6a52', '#8c7a5e', '#6a5a44', '#9c8a6a'],
    accent: '#7ac25a',
  },
};

// Which district a block belongs to. Harbor hugs the west docks, Industrial the
// south, Old Town the north, Downtown the east, and the Neon Strip fills the
// bright middle.
export function districtOf(bx, by) {
  if (bx <= 1) return 'harbor';
  if (by >= 8) return 'industrial';
  if (by <= 1) return 'oldtown';
  if (bx >= 7) return 'downtown';
  return 'neon';
}

// The centre line of road k (0..10) along one axis.
export function roadCenter(k) {
  return k * PITCH;
}

// Snap a world point onto the nearest road centre line (used to spawn cars and
// to keep traffic on the roads).
export function nearestRoadPoint(x, y) {
  const kx = Math.max(0, Math.min(BLOCKS, Math.round(x / PITCH)));
  const ky = Math.max(0, Math.min(BLOCKS, Math.round(y / PITCH)));
  const dx = Math.abs(x - kx * PITCH);
  const dy = Math.abs(y - ky * PITCH);
  if (dx <= dy) return { x: kx * PITCH, y, axis: 'v', line: kx };
  return { x, y: ky * PITCH, axis: 'h', line: ky };
}

// Named places. Each is a point on a road intersection, so a car can drive
// right up to it. The park block (5,1) is kept open: no buildings there.
export const LANDMARKS = {
  safehouse: { name: 'Safehouse', x: 4 * PITCH, y: 1 * PITCH },
  chopshop: { name: 'Chop Shop', x: 2 * PITCH, y: 8 * PITCH },
  docks: { name: 'Docks', x: 1 * PITCH, y: 5 * PITCH },
  club: { name: 'Club Mirage', x: 5 * PITCH, y: 4 * PITCH },
  karrows: { name: "Karrow's", x: 8 * PITCH, y: 4 * PITCH },
  hospital: { name: 'Hospital', x: 7 * PITCH, y: 2 * PITCH },
  precinct: { name: 'Precinct', x: 8 * PITCH, y: 6 * PITCH },
  bank: { name: 'Bank', x: 7 * PITCH, y: 5 * PITCH },
  pier: { name: 'Pier', x: 30, y: 4 * PITCH },
  park: { name: 'Park', x: 5 * PITCH, y: 1 * PITCH },
};

export const PARK_BLOCK = { bx: 5, by: 1 };

// Where the player starts, on foot, on the road by the Safehouse.
export const PLAYER_START = { x: 4 * PITCH + 40, y: 1 * PITCH + 30 };

export function buildCity(rng) {
  const buildings = [];
  for (let by = 0; by < BLOCKS; by += 1) {
    for (let bx = 0; bx < BLOCKS; bx += 1) {
      // The park is open ground: grass and trees, no buildings.
      if (bx === PARK_BLOCK.bx && by === PARK_BLOCK.by) continue;
      const district = districtOf(bx, by);
      const palette = DISTRICTS[district].buildings;
      const x0 = bx * PITCH + ROAD_W / 2 + 8;
      const y0 = by * PITCH + ROAD_W / 2 + 8;
      const span = BLOCK - 16;
      const count = rng.int(1, 3);
      if (count === 1) {
        const w = span * rng.range(0.55, 0.85);
        const h = span * rng.range(0.55, 0.85);
        buildings.push({
          x: x0 + (span - w) / 2, y: y0 + (span - h) / 2, w, h,
          color: rng.pick(palette), district, tall: district === 'downtown' && rng.chance(0.5),
        });
      } else {
        // Two or three smaller buildings side by side or stacked.
        const horizontal = rng.chance(0.5);
        for (let i = 0; i < count; i += 1) {
          const w = horizontal ? (span / count) * rng.range(0.7, 0.92) : span * rng.range(0.6, 0.9);
          const h = horizontal ? span * rng.range(0.55, 0.85) : (span / count) * rng.range(0.7, 0.92);
          const x = horizontal ? x0 + (i * span) / count + 4 : x0 + (span - w) / 2;
          const y = horizontal ? y0 + (span - h) / 2 : y0 + (i * span) / count + 4;
          buildings.push({
            x, y, w, h, color: rng.pick(palette), district,
            tall: district === 'downtown' && rng.chance(0.4),
          });
        }
      }
    }
  }
  return { buildings, seed: rng };
}

// The district at a world point, for the HUD and for flavour.
export function districtAt(city, x, y) {
  const bx = Math.max(0, Math.min(BLOCKS - 1, Math.floor(x / PITCH)));
  const by = Math.max(0, Math.min(BLOCKS - 1, Math.floor(y / PITCH)));
  return districtOf(bx, by);
}

// The first solid rectangle a circle (x, y, radius r) overlaps, or null.
// The city edge counts as solid, returned as a wall rectangle.
export function solidAt(city, x, y, r) {
  if (x - r < 0) return { x: -200, y: -200, w: 200, h: CITY_SIZE + 400 };
  if (x + r > CITY_SIZE) return { x: CITY_SIZE, y: -200, w: 200, h: CITY_SIZE + 400 };
  if (y - r < 0) return { x: -200, y: -200, w: CITY_SIZE + 400, h: 200 };
  if (y + r > CITY_SIZE) return { x: -200, y: CITY_SIZE, w: CITY_SIZE + 400, h: 200 };
  for (let i = 0; i < city.buildings.length; i += 1) {
    const b = city.buildings[i];
    if (x + r > b.x && x - r < b.x + b.w && y + r > b.y && y - r < b.y + b.h) return b;
  }
  return null;
}

// Push a circle out of a rectangle it overlaps. Returns the corrected point
// and how far into the wall it was travelling (for damage and sound).
export function pushOut(rect, x, y, r) {
  const cx = Math.max(rect.x, Math.min(x, rect.x + rect.w));
  const cy = Math.max(rect.y, Math.min(y, rect.y + rect.h));
  let dx = x - cx;
  let dy = y - cy;
  let d = Math.hypot(dx, dy);
  if (d === 0) {
    dx = 0;
    dy = -1;
    d = 1;
  }
  const push = r - d + 0.5;
  return { x: x + (dx / d) * push, y: y + (dy / d) * push, nx: dx / d, ny: dy / d };
}

// True when a point is inside a building (used for spawning checks).
export function pointInBuilding(city, x, y) {
  return solidAt(city, x, y, 1) !== null;
}
