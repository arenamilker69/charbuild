const T = require('./t_model.js');
const { H, ctx, R, P, J, V, ok, near, nearV, throws, fresh, rnd } = T;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const center = (body, name) => body.partBounds.get(name).center;
const posedCenter = (body, name) => R.posedBonePoint(center(body, name), body, name);

{
  const body = fresh();
  const at = [0, 1.60, 0.02];
  const local = J.locate(body, 'Jaw', at);
  const id = J.add(body, { bone: 'Jaw', local });
  J.sync(body);
  ok(id === 'custom1', 'first id');
  ok(nearV(body.pivots[id], at, 1e-6), 'pivot lands on the clicked point', JSON.stringify(body.pivots[id]));
  ok(JSON.stringify(J.custom(body, id).children) === '["Jaw"]', 'clicked bone is the child');
  ok(JSON.stringify(P.jointPath(body, id)) === '["neck","custom1"]', 'jaw joint rides the neck', JSON.stringify(P.jointPath(body, id)));
  ok(JSON.stringify(P.bonePath(body, 'Jaw')) === '["neck","custom1"]', 'jaw path');
  ok(JSON.stringify(P.bonePath(body, 'Head')) === '["neck"]', 'head path unchanged');
  ok(J.parentOf(body, id) === 'neck', 'derived parent');
  ok(JSON.stringify(P.movedBones(body, id)) === '["Jaw"]', 'moved bones');
  const jaw0 = posedCenter(body, 'Jaw'), head0 = posedCenter(body, 'Head');
  J.setLimit(body, id, 0, 'min', 0); J.setLimit(body, id, 0, 'max', 30);
  ok(nearV(J.setValue(body, id, [25, 9, 9]), [25, 0, 0]), 'custom hinge value');
  J.sync(body);
  const jaw1 = posedCenter(body, 'Jaw');
  ok(dist(jaw0, jaw1) > 0.005, 'jaw moved', dist(jaw0, jaw1));
  ok(nearV(posedCenter(body, 'Head'), head0, 1e-12), 'head did not move');
  ok(near(dist(jaw1, body.pivots[id]), dist(jaw0, body.pivots[id]), 1e-12), 'jaw keeps its distance to the pivot (pure rotation)', dist(jaw1, body.pivots[id]) - dist(jaw0, body.pivots[id]));
  ok(dist(body.pivots[id], at) < 2e-7, 'pivot rounding stays below a micron', dist(body.pivots[id], at));
  ok(near(jaw1[0], jaw0[0], 1e-9), 'rotation about X keeps x');
  for (let k = 0; k < 20; k++) {
    const p = [rnd() - 0.5, rnd() * 2, rnd() - 0.5];
    ok(nearV(P.unposePoint(body, 'Jaw', P.posePoint(body, 'Jaw', p)), p, 1e-12), 'pose/unpose inverse');
  }
  J.setValue(body, 'neck', [30, 20, -10]); J.sync(body);
  const frame = P.jointFrame(body, id);
  ok(nearV(frame.origin, R.transformJointChain(body.pivots[id], body, ['neck']), 1e-12), 'pivot follows the neck');
  ok(nearV(frame.m, P.eulerMatrix([30, 20, -10]), 1e-12), 'custom frame is carried by the parent');
  const marker = R.jointMarkerPoints(body, id);
  ok(marker.count === 16, 'marker count includes custom');
  ok(nearV([...marker.positions.slice(45, 48)], frame.origin, 1e-6), 'custom marker at the posed pivot');
  ok(near(marker.colors[45], 0.88, 1e-6), 'active marker colour');
  J.setValue(body, id, [0, 0, 0]); J.sync(body);
  ok(nearV(posedCenter(body, 'Jaw'), R.transformJointChain(center(body, 'Jaw'), body, ['neck']), 1e-9), 'jaw closed == legacy pose');
  J.setValue(body, id, [999, 0, 0]);
  ok(J.value(body, id)[0] === 30, 'clamped to custom max');
  J.rename(body, id, '  Jaw hinge  ');
  ok(J.label(body, id) === 'Jaw hinge', 'rename trims');
  ok(J.remove(body, id).length === 1 && !J.custom(body, id), 'removed');
  J.sync(body);
  ok(!(id in body.pivots) && body.jointOps === null, 'pivot + ops cleaned up');
  ok(JSON.stringify(P.bonePath(body, 'Jaw')) === '["neck"]', 'jaw back on the neck chain');
  ok(nearV(posedCenter(body, 'Jaw'), R.transformJointChain(center(body, 'Jaw'), body, ['neck']), 1e-12), 'jaw back to legacy');
}
{
  const body = fresh();
  const prox = 'HandProxP2_L', mid = 'HandMidP2_L', distal = 'HandDistP2_L', meta2 = 'HandMeta2_L';
  const base = [body.partBounds.get(prox).min[0], center(body, prox)[1], center(body, prox)[2]];
  const mcp = J.add(body, { bone: prox, local: J.locate(body, prox, base) });
  J.setChildren(body, mcp, [prox, mid, distal]);
  const tip = [body.partBounds.get(prox).max[0], center(body, prox)[1], center(body, prox)[2]];
  const pip = J.add(body, { bone: prox, local: J.locate(body, prox, tip) });
  ok(JSON.stringify(J.custom(body, pip).children) === '[]', 'second joint on an owned bone starts without children', JSON.stringify(J.custom(body, pip).children));
  J.setChildren(body, pip, [mid, distal]);
  J.sync(body);
  const arm = ['girdleL', 'shoulderL', 'elbowL', 'wristL'];
  ok(JSON.stringify(P.jointPath(body, mcp)) === JSON.stringify([...arm, mcp]), 'mcp path', JSON.stringify(P.jointPath(body, mcp)));
  ok(JSON.stringify(P.jointPath(body, pip)) === JSON.stringify([...arm, mcp, pip]), 'pip nests under mcp', JSON.stringify(P.jointPath(body, pip)));
  ok(JSON.stringify(P.bonePath(body, mid)) === JSON.stringify([...arm, mcp, pip]), 'mid follows both');
  ok(JSON.stringify(P.bonePath(body, prox)) === JSON.stringify([...arm, mcp]), 'prox follows mcp only');
  ok(JSON.stringify(P.bonePath(body, meta2)) === JSON.stringify(arm), 'metacarpal untouched');
  ok(J.parentOf(body, pip) === mcp, 'pip parent is mcp');
  ok(P.movedBones(body, mcp).length === 3 && P.movedBones(body, pip).length === 2, 'moved sets');
  J.setAxis(body, mcp, [0, 1, 0]); J.setAxis(body, pip, [0, 1, 0]);
  J.setLimit(body, mcp, 0, 'max', 90); J.setLimit(body, pip, 0, 'max', 90);
  const meta0 = posedCenter(body, meta2), prox0 = posedCenter(body, prox), mid0 = posedCenter(body, mid);
  J.setValue(body, pip, [60, 0, 0]); J.sync(body);
  ok(nearV(posedCenter(body, prox), prox0, 1e-12), 'pip does not move prox');
  ok(dist(posedCenter(body, mid), mid0) > 0.003, 'pip moves mid');
  J.setValue(body, mcp, [45, 0, 0]); J.sync(body);
  ok(dist(posedCenter(body, prox), prox0) > 0.003, 'mcp moves prox');
  ok(nearV(posedCenter(body, meta2), meta0, 1e-12), 'metacarpal still');
  const pipFrame = P.jointFrame(body, pip);
  ok(near(dist(pipFrame.origin, base), dist(tip, base), 1e-9), 'pip pivot stays one phalanx away from the mcp pivot');
  ok(dist(pipFrame.origin, tip) > 0.003, 'pip pivot moved with mcp');
  R.applyPosePreset(body, 'elbowsKnees'); J.setValue(body, mcp, [45, 0, 0]); J.sync(body);
  for (const name of [prox, mid, distal, meta2, 'Radius_L']) {
    const p = center(body, name);
    ok(nearV(P.unposePoint(body, name, P.posePoint(body, name, p)), p, 1e-12), 'inverse ' + name);
  }
  body.boneTransforms[mid] = { translation: [0.002, 0, 0], rotation: [0, 10, 0] };
  const packed = R.packGeometry(body);
  const pm = body.pickMeshes.find(m => m.name === mid), sm = body.meshes.find(m => m.name === mid);
  ok(nearV(pm.vertices[5], R.posedBonePoint(sm.vertices[5], body, mid), 1e-12), 'packGeometry == posedBonePoint');
  delete body.boneTransforms[mid];
  body.jointTint = new Set(P.movedBones(body, mcp)); body.selectedBones = new Set();
  const tinted = R.packGeometry(body);
  let offset = 0, seenTint = false;
  for (const mesh of body.meshes) { if (mesh.name === prox) { seenTint = near(tinted.colors[offset * 9], 0.63, 1e-6); } offset += mesh.faces.length; }
  ok(seenTint, 'moved bones are tinted');
  const before = JSON.stringify(body.customJoints);
  throws(() => J.setParent(body, mcp, pip), 'parent loop', /loop/);
  ok(JSON.stringify(body.customJoints) === before, 'model unchanged after refused parent');
  throws(() => J.setChildren(body, pip, [prox, mid, distal]), 'two joints on one bone both moving it', /loop/);
  ok(JSON.stringify(body.customJoints) === before, 'model unchanged after refused children');
  ok(!P.hasCycle(body), 'no cycle left behind');
  J.setParent(body, pip, 'body'); J.sync(body);
  ok(JSON.stringify(P.jointPath(body, pip)) === JSON.stringify([pip]), 'body parent detaches');
  J.setParent(body, pip, 'wristL'); J.sync(body);
  ok(JSON.stringify(P.jointPath(body, pip)) === JSON.stringify([...arm, pip]), 'explicit standard parent');
  J.setParent(body, pip, 'nonsense');
  ok(J.custom(body, pip).parent === null, 'unknown parent becomes auto');
  J.setParent(body, pip, pip);
  ok(J.custom(body, pip).parent === null, 'self parent becomes auto');
  J.remove(body, mcp); J.sync(body);
  ok(J.custom(body, pip) && JSON.stringify(P.jointPath(body, pip)) === JSON.stringify([...arm, pip]), 'child joint survives', JSON.stringify(P.jointPath(body, pip)));
  ok(J.add(body, { bone: prox, local: [0, 0, 0] }) === 'custom1', 'freed id is reused');
  throws(() => J.add(body, { bone: 'NoSuchBone', local: [0, 0, 0] }), 'unknown bone', /Click a bone/);
}
{
  const body = fresh();
  const names = body.meshes.map(m => m.name);
  const upper = names.filter(n => /^T\d+$|^Rib|^Sternum$|^L[12]$/.test(n));
  const pivot = center(body, 'L3');
  const id = J.add(body, { bone: 'L3', local: J.locate(body, 'L3', pivot) });
  J.setChildren(body, id, upper);
  J.setLimit(body, id, 0, 'max', 60); J.setValue(body, id, [40, 0, 0]); J.sync(body);
  ok(JSON.stringify(P.jointPath(body, 'neck')) === JSON.stringify([id, 'neck']), 'neck rides the spine joint');
  ok(JSON.stringify(P.bonePath(body, 'Head')) === JSON.stringify([id, 'neck']), 'head follows');
  ok(JSON.stringify(P.bonePath(body, 'HandDistP3_L')) === JSON.stringify([id, 'girdleL', 'shoulderL', 'elbowL', 'wristL']), 'arm follows');
  ok(JSON.stringify(P.bonePath(body, 'Femur_L')) === '["hipL"]' && JSON.stringify(P.bonePath(body, 'Sacrum')) === '[]' && JSON.stringify(P.bonePath(body, 'L3')) === '[]', 'lower body untouched');
  const head = posedCenter(body, 'Head');
  ok(head[2] > center(body, 'Head')[2] + 0.2, 'head leans forward', head[2] - center(body, 'Head')[2]);
  ok(P.movedBones(body, id).length > 100, 'spine joint moves the whole upper body', P.movedBones(body, id).length);
  ok(nearV(R.targetLocalPoint(body, 'head'), head, 1e-12), 'reach target uses the same pose');
  ok(nearV(R.targetLocalPoint(body, 'shoulderL'), P.jointPoint(body, 'shoulderL'), 1e-12), 'shoulder target follows');
  ok(dist(P.jointPoint(body, 'shoulderL'), body.pivots.shoulderL) > 0.1, 'shoulder pivot moved with the spine');
  const obj = R.serializeOBJ(body.meshes, body);
  ok(obj.split('\n').filter(l => l.startsWith('v ')).length === 94047, 'obj export complete');
}
{
  const body = fresh();
  const id = J.add(body, { bone: 'Patella_L', local: [0, 0, 0] });
  J.setType(body, id, 'slider'); J.setAxis(body, id, [0, 1, 0]);
  J.setLimit(body, id, 0, 'min', -0.01); J.setLimit(body, id, 0, 'max', 0.03);
  ok(nearV(J.setValue(body, id, [0.5, 0, 0]), [0.03, 0, 0]), 'slider clamp');
  J.setValue(body, 'hipL', [-90, 0, 0]); J.sync(body);
  const p = posedCenter(body, 'Patella_L');
  J.setValue(body, id, [0, 0, 0]); J.sync(body);
  const p0 = posedCenter(body, 'Patella_L');
  ok(near(dist(p, p0), 0.03, 1e-9), 'slides exactly 3 cm');
  ok(near(p[2] - p0[2], -0.03, 1e-9), 'slide axis is carried by the hip (Y becomes -Z at -90 about X)', JSON.stringify([p[0] - p0[0], p[1] - p0[1], p[2] - p0[2]]));
  J.setType(body, id, 'ball');
  ok(nearV(J.meta(body, id).limits.max, [45, 45, 45]), 'ball generic limits');
  J.setValue(body, id, [10, 20, 30]); J.sync(body);
  const op = body.jointOps[id];
  ok(nearV(op.m, P.eulerMatrix([10, 20, 30]), 1e-12) && op.shift === null, 'ball op');
  J.setType(body, id, 'hinge');
  ok(near(J.value(body, id)[0], P.twistAngle(P.eulerMatrix([10, 20, 30]), [0, 1, 0]), 1e-5), 'ball->hinge keeps the twist about the axis');
  J.setType(body, id, 'fixed'); J.sync(body);
  ok(nearV(J.value(body, id), [0, 0, 0]) && nearV(body.jointOps[id].m, P.IDENTITY, 0), 'fixed custom');
  ok(nearV(posedCenter(body, 'Patella_L'), p0, 1e-12), 'fixed joint leaves the bone at rest');
  R.resetPose(body);
  ok(nearV(J.value(body, id), [0, 0, 0]), 'resetPose zeroes custom values');
}
{
  const src = T.src;
  const a = H.makeBody(ctx, src, 'male', 1.722), b = H.makeBody(ctx, src, 'male', 2.2);
  J.sync(a); J.sync(b);
  const id = J.add(a, { bone: 'Tibia_L', local: [0.2, -0.5, 0.1] });
  J.apply(b, J.validate(JSON.parse(JSON.stringify(J.serialize(a))), b.meshes.map(m => m.name)));
  J.sync(a); J.sync(b);
  const fa = J.boneFrame(a, 'Tibia_L'), fb = J.boneFrame(b, 'Tibia_L');
  ok(nearV(b.pivots[id], [0, 1, 2].map(i => fb.center[i] + [0.2, -0.5, 0.1][i] * fb.half[i]), 1e-9), 'pivot rescaled with the taller body');
  ok(b.pivots[id][1] !== a.pivots[id][1], 'different absolute position');
  a.boneTransforms.Tibia_L = { translation: [0.01, 0.02, 0], rotation: [0, 0, 15] };
  J.sync(a);
  ok(nearV(a.pivots[id], R.posedBonePoint([0, 1, 2].map(i => fa.center[i] + [0.2, -0.5, 0.1][i] * fa.half[i]), { ...a, joints: R.createJointState(), jointOps: null, customJoints: [] }, 'Tibia_L'), 1e-9), 'pivot follows the bone offset');
  ok(nearV(J.localFromRest(a, 'Tibia_L', a.pivots[id]), [0.2, -0.5, 0.1], 1e-6), 'localFromRest inverts restPivot with offsets');
  J.setValue(a, 'hipL', [-60, 10, 5]); J.setValue(a, 'kneeL', [70, 0, 0]); J.setValue(a, id, [20, 0, 0]); J.sync(a);
  const posedPivot = P.posePoint(a, 'Tibia_L', a.pivots[id]);
  ok(nearV(J.locate(a, 'Tibia_L', posedPivot), [0.2, -0.5, 0.1], 1e-6), 'locate undoes pose + offset');
}
{
  const body = fresh();
  body.worldX = 1.2; body.worldY = 0.3; body.worldZ = -0.7; body.yaw = 40; body.tilt = -25;
  for (let k = 0; k < 20; k++) {
    const p = [rnd() - 0.5, rnd() * 2, rnd() - 0.5];
    ok(nearV(R.worldToBodyLocal(body, R.transformLocalToWorld(body, p)), p, 1e-12), 'worldToBodyLocal inverts transformLocalToWorld');
  }
}
console.log('custom part:', T.counts().checks, 'checks,', T.counts().fails, 'fails');
module.exports = T;
if (require.main === module) T.done();
