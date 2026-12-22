import { DEG, wrap360, signedTwa } from './angles.js';
import { NO_GO_HALF } from './pointsOfSail.js';

const CLOSE_HAULED = 45; // degrees off the wind on each leg of a beat
const OPEN_MARGIN = 10; // degrees: a turn this close to half a circle is as short either way

/** Bearing from one point to another. Points are { x: metres east, y: metres north }. */
export function bearingTo(from, to) {
  return wrap360(Math.atan2(to.x - from.x, to.y - from.y) / DEG);
}

export function distanceTo(from, to) {
  return Math.hypot(to.x - from.x, to.y - from.y);
}

/**
 * Whether getting onto a course for the target means a tack, a gybe or neither.
 * currentTwa is signed: positive = wind over starboard. open is true when a
 * tack and a gybe are about the same size of turn, so either would do.
 */
export function turnAdvice(currentTwa, windDir, targetBearing) {
  const targetTwa = signedTwa(targetBearing, windDir);
  if (Math.abs(targetTwa) < NO_GO_HALF) {
    return {
      action: 'neither',
      upwind: true,
      targetTwa,
      reason: 'The mark is upwind, inside the no-go zone. You cannot point at it, so sail close-hauled and tack your way there.',
    };
  }
  if ((currentTwa >= 0) === (targetTwa >= 0)) {
    return {
      action: 'neither',
      upwind: false,
      targetTwa,
      reason: 'The wind stays on the same side of the boat, so the sails stay where they are. Just steer and trim.',
    };
  }
  const throughTheWind = Math.abs(currentTwa) + Math.abs(targetTwa);
  if (Math.abs(throughTheWind - 180) < OPEN_MARGIN) {
    return {
      action: throughTheWind <= 180 ? 'tack' : 'gybe',
      open: true,
      upwind: false,
      targetTwa,
      reason: 'The wind has to change sides, and the turn is about the same size either way. Tacking is the safer choice. Gybing is quicker and keeps your speed, but the boom swings across with the wind in it.',
    };
  }
  if (throughTheWind <= 180) {
    return {
      action: 'tack',
      upwind: false,
      targetTwa,
      reason: 'The wind has to change sides, and the shorter turn takes the bow through the wind. That is a tack.',
    };
  }
  return {
    action: 'gybe',
    upwind: false,
    targetTwa,
    reason: 'The wind has to change sides, and the shorter turn takes the stern through the wind. That is a gybe.',
  };
}

/**
 * A route to the target: a straight line when the boat can point at it, or two
 * close-hauled legs with one tack when it is upwind. The first leg stays on the
 * current tack (currentTwa > 0 = starboard tack).
 */
export function suggestedRoute(from, to, windDir, currentTwa) {
  const start = { x: from.x, y: from.y };
  const end = { x: to.x, y: to.y };
  const targetTwa = signedTwa(bearingTo(from, to), windDir);
  if (Math.abs(targetTwa) >= NO_GO_HALF) return [start, end];

  const side = currentTwa >= 0 ? -1 : 1; // starboard tack sails to the left of the wind
  const h1 = (windDir + side * CLOSE_HAULED) * DEG;
  const h2 = (windDir - side * CLOSE_HAULED) * DEG;
  const d1 = { x: Math.sin(h1), y: Math.cos(h1) };
  const d2 = { x: Math.sin(h2), y: Math.cos(h2) };
  const rx = end.x - start.x;
  const ry = end.y - start.y;
  const det = d1.x * d2.y - d1.y * d2.x;
  const a = (rx * d2.y - ry * d2.x) / det;
  return [start, { x: start.x + d1.x * a, y: start.y + d1.y * a }, end];
}
