// Winning, losing, pausing, and the buttons on those screens.
import { linkFor, packStars, starsFor } from './temple.js';
import { LEVELS } from './maze.js';
import { $, CAUSES, clock, HINT, plural, TIPS } from './tuning.js';
import { progress, recordOf, saveGhost, saveRecord } from './progress.js';
import { canvas } from './stage.js';
import { level, player, runTime, state } from './world.js';
import { sound } from './sound.js';
import { keys } from './input.js';
import { showScreen } from './hud.js';
import { drawRoute } from './route.js';
import { begin, nextLevel, startDaily, startLevel, startWord, toMenu } from './menu.js';
import { setOption } from './settings.js';

/** The three stars, each with what earned it or what was missing. */
function showStars(L, got, time) {
  const lines = [
    [got.out, 'Out alive', plural(L.coins.length, 'coin')],
    [got.unhurt, 'Never hit', L.gentle ? 'needs gentle mode off' : L.hits ? plural(L.hits, 'hit') : 'not once'],
    [got.fast, `Under ${clock(L.par)}`, L.gentle ? 'needs gentle mode off' : clock(time)],
  ];
  $('winStars').replaceChildren(...lines.map(([on, name, note], i) => {
    const li = document.createElement('li');
    li.className = on ? 'on' : '';
    li.style.setProperty('--i', i);
    li.innerHTML = '<i class="star"></i><b></b><span></span>';
    li.querySelector('.star').classList.toggle('on', on);
    li.querySelector('b').textContent = name;
    li.querySelector('span').textContent = note;
    if (on) setTimeout(() => { if (state.mode === 'won') sound.play('star', i); }, 700 + i * 260);
    return li;
  }));
}

export function win() {
  const L = level, { def } = L, time = runTime(L), old = recordOf(def), record = old.best == null || time < old.best;
  state.mode = 'won';
  while (L.trail.length < 2) L.trail.push([player.x, player.z]);
  L.trail.push([player.x, player.z]);
  const got = starsFor({ time, hits: L.hits, par: L.par, gentle: L.gentle }), bits = packStars(got);
  saveRecord(def, record ? time : old.best, old.stars | bits);
  if (record && !L.gentle) saveGhost(def.key, L.trail);
  sound.play('win');
  const last = L.index === LEVELS.length - 1;
  $('winTitle').textContent = last ? 'You found the treasure!' : `Out of ${def.name}`;
  showStars(L, got, time);
  const parts = [record && old.best != null ? `Your best yet, ${clock(old.best)} before.` : old.best != null ? `Your best is still ${clock(old.best)}.` : ''];
  if (L.hints) parts.push(`${plural(L.hints, 'hint')} added ${L.hints * HINT.cost} seconds.`);
  $('winNote').textContent = parts.filter(Boolean).join(' ');
  $('btnNext').textContent = L.index < 0 ? 'Play it again' : last ? 'Play again from level 1' : `Next: ${LEVELS[L.index + 1].name}`;
  $('btnAgain').hidden = L.index < 0;
  $('btnShare').hidden = L.index >= 0 || !!def.daily;
  showScreen('win');
  drawRoute();
}

export function lose() {
  state.mode = 'lost';
  sound.play('lose');
  const L = level, left = L.coins.length - L.collected;
  $('loseCause').textContent = `The last hit was ${CAUSES[L.lastCause].long} in ${L.def.name}, after ${clock(L.time)}, with ${left ? `${plural(left, 'coin')} to go` : 'the exit already open'}.`;
  $('loseTip').textContent = L.lastCause === 'spikes' ? 'Spike plates glow before they rise. Wait for the drop, then cross.' : L.pebbles ? `You still had ${plural(L.pebbles, 'pebble')}. Throw one down another corridor and the sentry leaves its post.` : 'An orb flies straight. Step round a corner while the eye turns red, or dash through it.';
  $('btnGentle').hidden = progress.gentle;
  showScreen('lose');
}

export function pause() {
  if (state.mode !== 'play') return;
  state.mode = 'paused';
  keys.clear();
  $('pauseInfo').textContent = `${level.def.name}: ${level.collected} of ${level.coins.length} coins in ${clock(runTime(level))}.`;
  $('btnPauseShare').hidden = level.index >= 0 || !!level.def.daily;
  showScreen('pause');
}
function resume() {
  if (state.mode !== 'paused') return;
  state.mode = 'play';
  showScreen(null);
}
export function togglePause() {
  if (state.mode === 'play') pause();
  else if (state.mode === 'paused') resume();
}

document.addEventListener('click', (e) => { if (e.target.closest('button')) sound.unlock(); });
const again = () => begin(level.def, level.index >= 0 ? TIPS[level.index] : 'Once more, from the entrance.');
$('btnPlay').addEventListener('click', () => startLevel(nextLevel()));
$('btnDaily').addEventListener('click', startDaily);
$('btnPause').addEventListener('click', pause);
$('btnResume').addEventListener('click', resume);
$('btnRestart').addEventListener('click', again);
$('btnMenu').addEventListener('click', toMenu);
$('btnNext').addEventListener('click', () => (level.index < 0 ? again() : startLevel((level.index + 1) % LEVELS.length)));
$('btnAgain').addEventListener('click', again);
$('btnWinMenu').addEventListener('click', toMenu);
$('btnRetry').addEventListener('click', again);
$('btnGentle').addEventListener('click', () => { setOption('gentle', true); again(); });
$('btnLoseMenu').addEventListener('click', toMenu);
$('wordForm').addEventListener('submit', (e) => {
  e.preventDefault();
  sound.unlock();
  const ok = startWord($('word').value, new FormData(e.target).get('size'));
  $('wordError').hidden = ok;
  if (!ok) $('word').focus();
});
$('word').addEventListener('input', () => { $('wordError').hidden = true; });
async function share(e) {
  const { def } = level, url = location.origin + location.pathname + linkFor(def.name, def.size), b = e.currentTarget, label = b.textContent;
  try { await navigator.clipboard.writeText(url); b.textContent = 'Link copied'; } catch { prompt('Copy this link', url); }
  setTimeout(() => { b.textContent = label; }, 1800);
}
$('btnShare').addEventListener('click', share);
$('btnPauseShare').addEventListener('click', share);
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  pause();
  $('loading').hidden = false;
  $('loading').textContent = 'The graphics driver reset. Reload the page to keep playing.';
});
