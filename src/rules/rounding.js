import { wrap360, signedTwa } from './angles.js';
import { NO_GO_HALF, pointOfSail } from './pointsOfSail.js';
import { bearingTo } from './navigation.js';

// The rules of going round a course: crossing the start and finish lines,
// leaving each mark to port, and the turn that each rounding calls for.
// Points are { x: metres east, y: metres north }.

const CLOSE_HAULED = 45; // degrees off the wind when beating
const RAY_REACH = 400; // metres from the mark within which a rounding still counts

const cross = (ax, ay, bx, by) => ax * by - ay * bx;

function unit(x, y) {
  const length = Math.hypot(x, y);
  return length < 1e-9 ? null : { x: x / length, y: y / length };
}

/** Which side of the line a→b a point is on: 1 = left of it, -1 = right. */
export function lineSide(line, point) {
  const s = cross(line.b.x - line.a.x, line.b.y - line.a.y, point.x - line.a.x, point.y - line.a.y);
  return s >= 0 ? 1 : -1;
}

/**
 * Whether moving from prev to cur crossed the line through a and b.
 * Returns null, or { toSide (the side arrived on), between (passed between the
 * two ends), along (0 at a, 1 at b) }.
 */
export function lineCrossing(prev, cur, line) {
  const dx = line.b.x - line.a.x;
  const dy = line.b.y - line.a.y;
  const s0 = cross(dx, dy, prev.x - line.a.x, prev.y - line.a.y);
  const s1 = cross(dx, dy, cur.x - line.a.x, cur.y - line.a.y);
  if ((s0 >= 0) === (s1 >= 0)) return null;
  const t = s0 / (s0 - s1);
  const px = prev.x + (cur.x - prev.x) * t;
  const py = prev.y + (cur.y - prev.y) * t;
  const along = ((px - line.a.x) * dx + (py - line.a.y) * dy) / (dx * dx + dy * dy);
  return { toSide: s1 >= 0 ? 1 : -1, between: along >= 0 && along <= 1, along };
}

/**
 * The direction, from a mark, of the outside of the corner the course makes
 * there. A boat leaving the mark to port sweeps across this line anticlockwise.
 * from and to are the points the course comes from and goes on to.
 */
export function roundingRay(from, mark, to) {
  const i = unit(mark.x - from.x, mark.y - from.y);
  const o = unit(to.x - mark.x, to.y - mark.y);
  // Straight on: the outside is to the right, so the mark passes to port.
  return unit(i.x - o.x, i.y - o.y) ?? { x: i.y, y: -i.x };
}

/**
 * Whether moving from prev to cur took the boat round the mark.
 * 'rounded' = it swept across the outside of the corner anticlockwise, leaving
 * the mark to port. 'wrong-way' = it crossed clockwise, leaving it to starboard.
 */
export function roundingStep(prev, cur, mark, ray) {
  const ax = prev.x - mark.x;
  const ay = prev.y - mark.y;
  const bx = cur.x - mark.x;
  const by = cur.y - mark.y;
  const s0 = cross(ray.x, ray.y, ax, ay);
  const s1 = cross(ray.x, ray.y, bx, by);
  if ((s0 >= 0) === (s1 >= 0)) return null;
  const t = s0 / (s0 - s1);
  const out = (ax + (bx - ax) * t) * ray.x + (ay + (by - ay) * t) * ray.y;
  if (out <= 0 || out > RAY_REACH) return null;
  return s1 >= 0 ? 'rounded' : 'wrong-way';
}

const SUMMARY = {
  tack: 'tack round it',
  gybe: 'gybe round it',
  'bear away': 'bear away round it',
  'head up': 'head up round it',
};

const REASON = {
  tack: 'Turning left round the mark takes the bow through the wind, so this turn is a tack.',
  gybe: 'Turning left round the mark takes the stern through the wind, so this turn is a gybe.',
  'bear away': 'Bearing away means turning the bow away from the wind. Turning left round this mark does that, and the wind stays on the same side. Ease the sheets as you go. No tack or gybe.',
  'head up': 'Heading up means turning the bow toward the wind. Turning left round this mark does that, and the wind stays on the same side. Pull the sheets in as you go. No tack or gybe.',
};

/**
 * The turn that leaving a mark to port calls for, from the leg in and the leg
 * out. A leg that points into the no-go zone is sailed close-hauled: the plan
 * assumes arriving on starboard tack (the mark then lies ahead to port) and
 * leaving on whichever close-hauled course the left turn reaches first.
 * Returns { action: 'tack' | 'gybe' | 'neither', change: 'bear away' | 'head up',
 * upwindIn, upwindOut, exit (point of sail after the turn), summary, reason }.
 */
export function bestTurn({ from, mark, to, windDir }) {
  const legIn = bearingTo(from, mark);
  const legOut = bearingTo(mark, to);
  const upwindIn = Math.abs(signedTwa(legIn, windDir)) < NO_GO_HALF;
  const upwindOut = Math.abs(signedTwa(legOut, windDir)) < NO_GO_HALF;

  const headingIn = upwindIn ? wrap360(windDir - CLOSE_HAULED) : legIn;
  let headingOut = legOut;
  if (upwindOut) {
    const portTack = wrap360(windDir + CLOSE_HAULED);
    const starboardTack = wrap360(windDir - CLOSE_HAULED);
    headingOut = wrap360(headingIn - portTack) <= wrap360(headingIn - starboardTack) ? portTack : starboardTack;
  }

  // Leaving a mark to port is a left turn: the heading sweeps anticlockwise.
  const sweep = wrap360(headingIn - headingOut);
  const toBow = wrap360(headingIn - windDir); // sweep that puts the bow in the wind
  const toStern = wrap360(headingIn - windDir - 180); // sweep that puts the stern in the wind
  const tack = toBow > 0 && toBow < sweep;
  const gybe = toStern > 0 && toStern < sweep;

  const twaIn = Math.abs(signedTwa(headingIn, windDir));
  const twaOut = Math.abs(signedTwa(headingOut, windDir));
  const change = twaOut >= twaIn ? 'bear away' : 'head up';
  const action = tack ? 'tack' : gybe ? 'gybe' : 'neither';
  const key = action === 'neither' ? change : action;

  let reason = REASON[key];
  if (upwindIn) reason += ' Come in on starboard tack, so the mark is ahead on your port side.';
  if (upwindOut) reason += ' The next leg is upwind, so come up to close-hauled and tack your way there.';

  return {
    action,
    change,
    upwindIn,
    upwindOut,
    exit: pointOfSail(twaOut),
    summary: SUMMARY[key],
    reason,
  };
}
