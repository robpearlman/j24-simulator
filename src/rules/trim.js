import { clamp, lerp } from './angles.js';

// Sail angles are degrees off the boat's centreline. Sheets run 0 (eased) to 1 (in).
export const MAIN_MIN = 5;
export const MAIN_MAX = 80;
export const JIB_MIN = 10;
export const JIB_MAX = 85;

/** A windward jib sheet pulled in past this holds the jib aback. Below it, it is only slack taken up. */
export const BACK_THRESHOLD = 0.3;

const LUFF_BAND = 12; // degrees of angle to the wind below which the sail starts to flap
const TOL_EASED = 14;
const TOL_TIGHT_UPWIND = 24;
const TOL_TIGHT_REACH = 10;
const EFFICIENCY_FLOOR = 0.15;

/** The furthest out a sheet lets its sail go. */
export function sheetLimit(sheet, min, max) {
  return lerp(max, min, clamp(sheet, 0, 1));
}

/** Best sail angle is about half the true wind angle. */
export function optimalAngle(absTwa, min, max) {
  return clamp(absTwa / 2, min, max);
}

export function optimalSheet(absTwa, min, max) {
  return (max - optimalAngle(absTwa, min, max)) / (max - min);
}

/** The wind pushes the sail out to the sheet limit, but never past the wind itself. */
export function sailAngle(limit, absTwa) {
  return Math.min(limit, absTwa);
}

/** 0 = drawing, 1 = streaming like a flag. */
export function luffAmount(angle, absTwa) {
  return clamp(1 - (absTwa - angle) / LUFF_BAND, 0, 1);
}

/** 1 at the best angle. Too far out luffs; too far in stalls, worse on a reach. */
export function trimEfficiency(angle, absTwa, min, max) {
  const err = angle - optimalAngle(absTwa, min, max);
  let tol = TOL_EASED;
  if (err < 0) {
    const reachiness = clamp((absTwa - 50) / 70, 0, 1);
    tol = lerp(TOL_TIGHT_UPWIND, TOL_TIGHT_REACH, reachiness);
  }
  const x = Math.abs(err) / tol;
  return Math.max(EFFICIENCY_FLOOR, Math.exp(-0.5 * x * x));
}

/**
 * Where the jib sits given both sheets. Each sheet is { onWinch, value }.
 * A sheet that is off its winch runs free and holds nothing.
 */
export function jibState(absTwa, leewardSheet, windwardSheet) {
  const leeHold = leewardSheet.onWinch ? leewardSheet.value : 0;
  const windHold = windwardSheet.onWinch ? windwardSheet.value : 0;

  if (windHold > BACK_THRESHOLD && windHold > leeHold) {
    return {
      side: 'windward',
      backed: true,
      angle: sheetLimit(windHold, JIB_MIN, JIB_MAX),
      luff: 0,
      efficiency: 0,
    };
  }

  const limit = leewardSheet.onWinch ? sheetLimit(leewardSheet.value, JIB_MIN, JIB_MAX) : JIB_MAX;
  const angle = sailAngle(limit, absTwa);
  return {
    side: 'leeward',
    backed: false,
    angle,
    luff: luffAmount(angle, absTwa),
    efficiency: trimEfficiency(angle, absTwa, JIB_MIN, JIB_MAX),
  };
}
