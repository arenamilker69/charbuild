'use strict';
const fs = require('fs'), path = require('path');
const H = require('../foot_flesh/load');
const { makeEnv, tidy, others, both, SEXES } = require('../foot_flesh/link');
const { whole } = require('../foot_flesh/whole');
const F = require('../digit_flesh/frame');

const output = process.argv[2] || path.join(H.ROOT, 'standard_flesh.json');
const read = name => JSON.parse(fs.readFileSync(path.join(__dirname, name), 'utf8'));
const plan = read('plan.json'), shapes = read('shapes.json'), digits = read(path.join('..', 'digit_flesh', 'plan.json')).hand;
const stores = fs.existsSync(output) ? JSON.parse(fs.readFileSync(output, 'utf8')) : {};
function web(env, rule, first) {
  const digit = digits.digits.find(d => d.name === rule.digit), seg = F.chain(env, digit, digits.tip * F.MM).segments[0], bone = digit.bones[0] + '_R';
  const [x, y, z] = F.coords(seg, env.joint(rule.knuckle + 'R'));
  return [-1, 1].map((side, i) => ({ id: first + i, bone, part: 'web', local: env.local(bone, F.place(seg, [x, y * rule.toward, z * rule.toward + side * rule.apart * F.MM / 2])) }));
}
for (const sex of SEXES) {
  const env = makeEnv(sex), extra = web(env, plan.links.web, Math.max(...shapes[sex].points.map(p => p.id)) + 1);
  const made = whole(env, { points: [...shapes[sex].points, ...extra], edges: shapes[sex].edges }, plan.links), rest = others(stores[sex], plan.shapes[sex].map(shape => shape[0]));
  if (made.points.length !== shapes[sex].points.length + extra.length || made.own !== shapes[sex].edges.length) throw new Error('A shape is not named under links.');
  console.log(`${sex}: ${plan.shapes[sex].length} shapes with ${shapes[sex].points.length} points and ${made.own} links of their own, all kept; ${extra.length} points for the web of the thumb; ${made.edges.length - made.own} links added between shapes; other flesh in the file ${rest.points.length} points`);
  stores[sex] = both(rest, tidy(made));
}
fs.writeFileSync(output, JSON.stringify(stores));
console.log('wrote ' + output);
