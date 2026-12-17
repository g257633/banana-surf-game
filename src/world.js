// Banana Surf Game — clean glass / sky world renderer.
// Only two ingredients: a painted panoramic sky with soft clouds, and the
// glass structures that make up the route (ribbons, glass walls with circular
// holes, start/finish hoops). No 3D clouds, terrain, oceans or prop clutter.
import * as THREE from '../vendor/three.module.min.js';

const DEG = Math.PI / 180;
const TAU = Math.PI * 2;
const GLOW_LEFT = '#20e6ff';
const GLOW_RIGHT = '#ffb13d';

export const THEMES = {
  cove: {
    id: 'cove', seed: 11,
    skyTop: '#0a3fa8', skyMid: '#2f86e2', skyHorizon: '#8fd6ff', skyBottom: '#cdf1ff', skyGlow: '#ffedc2',
    sunColor: '#fff6d8', sunDir: [0.3, 0.42, 0.86],
    cloudWhite: '#ffffff', cloudShade: '#86b4df', cloudCover: 0.62, cloudStyle: 'classic', stars: 0,
    fogColor: '#8bcdf4', fogDensity: 0.000011,
    glassA: '#0c6fcf', glassB: '#3ebdf0', glassTint: '#075aa8', hoop: '#e3f8ff', wallTint: '#2f9fe0', side: '#054f8c',
    accent: '#1fc8f4', accent2: '#8fe04a',
    previewBack: 2500, previewSide: 1300, previewHeight: 860, previewTarget: 0.22, previewLift: 150,
  },
  reactor: {
    id: 'reactor', seed: 23,
    skyTop: '#045f86', skyMid: '#1aa2ba', skyHorizon: '#8ff0dc', skyBottom: '#d4fbf2', skyGlow: '#fff6c6',
    sunColor: '#fff9d4', sunDir: [0.32, 0.44, 0.84],
    cloudWhite: '#ffffff', cloudShade: '#78c4c1', cloudCover: 0.62, cloudStyle: 'tropical', stars: 0,
    fogColor: '#8de5d8', fogDensity: 0.000011,
    glassA: '#0a9a90', glassB: '#35cdc1', glassTint: '#067a73', hoop: '#d6faf3', wallTint: '#25ada3', side: '#055f5c',
    accent: '#17d2c0', accent2: '#ffd447',
    previewBack: 2500, previewSide: 1300, previewHeight: 860, previewTarget: 0.22, previewLift: 150,
  },
  orbital: {
    id: 'orbital', seed: 37,
    skyTop: '#2b379a', skyMid: '#6b6ce0', skyHorizon: '#ffb2d8', skyBottom: '#ffe3f1', skyGlow: '#ffe4c6',
    sunColor: '#fff2e0', sunDir: [0.28, 0.38, 0.88],
    cloudWhite: '#fff7fc', cloudShade: '#988cd6', cloudCover: 0.62, cloudStyle: 'dream', stars: 90,
    fogColor: '#dfb8e9', fogDensity: 0.000011,
    glassA: '#4a5bd8', glassB: '#9185f0', glassTint: '#3f45b8', hoop: '#ece5ff', wallTint: '#7078e8', side: '#2f3ca0',
    accent: '#ff7ac8', accent2: '#6ea8ff',
    previewBack: 2500, previewSide: 1300, previewHeight: 860, previewTarget: 0.22, previewLift: 150,
  },
  cirrus: {
    id: 'cirrus', seed: 53,
    skyTop: '#0442ac', skyMid: '#2e7fe0', skyHorizon: '#a8e2ff', skyBottom: '#e0f5ff', skyGlow: '#ffffff',
    sunColor: '#ffffff', sunDir: [0.24, 0.5, 0.83],
    cloudWhite: '#ffffff', cloudShade: '#9cc2e6', cloudCover: 0.58, cloudStyle: 'cirrus', stars: 0,
    fogColor: '#a9d8f6', fogDensity: 0.000010,
    glassA: '#0c78d2', glassB: '#3fb4f0', glassTint: '#075fae', hoop: '#dcf4ff', wallTint: '#2b9adf', side: '#075096',
    accent: '#58b8ff', accent2: '#9fe6ff',
    previewBack: 2500, previewSide: 1300, previewHeight: 860, previewTarget: 0.22, previewLift: 150,
  },
  zenith: {
    id: 'zenith', seed: 71,
    skyTop: '#152f78', skyMid: '#3c52b6', skyHorizon: '#ffac6c', skyBottom: '#ffe0c2', skyGlow: '#ffcf7a',
    sunColor: '#fff0c0', sunDir: [0.3, 0.24, 0.9],
    cloudWhite: '#fff2dc', cloudShade: '#a86a8a', cloudCover: 0.62, cloudStyle: 'sunset', stars: 70,
    fogColor: '#f0b48e', fogDensity: 0.000010,
    glassA: '#d0742c', glassB: '#f2a85c', glassTint: '#b65a18', hoop: '#fff0de', wallTint: '#dd8840', side: '#8e4512',
    accent: '#ffb347', accent2: '#ff7a8a',
    previewBack: 2500, previewSide: 1300, previewHeight: 860, previewTarget: 0.22, previewLift: 150,
  },
  glacier: {
    id: 'glacier', seed: 89,
    skyTop: '#083b86', skyMid: '#2e7fd6', skyHorizon: '#9fe6ff', skyBottom: '#e6fbff', skyGlow: '#fff2cf',
    sunColor: '#fff8e2', sunDir: [0.25, 0.4, 0.88],
    cloudWhite: '#ffffff', cloudShade: '#8fb8e0', cloudCover: 0.6, cloudStyle: 'classic', stars: 0,
    fogColor: '#9ad8f6', fogDensity: 0.000010,
    glassA: '#3a86d8', glassB: '#8fd6ff', glassTint: '#2565b8', hoop: '#e8fbff', wallTint: '#5aa6e8', side: '#1c4f9c',
    accent: '#63e0ff', accent2: '#d8f6ff',
    previewBack: 2500, previewSide: 1300, previewHeight: 860, previewTarget: 0.22, previewLift: 150,
  },
  sakura: {
    id: 'sakura', seed: 103,
    skyTop: '#4b3a98', skyMid: '#8a6fd8', skyHorizon: '#ffc4e0', skyBottom: '#ffeaf4', skyGlow: '#fff0d4',
    sunColor: '#fff2e4', sunDir: [0.3, 0.34, 0.89],
    cloudWhite: '#fff6fb', cloudShade: '#d68fbd', cloudCover: 0.64, cloudStyle: 'dream', stars: 50,
    fogColor: '#e9b6d9', fogDensity: 0.000010,
    glassA: '#a05fd6', glassB: '#f39ac7', glassTint: '#8546bd', hoop: '#fff2fa', wallTint: '#cc7fc4', side: '#5d3698',
    accent: '#ff8ac6', accent2: '#ffd7ef',
    previewBack: 2500, previewSide: 1300, previewHeight: 860, previewTarget: 0.22, previewLift: 150,
  },
  solar: {
    id: 'solar', seed: 113,
    skyTop: '#0a4fc0', skyMid: '#38a6ee', skyHorizon: '#c8f0ff', skyBottom: '#eefbff', skyGlow: '#fff4c2',
    sunColor: '#fff9e0', sunDir: [0.22, 0.62, 0.75],
    cloudWhite: '#ffffff', cloudShade: '#9dc6e8', cloudCover: 0.5, cloudStyle: 'cirrus', stars: 0,
    fogColor: '#a9dcf6', fogDensity: 0.000009,
    glassA: '#1688e0', glassB: '#ffd447', glassTint: '#0f6fc4', hoop: '#fff8d8', wallTint: '#3ea2e8', side: '#0c4e96',
    accent: '#ffd447', accent2: '#57c8ff',
    previewBack: 2500, previewSide: 1300, previewHeight: 860, previewTarget: 0.22, previewLift: 150,
  },
  violet: {
    id: 'violet', seed: 127,
    skyTop: '#241a6e', skyMid: '#5a3fc4', skyHorizon: '#c08cff', skyBottom: '#eedfff', skyGlow: '#ffd6f0',
    sunColor: '#fff0fa', sunDir: [0.3, 0.32, 0.9],
    cloudWhite: '#fbf4ff', cloudShade: '#8f7bd6', cloudCover: 0.64, cloudStyle: 'dream', stars: 110,
    fogColor: '#c7b2f2', fogDensity: 0.000010,
    glassA: '#6c4cd8', glassB: '#c18bff', glassTint: '#5235b8', hoop: '#f4eaff', wallTint: '#9278e8', side: '#37228f',
    accent: '#c18bff', accent2: '#ff8ee0',
    previewBack: 2500, previewSide: 1300, previewHeight: 860, previewTarget: 0.22, previewLift: 150,
  },
  mint: {
    id: 'mint', seed: 139,
    skyTop: '#045d68', skyMid: '#1aa899', skyHorizon: '#9bf5da', skyBottom: '#dcfff5', skyGlow: '#fff5c8',
    sunColor: '#fffbe0', sunDir: [0.3, 0.46, 0.84],
    cloudWhite: '#ffffff', cloudShade: '#7bc9be', cloudCover: 0.6, cloudStyle: 'tropical', stars: 0,
    fogColor: '#94e8d8', fogDensity: 0.000010,
    glassA: '#12a896', glassB: '#6cf0d4', glassTint: '#0a8679', hoop: '#e6fff8', wallTint: '#35c2ad', side: '#04615a',
    accent: '#4cf0cf', accent2: '#f7e26b',
    previewBack: 2500, previewSide: 1300, previewHeight: 860, previewTarget: 0.22, previewLift: 150,
  },
  ember: {
    id: 'ember', seed: 151,
    skyTop: '#3b1a4d', skyMid: '#a8336b', skyHorizon: '#ff9a4d', skyBottom: '#ffd8a8', skyGlow: '#ffc46b',
    sunColor: '#ffe2a8', sunDir: [0.3, 0.22, 0.92],
    cloudWhite: '#ffe5c4', cloudShade: '#8e3f66', cloudCover: 0.64, cloudStyle: 'sunset', stars: 40,
    fogColor: '#e89a6e', fogDensity: 0.000010,
    glassA: '#d45a2a', glassB: '#ffb05c', glassTint: '#a8401a', hoop: '#fff0dc', wallTint: '#e08048', side: '#7a2e14',
    accent: '#ff8b3d', accent2: '#ffd36b',
    previewBack: 2500, previewSide: 1300, previewHeight: 860, previewTarget: 0.22, previewLift: 150,
  },
  aurora: {
    id: 'aurora', seed: 163,
    skyTop: '#052d4e', skyMid: '#157c8c', skyHorizon: '#8ef0c8', skyBottom: '#d8f8f4', skyGlow: '#c8fff0',
    sunColor: '#f4fff6', sunDir: [0.28, 0.4, 0.86],
    cloudWhite: '#f4fffd', cloudShade: '#6f9fd8', cloudCover: 0.58, cloudStyle: 'dream', stars: 60,
    fogColor: '#9adfd8', fogDensity: 0.000009,
    glassA: '#0f9aa2', glassB: '#9a8cff', glassTint: '#0d7f8a', hoop: '#e8fffb', wallTint: '#4fbcd0', side: '#075f6a',
    accent: '#4cf0c8', accent2: '#9a8cff',
    previewBack: 2500, previewSide: 1300, previewHeight: 860, previewTarget: 0.22, previewLift: 150,
  },
  storm: {
    id: 'storm', seed: 179,
    skyTop: '#141b3d', skyMid: '#2e3f7a', skyHorizon: '#7b93c9', skyBottom: '#b9c6e0', skyGlow: '#ffe0b8',
    sunColor: '#fff0d0', sunDir: [0.25, 0.35, 0.9],
    cloudWhite: '#e8eefc', cloudShade: '#5a6a99', cloudCover: 0.78, cloudStyle: 'classic', stars: 20,
    fogColor: '#8397c4', fogDensity: 0.000011,
    glassA: '#395a9e', glassB: '#9ab8ff', glassTint: '#2b4684', hoop: '#e8eeff', wallTint: '#5f78b8', side: '#1e3160',
    accent: '#7fa8ff', accent2: '#ffd27a',
    previewBack: 2500, previewSide: 1300, previewHeight: 860, previewTarget: 0.22, previewLift: 150,
  },
  opal: {
    id: 'opal', seed: 191,
    skyTop: '#2a4da6', skyMid: '#7f8fe0', skyHorizon: '#ffd0c8', skyBottom: '#fff0e6', skyGlow: '#ffe8c8',
    sunColor: '#fff6e8', sunDir: [0.3, 0.36, 0.88],
    cloudWhite: '#fffaf6', cloudShade: '#b89bd8', cloudCover: 0.62, cloudStyle: 'dream', stars: 30,
    fogColor: '#e8c6e8', fogDensity: 0.000010,
    glassA: '#6a78d8', glassB: '#ffb38a', glassTint: '#4a5cc0', hoop: '#fff4ec', wallTint: '#9a8ce8', side: '#34429e',
    accent: '#ffb38a', accent2: '#a8a0ff',
    previewBack: 2500, previewSide: 1300, previewHeight: 860, previewTarget: 0.22, previewLift: 150,
  },
  cosmic: {
    id: 'cosmic', seed: 211,
    skyTop: '#080c2e', skyMid: '#1d2b6e', skyHorizon: '#9a7aff', skyBottom: '#d8c8ff', skyGlow: '#ffd28a',
    sunColor: '#ffe8c0', sunDir: [0.3, 0.2, 0.93],
    cloudWhite: '#e8e1ff', cloudShade: '#574a9a', cloudCover: 0.66, cloudStyle: 'dream', stars: 160,
    fogColor: '#7a7ad0', fogDensity: 0.000010,
    glassA: '#5c56d8', glassB: '#b68cff', glassTint: '#4638b8', hoop: '#f0e8ff', wallTint: '#7e70e0', side: '#31288a',
    accent: '#b68cff', accent2: '#7cf0ff',
    previewBack: 2500, previewSide: 1300, previewHeight: 860, previewTarget: 0.22, previewLift: 150,
  },
  midnight: {
    id: 'midnight', seed: 227,
    skyTop: '#03071c', skyMid: '#0b1840', skyHorizon: '#24407f', skyBottom: '#0d1b44', skyGlow: '#8fb8ff',
    sunColor: '#e2efff', sunDir: [0.26, 0.42, 0.87],
    cloudWhite: '#b9c9e8', cloudShade: '#25345c', cloudCover: 0.62, cloudStyle: 'classic', stars: 340,
    fogColor: '#16295e', fogDensity: 0.000012,
    glassA: '#1b4fd0', glassB: '#54c8ff', glassTint: '#2a66e8', hoop: '#d8ecff', wallTint: '#3a78e0', side: '#102c78',
    accent: '#7ed8ff', accent2: '#b9a8ff',
    previewBack: 2500, previewSide: 1300, previewHeight: 860, previewTarget: 0.22, previewLift: 150,
  },
  nebula: {
    id: 'nebula', seed: 239,
    skyTop: '#050318', skyMid: '#1a1048', skyHorizon: '#6a3fb8', skyBottom: '#1b1648', skyGlow: '#ff9ad8',
    sunColor: '#f2e4ff', sunDir: [0.28, 0.34, 0.9],
    cloudWhite: '#cdbff5', cloudShade: '#3f2d78', cloudCover: 0.6, cloudStyle: 'dream', stars: 460,
    fogColor: '#2a1f68', fogDensity: 0.000012,
    glassA: '#6a3de0', glassB: '#ff7ad0', glassTint: '#5a36c8', hoop: '#f0e4ff', wallTint: '#8a5ce8', side: '#2e1a8a',
    accent: '#ff8ad8', accent2: '#7cf0ff',
    previewBack: 2500, previewSide: 1300, previewHeight: 860, previewTarget: 0.22, previewLift: 150,
  },
  eclipse: {
    id: 'eclipse', seed: 251,
    skyTop: '#06060e', skyMid: '#1a1020', skyHorizon: '#7a2c24', skyBottom: '#241220', skyGlow: '#ff8a4a',
    sunColor: '#ffd0a0', sunDir: [0.3, 0.16, 0.94],
    cloudWhite: '#d8b8b8', cloudShade: '#3a1f2a', cloudCover: 0.66, cloudStyle: 'sunset', stars: 280,
    fogColor: '#3c1e2c', fogDensity: 0.000012,
    glassA: '#8a2c4a', glassB: '#ff9a4a', glassTint: '#c2542a', hoop: '#ffe6d0', wallTint: '#c85a38', side: '#3e1620',
    accent: '#ff9a4a', accent2: '#ff5a7a',
    previewBack: 2500, previewSide: 1300, previewHeight: 860, previewTarget: 0.22, previewLift: 150,
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// UTILITIES
// ─────────────────────────────────────────────────────────────────────────────
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function canvasTex(canvas, { aniso = 8 } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = aniso; tex.needsUpdate = true;
  return tex;
}
function norm(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
function stationAt(piece, fraction) {
  const st = piece.stations;
  const t = Math.max(0, Math.min(1, fraction)) * (st.length - 1);
  const i = Math.min(st.length - 2, Math.floor(t));
  const f = t - i;
  const a = st[i], b = st[i + 1];
  const lerp = (p, q) => p + (q - p) * f;
  return {
    x: lerp(a.x, b.x), y: lerp(a.y, b.y), z: lerp(a.z, b.z), h: a.h + (b.h - a.h) * f,
    L: [lerp(a.L[0], b.L[0]), lerp(a.L[1], b.L[1]), lerp(a.L[2], b.L[2])],
    R: [lerp(a.R[0], b.R[0]), lerp(a.R[1], b.R[1]), lerp(a.R[2], b.R[2])],
  };
}
function rrect(x, px, py, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  x.beginPath();
  x.moveTo(px + rr, py);
  x.arcTo(px + w, py, px + w, py + h, rr);
  x.arcTo(px + w, py + h, px, py + h, rr);
  x.arcTo(px, py + h, px, py, rr);
  x.arcTo(px, py, px + w, py, rr);
  x.closePath();
}

/** Tiny clean glass label (START / FINISH) for the hoops. */
function makeLabelTexture(text) {
  const W = 512, H = 160;
  const c = makeCanvas(W, H);
  const x = c.getContext('2d');
  x.clearRect(0, 0, W, H);
  x.fillStyle = 'rgba(10, 95, 150, 0.16)';
  rrect(x, 30, 38, 456, 100, 50); x.fill();
  const g = x.createLinearGradient(0, 24, 0, 136);
  g.addColorStop(0, 'rgba(255,255,255,0.96)'); g.addColorStop(0.55, 'rgba(225,247,255,0.92)'); g.addColorStop(1, 'rgba(190,235,252,0.92)');
  x.fillStyle = g;
  rrect(x, 26, 24, 460, 100, 50); x.fill();
  x.strokeStyle = 'rgba(255,255,255,0.98)'; x.lineWidth = 5;
  rrect(x, 28, 26, 456, 96, 48); x.stroke();
  x.fillStyle = '#0a4c7a'; x.textAlign = 'center'; x.textBaseline = 'middle';
  try { x.letterSpacing = '10px'; } catch (_) { /* noop */ }
  x.font = '600 64px "Fredoka", "Nunito", sans-serif';
  x.fillText(text, 260, 77);
  return canvasTex(c, { aniso: 8 });
}

// ─────────────────────────────────────────────────────────────────────────────
// SKY — a painted equirectangular panorama (gradient, sun wash, stars,
// layered painterly cumulus & cirrus) sampled by a cheap analytic-sun shader.
// ─────────────────────────────────────────────────────────────────────────────
const SKY_W = 1536, SKY_H = 768, SKY_PX = SKY_W / 360; // pixels per degree at horizon
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function hexRgb(hex) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function cssA(hex, a) { const [r, g, b] = hexRgb(hex); return `rgba(${r},${g},${b},${a})`; }
function mixHex(a, b, t) {
  const A = hexRgb(a), B = hexRgb(b);
  return '#' + [0, 1, 2].map((i) => Math.round(A[i] + (B[i] - A[i]) * t).toString(16).padStart(2, '0')).join('');
}
function softEllipse(g, W, cx, cy, rx, ry, stops) {
  const draw = (x) => {
    g.save();
    g.translate(x, cy);
    g.scale(rx, ry);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    for (const [p, col] of stops) gr.addColorStop(p, col);
    g.fillStyle = gr;
    g.beginPath(); g.arc(0, 0, 1, 0, TAU); g.fill();
    g.restore();
  };
  draw(cx);
  if (cx - rx < 0) draw(cx + W);
  if (cx + rx > W) draw(cx - W);
}
function paintCumulus(g, W, cx, cy, span, aspect, puffs, rnd, pal, litDx, opts = {}) {
  // A cohesive cotton cumulus: solid soft-edged puffs (not blurry spots) so
  // overlapping lobes fuse into one bright silhouette with a cool underside,
  // a softly shaded body and a sun-side white crown.
  const list = [];
  for (let i = 0; i < puffs; i++) {
    const t = puffs > 1 ? i / (puffs - 1) : 0.5;
    const bx = t * 2 - 1;
    const dome = Math.sqrt(Math.max(0, 1 - bx * bx));
    list.push({
      px: bx * span * (0.72 + rnd() * 0.2),
      py: -span * aspect * (0.1 + dome * (0.38 + rnd() * 0.42)),
      pr: span * (0.28 + 0.16 * dome + rnd() * 0.08) * (0.9 + 0.2 * aspect),
    });
  }
  for (let i = 0; i < 2; i++) {
    list.push({ px: (rnd() * 2 - 1) * span * 0.55, py: span * aspect * rnd() * 0.1, pr: span * (0.26 + rnd() * 0.1) });
  }
  const a = opts.alpha ?? 1;
  const flat = (col, alpha, edge = 0.82, fade = 0.95) => [
    [0, cssA(col, alpha)], [edge, cssA(col, alpha)], [fade, cssA(col, alpha * 0.5)], [1, cssA(col, 0)],
  ];
  // cool underside / base shading
  for (const p of list) {
    softEllipse(g, W, cx + p.px - litDx * p.pr * 0.06, cy + p.py + p.pr * 0.2, p.pr * 1.02, p.pr * 0.86, flat(pal.shade, 0.78 * a, 0.76, 0.93));
  }
  // body silhouette
  for (const p of list) {
    softEllipse(g, W, cx + p.px, cy + p.py, p.pr, p.pr * 0.92, flat(pal.body, 0.95 * a, 0.8, 0.94));
  }
  // sun-side crown + rim
  for (const p of list) {
    softEllipse(g, W, cx + p.px + litDx * p.pr * 0.13, cy + p.py - p.pr * 0.16, p.pr * 0.86, p.pr * 0.8, flat(pal.white, 0.96 * a, 0.74, 0.92));
    if (opts.rim) {
      softEllipse(g, W, cx + p.px + litDx * p.pr * 0.3, cy + p.py - p.pr * 0.32, p.pr * 0.46, p.pr * 0.38, [
        [0, cssA(opts.rim, 0.5 * a)], [0.55, cssA(opts.rim, 0.32 * a)], [0.85, cssA(opts.rim, 0.08 * a)], [1, cssA(opts.rim, 0)],
      ]);
    }
  }
}
function angularDeg(lonA, elA, lonB, elB) {
  const dLon = Math.atan2(Math.sin(lonA - lonB), Math.cos(lonA - lonB));
  const a = Math.sin(elA), b = Math.sin(elB);
  const cosd = Math.max(-1, Math.min(1, a * b + Math.cos(elA) * Math.cos(elB) * Math.cos(dLon)));
  return Math.acos(cosd) * 180 / Math.PI;
}
function paintSkyTexture(theme) {
  const W = SKY_W, H = SKY_H;
  const c = makeCanvas(W, H);
  const g = c.getContext('2d');
  const rnd = rng(theme.seed * 131 + 17);
  const sun = norm(theme.sunDir);
  const sunLon = Math.atan2(sun[2], -sun[0]);
  const sunEl = Math.asin(clamp(sun[1], -1, 1));
  const sunX = (0.5 + sunLon / TAU) * W;
  const sunY = (0.5 - sunEl / Math.PI) * H;
  const horizonY = H * 0.5;
  const style = theme.cloudStyle || 'classic';
  const sunElDeg = (sunEl * 180) / Math.PI;
  const keepClear = (lon, elDeg, minDeg) => angularDeg(lon, (elDeg * Math.PI) / 180, sunLon, sunEl) < minDeg;
  const cover = clamp(theme.cloudCover ?? 0.62, 0, 1);
  const top = theme.skyTop, mid = theme.skyMid || mixHex(theme.skyTop, theme.skyHorizon, 0.55);
  const hor = theme.skyHorizon, bot = theme.skyBottom, glow = theme.skyGlow || '#ffffff';

  // ── Base vertical gradient ────────────────────────────────────────────────
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0.0, top);
  grad.addColorStop(0.13, mixHex(top, mid, 0.55));
  grad.addColorStop(0.29, mid);
  grad.addColorStop(0.415, mixHex(mid, hor, 0.72));
  grad.addColorStop(0.492, hor);
  grad.addColorStop(0.524, mixHex(hor, glow, 0.22));
  grad.addColorStop(0.61, mixHex(hor, bot, 0.7));
  grad.addColorStop(0.76, bot);
  grad.addColorStop(1.0, mixHex(bot, mid, 0.1));
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);

  // ── Stars (dusk / dream themes), tucked behind the clouds ─────────────────
  const starCount = theme.stars || 0;
  if (starCount > 0) {
    for (let i = 0; i < starCount; i++) {
      const lon = -Math.PI + rnd() * TAU;
      const el = 0.34 + Math.pow(rnd(), 0.85) * 1.22; // 19°..89°
      const sx = (0.5 + lon / TAU) * W;
      const sy = (0.5 - el / Math.PI) * H;
      const r = 0.55 + Math.pow(rnd(), 2.4) * 1.6;
      const a = (0.22 + rnd() * 0.6) * (0.35 + 0.65 * (el - 0.34) / 1.22);
      softEllipse(g, W, sx, sy, r * 2.2, r * 2.2, [
        [0, `rgba(255,252,240,${a})`], [0.35, `rgba(255,250,236,${a * 0.5})`], [1, 'rgba(255,250,236,0)'],
      ]);
      if (r > 1.55) {
        softEllipse(g, W, sx, sy, r * 6, r * 1.3, [[0, `rgba(255,252,240,${a * 0.35})`], [1, 'rgba(255,252,240,0)']]);
        softEllipse(g, W, sx, sy, r * 1.3, r * 6, [[0, `rgba(255,252,240,${a * 0.35})`], [1, 'rgba(255,252,240,0)']]);
      }
    }
  }

  // ── Soft 22° sun halo (dream & high-altitude themes) ──────────────────────
  if (style === 'dream' || style === 'cirrus') {
    softEllipse(g, W, sunX, sunY, SKY_PX * 24, SKY_PX * 24, [
      [0.0, cssA(glow, 0)], [0.7, cssA(glow, 0)], [0.82, cssA(glow, 0.09)],
      [0.875, cssA(glow, style === 'dream' ? 0.18 : 0.12)], [0.94, cssA(glow, 0)], [1, cssA(glow, 0)],
    ]);
  }

  // ── Soft cloud-sea mottling far below the horizon ─────────────────────────
  const seaLight = mixHex(bot, '#ffffff', 0.58);
  const seaDim = mixHex(bot, hor, 0.5);
  for (let i = 0; i < 20; i++) {
    const cx = rnd() * W;
    const cy = horizonY + 20 + Math.pow(rnd(), 1.1) * (H * 0.44);
    const rx = 140 + rnd() * 340;
    const ry = 16 + rnd() * 48;
    const col = rnd() > 0.35 ? seaLight : seaDim;
    softEllipse(g, W, cx, cy, rx, ry, [
      [0, cssA(col, 0.055 + rnd() * 0.07)], [0.55, cssA(col, 0.03)], [1, cssA(col, 0)],
    ]);
  }

  // ── Horizon sun wash ───────────────────────────────────────────────────────
  softEllipse(g, W, sunX, horizonY + 4, W * 0.26, H * 0.07, [
    [0, cssA(glow, 0.28)], [0.4, cssA(glow, 0.12)], [1, cssA(glow, 0)],
  ]);

  const presets = {
    classic: { horizon: 24, mid: 17, high: 5, cirrus: 15, horizonSpan: [44, 96] },
    tropical: { horizon: 20, mid: 18, high: 6, cirrus: 9, horizonSpan: [46, 100] },
    dream: { horizon: 22, mid: 20, high: 8, cirrus: 22, horizonSpan: [42, 92] },
    cirrus: { horizon: 10, mid: 8, high: 4, cirrus: 44, horizonSpan: [44, 96] },
    sunset: { horizon: 26, mid: 16, high: 4, cirrus: 17, horizonSpan: [52, 120] },
  };
  const pre = presets[style] || presets.classic;

  // ── Distant horizon cumulus bank (hazy, large, overlapping) ────────────────
  const hCount = Math.max(3, Math.round(pre.horizon * (0.7 + 0.6 * cover)));
  for (let i = 0; i < hCount; i++) {
    let lon = -Math.PI + ((i + rnd() * 0.85) / hCount) * TAU;
    const span = pre.horizonSpan[0] + rnd() * (pre.horizonSpan[1] - pre.horizonSpan[0]);
    const aspect = 0.26 + rnd() * 0.15;
    const cy = horizonY - span * aspect * (0.35 + rnd() * 0.5) - 2;
    const bankEl = ((horizonY - cy) / H) * 180;
    if (keepClear(lon, bankEl, 5)) lon += 0.3;
    const cx = (0.5 + lon / TAU) * W;
    const dLon = Math.atan2(Math.sin(sunLon - lon), Math.cos(sunLon - lon));
    const litDx = dLon >= 0 ? 1 : -1;
    const nearSun = Math.abs(dLon) < 0.85;
    const pal = {
      white: mixHex(theme.cloudWhite, hor, 0.2),
      body: mixHex(theme.cloudWhite, theme.cloudShade, 0.38),
      shade: mixHex(theme.cloudShade, hor, 0.4),
    };
    paintCumulus(g, W, cx, cy, span, aspect, 5 + Math.floor(rnd() * 3), rnd, pal, litDx, {
      alpha: 0.66 + rnd() * 0.16,
      rim: nearSun ? mixHex(glow, '#ffffff', 0.35) : null,
    });
  }

  // ── Mid-sky fair-weather cumulus ──────────────────────────────────────────
  if (pre.mid > 0) {
    const mCount = Math.max(2, Math.round(pre.mid * (0.65 + 0.7 * cover)));
    for (let i = 0; i < mCount; i++) {
      let lon = -Math.PI + ((i + rnd() * 0.85) / mCount) * TAU;
      const span = 17 + Math.pow(rnd(), 1.75) * 34;
      const aspect = 0.42 + rnd() * 0.22;
      const minEl = (span * aspect * 180) / H + 8;
      const elDeg = minEl + Math.pow(rnd(), 1.2) * Math.max(4, 44 - minEl);
      if (keepClear(lon, elDeg, 10)) lon += 0.42;
      const cx = (0.5 + lon / TAU) * W;
      const cy = horizonY - (elDeg / 180) * H;
      const dLon = Math.atan2(Math.sin(sunLon - lon), Math.cos(sunLon - lon));
      const litDx = dLon >= 0 ? 1 : -1;
      const nearSun = Math.abs(dLon) < 0.7;
      const pal = {
        white: nearSun ? mixHex(theme.cloudWhite, glow, 0.18) : theme.cloudWhite,
        body: mixHex(theme.cloudWhite, theme.cloudShade, 0.24),
        shade: theme.cloudShade,
      };
      paintCumulus(g, W, cx, cy, span, aspect, 5 + Math.floor(rnd() * 4), rnd, pal, litDx, {
        alpha: 0.88,
        rim: nearSun || style === 'sunset' ? mixHex(glow, '#ffffff', 0.3) : null,
      });
    }
  }

  // ── High, small drifting puffs ────────────────────────────────────────────
  if (pre.high > 0) {
    const hHigh = Math.max(1, Math.round(pre.high * (0.6 + 0.8 * cover)));
    for (let i = 0; i < hHigh; i++) {
      let lon = -Math.PI + rnd() * TAU;
      const span = 9 + rnd() * 15;
      const aspect = 0.5 + rnd() * 0.25;
      const elDeg = 46 + rnd() * 22;
      if (keepClear(lon, elDeg, 8)) lon += 0.5;
      const cx = (0.5 + lon / TAU) * W;
      const cy = horizonY - (elDeg / 180) * H;
      const pal = {
        white: theme.cloudWhite,
        body: mixHex(theme.cloudWhite, theme.cloudShade, 0.42),
        shade: mixHex(theme.cloudShade, mid, 0.3),
      };
      paintCumulus(g, W, cx, cy, span, aspect, 4 + Math.floor(rnd() * 2), rnd, pal, rnd() > 0.5 ? 1 : -1, {
        alpha: 0.55 + rnd() * 0.22,
      });
    }
  }

  // ── Feathery cirrus streaks high in the sky ───────────────────────────────
  const cCount = Math.max(0, Math.round(pre.cirrus * (0.6 + 0.8 * cover)));
  const cirrusWhite = mixHex(theme.cloudWhite, glow, style === 'sunset' ? 0.35 : 0.12);
  for (let i = 0; i < cCount; i++) {
    let lon = -Math.PI + rnd() * TAU;
    const elDeg = 15 + Math.pow(rnd(), 0.9) * 52;
    if (keepClear(lon, elDeg, 4)) lon += 0.45;
    const cx = (0.5 + lon / TAU) * W;
    const cy = horizonY - (elDeg / 180) * H;
    const len = (style === 'cirrus' ? 120 : 60) + rnd() * (style === 'cirrus' ? 260 : 150);
    const thick = (style === 'cirrus' ? 5 : 5) + rnd() * (style === 'cirrus' ? 10 : 11);
    const tilt = (rnd() - 0.5) * 0.12;
    const n = 4 + Math.floor(rnd() * 3);
    const seg = len / n;
    const alpha = (style === 'cirrus' ? 0.16 : 0.1) + rnd() * 0.1;
    for (let k = 0; k < n; k++) {
      const t = k / (n - 1) - 0.5;
      const px = cx + t * len;
      const py = cy + t * len * tilt + Math.sin(t * 4.2 + i) * 3.5;
      const taper = Math.sin(Math.PI * ((k + 0.5) / n));
      softEllipse(g, W, px, py, seg * 0.95, thick * (0.45 + 0.55 * taper), [
        [0, cssA(cirrusWhite, alpha * taper)], [0.55, cssA(cirrusWhite, alpha * 0.55 * taper)], [1, cssA(cirrusWhite, 0)],
      ]);
    }
  }

  // ── Luminous sun wash over everything (silver lining on clouds) ───────────
  softEllipse(g, W, sunX, sunY, 150, 130, [
    [0, cssA(glow, 0.22)], [0.35, cssA(glow, 0.1)], [0.7, cssA(glow, 0.025)], [1, cssA(glow, 0)],
  ]);
  softEllipse(g, W, sunX, horizonY + 4, W * 0.22, H * 0.055, [
    [0, cssA(glow, 0.15)], [0.6, cssA(glow, 0.05)], [1, cssA(glow, 0)],
  ]);

  const tex = canvasTex(c, { aniso: 4 });
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.flipY = false;
  tex.needsUpdate = true;
  return tex;
}

const SKY_VERT = /* glsl */`
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 mv = viewMatrix * vec4(cameraPosition + position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_Position.z = gl_Position.w;
}
`;
const SKY_FRAG = /* glsl */`
precision highp float;
uniform sampler2D uMap;
uniform vec3 uSunColor;
uniform vec3 uGlow;
uniform vec3 uSunDir;
uniform float uTime;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float lon = atan(d.z, -d.x);
  float v = acos(clamp(d.y, -1.0, 1.0)) / 3.14159265359;
  vec2 uv = vec2(lon / 6.28318530718 + 0.5 + uTime * 0.00055, v);
  vec3 col = texture2D(uMap, uv).rgb;

  // analytic sun: crisp core, tight bloom, soft warm aureole
  vec3 sd = normalize(uSunDir);
  float sdot = clamp(dot(d, sd), 0.0, 1.0);
  float disc = smoothstep(0.99986, 0.99997, sdot);
  col = mix(col, vec3(1.0, 0.99, 0.95) * 1.06, disc * 0.96);
  col += uSunColor * pow(sdot, 900.0) * 0.6;
  col += uSunColor * pow(sdot, 70.0) * 0.14;
  col += uGlow * pow(sdot, 8.0) * 0.045;

  // dither to keep the big gradients band-free
  float dither = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  col += dither / 255.0;
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
`;

function buildSky(theme) {
  const mat = new THREE.ShaderMaterial({
    vertexShader: SKY_VERT, fragmentShader: SKY_FRAG,
    uniforms: {
      uMap: { value: paintSkyTexture(theme) },
      uSunColor: { value: new THREE.Color(theme.sunColor) },
      uGlow: { value: new THREE.Color(theme.skyGlow || '#ffffff') },
      uSunDir: { value: new THREE.Vector3(...norm(theme.sunDir)) },
      uTime: { value: 0 },
    },
    side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), mat);
  mesh.scale.setScalar(45000);
  mesh.frustumCulled = false;
  mesh.renderOrder = -100;
  return mesh;
}

// ─────────────────────────────────────────────────────────────────────────────
// GLASS TOP SHADER (opaque, glassy sheen, fresnel and slow liquid light)
// ─────────────────────────────────────────────────────────────────────────────
const GLASS_VERT = /* glsl */`
varying vec3 vNw;
varying vec3 vW;
varying vec2 vUv;
void main() {
  vNw = normalize(mat3(modelMatrix) * normal);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vUv = uv;
  vW = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;
const GLASS_FRAG = /* glsl */`
precision highp float;
uniform float uTime;
uniform vec3 uTintA;
uniform vec3 uTintB;
uniform vec3 uSkyTop;
uniform vec3 uSkyHorizon;
uniform vec3 uSunColor;
uniform vec3 uSunDir;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uKind;
varying vec3 vNw;
varying vec3 vW;
varying vec2 vUv;
void main() {
  vec3 n = normalize(vNw);
  // Flip the normal on back faces so the underside of every glass ribbon is
  // shaded and textured from both sides (no invisible backside).
  if (!gl_FrontFacing) n = -n;
  vec3 v = normalize(cameraPosition - vW);
  float ndv = clamp(dot(n, v), 0.0, 1.0);
  float fres = pow(1.0 - ndv, 2.3);

  // slow liquid-light flow through the glass
  float flow = 0.5 + 0.5 * sin(vW.x * 0.0042 + vW.z * 0.0052 + vW.y * 0.008 + uTime * 0.2 + sin(vW.x * 0.0018 - uTime * 0.07) * 1.5);
  float sweep = smoothstep(0.78, 0.985, 0.5 + 0.5 * sin((vW.x * 0.7 + vW.z * 0.8) * 0.011 - vW.y * 0.021 - uTime * 0.3));
  float caustic = 0.5 + 0.5 * sin(vUv.y * 52.0 + sin(vUv.x * 3.2 + uTime * 0.45) * 2.6 + flow * 3.0);
  float causticBand = smoothstep(0.88, 1.0, caustic) * (0.2 + 0.5 * fres);

  float across = uKind > 0.5 ? vUv.x : 0.5 + 0.25 * sin(vUv.y * 6.0);
  vec3 body = mix(uTintA, uTintB, clamp(across * 0.7 + 0.3 * flow, 0.0, 1.0));
  body = mix(body, vec3(1.0), 0.17 + 0.18 * flow);

  // sky reflection + sun glint (analytic Fresnel mirror)
  vec3 r = reflect(-v, n);
  vec3 skyRefl = mix(uSkyHorizon, uSkyTop, pow(clamp(r.y, 0.0, 1.0), 0.5));
  skyRefl = mix(skyRefl, vec3(1.0), 0.18);
  float rsun = max(dot(r, normalize(uSunDir)), 0.0);
  skyRefl += uSunColor * (pow(rsun, 160.0) * 1.5 + pow(rsun, 10.0) * 0.28);
  vec3 hv = normalize(normalize(vec3(-0.34, 0.72, 0.6)) + v);
  float spec = pow(max(dot(n, hv), 0.0), 150.0);
  float specSoft = pow(max(dot(n, hv), 0.0), 22.0) * 0.16;

  // bright clean edge line across the width of a ribbon
  float edge = uKind > 0.5 ? smoothstep(0.055, 0.0, min(vUv.x, 1.0 - vUv.x)) : smoothstep(0.02, 0.0, min(vUv.y, 1.0 - vUv.y)) * 0.35;

  vec3 col = body * (0.68 + 0.2 * flow);
  col = mix(col, skyRefl, clamp(fres * 0.95 + 0.1, 0.0, 1.0));
  col += vec3(1.0) * (spec * 1.6 + specSoft + sweep * 0.34 + causticBand * 0.34);
  col = mix(col, vec3(1.0), edge * 0.58);

  // real alpha: clear in the middle, bright at glancing angles & highlights
  float alpha = 0.155 + 0.08 * flow + fres * 0.6 + sweep * 0.22 + spec * 1.35 + specSoft * 0.5 + edge * 0.62 + causticBand * 0.18;
  alpha = clamp(alpha, 0.0, 0.96);

  float dist = distance(cameraPosition, vW);
  float fog = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
  col = mix(col, uFogColor, clamp(fog * 0.55, 0.0, 0.8));
  alpha = mix(alpha, 0.62, clamp(fog * 0.55, 0.0, 0.65));

  gl_FragColor = vec4(col, alpha);
  #include <colorspace_fragment>
}
`;

// ─────────────────────────────────────────────────────────────────────────────
// COURSE GEOMETRY
// ─────────────────────────────────────────────────────────────────────────────
function buildTopGeometry(piece) {
  const st = piece.stations;
  const pos = [], uv = [], idx = [];
  let cum = 0;
  const isRamp = piece.slope > 0;
  for (let i = 0; i < st.length - 1; i++) {
    const a = st[i], b = st[i + 1];
    const segLen = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    const base = pos.length / 3;
    pos.push(...a.L, ...a.R, ...b.R, ...b.L);
    let v0, v1;
    if (isRamp) {
      v0 = cum / 1100; v1 = (cum + segLen) / 1100;
      uv.push(0, v0, 1, v0, 1, v1, 0, v1);
    } else {
      v0 = cum / 500; v1 = (cum + segLen) / 500;
      uv.push(0, v0, 1, v0, 1, v1, 0, v1);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    cum += segLen;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function buildSideGeometry(piece, thickness) {
  const st = piece.stations;
  const pos = [], idx = [];
  for (const key of ['L', 'R']) {
    for (let i = 0; i < st.length - 1; i++) {
      const a = st[i], b = st[i + 1];
      const a0 = a[key], b0 = b[key];
      const base = pos.length / 3;
      pos.push(a0[0], a0[1], a0[2], a0[0], a0[1] - thickness, a0[2], b0[0], b0[1] - thickness, b0[2], b0[0], b0[1], b0[2]);
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function buildEdgeStrip(piece, edge, { offset = 5, width = 8, lift = 1.6 } = {}) {
  const st = piece.stations;
  const pos = [], idx = [];
  for (let i = 0; i < st.length; i++) {
    const s = st[i];
    const e = edge === 'L' ? s.L : s.R;
    let ox = e[0] - s.x, oz = e[2] - s.z;
    const l = Math.hypot(ox, oz) || 1; ox /= l; oz /= l;
    const cx = e[0] + ox * offset, cz = e[2] + oz * offset, cy = e[1] + lift;
    const hw = width / 2;
    pos.push(cx - ox * hw, cy, cz - oz * hw, cx + ox * hw, cy, cz + oz * hw);
  }
  for (let i = 0; i < st.length - 1; i++) {
    const a = i * 2, b = (i + 1) * 2;
    idx.push(a, a + 1, b + 1, a, b + 1, b);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function makeGlassMaterial(theme, kind) {
  const isRamp = kind === 'ramp';
  return new THREE.ShaderMaterial({
    vertexShader: GLASS_VERT, fragmentShader: GLASS_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uTintA: { value: new THREE.Color(isRamp ? theme.glassA : theme.glassB) },
      uTintB: { value: new THREE.Color(isRamp ? theme.glassB : '#e8f8ff') },
      uSkyTop: { value: new THREE.Color(theme.skyTop) },
      uSkyHorizon: { value: new THREE.Color(theme.skyHorizon) },
      uSunColor: { value: new THREE.Color(theme.sunColor) },
      uSunDir: { value: new THREE.Vector3(...norm(theme.sunDir)) },
      uFogColor: { value: new THREE.Color(theme.fogColor) },
      uFogDensity: { value: theme.fogDensity },
      uKind: { value: isRamp ? 1 : 0 },
    },
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
  });
}

function buildCourse(map, theme, group, updaters) {
  const topRampMat = makeGlassMaterial(theme, 'ramp');
  const topFlatMat = makeGlassMaterial(theme, 'flat');
  const sideMat = new THREE.MeshPhongMaterial({
    color: theme.side, specular: '#ffffff', shininess: 120, emissive: theme.side, emissiveIntensity: 0.25,
    transparent: true, opacity: 0.52, depthWrite: false, side: THREE.DoubleSide,
  });
  updaters.push((dt, t) => {
    topRampMat.uniforms.uTime.value = t;
    topFlatMat.uniforms.uTime.value = t;
  });

  const edgeMat = (color, opacity) => new THREE.MeshBasicMaterial({
    color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false, toneMapped: false, fog: false,
  });
  const mats = {
    left: edgeMat(GLOW_LEFT, 1.0),
    right: edgeMat(GLOW_RIGHT, 1.0),
    white: edgeMat('#ffffff', 0.96),
    core: edgeMat('#ffffff', 0.95),
  };

  for (const piece of map.pieces) {
    const isRamp = piece.slope > 0;
    const thickness = piece.thickness ?? 24;
    const top = new THREE.Mesh(buildTopGeometry(piece), isRamp ? topRampMat : topFlatMat);
    top.renderOrder = 4;
    group.add(top);
    const sides = new THREE.Mesh(buildSideGeometry(piece, thickness), sideMat);
    sides.renderOrder = 3;
    group.add(sides);

    const addStrip = (edge, opts, mat, order = 10) => {
      const m = new THREE.Mesh(buildEdgeStrip(piece, edge, opts), mat);
      m.renderOrder = order;
      group.add(m);
    };
    if (isRamp) {
      const highEdge = piece.side === 'left' ? 'L' : 'R';
      const lowEdge = piece.side === 'left' ? 'R' : 'L';
      const mat = piece.side === 'left' ? mats.left : mats.right;
      addStrip(highEdge, { offset: 6, width: 17, lift: 2.8 }, mat, 12);
      addStrip(highEdge, { offset: 6, width: 5, lift: 3.3 }, mats.core, 13);
      addStrip(lowEdge, { offset: 5, width: 6, lift: 2.4 }, mats.white, 11);
    } else {
      addStrip('L', { offset: 5, width: 6, lift: 2.4 }, mats.white, 11);
      addStrip('R', { offset: 5, width: 6, lift: 2.4 }, mats.white, 11);
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// GLASS HOOPS (start / finish gates)
// ─────────────────────────────────────────────────────────────────────────────
function buildHoops(map, theme, group) {
  const labels = new Map();
  for (const zone of map.zones) {
    const piece = map.pieces[zone.pieceId];
    const isFinish = zone.kind === 'finish';
    const R = piece.width * 0.5 - 6;
    const tube = isFinish ? 15 : 12;
    const g = new THREE.Group();
    g.position.set(zone.x, zone.y, zone.z);
    g.rotation.y = Math.PI / 2 - zone.heading; // local +X = left, +Y = up, +Z = forward

    const hoopMat = new THREE.MeshPhongMaterial({
      color: isFinish ? '#ffffff' : theme.hoop, specular: '#ffffff', shininess: 110,
      emissive: isFinish ? theme.accent : theme.glassTint, emissiveIntensity: 0.22, transparent: true, opacity: 0.8, depthWrite: false,
    });
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(R, tube, 14, 72, Math.PI), hoopMat);
    hoop.renderOrder = 7;
    g.add(hoop);
    // thin accent inner hoop for a crisp glass highlight
    const inner = new THREE.Mesh(
      new THREE.TorusGeometry(R - 20, 3, 8, 72, Math.PI),
      new THREE.MeshBasicMaterial({ color: isFinish ? theme.accent : '#ffffff', transparent: true, opacity: 0.85, toneMapped: false, fog: false }),
    );
    inner.position.z = -2;
    inner.renderOrder = 8;
    g.add(inner);
    // feet where the hoop meets the deck
    for (const sx of [-1, 1]) {
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(tube + 5, tube + 9, 16, 16), new THREE.MeshPhongMaterial({ color: '#ffffff', specular: '#ffffff', shininess: 100 }));
      foot.position.set(sx * R, 4, 0); g.add(foot);
    }
    group.add(g);

    // label pill floating above the arch
    const text = isFinish ? 'FINISH' : 'START';
    if (!labels.has(text)) labels.set(text, makeLabelTexture(text));
    const signMat = new THREE.MeshBasicMaterial({ map: labels.get(text), transparent: true, side: THREE.DoubleSide, depthWrite: false, toneMapped: false, fog: false });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(360, 112), signMat);
    const fx = Math.cos(zone.heading), fz = Math.sin(zone.heading);
    sign.position.set(zone.x, zone.y + R + 66, zone.z);
    sign.rotation.y = Math.atan2(-fx, -fz);
    sign.renderOrder = 6;
    group.add(sign);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// GLASS WALLS WITH CIRCULAR HOLES
// ─────────────────────────────────────────────────────────────────────────────
function roundedRectShape(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

function buildWalls(map, theme, group) {
  const wallMat = new THREE.MeshPhongMaterial({
    color: theme.wallTint, specular: '#ffffff', shininess: 140, emissive: theme.glassTint, emissiveIntensity: 0.22,
    transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false, toneMapped: false,
  });
  const rimMat = new THREE.MeshPhongMaterial({
    color: '#ffffff', specular: '#ffffff', shininess: 130, emissive: theme.hoop, emissiveIntensity: 0.25, transparent: true, opacity: 0.96,
  });
  for (const w of map.walls) {
    const g = new THREE.Group();
    g.position.set(w.x, w.y, w.z);
    g.rotation.y = Math.PI / 2 - w.heading; // local +X = left, +Y = up, +Z = forward
    const thickness = w.halfT * 2;
    const outer = roundedRectShape(w.halfW * 2, w.halfH * 2, 120);
    const hole = new THREE.Path();
    hole.absarc(w.holeU, w.holeV, w.holeR, 0, TAU, true);
    outer.holes.push(hole);
    const geo = new THREE.ExtrudeGeometry(outer, { depth: thickness, bevelEnabled: true, bevelThickness: 3, bevelSize: 3, bevelSegments: 2, curveSegments: 40 });
    geo.translate(0, 0, -w.halfT);
    const pane = new THREE.Mesh(geo, wallMat);
    pane.renderOrder = 6;
    g.add(pane);
    // luminous circular rim around the hole (front + back)
    for (const z of [-w.halfT - 3, w.halfT + 3]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(w.holeR + 2, 8, 12, 72), rimMat);
      rim.position.set(w.holeU, w.holeV, z);
      rim.renderOrder = 9;
      g.add(rim);
    }
    // crisp outer frame
    const fw = w.halfW * 2, fh = w.halfH * 2, fr = 120;
    const pts = [];
    const addArc = (cx, cy, a0, a1) => {
      for (let k = 0; k <= 6; k++) {
        const a = a0 + (a1 - a0) * (k / 6);
        pts.push(new THREE.Vector3(cx + Math.cos(a) * fr, cy + Math.sin(a) * fr, 0));
      }
    };
    addArc(fw / 2 - fr, fh / 2 - fr, 0, Math.PI / 2);
    addArc(-fw / 2 + fr, fh / 2 - fr, Math.PI / 2, Math.PI);
    addArc(-fw / 2 + fr, -fh / 2 + fr, Math.PI, Math.PI * 1.5);
    addArc(fw / 2 - fr, -fh / 2 + fr, Math.PI * 1.5, TAU);
    const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
    const frame = new THREE.Mesh(new THREE.TubeGeometry(curve, 180, 10, 10, true), rimMat);
    g.add(frame);
    group.add(g);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// WORLD FACTORY
// ─────────────────────────────────────────────────────────────────────────────
export function createWorld(map, renderer) {
  const theme = THEMES[map.theme] || THEMES.cove;
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(theme.fogColor, theme.fogDensity);
  scene.background = new THREE.Color(theme.fogColor);

  const updaters = [];

  // Sky + light
  const sky = buildSky(theme);
  scene.add(sky);

  const hemi = new THREE.HemisphereLight('#eefaff', theme.cloudShade, 1.25);
  scene.add(hemi);
  const ambient = new THREE.AmbientLight('#eaf7ff', 0.32);
  scene.add(ambient);
  const sun = new THREE.DirectionalLight(theme.sunColor, 2.15);
  const sd = norm(theme.sunDir);
  const b = map.bounds;
  sun.position.set(b.cx + sd[0] * 5000, b.maxY + sd[1] * 5000, b.cz + sd[2] * 5000);
  scene.add(sun);

  // Glass route, hoops and ring walls
  const courseGroup = new THREE.Group();
  scene.add(courseGroup);
  buildCourse(map, theme, courseGroup, updaters);
  buildHoops(map, theme, courseGroup);
  buildWalls(map, theme, courseGroup);

  // ── Camera helpers ────────────────────────────────────────────────────────
  function getPreviewPose(elapsed, outPos, outTarget) {
    const ramp = map.pieces.find((p) => p.kind === 'ramp') || map.pieces[1] || map.pieces[0];
    const sway = Math.sin(elapsed * 0.055);
    const sway2 = Math.sin(elapsed * 0.09 + 1.1);
    const frac = (theme.previewTarget ?? 0.3) + sway * 0.035;
    const s = stationAt(ramp, frac);
    const h = s.h;
    const fx = Math.cos(h), fz = Math.sin(h);
    const lx = Math.sin(h), lz = -Math.cos(h);
    const sign = ramp.side === 'left' ? 1 : -1;
    const lowX = -lx * sign, lowZ = -lz * sign;
    const tx = s.x + fx * 120, ty = s.y + (theme.previewLift ?? 120), tz = s.z + fz * 120;
    const back = theme.previewBack + sway2 * 70;
    const side = theme.previewSide * (1 + sway * 0.12);
    const height = theme.previewHeight + Math.sin(elapsed * 0.08 + 0.4) * 30;
    outPos.set(tx - fx * back + lowX * side, ty + height, tz - fz * back + lowZ * side);
    outTarget.set(tx + fx * 900, ty + 200, tz + fz * 900);
  }

  function getFinishPose(elapsed, outPos, outTarget) {
    const z = map.zones[map.zones.length - 1];
    const piece = map.pieces[z.pieceId];
    const sign = piece.side === 'left' ? 1 : -1;
    const lx = Math.sin(z.heading), lz = -Math.cos(z.heading);
    const baseAng = Math.atan2(-lz * sign, -lx * sign);
    const ang = baseAng + 0.3 + elapsed * 0.04;
    const R = Math.min(piece.width * 1.65, 1500);
    outPos.set(z.x + Math.cos(ang) * R, z.y + 360 + Math.sin(elapsed * 0.3) * 16, z.z + Math.sin(ang) * R);
    outTarget.set(z.x, z.y + 160, z.z);
  }

  function update(dt, elapsed, camera) {
    sky.position.copy(camera.position);
    sky.material.uniforms.uTime.value = elapsed;
    for (const fn of updaters) fn(dt, elapsed, camera);
  }

  function dispose() {
    scene.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        const arr = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of arr) {
          if (m.map && m.map.isCanvasTexture) m.map.dispose();
          if (m.uniforms && m.uniforms.uMap && m.uniforms.uMap.value) m.uniforms.uMap.value.dispose();
          m.dispose();
        }
      }
    });
    scene.clear();
  }

  return { map, theme, scene, sky, sun, update, dispose, getPreviewPose, getFinishPose };
}

/** Holographic ghost silhouette for PB replays. */
export function createGhost(themeName = 'cove') {
  const theme = THEMES[themeName] || THEMES.cove;
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({
    color: '#8efff1', transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending,
    depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false,
  });
  const add = (geo, x, y, z, rz = 0, rx = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.rotation.z = rz; m.rotation.x = rx;
    group.add(m);
  };
  add(new THREE.CapsuleGeometry(10, 25, 5, 10), 0, 43, 0, 0.12);
  add(new THREE.SphereGeometry(8.5, 14, 10), 0, 72, 0);
  add(new THREE.CapsuleGeometry(4.2, 26, 4, 8), -6.5, 16, 2, 0.16);
  add(new THREE.CapsuleGeometry(4.2, 26, 4, 8), 6.5, 16, -2, -0.14);
  add(new THREE.CapsuleGeometry(3.4, 21, 4, 8), -15.5, 45, 0, -0.5);
  add(new THREE.CapsuleGeometry(3.4, 21, 4, 8), 15.5, 45, 0, 0.5);
  const ringMat = new THREE.MeshBasicMaterial({ color: theme.accent, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(24, 1.4, 6, 28), ringMat);
  ring.rotation.x = Math.PI / 2; ring.position.y = 2; group.add(ring);
  group.visible = false;
  group.traverse((o) => { o.renderOrder = 8; });
  return {
    group, ring,
    setVisible(v) { group.visible = v; },
    setPose(x, y, z, yaw) { group.position.set(x, y, z); group.rotation.y = yaw + Math.PI; },
    pulse(t) { ring.scale.setScalar(1 + Math.sin(t * 4) * 0.08); mat.opacity = 0.18 + Math.sin(t * 3) * 0.04; },
  };
}
