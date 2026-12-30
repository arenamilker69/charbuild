'use strict';
const fs = require('fs'), path = require('path');
const { makeEnv, tidy, others, SEXES } = require('../foot_flesh/link');
const F = require('./frame'), S = require('./shape'), { fit } = require('./fit'), { hull } = require('../foot_flesh/join');
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const plan = read(path.join(__dirname, 'plan.json')), statues = read(path.join(__dirname, '..', 'hand_flesh', 'outline.json'));
const FILES = { hand: path.join(__dirname, '..', 'hand_flesh', 'shapes.json'), foot: path.join(__dirname, '..', 'foot_flesh', 'shapes.json') };
const WRAPS = { hand: read(path.join(__dirname, '..', 'hand_flesh', 'plan.json')).links.around[0], foot: read(path.join(__dirname, '..', 'foot_flesh', 'plan.json')).parts[0].bones };
const names = part => part.digits.flatMap(d => d.bones);
function settle(models, rest, count) {
  const inside = models.map(m => m.bones[0]), place = (bone, ring) => S.points(ring).map(q => F.place(bone.seg, q));
  for (let round = 0; round < 12; round++) {
    const h = hull([...rest, ...inside.flatMap(bone => bone.rings.flatMap(ring => place(bone, ring)))].map(p => ({ p })));
    let moved = 0;
    models.forEach((m, i) => {
      const ring = inside[i].rings[1], P = place(inside[i], ring);
      for (const k of [0, count - 1, count / 2 - 1, count / 2]) {
        const sign = k === 0 || k === count - 1 ? 1 : -1, way = m.bones[1].seg.back.map(x => x * sign);
        let reach = Infinity;
        for (const f of h.tris) { const along = F.dot(f.n, way); if (along > 1e-9) reach = Math.min(reach, (f.d - F.dot(f.n, P[k])) / along); }
        if (reach > 0.02 * F.MM && reach < Infinity) { ring.lift[k] = (ring.lift[k] || 0) + sign * (reach + 0.5 * F.MM); moved++; }
      }
    });
    if (!moved) return;
  }
}
function make(env, sex, report, shapes) {
  const out = {};
  for (const [name, part] of Object.entries(plan)) {
    const kept = seg => shapes[name].points.filter(p => p.bone === seg.bone + '_R').map(p => Object.assign(F.coords(seg, env.rest(p)), { local: p.local }));
    const chains = part.digits.map(d => F.chain(env, d, part.tip * F.MM)), models = chains.map(c => S.design(env, part, part.statue ? statues[sex] : null, chains, c, kept));
    if (report) report(`${sex} ${name}, points moved outward until every bone is covered:`);
    for (const model of models) if (fit(env, model, part.cover * F.MM, report)) throw new Error(`${sex} ${name}: bone points of ${model.name} are not covered.`);
    const wrapped = models.filter(m => WRAPS[name].includes(m.bones[0].name)), chainBones = new Set(names(part));
    settle(wrapped, shapes[name].points.filter(p => WRAPS[name].includes(p.bone.replace(/_R$/, '')) && !chainBones.has(p.bone.replace(/_R$/, ''))).map(p => env.rest(p)), part.around);
    if (report) report(`${sex} ${name}, again with the first rings on the wrap:`);
    for (const model of models) if (fit(env, model, part.cover * F.MM, report)) throw new Error(`${sex} ${name}: bone points of ${model.name} are not covered.`);
    const points = [], edges = [], roots = new Map(), balls = models.flatMap(m => S.points(m.bones[0].rings[1]).map(q => F.place(m.bones[0].seg, q)[1]));
    const sole = name === 'foot' ? Math.min(...balls) : -Infinity;
    for (const model of models) for (const ring of [model.joints[1].A, model.joints[1].B]) ring.spare = part.root.spare * F.MM;
    let loose = 0;
    for (const model of models) {
      const first = [];
      for (const bone of model.bones) {
        const level = bone === model.bones[0] ? sole : Math.min(sole, Math.min(...env.bone(bone.name).map(v => v[1])) - (part.cover + 0.3) * F.MM);
        if (bone.rings[0].fixed) { const used = S.skin(bone).used; bone.rings[0].pts = bone.rings[0].pts.filter((q, k) => used.has(k)); }
        const shape = S.edges(bone), base = points.length;
        first.push(base);
        loose += shape.loose;
        for (const q of shape.pts) {
          const p = F.place(bone.seg, q);
          if (p[1] < level) p[1] = level;
          points.push({ id: points.length + 1, bone: bone.name + '_R', local: q.local || env.local(bone.name + '_R', p) });
        }
        for (const [a, b] of shape.edges) edges.push([base + a + 1, base + b + 1]);
      }
      roots.set(model.name, { A: first[0] + S.points(model.bones[0].rings[0]).length, B: first[1], seg: model.bones[1].seg });
      model.joints.forEach((joint, j) => {
        if (!joint) return;
        const from = first[j - 1] + S.points(model.bones[j - 1].rings[0]).length;
        for (const [a, b] of S.strip(joint, model.bones[j - 1].seg, model.bones[j].seg)) edges.push([from + a + 1, first[j] + b + 1]);
      });
    }
    const linked = new Set(edges.map(([a, b]) => Math.min(a, b) + ',' + Math.max(a, b)));
    const link = (a, b) => { const key = Math.min(a, b) + ',' + Math.max(a, b); if (!linked.has(key)) { linked.add(key); edges.push([a, b]); } };
    for (const pair of part.neighbours) {
      const [P, Q] = pair.map(digit => roots.get(digit)), n = part.around, right = F.coords(P.seg, Q.seg.from)[1] > 0, sides = n / 2 - 1 - (part.webSides ? 1 : 0);
      const facing = (r, plus) => {
        const k = i => (plus ? i : n - 1 - i);
        if (part.webSides) link(r.A + k(n / 2 - 1) + 1, r.B + k(sides) + 1);
        return [r.A + k(0), r.A + k(1), ...Array.from({ length: sides }, (_, i) => r.B + k(i + 1)), r.A + k(n / 2 - 1)];
      };
      const L = facing(P, right), R = facing(Q, !right), far = (a, b) => Math.hypot(...F.sub(env.rest(points[a]), env.rest(points[b])));
      L.forEach((l, i) => {
        edges.push([l + 1, R[i] + 1]);
        if (i + 1 < L.length) edges.push(far(l, R[i + 1]) <= far(L[i + 1], R[i]) ? [l + 1, R[i + 1] + 1] : [L[i + 1] + 1, R[i] + 1]);
      });
    }
    if (loose) throw new Error(`${sex} ${name}: ${loose} points are not on the outside of their shape.`);
    out[name] = { points, edges };
    if (report) report(`${sex} ${name}: ${names(part).length} shapes, ${points.length} points, ${edges.length} links`);
  }
  return out;
}
if (require.main === module) {
  const files = { hand: read(FILES.hand), foot: read(FILES.foot) };
  for (const sex of SEXES) {
    const made = make(makeEnv(sex), sex, console.log, { hand: files.hand[sex], foot: files.foot[sex] });
    for (const name of Object.keys(plan)) {
      const keep = others(files[name][sex], names(plan[name])), shift = Math.max(0, ...keep.points.map(p => p.id));
      files[name][sex] = tidy({ points: [...keep.points, ...made[name].points.map(p => Object.assign({}, p, { id: p.id + shift }))], edges: [...keep.edges, ...made[name].edges.map(([a, b]) => [a + shift, b + shift])] });
    }
  }
  for (const name of Object.keys(plan)) { fs.writeFileSync(FILES[name], JSON.stringify(files[name])); console.log('wrote ' + FILES[name]); }
}
module.exports = { plan, make };
