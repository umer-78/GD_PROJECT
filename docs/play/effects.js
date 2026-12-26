// Bursts of sparks, torch light that follows you, and dust in the air.
import * as THREE from './vendor/three.module.min.js';
import { coarse, LIGHT, reduceMotion, TAU } from './tuning.js';
import { scene } from './stage.js';
import { glowTex } from './textures.js';
import { level, player } from './world.js';

export const particles = (() => {
  const N = 480;
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), vel = new Float32Array(N * 3), base = new Float32Array(N * 3);
  const life = new Float32Array(N), max = new Float32Array(N).fill(1);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const points = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.3, map: glowTex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  points.frustumCulled = false;
  scene.add(points);
  const c = new THREE.Color();
  let next = 0;
  return {
    burst(x, y, z, color, count, speed = 3, up = 2, time = 0.6) {
      c.set(color);
      for (let k = 0; k < count; k++) {
        const i = next;
        next = (next + 1) % N;
        const a = Math.random() * TAU, s = speed * (0.3 + Math.random() * 0.7);
        pos.set([x, y, z], i * 3);
        vel.set([Math.cos(a) * s, up * (0.3 + Math.random()), Math.sin(a) * s], i * 3);
        base.set([c.r, c.g, c.b], i * 3);
        life[i] = max[i] = time * (0.6 + Math.random() * 0.6);
      }
    },
    update(dt) {
      for (let i = 0; i < N; i++) {
        if (life[i] <= 0) continue;
        life[i] -= dt;
        vel[i * 3 + 1] -= 6 * dt;
        for (let k = 0; k < 3; k++) pos[i * 3 + k] += vel[i * 3 + k] * dt;
        const f = Math.max(0, life[i] / max[i]);   // additive blending: darker is fainter
        for (let k = 0; k < 3; k++) col[i * 3 + k] = base[i * 3 + k] * f;
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
    },
  };
})();// three real lights that move to the torches nearest the explorer; the rest only glow
const lamps = coarse || LIGHT ? [] : [0, 1, 2].map(() => {
  const l = new THREE.PointLight('#ff9d47', 0, 9, 1.7);
  scene.add(l);
  return l;
});
export function updateLamps(t) {
  if (!lamps.length || !level) return;
  const near = level.torches.map((tc) => [Math.hypot(tc.group.position.x - player.x, tc.group.position.z - player.z), tc]).sort((a, b) => a[0] - b[0]);
  lamps.forEach((l, i) => {
    const [d, tc] = near[i] || [99];
    l.intensity = tc && d < 26 ? 9 * (0.85 + 0.15 * Math.sin(t * 11 + tc.phase)) : 0;
    if (tc) l.position.set(tc.group.position.x + Math.sin(tc.group.rotation.y) * 0.7, 2, tc.group.position.z + Math.cos(tc.group.rotation.y) * 0.7);
  });
}
export const motes = (() => {
  const N = 110, SPAN = 26, home = new Float32Array(N * 3), pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) home.set([Math.random() * SPAN, 0.4 + Math.random() * 4.5, Math.random() * SPAN], i * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.09, map: glowTex, color: '#ffe7b8', transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  pts.frustumCulled = false;
  scene.add(pts);
  const wrapTo = (v, c) => c - SPAN / 2 + ((((v - c) % SPAN) + SPAN) % SPAN);
  return (t, x, z) => {
    const s = reduceMotion ? 0 : t;
    for (let i = 0; i < N; i++) {
      pos[i * 3] = wrapTo(home[i * 3] + s * 0.25 + Math.sin(s * 0.4 + i) * 0.5, x);
      pos[i * 3 + 1] = home[i * 3 + 1] + Math.sin(s * 0.5 + i * 1.7) * 0.3;
      pos[i * 3 + 2] = wrapTo(home[i * 3 + 2] + s * 0.12 + Math.cos(s * 0.3 + i) * 0.5, z);
    }
    geo.attributes.position.needsUpdate = true;
  };
})();
