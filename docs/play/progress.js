// What is remembered between visits: best times, stars, settings, and the best run on each temple.
import { LEVELS } from './maze.js';
import { packRun, SIZES, wordLevel } from './temple.js';
import { reduceMotion } from './tuning.js';

const SAVE_KEY = 'treasure-hunt-progress';
const GHOST_KEY = 'treasure-hunt-ghosts';
const KEEP_TEMPLES = 6, KEEP_GHOSTS = 14;
const read = (key) => { try { return JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch { return {}; } };
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private browsing: it lasts for this visit */ } };
const goodTime = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 && v !== null && v !== '' ? Number(v) : null);
const goodStars = (v) => (Number.isInteger(v) && v >= 0 && v <= 7 ? v : 0);

// Saved progress is read back field by field: a hand-edited or corrupted save
// (unlocked as text, best as null) used to stop the game from loading at all.
function loadProgress() {
  const saved = read(SAVE_KEY), fresh = { unlocked: 1, best: {}, stars: {}, temples: [], daily: null, muted: false, gentle: false, shake: !reduceMotion, turn: 1 };
  const unlocked = Math.floor(Number(saved.unlocked));
  if (unlocked >= 1) fresh.unlocked = Math.min(unlocked, LEVELS.length);
  for (let i = 0; i < LEVELS.length; i++) {
    const t = goodTime(saved.best?.[i]);
    if (!t) continue;
    fresh.best[i] = t;
    fresh.stars[i] = goodStars(saved.stars?.[i]) || 1;   // a best time from before there were stars is still a win
  }
  if (Array.isArray(saved.temples)) {
    for (const t of saved.temples.slice(0, KEEP_TEMPLES)) {
      const def = t && Object.hasOwn(SIZES, t.size) ? wordLevel(t.word, t.size) : null;
      if (def) fresh.temples.push({ word: def.name, size: def.size, best: goodTime(t.best), stars: goodStars(t.stars) });
    }
  }
  if (saved.daily && typeof saved.daily.day === 'string') fresh.daily = { day: saved.daily.day, best: goodTime(saved.daily.best), stars: goodStars(saved.daily.stars) };
  fresh.muted = saved.muted === true;
  fresh.gentle = saved.gentle === true;
  if (typeof saved.shake === 'boolean') fresh.shake = saved.shake;
  if (saved.turn >= 0.4 && saved.turn <= 2) fresh.turn = Number(saved.turn);
  return fresh;
}
export const progress = loadProgress();
export const saveProgress = () => write(SAVE_KEY, progress);

/** Best time and stars so far for a level, a word temple or the temple of the day. */
export function recordOf(def) {
  if (def.index >= 0) return { best: progress.best[def.index] ?? null, stars: progress.stars[def.index] || 0 };
  if (def.daily) return progress.daily?.day === def.daily ? progress.daily : { best: null, stars: 0 };
  return progress.temples.find((t) => t.word.toLowerCase() === def.name.toLowerCase() && t.size === def.size) || { best: null, stars: 0 };
}
export function saveRecord(def, best, stars) {
  if (def.index >= 0) {
    progress.best[def.index] = best;
    progress.stars[def.index] = stars;
    progress.unlocked = Math.max(progress.unlocked, Math.min(LEVELS.length, def.index + 2));
  } else if (def.daily) progress.daily = { day: def.daily, best, stars };
  else {
    const same = (t) => t.word.toLowerCase() === def.name.toLowerCase() && t.size === def.size;
    progress.temples = [{ word: def.name, size: def.size, best, stars }, ...progress.temples.filter((t) => !same(t))].slice(0, KEEP_TEMPLES);
  }
  saveProgress();
}
// the best run on each temple, played back as a ghost next time
export const ghosts = read(GHOST_KEY);
export function saveGhost(key, points) {
  delete ghosts[key];
  ghosts[key] = packRun(points);
  for (const old of Object.keys(ghosts).filter((k) => !k.startsWith('level-')).slice(0, Math.max(0, Object.keys(ghosts).length - KEEP_GHOSTS))) delete ghosts[old];
  write(GHOST_KEY, ghosts);
}
