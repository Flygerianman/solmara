// The police: cop cars that chase and ram, foot cops that bust the player on
// foot, and a helicopter that circles at four stars and above. The wanted
// system lives here too: heat rises with crimes and decays when no police can
// see the player, and the stars follow the heat.

import { PITCH, WANTED } from './config.js';
import { createCar, forwardSpeed, stepCar } from './cars.js';
import { nearestRoadPoint, solidAt } from './city.js';

// Stars from heat, using the thresholds in config.
export function starsFromHeat(heat) {
  let stars = 0;
  for (let i = 0; i < WANTED.starAt.length; i += 1) {
    if (heat >= WANTED.starAt[i]) stars = i + 1;
  }
  return stars;
}

// How many cop cars the wanted level calls for.
export function copsWanted(stars) {
  return Math.min(WANTED.maxCops, stars);
}

// Spawn a cop car on a road near the player, already rolling toward them.
export function spawnCopCar(rng, city, px, py) {
  const p = nearestRoadPoint(px + rng.range(-1, 1) * WANTED.copSpawnRange, py + rng.range(-1, 1) * WANTED.copSpawnRange);
  const car = createCar(p.x, p.y, 0, 'cop');
  car.driver = 'cop';
  return { car, stuckT: 0 };
}

// Step a cop car: chase the player. It steers toward the player's position
// and rams; if it gets stuck against a building it reverses out.
export function stepCopCar(c, dt, world) {
  const { car } = c;
  if (car.wreck) return;
  const p = world.player;
  const dx = p.x - car.x;
  const dy = p.y - car.y;
  const dist = Math.hypot(dx, dy);
  const wantAngle = Math.atan2(dy, dx);
  let diff = wantAngle - car.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const fwd = forwardSpeed(car);
  let throttle = 1;
  let steer = Math.max(-1, Math.min(1, diff * 1.8));
  // Stuck against something: reverse and turn away.
  if (Math.abs(fwd) < 12 && dist > 90) {
    c.stuckT += dt;
  } else {
    c.stuckT = 0;
  }
  if (c.stuckT > 0.7) {
    throttle = -1;
    steer = -steer;
    if (c.stuckT > 1.5) c.stuckT = 0;
  }
  const impact = stepCar(car, dt, { throttle, steer, handbrake: false }, world.city);
  if (impact > 220) world.onCrash(impact * 0.6);
  // Ramming the player's car hurts it; ramming the player on foot hurts them.
  if (p.onFoot) {
    const d = Math.hypot(car.x - p.x, car.y - p.y);
    if (d < 34 && Math.abs(fwd) > 60) {
      world.hurtPlayer(Math.min(24, Math.abs(fwd) * 0.08));
      car.vx *= 0.5;
      car.vy *= 0.5;
    }
  }
}

// A foot cop: runs the player down on foot and busts them up close.
export function spawnFootCop(rng, city, px, py) {
  const p = nearestRoadPoint(px + rng.range(-320, 320), py + rng.range(-320, 320));
  return { x: p.x, y: p.y, speed: 158, bustT: 0 };
}

// Step a foot cop. Returns true when the bust completes.
export function stepFootCop(cop, dt, world) {
  const p = world.player;
  const dx = p.x - cop.x;
  const dy = p.y - cop.y;
  const d = Math.hypot(dx, dy);
  if (d < 1) return false;
  const sp = cop.speed;
  let nx = cop.x + (dx / d) * sp * dt;
  let ny = cop.y + (dy / d) * sp * dt;
  // Foot cops walk around buildings, not through them.
  if (!solidAt(world.city, nx, cop.y, 11)) cop.x = nx;
  if (!solidAt(world.city, cop.x, ny, 11)) cop.y = ny;
  const nd = Math.hypot(p.x - cop.x, p.y - cop.y);
  if (nd < WANTED.bustRange && p.onFoot) {
    cop.bustT += dt;
    if (cop.bustT >= WANTED.bustHold) return true;
  } else {
    cop.bustT = 0;
  }
  return false;
}

// The helicopter: a shadow and a searchlight circling the player at 4+ stars.
export function createHeli() {
  return { angle: 0, radius: 230, x: 0, y: 0 };
}

export function stepHeli(heli, dt, world) {
  heli.angle += dt * 0.55;
  heli.x = world.player.x + Math.cos(heli.angle) * heli.radius;
  heli.y = world.player.y + Math.sin(heli.angle) * heli.radius;
}

// True when any police is close enough to see the player (so heat cannot
// decay).
export function policeNear(world) {
  const p = world.player;
  for (const c of world.cops) {
    if (!c.car.wreck && Math.hypot(c.car.x - p.x, c.car.y - p.y) < WANTED.seenRange) return true;
  }
  for (const cop of world.footCops) {
    if (Math.hypot(cop.x - p.x, cop.y - p.y) < WANTED.seenRange) return true;
  }
  return false;
}
