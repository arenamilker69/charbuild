'use strict';

const SkeletonFitScene = (() => {
  const { rotatePoint } = SkeletonFitCamera;
  const { JOINT_NAMES, evaluateReach, serializeOBJ, buildFitJson } = SkeletonFitRig;
  const BONE_FIELDS = ['TX', 'TY', 'TZ', 'RX', 'RY', 'RZ'];
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

  function applyBoneEdit(body, eventTargetId, readField, onInvalid) {
    if (!body || !body.selectedBones.size) return false;
    const names = body.meshes.map(mesh => mesh.name);
    if (body.selectedBones.size === 1) {
      const numbers = BONE_FIELDS.map(key => Number(readField(`bone${key}`)));
      if (numbers.some(n => !Number.isFinite(n))) { onInvalid(); return false; }
      const value = {
        translation: numbers.slice(0, 3).map(n => clamp(n, -1, 1)),
        rotation: numbers.slice(3).map(n => clamp(n, -180, 180))
      };
      SkeletonFitBones.setTransform(body.boneTransforms, body.selectedBone, value, names, body.symmetry);
      return true;
    }
    const key = eventTargetId.slice(-2), axis = 'XYZ'.indexOf(key[1]), delta = Number(readField(eventTargetId));
    if (!Number.isFinite(delta) || delta === 0) { onInvalid(); return false; }
    const chosen = [body.selectedBone, ...body.selectedBones].filter((name, i, all) => body.selectedBones.has(name) && all.indexOf(name) === i);
    const boneCurrentCenter = name => body.partBounds.get(name).center.map((n, i) => n + (body.boneTransforms[name]?.translation[i] || 0));
    const applyGroupDelta = (name, pivot, dTrans, dRot) => {
      const old = body.boneTransforms[name] || SkeletonFitBones.zero();
      const center = body.partBounds.get(name).center;
      let translation = old.translation.slice();
      let rotation = old.rotation.slice();
      if (dTrans) {
        translation = translation.map((v, i) => clamp(v + dTrans[i], -1, 1));
      } else {
        const moved = rotatePoint(center.map((n, i) => n + translation[i]), pivot, dRot);
        translation = moved.map((n, i) => clamp(n - center[i], -1, 1));
        rotation = SkeletonFitBones.composeRotation(rotation, dRot);
      }
      SkeletonFitBones.setTransform(body.boneTransforms, name, { translation, rotation }, names, body.symmetry);
    };
    if (!body.symmetry) {
      const pivot = [0, 1, 2].map(i => chosen.reduce((sum, name) => sum + boneCurrentCenter(name)[i], 0) / chosen.length);
      const dTrans = key[0] === 'T' ? [0, 1, 2].map(i => i === axis ? delta : 0) : null;
      const dRot = key[0] === 'R' ? [0, 1, 2].map(i => i === axis ? delta : 0) : null;
      for (const name of chosen) applyGroupDelta(name, pivot, dTrans, dRot);
      return true;
    }
    const primary = body.selectedBone?.endsWith('_R') ? 'R' : 'L';
    const seen = new Set(), sources = [];
    for (const name of chosen) {
      const other = SkeletonFitBones.counterpart(name);
      if (!other) {
        if (!seen.has(name)) { seen.add(name); sources.push(name); }
        continue;
      }
      if (seen.has(name) || seen.has(other)) continue;
      seen.add(name); seen.add(other);
      const bothSelected = body.selectedBones.has(name) && body.selectedBones.has(other);
      sources.push(bothSelected ? (name.endsWith(`_${primary}`) ? name : other) : name);
    }
    const sideSign = name => name.endsWith('_L') ? 1 : name.endsWith('_R') ? -1 : 0;
    const primarySign = primary === 'L' ? 1 : -1;
    const canonicalCenter = name => {
      const c = boneCurrentCenter(name);
      const s = sideSign(name);
      return s && s !== primarySign ? [-c[0], c[1], c[2]] : c;
    };
    const hasPaired = sources.some(name => Boolean(SkeletonFitBones.counterpart(name)));
    const canonicalPivot = [0, 1, 2].map(i => sources.reduce((sum, name) => sum + canonicalCenter(name)[i], 0) / sources.length);
    if (!hasPaired) canonicalPivot[0] = 0;
    const baseTrans = key[0] === 'T' ? [0, 1, 2].map(i => i === axis ? delta : 0) : null;
    const baseRot = key[0] === 'R' ? [0, 1, 2].map(i => i === axis ? delta : 0) : null;
    for (const name of sources) {
      const s = sideSign(name);
      if (s === 0) {
        const midTrans = baseTrans ? [0, baseTrans[1], baseTrans[2]] : null;
        const midRot = baseRot ? [baseRot[0], 0, 0] : null;
        if ((midTrans && midTrans.every(v => v === 0)) || (midRot && midRot.every(v => v === 0))) continue;
        applyGroupDelta(name, [0, canonicalPivot[1], canonicalPivot[2]], midTrans, midRot);
      } else if (s === primarySign) {
        applyGroupDelta(name, canonicalPivot, baseTrans, baseRot);
      } else {
        const reflPivot = [-canonicalPivot[0], canonicalPivot[1], canonicalPivot[2]];
        const reflTrans = baseTrans ? [-baseTrans[0], baseTrans[1], baseTrans[2]] : null;
        const reflRot = baseRot ? [baseRot[0], -baseRot[1], -baseRot[2]] : null;
        applyGroupDelta(name, reflPivot, reflTrans, reflRot);
      }
    }
    return true;
  }
  function saveText(name, content, type) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const anchor = document.createElement('a');
    anchor.href = url; anchor.download = name; anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function downloadObj(body) {
    if (!body) return;
    saveText(`standard_blue_${body.sex}_${body.height.toFixed(2)}m_pose.obj`, serializeOBJ(body.meshes, body), 'text/plain');
  }
  function downloadJson(body, targetNames, sourceEntry) {
    if (!body) return;
    const data = buildFitJson(body, targetNames, sourceEntry);
    saveText(`${data.name}.json`, JSON.stringify(data, null, 2) + '\n', 'application/json');
  }
  function downloadBaselineSkeleton(sourceEntry) {
    if (!sourceEntry) return null;
    const out = SkeletonFitTemplates.buildBaselineExport(sourceEntry);
    saveText(out.objName, out.objText, 'text/plain');
    saveText(out.jsonName, out.jsonText, 'application/json');
    return out;
  }
  function sceneData(bodies, selectedId, sourceCache) {
    const templates = {};
    if (sourceCache) {
      for (const sex of SkeletonFitTemplates.SEXES) {
        if (!sourceCache[sex]) continue;
        templates[sex] = {
          symmetry: sourceCache[sex].templateSymmetry,
          bone_transforms: SkeletonFitTemplates.cloneOffsets(sourceCache[sex].templateOffsets)
        };
      }
    }
    return {
      version: 2,
      selectedIndex: bodies.findIndex(body => body.id === selectedId),
      templates,
      bodies: bodies.map(body => ({
        sex: body.sex, height: body.height,
        world: { x: body.worldX, z: body.worldZ, yaw: body.yaw, tilt: body.tilt },
        joints: body.joints, bones: body.boneTransforms, symmetry: body.symmetry
      }))
    };
  }
  function reachHtml(source, target, limb, targetPart, tolerance) {
    const res = evaluateReach(source, target, limb, targetPart, tolerance);
    return {
      good: res.reachable,
      html: `<strong>${res.reachable ? 'Reachable from this limb' : 'Beyond this limb’s reach'}</strong><br>` +
        `Target surface gap: ${res.surfaceGap.toFixed(3)} m · available reach: ${res.maximum.toFixed(3)} m<br>` +
        `Current endpoint gap: ${res.endpointGap.toFixed(3)} m · contact tolerance: ${tolerance.toFixed(2)} m · ${res.inContact ? 'in contact' : 'not in contact'}`
    };
  }
  async function parseScenePayload(raw, loadSource, sourceCache, createFitBody, uploadBody, disposeBody) {
    const namesBySex = {};
    for (const sex of ['male', 'female']) {
      await loadSource(sex);
      namesBySex[sex] = sourceCache[sex].rawMesh.objects.map(obj => obj.name);
    }
    const scene = SkeletonFitBones.validateScene(raw, namesBySex, JOINT_NAMES);
    const previousTemplates = {};
    for (const sex of ['male', 'female']) {
      previousTemplates[sex] = {
        offsets: SkeletonFitTemplates.cloneOffsets(sourceCache[sex].templateOffsets),
        symmetry: sourceCache[sex].templateSymmetry
      };
    }
    const incoming = [];
    try {
      if (scene.templates) {
        for (const sex of ['male', 'female']) {
          const entry = scene.templates[sex];
          if (entry) SkeletonFitTemplates.applyTemplateToSource(sourceCache[sex], entry.bone_transforms, entry.symmetry);
        }
      }
      for (const item of scene.bodies) {
        const body = createFitBody(item.sex, item.height);
        body.worldX = item.world.x; body.worldZ = item.world.z; body.yaw = item.world.yaw; body.tilt = item.world.tilt;
        body.joints = item.joints; body.boneTransforms = item.bones; body.symmetry = item.symmetry;
        uploadBody(body);
        incoming.push(body);
      }
    } catch (error) {
      for (const sex of ['male', 'female']) {
        SkeletonFitTemplates.applyTemplateToSource(sourceCache[sex], previousTemplates[sex].offsets, previousTemplates[sex].symmetry);
      }
      incoming.forEach(disposeBody);
      throw error;
    }
    return { bodies: incoming, selectedId: incoming[scene.selectedIndex]?.id ?? null, updatedTemplates: Boolean(scene.templates) };
  }
  async function importSkeletonFiles(fileList, loadSource, sourceCache) {
    const files = [...fileList];
    if (!files.length) throw new Error('No files selected.');
    const objFiles = files.filter(f => /\.obj$/i.test(f.name));
    const jsonFiles = files.filter(f => /\.json$/i.test(f.name));
    for (const sex of ['male', 'female']) await loadSource(sex);
    const changed = new Set();
    if (objFiles.length) {
      for (const objFile of objFiles) {
        const objText = await objFile.text();
        let sex = /female/i.test(objFile.name) ? 'female' : /male/i.test(objFile.name) ? 'male' : null;
        const base = objFile.name.replace(/\.obj$/i, '');
        const matchingJson = jsonFiles.find(f => f.name.replace(/\.json$/i, '') === base) || (objFiles.length === 1 && jsonFiles.length === 1 ? jsonFiles[0] : null);
        let meta = null;
        if (matchingJson) {
          meta = JSON.parse(await matchingJson.text());
          if (!sex) sex = meta.sex === 'female' || /female/i.test(meta.name || '') ? 'female' : meta.sex === 'male' || /male/i.test(meta.name || '') ? 'male' : null;
        }
        if (!sex) {
          const parsed = SkeletonFitGeometry.parseOBJ(objText);
          sex = parsed.vertexCount === sourceCache.female.rawMesh.vertexCount ? 'female' : 'male';
        }
        const previousFactoryMesh = sourceCache[sex].factoryMesh;
        const previousFactoryMeta = sourceCache[sex].factoryMeta;
        const fullMeta = meta && meta.source_landmarks_m ? meta : {
          ...sourceCache[sex].rawMeta,
          ...(meta?.skeleton_template ? { skeleton_template: meta.skeleton_template } : {})
        };
        const nextEntry = SkeletonFitTemplates.createSourceEntry(sex, objText, fullMeta);
        if (previousFactoryMesh) {
          nextEntry.factoryMesh = previousFactoryMesh;
          nextEntry.factoryMeta = previousFactoryMeta;
        }
        sourceCache[sex] = nextEntry;
        changed.add(sex);
      }
      return [...changed];
    }
    for (const jsonFile of jsonFiles) {
      const raw = JSON.parse(await jsonFile.text());
      const parsed = SkeletonFitTemplates.parseTemplateImport(raw, sourceCache);
      for (const [sex, spec] of Object.entries(parsed)) {
        SkeletonFitTemplates.applyTemplateToSource(sourceCache[sex], spec.offsets, spec.symmetry);
        changed.add(sex);
      }
    }
    if (!changed.size) throw new Error('Select a skeleton .obj/.json or template .json file.');
    return [...changed];
  }

  async function writeBaselineToServer(sourceEntry, fetchFn = fetch) {
    const out = SkeletonFitTemplates.buildBaselineExport(sourceEntry);
    const response = await fetchFn('api/skeleton-files', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sex: out.sex, objText: out.objText, jsonText: out.jsonText })
    });
    if (!response.ok) {
      const payload = await response.json().catch(() => ({}));
      throw new Error(payload.error || `Server returned ${response.status}.`);
    }
    return out;
  }

  function createTemplateUI(deps) {
    const { $, selectedBody, sourceCache, loadSource, refreshBodiesForSexes, getWritable } = deps;
    function templateMessage(message, good) {
      $('templateStatus').className = `status ${good ? 'good' : 'error'}`;
      $('templateStatus').textContent = message;
    }
    function syncTemplateControls() {
      const mCount = Object.keys(sourceCache.male?.templateOffsets || {}).length;
      const fCount = Object.keys(sourceCache.female?.templateOffsets || {}).length;
      $('templateSummary').textContent = `Male: ${mCount} · Female: ${fCount}`;
      const body = selectedBody();
      $('bakeTemplate').disabled = !body;
      $('resetTemplate').disabled = !body;
      $('writeRepoFiles').hidden = !getWritable();
      $('writeRepoFiles').disabled = !body;
      if (body) {
        const label = body.sex === 'male' ? 'Male' : 'Female';
        $('bakeTemplate').textContent = `Save bone edits to ${label} template`;
        $('resetTemplate').textContent = `Reset ${label}`;
      }
    }
    function bakeSelected() {
      const body = selectedBody();
      if (!body) return;
      try {
        const entry = sourceCache[body.sex];
        const nextOffsets = SkeletonFitTemplates.bakeBodyIntoTemplate(entry, body);
        SkeletonFitTemplates.applyTemplateToSource(entry, nextOffsets, body.symmetry);
        body.boneTransforms = {};
        SkeletonFitTemplates.saveTemplatesToStorage(localStorage, sourceCache);
        refreshBodiesForSexes([body.sex]);
        const count = Object.keys(entry.templateOffsets).length;
        templateMessage(`Saved ${count} bone adjustment${count === 1 ? '' : 's'} into the permanent ${body.sex} skeleton template.`, true);
      } catch (error) { templateMessage(error.message, false); }
    }
    function resetSelected() {
      const body = selectedBody();
      if (!body) return;
      try {
        SkeletonFitTemplates.resetSourceToFactory(sourceCache[body.sex]);
        body.boneTransforms = {};
        SkeletonFitTemplates.saveTemplatesToStorage(localStorage, sourceCache);
        refreshBodiesForSexes([body.sex]);
        templateMessage(`Reset ${body.sex} skeleton template to factory defaults.`, true);
      } catch (error) { templateMessage(error.message, false); }
    }
    function exportSex(sex) {
      const body = selectedBody();
      if (body && body.sex === sex && Object.keys(body.boneTransforms).length) bakeSelected();
      const out = downloadBaselineSkeleton(sourceCache[sex]);
      if (out) templateMessage(`Downloaded ${out.objName} and ${out.jsonName} with permanent ${sex} bone offsets.`, true);
    }
    async function writeProjectFiles() {
      const body = selectedBody();
      if (!body) return;
      try {
        if (Object.keys(body.boneTransforms).length) bakeSelected();
        const out = await writeBaselineToServer(sourceCache[body.sex]);
        templateMessage(`Wrote ${out.objName} and ${out.jsonName} directly to project files.`, true);
      } catch (error) { templateMessage(`Could not write project files: ${error.message}`, false); }
    }
    function bind() {
      $('bakeTemplate').addEventListener('click', bakeSelected);
      $('saveMaleFiles').addEventListener('click', () => exportSex('male'));
      $('saveFemaleFiles').addEventListener('click', () => exportSex('female'));
      $('writeRepoFiles').addEventListener('click', writeProjectFiles);
      $('resetTemplate').addEventListener('click', resetSelected);
      $('exportTemplates').addEventListener('click', () => {
        saveText('skeleton_templates.json', JSON.stringify(SkeletonFitTemplates.buildTemplatesPayload(sourceCache), null, 2) + '\n', 'application/json');
        templateMessage('Downloaded combined male & female skeleton templates JSON.', true);
      });
      $('loadSkeletonFiles').addEventListener('click', () => $('skeletonFilesInput').click());
      $('skeletonFilesInput').addEventListener('change', async event => {
        if (!event.target.files.length) return;
        try {
          const changed = await importSkeletonFiles(event.target.files, loadSource, sourceCache);
          SkeletonFitTemplates.saveTemplatesToStorage(localStorage, sourceCache);
          refreshBodiesForSexes(changed);
          templateMessage(`Loaded permanent skeleton data for: ${changed.join(', ')}.`, true);
        } catch (error) { templateMessage(error.message, false); }
        event.target.value = '';
      });
    }
    return { syncTemplateControls, bakeSelected, resetSelected, exportSex, writeProjectFiles, bind };
  }

  function createStorageUI(deps) {
    const { $, getBodies, getSelectedId, sourceCache, loadSceneFn } = deps;
    const msg = (text, good) => {
      $('storageStatus').className = `status ${good ? 'good' : 'error'}`;
      $('storageStatus').textContent = text;
    };
    const save = () => {
      try {
        localStorage.setItem(SkeletonFitBones.STORAGE_KEY, JSON.stringify(sceneData(getBodies(), getSelectedId(), sourceCache)));
        SkeletonFitTemplates.saveTemplatesToStorage(localStorage, sourceCache);
        msg('Scene and skeleton templates saved in this browser.', true);
      } catch (error) { msg(`Could not save scene: ${error.message}`, false); }
    };
    const restore = async () => {
      try {
        const saved = localStorage.getItem(SkeletonFitBones.STORAGE_KEY);
        if (!saved) throw new Error('No saved scene in this browser yet.');
        await loadSceneFn(JSON.parse(saved));
        msg('Saved scene restored.', true);
      } catch (error) { msg(`Could not restore scene: ${error.message}`, false); }
    };
    const bind = () => {
      $('saveScene').addEventListener('click', save);
      $('restoreScene').addEventListener('click', restore);
      $('exportScene').addEventListener('click', () => saveText('skeleton_studio_scene.json', JSON.stringify(sceneData(getBodies(), getSelectedId(), sourceCache), null, 2) + '\n', 'application/json'));
      $('importScene').addEventListener('click', () => $('sceneFile').click());
      $('sceneFile').addEventListener('change', async event => {
        const file = event.target.files[0]; if (!file) return;
        try { await loadSceneFn(JSON.parse(await file.text())); msg('Scene loaded from JSON. Save in browser to keep it here.', true); }
        catch (error) { msg(error.message, false); }
        event.target.value = '';
      });
    };
    return { bind };
  }

  return {
    BONE_FIELDS, applyBoneEdit, saveText, downloadObj, downloadJson,
    downloadBaselineSkeleton, writeBaselineToServer, sceneData, reachHtml,
    parseScenePayload, importSkeletonFiles, createTemplateUI, createStorageUI
  };
})();
