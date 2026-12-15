'use strict';

const SkeletonFitJoints = (() => {
  const P = SkeletonFitPose;
  const { JOINT_NAMES } = P;
  const STANDARD = new Set(JOINT_NAMES);
  const TYPES = ['hinge', 'ball', 'slider', 'fixed'];
  const DOF = { hinge: 1, ball: 3, slider: 1, fixed: 0 };
  const HARD = { hinge: 180, ball: 180, slider: 0.5, fixed: 0 };
  const GENERIC = {
    hinge: { min: [-45, 0, 0], max: [45, 0, 0] }, ball: { min: [-45, -45, -45], max: [45, 45, 45] },
    slider: { min: [-0.02, 0, 0], max: [0.02, 0, 0] }, fixed: { min: [0, 0, 0], max: [0, 0, 0] }
  };
  const MAX_CUSTOM = 200;
  const LABELS = { neck: 'Neck' };
  for (const [side, word] of [['L', 'Left'], ['R', 'Right']]) {
    Object.assign(LABELS, {
      [`girdle${side}`]: `${word} collarbone / girdle`, [`shoulder${side}`]: `${word} shoulder joint`, [`elbow${side}`]: `${word} elbow`,
      [`wrist${side}`]: `${word} wrist`, [`hip${side}`]: `${word} hip`, [`knee${side}`]: `${word} knee`, [`ankle${side}`]: `${word} ankle`
    });
  }
  const ball = (min, max) => ({ type: 'ball', axis: [1, 0, 0], limits: { min, max } });
  const hinge = (axis, min, max) => ({ type: 'hinge', axis, limits: { min: [min, 0, 0], max: [max, 0, 0] } });
  const LEFT = {
    girdle: ball([-15, -25, -15], [15, 25, 30]), shoulder: ball([-90, -135, -100], [90, 45, 150]),
    elbow: hinge([0, 0, 1], -150, 0), wrist: ball([-90, -80, -45], [90, 80, 45]),
    hip: ball([-125, -45, -30], [30, 45, 45]), knee: hinge([1, 0, 0], -35, 150), ankle: hinge([1, 0, 0], -100, 60)
  };
  const num = (v, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
  const tidy = v => { const r = Math.round(v * 1e6) / 1e6; return r === 0 ? 0 : r; };
  const clampNum = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const cloneLimits = l => ({ min: l.min.slice(), max: l.max.slice() });
  const cloneMeta = m => ({ type: m.type, axis: m.axis.slice(), limits: cloneLimits(m.limits) });
  const counterpartId = id => (STANDARD.has(id) && /[LR]$/.test(id) ? id.slice(0, -1) + (id.endsWith('L') ? 'R' : 'L') : null);

  function canonical(axis, limits) {
    const a = P.unit(axis), big = [0, 1, 2].reduce((best, i) => (Math.abs(a[i]) > Math.abs(a[best]) + 1e-9 ? i : best), 0);
    if (a[big] >= 0) return { axis: a.map(tidy), limits };
    return { axis: a.map(n => tidy(-n)), limits: { min: [-limits.max[0], 0, 0], max: [-limits.min[0], 0, 0] } };
  }
  function mirrorMeta(m) {
    const l = m.limits;
    if (m.type === 'ball') return { type: 'ball', axis: m.axis.slice(), limits: { min: [l.min[0], -l.max[1], -l.max[2]], max: [l.max[0], -l.min[1], -l.min[2]] } };
    if (m.type === 'fixed') return cloneMeta(m);
    const axis = m.type === 'hinge' ? [m.axis[0], -m.axis[1], -m.axis[2]] : [-m.axis[0], m.axis[1], m.axis[2]];
    return { type: m.type, ...canonical(axis, cloneLimits(l)) };
  }
  const DEFAULT_META = { neck: ball([-60, -80, -45], [60, 80, 45]) };
  for (const [part, m] of Object.entries(LEFT)) { DEFAULT_META[`${part}L`] = cloneMeta(m); DEFAULT_META[`${part}R`] = mirrorMeta(m); }

  function ensure(body) {
    if (!Array.isArray(body.customJoints)) body.customJoints = [];
    if (!body.jointSlide) body.jointSlide = {};
    if (!body.boneHome) body.boneHome = {};
    if (!body.jointMeta) body.jointMeta = Object.fromEntries(JOINT_NAMES.map(id => [id, cloneMeta(DEFAULT_META[id])]));
    return body;
  }
  const custom = (body, id) => (body.customJoints || []).find(j => j.id === id) || null;
  const isStandard = id => STANDARD.has(id);
  const exists = (body, id) => STANDARD.has(id) || Boolean(custom(body, id));
  function meta(body, id) {
    ensure(body);
    return STANDARD.has(id) ? body.jointMeta[id] : custom(body, id);
  }
  const label = (body, id) => (STANDARD.has(id) ? LABELS[id] : (custom(body, id) || {}).name || id);
  const touch = body => {
    body.jointsRev = (body.jointsRev || 0) + 1;
    body.jointsWired = Object.keys(body.boneHome || {}).length > 0 || JOINT_NAMES.some(id => body.jointMeta && body.jointMeta[id].parent);
  };

  function normLimits(type, limits) {
    const hard = HARD[type], out = { min: [0, 0, 0], max: [0, 0, 0] };
    for (let i = 0; i < DOF[type]; i++) {
      const a = clampNum(num(limits && limits.min && limits.min[i]), -hard, hard), b = clampNum(num(limits && limits.max && limits.max[i]), -hard, hard);
      out.min[i] = tidy(Math.min(a, b)); out.max[i] = tidy(Math.max(a, b));
    }
    return out;
  }
  function clampValue(m, values) {
    const out = [0, 0, 0];
    for (let i = 0; i < DOF[m.type]; i++) out[i] = tidy(clampNum(num(values && values[i]), m.limits.min[i], m.limits.max[i]));
    return out;
  }
  function hingeEuler(axis, degrees) {
    const a = P.unit(axis);
    for (let i = 0; i < 3; i++) if (Math.abs(Math.abs(a[i]) - 1) < 1e-9) { const e = [0, 0, 0]; e[i] = tidy(degrees * Math.sign(a[i])); return e; }
    return P.matrixToEuler(P.axisMatrix(a, degrees)).map(tidy);
  }
  function rawValue(body, id) {
    const m = meta(body, id);
    if (!m) return [0, 0, 0];
    if (!STANDARD.has(id)) return [0, 1, 2].map(i => (i < DOF[m.type] ? num(m.value && m.value[i]) : 0));
    const euler = body.joints[id] || [0, 0, 0];
    if (m.type === 'ball') return euler.map(n => num(n));
    if (m.type === 'hinge') return [tidy(P.twistAngle(P.eulerMatrix(euler), m.axis)), 0, 0];
    if (m.type === 'slider') return [num(body.jointSlide[id]), 0, 0];
    return [0, 0, 0];
  }
  const value = (body, id) => rawValue(body, id);
  function setValue(body, id, values) {
    const m = meta(body, id);
    if (!m) return [0, 0, 0];
    const next = clampValue(m, values);
    if (!STANDARD.has(id)) { m.value = next; return next; }
    delete body.jointSlide[id];
    if (m.type === 'ball') body.joints[id] = next.slice();
    else if (m.type === 'hinge') body.joints[id] = hingeEuler(m.axis, next[0]);
    else {
      body.joints[id] = [0, 0, 0];
      if (m.type === 'slider' && next[0]) body.jointSlide[id] = next[0];
    }
    return next;
  }
  function conforms(body, id) {
    const m = meta(body, id);
    if (!m) return true;
    const v = rawValue(body, id);
    for (let i = 0; i < DOF[m.type]; i++) if (v[i] < m.limits.min[i] - 1e-4 || v[i] > m.limits.max[i] + 1e-4) return false;
    if (!STANDARD.has(id) || m.type === 'ball') return true;
    const rotation = P.eulerMatrix(body.joints[id] || [0, 0, 0]);
    const rest = m.type === 'hinge' ? P.mul(rotation, P.axisMatrix(m.axis, -v[0])) : rotation;
    return P.rotationAngle(rest) < 0.05;
  }
  function enforce(body, ids) {
    ensure(body);
    const changed = [];
    for (const id of ids || P.jointIds(body)) {
      if (conforms(body, id)) continue;
      setValue(body, id, rawValue(body, id));
      changed.push(id);
    }
    return changed;
  }
  function resetValues(body, ids) {
    ensure(body);
    for (const id of ids || P.jointIds(body)) setValue(body, id, [0, 0, 0]);
  }

  function setType(body, id, type) {
    const m = meta(body, id);
    if (!m || !TYPES.includes(type) || m.type === type) return;
    const rotation = STANDARD.has(id) ? P.eulerMatrix(body.joints[id] || [0, 0, 0]) : m.type === 'ball' ? P.eulerMatrix(m.value) : m.type === 'hinge' ? P.axisMatrix(m.axis, m.value[0]) : P.IDENTITY;
    m.saved = m.saved || {};
    m.saved[m.type] = cloneLimits(m.limits);
    m.type = type;
    const preset = STANDARD.has(id) && DEFAULT_META[id].type === type ? DEFAULT_META[id].limits : GENERIC[type];
    m.limits = normLimits(type, m.saved[type] || preset);
    setValue(body, id, type === 'ball' ? P.matrixToEuler(rotation) : type === 'hinge' ? [P.twistAngle(rotation, m.axis), 0, 0] : [0, 0, 0]);
  }
  function setAxis(body, id, axis) {
    const m = meta(body, id);
    if (!m || !Array.isArray(axis) || axis.length !== 3 || axis.some(n => typeof n !== 'number' || !Number.isFinite(n))) throw new Error('The axis needs three numbers.');
    if (Math.hypot(...axis) < 1e-6) throw new Error('The axis cannot be all zeros.');
    const keep = rawValue(body, id);
    m.axis = P.unit(axis).map(tidy);
    setValue(body, id, keep);
  }
  function setLimit(body, id, index, side, amount) {
    const m = meta(body, id);
    if (!m || index >= DOF[m.type]) return;
    const hard = HARD[m.type], keep = rawValue(body, id), other = side === 'min' ? 'max' : 'min';
    m.limits[side][index] = tidy(clampNum(num(amount), -hard, hard));
    if (m.limits.min[index] > m.limits.max[index]) m.limits[other][index] = m.limits[side][index];
    setValue(body, id, keep);
  }
  function boneFrame(body, name) {
    const box = body.partBounds && body.partBounds.get(name);
    return box ? { center: box.center, half: [0, 1, 2].map(i => Math.max(1e-4, (box.max[i] - box.min[i]) * 0.5)) } : null;
  }
  function restPivot(body, joint) {
    const frame = boneFrame(body, joint.bone);
    if (!frame) return null;
    const fitted = [0, 1, 2].map(i => frame.center[i] + joint.local[i] * frame.half[i]);
    const offset = body.boneTransforms && body.boneTransforms[joint.bone];
    return offset ? SkeletonFitBones.transformPoint(fitted, frame.center, offset) : fitted;
  }
  function localFromRest(body, bone, rest) {
    const frame = boneFrame(body, bone);
    if (!frame) throw new Error(`Unknown bone: ${bone}`);
    const offset = body.boneTransforms && body.boneTransforms[bone];
    const fitted = offset ? SkeletonFitTemplates.invertTransformPoint(rest, frame.center, offset) : rest;
    return [0, 1, 2].map(i => tidy((fitted[i] - frame.center[i]) / frame.half[i]));
  }
  const locate = (body, bone, bodyLocalPoint) => localFromRest(body, bone, P.unposePoint(body, bone, bodyLocalPoint));
  function stockPivot(body, id) {
    const ball = body.stockBalls && body.stockBalls[id], offset = ball && body.boneTransforms && body.boneTransforms[ball.bone], frame = offset && boneFrame(body, ball.bone);
    return frame ? SkeletonFitBones.transformPoint(ball.point, frame.center, offset) : (body.stockPivots || body.pivots)[id];
  }

  function parentOf(body, id) {
    const path = P.jointPath(body, id);
    return path.length > 1 ? path[path.length - 2] : null;
  }

  function sync(body) {
    ensure(body);
    const ops = {};
    let any = false;
    const keep = new Set(JOINT_NAMES);
    for (const joint of body.customJoints) {
      keep.add(joint.id);
      const pivot = restPivot(body, joint);
      if (pivot) body.pivots[joint.id] = pivot;
      const m = joint.type === 'ball' ? P.eulerMatrix(joint.value) : joint.type === 'hinge' ? P.axisMatrix(joint.axis, joint.value[0]) : P.IDENTITY;
      ops[joint.id] = { m, shift: joint.type === 'slider' && joint.value[0] ? joint.axis.map(n => n * joint.value[0]) : null };
      any = true;
    }
    const stock = body.stockPivots || body.pivots;
    for (const id of JOINT_NAMES) {
      const m = body.jointMeta[id], slide = m.type === 'slider' ? num(body.jointSlide[id]) : 0;
      if (stock[id]) body.pivots[id] = (m.pivot && restPivot(body, m.pivot)) || stockPivot(body, id);
      if (!slide) continue;
      ops[id] = { m: P.eulerMatrix(body.joints[id] || [0, 0, 0]), shift: m.axis.map(n => n * slide), body: true };
      any = true;
    }
    for (const id of Object.keys(body.pivots || {})) if (!keep.has(id)) delete body.pivots[id];
    body.jointOps = any ? ops : null;
    const alerts = JOINT_NAMES.filter(id => !conforms(body, id));
    body.jointAlerts = alerts.length ? new Set(alerts) : null;
    return body;
  }

  function prune(body) {
    ensure(body);
    const have = new Set(body.meshes.map(mesh => mesh.name));
    body.customJoints = body.customJoints.filter(j => have.has(j.bone));
    const ids = new Set(body.customJoints.map(j => j.id));
    for (const j of body.customJoints) {
      j.children = j.children.filter(name => have.has(name));
      if (j.parent && j.parent !== 'body' && !STANDARD.has(j.parent) && !ids.has(j.parent)) j.parent = null;
      if (j.twin && !ids.has(j.twin)) j.twin = null;
    }
    for (const name of Object.keys(body.boneHome)) if (!have.has(name)) delete body.boneHome[name];
    for (const id of JOINT_NAMES) {
      const m = body.jointMeta[id];
      if (m.pivot && !have.has(m.pivot.bone)) delete m.pivot;
      if (m.parent && m.parent !== 'body' && !STANDARD.has(m.parent) && !ids.has(m.parent)) delete m.parent;
    }
    touch(body);
  }

  return {
    TYPES, DOF, HARD, GENERIC, DEFAULT_META, LABELS, MAX_CUSTOM,
    ensure, custom, isStandard, exists, meta, label, touch, counterpartId, mirrorMeta, cloneMeta, cloneLimits, normLimits, clampValue,
    value, setValue, conforms, enforce, resetValues, setType, setAxis, setLimit,
    boneFrame, restPivot, localFromRest, locate, parentOf, sync, prune, num, tidy
  };
})();

if (typeof module !== 'undefined') module.exports = SkeletonFitJoints;
