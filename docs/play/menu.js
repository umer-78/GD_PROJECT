// The menu, and the ways to start a run: a level, a word, or the temple of the day.
import { countStars, dailyLevel, linkFor, SIZES, wordLevel } from './temple.js';
import { LEVELS } from './maze.js';
import { $, clock, coarse, levelDef, plural, THEMES, TIPS } from './tuning.js';
import { progress, recordOf } from './progress.js';
import { scene } from './stage.js';
import { events, level, phantom, state } from './world.js';
import { sound } from './sound.js';
import { buildLevel } from './build.js';
import { banner, shown, showScreen, updateHud } from './hud.js';

const starRow = (bits) => [1, 2, 4].map((b) => `<i class="star${bits & b ? ' on' : ''}"></i>`).join('');
const starWords = (bits) => (bits ? `${plural(countStars(bits), 'star')} of 3` : 'no stars yet');

/** One button on the level list: its name, stars and best time, or what unlocks it. */
function levelButton(i) {
  const def = levelDef(i), rec = recordOf(def), locked = i >= progress.unlocked;
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'level';
  b.disabled = locked;
  b.style.setProperty('--stone', THEMES[i].stone);
  b.innerHTML = `<span class="nm"></span><span class="stars" aria-hidden="true">${starRow(rec.stars)}</span><span class="sr"></span><span class="best"></span>`;
  b.querySelector('.nm').textContent = `${i + 1}. ${def.name}`;
  b.querySelector('.best').textContent = locked ? `Clear ${LEVELS[i - 1].name} first` : rec.best ? `Best ${clock(rec.best)}` : 'Not cleared yet';
  b.querySelector('.sr').textContent = rec.best ? starWords(rec.stars) : '';
  b.addEventListener('click', () => startLevel(i));
  return b;
}

/** A word temple you have played before, ready to play again. */
function templeButton({ word, size, best }) {
  const b = document.createElement('button'), note = document.createElement('small');
  b.type = 'button';
  b.className = 'temple';
  b.textContent = word;
  note.textContent = best ? `${SIZES[size].label}, ${clock(best)}` : SIZES[size].label;
  b.append(note);
  b.addEventListener('click', () => startWord(word, size));
  return b;
}

function renderMenu() {
  $('levels').replaceChildren(...LEVELS.map((_, i) => levelButton(i)));
  const next = nextLevel(), total = LEVELS.reduce((n, _, i) => n + countStars(progress.stars[i] || 0), 0);
  $('btnPlay').textContent = progress.best[0] ? `Play ${LEVELS[next].name}` : 'Play';
  $('playLevel').textContent = progress.best[0] ? `${total} of ${LEVELS.length * 3} stars found` : 'Starts in The Courtyard, with one sentry';
  const today = recordOf(dailyLevel());
  $('dailyInfo').textContent = today.best ? `Best today ${clock(today.best)}, ${starWords(today.stars)}` : 'The same maze for everyone, until midnight';
  $('temples').replaceChildren(...progress.temples.map(templeButton));
  $('temples').hidden = !progress.temples.length;
}
// the first level without a win, or the last one
export const nextLevel = () => { const i = LEVELS.findIndex((_, k) => !progress.best[k]); return i < 0 ? LEVELS.length - 1 : Math.min(i, progress.unlocked - 1); };

export function begin(def, tip) {
  buildLevel(def);
  events.length = 0;
  for (const k of Object.keys(shown)) delete shown[k];
  $('toasts').textContent = '';
  phantom.group.visible = false;
  if (level.ghost.length) phantom.group.position.set(level.ghost[0][0], 0, level.ghost[0][1]);
  scene.fog.near = 18;
  scene.fog.far = 60;
  state.mode = 'play';
  showScreen(null);
  if (coarse) tip = tip.replace(/ \((Space|F)\)/g, '');   // no keys on a phone
  banner(def.name, level.ghost.length ? `${tip} The pale explorer beside you is your best run.` : tip);
  updateHud();
  sound.play('ui');
  const link = def.index >= 0 || def.daily ? '' : linkFor(def.name, def.size);
  if (location.hash !== link) history.replaceState(null, '', link || location.pathname + location.search);
}
export const startLevel = (i) => begin(levelDef(i), TIPS[i]);
export function startWord(word, size) {
  const def = wordLevel(word, size);
  if (!def) return false;
  begin(def, `${SIZES[def.size].label} temple: ${plural(def.coins, 'coin')}, ${plural(def.enemies, 'sentry', 'sentries')} and ${plural(def.traps, 'spike trap')}. Nobody has drawn it, the word did.`);
  return true;
}
export const startDaily = () => begin(dailyLevel(), 'The same temple for everyone who plays today.');

export function toMenu() {
  state.mode = 'menu';
  scene.fog.near = 70;
  scene.fog.far = 170;
  phantom.group.visible = false;
  renderMenu();
  showScreen('menu');
}
