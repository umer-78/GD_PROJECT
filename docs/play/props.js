// The shapes: shared geometry and materials, and the models built from them.
import * as THREE from './vendor/three.module.min.js';
import { rayDistance } from './maze.js';
import { damp, ORB, S, SIGHT, TAU, WALL_H } from './tuning.js';
import { renderer, scene } from './stage.js';
import { beamTex, glowTex, MARKS, swirlTex } from './textures.js';

// a tuft of seven bent leaves, one mesh drawn many times
function fern() {
  const pos = [], leaves = 7;
  for (let i = 0; i < leaves; i++) {
    const a = (i / leaves) * TAU + (i % 2) * 0.3, reach = 0.5 + (i % 3) * 0.12, c = Math.cos(a), n = Math.sin(a), wide = 0.09;
    const at = (along, up, side) => [c * along - n * side, up, n * along + c * side];
    const base = [0, 0, 0], midL = at(reach * 0.5, 0.42, wide), midR = at(reach * 0.5, 0.42, -wide), tip = at(reach, 0.2, 0);
    pos.push(...base, ...midL, ...midR, ...midR, ...midL, ...tip);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
export const GEO = {
  wall: new THREE.BoxGeometry(S, WALL_H, S),
  coin: new THREE.CylinderGeometry(0.4, 0.4, 0.08, 32).rotateX(Math.PI / 2),
  orb: new THREE.SphereGeometry(ORB.radius, 16, 12),
  plate: new THREE.BoxGeometry(2.4, 0.06, 2.4),
  spike: new THREE.ConeGeometry(0.13, 0.6, 8),
  bulb: new THREE.SphereGeometry(0.28, 20, 14),
  neck: new THREE.CylinderGeometry(0.09, 0.11, 0.22, 12),
  cork: new THREE.CylinderGeometry(0.1, 0.09, 0.1, 12),
  bracket: new THREE.BoxGeometry(0.12, 0.34, 0.3),
  bowl: new THREE.CylinderGeometry(0.17, 0.08, 0.16, 10),
  flame: new THREE.ConeGeometry(0.11, 0.34, 8),
  lip: new THREE.BoxGeometry(S + 0.22, 0.2, 0.34),
  rock: new THREE.DodecahedronGeometry(0.16, 0),
  pebble: new THREE.DodecahedronGeometry(0.13, 0),
  ring: new THREE.RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2),
  fern: fern(),
};
export const MAT = {
  coin: new THREE.MeshStandardMaterial({ color: '#ffc93c', metalness: 1, roughness: 0.3, emissive: '#7a5200', emissiveIntensity: 0.45 }),
  orb: new THREE.MeshBasicMaterial({ color: '#ffd9c4' }),
  spike: new THREE.MeshStandardMaterial({ color: '#c9ccd6', metalness: 0.9, roughness: 0.3 }),
  potion: new THREE.MeshStandardMaterial({ color: '#ff4f7b', emissive: '#c01848', emissiveIntensity: 0.9, roughness: 0.2 }),
  cork: new THREE.MeshStandardMaterial({ color: '#8a5a2b', roughness: 0.9 }),
  iron: new THREE.MeshStandardMaterial({ color: '#3a3530', metalness: 0.7, roughness: 0.5 }),
  flame: new THREE.MeshBasicMaterial({ color: '#ffb347' }),
  pebble: new THREE.MeshStandardMaterial({ color: '#f1e3c4', roughness: 0.7, emissive: '#6b5a34', emissiveIntensity: 0.6 }),
};
const SHARED = new Set([...Object.values(GEO), ...Object.values(MAT), glowTex, beamTex, swirlTex, ...Object.values(MARKS)]);
const glowMats = new Map();
export function glow(color, size, own = false) {
  let mat = own ? null : glowMats.get(color);
  if (!mat) {
    // additive glows skip the fog, which would otherwise tint them grey
    mat = new THREE.SpriteMaterial({ map: glowTex, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false });
    if (!own) {
      glowMats.set(color, mat);
      SHARED.add(mat);
    }
  }
  const s = new THREE.Sprite(mat);
  s.scale.setScalar(size);
  return s;
}

export function disposeGroup(group) {
  group.traverse((o) => {
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) {
      if (SHARED.has(m)) continue;
      if (m.map && !SHARED.has(m.map)) m.map.dispose();
      m.dispose();
    }
    if (o.isSprite) return;   // sprites share one geometry inside three.js
    if (o.geometry && !SHARED.has(o.geometry)) o.geometry.dispose();
    if (o.isInstancedMesh) o.dispose();
  });
}export function makeExplorer(ghost = false) {
  const group = new THREE.Group();
  // each part has a twin drawn only where something stands in front of the explorer,
  // so the explorer shows through walls as a blue silhouette instead of disappearing
  const xray = new THREE.MeshBasicMaterial({ color: '#8fd8ff', depthFunc: THREE.GreaterDepth, depthWrite: false, fog: false });
  const mist = ghost && new THREE.MeshBasicMaterial({ color: '#a9e6ff', transparent: true, opacity: 0.3, depthWrite: false, fog: false });
  const mat = (color) => mist || new THREE.MeshStandardMaterial({ color, roughness: 0.75 });
  const M = { skin: mat('#e7b48b'), shirt: mat('#d8b878'), trousers: mat('#4f4538'), hat: mat('#70472a'), band: mat('#2c2119'), boots: mat('#35291f'), bag: mat('#8a6438'), eye: mat('#1c1c1c') };
  const part = (parent, geo, material, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = !ghost;
    mesh.renderOrder = 2;
    if (!ghost) {
      const twin = new THREE.Mesh(geo, xray);
      twin.renderOrder = 1;
      mesh.add(twin);
    }
    parent.add(mesh);
    return mesh;
  };
  const body = new THREE.Group();
  group.add(body);
  part(body, new THREE.CapsuleGeometry(0.27, 0.42, 4, 12), M.shirt, 0, 1.08, 0);
  part(body, new THREE.BoxGeometry(0.56, 0.08, 0.36), M.band, 0, 0.84, 0);           // belt
  part(body, new THREE.SphereGeometry(0.21, 20, 14), M.skin, 0, 1.6, 0);             // head
  part(body, new THREE.SphereGeometry(0.035, 8, 6), M.eye, -0.075, 1.63, 0.19);
  part(body, new THREE.SphereGeometry(0.035, 8, 6), M.eye, 0.075, 1.63, 0.19);
  part(body, new THREE.CylinderGeometry(0.4, 0.4, 0.035, 28), M.hat, 0, 1.73, 0);     // brim
  part(body, new THREE.CylinderGeometry(0.19, 0.23, 0.2, 20), M.hat, 0, 1.84, 0);     // crown
  part(body, new THREE.CylinderGeometry(0.235, 0.235, 0.05, 20), M.band, 0, 1.765, 0);
  part(body, new THREE.BoxGeometry(0.4, 0.46, 0.2), M.bag, 0, 1.12, -0.3);            // backpack
  const limb = (x, y, r, len, material, end) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    body.add(pivot);
    part(pivot, new THREE.CapsuleGeometry(r, len, 4, 10), material, 0, -(len / 2 + r * 0.5), 0);
    end(pivot, -(len + r * 1.4));
    return pivot;
  };
  const foot = (pivot, y) => part(pivot, new THREE.BoxGeometry(0.17, 0.1, 0.28), M.boots, 0, y, 0.05);
  const hand = (pivot, y) => part(pivot, new THREE.SphereGeometry(0.075, 10, 8), M.skin, 0, y, 0);
  const legs = [limb(-0.13, 0.66, 0.1, 0.46, M.trousers, foot), limb(0.13, 0.66, 0.1, 0.46, M.trousers, foot)];
  const arms = [limb(-0.37, 1.34, 0.075, 0.4, M.shirt, hand), limb(0.37, 1.34, 0.075, 0.4, M.shirt, hand)];
  const blob = new THREE.Mesh(new THREE.CircleGeometry(0.5, 24), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.02;
  blob.visible = !ghost && !renderer.shadowMap.enabled;   // a soft blob where there are no real shadows
  group.add(blob);
  group.scale.setScalar(1.15);
  scene.add(group);
  return { group, body, legs, arms, walk: 0 };
}

// the walk cycle: `moved` units this step, `k` how close to a full run
export function stride(model, moved, k, lean, dt) {
  model.walk += moved * 1.9;
  const swing = Math.sin(model.walk) * 0.8 * k;
  model.legs[0].rotation.x = swing;
  model.legs[1].rotation.x = -swing;
  model.arms[0].rotation.x = -swing * 0.9;
  model.arms[1].rotation.x = swing * 0.9;
  model.body.position.y = Math.abs(Math.sin(model.walk)) * 0.07 * k;
  model.body.rotation.x += (lean - model.body.rotation.x) * damp(12, dt);
}

export function makeSentry() {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const stone = new THREE.MeshStandardMaterial({ color: '#6a6380', roughness: 0.6, metalness: 0.1, flatShading: true });
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#ffd28a', emissive: '#ff9a1f', emissiveIntensity: 2.2 });
  const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 0), stone);
  head.scale.set(1, 0.95, 1.05);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 12), eyeMat);
  eye.position.set(0, 0.04, 0.44);
  const brow = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.08, 0.14), stone);
  brow.position.set(0, 0.21, 0.4);
  brow.rotation.x = 0.35;
  const horn = new THREE.ConeGeometry(0.09, 0.36, 6);
  const hornL = new THREE.Mesh(horn, stone);
  hornL.position.set(-0.3, 0.42, 0);
  hornL.rotation.z = 0.5;
  const hornR = new THREE.Mesh(horn, stone);
  hornR.position.set(0.3, 0.42, 0);
  hornR.rotation.z = -0.5;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.045, 8, 40), new THREE.MeshStandardMaterial({ color: '#b3a7ff', emissive: '#6a5cff', emissiveIntensity: 1.2 }));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = -0.42;
  const eyeGlow = glow('#ff9a1f', 1.3, true);
  eyeGlow.position.copy(eye.position);
  body.add(head, eye, brow, hornL, hornR, ring, eyeGlow);
  body.position.y = 1.35;
  body.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  const mark = new THREE.Sprite(new THREE.SpriteMaterial({ map: MARKS.alert, depthTest: false, transparent: true }));
  mark.position.y = 2.4;
  mark.scale.setScalar(0.75);
  mark.renderOrder = 6;
  mark.visible = false;
  group.add(mark);
  return { group, body, eye, eyeMat, eyeGlow, ring, mark };
}

// the part of the floor a sentry can see: its cone ahead, a small circle behind, cut off by walls
const CONE = { front: 24, back: 10 };
export function makeCone() {
  const rim = CONE.front + CONE.back + 1;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((rim + 1) * 3), 3));
  const index = [];
  for (let i = 1; i < rim; i++) index.push(0, i, i + 1);
  geo.setIndex(index);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#ffb347', transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }));
  mesh.position.y = 0.1;
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  return mesh;
}
export function updateCone(s, grid) {
  const attr = s.cone.geometry.attributes.position, a = attr.array;
  a[0] = s.x;
  a[2] = s.z;
  let i = 1;
  const ray = (angle, reach) => {
    const dx = Math.sin(angle), dz = Math.cos(angle), d = rayDistance(grid, S, s.x, s.z, dx, dz, reach);
    a[i * 3] = s.x + dx * d;
    a[i * 3 + 2] = s.z + dz * d;
    i++;
  };
  const half = SIGHT.fov / 2;
  for (let k = 0; k <= CONE.front; k++) ray(s.facing - half + (k / CONE.front) * SIGHT.fov, SIGHT.range);
  for (let k = 1; k <= CONE.back; k++) ray(s.facing + half + (k / CONE.back) * (TAU - SIGHT.fov), SIGHT.sense);
  attr.needsUpdate = true;
}

export function makePotion() {
  const g = new THREE.Group();
  const bulb = new THREE.Mesh(GEO.bulb, MAT.potion);
  const neck = new THREE.Mesh(GEO.neck, MAT.potion);
  neck.position.y = 0.3;
  const cork = new THREE.Mesh(GEO.cork, MAT.cork);
  cork.position.y = 0.45;
  bulb.castShadow = true;
  g.add(bulb, neck, cork, glow('#ff4f7b', 1.5));
  return g;
}

export function makeTrap() {
  const group = new THREE.Group(), spikes = new THREE.Group();
  const plate = new THREE.Mesh(GEO.plate, new THREE.MeshStandardMaterial({ color: '#55525a', metalness: 0.7, roughness: 0.45, emissive: '#ff6a1a', emissiveIntensity: 0 }));
  plate.position.y = 0.03;
  plate.receiveShadow = true;
  for (let a = -1; a <= 1; a++) {
    for (let b = -1; b <= 1; b++) {
      const spike = new THREE.Mesh(GEO.spike, MAT.spike);
      spike.position.set(a * 0.7, 0.3, b * 0.7);
      spike.castShadow = true;
      spikes.add(spike);
    }
  }
  spikes.position.y = -0.7;
  group.add(plate, spikes);
  return { group, plate, spikes };
}

export function makeTorch() {
  const g = new THREE.Group();
  const bracket = new THREE.Mesh(GEO.bracket, MAT.iron);
  bracket.position.z = 0.08;
  const bowl = new THREE.Mesh(GEO.bowl, MAT.iron);
  bowl.position.set(0, 0.2, 0.22);
  const flame = new THREE.Mesh(GEO.flame, MAT.flame);
  flame.position.set(0, 0.42, 0.22);
  const halo = glow('#ff9a3c', 1.7);
  halo.position.copy(flame.position);
  g.add(bracket, bowl, flame, halo);
  return { group: g, flame, halo, phase: Math.random() * 10 };
}

export function makeExit(x, z) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const dais = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.4, 0.22, 40), new THREE.MeshStandardMaterial({ color: '#8d8a84', roughness: 0.8 }));
  dais.position.y = 0.11;
  dais.castShadow = dais.receiveShadow = true;
  const runeMat = new THREE.MeshStandardMaterial({ color: '#40181c', emissive: '#c0283a', emissiveIntensity: 0.9 });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.06, 8, 48), runeMat);
  rim.rotation.x = -Math.PI / 2;
  rim.position.y = 0.23;
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.0, 48), new THREE.MeshBasicMaterial({ map: swirlTex, color: '#7fe8ff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.25;
  disc.visible = false;
  const crystalMat = new THREE.MeshStandardMaterial({ color: '#ff6b6b', emissive: '#b3122e', emissiveIntensity: 1.2, roughness: 0.2, metalness: 0.2, flatShading: true });
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), crystalMat);
  crystal.position.y = 1.6;
  crystal.castShadow = true;
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.6, 16, 24, 1, true), new THREE.MeshBasicMaterial({ map: beamTex, color: '#6fe3ff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  beam.position.y = 8;
  beam.visible = false;
  const light = new THREE.PointLight('#6fe3ff', 0, 12, 1.6);
  light.position.y = 1.6;
  g.add(dais, rim, disc, crystal, beam, light);
  return { group: g, x, z, disc, crystal, crystalMat, runeMat, beam, light };
}
