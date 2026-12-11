// The player: Rae Delgado, on foot and behind the wheel. On foot Rae walks and
// sprints, steals cars, and fires a pistol. In a car the driving model takes
// over and this module only hands it the controls.

import { CAR, PLAYER } from './config.js';
import { pushOut, solidAt } from './city.js';
import { speedOf } from './cars.js';

export function createPlayer(x, y) {
  return {
    x, y,
    // Facing angle (radians). On foot it follows movement or the mouse aim.
    angle: -Math.PI / 2,
    health: PLAYER.health,
    onFoot: true,
    car: null,
    ammo: PLAYER.magSize,
    reloadT: 0,
    fireT: 0,
    // Time since the player was last hurt (for a brief red flash).
    hurtT: 0,
    // How far the player walked this step (for the walk animation).
    moved: 0,
  };
}

// The drive input for the car the player is driving, from the keyboard.
export function playerDrive(input) {
  const mv = input.moveVector();
  return {
    // Forward is W / Up, reverse is S / Down.
    throttle: -mv.y,
    // Steering: A / Left turns left, D / Right turns right. In reverse the
    // car model flips the sign itself.
    steer: mv.x,
    handbrake: input.isDown('Space'),
  };
}

// Step the player for one fixed step. Returns events the world needs:
// { entered, exited, shot, reloaded }.
export function stepPlayer(player, dt, input, world) {
  const events = { entered: false, exited: false, shot: false, reloaded: false };
  player.fireT = Math.max(0, player.fireT - dt);
  player.reloadT = Math.max(0, player.reloadT - dt);
  player.hurtT = Math.max(0, player.hurtT - dt);
  player.moved = 0;

  if (!player.onFoot && player.car) {
    // Driving: the car model does the work; the player rides along.
    const drive = playerDrive(input);
    const impact = world.stepCarOwned(player.car, dt, drive);
    if (impact > 200) world.onCrash(impact);
    player.x = player.car.x;
    player.y = player.car.y;
    player.angle = player.car.angle;
    if (input.pressed('KeyE')) {
      exitCar(player, world);
      events.exited = true;
    }
    return events;
  }

  // On foot.
  const mv = input.moveVector();
  const speed = mv.sprint ? PLAYER.sprint : PLAYER.walk;
  const nx = player.x + mv.x * speed * dt;
  const ny = player.y + mv.y * speed * dt;
  // Move one axis at a time so Rae slides along walls instead of sticking.
  if (!solidAt(world.city, nx, player.y, PLAYER.radius)) player.x = nx;
  if (!solidAt(world.city, player.x, ny, PLAYER.radius)) player.y = ny;
  player.moved = Math.hypot(player.x - (player.px || player.x), player.y - (player.py || player.y));
  player.px = player.x;
  player.py = player.y;
  if (mv.x !== 0 || mv.y !== 0) player.angle = Math.atan2(mv.y, mv.x);

  // Aim at the mouse (world position, set by main each frame).
  if (world.mouseWorld) player.angle = Math.atan2(world.mouseWorld.y - player.y, world.mouseWorld.x - player.x);

  // Enter a car.
  if (input.pressed('KeyE')) {
    const car = nearestCar(world, player.x, player.y, PLAYER.stealRange);
    if (car && !car.wreck) {
      enterCar(player, car, world);
      events.entered = true;
    }
  }

  // Reload.
  if (input.pressed('KeyR') && player.ammo < PLAYER.magSize && player.reloadT <= 0) {
    player.reloadT = PLAYER.reloadTime;
  }
  if (player.reloadT > 0 && player.reloadT - dt <= 0) {
    player.ammo = PLAYER.magSize;
    events.reloaded = true;
  }

  // Fire the pistol at the mouse.
  if (input.mouse.down && player.fireT <= 0 && player.reloadT <= 0) {
    if (player.ammo > 0) {
      player.ammo -= 1;
      player.fireT = PLAYER.fireGap;
      const a = player.angle;
      world.spawnBullet(
        player.x + Math.cos(a) * (PLAYER.radius + 6),
        player.y + Math.sin(a) * (PLAYER.radius + 6),
        Math.cos(a) * PLAYER.bulletSpeed,
        Math.sin(a) * PLAYER.bulletSpeed,
        PLAYER.bulletDamage,
        'player',
      );
      events.shot = true;
    } else {
      player.fireT = 0.25;
      player.reloadT = PLAYER.reloadTime;
    }
  }
  return events;
}

// The nearest drivable car to a point, within range.
export function nearestCar(world, x, y, range) {
  let best = null;
  let bestD = range;
  for (const car of world.cars) {
    if (car.wreck || car.driver === 'cop') continue;
    const d = Math.hypot(car.x - x, car.y - y);
    if (d < bestD) {
      bestD = d;
      best = car;
    }
  }
  return best;
}

function enterCar(player, car, world) {
  // Stealing a car the player does not own raises the heat.
  if (car.driver !== 'player') world.addHeat(12, 'steal');
  car.driver = 'player';
  player.car = car;
  player.onFoot = false;
  player.x = car.x;
  player.y = car.y;
}

function exitCar(player, world) {
  const car = player.car;
  if (!car) return;
  car.driver = null;
  // Step out to the side of the car, clear of buildings.
  const side = player.angle + Math.PI / 2;
  let px = car.x + Math.cos(side) * (CAR.radius + PLAYER.radius + 4);
  let py = car.y + Math.sin(side) * (CAR.radius + PLAYER.radius + 4);
  if (solidAt(world.city, px, py, PLAYER.radius)) {
    px = car.x - Math.cos(side) * (CAR.radius + PLAYER.radius + 4);
    py = car.y - Math.sin(side) * (CAR.radius + PLAYER.radius + 4);
  }
  player.x = px;
  player.y = py;
  player.car = null;
  player.onFoot = true;
}

// Hurt the player (cop bullets, ramming, crashes). Returns true if wasted.
export function hurtPlayer(player, amount) {
  player.health -= amount;
  player.hurtT = 0.35;
  if (player.health <= 0) {
    player.health = 0;
    return true;
  }
  return false;
}

// The player's speed right now, for the HUD and the engine sound.
export function playerSpeed(player) {
  if (!player.onFoot && player.car) return speedOf(player.car);
  return 0;
}
