import { clamp } from '../rules/angles.js';
import { pullSheet, toggleWinch } from '../sim/boat.js';

const RUDDER_RATE = 3; // full travel per second
const MAIN_RATE = 0.5;
const JIB_RATE = 0.6;

// On-screen controls press the same keys as the keyboard.
const SHEET_KEYS = {
  main: { in: 'KeyW', out: 'KeyS' },
  port: { in: 'KeyA', out: 'KeyZ', winch: 'KeyQ' },
  starboard: { in: 'KeyD', out: 'KeyC', winch: 'KeyE' },
};

const STEERING_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];

/**
 * Control of the boat from the keyboard and from on-screen controls, which
 * feed in through press, hold, sheet and steer. The arrow keys push the tiller,
 * as on the real boat: tiller to port turns the bow to starboard.
 */
export function createInput({ onToggleDiagram, onTogglePause, onCall }) {
  const held = new Set();
  const pressed = [];
  let tiller = null; // an on-screen tiller in hand: -1..1, or null when let go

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
    if (tiller !== null) target = tiller;
    const step = RUDDER_RATE * dt;
    boat.rudder += clamp(target - boat.rudder, -step, step);

    if (held.has('KeyW')) boat.mainSheet = clamp(boat.mainSheet + MAIN_RATE * dt, 0, 1);
    if (held.has('KeyS')) boat.mainSheet = clamp(boat.mainSheet - MAIN_RATE * dt, 0, 1);
    if (held.has('KeyA')) pullSheet(boat.jib.port, JIB_RATE * dt);
    if (held.has('KeyZ')) pullSheet(boat.jib.port, -JIB_RATE * dt);
    if (held.has('KeyD')) pullSheet(boat.jib.starboard, JIB_RATE * dt);
    if (held.has('KeyC')) pullSheet(boat.jib.starboard, -JIB_RATE * dt);
  }

  /** Press a key once from an on-screen control. */
  function press(code) {
    pressed.push(code);
  }

  /** Hold or let go of a key from an on-screen control. */
  function hold(code, on) {
    if (on) held.add(code);
    else held.delete(code);
  }

  /**
   * An on-screen rope button. name: 'main' | 'port' | 'starboard'.
   * action: 'in' | 'out' (held while on is true) or 'winch' (acts when pressed).
   */
  function sheet(name, action, on) {
    const code = SHEET_KEYS[name][action];
    if (action !== 'winch') hold(code, on);
    else if (on) press(code);
  }

  /** An on-screen tiller: +1 = pushed fully to port, -1 = fully to starboard, null = let go. */
  function steer(value) {
    tiller = value === null ? null : clamp(value, -1, 1);
  }

  return { apply, handlePresses, press, hold, sheet, steer };
}
