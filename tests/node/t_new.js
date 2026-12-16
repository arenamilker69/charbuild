const H = require('./harness'), G = require('./gaplib');
const FILES = ['skeleton_fit_geometry.js', 'skeleton_fit_bones.js', 'skeleton_fit_templates.js', 'skeleton_fit_camera.js', 'skeleton_fit_pose.js', 'skeleton_fit_balls.js', 'skeleton_fit_rig.js', 'skeleton_fit_joints.js', 'skeleton_fit_joints_edit.js', 'skeleton_fit_joints_io.js'];
const ctx = H.makeContext(FILES);
const R = H.get(ctx, 'SkeletonFitRig'), P = H.get(ctx, 'SkeletonFitPose'), J = H.get(ctx, 'SkeletonFitJoints'), B = H.get(ctx, 'SkeletonFitBalls'), T = H.get(ctx, 'SkeletonFitJointTable'), Bones = H.get(ctx, 'SkeletonFitBones');
let fails = 0, checks = 0;
const ok = (cond, label, extra = '') => { checks++; if (!cond) { fails++; console.log('FAIL', label, extra); } };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], dist = (a, b) => Math.hypot(...sub(a, b));
const f = v => v.map(n => n.toFixed(3)).join(','), mm = v => (v * 1000).toFixed(1);
const sources = { male: H.loadSource(ctx, 'male'), female: H.loadSource(ctx, 'female') };
const make = (sex, height) => { const b = H.makeBody(ctx, sources[sex], sex, height); J.sync(b); return b; };
const mesh = (b, n) => b.meshes.find(m => m.name === n);
const centre = (b, n) => { const V = mesh(b, n).vertices, c = [0, 0, 0]; for (const v of V) { const q = R.posedBonePoint(v, b, n); for (let i = 0; i < 3; i++) c[i] += q[i] / V.length; } return c; };
const posed = (b, n) => ({ vertices: mesh(b, n).vertices.map(v => R.posedBonePoint(v, b, n)), faces: mesh(b, n).faces });
const rawAxis = (b, id) => (b.stockBalls[id] && b.stockBalls[id].axis) || (() => { const a = T.PARTS[T.partOf(id)].meta.axis; return T.sideOf(id) === 'R' ? [a[0], -a[1], -a[2]] : a; })();
const flex = (b, id, angle) => { b.joints[id] = P.matrixToEuler(P.axisMatrix(rawAxis(b, id), angle)); };
const rest = b => { R.resetPose(b); J.sync(b); };
const gap = (b, a, c) => { const A = posed(b, a).vertices, C = posed(b, c).vertices; let best = Infinity; for (const p of A) for (const q of C) { const d = dist(p, q); if (d < best) best = d; } return best; };

{
  ok(T.NAMES.length === 102 && new Set(T.NAMES).size === 102 && T.MAIN.length === 19 && T.SPINE.length === 25 && T.GROUPS.map(g => g[1].length).join() === '19,25,15,15,14,14', 'joint list', T.GROUPS.map(g => g[1].length).join());
  ok(P.JOINT_NAMES === T.NAMES && T.NAMES.slice(0, 5).join() === 'jaw,girdleL,shoulderL,elbowL,forearmL' && T.NAMES.slice(19, 22).join() === 'c0c1,c1c2,c2c3' && T.NAMES[43] === 'l5s1' && !('LEGACY' in T), 'order starts with the body joints');
  for (const sex of ['male', 'female']) {
    const b = make(sex, sex === 'male' ? 1.722 : 1.6), names = new Set(b.meshes.map(m => m.name)), owned = {};
    for (const m of b.meshes) { const chain = P.boneChain(m.name); if (chain.length) (owned[chain[chain.length - 1]] = owned[chain[chain.length - 1]] || []).push(m.name); }
    ok(T.NAMES.every(id => owned[id] && owned[id].length), sex + ' every joint moves a bone of its own', T.NAMES.filter(id => !owned[id]).join());
    ok(T.NAMES.every(id => names.has(T.JOINT_ANCHOR[id])), sex + ' every carrier bone exists');
    ok(T.NAMES.every(id => { const path = T.STANDARD_PATH[id], carrier = P.boneChain(T.JOINT_ANCHOR[id]); return path[path.length - 1] === id && path.slice(0, -1).join() === carrier.join(); }), sex + ' a joint is carried by the joints that move its carrier bone', T.NAMES.filter(id => T.STANDARD_PATH[id].slice(0, -1).join() !== P.boneChain(T.JOINT_ANCHOR[id]).join()).join());
    ok(owned.wristL.length === 12 && owned.subtalarL.length === 13 && owned.ankleL.join() === 'Tal_L' && owned.forearmL.join() === 'Radius_L' && owned.elbowL.join() === 'Ulna_L' && owned.thumbCmcL.join() === 'HandMeta1_L', sex + ' bones per joint', JSON.stringify([owned.wristL.length, owned.subtalarL.length]));
    ok(P.boneChain('HandDistP4_R').slice(-9).join() === 't4t5,girdleR,shoulderR,elbowR,forearmR,wristR,ringMcpR,ringPipR,ringDipR' && P.boneChain('HandDistP4_R').length === 22 && P.boneChain('FootDistP1_L').join() === 'hipL,kneeL,ankleL,subtalarL,toe1MtpL,toe1IpL' && P.boneChain('Jaw').slice(-3).join() === 'c1c2,c0c1,jaw' && P.boneChain('Jaw').length === 26 && P.boneChain('Head').length === 25 && P.boneChain('L5').join() === 'l5s1' && owned.jaw.join() === 'Jaw' && owned.c0c1.join() === 'Head' && owned.c7t1.join() === 'C7' && owned.t4t5.slice().sort().join() === 'Rib4_L,Rib4_R,Sternum,T4' && owned.t12l1.slice().sort().join() === 'Rib12_L,Rib12_R,T12' && P.boneChain('Sternum').join() === P.boneChain('T4').join() && P.boneChain('Rib9_R').slice(-1)[0] === 't9t10' && P.boneChain('Sacrum').length === 0 && P.boneChain('Pelvis_L').length === 0, 'chains');
    ok(J.LABELS.indexMcpL === 'Left index finger knuckle' && J.LABELS.toe1IpR === 'Right big toe end joint' && J.LABELS.forearmL === 'Left forearm turn' && J.LABELS.subtalarR === 'Right foot tilt' && J.LABELS.c7t1 === 'Neck C7–T1' && J.LABELS.c0c1 === 'Neck skull–C1' && J.LABELS.t12l1 === 'Chest T12–L1' && J.LABELS.l5s1 === 'Lower back L5–sacrum' && J.LABELS.jaw === 'Jaw' && J.LABELS.shoulderL === 'Left shoulder joint', 'labels');
  }
}
{
  for (const sex of ['male', 'female']) for (const height of [0.5, 1.2, 1.45, 1.6, 1.722, 1.9, 2.05, 2.5]) {
    const b = make(sex, height), tag = `${sex} ${height}`, found = Object.keys(b.stockBalls);
    ok(found.length === 100 && b.stockBalls.c7t1.bone === 'T1' && b.stockBalls.c0c1.bone === 'Head' && b.stockBalls.c1c2.bone === 'C2' && !b.stockBalls.girdleL && b.stockBalls.jaw.bone === 'Jaw' && b.stockBalls.jaw.point[0] === 0 && b.pivots.jaw[0] === 0 && dist(b.stockBalls.jaw.axis, [1, 0, 0]) < 1e-12, tag + ' 100 points found, the jaw on the midline', String(found.length));
    ok(T.NAMES.every(id => b.pivots[id] && b.pivots[id].every(Number.isFinite)), tag + ' every joint has a point');
    let worst = 0, bad = [];
    for (const id of found.filter(n => n.endsWith('L'))) {
      const l = b.stockBalls[id], r = b.stockBalls[id.slice(0, -1) + 'R'];
      worst = Math.max(worst, dist(l.point, [-r.point[0], r.point[1], r.point[2]]), l.axis ? dist(l.axis, [r.axis[0], -r.axis[1], -r.axis[2]]) : 0);
      if (l.axis && Math.abs(Math.hypot(...l.axis) - 1) > 1e-9) bad.push(id);
      if (T.PARTS[T.partOf(id)].meta.type === 'hinge' && !['knee', 'ankle'].includes(T.partOf(id)) && !l.axis) bad.push(id + ' no axis');
    }
    ok(worst < 1e-9 && !bad.length, tag + ' left and right mirror, axes are unit vectors', worst.toExponential(2) + ' ' + bad.join());
    for (const id of T.NAMES) {
      const m = J.defaultMeta(b, id), part = T.PARTS[T.partOf(id)].meta;
      if (m.type !== part.type || (m.type === 'hinge' && (m.limits.max[0] - m.limits.min[0] !== part.limits.max[0] - part.limits.min[0] || Math.max(...m.axis.map(Math.abs)) !== Math.max(...m.axis)))) { ok(false, `${tag} ${id} default`, JSON.stringify(m)); break; }
    }
    checks++;
    if ([1.6, 1.722].includes(height)) for (const id of found.filter(n => n.endsWith('L') && T.PARTS[T.partOf(n)].digit && !T.PARTS[T.partOf(n)].digit.saddle)) ok(G.inside(b.stockBalls[id].point, mesh(b, b.stockBalls[id].bone)), `${tag} ${id} point is inside ${b.stockBalls[id].bone}`);
  }
}
{
  for (const sex of ['male', 'female']) {
    const b = make(sex, sex === 'male' ? 1.722 : 1.6), at = n => centre(b, n), tag = sex + ' ';
    const moved = (id, angle, bone) => { rest(b); const from = at(bone); flex(b, id, angle); J.sync(b); const to = at(bone); rest(b); return sub(to, from); };
    ok(moved('elbowL', 90, 'HandCapitatum_L')[1] > 0.15, tag + 'elbow bends the forearm up, toward the elbow crease', f(moved('elbowL', 90, 'HandCapitatum_L')));
    ok(moved('kneeL', 90, 'Tal_L')[2] < -0.25, tag + 'knee bends the shin backward');
    ok(moved('ankleL', 40, 'FootDistP2_L')[1] < -0.05 && moved('ankleL', -20, 'FootDistP2_L')[1] > 0.03, tag + 'ankle: + points the toes down');
    ok(moved('forearmL', 60, 'HandDistP1_L')[2] > 0.03 && Math.abs(moved('forearmL', 60, 'HandCapitatum_L')[0]) < 0.01, tag + 'forearm: + turns the thumb forward (palm down)', f(moved('forearmL', 60, 'HandDistP1_L')));
    for (const [name, k] of [['index', 2], ['middle', 3], ['ring', 4], ['little', 5]]) {
      ok(moved(`${name}PipL`, 80, `HandDistP${k}_L`)[2] > 0.02 && moved(`${name}DipL`, 60, `HandDistP${k}_L`)[2] > 0.004, `${tag}${name} finger bends toward the palm`, f(moved(`${name}PipL`, 80, `HandDistP${k}_L`)));
      rest(b); const from = at(`HandDistP${k}_L`); J.setValue(b, `${name}McpL`, [0, -80, 0]); J.sync(b); ok(at(`HandDistP${k}_L`)[2] - from[2] > 0.04 && !b.jointAlerts, `${tag}${name} knuckle bends toward the palm`); rest(b);
    }
    ok(moved('thumbMcpL', 15, 'HandDistP1_L')[1] < -0.004 && moved('thumbIpL', 60, 'HandDistP1_L')[1] < -0.004, tag + 'thumb bends across the palm, toward the little finger', f(moved('thumbIpL', 60, 'HandDistP1_L')));
    for (const k of [1, 2, 3, 4, 5]) ok(moved(`toe${k}MtpL`, 30, `FootDistP${k}_L`)[1] < -0.004 && moved(`toe${k}MtpL`, -40, `FootDistP${k}_L`)[1] > 0.008, `${tag}toe ${k}: + curls down, - lifts`, f(moved(`toe${k}MtpL`, 30, `FootDistP${k}_L`)));
    { rest(b); const lift = id => { const a = at('FootMeta5_L')[1] - at('FootMeta1_L')[1]; flex(b, 'subtalarL', id); J.sync(b); const c = at('FootMeta5_L')[1] - at('FootMeta1_L')[1]; rest(b); return c - a; }; ok(lift(15) > 0.008 && lift(-30) < -0.015, tag + 'foot tilt: + lifts the outer edge (eversion), - the inner edge'); }
    for (const [id, angle] of [['elbowL', 120], ['kneeL', 100], ['forearmL', 70], ['indexPipL', 90], ['toe1MtpL', -60], ['thumbIpL', 70], ['subtalarL', -30], ['ankleL', 40]]) {
      rest(b); const lp = centre(b, 'HandDistP3_L'), lf = centre(b, 'FootDistP1_L'), other = id.slice(0, -1) + 'R';
      flex(b, id, angle); flex(b, other, angle); J.sync(b);
      const mirror = n => { const a = centre(b, n + '_L'), c = centre(b, n + '_R'); return dist(a, [-c[0], c[1], c[2]]); };
      ok(mirror('HandDistP3') < 1e-9 && mirror('FootDistP1') < 1e-9 && mirror('Radius') < 1e-9 && !b.jointAlerts, `${tag}${id} ${angle}: right side mirrors the left, inside the limits`, [mirror('HandDistP3'), b.jointAlerts ? [...b.jointAlerts].join() : ''].join(' '));
    }
    rest(b);
    const pairs = [['elbowL', 'Ulna_L', 'Humerus_L', [30, 90, 150]], ['forearmL', 'Radius_L', 'Ulna_L', [-80, -40, 40, 80]], ['forearmL', 'Radius_L', 'Humerus_L', [-80, 80]], ['kneeL', 'Tibia_L', 'Femur_L', [45, 90, 135]], ['ankleL', 'Tal_L', 'Tibia_L', [-20, 25, 50]], ['subtalarL', 'Nav_L', 'Tal_L', [-35, 15]], ['subtalarL', 'Cal_L', 'Tal_L', [-35, 15]], ['thumbMcpL', 'HandProxP1_L', 'HandMeta1_L', [-35, 15]], ['thumbIpL', 'HandDistP1_L', 'HandProxP1_L', [40, 80]], ['toe1MtpL', 'FootProxP1_L', 'FootMeta1_L', [-70, 45]], ['toe1IpL', 'FootDistP1_L', 'FootProxP1_L', [45, 90]]];
    for (const [name, k] of [['index', 2], ['middle', 3], ['ring', 4], ['little', 5]]) pairs.push([`${name}PipL`, `HandMidP${k}_L`, `HandProxP${k}_L`, [50, 100]], [`${name}DipL`, `HandDistP${k}_L`, `HandMidP${k}_L`, [45, 90]]);
    for (const k of [2, 3, 4, 5]) pairs.push([`toe${k}MtpL`, `FootProxP${k}_L`, `FootMeta${k}_L`, [-40, 40]], [`toe${k}PipL`, `FootMidP${k}_L`, `FootProxP${k}_L`, [35]], [`toe${k}DipL`, `FootDistP${k}_L`, `FootMidP${k}_L`, [-30, 60]]);
    let widest = [0, ''];
    for (const [id, moving, still, angles] of pairs) {
      rest(b); const g0 = gap(b, moving, still), r = (b.stockBalls[id] || { radius: 0.01 }).radius;
      for (const angle of angles) { flex(b, id, angle); J.sync(b); const g = gap(b, moving, still), open = g - g0; if (open > widest[0]) widest = [open, `${id} ${angle}`]; ok(open < Math.max(0.0035, 0.45 * r) && !b.jointAlerts, `${tag}${id} at ${angle}: ${moving} stays on ${still}`, `gap ${mm(g0)} -> ${mm(g)} mm, r ${mm(r)}`); }
    }
    rest(b);
    console.log(`   ${sex}: widest opening of a joint gap over all hinges: ${mm(widest[0])} mm at ${widest[1]}`);
    for (const k of [2, 3, 4, 5]) { const name = ['', '', 'index', 'middle', 'ring', 'little'][k]; rest(b); const g0 = gap(b, `HandProxP${k}_L`, `HandMeta${k}_L`); for (const v of [[0, -90, 0], [0, 30, 0], [0, -45, 20], [0, 0, -20]]) { J.setValue(b, `${name}McpL`, v); J.sync(b); ok(gap(b, `HandProxP${k}_L`, `HandMeta${k}_L`) - g0 < 0.003 && !b.jointAlerts, `${tag}${name} knuckle ${v}: finger stays on its metacarpal`, mm(gap(b, `HandProxP${k}_L`, `HandMeta${k}_L`) - g0)); } }
    rest(b); { const g0 = gap(b, 'HandMeta1_L', 'HandTrapezium_L'); for (const v of [[35, -50, 0], [-15, 25, 0], [0, 0, 30], [0, 0, -30], [20, -30, 20]]) { J.setValue(b, 'thumbCmcL', v); J.sync(b); ok(gap(b, 'HandMeta1_L', 'HandTrapezium_L') - g0 < 0.004 && !b.jointAlerts, `${tag}thumb base ${v}: stays on the trapezium`, mm(gap(b, 'HandMeta1_L', 'HandTrapezium_L') - g0)); } }
    rest(b);
  }
}
{
  const b = make('male', 1.722), rel = () => { const xf = P.boneAffine(b, 'HandProxP2_L'), inv = P.transpose(xf.m); return mesh(b, 'HandDistP2_L').vertices.slice(0, 40).map(v => { const q = sub(R.posedBonePoint(v, b, 'HandDistP2_L'), xf.t); return P.mulVec(inv, q); }); };
  flex(b, 'indexPipL', 80); flex(b, 'indexDipL', 50); J.sync(b); const alone = rel();
  b.joints.shoulderL = [100, -65, -90]; flex(b, 'elbowL', 70); flex(b, 'forearmL', 60); b.joints.wristL = [0, 40, 10]; b.joints.indexMcpL = [0, -60, 10]; b.joints.girdleL = [-10, 10, 20]; J.sync(b);
  const carried = rel();
  ok(Math.max(...alone.map((p, i) => dist(p, carried[i]))) < 1e-9 && !b.jointAlerts, 'a bent finger keeps its shape whatever the arm does', Math.max(...alone.map((p, i) => dist(p, carried[i]))).toExponential(2));
  const frame = P.jointFrame(b, 'indexPipL'), above = P.chainAffine(b, P.jointPath(b, 'indexPipL'), P.jointPath(b, 'indexPipL').length - 1);
  ok(frame.m.every((v, i) => Math.abs(v - above.m[i]) < 1e-12) && P.rotationAngle(frame.m) > 30 && !('mc' in above) && !P.carriedJoints && P.chainAffine.length === 2, 'the frame of a joint is the turn of everything above it');
  ok(Math.abs(dist(centre(b, 'Radius_L'), centre(b, 'Ulna_L')) - 0.0514) < 0.012, 'radius stays beside the ulna in a full arm pose', mm(dist(centre(b, 'Radius_L'), centre(b, 'Ulna_L'))));
  rest(b);
}
{
  for (const sex of ['male', 'female']) for (const height of [1.45, 1.722, 2.05]) {
    const b = make(sex, height), tag = `${sex} ${height} `;
    ok(T.NAMES.every(id => J.sameMeta(b.jointMeta[id], J.defaultMeta(b, id))) && !b.jointAlerts, tag + 'a new body has the default joints and no flags');
    for (const name of Object.keys(R.POSES)) { R.applyPosePreset(b, name); J.sync(b); ok(!b.jointAlerts, `${tag}pose ${name} is inside the limits`, b.jointAlerts ? [...b.jointAlerts].join() : ''); }
    rest(b);
    const e = b.jointMeta.elbowL, r = b.jointMeta.elbowR;
    ok(e.type === 'hinge' && e.limits.min[0] === 0 && e.limits.max[0] === 150 && r.limits.min[0] === -150 && r.limits.max[0] === 0 && e.axis[2] > 0.75 && e.axis[1] > 0.4 && Math.abs(e.axis[0] + r.axis[0]) < 1e-6, tag + 'elbow default', JSON.stringify(e));
    J.setValue(b, 'elbowL', [200, 0, 0]); ok(J.value(b, 'elbowL')[0] === 150, tag + 'elbow stops at 150'); J.setValue(b, 'elbowL', [-30, 0, 0]); ok(J.value(b, 'elbowL')[0] === 0, tag + 'elbow does not bend backward');
    b.joints.elbowL = [0, 0, -90]; J.sync(b); ok(b.jointAlerts && b.jointAlerts.has('elbowL'), tag + 'an elbow bent the old way is flagged'); rest(b);
    J.setValue(b, 'kneeL', [-20, 0, 0]); J.setValue(b, 'ankleL', [-60, 0, 0]); J.setValue(b, 'wristL', [50, -120, 60]); J.setValue(b, 'shoulderL', [-40, 0, 120]);
    ok(J.value(b, 'kneeL')[0] === 0 && J.value(b, 'ankleL')[0] === -20 && J.value(b, 'wristL').join() === '0,-80,20' && J.value(b, 'shoulderL').join() === '0,0,90', tag + 'limits clamp knee, ankle, wrist and shoulder', JSON.stringify([J.value(b, 'wristL'), J.value(b, 'shoulderL')]));
    rest(b);
  }
  const b = make('male', 1.722), ball = id => { const m = J.DEFAULT_META[id]; return [m.limits.min.join('/'), m.limits.max.join('/')].join(' .. '); };
  ok(ball('c7t1') === '-1.7/-1.6/-2.5 .. 2.4/1.6/2.5' && ball('c0c1') === '-21/-2.4/-0.95 .. 3.5/2.4/0.95' && ball('l3l4') === '-1/-1.5/-5 .. 12/1.5/5' && ball('shoulderL') === '0/-130/-130 .. 180/45/90' && ball('shoulderR') === '0/-45/-90 .. 180/130/130' && ball('hipL') === '-120/-45/-20 .. 20/45/40' && ball('wristR') === '0/-70/-20 .. 0/80/30' && ball('indexMcpL') === '0/-90/-20 .. 0/30/20' && ball('girdleL') === '-40/-15/-10 .. 10/15/45', 'ball limits', [ball('wristR'), ball('girdleL')].join(' | '));
  const range = id => { const m = J.defaultMeta(b, id); return `${m.limits.min[0]}..${m.limits.max[0]}`; };
  ok(range('kneeL') === '0..135' && range('kneeR') === '0..135' && range('ankleL') === '-20..50' && range('forearmL') === '-80..80' && range('forearmR') === '-80..80' && range('toe1MtpL') === '-70..45' && range('toe3DipR') === '-30..60' && range('subtalarL') === '-35..15' && range('subtalarR') === '-15..35' && range('indexPipL') === '-100..0' && range('indexPipR') === '0..100' && range('thumbIpL') === '-80..0', 'hinge limits', ['subtalarR', 'indexPipL', 'thumbIpL', 'thumbMcpL'].map(range).join(' '));
  const edit = H.get(ctx, 'SkeletonFitJointsEdit');
  J.setAxis(b, 'indexPipL', [1, 0, 0]); J.setLimit(b, 'kneeL', 0, 'max', 90); edit.restoreDefaults(b, 'indexPipL');
  ok(J.sameMeta(b.jointMeta.indexPipL, J.defaultMeta(b, 'indexPipL')) && b.jointMeta.kneeL.limits.max[0] === 90, 'Restore defaults brings back the axis found for this body');
}
{
  const b = make('male', 1.722), names = b.meshes.map(m => m.name), both = { male: names, female: names };
  const refused = (run, pattern) => { let threw = ''; try { run(); } catch (error) { threw = error.message; } return pattern.test(threw) ? '' : `got "${threw}"`; };
  J.setLimit(b, 'jaw', 0, 'max', 20); J.setAxis(b, 'elbowL', [0, 0, 1]); J.setValue(b, 'jaw', [15, 0, 0]);
  const saved = JSON.parse(JSON.stringify(J.serialize(b)));
  ok(saved.version === 3 && Object.keys(saved.standard).length === 102 && saved.standard.jaw.value[0] === 15 && !saved.standard.jaw.stock && saved.standard.kneeL.stock === true, 'a joints file is version 3 and holds every joint');
  const c = make('female', 1.6); J.apply(c, J.validate(saved, c.meshes.map(m => m.name)), 'all'); J.sync(c);
  ok(c.jointMeta.jaw.limits.max[0] === 20 && J.value(c, 'jaw')[0] === 15 && c.jointMeta.elbowL.axis.join() === '0,0,1' && J.sameMeta(c.jointMeta.kneeL, J.defaultMeta(c, 'kneeL')) && J.sameMeta(c.jointMeta.elbowR, J.defaultMeta(c, 'elbowR')) === false, 'a round trip keeps edited joints, untouched ones take the axes of the new body', JSON.stringify(c.jointMeta.jaw));
  for (const version of [1, 2, 4, undefined, '3']) ok(!refused(() => J.validate({ ...saved, version }, names), /version/), `joints file version ${version} is refused`);
  const scene = () => ({ version: 4, selectedIndex: 0, bodies: [{ sex: 'male', height: 1.7, world: { x: 0, z: 0, yaw: 0, tilt: 0 }, symmetry: true, joints: Object.fromEntries(T.NAMES.map(id => [id, [1, 2, 3]])), bones: {} }] });
  const read = Bones.validateScene(scene(), both, T.NAMES);
  ok(read.version === 4 && read.bodies[0].joints.jaw.join() === '1,2,3' && Object.keys(read.bodies[0].joints).length === 102, 'a scene is version 4 and holds every joint');
  for (const version of [1, 2, 3, 5]) ok(!refused(() => Bones.validateScene({ ...scene(), version }, both, T.NAMES), /Unsupported/), `scene version ${version} is refused`);
  for (const id of ['jaw', 'indexPipL', 'c7t1']) { const s = scene(); delete s.bodies[0].joints[id]; ok(!refused(() => Bones.validateScene(s, both, T.NAMES), new RegExp(`Invalid joint: ${id}`)), `a scene without ${id} is refused`); }
}
{
  const b = make('male', 1.722), before = b.jointMeta.elbowL.axis.slice(), G2 = H.get(ctx, 'SkeletonFitGeometry');
  J.setAxis(b, 'indexDipL', [0, 0, 1]); J.setValue(b, 'elbowL', [60, 0, 0]);
  b.height = 0.9; b.fit = G2.fitVertical(sources.male.meta, 0.9, G2.formulaTargets('male', 0.9)); b.meshes = G2.transformToFit(sources.male.mesh, G2.makeBaseFit(sources.male.meta), b.fit); R.buildPivots(b); J.sync(b);
  ok(dist(before, b.jointMeta.elbowL.axis) > 1e-4 && J.sameMeta(b.jointMeta.elbowL, J.defaultMeta(b, 'elbowL')) && Math.abs(J.value(b, 'elbowL')[0] - 60) < 1e-4 && !b.jointAlerts && b.jointMeta.indexDipL.axis.join() === '0,0,1', 'after a height change untouched hinges take the new axis and keep their angle, an edited axis stays', f(b.jointMeta.elbowL.axis));
  J.setLimit(b, 'kneeL', 0, 'max', 100); J.setLimit(b, 'c3c4', 1, 'max', 9);
  b.height = 1.5; b.fit = G2.fitVertical(sources.male.meta, 1.5, G2.formulaTargets('male', 1.5)); b.meshes = G2.transformToFit(sources.male.mesh, G2.makeBaseFit(sources.male.meta), b.fit); R.buildPivots(b); J.sync(b);
  ok(b.jointMeta.kneeL.limits.max[0] === 100 && b.jointMeta.kneeR.limits.max[0] === 100 && b.jointMeta.c3c4.limits.max[1] === 9 && J.sameMeta(b.jointMeta.elbowL, J.defaultMeta(b, 'elbowL')), 'a limit changed after one height change survives the next one', JSON.stringify(b.jointMeta.kneeL.limits));
}
console.log(`new model: ${checks} checks, ${fails} fails`);
