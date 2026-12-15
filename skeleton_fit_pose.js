'use strict';

const SkeletonFitPose = (() => {
  const JOINT_NAMES = ['neck', 'girdleL', 'shoulderL', 'elbowL', 'wristL', 'girdleR', 'shoulderR', 'elbowR', 'wristR', 'hipL', 'kneeL', 'ankleL', 'hipR', 'kneeR', 'ankleR'];
  const JOINT_MARKERS = [
    ['neck', 'neck', []],
    ['girdleL', 'girdleL', []], ['shoulderL', 'shoulderL', ['girdleL']], ['elbowL', 'elbowL', ['girdleL', 'shoulderL']], ['wristL', 'wristL', ['girdleL', 'shoulderL', 'elbowL']],
    ['girdleR', 'girdleR', []], ['shoulderR', 'shoulderR', ['girdleR']], ['elbowR', 'elbowR', ['girdleR', 'shoulderR']], ['wristR', 'wristR', ['girdleR', 'shoulderR', 'elbowR']],
    ['hipL', 'hipL', []], ['kneeL', 'kneeL', ['hipL']], ['ankleL', 'ankleL', ['hipL', 'kneeL']],
    ['hipR', 'hipR', []], ['kneeR', 'kneeR', ['hipR']], ['ankleR', 'ankleR', ['hipR', 'kneeR']]
  ];
  const STANDARD_PATH = Object.fromEntries(JOINT_MARKERS.map(([id, , chain]) => [id, chain.concat([id])]));
  const JOINT_ANCHOR = { neck: 'T1' };
  for (const side of ['L', 'R']) {
    Object.assign(JOINT_ANCHOR, {
      [`girdle${side}`]: 'Sternum', [`shoulder${side}`]: `Scapula_${side}`, [`elbow${side}`]: `Humerus_${side}`, [`wrist${side}`]: `Radius_${side}`,
      [`hip${side}`]: `Pelvis_${side}`, [`knee${side}`]: `Femur_${side}`, [`ankle${side}`]: `Tibia_${side}`
    });
  }
  const D2R = Math.PI / 180, R2D = 180 / Math.PI;
  const IDENTITY = [1, 0, 0, 0, 1, 0, 0, 0, 1], ZERO = [0, 0, 0], EMPTY = [];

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

  function eulerMatrix(d) {
    const cx = Math.cos(d[0] * D2R), sx = Math.sin(d[0] * D2R), cy = Math.cos(d[1] * D2R), sy = Math.sin(d[1] * D2R), cz = Math.cos(d[2] * D2R), sz = Math.sin(d[2] * D2R);
    return [cz * cy, cz * sy * sx - sz * cx, cz * sy * cx + sz * sx, sz * cy, sz * sy * sx + cz * cx, sz * sy * cx - cz * sx, -sy, cy * sx, cy * cx];
  }
  function matrixToEuler(m) {
    const sy = Math.max(-1, Math.min(1, -m[6]));
    if (Math.abs(sy) > 0.999999) return [Math.atan2(sy * m[1], m[4]) * R2D, sy * 90, 0];
    return [Math.atan2(m[7], m[8]) * R2D, Math.asin(sy) * R2D, Math.atan2(m[3], m[0]) * R2D];
  }
  function unit(v) {
    const n = Math.hypot(v[0] || 0, v[1] || 0, v[2] || 0);
    return n > 1e-9 ? [v[0] / n, v[1] / n, v[2] / n] : [0, 0, 1];
  }
  function axisMatrix(axis, degrees) {
    const [x, y, z] = unit(axis), c = Math.cos(degrees * D2R), s = Math.sin(degrees * D2R), k = 1 - c;
    return [c + x * x * k, x * y * k - z * s, x * z * k + y * s, y * x * k + z * s, c + y * y * k, y * z * k - x * s, z * x * k - y * s, z * y * k + x * s, c + z * z * k];
  }
  function mul(a, b) {
    const o = new Array(9);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c];
    return o;
  }
  const transpose = m => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
  const mulVec = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
  function twistAngle(m, axis) {
    const a = unit(axis), tr = m[0] + m[4] + m[8];
    let w, x, y, z;
    if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; w = s / 4; x = (m[7] - m[5]) / s; y = (m[2] - m[6]) / s; z = (m[3] - m[1]) / s; }
    else if (m[0] > m[4] && m[0] > m[8]) { const s = Math.sqrt(1 + m[0] - m[4] - m[8]) * 2; w = (m[7] - m[5]) / s; x = s / 4; y = (m[1] + m[3]) / s; z = (m[2] + m[6]) / s; }
    else if (m[4] > m[8]) { const s = Math.sqrt(1 + m[4] - m[0] - m[8]) * 2; w = (m[2] - m[6]) / s; x = (m[1] + m[3]) / s; y = s / 4; z = (m[5] + m[7]) / s; }
    else { const s = Math.sqrt(1 + m[8] - m[0] - m[4]) * 2; w = (m[3] - m[1]) / s; x = (m[2] + m[6]) / s; y = (m[5] + m[7]) / s; z = s / 4; }
    const dot = x * a[0] + y * a[1] + z * a[2];
    if (Math.abs(dot) < 1e-12 && Math.abs(w) < 1e-12) return 0;
    let deg = 2 * Math.atan2(dot, w) * R2D;
    if (deg > 180) deg -= 360;
    if (deg <= -180) deg += 360;
    return deg;
  }
  function rotationAngle(m) {
    return Math.acos(Math.max(-1, Math.min(1, (m[0] + m[4] + m[8] - 1) / 2))) * R2D;
  }

  const stockHome = name => { const chain = boneChain(name); return chain[chain.length - 1] || null; };
  const stockUp = id => { const chain = STANDARD_PATH[id]; return chain && chain.length > 1 ? chain[chain.length - 2] : null; };
  function boneHome(body, name) {
    const moved = body.boneHome && body.boneHome[name];
    return moved === undefined ? stockHome(name) : moved === 'none' ? null : moved;
  }
  function buildPaths(body) {
    const customs = body.customJoints || EMPTY, metas = body.jointMeta || EMPTY;
    const cache = { rev: body.jointsRev || 0, src: customs, count: customs.length, bone: new Map(), joint: new Map(), cyclic: false };
    const byId = new Map(customs.map(j => [j.id, j]));
    const claims = new Map();
    for (const j of customs) for (const name of j.children || EMPTY) {
      if (!claims.has(name)) claims.set(name, []);
      claims.get(name).push(j);
    }
    const visiting = new Set();
    const boneP = (name, skip) => {
      if (!skip && cache.bone.has(name)) return cache.bone.get(name);
      const key = skip ? `b:${name}|${skip}` : `b:${name}`;
      if (visiting.has(key)) { cache.cyclic = true; return EMPTY; }
      visiting.add(key);
      let path = null, owner = null;
      for (const j of claims.get(name) || EMPTY) {
        if (j.id === skip) continue;
        const candidate = jointP(j.id);
        if (!path || candidate.length >= path.length) { path = candidate; owner = j; }
      }
      const home = boneHome(body, name), last = skip && home === skip ? stockUp(skip) : home;
      if (!path) path = last ? jointP(last) : EMPTY;
      else if (last && !path.includes(last)) {
        const own = jointP(last), seat = boneHome(body, owner.bone);
        if (own.includes(owner.id)) path = own;
        else if (!seat || path.includes(seat)) path = path.concat(own.filter(id => !path.includes(id)));
      }
      visiting.delete(key);
      if (!skip) cache.bone.set(name, path);
      return path;
    };
    const jointP = id => {
      if (cache.joint.has(id)) return cache.joint.get(id);
      if (visiting.has(`j:${id}`)) { cache.cyclic = true; return [id]; }
      visiting.add(`j:${id}`);
      const custom = byId.get(id), parent = custom ? custom.parent : (metas[id] || EMPTY).parent;
      let base = EMPTY;
      if (parent === 'body') base = EMPTY;
      else if (parent && parent !== id && (byId.has(parent) || JOINT_ANCHOR[parent])) base = jointP(parent);
      else if (custom) base = custom.bone ? boneP(custom.bone, id) : EMPTY;
      else if (JOINT_ANCHOR[id]) base = boneP(JOINT_ANCHOR[id], id);
      if (base.includes(id)) cache.cyclic = true;
      const path = base.filter(other => other !== id).concat([id]);
      visiting.delete(`j:${id}`);
      cache.joint.set(id, path);
      return path;
    };
    for (const mesh of body.meshes || EMPTY) boneP(mesh.name);
    for (const id of JOINT_NAMES) jointP(id);
    for (const j of customs) jointP(j.id);
    cache.boneP = boneP; cache.jointP = jointP;
    return cache;
  }
  function paths(body) {
    const customs = body.customJoints || EMPTY;
    if (!customs.length && !body.jointsWired) return null;
    const cache = body.rigPaths;
    if (cache && cache.src === customs && cache.count === customs.length && cache.rev === (body.jointsRev || 0)) return cache;
    return (body.rigPaths = buildPaths(body));
  }
  function bonePath(body, name) {
    const cache = paths(body);
    return cache ? cache.boneP(name) : boneChain(name);
  }
  function jointPath(body, id) {
    const cache = paths(body);
    return cache ? cache.jointP(id) : (STANDARD_PATH[id] || [id]);
  }
  function hasCycle(body) {
    const cache = paths(body);
    return Boolean(cache && cache.cyclic);
  }
  function jointIds(body) {
    return JOINT_NAMES.concat((body.customJoints || EMPTY).map(j => j.id));
  }

  function chainAffine(body, chain, upto = chain.length) {
    let m = IDENTITY, t = ZERO, mc = IDENTITY;
    for (let k = 0; k < upto; k++) {
      const id = chain[k], op = body.jointOps && body.jointOps[id], p = body.pivots[id] || ZERO;
      const c = [m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + t[0], m[3] * p[0] + m[4] * p[1] + m[5] * p[2] + t[1], m[6] * p[0] + m[7] * p[1] + m[8] * p[2] + t[2]];
      const carried = Boolean(op && !op.body), frame = carried ? m : mc, turn = op ? op.m : eulerMatrix(body.joints[id] || ZERO);
      const r = frame === IDENTITY ? turn : mul(mul(frame, turn), transpose(frame));
      const s = !op || !op.shift ? ZERO : frame === IDENTITY ? op.shift : mulVec(frame, op.shift);
      const rc = mulVec(r, c), rt = mulVec(r, t);
      t = [rt[0] + c[0] - rc[0] + s[0], rt[1] + c[1] - rc[1] + s[1], rt[2] + c[2] - rc[2] + s[2]];
      m = mul(r, m);
      if (carried) mc = mul(r, mc);
    }
    return { m, t, mc };
  }
  const apply = (xf, p) => {
    const m = xf.m, t = xf.t;
    return [m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + t[0], m[3] * p[0] + m[4] * p[1] + m[5] * p[2] + t[1], m[6] * p[0] + m[7] * p[1] + m[8] * p[2] + t[2]];
  };
  const applyInverse = (xf, p) => {
    const m = xf.m, x = p[0] - xf.t[0], y = p[1] - xf.t[1], z = p[2] - xf.t[2];
    return [m[0] * x + m[3] * y + m[6] * z, m[1] * x + m[4] * y + m[7] * z, m[2] * x + m[5] * y + m[8] * z];
  };
  function boneAffine(body, name, memo) {
    const path = bonePath(body, name);
    if (!memo) return chainAffine(body, path);
    const key = path.join('>');
    let xf = memo.get(key);
    if (!xf) { xf = chainAffine(body, path); memo.set(key, xf); }
    return xf;
  }
  function jointFrame(body, id) {
    const path = jointPath(body, id), op = body.jointOps && body.jointOps[id];
    const xf = chainAffine(body, path, path.length - 1);
    return { origin: apply(xf, body.pivots[id] || ZERO), m: op && !op.body ? xf.m : xf.mc, xf };
  }
  function movedBones(body, id) {
    return (body.meshes || EMPTY).filter(mesh => bonePath(body, mesh.name).includes(id)).map(mesh => mesh.name);
  }
  const jointPoint = (body, id) => jointFrame(body, id).origin;
  const posePoint = (body, name, p) => apply(boneAffine(body, name), p);
  const unposePoint = (body, name, p) => applyInverse(boneAffine(body, name), p);

  return {
    JOINT_NAMES, JOINT_MARKERS, JOINT_ANCHOR, IDENTITY, isFootBone, boneChain,
    eulerMatrix, matrixToEuler, axisMatrix, unit, mul, transpose, mulVec, twistAngle, rotationAngle,
    stockHome, boneHome, bonePath, jointPath, hasCycle, jointIds, chainAffine, apply, applyInverse, boneAffine,
    jointFrame, jointPoint, posePoint, unposePoint, movedBones
  };
})();

if (typeof module !== 'undefined') module.exports = SkeletonFitPose;
