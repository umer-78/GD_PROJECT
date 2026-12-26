// One step of the game: pick-ups, traps, the ghost of your best run, and what moves by itself.
import { RATE, runAt } from './temple.js';
import { $, damp, MAX_HP, PICK_UP, plural, POTION_HEAL, reduceMotion, SPIKES, turnTowards } from './tuning.js';
import { stride } from './props.js';
import { endings, level, phantom, player } from './world.js';
import { motes, particles, updateLamps } from './effects.js';
import { sound } from './sound.js';
import { banner, toast, updateHud } from './hud.js';
import { hurt, updatePlayer } from './explorer.js';
import { updateOrbs, updateSentry } from './sentries.js';
import { updatePebbles } from './pebbles.js';
import { updateLights } from './way.js';
import { reveal } from './map.js';

// the run is recorded as it happens, and the best one so far runs beside you
function updateGhost(dt) {
  const L = level;
  while (L.trail.length <= L.time * RATE) L.trail.push([player.x, player.z]);
  const at = L.ghost.length ? runAt(L.ghost, L.time) : null;
  phantom.group.visible = !!at;
  if (!at) return;
  const moved = Math.hypot(at.x - phantom.group.position.x, at.z - phantom.group.position.z);
  phantom.group.position.set(at.x, 0, at.z);
  if (at.moving) phantom.group.rotation.y = turnTowards(phantom.group.rotation.y, at.facing, dt * 12);
  stride(phantom, moved, at.moving ? 0.7 : 0, 0.06, dt);
}

function takeCoins() {
  const L = level;
  for (const c of L.coins) {
    if (c.taken || Math.hypot(player.x - c.x, player.z - c.z) > PICK_UP) continue;
    c.taken = true;
    c.group.visible = false;
    L.collected++;
    particles.burst(c.x, 1, c.z, '#ffd24a', 18, 2.5, 3, 0.7);
    sound.play('coin');
    const pill = $('coinPill');
    pill.classList.remove('bump');
    void pill.offsetWidth;
    pill.classList.add('bump');
    if (L.collected === L.coins.length) openExit();
  }
}

function drinkPotions() {
  const L = level;
  for (const p of L.potions) {
    if (p.taken || Math.hypot(player.x - p.x, player.z - p.z) > PICK_UP) continue;
    if (player.hp >= MAX_HP) {
      if (L.time - L.fullNag > 4) { L.fullNag = L.time; toast('Health is full: save the potion for later'); }
      continue;
    }
    p.taken = true;
    p.group.visible = false;
    const healed = Math.min(POTION_HEAL, MAX_HP - player.hp);
    player.hp += healed;
    particles.burst(p.x, 1, p.z, '#ff6f9a', 16, 2, 3, 0.7);
    sound.play('potion');
    toast(`Potion +${Math.round(healed)}`, 'good');
  }
}

/** True when the run just ended at the open exit. */
function tryExit() {
  const L = level;
  if (Math.hypot(player.x - L.exit.x, player.z - L.exit.z) >= 1.2) return false;
  if (L.open) {
    endings.won();
    return true;
  }
  if (L.time - L.exitNag > 3) {
    L.exitNag = L.time;
    toast(`The exit is sealed: ${plural(L.coins.length - L.collected, 'coin')} still to find`);
  }
  return false;
}

export function update(dt) {
  const L = level;
  L.time += dt;
  updatePlayer(dt);
  updatePebbles(dt);
  updateLights(dt);
  updateGhost(dt);
  takeCoins();
  drinkPotions();
  if (tryExit()) return;
  updateTraps(dt);
  for (const s of L.sentries) updateSentry(s, dt);
  updateOrbs(dt);
  reveal();
  updateHud();
}

function openExit() {
  const e = level.exit;
  level.open = true;
  e.disc.visible = e.beam.visible = true;
  e.crystalMat.color.set('#8ff0ff');
  e.crystalMat.emissive.set('#1aa6d6');
  e.runeMat.emissive.set('#27c4ff');
  e.light.intensity = 8;
  level.mapDirty = true;
  sound.play('open');
  toast('All coins found: the exit is open!', 'gold');
  banner('The exit is open', 'Follow the beam of light. It shows on the map, too.', 3.5);
}

function updateTraps(dt) {
  const { period, warn, up } = SPIKES;
  for (const t of level.traps) {
    const clockT = level.time + t.offset, cycle = Math.floor(clockT / period), phaseT = clockT - cycle * period;
    const phase = phaseT >= period - up ? 'up' : phaseT >= period - up - warn ? 'warn' : 'down';
    const near = Math.hypot(player.x - t.x, player.z - t.z);
    if (phase !== t.phase) {
      if (phase === 'warn') sound.play('click', near);
      if (phase === 'up') sound.play('spikes', near);
      t.phase = phase;
    }
    const target = phase === 'up' ? 0 : phase === 'warn' ? -0.52 : -0.7;
    t.spikes.position.y += (target - t.spikes.position.y) * damp(phase === 'up' ? 30 : 10, dt);
    const pulse = 0.6 + 0.4 * Math.sin(level.time * 18);
    t.plate.material.emissiveIntensity = phase === 'up' ? 1.1 : phase === 'warn' ? 0.9 * pulse : 0;
    t.plate.material.emissive.set(phase === 'up' ? '#ff2a1a' : '#ff7a1a');
    if (phase === 'up' && cycle !== t.hitCycle && Math.abs(player.x - t.x) < 1.35 && Math.abs(player.z - t.z) < 1.35) {
      if (hurt('spikes')) t.hitCycle = cycle;
    }
  }
}

export function animate(dt, t) {
  const L = level, bob = reduceMotion ? 0 : 1;
  for (const c of L.coins) {
    if (c.taken) continue;
    c.coin.rotation.y = t * 2.2 + c.phase;
    c.group.position.y = 1 + Math.sin(t * 2 + c.phase) * 0.1 * bob;
  }
  for (const p of L.potions) if (!p.taken) p.group.position.y = 0.8 + Math.sin(t * 2.4 + p.phase) * 0.08 * bob;
  for (const tc of L.torches) {
    const f = 0.85 + 0.15 * Math.sin(t * 13 + tc.phase) * Math.sin(t * 7.3 + tc.phase * 2);
    tc.flame.scale.set(1, f * (1 + 0.1 * bob), 1);
    tc.halo.scale.setScalar(1.6 * f);
  }
  for (const s of L.sentries) {
    s.body.position.y = 1.35 + Math.sin(t * 2 + s.bob) * 0.08 * bob;
    s.ring.rotation.z += dt * 1.5;
  }
  updateLamps(t);
  motes(t, player.x, player.z);
  const e = L.exit;
  e.crystal.rotation.y = t * 1.2;
  e.crystal.position.y = 1.6 + Math.sin(t * 1.6) * 0.12 * bob;
  if (L.open) {
    e.disc.rotation.z = -t * 1.5;
    e.beam.material.opacity = 0.7 + 0.3 * Math.sin(t * 3);
  }
}
