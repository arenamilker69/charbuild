'use strict';
const R = require('./rings');
const S = require('./solid');
const { hull } = require('../foot_flesh/join');
const FAR = 0.25;
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const mm = x => x / 1000;
const along = (from, dir, t) => [from[0] + dir[0] * t, from[1] + dir[1] * t, from[2] + dir[2] * t];

function section(form, front) {
  const seen = new Set(), out = [];
  for (const { t } of form.tris) for (const [i, j] of [[t[0], t[1]], [t[1], t[2]], [t[2], t[0]]]) {
    const k = Math.min(i, j) + ',' + Math.max(i, j), a = form.pts[i].p, b = form.pts[j].p;
    if (seen.has(k) || (a[2] - front) * (b[2] - front) >= 0) continue;
    seen.add(k);
    const s = (front - a[2]) / (b[2] - a[2]);
    out.push([a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s, front]);
  }
  const mid = [0, 1].map(k => out.reduce((sum, p) => sum + p[k], 0) / out.length), turn = p => Math.atan2(p[0] - mid[0], p[1] - mid[1]);
  return { loop: out.sort((p, q) => turn(p) - turn(q)), mid: [mid[0], mid[1], front] };
}
function sharp(loop, flat) {
  const pts = loop.slice();
  for (;;) {
    let best = null;
    for (let i = 0; i < pts.length && pts.length > 3; i++) {
      const a = pts[(i + pts.length - 1) % pts.length], b = pts[i], c = pts[(i + 1) % pts.length];
      const off = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / (Math.hypot(c[0] - a[0], c[1] - a[1]) || 1);
      if (off < flat && (!best || off < best.off)) best = { i, off };
    }
    if (!best) return pts;
    pts.splice(best.i, 1);
  }
}
function merge(loop, apart, turn) {
  const pts = loop.slice(), kept = new Set(), gap = (p, q) => Math.hypot(q[0] - p[0], q[1] - p[1]);
  for (;;) {
    const n = pts.length;
    let best = -1;
    for (let i = 0; i < n && n > 4; i++) if (!kept.has(pts[i]) && gap(pts[i], pts[(i + 1) % n]) < apart && (best < 0 || gap(pts[i], pts[(i + 1) % n]) < gap(pts[best], pts[(best + 1) % n]))) best = i;
    if (best < 0) return pts;
    const a = pts[(best + n - 1) % n], b = pts[best], c = pts[(best + 1) % n], d = pts[(best + 2) % n];
    const u = [b[0] - a[0], b[1] - a[1]], v = [c[0] - d[0], c[1] - d[1]], w = [c[0] - b[0], c[1] - b[1]], det = v[0] * u[1] - u[0] * v[1];
    const t = (v[0] * w[1] - w[0] * v[1]) / det, tip = [b[0] + t * u[0], b[1] + t * u[1], b[2]];
    const bend = Math.acos(Math.max(-1, Math.min(1, -(u[0] * v[0] + u[1] * v[1]) / (Math.hypot(...u) * Math.hypot(...v))))) * 180 / Math.PI;
    if (!(t > 0) || !Number.isFinite(t) || bend > turn || gap(tip, b) > apart || gap(tip, c) > apart) { kept.add(b); continue; }
    pts.splice(best, 1, tip);
    pts.splice(pts.indexOf(c), 1);
  }
}
function flush(target, form, spec) {
  for (let front = mm(spec.from); front <= mm(spec.to); front += 0.001) {
    if (form.pts.some(q => q.p[2] > front && q.p[2] < front + mm(spec.bare))) continue;
    const { mid } = section(form, front);
    let worst = 0;
    for (let deg = 0; deg < 360; deg += 5) {
      const dir = [Math.sin(deg * Math.PI / 180), Math.cos(deg * Math.PI / 180), 0], p = along(mid, dir, S.reach(target.at, mid, dir, FAR / 2, target.cell / 2));
      worst = Math.max(worst, ...form.tris.map(f => R.dot(f.n, p) - f.d));
    }
    if (worst < mm(spec.flush)) return front;
  }
  throw new Error('The target form never lies flush on the cut wrap.');
}
function mesh(centre, pts) {
  return hull(pts.map(q => ({ p: R.unit(R.sub(q.c, centre)) }))).tris.map(({ t }) => {
    const [a, b, c] = t.map(i => R.sub(pts[i].c, centre)), n = R.cross(R.sub(b, a), R.sub(c, a));
    return { t, a, n, size: Math.hypot(...n) || 1, edges: [R.cross(a, b), R.cross(b, c), R.cross(c, a)] };
  });
}
function mark(target, centre, spec) {
  const [turn, drop] = spec.at.map(x => x * Math.PI / 180), dir = [Math.sin(turn) * Math.cos(drop), -Math.sin(drop), Math.cos(turn) * Math.cos(drop)];
  const r = S.reach(target.at, centre, dir, FAR, target.cell / 2);
  if (!(r > 0 && r < FAR)) throw new Error(`The mark "${spec.name}" misses the target form.`);
  return along(centre, dir, r + mm(spec.out || 0));
}
function whole(tris, rims) {
  const have = new Set();
  for (const { t } of tris) for (const [a, b] of [[t[0], t[1]], [t[1], t[2]], [t[2], t[0]]]) have.add(Math.min(a, b) + ',' + Math.max(a, b));
  let from = 0;
  for (const size of rims) {
    for (let i = 0; i < size; i++) { const a = from + i, b = from + (i + 1) % size; if (!have.has(Math.min(a, b) + ',' + Math.max(a, b))) return false; }
    from += size;
  }
  return true;
}
module.exports = { section, sharp, merge, flush, mark, mesh, whole, far };
