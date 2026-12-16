'use strict';
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function closestOnTriangle(p, a, b, c) {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return a;
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return b;
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return [a[0] + ab[0] * v, a[1] + ab[1] * v, a[2] + ab[2] * v]; }
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return c;
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return [a[0] + ac[0] * w, a[1] + ac[1] * w, a[2] + ac[2] * w]; }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) { const w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); return [b[0] + (c[0] - b[0]) * w, b[1] + (c[1] - b[1]) * w, b[2] + (c[2] - b[2]) * w]; }
  const denom = 1 / (va + vb + vc), v = vb * denom, w = vc * denom;
  return [a[0] + ab[0] * v + ac[0] * w, a[1] + ab[1] * v + ac[1] * w, a[2] + ab[2] * v + ac[2] * w];
}
const DIRS = [[0.3713, 0.8231, 0.4297], [-0.6117, 0.2931, 0.7348], [0.5574, -0.4159, 0.7186]].map(d => { const l = Math.hypot(...d); return d.map(v => v / l); });
function hits(p, d, mesh) {
  let n = 0;
  const V = mesh.vertices;
  for (const f of mesh.faces) {
    const a = V[f[0]], b = V[f[1]], c = V[f[2]];
    const e1x = b[0] - a[0], e1y = b[1] - a[1], e1z = b[2] - a[2], e2x = c[0] - a[0], e2y = c[1] - a[1], e2z = c[2] - a[2];
    const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x, det = e1x * px + e1y * py + e1z * pz;
    if (det > -1e-18 && det < 1e-18) continue;
    const inv = 1 / det, tx = p[0] - a[0], ty = p[1] - a[1], tz = p[2] - a[2], u = (tx * px + ty * py + tz * pz) * inv;
    if (u < 0 || u > 1) continue;
    const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (d[0] * qx + d[1] * qy + d[2] * qz) * inv;
    if (v < 0 || u + v > 1) continue;
    if ((e2x * qx + e2y * qy + e2z * qz) * inv > 0) n++;
  }
  return n;
}
function inside(p, mesh) {
  const box = mesh.box || (mesh.box = mesh.vertices.reduce((b, v) => { for (let i = 0; i < 3; i++) { if (v[i] < b[0][i]) b[0][i] = v[i]; if (v[i] > b[1][i]) b[1][i] = v[i]; } return b; }, [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]]));
  for (let i = 0; i < 3; i++) if (p[i] < box[0][i] || p[i] > box[1][i]) return false;
  const a = hits(p, DIRS[0], mesh) % 2, b = hits(p, DIRS[1], mesh) % 2;
  if (a === b) return a === 1;
  return hits(p, DIRS[2], mesh) % 2 === 1;
}
function prepare(meshes, cell = 0.01) {
  const grid = new Map(), tris = [];
  for (const mesh of meshes) for (const f of mesh.faces) {
    const a = mesh.vertices[f[0]], b = mesh.vertices[f[1]], c = mesh.vertices[f[2]], i = tris.length;
    tris.push([a, b, c]);
    const lo = [0, 1, 2].map(k => Math.floor(Math.min(a[k], b[k], c[k]) / cell)), hi = [0, 1, 2].map(k => Math.floor(Math.max(a[k], b[k], c[k]) / cell));
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const k = `${x},${y},${z}`; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); }
  }
  return { meshes, grid, tris, cell };
}
function distance(p, prep, rings = 3) {
  const { grid, tris, cell } = prep, c = p.map(v => Math.floor(v / cell));
  let best = Infinity; const seen = new Set();
  for (let x = c[0] - rings; x <= c[0] + rings; x++) for (let y = c[1] - rings; y <= c[1] + rings; y++) for (let z = c[2] - rings; z <= c[2] + rings; z++) {
    const list = grid.get(`${x},${y},${z}`); if (!list) continue;
    for (const i of list) { if (seen.has(i)) continue; seen.add(i); const t = tris[i], q = closestOnTriangle(p, t[0], t[1], t[2]), d = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); if (d < best) best = d; }
  }
  return best <= rings * cell ? best : null;
}
function signed(p, prep) {
  const d = distance(p, prep);
  if (d === null) return null;
  return prep.meshes.some(mesh => inside(p, mesh)) ? -d : d;
}
function closed(mesh) {
  const edges = new Map();
  for (const f of mesh.faces) for (let i = 0; i < 3; i++) { const a = f[i], b = f[(i + 1) % 3], k = a < b ? `${a},${b}` : `${b},${a}`; edges.set(k, (edges.get(k) || 0) + 1); }
  let bad = 0; for (const n of edges.values()) if (n !== 2) bad++;
  return bad;
}
module.exports = { closestOnTriangle, prepare, distance, signed, inside, closed };
