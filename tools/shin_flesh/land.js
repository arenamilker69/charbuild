'use strict';
const R = require('./rings');
const RAD = Math.PI / 180;
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

function strike(tris, o, d, reach) {
  let best = null;
  for (const t of tris) {
    const e1 = R.sub(t.p[1], t.p[0]), e2 = R.sub(t.p[2], t.p[0]), h = R.cross(d, e2), det = R.dot(e1, h);
    if (Math.abs(det) < 1e-14) continue;
    const s = R.sub(o, t.p[0]), u = R.dot(s, h) / det;
    if (u < 0 || u > 1) continue;
    const q = R.cross(s, e1), v = R.dot(d, q) / det;
    if (v < 0 || u + v > 1) continue;
    const at = R.dot(e2, q) / det;
    if (at > 1e-6 && at < reach && (!best || at < best.at)) best = { at, t };
  }
  return best;
}
function reachOf(poly, mid, u) {
  let best = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], ex = b[0] - a[0], ey = b[1] - a[1], den = u[0] * ey - u[1] * ex;
    if (Math.abs(den) < 1e-12) continue;
    const ax = a[0] - mid[0], ay = a[1] - mid[1], r = (ax * ey - ay * ex) / den, s = (ax * u[1] - ay * u[0]) / den;
    if (r > 0 && s >= -1e-9 && s <= 1 + 1e-9) best = Math.max(best, r);
  }
  return best;
}
function sleeve(low, next, tris, spec) {
  const flat = c => [c[0], c[2]], above = next[0].mid, turn = c => Math.atan2(c[0] - above[0], c[2] - above[2]);
  const over = next.map(q => q.c).sort((a, b) => turn(a) - turn(b)).map(flat);
  return low.map(q => {
    const out = R.unit([q.c[0] - q.mid[0], 0, q.c[2] - q.mid[2]]), wide = Math.hypot(q.c[0] - q.mid[0], q.c[2] - q.mid[2]);
    const slim = reachOf(over, flat(above), [out[0], out[2]]) + (above[0] - q.mid[0]) * out[0] + (above[2] - q.mid[2]) * out[2];
    const wall = Math.atan2(next[0].c[1] - q.c[1], wide - slim) / RAD;
    let best = null;
    for (let fall = spec.falls[0]; fall <= spec.falls[1]; fall += spec.falls[2]) {
      const d = [out[0] * Math.cos(fall * RAD), -Math.sin(fall * RAD), out[2] * Math.cos(fall * RAD)], met = strike(tris, q.c, d, spec.reach / 1000);
      if (!met) continue;
      const n = R.unit(R.cross(R.sub(met.t.p[1], met.t.p[0]), R.sub(met.t.p[2], met.t.p[0])));
      const crease = Math.asin(Math.min(1, Math.abs(R.dot(n, d)))) / RAD, bend = Math.abs(fall - wall), cost = Math.max(bend, crease) + spec.long * met.at * 1000;
      if (!best || cost < best.cost) best = { cost, fall, bend, crease, d, met, into: R.mul(n, R.dot(n, d) < 0 ? -1 : 1) };
    }
    if (!best) throw new Error('No way from the ankle ring into the foot.');
    const t = best.met.t, at = R.add(q.c, R.mul(best.d, best.met.at)), c = R.add(at, R.mul(best.into, spec.depth / 1000));
    const off = (a, b) => { const e = R.sub(b, a), k = Math.min(1, Math.max(0, R.dot(R.sub(at, a), e) / R.dot(e, e))); return far(at, R.add(a, R.mul(e, k))); };
    const rim = [[0, 1], [1, 2], [2, 0]].filter(([i, j]) => off(t.p[i], t.p[j]) < spec.snap / 1000).flat().filter(i => far(t.p[i], at) < spec.near / 1000).map(i => t.q[i].id);
    const bone = t.q.reduce((a, b) => (far(b.c, at) < far(a.c, at) ? b : a)).bone;
    return { c, at, bone, rim, wall, fall: best.fall, bend: best.bend, crease: best.crease, span: best.met.at };
  });
}
module.exports = { sleeve, strike };
