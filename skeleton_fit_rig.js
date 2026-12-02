'use strict';

const SkeletonFitRig = (() => {
  const JOINT_NAMES = ['neck', 'girdleL', 'shoulderL', 'elbowL', 'wristL', 'girdleR', 'shoulderR', 'elbowR', 'wristR', 'hipL', 'kneeL', 'ankleL', 'hipR', 'kneeR', 'ankleR'];
  const JOINT_MARKERS = [
    ['neck', 'neck', []],
    ['girdleL', 'girdleL', []], ['shoulderL', 'shoulderL', ['girdleL']], ['elbowL', 'elbowL', ['girdleL', 'shoulderL']], ['wristL', 'wristL', ['girdleL', 'shoulderL', 'elbowL']],
    ['girdleR', 'girdleR', []], ['shoulderR', 'shoulderR', ['girdleR']], ['elbowR', 'elbowR', ['girdleR', 'shoulderR']], ['wristR', 'wristR', ['girdleR', 'shoulderR', 'elbowR']],
    ['hipL', 'hipL', []], ['kneeL', 'kneeL', ['hipL']], ['ankleL', 'ankleL', ['hipL', 'kneeL']],
    ['hipR', 'hipR', []], ['kneeR', 'kneeR', ['hipR']], ['ankleR', 'ankleR', ['hipR', 'kneeR']]
  ];
  const COLORS = {
    head: [0.82, 0.69, 0.48], neck: [0.89, 0.76, 0.56], torso: [0.78, 0.80, 0.77],
    arm: [0.89, 0.77, 0.58], leg: [0.76, 0.72, 0.61], hip: [0.70, 0.78, 0.82], shoulder: [0.76, 0.80, 0.77]
  };
  const rotatePoint = (point, pivot, degrees) => SkeletonFitCamera.rotatePoint(point, pivot, degrees);

  function transformJointChain(point, body, chain) {
    const nodes = [];
    for (const id of chain) {
      let pivot = body.pivots[id].slice();
      for (const prior of nodes) pivot = rotatePoint(pivot, prior.pivot, prior.angles);
      nodes.push({ pivot, angles: body.joints[id] });
    }
    let result = point.slice();
    for (const node of nodes) result = rotatePoint(result, node.pivot, node.angles);
    return result;
  }
  function isFootBone(name) {
    return /^Foot/.test(name) || /^(Tal|Cal|Cub|Nav|InterCun|LatCun|MedCun)_/.test(name);
  }
  function boneChain(name) {
    if (['Head', 'Jaw', 'C1'].includes(name) || /^C[2-7]$/.test(name)) return ['neck'];
    const side = name.endsWith('_L') ? 'L' : 'R';
    if (name.startsWith('Scapula_') || name.startsWith('Clavicula_')) return [`girdle${side}`];
    if (name.startsWith('Humerus_')) return [`girdle${side}`, `shoulder${side}`];
    if (name.startsWith('Radius_') || name.startsWith('Ulna_')) return [`girdle${side}`, `shoulder${side}`, `elbow${side}`];
    if (name.startsWith('Hand')) return [`girdle${side}`, `shoulder${side}`, `elbow${side}`, `wrist${side}`];
    if (name.startsWith('Femur_')) return [`hip${side}`];
    if (name.startsWith('Patella_') || name.startsWith('Tibia_') || name.startsWith('Fibula_')) return [`hip${side}`, `knee${side}`];
    if (isFootBone(name)) return [`hip${side}`, `knee${side}`, `ankle${side}`];
    return [];
  }
  function bounds(vertices) {
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (const p of vertices) for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i], p[i]); max[i] = Math.max(max[i], p[i]); }
    return { min, max, center: min.map((v, i) => (v + max[i]) * 0.5) };
  }
  function localBoxCorners(box) {
    const points = [];
    for (const x of [box.min[0], box.max[0]]) for (const y of [box.min[1], box.max[1]]) for (const z of [box.min[2], box.max[2]]) points.push([x, y, z]);
    return points;
  }
  function eulerDegrees(body) {
    // Bodies use tilt/yaw; statues use rotX/rotY. Accept either naming.
    const rx = Number.isFinite(body.rotX) ? body.rotX : (Number.isFinite(body.tilt) ? body.tilt : 0);
    const ry = Number.isFinite(body.rotY) ? body.rotY : (Number.isFinite(body.yaw) ? body.yaw : 0);
    return [rx, ry, 0];
  }
  function updateGroundHeight(body) {
    if (!body.meshBounds) return;
    const floor = Math.min(...localBoxCorners(body.meshBounds).map(p => rotatePoint(p, [0, 0, 0], eulerDegrees(body))[1]));
    body.worldY = -floor;
  }
  function worldBounds(body) {
    const points = localBoxCorners(body.meshBounds).map(p => {
      const q = rotatePoint(p, [0, 0, 0], eulerDegrees(body));
      return [q[0] + body.worldX, q[1] + body.worldY, q[2] + body.worldZ];
    });
    const min = [0, 1, 2].map(i => Math.min(...points.map(p => p[i])));
    const max = [0, 1, 2].map(i => Math.max(...points.map(p => p[i])));
    return { min, max };
  }
  function mergedBounds(meshes, predicate) {
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (const obj of meshes) if (predicate(obj.name)) for (const p of obj.vertices) for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i], p[i]); max[i] = Math.max(max[i], p[i]); }
    if (!Number.isFinite(min[0])) return { min: [0, 0, 0], max: [0, 0, 0], center: [0, 0, 0] };
    return { min, max, center: min.map((v, i) => (v + max[i]) * 0.5) };
  }
  function createJointState() {
    return Object.fromEntries(JOINT_NAMES.map(name => [name, [0, 0, 0]]));
  }
  function closestSurfaceMidpoint(verticesA, verticesB) {
    const cellSize = 0.035;
    const key = (x, y, z) => `${x},${y},${z}`;
    const buckets = new Map();
    for (const p of verticesB) {
      const k = key(Math.floor(p[0] / cellSize), Math.floor(p[1] / cellSize), Math.floor(p[2] / cellSize));
      if (!buckets.has(k)) buckets.set(k, []);
      buckets.get(k).push(p);
    }
    let bestDistance = Infinity, bestA = verticesA[0], bestB = verticesB[0];
    for (const p of verticesA) {
      const cx = Math.floor(p[0] / cellSize), cy = Math.floor(p[1] / cellSize), cz = Math.floor(p[2] / cellSize);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
        const candidates = buckets.get(key(cx + dx, cy + dy, cz + dz));
        if (!candidates) continue;
        for (const q of candidates) {
          const x = p[0] - q[0], y = p[1] - q[1], z = p[2] - q[2], d = x * x + y * y + z * z;
          if (d < bestDistance) { bestDistance = d; bestA = p; bestB = q; }
        }
      }
    }
    if (!Number.isFinite(bestDistance)) throw new Error('Could not locate a connected joint seam in the source meshes.');
    return bestA.map((value, i) => (value + bestB[i]) * 0.5);
  }
  function buildPivots(body) {
    const meshes = body.meshes;
    const byName = new Map(meshes.map(obj => [obj.name, obj]));
    const partBounds = new Map(meshes.map(obj => [obj.name, bounds(obj.vertices)]));
    const bone = name => byName.get(name);
    const handVertices = side => meshes.filter(obj => obj.name.startsWith('Hand') && obj.name.endsWith(`_${side}`)).flatMap(obj => obj.vertices);
    const sidePivots = side => {
      const humerus = bone(`Humerus_${side}`), radius = bone(`Radius_${side}`);
      const pelvis = bone(`Pelvis_${side}`), femur = bone(`Femur_${side}`);
      const tibia = bone(`Tibia_${side}`), talus = bone(`Tal_${side}`);
      const clavicle = bone(`Clavicula_${side}`), scapula = bone(`Scapula_${side}`);
      const hand = handVertices(side);
      if (![humerus, radius, pelvis, femur, tibia, talus, clavicle, scapula, bone('Sternum')].every(Boolean) || !hand.length) {
        throw new Error(`Missing source bones needed to rig side ${side}.`);
      }
      return {
        [`girdle${side}`]: closestSurfaceMidpoint(bone('Sternum').vertices, clavicle.vertices),
        [`shoulder${side}`]: closestSurfaceMidpoint(scapula.vertices, humerus.vertices),
        [`elbow${side}`]: closestSurfaceMidpoint(humerus.vertices, radius.vertices),
        [`wrist${side}`]: closestSurfaceMidpoint(radius.vertices, hand),
        [`hip${side}`]: closestSurfaceMidpoint(pelvis.vertices, femur.vertices),
        [`knee${side}`]: closestSurfaceMidpoint(femur.vertices, tibia.vertices),
        [`ankle${side}`]: closestSurfaceMidpoint(tibia.vertices, talus.vertices)
      };
    };
    body.partBounds = partBounds;
    const neckSeam = closestSurfaceMidpoint(bone('C7').vertices, bone('T1').vertices);
    body.pivots = { neck: [0, neckSeam[1], neckSeam[2]], ...sidePivots('L'), ...sidePivots('R') };
    body.meshBounds = mergedBounds(meshes, () => true);
    body.namedObjects = byName;
  }
  function transformBonePoint(point, body, name) {
    const value = body.boneTransforms[name];
    return value ? SkeletonFitBones.transformPoint(point, body.partBounds.get(name).center, value) : point;
  }
  function posedBonePoint(point, body, name) {
    return transformJointChain(transformBonePoint(point, body, name), body, boneChain(name));
  }
  function packGeometry(body) {
    let vertexCount = 0;
    for (const obj of body.meshes) vertexCount += obj.faces.length * 3;
    const positions = new Float32Array(vertexCount * 3);
    const normals = new Float32Array(vertexCount * 3);
    const colors = new Float32Array(vertexCount * 3);
    let cursor = 0;
    body.pickMeshes = [];
    for (const obj of body.meshes) {
      const selected = body.selectedBones.has(obj.name);
      const color = selected ? [1, 0.52, 0.12] : (COLORS[obj.category] || [0.80, 0.77, 0.68]);
      const vertices = obj.vertices.map(point => posedBonePoint(point, body, obj.name));
      body.pickMeshes.push({ name: obj.name, vertices, faces: obj.faces, box: bounds(vertices) });
      for (const face of obj.faces) {
        const q = face.map(index => vertices[index]);
        const a = q[0], b = q[1], c = q[2];
        const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
        const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const length = Math.hypot(nx, ny, nz) || 1;
        nx /= length; ny /= length; nz /= length;
        for (const p of q) {
          positions[cursor] = p[0]; normals[cursor] = nx; colors[cursor++] = color[0];
          positions[cursor] = p[1]; normals[cursor] = ny; colors[cursor++] = color[1];
          positions[cursor] = p[2]; normals[cursor] = nz; colors[cursor++] = color[2];
        }
      }
    }
    return { positions, normals, colors, vertexCount };
  }
  function jointMarkerPoints(body, activeJoint) {
    const entries = JOINT_MARKERS;
    const positions = new Float32Array(entries.length * 3);
    const normals = new Float32Array(entries.length * 3);
    const colors = new Float32Array(entries.length * 3);
    let n = 0;
    for (const [label, pivotId, chain] of entries) {
      const p = transformJointChain(body.pivots[pivotId], body, chain);
      const selected = label === activeJoint;
      positions.set(p, n);
      normals.set([0, 1, 0], n);
      colors.set(selected ? [0.88, 0.48, 0.08] : [0.45, 0.53, 0.59], n);
      n += 3;
    }
    return { positions, normals, colors, count: entries.length };
  }
  function resetPose(body) {
    body.joints = createJointState();
  }
  function applyPosePreset(body, preset) {
    resetPose(body);
    body.tilt = 0;
    const set = (key, values) => { body.joints[key] = values.slice(); };
    if (preset === 'sitting') {
      set('hipL', [-78, 0, 0]); set('hipR', [-78, 0, 0]);
      set('kneeL', [78, 0, 0]); set('kneeR', [78, 0, 0]);
      set('shoulderL', [0, 0, -22]); set('shoulderR', [0, 0, 22]);
    } else if (preset === 'squatting') {
      set('hipL', [-55, 0, -12]); set('hipR', [-55, 0, 12]);
      set('kneeL', [100, 0, 0]); set('kneeR', [100, 0, 0]);
      set('ankleL', [-38, 0, 0]); set('ankleR', [-38, 0, 0]);
      set('shoulderL', [0, 0, -35]); set('shoulderR', [0, 0, 35]);
    } else if (preset === 'kneeling') {
      set('hipL', [-25, 0, -8]); set('hipR', [-25, 0, 8]);
      set('kneeL', [125, 0, 0]); set('kneeR', [125, 0, 0]);
      set('ankleL', [-95, 0, 0]); set('ankleR', [-95, 0, 0]);
    } else if (preset === 'allfours') {
      set('hipL', [-72, 0, -10]); set('hipR', [-72, 0, 10]);
      set('kneeL', [95, 0, 0]); set('kneeR', [95, 0, 0]);
      set('shoulderL', [0, 0, -58]); set('shoulderR', [0, 0, 58]);
      set('elbowL', [0, 0, -18]); set('elbowR', [0, 0, 18]);
    } else if (preset === 'elbowsKnees') {
      set('hipL', [-68, 0, -8]); set('hipR', [-68, 0, 8]);
      set('kneeL', [100, 0, 0]); set('kneeR', [100, 0, 0]);
      set('shoulderL', [0, 0, -62]); set('shoulderR', [0, 0, 62]);
      set('elbowL', [0, 0, -82]); set('elbowR', [0, 0, 82]);
    } else if (preset === 'onBelly') {
      body.tilt = 90;
      set('hipL', [-8, 0, -8]); set('hipR', [-8, 0, 8]);
      set('kneeL', [28, 0, 0]); set('kneeR', [28, 0, 0]);
    } else if (preset === 'onBack') {
      body.tilt = -90;
      set('hipL', [12, 0, -8]); set('hipR', [12, 0, 8]);
      set('kneeL', [-32, 0, 0]); set('kneeR', [-32, 0, 0]);
    } else if (preset === 'armsRaised') {
      set('shoulderL', [0, 0, 145]); set('shoulderR', [0, 0, -145]);
    }
    updateGroundHeight(body);
  }
  function transformLocalToWorld(body, p) {
    const q = rotatePoint(p, [0, 0, 0], [body.tilt, body.yaw, 0]);
    return [q[0] + body.worldX, q[1] + body.worldY, q[2] + body.worldZ];
  }
  function boneCenter(body, predicate) {
    return mergedBounds(body.meshes, predicate).center;
  }
  function footTip(body, side) {
    const box = mergedBounds(body.meshes, name => isFootBone(name) && name.endsWith(`_${side}`));
    return [box.center[0], box.center[1], box.max[2]];
  }
  function distance3(a, b) {
    return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  }
  function targetLocalPoint(body, target) {
    const pivot = id => body.pivots[id];
    const joint = (name, chain = []) => transformJointChain(pivot(name), body, chain);
    switch (target) {
      case 'head': return posedBonePoint(body.partBounds.get('Head').center, body, 'Head');
      case 'neck': return pivot('neck');
      case 'chest': return boneCenter(body, name => /^T\d+$|^Rib|^Sternum$/.test(name));
      case 'pelvis': return boneCenter(body, name => /^Pelvis_|^Sacrum$/.test(name));
      case 'shoulderL': return joint('shoulderL', ['girdleL']); case 'shoulderR': return joint('shoulderR', ['girdleR']);
      case 'elbowL': return joint('elbowL', ['girdleL', 'shoulderL']); case 'elbowR': return joint('elbowR', ['girdleR', 'shoulderR']);
      case 'handL': return posedBonePoint(body.partBounds.get('HandDistP3_L').center, body, 'HandDistP3_L');
      case 'handR': return posedBonePoint(body.partBounds.get('HandDistP3_R').center, body, 'HandDistP3_R');
      case 'hipL': return pivot('hipL'); case 'hipR': return pivot('hipR');
      case 'kneeL': return joint('kneeL', ['hipL']); case 'kneeR': return joint('kneeR', ['hipR']);
      case 'footL': return transformJointChain(footTip(body, 'L'), body, ['hipL', 'kneeL', 'ankleL']);
      case 'footR': return transformJointChain(footTip(body, 'R'), body, ['hipR', 'kneeR', 'ankleR']);
      default: return [0, 0, 0];
    }
  }
  function limbReach(body, limb) {
    const side = limb.endsWith('L') ? 'L' : 'R';
    if (limb.startsWith('hand')) {
      const girdle = `girdle${side}`, shoulderId = `shoulder${side}`, elbowId = `elbow${side}`, wristId = `wrist${side}`;
      const shoulder = transformJointChain(body.pivots[shoulderId], body, [girdle]);
      const elbow = transformJointChain(body.pivots[elbowId], body, [girdle, shoulderId]);
      const wrist = transformJointChain(body.pivots[wristId], body, [girdle, shoulderId, elbowId]);
      const tip = body.partBounds.get(`HandDistP3_${side}`).center;
      const endpoint = posedBonePoint(tip, body, `HandDistP3_${side}`);
      return { base: shoulder, endpoint, maximum: distance3(shoulder, elbow) + distance3(elbow, wrist) + distance3(wrist, endpoint) };
    }
    const hip = body.pivots[`hip${side}`];
    const knee = body.pivots[`knee${side}`];
    const ankle = body.pivots[`ankle${side}`];
    const tip = footTip(body, side);
    return {
      base: hip,
      endpoint: transformJointChain(tip, body, [`hip${side}`, `knee${side}`, `ankle${side}`]),
      maximum: distance3(hip, knee) + distance3(knee, ankle) + distance3(ankle, tip)
    };
  }
  function targetRadius(target) {
    if (target === 'head') return 0.105;
    if (target === 'chest') return 0.17;
    if (target === 'pelvis') return 0.13;
    if (target.startsWith('hand')) return 0.045;
    if (target.startsWith('foot')) return 0.065;
    if (target.startsWith('shoulder') || target.startsWith('hip')) return 0.065;
    if (target.startsWith('elbow') || target.startsWith('knee') || target === 'neck') return 0.045;
    return 0.05;
  }
  function evaluateReach(source, target, limbName, targetName, tolerance) {
    const limb = limbReach(source, limbName);
    const base = transformLocalToWorld(source, limb.base);
    const endpoint = transformLocalToWorld(source, limb.endpoint);
    const targetPoint = transformLocalToWorld(target, targetLocalPoint(target, targetName));
    const surfaceGap = Math.max(0, distance3(base, targetPoint) - targetRadius(targetName));
    const endpointGap = Math.max(0, distance3(endpoint, targetPoint) - targetRadius(targetName));
    return {
      surfaceGap, endpointGap, maximum: limb.maximum,
      reachable: surfaceGap <= limb.maximum + tolerance,
      inContact: endpointGap <= tolerance
    };
  }
  function serializeOBJ(meshes, body) {
    const fmt = n => Math.abs(n) < 5e-11 ? '0.0000000000' : n.toFixed(10);
    const output = ['# Fitted Blue skeleton; units m; axes X right, Y up, Z forward.', 'mtllib standard_blue.mtl', 'usemtl standard_blue'];
    let index = 1;
    for (const obj of meshes) {
      output.push('', `o ${obj.name}`, `g ${obj.name}`);
      for (const v of obj.vertices) {
        const p = posedBonePoint(v, body, obj.name);
        output.push(`v ${fmt(p[0])} ${fmt(p[1])} ${fmt(p[2])}`);
      }
      for (const face of obj.faces) output.push(`f ${face.map(i => i + index).join(' ')}`);
      index += obj.vertices.length;
    }
    return output.join('\n') + '\n';
  }
  function buildFitJson(body, targetNames, sourceEntry) {
    const jointPoints = Object.fromEntries(Object.entries(body.pivots).map(([key, point]) => [key, point]));
    const out = {
      name: `standard_blue_${body.sex}_${body.height.toFixed(2)}m`, sex: body.sex, license: 'CC BY 4.0', units: 'm',
      axes: { x: 'right', y: 'up', z: 'forward' }, profile_height_m: body.height,
      mesh_objects: body.meshes.length, mesh_vertices: body.sourceMesh.vertexCount,
      mesh_bounds_m: body.meshBounds, target_measurements_m: { names: targetNames, requested: body.fit.requestedArray, fitted: body.fit.fittedArray },
      vertical_map_source_y_m: body.fit.sourceY, vertical_map_target_y_m: body.fit.targetY,
      transform_parameters: {
        height_scale: body.fit.heightScale, head_scale: body.fit.headScale,
        hip_scale: body.fit.hipScale, shoulder_scale: body.fit.shoulderScale, arm_scale: body.fit.armScale
      },
      joint_pivots_m: jointPoints, joint_angles_degrees: body.joints, bone_transforms: body.boneTransforms, bilateral_symmetry: body.symmetry,
      world_transform: { x_m: body.worldX, y_m: body.worldY, z_m: body.worldZ, yaw_degrees: body.yaw, tilt_degrees: body.tilt }
    };
    if (sourceEntry?.templateOffsets) {
      out.skeleton_template = {
        version: 1,
        sex: body.sex,
        default_height_m: sourceEntry.rawMeta.default_height_m,
        symmetry: sourceEntry.templateSymmetry,
        bone_transforms: SkeletonFitTemplates.cloneOffsets(sourceEntry.templateOffsets)
      };
    }
    return out;
  }

  function localRay(body, ray) {
    const [rx, ry, rz] = eulerDegrees(body);
    const undo = point => rotatePoint(rotatePoint(point, [0, 0, 0], [0, -ry, 0]), [0, 0, 0], [-rx, 0, 0]);
    return { eye: undo(ray.eye.map((n, i) => n - [body.worldX, body.worldY, body.worldZ][i])), dir: undo(ray.dir) };
  }
  function rayBox(ray, box, maximum) {
    let near = 0, far = maximum;
    for (let i = 0; i < 3; i++) {
      if (Math.abs(ray.dir[i]) < 1e-10) {
        if (ray.eye[i] < box.min[i] || ray.eye[i] > box.max[i]) return false;
        continue;
      }
      let a = (box.min[i] - ray.eye[i]) / ray.dir[i], b = (box.max[i] - ray.eye[i]) / ray.dir[i];
      if (a > b) [a, b] = [b, a];
      near = Math.max(near, a); far = Math.min(far, b);
      if (far < near) return false;
    }
    return true;
  }
  function rayTriangle(ray, a, b, c) {
    const edge1 = b.map((n, i) => n - a[i]), edge2 = c.map((n, i) => n - a[i]);
    const cross = [ray.dir[1] * edge2[2] - ray.dir[2] * edge2[1], ray.dir[2] * edge2[0] - ray.dir[0] * edge2[2], ray.dir[0] * edge2[1] - ray.dir[1] * edge2[0]];
    const det = edge1.reduce((sum, n, i) => sum + n * cross[i], 0);
    if (Math.abs(det) < 1e-12) return Infinity;
    const tvec = a.map((n, i) => ray.eye[i] - n);
    const u = tvec.reduce((sum, n, i) => sum + n * cross[i], 0) / det;
    if (u < 0 || u > 1) return Infinity;
    const q = [tvec[1] * edge1[2] - tvec[2] * edge1[1], tvec[2] * edge1[0] - tvec[0] * edge1[2], tvec[0] * edge1[1] - tvec[1] * edge1[0]];
    const v = ray.dir.reduce((sum, n, i) => sum + n * q[i], 0) / det;
    if (v < 0 || u + v > 1) return Infinity;
    const t = edge2.reduce((sum, n, i) => sum + n * q[i], 0) / det;
    return t > 1e-6 ? t : Infinity;
  }
  function hitRay(bodies, worldRay) {
    let best = null, nearest = Infinity;
    for (const body of bodies) {
      const ray = localRay(body, worldRay);
      for (const mesh of body.pickMeshes) {
        if (!rayBox(ray, mesh.box, nearest)) continue;
        for (const [a, b, c] of mesh.faces) {
          const t = rayTriangle(ray, mesh.vertices[a], mesh.vertices[b], mesh.vertices[c]);
          if (t < nearest) { nearest = t; best = { body, name: mesh.name, distance: t }; }
        }
      }
    }
    return best;
  }
  function surfaceGapBetween(a, b) {
    // Nearest vertex-to-vertex distance between two meshes' pickable pieces,
    // using a spatial bucket so it stays fast for high-poly scans.
    const cellSize = 0.05;
    const buckets = new Map();
    const bucket = (p) => {
      const k = `${Math.floor(p[0] / cellSize)},${Math.floor(p[1] / cellSize)},${Math.floor(p[2] / cellSize)}`;
      if (!buckets.has(k)) buckets.set(k, []);
      buckets.get(k).push(p);
    };
    for (const mesh of b.pickMeshes) for (const p of mesh.vertices) bucket(p);
    let best = Infinity;
    const check = (p) => {
      const cx = Math.floor(p[0] / cellSize), cy = Math.floor(p[1] / cellSize), cz = Math.floor(p[2] / cellSize);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
        const candidates = buckets.get(`${cx + dx},${cy + dy},${cz + dz}`);
        if (!candidates) continue;
        for (const q of candidates) {
          const x = p[0] - q[0], y = p[1] - q[1], z = p[2] - q[2];
          const d = Math.sqrt(x * x + y * y + z * z);
          if (d < best) best = d;
        }
      }
    };
    for (const mesh of a.pickMeshes) for (const p of mesh.vertices) check(p);
    return best;
  }

  return {
    JOINT_NAMES, JOINT_MARKERS, COLORS,
    transformJointChain, isFootBone, boneChain, bounds, localBoxCorners,
    updateGroundHeight, worldBounds, mergedBounds, createJointState,
    closestSurfaceMidpoint, buildPivots, transformBonePoint, posedBonePoint,
    packGeometry, jointMarkerPoints, resetPose, applyPosePreset,
    transformLocalToWorld, targetLocalPoint, limbReach, targetRadius,
    evaluateReach, serializeOBJ, buildFitJson, hitRay, surfaceGapBetween
  };
})();
