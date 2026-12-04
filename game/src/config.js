// Vela Drift — tuning numbers for the whole game. One place to change how the
// expedition feels: ship handling, fuel, ore values, hazards and the win line.
export const STEP = 1 / 60;
export const BEST_KEY = 'vela-drift-best';

// The star map the ship flies in, in world units.
export const MAP = { width: 6400, height: 4200 };

// Ship handling.
export const SHIP = {
  radius: 14,
  turnSpeed: 3.4,
  thrust: 170,
  brake: 260,
  maxSpeed: 430,
  drag: 0.1,
  fuelMax: 100,
  fuelBurn: 2.6,
  hullMax: 100,
};

// What landing needs: close to a body and slow enough to touch down gently.
export const LAND_DISTANCE = 26;
export const LAND_SPEED = 70;

// Ore: what each kind is worth, and how much cargo the hold takes.
export const ORE_VALUES = { ferrite: 4, cryonite: 7, vitanium: 12, aurum: 16, xenocrystal: 22 };
export const ORE_NAMES = {
  ferrite: 'Ferrite',
  cryonite: 'Cryonite',
  vitanium: 'Vitanium',
  aurum: 'Aurum',
  xenocrystal: 'Xenocrystal',
};
export const CARGO_MAX = 50;

// Surveying a planet takes this long once landed; the reward scales with richness.
export const SURVEY_SECONDS = 2.5;
export const SURVEY_REWARD = 40;

// Drilling: ore per second at drill level 0, multiplied per level.
export const DRILL_RATE = 0.9;

// Stations: prices in credits.
export const REFUEL_PRICE = 1 / 3; // 1 credit buys 3 fuel
export const REPAIR_PRICE = 1 / 2; // 1 credit buys 2 hull
export const RESCUE_COST = 40;

// Upgrades: price per level, index 0 is the price of level 1.
export const UPGRADE_PRICES = {
  engine: [120, 190, 280],
  tank: [100, 160, 240],
  drill: [110, 180, 260],
  shield: [130, 210, 300],
};
export const UPGRADE_NAMES = {
  engine: 'Ion Engine',
  tank: 'Fuel Tank',
  drill: 'Drill Rig',
  shield: 'Shield Array',
};

// Hazards.
export const ASTEROID_DAMAGE = 7;
export const FLARE_WARN_SECONDS = 5;
export const FLARE_SECONDS = 4;
export const FLARE_DAMAGE_PER_SECOND = 3;
export const FLARE_PERIOD = 48;

// The expedition is complete when every planet is surveyed.
export const PLANETS_TO_WIN = 9;

// The fixed seed the screenshots use, so the same frame comes out every run.
export const SHOT_SEED = 7;
