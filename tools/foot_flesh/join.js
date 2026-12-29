'use strict';
const G = require('../../skeleton_fit_flesh_fit_geom.js');
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
const key = (a, b) => Math.min(a, b) + ',' + Math.max(a, b);
const sides = t => [[t[0], t[1]], [t[1], t[2]], [t[2], t[0]]];
const mean = pts => [0, 1, 2].map(k => pts.reduce((s, q) => s + q.p[k], 0) / pts.length);

function hull(pts) {
  const c = mean(pts);
  const tris = G.buildHullTopo(pts.map(q => q.p)).tris.map(t => {
    let n = unit(cross(sub(pts[t[1]].p, pts[t[0]].p), sub(pts[t[2]].p, pts[t[0]].p)));
    if (dot(n, sub(pts[t[0]].p, c)) < 0) { t = [t[0], t[2], t[1]]; n = n.map(x => -x); }
    return { t, n, d: dot(n, pts[t[0]].p) };
  });
  const used = new Set();
  for (const f of tris) for (const i of f.t) used.add(i);
  return { pts, tris, c, used };
}
function outside(h, v) {
  let worst = -Infinity;
  for (const f of h.tris) { const x = dot(f.n, v) - f.d; if (x > worst) worst = x; }
  return worst;
}
function volume(h) {
  let v = 0;
  for (const f of h.tris) { const [a, b, c] = f.t.map(i => sub(h.pts[i].p, h.c)); v += dot(a, cross(b, c)) / 6; }
  return Math.abs(v);
}
function corners(verts) {
  const h = hull(verts.map(p => ({ p })));
  return [...h.used].map(i => verts[i]);
}
function thin(points, fixed, must) {
  let h = hull(points);
  const slack = Math.max(...must.map(v => outside(h, v))) + 1e-9;
  const holds = x => must.every(v => outside(x, v) <= slack);
  let keep = points.filter((q, i) => h.used.has(i) || fixed.has(q.id));
  for (;;) {
    h = hull(keep);
    const whole = volume(h);
    let best = null;
    for (let i = 0; i < keep.length; i++) {
      if (fixed.has(keep[i].id) || !h.used.has(i) || keep.length < 5) continue;
      const less = hull(keep.filter((q, j) => j !== i));
      if (!less.tris.length || !holds(less)) continue;
      const gain = whole - volume(less);
      if (!best || gain > best.gain) best = { i, gain };
    }
    if (!best) break;
    keep.splice(best.i, 1);
  }
  h = hull(keep);
  return keep.filter((q, i) => h.used.has(i) || fixed.has(q.id));
}
function wrap(pts, add, has) {
  const h = hull(pts), by = new Map();
  h.tris.forEach((f, i) => { for (const [a, b] of sides(f.t)) { const k = key(a, b); if (!by.has(k)) by.set(k, []); by.get(k).push(i); } });
  for (const [k, list] of by) {
    const [a, b] = k.split(',').map(Number);
    if (list.length === 2 && !has(pts[a].id, pts[b].id)) {
      const c = h.tris[list[0]].t.find(x => x !== a && x !== b), d = h.tris[list[1]].t.find(x => x !== a && x !== b);
      if (has(pts[c].id, pts[d].id) && dot(h.tris[list[0]].n, h.tris[list[1]].n) > 0.9999) continue;
    }
    add(pts[a].id, pts[b].id);
  }
}
function join(env, store, plan, trim) {
  const have = new Set(), edges = [];
  const add = (x, y) => { const k = key(x, y); if (x !== y && !have.has(k)) { have.add(k); edges.push([Math.min(x, y), Math.max(x, y)]); } };
  const has = (x, y) => have.has(key(x, y));
  const name = p => p.bone.replace(/_R$/, '');
  const at = new Map(store.points.map(p => [p.id, { id: p.id, bone: name(p), p: env.rest(p) }]));
  const pointsOf = bones => {
    const pts = store.points.filter(p => bones.includes(name(p))).map(p => at.get(p.id));
    for (const bone of bones) if (pts.filter(q => q.bone === bone).length < 4) throw new Error(`No shape on ${bone}: add one with Add shape first.`);
    return pts;
  };
  const centres = new Map();
  const centreOf = bone => { if (!centres.has(bone)) centres.set(bone, mean(pointsOf([bone]))); return centres.get(bone); };
  const kept = {}, wraps = {}, tied = new Set();
  for (const [a, b] of store.edges || []) if (at.get(a).bone !== at.get(b).bone) { tied.add(a); tied.add(b); }
  const pick = (rule, towards) => kept[rule.part].filter(q => (!rule.bones || rule.bones.includes(q.bone)) && (!towards || dot(sub(q.p, centreOf(q.bone)), sub(towards, centreOf(q.bone))) > 0));
  for (const part of plan.parts) {
    const own = pointsOf(part.bones), held = (part.hold || []).flatMap(rule => pick(rule, mean(own))), other = new Set(held.map(q => q.id)), fixed = new Set([...other, ...own.filter(q => tied.has(q.id)).map(q => q.id)]);
    const tight = thin([...own, ...held], fixed, corners(part.bones.flatMap(bone => env.bone(bone)))), skin = trim ? trim(part, tight) : tight;
    wrap(skin, add, has);
    kept[part.name] = skin.filter(q => !other.has(q.id));
    wraps[part.name] = skin.map(q => q.id);
    if (part.tent) {
      const pts = [...kept[part.name], ...part.tent.flatMap(rule => pick(rule))], mine = new Set(kept[part.name].map(q => q.id));
      for (const f of hull(pts).tris) if (f.t.some(i => mine.has(pts[i].id))) for (const [a, b] of sides(f.t)) add(pts[a].id, pts[b].id);
    }
  }
  const used = new Set(edges.flat());
  return { points: store.points.filter(p => used.has(p.id)), edges, wraps };
}
module.exports = { join, hull, wrap };
