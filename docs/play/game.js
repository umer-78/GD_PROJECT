import { readLink } from './temple.js';
import { $, levelDef, TEST } from './tuning.js';
import { progress } from './progress.js';
import { camera, renderer, resize, scene } from './stage.js';
import { endings, state } from './world.js';
import { particles } from './effects.js';
import { setMuted } from './sound.js';
import { buildLevel } from './build.js';
import { onActions, pollPad } from './input.js';
import { dash } from './explorer.js';
import { throwPebble } from './pebbles.js';
import { showWay } from './way.js';
import { animate, update } from './run.js';
import { updateCamera } from './camera.js';
import { drawMinimap } from './map.js';
import { nextLevel, startDaily, startWord, toMenu } from './menu.js';
import { lose, pause, togglePause, win } from './screens.js';

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  const t = now / 1000;
  pollPad(dt);
  if (state.mode === 'play') update(dt);
  animate(dt, t);
  particles.update(dt);
  updateCamera(dt);
  renderer.render(scene, camera);
  if (state.mode === 'play') drawMinimap(t);
}

onActions({ dash, throwPebble, showWay, togglePause, pause });
Object.assign(endings, { won: win, lost: lose });
setMuted(progress.muted);
buildLevel(levelDef(nextLevel()));
resize();
toMenu();
function openLink() {
  const t = readLink(location.hash);
  if (t) startWord(t.word, t.size);
  return !!t;
}
if (!openLink() && location.hash === '#today') startDaily();
addEventListener('hashchange', openLink);
requestAnimationFrame((now) => {
  last = now;
  frame(now);
  $('loading').hidden = true;
});

if (TEST) import('./testhook.js');   // the browser tests steer the game through this
