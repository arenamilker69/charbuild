'use strict';
const fs = require('fs'), path = require('path');
const { makeEnv, SEXES } = require('../../foot_flesh/link');
const { chains, sub, add, dot, len, unit } = require('../chain');
const plan = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'plan.json'), 'utf8'));
const work = process.env.SHIN_WORK || path.join(__dirname, '..', '..', 'shin_flesh', 'measure', 'work'), out = {};
for (const sex of SEXES) {
  const env = makeEnv(sex), list = chains(env, plan.fit.skin / 1000), middle = list[2], wrist = env.joint('wristR');
  const way = unit(sub(middle.segments[0].from, wrist)), end = Math.max(...env.bone('Radius').map(v => dot(sub(v, wrist), way)));
  const tip = dot(sub(middle.segments[0].from, wrist), way) + middle.total;
  const web = d => add(d.segments[0].from, d.segments[0].axis, d.hidden * d.segments[0].length);
  out[sex] = { hand: (tip - end) * 1000, span: len(sub(web(list[1]), web(list[4]))) * 1000, digits: Object.fromEntries(list.map(d => [d.name, { free: d.free * 1000, total: d.total * 1000 }])) };
  console.log(sex, JSON.stringify(out[sex]));
}
fs.writeFileSync(path.join(work, 'hand_bones.json'), JSON.stringify(out));
