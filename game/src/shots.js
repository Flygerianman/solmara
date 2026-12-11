// The screenshot scenes behind ?shot=chase|street|mission|start. Each one plays
// the real rules forward from a fresh world for a fixed number of steps,
// steered by a simple autopilot (drive the roads toward a target, walk the
// sidewalk, lose the tail), so the frame is what a real game looks like and
// the same seed always gives the same frame.

import { PITCH, STEP } from './config.js';
import { LANDMARKS } from './city.js';
import { createCar } from './cars.js';
import { ScriptedInput } from './input.js';
import { spawnCopCar } from './police.js';

// Drive the roads toward a target: pick the next intersection in the target's
// direction, steer the car at it, and re-pick when close. Returns a drive
// input { throttle, steer, handbrake }.
function driveToward(world, tx, ty) {
  const car = world.player.car;
  if (!car) return { throttle: 0, steer: 0, handbrake: false };
  const dx = tx - car.x;
  const dy = ty - car.y;
  // The next intersection one step toward the target.
  const kx = Math.max(0, Math.min(10, Math.round(car.x / PITCH) + (Math.abs(dx) > 60 ? Math.sign(dx) : 0)));
  const ky = Math.max(0, Math.min(10, Math.round(car.y / PITCH) + (Math.abs(dy) > 60 ? Math.sign(dy) : 0)));
  // If the target is mostly one way, head that way first.
  let wx;
  let wy;
  if (Math.abs(dx) > Math.abs(dy)) {
    wx = kx * PITCH;
    wy = Math.round(car.y / PITCH) * PITCH;
  } else {
    wx = Math.round(car.x / PITCH) * PITCH;
    wy = ky * PITCH;
  }
  const want = Math.atan2(wy - car.y, wx - car.x);
  let diff = want - car.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, diff * 1.6));
  // Ease off when turning hard so the car does not spin.
  const throttle = Math.abs(diff) > 1.1 ? 0.45 : 1;
  return { throttle, steer, handbrake: false };
}

// Walk toward a point, sliding along buildings (the movement code handles
// that). Returns a move vector.
function walkToward(world, tx, ty) {
  const p = world.player;
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 30) return { x: 0, y: 0, sprint: false };
  return { x: dx / d, y: dy / d, sprint: false };
}

// Step the world with a scripted input for `seconds`, using an autopilot
// function that returns the drive/move each step. The autopilot feeds the
// scripted input and the world's own step does the driving and walking, so the
// scene plays by the real rules.
function playFor(world, seconds, pilot) {
  const input = new ScriptedInput();
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const control = pilot(world, i);
    if (control.drive) {
      // Driving: the move vector encodes steer (x) and throttle (-y).
      input.setMove(control.drive.steer, -control.drive.throttle, false);
    } else if (control.move) {
      input.setMove(control.move.x, control.move.y, control.move.sprint);
    }
    world.step(STEP, input);
    input.endFrame();
  }
}

// Put the player in a car at a road point.
function giveCar(world, x, y, kind) {
  const car = createCar(x, y, 0, kind);
  car.driver = 'player';
  world.cars.push(car);
  world.player.car = car;
  world.player.onFoot = false;
  world.player.x = x;
  world.player.y = y;
  world.player.angle = 0;
  return car;
}

// Set `world` to the named scene (chase, street, mission, start) and return
// the screen to draw over it.
export function stageShot(name, world) {
  world.reset();
  if (name === 'chase') {
    // Mission 3 (Heat), mid-chase: two stars, police closing in.
    world.missionIndex = 2;
    world.stepIndex = 1;
    world.addHeat(38);
    const start = { x: 6 * PITCH, y: 5 * PITCH };
    giveCar(world, start.x, start.y, 'sports');
    for (let i = 0; i < 2; i += 1) {
      const c = spawnCopCar(world.rng, world.city, start.x, start.y);
      world.cops.push(c);
      world.cars.push(c.car);
    }
    world.screen = 'play';
    const target = { x: 2 * PITCH, y: 2 * PITCH };
    playFor(world, 22, (w) => ({ drive: driveToward(w, target.x, target.y) }));
    return { screen: 'play' };
  }
  if (name === 'street') {
    // Mission 1 (First Gear), on foot in the Neon Strip.
    world.missionIndex = 0;
    world.stepIndex = 0;
    world.player.x = 5 * PITCH + 30;
    world.player.y = 4 * PITCH + 30;
    world.player.onFoot = true;
    world.screen = 'play';
    const target = { x: 6 * PITCH, y: 5 * PITCH };
    playFor(world, 13, (w) => ({ move: walkToward(w, target.x, target.y) }));
    return { screen: 'play' };
  }
  if (name === 'mission') {
    // Mission 2 (The Pickup), driving to Club Mirage.
    world.missionIndex = 1;
    world.stepIndex = 2;
    const start = { x: 1 * PITCH, y: 5 * PITCH };
    giveCar(world, start.x, start.y, 'sedan');
    world.screen = 'play';
    const target = LANDMARKS.club;
    playFor(world, 5, (w) => ({ drive: driveToward(w, target.x, target.y) }));
    return { screen: 'play' };
  }
  // Start: the title screen over a living city.
  world.screen = 'play';
  playFor(world, 3, () => ({ move: { x: 0, y: 0, sprint: false } }));
  world.screen = 'title';
  return { screen: 'title' };
}
