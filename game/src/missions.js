// The story: four jobs for Vince Karrow, then free-roam fares. Each mission is
// a list of steps; a step names what to do and where, and the world checks it
// off as the player does it. Completing a mission pays out, advances the
// story, and writes the save.

import { FARE, MISSIONS } from './config.js';
import { LANDMARKS } from './city.js';
import { createCar } from './cars.js';

// How close the player must be to a destination for it to count.
const ARRIVE = 78;

// The step lists. A step is { kind, text, target, ... } where target is a
// landmark key, a point, or a live object (the van).
function storySteps(index) {
  if (index === 0) {
    return [
      { kind: 'steal', text: 'Steal a car' },
      { kind: 'goto', target: 'chopshop', text: 'Drive to the Chop Shop' },
    ];
  }
  if (index === 1) {
    return [
      { kind: 'goto', target: 'docks', text: 'Go to the Docks' },
      { kind: 'pickup', target: 'docks', text: 'Collect the package' },
      { kind: 'goto', target: 'club', text: 'Deliver to Club Mirage' },
    ];
  }
  if (index === 2) {
    return [
      { kind: 'wanted', stars: 2, text: 'Get a 2-star wanted level' },
      { kind: 'lose', text: 'Lose the heat' },
      { kind: 'goto', target: 'safehouse', text: 'Reach the Safehouse' },
    ];
  }
  // Mission 4: The Score.
  return [
    { kind: 'goto', target: 'van', text: 'Find the armored van' },
    { kind: 'stopvan', text: 'Stop the armored van' },
    { kind: 'take', text: 'Take the cash' },
    { kind: 'goto', target: 'karrows', text: 'Deliver to Karrow\'s' },
  ];
}

export function missionName(index) {
  if (index < MISSIONS.length) return MISSIONS[index].name;
  return 'Free Roam';
}

export function missionPayout(index) {
  if (index < MISSIONS.length) return MISSIONS[index].payout;
  return 0;
}

// The steps for the mission the world is on (a fare when the story is done).
export function currentSteps(world) {
  if (world.missionIndex < MISSIONS.length) return storySteps(world.missionIndex);
  return world.fare ? fareSteps(world.fare) : [];
}

function fareSteps(fare) {
  return [
    { kind: 'goto', target: fare.pickup, text: 'Pick up the fare' },
    { kind: 'goto', target: fare.dest, text: 'Drop off the fare' },
  ];
}

// The step the player is on right now.
export function currentStep(world) {
  const steps = currentSteps(world);
  return steps[world.stepIndex] || null;
}

// The objective text and the target point for the HUD and the minimap.
export function currentObjective(world) {
  const step = currentStep(world);
  if (!step) return { text: 'Free roam', target: null };
  let target = null;
  if (step.target === 'van') target = world.van ? { x: world.van.x, y: world.van.y } : null;
  else if (typeof step.target === 'string') target = LANDMARKS[step.target] || null;
  else if (step.target) target = step.target;
  return { text: step.text, target };
}

// The armored van: a heavy truck that loops the city on the ring road. It
// takes a lot of damage to stop.
export function spawnVan(rng, city) {
  const van = createCar(3 * 381, 3 * 381, 0, 'truck');
  van.driver = 'van';
  van.health = 320;
  van.maxHealth = 320;
  van.color = '#3a5a7a';
  van.cruise = 150;
  van.loop = 0;
  return van;
}

// The van drives a rectangular loop around the ring road.
export function stepVan(van, dt, world) {
  if (!van || van.wreck) return;
  const ring = 3 * 381;
  const size = 4 * 381;
  // Waypoints of the loop, clockwise.
  const pts = [
    { x: ring, y: ring },
    { x: ring + size, y: ring },
    { x: ring + size, y: ring + size },
    { x: ring, y: ring + size },
  ];
  const target = pts[van.loop % pts.length];
  const dx = target.x - van.x;
  const dy = target.y - van.y;
  const d = Math.hypot(dx, dy);
  if (d < 60) {
    van.loop += 1;
    return;
  }
  const wantAngle = Math.atan2(dy, dx);
  let diff = wantAngle - van.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, diff * 1.6));
  const throttle = 0.8;
  // Use the shared driving model through the world's car stepper.
  world.stepCarOwned(van, dt, { throttle, steer, handbrake: false });
}

// A new fare: a random pickup and destination, both on road intersections.
export function makeFare(rng) {
  const kx1 = rng.int(0, 9);
  const ky1 = rng.int(0, 9);
  let kx2 = rng.int(0, 9);
  let ky2 = rng.int(0, 9);
  if (kx1 === kx2 && ky1 === ky2) kx2 = (kx2 + 4) % 10;
  return {
    pickup: { x: kx1 * 381, y: ky1 * 381 },
    dest: { x: kx2 * 381, y: ky2 * 381 },
    pay: rng.int(FARE.payMin, FARE.payMax),
  };
}

// Check the current step. Returns 'step' when a step advanced, 'done' when
// the whole mission finished, or null. The world handles payout and saving
// on 'done'.
export function checkMission(world) {
  const step = currentStep(world);
  if (!step) return null;
  const p = world.player;
  switch (step.kind) {
    case 'steal': {
      if (!p.onFoot && p.car) return advance(world);
      return null;
    }
    case 'goto': {
      const t = targetPoint(world, step);
      if (!t) return null;
      if (Math.hypot(p.x - t.x, p.y - t.y) < ARRIVE) return advance(world);
      return null;
    }
    case 'pickup': {
      const t = targetPoint(world, step);
      if (!t) return null;
      if (Math.hypot(p.x - t.x, p.y - t.y) < 70) return advance(world);
      return null;
    }
    case 'wanted': {
      if (world.stars >= step.stars) return advance(world);
      return null;
    }
    case 'lose': {
      if (world.stars === 0) return advance(world);
      return null;
    }
    case 'stopvan': {
      if (world.van && world.van.wreck) return advance(world);
      return null;
    }
    case 'take': {
      if (!world.van) return null;
      if (Math.hypot(p.x - world.van.x, p.y - world.van.y) < 70) {
        world.vanTaken = true;
        return advance(world);
      }
      return null;
    }
    default:
      return null;
  }
}

function targetPoint(world, step) {
  if (step.target === 'van') return world.van ? { x: world.van.x, y: world.van.y } : null;
  if (typeof step.target === 'string') return LANDMARKS[step.target] || null;
  return step.target || null;
}

// Move to the next step, or finish the mission. Returns 'step' or 'done'.
function advance(world) {
  world.stepIndex += 1;
  const steps = currentSteps(world);
  if (world.stepIndex >= steps.length) return 'done';
  return 'step';
}

// Called when a mission finishes: pay out and move to the next mission (or,
// after the last, start fares). Returns the payout.
export function completeMission(world) {
  let pay = 0;
  if (world.missionIndex < MISSIONS.length) {
    pay = MISSIONS[world.missionIndex].payout;
    world.cash += pay;
    world.missionIndex += 1;
    world.stepIndex = 0;
    if (world.missionIndex >= MISSIONS.length) {
      // Story complete: fares begin.
      world.fare = makeFare(world.rng);
      world.stepIndex = 0;
    }
  } else if (world.fare) {
    pay = world.fare.pay;
    world.cash += pay;
    world.fare = makeFare(world.rng);
    world.stepIndex = 0;
  }
  return pay;
}
