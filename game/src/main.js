// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The expedition moves between four screens: title,
// play, paused and over — with the field manual as an overlay on play.
//
// ?seed=N fixes the star map. ?shot=start|play|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady.
import { BEST_KEY, SHOT_SEED, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  createWorld, EVENT_CONTRACT, EVENT_FLARE, EVENT_HIT, EVENT_LOST, EVENT_RESCUED,
  EVENT_SURVEYED, EVENT_WON,
} from './world.js';
import {
  ACTION_CONFIRM, ACTION_HELP, ACTION_MUTE, ACTION_PAUSE, ACTION_REFUEL,
  ACTION_REPAIR, ACTION_SELL, createInput,
} from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : SHOT_SEED;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the count then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, {
      formatTime: world.formatTime,
      oreCarried: world.oreCarried,
      fuelMax: world.fuelMax,
      helpOpen: false,
    });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let screen = SCREEN_TITLE;
  let best = readBest();
  let helpOpen = false;
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each find.
  function announce(message) {
    status.textContent = message;
  }

  function helpers() {
    return {
      formatTime: world.formatTime,
      oreCarried: world.oreCarried,
      fuelMax: world.fuelMax,
      helpOpen,
    };
  }

  // A click on the map: a planet opens its card (and becomes the waypoint);
  // empty space sets a waypoint there.
  function onClick(clientX, clientY) {
    audio.unlock();
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER) {
      startGame();
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const rect = canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const ship = world.state.ship;
    const point = renderer.screenToWorld(sx, sy, ship.x, ship.y);
    const found = world.nearestPlanet(point.x, point.y);
    if (found.gap < 60) {
      world.selectPlanet(found.planet);
      world.setWaypoint(found.planet.x, found.planet.y);
      audio.click();
      announce(`${found.planet.name}. ${found.planet.surveyed ? 'Surveyed.' : 'Unsurveyed.'} Waypoint set.`);
    } else {
      world.clearSelection();
      world.setWaypoint(point.x, point.y);
      audio.click();
    }
  }

  const input = createInput(canvas, onClick);

  function startGame() {
    world.reset();
    helpOpen = false;
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    announce('Expedition launched. Survey all 9 planets of the Vela Reach.');
  }

  function endGame(won) {
    screen = SCREEN_OVER;
    audio.setThrust(false);
    if (won) {
      best += 1;
      saveBest(best);
      audio.win();
      announce(`Expedition complete. ${world.state.surveyed} of 9 planets surveyed.`);
    } else {
      audio.lose();
      announce(`Ship lost. ${world.state.lostReason}`);
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    const upgrade = input.takeUpgrade();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound muted.' : 'Sound on.');
    }
    if (upgrade && screen === SCREEN_PLAY && world.state.ship.docked) {
      if (world.buyUpgrade(upgrade)) audio.coin();
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_HELP && screen === SCREEN_PLAY) {
      helpOpen = !helpOpen;
      announce(helpOpen ? 'Field manual open.' : 'Field manual closed.');
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY && !helpOpen) {
      screen = SCREEN_PAUSED;
      audio.setThrust(false);
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    if (screen === SCREEN_PLAY) {
      if (actions & ACTION_REFUEL && world.refuel()) audio.coin();
      if (actions & ACTION_REPAIR && world.repair()) audio.coin();
      if (actions & ACTION_SELL && world.sellOre()) audio.coin();
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { rotate: 0, thrust: false, brake: false, drill: false, autopilot: false }, true);
      return;
    }
    const events = world.step(STEP, input.controls(), false);
    audio.setThrust(world.state.ship.thrusting);
    if (events & EVENT_SURVEYED) audio.survey();
    if (events & EVENT_CONTRACT) audio.contract();
    if (events & EVENT_HIT) audio.hit();
    if (events & EVENT_FLARE) audio.flare();
    if (events & EVENT_RESCUED) announce('Rescue drone towed you to Haven Ring.');
    if (events & EVENT_WON) endGame(true);
    else if (events & EVENT_LOST) endGame(false);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, helpers());
  }

  // Leaving the tab pauses a running expedition rather than letting flares burn unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      audio.setThrust(false);
      announce('Paused.');
    }
  });

  announce('Vela Drift. Press Space or click to launch the expedition.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
