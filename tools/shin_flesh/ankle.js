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
function strike(o, d, a, e1, e2) {
  const p = R.cross(d, e2), det = R.dot(e1, p);
  if (det > -1e-18 && det < 1e-18) return null;
  const s = R.sub(o, a), u = R.dot(s, p) / det;
  if (u < 0 || u > 1) return null;
  const q = R.cross(s, e1), v = R.dot(d, q) / det;
  if (v < 0 || u + v > 1) return null;
  const t = R.dot(e2, q) / det;
  return t > 0 ? { t, w: [1 - u - v, u, v] } : null;
}
function pack(centre, verts, faces, keep) {
  const out = [];
  for (const f of faces) {
    const [a, b, c] = f.map(i => verts[i]);
    if (keep(a) || keep(b) || keep(c)) out.push([R.sub(a, centre), R.sub(b, a), R.sub(c, a)]);
  }
  return out;
}
function aim(target, centre, spec, edge, bones) {
  const want = [], zero = [0, 0, 0];
  for (const dir of rays(spec.rays)) {
    const r = S.reach(target.at, centre, dir, FAR, target.cell / 2), c = along(centre, dir, r);
    if (!(r > 0 && r < FAR && c[1] < edge.top - mm(spec.margin[0]) && c[2] < edge.front - mm(spec.margin[1]))) continue;
    const e = target.cell, slope = [0, 1, 2].map(k => { const hi = c.slice(), lo = c.slice(); hi[k] += e; lo[k] -= e; return target.at(lo) - target.at(hi); }), inward = R.unit(slope), from = R.sub(c, centre);
    let deep = 0, below = -1, flesh = Infinity;
    bones.forEach((tris, i) => {
      for (const [a, e1, e2] of tris) {
        const out = strike(zero, dir, a, e1, e2), inn = strike(from, inward, a, e1, e2);
        if (out && out.t > deep) deep = out.t;
        if (inn && inn.t < flesh) { flesh = inn.t; below = i; }
      }
    });
    want.push({ dir, r, c, deep, below, flesh });
  }
  return want;
}
function ball(want, centre, fixed, spec, bind, gap) {
  const pts = fixed.slice(), miss = tris => want.map(w => { const hit = cross(tris, w.dir); return hit ? [(w.r - hit.r) * hit.tilt, (w.deep + gap - hit.r) * hit.tilt] : [w.r, w.r]; });
  const weigh = ([off, bare]) => Math.max(Math.abs(off), bare * spec.guard);
  let tris = mesh(centre, pts);
  for (let count = 0; count < spec.points; count++) {
    const all = miss(tris), off = all.map(x => x[0]), score = all.map(weigh), order = off.map((_, i) => i).sort((i, j) => score[j] - score[i]);
    let got = null;
    for (const i of order) {
      if (score[i] < mm(spec.within)) break;
      if (pts.some(q => far(q.c, want[i].c) < mm(spec.apart))) continue;
      const bone = bind(want[i]);
      if (bone) { got = { c: want[i].c, bone, off: off[i] }; break; }
    }
    if (!got) break;
    pts.push(got);
    tris = mesh(centre, pts);
  }
  const left = miss(tris);
  return { pts, tris, worst: [Math.max(0, ...left.map(x => x[0])), Math.max(0, ...left.map(x => -x[0])), Math.max(0, ...left.map(x => x[1]))] };
}
function hold(env, F, centre, home, pts, tris, bones, poses, gap, free) {
  const sets = [null, ...poses], log = [];
  for (let pass = 0; pass < 200; pass++) {
    const need = new Map();
    let worst = 0, cause = null;
    for (const set of sets) {
      const at = env.pose(set), mid = at(F.from(centre), home), where = pts.map(q => at(F.from(q.c), q.bone));
      const faces = tris.map(f => { const a = where[f.t[0]]; return { f, a, e1: R.sub(where[f.t[1]], a), e2: R.sub(where[f.t[2]], a) }; });
      for (const bone of bones) for (const v of env.bonePosed(bone.name).filter((_, i) => bone.keep[i])) {
        const size = far(v, mid), dir = R.mul(R.sub(v, mid), 1 / (size || 1));
        let hit = null;
        for (const face of faces) { const got = strike(mid, dir, face.a, face.e1, face.e2); if (got && (!hit || got.t > hit.t)) hit = Object.assign(got, { face }); }
        if (!hit) continue;
        const share = hit.w.map((w, k) => (free(pts[hit.face.f.t[k]]) ? w : 0)), loose = share[0] + share[1] + share[2], short = size + gap * loose - hit.t;
        if (short <= 1e-6 || loose < 0.05) continue;
        const all = share.reduce((sum, w) => sum + w * w, 0);
        if (short > worst) { worst = short; cause = [bone.name, JSON.stringify(set)]; }
        hit.face.f.t.forEach((i, k) => { if (share[k] > 0) need.set(i, Math.max(need.get(i) || 0, short * share[k] / all)); });
      }
    }
    env.pose(null);
    if (process.env.SHOW && cause && pass < 6) console.log('   hold pass', pass, (worst * 1000).toFixed(1), cause[0], cause[1]);
    if (!need.size) return pass;
    for (const [i, push] of need) pts[i].c = R.add(pts[i].c, R.mul(R.unit(R.sub(pts[i].c, centre)), Math.min(push, worst)));
  }
  throw new Error('The ankle does not clear the bones.');
}
module.exports = { section, sharp, flush, pack, aim, ball, hold, far };
