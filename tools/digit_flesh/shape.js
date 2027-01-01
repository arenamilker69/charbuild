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
  const H = s.top + s.under, R2 = Math.SQRT2, c = s.corner || { tr: 0, tl: 0, ur: 0, ul: 0 };
  const edge = (wide, half, corner, depth) => Math.max(wide * half, Math.min(0.9 * half, R2 * corner - depth));
  const T = sign => [sign * edge(form.topWide, sign > 0 ? s.right : s.left, sign > 0 ? c.tr : c.tl, s.top), s.top];
  const U = sign => [sign * edge(form.underWide, sign > 0 ? s.right : s.left, sign > 0 ? c.ur : c.ul, s.under), -s.under];
  const hi = sign => Math.max(s.top - form.topDown * H, Math.min(s.top - 0.1 * H, R2 * (sign > 0 ? c.tr : c.tl) - (sign > 0 ? s.right : s.left)));
  const lo = sign => Math.min(-s.under + form.underUp * H, Math.max(-s.under + 0.1 * H, (sign > 0 ? s.right : s.left) - R2 * (sign > 0 ? c.ur : c.ul)));
  if (count === 8) return [T(1), [s.right, hi(1)], [s.right, lo(1)], U(1), U(-1), [-s.left, lo(-1)], [-s.left, hi(-1)], T(-1)];
  const mid = sign => Math.max(-s.under + form.sideUp * H, Math.min(s.top - 0.2 * H, R2 * (sign > 0 ? c.tr : c.tl) - (sign > 0 ? s.right : s.left)));
  return [T(1), [s.right, mid(1)], U(1), U(-1), [-s.left, mid(-1)], T(-1)];
}
function lean(ring) {
  const zs = ring.poly.map(p => p[1]), top = Math.max(...zs), under = -Math.min(...zs), j = ring.joint, way = Math.atan2(j.front, top), A = ring.dir < 0;
  if (j.root) {
    const low = Math.atan2(j.front, under);
    return A ? { top, under, xt: top * Math.tan(way - rad(Math.min(j.stretch, j.root.stretch))), xu: under * Math.tan(low - rad(Math.min(j.flex, j.root.flex))) } : { top, under, xt: top * Math.tan(way + rad(j.gap)), xu: Math.max(under * Math.tan(low + rad(j.gap)), j.web || 0) };
  }
  const c = Math.min(j.share * ring.length, under * j.fold);
  return { top, under, xt: top * Math.tan(A ? way - rad(j.stretch) : way + rad(j.gap)), xu: A ? -c : c };
}
function points(ring) {
  if (ring.pts) return ring.pts;
  const { top, under, xt, xu } = lean(ring), n = ring.poly.length;
  const more = ([x, y, z]) => { const k = 1 + (ring.spare || 0) / (Math.hypot(y, z) || 1); return [x, y * k, z * k]; };
  if (ring.via) return ring.poly.map(([y, z], k) => ring.via(more([k === 0 || k === n - 1 ? xt : k === n / 2 - 1 || k === n / 2 ? xu : ring.joint.front, y * ring.joint.root.swell, z * ring.joint.root.swell + (ring.lift[k] || 0)])));
  return ring.poly.map(([y, z], k) => { const q = more([ring.x0 + xt + (xu - xt) * ((top - z) / (top + under)) ** (ring.joint.root ? ring.joint.root.bow : 1), y, z]); if (ring.level && ring.level[k]) q[2] += ring.level[k]; return q; });
}
function design(env, part, table, chains, c, kept) {
  const d = c.digit, n = c.segments.length, form = part.section, stat = table && table.digits[d.name], cache = new Map();
  const others = part.neighbours.flatMap(([a, b]) => (a === c.name ? [b] : b === c.name ? [a] : [])).map(name => chains.find(x => x.name === name));
  const verts = (seg, bone) => { const key = seg.bone + ' ' + bone; if (!cache.has(key)) cache.set(key, env.bone(bone).map(v => F.coords(seg, v))); return cache.get(key); };
  const size = (i, x, bones, dist, pad, knuckle, gap = part.gap, reach = 0) => {
    const seg = c.segments[i], all = bones.flatMap(b => verts(seg, b));
    let up = F.extent(all, x - (knuckle ? 3 : 2.5) * MM, x + (knuckle ? knuckle / MM + 3 : 2.5) * MM), wide = F.extent(all, x - 3 * MM, x + reach + 3 * MM), down = F.extent(all, x - 4 * MM, x + 4 * MM);
    if (!up.any) up = wide = down = F.extent(all, x - 8 * MM, x + 8 * MM);
    const s = { top: up.top + part.top * MM, under: down.under + (pad || part.under) * MM, right: wide.right, left: wide.left, corner: { tr: 0, tl: 0, ur: 0, ul: 0 } };
    for (const [vx, y, z] of all) {
      if (vx < x - 3 * MM || vx > x + (knuckle ? knuckle / MM + 3 : 3) * MM) continue;
      const k = s.corner, r = Math.SQRT1_2, m = part.cover * MM;
      k.tr = Math.max(k.tr, (y + z) * r + m); k.tl = Math.max(k.tl, (z - y) * r + m); k.ur = Math.max(k.ur, (y - z) * r + m); k.ul = Math.max(k.ul, (-y - z) * r + m);
    }
    let half = null;
    if (stat) {
      const f = Math.min(1, dist / c.free);
      half = at(stat.f, stat.width, f) * MM / 2;
      s.under = Math.max(s.under, at(stat.f, stat.depth, f) * MM - s.top);
    }
    for (const [key, sign] of [['right', 1], ['left', -1]]) {
      const bone = s[key], here = x0 => (reach ? Math.max(0, ...all.filter(v => Math.abs(v[0] - x0) <= 3 * MM).map(v => sign * v[1])) : bone);
      let middle = Infinity;
      for (const o of others) for (const b of o.digit.bones) for (const v of verts(seg, b)) {
        if (v[0] < x - 3 * MM || v[0] > x + reach + 3 * MM) continue;
        const own = here(v[0]);
        if (sign * v[1] > own) middle = Math.min(middle, (own + sign * v[1]) / 2);
      }
      const beside = middle < Infinity, free = half === null ? bone + (beside ? d.side : d.outer) * MM : Math.max(half, bone + part.beside * MM);
      s[key] = beside ? Math.max(bone + part.cover * MM, Math.min(free, middle - gap * MM)) : free;
    }
    return s;
  };
  const bones = c.segments.map(seg => ({ name: seg.bone, seg, rings: [] })), joints = [], first = c.segments[0];
  const hinge = j => ({ j, flex: c.turns[j].flex, stretch: c.turns[j].stretch, gap: part.apart, fold: part.fold * Math.tan(rad(c.turns[j].flex) / 2), share: part.share });
  if (d.ball) {
    const back = Math.min(...first.verts.map(v => v[0])), s = size(0, back + 3 * MM, [first.bone], c.free);
    for (const key of ['top', 'under', 'right', 'left']) s[key] += d.ball[key] * MM;
    bones[0].rings.push({ pts: polygon(part.around, form, s).map(([y, z]) => [back - (part.cover + 0.5) * MM, y, z]) });
  } else {
    bones[0].rings.push({ pts: kept(first).filter(q => q[0] < part.keep * first.length), fixed: true });
    first.verts = first.verts.filter(v => v[0] > part.keep * first.length);
  }
  for (let j = 1; j < n; j++) {
    const seg = c.segments[j], before = c.segments[j - 1], root = j === 1, web = root && d.hidden > 0;
    const joint = Object.assign(hinge(j), { front: Math.max(0, ...before.verts.map(v => v[0] - before.length)) + part.front * MM });
    if (root) joint.root = part.root;
    if (web) joint.web = d.hidden * seg.length;
    const poly = polygon(part.around, web ? Object.assign({}, form, part.rootSection) : form, size(j, 0, [before.bone, seg.bone], seg.tip, 0, joint.front, web ? part.rootGap : part.gap, web ? joint.web : 0));
    const turned = (from, to) => v => { const w = F.add(F.add(from.axis.map(x => x * v[0]), from.side, v[1]), from.back, v[2]); return [F.dot(w, to.axis), F.dot(w, to.side), F.dot(w, to.back)]; };
    joints[j] = joint;
    joint.A = root ? { poly, joint, dir: -1, lift: [], via: q => F.coords(before, F.place(seg, q)), back: turned(before, seg) } : { poly, joint, x0: before.length, dir: -1, length: before.length, open: true };
    joint.B = { poly: web && part.rootOwn ? poly.map(q => q.slice()) : poly, joint, x0: 0, dir: 1, length: seg.length, open: true };
    bones[j - 1].rings.push(joint.A);
    bones[j].rings.push(joint.B);
  }
  const last = c.segments[n - 1], E = last.length, [eT, eS, eU] = part.endRing.map(k => E * (1 - k)), sizes = [eT, eS, eU].map(x => size(n - 1, x, [last.bone], E - x, d.pad));
  const before = joints[n - 1] ? joints[n - 1].A.poly.map(q => q[0]) : [0], wide = { right: Math.max(sizes[1].right, part.endWide * Math.max(...before)), left: Math.max(sizes[1].left, -part.endWide * Math.min(...before)) };
  const top = sizes[0].top, under = sizes[2].under, z = top - part.endDrop * (top + under), mid = -under + form.sideUp * (top + under);
  bones[n - 1].rings.push({ pts: [[eT, form.topWide * wide.right, top], [eS, wide.right, mid], [eU, form.underWide * wide.right, -under], [eU, -form.underWide * wide.left, -under], [eS, -wide.left, mid], [eT, -form.topWide * wide.left, top]] });
  bones[n - 1].rings.push({ pts: [[E, part.endEdge * wide.right, z], [E, -part.endEdge * wide.left, z]] });
  return { name: c.name, chain: c, part, bones, joints };
}
function level(models, part) {
  const n = part.around, under = [n / 2 - 1, n / 2], at = new Map(models.map(m => [m.name, points(m.joints[1].B).map(q => F.place(m.bones[1].seg, q))]));
  for (const pair of part.neighbours) {
    const [P, Q] = pair.map(name => models.find(m => m.name === name)), [p, q] = [P, Q].map(m => m.bones[1].seg);
    const up = F.unit(F.add(p.back, q.back)), side = F.cross(F.unit(F.add(p.axis, q.axis)), up), middle = m => F.mean(under.map(k => at.get(m.name)[k]));
    const facing = (m, other) => { const pts = at.get(m.name), to = middle(other), [a, b] = under; return F.len(F.sub(pts[a], to)) < F.len(F.sub(pts[b], to)) ? { m, k: a, inner: pts[a], outer: pts[b] } : { m, k: b, inner: pts[b], outer: pts[a] }; };
    const [L, R] = [facing(P, Q), facing(Q, P)], [high, low] = F.dot(L.inner, up) > F.dot(R.inner, up) ? [L, R] : [R, L];
    const d = F.sub(low.inner, high.outer), line = F.add(high.outer, d, F.dot(F.sub(high.inner, high.outer), side) / F.dot(d, side)), drop = F.dot(F.sub(high.inner, line), up);
    if (drop <= 0) continue;
    const ring = high.m.joints[1].B;
    ring.level = ring.level || [];
    ring.level[high.k] = (ring.level[high.k] || 0) - part.level * drop / F.dot(high.m.bones[1].seg.back, up);
  }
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
  s.refs.forEach((r, i) => s.refs.forEach((q, j) => { if (i < j && r.ring === q.ring && !r.ring.fixed && next(i, j)) add(i, j); }));
  return { pts: s.pts, edges: [...out.values()], loose: s.pts.length - s.used.size };
}
function strip(joint, A, B) {
  const P = points(joint.A).map(q => F.place(A, q)), Q = points(joint.B).map(q => F.place(B, q)), n = P.length, centre = F.mean([...P, ...Q]), out = [];
  for (let k = 0; k < n; k++) {
    const k1 = (k + 1) % n, normal = F.cross(F.sub(P[k1], P[k]), F.sub(Q[k], P[k])), way = F.dot(normal, F.sub(P[k], centre)) < 0 ? -1 : 1;
    const bulge = way * F.dot(normal, F.sub(Q[k1], P[k])), both = joint.root && Math.abs(bulge) > 0.05 * MM * F.len(normal);
    out.push([k, k]);
    if (both || bulge <= 0) out.push([k1, k]);
    if (both || bulge > 0) out.push([k, k1]);
  }
  return out;
}
module.exports = { design, level, skin, edges, strip, points, lean, polygon };
