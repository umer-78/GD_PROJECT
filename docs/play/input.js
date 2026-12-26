// Keys, touch, mouse and gamepad, all turned into the same few actions.
import { $, clamp } from './tuning.js';
import { progress } from './progress.js';
import { canvas, stage } from './stage.js';
import { cam, PITCH, state } from './world.js';
import { setMuted, sound } from './sound.js';

const act = { dash() {}, throwPebble() {}, showWay() {}, togglePause() {}, pause() {} };
/** Say what each action does. Keys, touch and gamepad all end up here. */
export const onActions = (answers) => Object.assign(act, answers);
export const keys = new Set();
const touch = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
const drag = { id: null, x: 0, y: 0 };
const pad = { x: 0, y: 0, prev: [] };
const MOVE_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'ShiftLeft', 'ShiftRight'];

addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (state.mode === 'play' && MOVE_KEYS.includes(e.code)) e.preventDefault();
  if (e.target instanceof HTMLInputElement && e.target.type === 'text') return;   // typing a word is not steering
  keys.add(e.code);
  if (e.repeat) return;
  if (state.mode === 'play') sound.unlock();
  switch (e.code) {
    case 'KeyP': case 'Escape': act.togglePause(); break;
    case 'Space': act.dash(); break;
    case 'KeyQ': turnCamera(1); break;
    case 'KeyE': turnCamera(-1); break;
    case 'KeyF': act.throwPebble(); break;
    case 'KeyH': act.showWay(); break;
    case 'KeyM': sound.unlock(); setMuted(!progress.muted); break;
    default: break;
  }
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); act.pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) act.pause(); });

function turnCamera(dir) {
  if (state.mode !== 'play') return;
  // snap to the corridors: a quarter turn from the nearest grid direction
  const q = Math.PI / 2;
  cam.yawTarget = Math.round(cam.yawTarget / q) * q + dir * q;
}

export function moveInput() {
  let x = pad.x + touch.x, z = pad.y + touch.y;
  if (keys.has('KeyW') || keys.has('ArrowUp')) z += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) z -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
  const len = Math.hypot(x, z);
  return len > 1 ? [x / len, z / len] : [x, z];
}

canvas.addEventListener('pointerdown', (e) => {
  sound.unlock();
  if (state.mode !== 'play') return;
  const rect = stage.getBoundingClientRect();
  if (e.pointerType === 'touch' && touch.id === null && e.clientX - rect.left < rect.width * 0.45) {
    Object.assign(touch, { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 });
    const stick = $('stick');
    stick.style.left = `${e.clientX - rect.left}px`;
    stick.style.top = `${e.clientY - rect.top}px`;
    $('knob').style.transform = '';
    stick.hidden = false;
  } else if (drag.id === null) {
    Object.assign(drag, { id: e.pointerId, x: e.clientX, y: e.clientY });
  } else return;
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerId === touch.id) {
    const R = 56;
    let dx = e.clientX - touch.ox, dy = e.clientY - touch.oy;
    const d = Math.hypot(dx, dy);
    if (d > R) { dx *= R / d; dy *= R / d; }
    touch.x = dx / R;
    touch.y = -dy / R;
    $('knob').style.transform = `translate(${dx}px, ${dy}px)`;
  } else if (e.pointerId === drag.id) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.x = e.clientX;
    drag.y = e.clientY;
    const k = (e.pointerType === 'touch' ? 0.009 : 0.006) * progress.turn;
    cam.yaw -= dx * k;
    cam.yawTarget = cam.yaw;
    cam.pitch = clamp(cam.pitch + dy * k * 0.7, PITCH.min, PITCH.max);
  }
});
function endPointer(e) {
  if (e.pointerId === touch.id) {
    Object.assign(touch, { id: null, x: 0, y: 0 });
    $('stick').hidden = true;
  }
  if (e.pointerId === drag.id) drag.id = null;
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('wheel', (e) => {
  if (state.mode !== 'play') return;
  e.preventDefault();
  cam.distTarget = clamp(cam.distTarget * (1 + Math.sign(e.deltaY) * 0.1), 6, 15);
}, { passive: false });
for (const [id, action] of [['btnDash', 'dash'], ['btnThrow', 'throwPebble']]) {
  $(id).addEventListener('pointerdown', (e) => { e.preventDefault(); sound.unlock(); act[action](); });
  $(id).addEventListener('click', (e) => { if (e.detail === 0) act[action](); });   // a keyboard or a screen reader sends only the click
}
$('btnWay').addEventListener('click', () => { act.showWay(); canvas.focus({ preventScroll: true }); });

export function pollPad(dt) {
  const gp = [...(navigator.getGamepads?.() || [])].find((p) => p && p.connected);
  if (!gp) { pad.x = pad.y = 0; return; }
  const dz = (v) => (Math.abs(v || 0) < 0.18 ? 0 : v);
  const edge = (i) => {
    const now = !!gp.buttons[i]?.pressed, was = pad.prev[i];
    pad.prev[i] = now;
    return now && !was;
  };
  if (edge(9)) act.togglePause();
  if (state.mode !== 'play') return;
  if (edge(0)) act.dash();
  if (edge(2)) act.throwPebble();
  if (edge(3)) act.showWay();
  if (edge(4)) turnCamera(1);
  if (edge(5)) turnCamera(-1);
  pad.x = dz(gp.axes[0]);
  pad.y = -dz(gp.axes[1]);
  const turn = dz(gp.axes[2]), tilt = dz(gp.axes[3]);
  if (turn) { cam.yaw -= turn * dt * 2.6 * progress.turn; cam.yawTarget = cam.yaw; }
  if (tilt) cam.pitch = clamp(cam.pitch + tilt * dt * 1.5, PITCH.min, PITCH.max);
}
