'use strict';
const fs = require('fs'), path = require('path');
const H = require('./load');
const { join } = require('./join');
const { whole, merge } = require('./whole');
const SEXES = ['male', 'female'], HEIGHT = 1.722;

function makeEnv(sex) {
  const ctx = H.makeContext(), body = H.makeBody(ctx, H.loadSource(ctx, sex), sex, HEIGHT);
  const J = H.get(ctx, 'SkeletonFitJoints'), R = H.get(ctx, 'SkeletonFitRig'), P = H.get(ctx, 'SkeletonFitPose');
  J.sync(body);
  const half = (box, i) => Math.max(1e-4, (box.max[i] - box.min[i]) * 0.5);
  const rest = point => {
    const box = body.partBounds.get(point.bone);
    return [0, 1, 2].map(i => box.center[i] + point.local[i] * half(box, i));
  };
  const local = (bone, p) => {
    const box = body.partBounds.get(bone);
    return [0, 1, 2].map(i => (p[i] - box.center[i]) / half(box, i));
  };
  const pose = set => {
    J.resetValues(body);
    for (const [id, value] of Object.entries(set || {})) J.setValue(body, id, value);
    return (p, bone) => R.posedBonePoint(p, body, bone);
  };
  const posed = (points, set) => {
    const at = pose(set);
    return new Map(points.map(p => [p.id, at(rest(p), p.bone)]));
  };
  const mesh = bone => body.meshes.find(m => m.name === bone + '_R') || body.meshes.find(m => m.name === bone);
  const bone = name => mesh(name).vertices;
  const bonePosed = name => mesh(name).vertices.map(v => R.posedBonePoint(v, body, mesh(name).name));
  const faces = name => mesh(name).faces;
  const named = name => mesh(name).name;
  const joint = id => { J.resetValues(body); return P.jointPoint(body, id); };
  const range = id => J.meta(body, id).limits;
  return { rest, local, pose, posed, bone, bonePosed, faces, named, joint, range };
}
function tidy({ points, edges }) {
  const id = new Map(points.map((p, i) => [p.id, i + 1]));
  const links = edges.map(([a, b]) => [id.get(a), id.get(b)].sort((x, y) => x - y)).sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  return { nextId: points.length + 1, points: points.map(p => ({ id: id.get(p.id), bone: p.bone, local: p.local })), edges: links };
}
function others(store, bones) {
  const points = (store ? store.points : []).filter(p => !bones.includes(p.bone.replace(/_R$/, ''))), ids = new Set(points.map(p => p.id));
  return { points, edges: (store ? store.edges : []).filter(([a, b]) => ids.has(a) && ids.has(b)) };
}
function both(first, second) {
  const shift = Math.max(0, ...first.points.map(p => p.id));
  return tidy({ points: [...first.points, ...second.points.map(p => Object.assign({}, p, { id: p.id + shift }))], edges: [...first.edges, ...second.edges.map(([a, b]) => [a + shift, b + shift])] });
}
function link(store, sex, plan) {
  const env = makeEnv(sex);
  return merge(join(env, store, plan), whole(env, store, plan.links));
}
if (require.main === module) {
  const input = process.argv[2], output = process.argv[3];
  if (!input || !output) { console.error('Use: node tools/foot_flesh/link.js <flesh with shapes.json> <out.json>'); process.exit(1); }
  const stores = JSON.parse(fs.readFileSync(input, 'utf8')), plan = JSON.parse(fs.readFileSync(path.join(__dirname, 'plan.json'), 'utf8'));
  for (const sex of SEXES) {
    const store = stores[sex];
    if (!store || !store.points.length) continue;
    const joined = link(store, sex, plan);
    console.log(`${sex}: shapes ${store.points.length} points; joined ${joined.points.length} points, ${joined.edges.length} links`);
    stores[sex] = tidy(joined);
  }
  fs.writeFileSync(output, JSON.stringify(stores));
  console.log('wrote ' + output);
}
module.exports = { link, makeEnv, tidy, others, both, SEXES, HEIGHT };
