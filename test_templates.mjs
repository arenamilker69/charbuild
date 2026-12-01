import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import http from 'node:http';
import { spawn } from 'node:child_process';

const approx = (a, b, eps = 1e-5) => assert.ok(Math.abs(a - b) <= eps, `expected ${a} ≈ ${b}`);
const approxVec = (a, b, eps = 1e-5) => a.forEach((v, i) => approx(v, b[i], eps));

function loadModules() {
  const ctx = vm.createContext({
    window: null, console
  });
  ctx.window = ctx;
  for (const file of [
    'skeleton_fit_geometry.js',
    'skeleton_fit_bones.js',
    'skeleton_fit_templates.js',
    'skeleton_fit_camera.js',
    'skeleton_fit_rig.js',
    'skeleton_fit_scene.js'
  ]) {
    vm.runInContext(fs.readFileSync(file, 'utf8'), ctx, { filename: file });
  }
  return vm.runInContext('({ SkeletonFitGeometry, SkeletonFitBones, SkeletonFitTemplates, SkeletonFitCamera, SkeletonFitRig, SkeletonFitScene })', ctx);
}

const maleObj = fs.readFileSync('standard_blue_male.obj', 'utf8');
const maleMeta = JSON.parse(fs.readFileSync('standard_blue_male.json', 'utf8'));
const femaleObj = fs.readFileSync('standard_blue_female.obj', 'utf8');
const femaleMeta = JSON.parse(fs.readFileSync('standard_blue_female.json', 'utf8'));

{
  const { SkeletonFitGeometry: G, SkeletonFitTemplates: T, SkeletonFitRig: R } = loadModules();
  const male = T.createSourceEntry('male', maleObj, maleMeta);
  const female = T.createSourceEntry('female', femaleObj, femaleMeta);

  const cleanJson = x => JSON.parse(JSON.stringify(x));
  assert.deepEqual(cleanJson(male.templateOffsets), {});
  assert.deepEqual(cleanJson(female.templateOffsets), {});

  T.applyTemplateToSource(male, { Clavicula_L: { translation: [0.025, 0.012, -0.008], rotation: [5, -12, 8] } }, true);
  assert.ok(male.templateOffsets.Clavicula_L);
  assert.ok(male.templateOffsets.Clavicula_R);
  approx(male.templateOffsets.Clavicula_R.translation[0], -0.025);
  approx(male.templateOffsets.Clavicula_R.rotation[1], 12);
  assert.deepEqual(cleanJson(female.templateOffsets), {});

  T.applyTemplateToSource(female, { Pelvis_L: { translation: [0.018, -0.005, 0.004], rotation: [-4, 6, -3] } }, true);
  assert.ok(female.templateOffsets.Pelvis_L);
  assert.ok(!male.templateOffsets.Pelvis_L);

  const fit185 = G.fitVertical(male.meta, 1.85, G.formulaTargets('male', 1.85));
  const meshes185 = G.transformToFit(male.mesh, G.makeBaseFit(male.meta), fit185);
  const body185 = {
    id: 1, sex: 'male', height: 1.85, meta: male.meta, sourceMesh: male.mesh,
    fit: fit185, meshes: meshes185, joints: R.createJointState(), boneTransforms: {}, symmetry: true,
    selectedBone: 'Head', selectedBones: new Set(['Head']), pickMeshes: [],
    worldX: 0, worldY: 0, worldZ: 0, yaw: 0, tilt: 0
  };
  R.buildPivots(body185);

  const cleanMale = T.createSourceEntry('male', maleObj, maleMeta);
  const cleanFit185 = G.fitVertical(cleanMale.meta, 1.85, G.formulaTargets('male', 1.85));
  const cleanMeshes185 = G.transformToFit(cleanMale.mesh, G.makeBaseFit(cleanMale.meta), cleanFit185);
  const clavMod = meshes185.find(o => o.name === 'Clavicula_L').vertices[0];
  const clavOrig = cleanMeshes185.find(o => o.name === 'Clavicula_L').vertices[0];
  assert.ok(Math.hypot(clavMod[0] - clavOrig[0], clavMod[1] - clavOrig[1], clavMod[2] - clavOrig[2]) > 0.02);

  const exportedMale = T.buildBaselineExport(male);
  const exportedFemale = T.buildBaselineExport(female);
  assert.equal(exportedMale.objName, 'standard_blue_male.obj');
  assert.equal(exportedFemale.objName, 'standard_blue_female.obj');

  const extParsedMale = G.parseOBJ(exportedMale.objText);
  const extClav = extParsedMale.objects.find(o => o.name === 'Clavicula_L').vertices[0];
  const rawClav = cleanMale.rawMesh.objects.find(o => o.name === 'Clavicula_L').vertices[0];
  assert.ok(Math.hypot(extClav[0] - rawClav[0], extClav[1] - rawClav[1], extClav[2] - rawClav[2]) > 0.02);

  const reloadedMale = T.createSourceEntry('male', exportedMale.objText, exportedMale.meta);
  approxVec(reloadedMale.templateOffsets.Clavicula_L.translation, [0.025, 0.012, -0.008], 1e-8);
  approxVec(reloadedMale.templateOffsets.Clavicula_L.rotation, [5, -12, 8], 1e-8);
  const origVerts = cleanMale.rawMesh.objects.find(o => o.name === 'Clavicula_L').vertices;
  const reloadRawVerts = reloadedMale.rawMesh.objects.find(o => o.name === 'Clavicula_L').vertices;
  for (let i = 0; i < origVerts.length; i += 25) approxVec(reloadRawVerts[i], origVerts[i], 1e-9);

  T.resetSourceToFactory(reloadedMale);
  assert.deepEqual(cleanJson(reloadedMale.templateOffsets), {});
  const resetExport = T.buildBaselineExport(reloadedMale);
  const resetParsed = G.parseOBJ(resetExport.objText);
  approxVec(resetParsed.objects.find(o => o.name === 'Clavicula_L').vertices[0], rawClav, 1e-9);
}

{
  const { SkeletonFitGeometry: G, SkeletonFitTemplates: T, SkeletonFitRig: R, SkeletonFitScene: S } = loadModules();
  const sourceCache = {
    male: T.createSourceEntry('male', maleObj, maleMeta),
    female: T.createSourceEntry('female', femaleObj, femaleMeta)
  };
  const loadSource = async sex => sourceCache[sex];
  const mkFile = (name, content) => ({ name, text: async () => content });

  const body = {
    id: 1, sex: 'male', height: 1.80,
    boneTransforms: {
      Sternum: { translation: [0, 0.03, 0.015], rotation: [8, 0, 0] },
      Humerus_L: { translation: [0.02, -0.01, 0], rotation: [0, 10, -5] },
      Humerus_R: { translation: [-0.02, -0.01, 0], rotation: [0, -10, 5] }
    },
    symmetry: true, selectedBone: 'Humerus_L'
  };
  const baked = T.bakeBodyIntoTemplate(sourceCache.male, body);
  T.applyTemplateToSource(sourceCache.male, baked, true);
  assert.ok(sourceCache.male.templateOffsets.Sternum);
  assert.ok(sourceCache.male.templateOffsets.Humerus_L);
  assert.ok(sourceCache.male.templateOffsets.Humerus_R);
  approx(sourceCache.male.templateOffsets.Sternum.translation[1], 0.03 * (1.722 / 1.80), 1e-6);

  const combinedJson = JSON.stringify(T.buildTemplatesPayload(sourceCache));
  const freshCache = {
    male: T.createSourceEntry('male', maleObj, maleMeta),
    female: T.createSourceEntry('female', femaleObj, femaleMeta)
  };
  const changed = await S.importSkeletonFiles([mkFile('skeleton_templates.json', combinedJson)], async s => freshCache[s], freshCache);
  assert.deepEqual([...changed].sort(), ['female', 'male']);
  approxVec(freshCache.male.templateOffsets.Sternum.translation, sourceCache.male.templateOffsets.Sternum.translation, 1e-8);

  const exportedMale = T.buildBaselineExport(sourceCache.male);
  const pairCache = {
    male: T.createSourceEntry('male', maleObj, maleMeta),
    female: T.createSourceEntry('female', femaleObj, femaleMeta)
  };
  const changedPair = await S.importSkeletonFiles(
    [mkFile(exportedMale.objName, exportedMale.objText), mkFile(exportedMale.jsonName, exportedMale.jsonText)],
    async s => pairCache[s],
    pairCache
  );
  assert.deepEqual([...changedPair], ['male']);
  approxVec(pairCache.male.templateOffsets.Humerus_L.rotation, [0, 10, -5], 1e-6);

  const fit = G.fitVertical(sourceCache.male.meta, 1.722, G.formulaTargets('male', 1.722));
  const meshes = G.transformToFit(sourceCache.male.mesh, G.makeBaseFit(sourceCache.male.meta), fit);
  const fullBody = {
    id: 1, sex: 'male', height: 1.722, meta: sourceCache.male.meta, sourceMesh: sourceCache.male.mesh,
    fit, meshes, joints: R.createJointState(), boneTransforms: {}, symmetry: true,
    selectedBone: 'Head', selectedBones: new Set(['Head']), pickMeshes: [],
    worldX: 0, worldY: 0, worldZ: 0, yaw: 0, tilt: 0
  };
  R.buildPivots(fullBody);
  const scenePayload = S.sceneData([fullBody], 1, sourceCache);
  assert.equal(scenePayload.version, 2);
  assert.ok(scenePayload.templates.male.bone_transforms.Sternum);

  const restoredCache = {
    male: T.createSourceEntry('male', maleObj, maleMeta),
    female: T.createSourceEntry('female', femaleObj, femaleMeta)
  };
  const createFitBody = (sex, height) => {
    const src = restoredCache[sex];
    const f = G.fitVertical(src.meta, height, G.formulaTargets(sex, height));
    const m = G.transformToFit(src.mesh, G.makeBaseFit(src.meta), f);
    const b = {
      id: 99, sex, height, meta: src.meta, sourceMesh: src.mesh, fit: f, meshes: m,
      joints: R.createJointState(), boneTransforms: {}, symmetry: src.templateSymmetry,
      selectedBone: 'Head', selectedBones: new Set(['Head']), pickMeshes: [],
      worldX: 0, worldY: 0, worldZ: 0, yaw: 0, tilt: 0
    };
    R.buildPivots(b);
    return b;
  };
  const restored = await S.parseScenePayload(scenePayload, async s => restoredCache[s], restoredCache, createFitBody, () => {}, () => {});
  assert.equal(restored.updatedTemplates, true);
  approxVec(restoredCache.male.templateOffsets.Sternum.translation, sourceCache.male.templateOffsets.Sternum.translation, 1e-8);
}

{
  const html = fs.readFileSync('skeleton_fit.html', 'utf8');
  const scriptSrcs = [...html.matchAll(/<script\s+src="([^"]+)">/g)].map(m => m[1]);
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
  const elements = new Map();
  const downloads = [];
  let postPayloads = [];
  const mkEl = (id, tag = 'DIV') => {
    const listeners = new Map();
    const attrs = new Map();
    const el = {
      id, tagName: tag, type: tag === 'INPUT' ? 'text' : '', value: '0', checked: false, hidden: false, disabled: false,
      files: [], download: '', href: '',
      style: {}, className: '', textContent: '', innerHTML: '', options: [], children: [],
      clientWidth: 960, clientHeight: 720,
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.get(k); },
      addEventListener(type, fn) { if (!listeners.has(type)) listeners.set(type, []); listeners.get(type).push(fn); },
      dispatchEvent(ev) { for (const fn of (listeners.get(ev.type) || [])) fn(ev); },
      append(...nodes) { el.children.push(...nodes); },
      replaceChildren(...nodes) { el.options = nodes; el.children = nodes; },
      click() { if (el.download) downloads.push({ name: el.download, href: el.href }); },
      focus() {},
      setPointerCapture() {},
      getBoundingClientRect() { return { left: 0, top: 0, width: 960, height: 720 }; }
    };
    return el;
  };
  for (const id of ids) elements.set(id, mkEl(id, id === 'view' ? 'CANVAS' : 'DIV'));
  elements.get('spawnSex').value = 'female';
  elements.get('spawnHeight').value = '1.60';
  elements.get('jointSelect').value = 'neck';
  elements.get('reachLimb').value = 'handL';
  elements.get('reachTarget').value = 'head';
  elements.get('reachTolerance').value = '0.10';
  elements.get('posePreset').value = 'standing';

  const mockGL = {
    VERTEX_SHADER: 1, FRAGMENT_SHADER: 2, COMPILE_STATUS: 3, LINK_STATUS: 4,
    ARRAY_BUFFER: 5, STATIC_DRAW: 6, DEPTH_TEST: 7, CULL_FACE: 8,
    UNPACK_ALIGNMENT: 9, COLOR_BUFFER_BIT: 10, DEPTH_BUFFER_BIT: 11,
    FLOAT: 12, LINES: 13, TRIANGLES: 14, POINTS: 15,
    createShader: () => ({}), shaderSource() {}, compileShader() {},
    getShaderParameter: () => true, createProgram: () => ({}), attachShader() {},
    linkProgram() {}, getProgramParameter: () => true, useProgram() {},
    getAttribLocation: () => 0, getUniformLocation: () => ({}),
    enable() {}, disable() {}, clearColor() {}, pixelStorei() {},
    createBuffer: () => ({}), bindBuffer() {}, bufferData() {},
    viewport() {}, clear() {}, uniformMatrix4fv() {}, uniform3f() {}, uniform1f() {},
    enableVertexAttribArray() {}, vertexAttribPointer() {}, drawArrays() {}, deleteBuffer() {}
  };
  elements.get('view').getContext = () => mockGL;
  const localStore = new Map();
  const blobs = new Map();
  let blobId = 1;

  const vmCtx = vm.createContext({
    window: null, console, Math, Map, Set, Array, Object, Number, String, Boolean, Error, Promise, JSON,
    Float32Array, Element: class {}, Option: function (t, v) { return { text: t, value: v }; },
    Blob: class { constructor(parts, opts) { this.text = parts.join(''); this.type = opts?.type; } },
    URL: {
      createObjectURL: blob => { const u = `blob:${blobId++}`; blobs.set(u, blob.text); return u; },
      revokeObjectURL() {}
    },
    localStorage: { getItem: k => localStore.get(k) ?? null, setItem: (k, v) => localStore.set(k, v) },
    performance: { now: () => 100 },
    requestAnimationFrame: () => 1, cancelAnimationFrame() {}, setTimeout,
    fetch: async (url, opts) => {
      if (url === 'api/skeleton-files') {
        if (opts?.method === 'POST') {
          postPayloads.push(JSON.parse(opts.body));
          return { ok: true, json: async () => ({ ok: true }) };
        }
        return { ok: true, json: async () => ({ writable: true }) };
      }
      return {
        ok: true,
        text: async () => fs.readFileSync(url, 'utf8'),
        json: async () => JSON.parse(fs.readFileSync(url, 'utf8'))
      };
    },
    document: {
      hidden: false,
      getElementById: id => elements.get(id) || null,
      createElement: tag => mkEl('', tag.toUpperCase()),
      addEventListener() {}
    }
  });
  vmCtx.window = vmCtx;
  vmCtx.addEventListener = () => {};
  for (const file of scriptSrcs) vm.runInContext(fs.readFileSync(file, 'utf8'), vmCtx, { filename: file });
  await new Promise(r => setTimeout(r, 250));

  const state = vm.runInContext('({ bodies, sourceCache })', vmCtx);
  assert.equal(state.bodies.length, 1);
  assert.equal(elements.get('writeRepoFiles').hidden, false);

  elements.get('boneSelect').value = 'Clavicula_L';
  elements.get('boneSelect').dispatchEvent({ type: 'change' });
  elements.get('boneTX').value = '0.015';
  elements.get('boneTY').value = '0.008';
  elements.get('boneTZ').value = '-0.004';
  elements.get('boneRX').value = '4';
  elements.get('boneRY').value = '-6';
  elements.get('boneRZ').value = '3';
  elements.get('boneTX').dispatchEvent({ type: 'change', target: { id: 'boneTX' } });

  elements.get('bakeTemplate').dispatchEvent({ type: 'click' });
  assert.deepEqual(JSON.parse(JSON.stringify(state.bodies[0].boneTransforms)), {});
  assert.ok(state.sourceCache.male.templateOffsets.Clavicula_L);
  assert.ok(state.sourceCache.male.templateOffsets.Clavicula_R);
  assert.equal(elements.get('templateSummary').textContent, 'Male: 2 · Female: 0');
  assert.ok(localStore.has('skeleton-studio-templates-v1'));

  elements.get('spawnBody').dispatchEvent({ type: 'click' });
  await new Promise(r => setTimeout(r, 100));
  assert.equal(state.bodies.length, 2);
  assert.equal(state.bodies[1].sex, 'female');
  assert.deepEqual(JSON.parse(JSON.stringify(state.sourceCache.female.templateOffsets)), {});

  elements.get('saveMaleFiles').dispatchEvent({ type: 'click' });
  assert.equal(downloads.length, 2);
  assert.equal(downloads[0].name, 'standard_blue_male.obj');
  assert.equal(downloads[1].name, 'standard_blue_male.json');
  const savedMaleMeta = JSON.parse(blobs.get(downloads[1].href));
  assert.ok(savedMaleMeta.skeleton_template.bone_transforms.Clavicula_L);

  vm.runInContext('selectBody(bodies[0].id)', vmCtx);
  elements.get('writeRepoFiles').dispatchEvent({ type: 'click' });
  await new Promise(r => setTimeout(r, 50));
  assert.equal(postPayloads.length, 1);
  assert.equal(postPayloads[0].sex, 'male');
  assert.ok(postPayloads[0].objText.includes('\no Clavicula_L\n'));
}

{
  const port = 18943;
  const server = spawn('python3', ['serve_skeleton_studio.py', String(port), '127.0.0.1'], { stdio: ['ignore', 'pipe', 'pipe'] });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Server startup timed out')), 5000);
    server.stdout.on('data', chunk => {
      if (String(chunk).includes('Serving Skeleton Studio')) { clearTimeout(timer); resolve(); }
    });
    server.on('error', err => { clearTimeout(timer); reject(err); });
  });
  try {
    const getInfo = await new Promise((resolve, reject) => {
      http.get(`http://127.0.0.1:${port}/api/skeleton-files`, res => {
        let raw = '';
        res.on('data', c => { raw += c; });
        res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(raw) }));
      }).on('error', reject);
    });
    assert.equal(getInfo.status, 200);
    assert.equal(getInfo.body.writable, true);

    const badPost = await new Promise((resolve, reject) => {
      const data = JSON.stringify({ sex: 'invalid', objText: 'x', jsonText: '{}' });
      const req = http.request(`http://127.0.0.1:${port}/api/skeleton-files`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) }
      }, res => {
        let raw = '';
        res.on('data', c => { raw += c; });
        res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(raw) }));
      });
      req.on('error', reject);
      req.end(data);
    });
    assert.equal(badPost.status, 400);
  } finally {
    server.kill('SIGTERM');
  }
}

{
  const { SkeletonFitGeometry: G, SkeletonFitBones: B, SkeletonFitTemplates: T, SkeletonFitRig: R, SkeletonFitScene: S } = loadModules();
  const makeTestBody = () => {
    const entry = T.createSourceEntry('male', maleObj, maleMeta);
    const fit = G.fitVertical(entry.meta, 1.722, G.formulaTargets('male', 1.722));
    const meshes = G.transformToFit(entry.mesh, G.makeBaseFit(entry.meta), fit);
    const b = {
      id: 1, sex: 'male', height: 1.722, meta: entry.meta, sourceMesh: entry.mesh,
      fit, meshes, joints: R.createJointState(), boneTransforms: {}, symmetry: true,
      selectedBone: 'Humerus_L', selectedBones: new Set(['Humerus_L']), pickMeshes: [],
      worldX: 0, worldY: 0, worldZ: 0, yaw: 0, tilt: 0
    };
    R.buildPivots(b);
    return b;
  };
  const assertBodySymmetric = body => {
    for (const obj of body.meshes) {
      const other = B.counterpart(obj.name);
      const val = body.boneTransforms[obj.name] || B.zero();
      if (other) {
        const oval = body.boneTransforms[other] || B.zero();
        const m = B.mirrored(val);
        approxVec(oval.translation, m.translation, 1e-6);
        approxVec(oval.rotation, m.rotation, 1e-6);
      } else {
        approx(val.translation[0], 0, 1e-8);
        approx(val.rotation[1], 0, 1e-8);
        approx(val.rotation[2], 0, 1e-8);
      }
    }
  };
  const runField = (body, fieldId, val) => {
    const map = { [fieldId]: String(val) };
    assert.equal(S.applyBoneEdit(body, fieldId, id => map[id] ?? '0', () => {}), true);
  };

  {
    const b = makeTestBody();
    b.selectedBone = 'Humerus_L';
    b.selectedBones = new Set(['Humerus_L', 'Radius_R']);
    runField(b, 'boneTX', 0.05);
    assertBodySymmetric(b);
    approx(b.boneTransforms.Humerus_L.translation[0], 0.05);
    approx(b.boneTransforms.Humerus_R.translation[0], -0.05);
    approx(b.boneTransforms.Radius_L.translation[0], 0.05);
    approx(b.boneTransforms.Radius_R.translation[0], -0.05);

    runField(b, 'boneRZ', 20);
    assertBodySymmetric(b);
    runField(b, 'boneRY', -15);
    assertBodySymmetric(b);
    runField(b, 'boneRX', 12);
    assertBodySymmetric(b);

    const hCenterL = R.transformBonePoint(b.partBounds.get('Humerus_L').center, b, 'Humerus_L');
    const hCenterR = R.transformBonePoint(b.partBounds.get('Humerus_R').center, b, 'Humerus_R');
    const rCenterL = R.transformBonePoint(b.partBounds.get('Radius_L').center, b, 'Radius_L');
    const rCenterR = R.transformBonePoint(b.partBounds.get('Radius_R').center, b, 'Radius_R');
    const distL = Math.hypot(hCenterL[0] - rCenterL[0], hCenterL[1] - rCenterL[1], hCenterL[2] - rCenterL[2]);
    const distR = Math.hypot(hCenterR[0] - rCenterR[0], hCenterR[1] - rCenterR[1], hCenterR[2] - rCenterR[2]);
    const origDistL = Math.hypot(
      b.partBounds.get('Humerus_L').center[0] - b.partBounds.get('Radius_L').center[0],
      b.partBounds.get('Humerus_L').center[1] - b.partBounds.get('Radius_L').center[1],
      b.partBounds.get('Humerus_L').center[2] - b.partBounds.get('Radius_L').center[2]
    );
    approx(distL, origDistL, 1e-5);
    approx(distR, origDistL, 1e-5);
    approx(hCenterL[0], -hCenterR[0], 1e-5);
    approx(hCenterL[1], hCenterR[1], 1e-5);
    approx(hCenterL[2], hCenterR[2], 1e-5);
    approx(rCenterL[0], -rCenterR[0], 1e-5);
    approx(rCenterL[1], rCenterR[1], 1e-5);
    approx(rCenterL[2], rCenterR[2], 1e-5);
  }

  {
    const b = makeTestBody();
    b.selectedBone = 'Humerus_R';
    b.selectedBones = new Set(['Humerus_L', 'Humerus_R', 'Radius_L', 'Radius_R']);
    runField(b, 'boneTX', 0.04);
    assertBodySymmetric(b);
    approx(b.boneTransforms.Humerus_R.translation[0], 0.04);
    approx(b.boneTransforms.Humerus_L.translation[0], -0.04);
    approx(b.boneTransforms.Radius_R.translation[0], 0.04);
    approx(b.boneTransforms.Radius_L.translation[0], -0.04);
  }

  {
    const b = makeTestBody();
    b.selectedBone = 'Head';
    b.selectedBones = new Set(['Head', 'Jaw', 'C1']);
    runField(b, 'boneTX', 0.05);
    assertBodySymmetric(b);
    approx(b.boneTransforms.Head?.translation[0] || 0, 0);
    runField(b, 'boneRY', 25);
    assertBodySymmetric(b);
    approx(b.boneTransforms.Head?.rotation[1] || 0, 0);
    runField(b, 'boneRX', 18);
    assertBodySymmetric(b);
    approx(b.boneTransforms.Head.rotation[0], 18);
    approx(b.boneTransforms.Jaw.rotation[0], 18);
    approx(b.boneTransforms.C1.rotation[0], 18);
  }

  {
    const b = makeTestBody();
    b.selectedBone = 'Rib1_L';
    b.selectedBones = new Set(['Sternum', 'Rib1_L', 'Rib1_R']);
    runField(b, 'boneTX', 0.02);
    assertBodySymmetric(b);
    approx(b.boneTransforms.Rib1_L.translation[0], 0.02);
    approx(b.boneTransforms.Rib1_R.translation[0], -0.02);
    approx(b.boneTransforms.Sternum?.translation[0] || 0, 0);
    runField(b, 'boneTY', 0.03);
    assertBodySymmetric(b);
    approx(b.boneTransforms.Sternum.translation[1], 0.03);
    approx(b.boneTransforms.Rib1_L.translation[1], 0.03);
    approx(b.boneTransforms.Rib1_R.translation[1], 0.03);
    runField(b, 'boneRZ', 15);
    assertBodySymmetric(b);
  }

  {
    const b = makeTestBody();
    b.symmetry = false;
    const names = b.meshes.map(m => m.name);
    B.setTransform(b.boneTransforms, 'Humerus_R', { translation: [0.06, 0.01, -0.02], rotation: [5, 10, -8] }, names, false);
    B.setTransform(b.boneTransforms, 'Radius_R', { translation: [0.04, -0.02, 0.01], rotation: [-3, 7, 12] }, names, false);
    b.symmetry = true;
    B.enforceSymmetry(b.boneTransforms, names, new Set(['Humerus_R', 'Radius_R']));
    assertBodySymmetric(b);
    approxVec(b.boneTransforms.Humerus_R.translation, [0.06, 0.01, -0.02]);
    approxVec(b.boneTransforms.Humerus_L.translation, [-0.06, 0.01, -0.02]);
    approxVec(b.boneTransforms.Radius_R.translation, [0.04, -0.02, 0.01]);
    approxVec(b.boneTransforms.Radius_L.translation, [-0.04, -0.02, 0.01]);
  }
}

console.log('All permanent skeleton template & file export/import tests passed!');
