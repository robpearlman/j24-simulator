// Conventions: heading 0 = north, clockwise. Wind direction = bearing the wind blows FROM.

export const DEG = Math.PI / 180;

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export const lerp = (a, b, t) => a + (b - a) * t;

export function wrap360(a) {
  return ((a % 360) + 360) % 360;
}

export function wrap180(a) {
  const m = wrap360(a);
  return m > 180 ? m - 360 : m;
}

/** Signed true wind angle in (-180, 180]. Positive = wind over the starboard side. */
export function signedTwa(heading, windDir) {
  return wrap180(windDir - heading);
}

export function absTwa(heading, windDir) {
  return Math.abs(signedTwa(heading, windDir));
}
