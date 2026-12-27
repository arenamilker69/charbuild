'use strict';
const fs = require('fs'), path = require('path');
const H = require('../foot_flesh/load');
const { makeEnv, tidy, others, both, SEXES } = require('../foot_flesh/link');
const { wrap } = require('../foot_flesh/join');
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const mean = pts => [0, 1, 2].map(k => pts.reduce((s, q) => s + q.p[k], 0) / pts.length);

function build(env, shapes, links) {
  const key = (a, b) => Math.min(a, b) + ',' + Math.max(a, b), have = new Set(shapes.edges.map(([a, b]) => key(a, b)));
  const edges = shapes.edges.map(e => e.slice()), added = [];
  const has = (a, b) => have.has(key(a, b));
  const add = (a, b) => { if (a !== b && !has(a, b)) { have.add(key(a, b)); edges.push([Math.min(a, b), Math.max(a, b)]); added.push([a, b]); } };
  const at = shapes.points.map(p => ({ id: p.id, bone: p.bone.replace(/_R$/, ''), p: env.rest(p) }));
  const of = bones => {
    const list = [].concat(bones), pts = at.filter(q => list.includes(q.bone));
    for (const bone of list) if (!pts.some(q => q.bone === bone)) throw new Error(`No shape on ${bone}.`);
    return pts;
  };
  const facing = (pts, to) => { const c = mean(pts), d = sub(to, c); return pts.filter(q => dot(sub(q.p, c), d) > 0); };
  for (const bones of links.around || []) wrap(of(bones), add, has);
  for (const [a, b] of links.between || []) { const A = of(a), B = of(b); wrap([...facing(A, mean(B)), ...facing(B, mean(A))], add, has); }
  return { points: shapes.points, edges, added };
}
if (require.main === module) {
  const output = process.argv[2] || path.join(H.ROOT, 'standard_flesh.json');
  const read = name => JSON.parse(fs.readFileSync(path.join(__dirname, name), 'utf8'));
  const plan = read('plan.json'), shapes = read('shapes.json');
  const stores = fs.existsSync(output) ? JSON.parse(fs.readFileSync(output, 'utf8')) : {};
  for (const sex of SEXES) {
    const made = build(makeEnv(sex), shapes[sex], plan.links), rest = others(stores[sex], plan.shapes[sex].map(shape => shape[0]));
    console.log(`${sex}: ${plan.shapes[sex].length} shapes with ${shapes[sex].points.length} points and ${shapes[sex].edges.length} links of their own, all kept; ${made.added.length} links added between shapes; other flesh in the file ${rest.points.length} points`);
    stores[sex] = both(rest, tidy(made));
  }
  fs.writeFileSync(output, JSON.stringify(stores));
  console.log('wrote ' + output);
}
module.exports = { build };
