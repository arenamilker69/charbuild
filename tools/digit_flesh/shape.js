'use strict';
const F = require('./frame');
const { MM, rad } = F;
const { hull } = require('../foot_flesh/join');
function at(xs, ys, x) {
  if (x <= xs[0]) return ys[0];
  for (let i = 1; i < xs.length; i++) if (x <= xs[i]) return ys[i - 1] + (ys[i] - ys[i - 1]) * (x - xs[i - 1]) / (xs[i] - xs[i - 1]);
  return ys[ys.length - 1];
}
function polygon(count, form, s) {
  const H = s.top + s.under;
  if (count === 8) {
    const hi = s.top - form.topDown * H, lo = -s.under + form.underUp * H;
    return [[form.topWide * s.right, s.top], [s.right, hi], [s.right, lo], [form.underWide * s.right, -s.under], [-form.underWide * s.left, -s.under], [-s.left, lo], [-s.left, hi], [-form.topWide * s.left, s.top]];
  }
  const mid = -s.under + form.sideUp * H;
  return [[form.topWide * s.right, s.top], [s.right, mid], [form.underWide * s.right, -s.under], [-form.underWide * s.left, -s.under], [-s.left, mid], [-form.topWide * s.left, s.top]];
}
function lean(ring) {
  const zs = ring.poly.map(p => p[1]), top = Math.max(...zs), under = -Math.min(...zs), j = ring.joint, c = Math.min(j.share * ring.length, under * j.fold);
  if (j.lift !== undefined) return { top, under, xt: top * j.lift, xu: c };
  const way = Math.atan2(j.front, top);
  return ring.dir < 0 ? { top, under, xt: top * Math.tan(way - rad(j.stretch)), xu: -c } : { top, under, xt: top * Math.tan(way + rad(j.gap)), xu: c };
}
function points(ring) {
  if (ring.pts) return ring.pts;
  const { top, under, xt, xu } = lean(ring);
  return ring.poly.map(([y, z]) => [ring.x0 + xt + (xu - xt) * (top - z) / (top + under), y, z]);
}
function design(env, part, table, chains, c) {
  const d = c.digit, n = c.segments.length, form = part.section, stat = table && table.digits[d.name], cache = new Map();
  const others = part.neighbours.flatMap(([a, b]) => (a === c.name ? [b] : b === c.name ? [a] : [])).map(name => chains.find(x => x.name === name));
  const verts = (seg, bone) => { const key = seg.bone + ' ' + bone; if (!cache.has(key)) cache.set(key, env.bone(bone).map(v => F.coords(seg, v))); return cache.get(key); };
  const size = (i, x, bones, dist, pad, knuckle) => {
    const seg = c.segments[i], all = bones.flatMap(b => verts(seg, b));
    let up = F.extent(all, x - (knuckle ? 3 : 2.5) * MM, x + (knuckle ? knuckle / MM + 3 : 2.5) * MM), wide = F.extent(all, x - 3 * MM, x + 3 * MM), down = F.extent(all, x - 4 * MM, x + 4 * MM);
    if (!up.any) up = wide = down = F.extent(all, x - 8 * MM, x + 8 * MM);
    const s = { top: up.top + part.top * MM, under: down.under + (pad || part.under) * MM, right: wide.right, left: wide.left };
    let half = null;
    if (stat) {
      const f = Math.min(1, dist / c.free);
      half = at(stat.f, stat.width, f) * MM / 2;
      s.under = Math.max(s.under, at(stat.f, stat.depth, f) * MM - s.top);
    }
    for (const [key, sign] of [['right', 1], ['left', -1]]) {
      const bone = s[key];
      let nearest = Infinity;
      for (const o of others) for (const b of o.digit.bones) for (const v of verts(seg, b)) if (Math.abs(v[0] - x) <= 3 * MM) nearest = Math.min(nearest, sign * v[1]);
      const beside = nearest < Infinity && nearest > bone, free = half === null ? bone + (beside ? d.side : d.outer) * MM : Math.max(half, bone + part.beside * MM);
      s[key] = beside ? Math.max(bone + part.cover * MM, Math.min(free, (bone + nearest) / 2 - part.gap * MM)) : free;
    }
    return s;
  };
  const bones = c.segments.map(seg => ({ name: seg.bone, seg, rings: [] })), joints = [];
  const hinge = j => ({ j, flex: c.turns[j].flex, stretch: c.turns[j].stretch, gap: part.apart, fold: part.fold * Math.tan(rad(c.turns[j].flex) / 2), share: part.share });
  const first = c.segments[0], L = first.length, back = Math.min(...first.verts.map(v => v[0])), root = Object.assign(hinge(0), { lift: Math.max(0.1, part.rootLift * Math.tan(rad(c.turns[0].stretch) / 2)) });
  if (d.hidden) {
    const head = F.extent(verts(first, d.base), -3 * MM, 3 * MM), base = F.extent(first.verts, back, back + 0.3 * L), xw = d.hidden * L;
    const sw = size(0, xw, [first.bone], c.free), sb = size(0, back + 3 * MM, [first.bone], c.free), Hw = sw.top + sw.under;
    const top = Math.max(head.any ? head.top + 1 * MM : 0, base.top + part.top * MM), a = top * root.lift, low = -(base.under + (part.cover + 0.5) * MM), xb = back - 1 * MM;
    const T = sign => [a, sign * form.topWide * (sign > 0 ? sb.right : sb.left), top];
    let pts;
    if (part.around === 8) {
      const hi = sign => [part.webTop * L, sign * (sign > 0 ? sw.right : sw.left), sw.top - form.topDown * Hw];
      const lo = sign => [xb, sign * Math.min(sign > 0 ? sb.right : sb.left, (sign > 0 ? base.right : base.left) + part.beside * MM), low];
      const U = sign => [xw, sign * form.underWide * (sign > 0 ? sw.right : sw.left), -sw.under];
      pts = [T(1), hi(1), lo(1), U(1), U(-1), lo(-1), hi(-1), T(-1)];
    } else {
      const S = sign => [xw, sign * (sign > 0 ? sw.right : sw.left), -sw.under + form.sideUp * Hw];
      const U = sign => [xb, sign * form.underWide * (sign > 0 ? sb.right : sb.left), Math.min(low, -sw.under)];
      pts = [T(1), S(1), U(1), U(-1), S(-1), T(-1)];
    }
    bones[0].rings.push({ pts, web: true });
  } else {
    const ring = { poly: polygon(part.around, form, size(0, 0, [d.base, first.bone], c.free)), joint: root, x0: 0, dir: 1, length: L, open: true }, l = lean(ring);
    ring.x0 = Math.min(0, back - 1 * MM - Math.max(l.xt, l.xu));
    bones[0].rings.push(ring);
  }
  for (let j = 1; j < n; j++) {
    const seg = c.segments[j], before = c.segments[j - 1], joint = Object.assign(hinge(j), { front: Math.max(0, ...before.verts.map(v => v[0] - before.length)) + part.front * MM }), poly = polygon(part.around, form, size(j, 0, [before.bone, seg.bone], seg.tip, 0, joint.front));
    joints[j] = joint;
    joint.A = { poly, joint, x0: c.segments[j - 1].length, dir: -1, length: c.segments[j - 1].length, open: true };
    joint.B = { poly, joint, x0: 0, dir: 1, length: seg.length, open: true };
    bones[j - 1].rings.push(joint.A);
    bones[j].rings.push(joint.B);
  }
  const last = c.segments[n - 1], E = last.length, [eT, eS, eU] = part.endRing.map(k => E * (1 - k)), sizes = [eT, eS, eU].map(x => size(n - 1, x, [last.bone], E - x, d.pad));
  const top = sizes[0].top, under = sizes[2].under, wide = sizes[1], z = top - part.endDrop * (top + under), mid = -under + form.sideUp * (top + under);
  bones[n - 1].rings.push({ pts: [[eT, form.topWide * wide.right, top], [eS, wide.right, mid], [eU, form.underWide * wide.right, -under], [eU, -form.underWide * wide.left, -under], [eS, -wide.left, mid], [eT, -form.topWide * wide.left, top]] });
  bones[n - 1].rings.push({ pts: [[E, part.endEdge * wide.right, z], [E, -part.endEdge * wide.left, z]] });
  return { name: c.name, chain: c, part, bones, joints };
}
function skin(bone) {
  const rings = bone.rings.map(points), pts = rings.flat(), refs = bone.rings.flatMap((ring, r) => rings[r].map((p, k) => ({ ring, k, size: rings[r].length })));
  const h = hull(pts.map(p => ({ p }))), faces = h.tris.map(f => ({ t: f.t, n: f.n, o: pts[f.t[0]], tri: f.t.map(i => pts[i]), cap: !!refs[f.t[0]].ring.open && f.t.every(i => refs[i].ring === refs[f.t[0]].ring), refs: f.t.map(i => refs[i]) }));
  return { name: bone.name, seg: bone.seg, pts, refs, faces, used: h.used };
}
function edges(bone) {
  const s = skin(bone), out = new Map(), add = (a, b) => out.set(Math.min(a, b) + ',' + Math.max(a, b), [Math.min(a, b), Math.max(a, b)]);
  const next = (a, b) => { const d = Math.abs(s.refs[a].k - s.refs[b].k); return d === 1 || d === s.refs[a].size - 1; };
  for (const f of s.faces) for (const [a, b] of [[f.t[0], f.t[1]], [f.t[1], f.t[2]], [f.t[2], f.t[0]]]) if (s.refs[a].ring !== s.refs[b].ring || !s.refs[a].ring.open || next(a, b)) add(a, b);
  s.refs.forEach((r, i) => s.refs.forEach((q, j) => { if (i < j && r.ring === q.ring && next(i, j)) add(i, j); }));
  return { pts: s.pts, edges: [...out.values()], loose: s.pts.length - s.used.size };
}
function strip(joint, A, B) {
  const P = points(joint.A).map(q => F.place(A, q)), Q = points(joint.B).map(q => F.place(B, q)), n = P.length, centre = F.mean([...P, ...Q]), out = [];
  for (let k = 0; k < n; k++) {
    const k1 = (k + 1) % n, normal = F.cross(F.sub(P[k1], P[k]), F.sub(Q[k], P[k])), way = F.dot(normal, F.sub(P[k], centre)) < 0 ? -1 : 1;
    out.push([k, k], way * F.dot(normal, F.sub(Q[k1], P[k])) <= 0 ? [k1, k] : [k, k1]);
  }
  return out;
}
module.exports = { design, skin, edges, strip, points, lean, polygon };
