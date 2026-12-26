// The model on the project page: the temple your word builds, standing on a table, with an
// explorer walking the short way round. site.js loads this file last, and only where there is WebGL.
import * as THREE from './play/vendor/three.module.min.js';
import { rayDistance, rng } from './play/maze.js';

const canvas = document.getElementById('diorama'), box = document.getElementById('model');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = matchMedia('(max-width: 900px)');
const light = new URLSearchParams(location.search).get('test') === 'light';   // tests run without a graphics card
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const HIGH = 0.95, STEPS = 26, RAYS = 22;   // wall height, footprints behind the explorer, rays in a sentry's light

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(light ? 0.4 : Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.shadowMap.enabled = !light;
renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, 1, 300), spin = new THREE.Group();
scene.add(spin);
scene.add(new THREE.HemisphereLight('#cfe0ff', '#5a4a44', 1.25));
const sun = new THREE.DirectionalLight('#ffdca8', 3);
sun.position.set(-16, 26, 12);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.03;
Object.assign(sun.shadow.camera, { left: -19, right: 19, top: 19, bottom: -19, near: 1, far: 70 });
scene.add(sun);

const M = {
  coin: new THREE.MeshStandardMaterial({ color: '#ffc93c', emissive: '#a86400', emissiveIntensity: 0.7, roughness: 0.35, metalness: 0.4 }),
  skin: new THREE.MeshStandardMaterial({ color: '#e7b48b' }), shirt: new THREE.MeshStandardMaterial({ color: '#fdf3dd' }), hat: new THREE.MeshStandardMaterial({ color: '#8a4a22' }),
  head: new THREE.MeshStandardMaterial({ color: '#6a5a9a', flatShading: true, roughness: 0.6 }), eye: new THREE.MeshBasicMaterial({ color: '#ffb347' }),
  cone: new THREE.MeshBasicMaterial({ color: '#ffb347', transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide }),
  beam: new THREE.MeshBasicMaterial({ color: '#8fe9ff', transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }),
  trail: new THREE.MeshBasicMaterial({ color: '#ff6a4d' }), exit: new THREE.MeshStandardMaterial({ color: '#8fe9ff', emissive: '#1a86b6', emissiveIntensity: 0.8, flatShading: true }),
  spike: new THREE.MeshStandardMaterial({ color: '#d9541e', emissive: '#7a2400', emissiveIntensity: 0.5 }),
};
const G = {
  block: new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), coin: new THREE.CylinderGeometry(0.26, 0.26, 0.09, 20).rotateX(Math.PI / 2),
  body: new THREE.CapsuleGeometry(0.17, 0.26, 4, 10), ball: new THREE.SphereGeometry(0.15, 14, 10), brim: new THREE.CylinderGeometry(0.28, 0.28, 0.03, 20), crown: new THREE.CylinderGeometry(0.13, 0.16, 0.14, 14),
  rock: new THREE.IcosahedronGeometry(0.3, 0), eye: new THREE.SphereGeometry(0.1, 10, 8), dot: new THREE.BoxGeometry(0.2, 0.04, 0.2), gem: new THREE.OctahedronGeometry(0.3, 0),
  beam: new THREE.CylinderGeometry(0.3, 0.36, 7, 20, 1, true).translate(0, 3.5, 0), plate: new THREE.BoxGeometry(0.74, 0.05, 0.74),
};
const keep = new Set([...Object.values(M), ...Object.values(G)]);
const matrix = new THREE.Matrix4(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
let live = null;   // the temple on the table now
let clockNow = 0, before = performance.now(), angle = 0.72, pull = null, idle = 0, on = true;

function clear() {
  if (!live) return;
  spin.remove(live.group);
  live.group.traverse((o) => {
    if (o.geometry && !keep.has(o.geometry)) o.geometry.dispose();
    if (o.material && !keep.has(o.material)) o.material.dispose();
    if (o.isInstancedMesh) o.dispose();
  });
}

function mesh(geometry, material, y = 0, shadow = false) {
  const m = new THREE.Mesh(geometry, material);
  m.position.y = y;
  m.castShadow = shadow;
  return m;
}

/** Three slabs under the maze. The top one is dark, so corridors and coins read from across the room. */
function slabs(n, stone) {
  return [[n + 0.02, -0.25, 0.36], [n + 1.6, -0.76, 0.42], [n + 3.2, -1.27, 0.24]].map(([size, y, k]) => {
    const m = mesh(new THREE.BoxGeometry(size, 0.5, size), new THREE.MeshStandardMaterial({ color: stone.clone().multiplyScalar(k), roughness: 0.9 }), y, true);
    m.receiveShadow = true;
    return m;
  });
}

function wallsOf({ grid, def }, stone) {
  const blocks = [], r = rng(def.seed + 3), tint = new THREE.Color();
  grid.forEach((row, z) => row.forEach((wall, x) => { if (wall) blocks.push([x, z]); }));
  const walls = new THREE.InstancedMesh(G.block, new THREE.MeshStandardMaterial({ roughness: 0.88 }), blocks.length);
  blocks.forEach((b, i) => { walls.setColorAt(i, tint.copy(stone).multiplyScalar(0.92 + r() * 0.22)); });
  walls.castShadow = walls.receiveShadow = true;
  walls.frustumCulled = false;
  return { walls, blocks };
}

function sentry(guard, i) {
  const head = new THREE.Group(), eye = mesh(G.eye, M.eye, 0.57), geo = new THREE.BufferGeometry(), index = [];
  eye.position.z = 0.25;
  head.add(mesh(G.rock, M.head, 0.55, true), eye);
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((RAYS + 2) * 3), 3));
  for (let k = 1; k <= RAYS; k++) index.push(0, k, k + 1);
  geo.setIndex(index);
  const cone = mesh(geo, M.cone, 0.05);
  cone.frustumCulled = false;
  return { head, cone, route: guard.route, at: i * 0.7, dir: 1, face: 0 };
}

function explorer() {
  const g = new THREE.Group();
  g.add(mesh(G.body, M.shirt, 0.34, true), mesh(G.ball, M.skin, 0.68, true), mesh(G.brim, M.hat, 0.77, true), mesh(G.crown, M.hat, 0.85, true));
  g.scale.setScalar(1.15);
  return g;
}

function place(t, rise) {
  clear();
  const group = new THREE.Group(), n = t.grid.length, stone = new THREE.Color(t.stone);
  const at = ([x, z], y = 0) => new THREE.Vector3(x + 0.5 - n / 2, y, z + 0.5 - n / 2);
  const { walls, blocks } = wallsOf(t, stone);
  const coins = t.plan.coins.map((c) => {
    const m = mesh(G.coin, M.coin, 0, true);
    m.position.copy(at(c, 0.42));
    return { mesh: m, key: c.join() };
  });
  const plates = t.plan.traps.map((p) => {
    const m = mesh(G.plate, M.spike);
    m.position.copy(at(p, 0.03));
    return m;
  });
  const exit = new THREE.Group(), gem = mesh(G.gem, M.exit, 0.6), beam = mesh(G.beam, M.beam);
  exit.position.copy(at(t.plan.exit));
  exit.add(gem, beam);
  const sentries = t.plan.guards.map(sentry), hero = explorer(), trail = new THREE.InstancedMesh(G.dot, M.trail, STEPS);
  trail.frustumCulled = false;
  group.add(...slabs(n, stone), walls, ...coins.map((c) => c.mesh), ...plates, exit, ...sentries.flatMap((s) => [s.head, s.cone]), hero, trail);
  spin.add(group);
  const wait = blocks.map(([x, z]) => Math.hypot(x - 1, z - 1) / (n * 1.4));   // the wall nearest the entrance rises first
  live = { t, n, group, walls, blocks, wait, coins, gem, beam, sentries, hero, trail, at, born: rise ? clockNow : -99, walk: 0, got: 0 };
  beam.visible = false;
  raise(rise ? 0 : 9);
  frame();
}

// walls rise from the entrance outwards
function raise(s) {
  const { walls, blocks, wait, n } = live;
  blocks.forEach(([x, z], i) => {
    const k = clamp((s - wait[i] * 0.9) / 0.55, 0, 1), e = k === 1 ? 1 : 1 - (1 - k) ** 3 + Math.sin(k * Math.PI) * 0.14;
    walls.setMatrixAt(i, matrix.makeScale(1, Math.max(0.001, HIGH * e), 1).setPosition(x + 0.5 - n / 2, 0, z + 0.5 - n / 2));
  });
  walls.instanceMatrix.needsUpdate = true;
  live.risen = s > 1.6;
}

const point = (tiles, s) => {   // s tiles along a route
  const i = clamp(Math.floor(s), 0, tiles.length - 1), j = Math.min(i + 1, tiles.length - 1), k = clamp(s - i, 0, 1);
  return [tiles[i][0] + (tiles[j][0] - tiles[i][0]) * k, tiles[i][1] + (tiles[j][1] - tiles[i][1]) * k, tiles[j][0] - tiles[i][0], tiles[j][1] - tiles[i][1]];
};
const turn = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

function move(dt) {
  const L = live, { tiles } = L.t.way, age = clockNow - L.born;
  if (!L.risen) raise(age);
  if (age > 1.5) L.walk += dt * 3.4;
  if (L.walk > tiles.length + 7) {   // out, a pause, and round again
    L.walk = 0;
    L.got = 0;
    for (const c of L.coins) c.mesh.visible = true;
  }
  walkHero(L, tiles);
  L.beam.visible = L.got === L.coins.length;
  leaveTrail(L, tiles);
  for (const c of L.coins) c.mesh.rotation.y = clockNow * 2;
  L.gem.rotation.y = clockNow;
  for (const s of L.sentries) watch(s, dt);
}

function walkHero(L, tiles) {
  const [x, z, dx, dz] = point(tiles, L.walk), bounce = L.walk < tiles.length - 1 ? Math.abs(Math.sin(L.walk * 5)) * 0.07 : 0;
  L.hero.position.copy(L.at([x, z], bounce));
  if (dx || dz) L.hero.rotation.y = turn(L.hero.rotation.y, Math.atan2(dx, dz), 0.2);
  const here = `${Math.round(x)},${Math.round(z)}`;
  for (const c of L.coins) if (c.mesh.visible && c.key === here) { c.mesh.visible = false; L.got++; }
}

function leaveTrail(L, tiles) {
  for (let i = 0; i < STEPS; i++) {
    const s = L.walk - 0.6 - i * 0.5;
    if (s < 0 || L.walk > tiles.length + 5) { L.trail.setMatrixAt(i, zero); continue; }
    const [x, z] = point(tiles, s), p = L.at([x, z], 0.04), k = 1 - i / (STEPS + 2);
    L.trail.setMatrixAt(i, matrix.makeScale(k, 1, k).setPosition(p.x, p.y, p.z));
  }
  L.trail.instanceMatrix.needsUpdate = true;
}

/** A sentry walks its route and back, and its light stops at the walls. */
function watch(s, dt) {
  const last = s.route.length - 1;
  s.at += s.dir * dt * 0.75;
  if (s.at > last) { s.at = last; s.dir = -1; }
  if (s.at < 0) { s.at = 0; s.dir = 1; }
  const [x, z, dx, dz] = point(s.route, s.at);
  if (dx || dz) s.face = turn(s.face, Math.atan2(dx * s.dir, dz * s.dir), Math.min(1, dt * 5));
  else if (!last) s.face += dt * 0.7;
  s.head.position.copy(live.at([x, z]));
  s.head.rotation.y = s.face;
  const a = s.cone.geometry.attributes.position, set = (i, px, pz) => { a.array[i * 3] = px - live.n / 2; a.array[i * 3 + 2] = pz - live.n / 2; };
  set(0, x + 0.5, z + 0.5);
  for (let i = 0; i <= RAYS; i++) {
    const g = s.face - 0.875 + (i / RAYS) * 1.75, rx = Math.sin(g), rz = Math.cos(g), d = rayDistance(live.t.grid, 1, x + 0.5, z + 0.5, rx, rz, 4);
    set(i + 1, x + 0.5 + rx * d, z + 0.5 + rz * d);
  }
  a.needsUpdate = true;
}

/** The model stands to the right of the words, or under them on a phone. */
function frame() {
  const w = box.clientWidth, h = box.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  const n = live ? live.n : 13, R = (n + 5) / 2;
  const reach = small.matches ? R * 1.24 : R * 1.2, half = Math.tan((camera.fov * Math.PI) / 360);
  const room = small.matches ? 1 : clamp((w - 560) / w, 0.42, 0.66);   // the share of the width the words leave free
  const d = Math.max(reach / (half * 1.08), reach / (half * camera.aspect * room));
  camera.position.set(0, d * 0.7, d * 0.72);
  camera.lookAt(0, -0.4, 0);
  camera.setViewOffset(w, h, small.matches ? 0 : -w * (0.5 - room / 2) * 1.16, small.matches ? 0 : -h * 0.02, w, h);
}
new ResizeObserver(frame).observe(box);

canvas.addEventListener('pointerdown', (e) => { pull = { id: e.pointerId, x: e.clientX }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => { if (pull?.id === e.pointerId) { angle += (e.clientX - pull.x) * 0.008; pull.x = e.clientX; idle = 0; } });
for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, () => { pull = null; });
new IntersectionObserver(([e]) => { on = e.isIntersecting; }).observe(canvas);   // nothing is drawn while it is off screen

function loop(now) {
  requestAnimationFrame(loop);
  const dt = clamp((now - before) / 1000, 0, 0.05);
  before = now;
  if (!on || !live || document.hidden) return;
  clockNow += dt;
  idle += dt;
  if (!still) {
    if (!pull && idle > 2) angle += dt * 0.07;
    move(dt);
  }
  spin.rotation.y += (angle - spin.rotation.y) * Math.min(1, dt * 8 + (still ? 1 : 0));
  renderer.render(scene, camera);
}
spin.rotation.y = angle;
requestAnimationFrame((t) => { before = t; loop(t); });

export function build(t, rise) {
  place(t, rise);
  live.walk = still ? t.way.tiles.length * 0.4 : 0;
  if (still) move(0);
}

/** For the browser tests. */
export const state = () => ({ blocks: live.blocks.length, coins: live.coins.length, got: live.got, walk: live.walk, risen: live.risen });
