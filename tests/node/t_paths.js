const T = require('./t_io.js');
const { H, ctx, R, P, J, V, ok, near, nearV, throws, fresh, rnd } = T;
const path = (b, n) => JSON.stringify(P.bonePath(b, n));
const jpath = (b, n) => JSON.stringify(P.jointPath(b, n));
const center = (body, name) => body.partBounds.get(name).center;
const posed = (body, name, p) => R.posedBonePoint(p || center(body, name), body, name);
const rotAbout = (m, pivot, p) => { const v = P.mulVec(m, [p[0] - pivot[0], p[1] - pivot[1], p[2] - pivot[2]]); return [v[0] + pivot[0], v[1] + pivot[1], v[2] + pivot[2]]; };
const names = b => b.meshes.map(m => m.name);

const OLD_SPINE = ['Sacrum', 'L5', 'L4', 'L3', 'L2', 'L1', 'T12', 'T11', 'T10', 'T9', 'T8', 'T7', 'T6', 'T5', 'T4', 'T3', 'T2', 'T1', 'C7', 'C6', 'C5', 'C4', 'C3', 'C2', 'C1', 'Head'];
const oldOutward = bone => { const at = OLD_SPINE.indexOf(bone), top = OLD_SPINE.indexOf('T1'), out = []; if (at > top) out.push(...OLD_SPINE.slice(at + 1)); else { out.push(...OLD_SPINE.slice(at + 1, top + 1), 'Sternum'); for (const name of [bone, ...out]) if (/^T\d+$/.test(name)) out.push(`Rib${name.slice(1)}_L`, `Rib${name.slice(1)}_R`); } return out; };
const addSpine = (b, spec) => { const id = J.add(b, spec); J.setChildren(b, id, [spec.bone, ...oldOutward(spec.bone)]); return id; };
{
  const b = fresh();
  ok(JSON.stringify(J.outward(b, 'HandProxP2_L')) === '["HandMidP2_L","HandDistP2_L"]', 'finger outward', JSON.stringify(J.outward(b, 'HandProxP2_L')));
  ok(JSON.stringify(J.outward(b, 'HandMeta1_R')) === '["HandProxP1_R","HandDistP1_R"]', 'thumb has no middle phalanx', JSON.stringify(J.outward(b, 'HandMeta1_R')));
  ok(JSON.stringify(J.outward(b, 'FootMeta1_L')) === '["FootProxP1_L","FootDistP1_L","FootSesaLat_L","FootSesaMed_L"]', 'big toe', JSON.stringify(J.outward(b, 'FootMeta1_L')));
  ok(J.outward(b, 'HandDistP3_L').length === 0 && J.outward(b, 'Jaw').length === 0 && J.outward(b, 'Femur_L').length === 0, 'nothing outward of tips / jaw / femur');
  ok(JSON.stringify(J.outward(b, 'Head')) === '[]', 'the head takes no other bone: the jaw has its own joint', JSON.stringify(J.outward(b, 'Head')));
  ok(J.outward(b, 'C3').length === 0 && J.outward(b, 'L3').length === 0 && J.outward(b, 'T6').length === 0 && J.outward(b, 'Sacrum').length === 0, 'a vertebra brings no other bone when the table has no spine joints');
  for (const name of names(b)) for (const other of J.outward(b, name)) ok(names(b).includes(other) && other !== name, 'outward names exist');
}

{
  const b = fresh();
  const mcp = J.add(b, { bone: 'HandProxP2_L', local: [-0.9, 0, 0] });
  ok(JSON.stringify(J.custom(b, mcp).children) === '["HandProxP2_L","HandMidP2_L","HandDistP2_L"]', 'finger joint moves the finger outward');
  ok(jpath(b, mcp) === '["girdleL","shoulderL","elbowL","wristL","custom1"]', 'finger joint path', jpath(b, mcp));
  const pip = J.add(b, { bone: 'HandMidP2_L', local: [-0.9, 0, 0] });
  ok(jpath(b, pip) === '["girdleL","shoulderL","elbowL","wristL","custom1","custom2"]', 'second joint rides the first', jpath(b, pip));
  ok(path(b, 'HandDistP2_L') === jpath(b, pip) && path(b, 'HandProxP2_L') === jpath(b, mcp), 'bones follow the deepest joint');
  ok(path(b, 'HandProxP3_L') === '["girdleL","shoulderL","elbowL","wristL"]', 'neighbour finger untouched');
  J.setParent(b, mcp, 'body');
  ok(jpath(b, mcp) === '["custom1"]' && path(b, 'HandProxP2_L') === '["custom1"]', 'detached joint keeps its bones off the arm', path(b, 'HandProxP2_L'));
  ok(path(b, 'HandDistP2_L') === '["custom1","custom2"]', 'a joint on a detached bone is detached too', path(b, 'HandDistP2_L'));
  J.setParent(b, mcp, null);
  ok(path(b, 'HandDistP2_L') === '["girdleL","shoulderL","elbowL","wristL","custom1","custom2"]', 'automatic again');
}

{
  const b = fresh();
  const hand = names(b).filter(n => n.startsWith('Hand') && n.endsWith('_L'));
  const twist = J.add(b, { bone: 'Radius_L', local: [0, 0, 0] });
  J.setChildren(b, twist, ['Radius_L', 'Ulna_L', ...hand]);
  J.setAxis(b, twist, [1, 0, 0]); J.setLimit(b, twist, 0, 'min', -90); J.setLimit(b, twist, 0, 'max', 90);
  ok(jpath(b, twist) === '["girdleL","shoulderL","elbowL","custom1"]', 'twist path');
  ok(path(b, 'Radius_L') === jpath(b, twist) && path(b, 'Ulna_L') === jpath(b, twist), 'forearm bones');
  ok(jpath(b, 'wristL') === '["girdleL","shoulderL","elbowL","custom1","wristL"]', 'wrist rides the twist', jpath(b, 'wristL'));
  for (const n of hand) ok(path(b, n) === jpath(b, 'wristL'), 'listed hand bone still follows the wrist', n + ' ' + path(b, n));
  ok(P.movedBones(b, 'wristL').length === hand.length && P.movedBones(b, twist).length === hand.length + 2, 'moved bone counts');
  const c = fresh(); const t2 = J.add(c, { bone: 'Radius_L', local: [0, 0, 0] });
  ok(path(c, 'HandMeta3_L') === '["girdleL","shoulderL","elbowL","custom1","wristL"]' && path(c, 'Ulna_L') === '["girdleL","shoulderL","elbowL"]', 'radius-only twist: hand follows, ulna stays');
  const d = fresh(); const t3 = J.add(d, { bone: 'Radius_L', local: [0, 0, 0] }); J.setChildren(d, t3, hand);
  ok(path(d, 'HandMeta3_L') === '["girdleL","shoulderL","elbowL","custom1","wristL"]' && path(d, 'Radius_L') === '["girdleL","shoulderL","elbowL"]', 'hand-only twist merges in front of the wrist', path(d, 'HandMeta3_L'));
  ok(jpath(d, 'wristL') === '["girdleL","shoulderL","elbowL","wristL"]', 'wrist joint itself stays on the radius');

  b.joints.shoulderL = [10, -20, 35]; b.joints.elbowL = [0, 0, -40]; b.joints.wristL = [25, 10, -15];
  J.sync(b);
  const before = hand.map(n => posed(b, n));
  const fr = P.jointFrame(b, twist);
  J.setValue(b, twist, [70, 0, 0]); J.sync(b);
  const turn = P.mul(P.mul(fr.m, P.axisMatrix([1, 0, 0], 70)), P.transpose(fr.m));
  let worst = 0;
  hand.forEach((n, i) => { const want = rotAbout(turn, fr.origin, before[i]), got = posed(b, n); worst = Math.max(worst, Math.hypot(got[0] - want[0], got[1] - want[1], got[2] - want[2])); });
  ok(worst < 1e-9, 'twist carries the posed hand as one rigid piece', worst);
  const wf = P.jointFrame(b, 'wristL');
  ok(nearV(wf.m, P.mul(turn, fr.m), 1e-9), 'wrist gizmo frame turns with the twist and the arm', JSON.stringify(wf.m));
  ok(nearV(J.value(b, 'wristL'), [25, 10, -15], 1e-9) && !b.jointAlerts, 'wrist value and limits unaffected by the twist');
}

{
  const b = fresh();
  R.resetPose(b); Object.assign(b.joints, { hipL: [-78, 0, 0], hipR: [-78, 0, 0], kneeL: [78, 0, 0], kneeR: [78, 0, 0], shoulderL: [0, 0, -22], shoulderR: [0, 0, 22] });
  b.joints.neck = [20, 30, -10]; b.joints.elbowR = [0, 0, 60]; b.joints.wristL = [10, 20, 30];
  J.sync(b);
  const all = names(b), rest = new Map(all.map(n => [n, posed(b, n)]));
  const spine = addSpine(b, { bone: 'L3', local: [0, -0.8, 0] });
  J.setType(b, spine, 'ball'); for (let i = 0; i < 3; i++) { J.setLimit(b, spine, i, 'min', -80); J.setLimit(b, spine, i, 'max', 80); }
  J.sync(b);
  ok(jpath(b, spine) === '["custom1"]', 'spine joint is a root joint');
  ok(path(b, 'Sternum') === '["custom1"]' && path(b, 'Rib5_L') === '["custom1"]' && path(b, 'T1') === '["custom1"]', 'trunk bones');
  ok(path(b, 'Head') === '["custom1","neck"]' && path(b, 'C4') === '["custom1","neck"]', 'head follows through the neck', path(b, 'Head'));
  ok(path(b, 'Scapula_L') === '["custom1","girdleL"]' && path(b, 'Humerus_L') === '["custom1","girdleL","shoulderL"]', 'arm follows through the sternum', path(b, 'Humerus_L'));
  ok(path(b, 'HandDistP3_R') === '["custom1","girdleR","shoulderR","elbowR","wristR"]', 'hand path', path(b, 'HandDistP3_R'));
  ok(path(b, 'L4') === '[]' && path(b, 'Sacrum') === '[]' && path(b, 'Pelvis_L') === '[]' && path(b, 'Femur_L') === '["hipL"]' && path(b, 'Tibia_R') === '["hipR","kneeR"]', 'lower body untouched');
  const moved = new Set(P.movedBones(b, spine));
  ok(moved.size === 113, 'moved bone count', moved.size);
  for (let k = 0; k < all.length; k++) ok(nearV(posed(b, all[k]), rest.get(all[k]), 1e-12), 'adding the joint moves nothing');
  const fr = P.jointFrame(b, spine);
  J.setValue(b, spine, [40, -25, 15]); J.sync(b);
  const turn = P.eulerMatrix([40, -25, 15]);
  let worst = 0, still = 0;
  for (const n of all) {
    const got = posed(b, n), want = moved.has(n) ? rotAbout(turn, fr.origin, rest.get(n)) : rest.get(n);
    worst = Math.max(worst, Math.hypot(got[0] - want[0], got[1] - want[1], got[2] - want[2]));
    if (!moved.has(n)) still++;
  }
  ok(worst < 1e-9, 'the posed upper body turns as one rigid piece', worst);
  ok(still === 182 - moved.size, 'lower body stays');
  ok(nearV(P.jointFrame(b, 'shoulderL').m, turn, 1e-9) && nearV(P.jointFrame(b, 'hipL').m, P.IDENTITY, 1e-12), 'body joint frames: carried above the spine joint, plain below');
  ok(nearV(P.jointFrame(b, 'neck').origin, rotAbout(turn, fr.origin, b.pivots.neck), 1e-9), 'neck marker rides the spine');
  ok(!b.jointAlerts, 'no limit alerts from being carried', b.jointAlerts ? [...b.jointAlerts].join() : '');
  const ov = V.rangeOverlay(b, 'elbowR', 0);
  ok(ov && ov.count > 0 && ov.fill % 3 === 0 && ov.solid % 3 === 0 && ov.line % 2 === 0, 'overlay for a carried body joint');
  const packed = R.packGeometry(b);
  let cursor = 0, bad = 0;
  for (const mesh of b.meshes) {
    const box = b.partBounds.get(mesh.name), off = b.boneTransforms[mesh.name];
    for (const face of mesh.faces) for (const index of face) {
      const want = R.posedBonePoint(mesh.vertices[index], b, mesh.name);
      for (let i = 0; i < 3; i++) if (Math.abs(packed.positions[cursor + i] - want[i]) > 2e-6) bad++;
      cursor += 3;
    }
  }
  ok(bad === 0 && cursor === packed.positions.length, 'packed geometry equals the per-point pose', bad);
  for (let k = 0; k < 40; k++) { const n = all[Math.floor(rnd() * all.length)], p = [rnd() - 0.5, rnd() * 2, rnd() - 0.5]; ok(nearV(P.unposePoint(b, n, P.posePoint(b, n, p)), p, 1e-10), 'inverse under a spine joint'); }

  const c = fresh(); R.resetPose(c); Object.assign(c.joints, { hipL: [-78, 0, 0], hipR: [-78, 0, 0], kneeL: [78, 0, 0], kneeR: [78, 0, 0], shoulderL: [0, 0, -22], shoulderR: [0, 0, 22] }); c.joints.neck = [20, 30, -10]; c.joints.elbowR = [0, 0, 60]; c.joints.wristL = [10, 20, 30];
  const s2 = addSpine(c, { bone: 'L3', local: [0, -0.8, 0] });
  J.setChildren(c, s2, [...moved]);
  J.setType(c, s2, 'ball'); for (let i = 0; i < 3; i++) { J.setLimit(c, s2, i, 'min', -80); J.setLimit(c, s2, i, 'max', 80); }
  J.setValue(c, s2, [40, -25, 15]); J.sync(c);
  let diff = 0;
  for (const n of all) { ok(path(c, n) === path(b, n), 'same path when listed by hand', n + ' ' + path(c, n)); const p = posed(b, n), q = posed(c, n); diff = Math.max(diff, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])); }
  ok(diff < 1e-12, 'same pose when listed by hand', diff);

  const d = fresh(); const s3 = addSpine(d, { bone: 'L3', local: [0, -0.8, 0] });
  J.setChildren(d, s3, ['L3', 'Humerus_L']);
  ok(path(d, 'Humerus_L') === '["custom1","girdleL","shoulderL"]' && path(d, 'Radius_L') === '["custom1","girdleL","shoulderL","elbowL"]', 'listed arm bone keeps its shoulder', path(d, 'Humerus_L'));
  ok(path(d, 'Scapula_L') === '["girdleL"]', 'unlisted scapula stays');

  const up = addSpine(b, { bone: 'T8', local: [0, -0.8, 0] });
  ok(jpath(b, up) === '["custom1","custom2"]' && path(b, 'Head') === '["custom1","custom2","neck"]' && path(b, 'T9') === '["custom1"]' && path(b, 'Rib9_L') === '["custom1"]' && path(b, 'Rib8_L') === '["custom1","custom2"]', 'two spine joints stack', path(b, 'Head'));
  ok(path(b, 'HandDistP3_R') === '["custom1","custom2","girdleR","shoulderR","elbowR","wristR"]', 'arms ride both');
  throws(() => J.setChildren(b, spine, [...J.custom(b, spine).children, 'L3'].concat(['Sacrum'])) || J.setParent(b, spine, up), 'loop refused', /loop/);
  ok(jpath(b, spine) === '["custom1"]', 'state rolled back after the refused loop');
}

{
  const b = fresh();
  const spine = addSpine(b, { bone: 'L3', local: [0, -0.8, 0] });
  J.setLimit(b, spine, 0, 'max', 90); J.setLimit(b, spine, 0, 'min', -90);
  J.setType(b, 'shoulderL', 'slider'); J.setAxis(b, 'shoulderL', [1, 0, 0]); J.setLimit(b, 'shoulderL', 0, 'max', 0.05); J.setValue(b, 'shoulderL', [0.05, 0, 0]);
  J.sync(b);
  const a0 = posed(b, 'Humerus_L'), fr = P.jointFrame(b, spine);
  J.setValue(b, spine, [0, 0, 0]); J.setAxis(b, spine, [0, 0, 1]); J.setValue(b, spine, [90, 0, 0]); J.sync(b);
  const want = rotAbout(P.axisMatrix([0, 0, 1], 90), fr.origin, a0);
  ok(nearV(posed(b, 'Humerus_L'), want, 1e-9), 'slid shoulder is carried rigidly', JSON.stringify([posed(b, 'Humerus_L'), want]));
}

{
  const b = fresh();
  b.yaw = 35; b.tilt = 10; b.worldX = 0.4;
  R.packGeometry(b);
  const pm = b.pickMeshes.find(m => m.name === 'Femur_L');
  const midY = (pm.box.min[1] + pm.box.max[1]) / 2;
  let aim = null;
  for (const [i, j, k] of pm.faces) {
    const q = [0, 1, 2].map(a => (pm.vertices[i][a] + pm.vertices[j][a] + pm.vertices[k][a]) / 3);
    if (Math.abs(q[1] - midY) < 0.01 && (!aim || q[2] > aim[2])) aim = q;
  }
  const eyeL = [aim[0], aim[1], aim[2] + 3], e = R.transformLocalToWorld(b, eyeL), f = R.transformLocalToWorld(b, [eyeL[0], eyeL[1], eyeL[2] - 1]);
  const ray = { eye: e, dir: [f[0] - e[0], f[1] - e[1], f[2] - e[2]] };
  const hit = R.hitRay([b], ray), span = R.raySpan(b, 'Femur_L', ray);
  ok(hit && hit.name === 'Femur_L', 'ray hits the femur', hit && hit.name);
  ok(span && near(span.near, hit.distance, 1e-9) && span.far > span.near && span.far - span.near < 0.08, 'span through the bone', JSON.stringify(span));
  ok(R.raySpan(b, 'Femur_R', ray) === null && R.raySpan(b, 'Nope', ray) === null, 'no span when the ray misses');
  const mid = ray.eye.map((n, i) => n + ray.dir[i] * (span.near + span.far) / 2);
  const local = J.locate(b, 'Femur_L', R.worldToBodyLocal(b, mid));
  ok(local.every(n => Math.abs(n) <= 1.0001), 'mid-span point lies inside the bone box', JSON.stringify(local));
}
console.log('paths part:', T.counts().checks, 'checks,', T.counts().fails, 'fails');
if (require.main === module) T.done();
module.exports = T;
