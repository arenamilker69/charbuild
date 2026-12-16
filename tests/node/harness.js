'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const ROOT = process.env.APP_ROOT || path.resolve(__dirname, '..', '..');
const BASE = '97b55aabb42847092d1821aa17a2dbd89022f91f';
const OLD_FILES = ['skeleton_fit_geometry.js', 'skeleton_fit_bones.js', 'skeleton_fit_templates.js', 'skeleton_fit_camera.js', 'skeleton_fit_rig.js', 'skeleton_fit_flesh_fit_geom.js', 'skeleton_fit_flesh_fit.js', 'skeleton_fit_flesh.js'];

function makeContext(files, root = ROOT) {
  const sandbox = { console, performance, Float32Array, Math, JSON, Date, Map, Set, Object, Array, Number, String, Boolean, Error, Symbol, Promise, setTimeout, clearTimeout, queueMicrotask, structuredClone };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  const posed = files.includes('skeleton_fit_pose.js') && !files.includes('skeleton_fit_joint_table.js') && fs.existsSync(path.join(root, 'skeleton_fit_joint_table.js')) ? files.flatMap(f => (f === 'skeleton_fit_pose.js' ? ['skeleton_fit_joint_table.js', ...(fs.existsSync(path.join(root, 'skeleton_fit_spine.js')) ? ['skeleton_fit_spine.js'] : []), f] : [f])) : files;
  const list = posed.includes('skeleton_fit_flesh.js') && !posed.includes('skeleton_fit_flesh_shade.js') && fs.existsSync(path.join(root, 'skeleton_fit_flesh_shade.js')) ? posed.flatMap(f => (f === 'skeleton_fit_flesh.js' ? ['skeleton_fit_flesh_shade.js', f] : [f])) : posed;
  for (const f of list) {
    const code = fs.readFileSync(f === 'skeleton_fit_joint_table.js' && process.env.LEGACY_TABLE ? path.join(__dirname, 'legacy_table.js') : path.join(root, f), 'utf8');
    vm.runInContext(code, ctx, { filename: f });
  }
  if (process.env.SEAMS && files.includes('skeleton_fit_balls.js')) vm.runInContext('SkeletonFitBalls.forBody = () => ({})', ctx);
  return ctx;
}
const get = (ctx, name) => vm.runInContext(name, ctx);
function oldRoot() {
  const dir = path.join(__dirname, 'out', 'head');
  fs.mkdirSync(dir, { recursive: true });
  for (const f of OLD_FILES) {
    const to = path.join(dir, f);
    if (!fs.existsSync(to)) fs.writeFileSync(to, require('child_process').execFileSync('git', ['show', `${BASE}:${f}`], { cwd: ROOT, maxBuffer: 1 << 26 }));
  }
  return dir;
}

const CORE = ['skeleton_fit_geometry.js', 'skeleton_fit_bones.js', 'skeleton_fit_templates.js', 'skeleton_fit_camera.js', 'skeleton_fit_rig.js'];

function loadSource(ctx, sex, root = ROOT) {
  const T = get(ctx, 'SkeletonFitTemplates');
  const objText = fs.readFileSync(path.join(root, `standard_blue_${sex}.obj`), 'utf8');
  const meta = JSON.parse(fs.readFileSync(path.join(root, `standard_blue_${sex}.json`), 'utf8'));
  return T.createSourceEntry(sex, objText, meta);
}
function makeBody(ctx, source, sex, height, id = 1) {
  const G = get(ctx, 'SkeletonFitGeometry');
  const R = get(ctx, 'SkeletonFitRig');
  const fit = G.fitVertical(source.meta, height, G.formulaTargets(sex, height));
  const meshes = G.transformToFit(source.mesh, G.makeBaseFit(source.meta), fit);
  const body = {
    id, sex, height, meta: source.meta, sourceMesh: source.mesh,
    fit, meshes, joints: R.createJointState(), boneTransforms: {}, symmetry: source.templateSymmetry ?? true,
    selectedBone: 'Head', selectedBones: new Set(['Head']), pickMeshes: [],
    worldX: 0, worldY: 0, worldZ: 0, yaw: 0, tilt: 0,
    buffers: null, markerBuffers: null, drawCount: 0, markerCount: 0,
    partBounds: null, pivots: null, meshBounds: null
  };
  R.buildPivots(body);
  R.updateGroundHeight(body);
  return body;
}
module.exports = { makeContext, get, CORE, loadSource, makeBody, ROOT, oldRoot };
