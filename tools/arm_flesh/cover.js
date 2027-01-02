'use strict';
const R = require('../shin_flesh/rings');
const { motion, MM } = require('./frame');
const { faces, cells, fit, span } = require('./shape');
const { sub, add, mul, dot, unit } = R;
const AROUND = [-1, 0, 1].flatMap(x => [-1, 0, 1].flatMap(y => [-1, 0, 1].map(z => [x, y, z]))).filter(u => u.some(Boolean)).map(unit);

function weights(p, a, b, c) {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return [1, 0, 0];
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return [0, 1, 0];
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return [1 - d1 / (d1 - d3), d1 / (d1 - d3), 0];
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return [0, 0, 1];
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return [1 - d2 / (d2 - d6), 0, d2 / (d2 - d6)];
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + d5 - d6); return [0, 1 - w, w]; }
  return [va / (va + vb + vc), vb / (va + vb + vc), vc / (va + vb + vc)];
}
function bulge(made, least) {
  const seg = made.seg, P = made.pts.map(q => seg.to(q.p)), n = P.length;
  const turn = P.reduce((s, q, i) => s + q[0] * P[(i + 1) % n][2] - P[(i + 1) % n][0] * q[2], 0) < 0 ? -1 : 1;
  for (let pass = 0; pass < 4; pass++) for (let k = 0; k < n; k++) {
    const a = P[(k + n - 1) % n], b = P[k], c = P[(k + 1) % n], d = [c[0] - a[0], c[2] - a[2]], l = Math.hypot(...d) || 1;
    const out = turn * ((b[0] - a[0]) * d[1] - (b[2] - a[2]) * d[0]) / l;
    if (out < least) { b[0] += turn * d[1] / l * (least - out); b[2] -= turn * d[0] / l * (least - out); }
  }
  made.pts.forEach((q, k) => { q.p = seg.from(P[k]); });
}
function stages(env, plan) {
  const bends = span(0, -env.range('elbowR').min[0], plan.elbow.check), far = bends[bends.length - 1], most = Math.max(...plan.turn.hold);
  const list = [...bends.map(a => [a, 0]), ...plan.turn.hold.map(t => [0, t]), ...plan.turn.hold.filter(t => Math.abs(t) === most).flatMap(t => [[far / 2, t], [far, t]])];
  const rest = plan.bones.map(name => env.bone(name));
  const out = list.map(([bend, turn]) => {
    const at = env.pose({ elbowR: [-bend, 0, 0], forearmR: [turn, 0, 0] }), T = Object.fromEntries(plan.bones.map(name => [name, motion(at, name + '_R')]));
    return { T, bones: plan.bones.map((name, i) => rest[i].map(T[name].to)), seen: plan.bones.map((_, i) => new Int32Array(rest[i].length)) };
  });
  env.pose(null);
  return out;
}
function inside(solids, v, gap, first) {
  for (let k = 0; k < solids.length; k++) {
    const at = (k + first) % solids.length;
    if (solids[at].faces.every(f => dot(f.n, v) - f.d + (f.inner ? 0 : gap) <= 1e-9)) return at;
  }
  return -1;
}
function bare(solids, v, gap) {
  let worst = null;
  for (const u of AROUND) {
    const p = add(v, mul(u, gap));
    let least = null;
    for (const s of solids) {
      let most = -Infinity, face = null;
      for (const f of s.faces) { const x = dot(f.n, p) - f.d; if (x > most) { most = x; face = f; } }
      if (most <= 1e-9) { least = null; break; }
      if (!face.inner && (!least || most < least.most)) least = { most, face, s, p };
    }
    if (least && (!worst || least.most > worst.most)) worst = least;
  }
  return worst;
}
function cover(env, model, plan, report) {
  const gap = plan.clear * MM, scenes = stages(env, plan), step = plan.step * MM;
  for (let round = 0; ; round++) {
    const want = new Map();
    let count = 0, worst = 0;
    for (const piece of model.pieces) if (piece.kind === 'turn') piece.tris = faces(piece);
    for (const { T, bones, seen } of scenes) {
      const solids = model.pieces.flatMap(piece => cells(piece, q => T[q.bone].to(q.p)));
      bones.forEach((verts, b) => verts.forEach((v, i) => {
        const home = inside(solids, v, gap, seen[b][i]);
        if (home >= 0) { seen[b][i] = home; return; }
        const hole = bare(solids, v, gap);
        if (!hole) return;
        count++;
        worst = Math.max(worst, hole.most);
        const t = hole.face.t, w = weights(hole.p, hole.s.P[t[0]], hole.s.P[t[1]], hole.s.P[t[2]]);
        const ways = t.map((j, k) => {
          const q = hole.s.pts[j], n = T[q.bone].unturn(hole.face.n);
          if (!q.ring || q.ring.lid) return { q, way: n, pull: w[k] };
          const a = q.ring.seg.along, flat = sub(n, mul(a, dot(n, a))), size = Math.hypot(...flat);
          return { q, way: mul(flat, 1 / (size || 1)), pull: w[k] * size };
        }).filter(x => x.pull > plan.least);
        const all = ways.reduce((sum, x) => sum + x.pull * x.pull, 0);
        for (const x of ways) {
          const size = Math.min(step, (hole.most + 0.05 * MM) * x.pull / all), now = want.get(x.q);
          if (!now || now.size < size) want.set(x.q, { size, way: x.way });
        }
      }));
    }
    if (!count) { fit(model.stub, plan.end.inside * MM); report(`  every bone point has ${plan.clear} mm of flesh over it in ${scenes.length} poses, after ${round} rounds`); return; }
    if (round === plan.rounds || !want.size) throw new Error(`The arm does not cover its bones: ${count} bone points are bare, the worst by ${(worst / MM).toFixed(1)} mm.`);
    for (const [q, push] of want) {
      q.p = add(q.p, mul(push.way, push.size));
      q.moved += push.size;
      if (q.moved > plan.reach * MM) throw new Error(`The arm does not cover its bones: "${q.name}" would have to move more than ${plan.reach} mm.`);
    }
    for (const made of model.rings) if (!made.lid) bulge(made, plan.bulge * MM);
  }
}
module.exports = { cover };
