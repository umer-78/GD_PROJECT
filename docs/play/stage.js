// The renderer, the scene, the camera and the sun.
import * as THREE from './vendor/three.module.min.js';
import { $, coarse, LIGHT } from './tuning.js';

export const canvas = $('view');
export const stage = $('stage');
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(LIGHT ? 0.4 : Math.min(devicePixelRatio, coarse ? 1.5 : 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
renderer.shadowMap.enabled = !coarse && !LIGHT;
renderer.shadowMap.type = THREE.PCFShadowMap;
export const scene = new THREE.Scene();
scene.background = new THREE.Color();
scene.fog = new THREE.Fog(0x000000, 16, 46);
export const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 400);
export const hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 1.5);
export const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.02;
sun.shadow.radius = 2.5;
Object.assign(sun.shadow.camera, { near: 1, far: 90 });
scene.add(hemi, sun, sun.target);

export function followSun(x, z, half) {
  // snap to shadow-map texels so shadow edges do not shimmer as the explorer walks
  const texel = (2 * half) / sun.shadow.mapSize.x;
  x = Math.round(x / texel) * texel;
  z = Math.round(z / texel) * texel;
  sun.position.set(x + 14, 30, z + 9);
  sun.target.position.set(x, 0, z);
  const c = sun.shadow.camera;
  if (c.right !== half) {
    c.left = c.bottom = -half;
    c.right = c.top = half;
    c.updateProjectionMatrix();
  }
}

export function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = w / h < 0.8 ? 68 : 55;   // a narrow portrait screen needs a wider view
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(stage);
