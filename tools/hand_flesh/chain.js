'use strict';
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = v => Math.hypot(v[0], v[1], v[2]);
const unit = v => { const l = len(v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const mean = list => list.reduce((s, p) => add(s, p), [0, 0, 0]).map(x => x / list.length);
const DIGITS = [
  { name: 'thumb', bones: ['HandMeta1', 'HandProxP1', 'HandDistP1'], joints: ['thumbCmc', 'thumbMcp', 'thumbIp'], hidden: 1 },
  { name: 'index', bones: ['HandProxP2', 'HandMidP2', 'HandDistP2'], joints: ['indexMcp', 'indexPip', 'indexDip'], hidden: 0.5 },
  { name: 'middle', bones: ['HandProxP3', 'HandMidP3', 'HandDistP3'], joints: ['middleMcp', 'middlePip', 'middleDip'], hidden: 0.5 },
  { name: 'ring', bones: ['HandProxP4', 'HandMidP4', 'HandDistP4'], joints: ['ringMcp', 'ringPip', 'ringDip'], hidden: 0.5 },
  { name: 'little', bones: ['HandProxP5', 'HandMidP5', 'HandDistP5'], joints: ['littleMcp', 'littlePip', 'littleDip'], hidden: 0.5 }
];
const PALM = ['HandScaphoid', 'HandLuna', 'HandTriquetrum', 'HandPisiform', 'HandTrapezium', 'HandTrapezoideum', 'HandCapitatum', 'HandHamata', 'HandMeta2', 'HandMeta3', 'HandMeta4', 'HandMeta5'];

function chains(env, skin) {
  return DIGITS.map(digit => {
    const J = digit.joints.map(id => env.joint(id + 'R')), last = env.bone(digit.bones[2]);
    const way = unit(sub(mean(last), J[2])), reach = Math.max(...last.map(v => dot(sub(v, J[2]), way)));
    const ends = [...J, add(J[2], way, reach)], flex = digit.joints[2] + 'R', at = env.pose({ [flex]: env.range(flex).max.map((x, i) => (i ? 0 : 20)) });
    const moved = at(ends[3], env.named(digit.bones[2]));
    env.pose({});
    const segments = digit.bones.map((bone, i) => {
      const axis = unit(sub(ends[i + 1], ends[i])), bend = sub(moved, ends[3]), palm = unit(add(bend, axis, -dot(bend, axis)));
      return { bone, from: ends[i], axis, length: len(sub(ends[i + 1], ends[i])), palm, side: cross(axis, palm) };
    });
    const total = segments.reduce((s, x) => s + x.length, 0);
    let past = skin + total;
    for (const seg of segments) { seg.tip = past; past -= seg.length; }
    return { name: digit.name, hidden: digit.hidden, segments, free: skin + total - digit.hidden * segments[0].length, total: skin + total };
  });
}
module.exports = { DIGITS, PALM, chains, sub, add, dot, cross, len, unit, mean };
