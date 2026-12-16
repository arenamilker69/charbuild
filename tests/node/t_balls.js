const H = require('./harness'), G = require('./gaplib');
const FILES = ['skeleton_fit_geometry.js', 'skeleton_fit_bones.js', 'skeleton_fit_templates.js', 'skeleton_fit_camera.js', 'skeleton_fit_pose.js', 'skeleton_fit_balls.js', 'skeleton_fit_rig.js', 'skeleton_fit_joints.js', 'skeleton_fit_joints_edit.js', 'skeleton_fit_joints_io.js', 'skeleton_fit_joints_view.js'];
const ctx = H.makeContext(FILES);
const R = H.get(ctx, 'SkeletonFitRig'), P = H.get(ctx, 'SkeletonFitPose'), J = H.get(ctx, 'SkeletonFitJoints'), B = H.get(ctx, 'SkeletonFitBalls'), T = H.get(ctx, 'SkeletonFitTemplates'), Geo = H.get(ctx, 'SkeletonFitGeometry');
let fails = 0, checks = 0;
const ok = (cond, label, extra = '') => { checks++; if (!cond) { fails++; console.log('FAIL', label, extra); } };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const f = v => v.map(n => n.toFixed(4)).join(',');
const mm = v => (v * 1000).toFixed(1);
const BIG = { shoulder: { ball: ['Humerus'], cups: ['Scapula'] }, elbow: { ball: ['Humerus'], cups: ['Ulna', 'Radius'], axis: true }, wrist: { ball: ['HandScaphoid', 'HandLuna', 'HandTriquetrum'], cups: ['Radius', 'Ulna'] }, hip: { ball: ['Femur'], cups: ['Pelvis'] }, knee: { ball: ['Femur'], cups: ['Tibia'], axis: true }, ankle: { ball: ['Tal'], cups: ['Tibia', 'Fibula'] } };
const PARTS = Object.keys(BIG), SEAM_ONLY = ['girdleL', 'girdleR'];
const seams = body => { const keep = B.forBody; B.forBody = () => ({}); const copy = { ...body, pivots: null, stockPivots: null, partBounds: null }; R.buildPivots(copy); B.forBody = keep; return copy.stockPivots; };
const mesh = (b, n) => b.meshes.find(m => m.name === n);
const sources = { male: H.loadSource(ctx, 'male'), female: H.loadSource(ctx, 'female') };

for (const sex of ['male', 'female']) for (const height of [1.45, 1.6, 1.722, 1.9, 2.05]) {
  const tag = `${sex} ${height}`, b = H.makeBody(ctx, sources[sex], sex, height), old = seams(b);
  J.sync(b);
  ok(Object.keys(b.stockBalls).length === 100, tag + ' 100 points found', String(Object.keys(b.stockBalls).length));
  for (const id of SEAM_ONLY) ok(dist(b.pivots[id], old[id]) === 0, `${tag} ${id} keeps its seam point`);
  for (const part of PARTS) {
    const spec = BIG[part], L = b.pivots[part + 'L'], Rt = b.pivots[part + 'R'], ball = b.stockBalls[part + 'L'];
    ok(L === b.stockPivots[part + 'L'] && dist(L, ball.point) === 0, `${tag} ${part} pivot is the ball centre`);
    ok(Math.abs(L[0] + Rt[0]) < 1e-9 && Math.abs(L[1] - Rt[1]) < 1e-9 && Math.abs(L[2] - Rt[2]) < 1e-9, `${tag} ${part} sides mirror`, f(L) + ' | ' + f(Rt));
    ok(ball.bone === spec.ball[0] + '_L' && ball.radius > 0.004 * height && ball.radius < 0.02 * height, `${tag} ${part} ball bone and radius`, `${ball.bone} ${mm(ball.radius)}`);
    const moved = dist(L, old[part + 'L']);
    ok(moved > 0.55 * ball.radius && moved < 2.6 * ball.radius, `${tag} ${part} moved from the rim to the middle`, `moved ${mm(moved)} r ${mm(ball.radius)}`);
    const balls = spec.ball.map(n => mesh(b, n + '_L')), cupV = spec.cups.map(n => mesh(b, n + '_L').vertices), all = balls.flatMap(m => m.vertices);
    const face = [...B.facing(all, cupV, B.MARGIN * height)].map(i => all[i]);
    const axis = spec.axis ? (b.stockBalls[part + 'L'].axis || [1, 0, 0]) : null, radial = p => { const d = [p[0] - L[0], p[1] - L[1], p[2] - L[2]]; if (!axis) return Math.hypot(...d); const s = d[0] * axis[0] + d[1] * axis[1] + d[2] * axis[2]; return Math.hypot(d[0] - axis[0] * s, d[1] - axis[1] * s, d[2] - axis[2] * s); };
    const rs = face.map(radial), mean = rs.reduce((s, v) => s + v, 0) / rs.length, dev = Math.sqrt(rs.reduce((s, v) => s + (v - mean) ** 2, 0) / rs.length);
    if (!axis) ok(face.length >= 12 && dev / mean < 0.2, `${tag} ${part} surface of the ball is evenly far from the point`, `n ${face.length} mean ${mm(mean)} dev ${mm(dev)} (${(dev / mean).toFixed(3)})`);
    const seamR = face.map(p => dist(p, old[part + 'L'])), sMean = seamR.reduce((s, v) => s + v, 0) / seamR.length, sDev = Math.sqrt(seamR.reduce((s, v) => s + (v - sMean) ** 2, 0) / seamR.length);
    if (!axis) ok(sDev / sMean > 2 * dev / mean, `${tag} ${part} seam was not evenly far`, `${(sDev / sMean).toFixed(3)} vs ${(dev / mean).toFixed(3)}`);
    if (height === 1.722 || height === 1.6) {
      if (part === 'wrist') ok(G.inside(L, mesh(b, 'HandCapitatum_L')) && !G.inside(L, mesh(b, 'Radius_L')), `${tag} wrist point sits in the head of the capitate`);
      else if (axis) { const hits = [-0.5, -0.25, 0.25, 0.5].filter(k => G.inside(L.map((v, i) => v + axis[i] * k * 2 * mean), balls[0])).length; ok(hits >= 2, `${tag} ${part} axis runs through the rounded end`, `hits ${hits}`); } else ok(G.inside(L, balls[0]), `${tag} ${part} point is inside ${ball.bone}`);
      ok(!spec.cups.some(n => G.inside(L, mesh(b, n + '_L'))), `${tag} ${part} point is not inside the socket bone`);
    }
    const direct = B.standard(new Map(b.meshes.map(m => [m.name, m])), height)[part + 'L'];
    ok(direct && dist(direct.point, L) < (axis ? 0.0045 : 0.003), `${tag} ${part} carried point matches a fit of the fitted meshes`, direct ? mm(dist(direct.point, L)) : 'none');
  }
}
{
  const b = H.makeBody(ctx, sources.male, 'male', 1.722); J.sync(b);
  const rest = R.packGeometry(b).positions.slice(), old = seams(b);
  const b2 = H.makeBody(ctx, sources.male, 'male', 1.722); b2.stockBalls = {}; b2.stockPivots = old; b2.pivots = { ...old }; J.sync(b2);
  const rest2 = R.packGeometry(b2).positions;
  let worst = 0; for (let i = 0; i < rest.length; i++) worst = Math.max(worst, Math.abs(rest[i] - rest2[i]));
  ok(worst === 0, 'rest pose is identical with seam points and ball points', String(worst));
  b.joints.kneeL = [90, 0, 0]; b2.joints.kneeL = [90, 0, 0]; J.sync(b); J.sync(b2);
  const p1 = R.packGeometry(b).positions, p2 = R.packGeometry(b2).positions; worst = 0; for (let i = 0; i < p1.length; i++) worst = Math.max(worst, Math.abs(p1[i] - p2[i]));
  ok(worst > 0.02 && worst < 0.09, 'a bent knee lands elsewhere than before', String(worst));
}
{
  const src = H.loadSource(ctx, 'female'), keep = B.standard; let calls = 0;
  const a = H.makeBody(ctx, src, 'female', 1.6);
  const t0 = performance.now(); for (let i = 0; i < 20; i++) B.forBody(a); const each = (performance.now() - t0) / 20;
  ok(each < 5, 'cached fit is fast', each.toFixed(2) + ' ms');
  const before = B.forBody(a).hipL.point.slice(), was = src.mesh;
  T.applyTemplateToSource(src, { Femur_L: { translation: [0.03, 0, 0], rotation: [0, 0, 0] } }, true);
  ok(src.mesh !== was, 'template change makes a new source mesh');
  const c = H.makeBody(ctx, src, 'female', 1.6), after = c.pivots.hipL;
  ok(Math.abs(after[0] - before[0] - 0.03 * 1.6 / src.rawMeta.default_height_m) < 0.002 && Math.abs(after[1] - before[1]) < 0.002, 'hip ball follows a femur moved in the template', f(before) + ' -> ' + f(after));
  ok(Math.abs(c.pivots.hipL[0] + c.pivots.hipR[0]) < 1e-9, 'template symmetry keeps the sides mirrored');
}
{
  const b = H.makeBody(ctx, sources.male, 'male', 1.722); J.sync(b);
  const hip = b.pivots.hipL.slice(), knee = b.pivots.kneeL.slice(), ankle = b.pivots.ankleL.slice(), shoulder = b.pivots.shoulderL.slice();
  b.boneTransforms.Femur_L = { translation: [0.02, -0.01, 0.005], rotation: [0, 0, 0] }; J.sync(b);
  ok(dist(b.pivots.hipL, [hip[0] + 0.02, hip[1] - 0.01, hip[2] + 0.005]) < 1e-12, 'hip point follows the moved femur');
  ok(dist(b.pivots.kneeL, [knee[0] + 0.02, knee[1] - 0.01, knee[2] + 0.005]) < 1e-12, 'knee point follows the moved femur');
  ok(dist(b.pivots.ankleL, ankle) === 0 && dist(b.pivots.hipR, [-hip[0], hip[1], hip[2]]) < 1e-9, 'other points stay');
  b.boneTransforms.Pelvis_L = { translation: [0.03, 0, 0], rotation: [0, 0, 0] }; J.sync(b);
  ok(dist(b.pivots.hipL, [hip[0] + 0.02, hip[1] - 0.01, hip[2] + 0.005]) < 1e-12, 'moving the socket bone does not move the ball point');
  b.boneTransforms = { Humerus_L: { translation: [0, 0, 0], rotation: [0, 0, 30] } }; J.sync(b);
  const want = H.get(ctx, 'SkeletonFitBones').transformPoint(shoulder, b.partBounds.get('Humerus_L').center, b.boneTransforms.Humerus_L);
  ok(dist(b.pivots.shoulderL, want) < 1e-12 && dist(want, shoulder) > 0.01, 'shoulder point turns with a turned humerus', mm(dist(want, shoulder)));
  const verts = mesh(b, 'Humerus_L').vertices, face = [...B.facing(verts, [mesh(b, 'Scapula_L').vertices], B.MARGIN * 1.722)].map(i => H.get(ctx, 'SkeletonFitBones').transformPoint(verts[i], b.partBounds.get('Humerus_L').center, b.boneTransforms.Humerus_L));
  const rs = face.map(p => dist(p, b.pivots.shoulderL)), mean = rs.reduce((s, v) => s + v, 0) / rs.length, dev = Math.sqrt(rs.reduce((s, v) => s + (v - mean) ** 2, 0) / rs.length);
  ok(dev / mean < 0.1, 'still the middle of the turned ball', (dev / mean).toFixed(3));
  b.boneTransforms = {}; J.sync(b);
  ok(dist(b.pivots.shoulderL, shoulder) === 0 && b.pivots.shoulderL === b.stockPivots.shoulderL, 'back without offset');
  const local = J.localFromRest(b, 'Scapula_L', [shoulder[0] + 0.01, shoulder[1], shoulder[2]]);
  J.movePivot(b, 'shoulderL', 'Scapula_L', local); J.sync(b);
  ok(dist(b.pivots.shoulderL, [shoulder[0] + 0.01, shoulder[1], shoulder[2]]) < 2e-6, 'an own point wins over the ball');
  b.boneTransforms.Humerus_L = { translation: [0.05, 0, 0], rotation: [0, 0, 0] }; J.sync(b);
  ok(dist(b.pivots.shoulderL, [shoulder[0] + 0.01, shoulder[1], shoulder[2]]) < 2e-6, 'an own point on the scapula ignores the humerus offset');
  ok(Math.abs(b.pivots.shoulderR[0] + shoulder[0] + 0.01) < 2e-6, 'own point was mirrored', f(b.pivots.shoulderR));
  b.boneTransforms = {}; J.restoreDefaults(b, 'shoulderL'); J.sync(b);
  ok(dist(b.pivots.shoulderL, shoulder) === 0 && dist(b.pivots.shoulderR, [-shoulder[0], shoulder[1], shoulder[2]]) < 1e-9, 'Restore defaults goes back to the ball on both sides', f(b.pivots.shoulderL) + ' | ' + f(b.pivots.shoulderR));
  const saved = J.serialize(b); ok(!JSON.stringify(saved).includes('"pivot"') || !saved.standard || !Object.values(saved.standard).some(m => m.pivot), 'defaults are not written into the joints file', JSON.stringify(saved).slice(0, 200));
}
{
  const keep = B.forBody; B.forBody = () => ({});
  const b = H.makeBody(ctx, sources.male, 'male', 1.722); J.sync(b);
  B.forBody = keep;
  const b2 = H.makeBody(ctx, sources.male, 'male', 1.722), old = seams(b2);
  ok(P.JOINT_NAMES.every(id => dist(b.pivots[id], old[id]) === 0) && Object.keys(b.stockBalls).length === 0, 'without balls every joint falls back to its seam');
  B.forBody = body => { const all = keep(body); delete all.kneeL; return all; };
  const b3 = H.makeBody(ctx, sources.male, 'male', 1.722); J.sync(b3);
  B.forBody = keep;
  ok(dist(b3.pivots.kneeL, old.kneeL) === 0 && dist(b3.pivots.kneeR, b2.pivots.kneeR) === 0 && dist(b3.pivots.hipL, b2.pivots.hipL) === 0, 'one missing ball only affects its own joint');
  const broken = new Map(b2.meshes.map(m => [m.name, m.name === 'Femur_L' ? { ...m, vertices: m.vertices.map(p => [p[0] + 0.5, p[1], p[2]]) } : m]));
  const res = B.standard(broken, 1.722);
  ok(!res.hipL && !res.kneeL && res.hipR && res.shoulderL, 'a bone far from its socket gives no ball', Object.keys(res).join());
  const noBone = new Map(b2.meshes.filter(m => m.name !== 'Tal_L').map(m => [m.name, m]));
  ok(!B.standard(noBone, 1.722).ankleL && B.standard(noBone, 1.722).ankleR, 'a missing bone gives no ball');
}
{
  const E = require('./ex11');
  for (const [sex, height] of [['male', 1.722], ['female', 1.6]]) {
    const b = H.makeBody(E.ctx, H.loadSource(E.ctx, sex), sex, height), keep = E.B.forBody, R2 = H.get(E.ctx, 'SkeletonFitRig');
    E.B.forBody = () => ({}); const copy = { ...b }; R2.buildPivots(copy); E.B.forBody = keep;
    b.ballCentre = Object.fromEntries(Object.entries(b.stockBalls).map(([k, v]) => [k, v.point]));
    for (const part of Object.keys(E.TESTS)) {
      const seam = E.measure(b, part, copy.stockPivots[part + 'L'], 'L', true), ball = E.measure(b, part, b.stockPivots[part + 'L'], 'L', true);
      ok(['wrist', 'forearm', 'subtalar'].includes(part) ? ball.meanLift < seam.meanLift : ball.worstLift < 0.7 * seam.worstLift && ball.meanLift < 0.7 * seam.meanLift, `${sex} ${part} socket stays on the ball while the joint moves`, `worst drift mm seam ${mm(seam.worstLift)} -> ball ${mm(ball.worstLift)}, mean ${mm(seam.meanLift)} -> ${mm(ball.meanLift)}`);
      console.log(`   drift ${sex} ${part.padEnd(8)} worst ${mm(seam.worstLift).padStart(5)} -> ${mm(ball.worstLift).padStart(4)} mm   mean ${mm(seam.meanLift).padStart(5)} -> ${mm(ball.meanLift).padStart(4)} mm`);
    }
  }
}
{
  const b = H.makeBody(ctx, sources.male, 'male', 1.722), by = edit => new Map(b.meshes.map(m => [m.name, edit(m)]));
  const flat = B.standard(by(m => m.name === 'Humerus_L' ? { ...m, faces: [] } : m), 1.722);
  ok(flat.shoulderL && !flat.elbowL && flat.elbowR, 'a ball bone without faces: sphere joints still fit, the hinge is left out', Object.keys(flat).join());
  const dot = B.standard(by(m => m.name === 'Femur_L' ? { ...m, vertices: m.vertices.map(() => [0.08, 0.88, 0.03]) } : m), 1.722);
  ok(!dot.hipL && !dot.kneeL, 'a collapsed bone gives no ball', Object.keys(dot).join());
  const nan = B.standard(by(m => m.name === 'Tal_L' ? { ...m, vertices: m.vertices.map(() => [NaN, NaN, NaN]) } : m), 1.722);
  ok(!nan.ankleL && nan.ankleR, 'a bone of NaN gives no ball');
  ok(Object.keys(B.standard(new Map(), 1.7)).length === 0, 'no bones, no balls');
  const tiny = B.standard(by(m => ({ ...m, vertices: m.vertices.slice(0, 3), faces: [[0, 1, 2]] })), 1.722);
  ok(Object.keys(tiny).length === 0, 'three-vertex bones give no balls', Object.keys(tiny).join());
}
{
  const E = H.get(ctx, 'SkeletonFitJoints');
  const chain = (kind, k) => k === 1 ? [['Meta', 'ProxP'], ['ProxP', 'DistP']] : [['Meta', 'ProxP'], ['ProxP', 'MidP'], ['MidP', 'DistP']];
  let seen = 0, shallow = Infinity;
  for (const sex of ['male', 'female']) for (const height of [1.45, 1.6, 1.722, 1.9, 2.05]) {
    const b = H.makeBody(ctx, sources[sex], sex, height), tag = `${sex} ${height}`;
    for (const kind of ['Hand', 'Foot']) for (const k of [1, 2, 3, 4, 5]) for (const [from, to] of chain(kind, k)) {
      const L = B.forBone(b, `${kind}${to}${k}_L`), Rt = B.forBone(b, `${kind}${to}${k}_R`), name = `${tag} ${kind}${to}${k}`;
      ok(L && Rt && L.bone === `${kind}${from}${k}_L` && Rt.bone === `${kind}${from}${k}_R`, name + ' turns around the bone before it', L && L.bone);
      if (!L || !Rt) continue;
      seen++;
      const ballMesh = mesh(b, L.bone), cupMesh = mesh(b, `${kind}${to}${k}_L`), box = b.partBounds.get(L.bone), size = Math.hypot(...box.max.map((v, i) => v - box.min[i]));
      ok(G.inside(L.point, ballMesh) && !G.inside(L.point, cupMesh), name + ' point is inside the ball bone, not in the moving bone');
      ok(dist(L.point, [-Rt.point[0], Rt.point[1], Rt.point[2]]) < 1e-9 && Math.abs(L.radius - Rt.radius) < 1e-9, name + ' left and right mirror');
      const gap = Math.min(...cupMesh.vertices.map(v => dist(v, L.point)));
      ok(gap < L.radius * 3.2 && gap > L.radius * 0.5, name + ' the moving bone starts near the point', `gap ${mm(gap)} r ${mm(L.radius)}`);
      ok(L.radius > 0.0009 * height && L.radius < 0.0065 * height && L.radius < size * 0.3, name + ' radius is that of a knuckle', mm(L.radius));
      const deep = G.distance(L.point, G.prepare([ballMesh]), 6); if (deep !== null) shallow = Math.min(shallow, deep / L.radius);
    }
  }
  ok(seen === 280, 'all 28 finger and toe joints of 10 bodies', String(seen));
  ok(shallow > 0.3, 'every point sits well below the bone surface', shallow.toFixed(2));
  const b = H.makeBody(ctx, sources.male, 'male', 1.722);
  for (const name of ['HandMeta2_L', 'FootMeta1_R', 'Femur_L', 'HandCapitatum_L', 'Head', 'FootSesaLat_L', 'nothing', 'HandProxP9_L']) ok(B.forBone(b, name) === null, 'no ball for ' + name);
  ok(B.forBone({ ...b, meshes: b.meshes.filter(m => m.name !== 'HandMeta3_L') }, 'HandProxP3_L') === null, 'no ball when the bone before is missing');
  ok(B.forBone({ ...b, meshes: b.meshes.filter(m => m.name !== 'HandMidP3_L') }, 'HandDistP3_L') === null, 'no ball when the bone before is out of reach');
  J.ensure(b);
  const ball = B.forBone(b, 'HandProxP2_L'), frame = J.boneFrame(b, ball.bone), local = ball.point.map((v, i) => J.tidy((v - frame.center[i]) / frame.half[i]));
  const id = E.add(b, { bone: ball.bone, local, moves: 'HandProxP2_L' }), joint = J.custom(b, id), twin = J.custom(b, joint.twin);
  J.sync(b);
  ok(joint.name === 'HandProxP2 L joint' && joint.bone === 'HandMeta2_L' && joint.children.join() === 'HandProxP2_L,HandMidP2_L,HandDistP2_L', 'finger joint: named after the clicked bone, attached to the ball bone, moves the finger', JSON.stringify(joint));
  ok(twin && twin.name === 'HandProxP2 R joint' && twin.bone === 'HandMeta2_R' && twin.children.join() === 'HandProxP2_R,HandMidP2_R,HandDistP2_R', 'finger joint: mirror twin', JSON.stringify(twin));
  ok(dist(b.pivots[id], ball.point) < 2e-6 && dist(b.pivots[twin.id], B.forBone(b, 'HandProxP2_R').point) < 2e-6, 'finger joint: both points are the ball centres', f(b.pivots[id]));
  ok(J.parentOf(b, id) === 'wristL' && P.bonePath(b, 'HandMidP2_L').slice(-8).join() === 'girdleL,shoulderL,elbowL,forearmL,wristL,' + id + ',indexMcpL,indexPipL' && P.bonePath(b, 'HandMeta2_L').slice(-5).join() === 'girdleL,shoulderL,elbowL,forearmL,wristL', 'finger joint: carried by the wrist, carries the finger joints, the ball bone stays put', P.bonePath(b, 'HandMidP2_L').join());
  const rest = R.packGeometry(b).positions.slice();
  J.setValue(b, id, [40, 0, 0]); J.sync(b);
  const bent = R.packGeometry(b).positions, moved = new Set(); let off = 0, at = 0;
  for (const m of b.pickMeshes || b.meshes) { const n = (m.faces ? m.faces.length : 0) * 9; for (let i = 0; i < n; i++) if (Math.abs(bent[at + i] - rest[at + i]) > 1e-7) { moved.add(m.name); break; } at += n; }
  ok(dist(P.jointPoint(b, id), ball.point) < 2e-6, 'finger joint: the point stays in the ball while it bends');
  ok(at === rest.length ? [...moved].sort().join() === 'HandDistP2_L,HandMidP2_L,HandProxP2_L' : true, 'finger joint: bending moves the three finger bones only', `${[...moved].join()} (${at} of ${rest.length})`);
  const plain = E.add(b, { bone: 'Tibia_L', local: [0, 0, 0] });
  ok(J.custom(b, plain).name === 'Tibia L joint' && J.custom(b, J.custom(b, plain).twin).name === 'Tibia R joint' && J.custom(b, plain).children[0] === 'Tibia_L', 'a joint without a ball is added as before');
  E.rename(b, id, 'Index L joint');
  ok(J.custom(b, joint.twin).name === 'Index R joint', 'renaming keeps the side letter of the twin', J.custom(b, joint.twin).name);
  for (const [part, bone] of [['shoulder', 'Humerus'], ['elbow', 'Humerus'], ['wrist', 'HandScaphoid'], ['hip', 'Femur'], ['knee', 'Femur'], ['ankle', 'Tal']]) for (const side of ['L', 'R']) ok(E.pivotBone(b, part + side) === `${bone}_${side}`, `${part}${side} point is attached to its ball bone`, E.pivotBone(b, part + side));
  ok(E.pivotBone(b, 'c7t1') === 'T1' && E.pivotBone(b, 'girdleL') === 'Sternum', 'neck and girdle keep their bones');
  const keep = B.forBody; B.forBody = () => ({}); const bare = H.makeBody(ctx, sources.male, 'male', 1.722); B.forBody = keep; J.ensure(bare);
  ok(E.pivotBone(bare, 'shoulderL') === 'Scapula_L' && E.pivotBone(bare, 'hipR') === 'Pelvis_R', 'without balls the old attach bones are shown');
}
console.log(`balls: ${checks} checks, ${fails} fails`);
