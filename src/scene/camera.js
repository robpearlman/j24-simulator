import * as THREE from 'three';
import { DEG, clamp, wrap180 } from '../rules/angles.js';

const FOLLOW_TAU = 0.5;

/**
 * A camera that stays behind and above the boat. Drag to look around; scroll or pinch to zoom.
 * The orbit angle is relative to the boat's heading, so it follows the boat through turns.
 */
export function createFollowCamera(camera, element) {
  let azimuth = 0; // degrees clockwise from directly behind the boat
  let elevation = 20;
  let distance = 21;
  let followHeading = null;
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  const look = new THREE.Vector3();
  const fingers = new Map(); // pointers down on the view, for pinching
  let pinch = 0;

  const spread = () => {
    const [a, b] = [...fingers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };

  element.addEventListener('pointerdown', (e) => {
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.size === 2) pinch = spread();
    dragging = fingers.size === 1;
    lastX = e.clientX;
    lastY = e.clientY;
    element.setPointerCapture(e.pointerId);
  });
  element.addEventListener('pointermove', (e) => {
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.size === 2) {
      // Two fingers: pinch to zoom.
      const now = spread();
      if (pinch > 0 && now > 0) distance = clamp(distance * (pinch / now), 6, 70);
      pinch = now;
      return;
    }
    if (!dragging) return;
    azimuth -= (e.clientX - lastX) * 0.3;
    elevation = clamp(elevation + (e.clientY - lastY) * 0.2, 4, 85);
    lastX = e.clientX;
    lastY = e.clientY;
  });
  const stop = (e) => {
    fingers.delete(e.pointerId);
    dragging = false;
  };
  element.addEventListener('pointerup', stop);
  element.addEventListener('pointercancel', stop);
  element.addEventListener('wheel', (e) => {
    e.preventDefault();
    distance = clamp(distance * Math.exp(e.deltaY * 0.001), 6, 70);
  }, { passive: false });

  /** target: scene position of the boat; headingDeg: the boat's heading. */
  function update(target, headingDeg, dt) {
    if (followHeading === null) followHeading = headingDeg;
    followHeading += wrap180(headingDeg - followHeading) * (1 - Math.exp(-dt / FOLLOW_TAU));

    const bearing = (followHeading + 180 + azimuth) * DEG;
    const flat = distance * Math.cos(elevation * DEG);
    camera.position.set(
      target.x + Math.sin(bearing) * flat,
      Math.max(0.6, 2.5 + distance * Math.sin(elevation * DEG)),
      target.z - Math.cos(bearing) * flat,
    );
    // Frames the boat between the top and bottom panels; looks lower when zoomed in.
    look.set(target.x, clamp(distance * 0.2, 1.2, 4.3), target.z);
    camera.lookAt(look);
  }

  /** Place the camera directly, for checking the model. */
  function set(view) {
    if (view.azimuth !== undefined) azimuth = view.azimuth;
    if (view.elevation !== undefined) elevation = view.elevation;
    if (view.distance !== undefined) distance = view.distance;
  }

  /** Snap back behind the boat, for the start of a new outing. */
  function reset() {
    azimuth = 0;
    elevation = 20;
    distance = 21;
    followHeading = null;
  }

  return { update, set, reset };
}
