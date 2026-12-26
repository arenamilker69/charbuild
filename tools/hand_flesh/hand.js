'use strict';
const fs = require('fs'), path = require('path');
const H = require('../foot_flesh/load');
const { makeEnv, tidy, others, both, SEXES } = require('../foot_flesh/link');
const { join, hull } = require('../foot_flesh/join');

function build(env, shapes, plan) {
  const name = p => p.bone.replace(/_R$/, '');
  const whole = part => {
    const pts = shapes.points.filter(p => part.bones.includes(name(p))).map(p => ({ id: p.id, bone: name(p), p: env.rest(p) })), used = hull(pts).used;
    return pts.filter((q, i) => used.has(i));
  };
  const parts = plan.parts.map(part => Object.assign({}, part, { toes: part.fingers }));
  return join(env, shapes, { parts, toes: plan.fingers, spread: plan.spread }, whole);
}
if (require.main === module) {
  const output = process.argv[2] || path.join(H.ROOT, 'standard_flesh.json');
  const read = name => JSON.parse(fs.readFileSync(path.join(__dirname, name), 'utf8'));
  const plan = read('plan.json'), shapes = read('shapes.json');
  const stores = fs.existsSync(output) ? JSON.parse(fs.readFileSync(output, 'utf8')) : {};
  for (const sex of SEXES) {
    const joined = build(makeEnv(sex), shapes[sex], plan), rest = others(stores[sex], plan.shapes[sex].map(shape => shape[0]));
    console.log(`${sex}: shapes ${shapes[sex].points.length} points; joined ${joined.points.length} points, ${joined.edges.length} links; other flesh in the file ${rest.points.length} points`);
    stores[sex] = both(rest, tidy(joined));
  }
  fs.writeFileSync(output, JSON.stringify(stores));
  console.log('wrote ' + output);
}
module.exports = { build };
