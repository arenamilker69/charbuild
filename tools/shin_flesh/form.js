'use strict';
const S = require('./solid');
const R = require('./rings');
const { hull } = require('../foot_flesh/join');
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const mm = x => x / 1000;

function shape(points) {
  const h = hull(points.map(p => ({ p })));
  const edge = k => [Math.min(...points.map(c => c[k])), Math.max(...points.map(c => c[k]))];
  return { tris: h.tris, pts: h.pts, box: [0, 1, 2].map(edge), holds: (m, u, f, pad) => h.tris.every(t => t.n[0] * m + t.n[1] * u + t.n[2] * f - t.d <= pad) };
}
function fits(g, s, pad, test) {
  return S.scan(g, (m, u, f) => s.holds(m, u, f, pad) && (!test || test(m, u, f)), s.box.map(b => b[0] - pad), s.box.map(b => b[1] + pad));
}
function form(F, env, spec, table, rows, wraps) {
  const cell = mm(spec.cell), verts = name => env.bone(name).map(F.to), heelSpec = spec.heel, look = spec.table, low = table.levels[0];
  const sole = Math.min(...wraps[heelSpec.wrap].map(c => c[1])), top = mm(spec.top), ahead = mm(spec.ahead);
  const balls = spec.fill.map(f => mm(f.ball)), wide = Math.max(...balls) + 2 * cell, slim = Math.min(...balls) + 2 * cell;
  const padded = Object.keys(spec.pads).map(name => ({ pad: mm(spec.pads[name]), verts: verts(name), faces: env.faces(name) }));
  const held = [...Object.values(wraps).flat(), ...padded.flatMap(b => b.verts)].filter(c => c[1] > sole - cell && c[1] < top && c[2] < ahead);
  const span = Math.max(...table.levels.map((level, i) => (level * F.length < top ? Math.max(...rows[i]) : 0))) / 1000 + Math.abs(F.lean);
  const edge = (k, sign) => sign * Math.max(span, ...held.map(c => sign * c[k]));
  const g = S.grid([edge(0, -1) - wide, sole - slim, edge(2, -1) - wide], [edge(0, 1) + wide, top, ahead], cell);
  const polar = (m, u, f) => { const level = u / F.length, x = m - F.lean * clamp(level, 0, 1), deg = Math.atan2(x, f) * 180 / Math.PI; return [level, Math.abs(deg), Math.hypot(x, f) < R.radius(table, rows, level, deg)]; };
  const floor = off => low + (look.above - low) * clamp((look.outside - off) / (look.outside - look.inside), 0, 1);
  const solid = S.scan(g, (m, u, f) => { const [level, off, within] = polar(m, u, f); return within && level >= floor(off); });
  for (const pad of new Set(padded.map(b => b.pad))) S.join(solid, S.near(g, S.mark(g, padded.filter(b => b.pad === pad).flatMap(b => S.skin(b.verts, b.faces, cell / 2))), pad));
  for (const name of spec.wraps) S.join(solid, fits(g, shape(wraps[name]), 0));
  const bone = shape(verts(heelSpec.bone)), round = mm(heelSpec.round), back = bone.box[2][0], lap = low + round / F.length;
  S.join(solid, fits(g, shape(wraps[heelSpec.wrap]), 0, (m, u, f) => f > back + 2 * round));
  const block = S.scan(g, (m, u, f) => {
    if (u <= sole) return false;
    if (bone.holds(m, u, f, mm(heelSpec.pad))) return true;
    const [level, off, within] = polar(m, u, f);
    return within && level < lap && off >= look.outside;
  });
  S.join(solid, S.open(g, block, round));
  for (const fill of spec.fill) {
    const from = fill.above === undefined ? sole : mm(fill.above), more = S.close(g, solid, mm(fill.ball)), high = S.scan(g, (m, u) => u > from);
    for (let i = 0; i < more.length; i++) if (more[i] && high[i]) solid[i] = 1;
  }
  return { at: S.probe(g, S.depth(g, solid, mm(spec.blur))), cell, sole, cells: g.size };
}
module.exports = { form, shape };
