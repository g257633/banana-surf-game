// Banana Surf Game — movement core.
// A clean-room Source-style movement model: 128 Hz fixed tick, walkable
// surfaces require normal.y >= 0.7, steeper faces clip velocity and turn
// gravity into glide. No DOM / Three.js imports so the simulator can run
// headless (see tools/).

export const PHYS = Object.freeze({
  TICK_RATE: 128,
  GRAVITY: 800,
  JUMP_VELOCITY: 301.993377,
  MAX_SPEED: 250,
  GROUND_ACCEL: 10,
  AIR_ACCEL: 180,
  AIR_SPEED_CAP: 60,
  FLOW_GAIN: 340,
  FLOW_MAX: 2300,
  FRICTION: 5.2,
  STOP_SPEED: 80,
  MAX_VELOCITY: 5000,
  STANDABLE: 0.7,
  HULL_RADIUS: 16,
  STAND_HEIGHT: 72,
  DUCK_HEIGHT: 54,
  STAND_EYE: 64,
  DUCK_EYE: 46,
  WALK_MULT: 0.52,
  DUCK_MULT: 0.34,
  STEP_SNAP: 48,
  RAMP_SNAP: 22,
  SUBSTEP_LEN: 6,
  COLLISION_EPS: 0.03125,
});

const V = {
  zero: () => ({ x: 0, y: 0, z: 0 }),
};

/** Unit-ish forward vector on the XZ plane for a camera yaw. */
export function forwardFromYaw(yaw) {
  return { x: -Math.sin(yaw), z: -Math.cos(yaw) };
}

/** Camera yaw that looks along a heading vector (x,z). */
export function yawFromDir(x, z) {
  return Math.atan2(-x, -z);
}

/** Point in convex 2D polygon (footprint); works for either winding. */
export function pointInConvexPoly(px, pz, pts) {
  let pos = 0;
  let neg = 0;
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const cross = (b[0] - a[0]) * (pz - a[1]) - (b[1] - a[1]) * (px - a[0]);
    if (cross > 1e-6) pos++;
    else if (cross < -1e-6) neg++;
    if (pos && neg) return false;
  }
  return true;
}

function hullHalf(player) {
  const height = player.ducked ? PHYS.DUCK_HEIGHT : PHYS.STAND_HEIGHT;
  return { x: PHYS.HULL_RADIUS, y: height * 0.5, z: PHYS.HULL_RADIUS };
}

function hullCenter(player) {
  const height = player.ducked ? PHYS.DUCK_HEIGHT : PHYS.STAND_HEIGHT;
  return { x: player.pos.x, y: player.pos.y + height * 0.5, z: player.pos.z };
}

/** Create a fresh player state at map.spawn (feet origin). */
export function createPlayer(map, spawn = map.spawn) {
  return {
    pos: { x: spawn.x, y: spawn.y, z: spawn.z },
    vel: V.zero(),
    yaw: spawn.yaw ?? 0,
    pitch: 0,
    ducked: false,
    duckAmount: 0,
    onGround: false,
    onRamp: false,
    rampNormal: null,
    rampBank: null,
    rampSurface: null,
    groundSurface: null,
    jumpBuffer: 0,
    padCooldown: 0,
    lastPadTick: -999,
    ticks: 0,
    fell: false,
    speed2d: 0,
    speed3d: 0,
    lastJumpTick: -999,
    prevY: spawn.y,
  };
}

/** Teleport and zero momentum. */
export function resetPlayer(player, spawn) {
  player.pos.x = spawn.x;
  player.pos.y = spawn.y;
  player.pos.z = spawn.z;
  player.vel.x = 0;
  player.vel.y = 0;
  player.vel.z = 0;
  player.yaw = spawn.yaw ?? player.yaw;
  player.pitch = 0;
  player.onGround = false;
  player.onRamp = false;
  player.rampNormal = null;
  player.rampBank = null;
  player.rampSurface = null;
  player.groundSurface = null;
  player.jumpBuffer = 0;
  player.padCooldown = 0;
  player.lastPadTick = -999;
  player.ducked = false;
  player.fell = false;
  player.speed2d = 0;
  player.speed3d = 0;
  player.prevY = spawn.y;
}

/**
 * Advance the player by one fixed tick.
 * input: { forward, back, left, right, duck, walk, yaw }
 * (yaw defaults to player.yaw; jump is queued through player.jumpBuffer).
 */
export function tickPlayer(player, map, input, dt = 1 / PHYS.TICK_RATE) {
  player.ticks++;
  player.prevY = player.pos.y;

  // --- Duck state (hull swap) -------------------------------------------
  const wantDuck = !!input.duck;
  if (wantDuck) {
    player.ducked = true;
  } else if (player.ducked) {
    // Unduck only if there is head room. A cheap probe against surfaces.
    player.ducked = false;
    if (overlapsAfterUnduck(player, map)) player.ducked = true;
  }
  player.duckAmount += ((player.ducked ? 1 : 0) - player.duckAmount) * Math.min(1, dt * 18);

  // --- Wish direction from yaw ------------------------------------------
  const yaw = input.yaw ?? player.yaw;
  player.yaw = yaw;
  let fm = (input.forward ? 1 : 0) - (input.back ? 1 : 0);
  let sm = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  // Quality-of-life surf rule: while riding a ramp, a held strafe key fully
  // defines the wish direction. Without this, players who keep W held while
  // strafing saturate the 30 u/s air-acceleration budget with forward speed
  // and get no strafe force at all. Pure strafe play is unchanged.
  if (player.onRamp && sm !== 0) fm = 0;
  let wx = 0;
  let wz = 0;
  if (fm !== 0 || sm !== 0) {
    const sy = Math.sin(yaw);
    const cy = Math.cos(yaw);
    // forward = (-sin, -cos), right = (cos, -sin)
    wx = -sy * fm + cy * sm;
    wz = -cy * fm - sy * sm;
    const len = Math.hypot(wx, wz);
    wx /= len;
    wz /= len;
  }

  // Style-boost multiplier from banana tricks (1.0 by default). Scales the
  // ground stride target and the surf flow ceiling so a full meter is a real
  // top-speed multiplier, not just a one-off nudge.
  const boost = Math.max(0.25, Math.min(2.5, input.boost ?? 1));

  // --- Half gravity (StartGravity) --------------------------------------
  player.vel.y -= PHYS.GRAVITY * 0.5 * dt;

  // --- Jump / auto-hop ---------------------------------------------------
  // Holding jump hops again the moment you touch ground OR a surf ramp.
  // Momentum is never capped or scrubbed on a hop: horizontal velocity is
  // carried straight through the jump tick (friction is skipped too).
  player.jumpBuffer = Math.max(0, player.jumpBuffer - dt);
  const wantsJump = !!input.jump || player.jumpBuffer > 0;
  let jumped = false;
  if (wantsJump && (player.onGround || player.onRamp)) {
    // When hopping off ground, take a healthy stride into the jump so that
    // holding W + Space from a standstill (or after a landing) picks up speed
    // instead of bunny-hopping on the spot.
    if (player.onGround && (wx !== 0 || wz !== 0)) {
      const strideMult = player.ducked ? PHYS.DUCK_MULT : input.walk ? PHYS.WALK_MULT : 1;
      groundAccelerate(player, wx, wz, PHYS.MAX_SPEED * strideMult * boost, 55, dt);
    }
    player.vel.y = PHYS.JUMP_VELOCITY;
    player.onGround = false;
    player.onRamp = false;
    player.rampNormal = null;
    player.rampBank = null;
    player.rampSurface = null;
    player.groundSurface = null;
    player.jumpBuffer = 0;
    jumped = true;
    player.lastJumpTick = player.ticks;
  }

  // --- Friction / acceleration ------------------------------------------
  if (player.onGround && !jumped) {
    applyFriction(player, dt);
    const mult = player.ducked ? PHYS.DUCK_MULT : input.walk ? PHYS.WALK_MULT : 1;
    groundAccelerate(player, wx, wz, PHYS.MAX_SPEED * mult * boost, PHYS.GROUND_ACCEL, dt);
  } else {
    airAccelerate(player, wx, wz, PHYS.MAX_SPEED, PHYS.AIR_ACCEL, dt);
    // Surf flow: holding the strafe key into the ramp's high wall pumps speed
    // along your current horizontal direction. Let go or pick the wrong key
    // and the pump stops (and gravity pulls you off the low side).
    const pumping = player.onRamp &&
      ((player.rampBank === 'left' && input.left) || (player.rampBank === 'right' && input.right));
    if (pumping) {
      const hsp = Math.hypot(player.vel.x, player.vel.z);
      if (hsp > 40) {
        const flowMax = PHYS.FLOW_MAX * boost;
        const gain = PHYS.FLOW_GAIN * dt * Math.max(0, 1 - hsp / flowMax);
        player.vel.x += (player.vel.x / hsp) * gain;
        player.vel.z += (player.vel.z / hsp) * gain;
      }
    }
  }

  // --- Integrate + collide ----------------------------------------------
  const wasAirborne = !player.onGround && !player.onRamp;
  const snapRamp = player.onRamp && !jumped;
  const preMoveSpeed = Math.hypot(player.vel.x, player.vel.y, player.vel.z);
  const contacts = moveAndCollide(player, map, dt, snapRamp);

  // Landing on a surf ramp keeps your momentum: clip removes the into-surface
  // part of velocity, then we restore the pre-landing speed along the ramp.
  if (wasAirborne) {
    let rampContact = null;
    for (const c of contacts) {
      if (c.ny > 0.05 && c.ny < PHYS.STANDABLE) rampContact = c;
    }
    if (rampContact) {
      const sp = Math.hypot(player.vel.x, player.vel.y, player.vel.z);
      if (sp > 1 && sp < preMoveSpeed) {
        const k = preMoveSpeed / sp;
        player.vel.x *= k; player.vel.y *= k; player.vel.z *= k;
      }
    }
  }

  // --- Finish gravity ----------------------------------------------------
  player.vel.y -= PHYS.GRAVITY * 0.5 * dt;

  // Per-axis velocity clamp (Source's sv_maxvelocity).
  const mv = PHYS.MAX_VELOCITY;
  if (player.vel.x > mv) player.vel.x = mv;
  else if (player.vel.x < -mv) player.vel.x = -mv;
  if (player.vel.y > mv) player.vel.y = mv;
  else if (player.vel.y < -mv) player.vel.y = -mv;
  if (player.vel.z > mv) player.vel.z = mv;
  else if (player.vel.z < -mv) player.vel.z = -mv;

  // --- Categorize contacts ----------------------------------------------
  let ground = null;
  let ramp = null;
  let rampScore = -Infinity;
  for (const c of contacts) {
    if (c.ny >= PHYS.STANDABLE) {
      if (!ground || c.ny > ground.ny + 1e-4) ground = c;
    } else if (c.ny > 0.05 && c.ny < PHYS.STANDABLE) {
      // Prefer the steepest/most recent ramp contact.
      const score = c.order;
      if (score > rampScore) {
        rampScore = score;
        ramp = c;
      }
    }
  }

  player.onGround = !!ground && player.vel.y <= 1.5;
  player.groundSurface = player.onGround ? ground.surface : null;
  if (ramp) {
    player.onRamp = true;
    player.rampNormal = { x: ramp.nx, y: ramp.ny, z: ramp.nz };
    player.rampBank = ramp.surface?.bank ?? null;
    player.rampSurface = ramp.surface ?? null;
  } else {
    player.onRamp = false;
    player.rampNormal = null;
    player.rampBank = null;
    player.rampSurface = null;
  }
  // Standing on a walkable surface counts as ground even if a seam grazed us.
  if (player.onGround) {
    player.onRamp = false;
  }

  // Bounce pads: launch the player with a forward boost when they roll over one.
  applyJumpPads(player, map, dt);

  player.speed2d = Math.hypot(player.vel.x, player.vel.z);
  player.speed3d = Math.hypot(player.vel.x, player.vel.y, player.vel.z);
  return player;
}

function applyJumpPads(player, map, dt) {
  if (player.padCooldown > 0) player.padCooldown = Math.max(0, player.padCooldown - dt);
  const pads = map.jumpPads;
  if (!pads || !pads.length || player.padCooldown > 0) return;
  for (const pad of pads) {
    const dx = player.pos.x - pad.x;
    const dz = player.pos.z - pad.z;
    if (dx * dx + dz * dz > pad.radius * pad.radius) continue;
    if (player.pos.y < pad.y - 50 || player.pos.y > pad.y + 95) continue;
    // launch straight up, keep or raise speed along the pad's direction
    player.vel.y = Math.max(player.vel.y, pad.power);
    const along = player.vel.x * pad.dirX + player.vel.z * pad.dirZ;
    if (along < pad.boost) {
      const add = pad.boost - along;
      player.vel.x += pad.dirX * add;
      player.vel.z += pad.dirZ * add;
    }
    player.padCooldown = 0.55;
    player.lastPadTick = player.ticks;
    player.onGround = false;
    player.onRamp = false;
    player.rampNormal = null;
    player.rampBank = null;
    player.rampSurface = null;
    player.groundSurface = null;
    break;
  }
}

function applyFriction(player, dt) {
  const speed = Math.hypot(player.vel.x, player.vel.z);
  if (speed < 0.001) return;
  const control = speed < PHYS.STOP_SPEED ? PHYS.STOP_SPEED : speed;
  const drop = control * PHYS.FRICTION * dt;
  const newspeed = Math.max(0, speed - drop);
  if (newspeed !== speed) {
    const scale = newspeed / speed;
    player.vel.x *= scale;
    player.vel.z *= scale;
  }
}

function groundAccelerate(player, wx, wz, wishspeed, accel, dt) {
  if (wx === 0 && wz === 0) return;
  const current = player.vel.x * wx + player.vel.z * wz;
  const add = wishspeed - current;
  if (add <= 0) return;
  // Source uses the uncapped wishspeed for the acceleration rate; with the
  // 250 u/s knife speed the difference is tiny, but keep the convention.
  const accelSpeed = Math.min(accel * PHYS.MAX_SPEED * dt, add);
  player.vel.x += wx * accelSpeed;
  player.vel.z += wz * accelSpeed;
}

function airAccelerate(player, wx, wz, wishspeed, accel, dt) {
  if (wx === 0 && wz === 0) return;
  const wishspd = Math.min(wishspeed, PHYS.AIR_SPEED_CAP);
  const current = player.vel.x * wx + player.vel.y * 0 + player.vel.z * wz;
  const add = wishspd - current;
  if (add <= 0) return;
  const accelSpeed = Math.min(accel * wishspeed * dt, add);
  player.vel.x += wx * accelSpeed;
  player.vel.z += wz * accelSpeed;
}

function clipVelocity(vel, nx, ny, nz) {
  const backoff = vel.x * nx + vel.y * ny + vel.z * nz;
  if (backoff < 0) {
    vel.x -= nx * backoff;
    vel.y -= ny * backoff;
    vel.z -= nz * backoff;
  }
}

function overlapsAfterUnduck(player, map) {
  const c = { x: player.pos.x, y: player.pos.y + PHYS.STAND_HEIGHT * 0.5, z: player.pos.z };
  const half = { x: PHYS.HULL_RADIUS, y: PHYS.STAND_HEIGHT * 0.5, z: PHYS.HULL_RADIUS };
  for (const s of map.surfaces) {
    if (!pointInConvexPoly(c.x, c.z, s.footprint)) continue;
    const n = s.normal;
    const support = half.x * Math.abs(n.x) + half.y * Math.abs(n.y) + half.z * Math.abs(n.z);
    const pen = s.d + support - (n.x * c.x + n.y * c.y + n.z * c.z);
    if (pen > 1 && pen < PHYS.STEP_SNAP) return true;
  }
  for (const b of map.boxes) {
    if (
      c.x > b.minX - half.x && c.x < b.maxX + half.x &&
      c.y > b.minY - half.y && c.y < b.maxY + half.y &&
      c.z > b.minZ - half.z && c.z < b.maxZ + half.z
    ) return true;
  }
  return false;
}

/**
 * Move the hull and resolve collisions against surfaces (finite planes)
 * and AABBs. Returns the contact normals observed this tick, newest last.
 */
function moveAndCollide(player, map, dt, snapRamp = false) {
  const speed = Math.hypot(player.vel.x, player.vel.y, player.vel.z);
  const dist = speed * dt;
  const steps = Math.min(8, Math.max(1, Math.ceil(dist / PHYS.SUBSTEP_LEN)));
  const sub = dt / steps;
  const contacts = [];
  let order = 0;

  for (let step = 0; step < steps; step++) {
    const c = hullCenter(player);
    c.x += player.vel.x * sub;
    c.y += player.vel.y * sub;
    c.z += player.vel.z * sub;

    for (let iter = 0; iter < 5; iter++) {
      let any = false;
      const half = hullHalf(player);

      // --- Finite surfaces ------------------------------------------------
      for (const s of map.surfaces) {
        const n = s.normal;
        if (!pointInConvexPoly(c.x, c.z, s.footprint)) continue;
        const support =
          half.x * Math.abs(n.x) + half.y * Math.abs(n.y) + half.z * Math.abs(n.z);
        const pen = s.d + support - (n.x * c.x + n.y * c.y + n.z * c.z);
        if (pen > 0 && pen < PHYS.STEP_SNAP) {
          // Resolve exactly to the plane (no extra epsilon): staying flush keeps
          // ramp contact continuous tick-to-tick instead of micro-hopping.
          const push = pen + 0.00005;
          c.x += n.x * push;
          c.y += n.y * push;
          c.z += n.z * push;
          clipVelocity(player.vel, n.x, n.y, n.z);
          contacts.push({
            nx: n.x, ny: n.y, nz: n.z, surface: s, order: order++, pen,
          });
          any = true;
        }
      }

      // --- Axis-aligned boxes --------------------------------------------
      for (const b of map.boxes) {
        const minX = b.minX - half.x;
        const maxX = b.maxX + half.x;
        const minY = b.minY - half.y;
        const maxY = b.maxY + half.y;
        const minZ = b.minZ - half.z;
        const maxZ = b.maxZ + half.z;
        if (c.x <= minX || c.x >= maxX || c.y <= minY || c.y >= maxY || c.z <= minZ || c.z >= maxZ) {
          continue;
        }
        // Minimum translation along the six faces.
        const dxNeg = c.x - minX;
        const dxPos = maxX - c.x;
        const dyNeg = c.y - minY;
        const dyPos = maxY - c.y;
        const dzNeg = c.z - minZ;
        const dzPos = maxZ - c.z;
        let best = dxNeg;
        let nx = -1, ny = 0, nz = 0;
        if (dxPos < best) { best = dxPos; nx = 1; ny = 0; nz = 0; }
        if (dyNeg < best) { best = dyNeg; nx = 0; ny = -1; nz = 0; }
        if (dyPos < best) { best = dyPos; nx = 0; ny = 1; nz = 0; }
        if (dzNeg < best) { best = dzNeg; nx = 0; ny = 0; nz = -1; }
        if (dzPos < best) { best = dzPos; nx = 0; ny = 0; nz = 1; }
        const push = best + PHYS.COLLISION_EPS;
        c.x += nx * push;
        c.y += ny * push;
        c.z += nz * push;
        clipVelocity(player.vel, nx, ny, nz);
        contacts.push({ nx, ny, nz, box: b, order: order++, pen: best });
        any = true;
      }

      // --- Glass walls with ring-shaped holes ----------------------------
      const walls = map.walls;
      if (walls && walls.length) {
        const height = player.ducked ? PHYS.DUCK_HEIGHT : PHYS.STAND_HEIGHT;
        const R = PHYS.HULL_RADIUS;
        const sMid = c.y;
        const sLow = c.y - height * 0.5 + R;
        const sHigh = c.y + height * 0.5 - R;
        for (const w of walls) {
          const dx = c.x - w.x, dz = c.z - w.z;
          const along = dx * w.fx + dz * w.fz;
          if (Math.abs(along) > w.halfT + R) continue;
          const lat = dx * w.lx + dz * w.lz;
          // quick reject outside the wall rectangle
          if (Math.abs(lat) > w.halfW + R) continue;
          let blocked = false;
          for (const sy of [sLow, sMid, sHigh]) {
            const localY = sy - w.y;
            if (localY < -w.halfH - R || localY > w.halfH + R) continue;
            const du = lat - w.holeU;
            const dv = localY - w.holeV;
            const insideHole = Math.abs(du) <= w.holeHalfW && Math.abs(dv) <= w.holeHalfH;
            if (!insideHole) { blocked = true; break; }
          }
          if (!blocked) continue;
          const side = along > 1e-4 ? 1 : along < -1e-4 ? -1 : (player.vel.x * w.fx + player.vel.z * w.fz > 0 ? -1 : 1);
          const target = side * (w.halfT + R + PHYS.COLLISION_EPS);
          const push = target - along;
          c.x += w.fx * push;
          c.z += w.fz * push;
          const vn = player.vel.x * w.fx + player.vel.z * w.fz;
          if (vn * side < 0) {
            player.vel.x -= w.fx * vn;
            player.vel.z -= w.fz * vn;
          }
          any = true;
        }
      }
      if (!any) break;
    }

    // Ramp glue: if we were already surfing, stay attached across facet seams
    // by snapping down onto a nearby steep face instead of micro-hopping.
    if (snapRamp) {
      const half = hullHalf(player);
      for (const s of map.surfaces) {
        if (s.walkable) continue;
        if (!pointInConvexPoly(c.x, c.z, s.footprint)) continue;
        const n = s.normal;
        const support = half.x * Math.abs(n.x) + half.y * Math.abs(n.y) + half.z * Math.abs(n.z);
        const pen = s.d + support - (n.x * c.x + n.y * c.y + n.z * c.z);
        if (pen < 0 && pen > -PHYS.RAMP_SNAP) {
          const vn = player.vel.x * n.x + player.vel.y * n.y + player.vel.z * n.z;
          if (vn <= 8) {
            const gap = -pen;
            c.x -= n.x * gap;
            c.y -= n.y * gap;
            c.z -= n.z * gap;
            clipVelocity(player.vel, n.x, n.y, n.z);
            contacts.push({ nx: n.x, ny: n.y, nz: n.z, surface: s, order: order++, pen: -gap });
          }
        }
      }
    }

    const height = player.ducked ? PHYS.DUCK_HEIGHT : PHYS.STAND_HEIGHT;
    player.pos.x = c.x;
    player.pos.y = c.y - height * 0.5;
    player.pos.z = c.z;
  }

  // Keep only the most recent contact per surface/box to avoid stale info.
  if (contacts.length > 24) contacts.splice(0, contacts.length - 24);
  return contacts;
}

/** Straight-line distance helper for triggers. */
export function dist2D(ax, az, bx, bz) {
  return Math.hypot(ax - bx, az - bz);
}

export function formatTime(seconds, showMs = true) {
  if (!isFinite(seconds) || seconds < 0) seconds = 0;
  const totalMs = Math.floor(seconds * 1000 + 1e-6);
  const m = Math.floor(totalMs / 60000);
  const s = Math.floor((totalMs % 60000) / 1000);
  const ms = totalMs % 1000;
  if (!showMs) return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

export function formatSplit(seconds) {
  const sign = seconds >= 0 ? '+' : '−';
  return `${sign}${Math.abs(seconds).toFixed(3)}`;
}
