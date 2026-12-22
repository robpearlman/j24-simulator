export const NO_GO_HALF = 40;
export const BY_THE_LEE_LIMIT = 10;
export const HEAD_TO_WIND_BAND = 2;

/** Point of sail name from the absolute true wind angle in degrees. */
export function pointOfSail(absTwa) {
  if (absTwa < NO_GO_HALF) return 'No-go zone';
  if (absTwa < 50) return 'Close-hauled';
  if (absTwa < 80) return 'Close reach';
  if (absTwa <= 100) return 'Beam reach';
  if (absTwa < 160) return 'Broad reach';
  return 'Run';
}

/** The tack is named for the side opposite the main boom. */
export function tackFromBoom(boomSide) {
  return boomSide === 'port' ? 'starboard' : 'port';
}

/** Leeward is the side away from the wind. signedTwa > 0 means wind over starboard. */
export function leewardSide(signedTwa) {
  return signedTwa >= 0 ? 'port' : 'starboard';
}

/**
 * Which side the boom should be on next. It follows the wind to leeward, but
 * stays put when head to wind and when slightly by the lee on a run.
 */
export function nextBoomSide(current, signedTwa) {
  const a = Math.abs(signedTwa);
  if (a < HEAD_TO_WIND_BAND) return current;
  if (a > 180 - BY_THE_LEE_LIMIT) return current;
  return leewardSide(signedTwa);
}
