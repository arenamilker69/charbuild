'use strict';
const fs = require('fs'), path = require('path');
const H = require('../foot_flesh/load');
const { makeEnv, tidy, others, both, SEXES } = require('../foot_flesh/link');
const { join, hull } = require('../foot_flesh/join');
const { fit } = require('./statue');
const { prune } = require('../foot_flesh/prune');

function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function poses(env, spec) {
  const next = random(spec.seed), out = [{}];
  for (let n = 0; n < spec.count; n++) {
    const pose = {};
    for (const joint of spec.joints) {
      const { min, max } = env.range(joint + 'R');
      pose[joint + 'R'] = min.map((low, i) => { const pick = next(), part = next(); return pick < 1 / 3 ? low : pick < 2 / 3 ? max[i] : low + (max[i] - low) * part; });
    }
    out.push(pose);
  }
  return out;
}
function build(env, shapes, plan, table) {
  const fitted = fit(env, shapes, plan, table), store = fitted.store, name = p => p.bone.replace(/_R$/, '');
  const whole = part => {
    const pts = store.points.filter(p => part.bones.includes(name(p))).map(p => ({ id: p.id, bone: name(p), p: env.rest(p) })), used = hull(pts).used;
    return pts.filter((q, i) => used.has(i));
  };
  const parts = plan.parts.map(part => Object.assign({}, part, { toes: part.fingers }));
  const joined = join(env, store, { parts, toes: plan.fingers, spread: plan.spread }, whole);
  const kept = process.env.KEEP ? joined : prune(env, joined.points, joined.edges, poses(env, plan.poses), plan.shapes.map(shape => shape[0]));
  return { joined, kept, moved: fitted.moved };
}
if (require.main === module) {
  const output = process.argv[2] || path.join(H.ROOT, 'standard_flesh.json');
  const read = name => JSON.parse(fs.readFileSync(path.join(__dirname, name), 'utf8'));
  const plan = read('plan.json'), shapes = read('shapes.json'), bones = plan.shapes.map(shape => shape[0]);
  const stores = fs.existsSync(output) ? JSON.parse(fs.readFileSync(output, 'utf8')) : {};
  for (const sex of SEXES) {
    const { joined, kept } = build(makeEnv(sex), shapes[sex], plan), rest = others(stores[sex], bones);
    console.log(`${sex}: shapes ${shapes[sex].points.length} points; joined ${joined.points.length} points, ${joined.edges.length} links; kept ${kept.points.length} points, ${kept.edges.length} links; other flesh in the file ${rest.points.length} points`);
    stores[sex] = both(rest, tidy(kept));
  }
  fs.writeFileSync(output, JSON.stringify(stores));
  console.log('wrote ' + output);
}
module.exports = { build, poses };
