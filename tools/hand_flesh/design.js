'use strict';
const { hull } = require('../foot_flesh/join');
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, k) => a.map(x => x * k);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = v => mul(v, 1 / (Math.hypot(...v) || 1)), mean = list => mul(list.reduce(add, [0, 0, 0]), 1 / list.length);
const perp = (v, a) => sub(v, mul(a, dot(v, a))), RAD = Math.PI / 180;

function frames(env, plan) {
  const out = {}, joint = id => env.joint(id + 'R');
  for (const digit of plan.digits) digit.bones.forEach((bone, i) => {
    const o = joint(digit.joints[i]), centre = mean(env.bone(bone));
    out[bone] = { o, centre, a: unit(i + 1 < digit.bones.length ? sub(joint(digit.joints[i + 1]), o) : sub(centre, o)) };
  });
  for (const digit of plan.digits) digit.bones.forEach((bone, i) => {
    const k = digit.bend[i] ? i : i + 1, from = out[digit.bones[k]], at = env.pose({ [digit.joints[k] + 'R']: digit.bend[k] }), f = out[bone];
    f.n = unit(perp(sub(at(from.centre, env.named(digit.bones[k])), from.centre), f.a));
    f.s = cross(f.a, f.n);
  });
  env.pose({});
  const fingers = plan.digits.filter(digit => !digit.thumb).map(digit => out[digit.bones[0]]), wrist = joint(plan.wrist);
  const n = unit(mean(fingers.map(f => f.n))), a = unit(perp(sub(joint(plan.axis), wrist), n)), side = cross(a, n);
  const s = dot(side, sub(fingers[0].o, fingers[fingers.length - 1].o)) > 0 ? side : mul(side, -1);
  out.palm = { o: wrist, a, n, s };
  for (const digit of plan.digits) for (const bone of digit.bones) if (dot(out[bone].s, digit.thumb ? n : s) < 0) out[bone].s = mul(out[bone].s, -1);
  return out;
}
function polygon(planes) {
  return planes.map((p, i) => {
    const q = planes[(i + 1) % planes.length], det = p.d[0] * q.d[1] - p.d[1] * q.d[0];
    return [(p.h * q.d[1] - q.h * p.d[1]) / det, (q.h * p.d[0] - p.h * q.d[0]) / det];
  });
}
function ring(frame, verts, faces, opt, grow, cut) {
  const flat = verts.map(v => sub(v, frame.o)).map(r => [dot(r, frame.s), dot(r, frame.n)]);
  return polygon(faces.map(([angle, pad]) => {
    const d = [Math.cos(angle * RAD), Math.sin(angle * RAD)], less = cut ? (d[0] > 0.5 ? cut[0] : d[0] < -0.5 ? cut[1] : 0) : 0;
    return { d, h: Math.max(...flat.map(r => r[0] * d[0] + r[1] * d[1])) + (Math.max(opt.cover, pad * opt.scale - less) + grow) / 1000 };
  }));
}
function outside(points, verts) {
  const h = hull(points.map(p => ({ p })));
  let worst = -Infinity;
  for (const v of verts) worst = Math.max(worst, Math.max(...h.tris.map(f => dot(f.n, v) - f.d)));
  return worst;
}
function apart(A, B) {
  const ha = hull(A.map(p => ({ p }))), hb = hull(B.map(p => ({ p }))), axes = [...ha.tris.map(f => f.n), ...hb.tris.map(f => mul(f.n, -1))];
  const edges = h => h.tris.flatMap(f => [0, 1, 2].map(i => sub(h.pts[f.t[(i + 1) % 3]].p, h.pts[f.t[i]].p)));
  for (const e of edges(ha)) for (const g of edges(hb)) { const n = cross(e, g), l = Math.hypot(...n); if (l > 1e-12) axes.push(mul(n, 1 / l), mul(n, -1 / l)); }
  return Math.max(...axes.map(n => Math.min(...B.map(p => dot(p, n))) - Math.max(...A.map(p => dot(p, n)))));
}
function solid(bones, frame, spec, opt, cut) {
  const all = Object.entries(bones).flatMap(([bone, list]) => list.map(v => ({ bone, v, t: dot(sub(v, frame.o), frame.a) }))), verts = all.map(q => q.v);
  const t0 = Math.min(...all.map(q => q.t)), length = Math.max(...all.map(q => q.t)) - t0;
  const slab = r => all.filter(q => (!r.of || r.of.includes(q.bone)) && q.t >= t0 + r.from * length - 1e-9 && q.t <= t0 + r.to * length + 1e-9).map(q => q.v);
  const build = grow => spec.rings.map((r, k) => {
    let flat = ring(frame, slab(r), r.faces, opt, grow, spec.web && !k ? null : cut);
    if (r.shrink) {
      const back = Math.min(...flat.map(p => p[1])), mid = flat.reduce((sum, p) => sum + p[0], 0) / flat.length;
      flat = flat.map(p => [mid + (p[0] - mid) * r.shrink[0], back + (p[1] - back) * r.shrink[1]]);
    }
    const t = t0 + r.at * length + r.out / 1000;
    return flat.map(xy => add(add(frame.o, mul(frame.a, t)), add(mul(frame.s, xy[0]), mul(frame.n, xy[1]))));
  });
  let grow = 0, rings = build(0);
  for (let n = 0; n < 20; n++) {
    const short = outside(rings.flat(), verts) * 1000 + opt.cover;
    if (short <= 0) break;
    grow += Math.max(0.2, short);
    rings = build(grow);
  }
  const free = spec.web ? [...rings.slice(1).flat(), ...rings[1].map((p, i) => mul(add(p, rings[0][i]), 0.5))] : rings.flat();
  return { rings, grow, free };
}
function design(env, plan, sex) {
  const F = frames(env, plan), opt = { cover: plan.cover, scale: (plan.scale || {})[sex] || 1 }, points = [], notes = [];
  const push = (bone, p) => points.push({ id: points.length + 1, bone: env.named(bone), local: env.local(env.named(bone), p) });
  const palm = solid(Object.fromEntries(plan.palm.map(bone => [bone, env.bone(bone)])), F.palm, plan.solids.palm, opt);
  palm.rings.forEach((points3, k) => points3.forEach((p, i) => push(plan.solids.palm.rings[k].bones[i < points3.length / 2 ? 0 : 1], p)));
  if (palm.grow) notes.push(`palm grown ${palm.grow.toFixed(1)}`);
  const specOf = bone => plan.solids[bone] || plan.solids[bone.replace(/\d$/, '')], cuts = {}, made = {};
  const make = bone => { made[bone] = solid({ [bone]: env.bone(bone) }, F[bone], specOf(bone), opt, cuts[bone]); };
  for (const digit of plan.digits) for (const bone of digit.bones) { cuts[bone] = [0, 0]; make(bone); }
  const fingers = plan.digits.filter(digit => !digit.thumb), pairs = [];
  for (let i = 0; i + 1 < fingers.length; i++) for (const a of fingers[i].bones) for (const b of fingers[i + 1].bones) pairs.push([a, b]);
  const room = (a, b) => apart(made[a].free, made[b].free) * 1000;
  for (let round = 0; round < 12; round++) {
    let changed = false;
    for (const [a, b] of pairs) {
      const free = room(a, b);
      if (free >= plan.gap - 0.02) continue;
      const less = (plan.gap - free) / 2 + 0.05, before = [cuts[a][1], cuts[b][0]];
      cuts[a][1] = Math.min(cuts[a][1] + less, plan.most);
      cuts[b][0] = Math.min(cuts[b][0] + less, plan.most);
      if (cuts[a][1] !== before[0] || cuts[b][0] !== before[1]) { changed = true; make(a); make(b); }
    }
    if (!changed) break;
  }
  for (const [a, b] of pairs) { const free = room(a, b); if (free < plan.gap - 0.05) notes.push(`${a.slice(4)} and ${b.slice(4)} ${free.toFixed(1)} mm apart`); }
  const flanks = [];
  for (const digit of plan.digits) for (const bone of digit.bones) {
    const first = points.length + 1, all = made[bone].rings.flat(), ringOf = made[bone].rings.flatMap((list, k) => list.map(() => k));
    for (const p of all) push(bone, p);
    for (const f of hull(all.map(p => ({ p }))).tris) if (new Set(f.t.map(i => ringOf[i])).size > 1) flanks.push(f.t.map(i => first + i));
    if (made[bone].grow) notes.push(`${bone.slice(4)} grown ${made[bone].grow.toFixed(1)}`);
    if (cuts[bone][0] || cuts[bone][1]) notes.push(`${bone.slice(4)} sides cut ${cuts[bone].map(x => x.toFixed(1)).join(' and ')}`);
  }
  return { store: { nextId: points.length + 1, points, edges: [] }, flanks, notes };
}
module.exports = { design, frames };
