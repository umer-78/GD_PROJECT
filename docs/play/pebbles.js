// Pebbles: every sentry within earshot leaves its route to look.
import * as THREE from './vendor/three.module.min.js';
import { rayDistance, tileOf } from './maze.js';
import { earshot } from './temple.js';
import { PEBBLE, plural, S } from './tuning.js';
import { GEO, glow, MAT } from './props.js';
import { level, player, state } from './world.js';
import { particles } from './effects.js';
import { sound } from './sound.js';
import { toast } from './hud.js';
import { walkTo } from './sentries.js';

export function throwPebble() {
  if (state.mode !== 'play') return;
  if (level.pebbles <= 0) { toast('No pebbles left'); return; }
  level.pebbles--;
  const dx = Math.sin(player.facing), dz = Math.cos(player.facing);
  const reach = Math.max(0.5, rayDistance(level.grid, S, player.x, player.z, dx, dz, PEBBLE.reach * S) - 0.6);
  const mesh = new THREE.Mesh(GEO.pebble, MAT.pebble);
  mesh.castShadow = true;
  mesh.add(glow('#ffe9b0', 0.9));
  level.group.add(mesh);
  level.flying.push({ mesh, x: player.x, z: player.z, dx, dz, reach, t: 0 });
  sound.play('throw');
}

export function updatePebbles(dt) {
  const L = level;
  for (const p of L.flying) {
    p.t = Math.min(1, p.t + (dt * PEBBLE.speed) / p.reach);
    const x = p.x + p.dx * p.reach * p.t, z = p.z + p.dz * p.reach * p.t;
    p.mesh.position.set(x, 1.3 * (1 - p.t) + 0.13 + 4 * p.t * (1 - p.t) * Math.min(1.4, p.reach * 0.14), z);
    p.mesh.rotation.x += dt * 9;
    if (p.t === 1 && !p.landed) {
      p.landed = true;
      noiseAt(x, z);
    }
  }
  L.flying = L.flying.filter((p) => !p.landed);   // the stone stays where it fell
  for (const g of L.rings) {
    g.t += dt / 1.1;
    g.mesh.scale.setScalar(0.4 + g.t * PEBBLE.hear * S * 0.45);
    g.mesh.material.opacity = 0.75 * (1 - g.t);
    if (g.t >= 1) {
      L.group.remove(g.mesh);
      g.mesh.material.dispose();
    }
  }
  L.rings = L.rings.filter((g) => g.t < 1);
}

function noiseAt(x, z) {
  const L = level, tile = tileOf(S, x, z), heard = earshot(L.grid, ...tile, PEBBLE.hear);
  sound.play('pebble', Math.hypot(player.x - x, player.z - z));
  particles.burst(x, 0.2, z, '#ffe2a0', 10, 1.6, 1.4, 0.4);
  const mesh = new THREE.Mesh(GEO.ring, new THREE.MeshBasicMaterial({ color: '#ffe9b0', transparent: true, opacity: 0.7, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  mesh.position.set(x, 0.14, z);
  L.group.add(mesh);
  L.rings.push({ mesh, t: 0 });
  let going = 0;
  for (const s of L.sentries) {
    const here = tileOf(S, s.x, s.z);
    if (s.state === 'alert' || s.state === 'charge' || !heard.has(here.join())) continue;
    walkTo(s, tile, 'lured');
    s.searchT = 2.6;
    going++;
  }
  toast(going ? `${plural(going, 'sentry', 'sentries')} heard that and ${going === 1 ? 'is' : 'are'} coming to look` : 'No sentry was near enough to hear it', going ? 'gold' : '');
}
