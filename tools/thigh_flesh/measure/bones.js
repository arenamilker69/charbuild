'use strict';
const fs = require('fs'), path = require('path');
const H = require('../../foot_flesh/load');
const { SEXES, HEIGHT } = require('../../foot_flesh/link');
const work = process.env.SHIN_WORK || path.join(__dirname, '..', '..', 'shin_flesh', 'measure', 'work');
const NAMES = ['Femur_R', 'Patella_R', 'Pelvis_R', 'Pelvis_L', 'Sacrum', 'Tibia_R', 'Fibula_R'];
fs.mkdirSync(work, { recursive: true });
for (const sex of SEXES) {
  const ctx = H.makeContext(), body = H.makeBody(ctx, H.loadSource(ctx, sex), sex, HEIGHT), bones = {}, joints = {};
  H.get(ctx, 'SkeletonFitJoints').sync(body);
  for (const name of NAMES) {
    const mesh = body.meshes.find(m => m.name === name);
    bones[name] = { v: mesh.vertices.map(p => p.map(x => +x.toFixed(6))), f: mesh.faces };
  }
  for (const id of ['hipR', 'kneeR', 'ankleR']) joints[id] = H.get(ctx, 'SkeletonFitPose').jointPoint(body, id);
  fs.writeFileSync(path.join(work, `bones_${sex}.json`), JSON.stringify({ bones, joints }));
  console.log(sex, Object.entries(bones).map(([name, b]) => `${name} ${b.v.length} points`).join(', '));
}
