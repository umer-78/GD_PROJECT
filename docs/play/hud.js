// What is on screen while you play: counters, messages, and which screen is showing.
import { $, clock, DASH } from './tuning.js';
import { canvas } from './stage.js';
import { events, level, player, runTime } from './world.js';

export const shown = {};
function put(id, value) {
  if (shown[id] === value) return;
  shown[id] = value;
  $(id).textContent = value;
}
export function updateHud() {
  const L = level, left = L.coins.length - L.collected;
  put('levelName', L.def.name);
  put('coins', `${L.collected}/${L.coins.length}`);
  put('timer', clock(runTime(L)));
  put('parTime', `/ ${clock(L.par)}`);
  if (shown.late !== runTime(L) > L.par) { shown.late = runTime(L) > L.par; $('timePill').classList.toggle('late', shown.late); }
  put('pebbles', String(L.pebbles));
  put('throwCount', String(L.pebbles));
  put('objective', L.open ? 'The exit is open: follow the beam of light' : `Find ${left} more coin${left === 1 ? '' : 's'} to open the exit`);
  const hp = Math.ceil(player.hp);
  if (shown.hp !== hp) {
    shown.hp = hp;
    $('healthFill').style.width = `${hp}%`;
    $('healthText').textContent = hp;
    $('health').classList.toggle('low', hp <= 30);
  }
  const ready = Math.round((1 - player.dashCd / DASH.cooldown) * 20) / 20;
  if (shown.dash !== ready) {
    shown.dash = ready;
    $('dashFill').style.width = `${ready * 100}%`;
    $('btnDash').style.setProperty('--ready', ready);
    $('dash').classList.toggle('ready', ready >= 1);
  }
}

export function toast(text, kind = '') {
  events.push({ t: level ? Math.round(level.time * 100) / 100 : 0, text, kind });
  const box = $('toasts'), el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = text;
  box.prepend(el);
  while (box.children.length > 3) box.lastElementChild.remove();
  setTimeout(() => el.classList.add('out'), 1900);
  setTimeout(() => el.remove(), 2400);
}

let bannerTimer = 0;
export function banner(title, text, seconds = 5) {
  $('bannerTitle').textContent = title;
  $('bannerText').textContent = text;
  $('banner').classList.add('show');
  $('hud').classList.add('banner-on');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => {
    $('banner').classList.remove('show');
    $('hud').classList.remove('banner-on');
  }, seconds * 1000);
}

const screens = { menu: $('screenMenu'), pause: $('screenPause'), win: $('screenWin'), lose: $('screenLose') };
export function showScreen(name) {
  for (const [key, el] of Object.entries(screens)) el.hidden = key !== name;
  $('hud').hidden = !(name === null || name === 'pause');
  if (name) screens[name].querySelector('[data-autofocus]')?.focus({ preventScroll: true });
  else canvas.focus({ preventScroll: true });
}
