'use strict';

const SkeletonFitTemplates = (() => {
  const TEMPLATE_STORAGE_KEY = 'skeleton-studio-templates-v1';
  const SEXES = ['male', 'female'];
  const { TARGET_NAMES, formulaTargets, parseOBJ, fitVertical, makeBaseFit, transformToFit } = SkeletonFitGeometry;

  function objectBounds(vertices) {
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (const p of vertices) for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i], p[i]); max[i] = Math.max(max[i], p[i]); }
    return { min, max, center: min.map((v, i) => (v + max[i]) * 0.5) };
  }
  function meshBounds(objects) {
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (const obj of objects) for (const p of obj.vertices) for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i], p[i]); max[i] = Math.max(max[i], p[i]); }
    return { min, max };
  }
  function isZeroOffset(value) {
    return !value || (value.translation.every(n => n === 0) && value.rotation.every(n => n === 0));
  }
  function cleanTemplateOffsets(rawOffsets, names, symmetry = false) {
    if (!rawOffsets) return {};
    if (typeof rawOffsets !== 'object' || Array.isArray(rawOffsets)) throw new Error('Invalid skeleton template bone offsets.');
    const out = {};
    for (const [name, value] of Object.entries(rawOffsets)) {
      if (!names.includes(name)) throw new Error(`Unknown bone in skeleton template: ${name}`);
      SkeletonFitBones.setTransform(out, name, value, names, false);
    }
    if (symmetry) SkeletonFitBones.enforceSymmetry(out, names);
    for (const [name, value] of Object.entries(out)) if (isZeroOffset(value)) delete out[name];
    return out;
  }
  function cloneOffsets(offsets) {
    const out = {};
    for (const [name, value] of Object.entries(offsets || {})) {
      if (!isZeroOffset(value)) out[name] = { translation: value.translation.slice(), rotation: value.rotation.slice() };
    }
    return out;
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
  function matVec(m, v) {
    return [0, 1, 2].map(r => m[r][0] * v[0] + m[r][1] * v[1] + m[r][2] * v[2]);
  }
  function matMul(a, b) {
    return a.map(row => [0, 1, 2].map(col => row[0] * b[0][col] + row[1] * b[1][col] + row[2] * b[2][col]));
  }
  function eulerFromMatrix(m) {
    const sy = Math.max(-1, Math.min(1, -m[2][0]));
    const ry = Math.asin(sy);
    const cy = Math.cos(ry);
    const rx = Math.abs(cy) > 1e-7 ? Math.atan2(m[2][1], m[2][2]) : Math.atan2(-m[1][2], m[1][1]);
    const rz = Math.abs(cy) > 1e-7 ? Math.atan2(m[1][0], m[0][0]) : 0;
    return [rx, ry, rz].map(rad => {
      const deg = rad * 180 / Math.PI;
      return Math.abs(deg) < 1e-12 ? 0 : deg;
    });
  }
  function applyOffsetsToObjects(objects, offsets) {
    const active = offsets || {};
    return objects.map(obj => {
      const value = active[obj.name];
      if (isZeroOffset(value)) return { ...obj, vertices: obj.vertices.map(p => p.slice()) };
      const center = objectBounds(obj.vertices).center;
      return { ...obj, vertices: obj.vertices.map(p => SkeletonFitBones.transformPoint(p, center, value)) };
    });
  }
  function invertTransformPoint(point, rawCenter, value) {
    if (isZeroOffset(value)) return point.slice();
    let [x, y, z] = point.map((n, i) => n - rawCenter[i] - value.translation[i]);
    const [rx, ry, rz] = value.rotation.map(n => n * Math.PI / 180);
    let c = Math.cos(rz), s = Math.sin(rz); [x, y] = [x * c + y * s, -x * s + y * c];
    c = Math.cos(ry); s = Math.sin(ry); [x, z] = [x * c - z * s, x * s + z * c];
    c = Math.cos(rx); s = Math.sin(rx); [y, z] = [y * c + z * s, -y * s + z * c];
    return [x + rawCenter[0], y + rawCenter[1], z + rawCenter[2]];
  }
  function stripOffsetsFromObjects(objects, offsets, savedCenters) {
    const active = offsets || {};
    return objects.map(obj => {
      const value = active[obj.name];
      if (isZeroOffset(value)) return { ...obj, vertices: obj.vertices.map(p => p.slice()) };
      let rawCenter = Array.isArray(savedCenters?.[obj.name]) && savedCenters[obj.name].length === 3
        ? savedCenters[obj.name] : null;
      if (!rawCenter) {
        rawCenter = objectBounds(obj.vertices).center.map((n, i) => n - value.translation[i]);
        for (let step = 0; step < 8; step++) {
          const candidate = obj.vertices.map(p => invertTransformPoint(p, rawCenter, value));
          rawCenter = objectBounds(candidate).center;
        }
      }
      return { ...obj, vertices: obj.vertices.map(p => invertTransformPoint(p, rawCenter, value)) };
    });
  }
  function composeAroundRawCenter(rawVertices, first, second) {
    const a = first || SkeletonFitBones.zero();
    const b = second || SkeletonFitBones.zero();
    if (isZeroOffset(a)) return { translation: b.translation.slice(), rotation: b.rotation.slice() };
    if (isZeroOffset(b)) return { translation: a.translation.slice(), rotation: a.rotation.slice() };
    const c0 = objectBounds(rawVertices).center;
    const midVertices = rawVertices.map(p => SkeletonFitBones.transformPoint(p, c0, a));
    const c1 = objectBounds(midVertices).center;
    const rA = rotMatrix(a.rotation);
    const rB = rotMatrix(b.rotation);
    const rCombined = matMul(rB, rA);
    const shift = matVec(rB, [0, 1, 2].map(i => c0[i] + a.translation[i] - c1[i]));
    const clampAxis = (v, lim) => Math.max(-lim, Math.min(lim, Math.abs(v) < 1e-12 ? 0 : Number(v.toFixed(9))));
    return {
      translation: [0, 1, 2].map(i => clampAxis(shift[i] + c1[i] + b.translation[i] - c0[i], 1)),
      rotation: eulerFromMatrix(rCombined).map(v => clampAxis(v, 180))
    };
  }
  function bakeBodyIntoTemplate(sourceEntry, body) {
    const byName = new Map(sourceEntry.rawMesh.objects.map(obj => [obj.name, obj]));
    const names = sourceEntry.rawMesh.objects.map(obj => obj.name);
    const ratio = sourceEntry.rawMeta.default_height_m / body.height;
    const next = cloneOffsets(sourceEntry.templateOffsets);
    for (const [name, delta] of Object.entries(body.boneTransforms || {})) {
      if (!byName.has(name) || isZeroOffset(delta)) continue;
      const scaledDelta = {
        translation: delta.translation.map(v => Math.max(-1, Math.min(1, v * ratio))),
        rotation: delta.rotation.slice()
      };
      next[name] = composeAroundRawCenter(byName.get(name).vertices, next[name], scaledDelta);
      if (isZeroOffset(next[name])) delete next[name];
    }
    if (body.symmetry) SkeletonFitBones.enforceSymmetry(next, names, body.selectedBones || body.selectedBone);
    for (const [name, value] of Object.entries(next)) if (isZeroOffset(value)) delete next[name];
    return next;
  }
  function applyTemplateToSource(sourceEntry, rawOffsets, symmetry = true) {
    const names = sourceEntry.rawMesh.objects.map(obj => obj.name);
    const offsets = cleanTemplateOffsets(rawOffsets, names, symmetry);
    const objects = applyOffsetsToObjects(sourceEntry.rawMesh.objects, offsets);
    sourceEntry.templateOffsets = offsets;
    sourceEntry.templateSymmetry = Boolean(symmetry);
    sourceEntry.mesh = { objects, vertexCount: sourceEntry.rawMesh.vertexCount };
    sourceEntry.meta = { ...sourceEntry.rawMeta, mesh_bounds_m: meshBounds(objects) };
    return sourceEntry;
  }
  function createSourceEntry(sex, objText, rawMeta) {
    if (!SEXES.includes(sex)) throw new Error(`Invalid skeleton sex: ${sex}`);
    if (!rawMeta || typeof rawMeta !== 'object' || !rawMeta.source_landmarks_m || !rawMeta.transform_parameters || !Array.isArray(rawMeta.vertical_map_source_y_m) || !Array.isArray(rawMeta.vertical_map_target_y_m) || !rawMeta.arm_points_m) {
      throw new Error(`Invalid ${sex} baseline skeleton JSON metadata.`);
    }
    const parsed = parseOBJ(objText);
    const names = parsed.objects.map(obj => obj.name);
    const embeddedSymmetry = typeof rawMeta.skeleton_template?.symmetry === 'boolean'
      ? rawMeta.skeleton_template.symmetry
      : typeof rawMeta.bilateral_symmetry === 'boolean' ? rawMeta.bilateral_symmetry : true;
    const embeddedOffsets = cleanTemplateOffsets(
      rawMeta.skeleton_template?.bone_transforms || rawMeta.template_bone_transforms || {},
      names,
      embeddedSymmetry
    );
    const savedCenters = rawMeta.skeleton_template?.bone_centers_m || null;
    const rawObjects = Object.keys(embeddedOffsets).length
      ? stripOffsetsFromObjects(parsed.objects, embeddedOffsets, savedCenters)
      : parsed.objects;
    const cleanMeta = { ...rawMeta };
    delete cleanMeta.skeleton_template;
    delete cleanMeta.template_bone_transforms;
    const rawMesh = { objects: rawObjects, vertexCount: parsed.vertexCount };
    const cleanRawMeta = { ...cleanMeta, mesh_bounds_m: meshBounds(rawObjects) };
    const entry = {
      sex,
      factoryMesh: rawMesh,
      factoryMeta: cleanRawMeta,
      rawMesh,
      rawMeta: cleanRawMeta,
      mesh: null,
      meta: null,
      templateOffsets: {},
      templateSymmetry: embeddedSymmetry
    };
    return applyTemplateToSource(entry, embeddedOffsets, embeddedSymmetry);
  }
  function resetSourceToFactory(sourceEntry) {
    if (sourceEntry.factoryMesh) {
      sourceEntry.rawMesh = sourceEntry.factoryMesh;
      sourceEntry.rawMeta = sourceEntry.factoryMeta;
    }
    return applyTemplateToSource(sourceEntry, {}, true);
  }
  function serializeBaselineOBJ(objects, sex) {
    const lines = [
      `# Standard blue ${sex} comparison skeleton.`,
      '# Units: m. Axes: X right, Y up, Z forward.',
      'mtllib standard_blue.mtl',
      'usemtl standard_blue'
    ];
    let index = 1;
    for (const obj of objects) {
      lines.push('', `o ${obj.name}`, `g ${obj.name}`);
      for (const v of obj.vertices) lines.push(`v ${v[0].toFixed(12).replace(/\.?0+$/, '')} ${v[1].toFixed(12).replace(/\.?0+$/, '')} ${v[2].toFixed(12).replace(/\.?0+$/, '')}`);
      for (const face of obj.faces) lines.push(`f ${face[0] + index} ${face[1] + index} ${face[2] + index}`);
      index += obj.vertices.length;
    }
    return lines.join('\n') + '\n';
  }
  function buildBaselineExport(sourceEntry) {
    const sex = sourceEntry.sex;
    const height = sourceEntry.rawMeta.default_height_m;
    const fit = fitVertical(sourceEntry.meta, height, formulaTargets(sex, height));
    const fittedObjects = transformToFit(sourceEntry.mesh, makeBaseFit(sourceEntry.meta), fit);
    const bounds = meshBounds(fittedObjects);
    let triangles = 0;
    for (const obj of fittedObjects) triangles += obj.faces.length;
    const offsets = cloneOffsets(sourceEntry.templateOffsets);
    const centers = {};
    for (const obj of sourceEntry.rawMesh.objects) {
      if (offsets[obj.name]) centers[obj.name] = objectBounds(obj.vertices).center;
    }
    const meta = {
      ...sourceEntry.rawMeta,
      name: `standard_blue_${sex}`,
      sex,
      objects: fittedObjects.length,
      vertices: sourceEntry.mesh.vertexCount,
      triangles,
      mesh_bounds_m: bounds,
      target_measurements_m: {
        names: TARGET_NAMES.slice(),
        requested: fit.requestedArray.slice(),
        fitted: fit.fittedArray.slice()
      },
      skeleton_template: {
        version: 1,
        sex,
        default_height_m: height,
        symmetry: sourceEntry.templateSymmetry,
        bone_transforms: offsets,
        bone_centers_m: centers
      }
    };
    return {
      sex,
      objName: `standard_blue_${sex}.obj`,
      jsonName: `standard_blue_${sex}.json`,
      objText: serializeBaselineOBJ(fittedObjects, sex),
      jsonText: JSON.stringify(meta, null, 2) + '\n',
      meta
    };
  }
  function buildTemplatesPayload(sourceCache) {
    const profiles = {};
    for (const sex of SEXES) {
      const entry = sourceCache[sex];
      if (!entry) continue;
      profiles[sex] = {
        default_height_m: entry.rawMeta.default_height_m,
        symmetry: entry.templateSymmetry,
        bone_transforms: cloneOffsets(entry.templateOffsets)
      };
    }
    return { kind: 'skeleton_templates', version: 1, profiles };
  }
  function parseTemplateImport(raw, sourceCache) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Invalid skeleton template JSON.');
    if (raw.kind === 'skeleton_templates' || (raw.profiles && typeof raw.profiles === 'object')) {
      const profiles = raw.profiles || {};
      const out = {};
      for (const sex of SEXES) {
        if (!profiles[sex]) continue;
        if (!sourceCache[sex]) throw new Error(`Source skeleton for ${sex} is not loaded.`);
        const names = sourceCache[sex].rawMesh.objects.map(o => o.name);
        const sym = typeof profiles[sex].symmetry === 'boolean' ? profiles[sex].symmetry : true;
        out[sex] = { symmetry: sym, offsets: cleanTemplateOffsets(profiles[sex].bone_transforms || profiles[sex].bones || {}, names, sym) };
      }
      if (!Object.keys(out).length) throw new Error('Template file did not include male or female profiles.');
      return out;
    }
    const inferredSex = SEXES.includes(raw.sex) ? raw.sex
      : SEXES.includes(raw.skeleton_template?.sex) ? raw.skeleton_template.sex
      : typeof raw.name === 'string' && raw.name.includes('female') ? 'female'
      : typeof raw.name === 'string' && raw.name.includes('male') ? 'male' : null;
    if (!inferredSex || !sourceCache[inferredSex]) throw new Error('Could not determine whether this skeleton JSON is male or female.');
    const names = sourceCache[inferredSex].rawMesh.objects.map(o => o.name);
    const sym = typeof raw.skeleton_template?.symmetry === 'boolean' ? raw.skeleton_template.symmetry
      : typeof raw.bilateral_symmetry === 'boolean' ? raw.bilateral_symmetry : true;
    const hasEmbedded = Boolean(raw.skeleton_template?.bone_transforms);
    const rawMap = hasEmbedded ? raw.skeleton_template.bone_transforms : (raw.bone_transforms || {});
    const height = !hasEmbedded && typeof raw.profile_height_m === 'number'
      ? raw.profile_height_m
      : sourceCache[inferredSex].rawMeta.default_height_m;
    const scale = sourceCache[inferredSex].rawMeta.default_height_m / height;
    const scaled = {};
    for (const [name, value] of Object.entries(rawMap)) {
      if (!value || !Array.isArray(value.translation) || !Array.isArray(value.rotation)) throw new Error(`Invalid bone transform for ${name}.`);
      scaled[name] = {
        translation: value.translation.map(n => Math.max(-1, Math.min(1, Number((n * scale).toFixed(9))))),
        rotation: value.rotation.slice()
      };
    }
    if (hasEmbedded && raw.bone_transforms && typeof raw.bone_transforms === 'object') {
      const extraScale = sourceCache[inferredSex].rawMeta.default_height_m / (typeof raw.profile_height_m === 'number' ? raw.profile_height_m : sourceCache[inferredSex].rawMeta.default_height_m);
      const byName = new Map(sourceCache[inferredSex].rawMesh.objects.map(o => [o.name, o]));
      for (const [name, delta] of Object.entries(raw.bone_transforms)) {
        if (!byName.has(name) || isZeroOffset(delta)) continue;
        const scaledDelta = {
          translation: delta.translation.map(n => Math.max(-1, Math.min(1, Number((n * extraScale).toFixed(9))))),
          rotation: delta.rotation.slice()
        };
        scaled[name] = composeAroundRawCenter(byName.get(name).vertices, scaled[name], scaledDelta);
      }
    }
    return { [inferredSex]: { symmetry: sym, offsets: cleanTemplateOffsets(scaled, names, sym), rawMeta: raw.source_landmarks_m ? raw : null } };
  }
  function saveTemplatesToStorage(storage, sourceCache) {
    storage.setItem(TEMPLATE_STORAGE_KEY, JSON.stringify(buildTemplatesPayload(sourceCache)));
  }
  function loadTemplatesFromStorage(storage, sourceCache) {
    const saved = storage.getItem(TEMPLATE_STORAGE_KEY);
    if (!saved) return null;
    return parseTemplateImport(JSON.parse(saved), sourceCache);
  }

  return {
    TEMPLATE_STORAGE_KEY, SEXES, isZeroOffset, cloneOffsets, cleanTemplateOffsets,
    applyOffsetsToObjects, stripOffsetsFromObjects, composeAroundRawCenter,
    bakeBodyIntoTemplate, applyTemplateToSource, createSourceEntry, resetSourceToFactory,
    serializeBaselineOBJ, buildBaselineExport, buildTemplatesPayload,
    parseTemplateImport, saveTemplatesToStorage, loadTemplatesFromStorage
  };
})();

if (typeof module !== 'undefined') module.exports = SkeletonFitTemplates;
