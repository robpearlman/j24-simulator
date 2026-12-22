import { clamp } from './angles.js';

// Approximate J/24 boat speed in knots at 12 knots of true wind, jib and main only.
// [absolute true wind angle, knots]
const POLAR = [
  [0, 0], [30, 0], [40, 4.6], [45, 5.2], [60, 5.9],
  [90, 6.4], [120, 6.5], [150, 5.6], [180, 4.9],
];

export const REFERENCE_WIND = 12;

export function polarSpeed(absTwa) {
  const t = clamp(absTwa, 0, 180);
  for (let i = 1; i < POLAR.length; i += 1) {
    const [b, vb] = POLAR[i];
    if (t <= b) {
      const [a, va] = POLAR[i - 1];
      return va + (vb - va) * ((t - a) / (b - a));
    }
  }
  return POLAR[POLAR.length - 1][1];
}

export function windFactor(windSpeed) {
  return clamp(Math.pow(windSpeed / REFERENCE_WIND, 0.7), 0.3, 1.25);
}

export function targetSpeed(absTwa, windSpeed, efficiency) {
  return polarSpeed(absTwa) * windFactor(windSpeed) * efficiency;
}
