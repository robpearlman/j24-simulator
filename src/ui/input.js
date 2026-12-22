import { clamp } from '../rules/angles.js';
import { pullSheet, toggleWinch } from '../sim/boat.js';

const RUDDER_RATE = 3; // full travel per second
const MAIN_RATE = 0.5;
const JIB_RATE = 0.6;
const BUTTON_STEP = 0.08;

const STEERING_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];

/**
 * Keyboard control of the boat. The arrow keys push the tiller, as on the real
 * boat: tiller to port turns the bow to starboard.
 */
export function createInput({ onToggleDiagram, onTogglePause, onCall }) {
  const held = new Set();
  const pressed = [];

  window.addEventListener('keydown', (e) => {
    if (STEERING_KEYS.includes(e.code)) e.preventDefault();
    if (!e.repeat) pressed.push(e.code);
    held.add(e.code);
  });
  window.addEventListener('keyup', (e) => held.delete(e.code));
  window.addEventListener('blur', () => held.clear());

  /** Keys that act once per press. Esc and M work while locked (paused, or a question is up). */
  function handlePresses(boat, locked) {
    while (pressed.length) {
      const code = pressed.shift();
      if (code === 'Escape') onTogglePause();
      else if (code === 'KeyM') onToggleDiagram();
      else if (locked) continue;
      else if (code === 'KeyQ') toggleWinch(boat.jib.port);
      else if (code === 'KeyE') toggleWinch(boat.jib.starboard);
      else if (code === 'KeyT') onCall('tack');
      else if (code === 'KeyG') onCall('gybe');
    }
  }

  /** Keys that act while held. */
  function apply(boat, dt) {
    let target = 0;
    // boat.rudder is +1 for a turn to starboard, which needs the tiller pushed to port (left).
    if (held.has('ArrowLeft')) target += 1;
    if (held.has('ArrowRight')) target -= 1;
    const step = RUDDER_RATE * dt;
    boat.rudder += clamp(target - boat.rudder, -step, step);

    if (held.has('KeyW')) boat.mainSheet = clamp(boat.mainSheet + MAIN_RATE * dt, 0, 1);
    if (held.has('KeyS')) boat.mainSheet = clamp(boat.mainSheet - MAIN_RATE * dt, 0, 1);
    if (held.has('KeyA')) pullSheet(boat.jib.port, JIB_RATE * dt);
    if (held.has('KeyZ')) pullSheet(boat.jib.port, -JIB_RATE * dt);
    if (held.has('KeyD')) pullSheet(boat.jib.starboard, JIB_RATE * dt);
    if (held.has('KeyC')) pullSheet(boat.jib.starboard, -JIB_RATE * dt);
  }

  /** On-screen rope buttons. name: 'main' | 'port' | 'starboard'; action: 'in' | 'out' | 'winch'. */
  function sheetButton(boat, name, action) {
    if (name === 'main') {
      const delta = action === 'in' ? BUTTON_STEP : -BUTTON_STEP;
      boat.mainSheet = clamp(boat.mainSheet + delta, 0, 1);
      return;
    }
    const sheet = boat.jib[name];
    if (action === 'winch') toggleWinch(sheet);
    else pullSheet(sheet, action === 'in' ? BUTTON_STEP : -BUTTON_STEP);
  }

  return { apply, handlePresses, sheetButton };
}
