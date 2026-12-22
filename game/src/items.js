// Items: glowing tide-boxes on the racing line. What you draw depends on
// where you are running — leaders get defence, the back of the pack gets
// the comeback tools, so a race is never settled on lap one.

import { ITEM_ROWS, BOOST_PADS, pointAt } from './track.js';

export const ITEMS = {
  spark: { label: 'Spark Cell', glyph: '⚡', colour: '#ffd23f' },
  bubble: { label: 'Ink Bubble', glyph: '●', colour: '#4dd8ff' },
  lantern: { label: 'Guard Lantern', glyph: '✦', colour: '#ffb347' },
  slick: { label: 'Kelp Slick', glyph: '◍', colour: '#69e58a' },
  comet: { label: 'Comet Tail', glyph: '☄', colour: '#ff7ad9' },
};

export function makeItemBoxes(track) {
  const boxes = [];
  for (const row of ITEM_ROWS) {
    for (const lane of [-52, 0, 52]) {
      const p = pointAt(track, row, lane);
      boxes.push({ x: p.x, y: p.y, row, lane, respawn: 0, phase: (row + lane) * 0.13 });
    }
  }
  return boxes;
}

export function makeBoostPads(track) {
  return BOOST_PADS.map((index) => {
    const p = pointAt(track, index, 0);
    return { x: p.x, y: p.y, angle: Math.atan2(p.ty, p.tx), index };
  });
}

function drawItem(place, fieldSize, rng) {
  const backness = fieldSize <= 1 ? 0 : (place - 1) / (fieldSize - 1);
  const table = [
    ['spark', 34],
    ['bubble', 20 + backness * 16],
    ['lantern', 26 - backness * 14],
    ['slick', 20 - backness * 8],
    ['comet', backness > 0.55 ? (backness - 0.5) * 34 : 0],
  ];
  let total = 0;
  for (const [, w] of table) total += Math.max(0, w);
  let roll = rng() * total;
  for (const [name, w] of table) {
    roll -= Math.max(0, w);
    if (roll <= 0) return name;
  }
  return 'spark';
}

export function updatePickups(boxes, pads, karts, places, dt, rng, events) {
  for (const box of boxes) {
    box.respawn = Math.max(0, box.respawn - dt);
    if (box.respawn > 0) continue;
    for (const kart of karts) {
      if (kart.item || kart.finished) continue;
      if (Math.hypot(kart.x - box.x, kart.y - box.y) < 40) {
        kart.item = drawItem(places.get(kart) ?? 4, karts.length, rng);
        box.respawn = 6;
        events.push({ type: 'pickup', kart, item: kart.item });
        break;
      }
    }
  }
  for (const pad of pads) {
    for (const kart of karts) {
      if (Math.hypot(kart.x - pad.x, kart.y - pad.y) < 62 && kart.boostTimer < 0.35) {
        kart.boostTimer = 0.9;
        events.push({ type: 'pad', kart });
      }
    }
  }
}

export function useItem(kart, world, events) {
  if (!kart.item || kart.spinTimer > 0) return false;
  const item = kart.item;
  kart.item = null;
  if (item === 'spark') {
    kart.boostTimer = Math.max(kart.boostTimer, 1.7);
  } else if (item === 'lantern') {
    kart.shieldTimer = 7;
  } else if (item === 'comet') {
    kart.cometTimer = 4.2;
    kart.boostTimer = Math.max(kart.boostTimer, 4.2);
  } else if (item === 'bubble') {
    const fx = Math.cos(kart.angle);
    const fy = Math.sin(kart.angle);
    world.projectiles.push({
      x: kart.x + fx * 42, y: kart.y + fy * 42,
      vx: kart.vx + fx * 560, vy: kart.vy + fy * 560,
      owner: kart, life: 3.2,
    });
  } else if (item === 'slick') {
    const fx = Math.cos(kart.angle);
    const fy = Math.sin(kart.angle);
    world.slicks.push({ x: kart.x - fx * 48, y: kart.y - fy * 48, owner: kart, life: 14, grace: 1.2 });
  }
  events.push({ type: 'use-item', kart, item });
  return true;
}

export function updateHazards(world, karts, dt, events) {
  for (const shot of world.projectiles) {
    shot.life -= dt;
    // Gentle homing toward the nearest rival ahead of the shooter.
    let target = null;
    let best = 460;
    for (const kart of karts) {
      if (kart === shot.owner || kart.finished) continue;
      const d = Math.hypot(kart.x - shot.x, kart.y - shot.y);
      if (d < best) { best = d; target = kart; }
    }
    if (target) {
      const want = Math.atan2(target.y - shot.y, target.x - shot.x);
      const have = Math.atan2(shot.vy, shot.vx);
      let diff = want - have;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const turn = Math.max(-2.4 * dt, Math.min(2.4 * dt, diff));
      const speed = Math.hypot(shot.vx, shot.vy);
      shot.vx = Math.cos(have + turn) * speed;
      shot.vy = Math.sin(have + turn) * speed;
    }
    shot.x += shot.vx * dt;
    shot.y += shot.vy * dt;
    for (const kart of karts) {
      if (kart === shot.owner || kart.finished || shot.life <= 0) continue;
      if (Math.hypot(kart.x - shot.x, kart.y - shot.y) < 34) {
        shot.life = 0;
        hitKart(kart, events, 'bubble-hit');
      }
    }
  }
  world.projectiles = world.projectiles.filter((s) => s.life > 0);

  for (const slick of world.slicks) {
    slick.life -= dt;
    slick.grace = Math.max(0, slick.grace - dt);
    for (const kart of karts) {
      if (kart.finished || slick.life <= 0) continue;
      if (kart === slick.owner && slick.grace > 0) continue;
      if (Math.hypot(kart.x - slick.x, kart.y - slick.y) < 36) {
        slick.life = 0;
        hitKart(kart, events, 'slick-hit');
      }
    }
  }
  world.slicks = world.slicks.filter((s) => s.life > 0);
}

// A hit spins a kart exactly once; a guard lantern eats the hit instead.
function hitKart(kart, events, type) {
  if (kart.cometTimer > 0) return;
  if (kart.shieldTimer > 0) {
    kart.shieldTimer = 0;
    events.push({ type: 'shield-block', kart });
    return;
  }
  if (kart.spinTimer <= 0) {
    kart.spinTimer = 1.1;
    kart.drifting = false;
    kart.driftCharge = 0;
    events.push({ type, kart });
  }
}
