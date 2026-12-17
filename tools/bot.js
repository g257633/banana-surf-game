// Headless surf bot. Drives the real physics tick with synthetic inputs and
// verifies that every course is clearable with human-legal controls
// (WASD + mouse look + jump). Usage:
//   deno run -A tools/bot.js [mapId ...] [--trace]
import { getMap, MAP_IDS } from '../src/maps.js';
import { createPlayer, tickPlayer, PHYS, yawFromDir } from '../src/physics.js';

const DEG = Math.PI / 180;

/** Find the active ramp piece + local frame for a player. */
function rampFrame(piece, x, z) {
  const st = piece.stations;
  let best = { d2: Infinity, i: 0, t: 0 };
  for (let i = 0; i < st.length - 1; i++) {
    const a = st[i], b = st[i + 1];
    const dx = b.x - a.x, dz = b.z - a.z;
    const len2 = dx * dx + dz * dz || 1;
    let t = ((x - a.x) * dx + (z - a.z) * dz) / len2;
    t = Math.max(0, Math.min(1, t));
    const px = a.x + dx * t, pz = a.z + dz * t;
    const d2 = (x - px) * (x - px) + (z - pz) * (z - pz);
    if (d2 < best.d2) best = { d2, i, t, px, pz, dx, dz, len: Math.sqrt(len2), h: Math.atan2(dz, dx) };
  }
  return best;
}

export function createBot(map, opts = {}) {
  const state = {
    pathIdx: 0,
    trace: [],
    stalls: 0,
    lastZ: 0,
    dbg: {},
    targetHigh: opts.targetHigh ?? 26,
    gain: opts.gain ?? 2.7,
    maxBeta: opts.maxBeta ?? 15,
    minBeta: opts.minBeta ?? -7,
    lookahead: opts.lookahead ?? 230,
    lookAhead: opts.lookAhead ?? 320,
    jumpGaps: opts.jumpGaps ?? true,
  };
  return state;
}

function nearestPathIndex(map, p, state) {
  const path = map.path;
  let bestI = state.pathIdx;
  let bestD = Infinity;
  const from = Math.max(0, state.pathIdx - 2);
  const to = Math.min(path.length - 1, state.pathIdx + 14);
  for (let i = from; i <= to; i++) {
    const dx = path[i][0] - p.pos.x, dz = path[i][2] - p.pos.z;
    const d = dx * dx + dz * dz;
    if (d < bestD) { bestD = d; bestI = i; }
  }
  if (bestI > state.pathIdx) state.pathIdx = bestI;
  return state.pathIdx;
}

function lookaheadPoint(map, idx, dist) {
  const path = map.path;
  let i = idx;
  let remaining = dist;
  while (i < path.length - 1) {
    const a = path[i], b = path[i + 1];
    const seg = Math.hypot(b[0] - a[0], b[2] - a[2]);
    if (seg >= remaining) {
      const t = seg > 0 ? remaining / seg : 0;
      return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, z: a[2] + (b[2] - a[2]) * t };
    }
    remaining -= seg;
    i++;
  }
  const e = path[path.length - 1];
  return { x: e[0], y: e[1], z: e[2] };
}

/**
 * One tick of synthetic input. Mutates bot state; returns the input object.
 * Caller ticks the player and then calls botSense().
 */
function tryGapJump(map, p, bot) {
  if (!bot.jumpGaps || !map.gaps) return;
  if (!p.onGround && !p.onRamp) return;
  const dt = 1 / PHYS.TICK_RATE;
  // generous window (~6 ticks / ~0.05s) so a momentary micro-air at a
  // facet seam right before the lip never causes a missed gap jump
  const window = Math.max(40, p.speed2d * dt * 6.0);
  for (const g of map.gaps) {
    if (!g.needsJump) continue;
    const fx = Math.cos(g.heading), fz = Math.sin(g.heading);
    const lx = Math.sin(g.heading), lz = -Math.cos(g.heading);
    const ahead = (g.start.x - p.pos.x) * fx + (g.start.z - p.pos.z) * fz;
    const lateral = Math.abs((p.pos.x - g.start.x) * lx + (p.pos.z - g.start.z) * lz);
    if (ahead >= 0 && ahead <= window && lateral < 420 && Math.abs(p.pos.y - g.start.y) < 400) {
      p.jumpBuffer = 0.16;
      bot.dbg.jump = g.id;
      break;
    }
  }
}

/**
 * A ramp directly beneath us, used to keep steering through momentary
 * micro-air on tight banked curves. Returns null once we are genuinely past
 * the ribbon's start/end or far off its deck.
 */
function rampUnderfoot(map, p) {
  let best = null, bestD = Infinity;
  for (const piece of map.pieces) {
    if (piece.kind !== 'ramp' || !(piece.slope > 0)) continue;
    const st = piece.stations;
    const fr = rampFrame(piece, p.pos.x, p.pos.z);
    if (fr.d2 > (piece.width * 0.62) ** 2) continue;
    // exclude points whose nearest sample is a clamped end of the ribbon
    if (fr.i === 0 && fr.t <= 0.001) continue;
    if (fr.i >= st.length - 2 && fr.t >= 0.999) continue;
    const a = st[fr.i], b = st[fr.i + 1];
    const sy = a.y + (b.y - a.y) * fr.t;
    if (p.pos.y - sy < -180 || p.pos.y - sy > 440) continue;
    if (fr.d2 < bestD) { bestD = fr.d2; best = piece; }
  }
  return best;
}

export function botInput(map, p, bot) {
  const idx = nearestPathIndex(map, p, bot);
  const path = map.path;
  const input = { yaw: p.yaw, forward: false, back: false, left: false, right: false, duck: false, walk: false, jump: false };
  tryGapJump(map, p, bot);

  let piece = null;
  if (p.onRamp && p.rampSurface) piece = map.pieces[p.rampSurface.pieceId];
  else if (!p.onGround && !p.onRamp) piece = rampUnderfoot(map, p);
  if (piece) {
    const fr = rampFrame(piece, p.pos.x, p.pos.z);
    const sign = piece.side === 'left' ? 1 : -1;
    // Lateral offset in the local frame; positive = toward the high wall.
    const lx = Math.sin(fr.h), lz = -Math.cos(fr.h);
    const offX = p.pos.x - fr.px, offZ = p.pos.z - fr.pz;
    const lateral = offX * lx + offZ * lz; // + = toward left
    const highOff = lateral * sign;
    // progress along this ramp (for trace)
    let s = 0;
    for (let i = 0; i < fr.i; i++) s += Math.hypot(piece.stations[i + 1].x - piece.stations[i].x, piece.stations[i + 1].z - piece.stations[i].z);
    s += fr.t * fr.len;
    const error = highOff - bot.targetHigh;
    let beta = error * bot.gain * DEG;
    beta = Math.max(bot.minBeta * DEG, Math.min(bot.maxBeta * DEG, beta));
    // Anticipate the curve: aim at the ribbon tangent a little further ahead
    // along this piece, so fast runs turn into the carve instead of lagging it.
    const totalLen = piece.length || 1;
    const sLook = Math.min(totalLen - 0.5, s + bot.lookAhead * (0.55 + 0.45 * Math.min(1, p.speed2d / 1200)));
    const st = piece.stations;
    const tLook = (sLook / totalLen) * (st.length - 1);
    const iL = Math.min(st.length - 2, Math.max(0, Math.floor(tLook)));
    const fL = Math.max(0, Math.min(1, tLook - iL));
    const lookH = st[iL].h + (st[iL + 1].h - st[iL].h) * fL;
    const viewH = lookH + sign * beta;
    input.yaw = yawFromDir(Math.cos(viewH), Math.sin(viewH));
    if (sign > 0) input.left = true; else input.right = true;
    bot.dbg = { mode: 'ramp', piece: piece.id, highOff, beta: beta / DEG, s, frac: s / piece.length };
    return input;
  }

  // Grounded / airborne off-ramp: steer toward a look-ahead on the course.
  // While flying across a gap, aim at a point on the landing ribbon beyond
  // the gap's far edge so the steering target never falls behind us even on
  // very wide gaps.
  let gapTarget = null;
  if (!p.onGround && !p.onRamp && map.gaps) {
    for (const g of map.gaps) {
      const fx = Math.cos(g.heading), fz = Math.sin(g.heading);
      const lx = Math.sin(g.heading), lz = -Math.cos(g.heading);
      const dx = p.pos.x - g.start.x, dz = p.pos.z - g.start.z;
      const along = dx * fx + dz * fz;
      const lat = Math.abs(dx * lx + dz * lz);
      if (along > -140 && along < g.dist + 120 && lat < 620 && p.pos.y > g.end.y - 700) {
        gapTarget = { x: g.end.x + fx * 650, z: g.end.z + fz * 650 };
        break;
      }
    }
  }
  const target = gapTarget || lookaheadPoint(map, idx, bot.lookahead);
  let dx = target.x - p.pos.x, dz = target.z - p.pos.z;
  const len = Math.hypot(dx, dz) || 1;
  input.yaw = yawFromDir(dx / len, dz / len);
  input.forward = true;
  bot.dbg = { mode: 'flat', target, idx };

  // Jump from the end of one ramp to the next just before the take-off edge.
  // Speed-scaled window so fast runs never skip the edge in a single tick.
  return input;
}

/** Run an entire course from spawn. Returns {finished, time, zones, bot, player}. */
export function runCourse(mapId, opts = {}) {
  const map = typeof mapId === 'string' ? getMap(mapId) : mapId;
  const p = createPlayer(map);
  const bot = createBot(map, opts);
  const dt = 1 / PHYS.TICK_RATE;
  const maxTicks = opts.maxTicks ?? 128 * 180;
  const trace = opts.trace ?? false;
  let time = 0;
  let started = false;
  let stage = 0; // index into map.zones
  const splits = [];
  let maxSpeed = 0;
  let maxHeight = 0;
  const startZone = map.zones[0];
  let inStart = true;

  const inside = (z) => {
    const d = Math.hypot(p.pos.x - z.x, p.pos.z - z.z);
    return d <= z.radius && Math.abs(p.pos.y - z.y) <= z.yTolerance;
  };

  for (let tick = 0; tick < maxTicks; tick++) {
    const input = botInput(map, p, bot);
    tickPlayer(p, map, input, dt);
    if (started) time += dt;
    maxSpeed = Math.max(maxSpeed, p.speed2d);
    maxHeight = Math.max(maxHeight, p.pos.y);

    // Leaving the start pad starts the clock.
    if (!started) {
      if (inside(startZone)) inStart = true;
      else if (inStart) { started = true; inStart = false; }
    }

    // Stage triggers.
    if (started && stage + 1 < map.zones.length) {
      const z = map.zones[stage + 1];
      if (inside(z)) {
        stage++;
        splits.push(time);
        if (trace) console.log(`  >> ${z.label} at ${time.toFixed(3)}s`);
        if (z.kind === 'finish') {
          return { map: map.id, finished: true, time, splits, maxSpeed, p, bot, tick };
        }
      }
    }

    if (trace && tick % 128 === 0) {
      console.log(
        `${(tick / 128).toFixed(1).padStart(5)}s ` +
        `pos=(${p.pos.x.toFixed(0)},${p.pos.y.toFixed(0)},${p.pos.z.toFixed(0)}) ` +
        `spd=${p.speed2d.toFixed(0).padStart(4)} ` +
        `${p.onRamp ? 'SURF ' + bot.dbg.piece + ' off=' + (bot.dbg.highOff ?? 0).toFixed(0) + ' β=' + (bot.dbg.beta ?? 0).toFixed(1) : p.onGround ? 'GROUND' : 'AIR  '}` +
        ` z${bot.dbg.mode === 'flat' ? bot.dbg.idx : '-'}${bot.dbg.jump != null ? ' J' + bot.dbg.jump : ''}${p.padCooldown > 0.4 ? ' PAD' : ''}`
      );
    }

    if (p.pos.y < map.killY) {
      return { map: map.id, finished: false, reason: 'fell', time, splits, maxSpeed, p, bot, tick, stage };
    }
    // Stuck detection: not moving for > 6 seconds while grounded/ramp.
    if (tick % 128 === 0) {
      if (p.speed2d < 20) bot.stalls++; else bot.stalls = 0;
      if (bot.stalls > 8) {
        return { map: map.id, finished: false, reason: 'stalled', time, splits, maxSpeed, p, bot, tick, stage };
      }
    }
  }
  return { map: map.id, finished: false, reason: 'timeout', time, splits, maxSpeed, p, bot, tick: maxTicks, stage };
}

if (import.meta.main) {
  const args = Deno.args.filter((a) => !a.startsWith('--'));
  const trace = Deno.args.includes('--trace');
  const ids = args.length ? args : MAP_IDS;
  let failed = false;
  for (const id of ids) {
    const map = getMap(id);
    const res = runCourse(map, { trace });
    if (res.finished) {
      console.log(`✓ ${map.codename.padEnd(14)} clear ${res.time.toFixed(3)}s  splits [${res.splits.map((s) => s.toFixed(2)).join(', ')}]  top ${res.maxSpeed.toFixed(0)} u/s  par ${map.par}s`);
    } else {
      failed = true;
      console.log(`✗ ${map.codename.padEnd(14)} ${res.reason} at t=${res.time.toFixed(2)}s stage=${res.stage} pos=(${res.p.pos.x.toFixed(0)},${res.p.pos.y.toFixed(0)},${res.p.pos.z.toFixed(0)}) dbg=${JSON.stringify(res.bot.dbg)}`);
    }
    if (trace) console.log('  trace:', res.bot.trace.slice(0, 0));
  }
  if (failed) Deno.exit(1);
}
