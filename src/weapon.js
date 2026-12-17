// Banana Surf Game — first-person viewmodel rendered in its own overlay scene.
// A hero-quality procedural banana floating by itself, lit by a custom sky
// environment map for real clearcoat reflections. Eight keyed tricks:
//   M1 twirl · Q peel/re-peel · E toss & catch · F balance
//   G backflip · C shimmy · X chop · R rocket
import * as THREE from '../vendor/three.module.min.js';

const TAU = Math.PI * 2;
const PEEL_ON = 0.24;            // peel composition switches on past this progress
const PEEL_OPEN_DUR = 1.45;      // seconds to fully peel
const PEEL_CLOSE_DUR = 1.05;     // seconds to re-peel
const smooth = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ── Sky environment cube (PMREM reflection source for clearcoat) ────────────
function makeEnvironmentCube() {
  const S = 128;
  const faces = [];
  const face = (draw) => {
    const c = document.createElement('canvas'); c.width = S; c.height = S;
    const x = c.getContext('2d'); draw(x, S); faces.push(c);
  };
  const baseSky = (x, S, sunX, sunY) => {
    const g = x.createLinearGradient(0, 0, 0, S);
    g.addColorStop(0, '#2f7fe0'); g.addColorStop(0.42, '#65b6f2'); g.addColorStop(0.58, '#c9ecff'); g.addColorStop(0.72, '#eef9ff'); g.addColorStop(1, '#f8fdff');
    x.fillStyle = g; x.fillRect(0, 0, S, S);
    const sg = x.createRadialGradient(sunX * S, sunY * S, 2, sunX * S, sunY * S, S * 0.5);
    sg.addColorStop(0, 'rgba(255,255,250,1)'); sg.addColorStop(0.16, 'rgba(255,250,225,0.95)'); sg.addColorStop(0.42, 'rgba(255,243,200,0.35)'); sg.addColorStop(1, 'rgba(255,240,200,0)');
    x.fillStyle = sg; x.fillRect(0, 0, S, S);
    // soft cloud puffs around the horizon
    x.fillStyle = 'rgba(255,255,255,0.75)';
    for (const [cx, cy, rx, ry] of [[0.72, 0.62, 0.22, 0.07], [0.2, 0.56, 0.18, 0.06], [0.85, 0.48, 0.14, 0.05], [0.45, 0.68, 0.26, 0.08]]) {
      x.beginPath(); x.ellipse(cx * S, cy * S, rx * S, ry * S, 0, 0, TAU); x.fill();
    }
  };
  face((x, S) => baseSky(x, S, 0.28, 0.32)); // +X
  face((x, S) => baseSky(x, S, 0.72, 0.28)); // -X
  face((x, S) => { // +Y (zenith)
    const g = x.createRadialGradient(S * 0.7, S * 0.26, 2, S * 0.55, S * 0.45, S * 0.8);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.22, '#fff2c2'); g.addColorStop(0.5, '#6cb8f2'); g.addColorStop(1, '#2a70d6');
    x.fillStyle = g; x.fillRect(0, 0, S, S);
  });
  face((x, S) => { // -Y (floor of clouds)
    const g = x.createLinearGradient(0, 0, S, S);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, '#e6f5ff'); g.addColorStop(1, '#c2e2f5');
    x.fillStyle = g; x.fillRect(0, 0, S, S);
    x.fillStyle = 'rgba(160,205,235,0.35)';
    for (const [cx, cy, r] of [[0.25, 0.3, 0.2], [0.72, 0.68, 0.26], [0.6, 0.2, 0.12]]) { x.beginPath(); x.arc(cx * S, cy * S, r * S, 0, TAU); x.fill(); }
  });
  face((x, S) => baseSky(x, S, 0.6, 0.3)); // +Z
  face((x, S) => baseSky(x, S, 0.38, 0.36)); // -Z
  const cube = new THREE.CubeTexture(faces);
  cube.colorSpace = THREE.SRGBColorSpace;
  cube.needsUpdate = true;
  return cube;
}

// ── Banana skin texture (per-pixel rich yellow gradient, 5 lobes, freckles) ──
const SKIN_STOPS = [
  [0.0, [82, 52, 22]], [0.028, [110, 72, 28]], [0.07, [196, 178, 44]], [0.13, [242, 208, 36]],
  [0.3, [252, 218, 42]], [0.52, [246, 194, 24]], [0.74, [252, 212, 42]], [0.86, [240, 198, 36]],
  [0.925, [184, 188, 46]], [0.968, [130, 142, 40]], [1.0, [100, 94, 34]],
];
function lerpStops(u) {
  for (let i = 0; i < SKIN_STOPS.length - 1; i++) {
    const a = SKIN_STOPS[i], b = SKIN_STOPS[i + 1];
    if (u <= b[0]) {
      const t = (u - a[0]) / (b[0] - a[0] || 1);
      return [a[1][0] + (b[1][0] - a[1][0]) * t, a[1][1] + (b[1][1] - a[1][1]) * t, a[1][2] + (b[1][2] - a[1][2]) * t];
    }
  }
  return SKIN_STOPS[SKIN_STOPS.length - 1][1];
}
function makeBananaTexture() {
  const W = 1024, H = 512;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  const img = x.createImageData(W, H);
  const d = img.data;
  const phase = 0.6; // must match geometry lobe phase
  let seed = 9137;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let py = 0; py < H; py++) {
    const v = py / H;
    const ridge = Math.cos(5 * TAU * v + phase);          // +1 on lobes, -1 in valleys
    const ridgeLine = Math.pow(clamp(ridge, 0, 1), 6.0);
    const valley = Math.pow(clamp(-ridge, 0, 1), 3.0);
    for (let px = 0; px < W; px++) {
      const u = px / W;
      let [r, g, b] = lerpStops(u);
      // baked micro shading: brighter ridges, warmer/darker valleys
      const shade = 1.0 + 0.075 * ridge - 0.17 * valley;
      r *= shade + 0.03 * ridgeLine;
      g *= shade - 0.02 * valley;
      b *= 1.0 - 0.08 * valley;
      // gentle waxy streaks around the circumference
      const streak = Math.sin(v * TAU * 9.0 + Math.sin(u * 19.0) * 1.2) * 0.5 + 0.5;
      const streakFade = Math.sin(Math.PI * clamp((u - 0.04) / 0.92, 0, 1));
      g += 6.0 * streak * streakFade * 0.5;
      b -= 5.0 * (1.0 - streak) * streakFade;
      // green shoulder near the stem & darker blossom end
      if (u > 0.86) { const k = smooth((u - 0.86) / 0.12); r = r * (1 - 0.1 * k); g = g * (1 + 0.015 * k); b = b * (1 + 0.2 * k); }
      // fine sugar noise
      const n = (hash2(px * 0.71, py * 0.71) - 0.5) * 7.0;
      r += n; g += n; b += n * 0.5;
      const i = (py * W + px) * 4;
      d[i] = clamp(r, 0, 255); d[i + 1] = clamp(g, 0, 255); d[i + 2] = clamp(b, 0, 255); d[i + 3] = 255;
    }
  }
  x.putImageData(img, 0, 0);
  // ridge highlight pencil lines
  for (let k = 0; k < 5; k++) {
    const vy = (((k - phase / TAU) / 5) % 1 + 1) % 1 * H;
    const grad = x.createLinearGradient(0, 0, W, 0);
    grad.addColorStop(0, 'rgba(255,255,220,0)'); grad.addColorStop(0.1, 'rgba(255,255,220,0.42)'); grad.addColorStop(0.85, 'rgba(255,255,220,0.34)'); grad.addColorStop(1, 'rgba(255,255,220,0)');
    x.strokeStyle = grad; x.lineWidth = 4.5; x.beginPath(); x.moveTo(0, vy); x.lineTo(W, vy); x.stroke();
  }
  // freckles / sugar spots (clusters near the ends and along the middle)
  for (let i = 0; i < 135; i++) {
    const u = 0.07 + rnd() * 0.84;
    const v = rnd();
    const edgeFade = Math.sin(Math.PI * clamp((u - 0.04) / 0.92, 0, 1));
    const size = 1.2 + rnd() * 3.2;
    x.fillStyle = rnd() > 0.3 ? `rgba(150,98,24,${(0.12 + rnd() * 0.3) * edgeFade})` : `rgba(255,248,190,${0.24 * edgeFade})`;
    x.beginPath(); x.ellipse(u * W, v * H, size * (1 + rnd()), size * (0.6 + rnd() * 0.6), rnd() * 3, 0, TAU); x.fill();
  }
  // a small natural bruise near the blossom shoulder
  const br = x.createRadialGradient(W * 0.085, H * 0.44, 0, W * 0.085, H * 0.44, W * 0.035);
  br.addColorStop(0, 'rgba(120,78,26,0.34)'); br.addColorStop(1, 'rgba(120,78,26,0)');
  x.fillStyle = br; x.fillRect(0, 0, W * 0.16, H);
  // blossom end dark radial fibres
  for (let i = 0; i < 14; i++) {
    const yy = (i / 14) * H;
    x.strokeStyle = 'rgba(50,30,12,0.5)'; x.lineWidth = 2 + rnd() * 2;
    x.beginPath(); x.moveTo(0, yy); x.lineTo(26 + rnd() * 22, yy + (rnd() - 0.5) * 14); x.stroke();
  }
  // stem-end dark fibres
  for (let i = 0; i < 12; i++) {
    const yy = (i / 12) * H;
    x.strokeStyle = 'rgba(60,58,22,0.42)'; x.lineWidth = 2 + rnd() * 2;
    x.beginPath(); x.moveTo(W, yy); x.lineTo(W - 22 - rnd() * 22, yy + (rnd() - 0.5) * 12); x.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 8;
  return tex;
}
function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function makeFleshTexture() {
  const W = 512, H = 256;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0, '#f5e9cd'); g.addColorStop(0.06, '#fffbf0'); g.addColorStop(0.5, '#fffef7'); g.addColorStop(0.93, '#fbf4e2'); g.addColorStop(1, '#ecdcba');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  // soft longitudinal fibres
  let seed = 311;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 160; i++) {
    const yy = rnd() * H; const xx = 30 + rnd() * (W - 60);
    x.strokeStyle = rnd() > 0.5 ? 'rgba(205,184,140,0.2)' : 'rgba(255,255,250,0.35)';
    x.lineWidth = 1 + rnd() * 2;
    x.beginPath(); x.moveTo(xx, yy); x.lineTo(xx + 30 + rnd() * 80, yy + (rnd() - 0.5) * 3); x.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeStickerTexture() {
  const S = 256;
  const c = document.createElement('canvas'); c.width = S; c.height = S;
  const x = c.getContext('2d');
  x.clearRect(0, 0, S, S);
  const g = x.createRadialGradient(90, 74, 10, 128, 128, 124);
  g.addColorStop(0, '#d5fbff'); g.addColorStop(0.36, '#48c2fa'); g.addColorStop(0.78, '#1685df'); g.addColorStop(1, '#0b5fb8');
  x.fillStyle = g; x.beginPath(); x.arc(128, 128, 116, 0, TAU); x.fill();
  x.strokeStyle = '#ffffff'; x.lineWidth = 15; x.stroke();
  x.strokeStyle = 'rgba(255,255,255,0.35)'; x.lineWidth = 4; x.beginPath(); x.arc(128, 128, 128, Math.PI * 1.05, Math.PI * 1.62); x.stroke();
  // glossy wave
  x.strokeStyle = '#ffffff'; x.lineWidth = 19; x.lineCap = 'round';
  x.beginPath(); x.moveTo(66, 142); x.quadraticCurveTo(96, 92, 128, 136); x.quadraticCurveTo(160, 180, 192, 124); x.stroke();
  x.fillStyle = 'rgba(255,255,255,0.82)'; x.beginPath(); x.arc(178, 76, 12, 0, TAU); x.fill();
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return tex;
}

// ── Banana curve & swept geometry ───────────────────────────────────────────
const BANANA = { p0: [-0.19, 0.0], p1: [0.5, 0.36], p2: [-0.02, 1.1], rMax: 0.098 };
function bez(t) {
  const u = 1 - t;
  return [u * u * BANANA.p0[0] + 2 * u * t * BANANA.p1[0] + t * t * BANANA.p2[0], u * u * BANANA.p0[1] + 2 * u * t * BANANA.p1[1] + t * t * BANANA.p2[1]];
}
function frameAt(t) {
  const [px, py] = bez(t);
  const [ax, ay] = bez(Math.max(0, t - 0.004));
  const [bx, by] = bez(Math.min(1, t + 0.004));
  let tx = bx - ax, ty = by - ay;
  const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
  return { px, py, tx, ty, nx: -ty, ny: tx };
}
function radiusAt(t) {
  return Math.max(0.012, BANANA.rMax * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(clamp(t, 0, 1), 0.94))), 0.43));
}
function makeBananaGeometry(radialScale = 1, tStart = 0, tEnd = 1, cutout = null) {
  const N = 72, M = 30;
  const pos = [], uv = [], idx = [];
  const i0 = Math.max(0, Math.floor(tStart * N));
  const i1 = Math.min(N, Math.ceil(tEnd * N));
  const rings = i1 - i0;
  for (let i = i0; i <= i1; i++) {
    const t = i / N;
    const fr = frameAt(t);
    const r = radiusAt(t) * radialScale;
    for (let k = 0; k < M; k++) {
      const phi = (k / M) * TAU;
      const lobe = 1.0 + 0.052 * Math.cos(5 * phi + 0.6);
      const cx = Math.cos(phi) * r * lobe, sz = Math.sin(phi) * r * 0.84 * lobe;
      pos.push(fr.px + fr.nx * cx, fr.py + fr.ny * cx, sz);
      uv.push(t, k / M);
    }
  }
  for (let i = 0; i < rings; i++) {
    const tm = (i0 + i + 0.5) / N;
    for (let k = 0; k < M; k++) {
      if (cutout && tm > cutout.t0 && tm < cutout.t1) {
        const ang = ((k + 0.5) / M) * TAU;
        let dAng = Math.abs(((ang - cutout.angle + Math.PI) % TAU + TAU) % TAU - Math.PI);
        if (dAng < cutout.halfAngle) continue;
      }
      const a = i * M + k, b = i * M + ((k + 1) % M);
      const c = (i + 1) * M + k, d = (i + 1) * M + ((k + 1) % M);
      idx.push(a, c, b, b, c, d);
    }
  }
  if (i0 === 0) {
    const startCap = pos.length / 3;
    pos.push(BANANA.p0[0], BANANA.p0[1], 0); uv.push(0.004, 0.5);
    for (let k = 0; k < M; k++) idx.push(startCap, ((k + 1) % M), k);
  }
  if (i1 === N) {
    const endCap = pos.length / 3;
    pos.push(BANANA.p2[0], BANANA.p2[1], 0); uv.push(0.996, 0.5);
    const off = rings * M;
    for (let k = 0; k < M; k++) idx.push(endCap, off + k, off + ((k + 1) % M));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** Tapered swept tube along 3D points (used for the curved stem and peels' ribs). */
function sweepTube(points, radii, segments = 14, radial = 10) {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(segments, false);
  const pos = [], idx = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const p = curve.getPointAt(t);
    const N = frames.normals[i], B = frames.binormals[i];
    const r = radii[0] + (radii[1] - radii[0]) * Math.pow(t, 0.8);
    for (let k = 0; k < radial; k++) {
      const a = (k / radial) * TAU;
      pos.push(p.x + N.x * Math.cos(a) * r + B.x * Math.sin(a) * r, p.y + N.y * Math.cos(a) * r + B.y * Math.sin(a) * r, p.z + N.z * Math.cos(a) * r + B.z * Math.sin(a) * r);
    }
  }
  for (let i = 0; i < segments; i++) for (let k = 0; k < radial; k++) {
    const a = i * radial + k, b = i * radial + ((k + 1) % radial), c = (i + 1) * radial + k, d = (i + 1) * radial + ((k + 1) % radial);
    idx.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx); geo.computeVertexNormals();
  return { geo, curve, frames };
}

/**
 * A yellow peel petal attached at the rim of the remaining bottom skin.
 * At rest it folds down over the outside of the bottom half of the banana;
 * jiggle physics bends it around its root without clipping into the skin.
 */
function makePeelStrip(angle) {
  const SEG = 12, COLS = 5;
  const tAnchor = 0.54, spanT = 0.43;
  const maxHalfAng = 0.43;
  const fa = frameAt(tAnchor);
  const cosA = Math.cos(angle), sinA = Math.sin(angle);
  let radial = [fa.nx * cosA, fa.ny * cosA, 0.84 * sinA];
  const rl = Math.hypot(...radial) || 1; radial = radial.map((v) => v / rl);
  let hinge = [-fa.nx * sinA, -fa.ny * sinA, 0.84 * cosA];
  const hl = Math.hypot(...hinge) || 1;
  hinge = hinge.map((v) => -v / hl); // positive rotation around this axis curls outward
  const rRoot = radiusAt(tAnchor) * 1.035 + 0.030;
  const anchor = [
    fa.px + fa.nx * cosA * rRoot,
    fa.py + fa.ny * cosA * rRoot,
    sinA * rRoot * 0.84,
  ];
  const outer = [], inner = [], uv = [], idx = [], sVals = [];
  for (let i = 0; i <= SEG; i++) {
    const s = i / SEG;
    const t = Math.max(0.05, tAnchor - s * spanT);
    const fr = frameAt(t);
    const rBase = radiusAt(t);
    const lift = 0.030 + 0.05 * Math.pow(s, 2.0);
    const halfAng = maxHalfAng * (1 - 0.5 * Math.pow(s, 1.5));
    for (let j = 0; j < COLS; j++) {
      const u = j / (COLS - 1) - 0.5; // -0.5 .. 0.5 across the strip
      const ang = angle + u * 2 * halfAng;
      const ea = [fr.nx, fr.ny, 0];
      const c = Math.cos(ang), sn = Math.sin(ang);
      const cup = 1 - 0.34 * (u * 2) * (u * 2);
      const rSurf = rBase * 1.035 + lift * cup;
      outer.push(fr.px + ea[0] * c * rSurf, fr.py + ea[1] * c * rSurf, sn * rSurf * 0.84);
      const rIn = rSurf - 0.006;
      inner.push(fr.px + ea[0] * c * rIn, fr.py + ea[1] * c * rIn, sn * rIn * 0.84);
      uv.push(t, ((ang / TAU) % 1 + 1) % 1);
      sVals.push(s);
    }
  }
  for (let i = 0; i < SEG; i++) {
    for (let j = 0; j < COLS - 1; j++) {
      const a = i * COLS + j, b = a + 1, c = (i + 1) * COLS + j, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const makeGeo = (arr) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(arr.slice(), 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv.slice(), 2));
    geo.setIndex(idx.slice());
    geo.computeVertexNormals();
    return geo;
  };
  return {
    outerGeo: makeGeo(outer), innerGeo: makeGeo(inner),
    restOuter: new Float32Array(outer), restInner: new Float32Array(inner),
    sVals: new Float32Array(sVals), anchor, hinge, radial,
    phase: angle * 1.9,
  };
}

export function createWeapon(renderer) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(46, 16 / 9, 0.05, 20);

  const envCube = makeEnvironmentCube();
  scene.environment = envCube;

  // Studio lights tuned for clearcoat + skin sparkle
  scene.add(new THREE.HemisphereLight('#fffdf2', '#86b9c9', 0.5));
  const key = new THREE.DirectionalLight('#fff0c8', 2.4);
  key.position.set(-1.7, 2.7, 2.3); scene.add(key);
  const rim = new THREE.DirectionalLight('#b4efff', 1.05);
  rim.position.set(2.3, 0.25, 1.2); scene.add(rim);
  const warm = new THREE.DirectionalLight('#ffb84a', 0.82);
  warm.position.set(-2.2, -1.0, 0.9); scene.add(warm);
  const sunSpot = new THREE.PointLight('#ffffff', 4.5, 6, 2);
  sunSpot.position.set(-0.7, 0.9, 1.4); scene.add(sunSpot);

  // ── Materials ─────────────────────────────────────────────────────────────
  const bananaTex = makeBananaTexture();
  const fleshTex = makeFleshTexture();

  const skinMat = new THREE.MeshPhysicalMaterial({
    map: bananaTex, color: '#fff0b4', roughness: 0.3, metalness: 0.0, clearcoat: 1.0, clearcoatRoughness: 0.11,
    sheen: 0.35, sheenRoughness: 0.55, sheenColor: new THREE.Color('#ffe27a'),
    specularIntensity: 1.0, envMap: envCube, envMapIntensity: 0.8, side: THREE.DoubleSide,
  });
  const fleshMat = new THREE.MeshPhysicalMaterial({
    map: fleshTex, roughness: 0.46, metalness: 0.0, clearcoat: 0.45, clearcoatRoughness: 0.28,
    sheen: 0.5, sheenRoughness: 0.45, sheenColor: new THREE.Color('#fff4c8'),
    envMap: envCube, envMapIntensity: 0.95,
  });
  const peelMat = new THREE.MeshPhysicalMaterial({
    map: bananaTex, color: '#fff0b4', roughness: 0.32, clearcoat: 0.9, clearcoatRoughness: 0.14,
    side: THREE.DoubleSide, envMap: envCube, envMapIntensity: 0.9,
    sheen: 0.3, sheenRoughness: 0.55, sheenColor: new THREE.Color('#ffe27a'),
  });
  const peelInnerMat = new THREE.MeshPhysicalMaterial({
    color: '#fff6df', roughness: 0.5, clearcoat: 0.25, clearcoatRoughness: 0.4, side: THREE.DoubleSide,
    envMap: envCube, envMapIntensity: 0.75,
  });
  const stemMat = new THREE.MeshPhysicalMaterial({ color: '#a4ad3e', roughness: 0.58, metalness: 0.0, clearcoat: 0.35, clearcoatRoughness: 0.5, envMap: envCube, envMapIntensity: 0.7 });
  const stemCutMat = new THREE.MeshPhysicalMaterial({ color: '#e6dc9a', roughness: 0.7, clearcoat: 0.1, envMap: envCube, envMapIntensity: 0.5 });
  const tipMat = new THREE.MeshPhysicalMaterial({ color: '#3a2614', roughness: 0.72, clearcoat: 0.25, clearcoatRoughness: 0.5, envMap: envCube, envMapIntensity: 0.5 });
  const tipTipMat = new THREE.MeshPhysicalMaterial({ color: '#1e140c', roughness: 0.8 });
  const dropletMat = new THREE.MeshPhysicalMaterial({ color: '#e9fbff', roughness: 0.02, metalness: 0.0, clearcoat: 1.0, clearcoatRoughness: 0.02, transparent: true, opacity: 0.34, envMap: envCube, envMapIntensity: 2.4, specularIntensity: 1.5, depthWrite: false });

  const stickerMat = new THREE.MeshPhysicalMaterial({
    map: makeStickerTexture(), transparent: true, roughness: 0.26, clearcoat: 0.9, clearcoatRoughness: 0.12,
    envMap: envCube, envMapIntensity: 1.0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });

  // ── Root & banana ─────────────────────────────────────────────────────────
  const root = new THREE.Group();
  scene.add(root);
  const basePos = new THREE.Vector3(0.46, -0.435, -1.25);
  const baseRot = new THREE.Euler(0.07, -0.3, 0.22, 'XYZ');
  root.position.copy(basePos);
  root.rotation.copy(baseRot);
  root.scale.setScalar(0.59);

  const banana = new THREE.Group();
  root.add(banana);

  const skin = new THREE.Mesh(makeBananaGeometry(1), skinMat);
  banana.add(skin);
  // Peeled state: the bottom half keeps its yellow peel skin; the top half
  // exposes the cream fruit; yellow peel petals fold down over the bottom.
  const PEEL_RIM_T = 0.54;
  const skinBottom = new THREE.Mesh(makeBananaGeometry(1, 0, PEEL_RIM_T + 0.006), skinMat);
  skinBottom.visible = false;
  banana.add(skinBottom);
  const flesh = new THREE.Mesh(makeBananaGeometry(0.972), fleshMat);
  flesh.visible = false;
  banana.add(flesh);

  // Blossom tip: dark multi-facet nub + tiny dried calyx petals
  const f0 = frameAt(0);
  const tipGroup = new THREE.Group();
  tipGroup.position.set(BANANA.p0[0] - f0.tx * 0.008, BANANA.p0[1] - f0.ty * 0.008, 0);
  tipGroup.rotation.z = Math.atan2(-f0.tx, f0.ty) + Math.PI;
  const tipCone = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.07, 8), tipMat);
  tipCone.position.y = -0.032; tipGroup.add(tipCone);
  const tipNub = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), tipTipMat);
  tipNub.position.y = -0.072; tipGroup.add(tipNub);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU;
    const petal = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.05, 4), tipMat);
    petal.position.set(Math.cos(a) * 0.024, 0.018, Math.sin(a) * 0.024);
    petal.rotation.z = -Math.cos(a) * 0.85; petal.rotation.x = Math.sin(a) * 0.85;
    tipGroup.add(petal);
  }
  banana.add(tipGroup);

  // Curved stem + cut end
  const e1 = frameAt(1);
  const s0 = new THREE.Vector3(BANANA.p2[0] - e1.tx * 0.02, BANANA.p2[1] - e1.ty * 0.02, 0);
  const s1 = new THREE.Vector3(BANANA.p2[0] + e1.tx * 0.075, BANANA.p2[1] + e1.ty * 0.075, 0.002);
  const s2 = new THREE.Vector3(BANANA.p2[0] + e1.tx * 0.145 + e1.nx * 0.018, BANANA.p2[1] + e1.ty * 0.145 + e1.ny * 0.018, 0.006);
  const s3 = new THREE.Vector3(BANANA.p2[0] + e1.tx * 0.2 + e1.nx * 0.052, BANANA.p2[1] + e1.ty * 0.2 + e1.ny * 0.052, 0.01);
  const stem = new THREE.Group();
  const stemSweep = sweepTube([s0, s1, s2, s3], [0.046, 0.028], 18, 12);
  const stemMesh = new THREE.Mesh(stemSweep.geo, stemMat);
  stem.add(stemMesh);
  // cut face at the very top
  const endPt = stemSweep.curve.getPointAt(1);
  const endTan = stemSweep.curve.getTangentAt(1);
  const cut = new THREE.Mesh(new THREE.CircleGeometry(0.027, 14), stemCutMat);
  cut.position.copy(endPt).addScaledVector(endTan, 0.002);
  cut.lookAt(endPt.clone().add(endTan));
  stem.add(cut);
  // green leafy collar where the stem meets the fruit
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.035, 14), stemMat);
  collar.position.set(BANANA.p2[0] + e1.tx * 0.012, BANANA.p2[1] + e1.ty * 0.012, 0);
  collar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(e1.tx, e1.ty, 0).normalize());
  stem.add(collar);
  banana.add(stem);

  // Dew droplets on the front face
  const dewDrops = [];
  const dropGeo = new THREE.SphereGeometry(1, 16, 12);
  for (const [t, along, size] of [[0.3, 0.022, 0.014], [0.4, -0.02, 0.009], [0.68, 0.026, 0.012], [0.77, -0.008, 0.015], [0.84, 0.018, 0.008]]) {
    const f = frameAt(t); const r = radiusAt(t);
    const drop = new THREE.Mesh(dropGeo, dropletMat);
    drop.position.set(f.px + f.nx * along, f.py + f.ny * along, r * 0.84 * Math.sqrt(Math.max(0.1, 1 - (along / r) * (along / r))));
    drop.scale.set(size, size * 1.28, size * 0.5);
    drop.rotation.z = -Math.atan2(f.ty, f.tx) + Math.PI / 2;
    drop.renderOrder = 9;
    banana.add(drop);
    dewDrops.push(drop);
  }

  // Blue wave sticker on the belly
  const fS = frameAt(0.53);
  const sticker = new THREE.Mesh(new THREE.CircleGeometry(0.043, 28), stickerMat);
  sticker.position.set(fS.px + fS.nx * 0.022, fS.py + fS.ny * 0.022, radiusAt(0.53) * 0.84 + 0.004);
  sticker.rotation.z = -Math.atan2(fS.ty, fS.tx) + Math.PI / 2;
  sticker.rotation.y = 0.1;
  sticker.renderOrder = 8;
  banana.add(sticker);

  // Peel petals around the peel line (six around the circumference)
  const peels = [];
  for (let k = 0; k < 6; k++) {
    const angle = Math.PI / 2 + (k / 6) * TAU;
    const strip = makePeelStrip(angle);
    const outerMesh = new THREE.Mesh(strip.outerGeo, peelMat);
    const innerMesh = new THREE.Mesh(strip.innerGeo, peelInnerMat);
    outerMesh.visible = false; innerMesh.visible = false;
    outerMesh.renderOrder = 7; innerMesh.renderOrder = 7;
    banana.add(outerMesh); banana.add(innerMesh);
    peels.push({
      outerMesh, innerMesh,
      restOuter: strip.restOuter, restInner: strip.restInner,
      sVals: strip.sVals, anchor: strip.anchor, hinge: strip.hinge, radial: strip.radial,
      phase: strip.phase,
      swing: 0, swingV: 0, sway: 0, swayV: 0, curl: 0, curlV: 0,
    });
  }

  // The banana floats on its own — no arm, hand or glove.
  const hand = new THREE.Group();
  root.add(hand);

  // ── Trick state ───────────────────────────────────────────────────────────
  const anim = {
    time: 0, bobPhase: 0, landKick: 0, swayX: 0, swayY: 0, roll: 0,
    twirl: 1, twirlDur: 0.48, toss: 1, tossDur: 0.95, balance: 1, balanceDur: 1.95,
    flip: 1, flipDur: 0.78, shimmy: 1, shimmyDur: 0.72, chop: 1, chopDur: 0.48,
    rocket: 1, rocketDur: 0.86,
    peeled: false, peel: 0, lastTrick: '',
    peelKick: 0, peelPrevSpeed: 0, peelPrevLandKick: 0, peelWasOn: false,
  };

  function cancelActive() {
    anim.twirl = 1; anim.toss = 1; anim.balance = 1;
    anim.flip = 1; anim.shimmy = 1; anim.chop = 1; anim.rocket = 1;
  }
  function triggerTrick(name) {
    if (name === 'peel') {
      anim.peeled = !anim.peeled; anim.lastTrick = 'peel';
      return anim;
    }
    // A new keyed trick interrupts the previous one so combos chain smoothly.
    anim.peelKick = Math.min(2.6, (anim.peelKick || 0) + 1.0);
    cancelActive();
    if (name === 'twirl' || name === 'slash') anim.twirl = 0;
    else if (name === 'toss') anim.toss = 0;
    else if (name === 'balance') anim.balance = 0;
    else if (name === 'flip') anim.flip = 0;
    else if (name === 'shimmy') anim.shimmy = 0;
    else if (name === 'chop') anim.chop = 0;
    else if (name === 'rocket') anim.rocket = 0;
    anim.lastTrick = name === 'slash' ? 'twirl' : name;
    return anim;
  }
  function triggerSlash() { return triggerTrick('twirl'); }
  function kickLand(strength = 1) { anim.landKick = Math.min(1.5, anim.landKick + strength); }

  function update(dt, state = {}) {
    anim.time += dt;
    const t = anim.time;
    const speed = state.speed ?? 0;
    const moveFactor = Math.min(1, speed / 700);
    const surfFactor = state.onRamp ? Math.min(1, speed / 900) : 0;

    anim.swayX += (clamp((state.deltaYaw ?? 0) * 2.6, -0.22, 0.22) - anim.swayX) * Math.min(1, dt * 14);
    anim.swayY += (clamp((state.deltaPitch ?? 0) * 2.6, -0.18, 0.18) - anim.swayY) * Math.min(1, dt * 14);
    anim.landKick = Math.max(0, anim.landKick - dt * 5.2);
    anim.roll += ((state.onRamp ? (state.strafe ?? 0) * -0.14 : (state.strafe ?? 0) * 0.025) - anim.roll) * Math.min(1, dt * 8);

    if (anim.twirl < 1) anim.twirl = Math.min(1, anim.twirl + dt / anim.twirlDur);
    if (anim.toss < 1) anim.toss = Math.min(1, anim.toss + dt / anim.tossDur);
    if (anim.balance < 1) anim.balance = Math.min(1, anim.balance + dt / anim.balanceDur);
    if (anim.flip < 1) anim.flip = Math.min(1, anim.flip + dt / anim.flipDur);
    if (anim.shimmy < 1) anim.shimmy = Math.min(1, anim.shimmy + dt / anim.shimmyDur);
    if (anim.chop < 1) anim.chop = Math.min(1, anim.chop + dt / anim.chopDur);
    if (anim.rocket < 1) anim.rocket = Math.min(1, anim.rocket + dt / anim.rocketDur);
    {
      const target = anim.peeled ? 1 : 0;
      const dur = anim.peeled ? PEEL_OPEN_DUR : PEEL_CLOSE_DUR;
      if (anim.peel < target) anim.peel = Math.min(target, anim.peel + dt / dur);
      else if (anim.peel > target) anim.peel = Math.max(target, anim.peel - dt / dur);
    }

    // Peel visuals: bottom half keeps its yellow skin, top exposes cream
    // flesh, and six peel petals fold down over the bottom with spring jiggle.
    const peeledNow = anim.peel > PEEL_ON;
    if (peeledNow !== anim.peelWasOn) {
      anim.peelWasOn = peeledNow;
      anim.peelKick = Math.min(2.8, (anim.peelKick || 0) + (peeledNow ? 1.5 : 0.9));
    }
    skin.visible = !peeledNow;
    skinBottom.visible = peeledNow;
    flesh.visible = peeledNow;
    sticker.visible = !peeledNow;
    for (const d of dewDrops) d.visible = !peeledNow;
    const sdt = Math.min(Math.max(dt, 0), 0.033);
    const speedDelta = speed - (anim.peelPrevSpeed ?? speed);
    anim.peelPrevSpeed = speed;
    const speedKick = clamp(speedDelta * 0.012, -2.4, 2.4);
    const landKickNow = anim.landKick;
    const landJump = Math.max(0, landKickNow - (anim.peelPrevLandKick ?? landKickNow));
    anim.peelPrevLandKick = landKickNow;
    const yawStep = clamp((state.deltaYaw ?? 0) * 0.3, -2.0, 2.0);
    const pitchStep = clamp((state.deltaPitch ?? 0) * 0.24, -1.6, 1.6);
    const trickKick = anim.peelKick || 0;
    anim.peelKick = Math.max(0, trickKick - dt * 6.0);
    const peelT = clamp((anim.peel - PEEL_ON) / (1 - PEEL_ON), 0, 1);
    const settle = 1 - smooth(peelT);
    for (const peel of peels) {
      peel.outerMesh.visible = peeledNow;
      peel.innerMesh.visible = peeledNow;
      if (!peeledNow) {
        peel.swing = peel.swingV = peel.sway = peel.swayV = peel.curl = peel.curlV = 0;
        continue;
      }
      const ph = peel.phase;
      const kick = (landJump * 2.8 + trickKick * 2.0 + speedKick * 1.2) * Math.cos(ph * 1.3 + 0.4);
      peel.swingV += kick + pitchStep * 0.55;
      peel.swayV += yawStep * 1.35 * (0.7 + 0.3 * Math.sin(ph)) - speedKick * 0.35 * Math.sin(ph * 2.0);
      peel.curlV += (trickKick * 2.2 + landJump * 2.4 + speedKick * 1.2) * Math.sin(ph * 1.7 + 0.8);
      const gustS = Math.sin(t * 2.3 + ph) * 5.0 + Math.sin(t * 3.7 + ph * 1.9) * 2.0;
      const gustY = Math.sin(t * 1.8 + ph * 1.7) * 3.8;
      peel.swingV += (-125 * peel.swing - 6.0 * peel.swingV + gustS) * sdt;
      peel.swing = clamp(peel.swing + peel.swingV * sdt, 0, 0.55);
      peel.swayV += (-95 * peel.sway - 5.5 * peel.swayV + gustY) * sdt;
      peel.sway = clamp(peel.sway + peel.swayV * sdt, -0.4, 0.4);
      peel.curlV += (-150 * peel.curl - 6.5 * peel.curlV) * sdt;
      peel.curl = clamp(peel.curl + peel.curlV * sdt, -0.15, 0.42);

      const A = peel.anchor, H = peel.hinge, R = peel.radial, sVals = peel.sVals;
      const applyJiggle = (mesh, rest) => {
        const arr = mesh.geometry.attributes.position.array;
        for (let j = 0, n = sVals.length; j < n; j++) {
          const sj = sVals[j];
          const aH = (peel.swing + settle * 0.42 + peel.curl * sj * 0.9) * Math.pow(sj, 1.15);
          const aR = (peel.sway * 0.8) * Math.pow(sj, 1.35);
          let vx = rest[j * 3] - A[0], vy = rest[j * 3 + 1] - A[1], vz = rest[j * 3 + 2] - A[2];
          if (aH !== 0) {
            const cH = Math.cos(aH), sH = Math.sin(aH);
            const dotH = H[0] * vx + H[1] * vy + H[2] * vz;
            const cx = H[1] * vz - H[2] * vy, cy = H[2] * vx - H[0] * vz, cz = H[0] * vy - H[1] * vx;
            vx = vx * cH + cx * sH + H[0] * dotH * (1 - cH);
            vy = vy * cH + cy * sH + H[1] * dotH * (1 - cH);
            vz = vz * cH + cz * sH + H[2] * dotH * (1 - cH);
          }
          if (aR !== 0) {
            const cR = Math.cos(aR), sR = Math.sin(aR);
            const dotR = R[0] * vx + R[1] * vy + R[2] * vz;
            const cx = R[1] * vz - R[2] * vy, cy = R[2] * vx - R[0] * vz, cz = R[0] * vy - R[1] * vx;
            vx = vx * cR + cx * sR + R[0] * dotR * (1 - cR);
            vy = vy * cR + cy * sR + R[1] * dotR * (1 - cR);
            vz = vz * cR + cz * sR + R[2] * dotR * (1 - cR);
          }
          arr[j * 3] = A[0] + vx; arr[j * 3 + 1] = A[1] + vy; arr[j * 3 + 2] = A[2] + vz;
        }
        mesh.geometry.attributes.position.needsUpdate = true;
        mesh.geometry.computeVertexNormals();
      };
      applyJiggle(peel.outerMesh, peel.restOuter);
      applyJiggle(peel.innerMesh, peel.restInner);
    }
    let peelSquash = 0;
    if (anim.peel > 0.02 && anim.peel < 0.98) peelSquash = Math.sin(anim.peel * Math.PI) * 0.026;

    const onGround = state.onGround ?? true;
    if (onGround && speed > 40) anim.bobPhase += dt * (4.4 + Math.min(speed, 700) * 0.006);
    const bobAmt = onGround ? moveFactor * (state.onRamp ? 0.3 : 1) : 0.18;
    const bobX = Math.sin(anim.bobPhase) * 0.014 * bobAmt;
    const bobY = Math.abs(Math.cos(anim.bobPhase)) * 0.016 * bobAmt;
    const breatheY = Math.sin(t * 1.5) * 0.005, breatheX = Math.sin(t * 0.8 + 0.6) * 0.004;
    const glideFlutter = state.onRamp ? Math.sin(t * 15.0) * 0.0035 * surfFactor : 0;
    // Levitation: the banana floats with a slow bob, drift and gentle tumble.
    const floatY = Math.sin(t * 1.25) * 0.026 + Math.sin(t * 0.67 + 1.0) * 0.012;
    const floatX = Math.sin(t * 0.85 + 0.5) * 0.018;
    const floatRx = Math.sin(t * 0.7 + 2.1) * 0.025;
    const floatRy = Math.sin(t * 0.55 + 1.4) * 0.055;
    const floatRz = Math.sin(t * 0.8 + 0.3) * 0.035;

    let rx = 0, ry = 0, rz = 0, px = 0, py = 0, pz = 0;
    let bx = 0, by = 0, bz = 0, brx = 0, bry = 0, brz = 0, bscale = 1;
    let handRoll = 0;
    let stretchY = 0;
    if (!peeledNow && anim.peeled) {
      const pre = clamp(anim.peel / PEEL_ON, 0, 1);
      stretchY += Math.sin(pre * Math.PI) * 0.045;
    }

    if (anim.balance < 1) {
      const p = anim.balance;
      const enter = smooth(p / 0.16) * (1 - smooth((p - 0.83) / 0.17));
      bx = -0.42 * enter; by = (0.3 + Math.sin(p * Math.PI) * 0.06) * enter; bz = -0.08 * enter;
      bry = enter * (2.2 + (p - 0.16) * 8.5);
      brz = -0.12 * enter + Math.sin(t * 6.4) * 0.2 * enter * (0.35 + 0.65 * Math.abs(Math.cos((p - 0.16) * Math.PI / 0.67)));
      brx = Math.sin(t * 4.7 + 0.6) * 0.07 * enter;
      py = 0.025 * enter; rz = 0.09 * enter; rx = -0.05 * enter;
      handRoll = 0.08 * enter;
    } else if (anim.toss < 1) {
      const p = anim.toss; const s = Math.sin(p * Math.PI);
      bx = -0.46 * s; by = 1.22 * Math.pow(s, 0.9); bz = -0.12 * s;
      brz = p * TAU * 2.0; brx = Math.sin(p * Math.PI) * 0.45; bry = Math.sin(p * Math.PI) * 0.7;
      rz = 0.12 * s; py = 0.08 * s;
      const catchDip = smooth((p - 0.82) / 0.12) * (1 - smooth((p - 0.92) / 0.08));
      py -= 0.075 * catchDip; px = -0.03 * s;
      handRoll = 0.06 * s;
    } else if (anim.twirl < 1) {
      const p = anim.twirl; const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
      const arc = Math.sin(p * Math.PI);
      ry = e * TAU; rz = -0.6 * arc; rx = -0.22 * arc; px = -0.18 * arc; py = 0.14 * arc; pz = 0.1 * arc;
      bscale = 1 + 0.06 * arc;
    } else if (anim.flip < 1) {
      // G — Backflip: a full forward somersault arc out in front of the camera.
      const p = anim.flip;
      const arc = Math.sin(p * Math.PI);
      const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      bx = -0.22 * arc; by = 0.64 * Math.pow(arc, 0.85); bz = -0.05 * arc;
      brx = e * TAU; bry = 0.22 * arc; brz = -0.24 * arc;
      rx = -0.05 * arc; py = 0.05 * arc; px = -0.04 * arc;
      bscale = 1 + 0.05 * arc;
      handRoll = 0.18 * arc;
      const catchDip = smooth((p - 0.86) / 0.14);
      py -= 0.06 * catchDip;
    } else if (anim.shimmy < 1) {
      // C — Shimmy: rapid side-to-side dance in mid-air.
      const p = anim.shimmy;
      const fade = smooth(Math.min(1, p / 0.12)) * (1 - smooth(Math.max(0, (p - 0.86) / 0.14)));
      const env = fade * Math.pow(Math.sin(Math.PI * Math.min(1, p / 0.96)), 0.6);
      const w = Math.sin(p * TAU * 2.5) * env;
      bx = 0.16 * w; by = 0.03 * Math.abs(w); brz = 0.74 * w;
      bry = 0.18 * Math.sin(p * TAU * 1.25);
      px = 0.05 * w; py = 0.03 * Math.abs(w); rz = 0.09 * w; rx = -0.04 * env;
      bscale = 1 + 0.03 * env;
      handRoll = 0.18 * w;
    } else if (anim.chop < 1) {
      // X — Chop: a fast diagonal slash across the screen with a scale pop.
      const p = anim.chop;
      const env = Math.sin(p * Math.PI);
      const e = 1 - Math.pow(1 - p, 3);
      bx = -0.38 * env; by = 0.25 * env; bz = 0.08 * e * env;
      brz = -1.15 * env; bry = -0.52 * env; brx = -0.36 * env;
      px = -0.16 * env; py = 0.06 * env; pz = 0.07 * env; rz = 0.12 * env;
      bscale = 1 + 0.12 * env;
      handRoll = -0.42 * env;
    } else if (anim.rocket < 1) {
      // R — Rocket: stretches tall, shakes, and barrel-rolls upward on a launch arc.
      const p = anim.rocket;
      const env = Math.pow(Math.sin(Math.PI * Math.min(1, p / 0.96)), 0.7);
      const lift = smooth(Math.min(1, p / 0.22)) * (1 - smooth(Math.max(0, (p - 0.78) / 0.22)));
      const e = 1 - Math.pow(1 - p, 2.2);
      const shake = Math.sin(p * TAU * 9) * 0.012 * env;
      bx = -0.16 * env + shake; by = 0.78 * lift; bz = -0.06 * env;
      brz = e * TAU * 1.5; brx = -0.12 * env; bry = 0.22 * env;
      rx = -0.14 * lift; px = -0.04 * env; py = 0.05 * lift; pz = 0.03 * env;
      bscale = 1 + 0.06 * env;
      stretchY = 0.24 * env;
      handRoll = 0.26 * env;
    }

    root.position.set(basePos.x + breatheX + floatX + bobX - anim.swayX * 0.45 + px, basePos.y + breatheY + floatY - bobY - anim.landKick * 0.055 + py + anim.swayY * 0.3 + glideFlutter, basePos.z + pz);
    root.rotation.set(baseRot.x + floatRx + anim.swayY * 0.9 + rx, baseRot.y + floatRy - anim.swayX * 1.15 + ry, baseRot.z + floatRz + rz - (state.strafe ?? 0) * 0.085 * (state.onRamp ? 1 : 0.35) + bobX * 0.8);
    banana.position.set(bx, by, bz);
    banana.rotation.set(brx, bry, brz);
    banana.scale.set(bscale * (1 + peelSquash) * (1 - stretchY * 0.45), bscale * (1 - peelSquash * 0.7) * (1 + stretchY), bscale * (1 + peelSquash) * (1 - stretchY * 0.45));
    const anyActive = anim.toss < 1 || anim.balance < 1 || anim.twirl < 1 || anim.flip < 1 || anim.shimmy < 1 || anim.chop < 1 || anim.rocket < 1;
    if (!anyActive) {
      banana.rotation.z += Math.sin(t * 1.1) * 0.008;
    }
    hand.rotation.z += (handRoll - hand.rotation.z) * Math.min(1, dt * 14);
  }

  function resize(aspect) { camera.aspect = aspect; camera.updateProjectionMatrix(); }
  resize(16 / 9);

  return { scene, camera, root, banana, hand, anim, peels, update, triggerSlash, triggerTrick, kickLand, resize };
}
