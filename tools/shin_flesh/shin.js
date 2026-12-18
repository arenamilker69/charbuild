'use strict';
const fs = require('fs'), path = require('path');
const H = require('../foot_flesh/load');
const { makeEnv, poseOf, tidy, SEXES } = require('../foot_flesh/link');
const { hull } = require('../foot_flesh/join');
const { prune } = require('../foot_flesh/prune');
const R = require('./rings');
const { sleeve } = require('./land');
const key = (a, b) => Math.min(a, b) + ',' + Math.max(a, b);
const sides = t => [[t[0], t[1]], [t[1], t[2]], [t[2], t[0]]];
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

function shares([a, b, c], p) {
  const n = R.cross(R.sub(b, a), R.sub(c, a)), part = (u, v) => Math.max(0, R.dot(R.cross(R.sub(v, u), R.sub(p, u)), n));
  const w = [part(b, c), part(c, a), part(a, b)], sum = w[0] + w[1] + w[2] || 1;
  return w.map(x => x / sum);
}
function breach(rings, j, verts, gap) {
  const pts = [...rings[j], ...rings[j + 1]], faces = hull(pts).tris;
  const ends = faces.filter(f => f.t.every(i => pts[i].ring === pts[f.t[0]].ring)), walls = faces.filter(f => !ends.includes(f));
  let worst = null;
  for (const v of verts) {
    if (ends.some(f => R.dot(f.n, v) > f.d)) continue;
    for (const f of walls) {
      const out = R.dot(f.n, v) - f.d + gap;
      if (out > 1e-6 && (!worst || out > worst.out)) worst = { out, v, pts: f.t.map(i => pts[i]) };
    }
  }
  return worst;
}
function clear(F, rings, verts, gap) {
  for (let pass = 0; pass < 500; pass++) {
    let worst = null;
    for (let j = 0; j + 1 < rings.length; j++) {
      const found = breach(rings, j, verts, gap);
      if (found && (!worst || found.out > worst.out)) worst = found;
    }
    if (!worst) return pass;
    const share = shares(worst.pts.map(q => q.p), worst.v), all = share.reduce((sum, w) => sum + w * w, 0);
    worst.pts.forEach((q, i) => { q.c = R.add(q.c, R.mul(R.unit(R.sub(q.c, q.mid)), worst.out * share[i] / all)); q.p = F.from(q.c); });
  }
  throw new Error('The rings do not clear the bones.');
}
function cuff(env, F, plan, low, landed, kept, bones, start) {
  let next = start;
  const rim = new Set(landed.flatMap(b => b.rim)), foot = kept.map(p => ({ bone: p.bone, p: env.rest(p), near: rim.has(p.id) })), caps = [];
  if (plan.tip) {
    const tip = env.bone(plan.tip.bone).map(F.to).reduce((a, b) => (b[1] < a[1] ? b : a)), mid = low[0].mid, away = R.unit([tip[0] - mid[0], 0, tip[2] - mid[2]]);
    const c = [tip[0] + away[0] * plan.tip.out / 1000, tip[1] - plan.tip.down / 1000, tip[2] + away[2] * plan.tip.out / 1000];
    caps.push({ c, p: F.from(c), bone: plan.tip.bone + '_R', ring: -1, id: next++ });
  }
  const lower = [...caps, ...landed.map(b => Object.assign(b, { p: F.from(b.c), ring: -1, id: next++ }))], taken = [];
  const faces = () => { const all = hull([...low, ...lower]).tris; return [all.filter(f => f.t.some(i => i >= low.length)), all.filter(f => f.t.every(i => i < low.length))]; };
  for (let pass = 0; pass < 40; pass++) {
    const [band, lid] = faces();
    let worst = null;
    for (const v of foot) {
      if (lid.some(f => R.dot(f.n, v.p) > f.d)) continue;
      const side = band.reduce((best, f) => { const out = R.dot(f.n, v.p) - f.d; return out > best.out ? { out, f } : best; }, { out: -Infinity });
      if (side.out > 5e-5 && (v.near || side.out < plan.land.graze / 1000) && (!worst || side.out > worst.out)) worst = { out: side.out, v, f: side.f };
    }
    if (!worst) break;
    const p = R.add(worst.v.p, R.mul(worst.f.n, plan.land.lift / 1000));
    lower.push({ p, c: F.to(p), bone: worst.v.bone, ring: -1, id: next++ });
    taken.push(worst.out * 1000);
  }
  const [band, lid] = faces();
  let tight = Infinity;
  for (const v of bones) if (!lid.some(f => R.dot(f.n, v) > f.d)) tight = Math.min(tight, -Math.max(...band.map(f => R.dot(f.n, v) - f.d)) * 1000);
  return { lower, taken, tight };
}
function build(env, store, plan, table, rows) {
  const names = plan.bones.map(bone => bone + '_R'), bones = plan.bones.map(bone => env.bone(bone));
  const F = R.frame(bones[0], bones[1], env.bone(plan.knee));
  const first = store.points.findIndex(p => names.includes(p.bone)), kept = first < 0 ? store.points : store.points.slice(0, first), ids = new Set(kept.map(p => p.id));
  const have = new Set(), edges = [];
  const link = (a, b) => { const k = key(a, b); if (a !== b && !have.has(k)) { have.add(k); edges.push([Math.min(a, b), Math.max(a, b)]); } };
  for (const [a, b] of store.edges) if (ids.has(a) && ids.has(b)) link(a, b);
  const skin = new Map(kept.map(p => [p.id, { id: p.id, bone: p.bone, c: F.to(env.rest(p)) }])), around = new Map(kept.map(p => [p.id, new Set()])), tris = [];
  for (const [a, b] of edges) { around.get(a).add(b); around.get(b).add(a); }
  for (const [a, b] of edges) for (const c of around.get(a)) if (c > b && around.get(b).has(c)) { const q = [a, b, c].map(i => skin.get(i)); tris.push({ q, p: q.map(x => x.c) }); }
  let next = Math.max(0, ...kept.map(p => p.id)) + 1;
  const rings = plan.rings.map((spec, j) => R.ring(F, table, rows, spec, plan.clear).map(q => Object.assign(q, { ring: j })));
  const set = rings.flat().map(q => q.c), moved = clear(F, rings, bones.flat(), plan.clear / 1000);
  const pushed = rings.flat().map((q, i) => apart(q.c, set[i]) * 1000);
  const nearest = (verts, p) => { let best = Infinity; for (let i = 0; i < verts.length; i += 3) best = Math.min(best, apart(verts[i], p)); return best; };
  for (const pts of rings) {
    const lean = pts.map(q => nearest(bones[1], q.p) - nearest(bones[0], q.p)), order = pts.map((_, i) => i).sort((a, b) => lean[a] - lean[b]);
    order.forEach((i, rank) => { pts[i].bone = names[rank < Math.floor(pts.length / 2) ? 1 : 0]; });
    for (const q of pts) q.id = next++;
  }
  const take = (pts, want) => { for (const f of hull(pts).tris) { const q = f.t.map(i => pts[i]); if (want(q)) for (const [a, b] of sides(q)) link(a.id, b.id); } };
  const last = rings.length - 1;
  for (let j = 0; j < last; j++) take([...rings[j], ...rings[j + 1]], q => q.some(x => x.ring !== q[0].ring) || (plan.cap && q[0].ring === last));
  const landed = sleeve(rings[0], rings[1], tris, plan.land), made = cuff(env, F, plan, rings[0], landed, kept, bones.flat(), next);
  take([...rings[0], ...made.lower], q => q.some(x => x.ring < 0));
  const used = new Set(edges.flat()), order = [...rings.flat(), ...made.lower].filter(q => used.has(q.id)).sort((a, b) => names.includes(b.bone) - names.includes(a.bone));
  const fresh = order.map(q => ({ id: q.id, bone: q.bone, local: env.local(q.bone, q.p) }));
  return { points: [...kept, ...fresh], edges, foot: kept.length, rings, landed, taken: made.taken, tight: made.tight, moved, pushed, frame: F };
}
function whole(made, cut) {
  const own = new Set(made.points.slice(made.foot).map(p => p.id)), mine = e => own.has(e[0]) || own.has(e[1]);
  return { points: [...made.points.slice(0, made.foot), ...cut.points.filter(p => own.has(p.id))], edges: [...made.edges.filter(e => !mine(e)), ...cut.edges.filter(mine)] };
}
if (require.main === module) {
  const file = process.argv[2] || path.join(H.ROOT, 'standard_flesh.json'), output = process.argv[3] || file;
  const read = name => JSON.parse(fs.readFileSync(path.join(__dirname, name), 'utf8'));
  const stores = JSON.parse(fs.readFileSync(file, 'utf8')), plan = read('plan.json'), table = read('outline.json'), foot = read('../foot_flesh/plan.json');
  const poses = [...foot.poses.map(poseOf), ...plan.poses.map(([ankle, tilt]) => ({ ankleR: [ankle, 0, 0], subtalarR: [tilt, 0, 0] }))];
  for (const sex of SEXES) {
    const store = stores[sex];
    if (!store || !store.points.length) continue;
    const env = makeEnv(sex), made = build(env, store, plan, table, table[sex]);
    const kept = process.env.KEEP ? made : whole(made, prune(env, made.points, made.edges, poses, [...foot.shapes.map(shape => shape[0]), ...plan.bones]));
    const load = new Map();
    for (const p of kept.points) load.set(p.bone, (load.get(p.bone) || 0) + 1);
    const heavy = [...load].filter(([, n]) => n > plan.most).map(([bone, n]) => `${bone} ${n}`);
    if (heavy.length) throw new Error(`More than ${plan.most} points on ${heavy.join(', ')}.`);
    console.log(`${sex}: foot ${made.foot} points; with shin ${made.points.length} points, ${made.edges.length} links; ${made.moved} pushes off the bone, largest ${Math.max(...made.pushed).toFixed(1)} mm; cuff ${made.landed.length} lines into the foot, ${made.taken.length} foot points taken in, bones ${made.tight.toFixed(1)} mm inside; kept ${kept.points.length} points, ${kept.edges.length} links`);
    stores[sex] = tidy(kept);
  }
  fs.writeFileSync(output, JSON.stringify(stores));
  console.log('wrote ' + output);
}
module.exports = { build };
