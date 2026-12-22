import * as THREE from 'three';

/**
 * A triangular sail as a curved surface. The three corners are given in the
 * sail's own frame, in the plane x = 0; the sail bellies and flutters along x.
 *
 * u runs from the luff (0) to the leech (1); v runs from the foot (0) to the head (1).
 */
export function createSail({
  tack, head, clew,
  rows = 14, cols = 7, roach = 0,
  color = 0xf5f1e6, seams = [], battens = [],
}) {
  const chord = new THREE.Vector3().subVectors(clew, tack).normalize();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const shape = { belly: 0, flutter: 0, time: 0 };

  function pointAt(u, v, out) {
    a.lerpVectors(tack, head, v);
    b.lerpVectors(clew, head, v).addScaledVector(chord, roach * Math.sin(Math.PI * v));
    out.lerpVectors(a, b, u);
    const fullness = Math.sin(Math.PI * (0.1 + 0.85 * v));
    const camber = shape.belly * Math.sin(Math.PI * Math.pow(u, 0.8)) * fullness;
    const ripple = shape.flutter * 0.22 * u * Math.sin(shape.time * 17 + v * 13 + u * 5);
    out.x += camber + ripple;
    return out;
  }

  // Surface.
  const perRow = cols + 1;
  const positions = new Float32Array((rows + 1) * perRow * 3);
  const index = [];
  for (let i = 0; i < rows; i += 1) {
    for (let j = 0; j < cols; j += 1) {
      const p = i * perRow + j;
      index.push(p, p + 1, p + perRow, p + 1, p + perRow + 1, p + perRow);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setIndex(index);
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({
      color,
      side: THREE.DoubleSide,
      roughness: 0.9,
      // A little self-light keeps the shaded side of the sail readable.
      emissive: color,
      emissiveIntensity: 0.22,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    }),
  );
  mesh.frustumCulled = false;

  // Seams run luff to leech; battens run in from the leech.
  const LINE_SEGMENTS = 8;
  const lineMaterial = new THREE.LineBasicMaterial({ color: 0x8f8a7c });
  const lines = [];
  const addLine = (v, u0, u1) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((LINE_SEGMENTS + 1) * 3), 3));
    const line = new THREE.Line(g, lineMaterial);
    line.frustumCulled = false;
    lines.push({ line, v, u0, u1 });
  };
  seams.forEach((v) => addLine(v, 0, 1));
  battens.forEach((v) => addLine(v, 0.55, 1));

  const object = new THREE.Group();
  object.add(mesh);
  lines.forEach((l) => object.add(l.line));

  const p = new THREE.Vector3();

  /** belly: signed metres of curve; flutter: 0 (drawing) to 1 (flapping). */
  function setShape(belly, flutter, time) {
    shape.belly = belly;
    shape.flutter = flutter;
    shape.time = time;
    let k = 0;
    for (let i = 0; i <= rows; i += 1) {
      for (let j = 0; j <= cols; j += 1) {
        pointAt(j / cols, i / rows, p);
        positions[k] = p.x;
        positions[k + 1] = p.y;
        positions[k + 2] = p.z;
        k += 3;
      }
    }
    geometry.attributes.position.needsUpdate = true;
    geometry.computeVertexNormals();

    for (const { line, v, u0, u1 } of lines) {
      const arr = line.geometry.attributes.position.array;
      for (let s = 0; s <= LINE_SEGMENTS; s += 1) {
        pointAt(u0 + (u1 - u0) * (s / LINE_SEGMENTS), v, p);
        arr[s * 3] = p.x;
        arr[s * 3 + 1] = p.y;
        arr[s * 3 + 2] = p.z;
      }
      line.geometry.attributes.position.needsUpdate = true;
    }
  }

  setShape(0, 0, 0);
  return { object, mesh, setShape, pointAt };
}
