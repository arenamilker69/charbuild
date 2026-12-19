'use strict';
const R = require('./rings');
const { hull } = require('../foot_flesh/join');
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const turnOf = mid => c => Math.atan2(c[0] - mid[0], c[2] - mid[2]) * 180 / Math.PI;

function closest(a, b, c, p) {
  const ab = R.sub(b, a), ac = R.sub(c, a), ap = R.sub(p, a), d1 = R.dot(ab, ap), d2 = R.dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return a;
  const bp = R.sub(p, b), d3 = R.dot(ab, bp), d4 = R.dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return b;
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return R.add(a, R.mul(ab, d1 / (d1 - d3)));
  const cp = R.sub(p, c), d5 = R.dot(ab, cp), d6 = R.dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return c;
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return R.add(a, R.mul(ac, d2 / (d2 - d6)));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return R.add(b, R.mul(R.sub(c, b), (d4 - d3) / (d4 - d3 + d5 - d6)));
  const all = va + vb + vc;
  return R.add(a, R.add(R.mul(ab, vb / all), R.mul(ac, vc / all)));
}
function shell(name, pts) {
  return { name, pts, tris: hull(pts.map(q => ({ p: q.c }))).tris };
}
function grow(s, q) {
  s.pts.push(q);
  s.tris = hull(s.pts.map(x => ({ p: x.c }))).tris;
}
const within = (s, v, slack) => s.tris.every(f => R.dot(f.n, v) - f.d < -slack);
function land(shells, target) {
  let best = null;
  for (const s of shells) for (const f of s.tris) {
    const at = closest(...f.t.map(i => s.pts[i].c), target), gap = far(at, target);
    if ((best && gap >= best.gap) || shells.some(o => o !== s && within(o, at, 1e-4))) continue;
    best = { gap, at, f, s };
  }
  return best;
}
function heelTop(s) {
  const score = q => q.c[1] - q.c[2], top = s.pts.reduce((a, b) => (score(b) > score(a) ? b : a)), i = s.pts.indexOf(top), near = new Set();
  for (const f of s.tris) if (f.t.includes(i)) for (const j of f.t) if (j !== i) near.add(s.pts[j]);
  const across = [...near].filter(q => { const d = R.sub(q.c, top.c).map(Math.abs); return d[0] > d[1] && d[0] > d[2]; });
  if (!across.length) throw new Error('The heel has no top edge.');
  const mate = across.reduce((a, b) => (score(b) > score(a) ? b : a));
  return top.c[0] < mate.c[0] ? [top, mate] : [mate, top];
}
function base(shells, corner, spec, boneAt) {
  const out = R.unit([corner.c[0] - corner.mid[0], 0, corner.c[2] - corner.mid[2]]), ahead = spec.ahead * Math.max(0, out[2]) ** spec.sharp / 1000;
  const target = [corner.c[0], corner.c[1] - spec.drop / 1000, corner.c[2] + ahead], free = !shells.some(s => within(s, target, -spec.lift / 1000));
  const met = land(shells, target), spot = free ? target : R.add(met.at, R.mul(met.f.n, spec.lift / 1000));
  const near = shells.flatMap(s => s.pts).reduce((a, b) => (far(b.c, spot) < far(a.c, spot) ? b : a));
  if (far(near.c, spot) < spec.snap / 1000) return { old: near };
  return { c: spot, bone: boneAt(spot), shell: met.s };
}
function strip(upper, lower, weigh) {
  const m = upper.length - 1, n = lower.length - 1, best = [], from = [];
  for (let i = 0; i <= m; i++) { best.push(new Array(n + 1).fill(Infinity)); from.push(new Array(n + 1).fill(null)); }
  best[0][0] = 0;
  const cost = (a, b, c) => (a === b || b === c || a === c ? 0 : weigh(a, b, c));
  for (let i = 0; i <= m; i++) for (let j = 0; j <= n; j++) {
    if (best[i][j] === Infinity) continue;
    if (i < m) { const c = best[i][j] + cost(upper[i], upper[i + 1], lower[j]); if (c < best[i + 1][j]) { best[i + 1][j] = c; from[i + 1][j] = [i, j]; } }
    if (j < n) { const c = best[i][j] + cost(upper[i], lower[j], lower[j + 1]); if (c < best[i][j + 1]) { best[i][j + 1] = c; from[i][j + 1] = [i, j]; } }
  }
  const faces = [];
  for (let at = [m, n]; from[at[0]][at[1]]; at = from[at[0]][at[1]]) {
    const [i, j] = from[at[0]][at[1]], t = i < at[0] ? [upper[i], upper[i + 1], lower[j]] : [upper[i], lower[j], lower[j + 1]];
    if (new Set(t).size === 3) faces.push(t);
  }
  return faces.reverse();
}
module.exports = { shell, grow, land, heelTop, base, strip, turnOf, far };
