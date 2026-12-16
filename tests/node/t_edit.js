const H = require('./harness');
const FILES = ['skeleton_fit_geometry.js', 'skeleton_fit_bones.js', 'skeleton_fit_templates.js', 'skeleton_fit_camera.js', 'skeleton_fit_pose.js', 'skeleton_fit_balls.js', 'skeleton_fit_rig.js', 'skeleton_fit_joints.js', 'skeleton_fit_joints_edit.js', 'skeleton_fit_joints_io.js', 'skeleton_fit_joints_view.js'];
const ctx = H.makeContext(FILES);
const R = H.get(ctx, 'SkeletonFitRig'), P = H.get(ctx, 'SkeletonFitPose'), J = H.get(ctx, 'SkeletonFitJoints');
let fails = 0, checks = 0;
const ok = (cond, label, extra = '') => { checks++; if (!cond) { fails++; console.log('FAIL', label, extra); } };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const throws = (fn, label, pattern) => { checks++; try { fn(); fails++; console.log('FAIL (no throw)', label); } catch (e) { if (pattern && !pattern.test(e.message)) { fails++; console.log('FAIL (wrong message)', label, e.message); } } };
const src = H.loadSource(ctx, 'male');
const T = H.get(ctx, 'SkeletonFitJointTable'), SP = id => T.STANDARD_PATH[id];
const fresh = () => { const b = H.makeBody(ctx, src, 'male', 1.722); J.sync(b); return b; };
const centre = (b, name) => R.posedBonePoint(b.partBounds.get(name).center, b, name);
const state = b => JSON.stringify(J.serialize(b));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const names = b => b.meshes.map(m => m.name);
const LOOP = /carry each other in a loop/;
const mirrored = (b, l, r) => same(J.mirrorMeta(b.jointMeta[l]), { type: b.jointMeta[r].type, axis: b.jointMeta[r].axis, limits: b.jointMeta[r].limits });

{
  const b = fresh();
  ok(J.mirrorOn() === true, 'mirroring is on by default');
  ok(J.own(b, 'kneeL').join() === 'Patella_L,Tibia_L,Fibula_L' || J.own(b, 'kneeL').length === 3, 'knee owns 3', J.own(b, 'kneeL').join());
  ok(J.own(b, 'c7t1').join() === 'C7' && J.own(b, 'c0c1').join() === 'Head' && J.own(b, 'jaw').join() === 'Jaw' && J.own(b, 'hipL').join() === 'Femur_L', 'neck / hip own');
  ok(J.carried(b, 'hipL').join() === 'kneeL' && J.carried(b, 'kneeL').join() === 'ankleL' && J.carried(b, 'ankleL').join() === 'subtalarL' && J.carried(b, 'subtalarL').length === 5, 'carried joints', J.carried(b, 'hipL').join());
  ok(J.carried(b, 'girdleL').join() === 'shoulderL', 'girdle carries shoulder');
  ok(J.pivotBone(b, 'shoulderL') === 'Humerus_L' && J.pivotBone(b, 'kneeR') === 'Femur_R' && J.pivotBone(b, 'girdleL') === 'Sternum', 'stock attach bones');
  ok(J.autoParent(b, 'kneeL') === 'hipL' && J.autoParent(b, 'c7t1') === 't1t2' && J.autoParent(b, 'l5s1') === null && J.autoParent(b, 'girdleL') === 't4t5' && J.autoParent(b, 'jaw') === 'c0c1' && J.autoParent(b, 'wristR') === 'forearmR' && J.autoParent(b, 'forearmR') === 'elbowR' && J.autoParent(b, 'toe3PipL') === 'toe3MtpL', 'automatic carriers');
  ok(J.pairId(b, 'kneeL') === 'kneeR' && J.pairId(b, 'c7t1') === null, 'pair ids');
  ok(!b.jointsWired, 'not wired');
}
{
  const b = fresh();
  J.setValue(b, 'kneeR', [120, 0, 0]); J.setValue(b, 'kneeL', [10, 0, 0]);
  const vr = J.value(b, 'kneeR')[0];
  J.setLimit(b, 'kneeL', 0, 'max', 60); J.sync(b);
  ok(b.jointMeta.kneeL.limits.max[0] === 60 && mirrored(b, 'kneeL', 'kneeR'), 'knee limit mirrors', JSON.stringify(b.jointMeta.kneeR.limits));
  const lim = b.jointMeta.kneeR.limits, now = J.value(b, 'kneeR')[0];
  ok(now >= lim.min[0] - 1e-6 && now <= lim.max[0] + 1e-6 && Math.abs(vr) > 60, 'other side pulled into its new range', now + ' was ' + vr);
  ok(Math.abs(J.value(b, 'kneeL')[0] - 10) < 1e-6, 'edited side keeps its value');
  J.setType(b, 'shoulderL', 'hinge');
  ok(b.jointMeta.shoulderR.type === 'hinge' && mirrored(b, 'shoulderL', 'shoulderR'), 'type mirrors');
  J.setAxis(b, 'shoulderL', [0, 1, 1]);
  ok(mirrored(b, 'shoulderL', 'shoulderR') && Math.abs(b.jointMeta.shoulderR.axis[1]) > 0.5, 'axis mirrors', JSON.stringify(b.jointMeta.shoulderR.axis));
  J.setType(b, 'shoulderL', 'ball');
  ok(b.jointMeta.shoulderR.type === 'ball' && mirrored(b, 'shoulderL', 'shoulderR'), 'type back mirrors with saved limits', JSON.stringify(b.jointMeta.shoulderR.limits));
  J.setValue(b, 'elbowL', [40, 0, 0]);
  ok(same(J.value(b, 'elbowR'), [0, 0, 0]), 'a test value is not mirrored');
  J.setLimit(b, 'c7t1', 0, 'max', 12);
  ok(b.jointMeta.c7t1.limits.max[0] === 12, 'midline joint edits itself only');
  J.restoreDefaults(b, 'kneeL');
  ok(same(b.jointMeta.kneeL.limits, J.DEFAULT_META.kneeL.limits) && same(b.jointMeta.kneeR.limits, J.DEFAULT_META.kneeR.limits), 'restore defaults mirrors');
}
{
  const b = fresh(), stock = b.pivots.shoulderL.slice();
  const target = [stock[0] + 0.02, stock[1] - 0.01, stock[2] + 0.015];
  J.movePivot(b, 'shoulderL', 'Humerus_L', J.localFromRest(b, 'Humerus_L', target)); J.sync(b);
  ok(dist(b.pivots.shoulderL, target) < 2e-6, 'point lands where asked');
  ok(b.jointMeta.shoulderR.pivot && b.jointMeta.shoulderR.pivot.bone === 'Humerus_R', 'point mirrors onto the other bone');
  ok(Math.abs(b.pivots.shoulderR[0] + target[0]) < 2e-6 && dist(b.pivots.shoulderR, [-target[0], target[1], target[2]]) < 0.006, 'mirrored point is the mirror image', JSON.stringify(b.pivots.shoulderR));
  ok(!b.jointsWired && same(P.jointPath(b, 'shoulderL'), SP('shoulderL')), 'moving the point leaves the chain alone');
  const before = b.pivots.shoulderL.slice();
  ok(J.attach(b, 'shoulderL', 'Clavicula_L') === false, 'attach near keeps the spot'); J.sync(b);
  ok(J.pivotBone(b, 'shoulderL') === 'Clavicula_L' && J.pivotBone(b, 'shoulderR') === 'Clavicula_R', 'attach bone changes on both sides');
  ok(dist(b.pivots.shoulderL, before) < 2e-6, 'attach keeps the point where it was', dist(b.pivots.shoulderL, before));
  ok(J.attach(b, 'shoulderL', 'FootDistP5_R') === true, 'attach far jumps'); J.sync(b);
  ok(dist(b.pivots.shoulderL, b.partBounds.get('FootDistP5_R').center) < 2e-6 && J.pivotBone(b, 'shoulderR') === 'FootDistP5_L', 'far attach lands on the bone centre, mirrored');
  const keep = state(b);
  throws(() => J.movePivot(b, 'kneeL', 'HandDistP1_L', [60, 0, 0]), 'too far', /too far from HandDistP1_L/);
  ok(state(b) === keep, 'refused move changes nothing');
  J.restoreDefaults(b, 'shoulderL'); J.sync(b);
  ok(!b.jointMeta.shoulderL.pivot && !b.jointMeta.shoulderR.pivot && dist(b.pivots.shoulderL, stock) < 1e-9, 'restore puts the point back on both sides');
  const mid = b.pivots.c7t1.slice();
  J.movePivot(b, 'c7t1', 'T1', J.localFromRest(b, 'T1', [mid[0], mid[1] + 0.02, mid[2]])); J.sync(b);
  ok(Math.abs(b.pivots.c7t1[1] - mid[1] - 0.02) < 2e-6, 'midline point moves');
}
{
  const b = fresh();
  J.setParent(b, 'kneeL', 'body');
  ok(b.jointMeta.kneeR.parent === 'body' && same(P.jointPath(b, 'kneeR'), ['kneeR']) && same(P.jointPath(b, 'kneeL'), ['kneeL']), 'linked to nothing on both sides');
  ok(J.autoParent(b, 'kneeL') === 'hipL', 'automatic carrier is still known while overridden');
  J.setParent(b, 'kneeL', 'c7t1');
  ok(b.jointMeta.kneeR.parent === 'c7t1' && same(P.jointPath(b, 'kneeR'), SP('c7t1').concat(['kneeR'])), 'midline carrier stays midline');
  J.setParent(b, 'kneeL', 'shoulderL');
  ok(b.jointMeta.kneeR.parent === 'shoulderR' && same(P.jointPath(b, 'kneeR'), SP('shoulderR').concat(['kneeR'])), 'sided carrier flips');
  const keep = state(b);
  throws(() => J.setParent(b, 'kneeL', 'ankleL'), 'loop refused', LOOP);
  ok(state(b) === keep && !P.hasCycle(b), 'loop rolls back');
  J.setParent(b, 'kneeL', null);
  ok(!b.jointMeta.kneeL.parent && !b.jointMeta.kneeR.parent && !b.jointsWired, 'automatic again on both sides');
}
{
  const b = fresh();
  J.removeBone(b, 'kneeL', 'Patella_L');
  ok(J.own(b, 'kneeL').length === 2 && J.own(b, 'hipL').includes('Patella_L') && J.own(b, 'kneeR').length === 2 && J.own(b, 'hipR').includes('Patella_R'), 'bone taken off on both sides');
  J.addBone(b, 'kneeL', 'Patella_L');
  ok(J.own(b, 'kneeL').length === 3 && J.own(b, 'kneeR').length === 3 && Object.keys(b.boneHome).length === 0 && !b.jointsWired, 'bone put back on both sides, no leftovers', JSON.stringify(b.boneHome));
  J.addBone(b, 'shoulderL', 'Scapula_L'); J.sync(b);
  ok(!P.hasCycle(b) && same(P.bonePath(b, 'Scapula_L'), SP('shoulderL')) && same(P.jointPath(b, 'shoulderL'), SP('shoulderL')), 'a joint can move the bone it is attached to', JSON.stringify(P.bonePath(b, 'Scapula_L')));
  ok(same(P.bonePath(b, 'Scapula_R'), SP('shoulderR')) && J.own(b, 'shoulderR').includes('Scapula_R'), 'mirrored');
  const rest = centre(b, 'Scapula_L'), other = centre(b, 'Scapula_R');
  J.setValue(b, 'shoulderL', [0, 0, 40]); J.sync(b);
  ok(dist(centre(b, 'Scapula_L'), rest) > 0.01 && dist(centre(b, 'Scapula_R'), other) < 1e-9, 'the added bone turns with the joint, the other side stays', dist(centre(b, 'Scapula_L'), rest));
  J.setValue(b, 'shoulderL', [0, 0, 0]);
  J.addBone(b, 'hipL', 'Pelvis_L'); J.addBone(b, 'kneeL', 'Femur_L');
  ok(!P.hasCycle(b) && same(P.bonePath(b, 'Pelvis_L'), ['hipL']) && same(P.bonePath(b, 'Femur_L'), ['hipL', 'kneeL']) && same(P.jointPath(b, 'kneeL'), ['hipL', 'kneeL']), 'anchor bones can be taken over', JSON.stringify(P.bonePath(b, 'Femur_L')));
  ok(same(P.bonePath(b, 'Femur_R'), ['hipR', 'kneeR']) && same(P.bonePath(b, 'Pelvis_R'), ['hipR']), 'mirrored anchors');
  J.addBone(b, 'kneeL', 'FootDistP1_L');
  ok(same(P.bonePath(b, 'FootDistP1_L'), ['hipL', 'kneeL']) && same(P.bonePath(b, 'FootDistP1_R'), ['hipR', 'kneeR']), 'a bone from further out can be claimed');
  J.addBone(b, 'shoulderL', 'Radius_L');
  ok(b.boneHome.Radius_L === 'shoulderL' && b.boneHome.Radius_R === 'shoulderR' && same(P.jointPath(b, 'wristL'), SP('shoulderL').concat(['wristL'])), 'taking a forearm bone over');
  J.removeBone(b, 'shoulderL', 'Radius_L');
  ok(b.boneHome.Radius_L === undefined && b.boneHome.Radius_R === undefined && same(P.jointPath(b, 'wristL'), SP('wristL')), 'taking it off again sends it back to its own joint', JSON.stringify(b.boneHome));
  J.clearBones(b, 'kneeL');
  ok(J.own(b, 'kneeL').length === 0 && J.own(b, 'kneeR').length === 0 && same(P.bonePath(b, 'Tibia_R'), ['hipR']), 'clear on both sides', J.own(b, 'kneeR').join());
  J.restoreDefaults(b, 'kneeL');
  ok(J.own(b, 'kneeL').join() === fresh().meshes.filter(m => P.stockHome(m.name) === 'kneeL').map(m => m.name).join() && J.own(b, 'kneeR').length === 3, 'restore brings the stock bones back', J.own(b, 'kneeL').join());
  const c = fresh(), id = J.add(c, { bone: 'Femur_L', local: [0, 0, 0] });
  const twin = J.pairId(c, id);
  ok(J.addBone(c, id, 'Tibia_L') === 'kneeL', 'adding reports the joint the bone came from');
  ok(same(P.bonePath(c, 'Tibia_L'), ['hipL', id]) && same(P.bonePath(c, 'Tibia_R'), ['hipR', twin]) && c.boneHome.Tibia_L === 'hipL' && !J.own(c, 'kneeL').includes('Tibia_L'), 'a custom joint takes a bone over from the joint further out', JSON.stringify(P.bonePath(c, 'Tibia_L')));
  ok(same(P.jointPath(c, 'ankleL'), ['hipL', id, 'ankleL']) && J.autoParent(c, 'ankleL') === id, 'the ankle follows the bone it is anchored on', JSON.stringify(P.jointPath(c, 'ankleL')));
  ok(J.addBone(c, 'kneeL', 'Tibia_L') === id && same(P.bonePath(c, 'Tibia_L'), ['hipL', id, 'kneeL']) && same(P.bonePath(c, 'Tibia_R'), ['hipR', twin, 'kneeR']) && J.own(c, 'kneeR').includes('Tibia_R') && c.boneHome.Tibia_L === undefined, 'and the body joint takes it back', JSON.stringify([P.bonePath(c, 'Tibia_L'), c.boneHome]));
  ok(J.addBone(c, 'kneeL', 'Tibia_L') === null, 'adding a bone twice is a no-op');
  const keep = state(c);
  throws(() => J.addBone(c, 'ankleL', 'Femur_L'), 'bone above with a custom joint on it', LOOP);
  ok(state(c) === keep && !P.hasCycle(c), 'refused bone changes nothing');
  const low = J.add(c, { bone: 'Tibia_L', local: [0, 0, 0] });
  ok(J.addBone(c, low, 'Jaw') === 'jaw' && same(P.bonePath(c, 'Jaw'), ['hipL', id, 'kneeL', low]) && c.boneHome.Jaw === 'kneeL', 'a far bone is taken over as well', JSON.stringify([P.bonePath(c, 'Jaw'), c.boneHome.Jaw]));
  J.removeBone(c, low, 'Jaw');
  ok(same(P.bonePath(c, 'Jaw'), ['hipL', id, 'kneeL']), 'taking it off leaves it with the joint above', JSON.stringify(P.bonePath(c, 'Jaw')));
  ok(J.addBone(c, 'c7t1', 'Jaw') === 'kneeL' && same(P.bonePath(c, 'Jaw'), SP('c7t1')) && c.boneHome.Jaw === 'c7t1' && J.own(c, 'jaw').length === 0, 'the neck can take the jaw bone, the jaw joint then moves nothing', JSON.stringify([P.bonePath(c, 'Jaw'), c.boneHome.Jaw]));
  J.addBone(c, 'jaw', 'Jaw');
  ok(same(P.bonePath(c, 'Jaw'), SP('jaw')) && c.boneHome.Jaw === undefined, 'and it can go home again');
}
{
  const b = fresh(), id = J.add(b, { bone: 'Tibia_L', local: [0.1, 0.2, 0] }), twin = J.pairId(b, id);
  J.sync(b);
  ok(b.customJoints.length === 2 && twin && J.custom(b, twin).bone === 'Tibia_R' && J.pairId(b, twin) === id, 'adding on a left bone adds the right one', JSON.stringify(b.customJoints.map(j => j.bone)));
  ok(J.custom(b, id).name === 'Tibia L joint' && J.custom(b, twin).name === 'Tibia R joint', 'names', J.custom(b, twin).name);
  ok(same(J.custom(b, twin).children, ['Tibia_R']) && Math.abs(b.pivots[twin][0] + b.pivots[id][0]) < 2e-6, 'twin bones and point', JSON.stringify(J.custom(b, twin).children));
  J.setType(b, id, 'ball'); J.setLimit(b, id, 1, 'max', 33);
  ok(J.custom(b, twin).type === 'ball' && same(J.mirrorMeta(J.custom(b, id)).limits, J.custom(b, twin).limits), 'custom motion mirrors', JSON.stringify(J.custom(b, twin).limits));
  J.setValue(b, id, [10, 5, 0]);
  ok(same(J.custom(b, twin).value, [0, 0, 0]), 'custom test value stays on its side');
  J.movePivot(b, id, 'Fibula_L', [0.2, 0.3, 0.1]);
  ok(J.custom(b, twin).bone === 'Fibula_R' && J.custom(b, id).parent === null && J.custom(b, twin).parent === null, 'moved point mirrors, carrier untouched');
  J.movePivot(b, id, 'Jaw', [0.5, 0, 0]); J.sync(b);
  ok(J.custom(b, id).parent === 'kneeL' && J.custom(b, twin).parent === 'kneeR' && J.custom(b, twin).bone === 'Jaw', 'a far move pins the carrier instead of changing it', J.custom(b, id).parent + ' ' + J.custom(b, twin).parent);
  ok(Math.abs(b.pivots[twin][0] + b.pivots[id][0]) < 2e-6 && same(P.jointPath(b, twin), ['hipR', 'kneeR', twin]), 'midline bone, mirrored spot');
  J.rename(b, id, 'Left shin twist');
  ok(J.custom(b, twin).name === 'Right shin twist', 'rename mirrors', J.custom(b, twin).name);
  J.rename(b, id, 'Shin');
  ok(J.custom(b, twin).name === 'Shin (mirror)', 'plain name', J.custom(b, twin).name);
  J.addBone(b, id, 'Fibula_L');
  ok(J.custom(b, twin).children.includes('Fibula_R') && J.own(b, twin).includes('Fibula_R'), 'bone added on both', JSON.stringify(J.custom(b, twin).children));
  J.removeBone(b, id, 'Fibula_L');
  ok(!J.custom(b, twin).children.includes('Fibula_R'), 'bone removed on both');
  J.setParent(b, 'ankleL', id);
  ok(b.jointMeta.ankleR.parent === twin && same(P.jointPath(b, 'ankleR'), ['hipR', 'kneeR', twin, 'ankleR']), 'body joint linked to a custom joint mirrors onto the twin', JSON.stringify(P.jointPath(b, 'ankleR')));
  const round = fresh();
  J.apply(round, J.validate(JSON.parse(state(b)), names(round)), 'all');
  ok(state(round) === state(b), 'file round trip keeps pairs and wiring');
  const gone = J.remove(b, id);
  ok(gone.length === 2 && b.customJoints.length === 0 && !b.jointMeta.ankleL.parent && !b.jointMeta.ankleR.parent && !b.pivots[id] && !b.pivots[twin], 'removing removes the pair and unlinks', JSON.stringify(gone));
  const mid = J.add(b, { bone: 'T5', local: [0, 0, 0] });
  ok(b.customJoints.length === 1 && J.pairId(b, mid) === null, 'midline joint has no pair');
  ok(J.custom(b, mid).children.includes('Rib5_L') && J.custom(b, mid).children.includes('Rib5_R'), 'spine joint lists ribs');
  J.removeBone(b, mid, 'Rib5_L');
  ok(!J.custom(b, mid).children.includes('Rib5_L') && !J.custom(b, mid).children.includes('Rib5_R'), 'midline joint mirrors its own bone list');
  J.addBone(b, mid, 'Rib5_R');
  ok(J.custom(b, mid).children.includes('Rib5_L') && J.custom(b, mid).children.includes('Rib5_R'), 'and back');
  J.setParent(b, 'hipL', mid);
  ok(b.jointMeta.hipR.parent === mid, 'midline custom carrier stays itself');
}
{
  const b = fresh();
  J.setMirror(false);
  const id = J.add(b, { bone: 'Tibia_L', local: [0, 0, 0] });
  ok(b.customJoints.length === 1 && J.pairId(b, id) === null, 'no pair when off');
  J.setLimit(b, 'kneeL', 0, 'max', 50); J.removeBone(b, 'kneeL', 'Patella_L');
  ok(same(b.jointMeta.kneeR.limits, J.DEFAULT_META.kneeR.limits) && J.own(b, 'kneeR').length === 3, 'one side only when off');
  J.setMirror(true);
  J.setLimit(b, id, 0, 'max', 30);
  const twin = J.pairId(b, id);
  ok(b.customJoints.length === 2 && twin && J.custom(b, twin).bone === 'Tibia_R' && J.custom(b, twin).limits.max[0] !== undefined, 'the next edit creates the pair');
  J.setLimit(b, 'kneeL', 0, 'max', 55);
  ok(mirrored(b, 'kneeL', 'kneeR'), 'and body joints mirror again');
  ok(J.own(b, 'kneeR').includes('Patella_R') && !J.own(b, 'kneeL').includes('Patella_L'), 'bones are only mirrored when they change', J.own(b, 'kneeR').join());
  J.setMirror(false);
  ok(J.remove(b, id).length === 1 && b.customJoints.length === 1 && J.custom(b, twin).twin === null, 'remove one side when off');
  J.setMirror(true);
}
{
  const b = fresh();
  J.setMirror(false);
  J.setLimit(b, 'kneeR', 0, 'max', 77); J.movePivot(b, 'kneeR', 'Femur_R', [0, -0.9, 0]);
  J.setMirror(true);
  J.setLimit(b, 'kneeL', 0, 'max', 66);
  ok(mirrored(b, 'kneeL', 'kneeR') && !b.jointMeta.kneeR.pivot, 'editing one side makes the other its mirror image');
}
for (const sex of ['female']) {
  const s2 = H.loadSource(ctx, sex), b = H.makeBody(ctx, s2, sex, 1.6); J.sync(b);
  const id = J.add(b, { bone: 'HandProxP2_R', local: [0, 0.5, 0] }), twin = J.pairId(b, id);
  ok(J.custom(b, twin).bone === 'HandProxP2_L' && J.custom(b, twin).children.length === J.custom(b, id).children.length && J.custom(b, id).children.length === 3, 'finger joint pair, right first', JSON.stringify(J.custom(b, twin).children));
  J.setValue(b, id, [30, 0, 0]); J.sync(b);
  ok(!P.hasCycle(b) && same(P.jointPath(b, twin).slice(-2), ['indexMcpL', twin]), 'twin chain', JSON.stringify(P.jointPath(b, twin)));
}
{
  const std = SP('jaw'), spliced = (home, id) => std.slice(0, std.indexOf(home) + 1).concat([id], std.slice(std.indexOf(home) + 1));
  for (const bone of ['C4', 'C7', 'Head']) {
    const b = fresh(), id = J.add(b, { bone, local: J.localFromRest(b, bone, [0, b.partBounds.get(bone).center[1] - 0.02, b.partBounds.get(bone).center[2] - 0.02]) }); J.sync(b);
    const home = P.stockHome(bone), next = std[std.indexOf(home) + 1];
    ok(J.custom(b, id).children.join() === bone && J.own(b, 'jaw').join() === 'Jaw' && same(P.jointPath(b, 'jaw'), spliced(home, id)) && J.autoParent(b, next) === id && J.carried(b, id).join() === next, `a joint added on ${bone} takes that bone only and carries everything above it`, JSON.stringify([J.custom(b, id).children, P.jointPath(b, 'jaw'), J.carried(b, id)]));
    const head0 = centre(b, 'Head'), jaw0 = centre(b, 'Jaw');
    J.setValue(b, 'jaw', [30, 0, 0]); J.sync(b);
    ok(dist(centre(b, 'Head'), head0) === 0 && dist(centre(b, 'Jaw'), jaw0) > 0.02, `with a joint on ${bone} the jaw still opens`);
    const open = centre(b, 'Jaw');
    J.setValue(b, id, [20, 0, 0]); J.sync(b);
    const gap = dist(centre(b, 'Jaw'), centre(b, 'Head'));
    ok(dist(centre(b, 'Jaw'), open) > 0.005 && Math.abs(gap - dist(open, head0)) < 1e-9, `the joint on ${bone} moves the head and the open jaw as one piece`, JSON.stringify([gap, dist(open, head0)]));
    J.removeBone(b, id, bone); J.sync(b);
    ok(same(P.jointPath(b, 'jaw'), std) && same(P.bonePath(b, 'Jaw'), std), `taking ${bone} off the joint puts the chain back`, JSON.stringify(P.jointPath(b, 'jaw')));
    J.remove(b, id); J.sync(b);
    ok(same(P.jointPath(b, 'jaw'), std) && J.own(b, 'jaw').join() === 'Jaw' && J.own(b, home).includes(bone), `removing the joint on ${bone} puts everything back`);
  }
  const b = fresh(), id = J.add(b, { bone: 'T5', local: [0.5, 0.5, 0.5] }); J.sync(b);
  ok(J.custom(b, id).children.slice().sort().join() === 'Rib5_L,Rib5_R,T5' && same(P.jointPath(b, 'jaw'), spliced('t5t6', id)) && same(P.bonePath(b, 'Rib5_L'), SP('t5t6').concat([id])), 'a joint on a chest vertebra takes its ribs and carries neck and jaw through their links', JSON.stringify(P.jointPath(b, 'jaw')));
  const rib = fresh(), on5 = J.add(rib, { bone: 'Rib5_L', local: [0, 0, 0] }); J.sync(rib);
  ok(J.custom(rib, on5).children.join() === 'Rib5_L' && J.custom(rib, J.pairId(rib, on5)).children.join() === 'Rib5_R' && same(P.jointPath(rib, on5), SP('t5t6').concat([on5])), 'a joint on a rib moves that rib only, with its twin on the other side', JSON.stringify(P.jointPath(rib, on5)));
  const c = fresh(), on = J.add(c, { bone: 'Jaw', local: [0.5, 0.5, 0.5] }); J.sync(c);
  ok(J.custom(c, on).children.join() === 'Jaw' && same(P.jointPath(c, on), std.concat([on])) && J.custom(c, on).twin === null && J.own(c, 'jaw').length === 0, 'a joint added on the jaw sits on top of the jaw joint and has no twin', JSON.stringify(P.jointPath(c, on)));
  const j0 = centre(c, 'Jaw');
  J.setValue(c, 'jaw', [30, 0, 0]); J.sync(c);
  ok(dist(centre(c, 'Jaw'), j0) > 0.02, 'the built-in jaw joint still opens the mouth under it');
  J.remove(c, on); J.sync(c);
  ok(J.own(c, 'jaw').join() === 'Jaw' && Math.abs(J.value(c, 'jaw')[0] - 30) < 1e-9, 'removing it gives the jaw bone back, the opening stays');
}
console.log(`edit: ${checks} checks, ${fails} fails`);
