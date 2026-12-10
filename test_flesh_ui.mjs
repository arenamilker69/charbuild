import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync('skeleton_fit.html', 'utf8');
const scriptSrcs = [...html.matchAll(/<script\s+src="([^"]+)">/g)].map(m => m[1]);
assert.deepEqual(scriptSrcs, [
  'skeleton_fit_geometry.js', 'skeleton_fit_bones.js', 'skeleton_fit_templates.js',
  'skeleton_fit_camera.js', 'skeleton_fit_rig.js', 'skeleton_fit_flesh.js', 'skeleton_fit_statues.js',
  'skeleton_fit_gl.js', 'skeleton_fit_scene.js', 'skeleton_fit_flesh_ui.js', 'skeleton_fit_flesh_session.js', 'skeleton_fit.js'
]);
assert.ok(!/id="viewHelp"/.test(html), 'controls strip must be gone');
assert.ok(!/id="boneT[XYZ]"/.test(html), 'no-op bone fields must be gone');
assert.ok(!/id="saveScene"|id="restoreScene"|id="writeRepoFiles"|id="loadSkeletonFiles"/.test(html), 'dead buttons must be gone');
assert.ok(/id="fleshToggle"/.test(html), 'flesh button present');

class FakeEl {
  constructor(id = '', tag = 'DIV', doc = null) {
    this.id = id; this.tagName = tag; this.doc = doc;
    this.type = tag === 'INPUT' ? 'text' : '';
    this.value = ''; this.checked = false; this.hidden = false; this.disabled = false;
    this.style = {}; this.className = ''; this._text = ''; this.children = []; this.parent = null;
    this.dataset = {}; this._attrs = new Map(); this._listeners = new Map(); this.options = [];
    this.clientWidth = 960; this.clientHeight = 720;
  }
  get textContent() { return this._text; }
  set textContent(v) { this._text = String(v); this.children = []; }
  get innerHTML() { return this._text; }
  set innerHTML(v) { this._text = String(v); this.children = []; }
  setAttribute(k, v) { this._attrs.set(k, String(v)); }
  getAttribute(k) { return this._attrs.has(k) ? this._attrs.get(k) : null; }
  append(...nodes) { for (const n of nodes) { n.parent = this; this.children.push(n); } }
  appendChild(n) { this.append(n); return n; }
  replaceChildren(...nodes) { this.children = []; this.append(...nodes); }
  addEventListener(t, fn) { if (!this._listeners.has(t)) this._listeners.set(t, []); this._listeners.get(t).push(fn); }
  dispatchEvent(ev) { ev.target = ev.target || this; for (const fn of this._listeners.get(ev.type) || []) fn(ev); }
  click() { this.dispatchEvent({ type: 'click', target: this, shiftKey: false, preventDefault() {} }); }
  focus() {}
  setPointerCapture() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: 960, height: 720 }; }
}

const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
const elements = new Map(ids.map(id => [id, new FakeEl(id, id === 'view' ? 'CANVAS' : 'DIV')]));
for (const [id, el] of elements) el.doc = null;
elements.get('spawnSex').value = 'male';
elements.get('spawnHeight').value = '1.72';
elements.get('jointSelect').value = 'neck';
elements.get('reachLimb').value = 'handL';
elements.get('reachTarget').value = 'head';
elements.get('reachTolerance').value = '0.10';
elements.get('posePreset').value = 'sitting';
elements.get('showJoints').checked = false;

const bodyEl = new FakeEl('body', 'BODY');
const headEl = new FakeEl('head', 'HEAD');
const documentListeners = new Map();
const document = {
  hidden: false,
  body: bodyEl,
  head: headEl,
  getElementById: id => elements.get(id) || null,
  createElement: tag => new FakeEl('', tag.toUpperCase()),
  querySelectorAll: () => [],
  addEventListener(t, fn) { if (!documentListeners.has(t)) documentListeners.set(t, []); documentListeners.get(t).push(fn); }
};

const mockGL = new Proxy({}, {
  get(target, key) {
    if (key in target) return target[key];
    if (['VERTEX_SHADER', 'FRAGMENT_SHADER', 'COMPILE_STATUS', 'LINK_STATUS', 'ARRAY_BUFFER', 'STATIC_DRAW',
      'DYNAMIC_DRAW', 'DEPTH_TEST', 'CULL_FACE', 'UNPACK_ALIGNMENT', 'COLOR_BUFFER_BIT', 'DEPTH_BUFFER_BIT',
      'FLOAT', 'LINES', 'TRIANGLES', 'POINTS', 'BLEND', 'SRC_ALPHA', 'ONE_MINUS_SRC_ALPHA'].includes(key)) return 1;
    if (key === 'getShaderParameter' || key === 'getProgramParameter') return () => true;
    if (key === 'createShader' || key === 'createProgram' || key === 'createBuffer') return () => ({});
    if (key === 'getAttribLocation') return () => 0;
    if (key === 'getUniformLocation') return () => ({});
    return () => {};
  }
});
elements.get('view').getContext = () => mockGL;

const rafQueue = new Map();
let nextRaf = 1;
const store = new Map();
const winListeners = new Map();
const posts = [];
const fetchCalls = [];
const fetchFn = async (url, options = {}) => {
  fetchCalls.push(url);
  if (options.method === 'POST') { posts.push({ url, body: options.body }); return { ok: true, json: async () => ({ ok: true }) }; }
  if (url === 'api/skeleton-files') return { ok: true, json: async () => ({ writable: false }) };
  if (url === 'api/flesh') return { ok: true, json: async () => ({ flesh: null }) };
  if (url === '/api/user-statues' || url === 'api/user-statues') return { ok: true, json: async () => [{ key: 'user_test', file: 'test.obj', label: 'Test Scan', culture: 'custom', era: 'user upload', gender: 'unknown' }] };
  if (url === 'statues/test.obj') return { ok: true, text: async () => 'o TestScan\nv 0 0 0\nv 1 0 0\nv 0 2 0\nf 1 2 3\n' };
  return { ok: true, text: async () => fs.readFileSync(url, 'utf8'), json: async () => JSON.parse(fs.readFileSync(url, 'utf8')) };
};

const sandbox = {
  window: null, console, Math, Map, Set, Array, Object, Number, String, Boolean, Error, Promise, JSON,
  Float32Array, Date, setTimeout, clearTimeout, document,
  Element: class {}, Option: function (text, value) { return { text, value }; },
  Blob: class {}, URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} },
  localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) },
  performance: { now: () => 100 },
  requestAnimationFrame: cb => { const id = nextRaf++; rafQueue.set(id, cb); return id; },
  cancelAnimationFrame: id => rafQueue.delete(id),
  fetch: fetchFn,
  addEventListener(t, fn) { if (!winListeners.has(t)) winListeners.set(t, []); winListeners.get(t).push(fn); }
};
const ctx = vm.createContext(sandbox);
ctx.window = ctx;
for (const file of scriptSrcs) vm.runInContext(fs.readFileSync(file, 'utf8'), ctx, { filename: file });

await new Promise(resolve => setTimeout(resolve, 300));
const state = () => vm.runInContext('({ bodies, fleshStores: fleshSession.stores, selectedId, fleshUI })', ctx);
assert.equal(state().bodies.length, 1, 'a starter body spawned');

const fireKey = (key, extra = {}) => {
  const ev = { type: 'keydown', key, code: extra.code || key, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, repeat: false, target: elements.get('view'), preventDefault() {} };
  for (const fn of winListeners.get('keydown') || []) fn(ev);
};
const overlay = () => bodyEl.children.find(node => node.id === 'fleshOverlay');
const cardNode = () => overlay()?.children[0];
const flatten = node => [node, ...(node.children || []).flatMap(flatten)];
const button = id => cardNode() ? flatten(cardNode()).find(node => node.id === id) : undefined;

fireKey('escape');
fireKey('b');
assert.ok(overlay() && !overlay().hidden, 'B opens the flesh panel');
assert.equal(elements.get('fleshToggle').getAttribute('aria-pressed'), null);
elements.get('fleshToggle').click();
assert.equal(overlay().hidden, true, 'the toolbar button closes it too');
elements.get('fleshToggle').click();
assert.equal(overlay().hidden, false);

const setBone = name => { elements.get('boneSelect').value = name; elements.get('boneSelect').dispatchEvent({ type: 'change', target: elements.get('boneSelect') }); };
setBone('Humerus_L');
let add = button('fleshAdd');
assert.ok(add, 'add button exists');
add.click();
let stores = state().fleshStores;
assert.equal(stores.male.points.length, 2, 'mirrored pair added');
assert.equal(stores.male.points[1].bone, 'Humerus_R');
await new Promise(resolve => setTimeout(resolve, 550));
assert.ok(posts.length >= 1 && posts[0].url === 'api/flesh', 'flesh persists to the server');
assert.equal(JSON.parse(posts[posts.length - 1].body).flesh.male.points.length, 2, 'posted payload holds the flesh');

const ids2 = stores.male.points.map(p => p.id);
const listNode = cardNode().children.find(node => node.className === 'flesh-list');
const rowOf = id => listNode.children.find(row => row.children[1]?.children?.[0]?.textContent?.trim() === `P${id}`);
const selectIds = list => {
  list.forEach((id, i) => rowOf(id).dispatchEvent({ type: 'click', target: rowOf(id), shiftKey: i > 0 }));
};
// three points to build a membrane
setBone('Humerus_L');
button('fleshAdd').click();
stores = state().fleshStores;
assert.equal(stores.male.points.length, 4);
const [p1, p2, p3, p4] = stores.male.points.map(p => p.id);
selectIds([p1, p3]);
let connect = button('fleshConnect');
assert.equal(connect.disabled, false);
connect.click();
stores = state().fleshStores;
assert.equal(stores.male.edges.length, 2, 'line plus its mirror');
selectIds([p1, p3, p4]);
button('fleshConnect').click();
stores = state().fleshStores;
assert.equal(stores.male.edges.length, 5, 'five links: one left triangle plus its mirrored edges');
const fleshModule = vm.runInContext('SkeletonFitFlesh', ctx);
assert.equal(fleshModule.trianglesFor(stores.male).length, 2);

// nudge the selected point
const targetId = p4;
const twinId = stores.male.points.find(p => p.id === targetId).pair;
const grid = cardNode().children.find(node => node.className === 'flesh-grid3');
const inputX = grid.children[0].children[1];
inputX.value = '0.5';
inputX.dispatchEvent({ type: 'change', target: inputX });
stores = state().fleshStores;
assert.equal(stores.male.points.find(p => p.id === targetId).local[0], 0.5, 'panel nudges the selected point');
assert.equal(stores.male.points.find(p => p.id === twinId).local[0], -0.5, 'mirrored twin follows');

// undo the joint pose sanity: deleting the pair removes both
selectIds([p1]);
button('fleshDelete').click();
stores = state().fleshStores;
assert.equal(stores.male.points.length, 2, 'pair deleted together');

// scene export carries flesh
const sceneJson = vm.runInContext('SkeletonFitScene.sceneData(bodies, selectedId, sourceCache, SkeletonFitFlesh.serialize(fleshSession.stores))', ctx);
assert.equal(sceneJson.flesh.male.points.length, 2);

// persistence survives reload: reload from localStorage-backed api/flesh
assert.ok(store.get('skeleton-studio-flesh-v1'), 'flesh cached in local storage');

// clicking the mesh in the view drops a point exactly where the ray hit it
{
  const view = elements.get('view');
  const fleshUi = vm.runInContext('fleshUI', ctx);
  fleshUi.setOpen(true);
  view.dispatchEvent({ type: 'pointerdown', button: 0, clientX: 480, clientY: 360, shiftKey: false, pointerId: 1, preventDefault() {} });
  view.dispatchEvent({ type: 'pointermove', clientX: 480, clientY: 360 });
  view.dispatchEvent({ type: 'pointerup', button: 0, clientX: 480, clientY: 360 });
  const after = state().fleshStores.male.points.length;
  assert.ok(after > 2, `canvas click added flesh points (now ${after})`);
  const latest = state().fleshStores.male.points[after - 1];
  assert.ok(Math.abs(latest.local[0]) <= 4 && Math.abs(latest.local[1]) <= 4 && Math.abs(latest.local[2]) <= 4);
}

// gender stores stay separate
{
  const fleshUi = vm.runInContext('fleshUI', ctx);
  const maleBefore = state().fleshStores.male.points.length;
  fleshUi.addPointAt([0.1, 0.1, 0.1], 'Head');
  assert.equal(state().fleshStores.male.points.length, maleBefore + 1, 'points land in the selected body\'s store');
  assert.equal(state().fleshStores.female.points.length, 0, 'female store untouched');
  elements.get('spawnSex').value = 'female';
  elements.get('spawnHeight').value = '1.60';
  elements.get('spawnBody').dispatchEvent({ type: 'click' });
  await new Promise(resolve => setTimeout(resolve, 300));
  assert.equal(state().bodies.length, 2);
  const female = state().bodies.find(body => body.sex === 'female');
  assert.ok(female, 'female body spawned');
  fleshUi.addPointAt([0.2, 0.2, 0.2], 'Head');
  assert.equal(state().fleshStores.female.points.length, 1, 'female point (midline bone) goes to the female store');
  assert.equal(state().fleshStores.male.points.length, maleBefore + 1, 'male store untouched by female body');
}
// statue module integration: spawn, transform and remove a scan
{
  const statuesModule = vm.runInContext('SkeletonFitStatues', ctx);
  await statuesModule.loadIndex();
  await statuesModule.loadIndex();
  await statuesModule.add('user_test');
  assert.equal(statuesModule.get().length, 1, 'statue spawned');
  const statue = statuesModule.get()[0];
  assert.ok(statue.scaleX > 0 && statue.meshBounds, 'statue scaled and measured');
  elements.get('statueWorldX').value = '2.5';
  elements.get('statueWorldX').dispatchEvent({ type: 'change' });
  assert.equal(statuesModule.get()[0].worldX, 2.5, 'world X control works');
  elements.get('statueUniformScale').checked = true;
  elements.get('statueUniformScale').dispatchEvent({ type: 'change' });
  elements.get('statueScaleX').value = '2';
  elements.get('statueScaleX').dispatchEvent({ type: 'change' });
  assert.equal(statuesModule.get()[0].scaleY, 2, 'uniform scale mirrors X to Y');
  elements.get('removeStatue').dispatchEvent({ type: 'click' });
  assert.equal(statuesModule.get().length, 0, 'statue removed');
}
console.log('Flesh popup end-to-end runtime test passed!');
