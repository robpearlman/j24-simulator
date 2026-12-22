import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { DEG } from '../rules/angles.js';
import { createOcean } from './ocean.js';

const SKY_REFRESH = 5; // seconds between updates of the sky reflection
const CLOUD_PACE = 0.4; // sky seconds per real second: a cloud takes minutes to move its own width

/** A small repeatable random number generator, so the water looks the same every run. */
function seededRandom(seed) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

/**
 * A tileable normal map built from many small waves running in different
 * directions, so no image file is needed and no grid pattern shows.
 */
function makeRippleTexture(size = 512) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  // [frequency x, frequency y, phase, amplitude]; whole-number frequencies keep it tileable.
  const random = seededRandom(24);
  const waves = [];
  for (let i = 0; i < 48; i += 1) {
    const frequency = 3 + Math.pow(random(), 1.6) * 44;
    const direction = random() * Math.PI * 2;
    const fx = Math.round(Math.cos(direction) * frequency);
    const fy = Math.round(Math.sin(direction) * frequency);
    if (fx === 0 && fy === 0) continue;
    waves.push([fx, fy, random() * Math.PI * 2, 1 / Math.hypot(fx, fy)]);
  }
  const k = 0.42;
  const dxs = new Float32Array(size * size);
  const dys = new Float32Array(size * size);
  for (const [fx, fy, phase, amp] of waves) {
    for (let y = 0; y < size; y += 1) {
      const v = (y / size) * Math.PI * 2;
      for (let x = 0; x < size; x += 1) {
        const c = Math.cos(fx * (x / size) * Math.PI * 2 + fy * v + phase) * amp;
        dxs[y * size + x] += c * fx;
        dys[y * size + x] += c * fy;
      }
    }
  }
  for (let p = 0; p < size * size; p += 1) {
    const nx = -dxs[p] * k;
    const ny = -dys[p] * k;
    const len = Math.hypot(nx, ny, 1);
    img.data[p * 4] = (nx / len * 0.5 + 0.5) * 255;
    img.data[p * 4 + 1] = (ny / len * 0.5 + 0.5) * 255;
    img.data[p * 4 + 2] = (1 / len * 0.5 + 0.5) * 255;
    img.data[p * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.NoColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export function createWorld(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.46;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, 1, 0.5, 12000);

  // Sun and sky.
  const sun = new THREE.Vector3().setFromSphericalCoords(1, (90 - 35) * DEG, 200 * DEG);
  const sky = new Sky();
  sky.scale.setScalar(9000);
  sky.material.uniforms.sunPosition.value.copy(sun);
  sky.material.uniforms.cloudCoverage.value = 0.3;
  sky.material.uniforms.cloudDensity.value = 0.35;
  sky.layers.enable(1);
  scene.add(sky);

  const sunLight = new THREE.DirectionalLight(0xfff4e0, 3.2);
  sunLight.position.copy(sun).multiplyScalar(100);
  scene.add(sunLight);
  scene.add(new THREE.HemisphereLight(0xcfe6ff, 0x24506b, 1.6));

  // The sky is captured into a cube so the water can reflect it, clouds included.
  const skyTarget = new THREE.WebGLCubeRenderTarget(256, {
    type: THREE.HalfFloatType,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
  });
  const skyCamera = new THREE.CubeCamera(1, 20000, skyTarget);
  skyCamera.layers.set(1); // sees only the sky
  let skyAge = Infinity;

  const ocean = createOcean({
    sun,
    skyTexture: skyTarget.texture,
    detailTexture: makeRippleTexture(),
  });
  scene.add(ocean.mesh);

  /** boat: { x, z, heading, speed } in scene coordinates. */
  function update(dt, wind, boat) {
    sky.position.set(boat.x, 0, boat.z);
    // The sky's clock is in seconds; CLOUD_PACE sets how fast the clouds drift.
    sky.material.uniforms.time.value += dt * CLOUD_PACE;
    skyAge += dt;
    if (skyAge > SKY_REFRESH) {
      skyAge = 0;
      skyCamera.position.set(boat.x, 2, boat.z);
      skyCamera.update(renderer, scene);
    }
    ocean.update(dt, wind, boat);
  }

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);

  return { renderer, scene, camera, update, resize, seaHeight: ocean.heightAt };
}
