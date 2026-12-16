const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.resolve(__dirname, '..', '..');
const html = fs.readFileSync(path.join(root, 'skeleton_fit.html'), 'utf8');
const order = [...html.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : stub()), apply: () => stub(), construct: () => stub() });
const sandbox = { console, performance, Float32Array, Math, JSON, Date, Map, Set, Object, Array, Number, String, Boolean, Error, Symbol, Promise, setTimeout, clearTimeout, queueMicrotask, structuredClone, URL, Blob: function () {}, fetch: async () => ({ ok: false }) };
sandbox.window = sandbox; sandbox.globalThis = sandbox;
const ctx = vm.createContext(sandbox);
const mods = {};
for (const f of order.filter(f => f !== 'skeleton_fit.js')) {
  vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
}
const names = vm.runInContext(`Object.fromEntries(Object.getOwnPropertyNames(globalThis).filter(n => /^SkeletonFit/.test(n)).map(n => [n, Object.keys(globalThis[n])]))`, ctx);
const globalsList = vm.runInContext(`[${order.filter(f => f !== 'skeleton_fit.js').map(f => { const src = fs.readFileSync(path.join(root, f), 'utf8'); const m = src.match(/^(?:const |window\.)(SkeletonFit\w+) = /m); return m ? `['${m[1]}', typeof ${m[1]} === 'undefined' ? null : Object.keys(${m[1]})]` : 'null'; }).join(',')}]`, ctx).filter(Boolean);
const exportsOf = Object.fromEntries(globalsList);
let bad = 0;
for (const f of order) {
  const src = fs.readFileSync(path.join(root, f), 'utf8');
  for (const m of src.matchAll(/\b(SkeletonFit\w+)\.(\w+)/g)) {
    const ex = exportsOf[m[1]];
    if (!ex) { console.log('unknown module', m[1], 'in', f); bad++; continue; }
    if (!ex.includes(m[2])) { console.log('MISSING', `${m[1]}.${m[2]}`, 'in', f); bad++; }
  }
  for (const m of src.matchAll(/const \{([^}]+)\} = (SkeletonFit\w+);/g)) {
    const ex = exportsOf[m[2]];
    if (!ex) { console.log('unknown module (destructured)', m[2], 'in', f); bad++; continue; }
    for (const raw of m[1].split(',')) { const name = raw.trim().split(':')[0].trim(); if (name && !ex.includes(name)) { console.log('MISSING destructured', `${m[2]}.${name}`, 'in', f); bad++; } }
  }
  for (const m of src.matchAll(/\b(P|J|R)\.(\w+)\b/g)) {
    const alias = { P: 'SkeletonFitPose', J: 'SkeletonFitJoints' }[m[1]];
    if (!alias) continue;
    if (!new RegExp(`\\b${m[1]} = ${alias}\\b`).test(src) && !new RegExp(`const P = SkeletonFitPose, J = SkeletonFitJoints`).test(src)) continue;
    if (!exportsOf[alias].includes(m[2])) { console.log('MISSING alias', `${m[1]}.${m[2]}`, 'in', f); bad++; }
  }
}
console.log('modules', Object.keys(exportsOf).length, 'bad refs', bad);
const sources = Object.fromEntries(order.map(f => [f, fs.readFileSync(path.join(root, f), 'utf8')]));
const body = src => { const at = src.lastIndexOf('\n  return {'); return at < 0 ? src : src.slice(0, at); };
const declared = Object.fromEntries(order.map(f => { const m = sources[f].match(/^(?:const |window\.)(SkeletonFit\w+) = /m); return [f, m ? m[1] : null]; }));
const aliasOf = (src, mod) => [...src.matchAll(new RegExp(`\\b(\\w+) = ${mod}\\b`, 'g'))].map(m => m[1]);
let unused = 0;
for (const [f, mod] of Object.entries(declared)) {
  if (!mod || !exportsOf[mod]) continue;
  const dead = [], inner = [];
  for (const key of exportsOf[mod]) {
    let outside = false;
    for (const g of order) {
      if (g === f) continue;
      const src = sources[g], names = [mod, ...aliasOf(src, mod)];
      if (names.some(n => new RegExp(`\\b${n}\\.${key}\\b`).test(src))) { outside = true; break; }
      const pick = [...src.matchAll(new RegExp(`const \\{([^}]+)\\} = ${mod}\\b`, 'g'))].some(m => m[1].split(',').some(raw => raw.trim().split(':')[0].trim() === key));
      if (pick) { outside = true; break; }
    }
    if (outside) continue;
    const own = (body(sources[f]).match(new RegExp(`\\b${key}\\b`, 'g')) || []).length;
    (own > 1 ? inner : dead).push(key);
  }
  if (dead.length || inner.length) console.log(`${mod}: exported, used in no other file: ${inner.concat(dead).join(', ')}; of these not used in its own file either: ${dead.join(', ') || '-'}`);
  unused += dead.length;
}
console.log('exports that nothing uses', unused);
