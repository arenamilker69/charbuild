'use strict';

const SkeletonFitJointsIO = (() => {
  const P = SkeletonFitPose, J = SkeletonFitJoints;
  const { JOINT_NAMES } = P;
  const { TYPES, GENERIC, TRACK, DEFAULT_META, MAX_CUSTOM, ensure, touch, cloneMeta, cloneLimits, normLimits, normTrack, clampValue, value, setValue, tidy } = J;
  const STANDARD = new Set(JOINT_NAMES), APP = 'skeleton-studio-joints', SIZED = Boolean(DEFAULT_META.jaw && DEFAULT_META.jaw.track);
  const clampNum = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  function serialize(body, withValues = true) {
    ensure(body);
    const entry = (m, v) => ({ type: m.type, axis: m.axis.slice(), limits: cloneLimits(m.limits), ...(m.type === 'jaw' ? { track: m.track.slice() } : {}), ...(withValues ? { value: v.slice() } : {}) });
    const wired = m => ({ ...(m.pivot ? { pivot: { bone: m.pivot.bone, local: m.pivot.local.slice() } } : {}), ...(m.parent ? { parent: m.parent } : {}) });
    const mark = (m, d) => (J.sameMeta(m, d) ? { stock: true } : J.turns(m.type) && J.turns(d.type) && J.sameAxis(m.axis, d.axis) ? { ownAxis: true } : {});
    return {
      app: APP, version: 3, sex: body.sex, ...(SIZED ? { jawWidth: (body.stockBalls && body.stockBalls.jaw && body.stockBalls.jaw.width) || DEFAULT_META.jaw.track[3] } : {}),
      standard: Object.fromEntries(JOINT_NAMES.map(id => [id, { ...entry(body.jointMeta[id], value(body, id)), ...wired(body.jointMeta[id]), ...mark(body.jointMeta[id], J.defaultMeta(body, id)) }])),
      bones: { ...body.boneHome },
      custom: body.customJoints.map(j => ({ id: j.id, name: j.name, bone: j.bone, local: j.local.slice(), parent: j.parent, twin: j.twin || null, children: j.children.slice(), ...entry(j, j.value) }))
    };
  }
  const triple = v => Array.isArray(v) && v.length === 3 && v.every(n => typeof n === 'number' && Number.isFinite(n));
  function readMeta(raw, fallback, what) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error(`Joints file: ${what} is not an object.`);
    if (!TYPES.includes(raw.type)) throw new Error(`Joints file: ${what} has an unknown type.`);
    if (raw.axis !== undefined && (!triple(raw.axis) || Math.hypot(...raw.axis) < 1e-6)) throw new Error(`Joints file: ${what} has an invalid axis.`);
    if (raw.value !== undefined && !triple(raw.value)) throw new Error(`Joints file: ${what} has an invalid value.`);
    const l = raw.limits, t = raw.track;
    if (l !== undefined && (!l || !triple(l.min) || !triple(l.max))) throw new Error(`Joints file: ${what} has invalid limits.`);
    if (t !== undefined && (!Array.isArray(t) || t.length !== 4 || t.some(n => typeof n !== 'number' || !Number.isFinite(n)))) throw new Error(`Joints file: ${what} has an invalid slide.`);
    const m = { type: raw.type, axis: raw.axis ? P.unit(raw.axis).map(tidy) : fallback.axis.slice(), limits: normLimits(raw.type, l || (fallback.type === raw.type ? fallback.limits : GENERIC[raw.type])) };
    if (raw.type === 'jaw') m.track = normTrack(t || fallback.track || TRACK);
    const hard = J.HARD[raw.type], given = raw.value ? raw.value.map((n, i) => tidy(clampNum(n, -(hard[i] || 0), hard[i] || 0))) : [0, 0, 0];
    return { ...m, value: clampValue(m, given), given };
  }
  function validate(raw, boneNames) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('This is not a Skeleton Studio joints file.');
    if (raw.app !== APP) throw new Error(Array.isArray(raw.bodies) ? 'This is a scene file. Use Open scene JSON for it.' : 'This is not a Skeleton Studio joints file.');
    if (raw.version !== 3) throw new Error('Unsupported joints file version.');
    if (raw.jawWidth !== undefined && !(typeof raw.jawWidth === 'number' && raw.jawWidth >= 0.02 && raw.jawWidth <= 0.5)) throw new Error('Joints file: "jawWidth" is not a valid length.');
    const have = new Set(boneNames), standard = {};
    const given = raw.standard === undefined ? {} : raw.standard;
    if (!given || typeof given !== 'object' || Array.isArray(given)) throw new Error('Joints file: "standard" is not an object.');
    for (const id of JOINT_NAMES) {
      const g = given[id];
      standard[id] = g === undefined ? { ...cloneMeta(DEFAULT_META[id]), value: [0, 0, 0], stock: true } : readMeta(g, DEFAULT_META[id], id);
      if (g !== undefined) for (const key of ['stock', 'ownAxis']) if (g[key] === true) standard[id][key] = true;
      if (!g || g.pivot === undefined || g.pivot === null) continue;
      if (typeof g.pivot !== 'object' || typeof g.pivot.bone !== 'string' || !triple(g.pivot.local)) throw new Error(`Joints file: ${id} has no valid position.`);
      if (have.has(g.pivot.bone)) standard[id].pivot = { bone: g.pivot.bone, local: g.pivot.local.map(n => clampNum(n, -50, 50)) };
    }
    const bones = {}, map = raw.bones === undefined ? {} : raw.bones;
    if (!map || typeof map !== 'object' || Array.isArray(map)) throw new Error('Joints file: "bones" is not an object.');
    for (const [name, to] of Object.entries(map)) {
      if (to !== 'none' && !STANDARD.has(to)) throw new Error('Joints file: "bones" names an unknown joint.');
      if (have.has(name) && P.stockHome(name) !== (to === 'none' ? null : to)) bones[name] = to;
    }
    const list = raw.custom === undefined ? [] : raw.custom;
    if (!Array.isArray(list)) throw new Error('Joints file: "custom" is not a list.');
    if (list.length > MAX_CUSTOM) throw new Error(`Joints file: more than ${MAX_CUSTOM} custom joints.`);
    const custom = [], seen = new Set();
    let skipped = 0;
    for (const item of list) {
      const what = `custom joint ${custom.length + skipped + 1}`;
      if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error(`Joints file: ${what} is not an object.`);
      if (typeof item.id !== 'string' || !/^[A-Za-z0-9_-]{1,40}$/.test(item.id) || STANDARD.has(item.id) || item.id === 'body' || seen.has(item.id)) throw new Error(`Joints file: ${what} has a missing or duplicate id.`);
      if (typeof item.bone !== 'string' || !triple(item.local)) throw new Error(`Joints file: ${what} has no valid position.`);
      if (item.children !== undefined && (!Array.isArray(item.children) || item.children.some(n => typeof n !== 'string'))) throw new Error(`Joints file: ${what} has an invalid bone list.`);
      seen.add(item.id);
      if (!have.has(item.bone)) { skipped++; continue; }
      custom.push({
        id: item.id, name: String(typeof item.name === 'string' && item.name.trim() ? item.name.trim() : item.id).slice(0, 60), bone: item.bone,
        local: item.local.map(n => clampNum(n, -50, 50)), parent: typeof item.parent === 'string' ? item.parent : null, twin: typeof item.twin === 'string' ? item.twin : null,
        children: [...new Set(item.children || [])].filter(name => have.has(name)), ...readMeta(item, { type: 'hinge', axis: [1, 0, 0], limits: GENERIC.hinge }, what)
      });
    }
    const ids = new Set(custom.map(j => j.id));
    for (const j of custom) {
      if (j.parent !== 'body' && (j.parent === j.id || !(STANDARD.has(j.parent) || ids.has(j.parent)))) j.parent = null;
      if (j.twin === j.id || !ids.has(j.twin)) j.twin = null;
    }
    for (const id of JOINT_NAMES) {
      const to = given[id] && given[id].parent;
      if (to === 'body' || (typeof to === 'string' && to !== id && (STANDARD.has(to) || ids.has(to)))) standard[id].parent = to;
    }
    if (P.hasCycle({ meshes: boneNames.map(name => ({ name })), customJoints: custom, jointMeta: standard, boneHome: bones, jointsWired: true })) throw new Error('Joints file: the joints carry each other in a loop.');
    return { standard, custom, skipped, bones, jawWidth: raw.jawWidth };
  }
  function apply(body, data, values = 'all') {
    ensure(body);
    const held = values === 'none' ? { slide: body.jointSlide, meta: body.jointMeta } : null, now = SIZED ? J.defaultMeta(body, 'jaw') : null;
    const was = SIZED && data.jawWidth ? J.defaultMeta({ stockBalls: { jaw: { axis: [1, 0, 0], width: data.jawWidth } } }, 'jaw') : now, k = SIZED ? now.track[3] / was.track[3] : 1, ways = {};
    body.jointMeta = Object.fromEntries(JOINT_NAMES.map(id => {
      const from = data.standard[id], m = from.stock ? J.defaultMeta(body, id) : cloneMeta(from);
      if (from.ownAxis && !from.stock && J.turns(m.type) && J.turns(DEFAULT_META[id].type)) ways[id] = J.aligned(m, J.defaultMeta(body, id));
      if (id === 'jaw' && k !== 1 && !from.stock && m.type === 'jaw') J.sized(m, was, now);
      if (from.pivot) m.pivot = { bone: from.pivot.bone, local: from.pivot.local.slice() };
      if (from.parent) m.parent = from.parent;
      return [id, m];
    }));
    body.boneHome = { ...(data.bones || {}) };
    body.customJoints = data.custom.map(j => ({ id: j.id, name: j.name, bone: j.bone, local: j.local.slice(), parent: j.parent, twin: j.twin, children: j.children.slice(), ...cloneMeta(j), value: [0, 0, 0] }));
    body.jointSlide = {};
    touch(body);
    for (const id of JOINT_NAMES) {
      const m = body.jointMeta[id], own = held && held.meta[id].type === m.type ? held.slide[id] : undefined;
      if (values === 'custom' && (data.standard[id].stock || ways[id])) J.reaim(body, id, data.standard[id], ways[id]);
      const raw = data.standard[id].value, grown = id === 'jaw' && m.type === 'jaw' ? [raw[0], raw[1] * k, raw[2] * k] : ways[id] < 0 ? [-raw[0], raw[1], raw[2]] : raw;
      if (values === 'all') setValue(body, id, grown);
      else if (held) { if (own !== undefined && (m.type === 'jaw' || m.type === 'slider')) body.jointSlide[id] = m.type === 'jaw' ? own.slice() : own; }
      else if (data.standard[id].type !== m.type || !data.standard[id].given) continue;
      else if (m.type === 'slider') { const slide = data.standard[id].given[0]; if (slide) body.jointSlide[id] = slide; }
      else if (m.type === 'jaw') { const d = data.standard[id], fit = id === 'jaw' && d.value.every((n, i) => Math.abs(n - d.given[i]) <= 1e-6) ? k : 1, slide = [1, 2].map(i => tidy(d.given[i] * fit)); if (slide[0] || slide[1]) body.jointSlide[id] = slide; }
    }
    for (const j of data.custom) setValue(body, j.id, values === 'none' ? [0, 0, 0] : j.value);
    return body;
  }
  function copySetup(source, target) {
    const data = validate(JSON.parse(JSON.stringify(serialize(source, false))), target.meshes.map(mesh => mesh.name));
    apply(target, data, 'none');
    return data;
  }

  return { serialize, validate, apply, copySetup };
})();

Object.assign(SkeletonFitJoints, SkeletonFitJointsIO);

if (typeof module !== 'undefined') module.exports = SkeletonFitJointsIO;
