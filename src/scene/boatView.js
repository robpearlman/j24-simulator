import * as THREE from 'three';
import { DEG, clamp } from '../rules/angles.js';
import { setRod, TRAVELLER, JIB_LEAD, WINCH, TELLTALE_LINKS } from './j24.js';

const SWING_TAU = 0.25; // seconds for a sail to swing to its new angle
const MAIN_BELLY = 0.38; // metres of curve when full
const JIB_BELLY = 0.3;
const MAX_RUDDER_ANGLE = 30;
const TELLTALE_LENGTH = 0.6;
const TELLTALE_TAU = 0.35; // seconds for a telltale to change how it flies

/**
 * Applies the simulation's boat state to the 3D model each frame.
 * seaHeight(x, z) gives the water height so the boat rides the waves.
 */
export function createBoatView(j24, seaHeight) {
  let shownMain = 0;
  let shownJib = 0;
  let started = false;
  const p = new THREE.Vector3();
  const q = new THREE.Vector3();
  const mid = new THREE.Vector3();
  const along = new THREE.Vector3();
  const step = new THREE.Vector3();

  function update(boat, dt, time) {
    // Scene frame: +X east, -Z north.
    const x = boat.x;
    const z = -boat.y;
    j24.group.position.set(x, 0, z);
    j24.group.rotation.y = -boat.heading * DEG;

    // Ride the waves: rise with the water, and pitch and roll with its slope.
    const bowX = Math.sin(boat.heading * DEG);
    const bowZ = -Math.cos(boat.heading * DEG);
    const rise = seaHeight(x, z);
    const pitch = Math.atan2(seaHeight(x + bowX * 3, z + bowZ * 3) - seaHeight(x - bowX * 3, z - bowZ * 3), 6);
    const roll = Math.atan2(seaHeight(x - bowZ, z + bowX) - seaHeight(x + bowZ, z - bowX), 2);
    j24.heelGroup.position.y = rise * 0.8;
    j24.heelGroup.rotation.x = pitch * 0.7;
    // Positive heel leans to starboard (+X goes down).
    j24.heelGroup.rotation.z = -boat.heel * DEG + roll * 0.5;

    // Sails swing toward the angle the simulation gives. Positive = out to starboard.
    const mainTarget = boat.main.angle * (boat.boomSide === 'starboard' ? 1 : -1);
    const jibTarget = boat.jibSail.angle * (boat.jibSail.side === 'starboard' ? 1 : -1);
    const k = started ? 1 - Math.exp(-dt / SWING_TAU) : 1;
    started = true;
    shownMain += (mainTarget - shownMain) * k;
    shownJib += (jibTarget - shownJib) * k;
    j24.boomPivot.rotation.y = shownMain * DEG;
    j24.jibPivot.rotation.y = shownJib * DEG;

    // Sails belly to leeward, and flatten and flutter as they luff.
    // A backed jib is held to windward, so the wind bellies it back toward the mast.
    const mainSide = clamp(shownMain / 8, -1, 1);
    const jibSide = clamp(shownJib / 8, -1, 1) * (boat.jibSail.backed ? -1 : 1);
    j24.main.setShape(mainSide * MAIN_BELLY * (1 - 0.85 * boat.main.luff), boat.main.luff, time);
    j24.jib.setShape(jibSide * JIB_BELLY * (1 - 0.85 * boat.jibSail.luff), boat.jibSail.luff, time + 1.7);

    // The Windex tip points at where the felt wind comes from.
    j24.windex.arrow.rotation.y = -boat.apparent.angle * DEG;

    // Rudder blade swings to the side of the turn; the tiller goes the other way.
    j24.rudder.rotation.y = boat.rudder * MAX_RUDDER_ANGLE * DEG;

    // Telltales stream aft and ripple gently when the sail draws, lift and
    // thrash when it luffs, and hang and sway when it is stalled (too tight).
    const ease = dt > 0 ? 1 - Math.exp(-dt / TELLTALE_TAU) : 0;
    const link = TELLTALE_LENGTH / TELLTALE_LINKS;
    for (const t of j24.telltales) {
      const sail = t.sail === 'main' ? j24.main : j24.jib;
      const state = t.sail === 'main' ? boat.main : boat.jibSail;
      const stalled = state.luff === 0 && state.efficiency < 0.75;
      t.lift += (state.luff - t.lift) * ease;
      t.droop += ((stalled ? 1 : 0) - t.droop) * ease;

      const u0 = Math.min(t.u, 0.7);
      sail.pointAt(u0, t.v, q);
      sail.pointAt(u0 + 0.3, t.v, along);
      along.sub(q).normalize();
      sail.pointAt(t.u, t.v, q);

      const speed = 9 + 13 * t.lift - 5 * t.droop;
      for (let i = 0; i < TELLTALE_LINKS; i += 1) {
        // The ripple travels down the ribbon and grows toward its free end.
        const reach = (i + 1) / TELLTALE_LINKS;
        const wave = time * speed - i * 1.15 + t.phase;
        const sway = (0.16 + 0.9 * t.lift + 0.25 * t.droop) * reach;
        step.copy(along);
        step.x += Math.sin(wave) * sway;
        step.y += Math.sin(wave * 1.31 + 1.7) * sway * 0.7 + 0.7 * t.lift * reach - 1.5 * t.droop * reach;
        step.normalize().multiplyScalar(link);
        p.copy(q).add(step);
        setRod(t.links[i], q, p);
        q.copy(p);
      }
    }

    // Sheets run from the sails to the boat.
    j24.group.updateMatrixWorld(true);
    j24.mainClew.getWorldPosition(p);
    j24.heelGroup.worldToLocal(p);
    setRod(j24.sheets.main, p, TRAVELLER);

    j24.jibClew.getWorldPosition(p);
    j24.heelGroup.worldToLocal(p);
    for (const side of ['port', 'starboard']) {
      const sheet = boat.jib[side];
      const slack = !sheet.onWinch || sheet.value < 0.1;
      const [a, b, c] = j24.sheets[side].children;
      mid.lerpVectors(p, JIB_LEAD[side], 0.5);
      if (slack) mid.y = Math.max(mid.y - 0.45, JIB_LEAD[side].y + 0.05);
      setRod(a, p, mid);
      setRod(b, mid, JIB_LEAD[side]);
      setRod(c, JIB_LEAD[side], WINCH[side]);
    }
  }

  return { update };
}
