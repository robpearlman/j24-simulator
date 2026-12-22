import { wrap360 } from '../rules/angles.js';

const MAX_SHIFT = 15; // degrees either side of the base direction
const MAX_GUST = 0.25; // fraction of the base speed

/**
 * Wind. dir = bearing the wind blows FROM, speed in knots.
 * A variable wind shifts and gusts around its base values.
 */
export function createWind({ dir = 0, speed = 12, variable = false } = {}) {
  return { dir, speed, baseDir: dir, baseSpeed: speed, variable, time: 0 };
}

export function stepWind(wind, dt) {
  if (!wind.variable) return;
  wind.time += dt;
  const t = wind.time;
  // Slow swings with a quicker wobble on top; each pair of weights adds up to one.
  // Both start from nothing, so an outing begins in the base wind.
  const shift = 0.65 * Math.sin(t / 19) + 0.35 * Math.sin(t / 6.1);
  const gust = 0.6 * Math.sin(t / 8.7) + 0.4 * Math.sin(t / 2.9);
  wind.dir = wrap360(wind.baseDir + MAX_SHIFT * shift);
  wind.speed = wind.baseSpeed * (1 + MAX_GUST * gust);
}
