'use strict';

const SkeletonFitJointsView = (() => {
  const P = SkeletonFitPose, J = SkeletonFitJoints;
  const GREEN = [0.13, 0.72, 0.33], RED = [0.88, 0.20, 0.22], YELLOW = [1, 0.80, 0.06], AXIS = [0.18, 0.26, 0.36];
  const D2R = Math.PI / 180, STEP = 6;
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const along = (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
  const faded = color => color.map(n => n * 0.5 + 0.42);
  const unitAxis = i => { const e = [0, 0, 0]; e[i] = 1; return e; };

  function perpendicular(axis, hint) {
    let v = hint ? along(hint, axis, -dot(hint, axis)) : [0, 0, 0];
    if (Math.hypot(v[0], v[1], v[2]) < 1e-5) {
      const least = [0, 1, 2].reduce((best, k) => (Math.abs(axis[k]) < Math.abs(axis[best]) ? k : best), 0);
      const e = unitAxis(least);
      v = along(e, axis, -dot(e, axis));
    }
    return P.unit(v);
  }
  function builder() {
    const groups = { fill: [], solid: [], line: [] };
    const push = (list, color, points) => { for (const p of points) list.push(p[0], p[1], p[2], color[0], color[1], color[2]); };
    return {
      tri: (color, a, b, c) => push(groups.fill, color, [a, b, c]),
      solid: (color, a, b, c) => push(groups.solid, color, [a, b, c]),
      seg: (color, a, b) => push(groups.line, color, [a, b]),
      done() {
        const all = groups.fill.concat(groups.solid, groups.line), count = all.length / 6;
        const positions = new Float32Array(count * 3), colors = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) { positions[i * 3 + k] = all[i * 6 + k]; colors[i * 3 + k] = all[i * 6 + 3 + k]; }
        return { positions, colors, count, fill: groups.fill.length / 6, solid: groups.solid.length / 6, line: groups.line.length / 6 };
      }
    };
  }
  function bead(b, color, center, r) {
    const tips = [0, 1, 2].map(i => [along(center, unitAxis(i), r), along(center, unitAxis(i), -r)]);
    for (const x of tips[0]) for (const y of tips[1]) for (const z of tips[2]) b.solid(color, x, y, z);
  }
  function arc(b, at, from, to, color, filled, origin) {
    const steps = Math.max(1, Math.ceil(Math.abs(to - from) / STEP));
    let prev = at(from);
    for (let k = 1; k <= steps; k++) {
      const next = at(from + (to - from) * k / steps);
      if (filled) b.tri(color, origin, prev, next);
      b.seg(color, prev, next);
      prev = next;
    }
  }
  function ring(b, origin, u, w, radius, lo, hi, current, strong) {
    const at = (deg, r = radius) => {
      const c = Math.cos(deg * D2R) * r, s = Math.sin(deg * D2R) * r;
      return [origin[0] + u[0] * c + w[0] * s, origin[1] + u[1] * c + w[1] * s, origin[2] + u[2] * c + w[2] * s];
    };
    const green = strong ? GREEN : faded(GREEN), red = strong ? RED : faded(RED), yellow = strong ? YELLOW : faded(YELLOW);
    const span = Math.min(360, Math.max(0, hi - lo));
    if (span > 0) arc(b, at, lo, lo + span, green, strong, origin);
    if (span < 360) arc(b, at, lo + span, lo + 360, red, strong, origin);
    if (span < 360) { b.seg(green, origin, at(lo)); b.seg(green, origin, at(hi)); }
    const tip = at(current, radius * 1.14);
    b.seg(yellow, origin, tip);
    if (!strong) return;
    b.solid(yellow, origin, at(current - 5, radius * 0.6), tip);
    b.solid(yellow, origin, tip, at(current + 5, radius * 0.6));
    bead(b, yellow, tip, radius * 0.075);
  }
  function limb(body, id) {
    const pivot = body.pivots && body.pivots[id], names = P.movedBones(body, id);
    if (!pivot || !names.length) return { dir: null, reach: 0 };
    const sum = [0, 0, 0];
    let n = 0;
    for (const name of names) {
      const box = body.partBounds.get(name);
      if (!box) continue;
      for (let i = 0; i < 3; i++) sum[i] += box.center[i];
      n++;
    }
    if (!n) return { dir: null, reach: 0 };
    const dir = sum.map((v, i) => v / n - pivot[i]);
    return { dir, reach: Math.hypot(dir[0], dir[1], dir[2]) };
  }
  function ribbon(b, color, from, to, p, q, half) {
    for (const side of [p, q]) {
      const a = along(from, side, half), c = along(from, side, -half), d = along(to, side, half), e = along(to, side, -half);
      b.tri(color, a, c, d); b.tri(color, c, e, d);
      b.seg(color, a, d); b.seg(color, c, e);
    }
  }

  function rail(b, origin, n, p, q, half, lo, hi, now, strong, from = lo, to = hi) {
    const red = strong ? RED : faded(RED), green = strong ? GREEN : faded(GREEN), yellow = strong ? YELLOW : faded(YELLOW), extra = Math.max(half * 2.6, (to - from) * 0.3);
    ribbon(b, red, along(origin, n, from - extra), along(origin, n, lo), p, q, half);
    ribbon(b, green, along(origin, n, lo), along(origin, n, hi), p, q, half);
    ribbon(b, red, along(origin, n, hi), along(origin, n, to + extra), p, q, half);
    const at = along(origin, n, now);
    for (const side of [p, q]) b.seg(yellow, along(at, side, -half * 3.2), along(at, side, half * 3.2));
    if (strong) bead(b, yellow, at, half * 2.2);
  }

  function rangeOverlay(body, id, focus = 0) {
    const m = J.meta(body, id);
    if (!m || !body.pivots || !body.pivots[id]) return null;
    const frame = P.jointFrame(body, id), origin = frame.origin, F = frame.m;
    const scale = (body.height || 1.72) / 1.72, hint = limb(body, id);
    const radius = Math.max(0.018, Math.min(0.12, hint.reach * 0.6 || 0.05)) * scale;
    const own = hint.dir ? P.mulVec(P.transpose(F), P.mulVec(frame.xf.m, hint.dir)) : null;
    const value = J.value(body, id), b = builder();
    if (m.type === 'hinge') {
      const axis = P.unit(m.axis), ref = perpendicular(axis, own);
      const n = P.mulVec(F, axis);
      ring(b, origin, P.mulVec(F, ref), P.mulVec(F, cross(axis, ref)), radius, m.limits.min[0], m.limits.max[0], value[0], true);
      b.seg(AXIS, along(origin, n, -radius * 0.7), along(origin, n, radius * 0.7));
    } else if (m.type === 'ball') {
      const rz = P.axisMatrix([0, 0, 1], value[2]);
      const outer = [P.mul(rz, P.axisMatrix([0, 1, 0], value[1])), rz, P.IDENTITY];
      for (let i = 0; i < 3; i++) {
        const e = unitAxis(i), ref = perpendicular(e, own), M = P.mul(F, outer[i]);
        ring(b, origin, P.mulVec(M, ref), P.mulVec(M, cross(e, ref)), radius * [1, 0.86, 0.72][i], m.limits.min[i], m.limits.max[i], value[i], i === focus);
      }
    } else if (m.type === 'jaw') {
      const ways = J.jawWays(m), n = P.mulVec(F, ways.a), up = P.mulVec(F, ways.lift), slide = P.mulVec(F, ways.slide), ref = perpendicular(ways.a, own), room = J.reach(m, value), l = m.limits;
      ring(b, origin, P.mulVec(F, ref), P.mulVec(F, cross(ways.a, ref)), radius, l.min[0], l.max[0], value[0], focus === 0);
      b.seg(AXIS, along(origin, n, -radius * 0.7), along(origin, n, radius * 0.7));
      rail(b, origin, slide, n, cross(slide, n), 0.0016 * scale, room.min[1], room.max[1], value[1], focus === 1, l.min[1], l.max[1]);
      rail(b, origin, n, up, cross(n, up), 0.0016 * scale, room.min[2], room.max[2], value[2], focus === 2, l.min[2], l.max[2]);
    } else if (m.type === 'slider') {
      const axis = P.unit(m.axis), n = P.mulVec(F, axis), p = P.mulVec(F, perpendicular(axis, null));
      rail(b, origin, n, p, cross(n, p), 0.0045 * scale, m.limits.min[0], m.limits.max[0], value[0], true);
    } else {
      const r = radius * 0.55;
      for (let i = 0; i < 3; i++) {
        const u = P.mulVec(F, unitAxis((i + 1) % 3)), w = P.mulVec(F, unitAxis((i + 2) % 3));
        const at = deg => along(along(origin, u, Math.cos(deg * D2R) * r), w, Math.sin(deg * D2R) * r);
        arc(b, at, 0, 360, RED, i === 0, origin);
        b.seg(RED, along(origin, u, -r), along(origin, u, r));
      }
      bead(b, YELLOW, origin, radius * 0.075);
    }
    return b.done();
  }

  return { rangeOverlay, perpendicular, limb };
})();

if (typeof module !== 'undefined') module.exports = SkeletonFitJointsView;
