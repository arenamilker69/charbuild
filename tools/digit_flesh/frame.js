'use strict';
const { sub, add, dot, cross, len, unit, mean } = require('../hand_flesh/chain');
const MM = 0.001, rad = deg => deg * Math.PI / 180;
const coords = (seg, p) => { const r = sub(p, seg.from); return [dot(r, seg.axis), dot(r, seg.side), dot(r, seg.back)]; };
const place = (seg, q) => add(add(add(seg.from, seg.axis, q[0]), seg.side, q[1]), seg.back, q[2]);
function chain(env, digit, tipSkin) {
  const C = digit.joints.map(id => id && env.joint(id + 'R')), n = C.length, last = env.bone(digit.bones[n - 1]);
  if (!C[0]) { const base = env.bone(digit.bones[0]), to = unit(sub(C[1], mean(base))); C[0] = add(C[1], to, -Math.max(...base.map(v => dot(sub(C[1], v), to)))); }
  const way = unit(sub(mean(last), C[n - 1])), reach = Math.max(...last.map(v => dot(sub(v, C[n - 1]), way)));
  const ends = [...C, add(C[n - 1], way, reach + tipSkin)];
  const main = id => { const l = env.range(id + 'R'), span = [0, 1, 2].map(k => l.max[k] - l.min[k]); return { l, k: span.indexOf(Math.max(...span)) }; };
  const moved = (id, k, point, bone) => { const value = [0, 0, 0]; value[k] = 20; const p = env.pose({ [id + 'R']: value })(point, env.named(bone)); env.pose({}); return sub(p, point); };
  const bend = moved(digit.joints[n - 1], main(digit.joints[n - 1]).k, ends[n], digit.bones[n - 1]);
  const segments = digit.bones.map((bone, i) => {
    const axis = unit(sub(ends[i + 1], ends[i])), palm = unit(add(bend, axis, -dot(bend, axis)));
    return { bone, from: ends[i], to: ends[i + 1], axis, palm, back: palm.map(x => -x), side: cross(axis, palm), length: len(sub(ends[i + 1], ends[i])) };
  });
  const turns = digit.joints.map((id, i) => {
    if (!id) return null;
    const { l, k } = main(id), toPalm = dot(moved(id, k, ends[i + 1], digit.bones[i]), segments[i].palm) > 0;
    return { id, k, sign: toPalm ? 1 : -1, flex: toPalm ? l.max[k] : -l.min[k], stretch: toPalm ? -l.min[k] : l.max[k] };
  });
  let past = segments.reduce((s, x) => s + x.length, 0);
  const total = past;
  for (const seg of segments) { seg.tip = past; past -= seg.length; seg.verts = env.bone(seg.bone).map(v => coords(seg, v)); }
  return { name: digit.name, digit, segments, turns, total, free: total - segments[0].length - digit.hidden * segments[1].length };
}
function extent(verts, x0, x1) {
  const out = { top: -Infinity, under: -Infinity, right: -Infinity, left: -Infinity, back: Infinity, any: false };
  for (const [x, y, z] of verts) {
    if (x < x0 || x > x1) continue;
    out.any = true;
    out.top = Math.max(out.top, z); out.under = Math.max(out.under, -z); out.right = Math.max(out.right, y); out.left = Math.max(out.left, -y); out.back = Math.min(out.back, x);
  }
  return out;
}
function turn(env, c, j, angle) {
  const t = c.turns[j], value = [0, 0, 0], seg = c.segments[j], bone = env.named(seg.bone);
  value[t.k] = t.sign * angle;
  const at = env.pose({ [t.id + 'R']: value }), o = at(seg.from, bone), cols = [seg.axis, seg.side, seg.back].map(e => sub(at(add(seg.from, e), bone), o));
  env.pose({});
  return { from: o, axis: cols[0], side: cols[1], back: cols[2] };
}
module.exports = { MM, rad, coords, place, chain, extent, turn, sub, add, dot, cross, len, unit, mean };
