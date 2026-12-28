'use strict';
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
module.exports = { minimalObj, minimalJson };
