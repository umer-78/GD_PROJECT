// The way: lights along the corridors to the nearest coin, or to the open exit.
import { centre, distances, path, tileOf } from './maze.js';
import { clamp, HINT, S } from './tuning.js';
import { glow } from './props.js';
import { level, player, state } from './world.js';
import { sound } from './sound.js';
import { toast } from './hud.js';

export function showWay() {
  if (state.mode !== 'play') return;
  const L = level;
  if (L.lights.length) return;
  const here = tileOf(S, player.x, player.z), dist = distances(L.grid, ...here);
  const goals = L.open ? [L.plan.exit] : L.plan.coins.filter((_, i) => !L.coins[i].taken);
  const goal = goals.reduce((a, b) => ((dist.get(b.join()) ?? Infinity) < (dist.get(a.join()) ?? Infinity) ? b : a));
  L.penalty += HINT.cost;
  L.hints++;
  L.lights = path(L.grid, here, goal).slice(1).map(([tx, tz], i) => {
    const [x, z] = centre(S, tx, tz), light = glow('#fff0a8', 1.3, true);
    light.position.set(x, 0.55, z);
    light.material.opacity = 0;
    L.group.add(light);
    return { light, delay: i * 0.07, t: 0, x, z };
  });
  sound.play('way');
  toast(`This way to ${L.open ? 'the exit' : 'the nearest coin'}: ${HINT.cost} seconds added`);
}
export function updateLights(dt) {
  const L = level;
  for (const w of L.lights) {
    w.t += dt;
    const k = clamp((w.t - w.delay) * 5, 0, 1) * clamp((HINT.show + w.delay - w.t) * 1.5, 0, 1);
    w.light.material.opacity = k;
    w.light.position.y = 0.55 + Math.sin(w.t * 5 - w.delay * 9) * 0.12 * k;
    if (w.t > HINT.show + w.delay) {
      L.group.remove(w.light);
      w.light.material.dispose();
      w.done = true;
    }
  }
  L.lights = L.lights.filter((w) => !w.done);
}
