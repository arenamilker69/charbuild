'use strict';
const fs = require('fs'), path = require('path');
const H = require('../foot_flesh/load');
const { makeEnv, poseOf, tidy, SEXES } = require('../foot_flesh/link');
const { join, hull } = require('../foot_flesh/join');
const { prune } = require('../foot_flesh/prune');
const R = require('./rings');
const A = require('./ankle');
const B = require('./bend');
const { form, shape } = require('./form');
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
function build(env, shapes, footPlan, plan, table, rows, poses) {
  const names = plan.bones.map(bone => bone + '_R'), bones = plan.bones.map(bone => env.bone(bone)), spec = plan.ankle;
  const F = R.frame(bones[0], bones[1], env.bone(plan.knee));
  const have = new Set(), edges = [], load = new Map(), made = [];
  const link = (a, b) => { const k = key(a, b); if (a !== b && !have.has(k)) { have.add(k); edges.push([Math.min(a, b), Math.max(a, b)]); } };
  const count = bone => load.set(bone, (load.get(bone) || 0) + 1);
  let next = Math.max(0, ...shapes.points.map(p => p.id)) + 1;
  const make = (c, bone, kind) => { const q = { id: next++, c, p: F.from(c), bone, kind }; made.push(q); return q; };
  const whole = join(env, shapes, footPlan), wraps = {};
  for (const [name, ids] of Object.entries(whole.wraps)) wraps[name] = shapes.points.filter(p => ids.includes(p.id)).map(p => F.to(env.rest(p)));
  const rings = plan.rings.map((ringSpec, j) => R.ring(F, table, rows, ringSpec, plan.clear).map(q => Object.assign(q, { ring: j })));
  const set = rings.flat().map(q => q.c), moved = clear(F, rings, bones.flat(), plan.clear / 1000);
  const pushed = rings.flat().map((q, i) => A.far(q.c, set[i]) * 1000);
  const gapTo = (verts, p) => { let best = Infinity; for (let i = 0; i < verts.length; i += 3) best = Math.min(best, A.far(verts[i], p)); return best; };
  rings.forEach(pts => {
    const lean = pts.map(q => gapTo(bones[1], q.p) - gapTo(bones[0], q.p)), order = pts.map((_, i) => i).sort((a, b) => lean[a] - lean[b]);
    order.forEach((i, rank) => { pts[i].bone = names[rank < Math.floor(pts.length / 2) ? 1 : 0]; });
    for (const q of pts) q.id = next++;
  });
  const target = form(F, env, plan.form, table, rows, wraps), cut = shape(wraps[spec.cut]), front = A.flush(target, cut, spec);
  const top = rings[0][0].c[1], inZone = c => c[1] < top && c[2] < front;
  const hard = spec.bones.map(bone => ({ name: bone, bone: bone + '_R', verts: env.bone(bone), keep: env.bone(bone).map(v => inZone(F.to(v))) })), origin = F.from([0, 0, 0]);
  const moves = hard.map(h => poses.map(pose => env.pose(pose)(origin, h.bone).map(x => x.toFixed(6)).join()).join(';')), kinds = [...new Set(moves)], kindOf = bone => kinds.indexOf(moves[hard.findIndex(h => h.bone === bone)]);
  env.pose(null);
  const room = h => (load.get(h.bone) || 0) < plan.most, nearest = (c, list) => { const p = F.from(c); return list.map(h => ({ h, gap: gapTo(h.verts, p) })).sort((x, y) => x.gap - y.gap)[0]; };
  const corners = A.sharp(A.section(cut, front).loop, spec.flat / 1000).map(c => make(c, nearest(c, hard).h.bone, 'cut'));
  const parts = footPlan.parts.filter(part => !spec.replaces.includes(part.name));
  const foot = join(env, shapes, Object.assign({}, footPlan, { parts }), (part, skin) => (part.name === spec.cut ? [...skin.filter(q => F.to(q.p)[2] > front), ...corners] : skin));
  const rim = new Map(corners.map((q, i) => [q.id, i])), beside = (a, b) => { const gap = Math.abs(rim.get(a) - rim.get(b)); return gap === 1 || gap === corners.length - 1; };
  for (const [a, b] of foot.edges) if (!rim.has(a) || !rim.has(b) || beside(a, b)) link(a, b);
  for (const p of [...foot.points, ...rings.flat(), ...corners]) count(p.bone);
  const centre = [0, 1, 2].map(k => env.bone(spec.centre).reduce((sum, v) => sum + F.to(v)[k], 0) / env.bone(spec.centre).length);
  const fixed = [...rings[0], ...corners], free = kinds.map((_, k) => hard.filter(h => kindOf(h.bone) === k).reduce((sum, h) => sum + plan.most - (load.get(h.bone) || 0), 0));
  const bind = (c, take) => { const { h } = nearest(c, hard), k = kindOf(h.bone); if (free[k] < 1) return null; if (take) free[k]--; return h.bone; };
  const got = A.ball(A.aim(target, centre, spec, { top, front }), centre, fixed, [rings[0].length, corners.length], spec, bind);
  const all = [...fixed, ...got.pts.slice(fixed.length).map(q => Object.assign(make(q.c, q.bone, 'new'), { off: q.off }))];
  const edge = q => (q.ring === 0 ? 'ring' : q.kind === 'cut' ? 'cut' : ''), open = got.tris.map(f => f.t).filter(t => { const q = t.map(i => all[i]); return !edge(q[0]) || q.some(x => edge(x) !== edge(q[0])); });
  const loose = all.map(q => q.kind === 'new'), kind = all.map(q => kindOf(q.bone));
  const scenes = B.stage(env, F, centre, spec.centre + '_R', hard, poses), where = B.place(env, F, scenes, all, kinds.map((_, k) => hard.find(h => kindOf(h.bone) === k).bone));
  const settled = B.settle(scenes, where, open, loose, kind, free, spec.clear / 1000);
  all.forEach((q, i) => { if (loose[i]) { q.bone = nearest(q.c, hard.filter(h => kindOf(h.bone) === kind[i] && room(h))).h.bone; count(q.bone); } });
  if (process.env.SHOW) console.log(`  search: ${settled.moves} moves, left rms ${(settled.left * 1000).toFixed(1)} worst ${(settled.worst * 1000).toFixed(1)} mm; groups ${kinds.map((_, k) => all.filter((q, i) => loose[i] && kind[i] === k).length).join('/')} room ${free.join('/')}`);
  const held = B.hold(env, F, centre, scenes, all, open, loose, spec.clear / 1000, spec.lift / 1000);
  for (const q of all) q.p = F.from(q.c);
  const skin = open.map(t => t.map(i => all[i]));
  for (const q of skin) for (const [a, b] of sides(q)) link(a.id, b.id);
  const take = (pts, want) => { for (const f of hull(pts).tris) { const q = f.t.map(i => pts[i]); if (want(q)) for (const [a, b] of sides(q)) link(a.id, b.id); } };
  const last = rings.length - 1;
  for (let j = 0; j < last; j++) take([...rings[j], ...rings[j + 1]], q => q.some(x => x.ring !== q[0].ring) || (plan.cap && q[0].ring === last));
  const used = new Set(edges.flat()), added = [...rings.flat(), ...made].filter(q => used.has(q.id)).sort((a, b) => names.includes(b.bone) - names.includes(a.bone));
  const points = [...foot.points, ...added.map(q => ({ id: q.id, bone: q.bone, local: env.local(q.bone, q.p) }))];
  return { points, edges, foot: foot.points.length, rings, front, corners, all, skin, ball: got, settled, held, moved, pushed, frame: F, centre, target };
}
if (require.main === module) {
  const output = process.argv[2] || path.join(H.ROOT, 'standard_flesh.json');
  const read = name => JSON.parse(fs.readFileSync(path.join(__dirname, name), 'utf8'));
  const shapes = read('../foot_flesh/shapes.json'), plan = read('plan.json'), table = read('outline.json'), foot = read('../foot_flesh/plan.json');
  const bends = plan.poses.map(([ankle, tilt]) => ({ ankleR: [ankle, 0, 0], subtalarR: [tilt, 0, 0] })), poses = [...foot.poses.map(poseOf), ...bends];
  const stores = {}, mm = c => c.map(x => (x * 1000).toFixed(0)).join(',');
  for (const sex of SEXES) {
    const env = makeEnv(sex), made = build(env, shapes[sex], foot, plan, table, table[sex], bends);
    const kept = process.env.KEEP ? made : prune(env, made.points, made.edges, poses, [...foot.shapes.map(shape => shape[0]), ...plan.bones]);
    const load = new Map();
    for (const p of kept.points) load.set(p.bone, (load.get(p.bone) || 0) + 1);
    const heavy = [...load].filter(([, n]) => n > plan.most).map(([bone, n]) => `${bone} ${n}`);
    const lifted = made.held.lifted.map(x => x * 1000);
    console.log(`${sex}: foot ${made.foot} points, cut ${(made.front * 1000).toFixed(0)} mm ahead of the ankle at ${made.corners.length} corners; ankle ${made.all.length - made.corners.length - made.rings[0].length} points, ${made.skin.length} faces, off the target by ${made.ball.worst.map(x => (x * 1000).toFixed(1)).join(' / ')} mm; ${made.settled.moves} points moved to another bone group, ${made.held.passes} passes lift ${lifted.filter(x => x > 0.05).length} points off the bones, most ${Math.max(...lifted).toFixed(1)} mm; rings ${made.moved} pushes, largest ${Math.max(...made.pushed).toFixed(1)} mm; all ${made.points.length} points, ${made.edges.length} links; kept ${kept.points.length} points, ${kept.edges.length} links`);
    if (process.env.SHOW) {
      console.log('  load   ' + [...load].map(([bone, n]) => `${bone.replace('_R', '')} ${n}`).join(', '));
      console.log('  centre ' + mm(made.centre) + '  corners ' + made.corners.map(q => `${q.bone.replace('_R', '')}(${mm(q.c)})`).join(' '));
      console.log('  ankle  ' + made.all.map((q, i) => (q.kind === 'new' ? `${q.bone.replace('_R', '')}(${mm(q.c)})${(q.off * 1000).toFixed(0)}${lifted[i] > 0.05 ? '^' + lifted[i].toFixed(1) : ''}` : '')).filter(Boolean).join(' '));
      console.log(`  bones left short after the search: rms ${(made.settled.left * 1000).toFixed(1)}, worst ${(made.settled.worst * 1000).toFixed(1)} mm`);
    }
    if (heavy.length) throw new Error(`More than ${plan.most} points on ${heavy.join(', ')}.`);
    stores[sex] = tidy(kept);
  }
  fs.writeFileSync(output, JSON.stringify(stores));
  console.log('wrote ' + output);
}
module.exports = { build };
