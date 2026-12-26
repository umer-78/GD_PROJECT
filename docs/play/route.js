// The maze from above with the way you walked, where you were hit, and the short way round.
import { $, clamp, reduceMotion, S, TAU } from './tuning.js';
import { level, state } from './world.js';

let routeTimer = 0;
export function drawRoute() {
  cancelAnimationFrame(routeTimer);
  const L = level, el = $('route'), g = el.getContext('2d'), w = L.grid[0].length, h = L.grid.length, size = el.width, c = size / Math.max(w, h), px = (v) => (v / S) * c;
  const walked = L.trail.reduce((n, p, i) => (i ? n + Math.hypot(p[0] - L.trail[i - 1][0], p[1] - L.trail[i - 1][1]) : 0), 0) / S;
  $('routeNote').textContent = `You walked ${Math.round(walked)} tiles. The short way round is ${L.way.steps}.`;
  el.setAttribute('aria-label', $('routeNote').textContent);
  const base = () => {
    g.clearRect(0, 0, size, size);
    for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
      g.fillStyle = L.grid[z][x] ? L.theme.stone : '#0c1f3d';
      g.fillRect(Math.floor(x * c), Math.floor(z * c), Math.ceil(c), Math.ceil(c));
    }
  };
  const shortWay = () => {
    g.setLineDash([c * 0.18, c * 0.42]);
    g.lineWidth = c * 0.17;
    g.strokeStyle = '#fdf3dd';
    g.beginPath();
    L.way.tiles.forEach(([x, z]) => g.lineTo((x + 0.5) * c, (z + 0.5) * c));
    g.stroke();
    g.setLineDash([]);
    for (const [x, z] of L.plan.coins) { g.fillStyle = '#ffc93c'; g.beginPath(); g.arc((x + 0.5) * c, (z + 0.5) * c, c * 0.24, 0, TAU); g.fill(); }
    const [ex, ez] = L.plan.exit;
    g.fillStyle = '#5fe3ff';
    g.beginPath();
    g.arc((ex + 0.5) * c, (ez + 0.5) * c, c * 0.34, 0, TAU);
    g.fill();
  };
  const n = L.trail.length, start = performance.now();
  const step = (now) => {
    const k = reduceMotion ? 1 : clamp((now - start) / 1800, 0, 1), upTo = Math.max(2, Math.round(k * n));
    base();
    g.lineJoin = g.lineCap = 'round';
    g.lineWidth = c * 0.42;
    g.strokeStyle = '#ff6a4d';
    g.beginPath();
    for (let i = 0; i < upTo; i++) g.lineTo(px(L.trail[i][0]), px(L.trail[i][1]));
    g.stroke();
    shortWay();
    if (k === 1) for (const [x, z] of L.marks) {
      g.strokeStyle = '#ffffff';
      g.lineWidth = c * 0.13;
      g.beginPath();
      for (const s of [-1, 1]) { g.moveTo(px(x) - c * 0.3, px(z) - s * c * 0.3); g.lineTo(px(x) + c * 0.3, px(z) + s * c * 0.3); }
      g.stroke();
    }
    if (k < 1 && state.mode === 'won') routeTimer = requestAnimationFrame(step);
  };
  step(start);
}
