'use strict';
const fs = require('fs'), path = require('path');
const H = require('../foot_flesh/load');
const { makeEnv, tidy, others, both, SEXES } = require('../foot_flesh/link');
const { whole } = require('../foot_flesh/whole');

const output = process.argv[2] || path.join(H.ROOT, 'standard_flesh.json');
const read = name => JSON.parse(fs.readFileSync(path.join(__dirname, name), 'utf8'));
const plan = read('plan.json'), shapes = read('shapes.json');
const stores = fs.existsSync(output) ? JSON.parse(fs.readFileSync(output, 'utf8')) : {};
for (const sex of SEXES) {
  const made = whole(makeEnv(sex), shapes[sex], plan.links), rest = others(stores[sex], plan.shapes[sex].map(shape => shape[0]));
  if (made.points.length !== shapes[sex].points.length || made.own !== shapes[sex].edges.length) throw new Error('A shape is not named under links.');
  console.log(`${sex}: ${plan.shapes[sex].length} shapes with ${made.points.length} points and ${made.own} links of their own, all kept; ${made.edges.length - made.own} links added between shapes; other flesh in the file ${rest.points.length} points`);
  stores[sex] = both(rest, tidy(made));
}
fs.writeFileSync(output, JSON.stringify(stores));
console.log('wrote ' + output);
