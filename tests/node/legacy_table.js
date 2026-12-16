'use strict';
const SkeletonFitJointTable = (() => {
  const ball = (min, max) => ({ type: 'ball', axis: [1, 0, 0], limits: { min, max } });
  const hinge = (axis, min, max) => ({ type: 'hinge', axis, limits: { min: [min, 0, 0], max: [max, 0, 0] } });
  const PARTS = {
    neck: { label: 'Neck', midline: true, anchor: 'T1', between: ['C7', 'T1'], bones: /^(Head|Jaw|C[1-7])$/, meta: ball([-60, -80, -45], [60, 80, 45]) },
    girdle: { label: 'collarbone / girdle', anchor: 'Sternum', between: ['Sternum', 'Clavicula_'], bones: /^(Scapula|Clavicula)$/, meta: ball([-15, -25, -15], [15, 25, 30]) },
    shoulder: { label: 'shoulder joint', up: 'girdle', anchor: 'Scapula_', between: ['Scapula_', 'Humerus_'], bones: /^Humerus$/, meta: ball([-90, -135, -100], [90, 45, 150]) },
    elbow: { label: 'elbow', up: 'shoulder', anchor: 'Humerus_', between: ['Humerus_', 'Radius_'], bones: /^(Radius|Ulna)$/, meta: hinge([0, 0, 1], -150, 0) },
    wrist: { label: 'wrist', up: 'elbow', anchor: 'Radius_', between: ['Radius_', /^Hand/], bones: /^Hand/, meta: ball([-90, -80, -45], [90, 80, 45]) },
    hip: { label: 'hip', anchor: 'Pelvis_', between: ['Pelvis_', 'Femur_'], bones: /^Femur$/, meta: ball([-125, -45, -30], [30, 45, 45]) },
    knee: { label: 'knee', up: 'hip', anchor: 'Femur_', between: ['Femur_', 'Tibia_'], bones: /^(Patella|Tibia|Fibula)$/, meta: hinge([1, 0, 0], -35, 150) },
    ankle: { label: 'ankle', up: 'knee', anchor: 'Tibia_', between: ['Tibia_', 'Tal_'], bones: /^(Foot|Tal|Cal|Nav|Cub|InterCun|LatCun|MedCun)/, meta: hinge([1, 0, 0], -100, 60) }
  };
  const ARM = ['girdle', 'shoulder', 'elbow', 'wrist'], LEG = ['hip', 'knee', 'ankle'];
  const on = (list, side) => list.map(part => part + side);
  const MAIN = ['neck', ...on(ARM, 'L'), ...on(ARM, 'R'), ...on(LEG, 'L'), ...on(LEG, 'R')];
  const GROUPS = [['Body joints', MAIN]], NAMES = MAIN, LEGACY = {};
  const partOf = id => (PARTS[id] ? id : id.slice(0, -1)), sideOf = id => (PARTS[id] ? '' : id.slice(-1));
  const path = part => (PARTS[part].up ? path(PARTS[part].up).concat([part]) : [part]);
  const STANDARD_PATH = Object.fromEntries(NAMES.map(id => [id, path(partOf(id)).map(part => part + sideOf(id))]));
  const JOINT_ANCHOR = Object.fromEntries(NAMES.map(id => { const bone = PARTS[partOf(id)].anchor; return [id, bone.endsWith('_') ? bone + sideOf(id) : bone]; }));
  const chains = new Map();
  function chainOf(name) {
    let chain = chains.get(name);
    if (chain) return chain;
    const sided = /_([LR])$/.exec(name), base = sided ? name.slice(0, -2) : name;
    let best = null, depth = 0;
    for (const [part, spec] of Object.entries(PARTS)) { if (Boolean(spec.midline) === Boolean(sided) || !spec.bones.test(base)) continue; const length = path(part).length; if (length > depth) { best = part; depth = length; } }
    chain = Object.freeze(best ? path(best).map(part => (sided ? part + sided[1] : part)) : []);
    chains.set(name, chain);
    return chain;
  }
  return { PARTS, LEGACY, NAMES, MAIN, GROUPS, SPINE: [], REGIONS: {}, regionOf: () => null, STANDARD_PATH, JOINT_ANCHOR, partOf, sideOf, chainOf };
})();
