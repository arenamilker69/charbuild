'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const H = require('../foot_flesh/load');
const { SEXES, HEIGHT } = require('../foot_flesh/link');
const FILES = ['skeleton_fit_flesh_fit_geom.js', 'skeleton_fit_flesh_wrap.js', 'skeleton_fit_flesh_fit.js', 'skeleton_fit_flesh_shade.js', 'skeleton_fit_flesh.js'];

function shapes(sex, list) {
  const ctx = H.makeContext();
  for (const file of FILES) vm.runInContext(fs.readFileSync(path.join(H.ROOT, file), 'utf8'), ctx, { filename: file });
  const body = H.makeBody(ctx, H.loadSource(ctx, sex), sex, HEIGHT), F = H.get(ctx, 'SkeletonFitFlesh'), store = F.emptyStore();
  for (const [bone, points, percent] of list) F.addShape(store, body, bone + '_R', 'polyhedron', percent, points);
  return { nextId: store.nextId, points: store.points, edges: store.edges };
}
if (require.main === module) {
  const output = process.argv[2] || path.join(__dirname, 'shapes.json');
  const plan = JSON.parse(fs.readFileSync(path.join(__dirname, 'plan.json'), 'utf8')), stores = {};
  for (const sex of SEXES) {
    stores[sex] = shapes(sex, plan.shapes[sex]);
    console.log(`${sex}: ${plan.shapes[sex].length} shapes, ${stores[sex].points.length} points, ${stores[sex].edges.length} links`);
  }
  fs.writeFileSync(output, JSON.stringify(stores));
  console.log('wrote ' + output);
}
module.exports = { shapes };
