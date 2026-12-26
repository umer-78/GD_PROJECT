// The state of the game: the explorer, the view, and the level being played.
import { MAX_HP } from './tuning.js';
import { makeExplorer } from './props.js';

export const state = { mode: 'loading', peaceful: false };   // mode: loading | menu | play | paused | won | lost; peaceful: sentries ignore the explorer (tests only)
export const hero = makeExplorer();
export const phantom = makeExplorer(true);   // the ghost of the best run
phantom.group.visible = false;
export const player = { x: 0, z: 0, vx: 0, vz: 0, facing: 0, hp: MAX_HP, dashT: 0, dashCd: 0, dashX: 0, dashZ: 1, hurtT: 0, dodged: null };
export const cam = { yaw: 0, yawTarget: 0, pitch: 1.05, dist: 10.5, distTarget: 10.5, shake: 0, orbit: 0 };
export const PITCH = { min: 0.62, max: 1.38 };
export const events = [];   // everything the player was told, for the test hook
export let level = null;
export const setLevel = (next) => { level = next; };
export const endings = { won() {}, lost() {} };   // the rules say when a run ends; the screens fill in what happens then
/** The clock you are judged by: time played plus the seconds that hints cost. */
export const runTime = (L) => L.time + L.penalty;
