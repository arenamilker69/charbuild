'use strict';

const $ = id => document.getElementById(id);
const { TARGET_NAMES, formulaTargets, fitVertical, makeBaseFit, transformToFit } = window.SkeletonFitGeometry;
const {
  JOINT_MARKERS, updateGroundHeight, worldBounds, createJointState,
  buildPivots, resetPose, applyPosePreset, transformLocalToWorld, hitRay
} = SkeletonFitRig;
const { MIN_DISTANCE, MAX_DISTANCE } = SkeletonFitCamera;
const {
  downloadObj, downloadJson, measurementTable, createBodyControls,
  reachHtml, parseScenePayload, createTemplateUI, createStorageUI
} = SkeletonFitScene;

const MAX_BODIES = 4;
const canvas = $('view');
const renderer = SkeletonFitGL.createRenderer(canvas);
const camera = SkeletonFitCamera.createCamera();
let bodies = [], selectedId = null, idCounter = 1, drag = null, sourceCache = {}, selectionMode = false, serverWritable = false;
const statues = SkeletonFitStatues;
let lastBoneHit = null;
const fleshSession = SkeletonFitFleshSession.create({
  canvas, camera, getBody: () => selectedBody(), getSource: sex => sourceCache[sex],
  uploadFlesh: (body, ids) => renderer.uploadFlesh(body, SkeletonFitFlesh.buildDrawData(body, fleshSession.storeFor(body.sex), ids)),
  draw: () => draw(),
  getSurfacePoint: bone => (lastBoneHit && lastBoneHit.bone === bone ? lastBoneHit.point : null),
  getSource: sex => sourceCache[sex]
});
const fleshUI = fleshSession.ui;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

const draw = () => {
  renderer.draw(bodies, statues.get(), selectedId, statues.selectedId(), $('showJoints').checked, camera,
    fleshUI && fleshUI.isOpen() ? fleshUI.opacity() : 1);
  statues.drawGizmo(camera, canvas);
};
const uploadBody = body => { renderer.uploadBody(body, $('jointSelect').value); fleshSession.syncBody(body); };
const disposeBody = body => renderer.disposeBody(body);

async function addBody(sex, height, arranged = true) {
  if (bodies.length >= MAX_BODIES) return;
  $('headerStatus').textContent = `Loading ${sex} source mesh…`;
  $('fitStatus').textContent = 'Loading and fitting the source bone geometry…';
  try {
    await loadSource(sex);
    const body = createFitBody(sex, clamp(Number(height) || 1.72, 0.5, 2.5));
    bodies.push(body); selectedId = body.id;
    if (arranged) arrangeBodies();
    else { renderBodyList(); syncSelectedControls(); draw(); }
    updateTargets(); updateFitSummary();
    $('headerStatus').textContent = `${bodies.length} comparison ${bodies.length === 1 ? 'body' : 'bodies'} · ${body.meshes.length} bone meshes`;
  } catch (error) {
    $('headerStatus').textContent = 'Could not load the source mesh';
    $('fitStatus').className = 'status error'; $('fitStatus').textContent = error.message;
  }
}
function updateCameraUI() {
  const freecam = camera.freecam;
  $('freecamToggle').setAttribute('aria-pressed', String(freecam));
  $('zoomRange').hidden = freecam;
  $('zoomValue').hidden = freecam;
  $('freecamBadge').hidden = !freecam;
  $('zoomOut').title = freecam ? 'Step backward (S)' : 'Zoom out';
  $('zoomOut').setAttribute('aria-label', freecam ? 'Move camera backward' : 'Zoom out');
  $('zoomIn').title = freecam ? 'Step forward (W)' : 'Zoom in';
  $('zoomIn').setAttribute('aria-label', freecam ? 'Move camera forward' : 'Zoom in');
  $('zoomRange').value = clamp(camera.distance, MIN_DISTANCE, MAX_DISTANCE);
  $('zoomValue').textContent = `${camera.distance.toFixed(2)} m`;
}
function freecamFocusDistance(cam, forward) {
  const hit = hitRay(bodies, { eye: cam.position.slice(), dir: forward });
  if (hit && hit.distance >= MIN_DISTANCE && hit.distance <= MAX_DISTANCE) return hit.distance;
  const body = selectedBody() || bodies[0];
  if (body) {
    const box = worldBounds(body);
    const dx = (box.min[0] + box.max[0]) * 0.5 - cam.position[0];
    const dy = (box.min[1] + box.max[1]) * 0.5 - cam.position[1];
    const dz = (box.min[2] + box.max[2]) * 0.5 - cam.position[2];
    const proj = dx * forward[0] + dy * forward[1] + dz * forward[2];
    if (proj >= 0.25 && proj <= MAX_DISTANCE) return proj;
  }
  return cam.distance;
}
function toggleFreecamMode() {
  SkeletonFitCamera.toggleFreecam(camera, freecamFocusDistance);
  if (!camera.freecam) keyController.clear();
  canvas.focus({ preventScroll: true });
  updateCameraUI();
  draw();
}
function fitAllBodies() {
  const all = statues.get();
  if (!bodies.length && !all.length) return;
  const boxes = [...bodies.map(worldBounds), ...all.map(worldBounds)];
  SkeletonFitCamera.fitBounds(camera, boxes, canvas.clientWidth / Math.max(1, canvas.clientHeight));
  updateCameraUI();
  draw();
}
function resetCamera() { SkeletonFitCamera.reset(camera); updateCameraUI(); draw(); }
function zoomBy(factor) {
  if (camera.freecam) { SkeletonFitCamera.stepForward(camera, factor < 1 ? 1 : -1, keyController.keys.shift); draw(); return; }
  camera.distance = clamp(camera.distance * factor, MIN_DISTANCE, MAX_DISTANCE);
  updateCameraUI(); draw();
}
function arrangeBodies() {
  bodies.forEach((body, index) => { body.worldX = (index - (bodies.length - 1) * 0.5) * 2.25; });
  camera.target[0] = bodies.length ? bodies.reduce((sum, b) => sum + b.worldX, 0) / bodies.length : 0;
  renderBodyList(); syncSelectedControls(); draw();
}
function renderBodyList() {
  $('bodyCount').textContent = `${bodies.length} / ${MAX_BODIES}`;
  $('bodyList').innerHTML = '';
  for (const body of bodies) {
    const card = document.createElement('div');
    card.className = `body-card${body.id === selectedId ? ' selected' : ''}`;
    const pick = document.createElement('button');
    pick.className = 'body-pick';
    pick.innerHTML = `<strong>${body.sex === 'male' ? 'Male' : 'Female'} · ${body.height.toFixed(2)} m</strong><small>Body ${bodies.indexOf(body) + 1} · X ${body.worldX.toFixed(2)} m</small>`;
    pick.addEventListener('click', () => selectBody(body.id));
    const kill = document.createElement('button');
    kill.className = 'body-x'; kill.title = 'Remove this body'; kill.textContent = '×';
    kill.addEventListener('click', () => removeBody(body.id));
    card.append(pick, kill); $('bodyList').append(card);
  }
  $('removeBody').disabled = !bodies.length;
  $('downloadObj').disabled = !bodies.length;
  $('downloadJson').disabled = !bodies.length;
  $('spawnBody').disabled = bodies.length >= MAX_BODIES;
  $('reachTargetBody').innerHTML = bodies.map((body, i) => `<option value="${body.id}">${body.sex} ${body.height.toFixed(2)} m · Body ${i + 1}</option>`).join('');
  $('cmpBody').innerHTML = bodies.map((body, i) => `<option value="${body.id}">${body.sex} ${body.height.toFixed(2)} m · Body ${i + 1}</option>`).join('');
  if (bodies.length && !bodies.some(body => String(body.id) === $('reachTargetBody').value)) $('reachTargetBody').value = String(bodies[0].id);
}
function selectBody(id) { selectedId = id; renderBodyList(); syncSelectedControls(); draw(); }
function selectedBody() { return bodies.find(body => body.id === selectedId) || null; }
function removeBody(id) {
  const body = bodies.find(item => item.id === id);
  if (!body) return;
  disposeBody(body);
  lastBoneHit = null;
  bodies = bodies.filter(item => item.id !== id);
  if (selectedId === id) selectedId = bodies[0]?.id ?? null;
  renderBodyList(); syncSelectedControls(); updateTargets(); draw();
}
async function changeBodySex(body, sex) {
  if (!body || body.sex === sex) return;
  $('fitStatus').textContent = 'Loading the alternate source skeleton…';
  try {
    await loadSource(sex);
    const replacement = createFitBody(sex, body.height);
    disposeBody(body);
    const old = {
      id: body.id, worldX: body.worldX, worldZ: body.worldZ, yaw: body.yaw, tilt: body.tilt,
      joints: body.joints, boneTransforms: body.boneTransforms, symmetry: body.symmetry,
      selectedBone: body.selectedBone, selectedBones: body.selectedBones
    };
    Object.assign(body, replacement, old);
    const names = body.meshes.map(mesh => mesh.name);
    body.boneTransforms = Object.fromEntries(Object.entries(old.boneTransforms).filter(([name]) => names.includes(name)));
    if (!names.includes(body.selectedBone)) body.selectedBone = names[0];
    body.selectedBones = new Set([...old.selectedBones].filter(name => names.includes(name)));
    uploadBody(body);
    renderBodyList(); syncSelectedControls(); updateTargets(); updateFitSummary(); draw();
  } catch (error) { $('fitStatus').className = 'status error'; $('fitStatus').textContent = error.message; }
}
function syncSelectedControls() {
  const body = selectedBody(), disabled = !body;
  for (const id of ['bodyHeight', 'bodyHeightRange', 'bodySex', 'worldX', 'worldZ', 'worldYaw', 'worldTilt', 'jointSelect', 'jointX', 'jointY', 'jointZ', 'posePreset', 'applyPose', 'resetJoint', 'resetPose', 'boneSelect', 'boneSymmetry', 'resetBone']) $(id).disabled = disabled;
  templateUI.syncTemplateControls();
  if (!body) {
    $('activeBodyLabel').textContent = 'No body selected';
    $('sceneLabel').textContent = 'No skeletons in view';
    $('sceneSub').textContent = 'Spawn a body to start a comparison';
    $('boneSelect').replaceChildren();
    $('boneSelectionCount').textContent = 'Spawn a body to select bones.';
    $('selectedBones').textContent = '';
    return;
  }
  $('activeBodyLabel').textContent = `${body.sex} · ${body.height.toFixed(2)} m`;
  $('bodyHeight').value = body.height.toFixed(2); $('bodyHeightRange').value = body.height;
  $('bodySex').value = body.sex;
  $('worldX').value = body.worldX.toFixed(2); $('worldZ').value = body.worldZ.toFixed(2);
  $('worldYaw').value = body.yaw.toFixed(0); $('worldTilt').value = body.tilt.toFixed(0);
  bodyControls.syncJoints(body); bodyControls.syncBones(body); updateSceneLabel();
}
function updateSceneLabel() {
  const bits = [];
  if (bodies.length) bits.push(`${bodies.length} ${bodies.length === 1 ? 'skeleton' : 'skeletons'}`);
  const all = statues.get();
  if (all.length) bits.push(`${all.length} ${all.length === 1 ? 'statue' : 'statues'}`);
  $('sceneLabel').textContent = `${bits.join(' · ')} · ${bodies.reduce((n, b) => n + b.meshes.length, 0) + all.reduce((n, s) => n + s.meshes.length, 0)} meshes`;
  const sel = selectedBody() || statues.selected();
  if (sel) {
    const kind = sel.key ? 'statue' : 'skeleton';
    $('sceneSub').textContent = `Selected: ${sel.label || sel.sex} · ${kind} · ${(sel.height_m || sel.height).toFixed(2)} m`;
  } else $('sceneSub').textContent = bodies.length || all.length ? 'Click a mesh or list entry to select' : 'Spawn a body or statue to start a comparison';
}
function updateFitSummary() {
  const body = selectedBody();
  if (!body) return;
  const status = $('fitStatus');
  status.className = `status ${body.fit.blended ? '' : 'good'}`;
  status.textContent = body.fit.blended
    ? 'A safe head / neck / pelvis blend was used. See the fitted column for the achieved values.'
    : 'Formula fit ready. The preview uses proportion-specific transforms, not one uniform body scale.';
  updateSceneLabel();
}
function updateTargets() {
  const body = selectedBody();
  if (!body) { $('targets').innerHTML = ''; return; }
  $('targets').innerHTML = measurementTable(body.fit);
}
function applyPose(body, preset) {
  applyPosePreset(body, preset);
  $('worldTilt').value = body.tilt.toFixed(0);
  uploadBody(body); bodyControls.syncJoints(body);
}
function checkReach() {
  const source = selectedBody();
  const target = bodies.find(body => String(body.id) === $('reachTargetBody').value);
  if (!source || !target) { $('reachResult').textContent = 'Spawn a body first.'; return; }
  const out = reachHtml(source, target, $('reachLimb').value, $('reachTarget').value, Number($('reachTolerance').value));
  const result = $('reachResult');
  result.className = `status ${out.good ? 'good' : 'error'}`;
  result.innerHTML = out.html;
}
async function loadScene(raw) {
  const next = await parseScenePayload(raw, loadSource, sourceCache, createFitBody, uploadBody, disposeBody);
  bodies.forEach(disposeBody);
  bodies = next.bodies;
  selectedId = next.selectedId;
  if (next.flesh) fleshSession.setStores(next.flesh);
  templateUI.syncTemplateControls(); renderBodyList(); syncSelectedControls(); updateTargets(); updateFitSummary();
  fleshUI.sync(); bodies.forEach(body => fleshSession.syncBody(body)); draw();
}
const storageUI = createStorageUI({
  $, getBodies: () => bodies, getSelectedId: () => selectedId, sourceCache, loadSceneFn: loadScene,
  getFlesh: () => fleshSession.stores
});
function setWorld(field, prop, lo, hi) {
  const body = selectedBody(); if (!body) return;
  body[prop] = clamp(Number($(field).value) || 0, lo, hi);
  updateGroundHeight(body);
  renderBodyList(); updateSceneLabel(); draw();
}
function createFitBody(sex, height) {
  const source = sourceCache[sex];
  if (!source) throw new Error(`The ${sex} mesh has not finished loading yet.`);
  const fit = fitVertical(source.meta, height, formulaTargets(sex, height));
  const meshes = transformToFit(source.mesh, makeBaseFit(source.meta), fit);
  const body = {
    id: idCounter++, sex, height, meta: source.meta, sourceMesh: source.mesh,
    fit, meshes, joints: createJointState(), boneTransforms: {}, symmetry: source.templateSymmetry ?? true,
    selectedBone: 'Head', selectedBones: new Set(['Head']), pickMeshes: [],
    worldX: 0, worldY: 0, worldZ: 0, yaw: 0, tilt: 0,
    buffers: null, markerBuffers: null, drawCount: 0, markerCount: 0,
    partBounds: null, pivots: null, meshBounds: null
  };
  buildPivots(body);
  updateGroundHeight(body);
  uploadBody(body);
  return body;
}
async function loadSource(sex) {
  const [objResponse, jsonResponse] = await Promise.all([
    fetch(`standard_blue_${sex}.obj`), fetch(`standard_blue_${sex}.json`)
  ]);
  if (!objResponse.ok || !jsonResponse.ok) {
    throw new Error('Could not load the source OBJ and JSON. Open this page from the repository root through a local web server.');
  }
  const [objText, meta] = await Promise.all([objResponse.text(), jsonResponse.json()]);
  sourceCache[sex] = SkeletonFitTemplates.createSourceEntry(sex, objText, meta);
  return sourceCache[sex];
}
function refreshBodyGeometry(body) {
  const source = sourceCache[body.sex];
  if (source) { body.meta = source.meta; body.sourceMesh = source.mesh; }
  body.fit = fitVertical(body.meta, body.height, formulaTargets(body.sex, body.height));
  body.meshes = transformToFit(body.sourceMesh, makeBaseFit(body.meta), body.fit);
  buildPivots(body);
  updateGroundHeight(body);
  uploadBody(body);
}
function refreshBodiesForSexes(sexes) {
  for (const body of bodies) if (sexes.includes(body.sex)) refreshBodyGeometry(body);
  templateUI.syncTemplateControls(); syncSelectedControls(); updateTargets(); updateFitSummary(); draw();
}
const keyController = SkeletonFitCamera.createKeyController(camera, {
  onToggle: () => toggleFreecamMode(),
  onDraw: draw
});
function selectMarkerAt(clientX, clientY) {
  if (!$('showJoints').checked) return false;
  const rect = canvas.getBoundingClientRect();
  let nearest = null;
  for (const body of bodies) for (const [label, pivotId, chain] of JOINT_MARKERS) {
    const local = SkeletonFitRig.transformJointChain(body.pivots[pivotId], body, chain);
    const screen = SkeletonFitCamera.projectPoint(camera, transformLocalToWorld(body, local), rect);
    if (!screen) continue;
    const distance = Math.hypot(screen[0] - clientX, screen[1] - clientY);
    if (distance <= 16 && (!nearest || distance < nearest.distance)) nearest = { body, label, distance };
  }
  if (!nearest) return false;
  selectBody(nearest.body.id);
  $('jointSelect').value = nearest.label;
  bodyControls.syncJoints(nearest.body);
  return true;
}
function hitBone(x, y) {
  return hitRay(bodies, SkeletonFitCamera.screenRay(camera, x, y, canvas.getBoundingClientRect()));
}
function selectBonesInBox(x1, y1, x2, y2, additive) {
  const rect = canvas.getBoundingClientRect();
  const left = Math.min(x1, x2), right = Math.max(x1, x2), top = Math.min(y1, y2), bottom = Math.max(y1, y2);
  const groups = bodies.map(body => ({
    body,
    names: body.pickMeshes.filter(mesh => {
      const p = SkeletonFitCamera.projectPoint(camera, transformLocalToWorld(body, mesh.box.center), rect);
      return p && p[0] >= left && p[0] <= right && p[1] >= top && p[1] <= bottom;
    }).map(mesh => mesh.name)
  }));
  const match = groups.find(group => group.body.id === selectedId && group.names.length) ||
    groups.reduce((best, group) => group.names.length > (best?.names.length || 0) ? group : best, null);
  if (match?.names.length) bodyControls.selectBones(match.body, match.names, additive);
}
function drawSelectionBox(x1, y1, x2, y2) {
  const box = $('selectionBox'), rect = canvas.getBoundingClientRect();
  box.hidden = false;
  box.style.left = `${Math.min(x1, x2) - rect.left}px`;
  box.style.top = `${Math.min(y1, y2) - rect.top}px`;
  box.style.width = `${Math.abs(x2 - x1)}px`;
  box.style.height = `${Math.abs(y2 - y1)}px`;
}
const bodyControls = createBodyControls({
  $, uploadBody, draw, onBoneSelected: name => fleshUI.noteBone(name),
  selectBody: id => selectBody(id)
});
const templateUI = createTemplateUI({
  $, selectedBody: () => selectedBody(), sourceCache, loadSource,
  refreshBodiesForSexes, getWritable: () => serverWritable
});

function bindUI() {
  $('spawnBody').addEventListener('click', () => addBody($('spawnSex').value, Number($('spawnHeight').value)));
  $('removeBody').addEventListener('click', () => { if (selectedBody()) removeBody(selectedId); });
  $('arrangeBodies').addEventListener('click', arrangeBodies);
  $('bodyHeight').addEventListener('change', () => changeHeight(Number($('bodyHeight').value)));
  $('bodyHeightRange').addEventListener('input', () => { $('bodyHeight').value = Number($('bodyHeightRange').value).toFixed(2); changeHeight(Number($('bodyHeightRange').value)); });
  $('bodySex').addEventListener('change', () => changeBodySex(selectedBody(), $('bodySex').value));
  for (const [id, prop, lo, hi] of [['worldX', 'worldX', -10, 10], ['worldZ', 'worldZ', -10, 10], ['worldYaw', 'yaw', -180, 180], ['worldTilt', 'tilt', -90, 90]]) $(id).addEventListener('change', () => setWorld(id, prop, lo, hi));
  $('jointSelect').addEventListener('change', () => bodyControls.syncJoints(selectedBody()));
  for (const axis of ['X', 'Y', 'Z']) $(`joint${axis}`).addEventListener('input', () => bodyControls.jointFromUI(selectedBody()));
  $('resetJoint').addEventListener('click', () => { const body = selectedBody(); if (!body) return; body.joints[$('jointSelect').value] = [0, 0, 0]; bodyControls.syncJoints(body); });
  $('resetPose').addEventListener('click', () => { const body = selectedBody(); if (!body) return; resetPose(body); uploadBody(body); bodyControls.syncJoints(body); });
  $('applyPose').addEventListener('click', () => { const body = selectedBody(); if (body) applyPose(body, $('posePreset').value); });
  $('fleshToggle').addEventListener('click', () => {
    fleshUI.setOpen(!fleshUI.isOpen());
    $('fleshToggle').setAttribute('aria-pressed', String(fleshUI.isOpen()));
  });
  $('editBone').addEventListener('click', () => {
    selectionMode = !selectionMode;
    $('editBone').setAttribute('aria-pressed', String(selectionMode));
    canvas.style.cursor = selectionMode ? 'crosshair' : 'grab';
    canvas.focus({ preventScroll: true });
    updateCameraUI();
  });
  $('freecamToggle').addEventListener('click', toggleFreecamMode);
  $('boneSelect').addEventListener('change', () => { const body = selectedBody(); if (body) bodyControls.selectBones(body, [$('boneSelect').value]); });
  $('boneSymmetry').addEventListener('change', () => {
    const body = selectedBody(); if (!body) return;
    body.symmetry = $('boneSymmetry').checked;
    if (body.symmetry) SkeletonFitBones.enforceSymmetry(body.boneTransforms, body.meshes.map(mesh => mesh.name), body.selectedBones);
    bodyControls.syncBones(body); uploadBody(body); draw();
  });
  $('resetBone').addEventListener('click', () => {
    const body = selectedBody(); if (!body) return;
    for (const name of body.selectedBones) SkeletonFitBones.setTransform(body.boneTransforms, name, SkeletonFitBones.zero(), body.meshes.map(mesh => mesh.name), body.symmetry);
    bodyControls.syncBones(body); uploadBody(body); draw();
  });
  templateUI.bind();
  storageUI.bind();
  statues.bind({
    $, draw, body: () => selectedBody(), fitAll: () => fitAllBodies(),
    upload: statue => renderer.uploadStatue(statue), dispose: statue => renderer.disposeStatue(statue),
    message: (text, bad) => {
      $('fitStatus').className = `status${bad ? ' error' : ''}`;
      $('fitStatus').textContent = text;
    }
  });
  $('showJoints').addEventListener('change', draw);
  $('reachTolerance').addEventListener('input', () => { $('toleranceValue').textContent = `${Number($('reachTolerance').value).toFixed(2)} m`; });
  $('checkReach').addEventListener('click', checkReach);
  $('downloadObj').addEventListener('click', () => downloadObj(selectedBody()));
  $('downloadJson').addEventListener('click', () => downloadJson(selectedBody(), TARGET_NAMES, selectedBody() ? sourceCache[selectedBody().sex] : null));
  $('fitView').addEventListener('click', () => { canvas.focus({ preventScroll: true }); fitAllBodies(); });
  $('resetView').addEventListener('click', () => { canvas.focus({ preventScroll: true }); resetCamera(); });
  $('zoomIn').addEventListener('click', () => { canvas.focus({ preventScroll: true }); zoomBy(0.9); });
  $('zoomOut').addEventListener('click', () => { canvas.focus({ preventScroll: true }); zoomBy(1.11); });
  $('zoomRange').addEventListener('input', () => { camera.distance = Number($('zoomRange').value); updateCameraUI(); draw(); });
  canvas.addEventListener('wheel', event => {
    if (!statues.gizmoOn() || !statues.selected()) return;
    if (!statues.hitGizmo(event.clientX, event.clientY, camera, canvas)) return;
    event.preventDefault();
    statues.scaleBy(statues.selected(), event.deltaY > 0 ? -1 : 1);
  }, { passive: false });
  canvas.addEventListener('contextmenu', event => event.preventDefault());
  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0 && event.button !== 1 && event.button !== 2) return;
    event.preventDefault();
    canvas.focus({ preventScroll: true });
    // the statue gismo takes precedence over orbiting: axis arrow first, then a
    // rotation ring, then the statue body itself
    if (statues.gizmoOn() && statues.selected() && event.button === 0) {
      const axis = statues.hitAxis(event.clientX, event.clientY, camera, canvas);
      if (axis) {
        drag = { x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY,
          button: event.button, mode: 'statue-axis', axis, additive: event.shiftKey, moved: false };
        canvas.setPointerCapture(event.pointerId);
        return;
      }
      const ring = statues.hitRing(event.clientX, event.clientY, camera, canvas);
      if (ring) {
        drag = { x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY,
          button: event.button, mode: 'statue-ring', axis: ring, additive: event.shiftKey, moved: false };
        canvas.setPointerCapture(event.pointerId);
        return;
      }
      if (statues.hitGizmo(event.clientX, event.clientY, camera, canvas)) {
        drag = { x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY,
          button: event.button, mode: 'statue-move', additive: event.shiftKey, moved: false };
        canvas.setPointerCapture(event.pointerId);
        return;
      }
    }
    // with the flesh panel open a left click picks a point, it must never orbit the camera
    const picking = fleshUI.isOpen() && event.button === 0;
    const mode = event.button === 1 || (!camera.freecam && !selectionMode && event.shiftKey && event.button === 0)
      ? 'pan' : selectionMode && event.button === 0 ? 'select' : picking ? 'pick' : 'orbit';
    drag = { x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY, button: event.button, mode, additive: event.shiftKey, moved: false };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (!drag) {
      if (statues.gizmoOn()) {
        const axis = statues.hitAxis(event.clientX, event.clientY, camera, canvas);
        const ring = axis ? null : statues.hitRing(event.clientX, event.clientY, camera, canvas);
        statues.setHover(axis ? 'axis-' + axis : ring ? 'ring-' + ring : null);
        canvas.style.cursor = axis || ring ? 'grab' : statues.hitGizmo(event.clientX, event.clientY, camera, canvas) ? 'move' : 'grab';
      }
      return;
    }
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    drag.x = event.clientX; drag.y = event.clientY;
    if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) >= 4) drag.moved = true;
    if (drag.mode === 'select') { if (drag.moved) drawSelectionBox(drag.startX, drag.startY, drag.x, drag.y); return; }
    if (drag.mode === 'pick') return;
    if (drag.mode === 'statue-axis') {
      statues.moveAlongAxis(statues.selected(), drag.axis, [drag.x - dx, drag.y - dy], [drag.x, drag.y], camera, canvas);
      drag.moved = true;
      return;
    }
    if (drag.mode === 'statue-ring') {
      statues.rotateAboutAxis(statues.selected(), drag.axis, [drag.x - dx, drag.y - dy], [drag.x, drag.y], camera, canvas);
      drag.moved = true;
      return;
    }
    if (drag.mode === 'statue-move') { statues.moveBy(statues.selected(), dx, dy, camera); return; }
    if (drag.mode === 'statue-turn') { statues.rotateBy(statues.selected(), dx, dy); return; }
    if (drag.mode === 'orbit') SkeletonFitCamera.dragRotate(camera, dx, dy);
    else SkeletonFitCamera.dragPan(camera, dx, dy, canvas.clientHeight);
    draw();
  });
  canvas.addEventListener('pointerup', event => {
    if (!drag) return;
    $('selectionBox').hidden = true;
    // a statue drag ends here; it must not also count as a bone click
    if (drag.mode === 'statue-move' || drag.mode === 'statue-turn' || drag.mode === 'statue-axis' || drag.mode === 'statue-ring') { drag = null; return; }
    if (drag.button === 0) {
      if (drag.mode === 'select' && drag.moved) selectBonesInBox(drag.startX, drag.startY, event.clientX, event.clientY, drag.additive);
      else if (!drag.moved && !fleshUI.pickPoint(event.clientX, event.clientY, drag.additive) && !selectMarkerAt(event.clientX, event.clientY)) {
        const hit = hitBone(event.clientX, event.clientY);
        if (hit) {
          const ray = SkeletonFitCamera.screenRay(camera, event.clientX, event.clientY, canvas.getBoundingClientRect());
          const world = [0, 1, 2].map(i => ray.eye[i] + ray.dir[i] * hit.distance);
          lastBoneHit = { bone: hit.name, body: hit.body, point: SkeletonFitFlesh.worldToBoneLocal(world, hit.body, hit.name) };
          if (fleshUI.isOpen() && !drag.additive) fleshUI.setBone(hit.name, hit.body);
        }
        if (hit) bodyControls.selectBones(hit.body, [hit.name], drag.additive, drag.additive);
        else if (!drag.additive) {
          const statueHit = hitRay(statues.get(), SkeletonFitCamera.screenRay(event.clientX, event.clientY, canvas.getBoundingClientRect()));
          if (statueHit) statues.select(statueHit.body.id);
        }
      }
    }
    drag = null;
  });
  canvas.addEventListener('pointercancel', () => { $('selectionBox').hidden = true; drag = null; });
  canvas.addEventListener('wheel', event => {
    event.preventDefault();
    SkeletonFitCamera.wheelMove(camera, event.deltaY, event.deltaMode, event.shiftKey || keyController.keys.shift);
    if (!camera.freecam) updateCameraUI();
    draw();
  }, { passive: false });
  window.addEventListener('keydown', handleStatueKey);
  window.addEventListener('keydown', keyController.handleKeyDown);
  window.addEventListener('keyup', keyController.handleKeyUp);
  window.addEventListener('blur', keyController.clear);
  document.addEventListener('visibilitychange', () => { if (document.hidden) keyController.clear(); });
  window.addEventListener('resize', draw);
}
// H shows the statue gizmo so it can be placed by hand
function handleStatueKey(event) {
  if (event.metaKey || event.altKey || event.ctrlKey) return;
  if (SkeletonFitCamera.isTextEditingTarget(event.target)) return;
  if ((event.key || '').toLowerCase() !== 'h') return;
  if (event.preventDefault) event.preventDefault();
  if (event.repeat) return;
  const on = statues.toggleGizmo();
  const label = $('fitStatus');
  if (label) {
    label.className = 'status';
    label.textContent = on
      ? 'Statue gizmo on: drag to move, right-drag to rotate, wheel to scale, H to hide.'
      : 'Statue gizmo off.';
  }
  canvas.focus({ preventScroll: true });
}
async function changeHeight(value) {
  const body = selectedBody(); if (!body) return;
  const height = clamp(Number(value) || 0.5, 0.5, 2.5);
  body.height = height;
  $('bodyHeight').value = height.toFixed(2); $('bodyHeightRange').value = height;
  $('activeBodyLabel').textContent = `${body.sex} · ${height.toFixed(2)} m`;
  refreshBodyGeometry(body);
  renderBodyList(); updateTargets(); updateFitSummary(); draw();
}
async function start() {
  bindUI();
  fleshUI.bindKey();
  $('headerStatus').textContent = 'Loading original OBJ skeletons…';
  try {
    renderer.init();
    await Promise.all([loadSource('male'), loadSource('female')]);
    fetch('api/skeleton-files').then(r => r.ok ? r.json() : null).then(info => {
      if (info?.writable) { serverWritable = true; templateUI.syncTemplateControls(); }
    }).catch(() => {});
    $('headerStatus').textContent = 'Both source skeletons ready';
    try { await statues.loadIndex(); statues.renderList(); } catch (error) { $('fitStatus').className = 'status error'; $('fitStatus').textContent = 'Could not load statue index: ' + error.message; }
    await fleshSession.load();
    await addBody('male', 1.722, false);
    camera.start = [camera.yaw, camera.pitch, camera.distance, camera.target[0], camera.target[1], camera.target[2]];
    camera.position = SkeletonFitCamera.orbitEye(camera);
    templateUI.syncTemplateControls(); updateCameraUI(); draw();
    $('bodyHeightRange').value = 1.722;
    $('sceneLabel').textContent = 'Real bone meshes loaded';
    $('sceneSub').textContent = 'Click a mesh to select it; use Select / box to select groups';
  } catch (error) {
    $('headerStatus').textContent = 'Viewer initialization failed';
    $('fitStatus').className = 'status error'; $('fitStatus').textContent = error.message;
    console.error(error);
  }
}
start();
