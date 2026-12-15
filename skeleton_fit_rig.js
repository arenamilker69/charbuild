'use strict';

const SkeletonFitRig = (() => {
  const P = SkeletonFitPose;
  const { JOINT_NAMES, JOINT_MARKERS, isFootBone, boneChain } = P;
  const COLORS = {
    head: [0.82, 0.69, 0.48], neck: [0.89, 0.76, 0.56], torso: [0.78, 0.80, 0.77],
    arm: [0.89, 0.77, 0.58], leg: [0.76, 0.72, 0.61], hip: [0.70, 0.78, 0.82], shoulder: [0.76, 0.80, 0.77]
  };
  const TINT = [0.63, 0.50, 0.90];
  const rotatePoint = (point, pivot, degrees) => SkeletonFitCamera.rotatePoint(point, pivot, degrees);

  const transformJointChain = (point, body, chain) => P.apply(P.chainAffine(body, chain), point);
  function worldToBodyLocal(body, world) {
    const a = rotatePoint([world[0] - body.worldX, world[1] - body.worldY, world[2] - body.worldZ], [0, 0, 0], [0, -body.yaw, 0]);
    return rotatePoint(a, [0, 0, 0], [-body.tilt, 0, 0]);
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
      const point = (part, a, b) => { const ball = balls[`${part}${side}`]; return ball ? ball.point.slice() : closestSurfaceMidpoint(a, b); };
      return {
        [`girdle${side}`]: closestSurfaceMidpoint(bone('Sternum').vertices, clavicle.vertices),
        [`shoulder${side}`]: point('shoulder', scapula.vertices, humerus.vertices),
        [`elbow${side}`]: point('elbow', humerus.vertices, radius.vertices),
        [`wrist${side}`]: point('wrist', radius.vertices, hand),
        [`hip${side}`]: point('hip', pelvis.vertices, femur.vertices),
        [`knee${side}`]: point('knee', femur.vertices, tibia.vertices),
        [`ankle${side}`]: point('ankle', tibia.vertices, talus.vertices)
      };
    };
    body.partBounds = partBounds;
    const balls = SkeletonFitBalls.forBody(body);
    const neckSeam = closestSurfaceMidpoint(bone('C7').vertices, bone('T1').vertices);
    body.pivots = { neck: [0, neckSeam[1], neckSeam[2]], ...sidePivots('L'), ...sidePivots('R') };
    body.stockPivots = { ...body.pivots };
    body.stockBalls = balls;
    body.meshBounds = mergedBounds(meshes, () => true);
    body.namedObjects = byName;
  }
  function transformBonePoint(point, body, name) {
    const value = body.boneTransforms[name];
    return value ? SkeletonFitBones.transformPoint(point, body.partBounds.get(name).center, value) : point;
  }
  function posedBonePoint(point, body, name) {
    return P.posePoint(body, name, transformBonePoint(point, body, name));
  }
  function packGeometry(body) {
    let vertexCount = 0;
    for (const obj of body.meshes) vertexCount += obj.faces.length * 3;
    const positions = new Float32Array(vertexCount * 3);
    const normals = new Float32Array(vertexCount * 3);
    const colors = new Float32Array(vertexCount * 3);
    const memo = new Map(), tint = body.jointTint;
    let cursor = 0;
    body.pickMeshes = [];
    for (const obj of body.meshes) {
      const selected = body.selectedBones.has(obj.name);
      const color = selected ? [1, 0.52, 0.12] : tint && tint.has(obj.name) ? TINT : (COLORS[obj.category] || [0.80, 0.77, 0.68]);
      const { m, t } = P.boneAffine(body, obj.name, memo);
      const offset = body.boneTransforms[obj.name], center = offset ? body.partBounds.get(obj.name).center : null;
      const source = obj.vertices, count = source.length, vertices = new Array(count);
      const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < count; i++) {
        const p = offset ? SkeletonFitBones.transformPoint(source[i], center, offset) : source[i];
        const x = m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + t[0], y = m[3] * p[0] + m[4] * p[1] + m[5] * p[2] + t[1], z = m[6] * p[0] + m[7] * p[1] + m[8] * p[2] + t[2];
        vertices[i] = [x, y, z];
        if (x < min[0]) min[0] = x; if (x > max[0]) max[0] = x;
        if (y < min[1]) min[1] = y; if (y > max[1]) max[1] = y;
        if (z < min[2]) min[2] = z; if (z > max[2]) max[2] = z;
      }
      body.pickMeshes.push({ name: obj.name, vertices, faces: obj.faces, box: { min, max, center: min.map((v, i) => (v + max[i]) * 0.5) } });
      const cr = color[0], cg = color[1], cb = color[2], faces = obj.faces;
      for (let f = 0; f < faces.length; f++) {
        const face = faces[f], a = vertices[face[0]], b = vertices[face[1]], c = vertices[face[2]];
        const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
        const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const length = Math.hypot(nx, ny, nz) || 1;
        nx /= length; ny /= length; nz /= length;
        for (let k = 0; k < 3; k++) {
          const q = k === 0 ? a : k === 1 ? b : c;
          positions[cursor] = q[0]; normals[cursor] = nx; colors[cursor++] = cr;
          positions[cursor] = q[1]; normals[cursor] = ny; colors[cursor++] = cg;
          positions[cursor] = q[2]; normals[cursor] = nz; colors[cursor++] = cb;
        }
      }
    }
    return { positions, normals, colors, vertexCount };
  }
  function jointMarkerPoints(body, activeJoint) {
    const ids = P.jointIds(body), count = ids.length, alerts = body.jointAlerts;
    const positions = new Float32Array(count * 3), normals = new Float32Array(count * 3), colors = new Float32Array(count * 3);
    ids.forEach((id, i) => {
      const point = P.jointPoint(body, id);
      const color = id === activeJoint ? [0.88, 0.48, 0.08] : alerts && alerts.has(id) ? [0.84, 0.22, 0.24] : i >= JOINT_NAMES.length ? [0.55, 0.40, 0.78] : [0.45, 0.53, 0.59];
      positions.set(point, i * 3); normals.set([0, 1, 0], i * 3); colors.set(color, i * 3);
    });
    return { positions, normals, colors, count };
  }
  function resetPose(body) {
    body.joints = createJointState();
    body.jointSlide = {};
    for (const joint of body.customJoints || []) joint.value = [0, 0, 0];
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
    switch (target) {
      case 'head': return posedBonePoint(body.partBounds.get('Head').center, body, 'Head');
      case 'chest': return P.posePoint(body, 'Sternum', boneCenter(body, name => /^T\d+$|^Rib|^Sternum$/.test(name)));
      case 'pelvis': return P.posePoint(body, 'Sacrum', boneCenter(body, name => /^Pelvis_|^Sacrum$/.test(name)));
      case 'handL': return posedBonePoint(body.partBounds.get('HandDistP3_L').center, body, 'HandDistP3_L');
      case 'handR': return posedBonePoint(body.partBounds.get('HandDistP3_R').center, body, 'HandDistP3_R');
      case 'footL': return P.posePoint(body, 'Tal_L', footTip(body, 'L'));
      case 'footR': return P.posePoint(body, 'Tal_R', footTip(body, 'R'));
      default: return JOINT_NAMES.includes(target) ? P.jointPoint(body, target) : [0, 0, 0];
    }
  }
  function limbReach(body, limb) {
    const side = limb.endsWith('L') ? 'L' : 'R';
    if (limb.startsWith('hand')) {
      const shoulderId = `shoulder${side}`, elbowId = `elbow${side}`, wristId = `wrist${side}`;
      const shoulder = P.jointPoint(body, shoulderId), elbow = P.jointPoint(body, elbowId), wrist = P.jointPoint(body, wristId);
      const tip = body.partBounds.get(`HandDistP3_${side}`).center;
      const endpoint = posedBonePoint(tip, body, `HandDistP3_${side}`);
      return { base: shoulder, endpoint, maximum: distance3(shoulder, elbow) + distance3(elbow, wrist) + distance3(wrist, endpoint) };
    }
    const hip = body.pivots[`hip${side}`];
    const knee = body.pivots[`knee${side}`];
    const ankle = body.pivots[`ankle${side}`];
    const tip = footTip(body, side);
    return {
      base: P.jointPoint(body, `hip${side}`),
      endpoint: P.posePoint(body, `Tal_${side}`, tip),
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
    const memo = new Map();
    for (const obj of meshes) {
      output.push('', `o ${obj.name}`, `g ${obj.name}`);
      const xf = P.boneAffine(body, obj.name, memo);
      for (const v of obj.vertices) {
        const p = P.apply(xf, transformBonePoint(v, body, obj.name));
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
  function raySpan(body, name, worldRay) {
    const ray = localRay(body, worldRay), mesh = body.pickMeshes.find(item => item.name === name);
    let near = Infinity, far = -Infinity;
    for (const [a, b, c] of mesh ? mesh.faces : []) {
      const t = rayTriangle(ray, mesh.vertices[a], mesh.vertices[b], mesh.vertices[c]);
      if (t === Infinity) continue;
      near = Math.min(near, t); far = Math.max(far, t);
    }
    return near === Infinity ? null : { near, far };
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
    transformJointChain, worldToBodyLocal, isFootBone, boneChain, bounds, localBoxCorners,
    updateGroundHeight, worldBounds, mergedBounds, createJointState,
    closestSurfaceMidpoint, buildPivots, transformBonePoint, posedBonePoint,
    packGeometry, jointMarkerPoints, resetPose, applyPosePreset,
    transformLocalToWorld, targetLocalPoint, limbReach, targetRadius,
    evaluateReach, serializeOBJ, buildFitJson, hitRay, raySpan, surfaceGapBetween
  };
})();
