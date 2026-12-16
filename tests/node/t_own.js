const H = require('./harness');
const FILES = ['skeleton_fit_geometry.js', 'skeleton_fit_bones.js', 'skeleton_fit_templates.js', 'skeleton_fit_camera.js', 'skeleton_fit_pose.js', 'skeleton_fit_balls.js', 'skeleton_fit_rig.js', 'skeleton_fit_joints.js', 'skeleton_fit_joints_edit.js', 'skeleton_fit_joints_io.js'];
const ctx = H.makeContext(FILES);
const R = H.get(ctx, 'SkeletonFitRig'), P = H.get(ctx, 'SkeletonFitPose'), J = H.get(ctx, 'SkeletonFitJoints'), G2 = H.get(ctx, 'SkeletonFitGeometry');
let fails = 0, checks = 0;
const ok = (cond, label, extra = '') => { checks++; if (!cond) { fails++; console.log('FAIL', label, extra); } };
const near = (a, b, tol) => Math.abs(a - b) <= tol, dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const angle = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot(a, b)))) * 180 / Math.PI;
const sources = { male: H.loadSource(ctx, 'male'), female: H.loadSource(ctx, 'female') };
const make = (sex, height) => { const b = H.makeBody(ctx, sources[sex], sex, height); J.sync(b); return b; };
const names = b => b.meshes.map(o => o.name), clone = o => JSON.parse(JSON.stringify(o));
const spot = (b, bone) => P.posePoint(b, bone, b.meshes.find(o => o.name === bone).vertices[7]);
const grow = (body, height, sex) => { if (sex) { body.sex = sex; body.meta = sources[sex].meta; body.sourceMesh = sources[sex].mesh; } body.height = height; body.fit = G2.fitVertical(sources[body.sex].meta, height, G2.formulaTargets(body.sex, height)); body.meshes = G2.transformToFit(sources[body.sex].mesh, G2.makeBaseFit(sources[body.sex].meta), body.fit); R.buildPivots(body); J.sync(body); };
if (process.env.NO_REAIM) J.reaim = () => {};
const HINGES = P.JOINT_NAMES.filter(id => J.DEFAULT_META[id].type === 'hinge');

{
  const a = make('male', 1.722), own = clone(a.jointMeta.elbowL.axis), ownR = clone(a.jointMeta.elbowR.axis);
  let file = clone(J.serialize(a, false));
  ok(HINGES.length === 48 && P.JOINT_NAMES.every(id => file.standard[id].stock === true && file.standard[id].ownAxis === undefined), 'an untouched body: every joint is marked stock, none ownAxis', String(HINGES.length));
  J.setLimit(a, 'elbowL', 0, 'max', 140);
  file = clone(J.serialize(a, false));
  ok(file.standard.elbowL.stock === undefined && file.standard.elbowL.ownAxis === true && file.standard.elbowL.axis.join() === own.join() && file.standard.elbowL.limits.max[0] === 140, 'an edited limit: not stock, the axis is still the measured one', JSON.stringify(file.standard.elbowL));
  ok(file.standard.elbowR.stock === undefined && file.standard.elbowR.ownAxis === true && file.standard.elbowR.axis.join() === ownR.join() && Math.max(Math.abs(file.standard.elbowR.limits.min[0]), Math.abs(file.standard.elbowR.limits.max[0])) === 140, 'its mirror twin too', JSON.stringify(file.standard.elbowR));
  J.setAxis(a, 'kneeL', [0.9, 0.1, 0.2]); J.setLimit(a, 'shoulderL', 0, 'max', 170); J.setType(a, 'ankleL', 'ball'); J.setType(a, 'hipL', 'hinge');
  file = clone(J.serialize(a, false));
  ok(file.standard.kneeL.ownAxis === undefined && file.standard.kneeL.stock === undefined && file.standard.shoulderL.ownAxis === undefined && file.standard.ankleL.ownAxis === undefined && file.standard.hipL.ownAxis === undefined, 'a typed axis, a ball joint, a hinge turned ball and a ball turned hinge are not marked', JSON.stringify([file.standard.kneeL, file.standard.hipL]));
  const again = make('male', 1.722); J.apply(again, J.validate(clone(J.serialize(a)), names(again)), 'custom'); J.sync(again);
  ok(P.JOINT_NAMES.every(id => JSON.stringify(J.cloneMeta(again.jointMeta[id])) === JSON.stringify(J.cloneMeta(a.jointMeta[id]))), 'the same body takes its own setup back number for number');
  const odd = clone(file); odd.standard.elbowL.ownAxis = 'yes'; odd.standard.kneeR.ownAxis = 1;
  const read = J.validate(odd, names(a));
  ok(read.standard.elbowL.ownAxis === undefined && read.standard.kneeR.ownAxis === undefined && J.validate(file, names(a)).standard.elbowL.ownAxis === true, 'only a true flag counts');
}

{
  const a = make('male', 1.722), f = make('female', 1.594), herAxis = clone(f.jointMeta.elbowL.axis), hisAxis = clone(a.jointMeta.elbowL.axis);
  ok(angle(herAxis, hisAxis) > 2 && angle(herAxis, hisAxis) < 20, 'the measured elbow axes of the two stock bodies differ by a few degrees', angle(herAxis, hisAxis).toFixed(2));
  J.setValue(f, 'elbowL', [100, 0, 0]); J.setValue(f, 'kneeR', [60, 0, 0]); J.sync(f);
  const before = [spot(f, 'Ulna_L'), spot(f, 'Tibia_R'), spot(f, 'HandDistP3_L')];
  J.setLimit(a, 'elbowL', 0, 'max', 140); J.setLimit(a, 'kneeR', 0, 'max', 120);
  J.copySetup(a, f); J.sync(f);
  ok(f.jointMeta.elbowL.axis.join() === herAxis.join() && f.jointMeta.elbowL.limits.max[0] === 140 && near(J.value(f, 'elbowL')[0], 100, 1e-6) && J.conforms(f, 'elbowL') && !f.jointAlerts, 'her elbow takes the edited limit and keeps her own axis; the bent elbow is not flagged', JSON.stringify([f.jointMeta.elbowL, J.value(f, 'elbowL'), f.jointAlerts ? [...f.jointAlerts] : []]));
  ok(Math.max(Math.abs(f.jointMeta.kneeL.limits.max[0]), Math.abs(f.jointMeta.kneeL.limits.min[0])) === 120 && f.jointMeta.kneeR.axis.join() === J.defaultMeta(f, 'kneeR').axis.join() && near(Math.abs(J.value(f, 'kneeR')[0]), 60, 1e-6), 'the mirrored knee as well', JSON.stringify(f.jointMeta.kneeR));
  ok([spot(f, 'Ulna_L'), spot(f, 'Tibia_R'), spot(f, 'HandDistP3_L')].every((p, i) => dist(p, before[i]) < 1e-12), 'none of her bones moved');
  J.setAxis(a, 'kneeL', [0.9, 0.1, 0.2]); J.copySetup(a, f); J.sync(f);
  ok(f.jointMeta.kneeL.axis.join() === a.jointMeta.kneeL.axis.join() && angle(f.jointMeta.kneeL.axis, J.defaultMeta(f, 'kneeL').axis) > 5, 'an axis that was typed in is copied as typed');
  ok(f.jointAlerts && f.jointAlerts.has('kneeR') === (J.conforms(f, 'kneeR') === false), 'and a bent knee about another axis is flagged, as before');
}

{
  const a = make('male', 1.722), f = make('female', 1.594);
  let flipped = 0, worst = 0;
  for (const id of HINGES) { const d = f.jointMeta[id].limits; J.setValue(f, id, [d.min[0] + 0.6 * (d.max[0] - d.min[0]), 0, 0]); if (dot(a.jointMeta[id].axis, f.jointMeta[id].axis) < 0) flipped++; worst = Math.max(worst, angle(a.jointMeta[id].axis, f.jointMeta[id].axis)); }
  J.sync(f);
  const bones = ['HandDistP3_L', 'HandDistP1_R', 'FootDistP1_L', 'FootDistP5_R', 'Tibia_L', 'Radius_R', 'Jaw'].filter(n => names(f).includes(n)), before = bones.map(n => spot(f, n)), values = Object.fromEntries(HINGES.map(id => [id, J.value(f, id)[0]]));
  ok(!f.jointAlerts && bones.length >= 6, 'she is posed in every hinge, inside the limits', JSON.stringify(bones));
  for (const id of HINGES.filter(id => id.endsWith('L'))) { const l = a.jointMeta[id].limits; J.setLimit(a, id, 0, 'min', l.min[0] + 0.5); J.setLimit(a, id, 0, 'max', a.jointMeta[id].limits.max[0] - 0.5); }
  const file = clone(J.serialize(a, false));
  ok(HINGES.every(id => file.standard[id].ownAxis === true && !file.standard[id].stock), 'all 58 hinges are edited and keep their measured axis');
  J.copySetup(a, f); J.sync(f);
  ok(!f.jointAlerts && HINGES.every(id => J.conforms(f, id) && near(J.value(f, id)[0], values[id], 1e-6) && f.jointMeta[id].axis.join() === J.defaultMeta(f, id).axis.join() && !J.sameMeta(f.jointMeta[id], J.defaultMeta(f, id))), 'after the copy no hinge is flagged, every value and every axis is hers', f.jointAlerts ? [...f.jointAlerts].join() : '');
  ok(bones.map(n => spot(f, n)).every((p, i) => dist(p, before[i]) < 1e-9), 'and no bone moved');
  ok(HINGES.every(id => { const m = f.jointMeta[id].limits, d = J.defaultMeta(f, id).limits; return near(m.max[0] - m.min[0], d.max[0] - d.min[0] - 1, 1e-6) && m.min[0] > d.min[0] && m.max[0] < d.max[0]; }), 'each range is half a degree shorter at both ends, on her side of zero');
  console.log(`   hinge axes, male against female stock body: up to ${worst.toFixed(1)} degrees apart (unsigned ${Math.max(...HINGES.map(id => angle(a.jointMeta[id].axis, f.jointMeta[id].axis) > 90 ? 180 - angle(a.jointMeta[id].axis, f.jointMeta[id].axis) : angle(a.jointMeta[id].axis, f.jointMeta[id].axis))).toFixed(1)}), ${flipped} of ${HINGES.length} point the other way`);
  const turned = { type: 'hinge', axis: P.unit([0.71, -0.7, 0]), limits: { min: [0, 0, 0], max: [90, 0, 0] } };
  ok(J.aligned(turned, { axis: P.unit([-0.7, 0.71, 0]) }) === -1 && turned.limits.min[0] === -90 && turned.limits.max[0] === 0 && turned.axis[0] < 0, 'an axis that points the other way takes the limits along, mirrored');
  const kept = { type: 'hinge', axis: P.unit([0.71, 0.7, 0]), limits: { min: [-10, 0, 0], max: [90, 0, 0] } };
  ok(J.aligned(kept, { axis: P.unit([0.7, 0.71, 0]) }) === 1 && kept.limits.min[0] === -10 && kept.limits.max[0] === 90, 'one that points the same way leaves them');
}

{
  const b = make('male', 1.722);
  J.setLimit(b, 'elbowL', 0, 'max', 140); J.setAxis(b, 'kneeL', [0.9, 0.1, 0.2]); J.setValue(b, 'elbowL', [100, 0, 0]); J.setValue(b, 'kneeL', [40, 0, 0]); J.setValue(b, 'kneeR', [-30, 0, 0]); J.sync(b);
  const typed = clone(b.jointMeta.kneeL), kneeR = clone(b.jointMeta.kneeR), kR = J.value(b, 'kneeR')[0];
  grow(b, 1.3);
  ok(b.jointMeta.elbowL.axis.join() === J.defaultMeta(b, 'elbowL').axis.join() && b.jointMeta.elbowL.limits.max[0] === 140 && near(J.value(b, 'elbowL')[0], 100, 1e-6) && !b.jointAlerts, 'at another height an edited elbow follows the newly measured axis and keeps limit and angle', JSON.stringify(b.jointMeta.elbowL));
  ok(JSON.stringify(J.cloneMeta(b.jointMeta.kneeL)) === JSON.stringify(J.cloneMeta(typed)) && near(J.value(b, 'kneeL')[0], 40, 1e-6), 'a typed axis stays as typed');
  grow(b, 1.6, 'female');
  const d = J.defaultMeta(b, 'elbowL');
  ok(b.sex === 'female' && b.jointMeta.elbowL.axis.join() === d.axis.join() && angle(d.axis, make('male', 1.6).jointMeta.elbowL.axis) > 2 && b.jointMeta.elbowL.limits.max[0] === 140 && near(J.value(b, 'elbowL')[0], 100, 1e-6) && J.conforms(b, 'elbowL') && !b.jointAlerts, 'changed to the female body: her axis, the edited limit, the same angle, nothing flagged', JSON.stringify([b.jointMeta.elbowL, J.value(b, 'elbowL'), b.jointAlerts ? [...b.jointAlerts] : []]));
  ok(JSON.stringify(J.cloneMeta(b.jointMeta.kneeL)) === JSON.stringify(J.cloneMeta(typed)) && near(J.value(b, 'kneeL')[0], 40, 1e-6) && near(J.value(b, 'kneeR')[0], kR, 1e-6), 'the typed axis is still as typed');
  const c = make('male', 1.722); J.setLimit(c, 'elbowL', 0, 'max', 160); J.setValue(c, 'elbowL', [150, 0, 0]); c.jointMeta.elbowL.limits.max[0] = 140; J.sync(c);
  ok(c.jointAlerts && c.jointAlerts.has('elbowL'), 'an elbow beyond its limit is flagged');
  grow(c, 1.5);
  ok(c.jointAlerts && c.jointAlerts.has('elbowL') && near(J.value(c, 'elbowL')[0], 150, 0.05) && c.jointMeta.elbowL.axis.join() === J.defaultMeta(c, 'elbowL').axis.join(), 'a height change does not pull it in, it stays flagged', J.value(c, 'elbowL').join());
  const e = make('male', 1.722); J.setType(e, 'kneeL', 'ball'); const ball = JSON.stringify(e.jointMeta.kneeL); J.setValue(e, 'kneeL', [10, 20, 5]); grow(e, 1.4);
  ok(JSON.stringify(e.jointMeta.kneeL) === ball && J.value(e, 'kneeL').join() === '10,20,5', 'a hinge turned into a ball joint is left alone');
  const u = make('male', 1.722); J.setLimit(u, 'elbowL', 0, 'max', 140); J.setValue(u, 'elbowL', [90, 0, 0]); const snap = clone(J.serialize(u)), eul = clone(u.joints);
  grow(u, 1.6, 'female'); u.joints = eul; J.apply(u, J.validate(snap, names(u)), 'custom'); J.sync(u);
  ok(u.jointMeta.elbowL.axis.join() === J.defaultMeta(u, 'elbowL').axis.join() && u.jointMeta.elbowL.limits.max[0] === 140, 'a setup stored before the change comes back with the axis the body has now', JSON.stringify(u.jointMeta.elbowL));
}
{
  const b = make('male', 1.722), d = J.defaultMeta(b, 'elbowL'), file = clone(J.serialize(b));
  file.standard.elbowL = { type: 'hinge', axis: d.axis.map(n => -n), limits: { min: [-140, 0, 0], max: [0, 0, 0] }, value: [-100, 0, 0], ownAxis: true };
  J.apply(b, J.validate(file, names(b)), 'all'); J.sync(b);
  ok(b.jointMeta.elbowL.axis.join() === d.axis.join() && b.jointMeta.elbowL.limits.min[0] === 0 && b.jointMeta.elbowL.limits.max[0] === 140 && near(J.value(b, 'elbowL')[0], 100, 1e-6) && !b.jointAlerts, 'a file with the measured axis the other way round: limits and angle are mirrored onto the axis of the body', JSON.stringify([b.jointMeta.elbowL, J.value(b, 'elbowL')]));
  const c = make('male', 1.722), plain = clone(J.serialize(c)); plain.standard.elbowL = { type: 'hinge', axis: d.axis.map(n => -n), limits: { min: [-140, 0, 0], max: [0, 0, 0] }, value: [-100, 0, 0] };
  J.apply(c, J.validate(plain, names(c)), 'all'); J.sync(c);
  ok(c.jointMeta.elbowL.axis.join() === d.axis.map(n => J.tidy(-n)).join() && c.jointMeta.elbowL.limits.min[0] === -140 && near(J.value(c, 'elbowL')[0], -100, 1e-6), 'without the mark the axis is taken as written');
  const g = make('male', 1.722); g.joints.kneeL = [0, 0, 0]; J.setValue(g, 'kneeL', [50, 0, 0]); g.joints.elbowL = P.matrixToEuler(P.axisMatrix(g.jointMeta.elbowL.axis, 170)); J.sync(g);
  const flagged = g.jointAlerts && g.jointAlerts.has('elbowL'), eul = JSON.stringify(g.joints.elbowL);
  grow(g, 1.4);
  ok(flagged && g.jointAlerts && g.jointAlerts.has('elbowL') && JSON.stringify(g.joints.elbowL) === eul && J.sameMeta(g.jointMeta.elbowL, J.defaultMeta(g, 'elbowL')), 'an untouched elbow that was beyond its limit is not pulled in by a height change: same angles, still flagged', JSON.stringify([flagged, g.joints.elbowL, eul]));
  ok(near(J.value(g, 'kneeL')[0], 50, 1e-6) && J.conforms(g, 'kneeL'), 'the knee inside its range follows its new axis');
  const j = make('male', 1.722); J.setValue(j, 'jaw', [10, 0.004, 0.002]); j.jointSlide.jaw = [0.03, 0.002]; J.sync(j);
  const jawFlag = j.jointAlerts && j.jointAlerts.has('jaw');
  grow(j, 1.3);
  ok(jawFlag && j.jointAlerts && j.jointAlerts.has('jaw') && j.jointSlide.jaw.join() === '0.03,0.002' && J.sameMeta(j.jointMeta.jaw, J.defaultMeta(j, 'jaw')), 'a jaw slid beyond its track keeps that slide and its flag, on its new track', JSON.stringify([jawFlag, j.jointSlide.jaw]));
}
{
  const male = make('male', 1.722), female = make('female', 1.6);
  const finger = HINGES.find(id => id.endsWith('L') && /^(hand|finger|index|thumb|toe)/i.test(id) && angle(male.jointMeta[id].axis, female.jointMeta[id].axis) > 3) || HINGES.find(id => id.endsWith('L') && id !== 'elbowL' && angle(male.jointMeta[id].axis, female.jointMeta[id].axis) > 3);
  const b = make('male', 1.722), mid = id => { const l = b.jointMeta[id].limits; return J.tidy(l.min[0] + 0.7 * (l.max[0] - l.min[0])); };
  J.setLimit(b, 'elbowR', 0, 'min', -140);
  const want = { elbowL: 90, elbowR: -80, [finger]: mid(finger), kneeL: 60 };
  for (const id of Object.keys(want)) J.setValue(b, id, [want[id], 0, 0]);
  J.setValue(b, 'jaw', [10, 0.004, 0.002]); J.sync(b);
  const snap = clone(J.serialize(b)), eul = clone(b.joints), hisWidth = b.jointMeta.jaw.track[3];
  ok(!b.jointAlerts && snap.standard[finger].stock === true && snap.standard.elbowL.ownAxis === true && snap.standard.elbowR.ownAxis === true && angle(male.jointMeta[finger].axis, female.jointMeta[finger].axis) > 3, 'a posed male body, stored with its pose', finger);
  grow(b, 1.6, 'female'); J.setLimit(b, 'kneeL', 0, 'max', 100);
  b.joints = clone(eul); J.apply(b, J.validate(snap, names(b)), 'custom'); J.sync(b);
  const k = b.jointMeta.jaw.track[3] / hisWidth, jv = J.value(b, 'jaw');
  ok(!b.jointAlerts && Object.keys(want).every(id => near(J.value(b, id)[0], want[id], 1e-5) && J.conforms(b, id)), 'on the body changed to female the stored pose comes back as the same hinge angles, nothing flagged', JSON.stringify([b.jointAlerts ? [...b.jointAlerts] : [], Object.keys(want).map(id => J.value(b, id)[0])]));
  ok(b.jointMeta.elbowL.axis.join() === female.jointMeta.elbowL.axis.join() && b.jointMeta.elbowR.axis.join() === female.jointMeta.elbowR.axis.join() && b.jointMeta.elbowR.limits.min[0] === -140 && b.jointMeta.elbowL.limits.max[0] === 140 && J.sameMeta(b.jointMeta[finger], female.jointMeta[finger]) && b.jointMeta.kneeL.limits.max[0] === 135 && b.jointMeta[finger].axis.join() === female.jointMeta[finger].axis.join(), 'on her axes, with the stored limits');
  ok(jv[0] === 10 && near(jv[1], 0.004 * k, 2e-6) && near(jv[2], 0.002 * k, 2e-6) && k < 0.97, 'the jaw comes back open, with its slide in her size', jv.join());
  const raw = make('male', 1.722), d = raw.jointMeta.elbowL.axis.slice();
  raw.joints.elbowL = P.matrixToEuler(P.axisMatrix(d, 170)); raw.joints.kneeL = [10, 20, 0]; J.sync(raw);
  const snap2 = clone(J.serialize(raw)), eul2 = clone(raw.joints);
  ok(raw.jointAlerts && raw.jointAlerts.has('elbowL') && raw.jointAlerts.has('kneeL'), 'a body with an elbow beyond its limit and a knee turned off its hinge line: both flagged');
  grow(raw, 1.6, 'female'); raw.joints = clone(eul2); J.apply(raw, J.validate(snap2, names(raw)), 'custom'); J.sync(raw);
  ok(JSON.stringify(raw.joints.elbowL) === JSON.stringify(eul2.elbowL) && JSON.stringify(raw.joints.kneeL) === JSON.stringify(eul2.kneeL) && raw.jointAlerts.has('elbowL') && raw.jointAlerts.has('kneeL'), 'such joints are not touched: the same angles, still flagged');
  const same = make('male', 1.722); for (const id of Object.keys(want)) J.setValue(same, id, [want[id], 0, 0]); J.sync(same);
  const snap3 = clone(J.serialize(same)), eul3 = JSON.stringify(same.joints);
  J.apply(same, J.validate(snap3, names(same)), 'custom'); J.sync(same);
  ok(JSON.stringify(same.joints) === eul3 && !same.jointAlerts, 'on an unchanged body the stored angles are taken number for number');
}
console.log(`own axis: ${checks} checks, ${fails} fails`);
