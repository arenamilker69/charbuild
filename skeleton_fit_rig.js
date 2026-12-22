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
  const ORIGIN = [0, 0, 0];
  const eulerDegrees = item => [item.rotX ?? item.tilt, item.rotY ?? item.yaw, item.rotZ ?? item.roll].map(n => (Number.isFinite(n) ? n : 0));
  const scales = item => [item.scaleX, item.scaleY, item.scaleZ].map(n => (Number.isFinite(n) && n ? n : 1));
  function unturn(item, vector) {
    const [rx, ry, rz] = eulerDegrees(item);
    return rotatePoint(rotatePoint(rotatePoint(vector, ORIGIN, [0, 0, -rz]), ORIGIN, [0, -ry, 0]), ORIGIN, [-rx, 0, 0]);
  }
  const worldToBodyLocal = (body, world) => unturn(body, [world[0] - body.worldX, world[1] - body.worldY, world[2] - body.worldZ]);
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
  function updateGroundHeight(body) {
    if (!body.meshBounds || body.grounded === false) return;
    const up = unturn(body, [0, 1, 0]), turn = eulerDegrees(body).join(), flesh = body.fleshPoints;
    let floor = Infinity;
    if (body.posedFloor && body.posedFloor.turn === turn) floor = body.posedFloor.y;
    else if (body.pickMeshes && body.pickMeshes.length) {
      for (const mesh of body.pickMeshes) for (const p of mesh.vertices) floor = Math.min(floor, p[0] * up[0] + p[1] * up[1] + p[2] * up[2]);
    } else floor = Math.min(...localBoxCorners(body.meshBounds).map(p => p[0] * up[0] + p[1] * up[1] + p[2] * up[2]));
    if (flesh) for (let i = 0; i < flesh.length; i += 3) floor = Math.min(floor, flesh[i] * up[0] + flesh[i + 1] * up[1] + flesh[i + 2] * up[2]);
    body.worldY = -floor;
  }
  function worldBounds(body) {
    const size = scales(body);
    const points = localBoxCorners(body.meshBounds).map(p => {
      const q = rotatePoint(p.map((n, i) => n * size[i]), ORIGIN, eulerDegrees(body));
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
  function closestSurfaceMidpoint(verticesA, verticesB, cellSize = 0.035) {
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
    const meshes = body.meshes, T = SkeletonFitJointTable;
    const byName = new Map(meshes.map(obj => [obj.name, obj]));
    const partBounds = new Map(meshes.map(obj => [obj.name, bounds(obj.vertices)]));
    const vertices = (what, side) => (what instanceof RegExp
      ? meshes.filter(obj => obj.name.endsWith(`_${side}`) && what.test(obj.name.slice(0, -2))).flatMap(obj => obj.vertices)
      : (byName.get(what.endsWith('_') ? what + side : what) || { vertices: [] }).vertices);
    body.partBounds = partBounds;
    const balls = SkeletonFitBalls.forBody(body), pivots = {};
    for (const id of JOINT_NAMES.slice().sort((x, y) => T.STANDARD_PATH[x].length - T.STANDARD_PATH[y].length)) {
      const side = T.sideOf(id), spec = T.PARTS[T.partOf(id)];
      if (balls[id]) { pivots[id] = balls[id].point.slice(); continue; }
      const [a, b] = spec.between.map(what => vertices(what, side));
      if (a.length && b.length) { const p = closestSurfaceMidpoint(a, b, 0.035 * Math.max(1, body.height / 2.5 || 1)); pivots[id] = spec.midline ? [0, p[1], p[2]] : p; }
      else if (spec.up && (spec.digit || spec.midline)) pivots[id] = pivots[T.STANDARD_PATH[id].slice(-2)[0]].slice();
      else throw new Error(side ? `Missing source bones needed to rig side ${side}.` : 'Missing source bones needed to rig the spine.');
    }
    body.pivots = pivots;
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
    const memo = new Map(), tint = body.jointTint, [ux, uy, uz] = unturn(body, [0, 1, 0]);
    let cursor = 0, floor = Infinity;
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
        if (x * ux + y * uy + z * uz < floor) floor = x * ux + y * uy + z * uz;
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
    body.posedFloor = { turn: eulerDegrees(body).join(), y: floor };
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
    return { positions, normals, colors, count, small: [SkeletonFitJointTable.MAIN.length, JOINT_NAMES.length], active: ids.indexOf(activeJoint) };
  }
  function resetPose(body) {
    body.joints = createJointState();
    body.jointSlide = {};
    for (const joint of body.customJoints || []) joint.value = [0, 0, 0];
  }
  const POSES = {
    sitting: { hip: [-85, 0, 0], knee: 90, shoulder: [110, 0, -78], elbow: 20 },
    squatting: { hip: [-100, 0, 12], knee: 120, ankle: -20, shoulder: [100, -60, -60], elbow: 30 },
    kneeling: { knee: 110, ankle: -20, toe1Mtp: -70, toe2Mtp: -40, toe3Mtp: -40, toe4Mtp: -40, toe5Mtp: -40, shoulder: [110, 0, -80], elbow: 10 },
    allfours: { tilt: 65, hip: [-65, 0, 0], knee: 90, ankle: 40, shoulder: [100, -65, -90], forearm: 80, wrist: [0, 70, 0] },
    elbowsKnees: { tilt: 102, hip: [-102, 0, 0], knee: 90, ankle: 40, shoulder: [115, -102, -90], elbow: 90, forearm: 80 },
    onBelly: { tilt: 90, knee: 20, ankle: 30, shoulder: [100, 0, -85] },
    onBack: { tilt: -90, hip: [-20, 0, 0], knee: 40, shoulder: [100, 0, -80] },
    armsRaised: { shoulder: [100, 0, 85] }
  };
  function applyPosePreset(body, preset) {
    resetPose(body);
    const pose = POSES[preset] || {}, parts = SkeletonFitJointTable.PARTS;
    body.tilt = pose.tilt || 0;
    for (const [part, value] of Object.entries(pose)) {
      if (!parts[part]) continue;
      for (const side of ['L', 'R']) {
        const id = part + side, found = body.stockBalls && body.stockBalls[id], base = parts[part].meta.axis;
        if (Array.isArray(value)) body.joints[id] = side === 'L' ? value.slice() : [value[0], -value[1], -value[2]];
        else body.joints[id] = P.matrixToEuler(P.axisMatrix(found && found.axis ? found.axis : side === 'L' ? base : [base[0], -base[1], -base[2]], value));
      }
    }
    updateGroundHeight(body);
  }
  function transformLocalToWorld(body, p) {
    const q = rotatePoint(p, ORIGIN, eulerDegrees(body));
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
      case 'neck': return P.jointPoint(body, 'c7t1');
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
      world_transform: { x_m: body.worldX, y_m: body.worldY, z_m: body.worldZ, yaw_degrees: body.yaw, tilt_degrees: body.tilt, roll_degrees: body.roll || 0, rotation_order: 'tilt about X, then yaw about Y, then roll about Z' }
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
    const size = scales(body), shift = body.key && body.center ? body.center : ORIGIN;
    const eye = unturn(body, ray.eye.map((n, i) => n - [body.worldX, body.worldY, body.worldZ][i])), dir = unturn(body, ray.dir);
    return { eye: eye.map((n, i) => n / size[i] + shift[i]), dir: dir.map((n, i) => n / size[i]) };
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
    packGeometry, jointMarkerPoints, resetPose, applyPosePreset, POSES,
    transformLocalToWorld, targetLocalPoint, limbReach, targetRadius,
    evaluateReach, serializeOBJ, buildFitJson, hitRay, raySpan, surfaceGapBetween
  };
})();
