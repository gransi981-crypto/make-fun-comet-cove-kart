// Comet Cove Kart Club — race direction: screens, input, the fixed-step
// simulation, standings, lap timing and the staged screenshot scenes.

import { buildTrack, SAMPLE_COUNT, pointAt } from './track.js';
import { RACERS, makeKart, driveKart, aiInput, collideKarts, kartSpeed } from './karts.js';
import { makeItemBoxes, makeBoostPads, updatePickups, useItem, updateHazards } from './items.js';
import { makeScenery, drawScene } from './render.js';
import { SoundBank } from './audio.js';

const TOTAL_LAPS = 3;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const shotMode = params.get('shot');

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const track = buildTrack();
const scenery = makeScenery(track);
const sound = new SoundBank();

const state = {
  track,
  scenery,
  karts: [],
  player: null,
  boxes: [],
  pads: makeBoostPads(track),
  world: { projectiles: [], slicks: [] },
  particles: [],
  camera: { x: 0, y: 0 },
  phase: 'title',
  countdown: 3.6,
  goFlash: 0,
  time: 0,
  raceTime: 0,
  lap: 1,
  totalLaps: TOTAL_LAPS,
  place: 8,
  standings: [],
  bestLap: Infinity,
  lastLapTime: 0,
  lapStart: 0,
  message: null,
  muted: false,
  rng: mulberry(987654),
};

const keys = new Set();
let itemQueued = false;

function resetRace(seed = 987654) {
  state.rng = mulberry(seed);
  // Player starts mid-grid; the field shuffles around them each race.
  const order = RACERS.map((racer, i) => ({ racer, i }));
  const rivals = order.slice(1).sort(() => state.rng() - 0.5);
  const grid = [...rivals.slice(0, 4), order[0], ...rivals.slice(4)];
  state.karts = grid.map((entry, slot) => makeKart(track, entry.racer, slot));
  state.player = state.karts.find((k) => k.racer.name === 'You');
  state.boxes = makeItemBoxes(track);
  state.world = { projectiles: [], slicks: [] };
  state.particles = [];
  state.raceTime = 0;
  state.lap = 1;
  state.bestLap = Infinity;
  state.lapStart = 0;
  state.lastLapTime = 0;
  state.message = null;
  updateStandings();
  snapCamera();
}

function snapCamera() {
  state.camera.x = state.player.x;
  state.camera.y = state.player.y;
}

function updateStandings() {
  state.standings = [...state.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  state.place = state.standings.indexOf(state.player) + 1;
  return new Map(state.standings.map((kart, i) => [kart, i + 1]));
}

function say(text, seconds = 2.2) {
  state.message = { text, until: state.time + seconds };
}

function spawnParticles(x, y, colour, count, speed = 130, size = 4) {
  for (let i = 0; i < count; i++) {
    const ang = state.rng() * Math.PI * 2;
    const v = speed * (0.35 + state.rng() * 0.85);
    state.particles.push({
      x, y,
      vx: Math.cos(ang) * v,
      vy: Math.sin(ang) * v - 30,
      life: 0.55 + state.rng() * 0.5,
      maxLife: 1,
      size: size * (0.6 + state.rng() * 0.8),
      colour,
    });
  }
}

function handleEvents(events) {
  for (const event of events) {
    const kart = event.kart;
    const isPlayer = kart === state.player;
    if (event.type === 'pickup') {
      spawnParticles(kart.x, kart.y, '#8ef3ff', 12, 110, 3.5);
      if (isPlayer) sound.pickup();
    } else if (event.type === 'drift-boost' || event.type === 'pad') {
      spawnParticles(kart.x, kart.y, '#ffd23f', 16, 170, 4);
      if (isPlayer) sound.boost();
    } else if (event.type === 'bubble-hit' || event.type === 'slick-hit' || event.type === 'comet-hit') {
      spawnParticles(kart.x, kart.y, '#4dd8ff', 22, 200, 4.5);
      if (isPlayer) { sound.hit(); say('SPUN OUT!', 1.4); }
    } else if (event.type === 'shield-block') {
      spawnParticles(kart.x, kart.y, '#ffb347', 14, 140, 4);
      if (isPlayer) { sound.shieldBlock(); say('LANTERN BLOCKED IT!', 1.6); }
    } else if (event.type === 'use-item' && isPlayer) {
      if (event.item === 'spark' || event.item === 'comet') sound.boost();
    }
  }
}

function playerInput() {
  const up = keys.has('arrowup') || keys.has('w');
  const down = keys.has('arrowdown') || keys.has('s');
  const left = keys.has('arrowleft') || keys.has('a');
  const right = keys.has('arrowright') || keys.has('d');
  return {
    throttle: up ? 1 : down ? -1 : 0,
    steer: (right ? 1 : 0) - (left ? 1 : 0),
    drift: keys.has('shift'),
  };
}

function simulate(dt) {
  const events = [];
  const places = updateStandings();

  if (itemQueued) {
    itemQueued = false;
    useItem(state.player, state.world, events);
  }

  for (const kart of state.karts) {
    if (kart.finished) {
      driveKart(track, kart, { throttle: 0.55, steer: 0, drift: false }, dt, events);
      continue;
    }
    const input = kart === state.player
      ? playerInput()
      : aiInput(track, kart, state.player.progress, dt, state.rng);
    driveKart(track, kart, input, dt, events);
    if (kart !== state.player && kart.item && kart.itemCooldown <= 0 && state.rng() < dt * 0.55) {
      useItem(kart, state.world, events);
      kart.itemCooldown = 2.5 + state.rng() * 3;
    }
    if (kart.drifting && state.rng() < 0.75) {
      spawnParticles(kart.x, kart.y, kart.driftCharge > 0.55 ? '#ffd23f' : '#bfe9ff', 1, 45, 3);
    }
    if ((kart.boostTimer > 0 || kart.cometTimer > 0) && state.rng() < 0.8) {
      spawnParticles(kart.x - Math.cos(kart.angle) * 30, kart.y - Math.sin(kart.angle) * 30,
        kart.cometTimer > 0 ? '#ff7ad9' : '#ff8a3d', 1, 60, 4);
    }
    if (kart.progress >= TOTAL_LAPS * SAMPLE_COUNT && !kart.finished) {
      kart.finished = true;
      kart.finishTime = state.raceTime;
      spawnParticles(kart.x, kart.y, '#ffd23f', 30, 220, 4.5);
      if (kart === state.player) {
        updateStandings();
        state.phase = 'results';
        sound.fanfare();
      }
    }
  }

  collideKarts(state.karts, events);
  updatePickups(state.boxes, state.pads, state.karts, places, dt, state.rng, events);
  updateHazards(state.world, state.karts, dt, events);
  handleEvents(events);
  updateStandings();

  // Player lap timing and announcements.
  const lapNow = Math.min(TOTAL_LAPS, state.player.lap);
  if (lapNow > state.lap) {
    const lapTime = state.raceTime - state.lapStart;
    state.lastLapTime = lapTime;
    if (lapTime > 5) state.bestLap = Math.min(state.bestLap, lapTime);
    state.lapStart = state.raceTime;
    state.lap = lapNow;
    say(lapNow === TOTAL_LAPS ? 'FINAL LAP!' : `LAP ${lapNow}`, 2.2);
    sound.tone(660, 0.18, 'triangle', 0.18);
    sound.tone(990, 0.24, 'triangle', 0.18, null, 0.1);
  }
}

function updateParticles(dt) {
  for (const p of state.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= Math.pow(0.25, dt);
    p.vy *= Math.pow(0.25, dt);
  }
  state.particles = state.particles.filter((p) => p.life > 0);
}

function startCountdown() {
  resetRace((Math.random() * 1e9) | 0);
  state.phase = 'countdown';
  state.countdown = 3.6;
  state.lastBeep = 4;
}

let lastTimestamp = performance.now();
let accumulator = 0;

function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.1, (now - lastTimestamp) / 1000);
  lastTimestamp = now;
  state.time += dt;

  if (state.phase === 'countdown') {
    const before = Math.ceil(state.countdown);
    state.countdown -= dt;
    const after = Math.ceil(state.countdown);
    if (after !== before && after >= 1 && after <= 3) sound.beep(false);
    if (state.countdown <= 0) {
      state.phase = 'racing';
      state.goFlash = 0.8;
      sound.beep(true);
      say('GO!', 0.9);
    }
  } else if (state.phase === 'racing') {
    state.raceTime += dt;
    accumulator += dt;
    const step = 1 / 120;
    while (accumulator >= step) {
      simulate(step);
      accumulator -= step;
      if (state.phase !== 'racing') { accumulator = 0; break; }
    }
  } else if (state.phase === 'results') {
    // Rivals keep circulating behind the results panel.
    accumulator += dt;
    const step = 1 / 120;
    while (accumulator >= step) {
      const events = [];
      for (const kart of state.karts) {
        if (kart === state.player) continue;
        driveKart(track, kart, aiInput(track, kart, state.player.progress, step, state.rng), step, events);
      }
      accumulator -= step;
    }
  }
  state.goFlash = Math.max(0, state.goFlash - dt);
  updateParticles(dt);

  // Camera leads the player a little in the direction of travel.
  const lead = 0.32;
  const targetX = state.player.x + state.player.vx * lead;
  const targetY = state.player.y + state.player.vy * lead;
  const ease = state.phase === 'title' ? 1 : Math.min(1, dt * 4.2);
  state.camera.x += (targetX - state.camera.x) * ease;
  state.camera.y += (targetY - state.camera.y) * ease;

  sound.updateEngine(
    Math.min(1, kartSpeed(state.player) / 560),
    state.phase === 'racing',
    dt,
  );
  drawScene(ctx, state);
}

// ---- staged scenes for the entry screenshots (?shot=grid|race|drift|finish)
function stageShot(name) {
  resetRace(20261222);
  state.phase = 'racing';
  const place = (kart, index, lane, speed) => {
    const p = pointAt(track, index, lane);
    kart.x = p.x; kart.y = p.y;
    kart.angle = Math.atan2(p.ty, p.tx);
    kart.vx = p.tx * speed; kart.vy = p.ty * speed;
    kart.trackIndex = index;
    kart.progress = index;
  };
  if (name === 'grid') {
    state.phase = 'countdown';
    state.countdown = 2.4;
    state.raceTime = 0;
  } else if (name === 'race') {
    state.raceTime = 47.3;
    state.lap = 2;
    state.bestLap = 38.4;
    const spots = [[196, 0, 405], [188, -48, 390], [182, 44, 380], [172, -20, 370],
      [164, 30, 360], [156, -44, 350], [148, 18, 340], [140, -30, 330]];
    state.karts.forEach((kart, i) => {
      const [index, lane, speed] = spots[i];
      place(kart, index + SAMPLE_COUNT, lane, speed);
      kart.lap = 2;
    });
    state.player.item = 'bubble';
    say('LAP 2', 99);
  } else if (name === 'drift') {
    state.raceTime = 83.6;
    state.lap = 3;
    state.bestLap = 36.9;
    const spots = [[566, -18, 430], [556, 40, 415], [548, -52, 405], [538, 12, 395],
      [530, -34, 385], [522, 48, 375], [514, -8, 365], [506, 30, 355]];
    state.karts.forEach((kart, i) => {
      const [index, lane, speed] = spots[i];
      place(kart, index + SAMPLE_COUNT * 2, lane, speed);
      kart.lap = 3;
    });
    state.player.drifting = true;
    state.player.driftCharge = 0.95;
    state.player.boostTimer = 1.2;
    state.player.item = 'spark';
    say('FINAL LAP!', 99);
    for (let i = 0; i < 46; i++) {
      spawnParticles(
        state.player.x - Math.cos(state.player.angle) * (20 + i * 2.4),
        state.player.y - Math.sin(state.player.angle) * (20 + i * 2.4) + (state.rng() - 0.5) * 26,
        i % 3 === 0 ? '#ffd23f' : '#ff8a3d', 1, 24, 4.5,
      );
    }
  } else if (name === 'finish') {
    state.phase = 'results';
    state.raceTime = 118.4;
    state.lap = 3;
    state.bestLap = 36.9;
    const order = [...state.karts].sort((a, b) => (a === state.player ? -1 : b === state.player ? 1 : 0));
    order.forEach((kart, i) => {
      place(kart, 30 - i * 16 + SAMPLE_COUNT * 3, (i % 2 === 0 ? -36 : 36), 300 - i * 12);
      kart.lap = 3;
      kart.finished = true;
      kart.finishTime = 112.2 + i * 3.1;
    });
    state.player.finishTime = 112.2;
  }
  updateStandings();
  snapCamera();
  // Settle particles so the still frame is rich but deterministic.
  for (let i = 0; i < 30; i++) updateParticles(1 / 60);
}

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
  keys.add(key === ' ' ? 'space' : key);
  sound.unlock();
  if (key === ' ' || key === 'e') itemQueued = true;
  if (key === 'enter' && state.phase === 'title') startCountdown();
  if (key === 'r' && (state.phase === 'results' || state.phase === 'racing')) startCountdown();
  if (key === 'p') {
    if (state.phase === 'racing') { state.phase = 'paused'; }
    else if (state.phase === 'paused') { state.phase = 'racing'; }
  }
  if (key === 'm') state.muted = sound.toggleMute();
});

window.addEventListener('keyup', (event) => {
  const key = event.key.toLowerCase();
  keys.delete(key === ' ' ? 'space' : key);
});

canvas.addEventListener('pointerdown', () => {
  sound.unlock();
  if (state.phase === 'title' || state.phase === 'results') startCountdown();
  else if (state.phase === 'racing') itemQueued = true;
});

if (shotMode) {
  stageShot(shotMode);
  drawScene(ctx, state);
} else {
  resetRace(20261222);
  state.phase = 'title';
  requestAnimationFrame(frame);
}
