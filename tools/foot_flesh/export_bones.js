const path = require('path'), fs = require('fs');
const H = require(path.join(__dirname, '..', '..', 'tests', 'node', 'harness'));
const WORK = process.env.FOOT_WORK || path.join(__dirname, 'work');
fs.mkdirSync(WORK, { recursive: true });
const FILES = ['skeleton_fit_geometry.js', 'skeleton_fit_bones.js', 'skeleton_fit_templates.js', 'skeleton_fit_camera.js', 'skeleton_fit_pose.js', 'skeleton_fit_balls.js', 'skeleton_fit_rig.js', 'skeleton_fit_joints.js', 'skeleton_fit_joints_edit.js', 'skeleton_fit_joints_io.js'];
const ctx = H.makeContext(FILES);
const J = H.get(ctx, 'SkeletonFitJoints'), P = H.get(ctx, 'SkeletonFitPose');
for (const [sex, height] of [['male', 1.722], ['female', 1.594]]) {
  const src = H.loadSource(ctx, sex);
  const b = H.makeBody(ctx, src, sex, height); J.sync(b);
  const want = n => /^(Foot|Tal_|Cal_|Cub_|Nav_|InterCun_|LatCun_|MedCun_|Tibia_|Fibula_)/.test(n);
  const out = { sex, height, worldY: b.worldY, bones: {}, pivots: {}, meta: {}, bounds: {} };
  for (const m of b.meshes) if (want(m.name)) { out.bones[m.name] = { v: m.vertices, f: m.faces }; const box = b.partBounds.get(m.name); out.bounds[m.name] = { min: box.min, max: box.max, center: box.center }; }
  for (const id of P.JOINT_NAMES) if (/^(ankle|subtalar|toe|knee)/.test(id)) { out.pivots[id] = b.pivots[id]; out.meta[id] = b.jointMeta[id]; }
  fs.writeFileSync(path.join(WORK, `bones_${sex}.json`), JSON.stringify(out));
  console.log(sex, Object.keys(out.bones).length, 'bones', Object.keys(out.pivots).length, 'joints');
}
