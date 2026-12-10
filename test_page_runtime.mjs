import fs from 'node:fs';
import vm from 'node:vm';
// minimal DOM built from the real HTML so every getElementById the app uses exists
class El {
  constructor(tag, id = '') {
    this.tagName = tag.toUpperCase(); this.id = id; this._kids = []; this.parent = null;
    this.style = {}; this.dataset = {}; this._attrs = new Map(); this._l = new Map();
    this.value = ''; this.checked = false; this.hidden = false; this.disabled = false;
    this.textContent = ''; this.innerHTML = ''; this.options = []; this.className = '';
    this.clientWidth = 1200; this.clientHeight = 800; this.type = '';
  }
  setAttribute(k, v) { this._attrs.set(k, String(v)); }
  getAttribute(k) { return this._attrs.get(k) ?? null; }
  // real browsers hand back an HTMLCollection here, which has no array methods
  get children() {
    const kids = this._kids;
    const coll = { length: kids.length, item: i => kids[i] ?? null, [Symbol.iterator]: () => kids[Symbol.iterator]() };
    kids.forEach((kid, i) => { coll[i] = kid; });
    return coll;
  }
  append(...n) { n.forEach(c => { c.parent = this; this._kids.push(c); }); }
  appendChild(n) { this.append(n); return n; }
  replaceChildren(...n) { this._kids = []; this.append(...n); }
  addEventListener(t, fn) { if (!this._l.has(t)) this._l.set(t, []); this._l.get(t).push(fn); }
  dispatchEvent(e) { e.target = e.target || this; for (const fn of this._l.get(e.type) || []) fn(e); }
  click() { this.dispatchEvent({ type: 'click', preventDefault() {} }); }
  focus() {} setPointerCapture() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: 1200, height: 800 }; }
  querySelectorAll() { return []; }
}
const html = fs.readFileSync('skeleton_fit.html', 'utf8');
const body = new El('body');
const head = new El('head');
const registry = new Map();
for (const m of html.matchAll(/<(\w+)([^>]*)>/g)) {
  const idMatch = /id="([^"]+)"/.exec(m[2]);
  if (!idMatch) continue;
  const el = new El(m[1], idMatch[1]);
  const tag = /^<(\w+)/.exec(m[0])[1];
  if (tag === 'input') { el.type = (/type="([^"]+)"/.exec(m[2]) || [])[1] || 'text'; if (/checked/.test(m[2])) el.checked = true; }
  registry.set(idMatch[1], el);
  body.append(el);
}
registry.get('view').getContext = () => new Proxy({}, { get: (t, k) => {
  if (k === 'getShaderParameter' || k === 'getProgramParameter') return () => true;
  if (k === 'createShader' || k === 'createProgram' || k === 'createBuffer') return () => ({});
  if (k === 'getAttribLocation') return () => 0;
  if (k === 'getUniformLocation') return () => ({});
  return typeof k === 'string' && k === k.toUpperCase() ? 1 : () => {};
} });
const document = {
  hidden: false, body, head,
  getElementById: id => registry.get(id) || null,
  createElement: t => new El(t),
  addEventListener() {},
  querySelectorAll: () => []
};
const errors = [];
const local = new Map();
const sandbox = {
  document, console: { log: () => {}, warn: () => {}, error: (...a) => errors.push(a.join(' ')) },
  Math, Map, Set, Array, Object, Number, String, Boolean, Error, Promise, JSON, Float32Array, Date,
  setTimeout, clearTimeout, Option: function (t, v) { return { text: t, value: v }; },
  Blob: class {}, URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} },
  localStorage: { getItem: k => local.get(k) ?? null, setItem: (k, v) => local.set(k, String(v)) },
  performance: { now: () => 0 }, requestAnimationFrame: () => 1, cancelAnimationFrame() {},
  Element: class {},
  fetch: async (url) => {
    if (url === '/api/user-statues' || url === 'api/user-statues') return { ok: true, json: async () => [] };
    if (url === 'api/flesh') return { ok: true, json: async () => ({ flesh: null }) };
    if (url === 'api/skeleton-files') return { ok: true, json: async () => ({ writable: true }) };
    if (url.startsWith('statues/')) return { ok: true, text: async () => '' };
    if (String(url).includes('skeleton')) return { ok: true, text: async () => fs.readFileSync(url, 'utf8'), json: async () => JSON.parse(fs.readFileSync(url, 'utf8')) };
    if (String(url).startsWith('standard_blue')) return { ok: true, text: async () => fs.readFileSync(url, 'utf8'), json: async () => JSON.parse(fs.readFileSync(url, 'utf8')) };
    return { ok: true, text: async () => 'o X\nv 0 0 0\nv 1 1 1\nv 2 0 0\nf 1 2 3\n' };
  },
  addEventListener(t, fn) { if (t === 'keydown') (sandbox.__keys ||= []).push(fn); }
};
const ctx = vm.createContext(sandbox); ctx.window = ctx;
const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
for (const f of scripts) vm.runInContext(fs.readFileSync(f, 'utf8'), ctx, { filename: f });
await new Promise(r => setTimeout(r, 900));
const state = vm.runInContext('({ bodies: bodies.length, hasFlesh: !!fleshSession, stat: !!statues })', ctx);
console.log('page state:', JSON.stringify(state));
// open flesh popup via button
const fail = msg => { console.error('FAIL:', msg); process.exit(1); };
if (!state.hasFlesh || !state.stat) fail('modules missing: ' + JSON.stringify(state));
if (!state.bodies) fail('no body spawned on start');
registry.get('fleshToggle').click();
if (!vm.runInContext('fleshUI.isOpen()', ctx)) fail('flesh editor did not open');

// every button, then every input, must not throw
for (const id of registry.keys()) {
  const el = registry.get(id);
  if (el.tagName !== 'BUTTON') continue;
  try { el.click(); } catch (e) { fail(`click #${id}: ${e.message}`); }
}
// respawn after the click sweep (one of them removes the body)
registry.get('spawnSex').value = 'female';
registry.get('spawnHeight').value = '1.65';
registry.get('spawnBody').click();
await new Promise(r => setTimeout(r, 1200));
if (vm.runInContext('bodies.length', ctx) !== 1) fail('spawn after sweep failed');

for (const id of ['jointX', 'jointY', 'jointZ', 'worldX', 'worldYaw', 'worldTilt']) {
  const el = registry.get(id) || fail('missing #' + id);
  el.value = '12';
  try { el.dispatchEvent({ type: 'input' }); } catch (e) { fail(`input #${id}: ${e.message}`); }
}
for (const id of ['jointSelect', 'boneSelect', 'bodySex', 'posePreset', 'reachLimb', 'reachTarget']) {
  const el = registry.get(id);
  if (el) { try { el.dispatchEvent({ type: 'change' }); } catch (e) { fail(`change #${id}: ${e.message}`); } }
}
registry.get('bodyHeight').value = '1.85';
registry.get('bodyHeight').dispatchEvent({ type: 'change' });
await new Promise(r => setTimeout(r, 400));
const h = vm.runInContext('selectedBody() && selectedBody().height', ctx);
if (Math.abs(h - 1.85) > 1e-6) fail('height change did not apply: ' + h);
if (!vm.runInContext("$('targets').innerHTML.length", ctx)) fail('measurement table empty');
if (vm.runInContext('JSON.stringify(selectedBody().joints[Object.keys(selectedBody().joints)[0]])', ctx) !== '[12,12,12]') fail('joint edit not applied');
if (errors.length) fail('console errors: ' + errors.slice(0, 4).join(' | '));
console.log('Full page runtime test passed (DOM + stubbed WebGL: spawn, flesh popup, all controls, height, joints, measurement table).');
