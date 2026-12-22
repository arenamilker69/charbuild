'use strict';
const vm = require('vm'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const FILES = ['skeleton_fit_geometry.js', 'skeleton_fit_bones.js', 'skeleton_fit_templates.js', 'skeleton_fit_camera.js', 'skeleton_fit_joint_table.js', 'skeleton_fit_spine.js', 'skeleton_fit_pose.js', 'skeleton_fit_balls.js', 'skeleton_fit_rig.js', 'skeleton_fit_joints.js', 'skeleton_fit_joints_edit.js', 'skeleton_fit_joints_io.js'];

function makeContext() {
  const sandbox = { console, performance, Float32Array, Math, JSON, Date, Map, Set, Object, Array, Number, String, Boolean, Error, Symbol, Promise, setTimeout, clearTimeout, queueMicrotask, structuredClone };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  for (const file of FILES) vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), ctx, { filename: file });
  return ctx;
}
const get = (ctx, name) => vm.runInContext(name, ctx);
function loadSource(ctx, sex, root = ROOT) {
  const objText = fs.readFileSync(path.join(root, `standard_blue_${sex}.obj`), 'utf8');
  const meta = JSON.parse(fs.readFileSync(path.join(root, `standard_blue_${sex}.json`), 'utf8'));
  return get(ctx, 'SkeletonFitTemplates').createSourceEntry(sex, objText, meta);
}
function makeBody(ctx, source, sex, height) {
  const G = get(ctx, 'SkeletonFitGeometry'), R = get(ctx, 'SkeletonFitRig');
  const fit = G.fitVertical(source.meta, height, G.formulaTargets(sex, height));
  const body = {
    id: 1, sex, height, meta: source.meta, sourceMesh: source.mesh,
    fit, meshes: G.transformToFit(source.mesh, G.makeBaseFit(source.meta), fit), joints: R.createJointState(), boneTransforms: {}, symmetry: source.templateSymmetry ?? true,
    selectedBone: 'Head', selectedBones: new Set(['Head']), pickMeshes: [],
    worldX: 0, worldY: 0, worldZ: 0, yaw: 0, tilt: 0, roll: 0, grounded: true,
    buffers: null, markerBuffers: null, drawCount: 0, markerCount: 0,
    partBounds: null, pivots: null, meshBounds: null
  };
  R.buildPivots(body);
  R.updateGroundHeight(body);
  return body;
}

module.exports = { ROOT, makeContext, get, loadSource, makeBody };
