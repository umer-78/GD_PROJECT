// Temples from a word, the route round a temple, stars and recorded runs.
// Run: node --test tests/temple.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, distances, generate, isWall, layout, rng } from '../docs/play/maze.js';
import {
  RATE, SIZES, cleanWord, countStars, dailyLevel, earshot, linkFor, packRun, packStars, parTime, readLink, runAt, starsFor, stoneOf, tour, unpackRun, wordLevel, wordSeed,
} from '../docs/play/temple.js';

const build = (def) => {
  const grid = generate(def.cells, def.cells, rng(def.seed));
  return { grid, plan: layout(grid, def, rng(def.seed * 7919 + 1)) };
};

test('the same word always gives the same temple, whatever its capitals', () => {
  assert.equal(wordSeed('Lahore'), wordSeed('  lahore '));
  assert.deepEqual(build(wordLevel('Lahore', 'medium')), build(wordLevel('LAHORE', 'medium')));
  assert.notDeepEqual(build(wordLevel('Lahore', 'small')).grid, build(wordLevel('Karachi', 'small')).grid);
});

test('words in any script work, and markup or an empty word does not', () => {
  assert.equal(cleanWord('  لاہور '), 'لاہور');
  assert.ok(wordLevel('لاہور', 'small').seed > 0);
  assert.equal(cleanWord('<b>hi</b>'), 'bhib');
  assert.equal(cleanWord('x'.repeat(60)).length, 24);
  assert.equal(wordLevel('  <> ', 'small'), null);
  assert.equal(wordLevel('ok', 'constructor').size, 'small');
});

test('300 word temples can all be finished: every coin, potion and the exit can be reached', () => {
  for (let i = 0; i < 100; i++) {
    for (const size of Object.keys(SIZES)) {
      const def = wordLevel(`word ${i}`, size), { grid, plan } = build(def);
      const dist = distances(grid, ...plan.start);
      assert.equal(plan.coins.length, def.coins);
      assert.equal(plan.guards.length, def.enemies);
      for (const t of [...plan.coins, ...plan.potions, plan.exit]) assert.ok(dist.has(t.join()), `${def.key}: ${t} is walled in`);
    }
  }
});

test('a link brings back the word and the size, and a broken link brings back nothing', () => {
  assert.deepEqual(readLink(linkFor("Umer's café", 'large')), { word: "Umer's café", size: 'large' });
  assert.deepEqual(readLink(linkFor('لاہور', 'small')), { word: 'لاہور', size: 'small' });
  for (const bad of ['', '#', '#t=', '#t=a~huge', '#t=%E0%A4%A~small', '#t=%3C%3E~small', '#t=a~constructor']) assert.equal(readLink(bad), null, bad);
});

test('the temple of the day changes with the day and not with the hour', () => {
  const morning = dailyLevel(new Date(2026, 0, 9, 7)), night = dailyLevel(new Date(2026, 0, 9, 23)), next = dailyLevel(new Date(2026, 0, 10, 7));
  assert.deepEqual(morning, night);
  assert.notEqual(morning.seed, next.seed);
  assert.equal(stoneOf({ index: 3 }), 3);
  assert.ok(stoneOf(morning) >= 0 && stoneOf(morning) < 5);
  assert.equal(morning.daily, '2026-01-09');
});

test('the route visits every coin, stays off the walls and ends at the exit', () => {
  for (const def of [...LEVELS, wordLevel('temple', 'large')]) {
    const { grid, plan } = build(def);
    const t = tour(grid, plan.start, plan.coins, plan.exit);
    const seen = new Set(t.tiles.map((c) => c.join()));
    for (const c of plan.coins) assert.ok(seen.has(c.join()));
    assert.deepEqual(t.tiles.at(-1), plan.exit);
    t.tiles.forEach(([x, z], i) => {
      assert.ok(!isWall(grid, x, z));
      if (i) assert.equal(Math.abs(x - t.tiles[i - 1][0]) + Math.abs(z - t.tiles[i - 1][1]), 1);
    });
  }
});

test('the route is as short as trying every order, on level 1', () => {
  const { grid, plan } = build(LEVELS[0]);
  const all = [plan.start, ...plan.coins, plan.exit], from = all.map((t) => distances(grid, ...t));
  let best = Infinity;
  const go = (at, left, sum) => {
    if (sum >= best) return;
    if (!left.length) { best = Math.min(best, sum + from[at].get(plan.exit.join())); return; }
    left.forEach((i, k) => go(i, left.toSpliced(k, 1), sum + from[at].get(all[i].join())));
  };
  go(0, plan.coins.map((_, i) => i + 1), 0);
  assert.equal(tour(grid, plan.start, plan.coins, plan.exit).steps, best);
});

test('stars: out, unhurt and under par, and a gentle run earns only the first', () => {
  assert.equal(parTime(52, 3, 5.2), 45);
  assert.equal(packStars(starsFor({ time: 40, hits: 0, par: 45 })), 7);
  assert.equal(packStars(starsFor({ time: 46, hits: 0, par: 45 })), 3);
  assert.equal(packStars(starsFor({ time: 40, hits: 2, par: 45 })), 5);
  assert.equal(packStars(starsFor({ time: 40, hits: 0, par: 45, gentle: true })), 1);
  assert.deepEqual([0, 1, 5, 7].map(countStars), [0, 1, 2, 3]);
});

test('a pebble is heard along corridors, not through walls', () => {
  const grid = [
    [true, true, true, true, true],
    [true, false, true, false, true],
    [true, false, true, false, true],
    [true, false, false, false, true],
    [true, true, true, true, true],
  ];
  const near = earshot(grid, 1, 1, 3);
  assert.ok(near.has('1,3'));
  assert.ok(!near.has('3,1'), 'two tiles away through the wall, six steps on foot');
  assert.equal(earshot(grid, 1, 1, 6).get('3,1'), 6);
});

test('a run survives being packed, and a damaged one is dropped', () => {
  const run = Array.from({ length: 200 }, (_, i) => [4.5 + Math.sin(i / 9) * 3, 4.5 + i * 0.07]);
  const text = packRun(run), back = unpackRun(text);
  assert.equal(back.length, run.length);
  back.forEach(([x, z], i) => assert.ok(Math.hypot(x - run[i][0], z - run[i][1]) < 0.04));
  assert.ok(text.length < run.length * 7, `${text.length} characters`);
  const mid = runAt(back, 10.5 / RATE);
  assert.ok(mid.x > Math.min(back[10][0], back[11][0]) - 1e-9 && mid.z > back[10][1] && mid.z < back[11][1]);
  assert.equal(runAt(back, 1e4), null);
  for (const bad of [null, 7, '', '1,2;?,?']) assert.deepEqual(unpackRun(bad), []);
});
