const fs = require('fs'), path = require('path');
const H = require(path.join(__dirname, '..', '..', 'tests', 'node', 'harness'));
const FILES = ['skeleton_fit_geometry.js', 'skeleton_fit_bones.js', 'skeleton_fit_templates.js', 'skeleton_fit_camera.js', 'skeleton_fit_pose.js', 'skeleton_fit_balls.js', 'skeleton_fit_rig.js', 'skeleton_fit_joints.js', 'skeleton_fit_joints_edit.js', 'skeleton_fit_joints_io.js'];
const SPEC = { male: { height: 1.722, sole: -0.004 }, female: { height: 1.594, sole: -0.0085 } };
const PAD = [0.007, 0.0055, 0.0055, 0.0055, 0.0055];
const inDir = H.ROOT, outDir = process.argv[2] === '--check' ? null : (process.argv[2] || H.ROOT);
const ctx = H.makeContext(FILES);
const T = H.get(ctx, 'SkeletonFitTemplates'), B = H.get(ctx, 'SkeletonFitBones'), J = H.get(ctx, 'SkeletonFitJoints');
const GAP = 0.004, SLICE = 0.0015;
const turn = (p, pivot, yaw, pitch) => {
  let x = p[0] - pivot[0], y = p[1] - pivot[1], z = p[2] - pivot[2];
  let c = Math.cos(yaw), s = Math.sin(yaw); [x, z] = [x * c + z * s, -x * s + z * c];
  c = Math.cos(pitch); s = Math.sin(pitch); [y, z] = [y * c - z * s, y * s + z * c];
  return [pivot[0] + x, pivot[1] + y, pivot[2] + z];
};
const toeBones = k => [`FootProxP${k}_R`, ...(k > 1 ? [`FootMidP${k}_R`] : []), `FootDistP${k}_R`];
const toePoints = (body, k) => toeBones(k).flatMap(name => body.namedObjects.get(name).vertices);
function lowest(body, k, pivot, yaw, pitch) {
  let low = Infinity;
  for (const p of body.namedObjects.get(`FootDistP${k}_R`).vertices) low = Math.min(low, turn(p, pivot, yaw, pitch)[1]);
  return low;
}
function pitchFor(body, k, sole, yaw) {
  const pivot = body.pivots[`toe${k}MtpR`], target = sole + PAD[k - 1], now = lowest(body, k, pivot, 0, 0);
  let lo = -0.6, hi = 0.6;
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (lowest(body, k, pivot, yaw, mid) > target) lo = mid; else hi = mid; }
  return { angle: (lo + hi) / 2, now, target };
}
function closest(a, b, from) {
  const far = Math.min(Math.max(...a.map(p => p[2])), Math.max(...b.map(p => p[2])));
  let best = { gap: Infinity, z: from };
  for (let z = from; z < far; z += SLICE) {
    let lo = Infinity, hi = -Infinity;
    for (const p of a) if (p[2] >= z && p[2] < z + SLICE) lo = Math.min(lo, p[0]);
    for (const p of b) if (p[2] >= z && p[2] < z + SLICE) hi = Math.max(hi, p[0]);
    if (lo - hi < best.gap) best = { gap: lo - hi, z };
  }
  return best;
}
function yawFor(body, pitch = [0, 0, 0, 0, 0, 0], start = [0, 0, 0, 0, 0, 0]) {
  const yaw = start.slice(), pivots = [null], raw = [null], tips = [null];
  for (let k = 1; k <= 5; k++) {
    pivots.push(body.pivots[`toe${k}MtpR`]);
    raw.push(toePoints(body, k));
    tips.push(Math.max(...raw[k].map(p => p[2])));
  }
  const gaps = () => {
    const moved = [null, 1, 2, 3, 4, 5].map(k => k && raw[k].map(p => turn(p, pivots[k], yaw[k], pitch[k])));
    const part = k => pivots[k][2] + 0.34 * (Math.max(...moved[k].map(p => p[2])) - pivots[k][2]);
    return [1, 2, 3, 4].map(k => closest(moved[k], moved[k + 1], (part(k) + part(k + 1)) / 2));
  };
  const before = gaps();
  for (let round = 0; round < 200; round++) {
    const now = gaps();
    let moved = false;
    now.forEach((g, i) => {
      const k = i + 1, lack = GAP - g.gap;
      if (lack <= 1e-5) return;
      moved = true;
      const share = k === 1 ? [0, 1] : [0.5, 0.5];
      yaw[k] += share[0] * lack / Math.max(0.01, g.z - pivots[k][2]);
      yaw[k + 1] -= share[1] * lack / Math.max(0.01, g.z - pivots[k + 1][2]);
    });
    if (!moved) break;
  }
  return { yaw, before, after: gaps() };
}
function minimalObj(oldText, newText) {
  const a = oldText.split('\n'), b = newText.split('\n');
  if (a.length !== b.length) throw new Error('OBJ line count changed');
  let changed = 0;
  const out = b.map((line, i) => {
    if (line === a[i]) return line;
    if (line.startsWith('v ') && a[i].startsWith('v ')) {
      const x = line.split(' ').slice(1).map(Number), y = a[i].split(' ').slice(1).map(Number);
      if (x.every((n, k) => Math.abs(n - y[k]) < 1e-9)) return a[i];
    }
    changed++;
    return line;
  });
  return { text: out.join('\n'), changed };
}
function minimalJson(oldText, newMeta, touched) {
  const old = JSON.parse(oldText), next = newMeta.skeleton_template, tpl = old.skeleton_template;
  for (const name of touched) {
    if (next.bone_transforms[name]) tpl.bone_transforms[name] = next.bone_transforms[name]; else delete tpl.bone_transforms[name];
    if (next.bone_centers_m[name]) tpl.bone_centers_m[name] = next.bone_centers_m[name]; else delete tpl.bone_centers_m[name];
  }
  for (const side of ['min', 'max']) for (let k = 0; k < 3; k++) if (Math.abs(old.mesh_bounds_m[side][k] - newMeta.mesh_bounds_m[side][k]) > 1e-9) old.mesh_bounds_m[side][k] = newMeta.mesh_bounds_m[side][k];
  return JSON.stringify(old, null, 2) + '\n';
}
for (const sex of ['male', 'female']) {
  const { height, sole } = SPEC[sex];
  const src = H.loadSource(ctx, sex, inDir), body = H.makeBody(ctx, src, sex, height);
  J.sync(body);
  const names = body.meshes.map(m => m.name), touched = [];
  const flat = k => Math.abs(lowest(body, k, body.pivots[`toe${k}MtpR`], 0, 0) - sole - PAD[k - 1]) < 0.001;
  let spread = { yaw: [0, 0, 0, 0, 0, 0] }, pitches = [0, 0, 0, 0, 0, 0];
  const first = yawFor(body);
  for (let round = 0; round < 4; round++) {
    for (let k = 1; k <= 5; k++) pitches[k] = flat(k) ? 0 : pitchFor(body, k, sole, spread.yaw[k]).angle;
    spread = yawFor(body, pitches, spread.yaw);
  }
  console.log(sex, 'gaps between toe bones before', first.before.map(g => (g.gap * 1000).toFixed(1)).join(' '), 'mm, after', spread.after.map(g => (g.gap * 1000).toFixed(1)).join(' '), 'mm');
  for (let k = 1; k <= 5; k++) {
    const pivot = body.pivots[`toe${k}MtpR`], yaw = Math.abs(spread.yaw[k]) < 1e-4 ? 0 : spread.yaw[k];
    const { angle, now, target } = pitchFor(body, k, sole, yaw);
    const pitch = flat(k) ? 0 : angle;
    const note = `toe ${k}: end bone bottom ${(now * 1000).toFixed(2)} mm, wanted ${(target * 1000).toFixed(2)} mm, pitch ${(pitch * 180 / Math.PI).toFixed(2)} deg, sideways ${(yaw * 180 / Math.PI).toFixed(2)} deg`;
    if (!pitch && !yaw) { console.log(sex, note, '-> left as it is'); continue; }
    console.log(sex, note);
    const rotation = B.composeRotation([0, yaw * 180 / Math.PI, 0], [pitch * 180 / Math.PI, 0, 0]);
    for (const name of toeBones(k)) {
      const c = body.partBounds.get(name).center, moved = turn(c, pivot, yaw, pitch);
      B.setTransform(body.boneTransforms, name, { translation: moved.map((v, i) => v - c[i]), rotation }, names, true);
      touched.push(name, name.replace(/_R$/, '_L'));
    }
  }
  if (!touched.length) { console.log(sex, 'nothing to move'); continue; }
  const next = T.bakeBodyIntoTemplate(src, body);
  T.applyTemplateToSource(src, next, true);
  const out = T.buildBaselineExport(src);
  if (!outDir) continue;
  fs.mkdirSync(outDir, { recursive: true });
  const obj = minimalObj(fs.readFileSync(path.join(inDir, out.objName), 'utf8'), out.objText);
  fs.writeFileSync(path.join(outDir, out.objName), obj.text);
  fs.writeFileSync(path.join(outDir, out.jsonName), minimalJson(fs.readFileSync(path.join(inDir, out.jsonName), 'utf8'), out.meta, touched));
  console.log(sex, 'wrote', out.objName, out.jsonName, 'changed OBJ lines', obj.changed);
  const check = H.makeBody(ctx, H.loadSource(ctx, sex, outDir), sex, height);
  J.sync(check);
  const again = yawFor(check);
  console.log('   check: gaps', again.before.map(g => (g.gap * 1000).toFixed(2)).join(' '), 'mm; end bone bottoms', [1, 2, 3, 4, 5].map(k => (lowest(check, k, [0, 0, 0], 0, 0) * 1000).toFixed(2)).join(' '), 'mm; left side', [1, 2, 3, 4, 5].map(k => (Math.min(...check.namedObjects.get(`FootDistP${k}_L`).vertices.map(p => p[1])) * 1000).toFixed(2)).join(' '));
}
