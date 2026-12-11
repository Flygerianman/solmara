// Traffic and pedestrians: the city alive. Traffic cars cruise the road grid,
// turning at intersections; pedestrians stroll the sidewalks and scatter when
// something dangerous comes close. Neither knows about the missions — they
// just live in the city, and the player has to drive around them.

import { CAR, PITCH, ROAD_W, TRAFFIC } from './config.js';
import { createCar, stepCar } from './cars.js';
import { nearestRoadPoint, roadCenter, solidAt } from './city.js';

const TRAFFIC_KINDS = ['sedan', 'sedan', 'taxi', 'taxi', 'van', 'truck', 'sports', 'sedan'];

// Spawn a traffic car on a road near a point, already moving.
export function spawnTrafficCar(rng, city, nearX, nearY) {
  const p = nearestRoadPoint(nearX + rng.range(-600, 600), nearY + rng.range(-600, 600));
  const kind = rng.pick(TRAFFIC_KINDS);
  const car = createCar(p.x, p.y, 0, kind);
  car.driver = 'traffic';
  // Face along the road.
  car.angle = p.axis === 'v' ? (rng.chance(0.5) ? Math.PI / 2 : -Math.PI / 2) : (rng.chance(0.5) ? 0 : Math.PI);
  const cruise = rng.range(TRAFFIC.cruiseMin, TRAFFIC.cruiseMax);
  return { car, axis: p.axis, line: p.line, cruise, turnAt: null };
}

// Step one traffic car: cruise along its road, and at each intersection maybe
// turn onto the cross road. It slows for a car ahead so traffic does not pile
// up.
export function stepTrafficCar(t, dt, world) {
  const { car } = t;
  if (car.wreck) return;
  const ahead = carAhead(world, car);
  const want = ahead ? Math.min(t.cruise, ahead) : t.cruise;
  // Steer back onto the road centre line if it drifted.
  const target = t.axis === 'v' ? t.line * PITCH : t.line * PITCH;
  const lateral = t.axis === 'v' ? car.x - target : car.y - target;
  const along = t.axis === 'v' ? car.y : car.x;
  const dir = t.axis === 'v' ? Math.sign(Math.sin(car.angle)) || 1 : Math.sign(Math.cos(car.angle)) || 1;
  // Which intersection comes next along this road?
  const nextLine = Math.floor(along / PITCH) + (dir > 0 ? 1 : 0);
  const distToNext = Math.abs(nextLine * PITCH - along);
  let steer = 0;
  // Gently correct the lateral drift.
  const heading = t.axis === 'v' ? Math.sin(car.angle) * dir : Math.cos(car.angle) * dir;
  steer = -Math.max(-1, Math.min(1, lateral / 30)) * 0.6;
  // At an intersection, sometimes turn.
  if (distToNext < 26 && t.turnAt !== nextLine) {
    t.turnAt = nextLine;
    if (world.rng.chance(0.35)) {
      // Turn onto the cross road.
      const newAxis = t.axis === 'v' ? 'h' : 'v';
      const newLine = Math.max(0, Math.min(10, Math.round((t.axis === 'v' ? car.y : car.x) / PITCH)));
      const newDir = world.rng.chance(0.5) ? 1 : -1;
      t.axis = newAxis;
      t.line = newLine;
      car.angle = newAxis === 'v' ? (newDir > 0 ? Math.PI / 2 : -Math.PI / 2) : (newDir > 0 ? 0 : Math.PI);
      return;
    }
  }
  // Drive: throttle toward the cruise speed, steer to stay on the road.
  const fwd = car.vx * Math.cos(car.angle) + car.vy * Math.sin(car.angle);
  const throttle = fwd < want ? 1 : 0.2;
  // Steer toward the road line and the direction of travel.
  const wantAngle = t.axis === 'v' ? (dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (dir > 0 ? 0 : Math.PI);
  let diff = wantAngle - car.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  steer += Math.max(-1, Math.min(1, diff * 1.5));
  steer = Math.max(-1, Math.min(1, steer));
  stepCar(car, dt, { throttle, steer, handbrake: false }, world.city);
}

// How fast the car ahead is going (0 when one is close), so this car slows.
function carAhead(world, car) {
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  for (const other of world.cars) {
    if (other === car || other.wreck) continue;
    const dx = other.x - car.x;
    const dy = other.y - car.y;
    const along = dx * fx + dy * fy;
    const across = Math.abs(-dx * fy + dy * fx);
    if (along > 0 && along < 90 && across < 34) return 0;
    if (along > 0 && along < 170 && across < 34) return 60;
  }
  return null;
}

// A pedestrian: walks the sidewalks, flees from danger.
export function spawnPedestrian(rng, city, nearX, nearY) {
  // Stand on a sidewalk: just off a road centre line.
  const p = nearestRoadPoint(nearX + rng.range(-500, 500), nearY + rng.range(-500, 500));
  const off = ROAD_W / 2 + 14;
  const x = p.axis === 'v' ? p.x + (rng.chance(0.5) ? off : -off) : p.x + rng.range(-140, 140);
  const y = p.axis === 'v' ? p.y + rng.range(-140, 140) : p.y + (rng.chance(0.5) ? off : -off);
  return {
    x, y,
    angle: rng.range(0, Math.PI * 2),
    speed: rng.range(TRAFFIC.pedWalkMin, TRAFFIC.pedWalkMax),
    // 'walk' | 'flee'
    state: 'walk',
    // A point to walk toward.
    tx: x + rng.range(-260, 260),
    ty: y + rng.range(-260, 260),
    color: rng.pick(['#e8d44d', '#4dd7e8', '#e88a4d', '#9ce84d', '#e84d7a', '#b48ae8']),
    dead: false,
    fleeT: 0,
  };
}

// Step a pedestrian: stroll toward its waypoint, or run from a threat.
export function stepPedestrian(p, dt, world) {
  if (p.dead) return;
  p.fleeT = Math.max(0, p.fleeT - dt);
  // A nearby fast car, the player's car, or a gunshot makes it flee.
  let threat = null;
  for (const car of world.cars) {
    if (car.wreck) continue;
    const d = Math.hypot(car.x - p.x, car.y - p.y);
    const sp = Math.hypot(car.vx, car.vy);
    if (d < TRAFFIC.fleeRange && (sp > 120 || car.driver === 'player')) {
      threat = car;
      break;
    }
  }
  if (!threat && world.shotsFired > 0 && world.shotsFiredT < 0.5) {
    const d = Math.hypot(world.player.x - p.x, world.player.y - p.y);
    if (d < 420) threat = world.player;
  }
  if (threat) {
    p.state = 'flee';
    p.fleeT = 1.2;
  }
  let tx = p.tx;
  let ty = p.ty;
  let speed = p.speed;
  if (p.state === 'flee' || p.fleeT > 0) {
    p.state = 'flee';
    speed = TRAFFIC.fleeSpeed;
    // The threat may be gone (it drove off) while the pedestrian is still
    // fleeing: keep running toward the last flee point instead of crashing.
    if (threat) {
      const away = Math.atan2(p.y - threat.y, p.x - threat.x);
      tx = p.x + Math.cos(away) * 200;
      ty = p.y + Math.sin(away) * 200;
    }
    if (p.fleeT <= 0) p.state = 'walk';
  }
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 24) {
    // Reached the waypoint: pick a new one nearby.
    p.tx = p.x + world.rng.range(-300, 300);
    p.ty = p.y + world.rng.range(-300, 300);
    return;
  }
  p.angle = Math.atan2(dy, dx);
  const nx = p.x + (dx / d) * speed * dt;
  const ny = p.y + (dy / d) * speed * dt;
  // Pedestrians stay out of buildings by sliding along them.
  if (!solidAt(world.city, nx, p.y, 10)) p.x = nx;
  if (!solidAt(world.city, p.x, ny, 10)) p.y = ny;
}
