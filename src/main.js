// Banana Surf Game — application entry point: state machine, input, run timing,
// ghosts, HUD wiring and the 128 Hz simulation loop.
import * as THREE from '../vendor/three.module.min.js';
import { getMap, MAP_IDS } from './maps.js';
import {
  PHYS, createPlayer, tickPlayer, resetPlayer, yawFromDir,
  formatTime, formatSplit,
} from './physics.js';
import { createWorld, createGhost, THEMES } from './world.js';
import { createWeapon } from './weapon.js';
import { audio } from './audio.js';
import { TRICKS, createStyleState, resetStyle, registerTrick, tickStyle, boostMultiplier, styleRank } from './tricks.js';

const STEP = 1 / PHYS.TICK_RATE;
const DEG = Math.PI / 180;
const LS_SETTINGS = 'surfstrike.settings.v1';
const LS_SAVES = 'surfstrike.saves.v1';

const DEFAULT_SETTINGS = {
  sensitivity: 2.2,
  fov: 95,
  invertY: false,
  hints: true,
  master: 0.8,
  sfx: 0.85,
  ambient: 0.65,
  speedLines: true,
  bob: true,
};

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch (_) {
    return fallback;
  }
}
function saveJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch (err) { console.warn('[storage] could not save', key, err); }
}

function rankFor(map, time) {
  const m = map.medals;
  if (time <= m.sPlus) return 'S+';
  if (time <= m.s) return 'S';
  if (time <= m.a) return 'A';
  if (time <= m.b) return 'B';
  if (time <= m.b * 1.35) return 'C';
  return 'D';
}
function rankClass(rank) {
  return { 'S+': 'rank-splus', S: 'rank-s', A: 'rank-a', B: 'rank-b', C: 'rank-c', D: 'rank-d' }[rank] || 'rank-c';
}
function rankColor(rank) {
  return { 'S+': '#ffd166', S: '#3df5d0', A: '#9ce56f', B: '#8ec5ff', C: '#c3ccd2', D: '#ff8a8a' }[rank] || '#fff';
}
function fmtShort(t) { return formatTime(t); }

// ─────────────────────────────────────────────────────────────────────────────
// DOM REFERENCES
// ─────────────────────────────────────────────────────────────────────────────
const dom = {};
function cacheDom() {
  const ids = [
    'app', 'gl', 'fx', 'menu', 'hud', 'pause', 'finish', 'howto', 'settings', 'boot', 'flash',
    'map-list', 'deploy-map',
    'stat-runs', 'stat-clears', 'stat-best', 'btn-deploy', 'btn-resume', 'btn-restart',
    'btn-practice', 'btn-practice-label', 'btn-quit', 'btn-again', 'btn-next', 'btn-menu',
    'btn-reset-settings', 'hud-map', 'hud-code', 'hud-mode', 'hud-timer-state', 'hud-time',
    'hud-stage', 'hud-delta', 'radar', 'radar-zone',
    'sync-pct', 'key-a', 'key-w', 'key-d', 'sync-fill', 'state-pill', 'state-tilt', 'speed-val',
    'speed-fill', 'speed-status', 'hud-pb', 'surf-hint', 'hint-key', 'hint-text', 'hud-toast',
    'crosshair', 'finish-eyebrow', 'finish-rank', 'finish-rank-stamp', 'finish-time',
    'finish-record', 'finish-delta', 'finish-top', 'finish-par', 'finish-medal-rule',
    'finish-split-list', 'finish-ghost-note', 'finish-sub', 'hint-tail', 'set-sens', 'out-sens', 'set-fov',
    'out-fov', 'set-invert', 'set-hints', 'set-master', 'out-master', 'set-sfx', 'out-sfx',
    'set-ambient', 'out-ambient', 'set-speedlines', 'set-bob',
    'style-rank', 'style-combo', 'style-boost', 'style-fill', 'style-trick', 'style-pct',
    'panel-count',
  ];
  for (const id of ids) dom[id] = document.getElementById(id);
  dom.hudTimer = document.querySelector('.hud-timer');
  dom.hudSpeed = document.querySelector('.hud-speed');
  dom.hudOpSub = document.querySelector('.hud-op-sub');
  dom.fx = document.getElementById('fx');
  dom.toastKicker = dom['hud-toast']?.querySelector('.toast-kicker');
  dom.toastText = dom['hud-toast']?.querySelector('.toast-text');
}

// ─────────────────────────────────────────────────────────────────────────────
// GLOBAL APP STATE
// ─────────────────────────────────────────────────────────────────────────────
const app = {
  state: 'boot',
  mapId: null,
  map: null,
  world: null,
  renderer: null,
  camera: null,
  weapon: null,
  ghost: null,
  player: null,
  keys: {},
  pointerLocked: false,
  ignoreUnlock: false,
  settings: { ...DEFAULT_SETTINGS, ...loadJSON(LS_SETTINGS, {}) },
  saves: loadJSON(LS_SAVES, {}) || {},
  practice: false,
  muted: false,
  run: null,
  accum: 0,
  elapsed: 0,
  lastNow: 0,
  finishTime: 0,
  lastOnGround: true,
  stepDist: 0,
  landDip: 0,
  bobPhase: 0,
  camRoll: 0,
  camFov: 52,
  mouseDX: 0,
  mouseDY: 0,
  syncEMA: 0,
  radarAcc: 0,
  toastTimer: 0,
  fallGuard: false,
  lastHud: {},
  fxDpr: 1,
  openModal: null,
  style: createStyleState(),
};

function makeRun() {
  return {
    started: false, finished: false, time: 0, nextZone: 1, lastCheckpoint: 0,
    splits: [], deltas: [], lastDelta: null, topSpeed: 0, record: [], recordTick: 0,
    ghostIndex: 0, ghostVisible: false, prevPB: null, prevSplits: null, practice: false,
    wasInStart: true,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// RENDERER / CAMERA / FX SETUP
// ─────────────────────────────────────────────────────────────────────────────
function initRenderer() {
  const canvas = dom.gl;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = false;
  renderer.autoClear = false;
  app.renderer = renderer;
  app.camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 4, 95000);
  app.camera.rotation.order = 'YXZ';
  app.weapon = createWeapon(renderer);
  resizeFx();
}

function resizeFx() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  app.fxDpr = dpr;
  dom.fx.width = Math.round(window.innerWidth * dpr);
  dom.fx.height = Math.round(window.innerHeight * dpr);
}

function onResize() {
  const w = window.innerWidth, h = window.innerHeight;
  app.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  app.renderer.setSize(w, h, false);
  app.camera.aspect = w / h;
  app.camera.updateProjectionMatrix();
  app.weapon?.resize(w / h);
  resizeFx();
}

// ─────────────────────────────────────────────────────────────────────────────
// MAP / WORLD MANAGEMENT
// ─────────────────────────────────────────────────────────────────────────────
function selectMap(id) {
  if (!MAP_IDS.includes(id)) id = 'cove';
  const map = getMap(id);
  if (app.world) {
    if (app.ghost) {
      app.world.scene.remove(app.ghost.group);
      app.ghost.group.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) obj.material.dispose();
      });
      app.ghost = null;
    }
    app.world.dispose();
    app.world = null;
  }
  app.mapId = id;
  app.map = map;
  app.world = createWorld(map, app.renderer);
  app.ghost = createGhost(map.theme);
  app.world.scene.add(app.ghost.group);
  app.player = createPlayer(map);
  const theme = app.world.theme;
  document.documentElement.style.setProperty('--accent', theme.accent);
  document.documentElement.style.setProperty('--accent2', theme.accent2);
  audio.setTheme(map.theme);
  updateActiveCard();
  updateMenuDetail();
}

function updateActiveCard() {
  if (!dom['map-list']) return;
  for (const el of dom['map-list'].querySelectorAll('.map-card')) {
    const active = el.dataset.map === app.mapId;
    el.classList.toggle('active', active);
    el.setAttribute('aria-selected', active ? 'true' : 'false');
  }
}

function updateMenuDetail() {
  if (!app.map) return;
  if (dom['deploy-map']) dom['deploy-map'].textContent = app.map.codename.toUpperCase();
}

function renderMenuData() {
  dom['map-list'].innerHTML = MAP_IDS.map((id) => {
    const m = getMap(id);
    const save = app.saves[id];
    const theme = THEMES[m.theme];
    const active = id === app.mapId;
    return `<button class="map-card${active ? ' active' : ''}" data-map="${id}" role="option" aria-selected="${active}" style="--accent:${theme.accent};--accent-2:${theme.accent2}">
      <span class="map-num">${String(m.index).padStart(2, '0')}</span>
      <span class="map-name">${m.title}</span>
      <span class="map-diff">${m.difficulty}</span>
      <span class="map-pb">PB <b>${save?.pb != null ? fmtShort(save.pb) : '—:——'}</b></span>
      <span class="map-tag">${m.tagline}</span>
      <span class="map-meta">PAR ${formatTime(m.par)}<i>·</i>BEST <b>${save?.rank || '—'}</b></span>
    </button>`;
  }).join('');

  let runs = 0, clears = 0, best = Infinity;
  for (const id of MAP_IDS) {
    const s = app.saves[id];
    if (!s) continue;
    runs += s.runs || 0;
    if (s.pb != null) { clears++; best = Math.min(best, s.pb); }
  }
  dom['stat-runs'].textContent = String(runs);
  dom['stat-clears'].textContent = `${clears} / ${MAP_IDS.length}`;
  dom['stat-best'].textContent = isFinite(best) ? formatTime(best) : '—:——';
  if (dom['panel-count']) dom['panel-count'].textContent = String(MAP_IDS.length).padStart(2, '0');
  updateMenuDetail();
}

// ─────────────────────────────────────────────────────────────────────────────
// SETTINGS
// ─────────────────────────────────────────────────────────────────────────────
function saveSettings() {
  saveJSON(LS_SETTINGS, app.settings);
  applyAudioSettings();
}
function applyAudioSettings() {
  audio.setVolumes({ master: app.settings.master, sfx: app.settings.sfx, ambient: app.settings.ambient });
  audio.setMuted(app.muted);
}
function syncSettingsUI() {
  const s = app.settings;
  const set = (id, val) => { if (dom[id]) dom[id].value = val; };
  const txt = (id, val) => { if (dom[id]) dom[id].textContent = val; };
  set('set-sens', s.sensitivity); txt('out-sens', Number(s.sensitivity).toFixed(2));
  set('set-fov', s.fov); txt('out-fov', `${s.fov}°`);
  dom['set-invert'].checked = !!s.invertY;
  dom['set-hints'].checked = !!s.hints;
  set('set-master', s.master); txt('out-master', `${Math.round(s.master * 100)}%`);
  set('set-sfx', s.sfx); txt('out-sfx', `${Math.round(s.sfx * 100)}%`);
  set('set-ambient', s.ambient); txt('out-ambient', `${Math.round(s.ambient * 100)}%`);
  dom['set-speedlines'].checked = !!s.speedLines;
  dom['set-bob'].checked = !!s.bob;
}
function onSettingInput() {
  const s = app.settings;
  s.sensitivity = parseFloat(dom['set-sens'].value);
  s.fov = parseInt(dom['set-fov'].value, 10);
  s.invertY = dom['set-invert'].checked;
  s.hints = dom['set-hints'].checked;
  s.master = parseFloat(dom['set-master'].value);
  s.sfx = parseFloat(dom['set-sfx'].value);
  s.ambient = parseFloat(dom['set-ambient'].value);
  s.speedLines = dom['set-speedlines'].checked;
  s.bob = dom['set-bob'].checked;
  dom['out-sens'].textContent = s.sensitivity.toFixed(2);
  dom['out-fov'].textContent = `${s.fov}°`;
  dom['out-master'].textContent = `${Math.round(s.master * 100)}%`;
  dom['out-sfx'].textContent = `${Math.round(s.sfx * 100)}%`;
  dom['out-ambient'].textContent = `${Math.round(s.ambient * 100)}%`;
  saveSettings();
}
function resetSettings() {
  app.settings = { ...DEFAULT_SETTINGS };
  syncSettingsUI();
  saveSettings();
  audio.ui();
  toast('SETTINGS', 'DEFAULTS RESTORED', 'good');
}

// ─────────────────────────────────────────────────────────────────────────────
// TOAST / FLASH
// ─────────────────────────────────────────────────────────────────────────────
function toast(kicker, text, type = '') {
  if (!dom['hud-toast']) return;
  dom.toastKicker.textContent = kicker;
  dom.toastText.textContent = text;
  dom['hud-toast'].className = `hud-toast show ${type}`;
  clearTimeout(app.toastTimer);
  app.toastTimer = setTimeout(() => { dom['hud-toast'].classList.remove('show'); }, 2300);
}
function flash(kind = 'bad') {
  dom.flash.className = kind === 'good' ? 'good show' : 'show';
  setTimeout(() => { dom.flash.className = kind === 'good' ? 'good' : ''; }, 220);
}

// ─────────────────────────────────────────────────────────────────────────────
// MENU / MODALS
// ─────────────────────────────────────────────────────────────────────────────
function anyModalOpen() { return !!app.openModal; }
function openModal(name) {
  closeModals();
  const el = dom[name];
  if (!el) return;
  el.classList.remove('hidden');
  app.openModal = name;
  if (name === 'settings') syncSettingsUI();
  audio.ui();
  const focusable = el.querySelector('button, input');
  focusable?.focus?.({ preventScroll: true });
}
function closeModals() {
  for (const n of ['howto', 'settings']) dom[n]?.classList.add('hidden');
  app.openModal = null;
}
function hideMenu() {
  dom.menu.classList.add('menu-out');
  setTimeout(() => { if (app.state !== 'menu' && app.state !== 'boot') dom.menu.classList.add('hidden'); }, 380);
}
function showMenu() {
  dom.menu.classList.remove('hidden');
  void dom.menu.offsetWidth;
  dom.menu.classList.remove('menu-out');
  dom.hud.classList.add('hidden');
  dom.pause.classList.add('hidden');
  dom.finish.classList.add('hidden');
  closeModals();
}

// ─────────────────────────────────────────────────────────────────────────────
// POINTER LOCK
// ─────────────────────────────────────────────────────────────────────────────
function requestLock() {
  if (!dom.gl.requestPointerLock) return;
  try {
    const p = dom.gl.requestPointerLock();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  } catch (_) { /* ignore */ }
}
function exitLock() {
  if (document.pointerLockElement) {
    try { document.exitPointerLock(); } catch (_) { /* ignore */ }
  }
}
function clearKeys() {
  app.keys = {};
}
document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === dom.gl;
  app.pointerLocked = locked;
  document.body.classList.toggle('locked', locked);
  if (!locked && app.state === 'playing' && !app.ignoreUnlock) {
    pauseGame();
  }
  if (locked) app.ignoreUnlock = false;
});

// ─────────────────────────────────────────────────────────────────────────────
// RUN LIFECYCLE
// ─────────────────────────────────────────────────────────────────────────────
function insideZone(z) {
  const p = app.player;
  const dx = p.pos.x - z.x, dz = p.pos.z - z.z;
  return dx * dx + dz * dz <= z.radius * z.radius && Math.abs(p.pos.y - z.y) <= z.yTolerance;
}

function ensureSave(id) {
  if (!app.saves[id]) {
    app.saves[id] = { runs: 0, clears: 0, pb: null, splits: null, ghost: null, topSpeed: 0, rank: null, date: 0 };
  }
  return app.saves[id];
}

function prepareHudForRun() {
  const m = app.map;
  const save = app.saves[m.id];
  dom['hud-map'].textContent = m.title;
  dom['hud-code'].textContent = m.codename;
  dom['hud-mode'].textContent = app.practice ? 'PRACTICE' : 'TIME TRIAL';
  dom.hudOpSub?.classList.toggle('practice', app.practice);
  dom['hud-pb'].textContent = save?.pb != null ? `PB ${formatTime(save.pb)}` : 'PB —:——';
  dom['radar-zone'].textContent = app.practice ? 'PRACTICE' : 'LIVE';
  dom['hud-timer-state'].textContent = 'STANDBY';
  dom.hudTimer?.classList.remove('running');
  renderSplits();
  app.lastHud = {};
}

function resetRunState(toSpawn = true) {
  const p = app.player;
  if (toSpawn) resetPlayer(p, app.map.spawn);
  resetStyle(app.style);
  const run = makeRun();
  run.practice = app.practice;
  const save = app.saves[app.mapId];
  if (!app.practice && save) {
    run.prevPB = save.pb ?? null;
    run.prevSplits = Array.isArray(save.splits) ? save.splits.slice() : null;
  }
  app.run = run;
  app.lastOnGround = false;
  app.stepDist = 0;
  app.landDip = 0;
  app.camRoll = 0;
  app.syncEMA = 0;
  if (app.ghost) app.ghost.setVisible(false);
  // Snap the camera FOV so every run (and every map, at any base FOV) starts clean.
  app.camFov = app.settings.fov;
  if (app.camera) { app.camera.fov = app.settings.fov; app.camera.updateProjectionMatrix(); }
  prepareHudForRun();
}

function startMap(id, { keepPractice = false } = {}) {
  audio.init();
  audio.resume();
  closeModals();
  if (!keepPractice) app.practice = false;
  if (id !== app.mapId) selectMap(id);
  dom.finish.classList.add('hidden');
  dom.pause.classList.add('hidden');
  dom.hud.classList.remove('hidden');
  hideMenu();
  app.state = 'playing';
  app.accum = 0;
  resetRunState(true);
  app.ignoreUnlock = false;
  requestLock();
  audio.ui();
  if (app.practice) toast('PRACTICE MODE', 'CHECKPOINT RESPAWNS · NO RECORDS', '');
  else toast('READY?', 'W TO GLIDE · SPACE AUTO-HOPS', '');
}

function beginRun() {
  const run = app.run;
  resetStyle(app.style);
  run.started = true;
  run.time = 0;
  run.record = [];
  run.recordTick = 0;
  run.ghostIndex = 0;
  // Sample the first ghost point at the exact start-line crossing
  pushGhostSample(true);
  if (!app.practice) {
    const save = ensureSave(app.mapId);
    save.runs = (save.runs || 0) + 1;
    run.prevPB = save.pb ?? null;
    run.prevSplits = Array.isArray(save.splits) ? save.splits.slice() : null;
    saveJSON(LS_SAVES, app.saves);
  }
  dom.hudTimer?.classList.add('running');
  dom['hud-timer-state'].textContent = 'CLOCK LIVE';
  audio.start();
}

function pushGhostSample(force = false) {
  const run = app.run, p = app.player;
  if (app.practice) return;
  if (!force && (p.ticks - run.recordTick) < 3) return;
  run.recordTick = p.ticks;
  run.record.push([
    Math.round(p.pos.x * 100) / 100, Math.round(p.pos.y * 100) / 100, Math.round(p.pos.z * 100) / 100,
    Math.round(p.yaw * 10000) / 10000, Math.round(run.time * 1000) / 1000,
  ]);
}

function onZoneReached(index) {
  const run = app.run, zones = app.map.zones, z = zones[index];
  // Fill any skipped intermediate stages as null
  for (let k = run.nextZone; k < index; k++) if (run.splits[k] == null) { run.splits[k] = null; run.deltas[k] = null; }
  run.splits[index] = run.time;
  let delta = null;
  if (!run.practice && run.prevSplits && run.prevSplits[index] != null) {
    delta = run.time - run.prevSplits[index];
  }
  run.deltas[index] = delta;
  run.lastDelta = delta;
  run.lastCheckpoint = index;

  if (z.kind === 'finish') {
    pushGhostSample(true);
    finishRun(index);
    return;
  }
  run.nextZone = index + 1;
  renderSplits();
  audio.split();
  const dTxt = delta != null ? `  ${formatSplit(delta)}` : '';
  toast(`CHECKPOINT ${String(index).padStart(2, '0')}`, `${z.label} · ${formatTime(run.time)}${dTxt}`, 'good');
}

function finishRun(finishIndex) {
  const run = app.run, map = app.map, p = app.player;
  const time = run.time;
  run.finished = true;
  app.state = 'finished';
  app.finishTime = 0;
  clearKeys();
  const oldSave = app.saves[map.id];
  const prevPB = oldSave?.pb ?? null;
  const prevSplits = oldSave?.splits ? oldSave.splits.slice() : null;
  const isPractice = app.practice;
  const rank = rankFor(map, time);
  let record = false;
  let first = false;
  let delta = null;

  if (!isPractice) {
    const save = ensureSave(map.id);
    save.clears = (save.clears || 0) + 1;
    delta = prevPB != null ? time - prevPB : null;
    if (prevPB == null || time < prevPB) {
      record = true; first = prevPB == null;
      save.pb = time;
      save.splits = run.splits.slice();
      save.ghost = run.record.slice();
      save.topSpeed = run.topSpeed;
      save.rank = rank;
      save.date = Date.now();
    }
    saveJSON(LS_SAVES, app.saves);
  }

  // ── Populate finish overlay ──────────────────────────────────────────────
  dom['finish-eyebrow'].textContent = `${isPractice ? 'PRACTICE CLEAR' : 'COURSE COMPLETE'} // ${map.codename.toUpperCase()}`;
  dom['finish-time'].textContent = formatTime(time);
  dom['finish-rank'].textContent = rank;
  dom['finish-rank-stamp'].className = `rank-stamp ${rankClass(rank)}`;
  // Re-trigger stamp animation
  dom['finish-rank-stamp'].style.animation = 'none';
  void dom['finish-rank-stamp'].offsetWidth;
  dom['finish-rank-stamp'].style.animation = '';

  const rec = dom['finish-record'];
  if (isPractice) {
    rec.textContent = 'PRACTICE CLEAR';
    rec.className = 'record-pill';
  } else if (first) {
    rec.textContent = 'FIRST CLEAR SAVED';
    rec.className = 'record-pill first';
  } else if (record) {
    rec.textContent = 'NEW PERSONAL BEST';
    rec.className = 'record-pill new';
  } else {
    const diff = time - (prevPB ?? time);
    rec.textContent = `PB +${diff.toFixed(3)} OFF`;
    rec.className = 'record-pill';
  }

  dom['finish-sub'].textContent = isPractice
    ? 'Practice clear! No records or ghost this time — switch to Time Trial to bank it.'
    : record
      ? (first ? 'First clear on the board! A ghost of this glass line is now saved.' : 'New personal best! Your old ghost just got upgraded to this line.')
      : 'Course clear! The clock is honest — take the same line again and smooth it out.';
  const splitsBox = dom['finish-split-list']?.closest('.finish-splits');
  if (splitsBox) splitsBox.style.display = map.zones.length > 2 ? '' : 'none';
  const ghostNoteBox = dom['finish-ghost-note'];
  if (ghostNoteBox) ghostNoteBox.style.display = '';

  const dEl = dom['finish-delta'];
  if (isPractice || delta == null) { dEl.textContent = '—'; dEl.className = ''; }
  else { dEl.textContent = formatSplit(delta); dEl.className = delta <= 0 ? 'good' : 'bad'; }
  dom['finish-top'].innerHTML = `${Math.round(run.topSpeed)} <small>U/S</small>`;
  dom['finish-par'].textContent = formatTime(map.par);
  dom['finish-medal-rule'].textContent = `S RANK ≤ ${formatTime(map.medals.s)}  ·  A ≤ ${formatTime(map.medals.a)}`;

  const zones = map.zones;
  const rows = [];
  for (let i = 1; i < zones.length; i++) {
    const t = run.splits[i];
    let d = null;
    if (!isPractice && prevSplits && prevSplits[i] != null && t != null) d = t - prevSplits[i];
    const dTxt = d == null ? '—' : formatSplit(d);
    const dCls = d == null ? 'neutral' : d <= 0 ? 'good' : 'bad';
    rows.push(`<div class="finish-split-row"><span class="fs-name">${zones[i].label}</span><span class="fs-time">${t != null ? formatTime(t) : '—:——.———'}</span><span class="fs-delta ${dCls}">${dTxt}</span></div>`);
  }
  dom['finish-split-list'].innerHTML = rows.join('');

  const ghostNote = dom['finish-ghost-note'];
  if (isPractice) {
    ghostNote.classList.add('off');
    ghostNote.querySelector('span').textContent = 'NO GHOST SAVED';
    ghostNote.querySelector('p').textContent = 'Practice clears are not recorded. Run Time Trial to bank a ghost and chase your best.';
  } else if (record) {
    ghostNote.classList.remove('off');
    ghostNote.querySelector('span').textContent = 'GHOST SAVED';
    ghostNote.querySelector('p').textContent = `Your ${formatTime(time)} line is now stored locally. Race it on your next run.`;
  } else {
    ghostNote.classList.add('off');
    ghostNote.querySelector('span').textContent = 'GHOST UNCHANGED';
    ghostNote.querySelector('p').textContent = `Your ${formatTime(prevPB)} best still holds the ghost. Run it back and catch it!`;
  }

  dom.hud.classList.add('hidden');
  dom.pause.classList.add('hidden');
  dom.finish.classList.remove('hidden');
  app.ignoreUnlock = true;
  exitLock();
  renderMenuData();

  audio.finish();
  if (record && !isPractice) setTimeout(() => audio.record(), 600);
  flash(record ? 'good' : 'good');
}

function restartRun() {
  closeModals();
  dom.pause.classList.add('hidden');
  dom.finish.classList.add('hidden');
  dom.hud.classList.remove('hidden');
  app.state = 'playing';
  app.accum = 0;
  resetRunState(true);
  app.ignoreUnlock = false;
  requestLock();
  audio.ui();
  toast(app.practice ? 'PRACTICE RESET' : 'FRESH RUN', 'BACK AT THE START PAD', '');
}

function handleFall() {
  const run = app.run, map = app.map, p = app.player;
  audio.fall();
  resetStyle(app.style);
  if (app.practice && run.lastCheckpoint > 0) {
    const z = map.zones[run.lastCheckpoint];
    resetPlayer(p, z.respawn);
    p.yaw = z.respawn.yaw;
    run.nextZone = run.lastCheckpoint + 1;
    run.record = [];
    app.lastOnGround = false;
    flash('good');
    audio.respawn();
    toast('CHECKPOINT RESTORE', `${z.label} · CLOCK STILL RUNNING`, 'good');
    renderSplits();
    return;
  }
  // Time trial (or practice before any checkpoint): full reset to insertion
  resetPlayer(p, map.spawn);
  const keepPrev = { prevPB: run.prevPB, prevSplits: run.prevSplits, practice: run.practice };
  app.run = makeRun();
  Object.assign(app.run, keepPrev);
  app.lastOnGround = false;
  app.stepDist = 0;
  app.landDip = 0;
  app.camRoll = 0;
  app.syncEMA = 0;
  if (app.ghost) app.ghost.setVisible(false);
  dom.hudTimer?.classList.remove('running');
  dom['hud-timer-state'].textContent = 'STANDBY';
  dom['hud-delta'].textContent = '';
  flash('bad');
  audio.respawn();
  toast('SPLASH!', 'BACK TO THE START PAD · CLOCK RESET', 'bad');
  renderSplits();
}

function togglePractice() {
  if (!['playing', 'paused', 'finished'].includes(app.state)) return;
  app.practice = !app.practice;
  closeModals();
  dom.finish.classList.add('hidden');
  dom.pause.classList.add('hidden');
  dom.hud.classList.remove('hidden');
  app.state = 'playing';
  app.accum = 0;
  resetRunState(true);
  app.ignoreUnlock = false;
  requestLock();
  audio.resume();
  audio.ui();
  toast(app.practice ? 'PRACTICE ON' : 'TIME TRIAL ON', app.practice ? 'CHECKPOINT RESPAWNS · NO RECORDS' : 'CLOCK + GHOST RECORDING ACTIVE', '');
}

function toggleMute() {
  app.muted = !app.muted;
  audio.setMuted(app.muted);
  if (app.state !== 'menu') toast('AUDIO', app.muted ? 'MUTED' : 'UNMUTED', '');
}

// ─────────────────────────────────────────────────────────────────────────────
// PAUSE / RESUME / QUIT
// ─────────────────────────────────────────────────────────────────────────────
function pauseGame() {
  if (app.state !== 'playing') return;
  app.state = 'paused';
  clearKeys();
  dom['btn-practice-label'].textContent = app.practice ? 'SWITCH TO TIME TRIAL' : 'SWITCH TO PRACTICE';
  dom.pause.classList.remove('hidden');
  audio.ui();
  audio.update(0, { active: false, speed: 0, onGround: true, onRamp: false });
  if (document.pointerLockElement) exitLock();
}
function resumeGame() {
  if (app.state !== 'paused') return;
  closeModals();
  dom.pause.classList.add('hidden');
  app.state = 'playing';
  app.accum = 0;
  app.ignoreUnlock = false;
  requestLock();
  audio.resume();
  audio.ui();
}
function quitToMenu() {
  clearKeys();
  closeModals();
  dom.pause.classList.add('hidden');
  dom.finish.classList.add('hidden');
  dom.hud.classList.add('hidden');
  app.state = 'menu';
  app.practice = false;
  app.ignoreUnlock = true;
  exitLock();
  if (app.ghost) app.ghost.setVisible(false);
  showMenu();
  renderMenuData();
  audio.ui();
}
function nextOperation() {
  const i = MAP_IDS.indexOf(app.mapId);
  const next = MAP_IDS[(i + 1) % MAP_IDS.length];
  app.practice = false;
  startMap(next);
}
function cycleMap(dir) {
  const i = MAP_IDS.indexOf(app.mapId);
  const next = MAP_IDS[(i + dir + MAP_IDS.length) % MAP_IDS.length];
  selectMap(next);
  audio.ui();
}

// ─────────────────────────────────────────────────────────────────────────────
// INPUT
// ─────────────────────────────────────────────────────────────────────────────
const GAME_CODES = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ControlLeft', 'ControlRight', 'ShiftLeft', 'ShiftRight',
]);
function onKeyDown(e) {
  const code = e.code;
  // Close modal first
  if (code === 'Escape' && app.openModal) { e.preventDefault(); closeModals(); return; }
  if (app.openModal) return;
  if (app.state === 'menu') {
    if (code === 'Enter') { e.preventDefault(); deployFromMenu(); }
    else if (code === 'ArrowLeft') { e.preventDefault(); cycleMap(-1); }
    else if (code === 'ArrowRight') { e.preventDefault(); cycleMap(1); }
    else if (e.key === '?') { e.preventDefault(); openModal('howto'); }
    else if (code === 'Escape') { closeModals(); }
    return;
  }
  if (app.state === 'playing') {
    if (e.repeat) { if (GAME_CODES.has(code)) e.preventDefault(); return; }
    if (code === 'Escape') { e.preventDefault(); if (document.pointerLockElement) exitLock(); else pauseGame(); return; }
    if (code === 'Enter') { e.preventDefault(); restartRun(); return; }
    if (code === 'KeyP') { e.preventDefault(); togglePractice(); return; }
    if (code === 'KeyM') { e.preventDefault(); toggleMute(); return; }
    if (code === 'KeyQ') { e.preventDefault(); doBananaTrick('peel'); return; }
    if (code === 'KeyE') { e.preventDefault(); doBananaTrick('toss'); return; }
    if (code === 'KeyF') { e.preventDefault(); doBananaTrick('balance'); return; }
    if (code === 'KeyG') { e.preventDefault(); doBananaTrick('flip'); return; }
    if (code === 'KeyC') { e.preventDefault(); doBananaTrick('shimmy'); return; }
    if (code === 'KeyX') { e.preventDefault(); doBananaTrick('chop'); return; }
    if (code === 'KeyR') { e.preventDefault(); doBananaTrick('rocket'); return; }
    if (code === 'Space') { e.preventDefault(); app.keys.Space = true; app.player.jumpBuffer = 0.2; return; }
    if (GAME_CODES.has(code)) { e.preventDefault(); app.keys[code] = true; }
    return;
  }
  if (app.state === 'paused') {
    if (e.repeat) return;
    if (code === 'KeyP') { e.preventDefault(); togglePractice(); }
    else if (code === 'KeyM') { e.preventDefault(); toggleMute(); }
    else if (code === 'Enter' || code === 'Escape') { e.preventDefault(); resumeGame(); }
    return;
  }
  if (app.state === 'finished') {
    if (e.repeat) return;
    if (code === 'KeyP') { e.preventDefault(); togglePractice(); }
    else if (code === 'KeyM') { e.preventDefault(); toggleMute(); }
    else if (code === 'Escape') { e.preventDefault(); quitToMenu(); }
  }
}
function onKeyUp(e) {
  if (GAME_CODES.has(e.code)) app.keys[e.code] = false;
}
function onMouseMove(e) {
  if (app.state !== 'playing' || !app.pointerLocked || app.openModal) return;
  const sens = 0.022 * app.settings.sensitivity * (Math.PI / 180); // CS-style: 0.022 deg per count at sens 1
  const dx = e.movementX || 0;
  const dy = e.movementY || 0;
  const p = app.player;
  p.yaw -= dx * sens;
  p.pitch -= dy * sens * (app.settings.invertY ? -1 : 1);
  p.pitch = clamp(p.pitch, -89 * DEG, 89 * DEG);
  app.mouseDX += dx;
  app.mouseDY += dy;
}
function onMouseDown(e) {
  if (app.state === 'playing' && app.pointerLocked && e.button === 0) {
    doBananaTrick('twirl');
  }
}

/**
 * Apply the style meter's speed multiplier to the player's actual velocity.
 * Called every simulation tick: whenever the target multiplier changes (a
 * trick fills the bar, or idle decay drains it), current horizontal speed is
 * rescaled by newBoost / oldBoost, so the bar literally multiplies your speed.
 */
function applyStyleBoost() {
  const p = app.player, st = app.style;
  if (!p || !st) return;
  const target = boostMultiplier(st);
  if (Math.abs(target - st.appliedBoost) > 1e-5) {
    const k = target / st.appliedBoost;
    p.vel.x *= k;
    p.vel.z *= k;
    const cap = PHYS.MAX_VELOCITY - 20;
    const hsp = Math.hypot(p.vel.x, p.vel.z);
    if (hsp > cap) { const sc = cap / hsp; p.vel.x *= sc; p.vel.z *= sc; }
    p.speed2d = Math.hypot(p.vel.x, p.vel.z);
    p.speed3d = Math.hypot(p.vel.x, p.vel.y, p.vel.z);
    st.appliedBoost = target;
  }
}

function doBananaTrick(kind) {
  if (app.state !== 'playing') return;
  const def = TRICKS[kind];
  if (!def) return;
  app.weapon.triggerTrick(kind);
  const wasMax = app.style.meter >= 95;
  const res = registerTrick(app.style, kind);
  if (!res) return;
  if (res.spam) {
    audio.spam();
    toast('SPAM PENALTY', `−${res.penalty} STYLE · COMBO BROKEN`, 'bad');
    if (dom.hudSpeed) {
      dom.hudSpeed.classList.add('style-penalty');
      clearTimeout(app.penaltyTimer);
      app.penaltyTimer = setTimeout(() => dom.hudSpeed.classList.remove('style-penalty'), 480);
    }
    return;
  }
  if (def.sound === 'slash') audio.slash();
  else if (typeof audio[def.sound] === 'function') audio[def.sound]();
  if (!wasMax && app.style.meter >= 95) audio.styleMax();
  if (res.combo) {
    audio.combo(res.combo.bonus >= 24 ? 2 : 1);
    toast('BANANA COMBO', `${res.combo.name}! +${Math.round(res.gain)} STYLE`, 'good');
    flash('good');
  } else if (kind === 'peel') {
    toast('BANANA TRICK', `${app.weapon.anim.peeled ? 'PEELED!' : 'RE-PEELED!'} +${Math.round(res.gain)} STYLE`, 'good');
  } else {
    toast('BANANA TRICK', `${def.toast} +${Math.round(res.gain)} STYLE`, 'good');
  }
}
function onCanvasClick() {
  if (app.state === 'playing' && !app.pointerLocked) {
    app.ignoreUnlock = false;
    requestLock();
    audio.resume();
  }
}

function deployFromMenu() {
  if (app.state !== 'menu') return;
  audio.init();
  audio.resume();
  startMap(app.mapId);
}

function wireUI() {
  // Global pointerdown unlocks audio
  window.addEventListener('pointerdown', () => { audio.init(); audio.resume(); }, { capture: true });

  // Menu buttons
  dom['btn-deploy'].addEventListener('click', deployFromMenu);
  for (const el of $$('[data-open]')) {
    el.addEventListener('click', (e) => { e.preventDefault(); openModal(el.dataset.open); });
  }
  for (const el of $$('[data-close]')) {
    el.addEventListener('click', (e) => { e.preventDefault(); closeModals(); });
  }
  dom['map-list'].addEventListener('click', (e) => {
    const card = e.target.closest('.map-card');
    if (!card) return;
    selectMap(card.dataset.map);
    audio.ui();
  });
  dom['map-list'].addEventListener('mouseover', (e) => {
    const card = e.target.closest('.map-card');
    if (card && card.dataset.map !== app.lastHoverCard) {
      app.lastHoverCard = card.dataset.map;
      audio.uiHover();
    }
  });
  dom['btn-resume'].addEventListener('click', resumeGame);
  dom['btn-restart'].addEventListener('click', restartRun);
  dom['btn-practice'].addEventListener('click', togglePractice);
  dom['btn-quit'].addEventListener('click', quitToMenu);
  dom['btn-again'].addEventListener('click', restartRun);
  dom['btn-next'].addEventListener('click', nextOperation);
  dom['btn-menu'].addEventListener('click', quitToMenu);
  dom['btn-reset-settings'].addEventListener('click', resetSettings);

  // Hover sounds on buttons
  document.addEventListener('mouseover', (e) => {
    const b = e.target.closest?.('.btn, .nav-link, .icon-btn');
    if (b && b !== app.lastHoverBtn) { app.lastHoverBtn = b; audio.uiHover(); }
  });
  document.addEventListener('click', (e) => {
    const b = e.target.closest?.('.btn, .nav-link, .icon-btn');
    if (b) audio.ui();
  });

  // Settings controls
  for (const id of ['set-sens', 'set-fov', 'set-invert', 'set-hints', 'set-master', 'set-sfx', 'set-ambient', 'set-speedlines', 'set-bob']) {
    dom[id].addEventListener('input', onSettingInput);
    dom[id].addEventListener('change', onSettingInput);
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', clearKeys);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { clearKeys(); if (app.state === 'playing') pauseGame(); }
  });
  document.addEventListener('mousemove', onMouseMove);
  document.addEventListener('mousedown', onMouseDown);
  dom.gl.addEventListener('click', onCanvasClick);
  window.addEventListener('resize', onResize);
  window.addEventListener('contextmenu', (e) => { if (app.state !== 'menu') e.preventDefault(); });
}

// ─────────────────────────────────────────────────────────────────────────────
// SIMULATION
// ─────────────────────────────────────────────────────────────────────────────
function simulateTick(dt) {
  const p = app.player;
  if (!p) return;
  tickStyle(app.style, dt);
  const k = app.keys;
  const input = {
    forward: !!k.KeyW, back: !!k.KeyS, left: !!k.KeyA, right: !!k.KeyD,
    duck: !!(k.ControlLeft || k.ControlRight), walk: !!(k.ShiftLeft || k.ShiftRight),
    jump: !!k.Space, yaw: p.yaw,
    boost: boostMultiplier(app.style),
  };
  const wasGround = app.lastOnGround;
  const prevVy = p.vel.y;
  tickPlayer(p, app.map, input, dt);
  applyStyleBoost();
  const nowGround = p.onGround;
  // Jump sound (jump happens inside tickPlayer and records the tick)
  if (p.lastJumpTick === p.ticks) audio.jump();
  // Bounce pad launch
  if (p.lastPadTick === p.ticks) {
    audio.pad();
    app.weapon.kickLand(0.5);
    flash('good');
    toast('BOING!', 'BOUNCE PAD LAUNCH', 'good');
  }
  // Landing transition
  if (!wasGround && nowGround) {
    const strength = clamp(Math.abs(prevVy) / 520 + 0.18, 0.25, 1.35);
    audio.land(strength);
    app.landDip = Math.min(11, 2 + Math.abs(prevVy) * 0.018);
    app.weapon.kickLand(strength * 0.7);
  }
  app.lastOnGround = nowGround;

  // Footsteps on flat surfaces
  if (nowGround && p.speed2d > 55) {
    app.stepDist += p.speed2d * dt;
    if (app.stepDist > 128) { app.stepDist = 0; audio.footstep(false, p.speed2d); }
  } else {
    app.stepDist = Math.min(app.stepDist, 70);
  }

  updateRunTick(dt);
}

function updateRunTick(dt) {
  const run = app.run, p = app.player, map = app.map, zones = map.zones;
  if (!run || run.finished) return;

  // Fall out of the world
  if (!isFinite(p.pos.y) || p.pos.y < map.killY) { handleFall(); return; }

  if (!run.started) {
    if (insideZone(zones[0])) run.wasInStart = true;
    else if (run.wasInStart) beginRun();
  }

  if (run.started) {
    run.time += dt;
    run.topSpeed = Math.max(run.topSpeed, p.speed2d);
    pushGhostSample(false);

    for (let i = run.nextZone; i < zones.length; i++) {
      if (insideZone(zones[i])) { onZoneReached(i); break; }
    }
    if (app.run.finished || app.state !== 'playing') return;
  }

  updateGhost();
}

function updateGhost() {
  const g = app.ghost;
  if (!g) return;
  const run = app.run, p = app.player;
  const save = app.saves[app.mapId];
  const frames = (!app.practice && save?.ghost && save.ghost.length > 1) ? save.ghost : null;
  if (!frames || !run.started) { g.setVisible(false); return; }
  const t = run.time;
  let idx = run.ghostIndex;
  if (idx >= frames.length - 1) { g.setVisible(false); return; }
  while (idx < frames.length - 2 && frames[idx + 1][4] < t) idx++;
  run.ghostIndex = idx;
  const a = frames[idx], b = frames[idx + 1];
  if (t > b[4] && idx >= frames.length - 2) { g.setVisible(false); return; }
  const span = Math.max(0.0001, b[4] - a[4]);
  const u = clamp((t - a[4]) / span, 0, 1);
  const gx = lerp(a[0], b[0], u), gy = lerp(a[1], b[1], u), gz = lerp(a[2], b[2], u);
  // Never draw the hologram inside the player's face.
  const ddx = p.pos.x - gx, ddy = (p.pos.y + 40) - (gy + 40), ddz = p.pos.z - gz;
  if (ddx * ddx + ddy * ddy + ddz * ddz < 190 * 190) { g.setVisible(false); return; }
  g.setPose(gx, gy, gz, lerp(a[3], b[3], u));
  g.pulse(app.elapsed);
  g.setVisible(true);
}

// ─────────────────────────────────────────────────────────────────────────────
// CAMERA / WEAPON / AUDIO FRAME UPDATE
// ─────────────────────────────────────────────────────────────────────────────
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3();

function updateCamera(dt) {
  const cam = app.camera;
  if (!app.world) return;
  if (app.state === 'menu' || app.state === 'boot') {
    app.world.getPreviewPose(app.elapsed, _v1, _v2);
    cam.position.copy(_v1);
    cam.up.set(0, 1, 0);
    cam.lookAt(_v2);
    if (Math.abs(cam.fov - 52) > 0.01) { cam.fov = 52; cam.updateProjectionMatrix(); }
    app.camFov = 52;
    return;
  }
  if (app.state === 'finished') {
    app.finishTime += dt;
    app.world.getFinishPose(app.finishTime, _v1, _v2);
    cam.position.copy(_v1);
    cam.up.set(0, 1, 0);
    cam.lookAt(_v2);
    if (Math.abs(cam.fov - 54) > 0.01) { cam.fov = 54; cam.updateProjectionMatrix(); }
    app.camFov = 54;
    return;
  }
  // Playing or paused — first person
  const p = app.player, s = app.settings;
  const eye = lerp(PHYS.STAND_EYE, PHYS.DUCK_EYE, p.duckAmount || 0);
  // Bob & landing settle
  let bob = 0, sway = 0;
  const speed = p.speed2d;
  if (s.bob && p.onGround && speed > 40) {
    app.bobPhase += dt * (5.2 + Math.min(speed, 500) * 0.011);
    const amp = Math.min(1, speed / 250) * (p.onRamp ? 0.2 : 1);
    bob = Math.sin(app.bobPhase * 2) * 0.9 * amp;
    sway = Math.cos(app.bobPhase) * 0.55 * amp;
    if (speed > 150 && app.state === 'playing') {
      app.stepDist += 0; // footsteps are driven inside the sim tick
    }
  }
  app.landDip += (0 - app.landDip) * Math.min(1, dt * 9);
  cam.position.set(p.pos.x + sway, p.pos.y + eye + bob - app.landDip, p.pos.z);

  // Roll into strafes / banks
  const k = app.keys;
  let strafe = 0;
  if (app.state === 'playing') strafe = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0);
  let targetRoll = 0;
  if (s.bob) {
    if (p.onRamp) {
      const sign = p.rampBank === 'left' ? 1 : p.rampBank === 'right' ? -1 : 0;
      targetRoll = sign * 0.03 * (strafe !== 0 ? 1 : 0.45);
    } else if (p.onGround) {
      targetRoll = -strafe * 0.011;
    } else {
      targetRoll = -strafe * 0.018;
    }
  }
  app.camRoll += (targetRoll - app.camRoll) * Math.min(1, dt * 7);

  // FOV: base + speed rush
  const baseFov = s.fov;
  const fovKick = s.bob ? clamp((p.speed3d - 260) / 1700, 0, 1) * 8 : 0;
  const targetFov = baseFov + fovKick;
  app.camFov += (targetFov - app.camFov) * Math.min(1, dt * 5);
  if (Math.abs(cam.fov - app.camFov) > 0.02) { cam.fov = app.camFov; cam.updateProjectionMatrix(); }

  cam.rotation.set(p.pitch || 0, p.yaw || 0, app.camRoll);
}

function updateWeaponAndAudio(dt) {
  const p = app.player;
  const audioState = {
    active: app.state === 'playing', speed: p ? p.speed2d : 0,
    onGround: p ? p.onGround : true, onRamp: p ? p.onRamp : false,
  };
  audio.update(dt, audioState);

  if (app.state === 'playing' || app.state === 'paused') {
    const k = app.keys;
    const strafe = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0);
    app.weapon.update(app.state === 'playing' ? dt : 0, {
      speed: p.speed2d, onGround: p.onGround, onRamp: p.onRamp, strafe,
      deltaYaw: app.mouseDX, deltaPitch: app.mouseDY,
    });
  }
  app.mouseDX = 0;
  app.mouseDY = 0;
}

// ─────────────────────────────────────────────────────────────────────────────
// HUD
// ─────────────────────────────────────────────────────────────────────────────
function renderSplits() {
  // Modern glass routes use a single start → finish timer; the old split
  // list panel is intentionally gone from the clean HUD.
}

function drawRadar() {
  const cv = dom.radar;
  if (!cv || !app.map) return;
  const ctx = cv.getContext('2d');
  const S = cv.width; // 360
  ctx.clearRect(0, 0, S, S);
  const b = app.map.bounds;
  const pad = 42;
  const dx = b.maxX - b.minX, dz = b.maxZ - b.minZ;
  const scale = Math.min((S - pad * 2) / dx, (S - pad * 2) / dz);
  const ox = (S - dx * scale) / 2 - b.minX * scale;
  const oy = (S - dz * scale) / 2 - b.minZ * scale;
  const X = (x) => ox + x * scale;
  const Z = (z) => oy + z * scale;
  const accent = app.world?.theme.accent || '#ffb454';
  const run = app.run;
  const p = app.player;

  // grid
  ctx.strokeStyle = 'rgba(255,255,255,0.055)'; ctx.lineWidth = 1;
  for (let i = pad; i <= S - pad; i += (S - pad * 2) / 4) {
    ctx.beginPath(); ctx.moveTo(i, pad); ctx.lineTo(i, S - pad); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(pad, i); ctx.lineTo(S - pad, i); ctx.stroke();
  }
  // faint concentric ring
  ctx.strokeStyle = 'rgba(255,255,255,0.06)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(S / 2, S / 2, S * 0.36, 0, Math.PI * 2); ctx.stroke();

  // course path (glow under-stroke + main stroke)
  const path = app.map.path;
  const trace = () => {
    ctx.beginPath();
    for (let i = 0; i < path.length; i++) {
      const sx = X(path[i][0]), sz = Z(path[i][2]);
      if (i === 0) ctx.moveTo(sx, sz); else ctx.lineTo(sx, sz);
    }
  };
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  trace(); ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 9; ctx.stroke();
  trace(); ctx.strokeStyle = 'rgba(226,236,240,0.55)'; ctx.lineWidth = 3; ctx.stroke();

  // zones
  const pulse = 0.5 + 0.5 * Math.sin(app.elapsed * 4.5);
  for (const z of app.map.zones) {
    const zx = X(z.x), zy = Z(z.z);
    const isNext = z.index === run?.nextZone && run.started && !run.finished;
    const reached = z.kind === 'finish' ? false : (z.index === 0 ? true : run?.splits?.[z.index] != null);
    if (isNext) {
      ctx.strokeStyle = accent; ctx.globalAlpha = 0.35 + 0.35 * pulse; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(zx, zy, 9 + pulse * 7, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (z.kind === 'finish') {
      ctx.fillStyle = '#f3f2ec'; ctx.fillRect(zx - 7, zy - 7, 7, 7); ctx.fillRect(zx, zy, 7, 7);
      ctx.fillStyle = accent; ctx.fillRect(zx, zy - 7, 7, 7); ctx.fillRect(zx - 7, zy, 7, 7);
    } else {
      ctx.beginPath(); ctx.arc(zx, zy, z.index === 0 ? 6 : 5, 0, Math.PI * 2);
      ctx.fillStyle = reached ? '#f1f4f5' : 'rgba(8,12,16,0.9)';
      ctx.fill();
      ctx.lineWidth = 2.5; ctx.strokeStyle = z.index === 0 ? accent : 'rgba(255,255,255,0.75)'; ctx.stroke();
    }
  }

  // ghost
  if (app.ghost?.group.visible) {
    const gp = app.ghost.group.position;
    ctx.beginPath(); ctx.arc(X(gp.x), Z(gp.z), 7, 0, Math.PI * 2);
    ctx.fillStyle = '#8efff1'; ctx.globalAlpha = 0.85; ctx.fill(); ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(142,255,241,0.35)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(X(gp.x), Z(gp.z), 13, 0, Math.PI * 2); ctx.stroke();
  }

  // player arrow
  if (p) {
    const px = X(p.pos.x), pz = Z(p.pos.z);
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    const ang = Math.atan2(fz, fx);
    ctx.save();
    ctx.translate(px, pz);
    // view cone
    ctx.save();
    ctx.rotate(ang);
    const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, 46);
    grad.addColorStop(0, 'rgba(255,180,84,0.34)'); grad.addColorStop(1, 'rgba(255,180,84,0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 46, -0.5, 0.5); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.rotate(ang);
    ctx.shadowColor = '#ffb454'; ctx.shadowBlur = 14;
    ctx.fillStyle = '#ffb454';
    ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-9, -8); ctx.lineTo(-4, 0); ctx.lineTo(-9, 8); ctx.closePath(); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(8,10,14,0.9)'; ctx.stroke();
    ctx.restore();
  }
}

function updateHud(dt) {
  const run = app.run, p = app.player, zones = app.map?.zones;
  if (!run || !p) return;
  const running = run.started && !run.finished;
  // Timer
  setText('hud-time', formatTime(run.started ? run.time : 0));
  dom.hudTimer?.classList.toggle('running', running);
  // Stage line
  let stageTxt;
  if (!run.started) stageTxt = 'LEAVE THE PAD TO START';
  else if (run.finished) stageTxt = 'COURSE COMPLETE';
  else stageTxt = `RIDE TO THE FINISH · ${app.practice ? 'PRACTICE' : `PAR ${formatTime(app.map.par)}`}`;
  setText('hud-stage', stageTxt);

  // Delta / PB line in timer sub
  const deltaEl = dom['hud-delta'];
  if (run.lastDelta != null) {
    const v = formatSplit(run.lastDelta);
    const cls = `delta ${run.lastDelta <= 0 ? 'good' : 'bad'}`;
    if (app.lastHud.delta !== v + cls) { deltaEl.textContent = v; deltaEl.className = cls; app.lastHud.delta = v + cls; }
  } else if (run.started && run.prevPB != null) {
    const v = `PB ${formatTime(run.prevPB)}`;
    if (app.lastHud.delta !== v + 'neutral') { deltaEl.textContent = v; deltaEl.className = 'delta neutral'; app.lastHud.delta = v + 'neutral'; }
  } else {
    if (app.lastHud.delta !== '') { deltaEl.textContent = ''; app.lastHud.delta = ''; }
  }

  // Speed
  const speed = Math.round(p.speed2d);
  setText('speed-val', String(speed).padStart(4, '0'));
  const pct = clamp(p.speed2d / 2250, 0, 1) * 100;
  if (Math.abs((app.lastHud.speedPct ?? -1) - pct) > 0.4) {
    dom['speed-fill'].style.width = `${pct.toFixed(1)}%`;
    app.lastHud.speedPct = pct;
  }
  let status = 'STANDBY';
  if (p.onRamp) status = `SURFING // ${p.rampBank === 'left' ? 'A' : 'D'}`;
  else if (!p.onGround) status = p.vel.y > 40 ? 'FLYING' : 'AIRBORNE';
  else if (speed > 25) status = 'GROUNDED';
  setText('speed-status', status);

  // Banana style meter + speed boost multiplier
  const st = app.style;
  const stylePct = clamp(st.meter, 0, 100);
  const boost = boostMultiplier(st);
  const rank = styleRank(st);
  if (app.lastHud.stylePct == null || Math.abs(app.lastHud.stylePct - stylePct) > 0.15) {
    dom['style-fill'].style.width = `${stylePct.toFixed(1)}%`;
    app.lastHud.stylePct = stylePct;
  }
  const comboOn = st.combo >= 2;
  const styleSig = `${rank.rank}|${rank.cls}|${st.combo}|${st.lastTrick}`;
  if (app.lastHud.styleSig !== styleSig) {
    dom['style-rank'].textContent = rank.rank;
    dom['style-rank'].className = `style-rank ${rank.cls}`;
    dom['style-combo'].textContent = comboOn ? `COMBO ×${st.combo}` : 'NO COMBO';
    dom['style-combo'].classList.toggle('on', comboOn);
    dom['style-trick'].textContent = st.lastTrick && TRICKS[st.lastTrick]
      ? TRICKS[st.lastTrick].name.toUpperCase()
      : 'LAND TRICKS TO BUILD BOOST';
    app.lastHud.styleSig = styleSig;
  }
  setText('style-boost', `×${boost.toFixed(2)}`);
  setText('style-pct', `${Math.round(stylePct)}%`);
  dom.hudSpeed?.classList.toggle('style-hot', stylePct >= 45);
  dom.hudSpeed?.classList.toggle('style-max', stylePct >= 95);

  // Keys
  const playing = app.state === 'playing';
  const k = app.keys;
  const wDown = playing && !!k.KeyW, aDown = playing && !!k.KeyA, dDown = playing && !!k.KeyD;
  toggleClass('key-w', 'active', wDown);
  toggleClass('key-a', 'active', aDown);
  toggleClass('key-d', 'active', dDown);
  const targetA = playing && p.onRamp && p.rampBank === 'left';
  const targetD = playing && p.onRamp && p.rampBank === 'right';
  toggleClass('key-a', 'target', targetA && !aDown);
  toggleClass('key-d', 'target', targetD && !dDown);

  // Sync EMA
  let good = false;
  if (playing && p.onRamp) {
    good = (p.rampBank === 'left' && aDown) || (p.rampBank === 'right' && dDown);
  }
  const syncTarget = good ? 1 : 0;
  app.syncEMA += (syncTarget - app.syncEMA) * Math.min(1, dt * 5.5);
  if (app.state !== 'playing') app.syncEMA *= (1 - Math.min(1, dt * 2));
  const syncPct = Math.round(app.syncEMA * 100);
  setText('sync-pct', `${syncPct}%`);
  setText('sync-fill', '', `${Math.max(2, syncPct)}%`);

  // State pill
  const sp = dom['state-pill'];
  let cls, txt, tilt;
  if (playing && p.onRamp) {
    cls = 'keys-state ramp'; txt = `SURF ${p.rampBank === 'left' ? 'LEFT' : 'RIGHT'}`;
    const slope = p.rampSurface?.slope;
    tilt = slope ? `${Math.round(slope)}° GLASS` : 'ON GLASS';
  } else if (!p.onGround) {
    cls = 'keys-state air'; txt = p.vel.y > 40 ? 'JUMPING' : 'AIRBORNE';
    tilt = `${Math.round(speed)} U/S`;
  } else if (speed > 25) {
    cls = 'keys-state ground'; txt = 'GROUNDED';
    tilt = `${Math.round(p.speed2d)} U/S`;
  } else {
    cls = 'keys-state ground'; txt = 'READY'; tilt = '—';
  }
  if (app.lastHud.stateCls !== cls) { sp.className = cls; app.lastHud.stateCls = cls; }
  if (app.lastHud.stateTxt !== txt) { sp.innerHTML = `<i></i> ${txt}`; app.lastHud.stateTxt = txt; }
  setText('state-tilt', tilt);

  // Surf / jump hint
  const hint = dom['surf-hint'];
  let hintSig = '';
  let hintKey = 'A', hintWide = false, hintOrange = false, hintText = '', hintTail = 'STEER WITH MOUSE';
  if (playing && app.settings.hints) {
    // 1) upcoming ramp-to-ramp jump (works while riding glass or running)
    if (p.onRamp || p.onGround) {
      let bestGap = null, bestDist = Infinity, bestUrgent = false;
      const fwdX = -Math.sin(p.yaw), fwdZ = -Math.cos(p.yaw);
      for (const g of app.map.gaps) {
        if (!g.needsJump) continue;
        const dx = g.start.x - p.pos.x, dz = g.start.z - p.pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 760 || dist >= bestDist) continue;
        if (Math.abs(p.pos.y - g.start.y) > 520) continue;
        if (dist > 30 && (dx * fwdX + dz * fwdZ) / dist < 0.15) continue;
        bestGap = g; bestDist = dist; bestUrgent = dist < 190;
      }
      if (bestGap) {
        hintSig = `gap-${bestGap.id}-${bestUrgent ? 'now' : 'soon'}`;
        hintKey = 'SPACE'; hintWide = true;
        hintText = bestUrgent ? 'JUMP NOW!' : (bestGap.wallId != null ? 'JUMP THROUGH THE RING' : 'JUMP THE GAP');
        hintTail = bestUrgent ? 'TAP OR HOLD' : 'AT THE RAMP END';
      }
    }
    // 2) otherwise, strafe prompt while on a ramp
    if (!hintSig && p.onRamp) {
      const left = p.rampBank === 'left';
      hintSig = `ramp-${p.rampBank}`;
      hintKey = left ? 'A' : 'D'; hintOrange = !left;
      hintText = left ? 'HOLD A INTO THE CYAN EDGE' : 'HOLD D INTO THE ORANGE EDGE';
      hintTail = 'STEER WITH MOUSE';
    }
  }
  const showHint = !!hintSig;
  if (app.lastHud.hint !== hintSig) {
    hint.classList.toggle('show', showHint);
    if (showHint) {
      dom['hint-key'].textContent = hintKey;
      dom['hint-key'].className = `hint-key${hintWide ? ' wide' : ''}${hintOrange ? ' orange' : ''}`;
      dom['hint-text'].textContent = hintText;
      if (dom['hint-tail']) dom['hint-tail'].textContent = hintTail;
    }
    app.lastHud.hint = hintSig;
  }

  // Radar at ~20 Hz
  app.radarAcc += dt;
  if (app.radarAcc >= 0.05) { app.radarAcc = 0; drawRadar(); }
}

function setText(id, text, width = null) {
  const el = dom[id];
  if (!el) return;
  if (el.textContent !== text) el.textContent = text;
  if (width != null && el.style.width !== width) el.style.width = width;
}
function toggleClass(id, cls, on) {
  const el = dom[id];
  if (!el) return;
  if (el.classList.contains(cls) !== on) el.classList.toggle(cls, on);
}

// ─────────────────────────────────────────────────────────────────────────────
// FULL-SCREEN FX (speed lines)
// ─────────────────────────────────────────────────────────────────────────────
function drawFx(dt) {
  const ctx = dom.fx.getContext('2d');
  const w = window.innerWidth, h = window.innerHeight;
  ctx.setTransform(app.fxDpr, 0, 0, app.fxDpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  if (app.state !== 'playing' || !app.player || !app.settings.speedLines) return;
  const p = app.player;
  const speed = p.speed2d;
  const intensity = clamp((speed - 720) / 1000, 0, 1);
  if (intensity <= 0.01) return;
  const cx = w / 2, cy = h / 2;
  const minDim = Math.min(w, h);
  const seed = Math.floor(app.elapsed * 28);
  const rnd = (n) => {
    const x = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453;
    return x - Math.floor(x);
  };
  const count = Math.floor(18 + intensity * 26);
  ctx.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const ang = rnd(i + 1) * Math.PI * 2;
    const r0 = minDim * (0.42 + 0.2 * rnd(i + 41) + 0.12 * intensity);
    const len = minDim * (0.04 + 0.14 * rnd(i + 91)) * (0.4 + intensity);
    const alpha = (0.05 + 0.2 * rnd(i + 131)) * intensity;
    const x0 = cx + Math.cos(ang) * r0, y0 = cy + Math.sin(ang) * r0;
    const x1 = cx + Math.cos(ang) * (r0 + len), y1 = cy + Math.sin(ang) * (r0 + len);
    ctx.strokeStyle = p.onRamp
      ? (p.rampBank === 'left' ? `rgba(150,255,240,${alpha})` : `rgba(255,200,160,${alpha})`)
      : `rgba(235,246,248,${alpha})`;
    ctx.lineWidth = 1 + rnd(i + 201) * 2.2 * intensity;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// MAIN LOOP
// ─────────────────────────────────────────────────────────────────────────────
function frame(now) {
  requestAnimationFrame(frame);
  const rawDt = (now - app.lastNow) / 1000;
  const dt = clamp(isFinite(rawDt) ? rawDt : 0.016, 0, 0.05);
  app.lastNow = now;
  app.elapsed += dt;

  if (app.state === 'playing' && app.player && app.run) {
    app.accum += dt;
    let steps = 0;
    while (app.accum >= STEP && steps < 10 && app.state === 'playing') {
      simulateTick(STEP);
      app.accum -= STEP;
      steps++;
    }
    if (app.accum > STEP * 12) app.accum = 0; // never spiral after a hitch
  }

  if (app.world) {
    app.world.update(dt, app.elapsed, app.camera);
    updateCamera(dt);
    updateWeaponAndAudio(dt);
    if (app.state === 'playing' || app.state === 'paused') updateHud(dt);
    drawFx(dt);

    const r = app.renderer;
    r.clear();
    r.render(app.world.scene, app.camera);
    if (app.state === 'playing' || app.state === 'paused') {
      r.clearDepth();
      r.render(app.weapon.scene, app.weapon.camera);
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// BOOT
// ─────────────────────────────────────────────────────────────────────────────
async function boot() {
  cacheDom();
  initRenderer();
  wireUI();

  // Wait for the local fonts so canvas sign textures render in the right face.
  try {
    if (document.fonts) {
      await Promise.race([
        Promise.all([
          document.fonts.load('600 64px "Fredoka"'), document.fonts.load('700 64px "Fredoka"'),
          document.fonts.load('800 26px "Nunito"'), document.fonts.load('900 26px "Nunito"'),
          document.fonts.ready,
        ]),
        new Promise((res) => setTimeout(res, 1800)),
      ]);
    }
  } catch (_) { /* ignore */ }

  renderMenuData();
  selectMap('cove');
  syncSettingsUI();
  applyAudioSettings();
  onResize();
  renderMenuData();
  updateActiveCard();
  updateMenuDetail();

  // Pre-compile the scene once so the first run starts smoothly
  try { app.renderer.compile(app.world.scene, app.camera); } catch (_) { /* ignore */ }

  app.state = 'menu';
  app.lastNow = performance.now();
  dom.boot.classList.add('done');
  setTimeout(() => dom.boot.classList.add('hidden'), 650);
  requestAnimationFrame(frame);

  // Debug / automation hooks (also handy from the browser console)
  window.__SURF__ = {
    app,
    selectMap, startMap, restartRun, pauseGame, resumeGame, quitToMenu, togglePractice,
    openModal, closeModals, renderMenuData, simulateTick,
  };
}

boot().catch((err) => {
  console.error('[boot] fatal', err);
  const bootEl = document.getElementById('boot');
  if (bootEl) {
    bootEl.classList.remove('done', 'hidden');
    const t = bootEl.querySelector('.boot-text');
    if (t) { t.textContent = 'BOOT FAILURE — CHECK CONSOLE'; t.style.color = '#ff7777'; }
  }
});
