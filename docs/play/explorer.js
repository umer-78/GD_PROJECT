// The explorer: walking, dashing, being hit.
import { collide } from './maze.js';
import { $, CAUSES, damp, DASH, GENTLE, HURT_GRACE, PLAYER_R, S, SPEED, turnTowards } from './tuning.js';
import { progress } from './progress.js';
import { stride } from './props.js';
import { cam, endings, hero, level, player, state } from './world.js';
import { particles } from './effects.js';
import { sound } from './sound.js';
import { keys, moveInput } from './input.js';
import { toast } from './hud.js';

export function dash() {
  if (state.mode !== 'play' || player.dashCd > 0 || player.dashT > 0) return;
  const [ix, iz] = moveInput();
  let dx = Math.sin(player.facing), dz = Math.cos(player.facing);
  if (ix || iz) {
    dx = Math.cos(cam.yaw) * ix - Math.sin(cam.yaw) * iz;
    dz = -Math.sin(cam.yaw) * ix - Math.cos(cam.yaw) * iz;
  }
  const len = Math.hypot(dx, dz) || 1;
  Object.assign(player, { dashX: dx / len, dashZ: dz / len, dashT: DASH.time, dashCd: DASH.cooldown });
  player.facing = Math.atan2(dx, dz);
  sound.play('dash');
}

export function hurt(cause, from) {
  if (state.mode !== 'play' || player.hurtT > 0 || player.dashT > 0) return false;
  const { short } = CAUSES[cause], damage = CAUSES[cause].damage * (level.gentle ? GENTLE.damage : 1);
  player.hp = Math.max(0, player.hp - damage);
  player.hurtT = HURT_GRACE;
  level.hits++;
  level.lastCause = cause;
  level.marks.push([player.x, player.z]);
  cam.shake = progress.shake ? 0.35 : 0;
  sound.play('hurt');
  const flash = $('hurt');
  flash.classList.add('on');
  requestAnimationFrame(() => requestAnimationFrame(() => flash.classList.remove('on')));
  if (from) pointAt(from.x, from.z);
  toast(`${short} −${Math.ceil(damage)}`, 'bad');
  if (player.hp <= 0) endings.lost();
  return true;
}

// an arrow round the middle of the screen, pointing at whoever hit you
function pointAt(x, z) {
  const dx = x - player.x, dz = z - player.z;
  const ahead = -dx * Math.sin(cam.yaw) - dz * Math.cos(cam.yaw);
  const right = dx * Math.cos(cam.yaw) - dz * Math.sin(cam.yaw);
  const el = $('hitArrow');
  el.style.setProperty('--a', `${Math.atan2(right, ahead)}rad`);
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
}

export function updatePlayer(dt) {
  const [ix, iz] = moveInput();
  const running = keys.has('ShiftLeft') || keys.has('ShiftRight');
  const speed = running ? SPEED.run : SPEED.walk;
  // camera-relative: "up" on the stick or W always walks away from the camera
  const wx = (Math.cos(cam.yaw) * ix - Math.sin(cam.yaw) * iz) * speed;
  const wz = (-Math.sin(cam.yaw) * ix - Math.cos(cam.yaw) * iz) * speed;
  player.dashCd = Math.max(0, player.dashCd - dt);
  player.hurtT = Math.max(0, player.hurtT - dt);
  if (player.dashT > 0) {
    player.dashT -= dt;
    player.vx = player.dashX * DASH.speed;
    player.vz = player.dashZ * DASH.speed;
    particles.burst(player.x, 0.9, player.z, '#8fd3ff', 2, 0.6, 0.5, 0.35);
  } else {
    const k = damp(ix || iz ? 14 : 10, dt);
    player.vx += (wx - player.vx) * k;
    player.vz += (wz - player.vz) * k;
  }
  const x0 = player.x, z0 = player.z;
  // short steps, so a fast dash cannot skip through the corner of a wall
  const steps = Math.max(1, Math.ceil((Math.hypot(player.vx, player.vz) * dt) / 0.2));
  for (let i = 0; i < steps; i++) {
    [player.x, player.z] = collide(level.grid, S, player.x + (player.vx * dt) / steps, player.z + (player.vz * dt) / steps, PLAYER_R);
  }
  for (const s of level.sentries) {   // sentries are solid
    const dx = player.x - s.x, dz = player.z - s.z, d = Math.hypot(dx, dz), min = PLAYER_R + 0.55;
    if (d < min && d > 1e-6) [player.x, player.z] = collide(level.grid, S, s.x + (dx / d) * min, s.z + (dz / d) * min, PLAYER_R);
  }
  const moved = Math.hypot(player.x - x0, player.z - z0) / Math.max(dt, 1e-6);
  if (Math.hypot(player.vx, player.vz) > 0.4) player.facing = turnTowards(player.facing, Math.atan2(player.vx, player.vz), dt * 14);
  const k = Math.min(1, moved / SPEED.run);
  stride(hero, moved * dt, k, player.dashT > 0 ? 0.35 : 0.08 * k, dt);
  hero.group.position.set(player.x, 0, player.z);
  hero.group.rotation.y = player.facing;
  hero.group.visible = player.hurtT <= 0 || Math.floor(player.hurtT * 12) % 2 === 0;   // blink while invulnerable
}
