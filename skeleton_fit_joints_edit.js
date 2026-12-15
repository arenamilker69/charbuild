'use strict';

const SkeletonFitJointsEdit = (() => {
  const P = SkeletonFitPose, J = SkeletonFitJoints;
  const { JOINT_NAMES, JOINT_ANCHOR } = P;
  const { MAX_CUSTOM, TYPES, GENERIC, DEFAULT_META, ensure, custom, meta, exists, touch, counterpartId, mirrorMeta, cloneMeta, normLimits, clampValue, boneFrame, parentOf, num, tidy } = J;
  const STANDARD = new Set(JOINT_NAMES), REACH = 50;
  const raw = { setType: J.setType, setAxis: J.setAxis, setLimit: J.setLimit };
  const LOOP = 'That would make joints carry each other in a loop. Pick another bone or another joint.';
  const put = (object, key, v) => { if (v === undefined || v === null) delete object[key]; else object[key] = v; };
  const last = list => list[list.length - 1];
  let mirror = true;
  const setMirror = on => { mirror = Boolean(on); };
  const mirrorOn = () => mirror;

  function transact(body, change) {
    ensure(body);
    const keep = JSON.stringify([body.jointMeta, body.customJoints, body.boneHome, body.jointSlide, body.joints]);
    try {
      const result = change();
      touch(body);
      if (P.hasCycle(body)) throw new Error(LOOP);
      return result;
    } catch (error) {
      [body.jointMeta, body.customJoints, body.boneHome, body.jointSlide, body.joints] = JSON.parse(keep);
      touch(body);
      throw error;
    }
  }

  const flipBone = (body, name) => { const other = SkeletonFitBones.counterpart(name); return other && boneFrame(body, other) ? other : name; };
  const sided = (body, name) => flipBone(body, name) !== name;
  const pairOf = (body, joint) => body.customJoints.find(j => j !== joint && (j.id === joint.twin || j.twin === joint.id)) || null;
  function flipId(body, id) {
    if (!id || id === 'body') return id || null;
    if (STANDARD.has(id)) return counterpartId(id) || id;
    const joint = custom(body, id), twin = joint && pairOf(body, joint);
    return twin ? twin.id : joint && !sided(body, joint.bone) ? id : null;
  }
  function pairId(body, id) {
    if (STANDARD.has(id)) return counterpartId(id);
    const joint = custom(body, id), twin = joint && pairOf(body, joint);
    return twin ? twin.id : null;
  }
  function flipSpot(body, spot) {
    const bone = flipBone(body, spot.bone), from = boneFrame(body, spot.bone), to = boneFrame(body, bone);
    const x = from.center[0] + spot.local[0] * from.half[0];
    return { bone, local: [tidy((-x - to.center[0]) / to.half[0]), spot.local[1], spot.local[2]] };
  }
  function mirrorAll(m) {
    const out = mirrorMeta(m);
    if (m.saved) out.saved = Object.fromEntries(Object.entries(m.saved).map(([type, limits]) => [type, mirrorMeta({ type, axis: m.axis, limits }).limits]));
    return out;
  }
  const sameMotion = (a, b) => a.type === b.type && JSON.stringify([a.axis, a.limits]) === JSON.stringify([b.axis, b.limits]);
  const retyped = (was, next, value, turn) => (next.type === was.type ? value : next.type === 'ball' ? P.matrixToEuler(turn()) : next.type === 'hinge' ? [P.twistAngle(turn(), next.axis), 0, 0] : [0, 0, 0]);

  const own = (body, id) => body.meshes.filter(mesh => last(P.bonePath(body, mesh.name)) === id).map(mesh => mesh.name);
  const carried = (body, id) => P.jointIds(body).filter(other => parentOf(body, other) === id);
  const ballBone = (body, id) => { const ball = body.stockBalls && body.stockBalls[id]; return ball && boneFrame(body, ball.bone) ? ball.bone : JOINT_ANCHOR[id]; };
  const pivotBone = (body, id) => { const m = meta(body, id); return !m ? null : !STANDARD.has(id) ? m.bone : m.pivot ? m.pivot.bone : ballBone(body, id); };
  const setHome = (body, name, to) => { if (P.stockHome(name) === (to || null)) delete body.boneHome[name]; else body.boneHome[name] = to || 'none'; };
  function autoParent(body, id) {
    const m = meta(body, id), kept = m && m.parent;
    if (!m) return null;
    if (!kept) return parentOf(body, id);
    const set = v => { if (STANDARD.has(id)) put(m, 'parent', v); else m.parent = v; touch(body); };
    set(null);
    const found = P.hasCycle(body) ? undefined : parentOf(body, id);
    set(kept);
    return found;
  }

  const defaultName = bone => `${bone.replace(/_/g, ' ')} joint`;
  const freeId = body => { let n = 1; while (exists(body, `custom${n}`)) n++; return `custom${n}`; };
  function mirrorName(joint, bone) {
    const swap = word => { const other = /left/i.test(word) ? 'right' : 'left'; return word[0] === word[0].toUpperCase() ? other[0].toUpperCase() + other.slice(1) : other; };
    if (joint.name === defaultName(joint.bone)) return defaultName(bone);
    if (/ [LR] joint$/.test(joint.name) && /_[LR]$/.test(bone)) return `${joint.name.slice(0, -8)} ${bone.slice(-1)} joint`;
    if (/left|right/i.test(joint.name)) return joint.name.replace(/left|right/gi, swap);
    return `${joint.name.replace(/ \(mirror\)$/, '').slice(0, 51)} (${/_L$/.test(bone) ? 'left' : /_R$/.test(bone) ? 'right' : 'mirror'})`;
  }

  function mirrorSetting(body, id) {
    if (STANDARD.has(id)) {
      const other = counterpartId(id);
      if (!other) return;
      const from = body.jointMeta[id], was = body.jointMeta[other], value = J.value(body, other), euler = body.joints[other] || [0, 0, 0];
      const next = body.jointMeta[other] = mirrorAll(from);
      put(next, 'pivot', from.pivot ? flipSpot(body, from.pivot) : null);
      put(next, 'parent', flipId(body, from.parent));
      if (!sameMotion(was, next)) J.setValue(body, other, retyped(was, next, value, () => P.eulerMatrix(euler)));
      return;
    }
    const joint = custom(body, id);
    if (!joint) return;
    let twin = pairOf(body, joint);
    if (!twin) {
      if (!sided(body, joint.bone) || body.customJoints.length >= MAX_CUSTOM) return;
      twin = { id: freeId(body), name: mirrorName(joint, flipBone(body, joint.bone)), type: null, value: [0, 0, 0], children: joint.children.filter(name => sided(body, name)).map(name => flipBone(body, name)) };
      body.customJoints.push(twin);
    }
    const next = mirrorAll(joint), spot = flipSpot(body, joint), was = { type: twin.type, axis: twin.axis, limits: twin.limits }, value = twin.value;
    const turn = () => (was.type === 'ball' ? P.eulerMatrix(value) : was.type === 'hinge' ? P.axisMatrix(was.axis, value[0]) : P.IDENTITY);
    Object.assign(twin, next, { bone: spot.bone, local: spot.local, parent: flipId(body, joint.parent), twin: id });
    if (!next.saved) delete twin.saved;
    if (!was.type || !sameMotion(was, next)) twin.value = clampValue(twin, retyped(was, next, value, turn));
    joint.twin = twin.id;
  }
  function bonesNow(body) {
    return { home: new Map(body.meshes.map(mesh => [mesh.name, P.boneHome(body, mesh.name)])), claims: new Map(body.customJoints.map(j => [j.id, new Set(j.children)])) };
  }
  function mirrorBones(body, before) {
    const moves = [], edits = [];
    for (const [name, was] of before.home) {
      const now = P.boneHome(body, name), other = flipBone(body, name);
      if (now !== was && other !== name) moves.push([other, flipId(body, now)]);
    }
    for (const joint of body.customJoints) {
      const was = before.claims.get(joint.id), target = was && flipId(body, joint.id);
      if (!target) continue;
      const now = new Set(joint.children), flips = names => names.filter(name => sided(body, name)).map(name => flipBone(body, name));
      edits.push([target, flips(joint.children.filter(name => !was.has(name))), flips([...was].filter(name => !now.has(name)))]);
    }
    for (const [other, to] of moves) setHome(body, other, to);
    for (const [target, added, removed] of edits) {
      const joint = custom(body, target), drop = new Set(removed);
      joint.children = [...new Set(joint.children.filter(name => !drop.has(name)).concat(added))];
    }
  }
  function edit(body, id, change) {
    return transact(body, () => {
      const before = mirror ? bonesNow(body) : null, result = change();
      touch(body);
      if (mirror) { mirrorSetting(body, id); mirrorBones(body, before); }
      return result;
    });
  }

  const setType = (body, id, type) => { if (meta(body, id)) edit(body, id, () => raw.setType(body, id, type)); };
  const setAxis = (body, id, axis) => edit(body, id, () => raw.setAxis(body, id, axis));
  const setLimit = (body, id, index, side, amount) => { if (meta(body, id)) edit(body, id, () => raw.setLimit(body, id, index, side, amount)); };
  function restoreDefaults(body, id) {
    if (!STANDARD.has(id)) return;
    edit(ensure(body), id, () => {
      const was = body.jointMeta[id], value = J.value(body, id), euler = body.joints[id] || [0, 0, 0], next = body.jointMeta[id] = cloneMeta(DEFAULT_META[id]);
      for (const [name, to] of Object.entries(body.boneHome)) if (to === id || P.stockHome(name) === id) delete body.boneHome[name];
      if (!sameMotion(was, next)) J.setValue(body, id, retyped(was, next, value, () => P.eulerMatrix(euler)));
    });
  }

  function release(body, id, names) {
    const above = P.jointPath(body, id).slice(0, -1), top = last(above);
    const back = [...above].reverse().find(other => STANDARD.has(other)) || null, host = top && !STANDARD.has(top) ? custom(body, top) : null;
    for (const name of names) {
      const stock = P.stockHome(name);
      if (stock && stock !== id) { setHome(body, name, stock); continue; }
      setHome(body, name, back);
      if (host && !host.children.includes(name)) host.children.push(name);
    }
  }
  function addBone(body, id, name) {
    if (!meta(body, id) || !boneFrame(body, name)) return null;
    const from = last(P.bonePath(body, name)) || null;
    edit(body, id, () => {
      const joint = STANDARD.has(id) ? null : custom(body, id);
      if (!joint) setHome(body, name, id);
      else if (!joint.children.includes(name)) joint.children.push(name);
      for (let guard = 0; guard < 8; guard++) {
        touch(body);
        if (P.hasCycle(body)) throw new Error(LOOP);
        const end = last(P.bonePath(body, name));
        if (end === id) return;
        if (end && !STANDARD.has(end)) { const holder = custom(body, end); holder.children = holder.children.filter(other => other !== name); }
        else if (joint) setHome(body, name, [...P.jointPath(body, id)].reverse().find(other => STANDARD.has(other)) || null);
        else break;
      }
      throw new Error(`${name} is still moved by ${J.label(body, last(P.bonePath(body, name)))}. Take it off that joint first.`);
    });
    return from === id ? null : from;
  }
  function removeBone(body, id, name) {
    if (!meta(body, id)) return;
    edit(body, id, () => {
      if (STANDARD.has(id)) release(body, id, [name]);
      else { const joint = custom(body, id); joint.children = joint.children.filter(other => other !== name); }
    });
  }
  function clearBones(body, id) {
    if (!meta(body, id)) return;
    edit(body, id, () => { if (STANDARD.has(id)) release(body, id, own(body, id)); else custom(body, id).children = []; });
  }
  function setParent(body, id, parent) {
    if (!meta(body, id)) return;
    const next = parent === 'body' ? 'body' : parent && parent !== id && exists(body, parent) ? parent : null;
    edit(body, id, () => { if (STANDARD.has(id)) put(body.jointMeta[id], 'parent', next); else custom(body, id).parent = next; });
  }
  function movePivot(body, id, bone, local) {
    if (!meta(body, id) || !boneFrame(body, bone)) return;
    const at = local.map(n => num(n));
    if (at.some(n => Math.abs(n) > REACH)) throw new Error(`That spot is too far from ${bone}. Attach the point to a bone that is closer.`);
    edit(body, id, () => {
      if (STANDARD.has(id)) { body.jointMeta[id].pivot = { bone, local: at }; return; }
      const joint = custom(body, id), before = parentOf(body, id);
      joint.bone = bone; joint.local = at;
      touch(body);
      if (!joint.parent && (P.hasCycle(body) || parentOf(body, id) !== before)) joint.parent = before || 'body';
    });
  }
  function attach(body, id, bone) {
    const rest = body.pivots && body.pivots[id], local = rest && boneFrame(body, bone) ? J.localFromRest(body, bone, rest) : [0, 0, 0];
    const far = local.some(n => Math.abs(n) > REACH);
    movePivot(body, id, bone, far ? [0, 0, 0] : local);
    return far;
  }
  function rename(body, id, name) {
    const joint = custom(body, id), next = String(name || '').trim().slice(0, 60);
    if (!joint || !next) return;
    joint.name = next;
    const twin = mirror ? pairOf(body, joint) : null;
    if (twin) twin.name = mirrorName(joint, twin.bone);
  }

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
  function add(body, spec) {
    ensure(body);
    if (!boneFrame(body, spec.bone)) throw new Error('Click a bone to place the joint.');
    if (body.customJoints.length + (mirror && sided(body, spec.bone) ? 2 : 1) > MAX_CUSTOM) throw new Error(`A body can hold at most ${MAX_CUSTOM} custom joints.`);
    const type = TYPES.includes(spec.type) ? spec.type : 'hinge', root = boneFrame(body, spec.moves) ? spec.moves : spec.bone;
    const make = children => transact(body, () => {
      const joint = {
        id: freeId(body), name: String(spec.name || defaultName(root)).slice(0, 60), bone: spec.bone, local: [0, 1, 2].map(i => num(spec.local && spec.local[i])),
        parent: null, twin: null, children, type, axis: [1, 0, 0], limits: normLimits(type, GENERIC[type]), value: [0, 0, 0]
      };
      body.customJoints.push(joint);
      touch(body);
      if (mirror) mirrorSetting(body, joint.id);
      return joint.id;
    });
    try { return make([root, ...outward(body, root)]); } catch (error) { if (error.message !== LOOP) throw error; return make([]); }
  }
  function remove(body, id) {
    const joint = custom(ensure(body), id);
    if (!joint) return [];
    const twin = mirror ? pairOf(body, joint) : null, gone = new Set(twin ? [id, twin.id] : [id]);
    transact(body, () => {
      body.customJoints = body.customJoints.filter(j => !gone.has(j.id));
      for (const j of body.customJoints) {
        if (gone.has(j.parent)) j.parent = null;
        if (gone.has(j.twin)) j.twin = null;
      }
      for (const other of JOINT_NAMES) if (gone.has(body.jointMeta[other].parent)) delete body.jointMeta[other].parent;
    });
    for (const dead of gone) if (body.pivots) delete body.pivots[dead];
    return [...gone];
  }

  return {
    setMirror, mirrorOn, setType, setAxis, setLimit, restoreDefaults, own, carried, pivotBone, pairId, autoParent, outward,
    add, remove, addBone, removeBone, clearBones, setParent, movePivot, attach, rename
  };
})();

Object.assign(SkeletonFitJoints, SkeletonFitJointsEdit);

if (typeof module !== 'undefined') module.exports = SkeletonFitJointsEdit;
