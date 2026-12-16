const H = require('./harness');
const NEW = ['skeleton_fit_geometry.js', 'skeleton_fit_bones.js', 'skeleton_fit_templates.js', 'skeleton_fit_camera.js', 'skeleton_fit_pose.js', 'skeleton_fit_balls.js', 'skeleton_fit_rig.js', 'skeleton_fit_flesh_fit_geom.js', 'skeleton_fit_flesh_fit.js', 'skeleton_fit_flesh.js', 'skeleton_fit_joints.js', 'skeleton_fit_joints_edit.js', 'skeleton_fit_joints_io.js'];
const OLD = ['skeleton_fit_geometry.js', 'skeleton_fit_bones.js', 'skeleton_fit_templates.js', 'skeleton_fit_camera.js', 'skeleton_fit_rig.js', 'skeleton_fit_flesh_fit_geom.js', 'skeleton_fit_flesh_fit.js', 'skeleton_fit_flesh.js'];
const cn = H.makeContext(NEW), co = H.makeContext(OLD, H.oldRoot());
const Fn = H.get(cn, 'SkeletonFitFlesh'), Fo = H.get(co, 'SkeletonFitFlesh'), Rn = H.get(cn, 'SkeletonFitRig'), Ro = H.get(co, 'SkeletonFitRig');
const J = H.get(cn, 'SkeletonFitJoints'), P = H.get(cn, 'SkeletonFitPose');
let fails = 0, checks = 0;
const ok = (cond, label, extra = '') => { checks++; if (!cond) { fails++; console.log('FAIL', label, extra); } };
const nearV = (a, b, tol) => a && b && a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= tol);
let seed = 99; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const sn = H.loadSource(cn, 'male'), so = H.loadSource(co, 'male');
const bn = H.makeBody(cn, sn, 'male', 1.722), bo = H.makeBody(co, so, 'male', 1.722);
const names = bn.meshes.map(m => m.name);
for (let trial = 0; trial < 6; trial++) {
  const joints = {}; for (const j of Ro.JOINT_NAMES) joints[j] = [0, 1, 2].map(() => Math.round((rnd() * 2 - 1) * 120));
  const bt = {}; for (let k = 0; k < 8; k++) bt[names[Math.floor(rnd() * names.length)]] = { translation: [rnd() * 0.04 - 0.02, rnd() * 0.04 - 0.02, rnd() * 0.04 - 0.02], rotation: [rnd() * 40 - 20, rnd() * 40 - 20, rnd() * 40 - 20] };
  for (const b of [bn, bo]) { b.joints = JSON.parse(JSON.stringify(joints)); b.boneTransforms = JSON.parse(JSON.stringify(bt)); b.yaw = 33 * trial; b.tilt = 11 * trial - 20; b.worldX = 0.4 * trial; b.worldZ = -0.3; b.worldY = 0.1; }
  bn.joints = require('./legacy_pose').carriedJoints(P, bn);
  for (let k = 0; k < 40; k++) {
    const name = names[Math.floor(rnd() * names.length)], world = [rnd() * 2 - 1, rnd() * 2, rnd() * 2 - 1];
    ok(nearV(Fn.worldToBoneLocal(world, bn, name), Fo.worldToBoneLocal(world, bo, name), 1e-8), 'worldToBoneLocal == HEAD ' + name);
    const point = { bone: name, local: [rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1] };
    ok(nearV(Fn.worldPoint(point, bn), Fo.worldPoint(point, bo), 1e-10), 'worldPoint == HEAD');
    ok(nearV(Fn.mirroredWorld(point, bn), Fo.mirroredWorld(point, bo), 1e-10), 'mirroredWorld == HEAD');
    ok(nearV(Fn.worldToBoneLocal(Fn.worldPoint(point, bn), bn, name), point.local, 1e-7), 'round trip');
  }
}
{
  const mk = F => { const store = F.emptyStore(); return store; };
  const stN = mk(Fn), stO = mk(Fo);
  for (const [F, st, b] of [[Fn, stN, bn], [Fo, stO, bo]]) {
    const ids = [];
    for (const [bone, local] of [['Humerus_R', [0.2, 0.5, 0.1]], ['Radius_R', [-0.3, 0.2, 0.4]], ['HandMeta3_R', [0, 0, 0.5]], ['Femur_R', [0.1, 0.1, 0.9]], ['Head', [0.4, 0.2, 0.9]]]) ids.push(F.addPoint(st, b, bone, local).id);
    F.connect(st, ids.slice(0, 3)); F.connect(st, [ids[3], ids[4]]);
  }
  const dn = Fn.buildDrawData(bn, stN, []), dq = Fo.buildDrawData(bo, stO, []);
  for (const key of ['linePositions', 'dotPositions', 'triColors', 'lineColors', 'dotColors']) ok(dn[key].length === dq[key].length && dn[key].every((v, i) => Math.abs(v - dq[key][i]) < 1e-6), 'flesh draw data == HEAD: ' + key);
  const corners = d => { const out = []; for (let i = 0; i < d.triCount; i += 3) out.push([0, 1, 2].map(k => [0, 1, 2].map(a => d.triPositions[(i + k) * 3 + a].toFixed(5)).join(',')).sort().join(' ')); return out.sort(); };
  ok(dn.triPositions.length === dq.triPositions.length && corners(dn).join('|') === corners(dq).join('|'), 'flesh draw data == HEAD: the same triangles, in any order');
  ok(dn.triCount === dq.triCount && dn.lineCount === dq.lineCount && dn.dotCount === dq.dotCount, 'flesh counts');
}
{
  const body = H.makeBody(cn, sn, 'male', 1.722); J.sync(body);
  const store = Fn.emptyStore();
  const pid = Fn.addPoint(store, body, 'Jaw', [0, -0.6, 0.8]).id;
  const point = Fn.findPoint(store, pid);
  const rest = Fn.worldPoint(point, body);
  const id = J.add(body, { bone: 'Jaw', local: J.locate(body, 'Jaw', [0, 1.60, 0.02]) });
  J.setLimit(body, id, 0, 'max', 30); J.setValue(body, id, [30, 0, 0]); J.setValue(body, 'neck', [10, 25, -5]); J.sync(body);
  body.yaw = 50; body.worldX = 0.5;
  const moved = Fn.worldPoint(point, body);
  const viaBone = Rn.transformLocalToWorld(body, Rn.posedBonePoint(Fn.toFitted(point, body), body, 'Jaw'));
  ok(nearV(moved, viaBone, 1e-12), 'flesh point rides the bone through the custom joint');
  ok(Math.hypot(moved[0] - rest[0], moved[1] - rest[1], moved[2] - rest[2]) > 0.01, 'flesh point actually moved');
  ok(nearV(Fn.worldToBoneLocal(moved, body, 'Jaw'), point.local, 1e-9), 'picking on a custom-driven bone inverts exactly');
  const data = Fn.buildDrawData(body, store, []);
  ok(data.dotCount >= 1 && [...data.dotPositions].every(Number.isFinite), 'flesh draw data with custom joints');
  const hp = { bone: 'Head', local: [0.2, 0.2, 0.2] };
  const h1 = Fn.worldPoint(hp, body); J.setValue(body, id, [0, 0, 0]); J.sync(body);
  ok(nearV(Fn.worldPoint(hp, body), h1, 1e-12), 'head flesh ignores the jaw joint');
}
console.log('flesh:', checks, 'checks,', fails, 'fails');
process.exit(fails ? 1 : 0);
