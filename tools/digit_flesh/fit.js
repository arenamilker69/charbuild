'use strict';
const F = require('./frame'), S = require('./shape');
const { hull } = require('../foot_flesh/join');
const { MM, sub, dot } = F;
function near(p, [a, b, c]) {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return Math.hypot(...ap);
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return Math.hypot(...bp);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return Math.hypot(...sub(ap, ab.map(x => x * d1 / (d1 - d3))));
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return Math.hypot(...cp);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return Math.hypot(...sub(ap, ac.map(x => x * d2 / (d2 - d6))));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + d5 - d6); return Math.hypot(...sub(bp, sub(c, b).map(x => x * w))); }
  const n = F.cross(ab, ac);
  return Math.abs(dot(ap, n)) / Math.hypot(...n);
}
function excess(list, v, margin) {
  const out = { skin: -Infinity, face: null, cap: -Infinity, ring: null };
  for (const f of list) {
    const x = dot(f.n, sub(v, f.o));
    if (f.cap) { if (x > out.cap) { out.cap = x; out.ring = f.refs[0].ring; } continue; }
    const value = x > 0 ? x + margin : x > -margin ? margin - near(v, f.tri) : -Infinity;
    if (value > out.skin) { out.skin = value; out.face = f; }
  }
  return out;
}
const inside = (list, v, slack) => list.every(f => dot(f.n, sub(v, f.o)) <= slack);
function frames(env, c, j, angle) {
  const A = c.segments[j - 1], B = F.turn(env, c, j, angle), basis = [A.axis, A.side, A.back], cols = [B.axis, B.side, B.back];
  const M = basis.map(r => cols.map(col => dot(r, col))), t = F.coords(A, B.from), back = n => [0, 1, 2].map(i => M[0][i] * n[0] + M[1][i] * n[1] + M[2][i] * n[2]);
  return { angle, toA: q => M.map((row, i) => dot(row, q) + t[i]), toB: q => back(sub(q, t)), turnB: back };
}
function band(joint, T, hullA, hullB) {
  const A = S.points(joint.A), B = S.points(joint.B).map(T.toA), n = A.length, pts = [...A, ...B];
  const refs = [...A.map((p, k) => ({ ring: joint.A, k, side: 'A' })), ...B.map((p, k) => ({ ring: joint.B, k, side: 'B' }))];
  return hull(pts.map(p => ({ p }))).tris.map(f => {
    const g = F.mean(f.t.map(i => pts[i]));
    return { n: f.n, o: pts[f.t[0]], tri: f.t.map(i => pts[i]), cap: inside(hullA, g, 0.02 * MM) || inside(hullB, T.toB(g), 0.02 * MM), refs: f.t.map(i => refs[i]) };
  });
}
function fit(env, model, margin, report) {
  const DBG = +(process.env.FITDBG || 0);
  const c = model.chain, n = c.segments.length, poses = [], pushes = new Map(), moved = new Map(), ringJoint = new Map(), ahead = new Map();
  for (let j = 1; j < n; j++) {
    const t = c.turns[j], list = [], step = (t.flex + t.stretch) / Math.max(1, Math.ceil((t.flex + t.stretch) / 12.5));
    for (let a = -t.stretch; a < t.flex + 1e-6; a += step) list.push(frames(env, c, j, a));
    poses[j] = list;
    ringJoint.set(model.joints[j].A, j);
    ringJoint.set(model.joints[j].B, j);
  }
  const push = (refs, normal, value, T) => {
    for (const ref of refs) {
      const n3 = ref.side === 'B' && T ? T.turnB(normal) : normal, d = value + 0.05 * MM, target = ref.ring.poly || ref.ring.pts;
      let delta;
      if (ref.ring.poly) {
        const l2 = n3[1] * n3[1] + n3[2] * n3[2];
        if (l2 < 0.06) { if (n3[0] > 0.5) ahead.set(ref.ring.joint, Math.max(ahead.get(ref.ring.joint) || 0, Math.min(1 * MM, d / n3[0]))); continue; }
        delta = [0, d * n3[1] / l2, d * n3[2] / l2];
      } else delta = n3.map(x => x * d);
      const size = Math.hypot(...delta), k = Math.min(1, 1.5 * MM / size), slot = pushes.get(target) || new Map();
      pushes.set(target, slot);
      if (!slot.has(ref.k) || slot.get(ref.k).size < size * k) slot.set(ref.k, { size: size * k, delta: delta.map(x => x * k), poly: !!ref.ring.poly });
    }
  };
  let rounds = 0, left = 0, stuck = 0;
  for (; rounds < 80; rounds++) {
    const skins = model.bones.map(S.skin), hulls = skins.map(s => s.faces);
    pushes.clear();
    ahead.clear();
    left = stuck = 0;
    skins.forEach(s => s.pts.forEach((p, i) => {
      if (s.used.has(i)) return;
      let best = null;
      for (const f of s.faces) { const x = dot(f.n, sub(p, f.o)); if (!best || x > best.x) best = { x, f }; }
      left++;
      if (DBG && rounds < DBG) console.log(`   r${rounds} ${s.name} point ${i} inside by ${(-best.x / MM).toFixed(2)}`);
      push([s.refs[i]], best.f.n, 0.3 * MM - best.x, null);
    }));
    for (let i = 0; i < n; i++) for (const v of c.segments[i].verts) {
      const own = excess(hulls[i], v, margin);
      if (own.cap <= 0) {
        if (own.skin > 0) { left++; if (DBG && rounds < DBG) console.log(`   r${rounds} bone ${i} v ${v.map(x => (x / MM).toFixed(1))} own skin ${(own.skin / MM).toFixed(2)} n ${own.face.n.map(x => x.toFixed(2))} pts ${own.face.refs.map(r => model.bones[i].rings.indexOf(r.ring) + '.' + r.k)}`); push(own.face.refs, own.face.n, own.skin, null); }
        continue;
      }
      const j = ringJoint.get(own.ring);
      if (!j) { left++; stuck++; continue; }
      const mine = j === i + 1;
      for (const T of poses[j]) {
        const vA = mine ? v : T.toA(v), far = excess(hulls[mine ? j : j - 1], mine ? T.toB(v) : vA, margin);
        if (far.cap <= 0 && far.skin <= 0) continue;
        const between = excess(band(model.joints[j], T, hulls[j - 1], hulls[j]), vA, margin);
        if (between.cap <= 1e-9 && between.skin <= 0) continue;
        left++;
        if (DBG && rounds < DBG) console.log(`   r${rounds} bone ${i} v ${v.map(x => (x / MM).toFixed(1))} joint ${j} at ${T.angle.toFixed(0)}: far cap ${(far.cap / MM).toFixed(2)} skin ${(far.skin / MM).toFixed(2)}; band cap ${(between.cap / MM).toFixed(2)} skin ${(between.skin / MM).toFixed(2)} n ${between.face ? between.face.n.map(x => x.toFixed(2)) : ''} pts ${between.face ? between.face.refs.map(r => r.side + r.k) : ''}`);
        if (far.cap <= 0 && (between.cap > 1e-9 || far.skin < between.skin)) push(far.face.refs, far.face.n, far.skin, null);
        else if (between.cap <= 1e-9) push(between.face.refs, between.face.n, between.skin, T);
        else stuck++;
      }
    }
    if (!left) break;
    for (const [joint, more] of ahead) { joint.front += more; joint.moved = (joint.moved || 0) + more; }
    for (const [target, slot] of pushes) for (const [k, p] of slot) {
      if (p.poly) { target[k][0] += p.delta[1]; target[k][1] += p.delta[2]; } else for (let i = 0; i < 3; i++) target[k][i] += p.delta[i];
      const sum = moved.get(target) || new Map();
      moved.set(target, sum);
      sum.set(k, (sum.get(k) || 0) + p.size);
    }
  }
  if (process.env.FITDBG) model.bones.forEach(b => b.rings.forEach((ring, r) => { const m = moved.get(ring.poly || ring.pts); if (m) console.log(`      ${b.name} ring ${r}${ring.poly ? ' lean' : ' free'}: ${[...m].map(([k, x]) => k + ':' + (x / MM).toFixed(1)).join(' ')}`); }));
  if (DBG) model.joints.forEach(j => { if (j && j.moved) console.log(`      joint ${j.j}: top points ${(j.moved / MM).toFixed(1)} mm further on`); });
  const most = Math.max(0, ...[...moved.values()].flatMap(m => [...m.values()]));
  if (report) report(`  ${model.name}: ${rounds} rounds, ${[...moved.values()].reduce((s, m) => s + m.size, 0)} points moved out, at most ${(most / MM).toFixed(1)} mm${left ? `, ${left} bone points still not covered (${stuck} without a face to move)` : ''}`);
  return left;
}
module.exports = { fit };
