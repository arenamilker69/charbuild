'use strict';
const VIEWS = 80, GRID = 32, EDGE = 1e-9, NONE = [];
const key = (a, b) => Math.min(a, b) + ',' + Math.max(a, b);
const sides = t => [[t[0], t[1]], [t[1], t[2]], [t[2], t[0]]];
const SPOTS = (() => {
  const out = [], n = 6, rim = 0.004, m = 2 * n;
  for (let i = 1; i < n; i++) for (let j = 1; i + j < n; j++) out.push([i / n, j / n, 1 - (i + j) / n]);
  out.push([0.02, 0.02, 0.96], [0.02, 0.96, 0.02], [0.96, 0.02, 0.02], [0.49, 0.49, 0.02], [0.49, 0.02, 0.49], [0.02, 0.49, 0.49]);
  for (let i = 0; i <= m; i++) { const a = rim + (1 - 3 * rim) * i / m, b = 1 - rim - a; out.push([a, b, rim], [a, rim, b], [rim, a, b]); }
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
function reach(data, j, o, d) {
  const e1x = data[j + 3], e1y = data[j + 4], e1z = data[j + 5], e2x = data[j + 6], e2y = data[j + 7], e2z = data[j + 8];
  const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x;
  const det = e1x * px + e1y * py + e1z * pz;
  if (det > -1e-18 && det < 1e-18) return 0;
  const inv = 1 / det, tx = o[0] - data[j], ty = o[1] - data[j + 1], tz = o[2] - data[j + 2];
  const u = (tx * px + ty * py + tz * pz) * inv;
  if (u < 0 || u > 1) return 0;
  const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
  const v = (d[0] * qx + d[1] * qy + d[2] * qz) * inv;
  if (v < 0 || u + v > 1) return 0;
  const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
  return t > 1e-7 ? t : 0;
}
function bins(data, d) {
  const n = data.length / 9, up = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], box = new Float64Array(n * 4), lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
  let u = [d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]];
  const size = Math.hypot(...u);
  u = u.map(x => x / size);
  const w = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]], axes = [u, w];
  for (let i = 0, j = 0; i < n; i++, j += 9) for (let k = 0; k < 2; k++) {
    const x = axes[k], a = data[j] * x[0] + data[j + 1] * x[1] + data[j + 2] * x[2], b = a + data[j + 3] * x[0] + data[j + 4] * x[1] + data[j + 5] * x[2], c = a + data[j + 6] * x[0] + data[j + 7] * x[1] + data[j + 8] * x[2];
    box[i * 4 + k] = Math.min(a, b, c) - EDGE;
    box[i * 4 + 2 + k] = Math.max(a, b, c) + EDGE;
    lo[k] = Math.min(lo[k], box[i * 4 + k]);
    hi[k] = Math.max(hi[k], box[i * 4 + 2 + k]);
  }
  const cells = Array.from({ length: GRID * GRID }, () => []), scale = [0, 1].map(k => GRID / (hi[k] - lo[k] || 1));
  const cell = (x, k) => Math.min(GRID - 1, Math.max(0, Math.floor((x - lo[k]) * scale[k])));
  for (let i = 0; i < n; i++) for (let x = cell(box[i * 4], 0); x <= cell(box[i * 4 + 2], 0); x++) for (let y = cell(box[i * 4 + 1], 1); y <= cell(box[i * 4 + 3], 1); y++) cells[x * GRID + y].push(i);
  return o => {
    const x = o[0] * u[0] + o[1] * u[1] + o[2] * u[2], y = o[0] * w[0] + o[1] * w[1] + o[2] * w[2];
    return x < lo[0] || y < lo[1] || x > hi[0] || y > hi[1] ? NONE : cells[cell(x, 0) * GRID + cell(y, 1)];
  };
}
function blocker(data, o, d, skip, first, list) {
  if (first >= 0 && first !== skip && reach(data, first * 9, o, d)) return first;
  for (const i of list) if (i !== skip && i !== first && reach(data, i * 9, o, d)) return i;
  return -1;
}
function look(tris, pos, views, seen) {
  const data = pack(tris, pos), last = new Int32Array(views.length), near = views.map(d => bins(data, d));
  for (let i = 0; i < tris.length; i++) {
    if (seen[i]) continue;
    const a = pos.get(tris[i][0]), e1 = data.subarray(i * 9 + 3, i * 9 + 6), e2 = data.subarray(i * 9 + 6, i * 9 + 9);
    let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const size = Math.hypot(...n) || 1;
    n = n.map(x => x / size);
    last.fill(-1);
    search: for (const w of SPOTS) {
      const spot = [0, 1, 2].map(k => a[k] + e1[k] * w[0] + e2[k] * w[1]);
      for (let v = 0; v < views.length; v++) {
        const d = views[v], side = d[0] * n[0] + d[1] * n[1] + d[2] * n[2];
        if (side > -0.05 && side < 0.05) continue;
        const lift = side > 0 ? 2e-6 : -2e-6, o = [spot[0] + n[0] * lift, spot[1] + n[1] * lift, spot[2] + n[2] * lift];
        last[v] = blocker(data, o, d, i, last[v], near[v](o));
        if (last[v] < 0) { seen[i] = true; break search; }
      }
    }
  }
}
function guard(tris, pos, verts, views, seen) {
  const data = pack(tris, pos), last = new Int32Array(views.length).fill(-1), near = views.map(d => bins(data, d));
  for (const o of verts) for (let v = 0; v < views.length; v++) {
    const d = views[v];
    if (last[v] >= 0 && reach(data, last[v] * 9, o, d)) continue;
    let held = -1, far = -1, at = 0;
    for (const i of near[v](o)) {
      const t = reach(data, i * 9, o, d);
      if (!t) continue;
      if (seen[i]) { held = i; break; }
      if (t > at) { at = t; far = i; }
    }
    if (held < 0 && far >= 0) seen[far] = true;
    last[v] = held >= 0 ? held : far;
  }
}
function prune(env, points, edges, poses, bones) {
  const tris = trianglesOf(points, edges), seen = new Array(tris.length).fill(false), views = viewsAround(VIEWS);
  for (const pose of poses) look(tris, env.posed(points, pose), views, seen);
  for (const pose of poses) { const pos = env.posed(points, pose); guard(tris, pos, bones.flatMap(bone => env.bonePosed(bone)), views, seen); }
  env.posed(points, null);
  const links = new Set(), ids = new Set();
  tris.forEach((t, i) => { if (seen[i]) { for (const [a, b] of sides(t)) links.add(key(a, b)); for (const id of t) ids.add(id); } });
  return { points: points.filter(p => ids.has(p.id)), edges: edges.filter(e => links.has(key(e[0], e[1]))) };
}
module.exports = { prune };
