import * as THREE from 'three';
import { DEG } from '../rules/angles.js';
import { NO_GO_HALF } from '../rules/pointsOfSail.js';
import { createLabel, sizeLabel } from './labels.js';

const SURFACE = 0.62; // just above the highest wave crest
const WEDGE_INNER = 7;
const WEDGE_OUTER = 30;
const ROUTE_WIDTH = 0.9;
const ROUTE_GAP = 8; // metres of clear water ahead of the boat
const DASH = 4; // metres per dash and gap

function dashTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 8;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 36, 8);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}

function ringTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const glow = ctx.createRadialGradient(64, 64, 30, 64, 64, 62);
  glow.addColorStop(0, 'rgba(255, 214, 64, 0)');
  glow.addColorStop(0.55, 'rgba(255, 214, 64, 0.55)');
  glow.addColorStop(1, 'rgba(255, 214, 64, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#ffe14d';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.arc(64, 64, 44, 0, Math.PI * 2);
  ctx.stroke();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * Learning aids drawn in the 3D view: the no-go zone on the water, the
 * suggested route to the next mark, and a glowing ring on the part of the boat
 * to handle next.
 */
export function createAids(scene, j24) {
  // No-go zone: a sector of a ring on the water, pointing at the wind.
  const noGo = new THREE.Group();
  const sector = new THREE.Mesh(
    new THREE.RingGeometry(WEDGE_INNER, WEDGE_OUTER, 40, 1, (90 - NO_GO_HALF) * DEG, 2 * NO_GO_HALF * DEG),
    new THREE.MeshBasicMaterial({
      color: 0xe8483f, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide,
    }),
  );
  sector.rotation.x = -Math.PI / 2; // lay it flat: the middle of the sector now points north
  const edgeMaterial = new THREE.MeshBasicMaterial({
    color: 0xff8d85, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide,
  });
  noGo.add(sector);
  for (const side of [-1, 1]) {
    const edge = new THREE.Mesh(new THREE.PlaneGeometry(0.28, WEDGE_OUTER - WEDGE_INNER), edgeMaterial);
    edge.rotation.x = -Math.PI / 2;
    const holder = new THREE.Group();
    edge.position.z = -(WEDGE_INNER + WEDGE_OUTER) / 2;
    holder.rotation.y = -side * NO_GO_HALF * DEG;
    holder.position.y = 0.02;
    holder.add(edge);
    noGo.add(holder);
  }
  const noGoLabel = createLabel('No-go zone', { background: 'rgba(150, 30, 26, 0.85)' });
  sizeLabel(noGoLabel, 1.5);
  noGoLabel.position.set(0, 1.8, -(WEDGE_OUTER - 5));
  noGo.add(noGoLabel);
  scene.add(noGo);

  // Suggested route: a dashed ribbon of up to two legs.
  const routeGeometry = new THREE.BufferGeometry();
  const positions = new Float32Array(8 * 3);
  const uvs = new Float32Array(8 * 2);
  routeGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  routeGeometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  routeGeometry.setIndex([0, 1, 2, 2, 1, 3, 4, 5, 6, 6, 5, 7]);
  const route = new THREE.Mesh(routeGeometry, new THREE.MeshBasicMaterial({
    map: dashTexture(), color: 0xbfeaff, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide,
  }));
  route.frustumCulled = false;
  scene.add(route);

  function leg(index, ax, az, bx, bz, offset) {
    const length = Math.hypot(bx - ax, bz - az) || 1;
    const nx = (-(bz - az) / length) * ROUTE_WIDTH * 0.5;
    const nz = ((bx - ax) / length) * ROUTE_WIDTH * 0.5;
    const corners = [[ax + nx, az + nz, 0], [ax - nx, az - nz, 0], [bx + nx, bz + nz, length], [bx - nx, bz - nz, length]];
    corners.forEach(([x, z, along], i) => {
      const v = index * 4 + i;
      positions.set([x, SURFACE, z], v * 3);
      uvs.set([(offset + along) / (DASH * 2), i % 2], v * 2);
    });
    return length;
  }

  // The ring that marks the part to handle next. It keeps the same size on screen.
  const ring = new THREE.Sprite(new THREE.SpriteMaterial({
    map: ringTexture(), transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: false, toneMapped: false,
  }));
  ring.renderOrder = 10;
  scene.add(ring);
  const box = new THREE.Box3();

  /**
   * state: { boat, wind, showNoGo, route (points with x east, y north, or null),
   * part (name of the part to ring, or null), time }.
   */
  function update({ boat, wind, showNoGo, route: points, part, time }) {
    noGo.visible = showNoGo;
    if (showNoGo) {
      noGo.position.set(boat.x, SURFACE, -boat.y);
      noGo.rotation.y = -wind.dir * DEG;
    }

    route.visible = Boolean(points) && Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y) > ROUTE_GAP + 4;
    if (route.visible) {
      const [a, b, c] = points;
      const first = Math.hypot(b.x - a.x, b.y - a.y);
      const t = ROUTE_GAP / first;
      const done = leg(0, a.x + (b.x - a.x) * t, -(a.y + (b.y - a.y) * t), b.x, -b.y, 0);
      if (c) leg(1, b.x, -b.y, c.x, -c.y, done);
      else leg(1, b.x, -b.y, b.x, -b.y, done);
      routeGeometry.attributes.position.needsUpdate = true;
      routeGeometry.attributes.uv.needsUpdate = true;
    }

    const target = part ? j24.parts.get(part) : null;
    ring.visible = Boolean(target);
    if (target) {
      box.setFromObject(target).getCenter(ring.position);
      const pulse = 0.075 * (1 + 0.18 * Math.sin(time * 6));
      ring.scale.set(pulse, pulse, 1);
    }
  }

  return { update };
}
