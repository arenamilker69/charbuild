const H = require('./harness'), G = require('./gaplib');
const FILES = ['skeleton_fit_geometry.js', 'skeleton_fit_bones.js', 'skeleton_fit_templates.js', 'skeleton_fit_camera.js', 'skeleton_fit_pose.js', 'skeleton_fit_balls.js', 'skeleton_fit_rig.js', 'skeleton_fit_joints.js', 'skeleton_fit_joints_edit.js', 'skeleton_fit_joints_io.js'];
const ctx = H.makeContext(FILES);
const R = H.get(ctx, 'SkeletonFitRig'), P = H.get(ctx, 'SkeletonFitPose'), J = H.get(ctx, 'SkeletonFitJoints'), B = H.get(ctx, 'SkeletonFitBalls'), T = H.get(ctx, 'SkeletonFitJointTable'), S = H.get(ctx, 'SkeletonFitSpine'), G2 = H.get(ctx, 'SkeletonFitGeometry'), Bones = H.get(ctx, 'SkeletonFitBones');
let fails = 0, checks = 0;
const ok = (cond, label, extra = '') => { checks++; if (!cond) { fails++; console.log('FAIL', label, extra); } };
const throws = (fn, label, pattern) => { checks++; try { fn(); fails++; console.log('FAIL (no throw)', label); } catch (e) { if (pattern && !pattern.test(e.message)) { fails++; console.log('FAIL (wrong message)', label, e.message); } } };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dist = (a, b) => Math.hypot(...sub(a, b)), near = (a, b, tol) => Math.abs(a - b) <= tol;
const mm = v => (v * 1000).toFixed(1), sum = list => list.reduce((a, n) => a + n, 0), r1 = n => Math.round(n * 10) / 10;
const sources = { male: H.loadSource(ctx, 'male'), female: H.loadSource(ctx, 'female') };
const make = (sex, height) => { const b = H.makeBody(ctx, sources[sex], sex, height); J.sync(b); return b; };
const mesh = (b, n) => b.meshes.find(o => o.name === n), names = b => b.meshes.map(o => o.name);
const posed = (b, n) => mesh(b, n).vertices.map(v => P.posePoint(b, n, v));
const centre = (b, n) => P.posePoint(b, n, b.partBounds.get(n).center);
const rest = b => { R.resetPose(b); J.sync(b); };
const stockHeight = { male: 1.722, female: 1.594 }, BONES = ['Head', 'C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'T10', 'T11', 'T12', 'L1', 'L2', 'L3', 'L4', 'L5', 'Sacrum'];
const SUMS = { neck: [57.2, 58.3, 61.8, 34.3], chest: [17.4, 14.3, 21.4, 17.8], back: [52, 16, 6, 19.5] };

{
  ok(T.SPINE.length === 25 && T.SPINE.join() === 'c0c1,c1c2,c2c3,c3c4,c4c5,c5c6,c6c7,c7t1,t1t2,t2t3,t3t4,t4t5,t5t6,t6t7,t7t8,t8t9,t9t10,t10t11,t11t12,t12l1,l1l2,l2l3,l3l4,l4l5,l5s1', 'ids from the skull down', T.SPINE.join());
  ok(Object.keys(T.REGIONS).join() === 'neck,chest,back' && T.REGIONS.neck.ids.length === 8 && T.REGIONS.chest.ids.length === 12 && T.REGIONS.back.ids.length === 5 && T.REGIONS.back.label === 'Lower back' && T.regionOf('c3c4').key === 'neck' && T.regionOf('t12l1').key === 'chest' && T.regionOf('l5s1').ids === T.REGIONS.back.ids && T.regionOf('jaw') === null && T.regionOf('kneeL') === null && T.regionOf('nope') === null, 'three regions of 8, 12 and 5 joints');
  T.SPINE.forEach((id, i) => {
    const spec = T.PARTS[id], m = J.DEFAULT_META[id], path = T.STANDARD_PATH[id];
    ok(spec.spine.upper === BONES[i] && spec.spine.lower === BONES[i + 1] && spec.midline && T.JOINT_ANCHOR[id] === BONES[i + 1] && T.sideOf(id) === '' && J.counterpartId(id) === null, `${id}: between ${BONES[i]} and ${BONES[i + 1]}, anchored on the lower bone, no twin`);
    ok(path.length === 25 - i && path[0] === 'l5s1' && path[path.length - 1] === id && path.join() === T.SPINE.slice(i).reverse().join(), `${id}: carried by every joint below it`);
    ok(m.type === 'ball' && m.limits.min.every(n => n < 0) && m.limits.max.every(n => n > 0) && m.limits.min[1] === -m.limits.max[1] && m.limits.min[2] === -m.limits.max[2], `${id}: a ball joint, turn and tilt the same to both sides`, JSON.stringify(m.limits));
  });
  for (const [region, [forward, back, turn, tilt]] of Object.entries(SUMS)) {
    const ids = T.REGIONS[region].ids, got = [sum(ids.map(id => J.DEFAULT_META[id].limits.max[0])), -sum(ids.map(id => J.DEFAULT_META[id].limits.min[0])), sum(ids.map(id => J.DEFAULT_META[id].limits.max[1])), sum(ids.map(id => J.DEFAULT_META[id].limits.max[2]))].map(r1);
    ok(got.join() === [forward, back, turn, tilt].join(), `${region}: the joints add up to ${forward} forward, ${back} back, ${turn} turn and ${tilt} tilt`, got.join());
  }
  const lim = id => { const l = J.DEFAULT_META[id].limits; return `${-l.min[0]}/${l.max[0]}/${l.max[1]}/${l.max[2]}`; };
  ok(lim('c0c1') === '21/3.5/2.4/0.95' && lim('c1c2') === '5.6/8.1/38.5/3.8' && lim('c4c5') === '8/11.4/5.3/4.9' && lim('t1t2') === '1.8/2.1/1.2/1.4' && lim('t8t9') === '1.2/1.5/2.5/1.3' && lim('t12l1') === '1.9/2.3/0.5/2.2' && lim('l1l2') === '5/8/1/5' && lim('l4l5') === '2/13/1.5/3' && lim('l5s1') === '5/9/1/1.5', 'sample rows as published', [lim('c0c1'), lim('c1c2'), lim('l4l5')].join(' '));
  const homes = Object.fromEntries(BONES.map(n => [n, P.stockHome(n)]));
  ok(BONES.slice(0, 25).every((n, i) => homes[n] === T.SPINE[i]) && homes.Sacrum === null && P.stockHome('Pelvis_L') === null && P.stockHome('Pelvis_R') === null, 'each vertebra and the skull belong to the joint under them; sacrum and pelvis to none');
  ok([...Array(12)].every((_, k) => P.stockHome(`Rib${k + 1}_L`) === P.stockHome(`T${k + 1}`) && P.stockHome(`Rib${k + 1}_R`) === P.stockHome(`T${k + 1}`)) && P.stockHome('Sternum') === 't4t5' && P.stockHome('Jaw') === 'jaw' && P.stockHome('Clavicula_L') === 'girdleL', 'each rib pair goes with its vertebra, the breastbone with T4');
  ok(T.STANDARD_PATH.girdleL.join() === T.STANDARD_PATH.t4t5.concat(['girdleL']).join() && T.STANDARD_PATH.jaw.join() === T.STANDARD_PATH.c0c1.concat(['jaw']).join() && T.STANDARD_PATH.hipL.join() === 'hipL' && T.STANDARD_PATH.toe1IpR.length === 6, 'arms hang on T4, the jaw on the skull, legs on the pelvis');
  ok(J.LABELS.c0c1 === 'Neck skull–C1' && J.LABELS.c6c7 === 'Neck C6–C7' && J.LABELS.t1t2 === 'Chest T1–T2' && J.LABELS.l1l2 === 'Lower back L1–L2' && J.LABELS.l5s1 === 'Lower back L5–sacrum', 'labels');
}

for (const sex of ['male', 'female']) for (const height of [1.2, 1.45, stockHeight[sex], 1.9, 2.3]) {
  const b = make(sex, height), tag = `${sex} ${height}: `, k = height / stockHeight[sex];
  const found = T.SPINE.filter(id => b.stockBalls[id]);
  ok(found.length === 25 && T.SPINE.every((id, i) => b.stockBalls[id].bone === (i === 0 ? 'Head' : BONES[i + 1]) && b.stockBalls[id].point[0] === 0 && b.pivots[id][0] === 0 && b.stockBalls[id].radius > 0.002 * k && b.stockBalls[id].radius < 0.04 * k && dist(b.pivots[id], b.stockBalls[id].point) === 0), tag + 'all 25 points measured, on the midline');
  ok(T.SPINE.every((id, i) => i === 0 || b.pivots[id][1] < b.pivots[T.SPINE[i - 1]][1] - 0.004 * k), tag + 'each point lies below the one above it', T.SPINE.map(id => mm(b.pivots[id][1])).join(' '));
  let worst = 0, worstId = '';
  T.SPINE.forEach((id, i) => {
    if (i === 0) return;
    const p = b.pivots[id], upper = b.partBounds.get(BONES[i]), lower = b.partBounds.get(BONES[i + 1]), reach = b.stockBalls[id].radius * 2;
    const off = Math.max(lower.min[1] - reach * 0.2 - p[1], p[1] - upper.max[1], lower.min[2] - p[2], upper.min[2] - p[2] > 0 && lower.min[2] - p[2] > 0 ? 1 : 0, p[2] - Math.max(lower.max[2], upper.max[2]));
    if (off > worst) { worst = off; worstId = id; }
  });
  ok(worst <= 0, tag + 'each point lies within the two vertebrae it joins', `${worstId} off by ${mm(worst)} mm`);
  const top = b.pivots.c0c1, c1 = b.partBounds.get('C1'), headBox = b.partBounds.get('Head');
  ok(top[1] > c1.center[1] && top[1] < c1.max[1] + 0.03 * k && top[2] > c1.min[2] && top[2] < c1.max[2] && top[1] > headBox.min[1], tag + 'the point under the skull lies just above C1', `${mm(top[1] - c1.max[1])} mm above the top of C1`);
  ok(G.inside(b.pivots.c1c2, mesh(b, 'C2')) && b.pivots.c1c2[1] > c1.min[1] && b.pivots.c1c2[1] < c1.max[1], tag + 'the C1-C2 point lies inside the peg of C2, at the height of C1');
  const inBody = T.REGIONS.chest.ids.slice(0, 11).concat(T.REGIONS.neck.ids.slice(2)).filter(id => !G.inside(b.pivots[id], mesh(b, T.PARTS[id].spine.lower)));
  ok(inBody.length === 0, tag + 'neck and chest points lie inside the body of the lower vertebra', inBody.join());
  const onPlate = T.REGIONS.back.ids.concat(['t12l1']).map(id => { const prep = G.prepare([mesh(b, T.PARTS[id].spine.lower)]); return [id, G.distance(b.pivots[id], prep)]; });
  ok(onPlate.every(([, d]) => d < 0.004 * k), tag + 'lower back points lie on the top plate of the lower vertebra', onPlate.map(([id, d]) => `${id} ${mm(d)}`).join(' '));
  const direct = B.standard(new Map(b.meshes.map(o => [o.name, o])), height);
  const drift = T.SPINE.slice(1).map(id => [id, dist(direct[id].point, b.pivots[id])]).sort((x, y) => y[1] - x[1])[0], skull = dist(direct.c0c1.point, b.pivots.c0c1);
  ok(drift[1] < 0.003 * Math.max(1, k), tag + 'the point scaled from the template matches a fit at this height', `${drift[0]} ${mm(drift[1])} mm`);
  ok(skull < 0.01 * Math.max(1, k), tag + 'for the round surface under the skull the two agree within 10 mm', `${mm(skull)} mm`);
  if (skull > 0.003) console.log(`   ${tag}point under the skull: template ${mm(b.pivots.c0c1[1])} / ${mm(b.pivots.c0c1[2])}, fit at this height ${mm(direct.c0c1.point[1])} / ${mm(direct.c0c1.point[2])} (${mm(skull)} mm apart)`);
}

{
  const want = { male: { c0c1: [1588.1, 34.0], c1c2: [1561.6, 51.8], c2c3: [1516.6, 49.1], c7t1: [1428.2, 36.9], t5t6: [1329.0, -6.9], t12l1: [1158.3, -2.7], l3l4: [1055.1, 13.2], l5s1: [993.1, -0.9] }, female: { c0c1: [1454.6, 16.6], c1c2: [1444.4, 35.5], l5s1: [931.9, 6.8] } };
  for (const sex of ['male', 'female']) {
    const b = make(sex, stockHeight[sex]);
    for (const [id, [y, z]] of Object.entries(want[sex])) ok(near(b.pivots[id][1] * 1000, y, 0.06) && near(b.pivots[id][2] * 1000, z, 0.06), `${sex} ${id} at height ${y}, depth ${z} mm`, `${mm(b.pivots[id][1])} ${mm(b.pivots[id][2])}`);
  }
}

for (const sex of ['male', 'female']) {
  const b = make(sex, stockHeight[sex]), tag = `${sex}: `, head = mesh(b, 'Head');
  const crown = head.vertices.reduce((a, p) => (p[1] > a[1] ? p : a)), nose = head.vertices.reduce((a, p) => (p[2] > a[2] ? p : a)), left = mesh(b, 'Humerus_L').vertices[0][0] > 0 ? 1 : -1;
  ok(left === 1, tag + 'the left arm is on +x');
  const wrong = [];
  for (const id of T.SPINE) {
    const m = b.jointMeta[id], at = (v, p) => { rest(b); J.setValue(b, id, v); J.sync(b); return P.posePoint(b, 'Head', p); };
    const c0 = crown, n0 = nose;
    const fwd = at([m.limits.max[0], 0, 0], crown), back = at([m.limits.min[0], 0, 0], crown), turn = at([0, m.limits.max[1], 0], nose), tilt = at([0, 0, m.limits.max[2]], crown);
    if (!(fwd[2] > c0[2] && back[2] < c0[2] && Math.abs(fwd[0]) < 1e-9 && turn[0] > n0[0] && tilt[0] < c0[0])) wrong.push(id);
  }
  ok(wrong.length === 0, tag + 'every joint: Bend + is forward, Turn + is to the left, Tilt + is to the right', wrong.join());
  rest(b);
  const moved = id => new Set(P.movedBones(b, id));
  const up = i => BONES.slice(0, i + 1), ribs = list => list.flatMap(k => [`Rib${k}_L`, `Rib${k}_R`]), same = (set, list) => set.size === list.length && list.every(n => set.has(n));
  const armL = names(b).filter(n => /^(Clavicula|Scapula|Humerus|Ulna|Radius|Hand)/.test(n)), legs = names(b).filter(n => /^(Femur|Tibia|Fibula|Patella|Tal|Cal|Cub|Nav|InterCun|LatCun|MedCun|Foot)/.test(n));
  ok(same(moved('c0c1'), ['Head', 'Jaw']) && same(moved('c3c4'), [...up(3), 'Jaw']) && same(moved('c7t1'), [...up(7), 'Jaw']), tag + 'a neck joint moves the vertebrae above it, the skull and the jaw', [...moved('c3c4')].join());
  ok(same(moved('t3t4'), [...up(10), 'Jaw', ...ribs([1, 2, 3])]) && same(moved('t4t5'), [...up(11), 'Jaw', 'Sternum', ...ribs([1, 2, 3, 4]), ...armL]), tag + 'T3-T4 leaves the breastbone and the arms, T4-T5 takes them along', String(moved('t4t5').size));
  ok(same(moved('l5s1'), names(b).filter(n => !legs.includes(n) && !/^(Sacrum|Pelvis_[LR])$/.test(n))) && legs.length > 60, tag + 'the lowest joint moves everything but the sacrum, the pelvis and the legs', String(moved('l5s1').size));
  for (const region of Object.keys(SUMS)) for (const axis of [0, 1, 2]) S.bend(b, region, axis, axis === 0 ? 999 : -999);
  J.sync(b);
  ok(legs.concat(['Sacrum', 'Pelvis_L', 'Pelvis_R']).every(n => dist(centre(b, n), b.partBounds.get(n).center) === 0) && !b.jointAlerts, tag + 'with the whole spine bent the legs and the pelvis have not moved');
  rest(b);
}

{
  const b = make('male', 1.722), head = mesh(b, 'Head'), crown = head.vertices.reduce((a, p) => (p[1] > a[1] ? p : a)), nose = head.vertices.reduce((a, p) => (p[2] > a[2] ? p : a));
  for (const [region, [forward, back, turn, tilt]] of Object.entries(SUMS)) ok(S.span(b, region, 0).map(r1).join() === [-back, forward].join() && S.span(b, region, 1).map(r1).join() === [-turn, turn].join() && S.span(b, region, 2).map(r1).join() === [-tilt, tilt].join() && S.total(b, region, 0) === 0, `${region}: span = the sums of the limits`);
  S.bend(b, 'neck', 0, 30); J.sync(b);
  const ids = T.REGIONS.neck.ids, share = 30 / S.span(b, 'neck', 0)[1];
  ok(near(S.total(b, 'neck', 0), 30, 1e-4) && ids.every(id => near(J.value(b, id)[0], b.jointMeta[id].limits.max[0] * share, 1e-5) && J.value(b, id)[1] === 0 && J.value(b, id)[2] === 0) && !b.jointAlerts, 'neck 30 forward: every joint takes the same share of its own range', ids.map(id => J.value(b, id)[0].toFixed(2)).join(' '));
  ok(near(P.rotationAngle(P.boneAffine(b, 'Head').m), 30, 1e-4) && P.posePoint(b, 'Head', crown)[2] - crown[2] > 0.09 && P.posePoint(b, 'Head', crown)[2] - crown[2] < 0.14, 'the skull is turned 30 degrees, its top about 115 mm forward', mm(P.posePoint(b, 'Head', crown)[2] - crown[2]));
  S.bend(b, 'neck', 1, -20); S.bend(b, 'neck', 2, 10);
  ok(near(S.total(b, 'neck', 0), 30, 1e-4) && near(S.total(b, 'neck', 1), -20, 1e-4) && near(S.total(b, 'neck', 2), 10, 1e-4) && S.total(b, 'chest', 0) === 0, 'the three sliders of a region work side by side');
  S.bend(b, 'neck', 0, 999);
  ok(near(S.total(b, 'neck', 0), 57.2, 1e-4) && ids.every(id => J.value(b, id)[0] === b.jointMeta[id].limits.max[0]), 'more than the range stops at the range');
  S.bend(b, 'neck', 0, -999);
  ok(near(S.total(b, 'neck', 0), -58.3, 1e-4) && ids.every(id => J.value(b, id)[0] === b.jointMeta[id].limits.min[0]), 'backward uses the backward limits');
  S.bend(b, 'neck', 0, 0); S.bend(b, 'neck', 1, 0); S.bend(b, 'neck', 2, 0);
  ok(ids.every(id => J.value(b, id).every(n => n === 0)), 'zero puts the region straight');
  const measure = (region, axis, degrees, point) => { rest(b); S.bend(b, region, axis, degrees); J.sync(b); const q = P.posePoint(b, 'Head', point); return [q[0] - point[0], q[1] - point[1], q[2] - point[2]]; };
  const fwd = measure('neck', 0, 999, crown), bk = measure('neck', 0, -999, crown), tn = measure('neck', 1, 40, nose), low = measure('back', 0, 999, crown);
  ok(near(fwd[2], 0.198, 0.012) && near(fwd[1], -0.094, 0.012) && near(bk[2], -0.179, 0.012) && near(tn[0], 0.066, 0.008) && near(low[2], 0.517, 0.02) && !b.jointAlerts, 'head travel: neck fully forward 198 mm, back 179 mm, turned 40 degrees 66 mm, lower back fully forward 517 mm', [fwd[2], fwd[1], bk[2], tn[0], low[2]].map(mm).join(' '));
  rest(b); for (const region of Object.keys(SUMS)) S.bend(b, region, 0, 999); J.sync(b);
  const all = sub(P.posePoint(b, 'Head', crown), crown);
  ok(near(P.rotationAngle(P.boneAffine(b, 'Head').m), 57.2 + 17.4 + 52, 1e-4) && near(all[2], 0.555, 0.02) && near(all[1], -0.622, 0.02), 'everything forward: the skull is turned 126.6 degrees, its top 555 mm forward and 622 mm down', `${mm(all[2])} ${mm(all[1])}`);
  rest(b); for (const region of Object.keys(SUMS)) S.bend(b, region, 1, 999); J.sync(b);
  ok(near(P.rotationAngle(P.boneAffine(b, 'Head').m), 61.8 + 21.4 + 6, 1e-4) && near(P.rotationAngle(P.boneAffine(b, 'Sternum').m), 6 + sum(T.REGIONS.chest.ids.slice(3).map(id => b.jointMeta[id].limits.max[1])), 1e-4), 'everything turned: the skull 89.2 degrees, the breastbone by the joints below T4');
  rest(b);
  J.setLimit(b, 'c3c4', 0, 'max', 0); J.setType(b, 'c5c6', 'fixed'); J.setType(b, 'c6c7', 'hinge'); J.setValue(b, 'c6c7', [3, 0, 0]);
  const cut = 57.2 - 8.8 - 10.1 - 7.3;
  ok(near(S.span(b, 'neck', 0)[1], cut, 1e-9), 'a limit set to 0 and joints of another type leave the region sum', String(S.span(b, 'neck', 0)[1]));
  S.bend(b, 'neck', 0, 20);
  ok(near(S.total(b, 'neck', 0), 20, 1e-4) && J.value(b, 'c3c4')[0] === 0 && J.value(b, 'c5c6')[0] === 0 && J.value(b, 'c6c7')[0] === 3, 'the other joints share the bend; the hinge keeps its own value', ids.map(id => J.value(b, id)[0].toFixed(2)).join(' '));
  J.setLimit(b, 'c1c2', 0, 'min', 2);
  S.bend(b, 'neck', 0, -10);
  ok(J.value(b, 'c1c2')[0] === 2 && J.conforms(b, 'c1c2'), 'a joint whose lower limit lies above 0 stays inside its limits');
  for (const id of ['c3c4', 'c5c6', 'c6c7', 'c1c2']) J.restoreDefaults(b, id);
  ok(ids.every(id => J.sameMeta(b.jointMeta[id], J.defaultMeta(b, id))) && near(S.span(b, 'neck', 0)[1], 57.2, 1e-9), 'Restore defaults brings the published limits back');
}

for (const sex of ['male', 'female']) {
  const b = make(sex, stockHeight[sex]), tag = `${sex}: `;
  const preps = new Map(), prep = n => { if (!preps.has(n)) preps.set(n, G.prepare([mesh(b, n)])); return preps.get(n); };
  const gapOf = (i, depth) => { const up = BONES[i], low = BONES[i + 1], V = posed(b, up), back = P.boneAffine(b, low); let best = Infinity, deep = 0; for (let k = 0; k < V.length; k += 2) { const q = P.applyInverse(back, V[k]), s = depth ? G.signed(q, prep(low)) : null, d = s === null ? G.distance(q, prep(low), 2) : Math.abs(s); if (d < best) best = d; if (s !== null && s < deep) deep = s; } return [best, -deep]; };
  const pairs = [...Array(25).keys()].slice(1);
  const base = pairs.map(i => gapOf(i, true));
  const report = [];
  for (const [what, axis, way] of [['forward', 0, 999], ['backward', 0, -999], ['turned', 1, 999], ['tilted', 2, 999]]) {
    rest(b); for (const region of Object.keys(SUMS)) S.bend(b, region, axis, way); J.sync(b);
    const now = pairs.map(i => gapOf(i, true));
    const open = pairs.map((i, k) => [BONES[i] + '-' + BONES[i + 1], now[k][0] - base[k][0]]).sort((x, y) => y[1] - x[1])[0], dig = pairs.map((i, k) => [BONES[i] + '-' + BONES[i + 1], now[k][1] - base[k][1]]).sort((x, y) => y[1] - x[1])[0];
    report.push(`${what}: widest extra gap ${mm(open[1])} mm at ${open[0]}, deepest extra overlap ${mm(dig[1])} mm at ${dig[0]}`);
    ok(open[1] < 0.004 && dig[1] < 0.006, tag + `fully ${what}: no pair of vertebrae opens more than 4 mm or digs in more than 6 mm further than at rest`, report[report.length - 1]);
  }
  console.log(`   ${tag}at rest the closest vertebrae are ${mm(Math.min(...base.map(x => x[0])))} to ${mm(Math.max(...base.map(x => x[0])))} mm apart, overlap up to ${mm(Math.max(...base.map(x => x[1])))} mm`);
  for (const line of report) console.log(`   ${tag}${line}`);
  rest(b);
  const sternum = prep('Sternum'), tips = [1, 2, 3, 4, 5, 6, 7].map(k => { let best = null, d0 = Infinity; for (const p of mesh(b, `Rib${k}_L`).vertices) { const d = G.distance(p, sternum, 6); if (d < d0) { d0 = d; best = p; } } return [k, best, d0]; });
  const worst = { open: 0, at: '' }, perRib = {};
  for (const [what, axis, way] of [['forward', 0, 999], ['backward', 0, -999], ['turned', 1, 999], ['tilted', 2, 999]]) {
    rest(b); S.bend(b, 'chest', axis, way); J.sync(b);
    for (const [k, tip] of tips) { const d = dist(P.posePoint(b, `Rib${k}_L`, tip), P.posePoint(b, 'Sternum', tip)); perRib[k] = Math.max(perRib[k] || 0, d); if (d > worst.open) { worst.open = d; worst.at = `rib ${k}, chest ${what}`; } }
  }
  console.log(`   ${tag}ribs 1-7 end ${mm(Math.min(...tips.map(t => t[2])))} to ${mm(Math.max(...tips.map(t => t[2])))} mm from the breastbone at rest; with the chest at a limit a rib end shifts against the breastbone by up to ${mm(worst.open)} mm (${worst.at}); per rib ${Object.entries(perRib).map(([k, d]) => `${k}: ${mm(d)}`).join(', ')}`);
  ok(perRib[4] < 1e-9, tag + 'rib 4 and the breastbone move as one piece');
  ok(worst.open < 0.03, tag + 'at a chest limit a rib end shifts less than 30 mm against the breastbone', mm(worst.open));
  rest(b);
}

{
  const b = make('male', 1.722), std = T.STANDARD_PATH;
  const kids = bone => { const c = make('male', 1.722), id = J.add(c, { bone, local: [0, 0, 0] }); return [J.custom(c, id).children.slice().sort().join(), P.jointPath(c, id).slice(0, -1).join(), J.pairId(c, id)]; };
  ok(kids('T4')[0] === 'Rib4_L,Rib4_R,Sternum,T4' && kids('T4')[1] === std.t4t5.join() && kids('L3')[0] === 'L3' && kids('Head')[0] === 'Head' && kids('C1')[0] === 'C1' && kids('Sacrum')[0] === 'Sacrum' && kids('Sacrum')[1] === '' && kids('Sternum')[0] === 'Sternum' && kids('Sternum')[1] === std.t4t5.join() && kids('T4')[2] === null, 'a joint of your own on a spine bone takes that bone, with the ribs or breastbone that share its joint', kids('T4').join(' | '));
  const own = J.add(b, { bone: 'T9', local: [0, 0, 0] });
  ok(P.jointPath(b, 't8t9').slice(-3).join() === `t9t10,${own},t8t9` && P.bonePath(b, 'Rib9_L').slice(-1)[0] === own && P.bonePath(b, 'Rib8_L').slice(-1)[0] === 't8t9', 'it sits between the joint below T9 and the joint above it');
  const before = centre(b, 'Head'), ribBefore = centre(b, 'Rib10_L');
  J.setType(b, own, 'ball'); J.setValue(b, own, [20, 0, 0]); J.sync(b);
  ok(dist(centre(b, 'Head'), before) > 0.05 && dist(centre(b, 'Rib10_L'), ribBefore) === 0 && dist(centre(b, 'Humerus_L'), b.partBounds.get('Humerus_L').center) > 0.02, 'and bends everything above T9, arms included');
  J.remove(b, own); J.sync(b);
  ok(P.jointPath(b, 't8t9').join() === std.t8t9.join() && Object.keys(b.boneHome).length === 0, 'removing it restores the chain');
  J.removeBone(b, 't7t8', 'Rib7_L');
  ok(P.bonePath(b, 'Rib7_L').slice(-1)[0] === 't8t9' && P.bonePath(b, 'Rib7_R').slice(-1)[0] === 't8t9' && P.bonePath(b, 'T7').slice(-1)[0] === 't7t8' && !P.hasCycle(b), 'a rib taken off its joint goes to the joint below, on both sides', JSON.stringify(b.boneHome));
  J.addBone(b, 't7t8', 'Rib7_R');
  ok(Object.keys(b.boneHome).length === 0, 'and back');
  J.setParent(b, 'girdleL', 'c7t1');
  ok(b.jointMeta.girdleR.parent === 'c7t1' && P.jointPath(b, 'shoulderR').join() === std.c7t1.concat(['girdleR', 'shoulderR']).join(), 'the arms can be hung on another spine joint');
  throws(() => J.setParent(b, 'l5s1', 'c0c1'), 'the lowest joint cannot hang on the top one', /carry each other in a loop/);
  J.restoreDefaults(b, 'girdleL'); J.restoreDefaults(b, 'girdleR');
  J.setLimit(b, 'c1c2', 1, 'max', 20);
  ok(b.jointMeta.c1c2.limits.max[1] === 20 && b.jointMeta.c1c2.limits.min[1] === -38.5, 'a spine joint has no twin: each side of a limit is set on its own');
  S.bend(b, 'neck', 1, 30); S.bend(b, 'back', 0, 25); J.setValue(b, 't6t7', [1, -1.5, 0.5]); J.sync(b);
  const file = JSON.parse(JSON.stringify(J.serialize(b))), c = make('male', 1.722);
  J.apply(c, J.validate(file, names(c)), 'all'); J.sync(c);
  ok(JSON.stringify(J.serialize(c)) === JSON.stringify(file) && dist(centre(c, 'Head'), centre(b, 'Head')) < 1e-12 && Object.keys(file.standard).length === 102 && file.standard.c1c2.stock === undefined && file.standard.c2c3.stock === true, 'a joints file keeps limits and values of the spine');
  const woman = make('female', 1.594); J.apply(woman, J.validate(file, names(woman)), 'all'); J.sync(woman);
  ok(T.SPINE.every(id => J.value(woman, id).join() === J.value(b, id).join()) && woman.jointMeta.c1c2.limits.max[1] === 20 && !woman.jointAlerts, 'and loads on the other body');
  const scene = () => ({ version: 4, selectedIndex: 0, bodies: [{ sex: 'male', height: 1.722, world: { x: 0, z: 0, yaw: 0, tilt: 0 }, symmetry: true, joints: JSON.parse(JSON.stringify(b.joints)), bones: {} }] });
  const both = { male: names(b), female: names(woman) }, read = Bones.validateScene(scene(), both, T.NAMES);
  ok(Object.keys(read.bodies[0].joints).length === 102 && read.bodies[0].joints.c1c2.join() === b.joints.c1c2.join(), 'a scene holds the pose of all 102 joints');
  for (const id of ['c0c1', 't6t7', 'l5s1']) { const s = scene(); delete s.bodies[0].joints[id]; throws(() => Bones.validateScene(s, both, T.NAMES), `a scene without ${id}`, new RegExp(`Invalid joint: ${id}`)); }
  const old = scene(); old.version = 3; old.bodies[0].joints = Object.fromEntries(['neck', 'jaw', 'kneeL'].map(id => [id, [0, 0, 0]]));
  throws(() => Bones.validateScene(old, both, T.NAMES), 'a scene of the version before', /Unsupported or invalid scene file/);
  throws(() => J.validate({ app: 'skeleton-studio-joints', version: 2, standard: { neck: { type: 'ball', axis: [1, 0, 0], limits: { min: [-45, -60, -45], max: [45, 60, 45] } } } }, names(b)), 'a joints file of the version before', /Unsupported joints file version/);
  const grow = (body, height) => { body.height = height; body.fit = G2.fitVertical(sources[body.sex].meta, height, G2.formulaTargets(body.sex, height)); body.meshes = G2.transformToFit(sources[body.sex].mesh, G2.makeBaseFit(sources[body.sex].meta), body.fit); R.buildPivots(body); J.sync(body); };
  const y0 = b.pivots.c3c4[1], v0 = T.SPINE.map(id => J.value(b, id).join()).join(';');
  grow(b, 1.4);
  ok(b.pivots.c3c4[1] < y0 * 0.85 && b.pivots.c3c4[0] === 0 && T.SPINE.map(id => J.value(b, id).join()).join(';') === v0 && b.jointMeta.c1c2.limits.max[1] === 20 && G.inside(b.pivots.c3c4, mesh(b, 'C4')) && !b.jointAlerts, 'after a height change the points move with the bones, values and limits stay');
}

{
  const full = make('male', 1.722);
  const without = (...gone) => { const body = { ...full, meshes: full.meshes.filter(o => !gone.includes(o.name)), sourceMesh: null, boneTransforms: {}, pivots: null, stockBalls: null }; R.buildPivots(body); return body; };
  const noC4 = without('C4');
  ok(!noC4.stockBalls.c3c4 && !noC4.stockBalls.c4c5 && dist(noC4.pivots.c3c4, noC4.pivots.c5c6) === 0 && dist(noC4.pivots.c4c5, noC4.pivots.c5c6) === 0 && noC4.stockBalls.c2c3 && Object.keys(noC4.pivots).length === 102, 'without C4 the two joints around it rest on the point of the joint below');
  const noRibs = without(...names(full).filter(n => /^Rib/.test(n)));
  ok(Object.keys(noRibs.stockBalls).length === 100 && dist(noRibs.pivots.t5t6, full.pivots.t5t6) < 1e-9, 'without ribs the spine is found as before');
  const noHead = without('Head');
  ok(!noHead.stockBalls.c0c1 && dist(noHead.pivots.c0c1, noHead.pivots.c1c2) === 0 && dist(noHead.pivots.jaw, full.pivots.jaw) < 1e-9, 'without the skull the top joint rests on the C1-C2 point');
  throws(() => without('L5'), 'without L5', /Missing source bones needed to rig the spine\./);
  throws(() => without('Sacrum'), 'without the sacrum', /Missing source bones needed to rig the spine\./);
  const seamOnly = (() => { const keep = B.forBody; B.forBody = () => ({}); try { const body = { ...full, pivots: null, stockBalls: null }; R.buildPivots(body); return body; } finally { B.forBody = keep; } })();
  ok(Object.keys(seamOnly.pivots).length === 102 && T.SPINE.every(id => seamOnly.pivots[id][0] === 0 && Number.isFinite(seamOnly.pivots[id][1])) && dist(seamOnly.pivots.c3c4, full.pivots.c3c4) < 0.03, 'if no point can be measured the gap between the two bones is used', mm(dist(seamOnly.pivots.c3c4, full.pivots.c3c4)));
  const b = make('male', 1.722), p0 = b.pivots.c0c1.slice(), q0 = b.pivots.c3c4.slice();
  b.boneTransforms.Head = { translation: [0.002, 0.004, -0.003], rotation: [0, 0, 0] }; b.boneTransforms.C4 = { translation: [0, 0.003, 0.002], rotation: [0, 0, 0] }; b.boneTransforms.C3 = { translation: [0.01, 0.01, 0.01], rotation: [0, 0, 0] }; J.sync(b);
  ok(dist(sub(b.pivots.c0c1, p0), [0.002, 0.004, -0.003]) < 1e-9 && dist(sub(b.pivots.c3c4, q0), [0, 0.003, 0.002]) < 1e-9, 'a moved skull takes the top point along, a moved lower vertebra takes its joint along, a moved upper one does not');
  b.boneTransforms = {}; J.sync(b);
  ok(dist(R.targetLocalPoint(b, 'neck'), b.pivots.c7t1) === 0 && R.targetRadius('neck') === 0.045 && dist(R.targetLocalPoint(b, 'c3c4'), b.pivots.c3c4) === 0, 'the reach target "neck" is the C7-T1 point');
  S.bend(b, 'back', 0, 30); J.sync(b);
  ok(dist(R.targetLocalPoint(b, 'neck'), P.jointPoint(b, 'c7t1')) === 0 && dist(R.targetLocalPoint(b, 'neck'), b.pivots.c7t1) > 0.1 && dist(R.targetLocalPoint(b, 'pelvis'), R.targetLocalPoint(full, 'pelvis')) === 0 && dist(R.targetLocalPoint(b, 'chest'), R.targetLocalPoint(full, 'chest')) > 0.05, 'targets follow the bent spine, the pelvis stays');
  const reachHand = R.limbReach(b, 'handL'), reachLeg = R.limbReach(b, 'footL');
  ok(near(reachHand.maximum, R.limbReach(full, 'handL').maximum, 1e-9) && dist(reachHand.base, R.limbReach(full, 'handL').base) > 0.05 && dist(reachLeg.base, R.limbReach(full, 'footL').base) === 0, 'an arm keeps its length and starts from the moved shoulder, a leg is untouched');
  const marks = R.jointMarkerPoints(b);
  ok(JSON.stringify(marks.small) === '[19,102]' && marks.count === 102 && marks.positions.length === 102 * 3 && T.SPINE.every((id, i) => { const at = (19 + i) * 3, w = P.jointPoint(b, id); return Math.hypot(marks.positions[at] - w[0], marks.positions[at + 1] - w[1], marks.positions[at + 2] - w[2]) < 1e-5; }) && R.jointMarkerPoints(b, 'c3c4').active === 19 + 3, 'markers: 19 large body joints, then the spine, hands and feet small, each at its posed point', JSON.stringify([marks.small, marks.count]));
  R.resetPose(b); J.sync(b);
  ok(T.SPINE.every(id => J.value(b, id).every(n => n === 0)), 'Reset pose straightens the spine');
  for (const name of Object.keys(R.POSES || {})) { R.applyPosePreset(b, name); J.sync(b); ok(T.SPINE.every(id => J.value(b, id).every(n => n === 0)) && !b.jointAlerts, `pose preset ${name} leaves the spine straight`); }
}
{
  const lim = (b, region, axis, side) => S.members(b, region).map(id => b.jointMeta[id].limits[side][axis]);
  const usual = (b, region, axis, side) => T.REGIONS[region].ids.map(id => J.defaultMeta(b, id).limits[side][axis]);
  const cents = list => list.every(n => near(n * 100, Math.round(n * 100), 1e-9)), stock = (b, region) => T.REGIONS[region].ids.every(id => J.sameMeta(b.jointMeta[id], J.defaultMeta(b, id)));
  const b = make('male', 1.722), others = () => JSON.stringify([T.REGIONS.chest.ids.map(id => b.jointMeta[id]), T.REGIONS.back.ids.map(id => b.jointMeta[id]), lim(b, 'neck', 0, 'min'), lim(b, 'neck', 1, 'max'), lim(b, 'neck', 2, 'min')]), before = others();
  ok(S.members(b, 'neck').length === 8 && S.members(b, 'chest').length === 12 && S.members(b, 'back').length === 5, 'every spine joint is a member of its region');
  ok(S.setSpan(b, 'neck', 0, 'max', 40) === 8, 'setSpan reports the 8 neck joints it changed');
  let now = lim(b, 'neck', 0, 'max'), was = usual(b, 'neck', 0, 'max');
  ok(near(sum(now), 40, 1e-9) && near(S.span(b, 'neck', 0)[1], 40, 1e-9) && cents(now), 'whole neck forward limit 40: the eight limits add up to exactly 40, each with two decimals', JSON.stringify(now));
  ok(now.every((n, i) => near(n, was[i] * 40 / 57.2, 0.0101)) && now.every((n, i) => n < was[i] && n > 0), 'every joint keeps its share of the whole', JSON.stringify(now));
  ok(others() === before && near(S.span(b, 'neck', 0)[0], -58.3, 1e-9), 'the back limit, turn, tilt and the other two regions are untouched');
  ok(!stock(b, 'neck') && JSON.parse(JSON.stringify(J.serialize(b, false))).standard.c3c4.stock === undefined, 'the neck joints now count as edited');
  S.setSpan(b, 'neck', 0, 'max', 57.2);
  ok(stock(b, 'neck') && JSON.parse(JSON.stringify(J.serialize(b, false))).standard.c3c4.stock === true, 'typing the usual total again gives the default limits back exactly', JSON.stringify(lim(b, 'neck', 0, 'max')));
  for (const total of [40, 30, 12.34, 75, 5, 0.03, 120, 30]) S.setSpan(b, 'neck', 0, 'max', total);
  const direct = make('male', 1.722); S.setSpan(direct, 'neck', 0, 'max', 30);
  ok(JSON.stringify(lim(b, 'neck', 0, 'max')) === JSON.stringify(lim(direct, 'neck', 0, 'max')) && near(sum(lim(b, 'neck', 0, 'max')), 30, 1e-9), 'eight changes in a row end exactly where one change ends: the shares do not drift', JSON.stringify([lim(b, 'neck', 0, 'max'), lim(direct, 'neck', 0, 'max')]));
  S.setSpan(b, 'neck', 0, 'max', 0.03); now = lim(b, 'neck', 0, 'max');
  ok(near(sum(now), 0.03, 1e-9) && now.every(n => n >= 0 && n <= 0.01 + 1e-12) && T.REGIONS.neck.ids.every(id => b.jointMeta[id].limits.min[0] <= 0), 'a total of 0.03 is shared out as three hundredths and no limit changes sign', JSON.stringify(now));
  S.setSpan(b, 'neck', 0, 'max', 0); now = lim(b, 'neck', 0, 'max');
  ok(now.every(n => n === 0) && S.span(b, 'neck', 0)[1] === 0 && Object.is(now[0], 0), 'a total of 0 closes the forward bend of every joint');
  S.setSpan(b, 'neck', 0, 'max', 20); now = lim(b, 'neck', 0, 'max');
  ok(near(sum(now), 20, 1e-9) && now.every((n, i) => near(n, was[i] * 20 / 57.2, 0.0101)), 'from 0 the total is shared out by the usual proportions', JSON.stringify(now));
  S.setSpan(b, 'neck', 0, 'max', 57.2);
  S.setSpan(b, 'neck', 0, 'min', 40);
  ok(near(S.span(b, 'neck', 0)[0], -40, 1e-9) && lim(b, 'neck', 0, 'min').every(n => n < 0) && near(S.span(b, 'neck', 0)[1], 57.2, 1e-9), 'a Min typed without its minus sign is taken as 40 back', JSON.stringify(lim(b, 'neck', 0, 'min')));
  S.setSpan(b, 'neck', 0, 'max', -25);
  ok(near(S.span(b, 'neck', 0)[1], 25, 1e-9) && lim(b, 'neck', 0, 'max').every(n => n > 0) && near(S.span(b, 'neck', 0)[0], -40, 1e-9), 'a Max typed with a minus sign is taken as 25 forward');
  S.setSpan(b, 'neck', 0, 'max', NaN);
  ok(S.span(b, 'neck', 0)[1] === 0, 'no number counts as 0');
  S.setSpan(b, 'neck', 0, 'max', 5000); now = lim(b, 'neck', 0, 'max');
  ok(now.every(n => n <= 180) && now.some(n => n === 180) && sum(now) > 1000, 'no joint goes past the hard cap of 180', JSON.stringify(now));
  ok(S.resetSpan(b, 'neck') === 8 && stock(b, 'neck') && others() === before, 'resetSpan gives all eight joints their default limits again');
}

{
  const lim = (b, region, axis, side) => T.REGIONS[region].ids.map(id => b.jointMeta[id].limits[side][axis]);
  const b = make('female', 1.594);
  J.setLimit(b, 'c1c2', 0, 'max', 0); J.setLimit(b, 'c4c5', 0, 'max', 20);
  const was = lim(b, 'neck', 0, 'max'), whole = sum(was);
  S.setSpan(b, 'neck', 0, 'max', 30);
  let now = lim(b, 'neck', 0, 'max');
  ok(now[1] === 0 && near(sum(now), 30, 1e-9) && now.every((n, i) => near(n, was[i] * 30 / whole, 0.0101)) && near(now[4] / now[3], 20 / 8.8, 0.01), 'limits edited joint by joint keep their own shares: a closed joint stays closed, a widened one stays wider', JSON.stringify([was, now]));
  J.setType(b, 'c3c4', 'fixed');
  const fixed = JSON.stringify(b.jointMeta.c3c4);
  ok(S.members(b, 'neck').length === 7 && !S.members(b, 'neck').includes('c3c4') && S.setSpan(b, 'neck', 1, 'max', 30) === 7, 'a fixed joint is no member: 7 joints share the change');
  now = T.REGIONS.neck.ids.filter(id => id !== 'c3c4').map(id => b.jointMeta[id].limits.max[1]);
  ok(near(sum(now), 30, 1e-9) && near(S.span(b, 'neck', 1)[1], 30, 1e-9) && JSON.stringify(b.jointMeta.c3c4) === fixed, 'the seven share a turn of 30 and the fixed joint is left alone', JSON.stringify(now));
  ok(S.resetSpan(b, 'neck') === 7 && JSON.stringify(b.jointMeta.c3c4) === fixed && T.REGIONS.neck.ids.filter(id => id !== 'c3c4').every(id => J.sameMeta(b.jointMeta[id], J.defaultMeta(b, id))), 'resetSpan restores the seven and leaves the fixed joint alone');
  for (const id of T.REGIONS.neck.ids) J.setType(b, id, 'fixed');
  const all = JSON.stringify(T.REGIONS.neck.ids.map(id => b.jointMeta[id]));
  ok(S.setSpan(b, 'neck', 0, 'max', 30) === 0 && S.resetSpan(b, 'neck') === 0 && JSON.stringify(T.REGIONS.neck.ids.map(id => b.jointMeta[id])) === all && S.span(b, 'neck', 0).join() === '0,0', 'a region of fixed joints has nothing to change');
}

{
  const b = make('male', 1.722);
  S.bend(b, 'neck', 0, 57.2); S.bend(b, 'chest', 2, -17.8); S.bend(b, 'back', 1, 3); J.sync(b);
  const head = centre(b, 'Head');
  ok(near(S.total(b, 'neck', 0), 57.2, 1e-9) && near(S.total(b, 'chest', 2), -17.8, 1e-9) && near(S.total(b, 'back', 1), 3, 1e-9) && !b.jointAlerts, 'neck fully forward, chest fully tilted, lower back turned half way');
  S.setSpan(b, 'neck', 0, 'max', 40); J.sync(b);
  ok(near(S.total(b, 'neck', 0), 40, 1e-9) && T.REGIONS.neck.ids.every(id => J.value(b, id)[0] === b.jointMeta[id].limits.max[0]) && !b.jointAlerts && dist(centre(b, 'Head'), head) > 0.01, 'a tighter forward limit takes the bent neck along to the new limit: nothing is flagged', String(S.total(b, 'neck', 0)));
  S.setSpan(b, 'neck', 0, 'max', 80); J.sync(b);
  ok(near(S.total(b, 'neck', 0), 40, 1e-9) && !b.jointAlerts, 'a wider limit leaves the pose where it is');
  S.setSpan(b, 'chest', 2, 'min', 10); J.sync(b);
  const chest = T.REGIONS.chest.ids.map(id => b.jointMeta[id].limits.min[2]);
  ok(near(sum(chest), -10, 1e-9) && near(S.total(b, 'chest', 2), -10, 1e-9) && chest.every(n => n < 0 && near(n * 100, Math.round(n * 100), 1e-9)) && near(S.span(b, 'chest', 2)[1], 17.8, 1e-9), 'the chest: 12 joints share a tilt of 10 to the left, the tilt to the right is untouched', JSON.stringify(chest));
  S.setSpan(b, 'back', 1, 'max', 2); S.setSpan(b, 'back', 1, 'min', 2); J.sync(b);
  const back = T.REGIONS.back.ids.map(id => b.jointMeta[id].limits);
  ok(near(S.span(b, 'back', 1)[1], 2, 1e-9) && near(S.span(b, 'back', 1)[0], -2, 1e-9) && near(S.total(b, 'back', 1), 2, 1e-9) && back.every(l => near(l.max[1], -l.min[1], 1e-12)), 'the lower back: a turn of 2 to each side, and the pose follows');
  const file = JSON.parse(JSON.stringify(J.serialize(b))), c = make('male', 1.722);
  c.joints = JSON.parse(JSON.stringify(b.joints)); J.apply(c, J.validate(file, names(c)), 'custom'); J.sync(c);
  ok(T.SPINE.every(id => JSON.stringify(c.jointMeta[id]) === JSON.stringify(b.jointMeta[id]) && JSON.stringify(J.value(c, id)) === JSON.stringify(J.value(b, id))) && !c.jointAlerts, 'the changed limits and the pose come back from a file');
  for (const region of ['neck', 'chest', 'back']) S.resetSpan(b, region);
  J.sync(b);
  ok(T.SPINE.every(id => J.sameMeta(b.jointMeta[id], J.defaultMeta(b, id))) && near(S.total(b, 'back', 1), 2, 1e-9) && near(S.total(b, 'chest', 2), -10, 1e-9) && !b.jointAlerts, 'resetSpan on all three regions: every spine joint is stock again and the pose stays');
}

for (const sex of ['male', 'female']) for (const region of ['neck', 'chest', 'back']) for (let axis = 0; axis < 3; axis++) for (const side of ['min', 'max']) {
  const b = make(sex, stockHeight[sex]), ids = T.REGIONS[region].ids, was = ids.map(id => J.defaultMeta(b, id).limits[side][axis]), whole = sum(was), sign = side === 'min' ? -1 : 1;
  let good = true, worst = 0;
  for (const total of [0.5, 3, 7.77, 19.99, 33.3, 64, 100.01, Math.abs(whole) * 2, Math.abs(whole)]) {
    S.setSpan(b, region, axis, side, total);
    const now = ids.map(id => b.jointMeta[id].limits[side][axis]);
    if (!near(sum(now), sign * Math.round(total * 100) / 100, 1e-9) || now.some(n => sign * n < 0 || !near(n * 100, Math.round(n * 100), 1e-9))) good = false;
    worst = Math.max(worst, ...now.map((n, i) => Math.abs(n - was[i] * sign * total / whole)));
  }
  ok(good && worst <= 0.0101 && ids.every(id => J.sameMeta(b.jointMeta[id], J.defaultMeta(b, id))), `${sex} ${region} axis ${axis} ${side}: nine totals in a row are exact, in proportion, and the last one is the default again`, String(worst));
}
{
  const ids = T.REGIONS.neck.ids, lim = (b, side, axis) => ids.map(id => b.jointMeta[id].limits[side][axis]), stock = b => ids.every(id => J.sameMeta(b.jointMeta[id], J.defaultMeta(b, id)));
  const b = make('male', 1.722), usual = lim(b, 'min', 0), rest = ids.filter(id => id !== 'c3c4');
  J.setLimit(b, 'c3c4', 0, 'min', 2); J.setLimit(b, 'c3c4', 0, 'max', 5); J.setValue(b, 'c3c4', [3, 0, 0]);
  const own = JSON.stringify(b.jointMeta.c3c4), maxes = JSON.stringify(lim(b, 'max', 0));
  ok(S.setSpan(b, 'neck', 0, 'min', 30) === 7, 'a joint whose own Min lies above 0 takes no part: 7 joints share the change');
  let now = lim(b, 'min', 0);
  ok(near(sum(now), -30, 1e-9) && JSON.stringify(b.jointMeta.c3c4) === own && JSON.stringify(lim(b, 'max', 0)) === maxes && ids.every((id, i) => id === 'c3c4' || near(now[i], usual[i] * 32 / 52.2, 0.0101)), 'it keeps its limit, the other seven make up the total of 30 in proportion', JSON.stringify(now));
  S.setSpan(b, 'neck', 0, 'min', 120); now = lim(b, 'min', 0);
  ok(near(sum(now), -120, 1e-9) && JSON.stringify(b.jointMeta.c3c4) === own && J.value(b, 'c3c4')[0] === 3 && !b.jointAlerts, 'a wider limit of the whole neck leaves that joint and its pose alone', JSON.stringify(now));
  S.setSpan(b, 'neck', 0, 'min', 50.2);
  ok(rest.every(id => J.sameMeta(b.jointMeta[id], J.defaultMeta(b, id))) && JSON.stringify(b.jointMeta.c3c4) === own && near(S.span(b, 'neck', 0)[0], -50.2, 1e-9), 'typing 50.2, the usual total with that joint at +2, gives the seven their default limits back');
  for (const id of ids) J.setLimit(b, id, 1, 'max', 0);
  J.setLimit(b, 'c1c2', 1, 'max', 5); J.setLimit(b, 'c2c3', 1, 'min', -9); J.setLimit(b, 'c2c3', 1, 'max', -4.99);
  ok(S.setSpan(b, 'neck', 1, 'max', 40) === 7 && JSON.stringify(lim(b, 'max', 1)) === '[0,44.99,-4.99,0,0,0,0,0]' && near(S.span(b, 'neck', 1)[1], 40, 1e-9), 'limits that nearly cancel out: the total is still what was typed, closed joints stay closed', JSON.stringify(lim(b, 'max', 1)));
  ok(S.resetSpan(b, 'neck') === 8 && stock(b), 'resetSpan brings all eight back, the joint with its own Min included');
}
{
  const ids = T.REGIONS.neck.ids, lim = b => ids.map(id => b.jointMeta[id].limits.max[1]), stock = b => ids.every(id => J.sameMeta(b.jointMeta[id], J.defaultMeta(b, id)));
  const b = make('male', 1.722), usual = lim(b);
  S.setSpan(b, 'neck', 1, 'max', 360);
  let now = lim(b);
  ok(near(sum(now), 360, 1e-9) && now[1] === 180 && now.every((n, i) => i === 1 || near(n, usual[i] * 180 / (sum(usual) - usual[1]), 0.0101)), 'a turn of 360: C1-C2 stops at its cap of 180, the others make up the rest in proportion', JSON.stringify(now));
  S.setSpan(b, 'neck', 1, 'max', 61.8);
  ok(stock(b), 'from there the usual 61.8 gives the default limits back', JSON.stringify(lim(b)));
  for (const total of [1440, 2000, 1e300]) {
    S.setSpan(b, 'neck', 1, 'max', total);
    ok(lim(b).every(n => n === 180) && S.span(b, 'neck', 1)[1] === 1440, `a turn of ${total}: every joint at 180, 1440 in all`);
    S.setSpan(b, 'neck', 1, 'max', 61.8);
    ok(stock(b), `after ${total} the usual 61.8 gives the default limits back`);
  }
  J.setLimit(b, 'c1c2', 1, 'max', 0); S.setSpan(b, 'neck', 1, 'max', 5000);
  ok(JSON.stringify(lim(b)) === '[180,0,180,180,180,180,180,180]', 'a joint closed by hand stays closed under any total', JSON.stringify(lim(b)));
  for (const region of ['chest', 'back']) for (let axis = 0; axis < 3; axis++) for (const side of ['min', 'max']) {
    const n = T.REGIONS[region].ids.length, sign = side === 'min' ? -1 : 1, was = S.span(b, region, axis)[side === 'min' ? 0 : 1];
    S.setSpan(b, region, axis, side, 180 * n - 0.01);
    const top = T.REGIONS[region].ids.map(id => b.jointMeta[id].limits[side][axis]);
    S.setSpan(b, region, axis, side, Math.abs(was));
    ok(near(sum(top), sign * (180 * n - 0.01), 1e-6) && top.every(v => sign * v <= 180) && T.REGIONS[region].ids.every(id => J.sameMeta(b.jointMeta[id], J.defaultMeta(b, id))), `${region} axis ${axis} ${side}: one hundredth below the most it can hold, and back to the defaults`, JSON.stringify(top));
  }
}
{
  const ids = T.REGIONS.neck.ids, b = make('male', 1.722), inside = () => ids.every(id => { const v = J.value(b, id)[0], l = b.jointMeta[id].limits; return v >= l.min[0] - 1e-12 && v <= l.max[0] + 1e-12; });
  J.setLimit(b, 'c3c4', 0, 'min', 2); J.setLimit(b, 'c3c4', 0, 'max', 5); S.setSpan(b, 'neck', 0, 'min', 30);
  const [lo, hi] = S.span(b, 'neck', 0);
  let good = near(lo, -30, 1e-9) && near(hi, 53.4, 1e-9);
  for (const total of [lo, -15, 0, 1, 2, 20, hi]) { S.bend(b, 'neck', 0, total); J.sync(b); if (!near(S.total(b, 'neck', 0), total, 1e-5) || !inside() || b.jointAlerts) good = false; }
  ok(good, 'with a joint that cannot reach 0, bend still gives every total between the ends', JSON.stringify([lo, hi]));
  S.bend(b, 'neck', 0, 2);
  ok(ids.every(id => J.value(b, id)[0] === (id === 'c3c4' ? 2 : 0)), 'at a total of 2 that joint is at its own Min and the others are straight', JSON.stringify(ids.map(id => J.value(b, id)[0])));
  S.bend(b, 'neck', 0, -100);
  const low = S.total(b, 'neck', 0);
  S.bend(b, 'neck', 0, 100);
  ok(near(low, lo, 1e-9) && near(S.total(b, 'neck', 0), hi, 1e-9) && inside(), 'beyond an end bend stops at that end');
}
console.log(`spine: ${checks} checks, ${fails} fails`);
