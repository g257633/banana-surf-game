// Movement + glass-course sanity tests. Run with:
//   deno test -A test/
import { getMap, MAP_IDS } from '../src/maps.js';
import { PHYS, createPlayer, tickPlayer, resetPlayer, yawFromDir } from '../src/physics.js';
import { runCourse } from '../tools/bot.js';

const DT = 1 / PHYS.TICK_RATE;
function assert(cond, msg = 'assertion failed') { if (!cond) throw new Error(msg); }
function assertEquals(a, b, msg = '') { if (a !== b) throw new Error(`${msg} (expected ${b}, got ${a})`); }
function assertAlmostEquals(a, b, eps = 1e-6, msg = '') { if (Math.abs(a - b) > eps) throw new Error(`${msg} (expected ${b} ± ${eps}, got ${a})`); }
const NO_INPUT = { forward: false, back: false, left: false, right: false, jump: false, duck: false, walk: false };

/** Minimal synthetic world: one giant flat glass floor. */
function flatWorld() {
  return {
    surfaces: [{
      corners: [[-8000, 0, -8000], [8000, 0, -8000], [8000, 0, 8000], [-8000, 0, 8000]],
      footprint: [[-8000, -8000], [8000, -8000], [8000, 8000], [-8000, 8000]],
      normal: { x: 0, y: 1, z: 0 }, d: 0, walkable: true, kind: 'flat', bank: null, slope: 0,
    }],
    boxes: [], walls: [], gaps: [], jumpPads: [], killY: -4000,
  };
}

Deno.test('spawn is stable on the start pad of every route', () => {
  for (const id of MAP_IDS) {
    const map = getMap(id);
    const p = createPlayer(map);
    for (let i = 0; i < 128; i++) tickPlayer(p, map, { ...NO_INPUT, yaw: p.yaw }, DT);
    assert(p.onGround, `${id}: should be grounded at spawn`);
    assert(!p.onRamp, `${id}: spawn is a flat pad`);
    assertAlmostEquals(p.pos.y, map.spawn.y, 0.2, `${id}: should not sink or float`);
    assertAlmostEquals(p.speed2d, 0, 0.01, `${id}: should not drift`);
  }
});

Deno.test('walking speed is 250 u/s and friction stops the player', () => {
  const map = flatWorld();
  const spawn = { x: 0, y: 0, z: 0, yaw: Math.PI };
  const p = createPlayer(map, spawn);
  p.onGround = true;
  for (let i = 0; i < 128; i++) tickPlayer(p, map, { ...NO_INPUT, forward: true, yaw: spawn.yaw }, DT);
  assertAlmostEquals(p.speed2d, 250, 2, 'walking speed should approach 250 u/s');
  for (let i = 0; i < 128; i++) tickPlayer(p, map, { ...NO_INPUT, yaw: spawn.yaw }, DT);
  assert(p.speed2d < 5, `friction should stop the player (got ${p.speed2d})`);
});

Deno.test('jump leaves the ground with Source jump impulse', () => {
  const map = getMap('cove');
  const p = createPlayer(map);
  tickPlayer(p, map, { ...NO_INPUT, yaw: map.spawn.yaw }, DT);
  assert(p.onGround, 'grounded before jumping');
  p.jumpBuffer = 0.1;
  tickPlayer(p, map, { ...NO_INPUT, yaw: map.spawn.yaw }, DT);
  assert(!p.onGround, 'airborne after jump');
  assert(p.vel.y > 280, `jump velocity should be ~300 u/s (got ${p.vel.y})`);
  let apex = p.pos.y;
  for (let i = 0; i < 70; i++) { tickPlayer(p, map, { ...NO_INPUT, yaw: map.spawn.yaw }, DT); apex = Math.max(apex, p.pos.y); }
  assert(apex - map.spawn.y > 50 && apex - map.spawn.y < 64, `jump height ~57u (got ${apex - map.spawn.y})`);
});

Deno.test('air strafing while steering builds speed', () => {
  const map = flatWorld();
  const spawn = { x: 0, y: 5000, z: 0, yaw: Math.PI }; // forward = +Z
  const DEG = Math.PI / 180;
  const p = createPlayer(map, spawn);
  p.onGround = false; p.onRamp = false;
  p.vel.x = 0; p.vel.z = 800;
  let yaw = spawn.yaw;
  for (let i = 0; i < 128; i++) {
    yaw -= 120 * DEG * DT; // hold D while smoothly looking right
    tickPlayer(p, map, { ...NO_INPUT, right: true, yaw }, DT);
  }
  assert(p.speed2d > 800 * 1.08, `air strafe should build speed over 1s (got ${p.speed2d.toFixed(1)})`);

  // Holding forward in the air keeps momentum but does not add speed.
  const q = createPlayer(map, spawn);
  q.onGround = false; q.onRamp = false;
  q.vel.x = 0; q.vel.z = 800;
  for (let i = 0; i < 128; i++) tickPlayer(q, map, { ...NO_INPUT, forward: true, yaw: spawn.yaw }, DT);
  assert(Math.abs(q.speed2d - 800) < 5, `plain forward air travel should not gain speed (got ${q.speed2d.toFixed(1)})`);
});

Deno.test('steep glass clips gravity into a downhill slide', () => {
  const map = getMap('cove');
  const ramp = map.pieces.find((pc) => pc.slope > 0);
  const surf = map.surfaces.find((s) => s.pieceId === ramp.id && s.segment === 0);
  assert(surf.normal.y < PHYS.STANDABLE, 'ramp should not be walkable');
  const p = createPlayer(map);
  const s0 = ramp.stations[0], s1 = ramp.stations[1];
  const frac = 0.15;
  p.pos.x = s0.x + (s1.x - s0.x) * frac;
  p.pos.z = s0.z + (s1.z - s0.z) * frac;
  const n = surf.normal, d = surf.d;
  const halfH = PHYS.STAND_HEIGHT * 0.5;
  const sup = Math.abs(n.x) * PHYS.HULL_RADIUS + Math.abs(n.y) * halfH + Math.abs(n.z) * PHYS.HULL_RADIUS;
  p.pos.y = (d + sup - n.x * p.pos.x - n.z * p.pos.z) / n.y - halfH + 0.5;
  p.vel.x = 0; p.vel.y = 0; p.vel.z = 250;
  const startX = p.pos.x, startY = p.pos.y;
  let sawRamp = false;
  for (let i = 0; i < 60; i++) { tickPlayer(p, map, { ...NO_INPUT, yaw: map.spawn.yaw }, DT); sawRamp ||= p.onRamp; }
  assert(sawRamp, 'should register a ramp contact');
  assert(p.pos.x < startX - 2, 'high-left glass should slide the player toward the low side');
  assert(p.pos.y < startY - 1, 'sliding downhill should lose height');
  assert(p.speed2d > 260, 'gravity along the ramp should add speed');
});

Deno.test('holding Space auto-hops and keeps horizontal momentum', () => {
  const map = flatWorld();
  const spawn = { x: 0, y: 0, z: 0, yaw: Math.PI }; // forward = +Z
  const p = createPlayer(map, spawn);
  p.onGround = true;
  let jumps = 0, lastJump = p.lastJumpTick;
  for (let i = 0; i < 128 * 3; i++) {
    tickPlayer(p, map, { ...NO_INPUT, forward: true, jump: true, yaw: spawn.yaw }, DT);
    if (p.lastJumpTick !== lastJump) { lastJump = p.lastJumpTick; jumps++; }
  }
  assert(jumps >= 4, `holding Space should auto-hop repeatedly (got ${jumps} hops)`);
  assert(p.pos.z > 500, 'auto-hop should keep moving forward');
  assert(p.speed2d > 245, `auto-hopping must not scrub speed (got ${p.speed2d})`);
});

Deno.test('jumping from a surf surface is allowed and preserves horizontal momentum', () => {
  const map = flatWorld();
  const spawn = { x: 0, y: 0, z: -3000, yaw: Math.PI };
  const p = createPlayer(map, spawn);
  p.onGround = false; p.onRamp = true; p.rampBank = 'left';
  p.vel.x = 35; p.vel.z = 640; p.vel.y = -20;
  p.jumpBuffer = 0.16;
  tickPlayer(p, map, { ...NO_INPUT, yaw: spawn.yaw }, DT);
  assert(!p.onRamp, 'should have left the surf surface');
  assert(p.vel.y > 290, `jump should kick upward (got ${p.vel.y})`);
  assertAlmostEquals(p.vel.x, 35, 8, 'horizontal x momentum should carry through the hop');
  assert(p.vel.z > 630, `horizontal z momentum should carry through the hop (got ${p.vel.z})`);
});

Deno.test('glass walls block solid faces but let you fly through the ring', () => {
  const map = flatWorld();
  const wall = {
    x: 0, y: 0, z: 0, heading: Math.PI / 2, fx: 1, fz: 0, lx: 0, lz: -1,
    halfW: 700, halfH: 500, halfT: 12, holeU: 0, holeV: 260, holeHalfW: 100, holeHalfH: 80,
  };
  map.walls.push(wall);
  // Walking on the floor (y 0) is far below the hole (centre 260) -> blocked.
  const p = createPlayer(map, { x: 0, y: 0, z: -150, yaw: -Math.PI / 2 });
  p.onGround = true;
  for (let i = 0; i < 128 * 2; i++) tickPlayer(p, map, { ...NO_INPUT, forward: true, yaw: -Math.PI / 2 }, DT);
  assert(p.pos.z < -20, `wall should stop a grounded runner well before the plane (got z=${p.pos.z})`);
  // Release forward: with the wall in the way the player stays pinned, then stops.
  for (let i = 0; i < 64; i++) tickPlayer(p, map, { ...NO_INPUT, yaw: -Math.PI / 2 }, DT);
  assert(p.pos.z < -20, 'wall should keep blocking while standing still');
  assert(p.speed2d < 20, 'speed should settle once no longer pushing into the wall');
  // Flying at ring height passes straight through.
  const q = createPlayer(map, { x: 0, y: 260 - PHYS.STAND_HEIGHT * 0.5, z: -120, yaw: -Math.PI / 2 });
  q.vel.z = 700; q.onGround = false;
  for (let i = 0; i < 40; i++) tickPlayer(q, map, { ...NO_INPUT, yaw: -Math.PI / 2 }, DT);
  assert(q.pos.z > 60, `flying through the ring should pass the wall (got z=${q.pos.z})`);
});

Deno.test('every route has long glass ribbons, ramp-to-ramp jumps and at least one ring wall', () => {
  for (const id of MAP_IDS) {
    const map = getMap(id);
    const rampLen = map.pieces.filter((p) => p.kind === 'ramp').reduce((a, p) => a + p.length, 0);
    const gaps = map.gaps.filter((g) => g.needsJump).length;
    assert(rampLen >= 12000, `${id}: should have long surf surfaces (got ${rampLen})`);
    assert(gaps >= 2, `${id}: should have multiple ramp-to-ramp jumps (got ${gaps})`);
    assert(map.walls.length >= 1, `${id}: should include at least one glass wall with a ring`);
    assert(map.pieces.filter((p) => p.kind === 'ramp' && Math.abs(p.turn) > 30).length >= 2, `${id}: should include long carved curves`);
  }
});

Deno.test('routes wind, climb/dive, space jumps out and get harder in order', () => {
  let prevPar = 0;
  for (let mi = 0; mi < MAP_IDS.length; mi++) {
    const id = MAP_IDS[mi];
    const map = getMap(id);
    assert(map.index === mi + 1, `${id}: index should follow the route order`);
    assert(map.par > prevPar, `${id}: par should grow with the route order (${map.par} vs ${prevPar})`);
    prevPar = map.par;

    let minY = Infinity, maxY = -Infinity, absRise = 0;
    for (const p of map.pieces) {
      if (p.kind === 'ramp') absRise += Math.abs(p.rise || 0);
      for (const st of p.stations) {
        minY = Math.min(minY, st.y, st.L[1], st.R[1]);
        maxY = Math.max(maxY, st.y, st.L[1], st.R[1]);
      }
    }
    assert(maxY - minY >= 900, `${id}: should have a real elevation range (got ${(maxY - minY).toFixed(0)})`);
    assert(absRise >= 1500, `${id}: should climb and dive across the route (got ${absRise.toFixed(0)})`);

    const turns = map.pieces.filter((p) => p.kind === 'ramp' && Math.abs(p.turn) >= 85);
    assert(turns.length >= 2, `${id}: should have real sweeping turns (got ${turns.length})`);
    const signs = new Set(turns.map((p) => Math.sign(p.turn)));
    const totalTurn = turns.reduce((a, p) => a + Math.abs(p.turn), 0);
    assert(signs.size === 2 || totalTurn >= 360, `${id}: should zigzag both ways or coil in a spiral (turn ${totalTurn.toFixed(0)}°)`);

    const gaps = map.gaps.filter((g) => g.needsJump);
    const maxGap = Math.max(...gaps.map((g) => g.dist));
    const totalGap = gaps.reduce((a, g) => a + g.dist, 0);
    assert(gaps.length >= 2, `${id}: should have multiple ramp-to-ramp jumps`);
    assert(maxGap >= 550, `${id}: should have real gaps (got ${maxGap})`);
    assert(totalGap >= 1800, `${id}: should accumulate real gap distance (got ${totalGap})`);
    assert(map.walls.length >= 1, `${id}: should include at least one glass ring wall`);
    const finZone = map.zones[map.zones.length - 1];
    assert(finZone.kind === 'finish', `${id}: last zone should be the finish`);
    assert(finZone.radius >= 560 && finZone.yTolerance >= 600,
      `${id}: finish zone must cover the whole hoop (got r=${finZone.radius}, yTol=${finZone.yTolerance})`);
    if (map.index >= 6) {
      assert(gaps.length >= 4, `${id}: advanced routes should have 4+ jumps (got ${gaps.length})`);
      assert(totalGap >= 3500, `${id}: advanced routes should space out their jumps (got ${totalGap})`);
    }
    // Ring-wall holes sit right on the ballistic flight arc.
    for (const w of map.walls) {
      const g = map.gaps[w.gapId];
      const tWall = (g.dist * 0.5) / w.designSpeed;
      const arc = PHYS.JUMP_VELOCITY * tWall - 0.5 * PHYS.GRAVITY * tWall * tWall;
      const holeWorldY = w.y + w.holeV;
      assert(Math.abs(holeWorldY - (g.start.y + arc + PHYS.STAND_HEIGHT * 0.5)) < 1,
        `${id}: ring hole ${w.id} should align with the jump arc`);
    }
  }
});

Deno.test('autopilot bot clears every route at speed', () => {
  for (const id of MAP_IDS) {
    const map = getMap(id);
    const res = runCourse(map);
    assert(res.finished, `${id}: bot failed (${res.reason})`);
    assert(res.time < map.par * 1.2, `${id}: bot time ${res.time.toFixed(2)}s is unexpectedly slow vs par ${map.par}s`);
    assert(res.maxSpeed > 1000, `${id}: bot should reach real surf speed (got ${res.maxSpeed.toFixed(0)} u/s)`);
  }
});
