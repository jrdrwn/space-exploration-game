// The expedition itself: the seeded star map, the ship and everything that
// happens to it. world.step advances the rules one fixed tick; the renderer
// only paints what is here, so a screenshot scene can play the real rules
// forward and land on a real frame.
import {
  ASTEROID_DAMAGE, CARGO_MAX, DRILL_RATE, FLARE_DAMAGE_PER_SECOND, FLARE_PERIOD,
  FLARE_SECONDS, FLARE_WARN_SECONDS, LAND_DISTANCE, LAND_SPEED, MAP, ORE_VALUES,
  PLANETS_TO_WIN, REFUEL_PRICE, REPAIR_PRICE, RESCUE_COST, SHIP, SURVEY_REWARD,
  SURVEY_SECONDS, UPGRADE_NAMES, UPGRADE_PRICES,
} from './config.js';

export const EVENT_SURVEYED = 1;
export const EVENT_CONTRACT = 2;
export const EVENT_HIT = 4;
export const EVENT_FLARE = 8;
export const EVENT_WON = 16;
export const EVENT_LOST = 32;
export const EVENT_RESCUED = 64;

// Original worlds of the Vela Reach, each with its own ore and a story to find.
const PLANET_DEFS = [
  { name: 'Aurelia', ore: 'aurum', richness: 2, color: '#e8b64c', accent: '#8a5a1d', size: 92, anomaly: 'a gilded riverbed, dry for a million years' },
  { name: 'Thessaly', ore: 'ferrite', richness: 1, color: '#b0703c', accent: '#5e3a1e', size: 78, anomaly: 'terraced canyons cut by no river we know' },
  { name: 'Koru', ore: 'cryonite', richness: 2, color: '#7fd4e8', accent: '#2e6f86', size: 84, anomaly: 'ice caves that hum at exactly 440 Hz' },
  { name: 'Vesper', ore: 'xenocrystal', richness: 3, color: '#9d7fe8', accent: '#4c3486', size: 70, anomaly: 'a crystal spire that answers our scanner in kind' },
  { name: 'Nadir', ore: 'ferrite', richness: 1, color: '#6e6a72', accent: '#3a3840', size: 96, anomaly: 'a crater chain in perfect Fibonacci spacing' },
  { name: 'Ondine', ore: 'cryonite', richness: 2, color: '#4fa8c9', accent: '#1d5a78', size: 88, anomaly: 'a frozen ocean with lights moving under the ice' },
  { name: 'Pyrrhos', ore: 'vitanium', richness: 2, color: '#d4552f', accent: '#7a2a12', size: 80, anomaly: 'volcanoes that erupt in slow, silent fountains' },
  { name: 'Sable', ore: 'aurum', richness: 1, color: '#c9a86a', accent: '#6b5228', size: 74, anomaly: 'dunes that spell out prime numbers' },
  { name: 'Iolanthe', ore: 'xenocrystal', richness: 3, color: '#e87fb0', accent: '#8a3a66', size: 66, anomaly: 'an ancient beacon, still broadcasting a lullaby' },
];

const STATION_DEFS = [
  { name: 'Haven Ring', x: 0.5, y: 0.5 },
  { name: 'Wayfarer Depot', x: 0.82, y: 0.24 },
];

const CONTRACT_TEMPLATES = [
  { kind: 'surveyCount', text: 'Survey {n} planets', target: 3, reward: 100 },
  { kind: 'sellOre', text: 'Sell {n} units of ore', target: 12, reward: 140 },
  { kind: 'surveyPlanet', text: 'Survey {planet}', target: 1, reward: 180 },
  { kind: 'mineOre', text: 'Mine {n} units of ore', target: 15, reward: 120 },
  { kind: 'earnCredits', text: 'Hold {n} credits at once', target: 300, reward: 160 },
];

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function angleTo(ax, ay, bx, by) {
  return Math.atan2(by - ay, bx - ax);
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI;
  return a;
}

/** Lay out the Reach: planets spread apart, two stations, asteroid fields, stars. */
function generateMap(random) {
  const planets = [];
  const placed = [];
  for (const def of PLANET_DEFS) {
    let x = 0;
    let y = 0;
    let ok = false;
    for (let tries = 0; tries < 200 && !ok; tries += 1) {
      x = random.range(500, MAP.width - 500);
      y = random.range(500, MAP.height - 500);
      ok = placed.every((p) => distance(x, y, p.x, p.y) > 900);
    }
    placed.push({ x, y });
    const craters = [];
    for (let i = 0; i < 7; i += 1) {
      craters.push({ a: random.range(0, Math.PI * 2), d: random.range(0.1, 0.75), r: random.range(4, 12) });
    }
    planets.push({
      ...def,
      x, y,
      r: def.size,
      surveyed: false,
      moon: random.next() < 0.45
        ? { r: random.range(10, 16), orbit: def.size + random.range(36, 60), speed: random.range(0.1, 0.3), phase: random.range(0, Math.PI * 2) }
        : null,
      ring: def.name === 'Sable',
      craters,
    });
  }
  const stations = STATION_DEFS.map((def) => ({
    name: def.name,
    x: def.x * MAP.width,
    y: def.y * MAP.height,
    r: 58,
    spin: random.range(0, Math.PI * 2),
  }));
  const asteroids = [];
  const fields = [
    { x: 0.22, y: 0.72, n: 16 }, { x: 0.68, y: 0.78, n: 14 }, { x: 0.45, y: 0.18, n: 12 },
  ];
  for (const field of fields) {
    for (let i = 0; i < field.n; i += 1) {
      const verts = [];
      const nv = random.int(6, 9);
      for (let v = 0; v < nv; v += 1) verts.push(random.range(0.7, 1.3));
      asteroids.push({
        x: field.x * MAP.width + random.range(-260, 260),
        y: field.y * MAP.height + random.range(-200, 200),
        vx: random.range(-14, 14),
        vy: random.range(-10, 10),
        r: random.range(12, 30),
        rot: random.range(0, Math.PI * 2),
        spin: random.range(-0.4, 0.4),
        verts,
      });
    }
  }
  const stars = [];
  for (let i = 0; i < 1200; i += 1) {
    stars.push({
      x: random.range(0, MAP.width), y: random.range(0, MAP.height),
      r: random.range(0.6, 2.2), layer: random.int(0, 2), tw: random.range(0, Math.PI * 2),
    });
  }
  const nebulae = [];
  for (let i = 0; i < 6; i += 1) {
    nebulae.push({
      x: random.range(400, MAP.width - 400), y: random.range(400, MAP.height - 400),
      r: random.range(420, 800),
      color: random.pick(['#1d3a6e', '#4a2358', '#123f3a', '#5e2a1e', '#27355e']),
    });
  }
  return { planets, stations, asteroids, stars, nebulae };
}

export function createWorld(random) {
  const map = generateMap(random);
  const state = {
    time: 0,
    seed: 0,
    ship: null,
    planets: map.planets,
    stations: map.stations,
    asteroids: map.asteroids,
    stars: map.stars,
    nebulae: map.nebulae,
    log: [],
    contracts: [],
    waypoint: null,
    selected: null,
    flare: { next: FLARE_PERIOD, warn: 0, active: 0 },
    particles: [],
    surveyed: 0,
    minedTotal: 0,
    soldTotal: 0,
    earnedTotal: 0,
    contractsCompleted: 0,
    won: false,
    lost: false,
    lostReason: '',
    rescueTimer: 0,
    hitCooldown: 0,
  };

  function log(text) {
    state.log.push({ t: state.time, text });
    if (state.log.length > 40) state.log.shift();
  }

  function resetShip() {
    const home = state.stations[0];
    state.ship = {
      x: home.x + 140, y: home.y + 60, vx: 0, vy: 0, angle: -Math.PI / 2,
      fuel: SHIP.fuelMax, hull: SHIP.hullMax,
      credits: 60,
      ore: {},
      upgrades: { engine: 0, tank: 0, drill: 0, shield: 0 },
      landed: null, docked: null, surveyProgress: 0, drillProgress: 0,
      thrusting: false, hitFlash: 0, liftTimer: 0,
    };
  }

  function makeContract(index, avoidKinds = []) {
    // Cycle the templates so the board never posts the same job twice.
    let template = CONTRACT_TEMPLATES[index % CONTRACT_TEMPLATES.length];
    let guard = 0;
    while (avoidKinds.includes(template.kind) && guard < CONTRACT_TEMPLATES.length) {
      index += 1;
      template = CONTRACT_TEMPLATES[index % CONTRACT_TEMPLATES.length];
      guard += 1;
    }
    // Cumulative jobs (surveys, ore, credits) count only what happens after
    // the contract is posted: the baseline is the total when it was written.
    const baselines = {
      surveyCount: state.surveyed,
      mineOre: Math.floor(state.minedTotal),
      sellOre: state.soldTotal,
      earnCredits: state.ship.credits,
      surveyPlanet: 0,
    };
    if (template.kind === 'surveyPlanet') {
      const unsurveyed = state.planets.filter((p) => !p.surveyed);
      const far = [...(unsurveyed.length > 0 ? unsurveyed : state.planets)].sort((a, b) => distance(b.x, b.y, 3200, 2100) - distance(a.x, a.y, 3200, 2100))[0];
      return { kind: template.kind, text: template.text.replace('{planet}', far.name), target: 1, progress: 0, baseline: 0, reward: template.reward, planet: far.name, done: false };
    }
    return { kind: template.kind, text: template.text.replace('{n}', String(template.target)), target: template.target, progress: 0, baseline: baselines[template.kind] ?? 0, reward: template.reward, done: false };
  }

  function reset() {
    state.time = 0;
    state.log = [];
    state.waypoint = null;
    state.selected = null;
    state.flare = { next: FLARE_PERIOD, warn: 0, active: 0 };
    state.particles = [];
    state.surveyed = 0;
    state.minedTotal = 0;
    state.soldTotal = 0;
    state.earnedTotal = 0;
    state.contractsCompleted = 0;
    state.won = false;
    state.lost = false;
    state.lostReason = '';
    state.rescueTimer = 0;
    state.hitCooldown = 0;
    for (const planet of state.planets) planet.surveyed = false;
    resetShip();
    state.contracts = [makeContract(0), makeContract(1), makeContract(2)];
    log('Expedition launched from Haven Ring. Survey all 9 planets of the Vela Reach.');
    log('Contracts posted on the board — check them with H.');
  }

  function oreCarried() {
    return Object.values(state.ship.ore).reduce((sum, n) => sum + n, 0);
  }

  function fuelMax() {
    return SHIP.fuelMax + state.ship.upgrades.tank * 40;
  }

  function addCredits(amount, why) {
    state.ship.credits += amount;
    state.earnedTotal += amount;
    checkContract('earnCredits', state.ship.credits);
  }

  function checkContract(kind, value, tag) {
    for (const contract of state.contracts) {
      if (contract.done || contract.kind !== kind) continue;
      if (kind === 'surveyPlanet' && contract.planet !== tag) continue;
      // Progress is the gain since the contract was posted, never the lifetime total.
      contract.progress = Math.max(contract.progress, value - (contract.baseline ?? 0));
      if (contract.progress >= contract.target) {
        contract.done = true;
        state.contractsCompleted += 1;
        state.ship.credits += contract.reward;
        state.earnedTotal += contract.reward;
        log(`Contract complete: ${contract.text} — earned ${contract.reward} credits.`);
      }
    }
    for (let i = 0; i < state.contracts.length; i += 1) {
      if (state.contracts[i].done) {
        const activeKinds = state.contracts.filter((c) => !c.done).map((c) => c.kind);
        state.contracts[i] = makeContract(i + 3, activeKinds);
      }
    }
  }

  function nearestPlanet(x, y) {
    let best = null;
    let bestD = Infinity;
    for (const planet of state.planets) {
      const d = distance(x, y, planet.x, planet.y) - planet.r;
      if (d < bestD) { bestD = d; best = planet; }
    }
    return { planet: best, gap: bestD };
  }

  function nearestStation(x, y) {
    let best = null;
    let bestD = Infinity;
    for (const station of state.stations) {
      const d = distance(x, y, station.x, station.y) - station.r;
      if (d < bestD) { bestD = d; best = station; }
    }
    return { station: best, gap: bestD };
  }

  function damageHull(amount, cause) {
    const shield = state.ship.upgrades.shield;
    const reduced = Math.max(1, Math.round(amount * (1 - 0.25 * shield)));
    state.ship.hull -= reduced;
    state.ship.hitFlash = 0.4;
    log(`Hull hit (${cause}): -${reduced}. Hull ${Math.max(0, Math.round(state.ship.hull))}.`);
    if (state.ship.hull <= 0) {
      state.ship.hull = 0;
      state.lost = true;
      state.lostReason = cause === 'solar flare' ? 'The flares took the Kestrel.' : 'The Kestrel broke apart on the rocks.';
      for (let i = 0; i < 40; i += 1) {
        state.particles.push({ x: state.ship.x, y: state.ship.y, vx: (Math.random() - 0.5) * 300, vy: (Math.random() - 0.5) * 300, life: 1.2, size: 3, color: '#ff9a3c' });
      }
    }
    return EVENT_HIT;
  }

  /** Station services and the upgrade shop, all in credits. */
  function refuel() {
    const ship = state.ship;
    if (!ship.docked) return false;
    const missing = fuelMax() - ship.fuel;
    if (missing < 1) return false;
    const cost = Math.ceil(missing * REFUEL_PRICE);
    if (ship.credits < cost) return false;
    ship.credits -= cost;
    ship.fuel = fuelMax();
    log(`Refuelled at ${ship.docked.name} for ${cost} credits. Tanks full.`);
    return true;
  }

  function repair() {
    const ship = state.ship;
    if (!ship.docked) return false;
    const missing = SHIP.hullMax - ship.hull;
    if (missing < 1) return false;
    const cost = Math.ceil(missing * REPAIR_PRICE);
    if (ship.credits < cost) return false;
    ship.credits -= cost;
    ship.hull = SHIP.hullMax;
    log(`Hull repaired at ${ship.docked.name} for ${cost} credits.`);
    return true;
  }

  function sellOre() {
    const ship = state.ship;
    if (!ship.docked) return false;
    let total = 0;
    let units = 0;
    for (const [kind, amount] of Object.entries(ship.ore)) {
      // Ore is drilled in fractions; only whole units are sold, so credits stay whole.
      const whole = Math.floor(amount);
      total += whole * ORE_VALUES[kind];
      units += whole;
    }
    if (units === 0) return false;
    ship.ore = {};
    ship.credits += total;
    state.soldTotal += units;
    log(`Sold ${units} ore at ${ship.docked.name} for ${total} credits.`);
    checkContract('sellOre', state.soldTotal);
    return true;
  }

  function buyUpgrade(kind) {
    const ship = state.ship;
    if (!ship.docked) return false;
    const level = ship.upgrades[kind];
    if (level >= 3) return false;
    const price = UPGRADE_PRICES[kind][level];
    if (ship.credits < price) return false;
    ship.credits -= price;
    ship.upgrades[kind] = level + 1;
    if (kind === 'tank') ship.fuel = Math.min(ship.fuel + 40, fuelMax());
    log(`Installed ${UPGRADE_NAMES[kind]} Mk ${level + 1} for ${price} credits.`);
    return true;
  }

  function surveyPlanet(planet) {
    planet.surveyed = true;
    state.surveyed += 1;
    const reward = SURVEY_REWARD + planet.richness * 15;
    addCredits(reward, 'survey');
    log(`Surveyed ${planet.name}: ${planet.anomaly}. +${reward} credits.`);
    checkContract('surveyCount', state.surveyed);
    checkContract('surveyPlanet', 1, planet.name);
    if (state.surveyed >= PLANETS_TO_WIN) {
      state.won = true;
      log('All 9 planets surveyed. Expedition complete — the Reach is mapped.');
      return EVENT_SURVEYED | EVENT_WON;
    }
    return EVENT_SURVEYED;
  }

  function step(dt, controls, ambient) {
    const ship = state.ship;
    let events = 0;
    state.time += dt;
    if (state.hitCooldown > 0) state.hitCooldown -= dt;
    if (ship.hitFlash > 0) ship.hitFlash -= dt;
    for (const station of state.stations) station.spin += dt * 0.25;
    for (const asteroid of state.asteroids) {
      asteroid.x += asteroid.vx * dt;
      asteroid.y += asteroid.vy * dt;
      asteroid.rot += asteroid.spin * dt;
    }

    // Solar flares: a warning, then burning light. Planets and stations shelter you.
    const flare = state.flare;
    if (flare.active > 0) {
      flare.active -= dt;
      const sheltered = ship.landed !== null || ship.docked !== null;
      if (!sheltered) {
        ship.hull -= FLARE_DAMAGE_PER_SECOND * dt;
        if (ship.hull <= 0) {
          ship.hull = 0;
          state.lost = true;
          state.lostReason = 'The flares took the Kestrel.';
          events |= EVENT_LOST;
        }
      }
      if (flare.active <= 0) log('The flare passes. The Reach goes quiet again.');
    } else if (flare.warn > 0) {
      flare.warn -= dt;
      if (flare.warn <= 0) {
        flare.active = FLARE_SECONDS;
        events |= EVENT_FLARE;
        log('SOLAR FLARE — take shelter behind a planet or dock at a station!');
      }
    } else {
      flare.next -= dt;
      if (flare.next <= 0) {
        flare.warn = FLARE_WARN_SECONDS;
        flare.next = FLARE_PERIOD;
      }
    }

    if (state.won || state.lost) {
      updateParticles(dt);
      return events | (state.won ? EVENT_WON : EVENT_LOST);
    }

    // Landing and docking: slow and close is all it takes. Thrust lifts off
    // again, with a short grace so the ship does not touch straight back down.
    const nearPlanet = nearestPlanet(ship.x, ship.y);
    const nearStation = nearestStation(ship.x, ship.y);
    const speed = Math.hypot(ship.vx, ship.vy);
    if (ship.liftTimer > 0) ship.liftTimer -= dt;
    if (ship.landed !== null && controls.thrust && !ambient) {
      ship.landed = null;
      ship.surveyProgress = 0;
      ship.liftTimer = 1.5;
      log('Lifted off. The Reach waits.');
    }
    if (ship.docked !== null && controls.thrust && !ambient) {
      ship.docked = null;
      ship.liftTimer = 1.5;
      log('Undocked. Fly safe.');
    }
    if (ship.landed === null && ship.liftTimer <= 0 && nearPlanet.gap < LAND_DISTANCE && speed < LAND_SPEED) {
      ship.landed = nearPlanet.planet;
      ship.vx = 0;
      ship.vy = 0;
      ship.surveyProgress = 0;
      log(`Touched down on ${nearPlanet.planet.name}. Survey running…`);
    } else if (ship.landed !== null && (nearPlanet.planet !== ship.landed || nearPlanet.gap > LAND_DISTANCE + 40)) {
      ship.landed = null;
      ship.surveyProgress = 0;
    }
    if (ship.docked === null && ship.liftTimer <= 0 && nearStation.gap < LAND_DISTANCE && speed < LAND_SPEED) {
      ship.docked = nearStation.station;
      ship.vx = 0;
      ship.vy = 0;
      log(`Docked at ${nearStation.station.name}. Services open: F refuel, R repair, C sell, 1–4 upgrades.`);
    } else if (ship.docked !== null && (nearStation.station !== ship.docked || nearStation.gap > LAND_DISTANCE + 40)) {
      ship.docked = null;
    }

    // Survey runs itself once landed; drilling is the pilot's own work.
    if (ship.landed !== null) {
      const planet = ship.landed;
      if (!planet.surveyed) {
        ship.surveyProgress += dt;
        if (ship.surveyProgress >= SURVEY_SECONDS) {
          events |= surveyPlanet(planet);
        }
      } else if (controls.drill && oreCarried() < CARGO_MAX) {
        const rate = DRILL_RATE * (1 + 0.6 * ship.upgrades.drill) * planet.richness;
        const mined = rate * dt;
        ship.ore[planet.ore] = (ship.ore[planet.ore] ?? 0) + mined;
        ship.drillProgress += dt;
        state.minedTotal += mined;
        if (Math.random() < dt * 8) {
          state.particles.push({
            x: ship.x + (Math.random() - 0.5) * 20, y: ship.y + (Math.random() - 0.5) * 20,
            vx: (Math.random() - 0.5) * 120, vy: (Math.random() - 0.5) * 120,
            life: 0.5, size: 2, color: '#ffd76a',
          });
        }
        checkContract('mineOre', Math.floor(state.minedTotal));
      }
    }

    // Flight: rotate, thrust with inertia, brake. Docked or landed, the ship stays put —
    // but on the surface it can still turn to face its next heading, so an
    // autopilot can line up and lift off again.
    const parked = ship.landed !== null || ship.docked !== null;
    ship.thrusting = false;
    if (parked && !ambient) {
      if (controls.rotate !== 0) ship.angle += controls.rotate * SHIP.turnSpeed * dt;
    }
    if (!parked && !ambient) {
      if (controls.rotate !== 0) ship.angle += controls.rotate * SHIP.turnSpeed * dt;
      if (controls.autopilot && state.waypoint) {
        const targetAngle = angleTo(ship.x, ship.y, state.waypoint.x, state.waypoint.y);
        const diff = wrapAngle(targetAngle - ship.angle);
        ship.angle += Math.max(-SHIP.turnSpeed * dt, Math.min(SHIP.turnSpeed * dt, diff));
        const dist = distance(ship.x, ship.y, state.waypoint.x, state.waypoint.y);
        const speed = Math.hypot(ship.vx, ship.vy);
        // Approach speed shrinks as the target nears, so the ship creeps in
        // slow enough to land or dock instead of stopping short of it.
        const approach = Math.min(320, Math.max(45, dist * 0.55));
        if (Math.abs(diff) < 0.35 && dist > 50) {
          if (speed < approach) controls.thrust = true;
          else controls.brake = true;
        } else if (speed > 60) {
          controls.brake = true;
        }
      }
      if (controls.brake) {
        const sp = Math.hypot(ship.vx, ship.vy);
        if (sp > 0) {
          const cut = Math.min(sp, SHIP.brake * dt);
          ship.vx -= (ship.vx / sp) * cut;
          ship.vy -= (ship.vy / sp) * cut;
        }
      }
      if (controls.thrust && ship.fuel > 0) {
        const accel = SHIP.thrust * (1 + 0.25 * ship.upgrades.engine);
        ship.vx += Math.cos(ship.angle) * accel * dt;
        ship.vy += Math.sin(ship.angle) * accel * dt;
        ship.fuel = Math.max(0, ship.fuel - SHIP.fuelBurn * dt);
        ship.thrusting = true;
        if (Math.random() < dt * 30) {
          state.particles.push({
            x: ship.x - Math.cos(ship.angle) * 18, y: ship.y - Math.sin(ship.angle) * 18,
            vx: -Math.cos(ship.angle) * 120 + (Math.random() - 0.5) * 40,
            vy: -Math.sin(ship.angle) * 120 + (Math.random() - 0.5) * 40,
            life: 0.4, size: 2.5, color: '#7fd4ff',
          });
        }
      }
      const dragFactor = Math.max(0, 1 - SHIP.drag * dt);
      ship.vx *= dragFactor;
      ship.vy *= dragFactor;
      const sp = Math.hypot(ship.vx, ship.vy);
      if (sp > SHIP.maxSpeed) {
        ship.vx = (ship.vx / sp) * SHIP.maxSpeed;
        ship.vy = (ship.vy / sp) * SHIP.maxSpeed;
      }
      ship.x += ship.vx * dt;
      ship.y += ship.vy * dt;
      ship.x = Math.max(40, Math.min(MAP.width - 40, ship.x));
      ship.y = Math.max(40, Math.min(MAP.height - 40, ship.y));
    }

    // Asteroid strikes: a bump, a flash, hull damage.
    if (!parked && state.hitCooldown <= 0) {
      for (const rock of state.asteroids) {
        if (distance(ship.x, ship.y, rock.x, rock.y) < rock.r + SHIP.radius) {
          const push = angleTo(rock.x, rock.y, ship.x, ship.y);
          ship.vx += Math.cos(push) * 140;
          ship.vy += Math.sin(push) * 140;
          state.hitCooldown = 1;
          events |= damageHull(ASTEROID_DAMAGE, 'asteroid strike');
          break;
        }
      }
    }

    // Out of fuel, far from help: a rescue drone tows you home, for a fee.
    if (ship.fuel <= 0 && ship.docked === null && ship.landed === null) {
      state.rescueTimer += dt;
      if (state.rescueTimer > 8) {
        const home = state.stations[0];
        ship.x = home.x + 140;
        ship.y = home.y + 60;
        ship.vx = 0;
        ship.vy = 0;
        ship.fuel = 30;
        const fee = Math.min(RESCUE_COST, ship.credits);
        ship.credits -= fee;
        state.rescueTimer = 0;
        log(`Out of fuel — a rescue drone towed the Kestrel to Haven Ring (${fee} credits).`);
        events |= EVENT_RESCUED;
      }
    } else {
      state.rescueTimer = 0;
    }

    // Leaving a planet or station clears the waypoint that pointed at it.
    if (state.waypoint && ship.landed === null && ship.docked === null) {
      if (distance(ship.x, ship.y, state.waypoint.x, state.waypoint.y) < 60) state.waypoint = null;
    }

    updateParticles(dt);
    return events;
  }

  function updateParticles(dt) {
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const p = state.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) state.particles.splice(i, 1);
    }
    if (state.particles.length > 400) state.particles.splice(0, state.particles.length - 400);
  }

  /** Staging helper: mark every planet surveyed (no credits — the pilot did not
   *  fly there), update the contracts, and close the expedition out. */
  function surveyRemaining() {
    for (const planet of state.planets) {
      if (!planet.surveyed) {
        planet.surveyed = true;
        state.surveyed += 1;
        log(`Surveyed ${planet.name}: ${planet.anomaly}.`);
        checkContract('surveyCount', state.surveyed);
      }
    }
    if (state.surveyed >= PLANETS_TO_WIN && !state.won) {
      state.won = true;
      log('All 9 planets surveyed. Expedition complete — the Reach is mapped.');
    }
  }

  function formatTime(seconds) {
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  reset();

  return {
    state,
    reset,
    step,
    refuel,
    repair,
    sellOre,
    buyUpgrade,
    oreCarried,
    fuelMax,
    formatTime,
    nearestPlanet,
    nearestStation,
    setWaypoint(x, y) { state.waypoint = { x, y }; },
    selectPlanet(planet) { state.selected = planet; },
    clearSelection() { state.selected = null; },
    surveyRemaining,
  };
}
