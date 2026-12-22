import * as THREE from 'three';
import { DEG, clamp } from '../rules/angles.js';

const GRAVITY = 9.81;
const GRID = 360; // cells per side of the water mesh
const RADIUS = 4500; // metres from the boat to the edge of the water
const ROUNDNESS = 0.9; // how much water moves back and forth as a wave passes (sharper crests)
const WAKE_POINTS = 28;
const WAKE_SPACING = 0.8; // metres between foam patches left behind the boat

// The sea state at 12 knots of wind: [wavelength m, height from mean m, degrees off downwind].
// Waves run downwind, so their direction shows the true wind.
const WAVE_SET = [
  [31, 0.17, -8], [19, 0.115, 14], [12.5, 0.075, -22],
  [8.1, 0.05, 27], [5.3, 0.032, -35], [3.4, 0.02, 41],
];

const vertexShader = /* glsl */ `
  uniform vec4 uWaves[6]; // direction x, direction z, wavenumber, amplitude
  uniform float uTime;
  uniform vec2 uFocus;
  varying vec3 vWorld;
  varying vec2 vFlat;

  void main() {
    // The grid is finest around the boat and stretches out to the horizon.
    vec2 p = position.xy;
    float ring = max(abs(p.x), abs(p.y));
    vec2 flatPos = uFocus + p * ring * ring * ${RADIUS.toFixed(1)};
    float fade = 1.0 - smoothstep(180.0, 700.0, length(flatPos - cameraPosition.xz));

    vec3 w = vec3(flatPos.x, 0.0, flatPos.y);
    for (int i = 0; i < 6; i++) {
      vec4 wave = uWaves[i];
      float theta = wave.z * dot(wave.xy, flatPos) - sqrt(${GRAVITY} * wave.z) * uTime;
      float c = cos(theta);
      w.x += wave.x * wave.w * ${ROUNDNESS} * c * fade;
      w.z += wave.y * wave.w * ${ROUNDNESS} * c * fade;
      w.y += wave.w * sin(theta) * fade;
    }
    vFlat = flatPos;
    vWorld = w;
    gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec4 uWaves[6];
  uniform float uTime;
  uniform float uCrest; // sum of wave amplitudes
  uniform vec3 uSun;
  uniform samplerCube uSky;
  uniform sampler2D uDetail;
  uniform vec2 uWindTravel;
  uniform vec4 uWake[${WAKE_POINTS}]; // x, z, age, strength
  uniform vec4 uBoat; // x, z, bow direction x, bow direction z
  uniform float uBoatSpeed;
  varying vec3 vWorld;
  varying vec2 vFlat;

  void main() {
    vec3 toEye = cameraPosition - vWorld;
    float dist = length(toEye);
    vec3 V = toEye / dist;
    float fade = 1.0 - smoothstep(180.0, 700.0, length(vFlat - cameraPosition.xz));

    // Slope of the rolling waves.
    vec3 n = vec3(0.0, 1.0, 0.0);
    float height = 0.0;
    for (int i = 0; i < 6; i++) {
      vec4 wave = uWaves[i];
      float theta = wave.z * dot(wave.xy, vFlat) - sqrt(${GRAVITY} * wave.z) * uTime;
      float c = cos(theta);
      float s = sin(theta);
      float ka = wave.z * wave.w * fade;
      n.x -= wave.x * ka * c;
      n.z -= wave.y * ka * c;
      n.y -= ${ROUNDNESS} * ka * s;
      height += wave.w * s;
    }

    // Small ripples from three scrolling layers of a tiling texture.
    vec2 drift = uWindTravel * uTime;
    vec3 d1 = texture2D(uDetail, vFlat / 23.0 + drift * 0.018).xyz * 2.0 - 1.0;
    vec3 d2 = texture2D(uDetail, vFlat / 7.3 + drift * 0.05 + vec2(0.37, 0.11)).xyz * 2.0 - 1.0;
    vec3 d3 = texture2D(uDetail, vFlat / 2.9 - drift.yx * 0.03 + drift * 0.09).xyz * 2.0 - 1.0;
    float rippleFade = mix(1.0, 0.3, smoothstep(30.0, 500.0, dist));
    n.xz += (d1.xy * 0.9 + d2.xy * 0.6 + d3.xy * 0.22) * 0.12 * rippleFade;
    n = normalize(n);

    // Reflection of the sky, stronger at shallow viewing angles.
    float facing = max(dot(n, V), 0.0);
    float fresnel = 0.02 + 0.98 * pow(1.0 - facing, 5.0);
    vec3 R = reflect(-V, n);
    R.y = abs(R.y) + 0.02;
    vec3 sky = textureCube(uSky, normalize(R)).rgb;

    // The water itself: dark and blue in the troughs, greener through the crests.
    float crest = clamp(height / uCrest * 0.5 + 0.5, 0.0, 1.0);
    vec3 deep = vec3(0.006, 0.05, 0.095);
    vec3 lit = vec3(0.02, 0.2, 0.22);
    float sunlight = 0.35 + 0.65 * max(dot(n, uSun), 0.0);
    vec3 body = mix(deep, lit, crest * crest * 0.75) * sunlight * 2.2;
    vec3 color = mix(body, sky, fresnel);

    // Sun glitter.
    vec3 H = normalize(V + uSun);
    float glint = pow(max(dot(n, H), 0.0), 900.0);
    color += vec3(1.0, 0.92, 0.78) * glint * 16.0;

    // Whitecaps on the highest crests.
    float n1 = texture2D(uDetail, vFlat / 13.0 + drift * 0.03).x;
    float n2 = texture2D(uDetail, vFlat / 4.1 + drift * 0.06).y;
    float grain = n1 * 0.6 + n2 * 0.4;
    float foam = smoothstep(0.7, 0.98, height / uCrest) * smoothstep(0.5, 0.68, grain) * fade;

    // Foam the boat leaves behind, spreading and fading with age.
    float wake = 0.0;
    for (int i = 0; i < ${WAKE_POINTS}; i++) {
      vec4 w = uWake[i];
      vec2 dv = vFlat - w.xy;
      float radius = 0.5 + w.z * 0.17;
      wake += exp(-dot(dv, dv) / (radius * radius)) * w.w * exp(-w.z / 4.5);
    }
    // Bow wave and the disturbed water along the hull.
    vec2 rel = vFlat - uBoat.xy;
    vec2 local = vec2(dot(rel, vec2(-uBoat.w, uBoat.z)), dot(rel, uBoat.zw)); // across, along
    float hull = length(local / vec2(1.75, 4.3));
    float alongside = (1.0 - smoothstep(0.92, 1.12, hull)) * smoothstep(0.7, 0.95, hull);
    wake += alongside * clamp(uBoatSpeed / 6.0, 0.0, 1.0) * (0.25 + 0.75 * smoothstep(0.5, 3.8, local.y));
    // Foam breaks into patches as it thins out.
    foam = clamp(foam + smoothstep(0.42, 0.9, wake * 0.75 + grain * 0.55) * min(wake * 1.6, 1.0), 0.0, 1.0);
    color = mix(color, vec3(1.9) * (0.55 + 0.45 * sunlight), foam * 0.85);

    // A soft shadow under the hull.
    color *= 1.0 - 0.4 * (1.0 - smoothstep(0.5, 1.15, hull));

    // Haze toward the horizon.
    vec3 horizon = textureCube(uSky, normalize(vec3(-V.x, 0.03, -V.z))).rgb;
    color = mix(color, horizon, 1.0 - exp(-dist * 0.00075));

    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/**
 * The sea: rolling waves that run downwind, sky reflection, sun glitter,
 * whitecaps and the boat's wake. `heightAt` lets the boat ride the same waves.
 */
export function createOcean({ sun, skyTexture, detailTexture }) {
  const waves = WAVE_SET.map(() => new THREE.Vector4());
  const wake = [];
  for (let i = 0; i < WAKE_POINTS; i += 1) wake.push(new THREE.Vector4(0, 0, 999, 0));

  const uniforms = {
    uWaves: { value: waves },
    uTime: { value: 0 },
    uCrest: { value: 1 },
    uFocus: { value: new THREE.Vector2() },
    uSun: { value: sun.clone().normalize() },
    uSky: { value: skyTexture },
    uDetail: { value: detailTexture },
    uWindTravel: { value: new THREE.Vector2(0, 1) },
    uWake: { value: wake },
    uBoat: { value: new THREE.Vector4(0, 0, 0, -1) },
    uBoatSpeed: { value: 0 },
  };

  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2, GRID, GRID),
    // The grid is laid flat from a sheet that faced the other way, so draw both sides.
    new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, side: THREE.DoubleSide }),
  );
  mesh.frustumCulled = false;

  let time = 0;
  let lastWakeX = 0;
  let lastWakeZ = 0;
  let nextWake = 0;

  function setWind(wind) {
    // Waves grow with the wind. They travel toward the bearing opposite to where it comes from.
    const scale = clamp(Math.pow(wind.speed / 12, 1.5), 0.25, 2.2);
    let crest = 0;
    WAVE_SET.forEach(([length, amplitude, offset], i) => {
      const bearing = (wind.dir + 180 + offset) * DEG;
      waves[i].set(Math.sin(bearing), -Math.cos(bearing), (Math.PI * 2) / length, amplitude * scale);
      crest += amplitude * scale;
    });
    uniforms.uCrest.value = crest;
    const toward = (wind.dir + 180) * DEG;
    uniforms.uWindTravel.value.set(Math.sin(toward), -Math.cos(toward));
  }

  /** Height of the water surface at a scene position, at the current time. */
  function heightAt(x, z) {
    let h = 0;
    for (const w of waves) {
      h += w.w * Math.sin(w.z * (w.x * x + w.y * z) - Math.sqrt(GRAVITY * w.z) * time);
    }
    return h;
  }

  /** boat: { x, z, heading, speed } in scene coordinates, heading in degrees, speed in knots. */
  function update(dt, wind, boat) {
    time += dt;
    setWind(wind);
    uniforms.uTime.value = time;
    uniforms.uFocus.value.set(boat.x, boat.z);

    const bowX = Math.sin(boat.heading * DEG);
    const bowZ = -Math.cos(boat.heading * DEG);
    uniforms.uBoat.value.set(boat.x, boat.z, bowX, bowZ);
    uniforms.uBoatSpeed.value = Math.abs(boat.speed);

    for (const point of wake) point.z += dt;
    // Patches are laid by distance, so a slow or turning boat does not pile foam in one place.
    const sternX = boat.x - bowX * 3.5;
    const sternZ = boat.z - bowZ * 3.5;
    if (Math.hypot(sternX - lastWakeX, sternZ - lastWakeZ) >= WAKE_SPACING) {
      lastWakeX = sternX;
      lastWakeZ = sternZ;
      const strength = clamp((Math.abs(boat.speed) - 0.6) / 4.5, 0, 1);
      wake[nextWake].set(sternX, sternZ, 0, strength);
      nextWake = (nextWake + 1) % WAKE_POINTS;
    }
  }

  return { mesh, update, heightAt };
}
