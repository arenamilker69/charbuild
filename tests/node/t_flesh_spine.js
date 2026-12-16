const H = require('./harness');
const FILES = ['skeleton_fit_geometry.js', 'skeleton_fit_bones.js', 'skeleton_fit_templates.js', 'skeleton_fit_camera.js', 'skeleton_fit_pose.js', 'skeleton_fit_balls.js', 'skeleton_fit_rig.js', 'skeleton_fit_flesh_fit_geom.js', 'skeleton_fit_flesh_fit.js', 'skeleton_fit_flesh.js', 'skeleton_fit_joints.js', 'skeleton_fit_joints_edit.js', 'skeleton_fit_joints_io.js'];
const ctx = H.makeContext(FILES);
const F = H.get(ctx, 'SkeletonFitFlesh'), R = H.get(ctx, 'SkeletonFitRig'), J = H.get(ctx, 'SkeletonFitJoints'), P = H.get(ctx, 'SkeletonFitPose'), S = H.get(ctx, 'SkeletonFitSpine'), T = H.get(ctx, 'SkeletonFitJointTable');
let fails = 0, checks = 0;
const ok = (cond, label, extra = '') => { checks++; if (!cond) { fails++; console.log('FAIL', label, extra); } };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const SPOTS = [['Head', [0.4, 0.2, 0.9]], ['Jaw', [0.3, -0.4, 0.8]], ['C1', [0.1, 0.2, -0.8]], ['C4', [0, 0.1, -0.9]], ['C7', [0.2, 0, -0.9]], ['T1', [0, 0.3, -0.9]], ['T6', [0.3, 0.1, -0.9]], ['Rib6_L', [0.8, 0.1, 0.5]], ['Rib6_R', [-0.8, 0.1, 0.5]], ['Sternum', [0.1, 0.3, 0.9]], ['T12', [0, 0, -0.9]], ['L3', [0.4, 0, -0.8]], ['L5', [0, 0.2, -0.9]], ['Sacrum', [0.2, 0.1, -0.7]], ['Pelvis_L', [0.5, 0.2, 0.3]], ['Scapula_L', [0.2, 0.3, -0.8]], ['Humerus_L', [0.2, 0.5, 0.1]], ['HandDistP3_L', [0, 0.2, 0.6]], ['Femur_R', [0.1, 0.1, 0.9]]];
const POSES = [
  ['rest', b => {}],
  ['neck forward, chest turned, back bent', b => { S.bend(b, 'neck', 0, 57.2); S.bend(b, 'chest', 1, 21.4); S.bend(b, 'back', 0, 52); }],
  ['everything to the other side', b => { S.bend(b, 'neck', 0, -58.3); S.bend(b, 'neck', 1, -61.8); S.bend(b, 'neck', 2, -34.3); S.bend(b, 'chest', 0, -14.3); S.bend(b, 'chest', 2, 17.8); S.bend(b, 'back', 1, 6); S.bend(b, 'back', 2, -19.5); }],
  ['mixed, with jaw and arm', b => { S.bend(b, 'neck', 1, 30); S.bend(b, 'neck', 2, 12); S.bend(b, 'chest', 0, 9); S.bend(b, 'back', 2, 10); J.setValue(b, 'jaw', [14, 0.004, 0.002]); J.setValue(b, 'shoulderL', [60, -30, 20]); J.setValue(b, 'elbowL', [80, 0, 0]); J.setValue(b, 'middlePipL', [-50, 0, 0]); }]
];
for (const sex of ['male', 'female']) {
  const source = H.loadSource(ctx, sex), b = H.makeBody(ctx, source, sex, sex === 'male' ? 1.722 : 1.594);
  J.sync(b);
  const store = F.emptyStore(), ids = SPOTS.map(([bone, local]) => F.addPoint(store, b, bone, local).id);
  F.connect(store, ids.slice(0, 4)); F.connect(store, ids.slice(5, 10)); F.connect(store, [ids[11], ids[12], ids[13]]);
  const points = ids.map(id => F.findPoint(store, id)), restFitted = points.map(p => F.toFitted(p, b));
  const restDraw = F.buildDrawData(b, store, []);
  for (const [name, pose] of POSES) {
    R.resetPose(b); pose(b); b.yaw = name === 'rest' ? 0 : 25; b.tilt = name === 'rest' ? 0 : -10; b.worldX = name === 'rest' ? 0 : 0.3; b.worldZ = name === 'rest' ? 0 : -0.2; J.sync(b);
    const tag = `${sex}, ${name}: `;
    ok(!b.jointAlerts, tag + 'no joint outside its limits', b.jointAlerts ? [...b.jointAlerts].join() : '');
    let worst = 0, trip = 0, moved = 0;
    points.forEach((point, i) => {
      const want = R.transformLocalToWorld(b, P.posePoint(b, point.bone, restFitted[i])), got = F.worldPoint(point, b);
      worst = Math.max(worst, dist(want, got));
      const back = F.worldToBoneLocal(got, b, point.bone);
      trip = Math.max(trip, dist(back, point.local));
      moved = Math.max(moved, dist(got, R.transformLocalToWorld({ ...b, yaw: b.yaw, tilt: b.tilt }, restFitted[i])));
    });
    ok(worst < 1e-12, tag + 'every flesh point sits where its bone carries it', String(worst));
    ok(trip < 1e-7, tag + 'world to bone and back gives the stored point', String(trip));
    ok(name === 'rest' ? moved < 1e-12 : moved > 0.05, tag + (name === 'rest' ? 'nothing moves at rest' : 'the pose really moves the flesh'), String(moved));
    const rib = points[7], twin = F.twinBoneOf(rib.bone, b), at = restFitted[7], twinRest = [-at[0], at[1], at[2]];
    ok(rib.bone !== twin && /^Rib6_[LR]$/.test(twin) && dist(F.mirroredWorld(rib, b), R.transformLocalToWorld(b, P.posePoint(b, twin, twinRest))) < 1e-9, tag + 'the mirror twin of a point on a rib is carried by the rib of the other side', `${rib.bone} -> ${twin}`);
    const mid = points[3];
    ok(F.twinBoneOf('C4', b) === 'C4' && dist(F.mirroredWorld(mid, b), F.worldPoint({ bone: 'C4', local: F.mirrorLocal(mid.local, b, 'C4', 'C4') }, b)) < 1e-12, tag + 'a point on a vertebra mirrors on the same vertebra');
    const draw = F.buildDrawData(b, store, []);
    ok(draw.triCount === restDraw.triCount && draw.lineCount === restDraw.lineCount && draw.dotCount === restDraw.dotCount && draw.triCount > 0 && [draw.triPositions, draw.linePositions, draw.dotPositions].every(list => Array.from(list).every(Number.isFinite)), tag + 'the flesh draws with the same counts and finite numbers', JSON.stringify([draw.triCount, draw.lineCount, draw.dotCount]));
  }
  R.resetPose(b); b.yaw = 0; b.tilt = 0; b.worldX = 0; b.worldZ = 0; S.bend(b, 'neck', 0, 40); S.bend(b, 'back', 0, 30); J.sync(b);
  const click = R.transformLocalToWorld(b, P.posePoint(b, 'Head', F.toFitted({ bone: 'Head', local: [0, 0.5, 0.9] }, b)));
  const added = F.addPoint(store, b, 'Head', F.worldToBoneLocal(click, b, 'Head')), p = F.findPoint(store, added.id);
  ok(dist(F.worldPoint(p, b), click) < 1e-9, `${sex}: a flesh point added on the bent body lands under the click`);
  R.resetPose(b); J.sync(b);
  ok(dist(F.worldPoint(p, b), R.transformLocalToWorld(b, F.toFitted({ bone: 'Head', local: [0, 0.5, 0.9] }, b))) < 1e-7, `${sex}: straightened, it sits on the resting skull`);
}
console.log(`flesh on the spine: ${checks} checks, ${fails} fails`);
