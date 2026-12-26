// The small map, which shows only what you have seen.
import { centre, lineOfSight, tileOf } from './maze.js';
import { $, S, TAU } from './tuning.js';
import { cam, level, phantom, player } from './world.js';

const mini = { el: $('minimap'), base: document.createElement('canvas') };
mini.g = mini.el.getContext('2d');

export function reveal() {
  const L = level, [tx, tz] = tileOf(S, player.x, player.z);
  if (tx === L.lastTile[0] && tz === L.lastTile[1]) return;
  L.lastTile = [tx, tz];
  const w = L.grid[0].length, h = L.grid.length, R = 4;
  for (let z = Math.max(0, tz - R); z <= Math.min(h - 1, tz + R); z++) {
    for (let x = Math.max(0, tx - R); x <= Math.min(w - 1, tx + R); x++) {
      if (L.seen[z * w + x] || L.grid[z][x]) continue;
      const [cx, cz] = centre(S, x, z);
      if (lineOfSight(L.grid, S, player.x, player.z, cx, cz)) {
        L.seen[z * w + x] = 1;
        L.mapDirty = true;
      }
    }
  }
}

export function drawMinimap(t) {
  const L = level, grid = L.grid, w = grid[0].length, h = grid.length;
  const size = mini.el.width, cell = size / Math.max(w, h);
  const seenAt = (x, z) => L.seen[z * w + x] === 1;
  if (L.mapDirty) {
    L.mapDirty = false;
    const b = mini.base;
    b.width = b.height = size;
    const g = b.getContext('2d');
    for (let z = 0; z < h; z++) {
      for (let x = 0; x < w; x++) {
        let show = !grid[z][x] && seenAt(x, z);
        if (grid[z][x]) {   // a wall shows once the floor beside it has been seen
          for (let dz = -1; dz <= 1 && !show; dz++) {
            for (let dx = -1; dx <= 1 && !show; dx++) {
              const X = x + dx, Z = z + dz;
              show = X >= 0 && Z >= 0 && X < w && Z < h && !grid[Z][X] && seenAt(X, Z);
            }
          }
        }
        if (!show) continue;
        g.fillStyle = grid[z][x] ? '#6b7389' : '#273042';
        g.fillRect(Math.floor(x * cell), Math.floor(z * cell), Math.ceil(cell), Math.ceil(cell));
      }
    }
  }
  const g = mini.g;
  g.clearRect(0, 0, size, size);
  g.drawImage(mini.base, 0, 0);
  const px = (v) => (v / S) * cell;
  const known = (x, z) => { const [tx, tz] = tileOf(S, x, z); return seenAt(tx, tz); };
  const dot = (x, z, r, color) => {
    g.fillStyle = color;
    g.beginPath();
    g.arc(px(x), px(z), r, 0, TAU);
    g.fill();
  };
  for (const tr of L.traps) {
    if (!known(tr.x, tr.z)) continue;
    g.fillStyle = tr.phase === 'down' ? '#7a5230' : '#ff8a3c';
    g.fillRect(px(tr.x) - cell * 0.28, px(tr.z) - cell * 0.28, cell * 0.56, cell * 0.56);
  }
  for (const c of L.coins) if (!c.taken && known(c.x, c.z)) dot(c.x, c.z, cell * 0.32, '#ffd24a');
  for (const p of L.potions) if (!p.taken && known(p.x, p.z)) dot(p.x, p.z, cell * 0.3, '#ff5c8a');
  if (L.open || known(L.exit.x, L.exit.z)) {
    const pulse = L.open ? 0.5 + 0.5 * Math.sin(t * 5) : 0;
    dot(L.exit.x, L.exit.z, cell * (0.42 + pulse * 0.3), L.open ? '#5fe3ff' : '#98a1b3');
  }
  for (const w of L.lights) dot(w.x, w.z, cell * 0.16, '#fff0a8');
  if (phantom.group.visible) dot(phantom.group.position.x, phantom.group.position.z, cell * 0.26, '#a9e6ff');
  for (const s of L.sentries) if (s.visible) dot(s.x, s.z, cell * 0.36, s.state === 'patrol' ? '#ffb347' : '#ff4d4d');
  for (const o of L.orbs) dot(o.x, o.z, cell * 0.18, '#ff7a5a');
  // the explorer, and a wedge for where the camera looks
  const x = px(player.x), z = px(player.z), look = Math.atan2(-Math.cos(cam.yaw), -Math.sin(cam.yaw));
  g.fillStyle = 'rgba(255,255,255,0.13)';
  g.beginPath();
  g.moveTo(x, z);
  g.arc(x, z, cell * 2.6, look - 0.55, look + 0.55);
  g.fill();
  const f = Math.atan2(Math.cos(player.facing), Math.sin(player.facing)), r = Math.max(4, cell * 0.5);
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.moveTo(x + Math.cos(f) * r, z + Math.sin(f) * r);
  g.lineTo(x + Math.cos(f + 2.5) * r, z + Math.sin(f + 2.5) * r);
  g.lineTo(x + Math.cos(f - 2.5) * r, z + Math.sin(f - 2.5) * r);
  g.fill();
}
