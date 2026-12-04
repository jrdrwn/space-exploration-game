// Keyboard and mouse. Held keys steer and thrust; one-shot presses (launch,
// pause, help, station services) queue as bit flags and are taken once by the
// loop, so a press between frames is never lost or counted twice. A click on
// empty space sets a waypoint; a click on a planet selects it for its card.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_HELP = 4;
export const ACTION_REFUEL = 8;
export const ACTION_REPAIR = 16;
export const ACTION_SELL = 32;
export const ACTION_MUTE = 64;

const THRUST = new Set(['KeyW', 'ArrowUp']);
const BRAKE = new Set(['KeyS', 'ArrowDown']);
const LEFT = new Set(['KeyA', 'ArrowLeft']);
const RIGHT = new Set(['KeyD', 'ArrowRight']);
const DRILL = new Set(['KeyE']);
const AUTOPILOT = new Set(['KeyT']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const HELP = new Set(['KeyH']);
const REFUEL = new Set(['KeyF']);
const REPAIR = new Set(['KeyR']);
const SELL = new Set(['KeyC']);
const MUTE = new Set(['KeyM']);
const UPGRADES = new Map([['Digit1', 'engine'], ['Digit2', 'tank'], ['Digit3', 'drill'], ['Digit4', 'shield']]);

export function createInput(canvas, onClick) {
  let thrust = false;
  let brake = false;
  let left = false;
  let right = false;
  let drill = false;
  let autopilot = false;
  let actions = 0;
  let upgradePressed = null;

  window.addEventListener('keydown', (event) => {
    if (THRUST.has(event.code)) thrust = true;
    else if (BRAKE.has(event.code)) brake = true;
    else if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (DRILL.has(event.code)) drill = true;
    else if (AUTOPILOT.has(event.code)) autopilot = true;
    else if (CONFIRM.has(event.code)) { if (!event.repeat) actions |= ACTION_CONFIRM; }
    else if (PAUSE.has(event.code)) { if (!event.repeat) actions |= ACTION_PAUSE; }
    else if (HELP.has(event.code)) { if (!event.repeat) actions |= ACTION_HELP; }
    else if (REFUEL.has(event.code)) { if (!event.repeat) actions |= ACTION_REFUEL; }
    else if (REPAIR.has(event.code)) { if (!event.repeat) actions |= ACTION_REPAIR; }
    else if (SELL.has(event.code)) { if (!event.repeat) actions |= ACTION_SELL; }
    else if (MUTE.has(event.code)) { if (!event.repeat) actions |= ACTION_MUTE; }
    else if (UPGRADES.has(event.code)) { if (!event.repeat) upgradePressed = UPGRADES.get(event.code); }
    else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (THRUST.has(event.code)) thrust = false;
    else if (BRAKE.has(event.code)) brake = false;
    else if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (DRILL.has(event.code)) drill = false;
    else if (AUTOPILOT.has(event.code)) autopilot = false;
  });
  window.addEventListener('blur', () => {
    thrust = false; brake = false; left = false; right = false; drill = false; autopilot = false;
  });
  canvas.addEventListener('pointerdown', (event) => {
    onClick(event.clientX, event.clientY);
  });

  return {
    /** The held controls for this frame: rotate -1/0/1, thrust, brake, drill, autopilot. */
    controls() {
      return {
        rotate: (right ? 1 : 0) - (left ? 1 : 0),
        thrust,
        brake,
        drill,
        autopilot,
      };
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** An upgrade key (1–4) pressed since the last call, or null. */
    takeUpgrade() {
      const taken = upgradePressed;
      upgradePressed = null;
      return taken;
    },
  };
}
