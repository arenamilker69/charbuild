'use strict';

// Fitted-local per-mesh offsets. These are applied about each mesh's fitted
// bounding-box center BEFORE its articulated joint chain and world transform.
// The sagittal symmetry plane is X=0 (X right, Y up, Z forward).
const SkeletonFitBones = (() => {
  const zero = () => ({ translation: [0, 0, 0], rotation: [0, 0, 0] });
  const counterpart = name => /_[LR]$/.test(name) ? name.slice(0, -1) + (name.endsWith('L') ? 'R' : 'L') : null;
  const negate = n => n === 0 ? 0 : -n;
  const mirrored = value => ({
    translation: [negate(value.translation[0]), value.translation[1], value.translation[2]],
    // Reflection R=diag(-1,1,1): axial rotation vector transforms by -R.
    rotation: [value.rotation[0], negate(value.rotation[1]), negate(value.rotation[2])]
  });
  const clean = (value, names, symmetry) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid bone transform.');
    const result = {};
    for (const kind of ['translation', 'rotation']) {
      const v = value[kind];
      if (!Array.isArray(v) || v.length !== 3 || v.some(n => typeof n !== 'number' || !Number.isFinite(n))) throw new Error(`Invalid bone ${kind}.`);
      const limit = kind === 'translation' ? 1 : 180;
      if (v.some(n => Math.abs(n) > limit)) throw new Error(`Bone ${kind} is outside the editor limits.`);
      result[kind] = v.slice();
    }
    // Midline parts must remain on the sagittal plane in symmetry mode.
    if (symmetry && !counterpart(names)) {
      result.translation[0] = 0;
      result.rotation[1] = 0;
      result.rotation[2] = 0;
    }
    return result;
  };
  function transformPoint(point, center, value) {
    if (!value) return point;
    let [x, y, z] = point.map((n, i) => n - center[i]);
    const [rx, ry, rz] = value.rotation.map(n => n * Math.PI / 180);
    let c = Math.cos(rx), s = Math.sin(rx); [y, z] = [y * c - z * s, y * s + z * c];
    c = Math.cos(ry); s = Math.sin(ry); [x, z] = [x * c + z * s, -x * s + z * c];
    c = Math.cos(rz); s = Math.sin(rz); [x, y] = [x * c - y * s, x * s + y * c];
    return [x + center[0] + value.translation[0], y + center[1] + value.translation[1], z + center[2] + value.translation[2]];
  }
  function setTransform(transforms, name, value, names, symmetry) {
    if (!names.includes(name)) throw new Error(`Unknown bone: ${name}`);
    const next = clean(value, name, symmetry);
    transforms[name] = next;
    const other = counterpart(name);
    if (symmetry && other && names.includes(other)) transforms[other] = mirrored(next);
  }
  function rotMatrix(degrees) {
    const [rx, ry, rz] = degrees.map(n => n * Math.PI / 180);
    const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
    return [
      [cy * cz, cz * sx * sy - cx * sz, cx * cz * sy + sx * sz],
      [cy * sz, cx * cz + sx * sy * sz, cx * sy * sz - cz * sx],
      [-sy, cy * sx, cx * cy]
    ];
  }
  function composeRotation(firstDegrees, deltaDegrees) {
    const a = rotMatrix(firstDegrees), b = rotMatrix(deltaDegrees);
    const m = b.map(row => [0, 1, 2].map(col => row[0] * a[0][col] + row[1] * a[1][col] + row[2] * a[2][col]));
    const sy = Math.max(-1, Math.min(1, -m[2][0]));
    const ry = Math.asin(sy);
    const cy = Math.cos(ry);
    const rx = Math.abs(cy) > 1e-7 ? Math.atan2(m[2][1], m[2][2]) : Math.atan2(-m[1][2], m[1][1]);
    const rz = Math.abs(cy) > 1e-7 ? Math.atan2(m[1][0], m[0][0]) : 0;
    return [rx, ry, rz].map(rad => {
      const deg = rad * 180 / Math.PI;
      return Math.abs(deg) < 1e-12 ? 0 : Math.max(-180, Math.min(180, Number(deg.toFixed(6))));
    });
  }
  function enforceSymmetry(transforms, names, preferred) {
    const preferredSet = preferred instanceof Set ? preferred : preferred ? new Set([preferred]) : new Set();
    const visited = new Set();
    for (const name of names) {
      if (visited.has(name)) continue;
      const other = counterpart(name);
      if (other && names.includes(other)) {
        const source = preferredSet.has(name) && !preferredSet.has(other) ? name
          : preferredSet.has(other) && !preferredSet.has(name) ? other
          : preferredSet.has(name) ? name
          : Object.hasOwn(transforms, name) ? name : other;
        setTransform(transforms, source, transforms[source] || zero(), names, true);
        visited.add(name); visited.add(other);
      } else {
        setTransform(transforms, name, transforms[name] || zero(), names, true);
        visited.add(name);
      }
    }
  }
  function validateScene(scene, namesBySex, jointNames) {
    if (!scene || (scene.version !== 2 && scene.version !== 3) || !Array.isArray(scene.bodies) || scene.bodies.length > 4 || !Number.isInteger(scene.selectedIndex)) throw new Error('Unsupported or invalid scene file.');
    if (scene.selectedIndex < -1 || scene.selectedIndex >= scene.bodies.length || (scene.bodies.length && scene.selectedIndex === -1)) throw new Error('Invalid selected body.');
    const templates = {};
    if (scene.templates !== undefined) {
      if (!scene.templates || typeof scene.templates !== 'object' || Array.isArray(scene.templates)) throw new Error('Invalid skeleton templates in scene.');
      for (const sex of Object.keys(namesBySex)) {
        const entry = scene.templates[sex];
        if (!entry) continue;
        if (typeof entry !== 'object' || Array.isArray(entry)) throw new Error(`Invalid ${sex} skeleton template.`);
        const sym = typeof entry.symmetry === 'boolean' ? entry.symmetry : true;
        if (!entry.bone_transforms || typeof entry.bone_transforms !== 'object' || Array.isArray(entry.bone_transforms)) throw new Error(`Invalid ${sex} template bones.`);
        const map = entry.bone_transforms;
        const names = namesBySex[sex];
        const out = {};
        for (const [name, value] of Object.entries(map)) {
          if (!names.includes(name)) throw new Error(`Unknown bone in ${sex} template: ${name}`);
          out[name] = clean(value, name, sym);
        }
        if (sym) enforceSymmetry(out, names);
        templates[sex] = { symmetry: sym, bone_transforms: out };
      }
    }
    return { version: scene.version, selectedIndex: scene.selectedIndex, templates: scene.templates !== undefined ? templates : null, bodies: scene.bodies.map(item => {
      if (!item || !namesBySex[item.sex] || typeof item.height !== 'number' || item.height < .5 || item.height > 2.5) throw new Error('Invalid body profile or height.');
      const world = item.world;
      if (!world || ['x', 'z', 'yaw', 'tilt'].some((key, i) => typeof world[key] !== 'number' || !Number.isFinite(world[key]) || Math.abs(world[key]) > [10, 10, 180, 90][i])) throw new Error('Invalid world transform.');
      if (typeof item.symmetry !== 'boolean' || !item.joints || typeof item.joints !== 'object' || !item.bones || typeof item.bones !== 'object' || Array.isArray(item.bones)) throw new Error('Invalid pose data.');
      const joints = {};
      for (const key of jointNames) {
        const v = item.joints[key] === undefined ? [0, 0, 0] : item.joints[key];
        if (!Array.isArray(v) || v.length !== 3 || v.some(n => typeof n !== 'number' || !Number.isFinite(n) || Math.abs(n) > 180)) throw new Error(`Invalid joint: ${key}`);
        joints[key] = v.slice();
      }
      const names = namesBySex[item.sex];
      const offsets = {};
      if (item.bones && typeof item.bones === 'object' && !Array.isArray(item.bones)) {
        for (const [name, value] of Object.entries(item.bones)) {
          if (!names.includes(name)) throw new Error(`Unknown bone in scene: ${name}`);
          offsets[name] = clean(value, name, item.symmetry);
        }
      }
      if (item.symmetry) enforceSymmetry(offsets, names);
      return { sex: item.sex, height: item.height, world: { x: world.x, z: world.z, yaw: world.yaw, tilt: world.tilt }, symmetry: item.symmetry, joints, bones: offsets };
    }) };
  }
  return { zero, counterpart, mirrored, transformPoint, composeRotation, setTransform, enforceSymmetry, validateScene };
})();
if (typeof module !== 'undefined') module.exports = SkeletonFitBones;
