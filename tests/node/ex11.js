const H = require('./harness'), G = require('./gaplib');
const FILES = process.env.FILES ? JSON.parse(process.env.FILES) : ['skeleton_fit_geometry.js', 'skeleton_fit_bones.js', 'skeleton_fit_templates.js', 'skeleton_fit_camera.js', 'skeleton_fit_pose.js', 'skeleton_fit_balls.js', 'skeleton_fit_rig.js'];
const ctx = H.makeContext(FILES), B = H.get(ctx, 'SkeletonFitBalls'), P = H.get(ctx, 'SkeletonFitPose');
const TESTS = {
  shoulder: { ball: ['Humerus_L'], cup: ['Scapula_L'], sweeps: [[0, [40, 90, 140, 180]], [1, [-90, -45, 30]], [2, [-80, -40, 40, 80]]] },
  elbow: { ball: ['Humerus_L'], cup: ['Ulna_L', 'Radius_L'], sweeps: [['h', [30, 60, 90, 120, 145]]] },
  forearm: { ball: ['Ulna_L', 'Humerus_L'], cup: ['Radius_L'], sweeps: [['h', [-80, -40, 40, 80]]] },
  wrist: { ball: ['HandScaphoid_L', 'HandLuna_L', 'HandTriquetrum_L'], cup: ['Radius_L', 'Ulna_L'], sweeps: [[1, [-80, -40, 35, 70]], [2, [-30, -15, 20]]] },
  hip: { ball: ['Femur_L'], cup: ['Pelvis_L'], sweeps: [[0, [-110, -70, -35, 20]], [1, [-40, 40]], [2, [-20, 20, 40]]] },
  knee: { ball: ['Femur_L'], cup: ['Tibia_L'], sweeps: [[0, [30, 60, 90, 120, 135]]] },
  ankle: { ball: ['Tal_L'], cup: ['Tibia_L', 'Fibula_L'], sweeps: [[0, [-20, 25, 50]]] },
  subtalar: { ball: ['Tal_L'], cup: ['Cal_L', 'Nav_L'], sweeps: [['h', [-35, -17, 15]]] }
};
const mesh = (body, n) => body.meshes.find(m => m.name === n);
function measure(body, part, pivot, side = 'L', quick = false) {
  const id = part + side, t = TESTS[part], keep = body.pivots[id], names = list => list.map(n => n.replace(/_L$/, '_' + side)), ballN = names(t.ball), cupN = names(t.cup);
  const margin = 2 * B.MARGIN * body.height;
  const patch = cupN.map(n => { const all = ballN.flatMap(k => mesh(body, k).vertices); return [...B.facing(mesh(body, n).vertices, [all], margin)]; });
  const nearOf = list => list.map(n => { const out = []; mesh(body, n).vertices.forEach((p, i) => { if (Math.hypot(p[0] - keepCentre[0], p[1] - keepCentre[1], p[2] - keepCentre[2]) < 0.07 * body.height / 1.7) out.push(i); }); return out; });
  const keepCentre = body.ballCentre && body.ballCentre[id] ? body.ballCentre[id] : pivot, nearBall = nearOf(ballN), nearCup = nearOf(cupN);
  body.pivots[id] = pivot;
  const pose = angles => {
    body.joints[id] = angles;
    const memo = new Map(), take = n => { const src = mesh(body, n), { m, t: tr } = P.boneAffine(body, n, memo); return { vertices: src.vertices.map(p => [m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + tr[0], m[3] * p[0] + m[4] * p[1] + m[5] * p[2] + tr[1], m[6] * p[0] + m[7] * p[1] + m[8] * p[2] + tr[2]]), faces: src.faces }; };
    const balls = ballN.map(take), cups = cupN.map(take), ballPrep = G.prepare(balls), cupPrep = G.prepare(cups);
    const patchSd = []; let pen = 0;
    cups.forEach((c, k) => { for (const i of patch[k]) patchSd.push(G.signed(c.vertices[i], ballPrep)); if (!quick) for (const i of nearCup[k]) { const s = G.signed(c.vertices[i], ballPrep); if (s !== null && -s > pen) pen = -s; } });
    if (!quick) balls.forEach((b, k) => { for (const i of nearBall[k]) { const s = G.signed(b.vertices[i], cupPrep); if (s !== null && -s > pen) pen = -s; } });
    return { patchSd, pen };
  };
  const rest = pose([0, 0, 0]), rows = [];
  let worstLift = 0, worstPen = 0, total = 0, count = 0;
  for (const [axis, list] of t.sweeps) for (const deg of list) {
    const stock = body.stockBalls && body.stockBalls[id] && body.stockBalls[id].axis ? body.stockBalls[id].axis : H.get(ctx, 'SkeletonFitJointTable').PARTS[part].meta.axis;
    const a = axis === 'h' ? P.matrixToEuler(P.axisMatrix(stock, deg)) : [0, 0, 0]; if (axis !== 'h') a[axis] = deg; const r = pose(a);
    let sum = 0, n = 0; r.patchSd.forEach((s, i) => { const s0 = rest.patchSd[i]; if (s0 === null) return; sum += Math.abs((s === null ? 0.03 : s) - s0); n++; });
    const lift = n ? sum / n : 0;
    rows.push(`${axis === 'h' ? 'h' : 'xyz'[axis]}${deg}:${(lift * 1000).toFixed(1)}/${(r.pen * 1000).toFixed(1)}`); worstLift = Math.max(worstLift, lift); worstPen = Math.max(worstPen, r.pen); total += lift; count++;
  }
  body.joints[id] = [0, 0, 0]; body.pivots[id] = keep;
  return { restPen: rest.pen, patch: rest.patchSd.length, worstLift, worstPen, meanLift: total / count, rows };
}
module.exports = { measure, TESTS, ctx, B, P, G };
if (require.main === module) {
  const verbose = process.argv.includes('-v');
  for (const [sex, height] of [['male', 1.722], ['female', 1.6]]) {
    const b = H.makeBody(ctx, H.loadSource(ctx, sex), sex, height), byName = new Map(b.meshes.map(m => [m.name, m])), balls = B.standard(byName, height);
    if (sex === 'male') console.log('open edges:', ['Humerus_L', 'Scapula_L', 'Femur_L', 'Pelvis_L', 'Tibia_L', 'Ulna_L', 'Radius_L', 'Tal_L', 'HandLuna_L', 'HandScaphoid_L', 'Fibula_L'].map(n => `${n} ${G.closed(mesh(b, n))}`).join(', '));
    b.ballCentre = Object.fromEntries(Object.entries(balls).map(([k, v]) => [k, v.point]));
    console.log('=====', sex, height, '(slip = how far the cup surface leaves its rest distance to the ball bone, mean mm; dig = deepest overlap of the two bones, mm)');
    for (const part of Object.keys(TESTS)) {
      const oldP = b.pivots[part + 'L'].slice(), newP = balls[part + 'L'].point;
      for (const [label, p] of [['seam', oldP], ['ball', newP]]) {
        const t0 = Date.now(), r = measure(b, part, p);
        console.log(`  ${part.padEnd(8)} ${label}  patch ${String(r.patch).padStart(3)} rest dig ${(r.restPen * 1000).toFixed(1)} | moved: worst slip ${(r.worstLift * 1000).toFixed(1).padStart(5)}  worst dig ${(r.worstPen * 1000).toFixed(1).padStart(5)}  (${Date.now() - t0} ms)${verbose ? '  ' + r.rows.join(' ') : ''}`);
      }
    }
  }
}
