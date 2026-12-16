const H = require('./harness');
const FILES = ['skeleton_fit_geometry.js', 'skeleton_fit_bones.js', 'skeleton_fit_templates.js', 'skeleton_fit_camera.js', 'skeleton_fit_pose.js', 'skeleton_fit_balls.js', 'skeleton_fit_rig.js', 'skeleton_fit_joints.js', 'skeleton_fit_joints_edit.js', 'skeleton_fit_joints_io.js', 'skeleton_fit_joints_view.js'];
const ctx = H.makeContext(FILES);
const R = H.get(ctx, 'SkeletonFitRig'), P = H.get(ctx, 'SkeletonFitPose'), J = H.get(ctx, 'SkeletonFitJoints'), V = H.get(ctx, 'SkeletonFitJointsView');
require('./compat')(J, H.get(ctx, 'SkeletonFitPose'));
let fails = 0, checks = 0;
const ok = (cond, label, extra = '') => { checks++; if (!cond) { fails++; console.log('FAIL', label, extra); } };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const throws = (fn, label, pattern) => { checks++; try { fn(); fails++; console.log('FAIL (no throw)', label); } catch (e) { if (pattern && !pattern.test(e.message)) { fails++; console.log('FAIL (wrong message)', label, e.message); } } };
const src = H.loadSource(ctx, 'male');
const fresh = () => { const b = H.makeBody(ctx, src, 'male', 1.722); J.sync(b); return b; };
const centre = (b, name) => R.posedBonePoint(b.partBounds.get(name).center, b, name);
const maxDiff = (a, b) => { let m = 0; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i])); return a.length === b.length ? m : Infinity; };
const LOOP = /carry each other in a loop/;
const T = H.get(ctx, 'SkeletonFitJointTable');

{
  const b = fresh();
  ok(!b.jointsWired && Object.keys(b.boneHome).length === 0, 'fresh body has no wiring');
  ok(JSON.stringify(J.children(b, 'kneeL')) === '["Patella_L","Tibia_L","Fibula_L"]' || J.children(b, 'kneeL').length === 3, 'knee direct bones', JSON.stringify(J.children(b, 'kneeL')));
  ok(J.children(b, 'c7t1').join() === 'C7' && J.children(b, 't4t5').slice().sort().join() === 'Rib4_L,Rib4_R,Sternum,T4' && J.children(b, 'hipL').join() === 'Femur_L', 'spine / hip direct bones', JSON.stringify(J.children(b, 't4t5')));
  ok(J.pivotBone(b, 'kneeL') === 'Femur_L' && J.pivotBone(b, 'c7t1') === 'T1', 'stock pivot bones');
  for (const id of P.JOINT_NAMES) ok(b.pivots[id] === b.stockPivots[id], 'stock pivot by reference ' + id);
  let total = 0; for (const id of P.JOINT_NAMES) total += J.children(b, id).length;
  ok(total === b.meshes.filter(m => P.boneChain(m.name).length).length, 'every chained bone has exactly one home');
}
{
  const b = fresh(), stock = b.pivots.kneeL.slice();
  const local = J.localFromRest(b, 'Femur_L', [stock[0] + 0.01, stock[1] + 0.03, stock[2] - 0.02]);
  J.movePivot(b, 'kneeL', 'Femur_L', local); J.sync(b);
  ok(dist(b.pivots.kneeL, [stock[0] + 0.01, stock[1] + 0.03, stock[2] - 0.02]) < 2e-6, 'moved pivot lands where asked', JSON.stringify(b.pivots.kneeL));
  ok(!b.jointsWired, 'a moved pivot alone needs no rewiring');
  const rest = centre(b, 'Tibia_L'), d0 = dist(rest, b.pivots.kneeL);
  J.setValue(b, 'kneeL', [80, 0, 0]); J.sync(b);
  const bent = centre(b, 'Tibia_L');
  ok(dist(bent, rest) > 0.1 && Math.abs(dist(bent, P.jointPoint(b, 'kneeL')) - d0) < 1e-9, 'the knee now turns about the moved pivot');
  ok(dist(P.jointPoint(b, 'kneeL'), b.pivots.kneeL) < 1e-12, 'pivot itself stays put when only the knee bends');
  J.setValue(b, 'hipL', [-40, 0, 10]); J.sync(b);
  ok(Math.abs(dist(centre(b, 'Tibia_L'), P.jointPoint(b, 'kneeL')) - d0) < 1e-9, 'pivot is carried by the hip');
  const o = V.rangeOverlay(b, 'kneeL', 0); ok(o && o.count > 0, 'gizmo builds on a moved joint');
  ok(J.pivotBone(b, 'kneeL') === 'Femur_L', 'pivot bone after move');
  J.movePivot(b, 'kneeL', 'Tibia_L', [0, 0.95, 0]); J.sync(b);
  ok(J.pivotBone(b, 'kneeL') === 'Tibia_L' && JSON.stringify(P.jointPath(b, 'kneeL')) === '["hipL","kneeL"]', 'pivot may sit on a bone the joint moves, carrier unchanged');
  J.restoreDefaults(b, 'kneeL'); J.sync(b);
  ok(b.pivots.kneeL === b.stockPivots.kneeL && !b.jointMeta.kneeL.pivot, 'restore defaults puts the pivot back');
  const c = fresh(); J.movePivot(c, 'hipL', 'Femur_L', [0.4, 0.8, 0.1]); J.sync(c);
  const big = H.makeBody(ctx, src, 'male', 2.0); big.jointMeta = c.jointMeta; big.boneHome = c.boneHome; big.customJoints = []; J.sync(big);
  const rel = (bb) => { const box = bb.partBounds.get('Femur_L'); return [0, 1, 2].map(i => (bb.pivots.hipL[i] - box.center[i]) / ((box.max[i] - box.min[i]) / 2)); };
  ok(maxDiff(rel(c), rel(big)) < 1e-6 && dist(c.pivots.hipL, big.pivots.hipL) > 0.01, 'moved pivot scales with the body', JSON.stringify([rel(c), rel(big)]));
}
{
  const b = fresh();
  J.setChildren(b, 'kneeL', ['Tibia_L', 'Fibula_L']); J.sync(b);
  ok(b.boneHome.Patella_L === 'hipL' && b.jointsWired && JSON.stringify(P.bonePath(b, 'Patella_L')) === '["hipL"]', 'removed bone falls back to the joint above', JSON.stringify(b.boneHome));
  ok(JSON.stringify(P.bonePath(b, 'Tibia_L')) === '["hipL","kneeL"]' && JSON.stringify(P.bonePath(b, 'Tal_L')) === '["hipL","kneeL","ankleL"]', 'other paths unchanged');
  const p0 = centre(b, 'Patella_L'); J.setValue(b, 'kneeL', [90, 0, 0]); J.sync(b);
  ok(dist(p0, centre(b, 'Patella_L')) < 1e-12, 'patella no longer follows the knee');
  J.setValue(b, 'hipL', [-50, 0, 0]); J.sync(b);
  ok(dist(p0, centre(b, 'Patella_L')) > 0.05, 'patella still follows the hip');
  ok(P.movedBones(b, 'kneeL').length === 30 && J.children(b, 'kneeL').length === 2, 'moved count after removal', P.movedBones(b, 'kneeL').length);
  J.setChildren(b, 'kneeL', ['Tibia_L', 'Fibula_L', 'Patella_L']); J.sync(b);
  ok(Object.keys(b.boneHome).length === 0 && !b.jointsWired, 'adding it back clears the override');
}
{
  const b = fresh();
  J.setChildren(b, 'hipL', ['Femur_L', 'Pelvis_L']);
  ok(b.boneHome.Pelvis_L === 'hipL' && !P.hasCycle(b) && JSON.stringify(P.bonePath(b, 'Pelvis_L')) === '["hipL"]' && JSON.stringify(P.jointPath(b, 'hipL')) === '["hipL"]', 'a joint can move the bone it is anchored on');
  J.setChildren(b, 'hipL', ['Femur_L']);
  ok(Object.keys(b.boneHome).length === 0 && !b.jointsWired && !P.hasCycle(b), 'and give it back');
  J.setChildren(b, 'l5s1', J.children(b, 'l5s1').concat(['Pelvis_L']));
  ok(b.boneHome.Pelvis_L === 'l5s1', 'a bone without a joint can be given to one');
  J.setChildren(b, 'l5s1', J.children(b, 'l5s1').concat(['Sacrum']));
  ok(b.boneHome.Pelvis_L === 'l5s1' && b.boneHome.Sacrum === 'l5s1' && !P.hasCycle(b) && JSON.stringify(P.jointPath(b, 'l5s1')) === '["l5s1"]', 'the lowest spine joint can move the sacrum', JSON.stringify(b.boneHome));
  J.setChildren(b, 'l5s1', J.children(b, 'l5s1').filter(n => n !== 'Sacrum'));
  ok(b.boneHome.Pelvis_L === 'l5s1' && b.boneHome.Sacrum === undefined, 'earlier edits survive', JSON.stringify(b.boneHome));
  J.setChildren(b, 'l5s1', J.children(b, 'l5s1').filter(n => n !== 'L5'));
  ok(b.boneHome.L5 === 'none' && JSON.stringify(P.bonePath(b, 'L5')) === '[]', 'removing from a top joint leaves the bone with the body');
  J.restoreDefaults(b, 'l5s1');
  ok(Object.keys(b.boneHome).length === 0, 'restore defaults clears bone edits of that joint', JSON.stringify(b.boneHome));
  J.setChildren(b, 'elbowL', J.children(b, 'elbowL').concat(['HandCapitatum_L']));
  ok(b.boneHome.HandCapitatum_L === 'elbowL' && !J.children(b, 'wristL').includes('HandCapitatum_L') && J.children(b, 'elbowL').includes('HandCapitatum_L'), 'adding to one joint takes it from the other');
  J.restoreDefaults(b, 'wristL');
  ok(Object.keys(b.boneHome).length === 0, 'restoring the stock owner takes the bone back');
}
{
  const b = fresh();
  J.setParent(b, 'ankleL', 'body'); J.sync(b);
  ok(JSON.stringify(P.jointPath(b, 'ankleL')) === '["ankleL"]' && JSON.stringify(P.bonePath(b, 'Tal_L')) === '["ankleL"]' && b.jointsWired, 'ankle carried by nothing');
  const t0 = centre(b, 'Tal_L'); J.setValue(b, 'kneeL', [70, 0, 0]); J.sync(b);
  ok(dist(t0, centre(b, 'Tal_L')) < 1e-12, 'foot ignores the knee now');
  J.setParent(b, 'ankleL', null);
  ok(b.jointMeta.ankleL.parent === undefined && !b.jointsWired, 'automatic again');
  throws(() => J.setParent(b, 'kneeL', 'ankleL'), 'knee cannot be carried by the ankle it carries', LOOP);
  ok(b.jointMeta.kneeL.parent === undefined && !b.jointsWired, 'rolled back');
  J.setParent(b, 'wristL', 'shoulderL');
  ok(JSON.stringify(P.jointPath(b, 'wristL')) === JSON.stringify(T.STANDARD_PATH.shoulderL.concat(['wristL'])), 'wrist carried by the shoulder, skipping the elbow');
  J.restoreDefaults(b, 'wristL');
  ok(b.jointMeta.wristL.parent === undefined && JSON.stringify(P.jointPath(b, 'wristL')) === JSON.stringify(T.STANDARD_PATH.wristL) && T.STANDARD_PATH.wristL.slice(-6).join() === 't4t5,girdleL,shoulderL,elbowL,forearmL,wristL', 'restore defaults clears the carrier');
}
{
  let seed = 99; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const a = fresh(), b = fresh();
  for (const [id, parent] of [['kneeL', 'hipL'], ['ankleR', 'kneeR'], ['wristL', 'forearmL'], ['shoulderR', 'girdleR'], ['l5s1', 'body'], ['c7t1', 't1t2'], ['girdleL', 't4t5'], ['hipL', 'body']]) J.setParent(b, id, parent);
  ok(b.jointsWired, 'explicit wiring is on');
  for (let k = 0; k < 4; k++) {
    for (const id of P.JOINT_NAMES) { const e = [0, 1, 2].map(() => Math.round((rnd() * 2 - 1) * 120)); a.joints[id] = e.slice(); b.joints[id] = e.slice(); }
    J.sync(a); J.sync(b);
    const ga = R.packGeometry(a), gb = R.packGeometry(b);
    ok(maxDiff(ga.positions, gb.positions) < 2e-6, 'same geometry via built paths', maxDiff(ga.positions, gb.positions));
  }
}
{
  const b = fresh();
  const id = J.add(b, { bone: 'L3', local: [0, 0, 0] }); J.sync(b);
  ok(JSON.stringify(P.jointPath(b, 'l2l3')) === JSON.stringify(['l5s1', 'l4l5', 'l3l4', id, 'l2l3']) && JSON.stringify(J.custom(b, id).children) === '["L3"]', 'the joint above is carried by the custom spine joint', JSON.stringify(P.jointPath(b, 'l2l3')));
  J.setChildren(b, 'l3l4', []); J.sync(b);
  ok(b.boneHome.L3 === 'l4l5' && JSON.stringify(P.bonePath(b, 'L3')) === JSON.stringify(['l5s1', 'l4l5', id]), 'a bone taken off its spine joint stays with the custom joint', JSON.stringify([b.boneHome, P.bonePath(b, 'L3')]));
  const j0 = centre(b, 'Head'); J.setValue(b, 'l3l4', [10, 0, 0]); J.sync(b);
  ok(dist(j0, centre(b, 'Head')) < 1e-12, 'the bones above ignore the emptied joint');
  J.setValue(b, id, [25, 0, 0]); J.sync(b);
  ok(dist(j0, centre(b, 'Head')) > 0.05, 'they follow the custom joint');
  J.setParent(b, 'hipL', id);
  ok(b.jointMeta.hipL.parent === id && P.jointPath(b, 'hipL').slice(-2)[0] === id, 'body joint carried by a custom joint');
  J.remove(b, id); J.sync(b);
  ok(b.jointMeta.hipL.parent === undefined && JSON.stringify(P.jointPath(b, 'hipL')) === '["hipL"]', 'removing the custom joint frees the body joint');
}
{
  const b = fresh();
  J.movePivot(b, 'kneeL', 'Femur_L', [0.1, -0.8, 0.2]);
  J.setChildren(b, 'kneeL', ['Tibia_L', 'Fibula_L']);
  J.setParent(b, 'wristL', 'shoulderL');
  const cid = J.add(b, { bone: 'HandProxP2_L', local: [0, 0, 0] });
  J.setParent(b, 'ankleR', cid);
  J.setValue(b, 'kneeL', [40, 0, 0]); J.sync(b);
  const file = JSON.parse(JSON.stringify(J.serialize(b)));
  ok(file.version === 3 && file.bones.Patella_L === 'hipL' && file.standard.kneeL.pivot.bone === 'Femur_L' && file.standard.wristL.parent === 'shoulderL' && file.standard.ankleR.parent === cid && file.standard.c7t1.pivot === undefined, 'file carries the wiring', JSON.stringify(file.bones));
  const names = b.meshes.map(m => m.name);
  for (const mode of ['all', 'custom', 'none']) {
    const c = fresh(); if (mode === 'custom') c.joints = JSON.parse(JSON.stringify(b.joints));
    J.apply(c, J.validate(JSON.parse(JSON.stringify(file)), names), mode); J.sync(c);
    ok(JSON.stringify(c.boneHome) === JSON.stringify(b.boneHome) && JSON.stringify(c.jointMeta.kneeL.pivot) === JSON.stringify(b.jointMeta.kneeL.pivot) && c.jointMeta.wristL.parent === 'shoulderL' && c.jointMeta.ankleR.parent === cid && c.jointsWired, `apply ${mode} restores the wiring`);
    ok(dist(c.pivots.kneeL, b.pivots.kneeL) < 1e-12, `apply ${mode} restores the pivot`);
    for (const n of ['Patella_L', 'Tal_R', 'HandMeta3_L']) ok(JSON.stringify(P.bonePath(c, n)) === JSON.stringify(P.bonePath(b, n)), `apply ${mode} path ${n}`);
    if (mode !== 'none') ok(maxDiff(R.packGeometry(c).positions, R.packGeometry(b).positions) < 1e-9, `apply ${mode} same geometry`);
    ok(JSON.stringify(J.serialize(c, false)) === JSON.stringify(J.serialize(b, false)), `apply ${mode} serializes the same`);
  }
  const d = fresh(); J.copySetup(b, d); J.sync(d);
  ok(JSON.stringify(d.boneHome) === JSON.stringify(b.boneHome) && d.jointMeta.kneeL.pivot.bone === 'Femur_L' && JSON.stringify(d.joints.kneeL) === '[0,0,0]', 'copy setup carries the wiring, keeps the pose');
  const old = JSON.parse(JSON.stringify(file)); delete old.bones; for (const id of P.JOINT_NAMES) { delete old.standard[id].pivot; delete old.standard[id].parent; }
  const e = fresh(); J.apply(e, J.validate(old, names), 'none'); J.sync(e);
  ok(Object.keys(e.boneHome).length === 0 && !e.jointMeta.kneeL.pivot && !e.jointsWired && e.pivots.kneeL === e.stockPivots.kneeL, 'files without wiring load with stock wiring');
  const bad = (edit, pattern, label) => { const f = JSON.parse(JSON.stringify(file)); edit(f); throws(() => J.validate(f, names), label, pattern); };
  bad(f => { f.bones = []; }, /"bones" is not an object/, 'bones list refused');
  bad(f => { f.bones.Tibia_L = 'custom9'; }, /unknown joint/, 'bones target refused');
  bad(f => { f.standard.kneeL.pivot = { bone: 'Femur_L', local: [0, 'x', 0] }; }, /kneeL has no valid position/, 'bad pivot refused');
  { const f = JSON.parse(JSON.stringify(file)); f.bones.Femur_L = 'kneeL'; ok(J.validate(f, names).bones.Femur_L === 'kneeL', 'anchor bone on its own joint loads'); }
  bad(f => { f.standard.kneeL.parent = 'ankleL'; }, /loop/, 'looping carriers refused');
  bad(f => { f.standard.kneeL.parent = 'ankleL'; }, /loop/, 'looping carrier refused');
  const f2 = JSON.parse(JSON.stringify(file)); f2.bones.NoSuchBone = 'kneeL'; f2.bones.Tibia_L = 'kneeL'; f2.standard.hipL.pivot = { bone: 'NoSuchBone', local: [0, 0, 0] }; f2.standard.hipR.parent = 'ghost'; f2.standard.elbowL.parent = 'elbowL';
  const v2 = J.validate(f2, names);
  ok(v2.bones.NoSuchBone === undefined && v2.bones.Tibia_L === undefined && !v2.standard.hipL.pivot && !v2.standard.hipR.parent && !v2.standard.elbowL.parent, 'unknown bones, stock homes and bad carriers are dropped', JSON.stringify(v2.bones));
}
{
  const b = fresh();
  J.setMirror(true);
  J.movePivot(b, 'kneeL', 'Femur_L', [0.3, -0.85, 0.1]);
  J.removeBone(b, 'kneeL', 'Patella_L');
  J.setParent(b, 'kneeL', 'hipL');
  J.setMirror(false);
  const other = J.pairId(b, 'kneeL'); J.sync(b);
  ok(other === 'kneeR' && b.jointMeta.kneeR.pivot.bone === 'Femur_R' && b.jointMeta.kneeR.parent === 'hipR' && b.boneHome.Patella_R === 'hipR' && J.children(b, 'kneeR').join() === 'Tibia_R,Fibula_R', 'mirror copies position, carrier and bones', JSON.stringify([b.jointMeta.kneeR, b.boneHome]));
  ok(Math.abs(b.pivots.kneeL[0] + b.pivots.kneeR[0]) < 2e-4 && Math.abs(b.pivots.kneeL[1] - b.pivots.kneeR[1]) < 2e-4 && Math.abs(b.pivots.kneeL[2] - b.pivots.kneeR[2]) < 2e-4, 'mirrored pivot is the reflection', JSON.stringify([b.pivots.kneeL, b.pivots.kneeR]));
  J.setMirror(true); J.restoreDefaults(b, 'kneeL'); J.setMirror(false); J.sync(b);
  ok(!b.jointMeta.kneeR.pivot && !b.jointMeta.kneeR.parent && Object.keys(b.boneHome).length === 0 && b.pivots.kneeR === b.stockPivots.kneeR, 'mirroring a default joint clears the other side');
}
{
  const b = fresh();
  J.movePivot(b, 'kneeL', 'Femur_L', [0, 0, 0]); b.boneHome.Ghost = 'kneeL'; b.jointMeta.hipL.pivot = { bone: 'Ghost', local: [0, 0, 0] }; b.jointMeta.hipR.parent = 'custom77';
  J.prune(b); J.sync(b);
  ok(b.boneHome.Ghost === undefined && !b.jointMeta.hipL.pivot && !b.jointMeta.hipR.parent && b.jointMeta.kneeL.pivot && !b.jointsWired, 'prune drops wiring for missing bones and joints');
}
console.log(`std part: ${checks} checks, ${fails} fails`);
module.exports = { checks, fails };
