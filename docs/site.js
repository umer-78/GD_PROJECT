// The project page: a table-top model of the temple your word builds, the maze being cut
// tile by tile, and the five levels from above. It uses the game's own maze code, so what
// stands on this page is what you play.
import { LEVELS, generate, layout, rng } from './play/maze.js';
import { SIZES, cleanWord, linkFor, parTime, stoneOf, tour, wordLevel, wordSeed } from './play/temple.js';

const $ = (id) => document.getElementById(id);
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const STONE = ['#e6bd7f', '#a6c283', '#9fc0da', '#e0946e', '#b59de0'];
const TILE = 3, WALK = 5.2;   // the game's tile size and walking pace

function build(def) {
  const cuts = [], grid = generate(def.cells, def.cells, rng(def.seed), 0.3, (x, z, loop) => cuts.push([x, z, loop]));
  const plan = layout(grid, def, rng(def.seed * 7919 + 1)), way = tour(grid, plan.start, plan.coins, plan.exit);
  return { def, grid, cuts, plan, way, stone: STONE[stoneOf(def)], par: parTime(way.steps, TILE, WALK) };
}

// ------------------------------------------------------------------ the word
const form = $('maker'), word = $('word'), facts = $('facts');
let temple = null, model = null, typing = 0;

function readForm() { return wordLevel(word.value, new FormData(form).get('size')); }

function show(next, { rise = true } = {}) {
  temple = next;
  const { def, way, par } = temple;
  const isLevel = def.index >= 0;
  facts.innerHTML = '<b></b><span></span>';
  facts.firstChild.textContent = isLevel ? `Level ${def.index + 1}, ${def.name}. ` : `${def.name}, ${SIZES[def.size].label.toLowerCase()}. `;
  facts.lastChild.textContent = `${plural(def.coins, 'coin')}, ${plural(def.enemies, 'sentry', 'sentries')}, ${def.traps ? plural(def.traps, 'spike trap') : 'no spikes'}. The short way round is ${way.steps} steps, and the time to beat is ${clock(par)}.`;
  $('go').textContent = 'Play this temple';
  model?.build(temple, rise && !still);
  if (!isLevel) startCut();
}

form.addEventListener('input', () => {
  clearTimeout(typing);
  typing = setTimeout(() => {
    const def = readForm();
    if (def) show(build(def));
    else facts.textContent = 'Type at least one letter or number.';
  }, 220);
});
form.addEventListener('submit', (e) => {
  e.preventDefault();
  const def = readForm();
  if (!def) { facts.textContent = 'Type at least one letter or number.'; word.focus(); return; }
  location.href = `play/${linkFor(def.name, def.size)}`;
});

// ------------------------------------------------------------------ the maze, cut tile by tile
const cutter = $('cutter'), cg = cutter.getContext('2d'), slider = $('cutAt');
const PART = [0.04, 0.74, 0.86, 1];   // where each step ends on the slider
let cut = null, cutTimer = 0;

function startCut() {
  if (!temple || temple.def.index >= 0) return;
  cut = temple;
  $('cutWord').textContent = cut.def.name;
  $('seedText').textContent = `“${cleanWord(cut.def.name).toLowerCase()}” is ${wordSeed(cut.def.name).toLocaleString('en')}. That one number decides every turn, so the same word always gives the same maze.`;
  const loops = cut.cuts.filter((c) => c[2]).length;
  $('loopText').textContent = `${loops ? `${plural(loops, 'wall')} came down here` : 'None came down in this one'}. A loop means there is always a second way round a sentry.`;
  if (visible) playCut();
  else drawCut(1);
}

function drawCut(t) {
  if (!cut) return;
  slider.value = Math.round(t * 1000);
  const step = t < PART[0] ? 0 : t < PART[1] ? 1 : t < PART[2] ? 2 : 3;
  for (const b of $('steps').querySelectorAll('button')) {
    if (Number(b.dataset.step) === step) b.setAttribute('aria-current', 'step');
    else b.removeAttribute('aria-current');
  }
  const n = cut.grid.length, c = cutter.width / n, own = cut.cuts.filter((k) => !k[2]), loops = cut.cuts.filter((k) => k[2]);
  const part = (i) => clamp((t - (PART[i - 1] ?? 0)) / (PART[i] - (PART[i - 1] ?? 0)), 0, 1);
  cg.fillStyle = '#b88b4b';
  cg.fillRect(0, 0, cutter.width, cutter.height);
  const tile = ([x, z], color) => { cg.fillStyle = color; cg.fillRect(Math.floor(x * c), Math.floor(z * c), Math.ceil(c), Math.ceil(c)); };
  const dot = ([x, z], r, color) => { cg.fillStyle = color; cg.beginPath(); cg.arc((x + 0.5) * c, (z + 0.5) * c, r * c, 0, Math.PI * 2); cg.fill(); };
  const upTo = Math.round(part(1) * own.length);
  for (let i = 0; i < upTo; i++) tile(own[i], i > upTo - 14 && part(1) < 1 ? '#8a2d12' : '#fdf3dd');
  for (let i = 0; i < Math.ceil(part(2) * loops.length); i++) tile(loops[i], '#ff9b7f');
  if (part(1) > 0 && part(1) < 1 && own[upTo - 1]) dot(own[upTo - 1], 0.36, '#ffc93c');
  const k = part(3), { plan } = cut;
  if (k > 0) {
    const pop = (list, from, draw) => list.forEach((p, i) => { const f = clamp((k - from) * 5 - (i / list.length), 0, 1); if (f > 0) draw(p, f); });
    pop(plan.traps, 0.45, (p, f) => { cg.fillStyle = '#d9541e'; const s = c * 0.62 * f; cg.fillRect((p[0] + 0.5) * c - s / 2, (p[1] + 0.5) * c - s / 2, s, s); });
    pop(plan.guards, 0.3, ({ route }, f) => {
      cg.strokeStyle = 'rgba(99,74,150,.55)';
      cg.lineWidth = c * 0.16;
      cg.beginPath();
      route.slice(0, Math.max(1, Math.round(f * route.length))).forEach(([x, z]) => cg.lineTo((x + 0.5) * c, (z + 0.5) * c));
      cg.stroke();
      dot(route[0], 0.36 * f, '#634a96');
    });
    pop(plan.coins, 0, (p, f) => { dot(p, 0.36 * f, '#b87b0c'); dot(p, 0.27 * f, '#ffc93c'); });
    pop([plan.exit], 0.2, (p, f) => dot(p, 0.42 * f, '#1d7fb0'));
    pop([plan.start], 0, (p, f) => dot(p, 0.3 * f, '#0c1f3d'));
  }
}
function playCut() {
  cancelAnimationFrame(cutTimer);
  if (still) { drawCut(1); return; }
  const from = performance.now(), long = 5200 + cut.cuts.length * 8;
  const step = (now) => {
    const t = clamp((now - from) / long, 0, 1);
    drawCut(t);
    if (t < 1) cutTimer = requestAnimationFrame(step);
  };
  cutTimer = requestAnimationFrame(step);
}
slider.addEventListener('input', () => { cancelAnimationFrame(cutTimer); drawCut(slider.value / 1000); });
$('cutPlay').addEventListener('click', playCut);
$('steps').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  cancelAnimationFrame(cutTimer);
  drawCut([0, 0.5, PART[2] - 0.001, 1][b.dataset.step]);
});
let visible = false, seen = false;
new IntersectionObserver(([e]) => {
  visible = e.isIntersecting;
  if (visible && !seen && cut) { seen = true; playCut(); }
}, { threshold: 0.35 }).observe(cutter);

// ------------------------------------------------------------------ the five levels from above
LEVELS.forEach((level, i) => {
  const t = build({ ...level, index: i }), n = t.grid.length, c = 12;
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'map';
  b.style.setProperty('--w', `${Math.round(56 + (level.cells - 6) * 11)}%`);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = n * c;
  const g = canvas.getContext('2d');
  for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) { g.fillStyle = t.grid[z][x] ? t.stone : '#0c1f3d'; g.fillRect(x * c, z * c, c, c); }
  g.fillStyle = '#ffc93c';
  for (const [x, z] of t.plan.coins) { g.beginPath(); g.arc((x + 0.5) * c, (z + 0.5) * c, c * 0.32, 0, 7); g.fill(); }
  const name = document.createElement('b'), note = document.createElement('small');
  name.textContent = `${i + 1}. ${level.name}`;
  note.textContent = `${plural(level.coins, 'coin')}, ${plural(level.enemies, 'sentry', 'sentries')}`;
  b.append(canvas, name, note);
  b.addEventListener('click', () => {
    show(t);
    document.querySelector('.hero').scrollIntoView({ behavior: still ? 'auto' : 'smooth' });
  });
  $('maps').append(b);
});

show(build(readForm() || wordLevel('Lahore', 'small')), { rise: false });

// ------------------------------------------------------------------ the model on the table
// it comes last, so the words and the form are usable before three.js has arrived
const hasWebGL = () => !!document.createElement('canvas').getContext('webgl2');
if (hasWebGL()) import('./model.js').then((m) => { model = m; model.build(temple, !still); }).catch(() => { $('model').hidden = true; });
else $('model').hidden = true;

if (new URLSearchParams(location.search).has('test')) window.__page = { state: () => model?.state(), temple: () => temple, par: () => temple.par };
