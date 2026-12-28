'use strict';
const fs = require('fs'), path = require('path');
const H = require('../foot_flesh/load');
const { makeEnv, tidy, others, SEXES } = require('../foot_flesh/link');
const F = require('./frame'), S = require('./shape'), { fit } = require('./fit');
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const plan = read(path.join(__dirname, 'plan.json')), statues = read(path.join(__dirname, '..', 'hand_flesh', 'outline.json'));
const FILES = { hand: path.join(__dirname, '..', 'hand_flesh', 'shapes.json'), foot: path.join(__dirname, '..', 'foot_flesh', 'shapes.json') };
const names = part => part.digits.flatMap(d => d.bones);
function ground(env, store) {
  const all = Object.values(plan).flatMap(names), foot = others(store, all).points.filter(p => !/^Hand/.test(p.bone));
  return foot.length ? Math.min(...foot.map(p => env.rest(p)[1])) : null;
}
function make(env, sex, store, report) {
  const out = {}, floor = store ? ground(env, store) : null;
  for (const [name, part] of Object.entries(plan)) {
    const chains = part.digits.map(d => F.chain(env, d, part.tip * F.MM)), models = chains.map(c => S.design(env, part, part.statue ? statues[sex] : null, chains, c));
    if (report) report(`${sex} ${name}, points moved outward until every bone is covered:`);
    for (const model of models) if (fit(env, model, part.cover * F.MM, report)) throw new Error(`${sex} ${name}: bone points of ${model.name} are not covered.`);
    const points = [], edges = [];
    let loose = 0;
    for (const model of models) {
      const first = [];
      for (const bone of model.bones) {
        const shape = S.edges(bone), base = points.length;
        first.push(base);
        loose += shape.loose;
        const level = name === 'foot' && floor !== null ? Math.min(floor, Math.min(...env.bone(bone.name).map(v => v[1])) - (part.cover + 0.3) * F.MM) : -Infinity;
        for (const q of shape.pts) {
          const p = F.place(bone.seg, q);
          if (p[1] < level) p[1] = level;
          points.push({ id: points.length + 1, bone: bone.name + '_R', local: env.local(bone.name + '_R', p) });
        }
        for (const [a, b] of shape.edges) edges.push([base + a + 1, base + b + 1]);
      }
      model.joints.forEach((joint, j) => {
        if (!joint) return;
        const from = first[j - 1] + S.points(model.bones[j - 1].rings[0]).length;
        for (const [a, b] of S.strip(joint, model.bones[j - 1].seg, model.bones[j].seg)) edges.push([from + a + 1, first[j] + b + 1]);
      });
    }
    if (loose) throw new Error(`${sex} ${name}: ${loose} points are not on the outside of their shape.`);
    out[name] = { points, edges };
    if (report) report(`${sex} ${name}: ${names(part).length} shapes, ${points.length} points, ${edges.length} links`);
  }
  return out;
}
if (require.main === module) {
  const flesh = read(process.argv[2] || path.join(H.ROOT, 'standard_flesh.json')), files = { hand: read(FILES.hand), foot: read(FILES.foot) };
  for (const sex of SEXES) {
    const made = make(makeEnv(sex), sex, flesh[sex], console.log);
    for (const name of Object.keys(plan)) {
      const keep = others(files[name][sex], names(plan[name])), shift = Math.max(0, ...keep.points.map(p => p.id));
      files[name][sex] = tidy({ points: [...keep.points, ...made[name].points.map(p => Object.assign({}, p, { id: p.id + shift }))], edges: [...keep.edges, ...made[name].edges.map(([a, b]) => [a + shift, b + shift])] });
    }
  }
  for (const name of Object.keys(plan)) { fs.writeFileSync(FILES[name], JSON.stringify(files[name])); console.log('wrote ' + FILES[name]); }
}
module.exports = { plan, make };
