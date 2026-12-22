import { NO_GO_HALF } from './pointsOfSail.js';

const STOPPED = 0.5; // knots: slower than this in the no-go zone is "in irons"
const TILLER_OVER = 0.3; // how far the tiller has to be pushed to count

const other = (side) => (side === 'port' ? 'starboard' : 'port');

/** In irons: pointing into the no-go zone with no way on, so the sails cannot drive and the rudder has no grip. */
export function inIrons(boat) {
  return boat.absTwa < NO_GO_HALF && boat.speed < STOPPED;
}

/**
 * Coaching for getting out of irons, one step at a time, or null when there is
 * nothing to say. The way out: back the jib (let the leeward sheet go and sheet
 * it in on the windward side) so the wind pushes the bow round, and push the tiller to the side the bow
 * should go, because the boat is drifting backwards and, going backwards, the
 * bow follows the tiller. Once clear of the no-go zone, swap the jib back.
 * boat.twa > 0 means the wind is over the starboard side; boat.rudder is +1
 * with the tiller pushed fully to port.
 */
export function ironsAdvice(boat) {
  const windward = boat.twa >= 0 ? 'starboard' : 'port';
  const leeward = other(windward);
  const { backed } = boat.jibSail;

  if (!inIrons(boat)) {
    return backed
      ? `The jib is still backed. Let the ${windward} jib sheet go, pull in the ${leeward} one, straighten the tiller and trim to sail on.`
      : null;
  }
  if (!backed) {
    return `In irons: stopped, pointing into the wind. Back the jib: take the ${leeward} jib sheet off its winch, then put the ${windward} one on and pull it in. The wind then pushes on the jib and turns the bow to ${leeward}.`;
  }
  const tillerSide = boat.rudder > TILLER_OVER ? 'port' : boat.rudder < -TILLER_OVER ? 'starboard' : null;
  if (tillerSide !== leeward) {
    return `Jib backed: the wind on it is pushing the bow to ${leeward}. Now push the tiller to ${leeward} too. You are drifting backwards, and going backwards the bow follows the tiller.`;
  }
  return `Hold the backed jib and the tiller to ${leeward} until the bow is clear of the no-go zone. Then let the ${windward} jib sheet go and pull in the ${leeward} one.`;
}
