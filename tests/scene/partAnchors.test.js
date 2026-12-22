import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { createJ24 } from '../../src/scene/j24.js';
import { createPartAnchors } from '../../src/scene/partAnchors.js';
import { PARTS } from '../../src/data/parts.js';

describe('part anchors', () => {
  const j24 = createJ24();
  j24.group.updateMatrixWorld(true);
  const anchors = createPartAnchors(j24);

  it('places every part on or near the boat', () => {
    const point = new THREE.Vector3();
    for (const part of PARTS) {
      expect(anchors.has(part.id), part.id).toBe(true);
      anchors.position(part.id, point);
      expect(Number.isFinite(point.x + point.y + point.z), part.id).toBe(true);
      expect(Math.abs(point.x), part.id).toBeLessThan(3);
      expect(Math.abs(point.z), part.id).toBeLessThan(4.5);
      expect(point.y, part.id).toBeGreaterThan(-1.5);
      expect(point.y, part.id).toBeLessThan(11);
    }
  });

  it('keeps the dots apart so each can be clicked', () => {
    const points = PARTS.map((part) => anchors.position(part.id, new THREE.Vector3()));
    for (let i = 0; i < points.length; i += 1) {
      for (let j = i + 1; j < points.length; j += 1) {
        expect(points[i].distanceTo(points[j]), `${PARTS[i].id} and ${PARTS[j].id}`).toBeGreaterThan(0.25);
      }
    }
  });

  it('only lights up objects that exist on the model', () => {
    for (const part of PARTS) {
      for (const name of part.objects ?? []) expect(j24.parts.has(name), name).toBe(true);
    }
  });
});
