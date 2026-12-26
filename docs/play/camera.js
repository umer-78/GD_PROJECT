// The camera: over the shoulder while you play, circling the maze behind the menu.
import { clamp, damp, LOOK_AHEAD, LOOK_Y, reduceMotion, S, WALL_H, wrap } from './tuning.js';
import { camera, followSun } from './stage.js';
import { cam, level, PITCH, player, state } from './world.js';

export function updateCamera(dt) {
  if (state.mode === 'menu' || state.mode === 'loading') {
    // a slow fly-round of the maze behind the menu
    const w = level.grid[0].length * S, h = level.grid.length * S, R = Math.max(w, h) * 0.72;
    cam.orbit += dt * (reduceMotion ? 0 : 0.05);
    camera.position.set(w / 2 + Math.sin(cam.orbit + 0.8) * R, R * 0.95, h / 2 + Math.cos(cam.orbit + 0.8) * R);
    camera.lookAt(w / 2, 0, h / 2);
    followSun(w / 2, h / 2, Math.max(w, h) / 2 + 4);
    return;
  }
  cam.yaw += wrap(cam.yawTarget - cam.yaw) * damp(10, dt);
  cam.dist += (cam.distTarget - cam.dist) * damp(8, dt);
  // the camera never drops to wall height: at every zoom it looks down from above the walls,
  // so it can never end up inside one
  const minPitch = Math.max(PITCH.min, Math.asin(Math.min(1, (WALL_H + 0.7 - LOOK_Y) / cam.dist)));
  cam.pitch = clamp(cam.pitch, minPitch, PITCH.max);
  // aim a little ahead of the explorer, so more of the maze in front is on screen than behind
  const tx = player.x - Math.sin(cam.yaw) * LOOK_AHEAD, tz = player.z - Math.cos(cam.yaw) * LOOK_AHEAD;
  const across = Math.cos(cam.pitch) * cam.dist;
  camera.position.set(tx + Math.sin(cam.yaw) * across, LOOK_Y + Math.sin(cam.pitch) * cam.dist, tz + Math.cos(cam.yaw) * across);
  if (cam.shake > 0) {
    camera.position.x += (Math.random() - 0.5) * cam.shake;
    camera.position.z += (Math.random() - 0.5) * cam.shake;
    cam.shake = Math.max(0, cam.shake - dt * 1.2);
  }
  camera.lookAt(tx, LOOK_Y, tz);
  followSun(player.x, player.z, 22);
}
