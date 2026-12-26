// Plays the browser version in headless Chromium: controls, collision, the camera, pick-ups,
// named damage, pebbles, hints, stars, the ghost, word temples and their links, the win and
// lose screens, pause, and the phone layout. Then it uses the project page.
// Needs Playwright:  npm install --prefix tests && tests/node_modules/.bin/playwright install chromium
// Run:               node --test tests/play.browser.mjs
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = fileURLToPath(new URL('../docs/', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.png': 'image/png', '.txt': 'text/plain', '.json': 'application/json' };
let server, browser, page, base;
const errors = [];
const ran = new Map();   // every function in the game's files, and whether a test has run it

before(async () => {
  server = createServer(async (req, res) => {
    let path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
    if (path === '' || path.endsWith('/')) path += 'index.html';
    try {
      const body = await readFile(join(ROOT, path));
      res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  page = await open({ width: 640, height: 400 });
});

after(async () => {
  await browser?.close();
  server?.close();
});

async function open(viewport, extra = {}) {
  const p = await browser.newPage({ viewport, ...extra });
  await p.coverage.startJSCoverage({ resetOnNavigation: false });
  p.on('pageerror', (e) => errors.push(String(e)));
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  p.setDefaultTimeout(30000);
  await p.goto(`${base}/play/?test=light`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__game && document.getElementById('loading').hidden, null, { timeout: 60000 });
  return p;
}
const game = (fn, arg) => page.evaluate(fn, arg);

/** Note which functions this page ran, then close it. */
async function finish(p) {
  for (const { url, functions } of await p.coverage.stopJSCoverage()) {
    const file = url.match(/\/play\/([a-z]+\.js)/)?.[1];
    if (!file || file === 'testhook.js') continue;
    for (const f of functions) {
      const { startOffset, endOffset, count } = f.ranges[0], key = `${file} ${f.functionName || 'unnamed'} ${startOffset}-${endOffset}`;
      ran.set(key, ran.get(key) || count > 0);
    }
  }
  await p.close();
}

// stand a couple of tiles in front of a level's first sentry, inside its sight cone
function standInView(levelIndex) {
  return game((li) => {
    const g = window.__game;
    g.start(li);
    g.peaceful(false);
    const S = g.S, grid = g.grid(), s = g.info().sentries[0];
    const at = [Math.floor(s.x / S), Math.floor(s.z / S)];
    const dir = [Math.round(Math.sin(s.facing)), Math.round(Math.cos(s.facing))];
    let spot = at;
    for (let k = 1; k <= 3; k++) {
      const t = [at[0] + dir[0] * k, at[1] + dir[1] * k];
      if (grid[t[1]]?.[t[0]] === false) spot = t; else break;
    }
    g.teleport(...spot);
  }, levelIndex);
}

test('the menu lists the levels and Play starts level 1', async () => {
  assert.ok(await page.isVisible('#screenMenu'));
  assert.match(await page.textContent('#levels'), /The Courtyard/);
  await page.click('#btnPlay');
  const info = await game(() => window.__game.info());
  assert.equal(info.mode, 'play');
  assert.equal(info.level, 0);
  assert.equal(await page.textContent('#coins'), `0/${info.coins}`);
});

test('W walks away from the camera, and real key presses reach the game', async () => {
  await game(() => window.__game.peaceful(true));
  const a = await game(() => window.__game.step(0));
  await game(() => window.__game.key('KeyW', true));
  const b = await game(() => window.__game.step(0.6));
  await game(() => window.__game.key('KeyW', false));
  const moved = Math.hypot(b.player.x - a.player.x, b.player.z - a.player.z);
  const fx = a.player.x - a.camera.x, fz = a.player.z - a.camera.z;
  const along = ((b.player.x - a.player.x) * fx + (b.player.z - a.player.z) * fz) / Math.hypot(fx, fz);
  assert.ok(moved > 1.5, `moved ${moved}`);
  assert.ok(along > 0.9 * moved, `moved ${along} of ${moved} away from the camera`);
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(1500);
  await page.keyboard.up('KeyD');
  const c = await game(() => window.__game.info());
  assert.ok(Math.hypot(c.player.x - b.player.x, c.player.z - b.player.z) > 0.05, 'a held key moves the explorer');
});

test('the explorer never ends up in a wall, and the camera stays above the walls', async () => {
  const r = await game(() => {
    const g = window.__game, S = g.S, grid = g.grid();
    const inWall = [];
    let lowest = Infinity;
    for (const code of ['KeyW', 'KeyD', 'KeyS', 'KeyA', 'KeyW', 'KeyA']) {
      g.key(code, true);
      g.key('ShiftLeft', true);
      for (let i = 0; i < 40; i++) {
        const s = g.step(0.05);
        if (grid[Math.floor(s.player.z / S)][Math.floor(s.player.x / S)]) inWall.push(s.player);
        lowest = Math.min(lowest, s.camera.y);
      }
      g.key(code, false);
      g.key('ShiftLeft', false);
    }
    return { inWall, lowest, wall: g.WALL_H };
  });
  assert.equal(r.inWall.length, 0);
  assert.ok(r.lowest > r.wall + 0.5, `camera went down to ${r.lowest}`);
});

test('Q turns the camera a quarter turn', async () => {
  const turn = await game(() => {
    const g = window.__game;
    const a = g.info().camera;
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyQ' }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyQ' }));
    const s = g.step(1);
    const ang = (c) => Math.atan2(c.x - s.player.x, c.z - s.player.z);
    const d = ang(s.camera) - ang(a);
    return Math.atan2(Math.sin(d), Math.cos(d));
  });
  assert.ok(Math.abs(Math.abs(turn) - Math.PI / 2) < 0.25, `turned ${turn} rad`);
});

test('every coin opens the exit, the exit wins the level, and progress is saved', async () => {
  const r = await game(() => {
    const g = window.__game, plan = g.plan();
    const counts = plan.coins.map(([tx, tz]) => { g.teleport(tx, tz); return g.step(0.1).collected; });
    const open = g.info().open;
    g.teleport(...plan.exit);
    return { counts, open, mode: g.step(0.2).mode };
  });
  assert.deepEqual(r.counts, r.counts.map((_, i) => i + 1));
  assert.ok(r.open);
  assert.equal(r.mode, 'won');
  assert.ok(await page.isVisible('#screenWin'));
  assert.match(await page.textContent('#winStars li:nth-child(3) span'), /^\d+:\d\d$/);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('treasure-hunt-progress')));
  assert.equal(saved.unlocked, 2);
  assert.ok(saved.best['0'] > 0);
});

test('a sentry that sees you hits for 15, and the hit is named and pointed at', async () => {
  await standInView(0);
  const r = await game(() => {
    const g = window.__game;
    let s = g.info();
    for (let i = 0; i < 60 && s.hp === 100; i++) s = g.step(0.1);
    return { hp: s.hp, state: s.sentries[0].state, events: s.events.map((e) => e.text) };
  });
  assert.equal(r.hp, 85);
  assert.ok(r.events.includes('Sentry orb −15'), JSON.stringify(r.events));
  assert.notEqual(r.state, 'patrol');
  assert.ok(await page.evaluate(() => document.getElementById('hitArrow').classList.contains('show')));
});

test('a spike trap warns, then rises and hits for 10', async () => {
  const r = await game(() => {
    const g = window.__game;
    g.start(1);
    g.peaceful(true);
    g.teleport(...g.plan().traps[0]);
    const phases = [];
    let s = g.info();
    for (let i = 0; i < 90 && s.hp === 100; i++) {
      s = g.step(0.05);
      if (phases.at(-1) !== s.traps[0].phase) phases.push(s.traps[0].phase);
    }
    return { hp: s.hp, phases, events: s.events.map((e) => e.text) };
  });
  assert.equal(r.hp, 90);
  assert.ok(r.events.includes('Spike trap −10'));
  assert.ok(r.phases.indexOf('warn') !== -1 && r.phases.indexOf('warn') < r.phases.lastIndexOf('up'), r.phases.join(' > '));
});

test('P pauses and resumes', async () => {
  await page.keyboard.press('KeyP');
  assert.equal(await game(() => window.__game.info().mode), 'paused');
  assert.ok(await page.isVisible('#screenPause'));
  await page.keyboard.press('KeyP');
  assert.equal(await game(() => window.__game.info().mode), 'play');
});

test('the lose screen says what hit you, and Try again restarts', async () => {
  await standInView(0);
  const mode = await game(() => {
    const g = window.__game;
    g.setHp(10);
    let s = g.info();
    for (let i = 0; i < 60 && s.mode === 'play'; i++) s = g.step(0.1);
    return s.mode;
  });
  assert.equal(mode, 'lost');
  assert.match(await page.textContent('#loseCause'), /sentry's orb/);
  await page.click('#btnRetry');
  assert.equal((await game(() => window.__game.info())).hp, 100);
});

test('the play page sets a strict Content-Security-Policy', async () => {
  const csp = await page.getAttribute('meta[http-equiv="Content-Security-Policy"]', 'content');
  assert.ok(csp, 'no CSP meta tag');
  assert.match(csp, /script-src 'self';/);
  assert.match(csp, /object-src 'none'/);
  assert.doesNotMatch(csp, /unsafe-(eval|inline)/);
});

test('a perfect run earns three stars, and comes back as a ghost beside you', async () => {
  const r = await game(() => {
    const g = window.__game;
    g.startWord('Ghost test', 'small');
    g.peaceful(true);
    g.step(0.5);
    for (const t of [...g.plan().coins, g.plan().exit]) { g.teleport(...t); g.setHp(100); g.step(0.5); }
    const won = g.info(), stars = g.settings().temples[0];
    g.startWord('ghost TEST', 'small');
    const again = g.step(1);
    return { won, stars, again };
  });
  assert.equal(r.won.mode, 'won');
  assert.equal(r.won.hits, 0);
  assert.ok(r.won.time < r.won.par);
  assert.equal(r.stars.stars, 7);
  assert.ok(r.again.ghost, 'the best run is on the field');
  assert.equal(r.again.key, r.won.key);
});

test('the finish screen counts your steps against the short way round', async () => {
  await game(() => { const g = window.__game; g.peaceful(true); for (const t of [...g.plan().coins, g.plan().exit]) { g.teleport(...t); g.step(0.3); } });
  assert.match(await page.textContent('#routeNote'), /^You walked \d+ tiles\. The short way round is \d+\.$/);
  assert.equal(await page.locator('#winStars li').count(), 3);
  assert.ok(await page.isVisible('#btnShare'));
});

test('a pebble pulls a sentry off its route, and it goes back afterwards', async () => {
  const r = await game(() => {
    const g = window.__game;
    g.start(1);
    g.peaceful(true);
    g.step(0.1);
    const s = g.info().sentries[0], S = g.S, grid = g.grid(), at = [Math.floor(s.x / S), Math.floor(s.z / S)];
    // stand five steps from it, well inside earshot, and drop a pebble at your feet
    const reached = new Map([[at.join(), 0]]), queue = [at];
    let spot = at;
    while (reached.get(spot.join()) < 5) {
      const t = queue.shift();
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const n = [t[0] + a, t[1] + b];
        if (grid[n[1]]?.[n[0]] === false && !reached.has(n.join())) { reached.set(n.join(), reached.get(t.join()) + 1); queue.push(n); spot = n; }
      }
    }
    g.teleport(...spot);
    g.throwPebble();
    g.step(0.6);
    g.teleport(...g.plan().start);   // out of the way: a sentry does not walk through you
    const states = [];
    for (let i = 0; i < 700; i++) {
      const now = g.step(0.05).sentries[0].state;
      if (states.at(-1) !== now) states.push(now);
      if (states.includes('lured') && now === 'patrol') break;
    }
    return { states, left: g.info().pebbles, told: g.info().events.map((e) => e.text) };
  });
  assert.equal(r.left, 2);
  assert.deepEqual(r.states.slice(r.states.indexOf('lured')), ['lured', 'search', 'return', 'patrol']);
  assert.ok(r.told.some((t) => /heard that/.test(t)), JSON.stringify(r.told));
});

test('Show the way lights the corridor to a coin and adds five seconds', async () => {
  await game(() => { window.__game.start(0); window.__game.peaceful(true); window.__game.step(1); });
  await page.click('#btnWay');
  const lit = await game(() => window.__game.step(0.1));
  assert.ok(lit.lights > 0);
  assert.equal(lit.penalty, 5);
  assert.equal((await game(() => window.__game.step(9))).lights, 0);
});

test('gentle mode halves the damage and a gentle run earns one star', async () => {
  const r = await game(async () => {
    const g = window.__game;
    document.querySelector('#screenMenu [data-option="gentle"]').click();
    g.start(1);
    g.peaceful(true);
    g.teleport(...g.plan().traps[0]);
    let s = g.info();
    for (let i = 0; i < 90 && s.hp === 100; i++) s = g.step(0.05);
    g.startWord('Gentle', 'small');
    g.peaceful(true);
    for (const t of [...g.plan().coins, g.plan().exit]) { g.teleport(...t); g.step(0.3); }
    const stars = g.settings().temples.find((t) => t.word === 'Gentle').stars;
    document.querySelector('#screenMenu [data-option="gentle"]').click();
    return { hp: s.hp, stars, off: g.settings().gentle };
  });
  assert.deepEqual(r, { hp: 95, stars: 1, off: false });
});

test('mouse, wheel, Space and the keys for sound and pause all reach the game', async () => {
  const r = await game(async () => {
    const g = window.__game, view = document.getElementById('view');
    g.start(0);
    g.peaceful(true);
    const angle = (s) => Math.atan2(s.camera.x - s.player.x, s.camera.z - s.player.z), far = (s) => Math.hypot(s.camera.x - s.player.x, s.camera.z - s.player.z);
    const press = (code) => { window.dispatchEvent(new KeyboardEvent('keydown', { code })); window.dispatchEvent(new KeyboardEvent('keyup', { code })); };
    view.setPointerCapture = () => {};
    const point = (type, x, y) => view.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'mouse', clientX: x, clientY: y, bubbles: true }));
    const a = g.step(0.5);
    point('pointerdown', 300, 200);
    point('pointermove', 420, 200);
    point('pointerup', 420, 200);
    point('pointermove', 500, 200);   // let go: this one must not turn anything
    const b = g.step(0.5);
    view.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, cancelable: true }));
    const c = g.step(1);
    press('Space');
    const d = g.step(0.15);
    const muted = g.settings().muted;
    press('KeyM');
    const after = g.settings().muted;
    press('KeyM');
    press('KeyP');
    const swing = Math.abs(angle(b) - angle(a));
    return { turned: Math.min(swing, 2 * Math.PI - swing), zoomed: far(c) - far(b), dashed: Math.hypot(d.player.x - c.player.x, d.player.z - c.player.z), sound: muted !== after, mode: g.info().mode };
  });
  assert.ok(Math.abs(r.turned - 0.72) < 0.03, `120 px of drag turned the camera by ${r.turned}`);
  assert.ok(r.zoomed > 0.2, `one notch of the wheel moved the camera ${r.zoomed}`);
  assert.ok(r.dashed > 1.2, `a dash covered ${r.dashed} in 0.15 s`);
  assert.ok(r.sound);
  assert.equal(r.mode, 'paused');
  await page.click('#btnResume');
});

test('a gamepad walks, dashes, throws and pauses', async () => {
  const r = await game(async () => {
    const g = window.__game, pad = { connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 12 }, () => ({ pressed: false })) };
    const frames = async (n) => { for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame); };
    navigator.getGamepads = () => [pad];
    g.start(0);
    g.peaceful(true);
    const a = g.info();
    pad.axes[1] = -1;
    await frames(12);
    const b = g.info();
    pad.axes[1] = 0;
    pad.buttons[2].pressed = true;
    await frames(3);
    const thrown = g.info().pebbles;
    pad.buttons[0].pressed = pad.buttons[3].pressed = pad.buttons[4].pressed = true;
    pad.axes[2] = pad.axes[3] = 0.6;
    await frames(3);
    const lights = g.info().lights;
    pad.buttons[9].pressed = true;
    await frames(3);
    const { mode } = g.info();
    navigator.getGamepads = () => [];
    return { moved: Math.hypot(b.player.x - a.player.x, b.player.z - a.player.z), used: a.pebbles - thrown, lights, mode };
  });
  assert.ok(r.moved > 0.2, `the stick moved the explorer ${r.moved}`);
  assert.equal(r.used, 1, 'holding the button throws once');
  assert.ok(r.lights > 0);
  assert.equal(r.mode, 'paused');
});

test('the temple of the day opens from the menu, and a word temple copies its link', async () => {
  await game(() => { window.copied = []; navigator.clipboard.writeText = async (text) => { window.copied.push(text); }; });
  await page.click('#btnMenu');
  await page.click('#btnDaily');
  assert.match(await game(() => window.__game.info().key), /^\D*\d{4}/);
  await game(() => { window.__game.startWord('Link test', 'small'); window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP' })); });
  await page.click('#btnPauseShare');
  await page.waitForFunction(() => document.getElementById('btnPauseShare').textContent === 'Link copied');
  assert.match(await game(() => window.copied[0]), /\/play\/#t=Link%20test~small$/);
  await page.locator('#screenPause [data-option="turn"]').fill('1.5');
  assert.equal(await game(() => window.__game.settings().turn), 1.5);
  await page.locator('#screenPause [data-option="turn"]').fill('1');
  await page.click('#btnMenu');
});

test('a phone gets the touch controls, with the health bar clear of the left thumb', async () => {
  await finish(page);   // one 3D page at a time from here on
  const phone = await open({ width: 844, height: 390 }, { hasTouch: true, isMobile: true });
  await phone.tap('#btnPlay');
  // the left thumb pulls a stick out of wherever it lands
  const walked = await phone.evaluate(() => {
    const g = window.__game, view = document.getElementById('view');
    g.peaceful(true);
    view.setPointerCapture = () => {};
    const thumb = (type, y) => view.dispatchEvent(new PointerEvent(type, { pointerId: 3, pointerType: 'touch', clientX: 120, clientY: y, bubbles: true }));
    const a = g.step(0.2);
    thumb('pointerdown', 260);
    thumb('pointermove', 180);
    const shown = !document.getElementById('stick').hidden, b = g.step(0.5);
    thumb('pointerup', 180);
    return { shown, moved: Math.hypot(b.player.x - a.player.x, b.player.z - a.player.z), hidden: document.getElementById('stick').hidden };
  });
  assert.ok(walked.shown && walked.hidden);
  assert.ok(walked.moved > 1, `the stick moved the explorer ${walked.moved}`);
  await phone.tap('#btnThrow');
  assert.equal((await phone.evaluate(() => window.__game.info())).pebbles, 2);
  assert.ok(await phone.isVisible('#btnDash'));
  const box = await phone.locator('.hud-bl').boundingBox();
  assert.ok(box.x > 200, JSON.stringify(box));
  await finish(phone);
});

test('a broken save does not stop the game loading', async () => {
  const p = await browser.newPage({ viewport: { width: 640, height: 400 } });
  p.on('pageerror', (e) => errors.push(String(e)));
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await p.addInitScript(() => {
    localStorage.setItem('treasure-hunt-progress', JSON.stringify({ unlocked: 'all', best: null, muted: 'yes' }));
  });
  await p.goto(`${base}/play/?test=light`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__game && document.getElementById('loading').hidden, null, { timeout: 60000 });
  assert.equal(await p.locator('#levels button:not([disabled])').count(), 1);
  await p.click('#btnPlay');
  assert.equal((await p.evaluate(() => window.__game.info())).mode, 'play');
  await p.close();
});

test('typing a word builds a temple, and its link opens the same one', async () => {
  const p = await open({ width: 640, height: 400 });
  await p.fill('#word', '   ');
  await p.click('#wordForm [type="submit"]');
  assert.ok(await p.isVisible('#wordError'));
  await p.fill('#word', 'لاہور');
  await p.click('.sizes label:nth-child(2)');
  await p.click('#wordForm [type="submit"]');
  const typed = await p.evaluate(() => ({ grid: JSON.stringify(window.__game.grid()), hash: location.hash, mode: window.__game.info().mode }));
  assert.equal(typed.mode, 'play');
  await finish(p);
  const q = await browser.newPage({ viewport: { width: 640, height: 400 } });
  await q.goto(`${base}/play/?test=light${typed.hash}`);
  await q.waitForFunction(() => window.__game?.info().mode === 'play', null, { timeout: 60000 });
  assert.equal(await q.evaluate(() => JSON.stringify(window.__game.grid())), typed.grid);
  await q.close();
});

test('the project page rebuilds its model as you type, and Play opens that temple', async () => {
  const p = await browser.newPage({ viewport: { width: 1000, height: 500 } });
  p.on('pageerror', (e) => errors.push(String(e)));
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  p.setDefaultTimeout(30000);
  await p.goto(`${base}/?test=light`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__page?.state());
  const before = await p.textContent('#facts');
  await p.fill('#word', 'Karachi');
  await p.waitForFunction((t) => document.getElementById('facts').textContent !== t, before);
  assert.match(await p.textContent('#facts'), /^Karachi, small\. 6 coins/);
  assert.equal(await p.textContent('#cutWord'), 'Karachi');
  assert.equal(await p.locator('#maps button').count(), 5);
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await p.click('#go');
  await p.waitForURL(/\/play\/#t=Karachi~small$/);
  await p.close();
});

test('a browser without WebGL is told so, with nothing thrown', async () => {
  const p = await browser.newPage({ viewport: { width: 640, height: 400 } });
  const thrown = [];
  p.on('pageerror', (e) => thrown.push(String(e)));
  await p.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { return /webgl/.test(kind) ? null : get.call(this, kind, ...rest); };
  });
  await p.goto(`${base}/play/`, { waitUntil: 'load' });
  await p.waitForFunction(() => /WebGL 2/.test(document.getElementById('loading').textContent));
  assert.deepEqual(thrown, []);
  await p.close();
});

test('these tests run at least nine in ten of the game\'s functions', async () => {
  const missed = [...ran].filter(([, yes]) => !yes).map(([key]) => key), share = 1 - missed.length / ran.size;
  console.log(`${ran.size - missed.length} of ${ran.size} functions run (${(share * 100).toFixed(1)}%). Not run: ${missed.join(', ')}`);
  assert.ok(ran.size > 200, `only ${ran.size} functions were seen`);
  assert.ok(share >= 0.9, `${(share * 100).toFixed(1)}% of functions run`);
});

test('nothing went wrong in the console', () => {
  assert.deepEqual(errors, []);
});
