'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const bones = require('./skeleton_fit_bones');

const names = ['Head', 'Rib1_L', 'Rib1_R', 'Femur_L', 'Femur_R'];
const offset = { translation: [.12, .03, -.04], rotation: [30, 20, -15] };

test('editing either side reflects translations and Euler rotations, without aliasing', () => {
  const state = {};
  const input = structuredClone(offset);
  bones.setTransform(state, 'Femur_R', input, names, true);
  assert.deepEqual(state.Femur_L, bones.mirrored(offset));
  input.translation[0] = 9;
  assert.equal(state.Femur_R.translation[0], .12);
  bones.setTransform(state, 'Femur_L', bones.zero(), names, true);
  assert.deepEqual(state.Femur_R, bones.zero());
  assert.throws(() => bones.setTransform(state, 'missing', bones.zero(), names, true), /Unknown bone/);
});

test('mirror of fitted-local geometry commutes with bone rotation and translation', () => {
  const left = [-.4, .9, .12], center = [-.3, .8, .06];
  const reflect = p => [-p[0], p[1], p[2]];
  const result = bones.transformPoint(left, center, offset);
  const opposite = bones.transformPoint(reflect(left), reflect(center), bones.mirrored(offset));
  opposite.forEach((n, i) => assert.ok(Math.abs(n - reflect(result)[i]) < 1e-12));
});

test('symmetry reconciles existing edits from preferred side and locks midline', () => {
  const state = { Rib1_L: offset, Rib1_R: bones.zero(), Head: offset };
  bones.enforceSymmetry(state, names, 'Rib1_R');
  assert.deepEqual(state.Rib1_L, bones.zero());
  assert.deepEqual(state.Head.translation, [0, .03, -.04]);
  assert.deepEqual(state.Head.rotation, [30, 0, 0]);
  bones.setTransform(state, 'Femur_L', offset, names, false);
  assert.deepEqual(state.Femur_R, bones.zero());
});

const joints = ['neck', 'hipL'];
const valid = () => ({ version: 1, selectedIndex: 0, bodies: [{
  sex: 'male', height: 1.8, world: { x: 0, z: 0, yaw: 0, tilt: 0 }, symmetry: true,
  joints: { neck: [0, 0, 0], hipL: [10, 0, 0] }, bones: { Femur_L: offset }
}] });
const models = { male: names };

test('scene validation copies data, restores paired edits, rejects corrupt input', () => {
  const raw = valid();
  const result = bones.validateScene(raw, models, joints);
  assert.deepEqual(result.bodies[0].bones.Femur_R, bones.mirrored(offset));
  const rightOnly = valid(); rightOnly.bodies[0].bones = { Femur_R: bones.mirrored(offset) };
  assert.deepEqual(bones.validateScene(rightOnly, models, joints).bodies[0].bones.Femur_L, offset);
  result.bodies[0].joints.neck[0] = 55;
  assert.equal(raw.bodies[0].joints.neck[0], 0);
  assert.throws(() => bones.validateScene({ ...raw, version: 2 }, models, joints), /scene/);
  const bad = valid(); bad.bodies[0].bones.Femur_L.translation[0] = Infinity;
  assert.throws(() => bones.validateScene(bad, models, joints), /translation/);
  const unknown = valid(); unknown.bodies[0].bones = { Evil: bones.zero() };
  assert.throws(() => bones.validateScene(unknown, models, joints), /Unknown bone/);
});
