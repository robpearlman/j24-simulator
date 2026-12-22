import { DEG } from './angles.js';

/**
 * The wind felt on the moving boat. Angles are signed degrees off the bow,
 * positive to starboard, naming where the wind comes FROM. Speeds in knots.
 */
export function apparentWind(signedTwa, windSpeed, boatSpeed) {
  const fromStarboard = windSpeed * Math.sin(signedTwa * DEG);
  const fromAhead = windSpeed * Math.cos(signedTwa * DEG) + boatSpeed;
  return {
    angle: Math.atan2(fromStarboard, fromAhead) / DEG,
    speed: Math.hypot(fromStarboard, fromAhead),
  };
}
