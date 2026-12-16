'use strict';

const SkeletonFitSpine = (() => {
  const { PARTS, SPINE, REGIONS } = SkeletonFitJointTable;
  const BIG = 0.35, FACING = 0.7, UPPER = 0.5, TIP = 0.1;

  function loops(mesh) {
    const V = mesh.vertices, segs = [], ids = new Map(), parent = [];
    const find = i => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
    const node = (i, j) => { const key = i < j ? i * 1e7 + j : j * 1e7 + i; let n = ids.get(key); if (n === undefined) { n = parent.length; parent.push(n); ids.set(key, n); } return n; };
    for (const face of mesh.faces || []) {
      const hit = [];
      for (let k = 0; k < 3; k++) {
        const i = face[k], j = face[(k + 1) % 3];
        if ((V[i][0] < 0) === (V[j][0] < 0)) continue;
        const p = V[i < j ? i : j], q = V[i < j ? j : i], t = p[0] / (p[0] - q[0]);
        hit.push({ n: node(i, j), at: [p[2] + (q[2] - p[2]) * t, p[1] + (q[1] - p[1]) * t] });
      }
      if (hit.length === 2) { segs.push(hit); parent[find(hit[0].n)] = find(hit[1].n); }
    }
    const groups = new Map();
    for (const [a, b] of segs) { const g = find(a.n); if (!groups.has(g)) groups.set(g, []); groups.get(g).push([a.at, b.at]); }
    const out = [];
    for (const list of groups.values()) {
      let length = 0, z = 0, y = 0;
      for (const [a, b] of list) { const l = Math.hypot(a[0] - b[0], a[1] - b[1]); length += l; z += (a[0] + b[0]) * 0.5 * l; y += (a[1] + b[1]) * 0.5 * l; }
      if (length > 0) out.push({ segs: list, length, centre: [z / length, y / length] });
    }
    return out;
  }
  function front(mesh) {
    const all = loops(mesh);
    if (!all.length) return null;
    const big = Math.max(...all.map(loop => loop.length));
    return all.filter(loop => loop.length > big * BIG).reduce((best, loop) => (loop.centre[0] > best.centre[0] ? loop : best));
  }
  function plate(upper, lower) {
    const c = lower.centre, raw = [upper.centre[0] - c[0], upper.centre[1] - c[1]], size = Math.hypot(raw[0], raw[1]);
    if (!(size > 0)) return null;
    const w = [raw[0] / size, raw[1] / size], rise = p => (p[0] - c[0]) * w[0] + (p[1] - c[1]) * w[1], pick = [];
    let top = -Infinity, total = 0, mz = 0, my = 0;
    for (const [a, b] of lower.segs) top = Math.max(top, rise(a), rise(b));
    for (const [a, b] of lower.segs) {
      const dz = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dz, dy);
      if (!(l > 0)) continue;
      const mid = [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5], n = [-dy / l, dz / l], out = n[0] * (mid[0] - c[0]) + n[1] * (mid[1] - c[1]) < 0 ? -1 : 1;
      if (out * (n[0] * w[0] + n[1] * w[1]) < FACING || rise(mid) < top * UPPER) continue;
      pick.push([a, b, l]); total += l; mz += mid[0] * l; my += mid[1] * l;
    }
    if (pick.length < 2) return null;
    const m = [mz / total, my / total];
    let zz = 0, zy = 0, yy = 0;
    for (const [a, b, l] of pick) for (const p of [a, b]) { const z = p[0] - m[0], y = p[1] - m[1]; zz += z * z * l; zy += z * y * l; yy += y * y * l; }
    const angle = 0.5 * Math.atan2(2 * zy, zz - yy);
    let v = [Math.cos(angle), Math.sin(angle)], u = [-v[1], v[0]];
    if (u[0] * w[0] + u[1] * w[1] < 0) u = [-u[0], -u[1]];
    if (v[0] * u[1] - v[1] * u[0] < 0) v = [-v[0], -v[1]];
    let fore = -Infinity, back = Infinity;
    for (const [a, b] of pick) for (const p of [a, b]) { const s = (p[0] - m[0]) * v[0] + (p[1] - m[1]) * v[1]; if (s > fore) fore = s; if (s < back) back = s; }
    return { m, u, v, mid: (fore + back) * 0.5, depth: fore - back };
  }
  function peg(ring, post) {
    let top = -Infinity, low = Infinity;
    for (const [a, b] of post.segs) { top = Math.max(top, a[1], b[1]); low = Math.min(low, a[1], b[1]); }
    const y = Math.min(ring.centre[1], top - (top - low) * TIP);
    let fore = -Infinity, back = Infinity;
    for (const [a, b] of post.segs) {
      if ((a[1] < y) === (b[1] < y)) continue;
      const z = a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]);
      if (z > fore) fore = z;
      if (z < back) back = z;
    }
    return fore > back ? { point: [0, y, (fore + back) * 0.5], radius: (fore - back) * 0.5 } : null;
  }
  function points(get, round) {
    const out = {}, seen = new Map();
    const loop = name => { if (!seen.has(name)) { const mesh = get(name); seen.set(name, mesh ? front(mesh) : null); } return seen.get(name); };
    for (const id of SPINE) {
      const { upper, lower, centre } = PARTS[id].spine;
      if (!get(upper) || !get(lower)) continue;
      let found = null;
      if (upper === 'Head') {
        const fit = round(get(upper), get(lower));
        if (fit) found = { point: [0, fit.centre[1], fit.centre[2]], bone: upper, radius: fit.radius };
      } else if (!loop(upper) || !loop(lower)) continue;
      else if (centre) {
        const at = plate(loop(upper), loop(lower));
        if (at) {
          const along = at.mid - centre[1] * at.depth, down = centre[0] * at.depth;
          found = { point: [0, at.m[1] + at.v[1] * along - at.u[1] * down, at.m[0] + at.v[0] * along - at.u[0] * down], bone: lower, radius: at.depth * 0.5 };
        }
      } else {
        const at = peg(loop(upper), loop(lower));
        if (at) found = { ...at, bone: lower };
      }
      if (found && found.radius > 0 && found.point.every(Number.isFinite)) out[id] = found;
    }
    return out;
  }

  const members = (body, region) => REGIONS[region].ids.filter(id => SkeletonFitJoints.meta(body, id).type === 'ball');
  const add = list => list.reduce((sum, n) => sum + n, 0);
  function span(body, region, axis) {
    let min = 0, max = 0;
    for (const id of members(body, region)) { const l = SkeletonFitJoints.meta(body, id).limits; min += l.min[axis]; max += l.max[axis]; }
    return [min, max];
  }
  function total(body, region, axis) {
    return add(members(body, region).map(id => SkeletonFitJoints.value(body, id)[axis]));
  }
  function shares(base, left, cap) {
    const parts = base.map(() => 0);
    let open = parts.map((n, i) => i).filter(i => base[i] > 0);
    for (let full; (full = open.filter(i => base[i] * left > cap * add(open.map(j => base[j])))).length;) {
      for (const i of full) { parts[i] = cap; left -= cap; }
      open = open.filter(i => !full.includes(i));
    }
    const whole = add(open.map(i => base[i])), exact = open.map(i => base[i] * left / whole), floor = exact.map(Math.floor);
    const order = exact.map((n, i) => i).sort((p, q) => (exact[q] - floor[q]) - (exact[p] - floor[p]) || p - q);
    for (let i = 0, rest = left - add(floor); i < rest && i < order.length; i++) floor[order[i]]++;
    open.forEach((i, at) => { parts[i] = floor[at]; });
    return parts;
  }
  function setSpan(body, region, axis, side, degrees) {
    const J = SkeletonFitJoints, sign = side === 'min' ? -1 : 1, cap = J.HARD.ball[axis] * 100, size = id => sign * J.meta(body, id).limits[side][axis];
    const all = members(body, region), kept = all.filter(id => size(id) < 0), ids = kept.length < all.length ? all.filter(id => size(id) >= 0) : all;
    const now = ids.map(size), usual = ids.map(id => sign * J.defaultMeta(body, id).limits[side][axis]);
    const plain = add(now) <= 0 || shares(usual, Math.round(add(now) * 100), cap).every((n, i) => Math.abs(n / 100 - now[i]) <= 0.0101);
    const base = plain ? usual : now, goal = Math.round((Math.abs(Number.isFinite(degrees) ? degrees : 0) - (ids === all ? 0 : add(kept.map(size)))) * 100);
    if (!base.some(n => n > 0)) return 0;
    shares(base, goal, cap).forEach((n, i) => J.setLimit(body, ids[i], axis, side, sign * n / 100 || 0));
    return ids.length;
  }
  function resetSpan(body, region) {
    const J = SkeletonFitJoints, ids = members(body, region);
    for (const id of ids) { const usual = J.defaultMeta(body, id).limits; for (let axis = 0; axis < 3; axis++) for (const side of ['min', 'max']) J.setLimit(body, id, axis, side, usual[side][axis]); }
    return ids.length;
  }
  function bend(body, region, axis, degrees) {
    const J = SkeletonFitJoints, ids = members(body, region), limits = ids.map(id => J.meta(body, id).limits);
    const rest = limits.map(l => Math.min(Math.max(0, l.min[axis]), l.max[axis])), start = add(rest), ends = limits.map(l => (degrees < start ? l.min[axis] : l.max[axis]));
    const room = add(ends) - start, share = room ? Math.min(1, Math.max(0, (degrees - start) / room)) : 0;
    ids.forEach((id, i) => { const value = J.value(body, id); value[axis] = rest[i] + share * (ends[i] - rest[i]); J.setValue(body, id, value); });
  }

  return { loops, front, plate, peg, points, members, span, total, bend, setSpan, resetSpan };
})();

if (typeof module !== 'undefined') module.exports = SkeletonFitSpine;
