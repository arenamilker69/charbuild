'use strict';
const fs = require('fs'), path = require('path');
const H = require('../foot_flesh/load');
const { makeEnv, tidy, others, both, SEXES } = require('../foot_flesh/link');
const { join } = require('../foot_flesh/join');
const { prune } = require('../foot_flesh/prune');
const { design } = require('./design');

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
const bonesOf = plan => [...plan.palm, ...plan.digits.flatMap(digit => digit.bones)];
function build(env, plan, sex) {
  const made = design(env, plan, sex), store = made.store, name = p => p.bone.replace(/_R$/, ''), used = new Set(store.points.map(name));
  const parts = plan.parts.map(part => Object.assign({}, part, { toes: part.fingers, bones: part.bones.filter(bone => used.has(bone)) }));
  const whole = part => store.points.filter(p => part.bones.includes(name(p))).map(p => ({ id: p.id, bone: name(p), p: env.rest(p) }));
  const joined = join(env, store, { parts, toes: plan.digits.map(digit => digit.bones), spread: plan.spread }, whole);
  if (process.env.KEEP) return { made, joined, kept: joined };
  const kept = prune(env, joined.points, joined.edges, poses(env, plan.poses), bonesOf(plan));
  const have = new Set(kept.points.map(p => p.id)), links = new Set(kept.edges.map(([a, b]) => Math.min(a, b) + ',' + Math.max(a, b))), edges = kept.edges.slice();
  for (const t of made.flanks) if (t.every(id => have.has(id))) for (let i = 0; i < 3; i++) {
    const a = Math.min(t[i], t[(i + 1) % 3]), b = Math.max(t[i], t[(i + 1) % 3]);
    if (!links.has(a + ',' + b)) { links.add(a + ',' + b); edges.push([a, b]); }
  }
  return { made, joined, kept: { points: kept.points, edges }, mended: edges.length - kept.edges.length };
}
if (require.main === module) {
  const output = process.argv[2] || path.join(H.ROOT, 'standard_flesh.json');
  const plan = JSON.parse(fs.readFileSync(path.join(__dirname, 'plan.json'), 'utf8')), bones = bonesOf(plan);
  const stores = fs.existsSync(output) ? JSON.parse(fs.readFileSync(output, 'utf8')) : {};
  for (const sex of SEXES) {
    const { made, joined, kept, mended } = build(makeEnv(sex), plan, sex), rest = others(stores[sex], bones);
    console.log(`${sex}: placed ${made.store.points.length} points; joined ${joined.points.length} points, ${joined.edges.length} links; kept ${kept.points.length} points, ${kept.edges.length} links${mended ? ` (${mended} put back on the sides of finger bones)` : ''}; other flesh in the file ${rest.points.length} points`);
    if (process.env.SHOW) for (const note of made.notes) console.log('  ' + note);
    stores[sex] = both(rest, tidy(kept));
  }
  fs.writeFileSync(output, JSON.stringify(stores));
  console.log('wrote ' + output);
}
module.exports = { build, poses, bonesOf };
