'use strict';
const G = require('../../skeleton_fit_flesh_fit_geom.js');
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const key = (a, b) => Math.min(a, b) + ',' + Math.max(a, b);
const sides = t => [[t[0], t[1]], [t[1], t[2]], [t[2], t[0]]];
const right = bone => bone + '_R';

function shapeOf(env, store, bone) {
  const pts = store.points.filter(p => p.bone === bone).map(p => ({ id: p.id, p: env.rest(p) }));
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
function band(ra, facing, add) {
  const rb = facing.slice().reverse();
  for (const r of [ra, rb]) for (let i = 0; i < r.length; i++) add(r[i].id, r[(i + 1) % r.length].id);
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
function wrap(pts, add, has) {
  const tris = G.buildHullTopo(pts.map(q => q.p)).tris, by = new Map();
  const normal = t => unit(cross(sub(pts[t[1]].p, pts[t[0]].p), sub(pts[t[2]].p, pts[t[0]].p)));
  tris.forEach((t, i) => { for (const [a, b] of sides(t)) { const k = key(a, b); if (!by.has(k)) by.set(k, []); by.get(k).push(i); } });
  for (const [k, list] of by) {
    const [a, b] = k.split(',').map(Number);
    if (list.length === 2 && !has(pts[a].id, pts[b].id)) {
      const c = tris[list[0]].find(x => x !== a && x !== b), d = tris[list[1]].find(x => x !== a && x !== b);
      if (has(pts[c].id, pts[d].id) && Math.abs(dot(normal(tris[list[0]]), normal(tris[list[1]]))) > 0.9999) continue;
    }
    add(pts[a].id, pts[b].id);
  }
}
function join(env, store, plan) {
  const have = new Set(), edges = [], shapes = {};
  const add = (x, y) => { const k = key(x, y); if (x !== y && !have.has(k)) { have.add(k); edges.push([Math.min(x, y), Math.max(x, y)]); } };
  const get = bone => shapes[bone] || (shapes[bone] = shapeOf(env, store, right(bone)));
  const boneOf = new Map(store.points.map(p => [p.id, p.bone])), rest = new Map(store.points.map(p => [p.id, env.rest(p)]));
  const wrapped = new Set(plan.wraps.flat().map(right)), whole = new Set((plan.whole || []).map(right));
  for (const [a, b] of store.edges) if (!wrapped.has(boneOf.get(a)) || whole.has(boneOf.get(a))) add(a, b);
  for (const group of plan.wraps) {
    const names = new Set(group.map(right));
    wrap(store.points.filter(p => names.has(p.bone)).map(p => ({ id: p.id, p: rest.get(p.id) })), add, (x, y) => have.has(key(x, y)));
  }
  for (const chain of plan.chains) for (let i = 0; i + 1 < chain.length; i++) {
    const A = get(chain[i]), B = get(chain[i + 1]), d = unit(sub(B.c, A.c));
    band(ringOf(A, d, plan.spread), ringOf(B, d.map(x => -x), plan.spread), add);
  }
  return { points: store.points, edges };
}
module.exports = { join };
