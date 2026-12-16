const fs = require('fs'), path = require('path');
const H = require('./load');
const G = require('../../skeleton_fit_flesh_fit_geom.js');
const HEIGHT = { male: 1.722, female: 1.594 };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const sides = t => [[t[0], t[1]], [t[1], t[2]], [t[2], t[0]]];

function makeBody(sex) {
  const ctx = H.makeContext(), body = H.makeBody(ctx, H.loadSource(ctx, sex), sex, HEIGHT[sex]);
  H.get(ctx, 'SkeletonFitJoints').sync(body);
  return body;
}
function shapeOf(body, store, bone) {
  const mesh = body.meshes.find(m => m.name === bone);
  if (!mesh) throw new Error(`No bone ${bone}.`);
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const v of mesh.vertices) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], v[k]); hi[k] = Math.max(hi[k], v[k]); }
  const pts = store.points.filter(p => p.bone === bone).map(p => ({ id: p.id, p: [0, 1, 2].map(k => (lo[k] + hi[k]) / 2 + p.local[k] * (hi[k] - lo[k]) / 2) }));
  if (pts.length < 4) throw new Error(`No shape on ${bone}: add one with Add shape first.`);
  const c = [0, 1, 2].map(k => pts.reduce((s, q) => s + q.p[k], 0) / pts.length);
  const tris = G.buildHullTopo(pts.map(q => q.p)).tris.map(t => {
    const n = unit(cross(sub(pts[t[1]].p, pts[t[0]].p), sub(pts[t[2]].p, pts[t[0]].p)));
    return dot(n, sub(pts[t[0]].p, c)) < 0 ? { t: [t[0], t[2], t[1]], n: n.map(x => -x) } : { t, n };
  });
  return { pts, tris, c };
}
function loopOf(tris) {
  const next = new Map(), used = new Set();
  for (const { t } of tris) for (const [a, b] of sides(t)) used.add(a + ',' + b);
  for (const { t } of tris) for (const [a, b] of sides(t)) if (!used.has(b + ',' + a)) { if (next.has(a)) return null; next.set(a, b); }
  if (!next.size) return null;
  const start = next.keys().next().value, out = [start];
  for (let v = next.get(start); v !== start; v = next.get(v)) { if (v === undefined || out.length > next.size) return null; out.push(v); }
  return out.length === next.size ? out : null;
}
function ringOf(shape, d, spread) {
  const facing = tri => dot(tri.n, d), best = Math.max(...shape.tris.map(facing));
  let loop = loopOf(shape.tris.filter(tri => facing(tri) >= Math.min(spread, best - 1e-3)));
  if (!loop) { const top = shape.tris.reduce((a, b) => (facing(a) > facing(b) ? a : b)); loop = loopOf(shape.tris.filter(tri => dot(tri.n, top.n) > 0.999)); }
  if (!loop) throw new Error('No facing ring found.');
  return loop.map(i => shape.pts[i]);
}
function band(A, B, spread, add) {
  const d = unit(sub(B.c, A.c)), ra = ringOf(A, d, spread), rb = ringOf(B, d.map(x => -x), spread).reverse();
  let i0 = 0, j0 = 0, near = Infinity;
  for (let i = 0; i < ra.length; i++) for (let j = 0; j < rb.length; j++) { const x = apart(ra[i].p, rb[j].p); if (x < near) { near = x; i0 = i; j0 = j; } }
  const a = k => ra[(i0 + k) % ra.length], b = k => rb[(j0 + k) % rb.length];
  let i = 0, j = 0;
  add(a(0).id, b(0).id);
  while (i < ra.length || j < rb.length) {
    const viaA = i < ra.length ? apart(a(i + 1).p, b(j).p) : Infinity, viaB = j < rb.length ? apart(a(i).p, b(j + 1).p) : Infinity;
    if (viaA <= viaB) i++; else j++;
    add(a(i).id, b(j).id);
  }
}
function link(store, body, plan) {
  const have = new Set(store.edges.map(e => Math.min(e[0], e[1]) + ',' + Math.max(e[0], e[1]))), shapes = {};
  const add = (x, y) => { const key = Math.min(x, y) + ',' + Math.max(x, y); if (x !== y && !have.has(key)) { have.add(key); store.edges.push([Math.min(x, y), Math.max(x, y)]); } };
  const get = bone => shapes[bone] || (shapes[bone] = shapeOf(body, store, bone + '_R'));
  for (const [from, to] of plan.links) band(get(from), get(to), plan.spread, add);
}
if (require.main === module) {
  const input = process.argv[2], output = process.argv[3] || path.join(H.ROOT, 'standard_flesh.json');
  if (!input) { console.error('Use: node tools/foot_flesh/link.js <flesh with shapes.json> [out.json]'); process.exit(1); }
  const stores = JSON.parse(fs.readFileSync(input, 'utf8')), plan = JSON.parse(fs.readFileSync(path.join(__dirname, 'plan.json'), 'utf8'));
  for (const sex of Object.keys(HEIGHT)) {
    const store = stores[sex];
    if (!store || !store.points.length) continue;
    const before = store.edges.length;
    link(store, makeBody(sex), plan);
    console.log(`${sex}: ${store.points.length} points, ${before} links from the shapes, ${store.edges.length - before} added`);
  }
  fs.writeFileSync(output, JSON.stringify(stores));
  console.log('wrote ' + output);
}
module.exports = { link, makeBody };
