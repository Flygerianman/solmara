// The world: everything in Solmara, and the step that advances it all. The
// world owns the city, the player, every car, pedestrian, cop and bullet, the
// wanted level, the missions and the cash. main.js creates one, steps it in
// fixed 1/60s slices, and draws it. Nothing here touches the DOM except the
// save, which lives in localStorage.

import { PLAYER, SAVE_KEY, START_CASH, TRAFFIC, WANTED } from './config.js';
import { createRandom } from './random.js';
import { LANDMARKS, PLAYER_START, buildCity, solidAt } from './city.js';
import { collideCars, createCar, stepCar } from './cars.js';
import { AudioSys } from './audio.js';
import { createPlayer, hurtPlayer, stepPlayer } from './player.js';
import { spawnPedestrian, spawnTrafficCar, stepPedestrian, stepTrafficCar } from './traffic.js';
import { copsWanted, createHeli, policeNear, spawnCopCar, spawnFootCop, starsFromHeat, stepCopCar, stepFootCop, stepHeli } from './police.js';
import { checkMission, completeMission, currentObjective, makeFare, missionName, spawnVan, stepVan } from './missions.js';

export class World {
  constructor(seed, save) {
    this._init(seed, save);
  }

  // Build (or rebuild) the whole world from a seed and an optional save.
  // stageShot calls this to start each scene from a fresh world.
  _init(seed, save) {
    this.seed = seed;
    this.rng = createRandom(seed);
    this.city = buildCity(this.rng);
    this.audio = new AudioSys();
    this.player = createPlayer(PLAYER_START.x, PLAYER_START.y);
    this.cars = [];
    this.traffic = [];
    this.peds = [];
    this.cops = [];
    this.footCops = [];
    this.heli = null;
    this.bullets = [];
    this.van = null;
    this.vanTaken = false;
    this.cash = save ? save.cash : START_CASH;
    this.missionIndex = save ? save.mission : 0;
    this.stepIndex = 0;
    this.fare = null;
    this.fareT = 0;
    if (this.missionIndex >= 4) this.fare = makeFare(this.rng);
    this.heat = 0;
    this.stars = 0;
    this.screen = 'title';
    this.time = 0;
    this.shotsFired = 0;
    this.shotsFiredT = 99;
    this.mouseWorld = { x: PLAYER_START.x, y: PLAYER_START.y };
    this.storyShown = false;
    this.wasted = false;
    this.busted = false;
    this.failedFare = false;

    // Parked cars the player can steal, plus the traffic.
    this._seedCars();
    this._seedPeds();
    if (this.missionIndex === 3) this._spawnVan();
  }

  // Start over from the same seed, with no save (a fresh game).
  reset() {
    this._init(this.seed, null);
  }

  _seedCars() {
    // A few parked cars near the start, so mission 1 can begin at once.
    const parked = [
      { x: PLAYER_START.x + 90, y: PLAYER_START.y - 20, kind: 'sedan' },
      { x: PLAYER_START.x - 70, y: PLAYER_START.y + 120, kind: 'taxi' },
      { x: PLAYER_START.x + 220, y: PLAYER_START.y + 40, kind: 'sports' },
    ];
    for (const p of parked) {
      const car = createCar(p.x, p.y, this.rng.range(0, Math.PI * 2), p.kind);
      this.cars.push(car);
    }
    for (let i = 0; i < TRAFFIC.cars; i += 1) {
      const t = spawnTrafficCar(this.rng, this.city, PLAYER_START.x, PLAYER_START.y);
      this.traffic.push(t);
      this.cars.push(t.car);
    }
  }

  _seedPeds() {
    for (let i = 0; i < TRAFFIC.peds; i += 1) {
      this.peds.push(spawnPedestrian(this.rng, this.city, PLAYER_START.x, PLAYER_START.y));
    }
  }

  _spawnVan() {
    if (this.van) return;
    this.van = spawnVan(this.rng, this.city);
    this.cars.push(this.van);
  }

  // Step one car the world owns (the player's, or the van's) through the
  // shared driving model. Returns the impact speed.
  stepCarOwned(car, dt, drive) {
    return stepCar(car, dt, drive, this.city);
  }

  addHeat(n) {
    this.heat = Math.min(100, this.heat + n);
    this.stars = starsFromHeat(this.heat);
  }

  spawnBullet(x, y, vx, vy, damage, owner) {
    this.bullets.push({ x, y, vx, vy, damage, owner, life: 1.4 });
    this.shotsFired += 1;
    this.shotsFiredT = 0;
  }

  hurtPlayer(amount) {
    const wasted = hurtPlayer(this.player, amount);
    if (wasted) this._triggerWasted();
    return wasted;
  }

  onCrash(impact) {
    this.audio.crash(Math.min(1, impact / 320));
    // A very hard crash hurts the player a little.
    if (impact > 380 && this.player.car) this.hurtPlayer(6);
  }

  // The objective the HUD shows right now.
  objective() {
    return currentObjective(this);
  }

  missionLabel() {
    const idx = this.missionIndex;
    const total = 4;
    if (idx < total) return `MISSION ${idx + 1}/4 — ${missionName(idx)}`;
    return 'FREE ROAM — Fares';
  }

  // Write the save: the next mission and the cash.
  saveGame() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ mission: this.missionIndex, cash: this.cash }));
    } catch {
      // Storage can be unavailable (private mode); the game still plays.
    }
  }

  static loadSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (typeof data.mission !== 'number' || typeof data.cash !== 'number') return null;
      return { mission: Math.max(0, Math.min(4, Math.floor(data.mission))), cash: Math.max(0, Math.floor(data.cash)) };
    } catch {
      return null;
    }
  }

  // Lose 10% of the cash and wake up at the Hospital, wanted level cleared.
  _respawn() {
    this.cash = Math.floor(this.cash * (1 - WANTED.loseFrac));
    const h = LANDMARKS.hospital;
    this.player.x = h.x + 30;
    this.player.y = h.y + 30;
    this.player.health = PLAYER.health;
    this.player.onFoot = true;
    this.player.car = null;
    this.player.ammo = PLAYER.magSize;
    this.heat = 0;
    this.stars = 0;
    this.cops = [];
    this.footCops = [];
    this.heli = null;
    // Remove the wrecked player car from the world.
    this.cars = this.cars.filter((c) => c.driver !== 'player');
  }

  _triggerWasted() {
    if (this.screen !== 'play') return;
    this.screen = 'wasted';
    this.audio.buzz();
    this._respawn();
  }

  _triggerBusted() {
    if (this.screen !== 'play') return;
    this.screen = 'busted';
    this.audio.buzz();
    this._respawn();
  }

  // One fixed step of the whole game. Only runs while the screen is 'play'.
  // Returns events the caller may want to react to.
  step(dt, input) {
    const events = {};
    if (this.screen !== 'play') return events;
    this.time += dt;
    this.shotsFiredT += dt;

    // The van appears when mission 4 (The Score) begins.
    if (this.missionIndex === 3 && !this.van) this._spawnVan();

    // The player (on foot or driving).
    const pEvents = stepPlayer(this.player, dt, input, this);
    if (pEvents.shot) this.audio.shot();
    if (pEvents.entered || pEvents.exited) this.audio.chime();
    if (pEvents.reloaded) this.audio.chime();

    // Traffic and pedestrians.
    for (const t of this.traffic) stepTrafficCar(t, dt, this);
    for (const p of this.peds) stepPedestrian(p, dt, this);

    // The armored van, on its loop.
    if (this.van) stepVan(this.van, dt, this);

    // Car-car collisions, pairwise.
    for (let i = 0; i < this.cars.length; i += 1) {
      for (let j = i + 1; j < this.cars.length; j += 1) {
        const impact = collideCars(this.cars[i], this.cars[j]);
        if (impact > 200) this.onCrash(impact);
      }
    }

    // Police: keep the right number of cop cars, and foot cops when the
    // player is on foot and wanted.
    const want = copsWanted(this.stars);
    while (this.cops.length < want) {
      const c = spawnCopCar(this.rng, this.city, this.player.x, this.player.y);
      this.cops.push(c);
      this.cars.push(c.car);
    }
    // Drop cop cars that are far away once the heat is gone.
    if (this.stars === 0) {
      const keep = [];
      for (const c of this.cops) {
        const d = Math.hypot(c.car.x - this.player.x, c.car.y - this.player.y);
        if (d < WANTED.copDespawnRange) keep.push(c);
        else this.cars = this.cars.filter((car) => car !== c.car);
      }
      this.cops = keep;
    }
    for (const c of this.cops) stepCopCar(c, dt, this);

    if (this.stars > 0 && this.player.onFoot) {
      if (this.footCops.length < Math.min(2, this.stars)) {
        this.footCops.push(spawnFootCop(this.rng, this.city, this.player.x, this.player.y));
      }
    }
    if (this.stars === 0) this.footCops = [];
    for (const cop of this.footCops) {
      if (stepFootCop(cop, dt, this)) {
        this._triggerBusted();
        events.busted = true;
        return events;
      }
    }

    // The helicopter at four stars and up.
    if (this.stars >= 4) {
      if (!this.heli) this.heli = createHeli();
      stepHeli(this.heli, dt, this);
    } else {
      this.heli = null;
    }

    // Bullets: move, hit buildings, hit people and cars.
    this._stepBullets(dt);

    // Heat decays when no police can see the player.
    if (!policeNear(this)) {
      this.heat = Math.max(0, this.heat - WANTED.decayPerSec * dt);
      this.stars = starsFromHeat(this.heat);
    }

    // Fares have a clock: take too long and the fare is lost.
    if (this.fare) {
      this.fareT += dt;
      if (this.fareT > 90) {
        this.failedFare = true;
        this.screen = 'failed';
        this.audio.buzz();
        events.failed = true;
        return events;
      }
    }

    // Missions.
    const m = checkMission(this);
    if (m === 'step') {
      this.audio.chime();
      events.missionStep = true;
    } else if (m === 'done') {
      const pay = completeMission(this);
      this.audio.fanfare();
      this.saveGame();
      events.missionComplete = true;
      events.payout = pay;
      if (this.missionIndex >= 4 && !this.storyShown) {
        this.storyShown = true;
        this.screen = 'story';
        events.storyComplete = true;
        return events;
      }
    }

    // Wasted (health reached zero somewhere this step).
    if (this.player.health <= 0 && this.screen === 'play') {
      this._triggerWasted();
      events.wasted = true;
    }

    // Engine and siren sounds follow the state.
    const driving = !this.player.onFoot && this.player.car;
    this.audio.engine(driving ? Math.min(1, Math.hypot(this.player.car.vx, this.player.car.vy) / 420) : 0);
    this.audio.siren(this.cops.length > 0);

    return events;
  }

  _stepBullets(dt) {
    const keep = [];
    for (const b of this.bullets) {
      b.life -= dt;
      if (b.life <= 0) continue;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      // Buildings stop bullets.
      if (solidAt(this.city, b.x, b.y, 2)) continue;
      let hit = false;
      if (b.owner === 'player') {
        // Pedestrians.
        for (const p of this.peds) {
          if (p.dead) continue;
          if (Math.hypot(p.x - b.x, p.y - b.y) < 15) {
            p.dead = true;
            this.addHeat(WANTED.killPedHeat);
            hit = true;
            break;
          }
        }
        // Foot cops.
        if (!hit) {
          for (const cop of this.footCops) {
            if (Math.hypot(cop.x - b.x, cop.y - b.y) < 16) {
              this.footCops = this.footCops.filter((c) => c !== cop);
              this.addHeat(WANTED.killCopHeat);
              hit = true;
              break;
            }
          }
        }
        // Cars (including the van and cop cars).
        if (!hit) {
          for (const car of this.cars) {
            if (Math.hypot(car.x - b.x, car.y - b.y) < 22) {
              car.health -= b.damage;
              if (car.health <= 0 && !car.wreck) {
                car.wreck = true;
                car.vx *= 0.2;
                car.vy *= 0.2;
                if (car.driver === 'cop') this.addHeat(WANTED.killCopHeat);
              }
              hit = true;
              break;
            }
          }
        }
      } else {
        // An enemy bullet (not used by the current cops, but kept for the
        // shape of the game): it can hit the player.
        if (Math.hypot(this.player.x - b.x, this.player.y - b.y) < 15) {
          this.hurtPlayer(b.damage);
          hit = true;
        }
      }
      if (!hit) keep.push(b);
    }
    this.bullets = keep;
  }
}
