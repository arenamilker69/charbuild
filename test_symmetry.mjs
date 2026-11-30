import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

function loadModules() {
  const ctx = vm.createContext({ window: null, console });
  ctx.window = ctx;
  for (const file of [
    'skeleton_fit_geometry.js',
    'skeleton_fit_bones.js',
    'skeleton_fit_templates.js',
    'skeleton_fit_camera.js',
    'skeleton_fit_rig.js'
  ]) {
    vm.runInContext(fs.readFileSync(file, 'utf8'), ctx, { filename: file });
  }
  return vm.runInContext('({ SkeletonFitGeometry, SkeletonFitBones, SkeletonFitTemplates, SkeletonFitRig })', ctx);
}

const { SkeletonFitGeometry: G, SkeletonFitBones: B, SkeletonFitTemplates: T, SkeletonFitRig: R } = loadModules();

for (const sex of ['male', 'female']) {
  const objText = fs.readFileSync(`standard_blue_${sex}.obj`, 'utf8');
  const meta = JSON.parse(fs.readFileSync(`standard_blue_${sex}.json`, 'utf8'));
  const entry = T.createSourceEntry(sex, objText, meta);
  const byName = new Map(entry.mesh.objects.map(o => [o.name, o]));

  for (const obj of entry.mesh.objects) {
    if (obj.name.endsWith('_L')) {
      const right = byName.get(obj.name.slice(0, -1) + 'R');
      assert.ok(right, `Missing right counterpart for ${obj.name}`);
      assert.equal(obj.vertices.length, right.vertices.length, `Vertex count mismatch on ${obj.name}`);
      assert.equal(obj.faces.length, right.faces.length, `Face count mismatch on ${obj.name}`);
      for (let i = 0; i < obj.vertices.length; i++) {
        const [lx, ly, lz] = obj.vertices[i];
        const [rx, ry, rz] = right.vertices[i];
        assert.equal(rx, lx === 0 ? 0 : -lx, `${sex} ${obj.name} vertex ${i} X not exact mirror`);
        assert.equal(ry, ly, `${sex} ${obj.name} vertex ${i} Y not exact mirror`);
        assert.equal(rz, lz, `${sex} ${obj.name} vertex ${i} Z not exact mirror`);
      }
      for (let i = 0; i < obj.faces.length; i++) {
        const [a1, b1, c1] = obj.faces[i];
        const [a2, b2, c2] = right.faces[i];
        assert.ok(a1 === a2 && b1 === c2 && c1 === b2, `${sex} ${obj.name} face ${i} winding not exact mirror`);
      }
    } else if (!obj.name.endsWith('_R')) {
      const key = (x, y, z) => `${x},${y},${z}`;
      const vMap = new Map(obj.vertices.map((p, idx) => [key(p[0], p[1], p[2]), idx]));
      for (let i = 0; i < obj.vertices.length; i++) {
        const [x, y, z] = obj.vertices[i];
        assert.ok(!(Math.abs(x) > 0 && Math.abs(x) < 1e-12), `${sex} ${obj.name} has noisy non-zero seam vertex X=${x}`);
        const mx = x === 0 ? 0 : -x;
        assert.ok(vMap.has(key(mx, y, z)), `${sex} ${obj.name} vertex ${i} [${x},${y},${z}] missing exact mirror`);
      }
    }
  }

  for (const h of [0.65, meta.default_height_m, 1.95]) {
    const fit = G.fitVertical(entry.meta, h, G.formulaTargets(sex, h));
    const meshes = G.transformToFit(entry.mesh, G.makeBaseFit(entry.meta), fit);
    const body = {
      id: 1, sex, height: h, meta: entry.meta, sourceMesh: entry.mesh,
      fit, meshes, joints: R.createJointState(), boneTransforms: {}, symmetry: true,
      selectedBone: 'Head', selectedBones: new Set(['Head']), pickMeshes: [],
      worldX: 0, worldY: 0, worldZ: 0, yaw: 0, tilt: 0
    };
    R.buildPivots(body);
    assert.equal(body.pivots.neck[0], 0, `${sex} h=${h} neck pivot X must be 0`);
    for (const joint of ['girdle', 'shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle']) {
      const pL = body.pivots[`${joint}L`], pR = body.pivots[`${joint}R`];
      assert.equal(pR[0], -pL[0], `${sex} h=${h} ${joint} pivot X not exact mirror`);
      assert.equal(pR[1], pL[1], `${sex} h=${h} ${joint} pivot Y not exact mirror`);
      assert.equal(pR[2], pL[2], `${sex} h=${h} ${joint} pivot Z not exact mirror`);
    }

    const names = meshes.map(m => m.name);
    B.setTransform(body.boneTransforms, 'FootDistP3_L', { translation: [0.015, 0.01, -0.005], rotation: [12, -18, 9] }, names, true);
    B.setTransform(body.boneTransforms, 'Humerus_L', { translation: [0.025, -0.01, 0.012], rotation: [-15, 22, -30] }, names, true);
    const fMap = new Map(meshes.map(m => [m.name, m]));
    for (const pair of ['FootDistP3', 'Humerus', 'Scapula', 'Pelvis', 'Femur']) {
      const mL = fMap.get(`${pair}_L`), mR = fMap.get(`${pair}_R`);
      for (let i = 0; i < mL.vertices.length; i += 10) {
        const qL = R.posedBonePoint(mL.vertices[i], body, `${pair}_L`);
        const qR = R.posedBonePoint(mR.vertices[i], body, `${pair}_R`);
        assert.ok(Math.abs(-qL[0] - qR[0]) < 1e-12, `${sex} h=${h} ${pair} posed X not exact mirror`);
        assert.ok(Math.abs(qL[1] - qR[1]) < 1e-12, `${sex} h=${h} ${pair} posed Y not exact mirror`);
        assert.ok(Math.abs(qL[2] - qR[2]) < 1e-12, `${sex} h=${h} ${pair} posed Z not exact mirror`);
      }
    }
  }
}

console.log('All exact mirror-symmetry mesh, fit, pivot, and bone-offset tests passed!');
