'use strict';
const { wrap } = require('./join');
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const mean = pts => [0, 1, 2].map(k => pts.reduce((s, q) => s + q.p[k], 0) / pts.length);
const key = (a, b) => Math.min(a, b) + ',' + Math.max(a, b);

function whole(env, shapes, links) {
  const name = p => p.bone.replace(/_R$/, ''), named = new Set([...(links.around || []), ...(links.between || []), ...(links.joined || [])].flat());
  const points = shapes.points.filter(p => named.has(name(p))), ids = new Set(points.map(p => p.id));
  const edges = shapes.edges.filter(([a, b]) => ids.has(a) && ids.has(b)).map(e => e.slice()), own = edges.length;
  const have = new Set(edges.map(([a, b]) => key(a, b))), has = (a, b) => have.has(key(a, b));
  const add = (a, b) => { if (a !== b && !has(a, b)) { have.add(key(a, b)); edges.push([Math.min(a, b), Math.max(a, b)]); } };
  const at = points.map(p => ({ id: p.id, bone: name(p), p: env.rest(p) }));
  const of = bone => { const pts = at.filter(q => q.bone === bone); if (pts.length < 4) throw new Error(`No shape on ${bone}: add one with Add shape first.`); return pts; };
  const facing = (pts, to) => { const c = mean(pts), d = sub(to, c); return pts.filter(q => dot(sub(q.p, c), d) > 0); };
  for (const bones of links.around || []) wrap(bones.flatMap(of), add, has);
  for (const [a, b] of links.between || []) { const A = of(a), B = of(b); wrap([...facing(A, mean(B)), ...facing(B, mean(A))], add, has); }
  return { points, edges, own };
}
function merge(first, second) {
  const ids = new Set(first.points.map(p => p.id)), have = new Set(first.edges.map(([a, b]) => key(a, b)));
  return { points: [...first.points, ...second.points.filter(p => !ids.has(p.id))], edges: [...first.edges, ...second.edges.filter(([a, b]) => !have.has(key(a, b)))] };
}
module.exports = { whole, merge };
