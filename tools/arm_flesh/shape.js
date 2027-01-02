'use strict';
const R = require('../shin_flesh/rings');
const { hull } = require('../foot_flesh/join');
const { frame, MM } = require('./frame');
const { sub, add, mul, dot } = R;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const span = (lo, hi, step) => Array.from({ length: Math.round((hi - lo) / step) + 1 }, (_, i) => lo + i * step);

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
  const skin = plan.elbow.skin * MM, h = F.hinge;
  const box = (name, seg, keep) => {
    const P = env.bone(name).map(v => { const q = sub(v, F.E); return [dot(q, h), dot(q, seg.along), dot(q, seg.crook)]; }).filter(keep);
    return [0, 1, 2].map(k => [Math.min(...P.map(p => p[k])) - skin, Math.max(...P.map(p => p[k])) + skin]);
  };
  const H = box('Humerus', F.upper, p => p[1] > -plan.elbow.end * MM), U = box('Ulna', F.fore, p => p[1] < plan.elbow.top * MM);
  const at = (seg, x, a, c) => add(F.E, add(mul(h, x), add(mul(seg.along, a), mul(seg.crook, c))));
  const mark = (name, bone, p) => ({ name, bone, p, moved: 0 });
  return [
    mark('inner elbow back', 'Humerus', at(F.upper, H[0][0], H[1][1], H[2][0])),
    mark('outer elbow back', 'Humerus', at(F.upper, H[0][1], H[1][1], H[2][0])),
    mark('inner elbow front', 'Humerus', at(F.upper, H[0][0], H[1][1], H[2][1])),
    mark('outer elbow front', 'Humerus', at(F.upper, H[0][1], H[1][1], H[2][1])),
    mark('elbow point inner', 'Ulna', at(F.fore, U[0][0], U[1][0], U[2][0])),
    mark('elbow point outer', 'Ulna', at(F.fore, U[0][1], U[1][0], U[2][0]))
  ];
}
function design(env, plan, outline, sex, palm) {
  const end = outline.levels.findIndex(t => t >= 1), F = frame(env, plan, palm, { table: outline[sex].fore[end], thumb: outline[sex].thumb });
  const upper = rows(outline, sex, 'upper', 0), fore = rows(outline, sex, 'fore', outline[sex].thumb - F.thumb);
  const like = Math.round((plan.cap.like - outline.levels[0]) / (outline.levels[1] - outline.levels[0])), small = upper.map(() => upper[like].map(r => r * plan.cap.size));
  const cap = ring(F, 'Humerus', F.upper, outline, small, Object.assign({ lid: true }, plan.cap), plan.clear);
  const H = plan.upper.map(spec => ring(F, 'Humerus', F.upper, outline, upper, spec, plan.clear));
  const U = plan.ulna.map(spec => ring(F, 'Ulna', F.fore, outline, fore, spec, plan.clear));
  const low = plan.radius.map(spec => ring(F, 'Radius', F.fore, outline, fore, spec, plan.clear));
  const tip = ring(F, 'Radius', F.fore, outline, fore, Object.assign({ at: (F.last + plan.end.past * MM) / F.fore.length }, plan.end), plan.clear);
  const M = marks(env, F, plan), Rr = [...low, tip], hand = F.wall.map(q => ({ bone: q.bone, p: q.p, hand: q.id }));
  const bends = span(0, -env.range('elbowR').min[0], plan.elbow.step).map(a => ({ elbowR: [-a, 0, 0] }));
  const turns = span(env.range('forearmR').min[0], env.range('forearmR').max[0], plan.turn.step).map(a => ({ forearmR: [a, 0, 0] }));
  const w = env.range('wristR'), wrists = span(w.min[1], w.max[1], plan.wrist.step).flatMap(b => span(w.min[2], w.max[2], plan.wrist.step).map(c => ({ wristR: [0, b, c] })));
  const slice = (a, b) => ({ name: `${a.name} to ${b.name}`, pts: [...a.pts, ...b.pts], poses: [null], own: true });
  const pieces = [
    slice(cap, H[0]), ...H.slice(1).map((r, i) => slice(H[i], r)),
    { name: 'elbow', pts: [...H[H.length - 1].pts, ...M, ...U[0].pts], poses: bends, own: true },
    ...U.slice(1).map((r, i) => slice(U[i], r)),
    { name: 'forearm turn', pts: [...U[U.length - 1].pts, ...Rr[0].pts], poses: turns, own: true },
    ...Rr.slice(1).map((r, i) => slice(Rr[i], r)),
    { name: 'wrist', pts: [...low[low.length - 1].pts, ...tip.pts, ...hand], poses: wrists, own: false }
  ];
  const points = [...cap.pts, ...H.flatMap(r => r.pts), ...M.filter(q => q.bone === 'Humerus'), ...M.filter(q => q.bone === 'Ulna'), ...U.flatMap(r => r.pts), ...Rr.flatMap(r => r.pts)];
  return { F, rings: [cap, ...H, ...U, ...Rr], marks: M, hand, pieces, points };
}
function solid(piece, place) {
  const P = piece.pts.map(place), lid = t => t.every(i => piece.pts[i].hand) || (piece.pts[t[0]].ring && !piece.pts[t[0]].ring.lid && t.every(i => piece.pts[i].ring === piece.pts[t[0]].ring));
  return { piece, P, faces: hull(P.map(p => ({ p }))).tris.map(f => ({ t: f.t, n: f.n, d: f.d, inner: Boolean(lid(f.t)) })) };
}
module.exports = { design, solid, span };
