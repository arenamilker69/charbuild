'use strict';
const fs = require('fs'), path = require('path');
const H = require('../foot_flesh/load');
const { makeEnv, poseOf, tidy, SEXES } = require('../foot_flesh/link');
const { hull } = require('../foot_flesh/join');
const { prune } = require('../foot_flesh/prune');
const R = require('./rings');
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
  let sum = 0, worst = null;
  for (const v of verts) {
    if (ends.some(f => R.dot(f.n, v) > f.d)) continue;
    let most = null;
    for (const f of walls) {
      const out = R.dot(f.n, v) - f.d + gap;
      if (out > 1e-6 && (!most || out > most.out)) most = { out, v, pts: f.t.map(i => pts[i]) };
    }
    if (!most) continue;
    sum += most.out ** 2;
    if (!worst || most.out > worst.out) worst = most;
  }
  return { sum, worst };
}
function settle(F, rings, verts, gap) {
  const some = verts.filter((_, i) => i % 3 === 0);
  const cost = j => {
    let sum = R.strain(rings[j][0].curve, [], rings[j].map(q => q.k).sort((a, b) => a - b))[0];
    for (const strip of [j - 1, j]) if (strip >= 0 && strip + 1 < rings.length) sum += breach(rings, strip, some, gap).sum;
    return sum;
  };
  for (let pass = 0, moved = true; moved && pass < 40; pass++) {
    moved = false;
    rings.forEach((ring, j) => {
      let now = cost(j);
      for (const q of ring) for (const step of [-9, -3, -1, 1, 3, 9]) {
        const was = q.k, k = (was + step + q.curve.length) % q.curve.length;
        if (ring.some(other => other.k === k)) continue;
        R.put(F, q, k);
        const next = cost(j);
        if (next < now - 1e-12) { now = next; moved = true; } else R.put(F, q, was);
      }
    });
  }
}
function clear(F, rings, verts, gap) {
  for (let pass = 0; pass < 500; pass++) {
    let worst = null;
    for (let j = 0; j + 1 < rings.length; j++) {
      const found = breach(rings, j, verts, gap).worst;
      if (found && (!worst || found.out > worst.out)) worst = found;
    }
    if (!worst) return pass;
    const share = shares(worst.pts.map(q => q.p), worst.v), all = share.reduce((sum, w) => sum + w * w, 0);
    worst.pts.forEach((q, i) => { q.c = R.add(q.c, R.mul(R.unit(R.sub(q.c, q.mid)), worst.out * share[i] / all)); q.p = F.from(q.c); });
  }
  throw new Error('The rings do not clear the bones.');
}
function build(env, store, plan, table, rows) {
  const names = plan.bones.map(bone => bone + '_R'), bones = plan.bones.map(bone => env.bone(bone));
  const F = R.frame(bones[0], bones[1]);
  const kept = store.points.filter(p => !names.includes(p.bone)), ids = new Set(kept.map(p => p.id));
  const have = new Set(), edges = [];
  const link = (a, b) => { const k = key(a, b); if (a !== b && !have.has(k)) { have.add(k); edges.push([Math.min(a, b), Math.max(a, b)]); } };
  for (const [a, b] of store.edges) if (ids.has(a) && ids.has(b)) link(a, b);
  let next = Math.max(0, ...kept.map(p => p.id)) + 1;
  const rings = plan.rings.map((spec, j) => R.ring(F, table, rows, spec, plan.clear).map(q => Object.assign(q, { ring: j })));
  settle(F, rings, bones.flat(), plan.clear / 1000);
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
  const low = rings[0], up = R.sub(F.from([0, 1, 0]), F.from([0, 0, 0]));
  let level = R.unit(R.cross(R.sub(low[1].p, low[0].p), R.sub(low[2].p, low[0].p)));
  if (R.dot(level, up) < 0) level = R.mul(level, -1);
  const foot = kept.filter(p => plan.foot.includes(p.bone.replace(/_R$/, ''))).map(p => ({ id: p.id, p: env.rest(p), ring: -1 })).filter(q => { const under = -R.dot(level, R.sub(q.p, low[0].p)) * 1000; return under > 0.5 && under < plan.reach; });
  take([...low, ...foot], q => q.some(x => x.ring === 0) && q.some(x => x.ring < 0));
  const fresh = rings.flat().map(q => ({ id: q.id, bone: q.bone, local: env.local(q.bone, q.p) }));
  return { points: [...kept, ...fresh], edges, rings, moved, pushed, frame: F };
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
    const pruned = process.env.KEEP ? made : prune(env, made.points, made.edges, poses, [...foot.shapes.map(shape => shape[0]), ...plan.bones]);
    console.log(`${sex}: ${store.points.length} points, ${store.edges.length} links; with shin ${made.points.length} points, ${made.edges.length} links (${made.moved} pushes off the bone, largest ${Math.max(...made.pushed).toFixed(1)} mm); kept ${pruned.points.length} points, ${pruned.edges.length} links`);
    stores[sex] = tidy(pruned);
  }
  fs.writeFileSync(output, JSON.stringify(stores));
  console.log('wrote ' + output);
}
module.exports = { build };
