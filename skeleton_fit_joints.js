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
  const put = (object, key, v) => { if (v === undefined || v === null) delete object[key]; else object[key] = v; };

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
  function restoreDefaults(body, id) {
    if (!STANDARD.has(id)) return;
    const keep = P.eulerMatrix(ensure(body).joints[id] || [0, 0, 0]);
    structural(body, () => {
      body.jointMeta[id] = cloneMeta(DEFAULT_META[id]);
      for (const [name, to] of Object.entries(body.boneHome)) if (to === id || P.stockHome(name) === id) delete body.boneHome[name];
    });
    const m = body.jointMeta[id];
    delete body.jointSlide[id];
    setValue(body, id, m.type === 'ball' ? P.matrixToEuler(keep) : [P.twistAngle(keep, m.axis), 0, 0]);
  }
  function mirrorToOtherSide(body, id) {
    const other = counterpartId(id);
    if (!other) throw new Error('Only left / right body joints have a mirror side.');
    const keep = P.eulerMatrix(ensure(body).joints[other] || [0, 0, 0]), from = body.jointMeta[id];
    structural(body, () => {
      const next = body.jointMeta[other] = mirrorMeta(from);
      if (from.pivot) next.pivot = flipSpot(body, from.pivot);
      put(next, 'parent', flipParent(body, from.parent));
      touch(body);
      place(body, other, children(body, id).map(name => flipBone(body, name)));
    });
    const m = body.jointMeta[other];
    delete body.jointSlide[other];
    setValue(body, other, m.type === 'ball' ? P.matrixToEuler(keep) : m.type === 'hinge' ? [P.twistAngle(keep, m.axis), 0, 0] : [0, 0, 0]);
    return other;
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

  function structural(body, change) {
    const before = body.customJoints.map(j => ({ ...j, children: j.children.slice(), local: j.local.slice() }));
    const home = { ...body.boneHome }, metas = JOINT_NAMES.map(id => [body.jointMeta[id], body.jointMeta[id].parent, body.jointMeta[id].pivot]);
    const result = change();
    touch(body);
    if (P.hasCycle(body)) {
      body.customJoints = before; body.boneHome = home;
      JOINT_NAMES.forEach((id, i) => { const [m, parent, pivot] = metas[i]; body.jointMeta[id] = m; put(m, 'parent', parent); put(m, 'pivot', pivot); });
      touch(body);
      throw new Error('That would make joints carry each other in a loop. Pick another bone or parent.');
    }
    return result;
  }
  const flipBone = (body, name) => { const other = SkeletonFitBones.counterpart(name); return other && boneFrame(body, other) ? other : name; };
  function flipSpot(body, spot) {
    const bone = flipBone(body, spot.bone), from = boneFrame(body, spot.bone), to = boneFrame(body, bone);
    const x = from.center[0] + spot.local[0] * from.half[0];
    return { bone, local: [tidy((-x - to.center[0]) / to.half[0]), spot.local[1], spot.local[2]] };
  }
  function flipParent(body, parent) {
    const linked = parent && custom(body, parent);
    return parent === 'body' ? 'body' : STANDARD.has(parent) ? counterpartId(parent) || parent : linked ? linked.twin || null : null;
  }
  function children(body, id) {
    const joint = meta(body, id);
    if (!joint) return [];
    return STANDARD.has(id) ? body.meshes.filter(mesh => P.boneHome(body, mesh.name) === id).map(mesh => mesh.name) : joint.children;
  }
  function place(body, id, next) {
    const wanted = new Set(next), above = P.jointPath(body, id).slice(0, -1), top = above[above.length - 1];
    const back = [...above].reverse().find(other => STANDARD.has(other)) || null, host = top && !STANDARD.has(top) ? custom(body, top) : null;
    const home = (name, to) => { if (P.stockHome(name) === to) delete body.boneHome[name]; else body.boneHome[name] = to || 'none'; };
    for (const name of children(body, id)) {
      if (wanted.has(name)) continue;
      home(name, back);
      if (host && !host.children.includes(name)) host.children.push(name);
    }
    for (const name of next) home(name, id);
  }
  const pivotBone = (body, id) => { const m = meta(body, id); return !m ? null : !STANDARD.has(id) ? m.bone : m.pivot ? m.pivot.bone : P.JOINT_ANCHOR[id]; };
  const SPINE = ['Sacrum', 'L5', 'L4', 'L3', 'L2', 'L1', 'T12', 'T11', 'T10', 'T9', 'T8', 'T7', 'T6', 'T5', 'T4', 'T3', 'T2', 'T1', 'C7', 'C6', 'C5', 'C4', 'C3', 'C2', 'C1', 'Head', 'Jaw'];
  const DIGIT = ['Meta', 'ProxP', 'MidP', 'DistP'];
  function outward(body, bone) {
    const side = /_[LR]$/.test(bone) ? bone.slice(-2) : '', base = side ? bone.slice(0, -2) : bone, out = [];
    const digit = /^(Hand|Foot)(Meta|ProxP|MidP|DistP)(\d)$/.exec(base), at = SPINE.indexOf(base), top = SPINE.indexOf('T1');
    if (digit) {
      for (const part of DIGIT.slice(DIGIT.indexOf(digit[2]) + 1)) out.push(`${digit[1]}${part}${digit[3]}${side}`);
      if (base === 'FootMeta1') out.push(`FootSesaLat${side}`, `FootSesaMed${side}`);
    } else if (at > top) out.push(...SPINE.slice(at + 1));
    else if (at >= 0) {
      out.push(...SPINE.slice(at + 1, top + 1), 'Sternum');
      for (const name of [base, ...out]) if (/^T\d+$/.test(name)) out.push(`Rib${name.slice(1)}_L`, `Rib${name.slice(1)}_R`);
    }
    return out.filter(name => boneFrame(body, name));
  }
  const defaultName = bone => `${bone.replace(/_/g, ' ')} joint`;
  const freeId = body => { let n = 1; while (exists(body, `custom${n}`)) n++; return `custom${n}`; };
  function add(body, spec) {
    ensure(body);
    if (body.customJoints.length >= MAX_CUSTOM) throw new Error(`A body can hold at most ${MAX_CUSTOM} custom joints.`);
    if (!boneFrame(body, spec.bone)) throw new Error('Click a bone to place the joint.');
    const type = TYPES.includes(spec.type) ? spec.type : 'hinge';
    const joint = {
      id: freeId(body), name: String(spec.name || defaultName(spec.bone)).slice(0, 60), bone: spec.bone,
      local: [0, 1, 2].map(i => num(spec.local && spec.local[i])), parent: null, twin: null, children: [spec.bone, ...outward(body, spec.bone)],
      type, axis: [1, 0, 0], limits: normLimits(type, GENERIC[type]), value: [0, 0, 0]
    };
    try { return structural(body, () => { body.customJoints.push(joint); return joint.id; }); }
    catch (error) { joint.children = []; return structural(body, () => { body.customJoints.push(joint); return joint.id; }); }
  }
  function remove(body, id) {
    ensure(body);
    if (!custom(body, id)) return false;
    structural(body, () => {
      body.customJoints = body.customJoints.filter(j => j.id !== id);
      for (const j of body.customJoints) {
        if (j.parent === id) j.parent = null;
        if (j.twin === id) j.twin = null;
      }
      for (const other of JOINT_NAMES) if (body.jointMeta[other].parent === id) delete body.jointMeta[other].parent;
    });
    if (body.pivots) delete body.pivots[id];
    return true;
  }
  function setChildren(body, id, names) {
    const joint = meta(body, id);
    if (!joint) return;
    const have = new Set(body.meshes.map(mesh => mesh.name));
    const next = [...new Set(names)].filter(name => have.has(name));
    structural(body, () => { if (STANDARD.has(id)) place(body, id, next); else joint.children = next; });
  }
  function setParent(body, id, parent) {
    const joint = meta(body, id);
    if (!joint) return;
    const next = parent === 'body' ? 'body' : parent && parent !== id && exists(body, parent) ? parent : null;
    structural(body, () => { if (STANDARD.has(id)) put(joint, 'parent', next); else joint.parent = next; });
  }
  function movePivot(body, id, bone, local) {
    const joint = meta(body, id);
    if (!joint || !boneFrame(body, bone)) return;
    const at = local.map(n => num(n));
    structural(body, () => { if (STANDARD.has(id)) joint.pivot = { bone, local: at }; else { joint.bone = bone; joint.local = at; } });
  }
  function rename(body, id, name) {
    const joint = custom(body, id);
    if (joint) joint.name = String(name || '').trim().slice(0, 60) || joint.name;
  }
  function mirrorCustom(body, id) {
    const joint = custom(body, id);
    if (!joint) return null;
    const spot = flipSpot(body, joint), bone = spot.bone;
    if (bone === joint.bone) throw new Error('This joint sits on a midline bone, so it has no other side.');
    const m = mirrorMeta(joint), parent = flipParent(body, joint.parent);
    const swap = word => { const other = /left/i.test(word) ? 'right' : 'left'; return word[0] === word[0].toUpperCase() ? other[0].toUpperCase() + other.slice(1) : other; };
    const name = joint.name === defaultName(joint.bone) ? defaultName(bone) : /left|right/i.test(joint.name) ? joint.name.replace(/left|right/gi, swap) : `${joint.name} (mirror)`.slice(0, 60);
    return structural(body, () => {
      let twin = body.customJoints.find(j => j.id !== id && (j.id === joint.twin || j.twin === id));
      if (!twin) {
        if (body.customJoints.length >= MAX_CUSTOM) throw new Error(`A body can hold at most ${MAX_CUSTOM} custom joints.`);
        twin = { id: freeId(body), value: [0, 0, 0] };
        body.customJoints.push(twin);
      }
      Object.assign(twin, {
        name, bone, local: spot.local, parent, twin: id,
        children: [...new Set(joint.children.map(name => flipBone(body, name)))], type: m.type, axis: m.axis, limits: m.limits
      });
      twin.value = clampValue(twin, twin.value);
      joint.twin = twin.id;
      return twin.id;
    });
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
      if (stock[id]) body.pivots[id] = (m.pivot && restPivot(body, m.pivot)) || stock[id];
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
    value, setValue, conforms, enforce, resetValues, setType, setAxis, setLimit, restoreDefaults, mirrorToOtherSide,
    boneFrame, restPivot, localFromRest, locate, outward, add, remove, children, pivotBone, setChildren, setParent, movePivot, rename, mirrorCustom, parentOf, sync,
    prune, num, tidy
  };
})();

if (typeof module !== 'undefined') module.exports = SkeletonFitJoints;
