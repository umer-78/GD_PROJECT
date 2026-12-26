// Turns a level definition into a maze you can walk in.
import * as THREE from './vendor/three.module.min.js';
import { parTime, stoneOf, tour, unpackRun } from './temple.js';
import { cells, centre, generate, isWall, layout, rng } from './maze.js';
import { MAX_HP, PEBBLE, S, shade, SPEED, TAU, THEMES, WALL_H } from './tuning.js';
import { ghosts, progress } from './progress.js';
import { hemi, scene, sun } from './stage.js';
import { floorTexture, topTexture, wallTexture } from './textures.js';
import { disposeGroup, GEO, glow, makeCone, makeExit, makePotion, makeSentry, makeTorch, makeTrap, MAT } from './props.js';
import { cam, hero, level, player, setLevel } from './world.js';

/** Take the old maze off the scene and put this one there, with the explorer at its entrance. */
export function buildLevel(def) {
  if (level) {
    scene.remove(level.group);
    disposeGroup(level.group);
  }
  const index = def.index ?? -1, theme = THEMES[stoneOf(def)];
  const grid = generate(def.cells, def.cells, rng(def.seed));
  const plan = layout(grid, def, rng(def.seed * 7919 + 1));
  const group = new THREE.Group();
  paintSky(theme);
  layFloor(group, grid, theme, def.seed);
  const blocks = raiseWalls(group, grid, theme, def.seed);
  dress(group, grid, blocks, theme, def.seed);
  const exit = makeExit(...centre(S, ...plan.exit));
  group.add(exit.group);
  scene.add(group);

  const way = tour(grid, plan.start, plan.coins, plan.exit);
  setLevel({
    index, def, theme, grid, plan, group, exit, way,
    coins: placeCoins(group, plan), potions: placePotions(group, plan), traps: placeTraps(group, plan),
    sentries: placeSentries(group, plan), torches: hangTorches(group, grid, def),
    par: parTime(way.steps, S, SPEED.walk), penalty: 0, hints: 0, gentle: progress.gentle,
    pebbles: PEBBLE.count, flying: [], rings: [], lights: [], trail: [], marks: [], ghost: unpackRun(ghosts[def.key]),
    orbs: [], open: false, collected: 0, time: 0, hits: 0, lastCause: 'orb', exitNag: -9, fullNag: -9,
    seen: new Uint8Array(grid[0].length * grid.length), lastTile: [-1, -1], mapDirty: true,
  });
  resetPlayer();
}

function paintSky(theme) {
  scene.background.set(theme.fog);
  scene.fog.color.set(theme.fog);
  hemi.color.set(theme.sky);
  hemi.groundColor.set(theme.ground);
  sun.color.set(theme.sun);
}

function layFloor(group, grid, theme, seed) {
  const w = grid[0].length, h = grid.length, map = floorTexture(theme, seed);
  map.repeat.set(w, h);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(w * S, h * S), new THREE.MeshStandardMaterial({ map, roughness: 0.92 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set((w * S) / 2, 0.001, (h * S) / 2);
  floor.receiveShadow = true;
  group.add(floor);
}

/** Every wall is one instanced block, so a whole maze of them is a single draw call. */
function raiseWalls(group, grid, theme, seed) {
  const blocks = [];
  grid.forEach((row, z) => row.forEach((wall, x) => { if (wall) blocks.push([x, z]); }));
  const side = new THREE.MeshStandardMaterial({ map: wallTexture(theme, seed), roughness: 0.9 });
  const top = new THREE.MeshStandardMaterial({ map: topTexture(theme, seed), roughness: 0.95 });
  const walls = new THREE.InstancedMesh(GEO.wall, [side, side, top, side, side, side], blocks.length);
  const m = new THREE.Matrix4(), tint = new THREE.Color(), r = rng(seed + 99);
  blocks.forEach(([x, z], k) => {
    m.makeTranslation((x + 0.5) * S, WALL_H / 2, (z + 0.5) * S);
    walls.setMatrixAt(k, m);
    walls.setColorAt(k, tint.setScalar(0.86 + r() * 0.2));
  });
  walls.castShadow = walls.receiveShadow = true;
  group.add(walls);
  return blocks;
}

function placeCoins(group, plan) {
  return plan.coins.map(([tx, tz], k) => {
    const [x, z] = centre(S, tx, tz);
    const g = new THREE.Group();
    g.position.set(x, 1, z);
    const coin = new THREE.Mesh(GEO.coin, MAT.coin);
    coin.castShadow = true;
    g.add(coin, glow('#ffcf4a', 1.5));
    group.add(g);
    return { group: g, coin, x, z, taken: false, phase: k * 0.7 };
  });
}

function placePotions(group, plan) {
  return plan.potions.map(([tx, tz], k) => {
    const [x, z] = centre(S, tx, tz);
    const g = makePotion();
    g.position.set(x, 0.8, z);
    group.add(g);
    return { group: g, x, z, taken: false, phase: k * 1.9 };
  });
}

function placeTraps(group, plan) {
  return plan.traps.map(([tx, tz], k) => {
    const [x, z] = centre(S, tx, tz), { group: g, plate, spikes } = makeTrap();
    g.position.set(x, 0, z);
    group.add(g);
    return { group: g, plate, spikes, x, z, offset: k * 1.13, phase: 'down', hitCycle: -1 };
  });
}

function placeSentries(group, plan) {
  return plan.guards.map((guard, k) => {
    const model = makeSentry();
    const route = guard.route.map(([tx, tz]) => centre(S, tx, tz));
    const [x, z] = route[0];
    const cone = makeCone();
    group.add(model.group, cone);
    const facing = route.length > 1 ? Math.atan2(route[1][0] - x, route[1][1] - z) : 0;
    return { ...model, cone, route, tiles: guard.route, path: [], step: 0, away: false, idx: 0, dir: 1, wait: 0, x, z, facing, state: 'patrol', cooldown: 1, chargeT: 0, lostT: 0, searchT: 0, visible: false, bob: k * 1.3 };
  });
}

function hangTorches(group, grid, def) {
  const torches = [], r = rng(def.seed + 5);
  const spots = cells(grid).map((c) => [r(), c]).sort((a, b) => a[0] - b[0]).map(([, c]) => c);
  for (const [tx, tz] of spots.slice(0, Math.round(def.cells * 1.4))) {
    const faces = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dz]) => isWall(grid, tx + dx, tz + dz));
    if (!faces.length) continue;
    const [dx, dz] = faces[Math.floor(r() * faces.length)];
    const [cx, cz] = centre(S, tx, tz);
    const t = makeTorch();
    t.group.position.set(cx + dx * (S / 2 - 0.02), 1.55, cz + dz * (S / 2 - 0.02));
    t.group.rotation.y = Math.atan2(-dx, -dz);
    group.add(t.group);
    torches.push(t);
  }
  return torches;
}

// everything that makes the maze a place: the platform it stands on, ledges along the
// wall tops, ferns, loose stones. None of it can be walked into.
function dress(group, grid, blocks, theme, seed) {
  const w = grid[0].length, h = grid.length, r = rng(seed + 31), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), k = new THREE.Vector3(), tint = new THREE.Color();
  const many = (geo, material, list, shadow = true) => {
    const mesh = new THREE.InstancedMesh(geo, material, list.length);
    list.forEach(([x, y, z, turn, size, shade_], i) => {
      mesh.setMatrixAt(i, m.compose(p.set(x, y, z), q.setFromAxisAngle(up, turn), k.setScalar(size)));
      if (shade_) mesh.setColorAt(i, tint.setScalar(shade_));
    });
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    group.add(mesh);
  };
  const lips = [], ferns = [], rocks = [];
  for (const [x, z] of blocks) {
    const cx = (x + 0.5) * S, cz = (z + 0.5) * S;
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dz]) => {
      const X = x + dx, Z = z + dz, outside = X < 0 || Z < 0 || X >= w || Z >= h;
      if (!outside && grid[Z][X]) return;
      lips.push([cx + dx * (S / 2 - 0.08), WALL_H - 0.02, cz + dz * (S / 2 - 0.08), dx ? Math.PI / 2 : 0, 1]);
      if (!outside && r() < 0.22) rocks.push([cx + dx * (S / 2 + 0.2) + (dz ? (r() - 0.5) * 2 : 0), 0.08, cz + dz * (S / 2 + 0.2) + (dx ? (r() - 0.5) * 2 : 0), r() * TAU, 0.6 + r() * 0.9]);
    });
    if (r() < 0.5) for (let i = 0; i < 1 + r() * 2; i++) ferns.push([cx + (r() - 0.5) * 2, WALL_H, cz + (r() - 0.5) * 2, r() * TAU, 0.6 + r() * 0.8, 0.75 + r() * 0.5]);
  }
  const W = w * S, H = h * S;
  for (let i = 0; i < 90; i++) {   // undergrowth round the platform
    const side = i % 4, along = r(), off = 3.4 + r() * 9;
    const [x, z] = side === 0 ? [along * W, -off] : side === 1 ? [along * W, H + off] : side === 2 ? [-off, along * H] : [W + off, along * H];
    ferns.push([x, off < 5 ? -0.7 : -1.4, z, r() * TAU, 1.4 + r() * 2, 0.6 + r() * 0.4]);
  }
  many(GEO.lip, new THREE.MeshStandardMaterial({ color: shade(theme.stone, 0.16), roughness: 0.85 }), lips);
  many(GEO.fern, new THREE.MeshStandardMaterial({ color: shade(theme.moss, 0.06), roughness: 0.9, side: THREE.DoubleSide, flatShading: true }), ferns, false);
  many(GEO.rock, new THREE.MeshStandardMaterial({ color: theme.stone, roughness: 0.95, flatShading: true }), rocks);
  const step = new THREE.MeshStandardMaterial({ color: shade(theme.stone, -0.25), roughness: 0.95 });
  [[2.6, 0.7, -0.36], [6.4, 0.7, -1.06]].forEach(([out, high, y]) => {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(W + out, high, H + out), step);
    slab.position.set(W / 2, y, H / 2);
    slab.receiveShadow = true;
    group.add(slab);
  });
  const land = new THREE.Mesh(new THREE.CircleGeometry(230, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: shade(theme.ground, -0.1), roughness: 1 }));
  land.position.set(W / 2, -1.42, H / 2);
  land.receiveShadow = true;
  group.add(land);
}

function resetPlayer() {
  const [sx, sz] = level.plan.start;
  [player.x, player.z] = centre(S, sx, sz);
  Object.assign(player, { vx: 0, vz: 0, hp: MAX_HP, dashT: 0, dashCd: 0, hurtT: 0, dodged: null });
  // face down the first open corridor, with the camera behind
  const [dx, dz] = [[1, 0], [0, 1], [-1, 0], [0, -1]].find(([a, b]) => !isWall(level.grid, sx + a, sz + b)) || [0, 1];
  player.facing = Math.atan2(dx, dz);
  cam.yaw = cam.yawTarget = Math.atan2(-dx, -dz);
  cam.pitch = 1.05;
  cam.dist = cam.distTarget = 10.5;
  cam.shake = 0;
  hero.group.position.set(player.x, 0, player.z);
  hero.group.rotation.y = player.facing;
  hero.group.visible = true;
}
