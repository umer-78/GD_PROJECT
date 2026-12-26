// Every number that shapes how the game feels, the words it says, and small helpers.
import { LEVELS } from './maze.js';

export const S = 3;                          // tile size in world units
export const WALL_H = 2.6;
export const LOOK_Y = 1.1;                   // the camera looks at the explorer's chest height
export const LOOK_AHEAD = 2.2;               // ...a little ahead of the explorer
export const PLAYER_R = 0.42;
export const SPEED = { walk: 5.2, run: 7.6 };
export const DASH = { speed: 17, time: 0.2, cooldown: 1.1 };
export const MAX_HP = 100;
export const HURT_GRACE = 0.8;               // seconds of invulnerability after a hit
export const POTION_HEAL = 35;
export const PICK_UP = 1.05;                 // how close you have to be to take something
export const ORB = { damage: 15, speed: 9, radius: 0.28, life: 3 };
export const SPIKES = { damage: 10, period: 3.4, warn: 0.7, up: 0.8 };
export const PEBBLE = { count: 3, speed: 13, reach: 6, hear: 9 };   // reach in tiles, hear in steps along the corridors
export const HINT = { cost: 5, show: 6 };                          // seconds added to the clock, seconds the trail stays lit
export const GENTLE = { damage: 0.5, wait: 1.6 };                  // gentle mode: half the damage, slower sentries
export const SIGHT = { range: 12, fov: 1.75, sense: 2.4, charge: 0.75, turn: 4, speed: 2.3 };
export const CAUSES = {
  orb: { damage: ORB.damage, short: 'Sentry orb', long: "a sentry's orb" },
  spikes: { damage: SPIKES.damage, short: 'Spike trap', long: 'a spike trap' },
};
export const TIPS = [
  'Collect every coin to open the exit. A sentry sees everything in its lit cone, so stay out of it.',
  'Spike traps glow orange before they rise. Wait for them to drop, then cross.',
  'A sentry charges for a moment before it fires. Dash (Space) straight through the orb to dodge it.',
  'Throw a pebble (F) and every sentry that hears it walks over to look. Slip past while it is away.',
  'The heart of the temple: five sentries and six traps stand between you and the treasure.',
];
// each level gets its own stone, moss and light
export const THEMES = [
  { stone: '#a08e70', mortar: '#5c4f3c', moss: '#6f8a3c', top: '#5f7c3b', floor: '#a38f6e', grout: '#6b5b45', fog: '#26487a', sky: '#cad8ff', ground: '#5a6a45', sun: '#ffdcae' },
  { stone: '#7f8c6b', mortar: '#46503a', moss: '#4f8f3a', top: '#447433', floor: '#838868', grout: '#4d5340', fog: '#1d4a43', sky: '#c4e8cc', ground: '#3c5a38', sun: '#eaf6cc' },
  { stone: '#72848f', mortar: '#3e4b57', moss: '#3f807a', top: '#386470', floor: '#707f88', grout: '#435059', fog: '#17426b', sky: '#b0d8ff', ground: '#2c5560', sun: '#d4ebff' },
  { stone: '#9a7562', mortar: '#56392f', moss: '#8a6a3a', top: '#735039', floor: '#93735e', grout: '#5a4034', fog: '#54303a', sky: '#ffd6b8', ground: '#6b4334', sun: '#ffc590' },
  { stone: '#736587', mortar: '#3b3350', moss: '#5c4b8a', top: '#4c3e6b', floor: '#716584', grout: '#3f3752', fog: '#35296a', sky: '#dcd0ff', ground: '#3d3266', sun: '#ffd680' },
];

export const $ = (id) => document.getElementById(id);
export const TEST = new URLSearchParams(location.search).has('test');
export const LIGHT = new URLSearchParams(location.search).get('test') === 'light';   // tests run without a graphics card: small and without shadows
export const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const coarse = matchMedia('(pointer: coarse)').matches;
export const TAU = Math.PI * 2;
export const wrap = (a) => ((((a + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
export const turnTowards = (a, b, step) => { const d = wrap(b - a); return Math.abs(d) <= step ? a + d : a + Math.sign(d) * step; };
export const damp = (rate, dt) => 1 - Math.exp(-rate * dt);
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const levelDef = (i) => ({ ...LEVELS[i], index: i, key: `level-${i + 1}` });
export const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
export const shade = (hex, k) => {
  const n = parseInt(hex.slice(1), 16), to = k < 0 ? 0 : 255, p = Math.abs(k);
  const f = (v) => Math.round(v + (to - v) * p);
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
};
