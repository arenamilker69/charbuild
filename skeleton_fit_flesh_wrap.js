'use strict';
const SkeletonFitFleshWrap = (() => {
  const G = (typeof module !== 'undefined' && module.exports)
    ? require('./skeleton_fit_flesh_fit_geom.js')
    : SkeletonFitFleshGeom;
  const MARGIN = 2e-6, SEAM = { n: [-1, 0, 0], h: 0 };
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [0.7, -0.7], [-0.7, 0.7], [-0.7, -0.7]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const mix = (a, b, s, t) => [a[0] * s + b[0] * t, a[1] * s + b[1] * t, a[2] * s + b[2] * t];
  const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

  function corners(planes) {
    const out = [];
    for (let i = 0; i < planes.length; i++) for (let j = i + 1; j < planes.length; j++) {
      const c = cross(planes[i].n, planes[j].n);
      for (let k = j + 1; k < planes.length; k++) {
        const det = dot(c, planes[k].n);
        if (Math.abs(det) < 1e-7) continue;
        const a = cross(planes[j].n, planes[k].n), b = cross(planes[k].n, planes[i].n);
        const x = [0, 1, 2].map(q => (planes[i].h * a[q] + planes[j].h * b[q] + planes[k].h * c[q]) / det);
        let inside = true;
        for (let m = 0; m < planes.length && inside; m++) if (m !== i && m !== j && m !== k && dot(planes[m].n, x) > planes[m].h + 1e-9) inside = false;
        if (inside && !out.some(p => apart(p, x) < 1e-7)) { x.on = [i, j, k]; out.push(x); }
      }
    }
    return out;
  }
  function cost(pts, limit) {
    const scale = Math.max(limit.max, 1e-8), grow = d => Math.expm1(Math.min(40, 4 * (d / scale) ** 2));
    let sum = 0, worst = 0;
    for (const p of pts) { const d = limit.nearest(p).distance; sum += grow(d); worst = Math.max(worst, d); }
    return scale * (sum / Math.max(1, pts.length) + 0.3 * grow(worst));
  }
  function spread(pts, limit) {
    let sum = 0, worst = 0;
    for (const p of pts) { const d = limit.nearest(p).distance; sum += d; worst = Math.max(worst, d); }
    return worst + 0.5 * sum / Math.max(1, pts.length);
  }
  function shape(normals, ctx) {
    const planes = normals.map(n => ({ n, h: ctx.support(n) + MARGIN }));
    if (ctx.midline) planes.push(SEAM);
    const pts = corners(planes);
    ctx.evals++;
    if (pts.length !== 2 * planes.length - 4) return null;
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) if (apart(pts[i], pts[j]) < ctx.gap) return null;
    return { pts, normals, cost: spread(pts, ctx.limit) };
  }
  function polish(start, ctx, rounds) {
    let best = start;
    for (let step = 0.3; step > 0.004 && best; step *= 0.5) {
      for (let round = 0; round < rounds; round++) {
        let moved = false;
        for (let i = 0; i < best.normals.length; i++) {
          const n = best.normals[i], a = unit(cross(n, Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])), b = cross(n, a);
          let pick = null;
          for (const [u, v] of DIRS) {
            if (ctx.evals > ctx.budget) return best;
            const trial = best.normals.slice();
            trial[i] = unit([0, 1, 2].map(k => n[k] + step * (u * a[k] + v * b[k])));
            const next = shape(trial, ctx);
            if (next && next.cost < (pick || best).cost - 1e-12) pick = next;
          }
          if (pick) { best = pick; moved = true; }
        }
        if (!moved) break;
      }
    }
    return best;
  }
  function starts(count, axes, midline) {
    const [u, v, w] = axes, neg = a => a.map(x => -x), side = (a, b, deg) => mix(a, b, Math.cos(deg * Math.PI / 180), Math.sin(deg * Math.PI / 180));
    if (midline) {
      const x = [1, 0, 0], flat = axes.slice().sort((a, b) => Math.hypot(b[1], b[2]) - Math.hypot(a[1], a[2]))[0], p = unit([0, flat[1], flat[2]]), q = cross(x, p);
      if (count === 3) return [0, 60, 30, 90].map(deg => [0, 120, 240].map(t => unit(mix(side(p, q, deg + t), x, 0.8, 0.6))));
      if (count === 4) return [0, 60, 30, 90].map(deg => [x, ...[0, 120, 240].map(t => side(p, q, deg + t))]);
      return [0, 45].map(deg => [x, side(p, q, deg), side(p, q, deg + 90), side(p, q, deg + 180), side(p, q, deg + 270)]);
    }
    if (count === 4) return [1, -1].map(s => [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]].map(t => unit([0, 1, 2].map(k => s * (t[0] * u[k] + t[1] * v[k] + t[2] * w[k])))));
    if (count === 5) return [[u, v, w], [w, u, v]].flatMap(([a, b, c]) => [90, 270, 0, 180].map(deg => [a, neg(a), ...[0, 120, 240].map(t => side(b, c, deg + t))]));
    const box = (a, b, c) => [a, neg(a), b, neg(b), c, neg(c)], flat = k => { const e = [0, 0, 0]; e[k] = 1; return mix(e, u, 1, -dot(e, u)); };
    const up = [1, 0, 2].map(flat).find(e => Math.hypot(e[0], e[1], e[2]) > 0.5), square = unit(up);
    return [box(u, square, cross(u, square)), box(u, v, w), box(u, side(v, w, 45), side(v, w, 135)), box([1, 0, 0], [0, 1, 0], [0, 0, 1])];
  }
  function grow(best, ctx, faces) {
    while (best && best.normals.length < faces) {
      const centre = G.centroidOf(best.pts);
      const order = best.pts.map(p => ({ p, hit: ctx.limit.nearest(p) })).sort((a, b) => b.hit.distance - a.hit.distance);
      let next = null;
      for (const { p, hit } of order) {
        for (const n of [unit(mix(p, hit.point, 1, -1)), unit(mix(p, centre, 1, -1))]) {
          if (ctx.midline && n[0] < -0.2) continue;
          const trial = shape([...best.normals, n], ctx);
          if (trial && (!next || trial.cost < next.cost)) next = trial;
        }
        if (next) break;
      }
      if (!next) return null;
      best = polish(next, ctx, 2);
    }
    return best;
  }
  function contained(pts, ctx) {
    const topo = G.buildHullTopo(pts);
    return topo.tris.length >= 4 && !G.isDegenerate(pts, undefined, topo.tris) && G.maxViolation(pts, ctx.cons, topo.tris) <= 1e-6;
  }
  function addOne(best, ctx) {
    const planes = best.normals.map(n => ({ n, h: ctx.support(n) + MARGIN }));
    if (ctx.midline) planes.push(SEAM);
    const order = best.pts.map(p => ({ p, hit: ctx.limit.nearest(p) })).sort((a, b) => b.hit.distance - a.hit.distance);
    let pick = null;
    for (const v of order.slice(0, 6)) for (const w of order) {
      if (w === v || w.p.on.filter(i => v.p.on.includes(i)).length < 2) continue;
      const from = unit(mix(v.p, v.hit.point, 1, -1)), to = unit(w.p.on.reduce((sum, i) => mix(sum, planes[i].n, 1, 1), [0, 0, 0]));
      const at = t => unit(mix(from, to, 1 - t, t)), over = n => ctx.support(n) + MARGIN - dot(n, w.p);
      if (over(from) <= 0 || over(to) >= 0) continue;
      let lo = 0, hi = 1;
      for (let it = 0; it < 48; it++) { const t = (lo + hi) / 2; if (over(at(t)) > 0) lo = t; else hi = t; }
      const n = at(lo), all = corners([...planes, { n, h: dot(n, w.p) + 1e-9 }]);
      const near = all.filter(q => apart(q, w.p) < 1e-5), pts = all.filter(q => q === near[0] || !near.includes(q));
      if (!near.length || pts.length !== best.pts.length + 1 || !contained(pts, ctx)) continue;
      const value = spread(pts, ctx.limit);
      if (!pick || value < pick.cost) pick = { pts, cost: value };
    }
    return pick ? pick.pts : null;
  }
  function fit(cons, count, midline, limit) {
    if (!G.buildHullTopo || !(count >= 4)) return null;
    if (cons.length < 4) return null;
    const support = n => { let best = -Infinity; for (const p of cons) { const d = n[0] * p[0] + n[1] * p[1] + n[2] * p[2]; if (d > best) best = d; } return best; };
    const even = count - count % 2, faces = even / 2 + 2 - (midline ? 1 : 0), first = Math.min(faces, midline ? 5 : 6);
    const cut = faces * (faces - 1) * (faces - 2) / 6 * faces;
    const ctx = { cons, midline, limit, support, gap: limit.max * 0.2, evals: 0, budget: Math.max(300, Math.min(6000, Math.floor(2e8 / (cut * 40)))) };
    let best = null;
    for (const normals of starts(first, G.pcaAxes(cons), midline)) {
      ctx.evals = 0;
      const begin = shape(normals, ctx);
      let done = begin && polish(begin, ctx, 6);
      ctx.evals = 0;
      done = grow(done, ctx, faces);
      if (done && faces > first) { ctx.evals = 0; done = polish(done, ctx, 6); }
      if (done && (!best || done.cost < best.cost * 0.9)) best = done;
    }
    if (!best) return null;
    let pts = count % 2 ? addOne(best, ctx) : best.pts;
    if (pts) pts = pts.map(p => (midline && Math.abs(p[0]) < 1e-7 ? [0, p[1], p[2]] : p.slice()));
    if (!pts || pts.length !== count || !contained(pts, { cons, midline: false })) return null;
    if (!midline) return pts;
    if (count === 8) {
      const on = pts.filter(p => p[0] === 0), off = pts.filter(p => p[0] !== 0);
      if (on.length < 4) return null;
      const rest = [...on.slice(4), ...off];
      pts = [on[0], rest[0], rest[1], on[1], on[2], rest[2], rest[3], on[3]];
    }
    pts._seam = new Set(pts.map((p, i) => (p[0] === 0 ? i : -1)).filter(i => i >= 0));
    return pts;
  }
  function expand(pts, midline, percent) {
    const scale = Math.max(1, 1 + (Number(percent) || 0) / 100), c = G.centroidOf(pts);
    const seam = midline ? (pts._seam || new Set(pts.map((p, i) => (Math.abs(p[0]) < 1e-6 ? i : -1)).filter(i => i >= 0))) : new Set();
    const out = pts.map((p, i) => { const q = [0, 1, 2].map(k => c[k] + (p[k] - c[k]) * scale); if (seam.has(i)) q[0] = 0; else if (midline && q[0] < 0) q[0] = 0; return q; });
    if (midline) out._seam = seam;
    return out;
  }
  function limitFor(verts, midline, faces) {
    const cons = midline ? verts.map(v => [Math.abs(v[0]), v[1], v[2]]) : verts;
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const v of cons) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], v[k]); hi[k] = Math.max(hi[k], v[k]); }
    if (midline) lo[0] = 0;
    return { cons, limit: { nearest: G.buildNearestIndex(cons, faces), max: Math.max(1e-6, Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) * 0.10) } };
  }
  function first(verts, midline, count, faces) {
    const n = G.normalizePointCount(count), { cons, limit } = limitFor(verts, midline, faces);
    let pts = null;
    try { pts = fit(cons, n, midline, limit); } catch (error) { pts = null; }
    const near = Boolean(pts) && pts.every(p => limit.nearest(p).distance <= limit.max);
    return { n, limit, pts, done: Boolean(pts) && (n >= 8 || near) };
  }
  function settle(state, older, failure, midline, percent) {
    if (!older && !state.pts) throw failure || new Error(`No contained ${state.n}-point fit was found.`);
    const pts = !older ? state.pts : !state.pts ? older : cost(state.pts, state.limit) <= cost(older, state.limit) ? state.pts : older;
    return expand(pts, midline, percent);
  }
  const sync = older => (verts, midline, percent, count, faces, seed, attempts) => {
    const state = first(verts, midline, count, faces);
    if (state.done) return expand(state.pts, midline, percent);
    let pts = null, failure = null;
    try { pts = older(verts, midline, 0, count, faces, seed, attempts); } catch (error) { failure = error; }
    return settle(state, pts, failure, midline, percent);
  };
  const later = older => async (verts, midline, percent, count, faces) => {
    const state = first(verts, midline, count, faces);
    if (state.done) return expand(state.pts, midline, percent);
    let pts = null, failure = null;
    try { pts = await older(verts, midline, 0, count, faces); } catch (error) { failure = error; }
    return settle(state, pts, failure, midline, percent);
  };
  const api = { fit, cost, expand, limitFor, sync, later };
  if (typeof module !== 'undefined') module.exports = api;
  return api;
})();
