'use strict';
const fs = require('fs'), path = require('path');
const H = require('../foot_flesh/load');
const { makeEnv, poseOf, tidy, SEXES } = require('../foot_flesh/link');
const { join, hull, wrap } = require('../foot_flesh/join');
const { prune } = require('../foot_flesh/prune');
const R = require('./rings');
const A = require('./ankle');
const key = (a, b) => Math.min(a, b) + ',' + Math.max(a, b);
const sides = t => [[t[0], t[1]], [t[1], t[2]], [t[2], t[0]]];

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
function build(env, shapes, footPlan, plan, table, rows) {
  const names = plan.bones.map(bone => bone + '_R'), bones = plan.bones.map(bone => env.bone(bone)), spec = plan.ankle;
  const F = R.frame(bones[0], bones[1], env.bone(plan.knee));
  const foot = join(env, shapes, Object.assign({}, footPlan, { parts: footPlan.parts.filter(part => !spec.replaces.includes(part.name)) }));
  const have = new Set(), edges = [];
  const link = (a, b) => { const k = key(a, b); if (a !== b && !have.has(k)) { have.add(k); edges.push([Math.min(a, b), Math.max(a, b)]); } };
  const has = (a, b) => have.has(key(a, b));
  for (const [a, b] of foot.edges) link(a, b);
  const at = new Map(foot.points.map(p => [p.id, { id: p.id, bone: p.bone, p: env.rest(p), c: F.to(env.rest(p)), ring: -1 }]));
  let next = Math.max(0, ...shapes.points.map(p => p.id)) + 1;
  const more = list => (list || []).flatMap(bone => env.bone(bone).map(F.to));
  const rings = plan.rings.map((ringSpec, j) => R.ring(F, table, rows, Object.assign({}, ringSpec, { more: more(ringSpec.with) }), plan.clear).map(q => Object.assign(q, { ring: j })));
  const set = rings.flat().map(q => q.c), moved = clear(F, rings, bones.flat(), plan.clear / 1000);
  const pushed = rings.flat().map((q, i) => A.far(q.c, set[i]) * 1000);
  const mid = rings[0][0].mid, turn = A.turnOf(mid);
  rings[0].sort((a, b) => turn(a.c) - turn(b.c));
  const nearest = (verts, p) => { let best = Infinity; for (let i = 0; i < verts.length; i += 3) best = Math.min(best, A.far(verts[i], p)); return best; };
  const hard = spec.bones.map(bone => ({ bone: bone + '_R', verts: env.bone(bone) })), boneAt = c => { const p = F.from(c); return hard.reduce((a, b) => (nearest(b.verts, p) < nearest(a.verts, p) ? b : a)).bone; };
  rings.forEach((pts, j) => {
    const own = j ? pts : pts.filter(q => Math.abs(turn(q.c)) > spec.front && Math.abs(turn(q.c)) < spec.back);
    const lean = own.map(q => nearest(bones[1], q.p) - nearest(bones[0], q.p)), order = own.map((_, i) => i).sort((a, b) => lean[a] - lean[b]);
    order.forEach((i, rank) => { own[i].bone = names[rank < Math.floor(own.length / 2) ? 1 : 0]; });
    for (const q of pts) { if (!q.bone) q.bone = (Math.abs(turn(q.c)) > spec.front ? spec.behind : spec.ahead_bone) + '_R'; q.id = next++; }
  });
  const shells = Object.entries(foot.wraps).map(([name, ids]) => A.shell(name, ids.map(id => at.get(id))));
  const fresh = [], make = (c, bone, more) => { const q = Object.assign({ id: next++, c, p: F.from(c), bone, ring: -1 }, more); fresh.push(q); return q; };
  const heel = A.heelTop(shells.find(s => s.name === spec.heel));
  const low = rings[0].map(corner => {
    const got = A.base(shells, corner, spec, boneAt);
    if (got.old) return got.old;
    const q = make(got.c, got.bone);
    A.grow(got.shell, q);
    return q;
  });
  for (const s of shells) wrap(s.pts.map(q => ({ id: q.id, p: q.c })), link, has);
  const take = (pts, want) => { for (const f of hull(pts).tris) { const q = f.t.map(i => pts[i]); if (want(q)) for (const [a, b] of sides(q)) link(a.id, b.id); } };
  const last = rings.length - 1;
  for (let j = 1; j < last; j++) take([...rings[j], ...rings[j + 1]], q => q.some(x => x.ring !== q[0].ring) || (plan.cap && q[0].ring === last));
  take([...rings[1], ...rings[0], ...heel], q => q.some(x => x.ring === 1) && q.some(x => x.ring !== 1));
  const upper = [heel[0], ...rings[0], heel[1]], lower = [heel[0], ...low, heel[1]].filter((q, i, all) => !i || q !== all[i - 1]);
  const weigh = (a, b, c) => Math.max(A.far(a.c, b.c), A.far(b.c, c.c), A.far(a.c, c.c)) ** 2;
  const faces = A.strip(upper, lower, weigh);
  for (let i = 0; i + 1 < upper.length; i++) link(upper[i].id, upper[i + 1].id);
  for (let i = 0; i + 1 < lower.length; i++) link(lower[i].id, lower[i + 1].id);
  for (const t of faces) for (const [a, b] of sides(t)) link(a.id, b.id);
  const used = new Set(edges.flat()), added = [...rings.flat(), ...fresh].filter(q => used.has(q.id)).sort((a, b) => names.includes(b.bone) - names.includes(a.bone));
  const points = [...foot.points, ...added.map(q => ({ id: q.id, bone: q.bone, local: env.local(q.bone, q.p) }))];
  return { points, edges, foot: foot.points.length, rings, heel, upper, lower, faces, fresh, moved, pushed, frame: F };
}
if (require.main === module) {
  const output = process.argv[2] || path.join(H.ROOT, 'standard_flesh.json');
  const read = name => JSON.parse(fs.readFileSync(path.join(__dirname, name), 'utf8'));
  const shapes = read('../foot_flesh/shapes.json'), plan = read('plan.json'), table = read('outline.json'), foot = read('../foot_flesh/plan.json');
  const poses = [...foot.poses.map(poseOf), ...plan.poses.map(([ankle, tilt]) => ({ ankleR: [ankle, 0, 0], subtalarR: [tilt, 0, 0] }))];
  const stores = {}, mm = c => c.map(x => (x * 1000).toFixed(0)).join(',');
  for (const sex of SEXES) {
    const env = makeEnv(sex), made = build(env, shapes[sex], foot, plan, table, table[sex]);
    const kept = process.env.KEEP ? made : prune(env, made.points, made.edges, poses, [...foot.shapes.map(shape => shape[0]), ...plan.bones]);
    const load = new Map();
    for (const p of kept.points) load.set(p.bone, (load.get(p.bone) || 0) + 1);
    const heavy = [...load].filter(([, n]) => n > plan.most).map(([bone, n]) => `${bone} ${n}`);
    console.log(`${sex}: foot ${made.foot} points; with shin ${made.points.length} points, ${made.edges.length} links; ${made.moved} pushes off the bone, largest ${Math.max(...made.pushed).toFixed(1)} mm; kept ${kept.points.length} points, ${kept.edges.length} links`);
    if (process.env.SHOW) {
      const turn = A.turnOf(made.rings[0][0].mid);
      console.log('  ring 0 ' + made.rings[0].map(q => `${q.id}${q.bone.replace('_R', '')}(${mm(q.c)})@${turn(q.c).toFixed(0)}`).join(' '));
      console.log('  base   ' + made.lower.map(q => `${q.id}${q.bone.replace('_R', '')}(${mm(q.c)})`).join(' '));
      console.log('  faces  ' + made.faces.map(t => t.map(q => q.id).join('-')).join(' '));
    }
    if (heavy.length) throw new Error(`More than ${plan.most} points on ${heavy.join(', ')}.`);
    stores[sex] = tidy(kept);
  }
  fs.writeFileSync(output, JSON.stringify(stores));
  console.log('wrote ' + output);
}
module.exports = { build };
