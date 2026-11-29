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
    const seen = new Set(), sources = chosen.filter(name => {
      if (seen.has(name)) return false;
      seen.add(name);
      if (body.symmetry) seen.add(SkeletonFitBones.counterpart(name));
      return true;
    });
    const pivot = [0, 1, 2].map(i => sources.reduce((sum, name) => sum + body.partBounds.get(name).center[i] + (body.boneTransforms[name]?.translation[i] || 0), 0) / sources.length);
    for (const name of sources) {
      const old = body.boneTransforms[name] || SkeletonFitBones.zero();
      const next = { translation: old.translation.slice(), rotation: old.rotation.slice() };
      if (key[0] === 'T') next.translation[axis] = clamp(next.translation[axis] + delta, -1, 1);
      else {
        const angles = [0, 0, 0]; angles[axis] = delta;
        const center = body.partBounds.get(name).center;
        const moved = rotatePoint(center.map((n, i) => n + next.translation[i]), pivot, angles);
        next.translation = moved.map((n, i) => clamp(n - center[i], -1, 1));
        next.rotation[axis] = clamp(next.rotation[axis] + delta, -180, 180);
      }
      SkeletonFitBones.setTransform(body.boneTransforms, name, next, names, body.symmetry);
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
  function downloadJson(body, targetNames) {
    if (!body) return;
    const data = buildFitJson(body, targetNames);
    saveText(`${data.name}.json`, JSON.stringify(data, null, 2) + '\n', 'application/json');
  }
  function sceneData(bodies, selectedId) {
    return {
      version: 1,
      selectedIndex: bodies.findIndex(body => body.id === selectedId),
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
      namesBySex[sex] = sourceCache[sex].mesh.objects.map(obj => obj.name);
    }
    const scene = SkeletonFitBones.validateScene(raw, namesBySex, JOINT_NAMES);
    const incoming = [];
    try {
      for (const item of scene.bodies) {
        const body = createFitBody(item.sex, item.height);
        body.worldX = item.world.x; body.worldZ = item.world.z; body.yaw = item.world.yaw; body.tilt = item.world.tilt;
        body.joints = item.joints; body.boneTransforms = item.bones; body.symmetry = item.symmetry;
        uploadBody(body);
        incoming.push(body);
      }
    } catch (error) {
      incoming.forEach(disposeBody);
      throw error;
    }
    return { bodies: incoming, selectedId: incoming[scene.selectedIndex]?.id ?? null };
  }

  return { BONE_FIELDS, applyBoneEdit, saveText, downloadObj, downloadJson, sceneData, reachHtml, parseScenePayload };
})();
