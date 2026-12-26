// Temples made from a word, the route a perfect run would take, stars, and the
// recording of a run that comes back as a ghost. Pure functions, no three.js and no
// page, so Node tests the same code the game runs.
import { distances, path } from './maze.js';

// ------------------------------------------------------------------ a temple from a word
export const SIZES = {
  small: { label: 'Small', cells: 6, coins: 6, enemies: 1, traps: 1, potions: 1, fireEvery: 2.7 },
  medium: { label: 'Medium', cells: 8, coins: 9, enemies: 3, traps: 3, potions: 2, fireEvery: 2.3 },
  large: { label: 'Large', cells: 11, coins: 13, enemies: 6, traps: 6, potions: 3, fireEvery: 1.9 },
};
export const MAX_WORD = 24;

/** Letters, digits, spaces, apostrophes and hyphens of any script; everything else is dropped. */
export function cleanWord(raw) {
  return String(raw ?? '').normalize('NFC').replace(/[^\p{L}\p{M}\p{N}' -]/gu, '').replace(/\s+/g, ' ').trim().slice(0, MAX_WORD).trim();
}

/** FNV-1a over the lower-cased word, so "Lahore" and "lahore" are the same temple. */
export function wordSeed(word) {
  let h = 0x811c9dc5;
  for (const ch of cleanWord(word).toLowerCase()) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

export function wordLevel(word, size = 'small') {
  const name = cleanWord(word);
  if (!name) return null;
  const key = Object.hasOwn(SIZES, size) ? size : 'small';
  const shape = SIZES[key];
  // the size goes into the seed too: a small and a large "Lahore" are different places
  return { ...shape, name, size: key, seed: (wordSeed(name) ^ (shape.cells * 0x9e3779b1)) >>> 0, key: `${name.toLowerCase()}~${key}` };
}

/** Which of the five kinds of stone a temple is built in: a level has its own, a word gets one from its number. */
export const stoneOf = (def) => (def.index >= 0 ? def.index : (def.seed >>> 4) % 5);

export const linkFor = (word, size) => `#t=${encodeURIComponent(cleanWord(word))}~${size}`;

/** The temple named in an address like #t=Lahore~medium, or null when it names none. */
export function readLink(hash) {
  const m = /^#t=([^~]+)~(\w+)$/.exec(hash || '');
  if (!m || !Object.hasOwn(SIZES, m[2])) return null;
  try {
    const word = cleanWord(decodeURIComponent(m[1]));
    return word ? { word, size: m[2] } : null;
  } catch {
    return null;   // a mangled % escape
  }
}

/** One temple for everyone on the same calendar day. */
export function dailyLevel(date = new Date()) {
  const day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  return { ...wordLevel(`Day ${day}`, 'medium'), name: `Temple of ${day}`, daily: day };
}

// ------------------------------------------------------------------ the shortest way round
/**
 * A short walk from the start through every stop to the exit: nearest stop first, then
 * 2-opt swaps until nothing gets shorter. Returns the order, the tiles and the step count.
 */
export function tour(grid, start, stops, exit) {
  const all = [start, ...stops, exit], n = all.length;
  const from = all.map((t) => distances(grid, ...t));
  const d = (a, b) => from[a].get(all[b].join()) ?? Infinity;
  const order = [0], left = new Set(stops.map((_, i) => i + 1));
  while (left.size) {
    const here = order[order.length - 1];
    const next = [...left].reduce((best, i) => (d(here, i) < d(here, best) ? i : best));
    order.push(next);
    left.delete(next);
  }
  order.push(n - 1);
  for (let better = true; better;) {
    better = false;
    for (let i = 1; i < n - 2; i++) {
      for (let j = i + 1; j < n - 1; j++) {
        const gain = d(order[i - 1], order[i]) + d(order[j], order[j + 1]) - d(order[i - 1], order[j]) - d(order[i], order[j + 1]);
        if (gain > 0) {
          order.splice(i, j - i + 1, ...order.slice(i, j + 1).reverse());
          better = true;
        }
      }
    }
  }
  const tiles = [start];
  for (let k = 1; k < n; k++) tiles.push(...path(grid, all[order[k - 1]], all[order[k]]).slice(1));
  return { order: order.slice(1, -1).map((i) => i - 1), tiles, steps: tiles.length - 1 };
}

/** The time to beat for the third star: that walk at walking pace, with half as much again for sentries and spikes. */
export const parTime = (steps, tileSize, walk) => Math.ceil((steps * tileSize * 1.5) / walk);

/** Three stars: out alive, never hit, under par. A gentle run can only earn the first. */
export function starsFor({ time, hits, par, gentle = false }) {
  return { out: true, unhurt: !gentle && hits === 0, fast: !gentle && time <= par };
}
export const packStars = (s) => (s.out ? 1 : 0) | (s.unhurt ? 2 : 0) | (s.fast ? 4 : 0);
export const countStars = (bits) => (bits & 1) + ((bits >> 1) & 1) + ((bits >> 2) & 1);

/** Open tiles within `reach` steps of a noise: who hears a pebble land. Sound follows corridors, not walls. */
export function earshot(grid, tx, tz, reach) {
  return new Map([...distances(grid, tx, tz)].filter(([, d]) => d <= reach));
}

// ------------------------------------------------------------------ a run, recorded
export const RATE = 8;   // positions a second
const Q = 20;            // positions are kept to 1/20 of a unit, 5 cm

/** Positions as a short string: the first in full, then the differences, in base 36. */
export function packRun(points) {
  let px = 0, pz = 0;
  return points.map(([x, z]) => {
    const ix = Math.round(x * Q), iz = Math.round(z * Q);
    const s = `${(ix - px).toString(36)},${(iz - pz).toString(36)}`;
    px = ix;
    pz = iz;
    return s === '0,0' ? '' : s;
  }).join(';');
}

export function unpackRun(text) {
  if (typeof text !== 'string' || !text) return [];
  let x = 0, z = 0;
  const out = [];
  for (const s of text.split(';')) {
    if (s) {
      const [dx, dz] = s.split(',').map((v) => parseInt(v, 36));
      if (!Number.isFinite(dx) || !Number.isFinite(dz)) return [];
      x += dx;
      z += dz;
    }
    out.push([x / Q, z / Q]);
  }
  return out;
}

/** Where a recorded run was after t seconds, between samples; null once it has finished. */
export function runAt(points, t) {
  const f = t * RATE, i = Math.floor(f);
  if (i < 0 || i >= points.length - 1) return null;
  const [ax, az] = points[i], [bx, bz] = points[i + 1], k = f - i;
  return { x: ax + (bx - ax) * k, z: az + (bz - az) * k, facing: Math.atan2(bx - ax, bz - az), moving: Math.hypot(bx - ax, bz - az) > 0.02 };
}
