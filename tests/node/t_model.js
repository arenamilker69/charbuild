const H = require('./harness');
const FILES = ['skeleton_fit_geometry.js', 'skeleton_fit_bones.js', 'skeleton_fit_templates.js', 'skeleton_fit_camera.js', 'skeleton_fit_pose.js', 'skeleton_fit_balls.js', 'skeleton_fit_rig.js', 'skeleton_fit_joints.js', 'skeleton_fit_joints_edit.js', 'skeleton_fit_joints_io.js', 'skeleton_fit_joints_view.js'];
const ctx = H.makeContext(FILES);
const R = H.get(ctx, 'SkeletonFitRig'), P = H.get(ctx, 'SkeletonFitPose'), J = H.get(ctx, 'SkeletonFitJoints'), V = H.get(ctx, 'SkeletonFitJointsView');
require('./compat')(J, H.get(ctx, 'SkeletonFitPose'));
let fails = 0, checks = 0;
const ok = (cond, label, extra = '') => { checks++; if (!cond) { fails++; console.log('FAIL', label, extra); } };
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;
const nearV = (a, b, tol = 1e-6) => a.length === b.length && a.every((v, i) => near(v, b[i], tol));
const throws = (fn, label, pattern) => { checks++; try { fn(); fails++; console.log('FAIL (no throw)', label); } catch (e) { if (pattern && !pattern.test(e.message)) { fails++; console.log('FAIL (wrong message)', label, e.message); } } };
let seed = 7;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

for (let k = 0; k < 300; k++) {
  const axis = P.unit([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]), deg = (rnd() * 2 - 1) * 179;
  const m = P.axisMatrix(axis, deg);
  ok(near(P.twistAngle(m, axis), deg, 1e-7), 'twist roundtrip', `${deg} vs ${P.twistAngle(m, axis)}`);
  ok(near(P.rotationAngle(m), Math.abs(deg), 1e-5), 'rotationAngle');
  const e = P.matrixToEuler(m), back = P.eulerMatrix(e);
  ok(nearV(m, back, 1e-9), 'euler roundtrip');
  ok(nearV(P.mul(m, P.transpose(m)), P.IDENTITY, 1e-12), 'orthonormal');
  const e2 = [rnd() * 360 - 180, rnd() * 178 - 89, rnd() * 360 - 180];
  ok(nearV(P.matrixToEuler(P.eulerMatrix(e2)), e2, 1e-7), 'euler->matrix->euler', JSON.stringify(e2));
}
ok(nearV(P.matrixToEuler(P.eulerMatrix([30, 90, 0])), [30, 90, 0], 1e-6), 'gimbal +90');
ok(nearV(P.eulerMatrix(P.matrixToEuler(P.eulerMatrix([30, -90, 40]))), P.eulerMatrix([30, -90, 40]), 1e-9), 'gimbal -90 same rotation');
const Cam = H.get(ctx, 'SkeletonFitCamera');
for (let k = 0; k < 50; k++) {
  const e = [rnd() * 360 - 180, rnd() * 360 - 180, rnd() * 360 - 180], p = [rnd(), rnd(), rnd()];
  ok(nearV(P.mulVec(P.eulerMatrix(e), p), Cam.rotatePoint(p, [0, 0, 0], e), 1e-12), 'eulerMatrix == rotatePoint');
}

const D = J.DEFAULT_META;
ok(Object.keys(D).length === 15, 'default meta count');
ok(D.elbowL.type === 'hinge' && nearV(D.elbowL.axis, [0, 0, 1]) && D.elbowL.limits.min[0] === -150 && D.elbowL.limits.max[0] === 0, 'elbowL default');
ok(D.elbowR.type === 'hinge' && nearV(D.elbowR.axis, [0, 0, 1]) && D.elbowR.limits.min[0] === 0 && D.elbowR.limits.max[0] === 150, 'elbowR mirrored', JSON.stringify(D.elbowR));
ok(nearV(D.kneeR.axis, [1, 0, 0]) && D.kneeR.limits.min[0] === -35 && D.kneeR.limits.max[0] === 150, 'kneeR same as L', JSON.stringify(D.kneeR));
ok(nearV(D.shoulderR.limits.min, [-90, -45, -150]) && nearV(D.shoulderR.limits.max, [90, 135, 100]), 'shoulderR mirrored', JSON.stringify(D.shoulderR.limits));
ok(nearV(D.hipR.limits.min, [-125, -45, -45]) && nearV(D.hipR.limits.max, [30, 45, 30]), 'hipR mirrored', JSON.stringify(D.hipR.limits));
for (const id of P.JOINT_NAMES) ok(J.LABELS[id], 'label ' + id);
for (const id of P.JOINT_NAMES) { const mm = J.mirrorMeta(J.mirrorMeta(D[id])); ok(JSON.stringify(mm) === JSON.stringify(J.cloneMeta(D[id])), 'mirror involution ' + id, JSON.stringify(mm) + ' vs ' + JSON.stringify(D[id])); }

const src = H.loadSource(ctx, 'male');
const fresh = () => { const b = H.makeBody(ctx, src, 'male', 1.722); J.sync(b); return b; };

{
  const body = fresh();
  for (const preset of process.env.LEGACY_TABLE ? ['standing'] : ['standing', 'sitting', 'squatting', 'kneeling', 'allfours', 'elbowsKnees', 'onBelly', 'onBack', 'armsRaised']) {
    R.applyPosePreset(body, preset);
    const before = JSON.stringify(body.joints);
    const changed = J.enforce(body);
    ok(changed.length === 0, 'preset inside defaults: ' + preset, changed.join(','));
    ok(JSON.stringify(body.joints) === before, 'preset untouched: ' + preset);
    J.sync(body);
    ok(body.jointAlerts === null, 'no alerts for ' + preset);
    ok(body.jointOps === null, 'no ops for standard-only body');
  }
}

{
  const body = fresh();
  ok(J.meta(body, 'kneeL').type === 'hinge', 'knee is hinge');
  ok(nearV(J.setValue(body, 'kneeL', [60, 33, 44]), [60, 0, 0]), 'hinge keeps one dof');
  ok(nearV(body.joints.kneeL, [60, 0, 0]), 'knee euler pure X', JSON.stringify(body.joints.kneeL));
  J.setValue(body, 'kneeL', [400, 0, 0]);
  ok(nearV(J.value(body, 'kneeL'), [150, 0, 0]), 'clamped to max');
  J.setValue(body, 'kneeL', [-400, 0, 0]);
  ok(nearV(J.value(body, 'kneeL'), [-35, 0, 0]), 'clamped to min');
  J.setValue(body, 'elbowR', [70, 0, 0]);
  ok(nearV(body.joints.elbowR, [0, 0, 70]), 'elbowR bends +Z');
  J.setValue(body, 'elbowL', [70, 0, 0]);
  ok(nearV(body.joints.elbowL, [0, 0, 0]), 'elbowL cannot bend +Z');
  J.setValue(body, 'elbowL', [-70, 0, 0]);
  ok(nearV(body.joints.elbowL, [0, 0, -70]), 'elbowL bends -Z');
  J.setAxis(body, 'kneeL', [1, 1, 0]);
  J.setValue(body, 'kneeL', [50, 0, 0]);
  ok(near(J.value(body, 'kneeL')[0], 50, 1e-5), 'oblique hinge value', J.value(body, 'kneeL')[0]);
  const rot = P.eulerMatrix(body.joints.kneeL);
  ok(nearV(rot, P.axisMatrix([1, 1, 0], 50), 1e-7), 'oblique hinge rotation is about the axis');
  ok(J.conforms(body, 'kneeL'), 'oblique hinge conforms');
  throws(() => J.setAxis(body, 'kneeL', [0, 0, 0]), 'zero axis', /zeros/);
  throws(() => J.setAxis(body, 'kneeL', [1, NaN, 0]), 'nan axis', /three numbers/);
  J.setAxis(body, 'kneeL', [-1, 0, 0]);
  J.setValue(body, 'kneeL', [40, 0, 0]);
  ok(nearV(body.joints.kneeL, [-40, 0, 0]), 'negative axis hinge', JSON.stringify(body.joints.kneeL));
  ok(near(J.value(body, 'kneeL')[0], 40, 1e-6), 'negative axis value');
}
{
  const body = fresh();
  body.joints.kneeL = [20, 15, -30];
  ok(!J.conforms(body, 'kneeL'), 'off-axis knee does not conform');
  J.sync(body);
  ok(body.jointAlerts && body.jointAlerts.has('kneeL') && body.jointAlerts.size === 1, 'alert raised');
  ok(nearV(body.joints.kneeL, [20, 15, -30]), 'sync does not touch the pose');
  const changed = J.enforce(body);
  ok(changed.length === 1 && changed[0] === 'kneeL', 'enforce reports knee');
  ok(body.joints.kneeL[1] === 0 && body.joints.kneeL[2] === 0, 'projected to hinge', JSON.stringify(body.joints.kneeL));
  J.sync(body);
  ok(body.jointAlerts === null, 'alert cleared');
  body.joints.hipL = [-170, 0, 0];
  ok(!J.conforms(body, 'hipL'), 'ball outside limits');
  J.enforce(body);
  ok(nearV(body.joints.hipL, [-125, 0, 0]), 'ball clamped');
}
{
  const body = fresh();
  ok(nearV(J.setValue(body, 'neck', [500, -500, 10]), [60, -80, 10]), 'ball clamp per axis');
  ok(nearV(body.joints.neck, [60, -80, 10]), 'ball euler stored');
  J.setLimit(body, 'neck', 0, 'max', 20);
  ok(nearV(body.joints.neck, [20, -80, 10]), 'narrowing a limit pulls the value in');
  J.setLimit(body, 'neck', 0, 'min', 50);
  ok(J.meta(body, 'neck').limits.min[0] === 50 && J.meta(body, 'neck').limits.max[0] === 50, 'min above max drags max');
  ok(body.joints.neck[0] === 50, 'value follows');
  J.setLimit(body, 'neck', 1, 'max', 9999);
  ok(J.meta(body, 'neck').limits.max[1] === 180, 'hard limit 180');
  J.setLimit(body, 'neck', 2, 'min', 'abc');
  ok(J.meta(body, 'neck').limits.min[2] === 0, 'non-number becomes 0');
}
{
  const body = fresh();
  J.setValue(body, 'kneeL', [90, 0, 0]);
  J.setType(body, 'kneeL', 'ball');
  ok(J.meta(body, 'kneeL').type === 'ball', 'now ball');
  ok(nearV(J.value(body, 'kneeL'), [45, 0, 0]), 'ball default limits clamp', JSON.stringify(J.value(body, 'kneeL')));
  J.setLimit(body, 'kneeL', 0, 'max', 120);
  J.setValue(body, 'kneeL', [100, 10, -20]);
  J.setType(body, 'kneeL', 'hinge');
  ok(J.meta(body, 'kneeL').limits.max[0] === 150 && J.meta(body, 'kneeL').limits.min[0] === -35, 'hinge limits remembered');
  ok(body.joints.kneeL[1] === 0 && body.joints.kneeL[2] === 0 && body.joints.kneeL[0] > 90, 'twist kept', JSON.stringify(body.joints.kneeL));
  J.setType(body, 'kneeL', 'ball');
  ok(J.meta(body, 'kneeL').limits.max[0] === 120, 'ball limits remembered');
  J.setType(body, 'kneeL', 'fixed');
  ok(nearV(body.joints.kneeL, [0, 0, 0]) && nearV(J.value(body, 'kneeL'), [0, 0, 0]), 'fixed is zero');
  ok(nearV(J.setValue(body, 'kneeL', [50, 50, 50]), [0, 0, 0]) && nearV(body.joints.kneeL, [0, 0, 0]), 'fixed cannot move');
  J.setType(body, 'kneeL', 'slider');
  ok(nearV(J.meta(body, 'kneeL').limits.max, [0.02, 0, 0]), 'slider generic limits');
  ok(nearV(J.setValue(body, 'kneeL', [5, 0, 0]), [0.02, 0, 0]), 'slider clamps metres');
  ok(nearV(body.joints.kneeL, [0, 0, 0]) && body.jointSlide.kneeL === 0.02, 'slider stores slide, no rotation');
  J.sync(body);
  ok(body.jointOps && body.jointOps.kneeL && nearV(body.jointOps.kneeL.shift, [0.02, 0, 0]), 'slider op');
  const rest = body.partBounds.get('Tibia_L').center, posed = R.posedBonePoint(rest, body, 'Tibia_L');
  ok(nearV(posed, [rest[0] + 0.02, rest[1], rest[2]], 1e-9), 'tibia slid 2 cm along X', JSON.stringify(posed));
  const femur = body.partBounds.get('Femur_L').center;
  ok(nearV(R.posedBonePoint(femur, body, 'Femur_L'), femur, 1e-12), 'femur did not move');
  J.setValue(body, 'kneeL', [0, 0, 0]);
  J.sync(body);
  ok(body.jointOps === null && !('kneeL' in body.jointSlide), 'slider back to zero clears op');
  J.restoreDefaults(body, 'kneeL');
  ok(JSON.stringify(J.cloneMeta(J.meta(body, 'kneeL'))) === JSON.stringify(J.cloneMeta(D.kneeL)), 'defaults restored');
  J.setType(body, 'shoulderL', 'hinge'); J.setAxis(body, 'shoulderL', [0, 1, 0]); J.setLimit(body, 'shoulderL', 0, 'min', -100); J.setLimit(body, 'shoulderL', 0, 'max', 30);
  const other = J.mirrorToOtherSide(body, 'shoulderL');
  const mr = J.meta(body, 'shoulderR');
  ok(other === 'shoulderR' && mr.type === 'hinge' && nearV(mr.axis, [0, 1, 0]) && mr.limits.min[0] === -30 && mr.limits.max[0] === 100, 'mirrored hinge', JSON.stringify(mr));
  throws(() => J.mirrorToOtherSide(body, 'neck'), 'neck has no mirror', /mirror/);
}
console.log('model part 1:', checks, 'checks,', fails, 'fails');
module.exports = { H, ctx, R, P, J, V, ok, near, nearV, throws, fresh, src, rnd, done: () => { console.log('TOTAL', checks, 'checks,', fails, 'fails'); process.exit(fails ? 1 : 0); }, counts: () => ({ checks, fails }) };
if (require.main === module) module.exports.done();
