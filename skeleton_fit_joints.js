'use strict';

const SkeletonFitJoints = (() => {
  const P = SkeletonFitPose;
  const { JOINT_NAMES } = P;
  const STANDARD = new Set(JOINT_NAMES);
  const TYPES = ['hinge', 'ball', 'jaw', 'slider', 'fixed'];
  const DOF = { hinge: 1, ball: 3, jaw: 3, slider: 1, fixed: 0 };
  const HARD = { hinge: [180], ball: [180, 180, 180], jaw: [180, 0.05, 0.05], slider: [0.5], fixed: [] };
  const GENERIC = {
    hinge: { min: [-45, 0, 0], max: [45, 0, 0] }, ball: { min: [-45, -45, -45], max: [45, 45, 45] }, jaw: { min: [0, 0, -0.01], max: [33, 0.011, 0.01] },
    slider: { min: [-0.02, 0, 0], max: [0.02, 0, 0] }, fixed: { min: [0, 0, 0], max: [0, 0, 0] }
  };
  const TRACK = [0.015, 40, 8, 0.1], TRACK_SPAN = [[0, 0.05], [0, 80], [0, 45], [0.02, 0.5]];
  const turns = type => type === 'hinge' || type === 'jaw';
  const MAX_CUSTOM = 200;
  const T = SkeletonFitJointTable, LABELS = {};
  for (const id of JOINT_NAMES) { const side = T.sideOf(id), label = T.PARTS[T.partOf(id)].label; LABELS[id] = side ? `${side === 'L' ? 'Left' : 'Right'} ${label}` : label; }
  const num = (v, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
  const tidy = v => { const r = Math.round(v * 1e6) / 1e6; return r === 0 ? 0 : r; };
  const clampNum = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const cloneLimits = l => ({ min: l.min.slice(), max: l.max.slice() });
  const cloneMeta = m => ({ type: m.type, axis: m.axis.slice(), limits: cloneLimits(m.limits), ...(m.track ? { track: m.track.slice() } : {}) });
  const counterpartId = id => (STANDARD.has(id) && /[LR]$/.test(id) ? id.slice(0, -1) + (id.endsWith('L') ? 'R' : 'L') : null);
  const normTrack = track => TRACK.map((usual, i) => tidy(clampNum(num(track && track[i], usual), TRACK_SPAN[i][0], TRACK_SPAN[i][1])));

  function canonical(axis, limits) {
    const a = P.unit(axis), big = [0, 1, 2].reduce((best, i) => (Math.abs(a[i]) > Math.abs(a[best]) + 1e-9 ? i : best), 0);
    if (a[big] >= 0) return { axis: a.map(tidy), limits };
    return { axis: a.map(n => tidy(-n)), limits: { min: limits.max.map(n => tidy(-n)), max: limits.min.map(n => tidy(-n)) } };
  }
  function mirrorMeta(m) {
    const l = m.limits;
    if (m.type === 'ball') return { type: 'ball', axis: m.axis.slice(), limits: { min: [l.min[0], -l.max[1], -l.max[2]], max: [l.max[0], -l.min[1], -l.min[2]] } };
    if (m.type === 'fixed') return cloneMeta(m);
    const axis = turns(m.type) ? [m.axis[0], -m.axis[1], -m.axis[2]] : [-m.axis[0], m.axis[1], m.axis[2]];
    if (m.type === 'jaw') return { type: 'jaw', axis: axis.map(tidy), limits: { min: [l.min[0], l.min[1], tidy(-l.max[2])], max: [l.max[0], l.max[1], tidy(-l.min[2])] }, track: m.track.slice() };
    return { type: m.type, ...canonical(axis, cloneLimits(l)) };
  }
  const sameAxis = (a, b) => a.every((n, i) => Math.abs(n - b[i]) < 1e-9);
  function aligned(m, usual) {
    const way = m.type === 'hinge' && m.axis[0] * usual.axis[0] + m.axis[1] * usual.axis[1] + m.axis[2] * usual.axis[2] < 0 ? -1 : 1;
    m.axis = usual.axis.slice();
    if (way < 0) m.limits = { min: [tidy(-m.limits.max[0]), 0, 0], max: [tidy(-m.limits.min[0]), 0, 0] };
    return way;
  }
  function sized(m, was, now) {
    const k = now.track[3] / was.track[3], grow = (n, a, b) => n * (a ? b / a : k);
    m.track = normTrack([grow(m.track[0], was.track[0], now.track[0]), m.track[1], m.track[2], grow(m.track[3], was.track[3], now.track[3])]);
    for (const side of ['min', 'max']) for (const i of [1, 2]) m.limits[side][i] = grow(m.limits[side][i], was.limits[side][i], now.limits[side][i]);
    m.limits = normLimits('jaw', m.limits);
    return k;
  }
  function stock(part, found) {
    const m = T.PARTS[part].meta, fine = n => Math.round(n * 1e4) / 1e4, axis = (found && found.axis) || m.axis;
    if (!turns(m.type)) return cloneMeta(m);
    if (m.type !== 'jaw') return { type: m.type, ...canonical(axis, cloneLimits(m.limits)) };
    const k = found && found.width ? found.width / m.track[3] : 1, way = axis[0] * m.axis[0] + axis[1] * m.axis[1] + axis[2] * m.axis[2] < 0 ? -1 : 1;
    const out = { type: 'jaw', axis: P.unit(axis).map(n => tidy(n * way)), limits: cloneLimits(m.limits), track: [fine(m.track[0] * k), m.track[1], m.track[2], fine(m.track[3] * k)] };
    for (const side of ['min', 'max']) for (const i of [1, 2]) out.limits[side][i] = fine(out.limits[side][i] * k);
    return out;
  }
  const DEFAULT_META = {};
  for (const id of JOINT_NAMES) { const m = stock(T.partOf(id)); DEFAULT_META[id] = T.sideOf(id) === 'R' ? mirrorMeta(m) : m; }
  function defaultMeta(body, id) {
    const found = body && body.stockBalls && body.stockBalls[id];
    return found && found.axis && turns(DEFAULT_META[id].type) ? stock(T.partOf(id), found) : cloneMeta(DEFAULT_META[id]);
  }

  function ensure(body) {
    if (!Array.isArray(body.customJoints)) body.customJoints = [];
    if (!body.jointSlide) body.jointSlide = {};
    if (!body.boneHome) body.boneHome = {};
    if (!body.jointMeta) body.jointMeta = Object.fromEntries(JOINT_NAMES.map(id => [id, defaultMeta(body, id)]));
    else for (const id of JOINT_NAMES) if (!body.jointMeta[id]) body.jointMeta[id] = defaultMeta(body, id);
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
      const a = clampNum(num(limits && limits.min && limits.min[i]), -hard[i], hard[i]), b = clampNum(num(limits && limits.max && limits.max[i]), -hard[i], hard[i]);
      out.min[i] = tidy(Math.min(a, b)); out.max[i] = tidy(Math.max(a, b));
    }
    return out;
  }
  const openSlide = (m, open) => (m.limits.max[0] > 0 ? m.track[0] * clampNum(open / m.limits.max[0], 0, 1) : 0);
  function reach(m, v) {
    const out = cloneLimits(m.limits);
    if (m.type !== 'jaw') return out;
    const room = Math.max(0, m.track[0] - openSlide(m, v[0])), side = Math.max(0, room - Math.max(v[1], 0));
    out.max[1] = Math.max(out.min[1], Math.min(out.max[1], room));
    out.min[2] = Math.max(out.min[2], -side); out.max[2] = Math.min(out.max[2], side);
    return out;
  }
  function clampValue(m, values) {
    const out = [0, 0, 0];
    for (let i = 0; i < DOF[m.type]; i++) out[i] = tidy(clampNum(num(values && values[i]), m.limits.min[i], m.limits.max[i]));
    if (m.type !== 'jaw') return out;
    out[1] = tidy(Math.min(out[1], reach(m, out).max[1]));
    const room = reach(m, out);
    out[2] = tidy(clampNum(out[2], room.min[2], room.max[2]));
    return out;
  }
  function jawWays(m) {
    const a = P.unit(m.axis), cs = Math.cos(m.track[1] * Math.PI / 180), sn = Math.sin(m.track[1] * Math.PI / 180);
    const lift = Math.abs(a[1]) < 0.999 ? P.unit([-a[1] * a[0], 1 - a[1] * a[1], -a[1] * a[2]]) : P.unit([a[2] * a[0], a[2] * a[1], a[2] * a[2] - 1]);
    const ahead = [a[1] * lift[2] - a[2] * lift[1], a[2] * lift[0] - a[0] * lift[2], a[0] * lift[1] - a[1] * lift[0]];
    return { a, lift, ahead, cs, sn, slide: [0, 1, 2].map(i => ahead[i] * cs - lift[i] * sn) };
  }
  function jawOp(m, v) {
    const { a, lift, ahead, cs, sn } = jawWays(m), inward = m.track[2], width = m.track[3], both = openSlide(m, v[0]) + v[1], far = Math.abs(v[2]), way = v[2] < 0 ? -1 : 1;
    const f = far * cs * Math.cos(inward * Math.PI / 180), drop = far * sn, inwards = far * cs * Math.sin(inward * Math.PI / 180);
    const out = inwards - width + Math.sqrt(Math.max(0, width * width - f * f - drop * drop)), span = width + out - inwards;
    const line = P.unit([0, 1, 2].map(i => a[i] * span + way * (lift[i] * drop - ahead[i] * f)));
    const swing = [a[1] * line[2] - a[2] * line[1], a[2] * line[0] - a[0] * line[2], a[0] * line[1] - a[1] * line[0]], size = Math.hypot(...swing);
    const level = size < 1e-12 ? P.IDENTITY : P.axisMatrix(swing.map(n => n / size), Math.atan2(size, a[0] * line[0] + a[1] * line[1] + a[2] * line[2]) * 180 / Math.PI);
    const along = both * cs + f / 2, down = both * sn + drop / 2, aside = way * (out + inwards) / 2;
    return { m: P.mul(P.axisMatrix(line, v[0]), level), shift: [0, 1, 2].map(i => ahead[i] * along - lift[i] * down + a[i] * aside) };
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
    const slide = body.jointSlide[id];
    if (turns(m.type)) return [tidy(P.twistAngle(P.eulerMatrix(euler), m.axis)), m.type === 'jaw' && slide ? num(slide[0]) : 0, m.type === 'jaw' && slide ? num(slide[1]) : 0];
    if (m.type === 'slider') return [num(slide), 0, 0];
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
    else if (turns(m.type)) {
      body.joints[id] = hingeEuler(m.axis, next[0]);
      if (m.type === 'jaw' && (next[1] || next[2])) body.jointSlide[id] = [next[1], next[2]];
    } else {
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
    if (m.type === 'jaw' && clampValue(m, v).some((n, i) => Math.abs(n - v[i]) > 1e-6)) return false;
    const rotation = P.eulerMatrix(body.joints[id] || [0, 0, 0]);
    const rest = turns(m.type) ? P.mul(rotation, P.axisMatrix(m.axis, -v[0])) : rotation;
    return P.rotationAngle(rest) < 0.05;
  }
  function reaim(body, id, from, way) {
    const m = body.jointMeta[id];
    if (!turns(m.type) || !turns(from.type) || sameAxis(from.axis, m.axis)) return;
    const turn = P.eulerMatrix(body.joints[id] || [0, 0, 0]), angle = P.twistAngle(turn, from.axis);
    if (P.rotationAngle(P.mul(turn, P.axisMatrix(from.axis, -angle))) >= 0.05 || angle < from.limits.min[0] - 1e-4 || angle > from.limits.max[0] + 1e-4) return;
    body.joints[id] = hingeEuler(m.axis, angle * (way || (from.axis[0] * m.axis[0] + from.axis[1] * m.axis[1] + from.axis[2] * m.axis[2] < 0 ? -1 : 1)));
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
    const rotation = STANDARD.has(id) ? P.eulerMatrix(body.joints[id] || [0, 0, 0]) : m.type === 'ball' ? P.eulerMatrix(m.value) : turns(m.type) ? P.axisMatrix(m.axis, m.value[0]) : P.IDENTITY;
    m.saved = m.saved || {};
    m.saved[m.type] = cloneLimits(m.limits);
    m.type = type;
    const usual = STANDARD.has(id) ? defaultMeta(body, id) : null, preset = usual && usual.type === type ? usual.limits : GENERIC[type];
    if (type === 'jaw' && !m.track) m.track = (usual && usual.track ? usual.track : TRACK).slice();
    m.limits = normLimits(type, m.saved[type] || preset);
    setValue(body, id, type === 'ball' ? P.matrixToEuler(rotation) : turns(type) ? [P.twistAngle(rotation, m.axis), 0, 0] : [0, 0, 0]);
  }
  function setTrack(body, id, index, amount) {
    const m = meta(body, id);
    if (!m || m.type !== 'jaw' || !(index >= 0 && index < 4)) return;
    const keep = rawValue(body, id), next = m.track.slice();
    next[index] = num(amount, m.track[index]);
    m.track = normTrack(next);
    setValue(body, id, keep);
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
    const hard = HARD[m.type][index], keep = rawValue(body, id), other = side === 'min' ? 'max' : 'min';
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

  const sameMeta = (a, b) => a.type === b.type && [0, 1, 2].every(i => Math.abs(a.axis[i] - b.axis[i]) < 1e-9 && a.limits.min[i] === b.limits.min[i] && a.limits.max[i] === b.limits.max[i])
    && (a.type !== 'jaw' || a.track.every((n, i) => n === b.track[i]));
  function refresh(body) {
    if (body.jointStockOf === body.stockBalls) return;
    const seen = body.jointStock || (body.jointStock = {});
    for (const id of JOINT_NAMES) {
      const now = defaultMeta(body, id), was = seen[id], m = body.jointMeta[id];
      if (was && turns(now.type) && !sameMeta(now, was)) {
        const same = sameMeta(m, was), k = was.track && now.track ? now.track[3] / was.track[3] : 1, v = value(body, id), fits = conforms(body, id);
        const own = !same && turns(m.type) && sameAxis(m.axis, was.axis) && !sameAxis(now.axis, was.axis), grown = !same && m.type === 'jaw' && k !== 1;
        if (same) Object.assign(m, cloneMeta(now));
        const way = own ? aligned(m, now) : 1;
        if (grown) sized(m, was, now);
        if (fits && (same || own || grown)) setValue(body, id, m.type === 'jaw' ? [v[0], v[1] * k, v[2] * k] : [v[0] * way, v[1], v[2]]);
      }
      seen[id] = now;
    }
    body.jointStockOf = body.stockBalls;
  }
  function sync(body) {
    ensure(body);
    refresh(body);
    const ops = {};
    let any = false;
    const keep = new Set(JOINT_NAMES);
    for (const joint of body.customJoints) {
      keep.add(joint.id);
      const pivot = restPivot(body, joint);
      if (pivot) body.pivots[joint.id] = pivot;
      const m = joint.type === 'ball' ? P.eulerMatrix(joint.value) : joint.type === 'hinge' ? P.axisMatrix(joint.axis, joint.value[0]) : P.IDENTITY;
      ops[joint.id] = joint.type === 'jaw' ? jawOp(joint, joint.value) : { m, shift: joint.type === 'slider' && joint.value[0] ? joint.axis.map(n => n * joint.value[0]) : null };
      any = true;
    }
    const stock = body.stockPivots || body.pivots;
    for (const id of JOINT_NAMES) {
      const m = body.jointMeta[id], slide = m.type === 'slider' ? num(body.jointSlide[id]) : 0;
      if (stock[id]) body.pivots[id] = (m.pivot && restPivot(body, m.pivot)) || stockPivot(body, id);
      const glide = m.type === 'jaw' ? rawValue(body, id) : null;
      if (!slide && !(glide && glide.some(Boolean))) continue;
      ops[id] = glide ? jawOp(m, glide) : { m: P.eulerMatrix(body.joints[id] || [0, 0, 0]), shift: m.axis.map(n => n * slide) };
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
    TYPES, DOF, HARD, GENERIC, TRACK, DEFAULT_META, LABELS, MAX_CUSTOM, defaultMeta, sameMeta, turns,
    ensure, custom, isStandard, exists, meta, label, touch, counterpartId, mirrorMeta, cloneMeta, cloneLimits, normLimits, normTrack, clampValue, reach, jawOp,
    value, setValue, conforms, enforce, resetValues, setType, setAxis, setLimit, setTrack, jawWays, sized, aligned, sameAxis, reaim,
    boneFrame, restPivot, localFromRest, locate, parentOf, sync, prune, num, tidy
  };
})();

if (typeof module !== 'undefined') module.exports = SkeletonFitJoints;
