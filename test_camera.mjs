import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Cam = require('./skeleton_fit_camera.js');

const approx = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `expected ${a} ≈ ${b}`);
const approxVec = (a, b, eps = 1e-6) => a.forEach((v, i) => approx(v, b[i], eps));

{
  const cam = Cam.createCamera();
  assert.equal(cam.freecam, false);
  const { forward, right, up } = Cam.basis(cam);
  approx(Math.hypot(...forward), 1);
  approx(Math.hypot(...right), 1);
  approx(Math.hypot(...up), 1);
  approx(forward[0] * right[0] + forward[1] * right[1] + forward[2] * right[2], 0);
  approx(forward[0] * up[0] + forward[1] * up[1] + forward[2] * up[2], 0);
  approx(right[0] * up[0] + right[1] * up[1] + right[2] * up[2], 0);
}

{
  const cam = Cam.createCamera();
  const eyeBefore = Cam.eye(cam);
  const viewBefore = Cam.viewMatrix(cam);
  assert.equal(Cam.toggleFreecam(cam), true);
  assert.equal(cam.freecam, true);
  approxVec(Cam.eye(cam), eyeBefore);
  approxVec(Cam.viewMatrix(cam), viewBefore);

  Cam.dragRotate(cam, 100, -50);
  approxVec(Cam.eye(cam), eyeBefore);
  assert.notEqual(cam.yaw, 0.16);
  assert.notEqual(cam.pitch, 0.10);

  const eyeBeforeExit = Cam.eye(cam);
  const viewBeforeExit = Cam.viewMatrix(cam);
  assert.equal(Cam.toggleFreecam(cam, () => 2.5), false);
  assert.equal(cam.freecam, false);
  approx(cam.distance, 2.5);
  approxVec(Cam.eye(cam), eyeBeforeExit, 1e-5);
  approxVec(Cam.viewMatrix(cam), viewBeforeExit, 1e-5);
}

{
  const cam = Cam.createCamera();
  cam.yaw = 0;
  cam.pitch = 0.5;
  Cam.toggleFreecam(cam);
  const { forward, right } = Cam.basis(cam);

  const p0 = cam.position.slice();
  assert.equal(Cam.stepFreecam(cam, { w: true }, 0.5), true);
  approxVec(cam.position, p0.map((v, i) => v + forward[i] * Cam.BASE_SPEED * 0.5));

  const p1 = cam.position.slice();
  assert.equal(Cam.stepFreecam(cam, { s: true }, 0.5), true);
  approxVec(cam.position, p1.map((v, i) => v - forward[i] * Cam.BASE_SPEED * 0.5));

  const p2 = cam.position.slice();
  assert.equal(Cam.stepFreecam(cam, { d: true }, 0.25), true);
  approxVec(cam.position, p2.map((v, i) => v + right[i] * Cam.BASE_SPEED * 0.25));

  const p3 = cam.position.slice();
  assert.equal(Cam.stepFreecam(cam, { a: true }, 0.25), true);
  approxVec(cam.position, p3.map((v, i) => v - right[i] * Cam.BASE_SPEED * 0.25));

  const p4 = cam.position.slice();
  assert.equal(Cam.stepFreecam(cam, { space: true }, 0.5), true);
  approxVec(cam.position, [p4[0], p4[1] + Cam.BASE_SPEED * 0.5, p4[2]]);

  const p5 = cam.position.slice();
  assert.equal(Cam.stepFreecam(cam, { ctrl: true, shift: true }, 0.5), true);
  approxVec(cam.position, [p5[0], p5[1] - Cam.BASE_SPEED * Cam.FAST_MULT * 0.5, p5[2]]);

  const p6 = cam.position.slice();
  assert.equal(Cam.stepFreecam(cam, { w: true, d: true }, 0.5), true);
  const movedDist = Math.hypot(cam.position[0] - p6[0], cam.position[1] - p6[1], cam.position[2] - p6[2]);
  approx(movedDist, Cam.BASE_SPEED * 0.5);

  assert.equal(Cam.stepFreecam(cam, { w: true, s: true }, 0.5), false);
  assert.equal(Cam.stepFreecam(cam, { space: true, ctrl: true }, 0.5), false);

  cam.pitch = 1.54;
  const p7 = cam.position.slice();
  Cam.stepFreecam(cam, { w: true, space: true }, 0.5);
  const lateralMove = Math.hypot(cam.position[0] - p7[0], cam.position[2] - p7[2]);
  assert.ok(lateralMove < 0.05);
}

{
  assert.ok(Cam.BASE_SPEED <= 0.85);
  assert.ok(Cam.SCROLL_STEP <= 0.25);
  assert.ok(Cam.FAST_MULT >= 3);
  const cam = Cam.createCamera();
  Cam.wheelMove(cam, -8000, 0, false);
  approx(cam.distance, Cam.MIN_DISTANCE);
  assert.ok(cam.distance < 0.5);

  cam.yaw = 0; cam.pitch = 0;
  Cam.toggleFreecam(cam);
  const startZ = cam.position[2];
  Cam.wheelMove(cam, -100, 0, false);
  approx(cam.position[2], startZ - Cam.SCROLL_STEP);
  Cam.wheelMove(cam, 100, 0, true);
  approx(cam.position[2], startZ - Cam.SCROLL_STEP + Cam.SCROLL_STEP * Cam.FAST_MULT);
  for (let i = 0; i < 100; i++) Cam.wheelMove(cam, -100, 0, false);
  assert.ok(cam.position[2] < -10);
}

{
  const cam = Cam.createCamera();
  Cam.toggleFreecam(cam);
  cam.position = [1, 1.5, 3];
  cam.yaw = 0.4;
  cam.pitch = 0.2;
  const rect = { left: 0, top: 0, width: 800, height: 600 };
  const ray = Cam.screenRay(cam, 400, 300, rect);
  const { forward } = Cam.basis(cam);
  approxVec(ray.eye, [1, 1.5, 3]);
  approxVec(ray.dir, forward);
  const ahead = [1 + forward[0] * 3, 1.5 + forward[1] * 3, 3 + forward[2] * 3];
  const pt = Cam.projectPoint(cam, ahead, rect);
  approxVec(pt, [400, 300], 1e-4);
}

{
  const cam = Cam.createCamera();
  let toggles = 0, draws = 0, nextId = 1;
  const scheduled = new Map();
  let fakeNow = 1000;
  const ctrl = Cam.createKeyController(cam, {
    onToggle: () => { toggles++; Cam.toggleFreecam(cam); },
    onDraw: () => { draws++; },
    requestAnimationFrame: cb => { const id = nextId++; scheduled.set(id, cb); return id; },
    cancelAnimationFrame: id => { scheduled.delete(id); },
    now: () => fakeNow
  });
  const mkEvent = (key, extra = {}) => {
    let prevented = false;
    return {
      key, code: extra.code || '', shiftKey: Boolean(extra.shiftKey), ctrlKey: Boolean(extra.ctrlKey),
      metaKey: Boolean(extra.metaKey), altKey: Boolean(extra.altKey), repeat: Boolean(extra.repeat),
      target: extra.target || { tagName: 'CANVAS' },
      preventDefault() { prevented = true; },
      get prevented() { return prevented; }
    };
  };

  assert.equal(ctrl.handleKeyDown(mkEvent('f', { target: { tagName: 'INPUT', type: 'number' } })), false);
  assert.equal(toggles, 0);
  assert.equal(ctrl.handleKeyDown(mkEvent('f', { target: { tagName: 'SELECT' } })), false);
  assert.equal(toggles, 0);
  assert.equal(ctrl.handleKeyDown(mkEvent('f', { ctrlKey: true })), false);
  assert.equal(toggles, 0);

  assert.equal(ctrl.handleKeyDown(mkEvent('f', { target: { tagName: 'INPUT', type: 'range' } })), true);
  assert.equal(toggles, 1);
  assert.equal(cam.freecam, true);

  const spaceEv = mkEvent(' ', { code: 'Space', target: { tagName: 'BUTTON' } });
  assert.equal(ctrl.handleKeyDown(spaceEv), true);
  assert.equal(spaceEv.prevented, true);
  assert.equal(ctrl.keys.space, true);
  const startY = cam.position[1];
  fakeNow += 50;
  const firstCb = scheduled.values().next().value;
  scheduled.clear();
  firstCb(fakeNow);
  assert.ok(cam.position[1] > startY);
  assert.equal(draws, 1);

  ctrl.handleKeyUp(mkEvent(' ', { code: 'Space' }));
  assert.equal(ctrl.keys.space, false);
  ctrl.clear();
  assert.equal(scheduled.size, 0);
}

{
  const vmContext = vm.createContext({ window: {}, console, Math, Map, Set, Array, Object, Number, Float32Array, Error });
  vmContext.window = vmContext;
  for (const file of ['skeleton_fit_geometry.js', 'skeleton_fit_bones.js', 'skeleton_fit_camera.js', 'skeleton_fit_rig.js']) {
    vm.runInContext(fs.readFileSync(file, 'utf8'), vmContext, { filename: file });
  }
  const { SkeletonFitGeometry, SkeletonFitCamera, SkeletonFitRig } = vm.runInContext('({ SkeletonFitGeometry, SkeletonFitCamera, SkeletonFitRig })', vmContext);
  const objText = fs.readFileSync('standard_blue_male.obj', 'utf8');
  const meta = JSON.parse(fs.readFileSync('standard_blue_male.json', 'utf8'));
  const mesh = SkeletonFitGeometry.parseOBJ(objText);
  const fit = SkeletonFitGeometry.fitVertical(meta, 1.722, SkeletonFitGeometry.formulaTargets('male', 1.722));
  const meshes = SkeletonFitGeometry.transformToFit(mesh, SkeletonFitGeometry.makeBaseFit(meta), fit);
  const body = {
    id: 1, sex: 'male', height: 1.722, meta, sourceMesh: mesh, fit, meshes,
    joints: SkeletonFitRig.createJointState(), boneTransforms: {}, symmetry: true,
    selectedBone: 'Head', selectedBones: new Set(['Head']), pickMeshes: [],
    worldX: 0, worldY: 0, worldZ: 0, yaw: 0, tilt: 0
  };
  SkeletonFitRig.buildPivots(body);
  SkeletonFitRig.updateGroundHeight(body);
  const packed = SkeletonFitRig.packGeometry(body);
  assert.ok(packed.vertexCount > 0);
  const cam = SkeletonFitCamera.createCamera();
  SkeletonFitCamera.toggleFreecam(cam);
  const ray = SkeletonFitCamera.screenRay(cam, 400, 300, { left: 0, top: 0, width: 800, height: 600 });
  const hit = SkeletonFitRig.hitRay([body], ray);
  assert.ok(hit && hit.distance > 0);
}

{
  const html = fs.readFileSync('skeleton_fit.html', 'utf8');
  const scriptSrcs = [...html.matchAll(/<script\s+src="([^"]+)">/g)].map(m => m[1]);
  assert.deepEqual(scriptSrcs, [
    'skeleton_fit_geometry.js',
    'skeleton_fit_bones.js',
    'skeleton_fit_templates.js',
    'skeleton_fit_camera.js',
    'skeleton_fit_rig.js',
    'skeleton_fit_flesh.js',
    'skeleton_fit_statues.js',
    'skeleton_fit_gl.js',
    'skeleton_fit_scene.js',
    'skeleton_fit_flesh_ui.js',
    'skeleton_fit_flesh_session.js',
    'skeleton_fit.js'
  ]);

  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
  const elements = new Map();
  const winListeners = new Map();
  const docListeners = new Map();
  const mkEl = (id, tag = 'DIV') => {
    const listeners = new Map();
    const attrs = new Map();
    const el = {
      id, tagName: tag, type: tag === 'INPUT' ? 'text' : '', value: '0', checked: false, hidden: false, disabled: false,
      style: {}, className: '', textContent: '', innerHTML: '', options: [], children: [],
      clientWidth: 960, clientHeight: 720,
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.get(k); },
      addEventListener(type, fn) { if (!listeners.has(type)) listeners.set(type, []); listeners.get(type).push(fn); },
      dispatchEvent(ev) { for (const fn of (listeners.get(ev.type) || [])) fn(ev); },
      append(...nodes) { el.children.push(...nodes); },
      replaceChildren(...nodes) { el.options = nodes; el.children = nodes; },
      focus() {},
      setPointerCapture() {},
      getBoundingClientRect() { return { left: 0, top: 0, width: 960, height: 720 }; }
    };
    return el;
  };
  for (const id of ids) elements.set(id, mkEl(id, id === 'view' ? 'CANVAS' : 'DIV'));
  elements.get('spawnSex').value = 'male';
  elements.get('spawnHeight').value = '1.72';
  elements.get('jointSelect').value = 'neck';
  elements.get('reachLimb').value = 'handL';
  elements.get('reachTarget').value = 'head';
  elements.get('reachTolerance').value = '0.10';
  elements.get('posePreset').value = 'sitting';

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
    enableVertexAttribArray() {}, vertexAttribPointer() {}, drawArrays() {}, deleteBuffer() {},
    blendFunc() {}, blendFuncSeparate() {}, depthFunc() {}, depthMask() {}, cullFace() {}
  };
  elements.get('view').getContext = () => mockGL;

  let nextRaf = 1;
  const rafQueue = new Map();
  let fakeNow = 100;
  const localStore = new Map();
  const vmCtx = vm.createContext({
    window: null, console, Math, Map, Set, Array, Object, Number, String, Boolean, Error, Promise, JSON,
    Float32Array, Element: class {}, Option: function (t, v) { return { text: t, value: v }; },
    Blob: class {}, URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} },
    localStorage: { getItem: k => localStore.get(k) ?? null, setItem: (k, v) => localStore.set(k, v) },
    performance: { now: () => fakeNow },
    requestAnimationFrame: cb => { const id = nextRaf++; rafQueue.set(id, cb); return id; },
    cancelAnimationFrame: id => { rafQueue.delete(id); },
    setTimeout,
    fetch: async url => {
      if (url === 'api/skeleton-files') return { ok: true, json: async () => ({ writable: true }) };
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
      addEventListener: (t, fn) => { if (!docListeners.has(t)) docListeners.set(t, []); docListeners.get(t).push(fn); }
    }
  });
  vmCtx.window = vmCtx;
  vmCtx.addEventListener = (t, fn) => { if (!winListeners.has(t)) winListeners.set(t, []); winListeners.get(t).push(fn); };

  for (const file of scriptSrcs) {
    vm.runInContext(fs.readFileSync(file, 'utf8'), vmCtx, { filename: file });
  }
  await new Promise(r => setTimeout(r, 200));

  const state = vm.runInContext('({ camera, bodies })', vmCtx);
  assert.equal(state.bodies.length, 1);
  assert.equal(state.camera.freecam, false);

  const fireWinKey = (type, key, extra = {}) => {
    const ev = { type, key, code: extra.code || '', shiftKey: Boolean(extra.shiftKey), ctrlKey: Boolean(extra.ctrlKey), metaKey: false, altKey: false, repeat: false, target: elements.get('view'), preventDefault() {} };
    for (const fn of (winListeners.get(type) || [])) fn(ev);
  };

  fireWinKey('keydown', 'f');
  assert.equal(state.camera.freecam, true);
  assert.equal(elements.get('freecamToggle').getAttribute('aria-pressed'), 'true');
  assert.equal(elements.get('zoomRange').hidden, true);
  assert.equal(elements.get('freecamBadge').hidden, false);

  const beforeZ = state.camera.position[2];
  fireWinKey('keydown', 'w');
  fakeNow += 50;
  for (const [id, cb] of [...rafQueue.entries()]) { rafQueue.delete(id); cb(fakeNow); }
  assert.ok(state.camera.position[2] < beforeZ);
  fireWinKey('keyup', 'w');
  rafQueue.clear();

  const beforeY = state.camera.position[1];
  fireWinKey('keydown', ' ', { code: 'Space' });
  fakeNow += 50;
  for (const [id, cb] of [...rafQueue.entries()]) { rafQueue.delete(id); cb(fakeNow); }
  assert.ok(state.camera.position[1] > beforeY);
  fireWinKey('keyup', ' ', { code: 'Space' });
  rafQueue.clear();

  const beforeCtrlY = state.camera.position[1];
  fireWinKey('keydown', 'Control', { code: 'ControlLeft', ctrlKey: true });
  fakeNow += 50;
  for (const [id, cb] of [...rafQueue.entries()]) { rafQueue.delete(id); cb(fakeNow); }
  assert.ok(state.camera.position[1] < beforeCtrlY);
  fireWinKey('keyup', 'Control', { code: 'ControlLeft', ctrlKey: false });
  rafQueue.clear();

  const posBeforeWheel = state.camera.position.slice();
  elements.get('view').dispatchEvent({ type: 'wheel', deltaY: -100, deltaMode: 0, shiftKey: false, preventDefault() {} });
  assert.ok(state.camera.position[2] < posBeforeWheel[2]);

  const posBeforeTap = state.camera.position.slice();
  fireWinKey('keydown', 'd');
  fakeNow += 15;
  fireWinKey('keyup', 'd');
  assert.ok(state.camera.position[0] > posBeforeTap[0]);

  const posBeforeLook = state.camera.position.slice();
  const yawBeforeLook = state.camera.yaw;
  elements.get('view').dispatchEvent({ type: 'pointerdown', button: 0, clientX: 400, clientY: 300, shiftKey: true, pointerId: 1, preventDefault() {} });
  elements.get('view').dispatchEvent({ type: 'pointermove', clientX: 450, clientY: 280 });
  elements.get('view').dispatchEvent({ type: 'pointerup', button: 0, clientX: 450, clientY: 280 });
  assert.notEqual(state.camera.yaw, yawBeforeLook);
  approxVec(state.camera.position, posBeforeLook);

  const posBeforeBtn = state.camera.position.slice();
  elements.get('zoomIn').dispatchEvent({ type: 'click' });
  assert.notDeepEqual(state.camera.position, posBeforeBtn);

  elements.get('applyPose').dispatchEvent({ type: 'click' });
  elements.get('checkReach').dispatchEvent({ type: 'click' });


  fireWinKey('keydown', 'f');
  assert.equal(state.camera.freecam, false);
  assert.equal(elements.get('freecamToggle').getAttribute('aria-pressed'), 'false');
  assert.equal(elements.get('zoomRange').hidden, false);
  assert.equal(elements.get('freecamBadge').hidden, true);
}

console.log('All camera and rig tests passed!');
