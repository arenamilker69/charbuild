'use strict';
// Headless viewer smoke test with the real source OBJs and an in-memory WebGL/DOM.
// No browser automation package is required; this tests the data/UI wiring.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

function element() {
  return {
    value: '', checked: false, disabled: false, clientWidth: 800, clientHeight: 600,
    options: [], listeners: {}, style: {},
    addEventListener(name, handler) { this.listeners[name] = handler; },
    replaceChildren(...items) { this.options = items; },
    append() {}, click() {}, setPointerCapture() {},
    getBoundingClientRect() { return { left: 0, top: 0, width: 800, height: 600 }; },
    getContext() { return gl; },
    set innerHTML(value) { this._html = value; }, get innerHTML() { return this._html; }
  };
}
const gl = new Proxy({
  VERTEX_SHADER: 1, FRAGMENT_SHADER: 2, ARRAY_BUFFER: 3, STATIC_DRAW: 4,
  COMPILE_STATUS: 5, LINK_STATUS: 6, FLOAT: 7, COLOR_BUFFER_BIT: 8, DEPTH_BUFFER_BIT: 16,
  TRIANGLES: 9, LINES: 10, POINTS: 11, DEPTH_TEST: 12, CULL_FACE: 13, UNPACK_ALIGNMENT: 14,
  createShader: () => ({}), createProgram: () => ({}), createBuffer: () => ({}),
  getShaderParameter: () => true, getProgramParameter: () => true,
  getAttribLocation: () => 0, getUniformLocation: () => ({}),
}, { get(obj, key) { return obj[key] ?? (() => {}); } });

// Read actual IDs from markup to catch missing editor elements.
const html = fs.readFileSync(path.join(__dirname, 'skeleton_fit.html'), 'utf8');
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
const elements = Object.fromEntries(ids.map(id => [id, element()]));
const storage = new Map();
const context = vm.createContext({
  console, Float32Array, Blob, setTimeout,
  Option: function Option(text, value) { this.text = text; this.value = value; },
  URL: { createObjectURL: () => 'blob:test', revokeObjectURL() {} },
  localStorage: { setItem: (key, value) => storage.set(key, value), getItem: key => storage.get(key) || null },
  window: { devicePixelRatio: 1, addEventListener() {} },
  document: { getElementById: id => elements[id] || null, createElement: element },
  fetch: async name => ({ ok: true, text: async () => fs.readFileSync(path.join(__dirname, name), 'utf8'), json: async () => JSON.parse(fs.readFileSync(path.join(__dirname, name), 'utf8')) })
});
for (const name of ['skeleton_fit_geometry.js', 'skeleton_fit_bones.js', 'skeleton_fit.js']) {
  let code = fs.readFileSync(path.join(__dirname, name), 'utf8');
  if (name === 'skeleton_fit.js') code = code.replace(/start\(\);\s*$/, '');
  vm.runInContext(code, context, { filename: name });
}
const evaluate = code => vm.runInContext(code, context);

test('real skeleton boots, mirrors bone edits, exports posed geometry, and restores scene', { timeout: 120000 }, async () => {
  await evaluate('start()');
  assert.equal(evaluate('bodies.length'), 1);
  assert.equal(elements.headerStatus.textContent.includes('failed'), false);
  assert.equal(evaluate('bodies[0].meshes.length'), 178);
  elements.boneSelect.value = 'Femur_L';
  elements.boneSelect.listeners.change();
  elements.boneTX.value = '0.05'; elements.boneRY.value = '12';
  elements.boneTX.listeners.change();
  assert.equal(evaluate('bodies[0].boneTransforms.Femur_R.translation[0]'), -.05);
  assert.equal(evaluate('bodies[0].boneTransforms.Femur_R.rotation[1]'), -12);
  const vertex = evaluate("bodies[0].namedObjects.get('Femur_L').vertices[0]");
  const posed = evaluate("posedBonePoint(bodies[0].namedObjects.get('Femur_L').vertices[0], bodies[0], 'Femur_L')");
  assert.notDeepEqual(Array.from(posed), Array.from(vertex));
  const exportText = evaluate('serializeOBJ(bodies[0].meshes, bodies[0])');
  const femur = exportText.split('o Femur_L\n')[1].split('v ')[1].split('\n')[0];
  assert.equal(femur, posed.map(n => n.toFixed(10)).join(' '));
  elements.saveScene.listeners.click();
  assert.ok(storage.size);
  elements.resetBone.listeners.click();
  assert.equal(evaluate('bodies[0].boneTransforms.Femur_L.translation[0]'), 0);
  await elements.restoreScene.listeners.click();
  assert.equal(evaluate('bodies[0].boneTransforms.Femur_L.translation[0]'), .05);
  assert.equal(evaluate('bodies[0].boneTransforms.Femur_R.rotation[1]'), -12);
  const count = evaluate('bodies.length');
  await assert.rejects(evaluate('loadScene({ version: 99, bodies: [], selectedIndex: -1 })'), /scene/);
  assert.equal(evaluate('bodies.length'), count);
});
