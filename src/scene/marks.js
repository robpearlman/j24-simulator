import * as THREE from 'three';
import { clamp, DEG } from '../rules/angles.js';
import { createLabel, sizeLabel } from './labels.js';

const NEXT = 0xff7a1a;
const LATER = 0xf2c230;
const DONE = 0x8d979d;
const SURFACE = 0.4; // height of the painted line and arrow above the flat sea
const ARROW_RADIUS = 9; // metres from the mark to the rounding arrow
const ARROW_HALF = 115; // degrees of arc each side of the outside of the corner

/** A buoy with a flag on a staff. Returns the materials that take the state colour. */
function makeBuoy(scale = 1) {
  const object = new THREE.Group();
  const body = new THREE.MeshStandardMaterial({ color: LATER, roughness: 0.55 });
  const white = new THREE.MeshStandardMaterial({ color: 0xf4f4f0, roughness: 0.6 });
  const flagMaterial = new THREE.MeshStandardMaterial({ color: LATER, roughness: 0.8, side: THREE.DoubleSide });

  const float = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.78, 1.7, 24), body);
  float.position.y = 0.55;
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), body);
  cap.position.y = 1.4;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.69, 0.26, 24), white);
  band.position.y = 0.75;
  const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.9, 8), white);
  staff.position.y = 2.75;
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.45), flagMaterial);
  flag.position.set(0.37, 3.45, 0);
  object.add(float, cap, band, staff, flag);
  object.scale.setScalar(scale);
  return { object, materials: [body, flagMaterial] };
}

/** The committee boat that marks the starboard end of a line: a small launch at anchor. */
function makeCommitteeBoat() {
  const object = new THREE.Group();
  const navy = new THREE.MeshStandardMaterial({ color: 0x1f3a5c, roughness: 0.5 });
  const white = new THREE.MeshStandardMaterial({ color: 0xf4f4f0, roughness: 0.6 });
  const orange = new THREE.MeshStandardMaterial({ color: NEXT, roughness: 0.8, side: THREE.DoubleSide });

  const hullGeometry = new THREE.BoxGeometry(2.6, 1.1, 7.5);
  const p = hullGeometry.attributes.position;
  for (let i = 0; i < p.count; i += 1) {
    if (p.getZ(i) < 0) p.setX(i, p.getX(i) * 0.3); // a pointed bow
    if (p.getY(i) < 0) p.setX(i, p.getX(i) * 0.8);
  }
  hullGeometry.computeVertexNormals();
  const hull = new THREE.Mesh(hullGeometry, navy);
  hull.position.y = 0.35;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.0, 2.6), white);
  cabin.position.set(0, 1.4, 0.7);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 4.6, 8), white);
  mast.position.set(0, 4.2, 0.7);
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.85), orange);
  flag.position.set(0.68, 6, 0.7);
  object.add(hull, cabin, mast, flag);
  return object;
}

const flat = (color, opacity) => new THREE.MeshBasicMaterial({
  color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide,
});

/** A flat strip on the water from a to b (course points: x east, y north). */
function makeStrip(a, b, width, material) {
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const nx = (-(b.y - a.y) / length) * width * 0.5;
  const ny = ((b.x - a.x) / length) * width * 0.5;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    a.x + nx, SURFACE, -(a.y + ny), a.x - nx, SURFACE, -(a.y - ny),
    b.x + nx, SURFACE, -(b.y + ny), b.x - nx, SURFACE, -(b.y - ny),
  ], 3));
  geometry.setIndex([0, 1, 2, 2, 1, 3]);
  return new THREE.Mesh(geometry, material);
}

/** A curved arrow on the water round a mark, anticlockwise: the way to leave it to port. */
function makeRoundingArrow(target) {
  const { mark, ray } = target;
  const centre = Math.atan2(ray.y, ray.x);
  const from = centre - ARROW_HALF * DEG;
  const to = centre + ARROW_HALF * DEG;
  const positions = [];
  const index = [];
  const at = (angle, radius) => [mark.x + Math.cos(angle) * radius, SURFACE, -(mark.y + Math.sin(angle) * radius)];
  const STEPS = 40;
  for (let i = 0; i <= STEPS; i += 1) {
    const angle = from + ((to - from) * i) / STEPS;
    positions.push(...at(angle, ARROW_RADIUS - 0.45), ...at(angle, ARROW_RADIUS + 0.45));
    if (i < STEPS) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
  }
  const head = positions.length / 3;
  positions.push(...at(to, ARROW_RADIUS - 1.5), ...at(to, ARROW_RADIUS + 1.5), ...at(to + 3.2 / ARROW_RADIUS, ARROW_RADIUS));
  index.push(head, head + 1, head + 2);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  return new THREE.Mesh(geometry, flat(NEXT, 0.9));
}

/**
 * Everything that marks out a course on the water: the committee boat and pin
 * at each end of the start and finish lines, the line between them, and the
 * buoys. The buoy to round next is orange under a tall beam of light with an
 * arrow round it; later ones are yellow and rounded ones grey.
 * Course positions are x = east, y = north; the scene uses z = -north.
 */
export function createMarks(scene, seaHeight) {
  let course = null;
  let floating = []; // { object, phase }: things that ride the waves
  let buoys = []; // { object, materials, label, lastUse }
  let lines = []; // { strip, targets: the targets that use this line }
  let labels = []; // { sprite, x, z, base }
  let owned = []; // everything added to the scene, for clearing
  let beam = null;
  let arrow = null;
  let arrowFor = null;

  const own = (object) => {
    scene.add(object);
    owned.push(object);
    return object;
  };

  function dispose(object) {
    scene.remove(object);
    object.traverse((o) => {
      o.geometry?.dispose();
      o.material?.map?.dispose();
      o.material?.dispose();
    });
  }

  function clear() {
    owned.forEach(dispose);
    if (arrow) dispose(arrow);
    course = null;
    floating = [];
    buoys = [];
    lines = [];
    labels = [];
    owned = [];
    beam = null;
    arrow = null;
    arrowFor = null;
  }

  function addLabel(text, x, z, base) {
    const sprite = own(createLabel(text));
    const entry = { sprite, x, z, base };
    labels.push(entry);
    return entry;
  }

  function addLine(line, text, targets) {
    const boat = own(makeCommitteeBoat());
    boat.position.set(line.a.x, 0, -line.a.y);
    boat.rotation.y = -course.wind.dir * DEG; // lying to its anchor, bow to the wind
    floating.push({ object: boat, phase: line.a.x });
    addLabel(text, line.a.x, -line.a.y, 7.2);

    const pin = makeBuoy(0.8);
    pin.materials.forEach((m) => m.color.setHex(NEXT));
    own(pin.object).position.set(line.b.x, 0, -line.b.y);
    floating.push({ object: pin.object, phase: line.b.y });
    addLabel('Pin', line.b.x, -line.b.y, 3.6);

    const strip = own(makeStrip(line.a, line.b, 0.8, flat(0xffffff, 0.3)));
    lines.push({ strip, targets });
  }

  function set(newCourse) {
    clear();
    if (!newCourse) return;
    course = newCourse;
    const [start] = course.targets;
    const finish = course.targets[course.targets.length - 1];
    if (course.sharedLine) {
      addLine(course.startLine, 'Start and finish', [start, finish]);
    } else {
      addLine(course.startLine, 'Start', [start]);
      addLine(course.finishLine, 'Finish', [finish]);
    }

    course.buoys.forEach((buoy, i) => {
      const { object, materials } = makeBuoy();
      own(object).position.set(buoy.x, 0, -buoy.y);
      floating.push({ object, phase: i * 1.7 });
      const label = addLabel(`${i + 1}  ${buoy.name}`, buoy.x, -buoy.y, 4.3);
      const lastUse = course.targets.reduce((last, t, k) => (t.buoy === i ? k : last), -1);
      buoys.push({ object, materials, label, lastUse });
    });

    beam = own(new THREE.Mesh(
      new THREE.CylinderGeometry(0.3, 0.3, 46, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xffd58a, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide,
      }),
    ));
  }

  /** state: { target (what is being sailed for, or null), targetIndex, showArrow }. */
  function update(time, { target, targetIndex, showArrow }, camera) {
    if (!course) return;

    for (const { object, phase } of floating) {
      const { x, z } = object.position;
      object.position.y = seaHeight(x, z);
      object.rotation.z = Math.sin(time * 1.3 + phase) * 0.07;
      object.rotation.x = Math.cos(time * 1.1 + phase) * 0.06;
    }

    buoys.forEach((buoy, i) => {
      const next = target?.buoy === i;
      const done = targetIndex > buoy.lastUse;
      const color = next ? NEXT : done ? DONE : LATER;
      buoy.materials.forEach((m) => m.color.setHex(color));
      buoy.label.sprite.material.opacity = done ? 0.45 : 1;
    });

    for (const line of lines) {
      line.strip.material.opacity = line.targets.includes(target) ? 0.85 : 0.25;
    }

    beam.visible = target?.type === 'mark';
    if (beam.visible) beam.position.set(target.mark.x, 27, -target.mark.y);

    const wanted = showArrow && target?.type === 'mark' ? target : null;
    if (wanted !== arrowFor) {
      if (arrow) dispose(arrow);
      arrow = wanted ? makeRoundingArrow(wanted) : null;
      if (arrow) scene.add(arrow);
      arrowFor = wanted;
    }

    // Keep the labels readable from far away.
    for (const { sprite, x, z, base } of labels) {
      const distance = Math.hypot(camera.position.x - x, camera.position.z - z);
      const height = clamp(distance * 0.028, 0.9, 14);
      sizeLabel(sprite, height);
      sprite.position.set(x, base + height * 0.6, z);
    }
  }

  return { set, update, clear };
}
