import { DEG, clamp, wrap360, signedTwa } from '../rules/angles.js';
import {
  NO_GO_HALF, pointOfSail, tackFromBoom, leewardSide, nextBoomSide,
} from '../rules/pointsOfSail.js';
import { targetSpeed, REFERENCE_WIND } from '../rules/speed.js';
import {
  MAIN_MIN, MAIN_MAX, JIB_MIN, JIB_MAX,
  sheetLimit, sailAngle, luffAmount, trimEfficiency, optimalSheet, jibState,
} from '../rules/trim.js';
import { apparentWind } from '../rules/apparentWind.js';

const KNOTS_TO_MS = 0.514;
const MAX_TURN_RATE = 35; // degrees per second at full rudder and full authority
const MIN_STEERAGE = 0.3; // knots
const FULL_AUTHORITY = 3; // knots
const BACKED_JIB_TURN = 8; // degrees per second
const ACCEL_TAU = 4; // seconds
const DECEL_TAU = 2.5;
const STERNWAY_MAX = -0.5; // knots
const MAX_HEEL = 22; // degrees close-hauled in the reference wind
const HEEL_LIMIT = 35;
const HEEL_SLOW_FROM = 28;
const HEEL_TAU = 0.8;
const MAIN_WEIGHT = 0.6;
const JIB_WEIGHT = 0.4;
/** Gybing with the mainsheet eased past this lets the boom slam across. */
export const CRASH_GYBE_SHEET = 0.6;
const CRASH_SPEED_KEPT = 0.6;
const FORGIVING_SPEED_KEPT = 0.9;
const ROUND_UP_TIME = 1.2; // seconds
const ROUND_UP_RATE = 24; // degrees per second toward the wind

const other = (side) => (side === 'port' ? 'starboard' : 'port');

export function createBoat(overrides = {}) {
  const boat = {
    x: 0, // metres east
    y: 0, // metres north
    heading: 0,
    speed: 0, // knots, negative when drifting backwards
    rudder: 0, // -1 turn to port .. +1 turn to starboard
    mainSheet: 0.5,
    jib: {
      port: { onWinch: true, value: 0.5 },
      starboard: { onWinch: false, value: 0 },
    },
    boomSide: 'port',
    heel: 0, // degrees, positive = leaning to starboard
    roundUp: 0, // seconds left of swinging toward the wind after a crash gybe
    forgiving: false, // soften the results of mistakes
    // Derived each step:
    twa: 0,
    absTwa: 0,
    tack: 'starboard',
    pointOfSail: 'No-go zone',
    main: { angle: 0, luff: 0, efficiency: 0, optimalSheet: 0 },
    jibSail: { side: 'port', angle: 0, luff: 0, efficiency: 0, backed: false, optimalSheet: 0 },
    efficiency: 0,
    apparent: { angle: 0, speed: 0 },
    ...overrides,
  };
  boat.tack = tackFromBoom(boat.boomSide);
  return boat;
}

/** Pull in (positive) or ease (negative) a sheet. Only works while it is on its winch. */
export function pullSheet(sheet, amount) {
  if (!sheet.onWinch) return;
  sheet.value = clamp(sheet.value + amount, 0, 1);
}

/** Put a sheet on its winch, or take it off so it runs free. */
export function toggleWinch(sheet) {
  sheet.onWinch = !sheet.onWinch;
  if (!sheet.onWinch) sheet.value = 0;
}

export function steerAuthority(speed) {
  const a = clamp((Math.abs(speed) - MIN_STEERAGE) / (FULL_AUTHORITY - MIN_STEERAGE), 0, 1);
  return Math.sqrt(a);
}

function deriveSails(boat, twa) {
  const a = Math.abs(twa);
  const lee = leewardSide(twa);

  const mainAngle = sailAngle(sheetLimit(boat.mainSheet, MAIN_MIN, MAIN_MAX), a);
  const main = {
    angle: mainAngle,
    luff: luffAmount(mainAngle, a),
    efficiency: trimEfficiency(mainAngle, a, MAIN_MIN, MAIN_MAX),
    optimalSheet: optimalSheet(a, MAIN_MIN, MAIN_MAX),
  };

  const j = jibState(a, boat.jib[lee], boat.jib[other(lee)]);
  const jibSail = {
    side: j.side === 'leeward' ? lee : other(lee),
    angle: j.angle,
    luff: j.luff,
    efficiency: j.efficiency,
    backed: j.backed,
    optimalSheet: optimalSheet(a, JIB_MIN, JIB_MAX),
  };

  return { main, jibSail, efficiency: MAIN_WEIGHT * main.efficiency + JIB_WEIGHT * jibSail.efficiency };
}

/** Advance the boat by dt seconds. Returns the events that happened. */
export function stepBoat(boat, wind, dt) {
  const events = [];

  // Steering. The rudder works in reverse when the boat is going backwards.
  let twa = signedTwa(boat.heading, wind.dir);
  let turn = boat.rudder * MAX_TURN_RATE * steerAuthority(boat.speed) * (boat.speed < 0 ? -1 : 1);
  if (deriveSails(boat, twa).jibSail.backed) {
    // A backed jib pushes the bow away from the wind.
    turn -= (twa >= 0 ? 1 : -1) * BACKED_JIB_TURN;
  }
  if (boat.roundUp > 0) {
    // After a crash gybe the boat swings toward the wind whatever the rudder does.
    turn += (twa >= 0 ? 1 : -1) * ROUND_UP_RATE;
    boat.roundUp = Math.max(0, boat.roundUp - dt);
  }
  boat.heading = wrap360(boat.heading + turn * dt);

  twa = signedTwa(boat.heading, wind.dir);
  const a = Math.abs(twa);

  // Boom side and tack.
  const boomSide = nextBoomSide(boat.boomSide, twa);
  if (boomSide !== boat.boomSide) {
    boat.boomSide = boomSide;
    const event = { type: a < 90 ? 'tack' : 'gybe', tack: tackFromBoom(boomSide) };
    if (event.type === 'gybe' && boat.mainSheet < CRASH_GYBE_SHEET) {
      event.crash = true;
      boat.speed *= boat.forgiving ? FORGIVING_SPEED_KEPT : CRASH_SPEED_KEPT;
      boat.roundUp = boat.forgiving ? 0 : ROUND_UP_TIME;
    }
    events.push(event);
  }

  const sails = deriveSails(boat, twa);

  // Speed eases toward its target; too much heel slows the boat.
  const heelMag = Math.abs(boat.heel);
  const heelFactor = heelMag > HEEL_SLOW_FROM ? 1 - (heelMag - HEEL_SLOW_FROM) / 40 : 1;
  let target = targetSpeed(a, wind.speed, sails.efficiency) * heelFactor;
  if (a < NO_GO_HALF && boat.speed < 0.3) {
    target = STERNWAY_MAX * (1 - a / NO_GO_HALF);
  }
  const tau = target > boat.speed ? ACCEL_TAU : DECEL_TAU;
  boat.speed += (target - boat.speed) * (1 - Math.exp(-dt / tau));

  // Position.
  const metres = boat.speed * KNOTS_TO_MS * dt;
  boat.x += Math.sin(boat.heading * DEG) * metres;
  boat.y += Math.cos(boat.heading * DEG) * metres;

  // Heel, to leeward.
  const closeness = clamp((150 - a) / 110, 0, 1);
  const heelSize = Math.min(
    HEEL_LIMIT,
    MAX_HEEL * closeness * sails.main.efficiency * (wind.speed / REFERENCE_WIND) ** 2,
  );
  const heelTarget = leewardSide(twa) === 'starboard' ? heelSize : -heelSize;
  boat.heel += (heelTarget - boat.heel) * (1 - Math.exp(-dt / HEEL_TAU));

  // Derived state for the scene, interface and (later) quizzes.
  boat.twa = twa;
  boat.absTwa = a;
  boat.tack = tackFromBoom(boat.boomSide);
  boat.pointOfSail = pointOfSail(a);
  boat.main = sails.main;
  boat.jibSail = sails.jibSail;
  boat.efficiency = sails.efficiency;
  boat.apparent = apparentWind(twa, wind.speed, Math.max(0, boat.speed));

  return events;
}
