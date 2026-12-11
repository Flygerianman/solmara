// Solmara: all the numbers that tune the game. One place, so the feel of the
// city, the cars, the wanted system and the missions can be balanced together.

export const SAVE_KEY = 'solmara.save.v1';

export const CITY_SIZE = 3810;
export const BLOCKS = 10;
export const PITCH = 381;
export const ROAD_W = 54;
export const BLOCK = PITCH - ROAD_W;

// The player's starting cash and the debt that frames the story.
export const START_CASH = 350;
export const DEBT = 50000;

// On-foot movement.
export const PLAYER = {
  radius: 13,
  walk: 175,
  sprint: 265,
  health: 100,
  // How close the player must be to a car to steal it.
  stealRange: 52,
  // Pistol.
  magSize: 8,
  reloadTime: 0.9,
  bulletSpeed: 920,
  bulletDamage: 34,
  fireGap: 0.16,
};

// Cars. maxSpeed and accel are world units per second; radius is the collision
// circle used against buildings and other cars.
export const CAR = {
  radius: 17,
  brake: 420,
  reverseAccel: 190,
  steer: 2.6,
  handbrakeTurn: 4.4,
  drag: 0.55,
  maxReverse: 150,
};

export const CAR_KINDS = {
  sedan: { maxSpeed: 360, accel: 290, color: '#c9a13a' },
  taxi: { maxSpeed: 350, accel: 290, color: '#e8b73a' },
  van: { maxSpeed: 310, accel: 240, color: '#7a8c99' },
  truck: { maxSpeed: 300, accel: 210, color: '#8c6a4a' },
  sports: { maxSpeed: 445, accel: 340, color: '#c94b4b' },
  cop: { maxSpeed: 430, accel: 330, color: '#e8e8e8' },
};

export const KIND_SEDAN = 'sedan';
export const KIND_TAXI = 'taxi';
export const KIND_VAN = 'van';
export const KIND_TRUCK = 'truck';
export const KIND_SPORTS = 'sports';
export const KIND_COP = 'cop';

// Wanted / heat. Heat is 0..100. Stars are thresholds on heat; heat decays when
// no police are close enough to see the player.
export const WANTED = {
  starAt: [12, 35, 55, 75, 90],
  stealHeat: 12,
  killPedHeat: 15,
  killCopHeat: 25,
  decayPerSec: 2.2,
  // Distance inside which a police presence stops the heat decaying.
  seenRange: 650,
  maxCops: 6,
  copSpawnRange: 700,
  copDespawnRange: 1400,
  bustRange: 30,
  bustHold: 0.6,
  // Cash lost when busted or wasted (fraction).
  loseFrac: 0.1,
};

// Traffic and pedestrians.
export const TRAFFIC = {
  cars: 26,
  cruiseMin: 130,
  cruiseMax: 205,
  peds: 30,
  pedWalkMin: 34,
  pedWalkMax: 62,
  fleeRange: 170,
  fleeSpeed: 130,
};

// The four story missions and the free-roam fares that follow them.
export const MISSIONS = [
  { name: 'First Gear', payout: 1200 },
  { name: 'The Pickup', payout: 2500 },
  { name: 'Heat', payout: 2000 },
  { name: 'The Score', payout: 8000 },
];

export const FARE = { payMin: 150, payMax: 420 };

// Fixed simulation step (seconds). The game advances in these.
export const STEP = 1 / 60;
