'use strict';

const SkeletonFitJointTable = (() => {
  const ball = (min, max) => ({ type: 'ball', axis: [1, 0, 0], limits: { min, max } });
  const hinge = (axis, min, max) => ({ type: 'hinge', axis, limits: { min: [min, 0, 0], max: [max, 0, 0] } });
  const PARTS = {
    neck: { label: 'Neck', midline: true, anchor: 'T1', between: ['C7', 'T1'], bones: /^(Head|Jaw|C[1-7])$/, meta: ball([-45, -60, -45], [45, 60, 45]) },
    girdle: { label: 'collarbone / girdle', anchor: 'Sternum', between: ['Sternum', 'Clavicula_'], bones: /^(Scapula|Clavicula)$/, meta: ball([-40, -15, -10], [10, 15, 45]) },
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
  digit(FOOT, 'toe1Mtp', 'big toe base', 'subtalar', 'Foot', 1, 'Meta', 'ProxP', hinge([1, 0, 0], -70, 45));
  digit(FOOT, 'toe1Ip', 'big toe end joint', 'toe1Mtp', 'Foot', 1, 'ProxP', 'DistP', hinge([1, 0, 0], 0, 90));
  for (const [k, word] of [[2, '2nd'], [3, '3rd'], [4, '4th'], [5, 'little']]) {
    digit(FOOT, `toe${k}Mtp`, `${word} toe base`, 'subtalar', 'Foot', k, 'Meta', 'ProxP', hinge([1, 0, 0], -40, 40));
    digit(FOOT, `toe${k}Pip`, `${word} toe middle joint`, `toe${k}Mtp`, 'Foot', k, 'ProxP', 'MidP', hinge([1, 0, 0], 0, 35));
    digit(FOOT, `toe${k}Dip`, `${word} toe end joint`, `toe${k}Pip`, 'Foot', k, 'MidP', 'DistP', hinge([1, 0, 0], -30, 60));
  }
  const LEGACY = {
    neck: ball([-60, -80, -45], [60, 80, 45]), girdle: ball([-15, -25, -15], [15, 25, 30]), shoulder: ball([-90, -135, -100], [90, 45, 150]),
    elbow: hinge([0, 0, 1], -150, 0), wrist: ball([-90, -80, -45], [90, 80, 45]),
    hip: ball([-125, -45, -30], [30, 45, 45]), knee: hinge([1, 0, 0], -35, 150), ankle: hinge([1, 0, 0], -100, 60)
  };

  const on = (list, side) => list.map(part => part + side);
  const MAIN = ['neck', ...on(ARM, 'L'), ...on(ARM, 'R'), ...on(LEG, 'L'), ...on(LEG, 'R')];
  const GROUPS = [['Body joints', MAIN], ['Left hand', on(HAND, 'L')], ['Right hand', on(HAND, 'R')], ['Left foot', on(FOOT, 'L')], ['Right foot', on(FOOT, 'R')]];
  const NAMES = GROUPS.flatMap(([, ids]) => ids);
  const partOf = id => (PARTS[id] ? id : id.slice(0, -1));
  const sideOf = id => (PARTS[id] ? '' : id.slice(-1));
  const path = part => (PARTS[part].up ? path(PARTS[part].up).concat([part]) : [part]);
  const STANDARD_PATH = Object.fromEntries(NAMES.map(id => [id, path(partOf(id)).map(part => part + sideOf(id))]));
  const JOINT_ANCHOR = Object.fromEntries(NAMES.map(id => { const bone = PARTS[partOf(id)].anchor; return [id, bone.endsWith('_') ? bone + sideOf(id) : bone]; }));
  const chains = new Map();
  function chainOf(name) {
    let chain = chains.get(name);
    if (chain) return chain;
    const sided = /_([LR])$/.exec(name), base = sided ? name.slice(0, -2) : name;
    let best = null, depth = 0;
    for (const [part, spec] of Object.entries(PARTS)) {
      if (Boolean(spec.midline) === Boolean(sided) || !spec.bones.test(base)) continue;
      const length = path(part).length;
      if (length > depth) { best = part; depth = length; }
    }
    chain = Object.freeze(best ? path(best).map(part => (sided ? part + sided[1] : part)) : []);
    chains.set(name, chain);
    return chain;
  }

  return { PARTS, LEGACY, NAMES, MAIN, GROUPS, STANDARD_PATH, JOINT_ANCHOR, partOf, sideOf, chainOf };
})();

if (typeof module !== 'undefined') module.exports = SkeletonFitJointTable;
