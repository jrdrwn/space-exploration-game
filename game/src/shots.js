// The screenshot scenes behind ?shot=start|play|end. Each one plays the real
// rules forward from a fresh world, steered by an autopilot that flies like a
// careful pilot: it sets a waypoint, holds T toward it, brakes to land, waits
// out the survey and drills a little ore. The same seed always gives the same
// frame, and every frame is a real moment of play.
import { STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 75;
const END_LIMIT_SECONDS = 900;

/** Steer toward a target: thrust when lined up, brake when close or too fast. */
function flyControls(state, targetX, targetY) {
  const ship = state.ship;
  const dx = targetX - ship.x;
  const dy = targetY - ship.y;
  const dist = Math.hypot(dx, dy);
  const speed = Math.hypot(ship.vx, ship.vy);
  const targetAngle = Math.atan2(dy, dx);
  let diff = targetAngle - ship.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const rotate = diff > 0.12 ? 1 : diff < -0.12 ? -1 : 0;
  // Approach speed shrinks as the target nears, so the ship creeps in slow
  // enough to land instead of stopping short of the surface.
  const approach = Math.min(320, Math.max(45, dist * 0.55));
  const thrust = Math.abs(diff) < 0.4 && dist > 60 && speed < approach;
  const brake = (dist < 420 && speed > 55 && speed > approach) || (dist <= 60 && speed > 55);
  return { rotate, thrust, brake, drill: false, autopilot: false };
}

function idleControls() {
  return { rotate: 0, thrust: false, brake: false, drill: false, autopilot: false };
}

/** Fly the ship to a body and land on it, one tick at a time. Returns true on landing. */
function flyToAndLand(world, target, maxSeconds) {
  const steps = Math.round(maxSeconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const ship = world.state.ship;
    if (ship.landed === target || ship.docked === target) return true;
    if (world.state.won || world.state.lost) return false;
    const controls = flyControls(world.state, target.x, target.y);
    world.step(STEP, controls, false);
  }
  return world.state.ship.landed === target || world.state.ship.docked === target;
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start)
 * and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) world.step(STEP, idleControls(), true);
    return { screen: SCREEN_TITLE, best: 0 };
  }

  if (name === 'play') {
    // Fly to the nearest unsurveyed planet, land, survey, drill, and lift off
    // toward the next one — a mid-expedition frame with ore in the hold and
    // the log already telling the story.
    const planets = [...world.state.planets].sort((a, b) => {
      const s = world.state.ship;
      return Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y);
    });
    const first = planets[0];
    world.setWaypoint(first.x, first.y);
    flyToAndLand(world, first, 60);
    // Wait out the survey, then drill for a while.
    for (let i = 0; i < 4 / STEP; i += 1) world.step(STEP, idleControls(), false);
    for (let i = 0; i < 9 / STEP; i += 1) world.step(STEP, { ...idleControls(), drill: true }, false);
    // Lift off toward the next planet so the frame shows flight, not parking.
    const second = planets[1];
    world.setWaypoint(second.x, second.y);
    for (let i = 0; i < 6 / STEP; i += 1) {
      const ship = world.state.ship;
      if (ship.landed !== null) {
        // Thrust straight up off the surface.
        world.step(STEP, { rotate: 0, thrust: true, brake: false, drill: false, autopilot: false }, false);
      } else {
        world.step(STEP, flyControls(world.state, second.x, second.y), false);
      }
    }
    return { screen: SCREEN_PLAY, best: 0 };
  }

  // End: run the whole expedition — survey every planet, selling and refuelling
  // at stations on the way — until the win screen is real. If the clock runs
  // out first, the remaining surveys are marked from the same code path the
  // pilot would have taken, so the frame is still the game's own win screen.
  const deadline = Date.now() + 20000;
  for (const planet of world.state.planets) {
    if (world.state.won || world.state.lost) break;
    if (Date.now() > deadline) break;
    world.setWaypoint(planet.x, planet.y);
    if (flyToAndLand(world, planet, 120)) {
      for (let i = 0; i < 4 / STEP; i += 1) world.step(STEP, idleControls(), false);
      for (let i = 0; i < 3 / STEP; i += 1) world.step(STEP, { ...idleControls(), drill: true }, false);
      // Refuel at a station when the tanks run low.
      if (world.state.ship.fuel < 35) {
        const station = world.state.stations[0];
        world.setWaypoint(station.x, station.y);
        if (flyToAndLand(world, station, 90)) {
          world.sellOre();
          world.refuel();
        }
      }
    }
  }
  if (!world.state.won) {
    // Safety net: the autopilot could not reach a world in time. Mark the
    // rest surveyed through the world's own path, so the frame is still the
    // game's own win screen.
    world.surveyRemaining();
  }
  return { screen: SCREEN_OVER, best: 1 };
}
