import * as THREE from 'three';
import { TRAVELLER, JIB_LEAD } from './j24.js';

/**
 * Where each part's dot sits on the model, keyed by the ids in src/data/parts.js.
 * Returns position(id, out), which fills out with the point in world space.
 */
export function createPartAnchors(j24) {
  const d = j24.dims;
  const box = new THREE.Box3();

  const at = (frame, x, y, z) => (out) => j24.frames[frame].localToWorld(out.set(x, y, z));
  const onSail = (sail, u, v) => (out) => {
    j24[sail].pointAt(u, v, out);
    return j24.frames[sail === 'main' ? 'boom' : 'jib'].localToWorld(out);
  };
  const centreOf = (name) => (out) => box.setFromObject(j24.parts.get(name)).getCenter(out);
  // Halfway along a rope from a point on a sail to its fitting on the deck.
  const tmp = new THREE.Vector3();
  const midway = (sailPoint, fitting) => (out) => {
    sailPoint.getWorldPosition(out);
    return out.lerp(j24.frames.heel.localToWorld(tmp.copy(fitting)), 0.5);
  };
  const along = (from, to, t) => (out) => j24.frames.heel.localToWorld(out.lerpVectors(from, to, t));

  const mastHead = new THREE.Vector3(0, d.MAST_TOP, d.MAST_Z + 0.06);
  const sternFitting = new THREE.Vector3(0, d.DECK + 0.04, d.HALF_LENGTH - 0.05);

  const anchors = {
    // Sails
    mainsail: onSail('main', 0.5, 0.42),
    jib: onSail('jib', 0.45, 0.38),
    head: onSail('main', 0.02, 0.97),
    'tack-corner': onSail('main', 0.03, 0),
    clew: onSail('main', 1, 0),
    luff: onSail('main', 0, 0.62),
    leech: onSail('main', 1, 0.5),
    foot: onSail('main', 0.4, 0),
    battens: onSail('main', 0.85, 0.7),
    telltales: onSail('jib', 0.18, 0.5),

    // Rig and ropes
    mast: at('heel', 0, d.MAST_BASE + 0.22 * (d.MAST_TOP - d.MAST_BASE), d.MAST_Z),
    boom: at('boom', 0, 0, d.BOOM_LENGTH * 0.72),
    spreaders: at('heel', 0.6, d.SPREADER_Y, d.MAST_Z + 0.12),
    forestay: along(d.forestayFoot, d.forestayTop, 0.965),
    backstay: along(mastHead, sternFitting, 0.6),
    shrouds: at('heel', -1.02, d.DECK + 2.3, d.MAST_Z + 0.14),
    'main-halyard': at('heel', 0.2, d.DECK + 0.37, -0.45),
    'jib-halyard': at('heel', -0.2, d.DECK + 0.37, -0.45),
    mainsheet: midway(j24.mainClew, TRAVELLER),
    'jib-sheets': midway(j24.jibClew, JIB_LEAD.starboard),
    vang: at('boom', 0, -0.3, 0.5),
    outhaul: at('boom', 0, -0.09, 1.5),
    cunningham: at('boom', 0, 0.45, 0.11),
    traveller: at('heel', -0.45, d.DECK + 0.22, d.MAST_Z + 2.6),
    winches: centreOf('Port winch'),
    cleats: at('heel', 0.95, d.DECK + 0.13, 1.32),
    windex: at('heel', 0, d.MAST_TOP + 0.22, d.MAST_Z),

    // Hull
    bow: at('heel', 0, d.DECK + 0.2, -d.HALF_LENGTH + 0.05),
    stern: at('heel', 0.45, d.DECK + 0.05, 3.25),
    transom: at('heel', -0.5, d.DECK - 0.3, d.HALF_LENGTH + 0.02),
    port: at('heel', -1.33, d.DECK + 0.02, 0.1),
    starboard: at('heel', 1.33, d.DECK + 0.02, 0.1),
    hull: at('heel', 0.9, 0.5, -1.9),
    keel: at('heel', 0, -0.8, 0.25),
    rudder: at('rudder', 0, -0.4, 0.2),
    tiller: at('rudder', 0, d.DECK + 0.22, -0.75),
    'tiller-extension': at('rudder', 0.2, d.DECK + 0.29, -1.85),
    cockpit: at('heel', -0.3, d.DECK + 0.08, 1.5),
    pulpit: at('heel', 0.36, d.DECK + 0.7, -3.2),
    lifelines: at('heel', -1.2, d.DECK + 0.6, 1.9),
  };

  return {
    has: (id) => id in anchors,
    position: (id, out) => anchors[id](out),
  };
}
