import * as THREE from 'three';
import { createSail } from './sails.js';

// The J/24 built from its dimensions, in metres.
// Local frame: bow is -Z, starboard is +X, the waterline is y = 0.
const HALF_LENGTH = 3.66; // 7.32 overall
const MAX_HALF_BEAM = 1.355; // 2.71 beam
export const DECK = 0.82;
export const TELLTALE_LINKS = 6;
const MAST_Z = -0.75;
const MAST_BASE = DECK + 0.3;
const MAST_TOP = DECK + 9.3;
const BOOM_Y = DECK + 0.95;
const BOOM_LENGTH = 2.97;
const HOUNDS_Y = DECK + 8.1; // where the forestay meets the mast
const SPREADER_Y = DECK + 4.6;

export const TRAVELLER = new THREE.Vector3(0, DECK + 0.22, MAST_Z + 2.6);
export const JIB_LEAD = {
  port: new THREE.Vector3(-0.8, DECK + 0.06, 0.3),
  starboard: new THREE.Vector3(0.8, DECK + 0.06, 0.3),
};
export const WINCH = {
  port: new THREE.Vector3(-0.95, DECK + 0.24, 1.0),
  starboard: new THREE.Vector3(0.95, DECK + 0.24, 1.0),
};

const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);

const UNIT_ROD = new THREE.CylinderGeometry(1, 1, 1, 8);
const UP = new THREE.Vector3(0, 1, 0);
const span = new THREE.Vector3();

/** Stretch a unit rod between two points. */
export function setRod(mesh, from, to) {
  span.subVectors(to, from);
  const length = Math.max(span.length(), 1e-6);
  mesh.position.copy(from).addScaledVector(span, 0.5);
  mesh.quaternion.setFromUnitVectors(UP, span.divideScalar(length));
  mesh.scale.set(mesh.userData.radius, length, mesh.userData.radius);
}

function rod(from, to, radius, material) {
  const mesh = new THREE.Mesh(UNIT_ROD, material);
  mesh.userData.radius = radius;
  setRod(mesh, from, to);
  return mesh;
}

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

// Hull shape along its length, t = 0 at the bow and 1 at the transom.
function halfBeam(t) {
  if (t <= 0.55) return 0.03 + (MAX_HALF_BEAM - 0.03) * Math.pow(Math.sin((Math.PI / 2) * (t / 0.55)), 0.8);
  return MAX_HALF_BEAM - 0.33 * Math.pow((t - 0.55) / 0.45, 1.7);
}
function sheer(t) {
  return DECK + 0.16 * (1 - t) * (1 - t) + 0.02 * t;
}
function bottom(t) {
  if (t < 0.12) return lerp(sheer(0) - 0.25, -0.05, Math.pow(t / 0.12, 0.7));
  if (t < 0.5) return lerp(-0.05, -0.36, smooth((t - 0.12) / 0.38));
  return lerp(-0.36, 0.12, Math.pow((t - 0.5) / 0.5, 1.8));
}
const stationZ = (t) => lerp(-HALF_LENGTH, HALF_LENGTH, t);

function buildHull() {
  const STATIONS = 24;
  const M = 10; // points from keel to deck edge on each side
  const ring = 2 * M + 1;
  const positions = [];
  const colors = [];
  const white = new THREE.Color(0xf4f4f0);
  const antifoul = new THREE.Color(0x1d3557);

  for (let i = 0; i <= STATIONS; i += 1) {
    const t = i / STATIONS;
    const hb = halfBeam(t);
    const top = sheer(t);
    const low = bottom(t);
    for (let k = -M; k <= M; k += 1) {
      const angle = (Math.abs(k) / M) * (Math.PI / 2);
      const x = Math.sign(k) * hb * Math.pow(Math.sin(angle), 0.7);
      const y = lerp(low, top, 1 - Math.pow(Math.cos(angle), 1.5));
      positions.push(x, y, stationZ(t));
      const c = y < 0.06 ? antifoul : white;
      colors.push(c.r, c.g, c.b);
    }
  }
  const index = [];
  for (let i = 0; i < STATIONS; i += 1) {
    for (let k = 0; k < ring - 1; k += 1) {
      const p = i * ring + k;
      index.push(p, p + ring, p + 1, p + 1, p + ring, p + ring + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const hull = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.35 }),
  );

  // Deck: a strip with a slight crown.
  const deckPositions = [];
  const deckIndex = [];
  for (let i = 0; i <= STATIONS; i += 1) {
    const t = i / STATIONS;
    const hb = halfBeam(t);
    const y = sheer(t);
    deckPositions.push(-hb, y, stationZ(t), 0, y + 0.05, stationZ(t), hb, y, stationZ(t));
    if (i < STATIONS) {
      const p = i * 3;
      deckIndex.push(p, p + 1, p + 3, p + 1, p + 4, p + 3, p + 1, p + 2, p + 4, p + 2, p + 5, p + 4);
    }
  }
  const deckGeometry = new THREE.BufferGeometry();
  deckGeometry.setAttribute('position', new THREE.Float32BufferAttribute(deckPositions, 3));
  deckGeometry.setIndex(deckIndex);
  deckGeometry.computeVertexNormals();
  const deck = new THREE.Mesh(
    deckGeometry,
    new THREE.MeshStandardMaterial({ color: 0xdcdcd6, side: THREE.DoubleSide, roughness: 0.8 }),
  );
  // Transom: a flat, solid panel closing the stern.
  // The fan starts from the top of the deck's crown, so it covers the whole stern.
  const transomPositions = [0, sheer(1) + 0.05, HALF_LENGTH];
  const transomIndex = [];
  for (let k = 0; k < ring; k += 1) {
    const p = (STATIONS * ring + k) * 3;
    transomPositions.push(positions[p], positions[p + 1], HALF_LENGTH);
    if (k < ring - 1) transomIndex.push(0, k + 1, k + 2);
  }
  const transomGeometry = new THREE.BufferGeometry();
  transomGeometry.setAttribute('position', new THREE.Float32BufferAttribute(transomPositions, 3));
  transomGeometry.setIndex(transomIndex);
  transomGeometry.computeVertexNormals();
  const transom = new THREE.Mesh(
    transomGeometry,
    new THREE.MeshStandardMaterial({ color: 0xf4f4f0, side: THREE.DoubleSide, roughness: 0.35 }),
  );
  return { hull, deck, transom };
}

/** A flat foil (keel or rudder) from an outline given as [z, y] points. */
function foil(outline, thickness, material) {
  const shape = new THREE.Shape(outline.map(([z, y]) => new THREE.Vector2(z, y)));
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  geometry.rotateY(-Math.PI / 2); // shape x becomes boat z
  geometry.translate(thickness / 2, 0, 0);
  return new THREE.Mesh(geometry, material);
}

export function createJ24() {
  const group = new THREE.Group();
  const heelGroup = new THREE.Group();
  group.add(heelGroup);
  const parts = new Map();
  const add = (name, object, parent = heelGroup) => {
    object.name = name;
    parent.add(object);
    parts.set(name, object);
    return object;
  };

  const alloy = new THREE.MeshStandardMaterial({ color: 0xb9bec4, roughness: 0.4, metalness: 0.6 });
  const wire = new THREE.MeshStandardMaterial({ color: 0x6f757c, roughness: 0.5, metalness: 0.5 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2b3a44, roughness: 0.7 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x9a6a3a, roughness: 0.6 });
  const gelcoat = new THREE.MeshStandardMaterial({ color: 0xf1f1ec, roughness: 0.5 });

  // Hull, deck, cabin, cockpit.
  const { hull, deck, transom } = buildHull();
  add('Hull', hull);
  add('Deck', deck);
  add('Transom', transom);

  const cabinGeometry = new THREE.BoxGeometry(1.55, 0.3, 2.7);
  const cabinPos = cabinGeometry.attributes.position;
  for (let i = 0; i < cabinPos.count; i += 1) {
    if (cabinPos.getZ(i) < 0) cabinPos.setX(i, cabinPos.getX(i) * 0.62);
    if (cabinPos.getY(i) > 0) cabinPos.setX(i, cabinPos.getX(i) * 0.9);
  }
  cabinGeometry.computeVertexNormals();
  const cabin = add('Cabin', new THREE.Mesh(cabinGeometry, gelcoat));
  cabin.position.set(0, DECK + 0.17, -0.75);

  // Cockpit: a well with raised coamings, ending well short of the stern so the
  // aft deck and transom stay solid.
  const cockpit = add('Cockpit', new THREE.Group());
  const sole = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.03, 1.95), dark);
  sole.position.set(0, DECK + 0.05, 1.85);
  cockpit.add(sole);
  for (const side of [-1, 1]) {
    const coaming = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.2, 2.05), gelcoat);
    coaming.position.set(side * 0.6, DECK + 0.1, 1.85);
    cockpit.add(coaming);
  }
  for (const z of [0.85, 2.85]) {
    const end = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.2, 0.1), gelcoat);
    end.position.set(0, DECK + 0.1, z);
    cockpit.add(end);
  }
  const traveller = add('Traveller', new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.05, 0.06), alloy));
  traveller.position.set(0, DECK + 0.2, MAST_Z + 2.6);

  // Keel and rudder.
  add('Keel', foil([[-0.95, -0.25], [0.55, -0.25], [0.8, -1.22], [0.05, -1.22]], 0.14, dark));

  const rudderGroup = new THREE.Group();
  rudderGroup.position.set(0, 0, HALF_LENGTH + 0.03);
  heelGroup.add(rudderGroup);
  add('Rudder', foil([[0, 0.8], [0.27, 0.8], [0.36, -0.95], [0.06, -0.95]], 0.05, gelcoat), rudderGroup);
  const tiller = add('Tiller', new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 1.45), wood), rudderGroup);
  tiller.position.set(0, DECK + 0.2, -0.7);
  add(
    'Tiller extension',
    rod(v3(0, DECK + 0.23, -1.4), v3(0.25, DECK + 0.3, -2.0), 0.014, dark),
    rudderGroup,
  );

  // Mast, boom and standing rigging.
  add('Mast', rod(v3(0, MAST_BASE, MAST_Z), v3(0, MAST_TOP, MAST_Z), 0.06, alloy));
  add('Spreaders', rod(v3(-0.78, SPREADER_Y, MAST_Z + 0.12), v3(0.78, SPREADER_Y, MAST_Z + 0.12), 0.02, alloy));

  const forestayFoot = v3(0, sheer(0) + 0.03, -HALF_LENGTH + 0.08);
  const forestayTop = v3(0, HOUNDS_Y, MAST_Z - 0.06);
  add('Forestay', rod(forestayFoot, forestayTop, 0.008, wire));
  add('Backstay', rod(v3(0, MAST_TOP, MAST_Z + 0.06), v3(0, sheer(1) + 0.02, HALF_LENGTH - 0.05), 0.008, wire));

  const shrouds = add('Shrouds', new THREE.Group());
  for (const side of [-1, 1]) {
    const chainplate = v3(side * 1.25, sheer(0.42), MAST_Z + 0.15);
    const tip = v3(side * 0.78, SPREADER_Y, MAST_Z + 0.12);
    shrouds.add(rod(chainplate, tip, 0.007, wire));
    shrouds.add(rod(tip, v3(side * 0.06, HOUNDS_Y, MAST_Z), 0.007, wire));
    shrouds.add(rod(v3(side * 1.22, sheer(0.42), MAST_Z + 0.3), v3(side * 0.06, SPREADER_Y - 0.15, MAST_Z), 0.007, wire));
  }

  // Pulpit and lifelines.
  const pulpitCurve = new THREE.CatmullRomCurve3([
    v3(-0.62, DECK + 0.62, -2.55), v3(-0.36, DECK + 0.7, -3.2), v3(0, DECK + 0.74, -3.58),
    v3(0.36, DECK + 0.7, -3.2), v3(0.62, DECK + 0.62, -2.55),
  ]);
  const pulpit = add('Pulpit', new THREE.Group());
  pulpit.add(new THREE.Mesh(new THREE.TubeGeometry(pulpitCurve, 24, 0.016, 6), alloy));
  for (const side of [-1, 1]) {
    pulpit.add(rod(v3(side * 0.62, sheer(0.15), -2.55), v3(side * 0.62, DECK + 0.62, -2.55), 0.014, alloy));
    pulpit.add(rod(v3(side * 0.3, sheer(0.06), -3.2), v3(side * 0.36, DECK + 0.7, -3.2), 0.014, alloy));
  }
  const sternCurve = new THREE.CatmullRomCurve3([
    v3(-1.02, DECK + 0.6, 2.75), v3(-0.92, DECK + 0.62, 3.4), v3(0, DECK + 0.62, 3.6),
    v3(0.92, DECK + 0.62, 3.4), v3(1.02, DECK + 0.6, 2.75),
  ]);
  const sternRail = add('Stern rail', new THREE.Group());
  sternRail.add(new THREE.Mesh(new THREE.TubeGeometry(sternCurve, 24, 0.016, 6), alloy));
  for (const side of [-1, 1]) {
    sternRail.add(rod(v3(side * 1.02, sheer(0.88), 2.75), v3(side * 1.02, DECK + 0.6, 2.75), 0.014, alloy));
    sternRail.add(rod(v3(side * 0.9, sheer(0.97), 3.4), v3(side * 0.92, DECK + 0.62, 3.4), 0.014, alloy));
  }
  const lifelines = add('Lifelines', new THREE.Group());
  for (const side of [-1, 1]) {
    const posts = [0.15, 0.4, 0.65, 0.876].map((t) => v3(side * (halfBeam(t) - 0.06), sheer(t), stationZ(t)));
    posts.forEach((foot, i) => {
      const top = foot.clone().setY(DECK + 0.6);
      if (i > 0) lifelines.add(rod(foot, top, 0.012, alloy));
      if (i < posts.length - 1) {
        lifelines.add(rod(top, posts[i + 1].clone().setY(DECK + 0.6), 0.005, wire));
      }
    });
  }

  // Winches.
  for (const side of ['port', 'starboard']) {
    const winch = add(
      side === 'port' ? 'Port winch' : 'Starboard winch',
      new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 0.16, 16), alloy),
    );
    winch.position.copy(WINCH[side]).setY(DECK + 0.16);
  }

  // Halyards come out of the mast near its foot and run aft along the cabin top to cleats.
  const cabinTop = DECK + 0.335;
  const cleats = add('Cleats', new THREE.Group());
  for (const [name, side, color] of [['Main halyard', 1, 0xe9e7dc], ['Jib halyard', -1, 0xd9b23a]]) {
    const halyard = add(name, new THREE.Group());
    const line = new THREE.MeshStandardMaterial({ color, roughness: 0.8 });
    const exit = v3(side * 0.07, MAST_BASE + 0.55, MAST_Z);
    const turn = v3(side * 0.16, cabinTop + 0.02, MAST_Z + 0.14);
    const end = v3(side * 0.3, cabinTop + 0.02, 0.42);
    halyard.add(rod(exit, turn, 0.011, line), rod(turn, end, 0.011, line));
    const cleat = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.14), dark);
    cleat.position.set(side * 0.3, cabinTop + 0.02, 0.48);
    cleats.add(cleat);
    // The cleat that holds each jib sheet, just aft of its winch.
    const sheetCleat = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.045, 0.13), dark);
    sheetCleat.position.set(side * 0.95, DECK + 0.1, 1.32);
    cleats.add(sheetCleat);
  }

  // Mainsail on the boom. The pivot turns about the mast.
  const boomPivot = new THREE.Group();
  boomPivot.position.set(0, BOOM_Y, MAST_Z);
  heelGroup.add(boomPivot);
  add('Boom', rod(v3(0, 0, 0.05), v3(0, 0, BOOM_LENGTH), 0.05, alloy), boomPivot);
  add('Vang', rod(v3(0, -0.05, 0.9), v3(0, -0.6, 0.08), 0.012, dark), boomPivot);
  const control = new THREE.MeshStandardMaterial({ color: 0xe07a2f, roughness: 0.8 });
  // The outhaul runs from the clew round the end of the boom and forward underneath it.
  const outhaul = add('Outhaul', new THREE.Group(), boomPivot);
  outhaul.add(
    rod(v3(0, 0.08, BOOM_LENGTH - 0.12), v3(0, -0.02, BOOM_LENGTH + 0.03), 0.012, control),
    rod(v3(0, -0.02, BOOM_LENGTH + 0.03), v3(0, -0.07, 1.3), 0.01, control),
  );
  add('Cunningham', rod(v3(0, 0.5, 0.11), v3(0, -0.55, 0.07), 0.01, control), boomPivot);
  const main = createSail({
    tack: v3(0, 0.08, 0.08),
    head: v3(0, 8.05, 0.08),
    clew: v3(0, 0.08, BOOM_LENGTH - 0.1),
    roach: 0.38,
    seams: [0.2, 0.4, 0.6, 0.8],
    battens: [0.3, 0.5, 0.7, 0.86],
  });
  add('Mainsail', main.object, boomPivot);
  const mainClew = new THREE.Object3D();
  mainClew.position.set(0, -0.05, 2.6);
  boomPivot.add(mainClew);

  // Jib. Its pivot turns about the forestay, which leans aft.
  const stay = new THREE.Vector3().subVectors(forestayTop, forestayFoot);
  const stayLength = stay.length();
  const stayDir = stay.clone().normalize();
  const jibAxis = new THREE.Group();
  jibAxis.position.copy(forestayFoot);
  jibAxis.quaternion.setFromUnitVectors(UP, stayDir);
  heelGroup.add(jibAxis);
  const jibPivot = new THREE.Group();
  jibAxis.add(jibPivot);
  const clewInBoat = v3(0, DECK + 0.8, MAST_Z + 0.25);
  const clewLocal = clewInBoat.clone().sub(forestayFoot).applyQuaternion(jibAxis.quaternion.clone().invert());
  const jib = createSail({
    tack: v3(0, 0.3, 0),
    head: v3(0, stayLength * 0.93, 0),
    clew: clewLocal,
    seams: [0.25, 0.5, 0.75],
  });
  add('Jib', jib.object, jibPivot);
  const jibClew = new THREE.Object3D();
  jibClew.position.copy(clewLocal);
  jibPivot.add(jibClew);

  // Windex at the masthead: two fixed tabs pointing aft and an arrow that swings.
  const windexGroup = add('Windex', new THREE.Group());
  windexGroup.position.set(0, MAST_TOP + 0.22, MAST_Z);
  const red = new THREE.MeshStandardMaterial({ color: 0xe5352b, roughness: 0.5 });
  const orange = new THREE.MeshStandardMaterial({ color: 0xff8a1f, roughness: 0.5 });
  windexGroup.add(rod(v3(0, -0.22, 0), v3(0, 0, 0), 0.008, wire));
  for (const side of [-1, 1]) {
    const end = v3(side * Math.sin(Math.PI / 6) * 0.42, -0.04, Math.cos(Math.PI / 6) * 0.42);
    windexGroup.add(rod(v3(0, -0.04, 0), end, 0.005, wire));
    const tab = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.012), orange);
    tab.position.copy(end);
    windexGroup.add(tab);
  }
  const arrow = new THREE.Group();
  arrow.add(rod(v3(0, 0, -0.34), v3(0, 0, 0.3), 0.009, red));
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.14, 10), red);
  tip.rotation.x = -Math.PI / 2;
  tip.position.set(0, 0, -0.4);
  arrow.add(tip);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.16, 0.24), red);
  fin.position.set(0, 0, 0.36);
  arrow.add(fin);
  windexGroup.add(arrow);

  // Sheets, colour-coded, re-pointed every frame.
  const rope = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.8 });
  const liveRod = (material, radius = 0.018) => {
    const mesh = new THREE.Mesh(UNIT_ROD, material);
    mesh.userData.radius = radius;
    mesh.frustumCulled = false;
    return mesh;
  };
  const sheets = {
    main: add('Mainsheet', liveRod(rope(0x2f6fe0))),
    port: add('Port jib sheet', new THREE.Group()),
    starboard: add('Starboard jib sheet', new THREE.Group()),
  };
  for (const [side, color] of [['port', 0xd8352b], ['starboard', 0x2faa4f]]) {
    const material = rope(color);
    for (let i = 0; i < 3; i += 1) sheets[side].add(liveRod(material));
  }

  // Telltales: three on the jib near the luff, three on the mainsail leech.
  // Each is a ribbon of short links so it can ripple, lift and droop.
  const telltaleMaterial = new THREE.MeshBasicMaterial({ color: 0xd8352b });
  const telltales = [];
  const ribbon = (parent, sail, u, v, phase) => {
    const links = [];
    for (let i = 0; i < TELLTALE_LINKS; i += 1) {
      const link = liveRod(telltaleMaterial, 0.015);
      parent.add(link);
      links.push(link);
    }
    telltales.push({ links, sail, u, v, phase, lift: 0, droop: 0 });
  };
  [0.3, 0.5, 0.7].forEach((v, i) => ribbon(jibPivot, 'jib', 0.18, v, i * 2.1));
  [0.4, 0.6, 0.8].forEach((v, i) => ribbon(boomPivot, 'main', 1, v, i * 1.7 + 0.5));

  return {
    group, heelGroup, boomPivot, jibPivot, main, jib, mainClew, jibClew,
    windex: { arrow }, rudder: rudderGroup, sheets, telltales, parts,
    // For placing labels on the model: the frames parts live in, and key measurements.
    frames: { heel: heelGroup, boom: boomPivot, jib: jibPivot, rudder: rudderGroup },
    dims: {
      DECK, HALF_LENGTH, MAST_Z, MAST_BASE, MAST_TOP, BOOM_LENGTH, SPREADER_Y, HOUNDS_Y, forestayFoot, forestayTop,
    },
  };
}
