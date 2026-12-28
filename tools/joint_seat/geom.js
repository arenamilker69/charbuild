'use strict';
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = v => Math.hypot(v[0], v[1], v[2]), unit = v => { const n = len(v); return n > 1e-15 ? [v[0] / n, v[1] / n, v[2] / n] : [0, 0, 0]; };
const mean = V => { const m = [0, 0, 0]; for (const p of V) { m[0] += p[0]; m[1] += p[1]; m[2] += p[2]; } return m.map(x => x / V.length); };
const turned = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
const back = (m, v) => [m[0] * v[0] + m[3] * v[1] + m[6] * v[2], m[1] * v[0] + m[4] * v[1] + m[7] * v[2], m[2] * v[0] + m[5] * v[1] + m[8] * v[2]];
function closest(p, a, b, c) {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return a;
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return b;
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return add(a, scale(ab, d1 / (d1 - d3)));
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return c;
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return add(a, scale(ac, d2 / (d2 - d6)));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return add(b, scale(sub(c, b), (d4 - d3) / (d4 - d3 + d5 - d6)));
  const den = 1 / (va + vb + vc);
  return add(a, add(scale(ab, vb * den), scale(ac, vc * den)));
}
function solid(mesh) {
  const V = mesh.vertices, tris = mesh.faces.map(f => [V[f[0]], V[f[1]], V[f[2]]]);
  const boxes = tris.map(t => [0, 1, 2].map(i => [Math.min(t[0][i], t[1][i], t[2][i]), Math.max(t[0][i], t[1][i], t[2][i])]));
  const lo = [0, 1, 2].map(i => Math.min(...V.map(p => p[i]))), hi = [0, 1, 2].map(i => Math.max(...V.map(p => p[i]))), ray = unit([0.3713, 0.8527, 0.3671]);
  function inside(p) {
    if (p[0] < lo[0] || p[0] > hi[0] || p[1] < lo[1] || p[1] > hi[1] || p[2] < lo[2] || p[2] > hi[2]) return false;
    let hits = 0;
    for (const [a, b, c] of tris) {
      const e1 = sub(b, a), e2 = sub(c, a), h = cross(ray, e2), det = dot(e1, h);
      if (Math.abs(det) < 1e-18) continue;
      const s = sub(p, a), u = dot(s, h) / det;
      if (u < 0 || u > 1) continue;
      const q = cross(s, e1), v = dot(ray, q) / det;
      if (v < 0 || u + v > 1) continue;
      if (dot(e2, q) / det > 0) hits++;
    }
    return hits % 2 === 1;
  }
  function near(p, limit) {
    let best = limit * limit;
    for (let i = 0; i < tris.length; i++) {
      const box = boxes[i];
      let least = 0;
      for (let k = 0; k < 3; k++) { const d = p[k] < box[k][0] ? box[k][0] - p[k] : p[k] > box[k][1] ? p[k] - box[k][1] : 0; least += d * d; }
      if (least >= best) continue;
      const v = sub(p, closest(p, tris[i][0], tris[i][1], tris[i][2])), d = dot(v, v);
      if (d < best) best = d;
    }
    return Math.sqrt(best);
  }
  return { inside, near, gap: (p, floor) => (inside(p) ? -near(p, Infinity) : near(p, floor)) };
}
function samples(mesh) {
  const V = mesh.vertices, out = V.map(p => p.slice()), seen = new Set();
  for (const f of mesh.faces) {
    out.push(scale(add(V[f[0]], add(V[f[1]], V[f[2]])), 1 / 3));
    for (const [a, b] of [[f[0], f[1]], [f[1], f[2]], [f[2], f[0]]]) {
      const key = a < b ? `${a} ${b}` : `${b} ${a}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(scale(add(V[a], V[b]), 0.5));
    }
  }
  return out;
}
function long(V, seed) {
  let dir = unit(seed);
  for (let round = 0; round < 4; round++) {
    const s = V.map(p => dot(p, dir)), lo = Math.min(...s), hi = Math.max(...s);
    dir = unit(sub(mean(V.filter((p, i) => hi - s[i] <= (hi - lo) * 0.3)), mean(V.filter((p, i) => s[i] - lo <= (hi - lo) * 0.3))));
  }
  return dir;
}
module.exports = { sub, add, scale, dot, cross, len, unit, mean, turned, back, solid, samples, long };
