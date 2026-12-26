// Loaded only with ?test in the address: lets the browser tests steer the game and read its state.
import { centre, LEVELS } from './maze.js';
import { S, WALL_H } from './tuning.js';
import { progress } from './progress.js';
import { camera } from './stage.js';
import { events, level, phantom, player, state } from './world.js';
import { keys } from './input.js';
import { throwPebble } from './pebbles.js';
import { showWay } from './way.js';
import { animate, update } from './run.js';
import { updateCamera } from './camera.js';
import { startDaily, startLevel, startWord } from './menu.js';

window.__game = {
  S, WALL_H, LEVELS,
  start: startLevel,
  startWord, startDaily, throwPebble, showWay,
  settings: () => ({ ...progress }),
  info: () => ({
    mode: state.mode, level: level.index, time: level.time, hp: player.hp, hits: level.hits,
    key: level.def.key, par: level.par, penalty: level.penalty, pebbles: level.pebbles, lights: level.lights.length, gentle: level.gentle,
    ghost: phantom.group.visible ? { x: phantom.group.position.x, z: phantom.group.position.z } : null, way: level.way.steps, trail: level.trail.length,
    collected: level.collected, coins: level.coins.length, open: level.open,
    player: { x: player.x, z: player.z, facing: player.facing },
    camera: { x: camera.position.x, y: camera.position.y, z: camera.position.z },
    sentries: level.sentries.map((s) => ({ x: s.x, z: s.z, facing: s.facing, state: s.state })),
    traps: level.traps.map((tr) => ({ x: tr.x, z: tr.z, phase: tr.phase })),
    orbs: level.orbs.length, events: events.slice(-20),
  }),
  plan: () => level.plan,
  grid: () => level.grid,
  teleport(tx, tz) {
    [player.x, player.z] = centre(S, tx, tz);
    player.vx = player.vz = 0;
  },
  setHp(v) { player.hp = v; },
  // run the game for this many seconds of game time at 60 steps a second, without waiting for frames
  step(seconds) {
    for (let i = 0; i < Math.round(seconds * 60) && state.mode === 'play'; i++) {
      update(1 / 60);
      animate(1 / 60, level.time);
      updateCamera(1 / 60);
    }
    if (seconds === 0) updateCamera(1 / 60);
    return this.info();
  },
  key(code, down) { if (down) keys.add(code); else keys.delete(code); },
  peaceful(on) { state.peaceful = on; },
};
