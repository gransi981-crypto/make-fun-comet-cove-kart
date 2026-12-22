// Kart handling: a velocity-vector model with grip, so drifting is a real
// trade — hold the drift key through a corner, keep the slide tidy, and the
// kart pays you back with a boost on release.

import { SAMPLE_COUNT, TRACK_HALF_WIDTH, nearestIndex, pointAt, distanceToShellcut } from './track.js';

export const RACERS = [
  { name: 'You', body: '#ffcf3f', trim: '#2743a6', helmet: '#fff4d6' },
  { name: 'Pippa', body: '#ff5d73', trim: '#7c1d3f', helmet: '#ffe3ea' },
  { name: 'Marlo', body: '#39c2d7', trim: '#0d4d66', helmet: '#dff8ff' },
  { name: 'Suki', body: '#9b6bff', trim: '#3c1d7a', helmet: '#efe6ff' },
  { name: 'Bram', body: '#58c96b', trim: '#14532d', helmet: '#e4ffe9' },
  { name: 'Odette', body: '#ff8a3d', trim: '#7a2d0d', helmet: '#fff0df' },
  { name: 'Fen', body: '#e8eef7', trim: '#54657d', helmet: '#ffffff' },
  { name: 'Rocco', body: '#3d5bff', trim: '#101d5c', helmet: '#dfe6ff' },
];

const BASE_TOP_SPEED = 430;
const BOOST_TOP_SPEED = 610;

export function makeKart(track, racer, gridSlot) {
  const row = Math.floor(gridSlot / 2);
  const lane = gridSlot % 2 === 0 ? -42 : 42;
  const index = SAMPLE_COUNT - 26 - row * 11;
  const p = pointAt(track, index, lane);
  return {
    racer,
    x: p.x, y: p.y,
    vx: 0, vy: 0,
    angle: Math.atan2(p.ty, p.tx),
    steerVisual: 0,
    trackIndex: index,
    progress: index - SAMPLE_COUNT,
    lap: 1,
    finished: false,
    finishTime: 0,
    item: null,
    boostTimer: 0,
    shieldTimer: 0,
    cometTimer: 0,
    spinTimer: 0,
    spinAngle: 0,
    driftCharge: 0,
    drifting: false,
    offTrack: false,
    aiSkill: 0.9 + ((gridSlot * 37) % 10) / 55,
    aiLane: lane,
    aiLaneTimer: gridSlot * 1.7,
    itemCooldown: 2 + gridSlot,
    raceTime: 0,
  };
}

export function kartSpeed(kart) {
  return Math.hypot(kart.vx, kart.vy);
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// input: { throttle: -1..1, steer: -1..1, drift: bool }
export function driveKart(track, kart, input, dt, events) {
  kart.raceTime += dt;
  kart.boostTimer = Math.max(0, kart.boostTimer - dt);
  kart.shieldTimer = Math.max(0, kart.shieldTimer - dt);
  kart.cometTimer = Math.max(0, kart.cometTimer - dt);
  kart.itemCooldown = Math.max(0, kart.itemCooldown - dt);

  const near = nearestIndex(track, kart.x, kart.y, kart.trackIndex);
  const prevIndex = kart.trackIndex;
  kart.trackIndex = near.index;
  let delta = near.index - prevIndex;
  if (delta > SAMPLE_COUNT / 2) delta -= SAMPLE_COUNT;
  if (delta < -SAMPLE_COUNT / 2) delta += SAMPLE_COUNT;
  kart.progress += delta;
  kart.lap = Math.max(1, Math.floor(kart.progress / SAMPLE_COUNT) + 1);

  const onShellcut = distanceToShellcut(track, kart.x, kart.y) < 58;
  kart.offTrack = near.distance > TRACK_HALF_WIDTH && !onShellcut;

  if (kart.spinTimer > 0) {
    kart.spinTimer -= dt;
    kart.spinAngle += dt * 11;
    kart.vx *= Math.pow(0.12, dt);
    kart.vy *= Math.pow(0.12, dt);
    kart.x += kart.vx * dt;
    kart.y += kart.vy * dt;
    if (kart.spinTimer <= 0) kart.spinAngle = 0;
    return;
  }

  const fx = Math.cos(kart.angle);
  const fy = Math.sin(kart.angle);
  let forward = kart.vx * fx + kart.vy * fy;
  let lateral = -kart.vx * fy + kart.vy * fx;

  const boosting = kart.boostTimer > 0 || kart.cometTimer > 0;
  let topSpeed = boosting ? BOOST_TOP_SPEED : BASE_TOP_SPEED;
  if (kart.offTrack && !boosting) topSpeed = 185;
  if (onShellcut && !boosting) topSpeed = Math.min(topSpeed, 265);

  const accel = boosting ? 560 : 340;
  if (input.throttle > 0) forward += accel * input.throttle * dt;
  else if (input.throttle < 0) forward += (forward > 20 ? -620 : -210) * dt;
  forward -= forward * (kart.offTrack ? 0.9 : 0.32) * dt;
  if (forward > topSpeed) forward = Math.max(topSpeed, forward - 420 * dt);
  if (forward < -130) forward = -130;

  const speedFactor = Math.min(1, Math.abs(forward) / 150);
  const wantDrift = input.drift && Math.abs(input.steer) > 0.25 && forward > 210;
  if (wantDrift) {
    if (!kart.drifting) events.push({ type: 'drift-start', kart });
    kart.drifting = true;
    kart.driftCharge = Math.min(1.6, kart.driftCharge + dt);
  } else if (kart.drifting) {
    kart.drifting = false;
    if (kart.driftCharge > 0.55) {
      kart.boostTimer = Math.max(kart.boostTimer, 0.55 + kart.driftCharge * 0.55);
      events.push({ type: 'drift-boost', kart, charge: kart.driftCharge });
    }
    kart.driftCharge = 0;
  }

  const turnRate = (kart.drifting ? 2.55 : 1.85) * speedFactor;
  kart.angle += input.steer * turnRate * dt * (forward < 0 ? -1 : 1);
  kart.steerVisual += (input.steer - kart.steerVisual) * Math.min(1, dt * 10);

  const grip = kart.drifting ? 2.1 : 7.5;
  lateral *= Math.exp(-grip * dt);
  if (kart.drifting) lateral += input.steer * 150 * dt;

  const nfx = Math.cos(kart.angle);
  const nfy = Math.sin(kart.angle);
  kart.vx = nfx * forward - nfy * lateral;
  kart.vy = nfy * forward + nfx * lateral;
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;

  // Soft wall at the lantern line: bounce back toward the road, lose a little.
  const after = nearestIndex(track, kart.x, kart.y, kart.trackIndex);
  if (after.distance > TRACK_HALF_WIDTH + 62 && distanceToShellcut(track, kart.x, kart.y) >= 58) {
    const c = pointAt(track, after.index);
    const dx = kart.x - c.x;
    const dy = kart.y - c.y;
    const d = Math.hypot(dx, dy) || 1;
    const limit = TRACK_HALF_WIDTH + 62;
    kart.x = c.x + (dx / d) * limit;
    kart.y = c.y + (dy / d) * limit;
    const outward = (kart.vx * dx + kart.vy * dy) / d;
    if (outward > 0) {
      kart.vx -= (dx / d) * outward * 1.35;
      kart.vy -= (dy / d) * outward * 1.35;
      events.push({ type: 'wall', kart });
    }
  }
}

// AI drivers aim at a point up the road, pick a lane, brake for curvature,
// drift the long corners, and rubber-band gently so the pack stays a race.
export function aiInput(track, kart, playerProgress, dt, rng) {
  kart.aiLaneTimer -= dt;
  if (kart.aiLaneTimer <= 0) {
    kart.aiLaneTimer = 2.5 + rng() * 3.5;
    kart.aiLane = (rng() * 2 - 1) * 52;
  }
  const lookAhead = 26 + kartSpeed(kart) / 16;
  const target = pointAt(track, kart.trackIndex + lookAhead, kart.aiLane);
  const desired = Math.atan2(target.y - kart.y, target.x - kart.x);
  const diff = wrapAngle(desired - kart.angle);
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  const ahead = pointAt(track, kart.trackIndex + 44);
  const sample = track.samples[((kart.trackIndex + 44) % SAMPLE_COUNT + SAMPLE_COUNT) % SAMPLE_COUNT];
  const cornerSpeed = 430 - Math.min(210, sample.curvature * 900);
  const gap = (playerProgress - kart.progress) / SAMPLE_COUNT;
  const rubberBand = Math.max(-0.07, Math.min(0.1, gap * 0.16));
  const pace = cornerSpeed * kart.aiSkill * (1 + rubberBand);
  const speed = kartSpeed(kart);
  const throttle = speed < pace ? 1 : (speed > pace + 55 ? -0.45 : 0.25);
  const drift = Math.abs(diff) > 0.42 && speed > 300;
  void ahead;
  return { throttle, steer, drift };
}

export function collideKarts(karts, events) {
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i];
      const b = karts[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d === 0 || d > 46) continue;
      const push = (46 - d) / 2;
      const ux = dx / d;
      const uy = dy / d;
      a.x -= ux * push; a.y -= uy * push;
      b.x += ux * push; b.y += uy * push;
      const cometA = a.cometTimer > 0;
      const cometB = b.cometTimer > 0;
      if (cometA && !cometB && b.spinTimer <= 0 && b.shieldTimer <= 0) {
        b.spinTimer = 1.05;
        events.push({ type: 'comet-hit', kart: b });
      } else if (cometB && !cometA && a.spinTimer <= 0 && a.shieldTimer <= 0) {
        a.spinTimer = 1.05;
        events.push({ type: 'comet-hit', kart: a });
      }
    }
  }
}
