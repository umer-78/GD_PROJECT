// Stone, moss and marks, drawn on canvases so there are no image files to load.
import * as THREE from './vendor/three.module.min.js';
import { rng } from './maze.js';
import { clamp, rgba, shade, TAU } from './tuning.js';
import { renderer, scene } from './stage.js';

function canvasTexture(w, h, draw, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return t;
}

function speckle(g, n, r, count, dark = 0.14, light = 0.07) {
  for (let i = 0; i < count; i++) {
    g.fillStyle = r() < 0.5 ? `rgba(0,0,0,${r() * dark})` : `rgba(255,255,255,${r() * light})`;
    g.fillRect(r() * n, r() * n, 1 + r() * 2, 1 + r() * 2);
  }
}

export function wallTexture(theme, seed) {
  return canvasTexture(256, 256, (g, n) => {
    const r = rng(seed);
    g.fillStyle = theme.mortar;
    g.fillRect(0, 0, n, n);
    const rows = 8, bh = n / rows, bw = n / 4;
    for (let row = 0; row < rows; row++) {
      const off = row % 2 ? bw / 2 : 0, y = row * bh;
      for (let i = -1; i < 4; i++) {
        const x = i * bw + off;
        g.fillStyle = shade(theme.stone, (r() - 0.5) * 0.3);
        g.fillRect(x + 2, y + 2, bw - 4, bh - 4);
        g.fillStyle = 'rgba(255,255,255,0.10)';
        g.fillRect(x + 2, y + 2, bw - 4, 3);
        g.fillStyle = 'rgba(0,0,0,0.22)';
        g.fillRect(x + 2, y + bh - 5, bw - 4, 3);
      }
    }
    speckle(g, n, r, 2500);
    for (let i = 0; i < 70; i++) {   // moss creeping up from the floor
      g.fillStyle = rgba(theme.moss, 0.2 + r() * 0.35);
      g.beginPath();
      g.arc(r() * n, n - r() * r() * n * 0.5, 2 + r() * 9, 0, TAU);
      g.fill();
    }
  });
}

export function floorTexture(theme, seed) {
  return canvasTexture(256, 256, (g, n) => {
    const r = rng(seed + 1), h = n / 2;
    g.fillStyle = theme.grout;
    g.fillRect(0, 0, n, n);
    for (let j = 0; j < 2; j++) {
      for (let i = 0; i < 2; i++) {
        const x = i * h, y = j * h, base = (r() - 0.5) * 0.2;
        const grad = g.createLinearGradient(x, y, x + h, y + h);
        grad.addColorStop(0, shade(theme.floor, base + 0.06));
        grad.addColorStop(1, shade(theme.floor, base - 0.08));
        g.fillStyle = grad;
        g.fillRect(x + 3, y + 3, h - 6, h - 6);
        if (r() < 0.6) {   // a crack
          g.strokeStyle = 'rgba(0,0,0,0.25)';
          g.lineWidth = 1.2;
          g.beginPath();
          let cx = x + 12 + r() * (h - 24), cy = y + 12 + r() * (h - 24);
          g.moveTo(cx, cy);
          for (let k = 0; k < 4; k++) {
            cx = clamp(cx + (r() - 0.5) * 36, x + 4, x + h - 4);
            cy = clamp(cy + (r() - 0.5) * 36, y + 4, y + h - 4);
            g.lineTo(cx, cy);
          }
          g.stroke();
        }
      }
    }
    speckle(g, n, r, 3000, 0.14, 0.06);
  });
}

export function topTexture(theme, seed) {
  return canvasTexture(128, 128, (g, n) => {
    const r = rng(seed + 2);
    g.fillStyle = shade(theme.stone, -0.38);
    g.fillRect(0, 0, n, n);
    speckle(g, n, r, 1400, 0.18, 0.05);
    for (let i = 0; i < 260; i++) {   // tufts of moss, in clumps
      const cx = r() * n, cy = r() * n;
      g.fillStyle = rgba(theme.top, 0.25 + r() * 0.35);
      for (let k = 0; k < 4; k++) g.fillRect(cx + (r() - 0.5) * 8, cy + (r() - 0.5) * 8, 1 + r() * 2, 1 + r() * 2);
    }
    g.strokeStyle = 'rgba(0,0,0,0.25)';   // a dark rim, so the tops read as blocks
    g.lineWidth = 3;
    g.strokeRect(0, 0, n, n);
  });
}

export const glowTex = canvasTexture(64, 64, (g, n) => {
  const grad = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.2, 'rgba(255,255,255,0.55)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.12)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, n, n);
});
glowTex.wrapS = glowTex.wrapT = THREE.ClampToEdgeWrapping;

export const beamTex = canvasTexture(4, 128, (g, w, h) => {
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.6, 'rgba(255,255,255,0.12)');
  grad.addColorStop(1, 'rgba(255,255,255,0.55)');
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
});
beamTex.wrapS = beamTex.wrapT = THREE.ClampToEdgeWrapping;

export const swirlTex = canvasTexture(256, 256, (g, n) => {
  const c = n / 2;
  const grad = g.createRadialGradient(c, c, 0, c, c, c);
  grad.addColorStop(0, 'rgba(255,255,255,0.95)');
  grad.addColorStop(0.35, 'rgba(160,240,255,0.6)');
  grad.addColorStop(1, 'rgba(40,160,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, n, n);
  g.strokeStyle = 'rgba(255,255,255,0.55)';
  g.lineWidth = 5;
  for (let arm = 0; arm < 3; arm++) {
    g.beginPath();
    for (let t = 0; t <= 1; t += 0.01) {
      const a = (arm * TAU) / 3 + t * 5, rr = t * c * 0.95;
      g.lineTo(c + Math.cos(a) * rr, c + Math.sin(a) * rr);
    }
    g.stroke();
  }
});
swirlTex.wrapS = swirlTex.wrapT = THREE.ClampToEdgeWrapping;

const markTex = (ch, color) => canvasTexture(64, 64, (g, n) => {
  g.fillStyle = color;
  g.beginPath();
  g.arc(n / 2, n / 2, n / 2 - 3, 0, TAU);
  g.fill();
  g.lineWidth = 4;
  g.strokeStyle = 'rgba(0,0,0,0.6)';
  g.stroke();
  g.fillStyle = '#1a1206';
  g.font = `900 ${Math.round(n * 0.62)}px system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(ch, n / 2, n / 2 + 3);
});
export const MARKS = { alert: markTex('!', '#ff5a4a'), search: markTex('?', '#ffd84a') };

// a soft sky for metal and glass to reflect
(function environment() {
  const tex = canvasTexture(256, 128, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#fff3dc');
    grad.addColorStop(0.45, '#9aa6c0');
    grad.addColorStop(0.55, '#4a4036');
    grad.addColorStop(1, '#1a1612');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,230,190,0.9)';
    for (let i = 0; i < 6; i++) {
      g.beginPath();
      g.arc(20 + i * 42, 30 + (i % 2) * 10, 7, 0, TAU);
      g.fill();
    }
  });
  tex.mapping = THREE.EquirectangularReflectionMapping;
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromEquirectangular(tex).texture;
  scene.environmentIntensity = 0.4;
  pm.dispose();
  tex.dispose();
})();
