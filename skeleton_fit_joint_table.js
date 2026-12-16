'use strict';

const SkeletonFitJointTable = (() => {
  const ball = (min, max) => ({ type: 'ball', axis: [1, 0, 0], limits: { min, max } });
  const hinge = (axis, min, max) => ({ type: 'hinge', axis, limits: { min: [min, 0, 0], max: [max, 0, 0] } });
  const jaw = (min, max, track) => ({ type: 'jaw', axis: [1, 0, 0], limits: { min, max }, track });
  const PARTS = {
    jaw: { label: 'Jaw', midline: true, up: 'c0c1', anchor: 'Head', between: ['Head', 'Jaw'], bones: /^Jaw$/, meta: jaw([0, -0.001, -0.01], [33, 0.011, 0.01], [0.015, 40, 8, 0.1065]) },
    girdle: { label: 'collarbone / girdle', up: 't4t5', anchor: 'Sternum', between: ['Sternum', 'Clavicula_'], bones: /^(Scapula|Clavicula)$/, meta: ball([-40, -15, -10], [10, 15, 45]) },
    shoulder: { label: 'shoulder joint', up: 'girdle', anchor: 'Scapula_', between: ['Scapula_', 'Humerus_'], bones: /^Humerus$/, meta: ball([0, -130, -130], [180, 45, 90]) },
    elbow: { label: 'elbow', up: 'shoulder', anchor: 'Humerus_', between: ['Humerus_', 'Radius_'], bones: /^Ulna$/, meta: hinge([0, 0.5, 0.866], 0, 150) },
    forearm: { label: 'forearm turn', up: 'elbow', anchor: 'Ulna_', between: ['Ulna_', 'Radius_'], bones: /^Radius$/, meta: hinge([1, 0, 0], -80, 80) },
    wrist: { label: 'wrist', up: 'forearm', anchor: 'Radius_', between: ['Radius_', /^Hand/], bones: /^Hand/, meta: ball([0, -80, -30], [0, 70, 20]) },
    hip: { label: 'hip', anchor: 'Pelvis_', between: ['Pelvis_', 'Femur_'], bones: /^Femur$/, meta: ball([-120, -45, -20], [20, 45, 40]) },
    knee: { label: 'knee', up: 'hip', anchor: 'Femur_', between: ['Femur_', 'Tibia_'], bones: /^(Patella|Tibia|Fibula)$/, meta: hinge([1, 0, 0], 0, 135) },
    ankle: { label: 'ankle', up: 'knee', anchor: 'Tibia_', between: ['Tibia_', 'Tal_'], bones: /^Tal$/, meta: hinge([1, 0, 0], -20, 50) },
    subtalar: { label: 'foot tilt', up: 'ankle', anchor: 'Tal_', between: ['Tal_', 'Cal_'], bones: /^(Foot|Cal|Nav|Cub|InterCun|LatCun|MedCun)/, meta: hinge([0, 0.5, 0.866], -35, 15) },
    thumbCmc: {
      label: 'thumb base', up: 'wrist', anchor: 'HandTrapezium_', between: ['HandTrapezium_', 'HandMeta1_'], bones: /^HandMeta1$/, meta: ball([-15, -50, -30], [35, 25, 30]),
      digit: { kind: 'Hand', k: 1, ball: 'HandTrapezium', cup: 'HandMeta1', saddle: true }
    }
  };
  const SPINE_BONES = ['Head', 'C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'T10', 'T11', 'T12', 'L1', 'L2', 'L3', 'L4', 'L5', 'Sacrum'];
  const SPINE_ROWS = [
    ['neck', 'Neck', [[3.5, 21, 2.4, 0.95], [8.1, 5.6, 38.5, 3.8], [5.6, 3.9, 3.1, 5.65, 0.59, 0.41], [8.8, 6.1, 4, 6.2, 0.6, 0.34], [11.4, 8, 5.3, 4.9, 0.31, 0.19], [10.1, 7, 4.6, 5, 0.46, 0.16], [7.3, 5, 2.3, 5.3, 0.21, 0.12], [2.4, 1.7, 1.6, 2.5, 0.21, 0.12]]],
    ['chest', 'Chest', [[2.1, 1.8, 1.2, 1.4], [1.4, 1.2, 1.6, 1.3], [0.7, 0.5, 1.4, 1.4], [0.5, 0.4, 1.6, 0.9], [0.8, 0.7, 1.8, 0.8], [1.2, 0.9, 1.9, 1.1], [1, 0.9, 2.3, 1.7], [1.5, 1.2, 2.5, 1.3], [1.8, 1.5, 2.7, 1.6], [2, 1.6, 2.6, 1.8], [2.1, 1.7, 1.3, 2.3], [2.3, 1.9, 0.5, 2.2, 0, 0.25]].map(row => (row.length > 4 ? row : [...row, 0.2, 0]))],
    ['back', 'Lower back', [[8, 5, 1, 5], [10, 3, 1, 5], [12, 1, 1.5, 5], [13, 2, 1.5, 3], [9, 5, 1, 1.5]].map(row => [...row, 0, 0.25])]
  ];
  const SPINE = [], REGIONS = {}, short = bone => (bone === 'Head' ? 'c0' : bone === 'Sacrum' ? 's1' : bone.toLowerCase()), spoken = bone => (bone === 'Head' ? 'skull' : bone === 'Sacrum' ? 'sacrum' : bone);
  for (const [region, word, rows] of SPINE_ROWS) {
    REGIONS[region] = { label: word, ids: [] };
    for (const [bend, back, turn, tilt, below, behind] of rows) {
      const upper = SPINE_BONES[SPINE.length], lower = SPINE_BONES[SPINE.length + 1], id = short(upper) + short(lower), rib = /^T\d+$/.test(upper) ? `|Rib${upper.slice(1)}` : '';
      PARTS[id] = {
        label: `${word} ${spoken(upper)}–${spoken(lower)}`, midline: true, anchor: lower, between: [lower, upper], bones: new RegExp(`^(${upper}${rib}${upper === 'T4' ? '|Sternum' : ''})$`),
        meta: ball([-back, -turn, -tilt], [bend, turn, tilt]), spine: { region, upper, lower, ...(below === undefined ? {} : { centre: [below, behind] }) }
      };
      if (SPINE.length) PARTS[SPINE[SPINE.length - 1]].up = id;
      SPINE.push(id); REGIONS[region].ids.push(id);
    }
  }
  const ARM = ['girdle', 'shoulder', 'elbow', 'forearm', 'wrist'], LEG = ['hip', 'knee', 'ankle', 'subtalar'], HAND = ['thumbCmc'], FOOT = [];
  const digit = (list, part, label, up, kind, k, from, to, meta) => {
    const ball = `${kind}${from}${k}`, cup = `${kind}${to}${k}`;
    PARTS[part] = { label, up, anchor: `${ball}_`, between: [`${ball}_`, `${cup}_`], bones: new RegExp(`^${cup}$`), meta, digit: { kind, k, ball, cup } };
    list.push(part);
  };
  digit(HAND, 'thumbMcp', 'thumb knuckle', 'thumbCmc', 'Hand', 1, 'Meta', 'ProxP', hinge([0, 0, -1], -35, 15));
  digit(HAND, 'thumbIp', 'thumb end joint', 'thumbMcp', 'Hand', 1, 'ProxP', 'DistP', hinge([0, 0, -1], 0, 80));
  for (const [name, k] of [['index', 2], ['middle', 3], ['ring', 4], ['little', 5]]) {
    digit(HAND, `${name}Mcp`, `${name} finger knuckle`, 'wrist', 'Hand', k, 'Meta', 'ProxP', ball([0, -90, -20], [0, 30, 20]));
    digit(HAND, `${name}Pip`, `${name} finger middle joint`, `${name}Mcp`, 'Hand', k, 'ProxP', 'MidP', hinge([0, -1, 0], 0, 100));
    digit(HAND, `${name}Dip`, `${name} finger end joint`, `${name}Pip`, 'Hand', k, 'MidP', 'DistP', hinge([0, -1, 0], 0, 90));
  }
  digit(FOOT, 'toe1Mtp', 'big toe base', 'subtalar', 'Foot', 1, 'Meta', 'ProxP', ball([-70, -10, 0], [45, 20, 0]));
  digit(FOOT, 'toe1Ip', 'big toe end joint', 'toe1Mtp', 'Foot', 1, 'ProxP', 'DistP', hinge([1, 0, 0], 0, 90));
  for (const [k, word] of [[2, '2nd'], [3, '3rd'], [4, '4th'], [5, 'little']]) {
    digit(FOOT, `toe${k}Mtp`, `${word} toe base`, 'subtalar', 'Foot', k, 'Meta', 'ProxP', ball([-40, -10, 0], [40, 10, 0]));
    digit(FOOT, `toe${k}Pip`, `${word} toe middle joint`, `toe${k}Mtp`, 'Foot', k, 'ProxP', 'MidP', hinge([1, 0, 0], 0, 35));
    digit(FOOT, `toe${k}Dip`, `${word} toe end joint`, `toe${k}Pip`, 'Foot', k, 'MidP', 'DistP', hinge([1, 0, 0], -30, 60));
  }

  const on = (list, side) => list.map(part => part + side);
  const MAIN = ['jaw', ...on(ARM, 'L'), ...on(ARM, 'R'), ...on(LEG, 'L'), ...on(LEG, 'R')];
  const GROUPS = [['Body joints', MAIN], ['Spine', SPINE], ['Left hand', on(HAND, 'L')], ['Right hand', on(HAND, 'R')], ['Left foot', on(FOOT, 'L')], ['Right foot', on(FOOT, 'R')]];
  const NAMES = GROUPS.flatMap(([, ids]) => ids);
  const partOf = id => (PARTS[id] ? id : id.slice(0, -1));
  const sideOf = id => (PARTS[id] ? '' : id.slice(-1));
  const path = part => (PARTS[part].up ? path(PARTS[part].up).concat([part]) : [part]);
  const named = (parts, side) => parts.map(part => (PARTS[part].midline ? part : part + side));
  const STANDARD_PATH = Object.fromEntries(NAMES.map(id => [id, named(path(partOf(id)), sideOf(id))]));
  const JOINT_ANCHOR = Object.fromEntries(NAMES.map(id => { const bone = PARTS[partOf(id)].anchor; return [id, bone.endsWith('_') ? bone + sideOf(id) : bone]; }));
  const chains = new Map();
  function chainOf(name) {
    let chain = chains.get(name);
    if (chain) return chain;
    const sided = /_([LR])$/.exec(name), base = sided ? name.slice(0, -2) : name;
    let best = null, depth = 0;
    for (const [part, spec] of Object.entries(PARTS)) {
      if ((!spec.midline && !sided) || !spec.bones.test(base)) continue;
      const length = path(part).length;
      if (length > depth) { best = part; depth = length; }
    }
    chain = Object.freeze(best ? named(path(best), sided ? sided[1] : '') : []);
    chains.set(name, chain);
    return chain;
  }

  const regionOf = id => (PARTS[id] && PARTS[id].spine ? { key: PARTS[id].spine.region, ...REGIONS[PARTS[id].spine.region] } : null);
  return { PARTS, NAMES, MAIN, GROUPS, SPINE, REGIONS, STANDARD_PATH, JOINT_ANCHOR, partOf, sideOf, chainOf, regionOf };
})();

if (typeof module !== 'undefined') module.exports = SkeletonFitJointTable;
