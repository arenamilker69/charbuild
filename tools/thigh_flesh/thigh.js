'use strict';
const fs = require('fs'), path = require('path');
const H = require('../foot_flesh/load');
const { makeEnv, tidy, others, both, SEXES } = require('../foot_flesh/link');
const { hull } = require('../foot_flesh/join');
const { whole, merge } = require('../foot_flesh/whole');
const R = require('../shin_flesh/rings');
const shin = require('../shin_flesh/shin');
const T = require('./body');
const P = require('./part');
const mm = x => x / 1000;
const pick = (v, sex) => (v && typeof v === 'object' && !Array.isArray(v) ? v[sex] : v);

function kneeMarks(env, B, target, spec, floor, sex) {
  const cap = env.bone('Patella'), box = [0, 1, 2].map(k => [Math.min(...cap.map(v => v[k])), Math.max(...cap.map(v => v[k]))]);
  return spec.marks.map(m => {
    const spot = pick(m.spot, sex), dir = m.box ? R.unit(R.sub(m.box.map((s, k) => (box[k][0] + box[k][1]) / 2 + s * (box[k][1] - box[k][0]) / 2), B.K)) : spot ? null : P.aim(...pick(m.at, sex));
    const c = spot ? R.add(B.K, spot.map(mm)) : T.reach(target, B.K, dir, pick(m.out, sex));
    if (!c) throw new Error(`The mark "${m.name}" misses the target form.`);
    const more = m.pivot ? { pivot: true, lift: [Math.sign(c[0] - B.K[0]), 0, 0] } : {};
    return m.box && c[1] < floor ? null : Object.assign({ name: m.name, bone: env.named(m.bone), c, loose: true, still: true, deep: Boolean(spot) }, more);
  }).filter(Boolean);
}
function hipMarks(env, B, target, spec, sex) {
  const H0 = B.H, height = u => B.crotch + u * (B.waist - B.crotch), mark = (m, c, more) => Object.assign({ name: m.name, bone: env.named(m.bone), c, loose: true, still: true }, more);
  return spec.marks.map(m => {
    if (m.under !== undefined) return mark(m, [0, B.crotch, H0[2] + mm(pick(m.under, sex))], { lift: [0, -1, 0] });
    if (m.over !== undefined) return mark(m, [0, B.waist, H0[2] + mm(pick(m.over, sex))], { lift: [0, 0, -1], top: true });
    if (m.inside) return mark(m, R.add(H0, pick(m.inside, sex).map(mm)), { deep: true });
    const [u, turn, out] = pick(m.row, sex), a = turn * Math.PI / 180, mid = turn === 0 || turn === 180;
    const c = T.reach(target, [0, height(u), H0[2]], [mid ? 0 : -Math.sin(a), 0, Math.cos(a)], out);
    if (!c) throw new Error(`The mark "${m.name}" misses the target form.`);
    return mark(m, c, { lift: u === 1 ? R.unit([c[0], 0, c[2] - H0[2]]) : mid ? R.unit([0, c[1] - H0[1], c[2] - H0[2]]) : undefined, top: u === 1 });
  });
}
function knee(env, B, target, spec, low, ring, gap, sex) {
  const femur = env.named('Femur'), all = kneeMarks(env, B, target, spec, low[0].c[1] + mm(spec.above), sex), front = spec.cup.map(name => all.find(q => q.name === name));
  if (front.some(q => !q)) throw new Error('The kneecap reaches down to the top ring of the shin.');
  const outer = P.need(P.wrap(B.K, [low, ring], all.filter(q => !q.deep), 'knee'), front.map((q, i) => [q, front[(i + 1) % 4]]));
  const top = P.ridge(P.border(outer, q => q.bone !== femur), all.filter(q => q.deep && q.bone !== femur), [0, 1, 0]);
  const mine = q => q.bone === femur || q.pivot, lid = all.filter(q => q.deep && q.bone === femur);
  const end = P.cap(P.border(outer, mine), lid, [0, -1, 0], 'end of the thigh'), skin = P.layers([outer, top, end]);
  const own = keep => skin.faces.map((t, i) => (t.every(j => keep(skin.pts[j])) ? i : -1)).filter(i => i >= 0), thigh = own(mine), dome = own(q => q.bone !== femur);
  const level = B.K[1] + mm(spec.from), heart = R.add(B.K, spec.centre.map(mm)), above = v => v[1] > low[0].c[1] + 0.005, held = [];
  held.push(P.settle(env, heart, P.stage(env, heart, femur, [{ name: 'Femur', keep: v => v[1] > level - gap && v[1] < ring[0].c[1] - 0.005 }], []), skin.pts, skin.faces, gap, mm(spec.lift), 'end of the thigh', () => [thigh]));
  const scenes = P.stage(env, B.K, env.named('Patella'), [{ name: 'Patella', keep: () => true }, { name: 'Tibia', keep: above }, { name: 'Fibula', keep: above }, { name: 'Femur', keep: v => v[1] < level + gap }], spec.poses.map(a => ({ kneeR: [a, 0, 0] })));
  held.push(P.settle(env, B.K, scenes, skin.pts, skin.faces, gap, mm(spec.lift), 'knee', () => [dome]));
  return { pts: skin.pts, faces: skin.faces, held };
}
function hip(env, B, target, spec, ring, sex, gap, high) {
  const femur = env.named('Femur'), all = hipMarks(env, B, target, spec, sex), rim = spec.rim.map(name => all.find(q => q.name === name));
  const outer = P.wrap(B.H, [ring, rim], all.filter(q => !rim.includes(q) && !q.deep && q.name !== spec.lid), 'hip');
  const under = P.fan(P.border(outer, q => q.bone !== femur), all.find(q => q.deep), [0, -1, 0]);
  const over = P.fan(rim.filter(q => q.top), all.find(q => q.name === spec.lid), [0, 1, 0], true), skin = P.layers([outer, under, over]);
  const solid = skin.faces.map((t, i) => (t.every(j => skin.pts[j].bone !== femur) ? i : -1)).filter(i => i >= 0);
  const scenes = P.stage(env, B.H, env.named('Pelvis'), [{ name: 'Pelvis', keep: () => true }, { name: 'Sacrum', keep: v => v[0] < 0.002 }, { name: 'Femur', keep: v => v[1] > high }], spec.poses.map(p => ({ hipR: p })));
  return { pts: skin.pts, faces: skin.faces, held: [P.settle(env, B.H, scenes, skin.pts, skin.faces, gap, mm(spec.lift), 'hips', () => [solid])] };
}
function crown(env, B, spec, ring, gap) {
  const femur = env.named('Femur'), centre = [B.H[0], B.H[1] - mm(spec.below), B.H[2]];
  const marks = spec.marks.map(m => ({ name: m.name, bone: femur, c: R.add(centre, R.mul(P.aim(m.at[0], m.at[1]), mm(m.far))), loose: true, still: true, deep: true }));
  const top = P.cap(ring, marks, [0, 1, 0], 'top of the thigh'), scenes = P.stage(env, centre, femur, [{ name: 'Femur', keep: v => v[1] > ring[0].c[1] + 0.005 && v[1] < B.H[1] - mm(spec.from) + 0.005 }], []);
  return { pts: top.pts, faces: top.faces, held: [P.settle(env, centre, scenes, top.pts, top.faces, gap, mm(spec.lift), 'top of the thigh')] };
}
function build(env, base, plan, table, sex) {
  const F = R.frame(env.bone('Tibia'), env.bone('Fibula'), env.bone('Femur')), B = T.body(env, F, plan.form), gap = mm(plan.clear);
  const target = T.form(env, B, plan.form, base.table, table, sex), femur = env.named('Femur');
  const swell = (q, s) => { const p = B.leg.from([q.mid[0] + (q.c[0] - q.mid[0]) * s, q.c[1], q.mid[2] + (q.c[2] - q.mid[2]) * s]); return [Math.min(p[0], -mm(plan.apart)), p[1], p[2]]; };
  const rings = plan.rings[sex].map((spec, j) => R.ring(B.leg, table.thigh, table.thigh[sex], spec, plan.clear).map(q => ({ c: swell(q, spec.swell || 1), bone: femur, ring: j })));
  const cup = env.named(plan.shin.bone), load = new Map(), moved = new Set(), last = base.rings[base.rings.length - 1];
  for (const p of base.points) load.set(p.bone, (load.get(p.bone) || 0) + 1);
  for (const q of last.slice().reverse()) if (load.get(q.bone) > plan.most) { load.set(q.bone, load.get(q.bone) - 1); moved.add(q.id); }
  const low = last.map(q => ({ id: q.id, c: q.p, bone: moved.has(q.id) ? cup : q.bone }));
  const kept = base.points.map(p => (moved.has(p.id) ? { id: p.id, bone: cup, local: env.local(cup, env.rest(p)) } : p));
  const parts = { knee: knee(env, B, target, plan.knee, low, rings[0], gap, sex), hip: hip(env, B, target, plan.hip, rings[1], sex, gap, B.H[1] - mm(plan.top.from)), top: crown(env, B, plan.top, rings[1], gap) };
  const shaft = [...rings[0], ...rings[1]], walls = hull(shaft.map(q => ({ p: q.c }))).tris.map(f => f.t).filter(t => t.some(i => shaft[i].ring !== shaft[t[0]].ring));
  let next = Math.max(0, ...base.points.map(p => p.id)) + 1;
  const fresh = [...new Set([...rings.flat(), ...Object.values(parts).flatMap(part => part.pts)])].filter(q => q.id === undefined);
  for (const q of fresh) q.id = next++;
  const faces = [...Object.values(parts).flatMap(part => part.faces.map(t => t.map(i => part.pts[i]))), ...walls.map(t => t.map(i => shaft[i]))];
  const have = new Set(base.edges.map(([a, b]) => Math.min(a, b) + ',' + Math.max(a, b))), edges = base.edges.slice();
  for (const f of faces) for (const [a, b] of P.sides(f)) { const k = Math.min(a.id, b.id) + ',' + Math.max(a.id, b.id); if (!have.has(k)) { have.add(k); edges.push([Math.min(a.id, b.id), Math.max(a.id, b.id)]); } }
  const planned = new Set([...P.cliques(base.edges), ...faces.map(f => f.map(q => q.id))].map(t => t.slice().sort((a, b) => a - b).join())), named = new Map(fresh.map(q => [q.id, q.name || 'ring']));
  const stray = P.cliques(edges).filter(t => !planned.has(t.join())).map(t => t.map(id => named.get(id) || id).join(' / '));
  if (stray.length) throw new Error(`The thigh skin has faces that were not planned: ${stray.join(', ')}.`);
  const deep = fresh.filter(q => q.deep).map(q => ({ name: q.name, under: -target.at(q.c) }));
  const points = [...kept, ...fresh.map(q => ({ id: q.id, bone: q.bone, local: env.local(q.bone, q.c) }))];
  return { points, edges, B, rings, parts, faces, deep, target };
}
function report(made) {
  const lines = [], mmOf = x => (x * 1000).toFixed(1), tag = q => q.name || q.bone.replace('_R', '') + (q.ring === undefined ? '' : ' ring');
  for (const [name, part] of Object.entries(made.parts)) {
    const lifted = part.pts.map((q, i) => { const most = Math.max(...part.held.map(h => h.lifted[i])); return most > 5e-5 ? `${tag(q)} ${mmOf(most)}` : ''; }).filter(Boolean);
    lines.push(`  ${name}: ${part.pts.length} points, ${part.faces.length} faces; lifted ${lifted.join(', ') || 'none'}`);
  }
  lines.push('  hidden marks, mm under the skin at rest: ' + made.deep.map(d => `${d.name} ${mmOf(d.under)}`).join(', '));
  return lines;
}
if (require.main === module) {
  const output = process.argv[2] || path.join(H.ROOT, 'standard_flesh.json');
  const read = name => JSON.parse(fs.readFileSync(path.join(__dirname, name), 'utf8'));
  const shapes = read('../foot_flesh/shapes.json'), below = read('../shin_flesh/plan.json'), outline = read('../shin_flesh/outline.json'), foot = read('../foot_flesh/plan.json');
  const plan = read('plan.json'), table = read('outline.json'), stores = {}, bones = [...foot.shapes.map(shape => shape[0]), ...below.bones, ...plan.bones];
  const old = fs.existsSync(output) ? JSON.parse(fs.readFileSync(output, 'utf8')) : {};
  const lower = Object.assign({}, below, { cap: plan.shin.cap, rings: [...below.rings.slice(0, -1), plan.shin.top] });
  const bends = below.poses.map(([ankle, tilt]) => ({ ankleR: [ankle, 0, 0], subtalarR: [tilt, 0, 0] }));
  for (const sex of SEXES) {
    const env = makeEnv(sex), leg = shin.build(env, shapes[sex], foot, lower, outline, outline[sex], bends, sex);
    const made = build(env, { points: leg.points, edges: leg.edges, rings: leg.rings, table: { table: outline, rows: outline[sex] } }, plan, table, sex);
    const toes = whole(env, shapes[sex], foot.links), kept = merge(made, toes);
    const load = new Map();
    for (const p of kept.points) load.set(p.bone, (load.get(p.bone) || 0) + 1);
    const heavy = [...load].filter(([, n]) => n > plan.most).map(([bone, n]) => `${bone} ${n}`);
    console.log(`${sex}: ${kept.points.length} points, ${kept.edges.length} links; of them toes and metatarsals ${toes.points.length} points, ${toes.own} links of their shapes, ${toes.edges.length - toes.own} links between shapes`);
    if (process.env.SHOW) for (const line of report(made)) console.log(line);
    if (heavy.length) throw new Error(`More than ${plan.most} points on ${heavy.join(', ')}.`);
    stores[sex] = both(tidy(kept), others(old[sex], bones));
  }
  fs.writeFileSync(output, JSON.stringify(stores));
  console.log('wrote ' + output);
}
module.exports = { build, report };
