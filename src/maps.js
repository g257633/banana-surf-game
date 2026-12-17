// Course definitions. Pure data + a tiny turtle-graphics builder, so the same
// map can be rendered in Three.js or simulated headlessly by tools/.
// World axes: X right, Y up, Z depth. One unit ~ one Source unit (~inch).
// Heading h is an angle on XZ with forward = (cos h, 0, sin h). Positive
// turns rotate clockwise seen from above, i.e. to the player's right.
import { yawFromDir, PHYS } from './physics.js';

const DEG = Math.PI / 180;

function makeSurface(A, B, C, D, meta) {
  // A,B,C,D loop around the quad (L_i, R_i, R_i+1, L_i+1).
  const ux = C[0] - A[0], uy = C[1] - A[1], uz = C[2] - A[2];
  const vx = D[0] - B[0], vy = D[1] - B[1], vz = D[2] - B[2];
  let nx = uy * vz - uz * vy;
  let ny = uz * vx - ux * vz;
  let nz = ux * vy - uy * vx;
  let len = Math.hypot(nx, ny, nz);
  if (len < 1e-9) {
    nx = 0; ny = 1; nz = 0; len = 1;
  }
  if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
  nx /= len; ny /= len; nz /= len;
  const d = nx * A[0] + ny * A[1] + nz * A[2];
  return {
    corners: [A, B, C, D],
    normal: { x: nx, y: ny, z: nz },
    d,
    footprint: [
      [A[0], A[2]],
      [B[0], B[2]],
      [C[0], C[2]],
      [D[0], D[2]],
    ],
    walkable: ny >= 0.7,
    kind: meta.kind,
    bank: meta.bank,
    slope: meta.slope,
    width: meta.width,
    pieceId: meta.pieceId,
    segment: meta.segment,
    label: meta.label,
  };
}

class CourseBuilder {
  constructor({ x, y, z, heading, theme = 'cove', meta = {}, killY = 90 }) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.heading = heading;
    this.theme = theme;
    this.meta = meta;
    this.killY = killY;
    this.surfaces = [];
    this.boxes = [];
    this.pieces = [];
    this.zones = [];
    this.gaps = [];
    this.walls = [];
    this.path = [[x, y, z]];
    this.spawn = null;
    this._zoneCount = 0;
    this._stageLetters = [];
  }

  _dir(h) {
    return { fx: Math.cos(h), fz: Math.sin(h), lx: Math.sin(h), lz: -Math.cos(h) };
  }

  _ribbon({ length, width, bank = 0, side = 'left', rise = 0, turn = 0, kind, label, banked = true, ease = 'linear' }) {
    const start = { x: this.x, y: this.y, z: this.z, heading: this.heading };
    const startY = this.y;
    const turnRad = turn * DEG;
    const segs = Math.max(
      1,
      Math.ceil(Math.abs(turnRad) / (4.5 * DEG)),
      Math.ceil(length / 280),
    );
    const stepLen = length / segs;
    // 'out' eases a climb to a level exit so surfers stay glued to the flat
    // launch lip instead of lifting off the lip's start.
    const profile = ease === 'out' ? (t) => 2 * t - t * t : (t) => t;
    const pts = [{ x: this.x, y: this.y, z: this.z, h: this.heading }];
    for (let i = 0; i < segs; i++) {
      const p = pts[i];
      const hMid = this.heading + turnRad * ((i + 0.5) / segs);
      const hNext = this.heading + turnRad * ((i + 1) / segs);
      pts.push({
        x: p.x + Math.cos(hMid) * stepLen,
        y: startY + rise * profile((i + 1) / segs),
        z: p.z + Math.sin(hMid) * stepLen,
        h: hNext,
      });
    }

    const tan = bank > 0 ? Math.tan(bank * DEG) : 0;
    const sign = side === 'left' ? 1 : -1;
    const half = width * 0.5;
    const stations = [];
    for (const p of pts) {
      const { lx, lz } = this._dir(p.h);
      const xl = p.x + lx * half;
      const zl = p.z + lz * half;
      const xr = p.x - lx * half;
      const zr = p.z - lz * half;
      const dy = banked ? sign * tan * half : 0;
      stations.push({
        x: p.x, y: p.y, z: p.z, h: p.h,
        L: [xl, p.y + dy, zl],
        R: [xr, p.y - dy, zr],
      });
    }

    const id = this.pieces.length;
    const piece = {
      id, kind, type: kind, label, width, length, slope: bank, side, bankSign: sign,
      rise, turn, start, stations, segmentIds: [], zoneId: null,
    };
    for (let i = 0; i < segs; i++) {
      const s0 = stations[i];
      const s1 = stations[i + 1];
      const surf = makeSurface(s0.L, s0.R, s1.R, s1.L, {
        kind, bank: bank > 0 ? side : null, slope: bank, width, pieceId: id, segment: i, label,
      });
      this.surfaces.push(surf);
      piece.segmentIds.push(this.surfaces.length - 1);
    }
    this.pieces.push(piece);
    for (let i = 1; i < stations.length; i++) {
      this.path.push([stations[i].x, stations[i].y, stations[i].z]);
    }
    const last = pts[pts.length - 1];
    this.x = last.x;
    this.y = last.y;
    this.z = last.z;
    this.heading = last.h;
    piece.end = { x: this.x, y: this.y, z: this.z, heading: this.heading };
    return piece;
  }

  _addZone(piece, opts) {
    const st = piece.stations;
    const mid = st[Math.floor(st.length / 2)];
    const kind = opts.start ? 'start' : opts.finish ? 'finish' : 'checkpoint';
    const isFinish = kind === 'finish';
    // Finish zones cover the whole finish hoop volume (wide + tall) so a fast
    // or airborne surfer passing through the line always finishes the route.
    const radius = opts.zoneRadius ?? (isFinish
      ? Math.max(560, Math.min(piece.width, piece.length) * 0.56)
      : Math.min(Math.max(220, Math.min(piece.width, piece.length) * 0.43), 420));
    const idx = this.zones.length;
    const label = opts.label || (isFinish ? 'FINISH' : kind === 'start' ? 'START' : `CHECKPOINT ${String(idx).padStart(2, '0')}`);
    const yaw = yawFromDir(Math.cos(mid.h), Math.sin(mid.h));
    const zone = {
      index: idx,
      pieceId: piece.id,
      kind,
      label,
      x: mid.x, y: mid.y, z: mid.z,
      radius,
      yTolerance: opts.yTolerance ?? (isFinish ? 620 : 190),
      heading: mid.h,
      respawn: { x: mid.x, y: mid.y, z: mid.z, yaw },
    };
    this.zones.push(zone);
    piece.zoneId = idx;
    piece.zoneKind = kind;
    piece.zoneLabel = label;
    return zone;
  }

  /** Flat walkable section (start pad, landing platform, turning deck, finish). */
  flat({ length, width, turn = 0, start = false, finish = false, checkpoint = null, label = null, zoneRadius, noZone = false, thickness = 42 }) {
    const piece = this._ribbon({ length, width, bank: 0, rise: 0, turn, kind: 'flat', label, banked: false });
    piece.thickness = thickness;
    if (start || finish || checkpoint) {
      this._addZone(piece, {
        start, finish,
        label: finish && !label ? 'FINISH' : checkpoint || label,
        zoneRadius,
      });
      if (start) {
        const z = this.zones[this.zones.length - 1];
        this.spawn = { x: z.respawn.x, y: z.y, z: z.respawn.z, yaw: z.respawn.yaw };
      }
    }
    return piece;
  }

  /** Banked surf ramp. side='left' means the high wall is to the player's left. */
  ramp({ length, width, slope = 52, side = 'left', rise = 0, turn = 0, label = null, ease = 'linear' }) {
    return this._ribbon({ length, width, bank: slope, side, rise, turn, kind: 'ramp', label, banked: true, ease });
  }

  /**
   * A jump from one surf surface to the next. dy < 0 lowers the landing
   * surface. opts.wall adds a glass wall with a circular hole part-way
   * across the gap; the hole is where a jumping surfer flies through.
   */
  gap(dist, dy = 0, opts = {}) {
    const { fx, fz, lx, lz } = this._dir(this.heading);
    const start = { x: this.x, y: this.y, z: this.z, heading: this.heading };
    const gapId = this.gaps.length;
    this.x += fx * dist;
    this.z += fz * dist;
    this.y += dy;
    const end = { x: this.x, y: this.y, z: this.z, heading: this.heading };
    this.path.push([this.x, this.y, this.z]);
    let wall = null;
    if (opts.wall) {
      const cfg = opts.wall;
      const frac = cfg.frac ?? 0.5;
      const holeR = cfg.holeR ?? 180;
      const wx = start.x + fx * dist * frac;
      const wz = start.z + fz * dist * frac;
      const wy = start.y + dy * frac;
      // Centre the ring on the ballistic jump arc at a typical surfing speed
      // so the hole always sits where the surfer actually flies through.
      const designSpeed = cfg.designSpeed ?? Math.max(950, dist * 0.9);
      const tWall = (dist * frac) / designSpeed;
      const arc = PHYS.JUMP_VELOCITY * tWall - 0.5 * PHYS.GRAVITY * tWall * tWall;
      wall = {
        id: this.walls.length,
        gapId,
        designSpeed,
        x: wx, y: wy, z: wz, heading: this.heading,
        fx, fz, lx, lz,
        halfW: cfg.halfW ?? 1100,
        halfH: cfg.halfH ?? 620,
        halfT: (cfg.thickness ?? 24) * 0.5,
        holeU: cfg.holeU ?? 0,
        holeV: cfg.holeY ?? (arc + PHYS.STAND_HEIGHT * 0.5 - dy * frac),
        holeR,
        holeHalfW: cfg.holeHalfW ?? Math.max(60, holeR - 24),
        holeHalfH: cfg.holeHalfH ?? Math.max(60, holeR - 24),
      };
      this.walls.push(wall);
    }
    this.gaps.push({
      id: gapId, start, end, heading: this.heading, dist, dy,
      needsJump: opts.noJump !== true,
      wallId: wall ? wall.id : null,
    });
  }

  /** Collidable axis-aligned box helper for set dressing (pillars, gates). */
  box(minX, minY, minZ, maxX, maxY, maxZ, tag = 'prop') {
    this.boxes.push({ minX, minY, minZ, maxX, maxY, maxZ, tag });
  }

  setSpawn(x, y, z, heading) {
    this.spawn = { x, y, z, yaw: yawFromDir(Math.cos(heading), Math.sin(heading)) };
  }

  build() {
    const all = [];
    for (const s of this.surfaces) for (const c of s.corners) all.push(c);
    for (const p of this.pieces) for (const st of p.stations) all.push(st.L, st.R);
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const [x, y, z] of all) {
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
    }
    let cx = 0, cz = 0;
    for (const p of this.path) { cx += p[0]; cz += p[2]; }
    cx /= this.path.length; cz /= this.path.length;

    // Spawn slightly toward the LOW side of the first ramp. Standing on the
    // ramp's centre line puts the camera almost in the banked plane, which
    // makes the first face look like a knife edge; offsetting reveals it.
    if (this.spawn) {
      const startZone = this.zones.find((z) => z.kind === 'start');
      const firstRamp = this.pieces.find((p) => p.slope > 0);
      if (startZone && firstRamp) {
        const startPiece = this.pieces[startZone.pieceId];
        const h = startPiece.start.heading;
        const lx = Math.sin(h), lz = -Math.cos(h);
        const sign = firstRamp.side === 'left' ? 1 : -1;
        const off = startPiece.width * 0.27;
        this.spawn = {
          x: startZone.respawn.x - lx * sign * off,
          y: startZone.y,
          z: startZone.respawn.z - lz * sign * off,
          yaw: startZone.respawn.yaw,
        };
      }
    }
    return {
      ...this.meta,
      theme: this.theme,
      killY: this.killY,
      spawn: this.spawn,
      surfaces: this.surfaces,
      boxes: this.boxes,
      pieces: this.pieces,
      zones: this.zones,
      gaps: this.gaps,
      walls: this.walls,
      path: this.path,
      bounds: { minX, maxX, minY, maxY, minZ, maxZ, cx, cz },
    };
  }
}

// ---------------------------------------------------------------------------
// Course helper: one stage = straight glass catch ramp, one big sweeping
// carved ribbon (banked high wall on the inside of the turn), then a short
// flat launch lip so every gap takes off from level glass. Stages alternate
// left/right turns, sending the route snaking back and forth across the sky.
// ---------------------------------------------------------------------------
function stage(b, { straight, curve, width, slope, turn, rise, straightLen = 1150, curveLen = 3400, lipLen = 480 }) {
  const side = turn < 0 ? 'left' : 'right';
  // Climb stages spread their elevation gain across catch + carve so uphill
  // speed stays healthy; descent stages keep the catch flat and let the carve
  // carry the drop.
  const straightRise = rise > 0 ? Math.round(rise * 0.3) : 0;
  b.ramp({ length: straightLen, width, slope, side, rise: straightRise, label: straight });
  b.ramp({ length: curveLen, width, slope, side, turn, rise: rise - straightRise, ease: rise > 0 ? 'out' : 'linear', label: curve });
  b.ramp({ length: lipLen, width, slope, side, label: null });
}

const WALL_STD = { frac: 0.5, holeR: 250, halfW: 1400, halfH: 820, thickness: 22 };
const WALL_WIDE = { frac: 0.5, holeR: 280, halfW: 1500, halfH: 880, thickness: 24 };

// ---------------------------------------------------------------------------
// 01 — COVE · Beginner   (3 glass ribbon stages, 2 ramp-to-ramp jumps)
// ---------------------------------------------------------------------------
function buildCove() {
  const b = new CourseBuilder({
    x: 0, y: 5200, z: 0, heading: Math.PI / 2, theme: 'cove', killY: 2200,
    meta: {
      id: 'cove', index: 1, title: 'COVE', codename: 'surf_cove', difficulty: 'BEGINNER',
      tagline: 'Three ribbons, a winding sky.',
      description: 'A flowing introduction to real surf jumps: carve a long left-hand sweep, launch across a 1,250-unit gap, swing back to the right up a climbing ribbon, then take the step-up ring jump before the final dive.',
      par: 19, medals: { sPlus: 13.5, s: 16, a: 19.5, b: 25 },
      accent: '#1fc8f4', accent2: '#8fe04a',
    },
  });
  b.flat({ length: 700, width: 800, start: true, label: 'START', thickness: 34 });
  stage(b, { straight: 'CATCH 01', curve: 'LAGOON CARVE', width: 640, slope: 48, turn: -105, rise: -620, straightLen: 1200, curveLen: 3200 });
  b.gap(1250, -200);
  stage(b, { straight: 'CATCH 02', curve: 'SUNSET SWEEP', width: 630, slope: 48, turn: 125, rise: 700, straightLen: 1200, curveLen: 3400 });
  b.gap(550, 16, { wall: WALL_STD });
  stage(b, { straight: 'CATCH 03', curve: 'HOME BEND', width: 620, slope: 49, turn: -110, rise: -820, straightLen: 1200, curveLen: 3400 });
  b.flat({ length: 1000, width: 1000, finish: true, thickness: 34 });
  return b.build();
}

// ---------------------------------------------------------------------------
// 02 — AQUA DOME · Intermediate   (4 glass ribbon stages, 3 jumps)
// ---------------------------------------------------------------------------
function buildReactor() {
  const b = new CourseBuilder({
    x: 0, y: 6000, z: 0, heading: 0, theme: 'reactor', killY: 2300,
    meta: {
      id: 'reactor', index: 2, title: 'AQUA DOME', codename: 'surf_aquadome', difficulty: 'INTERMEDIATE',
      tagline: 'Four ribbons, three big flights.',
      description: 'A fast four-stage run: sweep right and dive through a floating ring across a 1,500-unit gap, carve back left up the big climb, clear a step-up, then whip right through one more ring gap and drop to the finish.',
      par: 25, medals: { sPlus: 18.5, s: 22, a: 26.5, b: 33 },
      accent: '#17d2c0', accent2: '#ffd447',
    },
  });
  b.flat({ length: 700, width: 780, start: true, label: 'START', thickness: 34 });
  stage(b, { straight: 'CATCH 01', curve: 'WATER SLIDE', width: 610, slope: 50, turn: 110, rise: -720, straightLen: 1150, curveLen: 3400 });
  b.gap(1500, -250, { wall: WALL_STD });
  stage(b, { straight: 'CATCH 02', curve: 'BIG BEND', width: 600, slope: 51, turn: -140, rise: 900, straightLen: 1200, curveLen: 3600 });
  b.gap(600, 14);
  stage(b, { straight: 'CATCH 03', curve: 'GLASS CARVE', width: 590, slope: 51, turn: 135, rise: -1080, straightLen: 1200, curveLen: 3600 });
  b.gap(1650, -300, { wall: WALL_STD });
  stage(b, { straight: 'CATCH 04', curve: 'SPLASH DOWN', width: 590, slope: 52, turn: -125, rise: 820, straightLen: 1150, curveLen: 3400 });
  b.flat({ length: 1000, width: 1000, finish: true, thickness: 34 });
  return b.build();
}

// ---------------------------------------------------------------------------
// 03 — SKY GARDEN · Expert   (4 glass ribbon stages, 3 jumps)
// ---------------------------------------------------------------------------
function buildOrbital() {
  const b = new CourseBuilder({
    x: 0, y: 6600, z: 0, heading: Math.PI / 2, theme: 'orbital', killY: 2500,
    meta: {
      id: 'orbital', index: 3, title: 'SKY GARDEN', codename: 'surf_skygarden', difficulty: 'EXPERT',
      tagline: 'Rolling glass, three huge flights.',
      description: 'Long high-speed ribbons under a pastel sky. Bank left through a ring across a 1,600-unit gap, carve back right above the start, clear a step-up gap, then launch through the final ring across a 1,720-unit drop.',
      par: 27, medals: { sPlus: 19.5, s: 23.5, a: 28, b: 35 },
      accent: '#ff7ac8', accent2: '#6ea8ff',
    },
  });
  b.flat({ length: 680, width: 760, start: true, label: 'START', thickness: 34 });
  stage(b, { straight: 'CATCH 01', curve: 'GARDEN CARVE', width: 590, slope: 52, turn: -115, rise: -780, straightLen: 1150, curveLen: 3600 });
  b.gap(1600, -280, { wall: WALL_WIDE });
  stage(b, { straight: 'CATCH 02', curve: 'SKY SWEEP', width: 580, slope: 53, turn: 150, rise: 1050, straightLen: 1200, curveLen: 3800 });
  b.gap(680, 14);
  stage(b, { straight: 'CATCH 03', curve: 'CLOUD BEND', width: 580, slope: 53, turn: -145, rise: -1150, straightLen: 1200, curveLen: 3600 });
  b.gap(1720, -320, { wall: WALL_WIDE });
  stage(b, { straight: 'CATCH 04', curve: 'SUN CARVE', width: 570, slope: 54, turn: 140, rise: 980, straightLen: 1150, curveLen: 3600 });
  b.flat({ length: 1000, width: 1000, finish: true, thickness: 34 });
  return b.build();
}

// ---------------------------------------------------------------------------
// 04 — CIRRUS · Expert   (5 glass ribbon stages, 4 jumps, 3 rings)
// ---------------------------------------------------------------------------
function buildCirrus() {
  const b = new CourseBuilder({
    x: 0, y: 7400, z: 0, heading: 0, theme: 'cirrus', killY: 2800,
    meta: {
      id: 'cirrus', index: 4, title: 'CIRRUS', codename: 'surf_cirrus', difficulty: 'EXPERT',
      tagline: 'Five ribbons, four spaced flights.',
      description: 'High, fast and winding: sweep right and dive through a ring across a 1,700-unit gap, climb back left to the top shelf, clear a step-up ring, soar a 1,850-unit gap, then take the last step-up and final plunge.',
      par: 32, medals: { sPlus: 24, s: 28.5, a: 33.5, b: 41 },
      accent: '#58b8ff', accent2: '#9fe6ff',
    },
  });
  b.flat({ length: 680, width: 760, start: true, label: 'START', thickness: 34 });
  stage(b, { straight: 'CATCH 01', curve: 'ICE CARVE', width: 580, slope: 53, turn: 115, rise: -820, straightLen: 1150, curveLen: 3600 });
  b.gap(1700, -280, { wall: WALL_STD });
  stage(b, { straight: 'CATCH 02', curve: 'HIGH BEND', width: 570, slope: 54, turn: -155, rise: 1120, straightLen: 1200, curveLen: 3800 });
  b.gap(720, 14, { wall: WALL_STD });
  stage(b, { straight: 'CATCH 03', curve: 'GLASS ARC', width: 570, slope: 54, turn: 150, rise: -1250, straightLen: 1200, curveLen: 3600 });
  b.gap(1850, -320, { wall: WALL_STD });
  stage(b, { straight: 'CATCH 04', curve: 'THIN AIR', width: 560, slope: 55, turn: -150, rise: 1000, straightLen: 1150, curveLen: 3600 });
  b.gap(780, 14, { wall: WALL_STD });
  stage(b, { straight: 'CATCH 05', curve: 'FINAL SWEEP', width: 560, slope: 55, turn: 145, rise: -1200, straightLen: 1150, curveLen: 3600 });
  b.flat({ length: 1000, width: 1000, finish: true, thickness: 34 });
  return b.build();
}

// ---------------------------------------------------------------------------
// 05 — ZENITH · Master   (5 glass ribbon stages, 4 jumps, 3 rings)
// ---------------------------------------------------------------------------
function buildZenith() {
  const b = new CourseBuilder({
    x: 0, y: 8200, z: 0, heading: Math.PI / 2, theme: 'zenith', killY: 3000,
    meta: {
      id: 'zenith', index: 5, title: 'ZENITH', codename: 'surf_zenith', difficulty: 'MASTER',
      tagline: 'Five ribbons, four monster flights.',
      description: 'The full send: five long glass ribbons snapping left and right across the sunset sky, four monster jumps up to 1,900 units, three ring walls and step-up launches. Keep the banana peeled and the line clean.',
      par: 34, medals: { sPlus: 25.5, s: 30, a: 35.5, b: 44 },
      accent: '#ffb347', accent2: '#ff7a8a',
    },
  });
  b.flat({ length: 660, width: 760, start: true, label: 'START', thickness: 34 });
  stage(b, { straight: 'CATCH 01', curve: 'ZENITH CARVE', width: 565, slope: 54, turn: -115, rise: -900, straightLen: 1150, curveLen: 3800 });
  b.gap(1750, -300, { wall: WALL_WIDE });
  stage(b, { straight: 'CATCH 02', curve: 'GOLDEN BEND', width: 555, slope: 55, turn: 155, rise: 1200, straightLen: 1200, curveLen: 3800 });
  b.gap(720, 14, { wall: WALL_WIDE });
  stage(b, { straight: 'CATCH 03', curve: 'ORBIT LEFT', width: 550, slope: 55, turn: -150, rise: -1320, straightLen: 1200, curveLen: 3800 });
  b.gap(1900, -350);
  stage(b, { straight: 'CATCH 04', curve: 'ORBIT RIGHT', width: 545, slope: 56, turn: 155, rise: 1080, straightLen: 1200, curveLen: 3900 });
  b.gap(760, 14, { wall: WALL_WIDE });
  stage(b, { straight: 'CATCH 05', curve: 'HOME RUN', width: 540, slope: 56, turn: -150, rise: -1380, straightLen: 1150, curveLen: 3800 });
  b.flat({ length: 1000, width: 1000, finish: true, thickness: 34 });
  return b.build();
}

// ---------------------------------------------------------------------------
// Extra layout helpers + wall presets for the advanced routes
// ---------------------------------------------------------------------------
const WALL_TITAN = { frac: 0.5, holeR: 300, halfW: 1650, halfH: 980, thickness: 26 };
const RING_A = { frac: 0.5, holeR: 225, holeU: -70, halfW: 1400, halfH: 820, thickness: 22 };
const RING_B = { frac: 0.5, holeR: 225, holeU: 70, halfW: 1400, halfH: 820, thickness: 22 };
const RING_C = { frac: 0.5, holeR: 235, holeU: 0, halfW: 1450, halfH: 860, thickness: 24 };

/** A twisting stage: two consecutive banked curves in the same direction. */
function twistStage(b, { straight, label1, label2, width, slope, turn1, turn2, rise1, rise2, straightLen = 1080, len1 = 2300, len2 = 2350, lipLen = 460 }) {
  const side = (turn1 < 0) ? 'left' : 'right';
  b.ramp({ length: straightLen, width, slope, side, label: straight });
  b.ramp({ length: len1, width, slope, side, turn: turn1, rise: rise1, label: label1 });
  b.ramp({ length: len2, width, slope, side, turn: turn2, rise: rise2, ease: rise2 > 0 ? 'out' : 'linear', label: label2 });
  b.ramp({ length: lipLen, width, slope, side, label: null });
}

// ---------------------------------------------------------------------------
// 06 — GLASSFALL · Master+   (the long plunge: 5 stages, 4 giant drop gaps)
// ---------------------------------------------------------------------------
function buildGlassfall() {
  const b = new CourseBuilder({
    x: 0, y: 10500, z: 0, heading: 0, theme: 'glacier', killY: 2600,
    meta: {
      id: 'glassfall', index: 6, title: 'GLASSFALL', codename: 'surf_glassfall', difficulty: 'MASTER+',
      tagline: 'A cascading plunge through the clouds.',
      description: 'Five long ribbons fall through the sky like a waterfall of glass. Three ring walls and four huge drop gaps, with one steep climb mid-run to set up the final plunge.',
      par: 36, medals: { sPlus: 21, s: 26, a: 38, b: 48 },
      accent: '#63e0ff', accent2: '#d8f6ff',
    },
  });
  b.flat({ length: 680, width: 780, start: true, label: 'START', thickness: 34 });
  stage(b, { straight: 'CATCH 01', curve: 'FROST SLIDE', width: 610, slope: 51, turn: -122, rise: -950, straightLen: 1100, curveLen: 3900 });
  b.gap(1750, -300, { wall: WALL_WIDE });
  stage(b, { straight: 'CATCH 02', curve: 'ICICLE BEND', width: 600, slope: 52, turn: 132, rise: -1000, straightLen: 1100, curveLen: 3900 });
  b.gap(1650, -280, { wall: WALL_STD });
  stage(b, { straight: 'CATCH 03', curve: 'GLASS RAPIDS', width: 590, slope: 53, turn: -128, rise: 880, straightLen: 1100, curveLen: 3800 });
  b.gap(1800, -320, { wall: WALL_WIDE });
  stage(b, { straight: 'CATCH 04', curve: 'WHITEOUT', width: 590, slope: 54, turn: 136, rise: -1080, straightLen: 1100, curveLen: 3900 });
  b.gap(1850, -340);
  stage(b, { straight: 'CATCH 05', curve: 'DEEP FREEZE', width: 580, slope: 55, turn: -124, rise: -920, straightLen: 1100, curveLen: 3800 });
  b.flat({ length: 1000, width: 1000, finish: true, thickness: 34 });
  return b.build();
}

// ---------------------------------------------------------------------------
// 07 — SWITCHBACK · Insane   (6 stages, hairpin 170°+ turns back and forth)
// ---------------------------------------------------------------------------
function buildSwitchback() {
  const b = new CourseBuilder({
    x: 0, y: 9800, z: 0, heading: Math.PI / 2, theme: 'sakura', killY: 3000,
    meta: {
      id: 'switchback', index: 7, title: 'SWITCHBACK', codename: 'surf_switchback', difficulty: 'INSANE',
      tagline: 'Hairpin after hairpin after hairpin.',
      description: 'Six stages linked by 170°+ hairpins that whip you back and forth across the sky. Huge gaps, ring walls and two step-up ring jumps hide around every reversal.',
      par: 42, medals: { sPlus: 34, s: 39, a: 44, b: 55 },
      accent: '#ff8ac6', accent2: '#ffd7ef',
    },
  });
  b.flat({ length: 660, width: 760, start: true, label: 'START', thickness: 34 });
  stage(b, { straight: 'CATCH 01', curve: 'PETAL HAIRPIN', width: 590, slope: 55, turn: 172, rise: -820, straightLen: 1100, curveLen: 4500 });
  b.gap(1800, -280, { wall: WALL_WIDE });
  stage(b, { straight: 'CATCH 02', curve: 'BLOSSOM TURN', width: 580, slope: 55, turn: -176, rise: 900, straightLen: 1050, curveLen: 4600 });
  b.gap(720, 14, { wall: WALL_STD });
  stage(b, { straight: 'CATCH 03', curve: 'SNAP BACK', width: 570, slope: 56, turn: 170, rise: -1080, straightLen: 1050, curveLen: 4500 });
  b.gap(1900, -300, { wall: WALL_WIDE });
  stage(b, { straight: 'CATCH 04', curve: 'RIBBON REVERSAL', width: 560, slope: 56, turn: -174, rise: 960, straightLen: 1050, curveLen: 4500 });
  b.gap(740, 12, { wall: WALL_STD });
  stage(b, { straight: 'CATCH 05', curve: 'LAST U-TURN', width: 550, slope: 57, turn: 168, rise: -1040, straightLen: 1000, curveLen: 4400 });
  b.gap(2000, -320);
  stage(b, { straight: 'CATCH 06', curve: 'PEAK TO HOME', width: 540, slope: 57, turn: -170, rise: 1020, straightLen: 1000, curveLen: 4400 });
  b.flat({ length: 1000, width: 1000, finish: true, thickness: 34 });
  return b.build();
}

// ---------------------------------------------------------------------------
// 08 — ZIGZAG · Insane+   (7 stages of rapid left-right flicks, 6 gaps)
// ---------------------------------------------------------------------------
function buildZigzag() {
  const b = new CourseBuilder({
    x: 0, y: 9600, z: 0, heading: 0, theme: 'solar', killY: 3200,
    meta: {
      id: 'zigzag', index: 8, title: 'ZIGZAG', codename: 'surf_zigzag', difficulty: 'INSANE+',
      tagline: 'Seven quick flicks, six big hops.',
      description: 'A rapid-fire solar slalom: seven shorter ribbons that snap left and right around 100° every stage, linked by three giant gaps and three step-up ring launches.',
      par: 45, medals: { sPlus: 27, s: 32, a: 47, b: 59 },
      accent: '#ffd447', accent2: '#57c8ff',
    },
  });
  b.flat({ length: 640, width: 760, start: true, label: 'START', thickness: 34 });
  stage(b, { straight: 'CATCH 01', curve: 'SUNFLARE', width: 570, slope: 54, turn: 98, rise: -540, straightLen: 960, curveLen: 2700, lipLen: 430 });
  b.gap(1650, -260, { wall: WALL_STD });
  stage(b, { straight: 'CATCH 02', curve: 'FLICK RIGHT', width: 565, slope: 54, turn: -102, rise: 580, straightLen: 960, curveLen: 2600, lipLen: 430 });
  b.gap(620, 14, { wall: WALL_STD });
  stage(b, { straight: 'CATCH 03', curve: 'FLICK LEFT', width: 560, slope: 55, turn: 100, rise: -660, straightLen: 920, curveLen: 2700, lipLen: 430 });
  b.gap(1800, -290, { wall: WALL_WIDE });
  stage(b, { straight: 'CATCH 04', curve: 'SUNBEAM', width: 555, slope: 55, turn: -104, rise: 620, straightLen: 960, curveLen: 2600, lipLen: 430 });
  b.gap(640, 14, { wall: WALL_STD });
  stage(b, { straight: 'CATCH 05', curve: 'HEAT SNAP', width: 550, slope: 56, turn: 102, rise: -700, straightLen: 920, curveLen: 2700, lipLen: 430 });
  b.gap(1950, -310, { wall: WALL_WIDE });
  stage(b, { straight: 'CATCH 06', curve: 'RAZOR GLARE', width: 540, slope: 56, turn: -106, rise: 640, straightLen: 960, curveLen: 2600, lipLen: 430 });
  b.gap(620, 12);
  stage(b, { straight: 'CATCH 07', curve: 'ZENITH FLASH', width: 530, slope: 57, turn: 104, rise: -720, straightLen: 920, curveLen: 2800, lipLen: 430 });
  b.flat({ length: 950, width: 1000, finish: true, thickness: 34 });
  return b.build();
}

// ---------------------------------------------------------------------------
// 09 — VORTEX · Legend   (clockwise descending spiral funnel: all turns right)
// ---------------------------------------------------------------------------
function buildVortex() {
  const b = new CourseBuilder({
    x: 0, y: 12200, z: 0, heading: Math.PI / 2, theme: 'violet', killY: 3400,
    meta: {
      id: 'vortex', index: 9, title: 'VORTEX', codename: 'surf_vortex', difficulty: 'LEGEND',
      tagline: 'A clockwise spiral down the funnel.',
      description: 'Six sweeping right-hand ribbons coil clockwise more than two full turns, spiralling downward like a glass tornado. Five huge gaps — three drop gaps and two step-up rings — hang between the arms of the vortex.',
      par: 48, medals: { sPlus: 22, s: 27, a: 50, b: 63 },
      accent: '#c18bff', accent2: '#ff8ee0',
    },
  });
  b.flat({ length: 650, width: 760, start: true, label: 'START', thickness: 34 });
  stage(b, { straight: 'CATCH 01', curve: 'INNER RING', width: 590, slope: 55, turn: 138, rise: -720, straightLen: 1100, curveLen: 3800 });
  b.gap(1900, -300, { wall: WALL_WIDE });
  stage(b, { straight: 'CATCH 02', curve: 'OUTER RING', width: 580, slope: 55, turn: 140, rise: -800, straightLen: 1100, curveLen: 3700 });
  b.gap(700, 14, { wall: WALL_STD });
  stage(b, { straight: 'CATCH 03', curve: 'DEEP SWIRL', width: 570, slope: 56, turn: 142, rise: -880, straightLen: 1050, curveLen: 3800 });
  b.gap(2000, -320, { wall: WALL_WIDE });
  stage(b, { straight: 'CATCH 04', curve: 'PURPLE ARC', width: 560, slope: 56, turn: 140, rise: -940, straightLen: 1050, curveLen: 3700 });
  b.gap(660, 12, { wall: WALL_STD });
  stage(b, { straight: 'CATCH 05', curve: 'EYE OF THE STORM', width: 550, slope: 57, turn: 142, rise: -1000, straightLen: 1050, curveLen: 3800 });
  b.gap(2000, -340, { wall: WALL_WIDE });
  stage(b, { straight: 'CATCH 06', curve: 'FINAL TURN', width: 540, slope: 57, turn: 144, rise: -1060, straightLen: 1050, curveLen: 3900 });
  b.flat({ length: 1000, width: 1000, finish: true, thickness: 34 });
  return b.build();
}

// ---------------------------------------------------------------------------
// 10 — RINGMASTER · Legend+   (every gap is ringed; offset slalom holes)
// ---------------------------------------------------------------------------
function buildRingmaster() {
  const b = new CourseBuilder({
    x: 0, y: 10400, z: 0, heading: 0, theme: 'mint', killY: 3600,
    meta: {
      id: 'ringmaster', index: 10, title: 'RINGMASTER', codename: 'surf_ringmaster', difficulty: 'LEGEND+',
      tagline: 'Five flights, five rings, zero excuses.',
      description: 'A pure ring slalom: every single gap is guarded by a smaller, left- or right-offset ring wall. Six narrow stages link five huge flights with two step-up rings.',
      par: 50, medals: { sPlus: 29.5, s: 35, a: 52, b: 65 },
      accent: '#4cf0cf', accent2: '#f7e26b',
    },
  });
  b.flat({ length: 640, width: 760, start: true, label: 'START', thickness: 34 });
  stage(b, { straight: 'CATCH 01', curve: 'RING ONE', width: 560, slope: 55, turn: -122, rise: -800, straightLen: 1050, curveLen: 3400, lipLen: 450 });
  b.gap(1900, -320, { wall: RING_A });
  stage(b, { straight: 'CATCH 02', curve: 'RING TWO', width: 555, slope: 56, turn: 126, rise: 900, straightLen: 1050, curveLen: 3500, lipLen: 450 });
  b.gap(680, 14, { wall: RING_B });
  stage(b, { straight: 'CATCH 03', curve: 'RING THREE', width: 550, slope: 56, turn: -128, rise: -1020, straightLen: 1050, curveLen: 3400, lipLen: 450 });
  b.gap(2050, -340, { wall: RING_C });
  stage(b, { straight: 'CATCH 04', curve: 'RING FOUR', width: 545, slope: 57, turn: 130, rise: 940, straightLen: 1050, curveLen: 3500, lipLen: 450 });
  b.gap(700, 12, { wall: RING_A });
  stage(b, { straight: 'CATCH 05', curve: 'RING FIVE', width: 540, slope: 57, turn: -132, rise: -1120, straightLen: 1000, curveLen: 3400, lipLen: 450 });
  b.gap(2200, -380, { wall: RING_B });
  stage(b, { straight: 'CATCH 06', curve: 'RING SIX', width: 530, slope: 58, turn: 128, rise: 980, straightLen: 1000, curveLen: 3500, lipLen: 450 });
  b.flat({ length: 1000, width: 1000, finish: true, thickness: 34 });
  return b.build();
}

// ---------------------------------------------------------------------------
// 11 — STAIRWAY · Mythic   (all step-up ring jumps, climbing into the sky)
// ---------------------------------------------------------------------------
function buildStairway() {
  const b = new CourseBuilder({
    x: 0, y: 7200, z: 0, heading: Math.PI / 2, theme: 'ember', killY: 3200,
    meta: {
      id: 'stairway', index: 11, title: 'STAIRWAY', codename: 'surf_stairway', difficulty: 'MYTHIC',
      tagline: 'Climb the glass steps into the sun.',
      description: 'Six step-up ring jumps climb from the clouds toward a blazing summit. Every stage rises, every gap lands higher than it launches, and the final climb tops out over 6,000 units above the start.',
      par: 53, medals: { sPlus: 47, s: 52, a: 56, b: 70 },
      accent: '#ff8b3d', accent2: '#ffd36b',
    },
  });
  b.flat({ length: 640, width: 780, start: true, label: 'START', thickness: 34 });
  stage(b, { straight: 'STEP 01', curve: 'EMBERS', width: 600, slope: 53, turn: -108, rise: 700, straightLen: 1050, curveLen: 3300, lipLen: 450 });
  b.gap(560, 14, { wall: WALL_STD });
  stage(b, { straight: 'STEP 02', curve: 'AMBER RISE', width: 590, slope: 54, turn: 112, rise: 760, straightLen: 1050, curveLen: 3300, lipLen: 450 });
  b.gap(600, 14, { wall: WALL_STD });
  stage(b, { straight: 'STEP 03', curve: 'SUNLADDER', width: 580, slope: 54, turn: -116, rise: 820, straightLen: 1050, curveLen: 3300, lipLen: 450 });
  b.gap(620, 16, { wall: WALL_STD });
  stage(b, { straight: 'STEP 04', curve: 'BURNING BEND', width: 570, slope: 55, turn: 120, rise: 880, straightLen: 1050, curveLen: 3300, lipLen: 450 });
  b.gap(620, 14, { wall: WALL_STD });
  stage(b, { straight: 'STEP 05', curve: 'SOLAR ARC', width: 560, slope: 55, turn: -122, rise: 940, straightLen: 1050, curveLen: 3300, lipLen: 450 });
  b.gap(620, 12, { wall: WALL_STD });
  stage(b, { straight: 'STEP 06', curve: 'SKY STAIRS', width: 550, slope: 56, turn: 124, rise: 1000, straightLen: 1050, curveLen: 3300, lipLen: 450 });
  b.gap(600, 12, { wall: WALL_WIDE });
  stage(b, { straight: 'STEP 07', curve: 'SUMMIT DIVE', width: 540, slope: 57, turn: -126, rise: 1040, straightLen: 1050, curveLen: 3400, lipLen: 450 });
  b.flat({ length: 1100, width: 1000, finish: true, thickness: 34 });
  return b.build();
}

// ---------------------------------------------------------------------------
// 12 — CORKSCREW · Mythic+   (ascending double-curve twist stages, CCW helix)
// ---------------------------------------------------------------------------
function buildCorkscrew() {
  const b = new CourseBuilder({
    x: 0, y: 6800, z: 0, heading: 0, theme: 'aurora', killY: 3000,
    meta: {
      id: 'corkscrew', index: 12, title: 'CORKSCREW', codename: 'surf_corkscrew', difficulty: 'MYTHIC+',
      tagline: 'A climbing corkscrew through the aurora.',
      description: 'Each stage is a double-curve twist — two banked ribbons turning the same way — spiralling counter-clockwise and climbing nearly 5,000 units across six twists. Five long ring-walled drop gaps sit between the twisting arms.',
      par: 56, medals: { sPlus: 44.5, s: 50, a: 59, b: 74 },
      accent: '#4cf0c8', accent2: '#9a8cff',
    },
  });
  b.flat({ length: 650, width: 760, start: true, label: 'START', thickness: 34 });
  twistStage(b, { straight: 'CATCH 01', label1: 'TWIST A', label2: 'TWIST B', width: 590, slope: 55, turn1: -92, turn2: -96, rise1: 420, rise2: 460, straightLen: 1100, len1: 2250, len2: 2300 });
  b.gap(950, -200, { wall: WALL_STD });
  twistStage(b, { straight: 'CATCH 02', label1: 'TWIST C', label2: 'TWIST D', width: 580, slope: 55, turn1: -94, turn2: -98, rise1: 440, rise2: 480, straightLen: 1100, len1: 2250, len2: 2300 });
  b.gap(980, -180, { wall: WALL_WIDE });
  twistStage(b, { straight: 'CATCH 03', label1: 'TWIST E', label2: 'TWIST F', width: 570, slope: 56, turn1: -96, turn2: -100, rise1: 460, rise2: 500, straightLen: 1050, len1: 2300, len2: 2350 });
  b.gap(1040, -210, { wall: WALL_STD });
  twistStage(b, { straight: 'CATCH 04', label1: 'TWIST G', label2: 'TWIST H', width: 560, slope: 56, turn1: -98, turn2: -102, rise1: 470, rise2: 510, straightLen: 1050, len1: 2300, len2: 2350 });
  b.gap(950, -180, { wall: WALL_WIDE });
  twistStage(b, { straight: 'CATCH 05', label1: 'TWIST I', label2: 'TWIST J', width: 550, slope: 57, turn1: -100, turn2: -104, rise1: 480, rise2: 520, straightLen: 1050, len1: 2300, len2: 2350 });
  b.gap(1020, -220, { wall: WALL_STD });
  twistStage(b, { straight: 'CATCH 06', label1: 'TWIST K', label2: 'TWIST L', width: 540, slope: 57, turn1: -102, turn2: -104, rise1: 490, rise2: 530, straightLen: 1050, len1: 2300, len2: 2350 });
  b.flat({ length: 1000, width: 1000, finish: true, thickness: 34 });
  return b.build();
}

// ---------------------------------------------------------------------------
// 13 — GAUNTLET · Godlike   (7 stages, 6 gaps, narrow glass, mixed test)
// ---------------------------------------------------------------------------
function buildGauntlet() {
  const b = new CourseBuilder({
    x: 0, y: 11000, z: 0, heading: Math.PI / 2, theme: 'storm', killY: 4000,
    meta: {
      id: 'gauntlet', index: 13, title: 'GAUNTLET', codename: 'surf_gauntlet', difficulty: 'GODLIKE',
      tagline: 'Seven narrow ribbons, no easy line.',
      description: 'The complete test under storm light: seven narrow glass ribbons, 120°–152° alternating turns, five ring walls, three giant drop gaps and three step-up launches, all the way across 7,000 units of gap.',
      par: 59, medals: { sPlus: 33.5, s: 39, a: 62, b: 77 },
      accent: '#7fa8ff', accent2: '#ffd27a',
    },
  });
  b.flat({ length: 640, width: 760, start: true, label: 'START', thickness: 34 });
  stage(b, { straight: 'CATCH 01', curve: 'STORM FRONT', width: 570, slope: 55, turn: -120, rise: -820, straightLen: 1050, curveLen: 3500, lipLen: 450 });
  b.gap(1700, -300, { wall: WALL_WIDE });
  stage(b, { straight: 'CATCH 02', curve: 'THUNDERHEAD', width: 565, slope: 56, turn: 130, rise: 920, straightLen: 1050, curveLen: 3500, lipLen: 450 });
  b.gap(640, 14, { wall: WALL_STD });
  stage(b, { straight: 'CATCH 03', curve: 'SQUALL LINE', width: 560, slope: 56, turn: -140, rise: -1080, straightLen: 1000, curveLen: 3500, lipLen: 450 });
  b.gap(1850, -330, { wall: WALL_WIDE });
  stage(b, { straight: 'CATCH 04', curve: 'HAILSTORM', width: 555, slope: 57, turn: 145, rise: 1000, straightLen: 1000, curveLen: 3600, lipLen: 450 });
  b.gap(700, 14, { wall: WALL_STD });
  stage(b, { straight: 'CATCH 05', curve: 'DOWNBURST', width: 550, slope: 57, turn: -148, rise: -1160, straightLen: 1000, curveLen: 3650, lipLen: 450 });
  b.gap(1950, -350, { wall: WALL_WIDE });
  stage(b, { straight: 'CATCH 06', curve: 'LIGHTNING ARC', width: 545, slope: 58, turn: 150, rise: 1040, straightLen: 1000, curveLen: 3700, lipLen: 450 });
  b.gap(680, 12);
  stage(b, { straight: 'CATCH 07', curve: 'EYE WALL', width: 535, slope: 58, turn: -152, rise: -1250, straightLen: 1000, curveLen: 3750, lipLen: 450 });
  b.flat({ length: 1000, width: 1000, finish: true, thickness: 34 });
  return b.build();
}

// ---------------------------------------------------------------------------
// 14 — TITAN · Godlike+   (giant sweeping arcs, 2000+ unit flights)
// ---------------------------------------------------------------------------
function buildTitan() {
  const b = new CourseBuilder({
    x: 0, y: 11400, z: 0, heading: 0, theme: 'opal', killY: 4200,
    meta: {
      id: 'titan', index: 14, title: 'TITAN', codename: 'surf_titan', difficulty: 'GODLIKE+',
      tagline: 'Giant arcs. Giant gaps. Giant everything.',
      description: 'Seven colossal 155°–162° ribbons trade blows between climbs and dives, with three 2,000+ unit drop gaps, three step-up rings and a 2,200-unit final flight through the clouds.',
      par: 62, medals: { sPlus: 43.5, s: 49.5, a: 65, b: 81 },
      accent: '#ffb38a', accent2: '#a8a0ff',
    },
  });
  b.flat({ length: 650, width: 760, start: true, label: 'START', thickness: 34 });
  stage(b, { straight: 'CATCH 01', curve: 'TITAN SWEEP', width: 570, slope: 56, turn: 155, rise: -1050, straightLen: 1100, curveLen: 4000, lipLen: 460 });
  b.gap(2000, -330, { wall: WALL_TITAN });
  stage(b, { straight: 'CATCH 02', curve: 'TITAN REVERSE', width: 560, slope: 56, turn: -160, rise: 1180, straightLen: 1100, curveLen: 4200, lipLen: 460 });
  b.gap(660, 12, { wall: WALL_WIDE });
  stage(b, { straight: 'CATCH 03', curve: 'TITAN DIVE', width: 555, slope: 57, turn: 158, rise: -1280, straightLen: 1050, curveLen: 4100, lipLen: 460 });
  b.gap(2100, -360, { wall: WALL_TITAN });
  stage(b, { straight: 'CATCH 04', curve: 'TITAN CLIMB', width: 550, slope: 57, turn: -160, rise: 1220, straightLen: 1050, curveLen: 4200, lipLen: 460 });
  b.gap(640, 12, { wall: WALL_WIDE });
  stage(b, { straight: 'CATCH 05', curve: 'TITAN ABYSS', width: 545, slope: 58, turn: 160, rise: -1350, straightLen: 1050, curveLen: 4200, lipLen: 460 });
  b.gap(2200, -380, { wall: WALL_TITAN });
  stage(b, { straight: 'CATCH 06', curve: 'TITAN SPIRE', width: 540, slope: 58, turn: -162, rise: 1280, straightLen: 1050, curveLen: 4200, lipLen: 460 });
  b.gap(620, 10);
  stage(b, { straight: 'CATCH 07', curve: 'TITAN HOME', width: 530, slope: 59, turn: 162, rise: -1420, straightLen: 1050, curveLen: 4200, lipLen: 460 });
  b.flat({ length: 1000, width: 1000, finish: true, thickness: 34 });
  return b.build();
}

// ---------------------------------------------------------------------------
// 15 — ASCENDANT · Ascendant   (final monster: 7 stages, 6 huge flights, twist finish)
// ---------------------------------------------------------------------------
function buildAscendant() {
  const b = new CourseBuilder({
    x: 0, y: 12000, z: 0, heading: Math.PI / 2, theme: 'cosmic', killY: 4500,
    meta: {
      id: 'ascendant', index: 15, title: 'ASCENDANT', codename: 'surf_ascendant', difficulty: 'ASCENDANT',
      tagline: 'The last ribbon. The biggest air.',
      description: 'The ultimate glass run: seven narrow ribbons under a field of stars, six gigantic flights led by a 2,300-unit void, six ring walls, searing 160°+ turns and a twisted two-part dive to the finish.',
      par: 66, medals: { sPlus: 42.5, s: 48.5, a: 69, b: 86 },
      accent: '#b68cff', accent2: '#7cf0ff',
    },
  });
  b.flat({ length: 640, width: 760, start: true, label: 'START', thickness: 34 });
  stage(b, { straight: 'CATCH 01', curve: 'STARFALL', width: 565, slope: 57, turn: -156, rise: -1100, straightLen: 1100, curveLen: 4100, lipLen: 460 });
  b.gap(2100, -350, { wall: WALL_TITAN });
  stage(b, { straight: 'CATCH 02', curve: 'NOVA RISE', width: 555, slope: 57, turn: 160, rise: 1250, straightLen: 1100, curveLen: 4200, lipLen: 460 });
  b.gap(650, 12, { wall: WALL_WIDE });
  stage(b, { straight: 'CATCH 03', curve: 'ECLIPSE DIVE', width: 550, slope: 58, turn: -162, rise: -1360, straightLen: 1050, curveLen: 4100, lipLen: 460 });
  b.gap(2250, -380, { wall: WALL_TITAN });
  stage(b, { straight: 'CATCH 04', curve: 'ORBIT RISING', width: 545, slope: 58, turn: 162, rise: 1300, straightLen: 1050, curveLen: 4200, lipLen: 460 });
  b.gap(600, 10, { wall: WALL_WIDE });
  stage(b, { straight: 'CATCH 05', curve: 'VOID BEND', width: 540, slope: 59, turn: -164, rise: -1420, straightLen: 1050, curveLen: 4100, lipLen: 460 });
  b.gap(2300, -400, { wall: WALL_TITAN });
  stage(b, { straight: 'CATCH 06', curve: 'SUPERNOVA', width: 535, slope: 59, turn: 164, rise: 1340, straightLen: 1050, curveLen: 4200, lipLen: 460 });
  b.gap(600, 10, { wall: WALL_WIDE });
  twistStage(b, { straight: 'CATCH 07', label1: 'FINAL DESCENT', label2: 'FINAL TWIST', width: 520, slope: 60, turn1: -78, turn2: -86, rise1: -650, rise2: -720, straightLen: 1050, len1: 2100, len2: 2150, lipLen: 460 });
  b.flat({ length: 1050, width: 1000, finish: true, thickness: 34 });
  return b.build();
}

// ---------------------------------------------------------------------------
// 16 — MIDNIGHT · Nightfall   (quarter-turn moonlit circuit spiralling out)
// ---------------------------------------------------------------------------
function buildMidnight() {
  const b = new CourseBuilder({
    x: 0, y: 14500, z: 0, heading: Math.PI / 2, theme: 'midnight', killY: 5200,
    meta: {
      id: 'midnight', index: 16, title: 'MIDNIGHT', codename: 'surf_midnight', difficulty: 'NIGHTFALL',
      tagline: 'A quarter-turn glass circuit under the moon.',
      description: 'Six sweeping quarter-turn ribbons descend in an outward-spiraling moonlit glass circuit. Three giant drop gaps and two step-up rings sit between the corners as the whole route winds down through the night sky.',
      par: 70, medals: { sPlus: 19, s: 24, a: 72, b: 88 },
      accent: '#7ed8ff', accent2: '#b9a8ff',
    },
  });
  b.flat({ length: 660, width: 760, start: true, label: 'START', thickness: 34 });
  stage(b, { straight: 'CATCH 01', curve: 'MOON CORNER', width: 585, slope: 55, turn: 90, rise: -620, straightLen: 1080, curveLen: 3100 });
  b.gap(1500, -260, { wall: WALL_WIDE });
  stage(b, { straight: 'CATCH 02', curve: 'STAR CORNER', width: 575, slope: 56, turn: 88, rise: -700, straightLen: 1080, curveLen: 3200 });
  b.gap(650, 14, { wall: WALL_STD });
  stage(b, { straight: 'CATCH 03', curve: 'NIGHT BEND', width: 565, slope: 56, turn: 92, rise: -800, straightLen: 1050, curveLen: 3200 });
  b.gap(1600, -290, { wall: WALL_WIDE });
  stage(b, { straight: 'CATCH 04', curve: 'LUNAR ARC', width: 555, slope: 57, turn: 88, rise: -900, straightLen: 1050, curveLen: 3200 });
  b.gap(680, 12, { wall: WALL_STD });
  stage(b, { straight: 'CATCH 05', curve: 'DARK RING', width: 545, slope: 57, turn: 92, rise: -1000, straightLen: 1050, curveLen: 3300 });
  b.gap(1700, -310, { wall: WALL_WIDE });
  stage(b, { straight: 'CATCH 06', curve: 'FIRST LIGHT', width: 535, slope: 58, turn: 90, rise: -1100, straightLen: 1050, curveLen: 3300 });
  b.flat({ length: 1000, width: 1000, finish: true, thickness: 34 });
  return b.build();
}

// ---------------------------------------------------------------------------
// 17 — STARFALL · Nebula   (braided alternating two-curve twists, huge gaps)
// ---------------------------------------------------------------------------
function buildStarfall() {
  const b = new CourseBuilder({
    x: 0, y: 14200, z: 0, heading: Math.PI / 2, theme: 'nebula', killY: 5000,
    meta: {
      id: 'starfall', index: 17, title: 'STARFALL', codename: 'surf_starfall', difficulty: 'NEBULA',
      tagline: 'Braided glass twists beneath a nebula.',
      description: 'Every stage is a double-curve twist — two banked ribbons turning the same way — alternating left and right like a braid across the night sky. Five huge gaps and three ring walls keep the speed climbing.',
      par: 76, medals: { sPlus: 30, s: 36, a: 80, b: 98 },
      accent: '#ff8ad8', accent2: '#7cf0ff',
    },
  });
  b.flat({ length: 650, width: 760, start: true, label: 'START', thickness: 34 });
  twistStage(b, { straight: 'CATCH 01', label1: 'TWIST ALPHA', label2: 'TWIST BETA', width: 575, slope: 55, turn1: 72, turn2: 78, rise1: -420, rise2: -460, straightLen: 1080, len1: 2000, len2: 2050 });
  b.gap(1700, -280, { wall: WALL_WIDE });
  twistStage(b, { straight: 'CATCH 02', label1: 'TWIST GAMMA', label2: 'TWIST DELTA', width: 565, slope: 55, turn1: -74, turn2: -80, rise1: 440, rise2: 480, straightLen: 1080, len1: 2000, len2: 2050 });
  b.gap(680, 14, { wall: WALL_STD });
  twistStage(b, { straight: 'CATCH 03', label1: 'TWIST EPSILON', label2: 'TWIST ZETA', width: 555, slope: 56, turn1: 76, turn2: 82, rise1: -480, rise2: -520, straightLen: 1050, len1: 2050, len2: 2100 });
  b.gap(1850, -310, { wall: WALL_WIDE });
  twistStage(b, { straight: 'CATCH 04', label1: 'TWIST ETA', label2: 'TWIST THETA', width: 545, slope: 56, turn1: -78, turn2: -84, rise1: 500, rise2: 540, straightLen: 1050, len1: 2050, len2: 2100 });
  b.gap(720, 12, { wall: WALL_STD });
  twistStage(b, { straight: 'CATCH 05', label1: 'TWIST IOTA', label2: 'TWIST KAPPA', width: 535, slope: 57, turn1: 80, turn2: 86, rise1: -520, rise2: -560, straightLen: 1050, len1: 2100, len2: 2150 });
  b.gap(1950, -330, { wall: WALL_WIDE });
  twistStage(b, { straight: 'CATCH 06', label1: 'TWIST LAMBDA', label2: 'TWIST OMEGA', width: 525, slope: 57, turn1: -82, turn2: -84, rise1: 520, rise2: 560, straightLen: 1050, len1: 2100, len2: 2150 });
  b.flat({ length: 1000, width: 1000, finish: true, thickness: 34 });
  return b.build();
}

// ---------------------------------------------------------------------------
// 18 — ECLIPSE · Totality   (final night mega-route: 7 stages, 6 walled gaps)
// ---------------------------------------------------------------------------
function buildEclipse() {
  const b = new CourseBuilder({
    x: 0, y: 15200, z: 0, heading: 0, theme: 'eclipse', killY: 5600,
    meta: {
      id: 'eclipse', index: 18, title: 'ECLIPSE', codename: 'surf_eclipse', difficulty: 'TOTALITY',
      tagline: 'The last light of the glass run.',
      description: 'The ultimate night run: seven narrow ribbons under a burning eclipse, six gigantic walled flights up to 2,300 units, 150°–168° turns that climb and dive more than 1,400 units at a time, and a twisted two-part final dive through the dark.',
      par: 82, medals: { sPlus: 27, s: 33, a: 86, b: 106 },
      accent: '#ff9a4a', accent2: '#ff5a7a',
    },
  });
  b.flat({ length: 640, width: 760, start: true, label: 'START', thickness: 34 });
  stage(b, { straight: 'CATCH 01', curve: 'CORONA FALL', width: 560, slope: 57, turn: -150, rise: -1000, straightLen: 1100, curveLen: 3900, lipLen: 460 });
  b.gap(2000, -340, { wall: WALL_TITAN });
  stage(b, { straight: 'CATCH 02', curve: 'CORONA RISE', width: 555, slope: 57, turn: 160, rise: 1200, straightLen: 1100, curveLen: 4200, lipLen: 460 });
  b.gap(720, 12, { wall: WALL_WIDE });
  stage(b, { straight: 'CATCH 03', curve: 'UMBRA DIVE', width: 550, slope: 58, turn: -165, rise: -1350, straightLen: 1050, curveLen: 4200, lipLen: 460 });
  b.gap(2200, -370, { wall: WALL_TITAN });
  stage(b, { straight: 'CATCH 04', curve: 'UMBRA CLIMB', width: 545, slope: 58, turn: 165, rise: 1300, straightLen: 1050, curveLen: 4200, lipLen: 460 });
  b.gap(760, 10, { wall: WALL_WIDE });
  stage(b, { straight: 'CATCH 05', curve: 'BLACK SUN', width: 540, slope: 59, turn: -168, rise: -1450, straightLen: 1050, curveLen: 4200, lipLen: 460 });
  b.gap(2300, -390, { wall: WALL_TITAN });
  stage(b, { straight: 'CATCH 06', curve: 'DIAMOND RING', width: 535, slope: 59, turn: 168, rise: 1380, straightLen: 1050, curveLen: 4200, lipLen: 460 });
  b.gap(740, 10, { wall: WALL_WIDE });
  twistStage(b, { straight: 'CATCH 07', label1: 'FINAL ECLIPSE', label2: 'FINAL VEIL', width: 520, slope: 60, turn1: 82, turn2: 86, rise1: -700, rise2: -740, straightLen: 1050, len1: 2100, len2: 2150, lipLen: 460 });
  b.flat({ length: 1050, width: 1000, finish: true, thickness: 34 });
  return b.build();
}

const cache = new Map();
const BUILDERS = {
  cove: buildCove, reactor: buildReactor, orbital: buildOrbital, cirrus: buildCirrus, zenith: buildZenith,
  glassfall: buildGlassfall, switchback: buildSwitchback, zigzag: buildZigzag, vortex: buildVortex,
  ringmaster: buildRingmaster, stairway: buildStairway, corkscrew: buildCorkscrew,
  gauntlet: buildGauntlet, titan: buildTitan, ascendant: buildAscendant,
  midnight: buildMidnight, starfall: buildStarfall, eclipse: buildEclipse,
};

export const MAP_IDS = [
  'cove', 'reactor', 'orbital', 'cirrus', 'zenith',
  'glassfall', 'switchback', 'zigzag', 'vortex', 'ringmaster',
  'stairway', 'corkscrew', 'gauntlet', 'titan', 'ascendant',
  'midnight', 'starfall', 'eclipse',
];

export function getMap(id) {
  if (!cache.has(id)) {
    const fn = BUILDERS[id];
    if (!fn) throw new Error(`Unknown map: ${id}`);
    cache.set(id, fn());
  }
  return cache.get(id);
}

export function getMapMeta(id) {
  return getMap(id);
}
