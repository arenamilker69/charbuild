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
  const made = { name: spec.name, bone, seg, at: spec.at * seg.length, lid: Boolean(spec.lid) };
  made.pts = R.ring(F.on[bone], outline, table, spec, clear).map((q, k) => ({ bone, p: q.p, ring: made, k, name: `${spec.name} ${k + 1}`, moved: 0 }));
  return made;
}
function marks(env, F, plan) {
  const spec = plan.elbow, skin = spec.skin * MM, h = F.hinge, seg = F.fore;
  const top = env.bone('Ulna').map(v => { const q = sub(v, F.E); return [dot(q, h), dot(q, seg.along), dot(q, seg.crook)]; }).filter(p => p[1] < spec.top * MM);
  const far = (list, k, sign) => sign * (Math.max(...list.map(p => sign * p[k])) + skin);
  return spec.marks.map(m => {
    const put = c => ({ name: m.name, bone: 'Ulna', p: add(F.E, add(mul(h, c[0]), add(mul(seg.along, c[1]), mul(seg.crook, c[2])))), moved: 0 });
    if (m.box) return put([far(top, 0, m.side), far(top, 1, m.box[0]), far(top, 2, m.box[1])]);
    const way = [Math.sin(m.at * Math.PI / 180), Math.cos(m.at * Math.PI / 180)], reach = p => p[1] * way[0] + p[2] * way[1], most = Math.max(...top.map(reach));
    return put([far(top.filter(p => reach(p) > most - spec.near * MM), 0, m.side), (most + skin) * way[0], (most + skin) * way[1]]);
  });
}
const flat = (seg, made) => made.pts.map(q => { const c = seg.to(q.p); return [c[0], c[2]]; });
const area = P => P.reduce((s, a, i) => s + a[0] * P[(i + 1) % P.length][1] - P[(i + 1) % P.length][0] * a[1], 0) / 2;
function plug(F, plan, top, humerus) {
  const spec = plan.end, ring = flat(F.fore, top), mid = [0, 1].map(k => ring.reduce((s, c) => s + c[k], 0) / ring.length);
  const back = Math.min(...humerus.map(F.fore.to).filter(c => c[1] > -plan.elbow.end * MM).map(c => c[2])) - spec.behind * MM;
  const small = ring.map(c => { const far = Math.hypot(c[0] - mid[0], c[1] - mid[1]), keep = 1 - spec.inside * MM / far; return [mid[0] + (c[0] - mid[0]) * keep, mid[1] + (c[1] - mid[1]) * keep]; });
  let cut = [];
  small.forEach((a, i) => {
    const b = small[(i + 1) % small.length];
    if (a[1] >= back) cut.push({ c: a, tight: false });
    if ((a[1] >= back) !== (b[1] >= back)) cut.push({ c: [a[0] + (b[0] - a[0]) * (back - a[1]) / (b[1] - a[1]), back], tight: true });
  });
  while (cut.length > spec.points) {
    const loss = cut.map((v, i) => (v.tight ? Infinity : Math.abs(area([cut[(i + cut.length - 1) % cut.length].c, v.c, cut[(i + 1) % cut.length].c]))));
    cut.splice(loss.indexOf(Math.min(...loss)), 1);
  }
  const made = { name: spec.name, bone: 'Humerus', seg: F.fore, at: top.at + spec.past * MM, lid: true, fits: top };
  made.pts = cut.map((v, k) => ({ bone: 'Humerus', p: F.fore.from([v.c[0], made.at, v.c[1]]), ring: made, k, name: `${spec.name} ${k + 1}`, moved: 0, tight: v.tight }));
  return made;
}
function fit(made, inside) {
  const seg = made.seg, top = made.fits, ring = flat(seg, top), turn = Math.sign(area(ring)), own = flat(seg, made);
  ring.forEach((a, i) => {
    const j = (i + 1) % ring.length, b = ring[j], far = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [(b[1] - a[1]) / far * turn, (a[0] - b[0]) / far * turn];
    const over = Math.max(0, ...own.filter((_, k) => !made.pts[k].tight).map(c => (c[0] - a[0]) * n[0] + (c[1] - a[1]) * n[1] + inside));
    if (over > 0) for (const k of [i, j]) { ring[k] = [ring[k][0] + n[0] * over, ring[k][1] + n[1] * over]; top.pts[k].p = seg.from([ring[k][0], top.at, ring[k][1]]); }
  });
}
function design(env, plan, outline, sex, palm) {
  const end = outline.levels.findIndex(t => t >= 1), F = frame(env, plan, palm, { table: outline[sex].fore[end], thumb: outline[sex].thumb });
  const upper = rows(outline, sex, 'upper', 0), fore = rows(outline, sex, 'fore', outline[sex].thumb - F.thumb);
  const like = Math.round((plan.cap.like - outline.levels[0]) / (outline.levels[1] - outline.levels[0])), small = upper.map(() => upper[like].map(r => r * plan.cap.size));
  const cap = ring(F, 'Humerus', F.upper, outline, small, Object.assign({ lid: true }, plan.cap), plan.clear);
  const H = plan.upper.map(spec => ring(F, 'Humerus', F.upper, outline, upper, spec, plan.clear));
  const U = plan.ulna.map(spec => ring(F, 'Ulna', F.fore, outline, fore, spec, plan.clear));
  const low = plan.radius.map(spec => ring(F, 'Radius', F.fore, outline, fore, spec, plan.clear));
  const tip = ring(F, 'Radius', F.fore, outline, fore.map(row => row.map(r => r * plan.tip.size)), Object.assign({ lid: true, at: (F.last + plan.tip.past * MM) / F.fore.length }, plan.tip), plan.clear);
  const M = marks(env, F, plan), stub = plug(F, plan, U[0], env.bone('Humerus'));
  const chain = [cap, ...H, stub], below = [...low, tip];
  const piece = (kind, name, pts) => ({ kind, name, pts }), slices = list => list.slice(1).map((r, i) => piece('solid', `${list[i].name} to ${r.name}`, [...list[i].pts, ...r.pts]));
  const pieces = [
    ...slices(chain),
    piece('solid', 'top of the forearm', [...M, ...U[0].pts]),
    ...slices(U),
    piece('turn', 'forearm turn', [...U[U.length - 1].pts, ...low[0].pts]),
    ...slices(below)
  ];
  return { F, rings: [...chain, ...U, ...below], stub, marks: M, pieces, points: [...chain.flatMap(r => r.pts), ...M, ...U.flatMap(r => r.pts), ...below.flatMap(r => r.pts)] };
}
const one = (pts, t) => Boolean(pts[t[0]].ring) && pts[t[0]].ring === pts[t[1]].ring && pts[t[0]].ring === pts[t[2]].ring;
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
function faces(piece) {
  const pts = piece.pts, tris = hull(pts.map(q => ({ p: q.p }))).tris.map(f => f.t);
  if (piece.kind === 'solid') return tris.filter(t => !one(pts, t) || pts[t[0]].ring.lid);
  const open = tris.filter(t => !one(pts, t));
  return [...open, ...flips(pts, open)];
}
function cells(piece, place) {
  const pts = piece.pts, P = pts.map(place), cell = (own, at, inner) => ({ pts: own, P: at, faces: hull(at.map(p => ({ p }))).tris.map(f => ({ t: f.t, n: f.n, d: f.d, inner: inner(f.t) })) });
  if (piece.kind === 'solid') return [cell(pts, P, t => one(pts, t) && !pts[t[0]].ring.lid)];
  const rings = [...new Set(pts.map(q => q.ring))], mid = rings.map(g => { const own = P.filter((_, i) => pts[i].ring === g); return mul(own.reduce((s, p) => add(s, p), [0, 0, 0]), 1 / own.length); });
  return piece.tris.map(t => cell([...t.map(i => pts[i]), null, null], [...t.map(i => P[i]), ...mid], f => f.some(i => i > 2)));
}
module.exports = { design, faces, cells, fit, span, SIDES };
