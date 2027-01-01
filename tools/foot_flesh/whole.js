'use strict';
const { wrap } = require('./join');
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const mean = pts => [0, 1, 2].map(k => pts.reduce((s, q) => s + q.p[k], 0) / pts.length);
const key = (a, b) => Math.min(a, b) + ',' + Math.max(a, b);

function poses(env, joint) {
  if (!joint) return [null];
  const limits = env.range(joint + 'R'), ends = [0, 1, 2].map(k => [...new Set([0, limits.min[k], limits.max[k]])]);
  return ends[0].flatMap(x => ends[1].flatMap(y => ends[2].map(z => (x || y || z ? { [joint + 'R']: [x, y, z] } : null))));
}
function whole(env, shapes, links) {
  const name = p => p.part || p.bone.replace(/_R$/, ''), around = (links.around || []).map(list => (Array.isArray(list) ? { of: list } : list));
  const named = new Set([...around.map(list => list.of), ...(links.between || []), ...(links.joined || []), ...(links.free || [])].flat());
  const points = shapes.points.filter(p => named.has(name(p))), ids = new Set(points.map(p => p.id));
  const edges = shapes.edges.filter(([a, b]) => ids.has(a) && ids.has(b)).map(e => e.slice()), own = edges.length;
  const have = new Set(edges.map(([a, b]) => key(a, b))), has = (a, b) => have.has(key(a, b));
  const add = (a, b) => { if (a !== b && !has(a, b)) { have.add(key(a, b)); edges.push([Math.min(a, b), Math.max(a, b)]); } };
  const placed = set => {
    const moved = set && env.posed(points, set);
    if (set) env.pose({});
    return points.map(p => ({ id: p.id, bone: name(p), p: moved ? moved.get(p.id) : env.rest(p) }));
  };
  const at = placed(null);
  const parts = new Set(points.filter(p => p.part).map(p => p.part));
  const of = (pts, bone) => { const list = pts.filter(q => q.bone === bone); if (list.length < (parts.has(bone) ? 1 : 4)) throw new Error(`No shape on ${bone}: add one with Add shape first.`); return list; };
  const facing = (pts, to) => { const c = mean(pts), d = sub(to, c); return pts.filter(q => dot(sub(q.p, c), d) > 0); };
  for (const list of around) for (const set of poses(env, list.joint)) { const pts = set ? placed(set) : at; wrap(list.of.flatMap(bone => of(pts, bone)), add, has); }
  for (const [a, b] of links.between || []) { const A = of(at, a), B = of(at, b); wrap([...facing(A, mean(B)), ...facing(B, mean(A))], add, has); }
  return { points, edges, own };
}
function merge(first, second) {
  const ids = new Set(first.points.map(p => p.id)), have = new Set(first.edges.map(([a, b]) => key(a, b)));
  return { points: [...first.points, ...second.points.filter(p => !ids.has(p.id))], edges: [...first.edges, ...second.edges.filter(([a, b]) => !have.has(key(a, b)))] };
}
module.exports = { whole, merge };
