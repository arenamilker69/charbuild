'use strict';
const S = require('../shin_flesh/solid');
const R = require('../shin_flesh/rings');
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const mm = x => x / 1000;
const ease = t => { const s = clamp(t, 0, 1); return s * s * (3 - 2 * s); };
const turn = (a, b) => Math.atan2(a, b) * 180 / Math.PI;
const FAR = 0.3;

function body(env, shin, spec) {
  const K = env.joint('kneeR'), H = env.joint('hipR'), length = H[1] - K[1], hip = env.bone('Pelvis').map(v => v[1]);
  const to = p => [p[0] - K[0], p[1] - K[1], p[2] - K[2]], from = c => [c[0] + K[0], c[1] + K[1], c[2] + K[2]];
  const leg = { length, to, from, bone: env.bone('Femur').map(to), knee: [], lean: 0 };
  return { K, H, length, leg, shin, crotch: Math.min(...hip) - mm(spec.crotch), waist: Math.max(...hip) + mm(spec.waist), level: t => K[1] + t * length };
}
function form(env, B, spec, below, table, sex) {
  const cell = mm(spec.cell), F = B.shin, K = B.K, H = B.H, thigh = table.thigh[sex], hips = table.hips[sex];
  const from = F.from([0, spec.blend[0] * F.length, 0])[1], to = B.level(spec.blend[1]), end = B.level(spec.top);
  const g = S.grid([-mm(spec.wide), K[1] - mm(spec.below), -mm(spec.back)], [mm(spec.over), B.waist + mm(spec.above), mm(spec.front)], cell);
  const solid = S.scan(g, (px, y, z) => {
    const x = -Math.abs(px);
    if (y < end) {
      const dx = x - K[0], dz = z - K[2], far = R.radius(table.thigh, thigh, (y - K[1]) / B.length, turn(dx, dz)) - Math.hypot(dx, dz);
      if (y >= to) { if (far > 0) return true; } else {
        const c = F.to([x, y, z]), level = c[1] / F.length, m = c[0] - F.lean * clamp(level, 0, 1);
        const near = R.radius(below.table, below.rows, level, turn(m, c[2])) - Math.hypot(m, c[2]), w = ease((y - from) / (to - from));
        if ((1 - w) * near + w * far > 0) return true;
      }
    }
    return y >= B.crotch && Math.hypot(x, z - H[2]) < R.radius(table.hips, hips, y - H[1], turn(-x, z - H[2]));
  });
  for (const pad of new Set(Object.values(spec.pads))) {
    const pts = Object.keys(spec.pads).filter(name => spec.pads[name] === pad).flatMap(name => S.skin(env.bone(name), env.faces(name), cell / 2));
    S.join(solid, S.near(g, S.mark(g, [...pts, ...pts.map(p => [-p[0], p[1], p[2]])]), mm(pad)));
  }
  return { at: S.probe(g, S.depth(g, solid, mm(spec.blur))), cell, cells: g.size };
}
function reach(target, from, dir, out) {
  const r = S.reach(target.at, from, dir, FAR, target.cell / 2);
  return r > 0 && r < FAR ? [0, 1, 2].map(k => from[k] + dir[k] * (r + mm(out || 0))) : null;
}
module.exports = { body, form, reach, FAR };
