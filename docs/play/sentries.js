// The sentries and what they fire.
import * as THREE from './vendor/three.module.min.js';
import { centre, isWall, lineOfSight, path, tileOf } from './maze.js';
import { clamp, GENTLE, ORB, PLAYER_R, S, SIGHT, turnTowards, wrap } from './tuning.js';
import { MARKS } from './textures.js';
import { GEO, glow, MAT, updateCone } from './props.js';
import { level, player, state } from './world.js';
import { particles } from './effects.js';
import { sound } from './sound.js';
import { toast } from './hud.js';
import { hurt } from './explorer.js';

export function walkTo(s, tile, mode) {
  s.path = path(level.grid, tileOf(S, s.x, s.z), tile).map(([tx, tz]) => centre(S, tx, tz));
  s.step = Math.min(1, s.path.length - 1);
  s.state = mode;
  s.away = true;
}

export function updateSentry(s, dt) {
  think(s, dt);
  show(s);
}

/** What the sentry knows and does: patrol, notice, turn, charge, fire, search, go back. */
function think(s, dt) {
  const L = level;
  const dx = player.x - s.x, dz = player.z - s.z, dist = Math.hypot(dx, dz);
  const toward = Math.atan2(dx, dz);
  const los = dist < SIGHT.range + 6 && lineOfSight(L.grid, S, s.x, s.z, player.x, player.z);
  const sees = !state.peaceful && los && (dist < SIGHT.sense || (dist < SIGHT.range && Math.abs(wrap(toward - s.facing)) < SIGHT.fov / 2));
  s.visible = (los && dist < 18) || dist < 6;
  if (sees && s.state !== 'alert' && s.state !== 'charge') {
    s.state = 'alert';
    s.cooldown = Math.max(s.cooldown, 0.4);   // a moment to react before the first charge
    sound.play('alert', dist);
  }
  if (s.state === 'alert') {
    s.facing = turnTowards(s.facing, toward, SIGHT.turn * dt);
    if (sees) s.lostT = 0;
    else if ((s.lostT += dt) > 0.6) { s.state = 'search'; s.searchT = 2.5; }
    if (sees) s.cooldown -= dt;
    if (sees && s.cooldown <= 0 && Math.abs(wrap(toward - s.facing)) < 0.2) {
      s.state = 'charge';
      s.chargeT = SIGHT.charge * (L.gentle ? GENTLE.wait : 1);
      sound.play('charge', dist);
    }
  } else if (s.state === 'charge') {
    s.facing = turnTowards(s.facing, toward, SIGHT.turn * 0.5 * dt);   // it tracks you while charging, but slowly
    if ((s.chargeT -= dt) <= 0) {
      fire(s, dist);
      s.cooldown = L.def.fireEvery * (L.gentle ? GENTLE.wait : 1);
      s.state = sees ? 'alert' : 'search';
      s.searchT = 2.5;
    }
  } else if (s.state === 'search') {
    s.facing += Math.sin(L.time * 2.4 + s.bob) * dt * 1.8;   // looks around for you
    if ((s.searchT -= dt) <= 0) {
      if (s.away) walkTo(s, s.tiles[s.idx], 'return');   // back to where it left its route
      else s.state = 'patrol';
    }
  } else if (s.state === 'lured' || s.state === 'return') {
    if (follow(s, dt, dist)) {
      s.away = s.state === 'lured';
      s.state = s.state === 'lured' ? 'search' : 'patrol';
    }
  } else {
    patrol(s, dt, dist);
  }
}

/** The same state as light: the cone, the eye and the mark over its head. */
function show(s) {
  const L = level;
  const charging = s.state === 'charge' ? clamp(1 - s.chargeT / (SIGHT.charge * (L.gentle ? GENTLE.wait : 1)), 0, 1) : 0;
  const hostile = s.state === 'alert' || s.state === 'charge', curious = s.state === 'search' || s.state === 'lured';
  s.cone.material.color.set(hostile ? '#ff4d4d' : curious ? '#ffe066' : '#ffb347');
  s.cone.material.opacity = hostile ? 0.24 : 0.15;
  s.eyeMat.emissive.set(hostile ? '#ff2a1a' : '#ff9a1f');
  s.eyeMat.emissiveIntensity = 2.2 + charging * 7;
  s.eye.scale.setScalar(1 + charging * 0.7);
  s.eyeGlow.material.color.set(hostile ? '#ff3a2a' : '#ff9a1f');
  s.eyeGlow.scale.setScalar(1.3 + charging * 2.2);
  s.mark.visible = hostile || curious;
  s.mark.material.map = curious ? MARKS.search : MARKS.alert;
  s.group.position.set(s.x, 0, s.z);
  s.group.rotation.y = s.facing;
  updateCone(s, L.grid);
}

function patrol(s, dt, playerDist) {
  if (s.route.length < 2) { s.facing += 0.7 * dt; return; }   // a sentry without a route scans in place
  if (s.wait > 0) { s.wait -= dt; s.facing += Math.sin(level.time * 1.7 + s.bob) * dt; return; }
  const [tx, tz] = s.route[s.idx];
  const dx = tx - s.x, dz = tz - s.z, d = Math.hypot(dx, dz);
  if (d < 0.05) {
    if (s.idx + s.dir < 0 || s.idx + s.dir >= s.route.length) {   // turn back at the ends
      s.dir *= -1;
      s.wait = 0.8;
    }
    s.idx += s.dir;
    return;
  }
  walkStep(s, dx, dz, d, dt, playerDist);
}

function walkStep(s, dx, dz, d, dt, playerDist) {
  const want = Math.atan2(dx, dz);
  s.facing = turnTowards(s.facing, want, SIGHT.turn * dt);
  if (Math.abs(wrap(want - s.facing)) < 0.3 && playerDist > 1.3) {
    const step = Math.min(d, SIGHT.speed * dt);
    s.x += (dx / d) * step;
    s.z += (dz / d) * step;
  }
}

// along s.path, one tile at a time; true once it is at the end
function follow(s, dt, playerDist) {
  const to = s.path[s.step];
  if (!to) return true;
  const dx = to[0] - s.x, dz = to[1] - s.z, d = Math.hypot(dx, dz);
  if (d < 0.05) return ++s.step >= s.path.length;
  walkStep(s, dx, dz, d, dt, playerDist);
  return false;
}

function fire(s, dist) {
  const dx = Math.sin(s.facing), dz = Math.cos(s.facing);
  const mesh = new THREE.Mesh(GEO.orb, MAT.orb);
  mesh.add(glow('#ff5a3c', 1.8));
  const x = s.x + dx * 0.6, z = s.z + dz * 0.6;
  mesh.position.set(x, 1.2, z);
  level.group.add(mesh);
  level.orbs.push({ mesh, x, z, dx, dz, life: ORB.life, from: s });
  sound.play('fire', dist);
}

export function updateOrbs(dt) {
  const L = level;
  for (const o of L.orbs) {
    o.life -= dt;
    o.x += o.dx * ORB.speed * dt;
    o.z += o.dz * ORB.speed * dt;
    o.mesh.position.set(o.x, 1.2, o.z);
    if (o.life <= 0 || isWall(L.grid, ...tileOf(S, o.x, o.z))) {
      o.dead = true;
      particles.burst(o.x - o.dx * 0.3, 1.2, o.z - o.dz * 0.3, '#ff7a4a', 10, 2, 1.5, 0.4);
      continue;
    }
    if (Math.hypot(player.x - o.x, player.z - o.z) < PLAYER_R + ORB.radius) {
      if (hurt('orb', o.from)) {
        player.vx += o.dx * 7;
        player.vz += o.dz * 7;
        o.dead = true;
        particles.burst(o.x, 1.2, o.z, '#ff5a3c', 16, 3, 2, 0.5);
      } else if (player.dashT > 0 && player.dodged !== o) {   // dashed straight through it
        player.dodged = o;
        sound.play('dodge');
        toast('Dodged!', 'good');
      }
    }
  }
  for (const o of L.orbs) if (o.dead) L.group.remove(o.mesh);
  L.orbs = L.orbs.filter((o) => !o.dead);
}
