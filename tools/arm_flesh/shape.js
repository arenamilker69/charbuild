'use strict';
const R = require('../shin_flesh/rings');
const { hull } = require('../foot_flesh/join');
const { frame, MM } = require('./frame');
const { sub, add, mul, dot } = R;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const span = (lo, hi, step) => Array.from({ length: Math.round((hi - lo) / step) + 1 }, (_, i) => lo + i * step);
const SIDES = [[0, 1], [1, 2], [2, 0]];

function rows(outline, sex, part, turn) {
  const n = outline.angles.length, step = 360 / n, last = outline.levels.findIndex(t => t >= 1);
  return outline[sex][part].map((_, i) => outline.angles.map(a => {
    const row = outline[sex][part][Math.min(i, last)], x = (((a + clamp(outline.levels[i], 0, 1) * turn) % 360) + 360) % 360 / step, j = Math.floor(x) % n;
    return row[j] * (1 - x + Math.floor(x)) + row[(j + 1) % n] * (x - Math.floor(x));
  }));
}
function ring(F, bone, seg, outline, table, spec, clear) {
  const made = { name: spec.name, bone, seg, at: spec.at * seg.length, lid: Boolean(spec.lid), shown: spec.lid === 'shown' };
  made.pts = R.ring(F.on[bone], outline, table, spec, clear).map((q, k) => ({ bone, p: q.p, ring: made, k, name: `${spec.name} ${k + 1}`, moved: 0 }));
  return made;
}
function marks(env, F, plan) {
  const spec = plan.elbow, skin = spec.skin * MM, h = F.hinge, seg = { Humerus: F.upper, Ulna: F.fore };
  const flat = (name, keep) => env.bone(name).map(v => { const q = sub(v, F.E); return [dot(q, h), dot(q, seg[name].along), dot(q, seg[name].crook)]; }).filter(keep);
  const ends = { Humerus: flat('Humerus', p => p[1] > -spec.end * MM), Ulna: flat('Ulna', p => p[1] < spec.top * MM) };
  const far = (list, k, sign) => sign * (Math.max(...list.map(p => sign * p[k])) + skin);
  return spec.marks.map(m => {
    const list = ends[m.bone], put = c => ({ name: m.name, bone: m.bone, p: add(F.E, add(mul(h, c[0]), add(mul(seg[m.bone].along, c[1]), mul(seg[m.bone].crook, c[2])))), moved: 0 });
    if (m.box) return put([far(list, 0, m.side), far(list, 1, m.box[0]), far(list, 2, m.box[1])]);
    const way = [Math.sin(m.at * Math.PI / 180), Math.cos(m.at * Math.PI / 180)], reach = p => p[1] * way[0] + p[2] * way[1], most = Math.max(...list.map(reach));
    return put([far(list.filter(p => reach(p) > most - spec.near * MM), 0, m.side), (most + skin) * way[0], (most + skin) * way[1]]);
  });
}
function plug(F, plan, top, humerus) {
  const spec = plan.end, at = top.pts.map(q => F.fore.to(q.p)), mid = [0, 2].map(k => at.reduce((s, c) => s + c[k], 0) / at.length);
  const back = Math.min(...humerus.map(F.fore.to).filter(c => c[1] > -plan.elbow.end * MM).map(c => c[2])) - plan.elbow.skin * MM;
  const made = { name: spec.name, bone: 'Humerus', seg: F.fore, at: top.at + spec.past * MM, lid: true, shown: true, fits: top };
  made.pts = at.map((c, k) => {
    const far = Math.hypot(c[0] - mid[0], c[2] - mid[1]), keep = 1 - spec.inside * MM / far, z = mid[1] + (c[2] - mid[1]) * keep;
    return { bone: 'Humerus', p: F.fore.from([mid[0] + (c[0] - mid[0]) * keep, made.at, Math.max(z, back)]), ring: made, k, name: `${spec.name} ${k + 1}`, moved: 0, tight: z < back };
  });
  return made;
}
function fit(made, inside) {
  const seg = made.seg, top = made.fits, at = top.pts.map(q => seg.to(q.p)), mid = [0, 2].map(k => at.reduce((s, c) => s + c[k], 0) / at.length);
  made.pts.forEach((q, k) => {
    if (q.tight) return;
    const c = seg.to(q.p), way = [c[0] - mid[0], c[2] - mid[1]], far = Math.hypot(...way), u = at[k], reach = ((u[0] - mid[0]) * way[0] + (u[2] - mid[1]) * way[1]) / far;
    if (reach < far + inside) top.pts[k].p = seg.from([u[0] + way[0] / far * (far + inside - reach), u[1], u[2] + way[1] / far * (far + inside - reach)]);
  });
}
function design(env, plan, outline, sex, palm) {
  const end = outline.levels.findIndex(t => t >= 1), F = frame(env, plan, palm, { table: outline[sex].fore[end], thumb: outline[sex].thumb });
  const upper = rows(outline, sex, 'upper', 0), fore = rows(outline, sex, 'fore', outline[sex].thumb - F.thumb);
  const like = Math.round((plan.cap.like - outline.levels[0]) / (outline.levels[1] - outline.levels[0])), small = upper.map(() => upper[like].map(r => r * plan.cap.size));
  const cap = ring(F, 'Humerus', F.upper, outline, small, Object.assign({ lid: 'shown' }, plan.cap), plan.clear);
  const H = plan.upper.map(spec => ring(F, 'Humerus', F.upper, outline, upper, spec, plan.clear));
  const U = plan.ulna.map(spec => ring(F, 'Ulna', F.fore, outline, fore, spec, plan.clear));
  const low = plan.radius.map(spec => ring(F, 'Radius', F.fore, outline, fore, spec, plan.clear));
  const tip = ring(F, 'Radius', F.fore, outline, fore, Object.assign({ lid: 'shown', at: (F.last + plan.tip.past * MM) / F.fore.length }, plan.tip), plan.clear);
  const M = marks(env, F, plan), stub = plug(F, plan, U[0], env.bone('Humerus'));
  const hand = F.rim.map(q => ({ bone: q.bone, p: q.p, hand: q.id })), chain = [cap, ...H, stub], below = [...low, tip];
  const piece = (kind, name, pts) => ({ kind, name, pts }), slices = list => list.slice(1).map((r, i) => piece('solid', `${list[i].name} to ${r.name}`, [...list[i].pts, ...r.pts]));
  const pieces = [
    ...slices(chain),
    piece('solid', 'top of the forearm', [...M, ...U[0].pts]),
    ...slices(U),
    piece('turn', 'forearm turn', [...U[U.length - 1].pts, ...low[0].pts]),
    ...slices(below),
    ...(plan.wrist.skin ? [Object.assign(piece('zip', 'wrist skin', [...tip.pts, ...hand]), { seg: F.fore })] : [])
  ];
  return { F, rings: [...chain, ...U, ...below], stub, marks: M, hand, pieces, points: [...chain.flatMap(r => r.pts), ...M, ...U.flatMap(r => r.pts), ...below.flatMap(r => r.pts)] };
}
const group = q => q.ring || (q.hand ? 'hand' : q);
const one = (pts, t) => group(pts[t[0]]) === group(pts[t[1]]) && group(pts[t[0]]) === group(pts[t[2]]);
const far = (a, b) => Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1], a.p[2] - b.p[2]);
function flips(pts, strip) {
  const by = new Map(), out = [];
  for (const t of strip) for (const [i, j] of SIDES) if (pts[t[i]].ring !== pts[t[j]].ring) { const k = Math.min(t[i], t[j]) + ',' + Math.max(t[i], t[j]); by.set(k, [...(by.get(k) || []), t]); }
  for (const [k, two] of by) {
    if (two.length !== 2) continue;
    const [a, b] = k.split(',').map(Number), c = two[0].find(i => i !== a && i !== b), d = two[1].find(i => i !== a && i !== b);
    if (pts[c].ring !== pts[d].ring) out.push([a, c, d], [b, c, d]);
  }
  return out;
}
function zip(pts, seg) {
  const own = hand => pts.map((q, i) => i).filter(i => Boolean(pts[i].hand) === hand), turn = list => { const c = list.map(i => seg.to(pts[i].p)); return c.reduce((s, a, k) => s + a[0] * c[(k + 1) % c.length][2] - c[(k + 1) % c.length][0] * a[2], 0); };
  const A = own(false), B = turn(own(true)) * turn(A) < 0 ? own(true).reverse() : own(true), out = [];
  let i = 0, j = 0;
  A.forEach((a, x) => B.forEach((b, y) => { if (far(pts[a], pts[b]) < far(pts[A[i]], pts[B[j]])) { i = x; j = y; } }));
  for (let a = 0, b = 0; a < A.length || b < B.length;) {
    const ia = A[(i + a) % A.length], ib = B[(j + b) % B.length], na = A[(i + a + 1) % A.length], nb = B[(j + b + 1) % B.length];
    if (b === B.length || (a < A.length && far(pts[na], pts[ib]) <= far(pts[ia], pts[nb]))) { out.push([ia, na, ib]); a++; } else { out.push([ia, nb, ib]); b++; }
  }
  return out;
}
function faces(piece) {
  const pts = piece.pts;
  if (piece.kind === 'cover') return [];
  if (piece.kind === 'zip') return zip(pts, piece.seg);
  const tris = hull(pts.map(q => ({ p: q.p }))).tris.map(f => f.t);
  if (piece.kind === 'solid') return tris.filter(t => !one(pts, t) || pts[t[0]].ring.shown);
  const open = tris.filter(t => !one(pts, t));
  return piece.kind === 'turn' ? [...open, ...flips(pts, open)] : open;
}
function cells(piece, place) {
  if (piece.kind === 'skin' || piece.kind === 'zip') return [];
  const pts = piece.pts, P = pts.map(place), cell = (own, at, inner) => ({ pts: own, P: at, faces: hull(at.map(p => ({ p }))).tris.map(f => ({ t: f.t, n: f.n, d: f.d, inner: inner(f.t) })) });
  if (piece.kind !== 'turn') return [cell(pts, P, t => one(pts, t) && !pts[t[0]].ring.lid)];
  const rings = [...new Set(pts.map(q => q.ring))], mid = rings.map(g => { const own = P.filter((_, i) => pts[i].ring === g); return mul(own.reduce((s, p) => add(s, p), [0, 0, 0]), 1 / own.length); });
  return piece.tris.map(t => cell([...t.map(i => pts[i]), null, null], [...t.map(i => P[i]), ...mid], f => f.some(i => i > 2)));
}
module.exports = { design, faces, cells, fit, span, SIDES };
