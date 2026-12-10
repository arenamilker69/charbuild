import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

function loadModules() {
  const ctx = vm.createContext({ window: null, console });
  ctx.window = ctx;
  for (const file of [
    'skeleton_fit_geometry.js', 'skeleton_fit_bones.js', 'skeleton_fit_templates.js',
    'skeleton_fit_camera.js', 'skeleton_fit_rig.js', 'skeleton_fit_flesh.js'
  ]) vm.runInContext(fs.readFileSync(file, 'utf8'), ctx, { filename: file });
  return vm.runInContext('({ SkeletonFitGeometry, SkeletonFitBones, SkeletonFitTemplates, SkeletonFitRig, SkeletonFitFlesh })', ctx);
}
const { SkeletonFitGeometry: G, SkeletonFitBones: B, SkeletonFitTemplates: T, SkeletonFitRig: R, SkeletonFitFlesh: F } = loadModules();
const close = (a, b, eps = 1e-6) => a.forEach((n, i) => assert.ok(Math.abs(n - b[i]) <= eps, `${a} != ${b} @${i}`));

const objText = fs.readFileSync('standard_blue_male.obj', 'utf8');
const meta = JSON.parse(fs.readFileSync('standard_blue_male.json', 'utf8'));
const entry = T.createSourceEntry('male', objText, meta);
const body = {
  sex: 'male', height: meta.default_height_m, meta: entry.meta, sourceMesh: entry.mesh,
  fit: G.fitVertical(entry.meta, meta.default_height_m, G.formulaTargets('male', meta.default_height_m)),
  joints: R.createJointState(), boneTransforms: {}, symmetry: true,
  worldX: 0, worldY: 0, worldZ: 0, yaw: 0, tilt: 0
};
body.meshes = G.transformToFit(entry.mesh, G.makeBaseFit(entry.meta), body.fit);
R.buildPivots(body);
R.updateGroundHeight(body);
const names = body.meshes.map(mesh => mesh.name);

// points attach to a bone, follow it, and scale with it
{
  const store = F.emptyStore();
  const { id: l, pair: r } = F.addPoint(store, body, 'Humerus_L', [0.5, 0.2, -0.1], true);
  assert.equal(store.points.length, 2);
  assert.equal(F.findPoint(store, r).bone, 'Humerus_R');
  close(F.findPoint(store, r).local, [-0.5, 0.2, -0.1]);
  const before = F.worldPoint(F.findPoint(store, l), body);

  // bone offset moves the point 1:1
  B.setTransform(body.boneTransforms, 'Humerus_L', { translation: [0.03, 0, 0], rotation: [0, 0, 0] }, names, false);
  const after = F.worldPoint(F.findPoint(store, l), body);
  close([after[0] - before[0], after[1] - before[1], after[2] - before[2]], [0.03, 0, 0]);

  // easing a joint swings the point around its pivot
  body.joints.shoulderL = [0, 0, 40];
  const swung = F.worldPoint(F.findPoint(store, l), body);
  assert.ok(Math.hypot(swung[0] - after[0], swung[1] - after[1], swung[2] - after[2]) > 0.02);
  body.joints.shoulderL = [0, 0, 0];
  body.boneTransforms = {};

  // and the whole thing scales with height
  const small = { ...body, height: body.height * 0.8 };
  small.fit = G.fitVertical(entry.meta, small.height, G.formulaTargets('male', small.height));
  small.meshes = G.transformToFit(entry.mesh, G.makeBaseFit(entry.meta), small.fit);
  R.buildPivots(small); R.updateGroundHeight(small);
  const scaled = F.worldPoint(F.findPoint(store, l), small);
  const ratio = Math.hypot(scaled[0] - small.worldX, scaled[1], scaled[2]) / Math.hypot(before[0] - body.worldX, before[1], before[2]);
  assert.ok(ratio > 0.6 && ratio < 0.95, `height scale ratio ${ratio}`);
}

// mirroring, connecting, triangles, deletion
{
  const store = F.emptyStore();
  const { id: a } = F.addPoint(store, body, 'Humerus_L', [0, 0, 0], true);
  const { id: c, pair: d } = F.addPoint(store, body, 'Humerus_L', [0.2, 0.2, 0], true);
  const { id: e } = F.addPoint(store, body, 'Humerus_L', [0.2, 0.4, 0], true);
  assert.equal(store.points.length, 6);
  assert.equal(F.connect(store, [a, c, e], true), 6, '3 left edges + 3 mirrored');
  assert.equal(F.connect(store, [a, c, e], true), 0, 'no duplicate links');
  assert.equal(F.trianglesFor(store).length, 2, 'one triangle per mirrored side');
  F.movePoint(store, c, [0.4, 0.2, 0], true);
  close(F.findPoint(store, d).local, [-0.4, 0.2, 0]);
  assert.equal(F.disconnect(store, [a, c]), 1);
  assert.equal(F.deletePoints(store, [a], true), 2);
  assert.equal(store.points.length, 4);
  assert.ok(store.edges.every(([x, y]) => x !== a && y !== a));
}

// cross-bone links stay joined and stretch when the joint bends
{
  const store = F.emptyStore();
  const { id: hip } = F.addPoint(store, body, 'Femur_L', [0, 1, 0], false);
  const { id: knee } = F.addPoint(store, body, 'Tibia_L', [0, -1, 0], false);
  assert.equal(F.connect(store, [hip, knee]), 1);
  const reach = () => {
    const p = F.worldPoint(F.findPoint(store, hip), body);
    const q = F.worldPoint(F.findPoint(store, knee), body);
    return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  };
  const rest = reach();
  body.joints.kneeL = [90, 0, 0];
  const bent = reach();
  assert.ok(bent < rest - 0.05, `cross-bone link should shrink: ${rest} -> ${bent}`);
  body.joints.kneeL = [0, 0, 0];
}

// persistence round trip + validation
{
  const store = F.emptyStore();
  F.addPoint(store, body, 'Pelvis_L', [0.1, 0.2, 0.3], false);
  const raw = F.serialize({ male: store, female: F.emptyStore() });
  const parsed = F.validateStore(JSON.parse(JSON.stringify(raw)), { male: names, female: names });
  assert.equal(parsed.male.points.length, 1);
  assert.equal(parsed.female.points.length, 0);
  const dirty = F.cleanStore({ points: [{ id: 4, bone: 'Nope', local: [0, 0, 0] }, { id: 5, bone: 'Head', local: [1, 2] }, { id: 6, bone: 'Head', local: [0, 1, 2] }, { id: 6, bone: 'Head', local: [0, 0, 0] }], edges: [[6, 99], [6, 6]], nextId: 2 }, names);
  assert.equal(dirty.points.length, 1);
  assert.equal(dirty.edges.length, 0);
  assert.equal(dirty.nextId, 7);
}

// clicking a mesh maps back to the bone-local frame
{
  const point = { id: 1, bone: 'Humerus_L', local: [0.35, 0.1, -0.2], pair: null };
  const fitted = F.toFitted(point, body);
  const world = R.transformLocalToWorld(body, R.posedBonePoint(fitted, body, point.bone));
  close(F.worldToBoneLocal(world, body, point.bone), fitted, 1e-9);
  body.boneTransforms = {}; B.setTransform(body.boneTransforms, 'Humerus_L', { translation: [0.02, -0.01, 0.03], rotation: [10, 20, 30] }, names, false);
  body.joints.shoulderL = [15, 0, 25];
  const posed = R.transformLocalToWorld(body, R.posedBonePoint(F.toFitted(point, body), body, point.bone));
  close(F.worldToBoneLocal(posed, body, point.bone), fitted, 1e-9);
  body.boneTransforms = {}; body.joints = R.createJointState();
}

console.log('All flesh point/transform/mirror/persistence tests passed!');
