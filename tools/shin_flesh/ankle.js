'use strict';
const R = require('./rings');
const S = require('./solid');
const { hull } = require('../foot_flesh/join');
const FAR = 0.25;
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const mm = x => x / 1000;
const along = (from, dir, t) => [from[0] + dir[0] * t, from[1] + dir[1] * t, from[2] + dir[2] * t];

function rays(n) {
  const out = [], turn = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + 0.5) / n, r = Math.sqrt(1 - y * y); out.push([r * Math.cos(turn * i), y, r * Math.sin(turn * i)]); }
  return out;
}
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
function cross(tris, dir) {
  for (const f of tris) {
    if (f.edges.some(e => R.dot(e, dir) < -1e-12)) continue;
    const slope = R.dot(f.n, dir), r = R.dot(f.n, f.a) / slope;
    if (r > 0 && Number.isFinite(r)) return { r, tilt: Math.abs(slope) / f.size };
  }
  return null;
}
function aim(target, centre, spec, edge) {
  const want = [];
  for (const dir of rays(spec.rays)) {
    const r = S.reach(target.at, centre, dir, FAR, target.cell / 2), c = along(centre, dir, r);
    if (r > 0 && r < FAR && c[1] < edge.top - mm(spec.margin[0]) && c[2] < edge.front - mm(spec.margin[1])) want.push({ dir, r, c });
  }
  return want;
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
function ball(want, centre, fixed, rims, spec, bind) {
  const pts = fixed.slice(), miss = tris => want.map(w => { const hit = cross(tris, w.dir); return hit ? (w.r - hit.r) * hit.tilt : w.r; });
  for (const seed of spec.seeds) { const w = want.reduce((a, b) => (R.dot(b.dir, seed) > R.dot(a.dir, seed) ? b : a)); pts.push({ c: w.c, off: 0, bone: bind(w.c, true) }); }
  let tris = mesh(centre, pts);
  if (!whole(tris, rims)) throw new Error('The ankle skin does not keep its two rims.');
  const barred = new Set();
  while (pts.length < fixed.length + spec.points) {
    const off = miss(tris), order = off.map((_, i) => i).sort((i, j) => Math.abs(off[j]) - Math.abs(off[i]));
    let next = null;
    for (const i of order) {
      if (Math.abs(off[i]) < mm(spec.within)) break;
      if (barred.has(i) || pts.some(q => far(q.c, want[i].c) < mm(spec.apart)) || !bind(want[i].c, false)) continue;
      const tried = mesh(centre, [...pts, { c: want[i].c }]);
      if (!whole(tried, rims)) { barred.add(i); continue; }
      pts.push({ c: want[i].c, off: off[i], bone: bind(want[i].c, true) });
      next = tried;
      break;
    }
    if (!next) break;
    tris = next;
  }
  const left = miss(tris);
  return { pts, tris, worst: [Math.max(0, ...left), Math.max(0, ...left.map(x => -x))] };
}
module.exports = { section, sharp, flush, aim, ball, far };
