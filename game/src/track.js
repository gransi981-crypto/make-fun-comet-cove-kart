// Comet Cove circuit: a closed spline through a lantern-lit cove, sampled once
// so physics, AI, rendering and lap counting all share the same geometry.

const CONTROL_POINTS = [
  [0, -980], [520, -940], [940, -700], [1080, -300], [900, 40],
  [1010, 420], [760, 760], [330, 700], [90, 960], [-420, 900],
  [-760, 560], [-560, 180], [-920, -60], [-1060, -480], [-700, -860],
  [-300, -760],
];

export const TRACK_HALF_WIDTH = 96;
export const SAMPLE_COUNT = 720;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t +
      (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
      (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t +
      (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
      (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack() {
  const samples = [];
  const n = CONTROL_POINTS.length;
  const perSegment = SAMPLE_COUNT / n;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL_POINTS[(i + n - 1) % n];
    const p1 = CONTROL_POINTS[i];
    const p2 = CONTROL_POINTS[(i + 1) % n];
    const p3 = CONTROL_POINTS[(i + 2) % n];
    for (let j = 0; j < perSegment; j++) {
      const [x, y] = catmullRom(p0, p1, p2, p3, j / perSegment);
      samples.push({ x, y, tx: 0, ty: 0, curvature: 0 });
    }
  }
  let length = 0;
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const a = samples[i];
    const b = samples[(i + 1) % SAMPLE_COUNT];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d = Math.hypot(dx, dy) || 1;
    a.tx = dx / d;
    a.ty = dy / d;
    length += d;
  }
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const prev = samples[(i + SAMPLE_COUNT - 6) % SAMPLE_COUNT];
    const next = samples[(i + 6) % SAMPLE_COUNT];
    samples[i].curvature = Math.abs(
      Math.atan2(next.ty, next.tx) - Math.atan2(prev.ty, prev.tx),
    );
  }
  return { samples, length };
}

export function sampleAt(track, index) {
  const i = ((Math.round(index) % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT;
  return track.samples[i];
}

export function pointAt(track, index, laneOffset = 0) {
  const s = sampleAt(track, index);
  return { x: s.x - s.ty * laneOffset, y: s.y + s.tx * laneOffset, tx: s.tx, ty: s.ty };
}

// Nearest sample near a hint index (karts move continuously, so a local window
// is exact and cheap); falls back to a full scan if the kart teleported.
export function nearestIndex(track, x, y, hint) {
  let best = hint;
  let bestDist = Infinity;
  for (let k = -70; k <= 90; k++) {
    const i = (((hint + k) % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT;
    const s = track.samples[i];
    const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d < bestDist) { bestDist = d; best = i; }
  }
  if (bestDist > 420 * 420) {
    for (let i = 0; i < SAMPLE_COUNT; i++) {
      const s = track.samples[i];
      const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
      if (d < bestDist) { bestDist = d; best = i; }
    }
  }
  return { index: best, distance: Math.sqrt(bestDist) };
}

// The Shellcut: a pale sand chord across the infield hairpin. It is shorter
// than the road it replaces but sandy, so it only pays off with a boost.
export const SHELLCUT = { fromIndex: 402, toIndex: 486 };

export function shellcutEnds(track) {
  return { a: pointAt(track, SHELLCUT.fromIndex), b: pointAt(track, SHELLCUT.toIndex) };
}

export function distanceToShellcut(track, x, y) {
  const { a, b } = shellcutEnds(track);
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((x - a.x) * vx + (y - a.y) * vy) / (vx * vx + vy * vy)));
  return Math.hypot(x - (a.x + vx * t), y - (a.y + vy * t));
}

// Item-box rows sit on straights where a driver can choose a line for them.
export const ITEM_ROWS = [86, 214, 338, 548, 648];
export const BOOST_PADS = [150, 452, 600];
