// Banana Surf Game — banana trick definitions, combo patterns and the style
// meter ("STYLE" bar charged by tricks, granting a speed boost multiplier
// that scales with how full the bar is). Repeating the same trick twice in a
// row triggers a SPAM PENALTY: style loss + combo break. Pure data + logic
// with no DOM or Three.js imports so the headless tests can verify every rule.

export const MAX_BOOST = 0.85;       // full meter = ×1.85 horizontal speed
export const COMBO_WINDOW = 2.6;     // seconds allowed between chained tricks
export const DECAY_GRACE = 1.6;      // seconds before an idle meter starts draining
export const DECAY_RATE = 7.0;       // style % drained per second after the grace period
export const MAX_COMBO_STEPS = 12;   // cap on the combo chain multiplier
export const SPAM_PENALTY = 12;      // style lost (and combo broken) by repeating the last trick

/** Every banana trick: display name, toast text, base style gain and audio cue. */
export const TRICKS = {
  twirl:   { name: 'Twirl',        toast: 'TWIRL!',        gain: 7,  key: 'M1', sound: 'slash' },
  peel:    { name: 'Peel',         toast: 'PEELED!',       gain: 6,  key: 'Q',  sound: 'peel' },
  toss:    { name: 'Toss & Catch', toast: 'TOSS & CATCH!', gain: 11, key: 'E',  sound: 'toss' },
  balance: { name: 'Balance',      toast: 'BALANCE!',      gain: 9,  key: 'F',  sound: 'balance' },
  flip:    { name: 'Backflip',     toast: 'BACKFLIP!',     gain: 11, key: 'G',  sound: 'flip' },
  shimmy:  { name: 'Shimmy',       toast: 'SHIMMY!',       gain: 8,  key: 'C',  sound: 'shimmy' },
  chop:    { name: 'Chop',         toast: 'CHOP!',         gain: 10, key: 'X',  sound: 'chop' },
  rocket:  { name: 'Rocket',       toast: 'ROCKET!',       gain: 12, key: 'R',  sound: 'rocket' },
};

/** Ordered trick sequences that trigger a named combo + bonus style. */
export const COMBO_PATTERNS = [
  { seq: ['chop', 'twirl', 'toss', 'flip'], name: 'GRAND SLAM', bonus: 34 },
  { seq: ['shimmy', 'flip', 'twirl'], name: 'TORNADO', bonus: 26 },
  { seq: ['peel', 'balance', 'twirl'], name: 'BANANA SPLIT', bonus: 24 },
  { seq: ['flip', 'toss', 'chop'], name: 'SKY CHEF', bonus: 24 },
  { seq: ['chop', 'twirl', 'chop'], name: 'FRUIT NINJA', bonus: 22 },
  { seq: ['shimmy', 'toss', 'shimmy'], name: 'FULL SHAKE', bonus: 18 },
  { seq: ['twirl', 'balance', 'twirl'], name: 'TWIN SPIN', bonus: 18 },
  { seq: ['flip', 'balance', 'flip'], name: 'DOUBLE FLIP', bonus: 18 },
  { seq: ['toss', 'shimmy', 'toss'], name: 'JUGGLER', bonus: 18 },
  { seq: ['shimmy', 'rocket', 'flip'], name: 'STARSHIP', bonus: 24 },
  { seq: ['toss', 'rocket', 'chop'], name: 'APOLLO', bonus: 24 },
  { seq: ['balance', 'toss'], name: 'CIRCUS ACT', bonus: 16 },
  { seq: ['flip', 'rocket'], name: 'LIFTOFF', bonus: 16 },
  { seq: ['rocket', 'twirl'], name: 'ORBIT LAUNCH', bonus: 16 },
  { seq: ['rocket', 'chop'], name: 'ROCKET CHOP', bonus: 15 },
  { seq: ['peel', 'rocket'], name: 'PEEL & FLY', bonus: 15 },
  { seq: ['balance', 'flip'], name: 'CIRCUS FLIP', bonus: 16 },
  { seq: ['flip', 'toss'], name: 'FLIP & FLING', bonus: 15 },
  { seq: ['chop', 'balance'], name: 'KNIFE EDGE', bonus: 15 },
  { seq: ['flip', 'twirl'], name: 'GYRO SPIN', bonus: 15 },
  { seq: ['peel', 'toss'], name: 'PEEL & FLING', bonus: 14 },
  { seq: ['shimmy', 'chop'], name: 'SLICED SHAKE', bonus: 14 },
  { seq: ['toss', 'twirl'], name: 'SKY SUNDAE', bonus: 14 },
  { seq: ['shimmy', 'twirl'], name: 'SHAKE & SPIN', bonus: 13 },
];
// Longest sequences first so overlapping suffixes always pick the biggest combo.
// No combo repeats the same trick twice in a row — spamming a single key is
// penalised, combos reward varied chains.
COMBO_PATTERNS.sort((a, b) => b.seq.length - a.seq.length);

export const STYLE_MAX = 100;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function createStyleState() {
  return {
    meter: 0,
    combo: 0,
    comboTimer: 0,
    idleTimer: 99,
    queue: [],
    lastTrick: '',
    lastCombo: '',
    tricks: 0,
    spams: 0,
    bestCombo: 0,
    appliedBoost: 1,
  };
}

export function resetStyle(state) {
  state.meter = 0;
  state.combo = 0;
  state.comboTimer = 0;
  state.idleTimer = 99;
  state.queue.length = 0;
  state.lastTrick = '';
  state.lastCombo = '';
  state.tricks = 0;
  state.spams = 0;
  state.bestCombo = 0;
  state.appliedBoost = 1;
  return state;
}

/**
 * Register a trick: bumps the combo chain, scores style (chain multiplier +
 * combo bonuses) and fills the meter. Returns scoring info for HUD/audio.
 */
export function registerTrick(state, kind) {
  const def = TRICKS[kind];
  if (!def) return null;

  // Anti-spam: repeating the exact trick you just did gets no style, drains
  // the meter and breaks the combo. Alternate tricks to build style instead.
  if (state.lastTrick === kind) {
    state.meter = Math.max(0, state.meter - SPAM_PENALTY);
    state.combo = 0;
    state.queue.length = 0;
    state.comboTimer = 0;
    state.idleTimer = 0;
    state.lastCombo = '';
    state.spams += 1;
    return {
      kind,
      spam: true,
      gain: 0,
      penalty: SPAM_PENALTY,
      combo: null,
      comboCount: 0,
      meter: state.meter,
      boost: boostMultiplier(state),
    };
  }

  if (state.comboTimer <= 0) {
    state.combo = 0;
    state.queue.length = 0;
  }
  state.combo += 1;
  state.queue.push(kind);
  if (state.queue.length > 6) state.queue.shift();

  const chainMult = 1 + Math.min(state.combo - 1, MAX_COMBO_STEPS) * 0.07;
  let gain = def.gain * chainMult;

  let combo = null;
  for (const pat of COMBO_PATTERNS) {
    const n = pat.seq.length;
    if (n > state.queue.length) continue;
    let ok = true;
    for (let i = 0; i < n; i++) {
      if (state.queue[state.queue.length - n + i] !== pat.seq[i]) { ok = false; break; }
    }
    if (ok) { combo = pat; break; }
  }
  if (combo) {
    gain += combo.bonus;
    state.lastCombo = combo.name;
    // Consume the matched sequence so the same combo needs a fresh chain
    // (no one-key spam re-triggering the same bonus every press).
    state.queue.length = Math.max(0, state.queue.length - combo.seq.length);
  }

  state.meter = Math.min(STYLE_MAX, state.meter + gain);
  state.comboTimer = COMBO_WINDOW;
  state.idleTimer = 0;
  state.lastTrick = kind;
  state.tricks += 1;
  if (state.combo > state.bestCombo) state.bestCombo = state.combo;

  return {
    kind,
    spam: false,
    gain,
    combo,
    comboCount: state.combo,
    meter: state.meter,
    boost: boostMultiplier(state),
  };
}

/** Advance combo timers and decay the meter after a short grace period. */
export function tickStyle(state, dt) {
  if (state.comboTimer > 0) {
    state.comboTimer = Math.max(0, state.comboTimer - dt);
    if (state.comboTimer <= 0) {
      state.combo = 0;
      state.queue.length = 0;
    }
  }
  state.idleTimer += dt;
  if (state.idleTimer > DECAY_GRACE && state.meter > 0) {
    state.meter = Math.max(0, state.meter - DECAY_RATE * dt);
    if (state.meter <= 0) {
      state.combo = 0;
      state.queue.length = 0;
      state.comboTimer = 0;
    }
  }
  return state;
}

/** Speed multiplier from the current meter fill (1.00 .. 1.50). */
export function boostMultiplier(state) {
  return 1 + MAX_BOOST * clamp(state.meter / STYLE_MAX, 0, 1);
}

/** Ultrakill-style rank letter for the current fill. */
export function styleRank(state) {
  const m = typeof state === 'number' ? state : state.meter;
  if (m >= 95) return { rank: 'SSS', cls: 'sr-sss' };
  if (m >= 80) return { rank: 'SS', cls: 'sr-ss' };
  if (m >= 62) return { rank: 'S', cls: 'sr-s' };
  if (m >= 46) return { rank: 'A', cls: 'sr-a' };
  if (m >= 30) return { rank: 'B', cls: 'sr-b' };
  if (m >= 14) return { rank: 'C', cls: 'sr-c' };
  return { rank: 'D', cls: 'sr-d' };
}
