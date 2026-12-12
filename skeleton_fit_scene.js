'use strict';

const SkeletonFitScene = (() => {
  const { rotatePoint } = SkeletonFitCamera;
  const { JOINT_NAMES, evaluateReach, serializeOBJ, buildFitJson } = SkeletonFitRig;
  function measurementTable(fit) {
    const rows = SkeletonFitGeometry.TARGET_NAMES.map((name, i) =>
      `<span>${name}</span><b>${fit.requestedArray[i].toFixed(3)}</b><b>${fit.fittedArray[i].toFixed(3)}</b>`).join('');
    return '<div class="measurement-grid"><span class="muted">Measure (m)</span><span class="muted">Target</span>' +
      `<span class="muted">Fitted</span>${rows}</div>`;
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
  function sceneData(bodies, selectedId, sourceCache, flesh) {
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
      flesh: flesh || undefined,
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
    // the flesh is upgraded after the bodies exist: a v1 file stored fractions of
    // the bone box, and converting those needs the bone frames
    const rawFlesh = raw.flesh || null;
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
    let flesh = null;
    if (rawFlesh) {
      const bodiesBySex = {};
      for (const body of incoming) bodiesBySex[body.sex] = bodiesBySex[body.sex] || body;
      flesh = SkeletonFitFlesh.validateStore(rawFlesh, namesBySex, bodiesBySex);
    }
    return { bodies: incoming, selectedId: incoming[scene.selectedIndex]?.id ?? null, updatedTemplates: Boolean(scene.templates), flesh };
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

  // joint + bone selection controls live here so the viewer entry file stays lean
  function createBodyControls(deps) {
    const { $, uploadBody, draw, onBoneSelected, selectBody } = deps;
    function jointKey(body) {
      const picked = $('jointSelect').value;
      return body.joints[picked] ? picked : Object.keys(body.joints)[0];
    }
    function syncJoints(body) {
      if (!body) return;
      const angles = body.joints[jointKey(body)] || [0, 0, 0];
      for (let i = 0; i < 3; i++) {
        const axis = 'XYZ'[i];
        $(`joint${axis}`).value = angles[i];
        $(`joint${axis}Val`).textContent = `${angles[i]}\u00b0`;
      }
      uploadBody(body);
      draw();
    }
    function jointFromUI(body) {
      if (!body) return;
      body.joints[jointKey(body)] = ['X', 'Y', 'Z'].map(axis => Number($(`joint${axis}`).value));
      for (const axis of ['X', 'Y', 'Z']) $(`joint${axis}Val`).textContent = `${$(`joint${axis}`).value}\u00b0`;
      uploadBody(body);
      draw();
    }
    function syncBones(body) {
      const select = $('boneSelect');
      if (!body) { select.replaceChildren(); return; }
      const names = body.meshes.map(mesh => mesh.name);
      if (!names.includes(body.selectedBone)) body.selectedBone = names[0];
      if (select.options.length !== names.length || select.options[0]?.value !== names[0]) select.replaceChildren(...names.map(name => new Option(name, name)));
      select.value = body.selectedBone;
      $('boneSymmetry').checked = body.symmetry;
      const count = body.selectedBones.size;
      $('boneSelectionCount').textContent = count
        ? `${count} mesh${count === 1 ? '' : 'es'} selected \u00b7 ${count === 1 ? 'absolute offsets' : 'relative group edits'}`
        : 'Click a bone in the 3D view to select it.';
      const labels = [...body.selectedBones];
      $('selectedBones').textContent = labels.slice(0, 5).join(' \u00b7 ') + (labels.length > 5 ? ` \u00b7 +${labels.length - 5} more` : '');
      $('resetBone').disabled = !count;
    }
    function selectBones(body, names, additive = false, toggle = false) {
      if (!body) return;
      if (!additive) body.selectedBones.clear();
      for (const name of names) {
        if (toggle && body.selectedBones.has(name)) body.selectedBones.delete(name);
        else body.selectedBones.add(name);
      }
      if (names.length && body.selectedBones.size) body.selectedBone = body.selectedBones.has(names[0]) ? names[0] : [...body.selectedBones][0];
      selectBody(body.id);
      onBoneSelected(body.selectedBone);
    }
    return { syncJoints, jointFromUI, syncBones, selectBones };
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
    function bind() {
      $('bakeTemplate').addEventListener('click', bakeSelected);
      $('saveMaleFiles').addEventListener('click', () => exportSex('male'));
      $('saveFemaleFiles').addEventListener('click', () => exportSex('female'));
      $('resetTemplate').addEventListener('click', resetSelected);
      $('exportTemplates').addEventListener('click', () => {
        saveText('skeleton_templates.json', JSON.stringify(SkeletonFitTemplates.buildTemplatesPayload(sourceCache), null, 2) + '\n', 'application/json');
        templateMessage('Downloaded combined male & female skeleton templates JSON.', true);
      });
    }
    return { syncTemplateControls, bakeSelected, resetSelected, exportSex, bind };
  }

  function createStorageUI(deps) {
    const { $, getBodies, getSelectedId, sourceCache, loadSceneFn, getFlesh } = deps;
    const msg = (text, good) => {
      $('storageStatus').className = `status ${good ? 'good' : 'error'}`;
      $('storageStatus').textContent = text;
    };
    const bind = () => {
      $('exportScene').addEventListener('click', () => saveText('skeleton_studio_scene.json', JSON.stringify(sceneData(getBodies(), getSelectedId(), sourceCache, getFlesh ? SkeletonFitFlesh.serialize(getFlesh()) : undefined), null, 2) + '\n', 'application/json'));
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
    saveText, measurementTable, downloadObj, downloadJson,
    downloadBaselineSkeleton, writeBaselineToServer, sceneData, reachHtml,
    parseScenePayload, importSkeletonFiles, createBodyControls, createTemplateUI, createStorageUI
  };
})();
