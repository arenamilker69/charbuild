'use strict';
const fs = require('fs'), path = require('path');
const H = require('../foot_flesh/load');
const { makeEnv, tidy, others, SEXES } = require('../foot_flesh/link');
const { build } = require('./build');
const read = name => JSON.parse(fs.readFileSync(path.join(__dirname, name), 'utf8'));
const plan = read('plan.json'), outline = read('outline.json'), hand = read(path.join('..', 'hand_flesh', 'plan.json')).links.around[0];
const key = (a, b) => (a < b ? a + ',' + b : b + ',' + a);

function make(env, store, sex, report) {
  const rest = others(store, plan.bones), shift = Math.max(0, ...rest.points.map(p => p.id));
  const palm = rest.points.filter(p => hand.includes(p.bone.replace(/_R$/, ''))).map(p => ({ id: p.id, bone: p.bone.replace(/_R$/, ''), p: env.rest(p) }));
  if (palm.length < 4) throw new Error('The hand has no flesh yet: run tools/hand_flesh/hand.js first.');
  const made = build(env, plan, outline, sex, palm, report), load = new Map();
  for (const p of made.points) load.set(p.bone, (load.get(p.bone) || 0) + 1);
  const heavy = [...load].filter(([, n]) => n > plan.most).map(([bone, n]) => `${bone} ${n}`);
  if (heavy.length) throw new Error(`More than ${plan.most} points on ${heavy.join(', ')}.`);
  const place = id => (id < 0 ? -id : id + shift), have = new Set(rest.edges.map(([a, b]) => key(a, b)));
  const edges = made.edges.map(([a, b]) => [place(a), place(b)]).filter(([a, b]) => !have.has(key(a, b))), stray = edges.filter(([a, b]) => a <= shift && b <= shift);
  if (stray.length) throw new Error(`The wrist skin needs ${stray.length} links between two points of the hand that the hand does not have.`);
  report(`  ${made.points.length} points (${[...load].map(([bone, n]) => `${bone.replace(/_R$/, '')} ${n}`).join(', ')}), ${edges.length} links, ${edges.filter(([a, b]) => a <= shift || b <= shift).length} of them to points of the hand`);
  return tidy({ points: [...rest.points, ...made.points.map(p => Object.assign({}, p, { id: p.id + shift }))], edges: [...rest.edges, ...edges] });
}
if (require.main === module) {
  const output = process.argv[2] || path.join(H.ROOT, 'standard_flesh.json'), stores = JSON.parse(fs.readFileSync(output, 'utf8'));
  for (const sex of SEXES) {
    console.log(`${sex}:`);
    stores[sex] = make(makeEnv(sex), stores[sex], sex, console.log);
  }
  fs.writeFileSync(output, JSON.stringify(stores));
  console.log('wrote ' + output);
}
module.exports = { make, plan };
