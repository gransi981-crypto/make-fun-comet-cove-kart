// Rendering: a lantern-lit cove at dusk. The road is drawn as a ribbon over
// sand and water, karts are chunky top-down sprites with distinct liveries,
// and the HUD keeps lap, place, item and the minimap readable at a glance.

import { SAMPLE_COUNT, TRACK_HALF_WIDTH, pointAt, shellcutEnds } from './track.js';
import { ITEMS } from './items.js';
import { kartSpeed } from './karts.js';

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeScenery(track) {
  const rng = mulberry(20261222);
  const props = [];
  for (let i = 0; i < 340; i++) {
    const index = Math.floor(rng() * SAMPLE_COUNT);
    const side = rng() < 0.5 ? -1 : 1;
    const offset = side * (TRACK_HALF_WIDTH + 55 + rng() * 520);
    const p = pointAt(track, index, offset);
    const kind = rng();
    props.push({
      x: p.x, y: p.y,
      kind: kind < 0.42 ? 'palm' : kind < 0.66 ? 'lantern' : kind < 0.86 ? 'rock' : 'umbrella',
      size: 0.75 + rng() * 0.8,
      hue: rng(),
      sway: rng() * Math.PI * 2,
    });
  }
  // Grandstand and clubhouse near the start line.
  const stand = pointAt(track, 8, -(TRACK_HALF_WIDTH + 150));
  const club = pointAt(track, SAMPLE_COUNT - 40, TRACK_HALF_WIDTH + 170);
  return { props, stand, club };
}

function ribbonPath(ctx, track, halfWidth) {
  ctx.beginPath();
  for (let i = 0; i <= SAMPLE_COUNT; i += 4) {
    const p = pointAt(track, i, -halfWidth);
    if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
  }
  for (let i = SAMPLE_COUNT; i >= 0; i -= 4) {
    const p = pointAt(track, i, halfWidth);
    ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
}

function drawTrack(ctx, track, time) {
  // Sand apron, then kerbs, then asphalt.
  ribbonPath(ctx, track, TRACK_HALF_WIDTH + 46);
  ctx.fillStyle = '#e8cf9a';
  ctx.fill();
  ribbonPath(ctx, track, TRACK_HALF_WIDTH + 13);
  ctx.fillStyle = '#f4f0e6';
  ctx.fill();
  // Red/white kerb dashes along both edges.
  for (let i = 0; i < SAMPLE_COUNT; i += 12) {
    ctx.fillStyle = (i / 12) % 2 === 0 ? '#d64550' : '#f7f3ea';
    for (const side of [-1, 1]) {
      const a = pointAt(track, i, side * (TRACK_HALF_WIDTH + 6));
      const b = pointAt(track, i + 12, side * (TRACK_HALF_WIDTH + 6));
      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.rotate(Math.atan2(b.y - a.y, b.x - a.x));
      ctx.fillRect(0, -7, Math.hypot(b.x - a.x, b.y - a.y), 14);
      ctx.restore();
    }
  }
  ribbonPath(ctx, track, TRACK_HALF_WIDTH);
  const grad = ctx.createLinearGradient(-1100, -1000, 1100, 1000);
  grad.addColorStop(0, '#4a5568');
  grad.addColorStop(0.5, '#3d4759');
  grad.addColorStop(1, '#46536a');
  ctx.fillStyle = grad;
  ctx.fill();
  // Centre dashes.
  ctx.strokeStyle = 'rgba(255,244,214,0.5)';
  ctx.lineWidth = 5;
  ctx.setLineDash([26, 34]);
  ctx.beginPath();
  for (let i = 0; i <= SAMPLE_COUNT; i += 4) {
    const p = pointAt(track, i, 0);
    if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);

  // The Shellcut chord.
  const { a, b } = shellcutEnds(track);
  ctx.save();
  ctx.strokeStyle = '#f2dfae';
  ctx.lineWidth = 104;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(190,150,90,0.55)';
  ctx.lineWidth = 6;
  ctx.setLineDash([4, 26]);
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Start/finish chequer band at index 0.
  const s = pointAt(track, 0);
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(Math.atan2(s.ty, s.tx));
  const cell = 16;
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 12; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#14181f' : '#f7f3ea';
      ctx.fillRect(-cell + r * cell, -TRACK_HALF_WIDTH + c * cell, cell, cell);
    }
  }
  ctx.restore();
  void time;
}

function drawProp(ctx, prop, time) {
  ctx.save();
  ctx.translate(prop.x, prop.y);
  ctx.scale(prop.size, prop.size);
  if (prop.kind === 'palm') {
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.ellipse(8, 10, 30, 12, 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#8a6a44';
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(0, 8); ctx.quadraticCurveTo(6, -16, 14, -30); ctx.stroke();
    ctx.strokeStyle = '#2e9e62';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + Math.sin(time * 1.3 + prop.sway) * 0.06;
      ctx.beginPath();
      ctx.moveTo(14, -30);
      ctx.quadraticCurveTo(14 + Math.cos(ang) * 26, -30 + Math.sin(ang) * 14 - 8,
        14 + Math.cos(ang) * 44, -30 + Math.sin(ang) * 24 + 8);
      ctx.stroke();
    }
  } else if (prop.kind === 'lantern') {
    const glow = ctx.createRadialGradient(0, -26, 2, 0, -26, 52);
    glow.addColorStop(0, 'rgba(255,190,90,0.75)');
    glow.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, -26, 52, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#4a3826';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(0, 10); ctx.lineTo(0, -34); ctx.stroke();
    ctx.fillStyle = '#ffcf7d';
    ctx.beginPath(); ctx.arc(0, -26, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff3d0';
    ctx.beginPath(); ctx.arc(0, -26, 5, 0, Math.PI * 2); ctx.fill();
  } else if (prop.kind === 'rock') {
    ctx.fillStyle = prop.hue < 0.5 ? '#7d8aa0' : '#67748c';
    ctx.beginPath();
    ctx.moveTo(-26, 12); ctx.lineTo(-14, -16); ctx.lineTo(8, -24);
    ctx.lineTo(28, -4); ctx.lineTo(22, 14); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.moveTo(-14, -16); ctx.lineTo(8, -24); ctx.lineTo(14, -6); ctx.lineTo(-4, -2);
    ctx.closePath(); ctx.fill();
  } else {
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.beginPath(); ctx.ellipse(6, 12, 34, 12, 0.3, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#ff7a66' : '#fff3e0';
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.arc(0, -8, 36, (i / 6) * Math.PI * 2, ((i + 1) / 6) * Math.PI * 2);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#5b4632';
    ctx.beginPath(); ctx.arc(0, -8, 4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawBuildings(ctx, scenery) {
  const { stand, club } = scenery;
  ctx.save();
  ctx.translate(stand.x, stand.y);
  ctx.rotate(0.5);
  ctx.fillStyle = '#2743a6';
  ctx.fillRect(-150, -52, 300, 104);
  ctx.fillStyle = '#f4f0e6';
  ctx.fillRect(-150, -52, 300, 22);
  const rng = mulberry(77);
  const colours = ['#ff5d73', '#ffd23f', '#39c2d7', '#f7f3ea', '#58c96b'];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 26; c++) {
      ctx.fillStyle = colours[Math.floor(rng() * colours.length)];
      ctx.beginPath();
      ctx.arc(-136 + c * 11, -12 + r * 17, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 19px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('COMET COVE', 0, -34);
  ctx.restore();

  ctx.save();
  ctx.translate(club.x, club.y);
  ctx.rotate(-0.35);
  ctx.fillStyle = '#fdf6e3';
  ctx.fillRect(-105, -62, 210, 124);
  ctx.fillStyle = '#d64550';
  ctx.beginPath();
  ctx.moveTo(-122, -62); ctx.lineTo(0, -118); ctx.lineTo(122, -62); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#2743a6';
  ctx.font = 'bold 21px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('KART CLUB', 0, -18);
  ctx.fillStyle = '#7dd7f0';
  for (let i = 0; i < 4; i++) ctx.fillRect(-82 + i * 46, 2, 32, 40);
  ctx.restore();
}

export function drawKart(ctx, kart, time, isPlayer) {
  const { racer } = kart;
  ctx.save();
  ctx.translate(kart.x, kart.y);
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(4, 9, 30, 16, 0, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(kart.angle + kart.spinAngle);

  // Boost / comet flames.
  if (kart.boostTimer > 0 || kart.cometTimer > 0) {
    const flick = 26 + Math.sin(time * 42 + kart.x) * 9;
    const grad = ctx.createLinearGradient(-24, 0, -24 - flick - 26, 0);
    grad.addColorStop(0, kart.cometTimer > 0 ? '#ff7ad9' : '#ffd23f');
    grad.addColorStop(0.55, '#ff8a3d');
    grad.addColorStop(1, 'rgba(255,90,60,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-22, -9);
    ctx.lineTo(-24 - flick - 26, 0);
    ctx.lineTo(-22, 9);
    ctx.closePath(); ctx.fill();
  }

  // Wheels.
  ctx.fillStyle = '#171a21';
  for (const [wx, wy] of [[16, -17], [16, 11], [-18, -18], [-18, 12]]) {
    ctx.beginPath();
    ctx.roundRect(wx - 8, wy, 16, 7, 3);
    ctx.fill();
  }
  // Body and nose.
  ctx.fillStyle = racer.body;
  ctx.beginPath();
  ctx.roundRect(-26, -15, 52, 30, 11);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(12, -11); ctx.lineTo(34, -4); ctx.lineTo(34, 4); ctx.lineTo(12, 11);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = racer.trim;
  ctx.beginPath();
  ctx.roundRect(-26, -15, 14, 30, 6);
  ctx.fill();
  ctx.fillRect(-4, -15, 7, 30);
  // Spoiler.
  ctx.fillStyle = racer.trim;
  ctx.beginPath();
  ctx.roundRect(-34, -19, 8, 38, 3);
  ctx.fill();
  // Seat and driver.
  ctx.fillStyle = '#232936';
  ctx.beginPath(); ctx.roundRect(-14, -10, 20, 20, 6); ctx.fill();
  ctx.fillStyle = racer.trim;
  ctx.beginPath(); ctx.arc(-3, 0, 9.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = racer.helmet;
  ctx.beginPath(); ctx.arc(-1, 0, 8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#1b2436';
  ctx.beginPath(); ctx.arc(3.5, 0, 4.6, -1.15, 1.15); ctx.fill();
  ctx.fillStyle = racer.body;
  ctx.beginPath(); ctx.arc(-1, 0, 8, Math.PI * 0.75, Math.PI * 1.25); ctx.fill();
  // Steering wheel hint.
  ctx.strokeStyle = '#171a21';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(10, kart.steerVisual * 3, 5.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  if (kart.shieldTimer > 0) {
    ctx.save();
    ctx.translate(kart.x, kart.y);
    ctx.strokeStyle = 'rgba(255,179,71,0.9)';
    ctx.lineWidth = 3.5;
    ctx.setLineDash([10, 7]);
    ctx.lineDashOffset = -time * 40;
    ctx.beginPath(); ctx.arc(0, 0, 40, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
  if (isPlayer) {
    ctx.save();
    ctx.translate(kart.x, kart.y - 52 + Math.sin(time * 4) * 3);
    ctx.fillStyle = '#ffd23f';
    ctx.strokeStyle = '#7a4d00';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 12); ctx.lineTo(-10, -4); ctx.lineTo(10, -4); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();
  }
}

function drawItemBox(ctx, box, time) {
  if (box.respawn > 0) return;
  const bob = Math.sin(time * 3 + box.phase) * 4;
  ctx.save();
  ctx.translate(box.x, box.y + bob);
  const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 44);
  glow.addColorStop(0, 'rgba(120,230,255,0.65)');
  glow.addColorStop(1, 'rgba(120,230,255,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(0, 0, 44, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(Math.sin(time * 2 + box.phase) * 0.16);
  const grad = ctx.createLinearGradient(-17, -17, 17, 17);
  grad.addColorStop(0, '#8ef3ff');
  grad.addColorStop(0.5, '#2fb9e8');
  grad.addColorStop(1, '#7a5cff');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.roundRect(-17, -17, 34, 34, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', 0, 1);
  ctx.restore();
}

function drawBoostPad(ctx, pad, time) {
  ctx.save();
  ctx.translate(pad.x, pad.y);
  ctx.rotate(pad.angle);
  ctx.fillStyle = '#123a5c';
  ctx.beginPath(); ctx.roundRect(-34, -52, 68, 104, 10); ctx.fill();
  const pulse = 0.65 + Math.sin(time * 6) * 0.3;
  ctx.fillStyle = `rgba(80,230,255,${pulse})`;
  for (let i = 0; i < 3; i++) {
    const x = -20 + i * 20;
    ctx.beginPath();
    ctx.moveTo(x, -34); ctx.lineTo(x + 15, 0); ctx.lineTo(x, 34);
    ctx.lineTo(x + 9, 0); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

export function formatTime(seconds) {
  if (!isFinite(seconds)) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

function panel(ctx, x, y, w, h, r = 14) {
  ctx.fillStyle = 'rgba(8,24,43,0.72)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill();
  ctx.strokeStyle = 'rgba(140,220,255,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function ordinal(n) {
  return ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'][n - 1] ?? `${n}th`;
}

function drawHud(ctx, state) {
  const { player, place, lap, totalLaps, raceTime, bestLap, message, muted } = state;
  ctx.save();
  ctx.textBaseline = 'alphabetic';

  panel(ctx, 22, 20, 252, 96);
  ctx.fillStyle = '#9fd8f5';
  ctx.font = 'bold 17px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('LAP', 42, 52);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px "Trebuchet MS", sans-serif';
  ctx.fillText(`${Math.min(lap, totalLaps)}/${totalLaps}`, 40, 100);
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 40px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(ordinal(place), 256, 98);
  ctx.fillStyle = '#9fd8f5';
  ctx.font = 'bold 15px "Trebuchet MS", sans-serif';
  ctx.fillText('PLACE', 256, 52);

  panel(ctx, 1006, 20, 252, 96);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9fd8f5';
  ctx.font = 'bold 15px "Trebuchet MS", sans-serif';
  ctx.fillText('RACE TIME', 1026, 50);
  ctx.fillText('BEST LAP', 1026, 92);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 27px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(formatTime(raceTime), 1240, 54);
  ctx.fillText(formatTime(bestLap), 1240, 96);

  // Item slot and speed.
  panel(ctx, 1036, 556, 222, 142);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9fd8f5';
  ctx.font = 'bold 15px "Trebuchet MS", sans-serif';
  ctx.fillText('ITEM  [SPACE]', 1056, 586);
  if (player.item) {
    const item = ITEMS[player.item];
    ctx.fillStyle = item.colour;
    ctx.beginPath(); ctx.roundRect(1056, 596, 52, 52, 10); ctx.fill();
    ctx.fillStyle = '#10203a';
    ctx.font = 'bold 30px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(item.glyph, 1082, 633);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 17px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'left';
    const words = item.label.split(' ');
    ctx.fillText(words[0], 1120, 620);
    ctx.fillText(words.slice(1).join(' '), 1120, 642);
  } else {
    ctx.strokeStyle = 'rgba(255,255,255,0.3)';
    ctx.setLineDash([6, 6]);
    ctx.beginPath(); ctx.roundRect(1056, 596, 52, 52, 10); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = '16px "Trebuchet MS", sans-serif';
    ctx.fillText('grab a ?', 1120, 628);
  }
  const kmh = Math.round(kartSpeed(player) * 0.32);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`${kmh}`, 1196, 688);
  ctx.fillStyle = '#9fd8f5';
  ctx.font = 'bold 14px "Trebuchet MS", sans-serif';
  ctx.fillText('km/h', 1240, 688);

  if (player.drifting || player.driftCharge > 0) {
    const w = 190;
    panel(ctx, 545, 648, w, 34, 10);
    ctx.fillStyle = player.driftCharge > 0.55 ? '#ffd23f' : '#4dd8ff';
    ctx.beginPath();
    ctx.roundRect(553, 657, (w - 16) * Math.min(1, player.driftCharge / 1.1), 16, 8);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(player.driftCharge > 0.55 ? 'DRIFT BOOST READY' : 'DRIFTING…', 640, 644);
  }

  if (message && message.until > state.time) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 40px "Trebuchet MS", sans-serif';
    ctx.lineWidth = 7;
    ctx.strokeStyle = 'rgba(8,24,43,0.85)';
    ctx.strokeText(message.text, 640, 150);
    ctx.fillStyle = '#ffd23f';
    ctx.fillText(message.text, 640, 150);
  }
  if (muted) {
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.font = 'bold 15px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('MUTED [M]', 1258, 140);
  }
  ctx.restore();
}

function drawMinimap(ctx, state) {
  const { track, karts, player } = state;
  const x0 = 30;
  const y0 = 486;
  const w = 212;
  const h = 212;
  panel(ctx, x0 - 8, y0 - 8, w + 16, h + 16, 16);
  const scale = Math.min(w / 2400, h / 2200);
  const map = (x, y) => [x0 + w / 2 + x * scale, y0 + h / 2 + y * scale];
  ctx.save();
  ctx.strokeStyle = 'rgba(220,238,255,0.9)';
  ctx.lineWidth = 9;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i <= SAMPLE_COUNT; i += 8) {
    const p = pointAt(track, i);
    const [mx, my] = map(p.x, p.y);
    if (i === 0) ctx.moveTo(mx, my); else ctx.lineTo(mx, my);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.strokeStyle = '#3d4759';
  ctx.lineWidth = 5;
  ctx.stroke();
  for (const kart of karts) {
    const [mx, my] = map(kart.x, kart.y);
    ctx.fillStyle = kart.racer.body;
    ctx.strokeStyle = kart === player ? '#ffffff' : 'rgba(0,0,0,0.45)';
    ctx.lineWidth = kart === player ? 2.5 : 1;
    ctx.beginPath();
    ctx.arc(mx, my, kart === player ? 6 : 4.5, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

function drawTitle(ctx, state) {
  ctx.save();
  ctx.fillStyle = 'rgba(5,18,34,0.45)';
  ctx.fillRect(0, 0, 1280, 720);
  ctx.textAlign = 'center';
  ctx.font = 'bold 92px "Trebuchet MS", sans-serif';
  ctx.lineWidth = 12;
  ctx.strokeStyle = 'rgba(10,40,80,0.9)';
  ctx.strokeText('COMET COVE', 640, 196);
  const grad = ctx.createLinearGradient(340, 120, 940, 210);
  grad.addColorStop(0, '#ffd23f');
  grad.addColorStop(0.55, '#ff8a3d');
  grad.addColorStop(1, '#ff5d73');
  ctx.fillStyle = grad;
  ctx.fillText('COMET COVE', 640, 196);
  ctx.font = 'bold 44px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#c9f2ff';
  ctx.fillText('K A R T   C L U B', 640, 252);
  ctx.font = '21px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('3 laps · 8 karts · drift for boost · items turn races around', 640, 302);

  panel(ctx, 390, 336, 500, 196, 18);
  ctx.textAlign = 'left';
  ctx.font = 'bold 20px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#ffd23f';
  ctx.fillText('HOW TO RACE', 430, 378);
  ctx.font = '19px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#eaf6ff';
  const lines = [
    'Drive      W A S D  or  arrow keys',
    'Drift      hold SHIFT in corners, release for boost',
    'Item       SPACE  (grab the glowing ? boxes)',
    'The pale Shellcut chord is shorter — but sandy.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, 430, 414 + i * 30));

  const pulse = 1 + Math.sin(state.time * 4) * 0.03;
  ctx.save();
  ctx.translate(640, 606);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = '#ff5d73';
  ctx.beginPath(); ctx.roundRect(-170, -34, 340, 68, 34); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('START RACE', 0, 11);
  ctx.restore();
  ctx.font = '16px "Trebuchet MS", sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillText('click or press Enter', 640, 672);
  ctx.restore();
}

function drawCountdown(ctx, state) {
  const n = Math.ceil(state.countdown);
  ctx.save();
  ctx.textAlign = 'center';
  const label = state.countdown > 0 ? String(Math.min(3, n)) : 'GO!';
  const frac = state.countdown > 0 ? 1 - (state.countdown - Math.floor(state.countdown)) : 1;
  const scale = 1.6 - frac * 0.6;
  ctx.translate(640, 330);
  ctx.scale(scale, scale);
  ctx.font = 'bold 150px "Trebuchet MS", sans-serif';
  ctx.lineWidth = 16;
  ctx.strokeStyle = 'rgba(8,24,43,0.9)';
  ctx.strokeText(label, 0, 52);
  ctx.fillStyle = label === 'GO!' ? '#58c96b' : '#ffd23f';
  ctx.fillText(label, 0, 52);
  ctx.restore();
}

function drawResults(ctx, state) {
  ctx.save();
  ctx.fillStyle = 'rgba(5,18,34,0.62)';
  ctx.fillRect(0, 0, 1280, 720);
  panel(ctx, 340, 92, 600, 500, 22);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 52px "Trebuchet MS", sans-serif';
  ctx.fillText('🏁  FINISH  🏁', 640, 168);
  ctx.fillStyle = '#c9f2ff';
  ctx.font = 'bold 22px "Trebuchet MS", sans-serif';
  const place = state.place;
  ctx.fillText(place === 1 ? 'You win the Comet Cove cup!' : `You finished ${ordinal(place)}`, 640, 206);
  state.standings.forEach((kart, i) => {
    const y = 258 + i * 40;
    if (kart === state.player) {
      ctx.fillStyle = 'rgba(255,210,63,0.2)';
      ctx.beginPath(); ctx.roundRect(386, y - 29, 508, 38, 10); ctx.fill();
    }
    ctx.fillStyle = kart.racer.body;
    ctx.beginPath(); ctx.roundRect(404, y - 22, 34, 22, 6); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${i + 1}.  ${kart.racer.name}`, 456, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#9fd8f5';
    ctx.fillText(kart.finished ? formatTime(kart.finishTime) : 'racing…', 872, y);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 21px "Trebuchet MS", sans-serif';
  ctx.fillText('Press R or click to race again', 640, 648);
  ctx.restore();
}

export function drawScene(ctx, state) {
  const { track, scenery, karts, player, camera, boxes, pads, world, particles, time } = state;
  // Dusk sea.
  const sea = ctx.createLinearGradient(0, 0, 0, 720);
  sea.addColorStop(0, '#0d3a5f');
  sea.addColorStop(0.55, '#0a5e7a');
  sea.addColorStop(1, '#083a5c');
  ctx.fillStyle = sea;
  ctx.fillRect(0, 0, 1280, 720);

  ctx.save();
  ctx.translate(640 - camera.x, 360 - camera.y);
  // Island landmass under the circuit.
  ctx.fillStyle = '#79b657';
  ctx.beginPath();
  ctx.ellipse(0, 0, 1420, 1300, 0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8fc96d';
  ctx.beginPath();
  ctx.ellipse(-80, -60, 1280, 1150, 0.12, 0, Math.PI * 2);
  ctx.fill();
  // Wave sparkles on the water.
  ctx.strokeStyle = 'rgba(190,240,255,0.35)';
  ctx.lineWidth = 3;
  const rng = mulberry(4242);
  for (let i = 0; i < 60; i++) {
    const ang = rng() * Math.PI * 2;
    const rad = 1450 + rng() * 700;
    const x = Math.cos(ang) * rad;
    const y = Math.sin(ang) * rad * 0.9;
    const w = 26 + rng() * 40;
    ctx.beginPath();
    ctx.arc(x, y, w, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  }

  drawTrack(ctx, track, time);
  drawBuildings(ctx, scenery);
  for (const prop of scenery.props) {
    if (Math.abs(prop.x - camera.x) < 820 && Math.abs(prop.y - camera.y) < 560) {
      drawProp(ctx, prop, time);
    }
  }
  for (const pad of pads) drawBoostPad(ctx, pad, time);
  for (const slick of world.slicks) {
    ctx.save();
    ctx.translate(slick.x, slick.y);
    ctx.fillStyle = 'rgba(46,140,80,0.8)';
    ctx.beginPath(); ctx.ellipse(0, 0, 30, 20, slick.x * 0.01, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(140,255,180,0.5)';
    ctx.beginPath(); ctx.ellipse(-7, -5, 13, 8, 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  for (const box of boxes) drawItemBox(ctx, box, time);
  for (const shot of world.projectiles) {
    ctx.save();
    ctx.translate(shot.x, shot.y);
    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 34);
    glow.addColorStop(0, 'rgba(120,230,255,0.8)');
    glow.addColorStop(1, 'rgba(120,230,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, 0, 34, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#bdf1ff';
    ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1d6fb8';
    ctx.beginPath(); ctx.arc(-3, 2, 6, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.colour;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  const sorted = [...karts].sort((a, b) => a.y - b.y);
  for (const kart of sorted) drawKart(ctx, kart, time, kart === player);
  ctx.restore();

  if (state.phase !== 'title') {
    drawMinimap(ctx, state);
    drawHud(ctx, state);
  }
  if (state.phase === 'title') drawTitle(ctx, state);
  if (state.phase === 'countdown' || state.goFlash > 0) drawCountdown(ctx, state);
  if (state.phase === 'results') drawResults(ctx, state);
  if (state.phase === 'paused') {
    ctx.save();
    ctx.fillStyle = 'rgba(5,18,34,0.55)';
    ctx.fillRect(0, 0, 1280, 720);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 54px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', 640, 350);
    ctx.font = '20px "Trebuchet MS", sans-serif';
    ctx.fillText('press P to keep racing', 640, 392);
    ctx.restore();
  }
}
