const H = require('./harness');
const fs = require('fs'), path = require('path');
const FILES = ['skeleton_fit_geometry.js', 'skeleton_fit_bones.js', 'skeleton_fit_templates.js', 'skeleton_fit_camera.js', 'skeleton_fit_pose.js', 'skeleton_fit_balls.js', 'skeleton_fit_rig.js', 'skeleton_fit_flesh_fit_geom.js', 'skeleton_fit_flesh_fit.js', 'skeleton_fit_flesh.js', 'skeleton_fit_joints.js', 'skeleton_fit_joints_edit.js', 'skeleton_fit_joints_io.js'];
const ctx = H.makeContext(FILES);
const F = H.get(ctx, 'SkeletonFitFlesh'), R = H.get(ctx, 'SkeletonFitRig'), J = H.get(ctx, 'SkeletonFitJoints'), P = H.get(ctx, 'SkeletonFitPose'), S = H.get(ctx, 'SkeletonFitFleshShade');
let fails = 0, checks = 0;
const ok = (cond, label, extra = '') => { checks++; if (!cond) { fails++; console.log('FAIL', label, extra); } };
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const SPEC = { male: { height: 1.722, sole: -0.004, ends: [3.35, 1.5, 1.5, 1.5, 1.5] }, female: { height: 1.594, sole: -0.0085, ends: [-1.5, -3, -3, -3, -3] } };
const ALLOWED = /^(Tibia|Fibula|Cal|Nav|Cub|FootMeta[1-5]|FootProxP[1-5]|FootDistP[1-5])_R$/;
const raw = JSON.parse(fs.readFileSync(path.join(H.ROOT, 'standard_flesh.json'), 'utf8'));
const bodies = {}, names = {};
for (const sex of ['male', 'female']) {
  bodies[sex] = H.makeBody(ctx, H.loadSource(ctx, sex), sex, SPEC[sex].height);
  J.sync(bodies[sex]);
  names[sex] = bodies[sex].meshes.map(m => m.name);
}
const stores = F.validateStore(raw, names);
const toeBones = k => [`FootProxP${k}_R`, ...(k > 1 ? [`FootMidP${k}_R`] : []), `FootDistP${k}_R`];
function winding(p, tris, at) {
  let sum = 0;
  for (const t of tris) {
    const a = sub(at.get(t[0]), p), b = sub(at.get(t[1]), p), c = sub(at.get(t[2]), p), la = len(a), lb = len(b), lc = len(c);
    sum += 2 * Math.atan2(dot(a, cross(b, c)), la * lb * lc + dot(a, b) * lc + dot(b, c) * la + dot(c, a) * lb);
  }
  return sum / (4 * Math.PI);
}
for (const sex of ['male', 'female']) {
  const body = bodies[sex], store = stores[sex], spec = SPEC[sex], tag = sex + ': ';
  ok(store.points.length === raw[sex].points.length && store.edges.length === raw[sex].edges.length && store.points.length > 150 && store.points.length < 320, tag + 'the file is read whole', `${store.points.length} points, ${store.edges.length} links`);
  const per = {};
  for (const p of store.points) per[p.bone] = (per[p.bone] || 0) + 1;
  ok(Object.keys(per).every(bone => ALLOWED.test(bone)), tag + 'points sit on shin, heel, midfoot, metatarsal and toe bones of the right side only', Object.keys(per).filter(bone => !ALLOWED.test(bone)).join());
  ok(Object.values(per).every(n => n >= 6 && n <= 20) && Object.keys(per).length === 20, tag + 'every bone that has flesh has 6 to 20 points', JSON.stringify(per));
  const tris = F.trianglesFor(store), use = new Map();
  for (const t of tris) for (let k = 0; k < 3; k++) { const key = [t[k], t[(k + 1) % 3]].sort((a, b) => a - b).join(':'); use.set(key, (use.get(key) || 0) + 1); }
  const rim = store.edges.filter(([a, b]) => use.get([a, b].sort((x, y) => x - y).join(':')) === 1);
  const loose = store.edges.filter(([a, b]) => { const n = use.get([a, b].sort((x, y) => x - y).join(':')) || 0; return n !== 1 && n !== 2; });
  const rimIds = [...new Set(rim.flat())], boneOf = new Map(store.points.map(p => [p.id, p.bone]));
  ok(loose.length === 0 && use.size === store.edges.length, tag + 'every link borders one or two triangles', `${loose.length} others`);
  ok(rim.length >= 8 && rim.length === rimIds.length && rimIds.every(id => /^(Tibia|Fibula)_R$/.test(boneOf.get(id))), tag + 'the only open edge is one ring around the shin', `${rim.length} links, ${rimIds.length} points`);
  ok(store.points.length - store.edges.length + tris.length === 1, tag + 'the skin is one closed sock with one opening', String(store.points.length - store.edges.length + tris.length));
  const at = new Map(store.points.map(p => [p.id, F.posedPoint(p, body)]));
  const low = Math.min(...[...at.values()].map(q => q[1]));
  ok(near(low, spec.sole, 0.0002), tag + 'the sole is at its design level', `${(low * 1000).toFixed(2)} mm`);
  const rimTop = Math.min(...rimIds.map(id => at.get(id)[1]));
  const centre = [0, 1, 2].map(k => rimIds.reduce((s, id) => s + at.get(id)[k], 0) / rimIds.length), CAP = -1;
  at.set(CAP, centre);
  const closed = S.oriented(tris.concat(rim.map(([a, b]) => [a, b, CAP])));
  let outside = 0, tested = 0, worst = '';
  const check = (name, keep) => {
    const mesh = body.namedObjects.get(name);
    for (let i = 0; i < mesh.vertices.length; i++) {
      const p = mesh.vertices[i];
      if (!keep(p)) continue;
      tested++;
      if (Math.abs(winding(p, closed, at)) < 0.5) { outside++; worst = name; }
    }
  };
  for (const name of names[sex]) if (/^(Foot|Tal_|Cal_|Cub_|Nav_|InterCun_|LatCun_|MedCun_)/.test(name) && name.endsWith('_R')) check(name, () => true);
  for (const name of ['Tibia_R', 'Fibula_R']) check(name, p => p[1] < rimTop - 0.006);
  ok(outside === 0 && tested > 3000, tag + 'no foot or ankle bone shows through the skin', `${outside} of ${tested} bone points outside, last on ${worst}`);
  const data = F.buildDrawData(body, store, []);
  let mirrorGap = 0;
  const n = store.points.length;
  for (let i = 0; i < n; i++) mirrorGap = Math.max(mirrorGap, Math.abs(data.points[i * 3] + data.points[(n + i) * 3]), Math.abs(data.points[i * 3 + 1] - data.points[(n + i) * 3 + 1]), Math.abs(data.points[i * 3 + 2] - data.points[(n + i) * 3 + 2]));
  ok(data.points.length === n * 6 && mirrorGap < 1e-4, tag + 'the left foot is the mirror image of the right', String(mirrorGap));
  let badLength = 0, against = 0, count = 0;
  for (let v = 0; v < data.triCount; v += 3) {
    const q = [0, 1, 2].map(k => [0, 1, 2].map(a => data.triPositions[(v + k) * 3 + a])), face = cross(sub(q[1], q[0]), sub(q[2], q[0]));
    for (let k = 0; k < 3; k++) {
      const normal = [0, 1, 2].map(a => data.triNormals[(v + k) * 3 + a]);
      if (!near(len(normal), 1, 1e-4)) badLength++;
      if (dot(normal, face) / len(face) < 0.3) against++;
      count++;
    }
  }
  ok(data.triCount === tris.length * 6 && count === tris.length * 6 && badLength === 0 && against === 0, tag + 'both sides are drawn, every corner normal has length 1 and agrees with the winding of its face', `${badLength} bad lengths, ${against} against the face`);
  body.fleshPoints = data.points;
  R.updateGroundHeight(body);
  ok(near(body.worldY, -spec.sole, 0.0002), tag + 'the body stands on its soles', String(body.worldY));
  body.tilt = 20;
  R.updateGroundHeight(body);
  let lowest = Infinity;
  for (let i = 0; i < data.points.length; i += 3) lowest = Math.min(lowest, data.points[i + 1] * Math.cos(20 * Math.PI / 180) - data.points[i + 2] * Math.sin(20 * Math.PI / 180));
  ok(body.worldY >= -lowest - 1e-9 && body.worldY > 0.02, tag + 'a tilted body stands on its lowest flesh or bone point', String(body.worldY));
  body.tilt = 0; body.fleshPoints = null;
  R.updateGroundHeight(body);
  const bare = body.worldY;
  ok(near(bare, -Math.min(...spec.ends) / 1000, 0.0002), tag + 'without flesh it stands on its lowest bone again', String(bare));
  const ends = [1, 2, 3, 4, 5].map(k => Math.min(...body.namedObjects.get(`FootDistP${k}_R`).vertices.map(p => p[1])) * 1000);
  const endsL = [1, 2, 3, 4, 5].map(k => Math.min(...body.namedObjects.get(`FootDistP${k}_L`).vertices.map(p => p[1])) * 1000);
  ok(ends.every((y, i) => near(y, spec.ends[i], 0.05)) && endsL.every((y, i) => near(y, ends[i], 0.001)), tag + 'the end bone of every toe rests at its height above the sole, on both feet', ends.map(y => y.toFixed(2)).join(' '));
  ok(ends.every(y => y / 1000 - spec.sole >= 0.0053), tag + 'at least 5.4 mm of pad under every toe end', ends.map(y => (y - spec.sole * 1000).toFixed(1)).join(' '));
  const toes = [1, 2, 3, 4, 5].map(k => toeBones(k).flatMap(name => body.namedObjects.get(name).vertices));
  const reach = k => { const z = body.pivots[`toe${k}MtpR`][2]; return z + 0.34 * (Math.max(...toes[k - 1].map(p => p[2])) - z); };
  const gaps = [1, 2, 3, 4].map(k => {
    const a = toes[k - 1], b = toes[k], far = Math.min(Math.max(...a.map(p => p[2])), Math.max(...b.map(p => p[2])));
    let gap = Infinity;
    for (let z = (reach(k) + reach(k + 1)) / 2; z < far; z += 0.0015) {
      let lo = Infinity, hi = -Infinity;
      for (const p of a) if (p[2] >= z && p[2] < z + 0.0015) lo = Math.min(lo, p[0]);
      for (const p of b) if (p[2] >= z && p[2] < z + 0.0015) hi = Math.max(hi, p[0]);
      gap = Math.min(gap, lo - hi);
    }
    return gap * 1000;
  });
  ok(gaps.every(g => g >= 3.9), tag + 'the bones of neighbouring toes leave room for skin between them', gaps.map(g => g.toFixed(2)).join(' '));
  const tip2 = store.points.filter(p => p.bone === 'FootDistP2_R'), tip3 = store.points.filter(p => p.bone === 'FootDistP3_R'), base = store.points.filter(p => p.bone === 'Cal_R');
  const where = list => list.map(p => F.posedPoint(p, body));
  const rest = [where(tip2), where(tip3), where(base)];
  J.setValue(body, 'toe2MtpR', [-30, 0, 0]); J.sync(body);
  const bent = [where(tip2), where(tip3), where(base)];
  ok(bent[0].every((q, i) => q[1] > rest[0][i][1] + 0.01) && bent[1].every((q, i) => len(sub(q, rest[1][i])) === 0) && bent[2].every((q, i) => len(sub(q, rest[2][i])) === 0), tag + 'lifting the second toe lifts its skin and nothing else');
  J.setValue(body, 'toe2MtpR', [0, 0, 0]); J.setValue(body, 'ankleR', [30, 0, 0]); J.sync(body);
  const turned = [where(tip2), where(base), where(store.points.filter(p => p.bone === 'Tibia_R'))];
  ok(turned[0].every((q, i) => q[1] < rest[0][i][1] - 0.02) && turned[1].some((q, i) => len(sub(q, rest[2][i])) > 0.005) && turned[2].every((q, i) => len(sub(q, where(store.points.filter(p => p.bone === 'Tibia_R'))[i])) === 0), tag + 'turning the ankle moves the foot skin, the skin on the shin stays');
  R.resetPose(body); J.sync(body);
  ok(where(tip2).every((q, i) => len(sub(q, rest[0][i])) < 1e-12), tag + 'the rest pose brings it back');
}
{
  const D = J.DEFAULT_META, same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  ok(D.toe1MtpL.type === 'ball' && same(D.toe1MtpL.limits, { min: [-70, -10, 0], max: [45, 20, 0] }), 'big toe base, left: a ball that lifts 70, curls 45, goes 20 toward the second toe and 10 away', JSON.stringify(D.toe1MtpL));
  ok(D.toe1MtpR.type === 'ball' && same(D.toe1MtpR.limits, { min: [-70, -20, 0], max: [45, 10, 0] }), 'big toe base, right: the same, mirrored', JSON.stringify(D.toe1MtpR));
  ok([2, 3, 4, 5].every(k => D[`toe${k}MtpL`].type === 'ball' && same(D[`toe${k}MtpL`].limits, { min: [-40, -10, 0], max: [40, 10, 0] }) && same(D[`toe${k}MtpR`].limits, { min: [-40, -10, 0], max: [40, 10, 0] })), 'the other toe bases: balls with 40 up, 40 down and 10 to each side');
  ok(D.toe1IpL.type === 'hinge' && [2, 3, 4, 5].every(k => D[`toe${k}PipL`].type === 'hinge' && D[`toe${k}DipR`].type === 'hinge'), 'the joints further out stay hinges');
  ok(D.indexMcpL.type === 'ball' && D.indexPipL.type === 'hinge', 'like the fingers: ball at the knuckle, hinges further out');
  for (const sex of ['male', 'female']) {
    const body = bodies[sex], centre = name => R.posedBonePoint(body.partBounds.get(name).center, body, name);
    R.resetPose(body); J.sync(body);
    const rest = { L: centre('FootDistP1_L'), R: centre('FootDistP1_R'), L4: centre('FootDistP4_L') };
    J.setValue(body, 'toe1MtpL', [0, 20, 0]); J.setValue(body, 'toe1MtpR', [0, -20, 0]); J.setValue(body, 'toe4MtpL', [0, 10, 0]); J.sync(body);
    const side = { L: centre('FootDistP1_L'), R: centre('FootDistP1_R'), L4: centre('FootDistP4_L') };
    ok(side.L[0] > rest.L[0] + 0.01 && side.R[0] < rest.R[0] - 0.01 && near(side.L[0], -side.R[0], 1e-4) && near(side.L[1], rest.L[1], 0.002), sex + ': the big toes move toward the second toes, the same on both feet, without lifting', JSON.stringify([rest.L, side.L]));
    ok(side.L4[0] > rest.L4[0] + 0.003 && !body.jointAlerts, sex + ': the fourth toe moves toward the little toe, no joint is outside its limits');
    J.setValue(body, 'toe1MtpL', [-70, 0, 0]); J.setValue(body, 'toe1MtpR', [45, 0, 0]); J.sync(body);
    const up = centre('FootDistP1_L'), down = centre('FootDistP1_R');
    ok(up[1] > rest.L[1] + 0.03 && down[1] < rest.R[1] - 0.02 && !body.jointAlerts, sex + ': X lifts and curls the big toe as the hinge did');
    J.setValue(body, 'toe1MtpL', [0, 35, 5]); J.setValue(body, 'toe1MtpR', [0, 35, 0]); J.sync(body);
    ok(J.value(body, 'toe1MtpL').join() === '0,20,0' && J.value(body, 'toe1MtpR').join() === '0,10,0', sex + ': a value beyond the limit stops at the limit, and the twist stays 0', JSON.stringify([J.value(body, 'toe1MtpL'), J.value(body, 'toe1MtpR')]));
    R.resetPose(body); J.sync(body);
  }
}
{
  const tetra = [[1, 2, 3], [1, 2, 4], [1, 3, 4], [2, 3, 4]], turned = S.oriented(tetra), ways = new Map();
  for (const t of turned) for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3], key = Math.min(a, b) + ':' + Math.max(a, b); ways.set(key, (ways.get(key) || 0) + (a < b ? 1 : -1)); }
  ok(turned.length === 4 && [...ways.values()].every(v => v === 0) && tetra[1].join() === '1,2,4', 'oriented: neighbouring triangles run along their shared edge in opposite ways; the input is left alone');
  const flat = new Map([[1, [0, 0, 0]], [2, [1, 0, 0]], [3, [1, 0, 1]], [4, [0, 0, 1]], [5, [0, 1, 0]], [6, [1, 1, 0]]]);
  const sheet = S.oriented([[1, 2, 3], [1, 3, 4]]), smooth = S.corners(sheet, flat);
  ok(smooth.every(tri => tri.every(n => near(Math.abs(n[1]), 1, 1e-12) && near(n[0], 0, 1e-12))), 'corners: a flat sheet has one normal');
  const fold = S.oriented([[1, 2, 3], [1, 3, 4], [1, 2, 6], [1, 6, 5]]), sharp = S.corners(fold, flat);
  ok(sharp.every((tri, i) => tri.every(n => near(Math.abs(i < 2 ? n[1] : n[2]), 1, 1e-12))), 'corners: a fold of 90 degrees stays sharp', JSON.stringify(sharp));
  const gentle = new Map([[1, [0, 0, 0]], [2, [1, 0, 0]], [3, [1, 0, 1]], [4, [0, 0, 1]], [5, [0, 0.3, -1]], [6, [1, 0.3, -1]]]);
  const bend = S.oriented([[1, 2, 3], [1, 3, 4], [1, 2, 6], [1, 6, 5]]), soft = S.corners(bend, gentle);
  const shared = soft[0][bend[0].indexOf(1)], other = soft[2][bend[2].indexOf(1)];
  ok(near(len(shared), 1, 1e-12) && near(dot(shared, other), 1, 1e-9) && Math.abs(shared[1]) < 0.9999, 'corners: a gentle bend shares one blended normal along the edge', JSON.stringify([shared, other]));
  ok(S.corners([[1, 2, 9]], flat)[0] === null, 'corners: a triangle with a missing point gets no normals');
}
console.log(`feet: ${checks} checks, ${fails} fails`);
process.exit(fails ? 1 : 0);
