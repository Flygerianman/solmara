// Cars: one arcade driving model shared by the player, traffic and the police.
// A car has a heading and a velocity vector. The engine pushes along the
// heading, steering turns the heading, and grip pulls the velocity toward the
// heading — with the handbrake held the grip loosens, so the car drifts.
// Buildings stop a car (and hurt it when hit hard); two cars push each other
// apart and trade speed. Nothing here knows who is driving.

import { CAR, CAR_KINDS, CITY_SIZE } from './config.js';
import { pushOut, solidAt } from './city.js';

export const KIND_SEDAN = 'sedan';
export const KIND_TAXI = 'taxi';
export const KIND_VAN = 'van';
export const KIND_TRUCK = 'truck';
export const KIND_SPORTS = 'sports';
export const KIND_COP = 'cop';

export function createCar(x, y, angle, kind) {
  const spec = CAR_KINDS[kind] || CAR_KINDS.sedan;
  return {
    x, y, angle, kind,
    vx: 0, vy: 0,
    maxSpeed: spec.maxSpeed, accel: spec.accel, color: spec.color,
    health: 100, wreck: false, smoke: 0, skid: 0,
    // 'player' | 'traffic' | 'cop' | 'van' | null (parked / empty).
    driver: null,
  };
}

// The car's forward speed (along its heading), signed.
export function forwardSpeed(car) {
  return car.vx * Math.cos(car.angle) + car.vy * Math.sin(car.angle);
}

export function speedOf(car) {
  return Math.hypot(car.vx, car.vy);
}

// One step of driving. `drive` is { throttle: -1..1, steer: -1..1, handbrake }.
// Returns the impact speed when the car hit something hard this step, else 0.
export function stepCar(car, dt, drive, city) {
  if (car.wreck) return 0;
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  const fwd = forwardSpeed(car);

  // Engine and brakes along the heading.
  let engine = 0;
  if (drive.throttle > 0) engine = drive.throttle * car.accel;
  else if (drive.throttle < 0) engine = fwd > 12 ? -CAR.brake : drive.throttle * CAR.reverseAccel;
  car.vx += fx * engine * dt;
  car.vy += fy * engine * dt;

  // Steering: turns the heading, more when moving, most at a crawl; the
  // handbrake sharpens it.
  const steerAuthority = Math.min(1, Math.abs(fwd) / 90) * (drive.handbrake ? CAR.handbrakeTurn : CAR.steer);
  car.angle += drive.steer * steerAuthority * Math.sign(fwd || 1) * dt;

  // Grip: pull the velocity toward the heading; the handbrake loosens it into
  // a drift.
  const grip = drive.handbrake ? 2.2 : 7.5;
  const nx = Math.cos(car.angle);
  const ny = Math.sin(car.angle);
  const along = car.vx * nx + car.vy * ny;
  const latX = car.vx - along * nx;
  const latY = car.vy - along * ny;
  const keep = Math.max(0, 1 - grip * dt);
  car.vx = along * nx + latX * keep;
  car.vy = along * ny + latY * keep;

  // Drag and the speed cap.
  const dragK = Math.max(0, 1 - CAR.drag * dt);
  car.vx *= dragK;
  car.vy *= dragK;
  const now = speedOf(car);
  const cap = fwd < 0 ? CAR.maxReverse : car.maxSpeed;
  if (now > cap) {
    car.vx *= cap / now;
    car.vy *= cap / now;
  }

  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.skid = Math.abs(latX) + Math.abs(latY) > 130 ? 1 : Math.max(0, car.skid - dt * 3);

  // The city has an edge: a car stops at it instead of driving out of Solmara.
  if (car.x < CAR.radius) { car.x = CAR.radius; car.vx = Math.max(0, car.vx); }
  if (car.x > CITY_SIZE - CAR.radius) { car.x = CITY_SIZE - CAR.radius; car.vx = Math.min(0, car.vx); }
  if (car.y < CAR.radius) { car.y = CAR.radius; car.vy = Math.max(0, car.vy); }
  if (car.y > CITY_SIZE - CAR.radius) { car.y = CITY_SIZE - CAR.radius; car.vy = Math.min(0, car.vy); }

  // Buildings: push the car out of the rectangle and kill the speed into the
  // wall.
  let impact = 0;
  const b = solidAt(city, car.x, car.y, CAR.radius);
  if (b) {
    const out = pushOut(b, car.x, car.y, CAR.radius);
    car.x = out.x;
    car.y = out.y;
    const intoWall = -(car.vx * out.nx + car.vy * out.ny);
    if (intoWall > 0) {
      impact = intoWall;
      car.vx += out.nx * intoWall;
      car.vy += out.ny * intoWall;
      if (intoWall > 140) car.health -= (intoWall - 140) * 0.05;
    }
  }
  if (car.health <= 0 && !car.wreck) {
    car.wreck = true;
    car.vx *= 0.2;
    car.vy *= 0.2;
  }
  car.smoke = car.wreck ? 1 : Math.max(0, (40 - car.health) / 40);
  return impact;
}

// Push two cars apart and trade speed; returns the impact speed for damage
// and sound.
export function collideCars(a, b) {
  if (a.wreck && b.wreck) return 0;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = CAR.radius * 2;
  if (d === 0 || d >= min) return 0;
  const nx = dx / d;
  const ny = dy / d;
  const overlap = (min - d) / 2;
  a.x -= nx * overlap;
  a.y -= ny * overlap;
  b.x += nx * overlap;
  b.y += ny * overlap;
  const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (rel >= 0) return 0;
  const push = -rel * 0.6;
  a.vx -= nx * push;
  a.vy -= ny * push;
  b.vx += nx * push;
  b.vy += ny * push;
  const impact = -rel;
  if (impact > 120) {
    a.health -= (impact - 120) * 0.03;
    b.health -= (impact - 120) * 0.03;
    if (a.health <= 0) a.wreck = true;
    if (b.health <= 0) b.wreck = true;
  }
  return impact;
}

// A circle (the player, a bullet) against a building: true when the point is
// inside one.
export function hitBuilding(city, x, y, radius) {
  return solidAt(city, x, y, radius) !== null;
}
