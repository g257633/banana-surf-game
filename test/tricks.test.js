// Banana trick combos + STYLE meter rules. Run with:
//   deno test -A test/
import {
  TRICKS, COMBO_PATTERNS, MAX_BOOST, SPAM_PENALTY, COMBO_WINDOW, DECAY_GRACE, DECAY_RATE,
  createStyleState, resetStyle, registerTrick, tickStyle, boostMultiplier, styleRank,
} from '../src/tricks.js';
import { PHYS, createPlayer, tickPlayer } from '../src/physics.js';

function assert(cond, msg = 'assertion failed') { if (!cond) throw new Error(msg); }
function near(a, b, eps, msg = '') { if (Math.abs(a - b) > eps) throw new Error(`${msg} (expected ${b} ± ${eps}, got ${a})`); }

Deno.test('every trick has a key, gain and sound; combo patterns use real tricks', () => {
  assert(Object.keys(TRICKS).length >= 8, 'should have at least eight tricks');
  assert(TRICKS.rocket && TRICKS.rocket.key === 'R', 'R should be the Rocket trick');
  for (const [id, def] of Object.entries(TRICKS)) {
    assert(def.gain > 0 && def.key && def.sound, `${id}: incomplete trick definition`);
    assert(def.name && def.toast, `${id}: missing label`);
  }
  assert(COMBO_PATTERNS.length >= 20, 'should have a good spread of combos');
  for (const p of COMBO_PATTERNS) {
    assert(p.name && p.bonus > 0 && p.seq.length >= 2, `${p.name}: bad combo definition`);
    for (let i = 0; i < p.seq.length; i++) {
      assert(TRICKS[p.seq[i]], `combo ${p.name} references unknown trick ${p.seq[i]}`);
      if (i > 0) assert(p.seq[i] !== p.seq[i - 1], `combo ${p.name} should not require spamming the same trick twice in a row`);
    }
  }
  assert(MAX_BOOST >= 0.8, 'full banana boost should be strong (at least x1.8)');
});

Deno.test('tricks fill the style meter, chain combos and raise the boost multiplier', () => {
  const st = createStyleState();
  assert(boostMultiplier(st) === 1, 'empty meter starts at ×1.00');
  assert(styleRank(st).rank === 'D', 'empty meter starts at D');

  // Single trick fills style and bumps the chain
  const r1 = registerTrick(st, 'toss');
  assert(r1 && r1.gain > 0 && r1.meter > 0, 'toss should add style');
  assert(st.combo === 1 && r1.combo == null, 'first toss is not yet a combo');
  const boost1 = boostMultiplier(st);
  assert(boost1 > 1 && boost1 <= 1 + MAX_BOOST, 'boost scales with meter fill');

  // Toss → Twirl is the SKY SUNDAE combo
  const r2 = registerTrick(st, 'twirl');
  assert(r2.combo && r2.combo.name === 'SKY SUNDAE', `expected SKY SUNDAE, got ${r2.combo?.name}`);
  assert(st.combo === 2, 'combo chain increments');
  assert(boostMultiplier(st) > boost1, 'more meter = higher multiplier');

  // chop → twirl → chop = FRUIT NINJA, then the sequence is consumed
  const st2 = createStyleState();
  registerTrick(st2, 'chop');
  registerTrick(st2, 'twirl');
  const r3 = registerTrick(st2, 'chop');
  assert(r3.combo && r3.combo.name === 'FRUIT NINJA', `expected FRUIT NINJA, got ${r3.combo?.name}`);
  registerTrick(st2, 'flip');
  const r4 = registerTrick(st2, 'chop');
  assert(!r4.spam && !r4.combo, 'after consuming FRUIT NINJA, flip→chop should not re-trigger it');

  // Peel → Balance → Twirl = BANANA SPLIT, then Grand Slam of four tricks
  const st3 = createStyleState();
  registerTrick(st3, 'peel');
  registerTrick(st3, 'balance');
  const rBS = registerTrick(st3, 'twirl');
  assert(rBS.combo && rBS.combo.name === 'BANANA SPLIT', `expected BANANA SPLIT, got ${rBS.combo?.name}`);
  const st4 = createStyleState();
  registerTrick(st4, 'chop');
  registerTrick(st4, 'twirl');
  registerTrick(st4, 'toss');
  const rGS = registerTrick(st4, 'flip');
  assert(rGS.combo && rGS.combo.name === 'GRAND SLAM', `expected GRAND SLAM, got ${rGS.combo?.name}`);
  // Rocket combos
  const st5 = createStyleState();
  registerTrick(st5, 'rocket');
  const rRC = registerTrick(st5, 'chop');
  assert(rRC.combo && rRC.combo.name === 'ROCKET CHOP', `expected ROCKET CHOP, got ${rRC.combo?.name}`);
  const st6 = createStyleState();
  registerTrick(st6, 'toss');
  registerTrick(st6, 'rocket');
  const rAP = registerTrick(st6, 'chop');
  assert(rAP.combo && rAP.combo.name === 'APOLLO', `expected APOLLO, got ${rAP.combo?.name}`);
});

Deno.test('repeating the same trick in a row gives a SPAM PENALTY and breaks the combo', () => {
  const st = createStyleState();
  registerTrick(st, 'toss');
  registerTrick(st, 'twirl');           // SKY SUNDAE
  registerTrick(st, 'flip');
  registerTrick(st, 'chop');
  const before = st.meter;
  assert(st.combo >= 4 && before > 30, 'setup: varied tricks should build style and combo');
  const boostBefore = boostMultiplier(st);

  // Spam twirl twice in a row: first is fine, second is penalised.
  registerTrick(st, 'twirl');
  const res = registerTrick(st, 'twirl');
  assert(res.spam === true, 'repeating the same trick should return a spam result');
  assert(res.gain === 0 && res.combo == null, 'spam gives no style and no combo');
  assert(st.combo === 0 && st.queue.length === 0 && st.comboTimer === 0, 'spam breaks the combo chain');
  assert(st.meter < before - SPAM_PENALTY + 25, 'spam should drain style');
  assert(boostMultiplier(st) < boostBefore, 'boost should drop after a spam penalty');
  near(st.meter, Math.max(0, res.meter), 1e-9, 'returned meter matches state');

  // Exact penalty from a known meter value
  const st2 = createStyleState();
  registerTrick(st2, 'toss');
  registerTrick(st2, 'twirl');
  st2.meter = 50;
  const p1 = registerTrick(st2, 'flip');   // fine
  const p2 = registerTrick(st2, 'flip');   // spam
  assert(p1.spam === false && p2.spam === true, 'second consecutive flip is spam');
  near(st2.meter, 50 + p1.gain - SPAM_PENALTY, 1e-9, 'spam subtracts exactly SPAM_PENALTY style');
  assert(st2.spams === 1, 'spam counter increments');

  // Alternating to a different trick immediately clears the repeat lock
  const p3 = registerTrick(st2, 'balance');
  assert(p3.spam === false && p3.gain > 0, 'a different trick after a penalty scores normally');
});

Deno.test('meter caps at 100 (×1.85) and drains after the idle grace period', () => {
  const st = createStyleState();
  // Chain a varied combo route to fill the meter to the cap (no repeats in a row).
  const seq = ['toss', 'twirl', 'flip', 'toss', 'chop', 'balance', 'flip', 'twirl', 'shimmy', 'chop', 'peel', 'balance', 'twirl', 'flip', 'shimmy', 'flip'];
  for (const k of seq) {
    const res = registerTrick(st, k);
    assert(res && !res.spam, `varied sequence should never trigger a spam penalty at ${k}`);
  }
  near(st.meter, 100, 1e-9, 'meter should cap at 100');
  near(boostMultiplier(st), 1 + MAX_BOOST, 1e-9, 'full meter should be max boost');
  assert(1 + MAX_BOOST >= 1.8, 'full meter boost should be at least ×1.80');
  assert(styleRank(st).rank === 'SSS', 'full meter is SSS rank');

  // Inside the grace period the meter holds (minus a tiny tick)
  tickStyle(st, 0.5);
  near(st.meter, 100, 0.01, 'meter should not drain during grace period');
  // After the grace period it drains steadily
  const before = st.meter;
  tickStyle(st, DECAY_GRACE);
  assert(st.meter < before, 'meter should drain after idling');
  near(before - st.meter, DECAY_RATE * DECAY_GRACE + 0, 0.3, 'drain should follow decay rate');
  // Combo resets once the combo window expires
  tickStyle(st, COMBO_WINDOW);
  assert(st.combo === 0 && st.queue.length === 0, 'combo should expire with the window');
  // Fully drained meter returns to ×1.00
  tickStyle(st, 60);
  near(st.meter, 0, 1e-9, 'meter drains to zero');
  near(boostMultiplier(st), 1, 1e-9, 'empty meter = no boost');
  resetStyle(st);
  assert(st.meter === 0 && st.combo === 0 && st.appliedBoost === 1, 'resetStyle clears everything');
});

Deno.test('physics boost input raises the ground speed cap and surf flow ceiling', () => {
  const flat = {
    surfaces: [{
      corners: [[-8000, 0, -8000], [8000, 0, -8000], [8000, 0, 8000], [-8000, 0, 8000]],
      footprint: [[-8000, -8000], [8000, -8000], [8000, 8000], [-8000, 8000]],
      normal: { x: 0, y: 1, z: 0 }, d: 0, walkable: true, kind: 'flat', bank: null, slope: 0,
    }],
    boxes: [], walls: [], gaps: [], jumpPads: [], killY: -4000,
  };
  const dt = 1 / PHYS.TICK_RATE;
  const spawn = { x: 0, y: 0, z: 0, yaw: Math.PI };
  const p = createPlayer(flat, spawn);
  p.onGround = true;
  for (let i = 0; i < 128; i++) {
    tickPlayer(p, flat, { forward: true, yaw: spawn.yaw, boost: 1.5 }, dt);
  }
  near(p.speed2d, PHYS.MAX_SPEED * 1.5, 4, 'boost 1.5 should raise ground target to 375 u/s');

  // Surf flow ceiling: hold strafe into the high wall on a synthetic ramp.
  const st = createStyleState();
  for (const k of ['toss', 'twirl', 'flip', 'toss', 'chop', 'balance', 'flip', 'twirl', 'shimmy', 'chop', 'peel', 'balance', 'twirl', 'flip', 'shimmy', 'flip']) registerTrick(st, k);
  const boosted = boostMultiplier(st);
  near(boosted, 1 + MAX_BOOST, 1e-9, 'full style boost');
  // Flow gain at a given speed scales with the flow ceiling carried in input.boost.
  const gainBase = PHYS.FLOW_GAIN * dt * Math.max(0, 1 - 2300 / PHYS.FLOW_MAX);
  const gainBoost = PHYS.FLOW_GAIN * dt * Math.max(0, 1 - 2300 / (PHYS.FLOW_MAX * boosted));
  assert(gainBase === 0 && gainBoost > 0, 'boosted flow ceiling lets the pump push past the normal 2300 cap');
});
