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
    this.style = {}; this.className = ''; this._text = ''; this._kids = []; this.parent = null;
    this.dataset = {}; this._attrs = new Map(); this._listeners = new Map(); this.options = [];
    this.clientWidth = 960; this.clientHeight = 720;
  }
  get children() {
    const kids = this._kids;
    const coll = { length: kids.length, item: i => kids[i] ?? null, [Symbol.iterator]: () => kids[Symbol.iterator]() };
    kids.forEach((kid, i) => { coll[i] = kid; });
    return coll;
  }
  get textContent() { return this._text; }
  set textContent(v) { this._text = String(v); this._kids = []; }
  get innerHTML() { return this._text; }
  set innerHTML(v) { this._text = String(v); this._kids = []; }
  setAttribute(k, v) { this._attrs.set(k, String(v)); }
  getAttribute(k) { return this._attrs.has(k) ? this._attrs.get(k) : null; }
  append(...nodes) { for (const n of nodes) { n.parent = this; this._kids.push(n); } }
  appendChild(n) { this.append(n); return n; }
  replaceChildren(...nodes) { this._kids = []; this.append(...nodes); }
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
const kids = node => [...node.children];
const overlay = () => kids(bodyEl).find(node => node.id === 'fleshOverlay');
const cardNode = () => kids(overlay())[0];
const flatten = node => [node, ...kids(node).flatMap(flatten)];
const button = id => cardNode() ? flatten(cardNode()).find(node => node.id === id) : undefined;

fireKey('b');
assert.ok(overlay() && !overlay().hidden, 'B opens the flesh panel');
fireKey('escape');
assert.equal(overlay().hidden, false, 'escape is not bound to anything');
assert.equal(elements.get('fleshToggle').getAttribute('aria-pressed'), null);
elements.get('fleshToggle').click();
assert.equal(overlay().hidden, true, 'the toolbar button closes it too');
elements.get('fleshToggle').click();
assert.equal(overlay().hidden, false);

const setBone = name => { elements.get('boneSelect').value = name; elements.get('boneSelect').dispatchEvent({ type: 'change', target: elements.get('boneSelect') }); };
setBone('Humerus_L');
let add = button('fleshAdd');
assert.ok(add, 'add button exists');
const mirrorBox = () => flatten(cardNode()).find(node => node.type === 'checkbox');
assert.equal(mirrorBox().checked, false, 'mirror is opt-in');

// one press = one point, on the bone that is selected
add.click();
let stores = state().fleshStores;
assert.equal(stores.male.points.length, 1, 'one press adds exactly one point, no mirror');
assert.equal(stores.male.points[0].bone, 'Humerus_L', 'the point lands on the selected bone');
await new Promise(resolve => setTimeout(resolve, 550));
assert.ok(posts.length >= 1 && posts[0].url === 'api/flesh', 'flesh persists to the server');
assert.equal(JSON.parse(posts[posts.length - 1].body).flesh.male.points.length, 1, 'posted payload holds the flesh');

// turning mirror on gives the pair on the other bone
mirrorBox().checked = true;
add.click();
stores = state().fleshStores;
assert.equal(stores.male.points.length, 3, 'mirrored press adds the twin too');
assert.equal(stores.male.points[2].bone, 'Humerus_R', 'the twin is mirrored onto the right bone');

const listNode = () => kids(cardNode()).find(node => node.className === 'flesh-list');
const rowOf = id => kids(listNode()).find(row => kids(row)[1]?.children?.[0]?.textContent?.trim() === `P${id}`);
const selectIds = list => {
  list.forEach((id, i) => rowOf(id).dispatchEvent({ type: 'click', target: rowOf(id), shiftKey: i > 0 }));
};

// drop the lone unmirrored point so the rest are clean pairs
selectIds([1]);
button('fleshDelete').click();
stores = state().fleshStores;
assert.equal(stores.male.points.length, 2, 'only the mirrored pair is left');

// two more mirrored pairs on the same bone
setBone('Humerus_L');
button('fleshAdd').click();
button('fleshAdd').click();
stores = state().fleshStores;
assert.equal(stores.male.points.length, 6, 'three mirrored pairs');
assert.equal(stores.male.points.map(p => p.bone).join(','),
  'Humerus_L,Humerus_R,Humerus_L,Humerus_R,Humerus_L,Humerus_R');

// two points -> a line that mirrors to the other side
selectIds([2, 4]);
assert.equal(button('fleshConnect').disabled, false);
button('fleshConnect').click();
stores = state().fleshStores;
assert.equal(stores.male.edges.length, 2, 'line plus its mirror');

// three points -> a triangle that mirrors to the other side
selectIds([2, 4, 6]);
button('fleshConnect').click();
stores = state().fleshStores;
assert.equal(stores.male.edges.length, 6, 'two mirrored triangles');
const fleshModule = vm.runInContext('SkeletonFitFlesh', ctx);
assert.equal(fleshModule.trianglesFor(stores.male).length, 2);

// nudge the selected point
selectIds([4]);
const targetId = 4;
const twinId = stores.male.points.find(p => p.id === targetId).pair;
const grid = () => kids(cardNode()).find(node => node.className === 'flesh-grid3');
const inputX = kids(kids(grid())[0])[1];
assert.ok(inputX.value !== '', 'the X field is filled in for the selected point');
inputX.value = '0.5';
inputX.dispatchEvent({ type: 'change', target: inputX });
stores = state().fleshStores;
assert.equal(stores.male.points.find(p => p.id === targetId).local[0], 0.5, 'panel nudges the selected point');
assert.equal(stores.male.points.find(p => p.id === twinId).local[0], -0.5, 'mirrored twin follows');

// deleting a selection removes its mirrored twin too
selectIds([2]);
button('fleshDelete').click();
stores = state().fleshStores;
assert.equal(stores.male.points.length, 4, 'the pair was deleted together');

// scene export carries flesh
const sceneJson = vm.runInContext('SkeletonFitScene.sceneData(bodies, selectedId, sourceCache, SkeletonFitFlesh.serialize(fleshSession.stores))', ctx);
assert.equal(sceneJson.flesh.male.points.length, 4);

// persistence survives reload: reload from localStorage-backed api/flesh
assert.ok(store.get('skeleton-studio-flesh-v1'), 'flesh cached in local storage');

// clicking a mesh in the view picks that bone; it must not insert flesh by itself
{
  const view = elements.get('view');
  const fleshUi = vm.runInContext('fleshUI', ctx);
  fleshUi.setOpen(true);
  const before = state().fleshStores.male.points.length;
  view.dispatchEvent({ type: 'pointerdown', button: 0, clientX: 480, clientY: 360, shiftKey: false, pointerId: 1, preventDefault() {} });
  view.dispatchEvent({ type: 'pointermove', clientX: 480, clientY: 360 });
  view.dispatchEvent({ type: 'pointerup', button: 0, clientX: 480, clientY: 360 });
  assert.equal(state().fleshStores.male.points.length, before, 'a view click does not add a point');
  assert.ok(fleshUi.activeBone(), 'the clicked bone became the active bone');
}

// the XYZ fields must show the selected point's offsets
{
  const fleshUi = vm.runInContext('fleshUI', ctx);
  const stores2 = state().fleshStores;
  const first = stores2.male.points[0];
  fleshUi.setOpen(true);
  vm.runInContext(`fleshUI.selectPoint(${first.id})`, ctx);
  for (const axis of ['X', 'Y', 'Z']) {
    const field = flatten(cardNode()).find(node => node.id === `fleshLocal${axis}`);
    assert.ok(field && field.value !== '', `the ${axis} field is filled in`);
  }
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
