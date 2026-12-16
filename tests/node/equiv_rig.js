const H = require('./harness');
const HEAD_ROOT = H.oldRoot();
const NEW = ['skeleton_fit_geometry.js', 'skeleton_fit_bones.js', 'skeleton_fit_templates.js', 'skeleton_fit_camera.js', 'skeleton_fit_pose.js', 'skeleton_fit_balls.js', 'skeleton_fit_rig.js'];
const OLD = ['skeleton_fit_geometry.js', 'skeleton_fit_bones.js', 'skeleton_fit_templates.js', 'skeleton_fit_camera.js', 'skeleton_fit_rig.js'];
const cn = H.makeContext(NEW), co = H.makeContext(OLD, HEAD_ROOT);
const Rn = H.get(cn, 'SkeletonFitRig'), Ro = H.get(co, 'SkeletonFitRig');
const Pn = H.get(cn, 'SkeletonFitPose');
let seed = 12345;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const maxDiff = (a, b) => { if (a.length !== b.length) return Infinity; let m = 0; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i])); return m; };
let worst = 0, fails = 0;
const TOL = 1e-6;
const check = (label, d, tol = 2e-6) => { worst = Math.max(worst, d); if (!(d <= tol)) { fails++; console.log('FAIL', label, d); } };
for (const sex of ['male', 'female']) {
  const sn = H.loadSource(cn, sex), so = H.loadSource(co, sex);
  for (const height of [1.722, 1.5, 2.1]) {
    const bn = H.makeBody(cn, sn, sex, height), bo = H.makeBody(co, so, sex, height);
    check('pivots', maxDiff(Object.keys(bo.pivots).map(k => bn.pivots[k]).flat(), Object.values(bo.pivots).flat()), 0);
    const names = bn.meshes.map(m => m.name);
    for (let trial = 0; trial < 4; trial++) {
      const joints = {};
      for (const j of Ro.JOINT_NAMES) joints[j] = trial === 0 ? [0, 0, 0] : [0, 1, 2].map(() => Math.round((rnd() * 2 - 1) * (trial === 3 ? 180 : 90)));
      if (trial === 2) { joints.shoulderL = [10, 90, 20]; joints.hipR = [5, -90, 33]; }
      const bt = {};
      if (trial >= 2) for (let k = 0; k < 12; k++) {
        const name = names[Math.floor(rnd() * names.length)];
        bt[name] = { translation: [rnd() * 0.04 - 0.02, rnd() * 0.04 - 0.02, rnd() * 0.04 - 0.02], rotation: [rnd() * 40 - 20, rnd() * 40 - 20, rnd() * 40 - 20] };
      }
      for (const [b, R] of [[bn, Rn], [bo, Ro]]) {
        b.joints = JSON.parse(JSON.stringify(joints));
        b.boneTransforms = JSON.parse(JSON.stringify(bt));
        b.selectedBones = new Set(['Head', 'Femur_L']);
        b.tilt = trial * 10; b.yaw = trial * 25; b.worldX = trial * 0.3; b.worldZ = -trial * 0.2;
      }
      bn.joints = require('./legacy_pose').carriedJoints(Pn, bn);
      const t0 = performance.now(); const pn = Rn.packGeometry(bn); const t1 = performance.now(); const po = Ro.packGeometry(bo); const t2 = performance.now();
      if (trial === 1) console.log(sex, height, 'pack new ms', (t1 - t0).toFixed(0), 'old ms', (t2 - t1).toFixed(0));
      check('positions', maxDiff(pn.positions, po.positions));
      check('normals', maxDiff(pn.normals, po.normals), 2e-3);
      check('colors', maxDiff(pn.colors, po.colors), 0);
      check('count', Math.abs(pn.vertexCount - po.vertexCount), 0);
      for (let i = 0; i < bn.pickMeshes.length; i++) {
        const a = bn.pickMeshes[i], b = bo.pickMeshes[i];
        if (a.name !== b.name) { fails++; console.log('FAIL name'); }
        check('box', maxDiff([...a.box.min, ...a.box.max, ...a.box.center], [...b.box.min, ...b.box.max, ...b.box.center]), TOL);
        check('pick verts', maxDiff(a.vertices[0], b.vertices[0]), TOL);
      }
      const mn = Rn.jointMarkerPoints(bn, 'kneeL'), mo = Ro.jointMarkerPoints(bo, 'kneeL'), at = Ro.JOINT_NAMES.map(id => Rn.JOINT_NAMES.indexOf(id)), pick = arr => at.flatMap(i => [arr[i * 3], arr[i * 3 + 1], arr[i * 3 + 2]]);
      check('marker pos', maxDiff(pick(mn.positions), [...mo.positions]));
      check('marker col', maxDiff(pick(mn.colors), [...mo.colors]), 1e-7);
      check('marker count', Math.abs(mn.count - Rn.JOINT_NAMES.length - (mo.count - Ro.JOINT_NAMES.length)), 0);
      for (const target of ['head', 'chest', 'pelvis', 'shoulderL', 'shoulderR', 'elbowL', 'elbowR', 'handL', 'handR', 'hipL', 'hipR', 'kneeL', 'kneeR', 'footL', 'footR', 'bogus'])
        check('target ' + target, maxDiff(Rn.targetLocalPoint(bn, target), Ro.targetLocalPoint(bo, target)), TOL);
      for (const limb of ['handL', 'handR', 'footL', 'footR']) {
        const a = Rn.limbReach(bn, limb), b = Ro.limbReach(bo, limb);
        check('limb ' + limb, maxDiff([...a.base, ...a.endpoint, a.maximum], [...b.base, ...b.endpoint, b.maximum]), TOL);
        const ea = Rn.evaluateReach(bn, bn, limb, 'head', 0.1), eb = Ro.evaluateReach(bo, bo, limb, 'head', 0.1);
        check('reach ' + limb, maxDiff([ea.surfaceGap, ea.endpointGap, ea.maximum], [eb.surfaceGap, eb.endpointGap, eb.maximum]), TOL);
        if (ea.reachable !== eb.reachable || ea.inContact !== eb.inContact) { fails++; console.log('FAIL reach flags'); }
      }
      for (let k = 0; k < 20; k++) {
        const name = names[Math.floor(rnd() * names.length)], p = [rnd(), rnd() * 2, rnd() - 0.5];
        check('posed', maxDiff(Rn.posedBonePoint(p, bn, name), Ro.posedBonePoint(p, bo, name)), TOL);
        check('chain', maxDiff(Rn.transformJointChain(p, bn, Rn.boneChain(name)), Ro.transformJointChain(p, bo, Ro.boneChain(name))), TOL);
      }
      if (trial === 3 && height === 1.722) {
        const a = Rn.serializeOBJ(bn.meshes, bn).split('\n'), b = Ro.serializeOBJ(bo.meshes, bo).split('\n');
        let d = a.length === b.length ? 0 : Infinity;
        for (let i = 0; i < a.length && d !== Infinity; i++) {
          if (a[i] === b[i]) continue;
          const x = a[i].split(' '), y = b[i].split(' ');
          if (x[0] !== 'v' || y[0] !== 'v') { d = Infinity; break; }
          for (let k = 1; k < 4; k++) d = Math.max(d, Math.abs(Number(x[k]) - Number(y[k])));
        }
        check('obj', d, TOL);
        const ja = Rn.buildFitJson(bn, ['a'], null), jb = Ro.buildFitJson(bo, ['a'], null);
        const strip = j => { const c = JSON.parse(JSON.stringify(j)); delete c.joint_pivots_m; delete c.joint_angles_degrees; return JSON.stringify(c); };
        if (strip(ja) !== strip(jb)) { fails++; console.log('FAIL fit json'); }
        if (Object.keys(jb.joint_pivots_m).some(k => JSON.stringify(ja.joint_pivots_m[k]) !== JSON.stringify(jb.joint_pivots_m[k]))) { fails++; console.log('FAIL fit json pivots'); }
        const ray = { eye: [0.3, 1.2, 3], dir: [-0.05, 0.02, -1].map((v, i, arr) => v / Math.hypot(...arr)) };
        const ha = Rn.hitRay([bn], ray), hb = Ro.hitRay([bo], ray);
        if ((ha && ha.name) !== (hb && hb.name) || Math.abs((ha ? ha.distance : 0) - (hb ? hb.distance : 0)) > 1e-9) { fails++; console.log('FAIL hitRay', ha && ha.name, hb && hb.name); }
        else console.log('hitRay ok', ha && ha.name, ha && ha.distance.toFixed(4));
      }
      Rn.resetPose(bn); Ro.resetPose(bo);

    }
  }
}
console.log('worst diff', worst, 'fails', fails);
process.exit(fails ? 1 : 0);
