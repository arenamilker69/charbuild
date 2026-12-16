'use strict';
const VIEWS = 80;
const key = (a, b) => Math.min(a, b) + ',' + Math.max(a, b);
const sides = t => [[t[0], t[1]], [t[1], t[2]], [t[2], t[0]]];
const SPOTS = (() => {
  const out = [], n = 6;
  for (let i = 1; i < n; i++) for (let j = 1; i + j < n; j++) out.push([i / n, j / n, 1 - (i + j) / n]);
  out.push([0.02, 0.02, 0.96], [0.02, 0.96, 0.02], [0.96, 0.02, 0.02], [0.49, 0.49, 0.02], [0.49, 0.02, 0.49], [0.02, 0.49, 0.49]);
  return out;
})();

function trianglesOf(points, edges) {
  const near = new Map(points.map(p => [p.id, new Set()]));
  for (const [a, b] of edges) { near.get(a).add(b); near.get(b).add(a); }
  const out = [];
  for (const [a, b] of edges) {
    const lo = Math.min(a, b), hi = Math.max(a, b);
    for (const c of near.get(lo)) if (c > hi && near.get(hi).has(c)) out.push([lo, hi, c]);
  }
  return out;
}
function viewsAround(n) {
  const out = [], turn = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + 0.5) / n, r = Math.sqrt(1 - y * y); out.push([r * Math.cos(turn * i), y, r * Math.sin(turn * i)]); }
  return out;
}
function pack(tris, pos) {
  const data = new Float64Array(tris.length * 9);
  tris.forEach((t, i) => {
    const a = pos.get(t[0]), b = pos.get(t[1]), c = pos.get(t[2]);
    data.set(a, i * 9);
    data.set([b[0] - a[0], b[1] - a[1], b[2] - a[2], c[0] - a[0], c[1] - a[1], c[2] - a[2]], i * 9 + 3);
  });
  return data;
}
function blocked(data, o, d, skip) {
  for (let j = 0, i = 0; j < data.length; j += 9, i++) {
    if (i === skip) continue;
    const e1x = data[j + 3], e1y = data[j + 4], e1z = data[j + 5], e2x = data[j + 6], e2y = data[j + 7], e2z = data[j + 8];
    const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x;
    const det = e1x * px + e1y * py + e1z * pz;
    if (det > -1e-18 && det < 1e-18) continue;
    const inv = 1 / det, tx = o[0] - data[j], ty = o[1] - data[j + 1], tz = o[2] - data[j + 2];
    const u = (tx * px + ty * py + tz * pz) * inv;
    if (u < 0 || u > 1) continue;
    const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
    const v = (d[0] * qx + d[1] * qy + d[2] * qz) * inv;
    if (v < 0 || u + v > 1) continue;
    if ((e2x * qx + e2y * qy + e2z * qz) * inv > 1e-7) return true;
  }
  return false;
}
function look(tris, pos, views, seen) {
  const data = pack(tris, pos);
  for (let i = 0; i < tris.length; i++) {
    if (seen[i]) continue;
    const a = pos.get(tris[i][0]), e1 = data.subarray(i * 9 + 3, i * 9 + 6), e2 = data.subarray(i * 9 + 6, i * 9 + 9);
    let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const size = Math.hypot(...n) || 1;
    n = n.map(x => x / size);
    search: for (const w of SPOTS) {
      const spot = [0, 1, 2].map(k => a[k] + e1[k] * w[0] + e2[k] * w[1]);
      for (const d of views) {
        const side = d[0] * n[0] + d[1] * n[1] + d[2] * n[2];
        if (side > -0.05 && side < 0.05) continue;
        const lift = side > 0 ? 2e-6 : -2e-6;
        if (!blocked(data, [spot[0] + n[0] * lift, spot[1] + n[1] * lift, spot[2] + n[2] * lift], d, i)) { seen[i] = true; break search; }
      }
    }
  }
}
function prune(env, points, edges, poses) {
  const tris = trianglesOf(points, edges), seen = new Array(tris.length).fill(false), views = viewsAround(VIEWS);
  for (const pose of poses) look(tris, env.posed(points, pose), views, seen);
  env.posed(points, null);
  const links = new Set(), ids = new Set();
  tris.forEach((t, i) => { if (seen[i]) { for (const [a, b] of sides(t)) links.add(key(a, b)); for (const id of t) ids.add(id); } });
  return { points: points.filter(p => ids.has(p.id)), edges: edges.filter(e => links.has(key(e[0], e[1]))) };
}
module.exports = { prune };
