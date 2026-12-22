import * as THREE from 'three';
import { clamp } from '../rules/angles.js';
import { createLabel, sizeLabel } from './labels.js';

const NEXT = 0xff7a1a;
const LATER = 0xf2c230;
const DONE = 0x8d979d;

/**
 * The buoys of a course. They ride the waves; the next one to round is orange
 * under a tall beam of light, later ones are yellow and rounded ones grey.
 * Course positions are x = east, y = north; the scene uses z = -north.
 */
export function createMarks(scene, seaHeight) {
  const group = new THREE.Group();
  scene.add(group);
  let items = [];

  function clear() {
    for (const item of items) {
      group.remove(item.object);
      scene.remove(item.beam, item.label);
      for (const root of [item.object, item.beam, item.label]) {
        root.traverse((o) => {
          o.geometry?.dispose();
          o.material?.map?.dispose();
          o.material?.dispose();
        });
      }
    }
    items = [];
  }

  function set(course) {
    clear();
    if (!course) return;
    course.marks.forEach((mark, i) => {
      const object = new THREE.Group();
      const body = new THREE.MeshStandardMaterial({ color: LATER, roughness: 0.55 });
      const white = new THREE.MeshStandardMaterial({ color: 0xf4f4f0, roughness: 0.6 });

      const float = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.78, 1.7, 24), body);
      float.position.y = 0.55;
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), body);
      cap.position.y = 1.4;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.69, 0.26, 24), white);
      band.position.y = 0.75;
      const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.9, 8), white);
      staff.position.y = 2.75;
      const flag = new THREE.Mesh(
        new THREE.PlaneGeometry(0.7, 0.45),
        new THREE.MeshStandardMaterial({ color: LATER, roughness: 0.8, side: THREE.DoubleSide }),
      );
      flag.position.set(0.37, 3.45, 0);
      object.add(float, cap, band, staff, flag);

      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.3, 0.3, 46, 12, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0xffd58a, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide,
        }),
      );
      beam.position.y = 27;
      const label = createLabel(`${i + 1}  ${mark.name}`);
      scene.add(beam, label);

      object.position.set(mark.x, 0, -mark.y);
      group.add(object);
      items.push({ object, body, flag: flag.material, beam, label, phase: i * 1.7 });
    });
  }

  function update(time, markIndex, camera) {
    items.forEach((item, i) => {
      const { object } = item;
      const { x, z } = object.position;
      object.position.y = seaHeight(x, z);
      object.rotation.z = Math.sin(time * 1.3 + item.phase) * 0.07;
      object.rotation.x = Math.cos(time * 1.1 + item.phase) * 0.06;

      const color = i < markIndex ? DONE : i === markIndex ? NEXT : LATER;
      item.body.color.setHex(color);
      item.flag.color.setHex(color);
      item.beam.visible = i === markIndex;
      item.beam.position.set(x, 27, z);

      // Keep the label readable from far away.
      const distance = camera.position.distanceTo(object.position);
      const height = clamp(distance * 0.028, 0.9, 14);
      sizeLabel(item.label, height);
      item.label.position.set(x, 4.3 + height * 0.6, z);
      item.label.material.opacity = i < markIndex ? 0.45 : 1;
    });
  }

  return { set, update, clear };
}
