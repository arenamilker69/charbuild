'use strict';

const $ = id => document.getElementById(id);
const { TARGET_NAMES, formulaTargets, fitVertical, makeBaseFit, transformToFit } = window.SkeletonFitGeometry;
const {
  JOINT_MARKERS, updateGroundHeight, worldBounds, createJointState,
  buildPivots, resetPose, applyPosePreset, transformLocalToWorld, hitRay
} = SkeletonFitRig;
const { MIN_DISTANCE, MAX_DISTANCE } = SkeletonFitCamera;
const {
  BONE_FIELDS, applyBoneEdit, downloadObj, downloadJson,
  reachHtml, parseScenePayload, createTemplateUI, createStorageUI
} = SkeletonFitScene;

const MAX_BODIES = 4;
const canvas = $('view');
const renderer = SkeletonFitGL.createRenderer(canvas);
const camera = SkeletonFitCamera.createCamera();
let bodies = [], selectedId = null, idCounter = 1, drag = null, sourceCache = {}, selectionMode = false, serverWritable = false;
let statues = [], selectedStatueId = null, statueIndex = [], statuesLoaded = false;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const STATUE_TINT = [0.88, 0.86, 0.84];
const scaleMatrix = s => [s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, 0, 0, 0, 1];

const draw = () => renderer.draw(bodies, statues, selectedId, selectedStatueId, $('showJoints').checked, camera);
const uploadBody = body => renderer.uploadBody(body, $('jointSelect').value);
const uploadStatue = statue => renderer.uploadStatue(statue);
const disposeBody = body => renderer.disposeBody(body);
const disposeStatue = statue => renderer.disposeStatue(statue);

function boundsOf(vertices) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const p of vertices) for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i], p[i]); max[i] = Math.max(max[i], p[i]); }
  return { min, max };
}

async function createStatue(spec, data, isGlb) {
  let mesh;
  if (isGlb) {
    const parsed = await parseGLB(data);
    if (!parsed.objects.length) throw new Error(`Statue ${spec.key} contains no geometry.`);
    mesh = parsed.objects[0];
    mesh.category = 'statue';
  } else {
    const objText = data;
    // Regular OBJ files from the wild usually start with 'v' lines and have no
    // 'o' (object) header. parseOBJ() requires an 'o' line before vertices, so
    // prepend one if missing.
    let hasObjectLine = false;
    for (const raw of objText.split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line[0] === '#') continue;
      const part = line.split(/\s+/);
      if (part[0] === 'o') { hasObjectLine = true; break; }
      if (part[0] === 'v') break; // hit a vertex before any object header
    }
    if (!hasObjectLine) {
      objText = `o ${spec.label.replace(/\s+/g, '_')}\n` + objText;
    }
    const parsed = SkeletonFitGeometry.parseOBJ(objText);
    if (!parsed.objects.length) throw new Error(`Statue ${spec.key} contains no geometry.`);
    mesh = parsed.objects[0];
    mesh.category = 'statue';
  }

  // Auto unit detection + normalize to 1.7 m (skeleton size).
  // Raw OBJ exports are often in millimetres; convert vertices to metres
  // so the scene (metres) and the model-matrix scale agree.
  const box = boundsOf(mesh.vertices);
  const rawHeight = box.max[1] - box.min[1];
  let unitScale = 1;
  if (rawHeight > 100) unitScale = 0.001; // millimetres -> metres

  // Convert vertices to metres in place so uploadStatue() uploads metre
  // values and the model-matrix scale brings them to ~1.7 m in scene.
  for (const v of mesh.vertices) {
    v[0] *= unitScale;
    v[1] *= unitScale;
    v[2] *= unitScale;
  }

  // Recompute bounds now in metres.
  mesh.box = boundsOf(mesh.vertices);
  const heightM = mesh.box.max[1] - mesh.box.min[1];
  const spawnScale = heightM > 0 ? 1.7 / heightM : 1;

  // Object center in metres, used so rotation pivots around the middle
  // of the actual scan instead of the origin (0,0,0).
  const center = [
    (mesh.box.min[0] + mesh.box.max[0]) / 2,
    (mesh.box.min[1] + mesh.box.max[1]) / 2,
    (mesh.box.min[2] + mesh.box.max[2]) / 2,
  ];

  // Remember the computed scale on the spec so addStatue() applies it and
  // the UI shows the right number.
  spec.spawnScale = spawnScale;
  spec.height_m = spec.height_m || heightM;

  return {
    id: idCounter++, key: spec.key, label: spec.label, culture: spec.culture, era: spec.era,
    gender: spec.gender, source: spec.source, sourceUrl: spec.sourceUrl, height_m: spec.height_m,
    file: spec.file, spawnScale: spawnScale,
    meshes: [mesh],
    worldX: 0, worldY: 0, worldZ: 0,
    rotX: 0, rotY: 0, rotZ: 0,
    scaleX: spawnScale, scaleY: spawnScale, scaleZ: spawnScale,
    center,
    uniformScale: false,
    buffers: null, drawCount: 0, meshBounds: null,
    pickMeshes: [{ name: mesh.name, vertices: mesh.vertices, faces: mesh.faces, box: mesh.box }]
  };
}

// Parse a GLB (binary glTF 2.0) file into the same {objects: [{name, vertices, faces}]}
// format that parseOBJ() produces, so the rest of the statue pipeline works unchanged.
// Global Draco decoder module (loaded once on first use)
let dracoModule = null;
let dracoLoading = null;

async function getDracoModule() {
  if (dracoModule) return dracoModule;
  if (!dracoLoading) {
    dracoLoading = (async () => {
      const Module = await DracoDecoderModule({});
      dracoModule = Module;
      return Module;
    })();
  }
  return dracoLoading;
}

// Decode a Draco-compressed mesh from bufferView bytes
// Draco uses Emscripten WebIDL bindings: DecodeArrayToMesh/PointCloud return
// a Status object on failure (code/ok/error_msg) or a Mesh/PointCloud on success.
// Objects have __destroy__() methods, not decoder.destroy(object).
async function decodeDracoMesh(bufferViewBytes, gltf, dracoExt) {
  const Module = await getDracoModule();

  const decoder = new Module.Decoder();

  // Helper to clean up WASM objects and throw
  const destroyAll = (...objs) => {
    for (const obj of objs) {
      if (obj && typeof obj.__destroy__ === 'function') obj.__destroy__();
    }
  };

  // Helper: copy JS bytes into WASM memory and init a DecoderBuffer.
  // Passing a Uint8Array directly to DecoderBuffer.Init doesn't work
  // reliably with this Emscripten binding — we allocate WASM memory,
  // copy the data, and pass the raw pointer instead.
  const initBuffer = (data) => {
    if (typeof Module._malloc !== 'function') {
      throw new Error('Draco decoder: Module._malloc is not available (WASM may not have loaded).');
    }
    if (!Module.HEAPU8) {
      throw new Error('Draco decoder: Module.HEAPU8 is not available (WASM memory not initialized).');
    }
    const buffer = new Module.DecoderBuffer();
    const ptr = Module._malloc(data.length);
    if (!ptr || ptr === 0) {
      throw new Error(`Draco decoder: Module._malloc(${data.length}) returned null — out of WASM memory.`);
    }
    Module.HEAPU8.set(data, ptr);
    buffer.Init(ptr, data.length);
    return {buffer, ptr};
  };

  // Try decoding as a triangular mesh first
  const {buffer, ptr} = initBuffer(bufferViewBytes);
  const meshStatus = decoder.DecodeArrayToMesh(buffer);

  if (meshStatus.ok()) {
    // Successful mesh decode — meshStatus is a Mesh object
    const geometry = meshStatus;

    // Find POSITION attribute
    const posAttrId = decoder.GetAttributeId(geometry, Module.POSITION);
    if (posAttrId < 0) {
      destroyAll(geometry, buffer, decoder);
      Module._free(ptr);
      throw new Error('Draco mesh has no POSITION attribute.');
    }

    // Read vertex positions
    const posAttribute = decoder.GetAttribute(geometry, posAttrId);
    const numPoints = geometry.num_points();
    const numComp = posAttribute.num_components();
    const posData = new Float32Array(numPoints * numComp);
    decoder.GetAttributeFloatForAllPoints(geometry, posAttrId, posData);

    const vertices = [];
    for (let i = 0; i < posData.length; i += numComp) {
      vertices.push([posData[i], posData[i + 1], posData[i + 2]]);
    }
    posAttribute.__destroy__();

    // Read face indices
    const faces = [];
    const numFaces = geometry.num_faces();
    try {
      const faceData = new Uint32Array(numFaces * 3);
      decoder.GetTrianglesUInt32Array(geometry, faceData);
      for (let i = 0; i < faceData.length; i += 3) {
        faces.push([faceData[i], faceData[i + 1], faceData[i + 2]]);
      }
    } catch (e) {
      try {
        const faceData = new Uint16Array(numFaces * 3);
        decoder.GetTrianglesUInt16Array(geometry, faceData);
        for (let i = 0; i < faceData.length; i += 3) {
          faces.push([faceData[i], faceData[i + 1], faceData[i + 2]]);
        }
      } catch (e2) {
        destroyAll(geometry, buffer, decoder);
        Module._free(ptr);
        throw new Error('Could not read face indices from Draco mesh.');
      }
    }

    destroyAll(geometry, buffer, decoder);
    Module._free(ptr);
    return {vertices, faces};
  }

  // Mesh decode failed — try point cloud
  const meshErrorMsg = meshStatus.error_msg ? meshStatus.error_msg() : 'unknown error';
  buffer.__destroy__();
  Module._free(ptr);

  const {buffer: buffer2, ptr: ptr2} = initBuffer(bufferViewBytes);
  const pcStatus = decoder.DecodeArrayToPointCloud(buffer2);

  if (!pcStatus.ok()) {
    const pcErrorMsg = pcStatus.error_msg ? pcStatus.error_msg() : 'unknown error';
    buffer2.__destroy__();
    Module._free(ptr2);
    decoder.__destroy__();
    const firstBytes = Array.from(bufferViewBytes.slice(0, 16)).map(b => b.toString(16).padStart(2, '0')).join(' ');
    throw new Error(`Draco decode failed. Mesh: ${meshErrorMsg}. Point cloud: ${pcErrorMsg}. Draco data: ${bufferViewBytes.length} bytes, first16=${firstBytes}.`);
  }

  const geometry = pcStatus;

  // Find POSITION attribute
  const posAttrId = decoder.GetAttributeId(geometry, Module.POSITION);
  if (posAttrId < 0) {
    destroyAll(geometry, buffer2, decoder);
    Module._free(ptr2);
    throw new Error('Draco point cloud has no POSITION attribute.');
  }

  // Read vertex positions
  const posAttribute = decoder.GetAttribute(geometry, posAttrId);
  const numPoints = geometry.num_points();
  const numComp = posAttribute.num_components();
  const posData = new Float32Array(numPoints * numComp);
  decoder.GetAttributeFloatForAllPoints(geometry, posAttrId, posData);

  const vertices = [];
  for (let i = 0; i < posData.length; i += numComp) {
    vertices.push([posData[i], posData[i + 1], posData[i + 2]]);
  }
  posAttribute.__destroy__();

  // Point clouds have no faces
  const faces = [];

  destroyAll(geometry, buffer2, decoder);
  Module._free(ptr2);
  return {vertices, faces};
}

async function parseGLB(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  const dv = new DataView(arrayBuffer);

  // GLB header: magic "glTF", version, total length
  const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  if (magic !== 'glTF') throw new Error('Not a GLB file.');
  const version = dv.getUint32(4, true);
  if (version !== 2) throw new Error(`Unsupported glTF version: ${version}.`);

  // Walk chunks: JSON + BIN
  let jsonText = null;
  let binBytes = null;
  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const chunkLen = dv.getUint32(offset, true);
    const chunkType = dv.getUint32(offset + 4, true);
    const start = offset + 8;
    const end = start + chunkLen;

    if (chunkType === 0x4E4F534A) { // "JSON"
      jsonText = new TextDecoder().decode(bytes.subarray(start, end)).replace(/\u0000+$/, '');
    } else if (chunkType === 0x004E4942) { // "BIN"
      binBytes = new Uint8Array(bytes.subarray(start, end));
    }

    offset = end;
    offset = (offset + 3) & ~3; // 4-byte alignment
  }

  if (!jsonText) throw new Error('GLB has no JSON chunk.');
  const gltf = JSON.parse(jsonText);

  const CTOR = {
    5120: Int8Array, 5121: Uint8Array, 5122: Int16Array,
    5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array
  };
  const COMPONENTS = {SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4};

  function accessorData(accIdx) {
    const acc = gltf.accessors[accIdx];
    if (!acc) throw new Error(`GLB accessor ${accIdx} not found.`);
    if (acc.bufferView == null) {
      throw new Error(`GLB accessor ${accIdx} has no bufferView. This may be a Draco-compressed mesh that wasn't detected.`);
    }
    const view = gltf.bufferViews ? gltf.bufferViews[acc.bufferView] : undefined;
    if (!view) throw new Error(`GLB bufferView ${acc.bufferView} not found.`);
    if (!gltf.buffers || !gltf.buffers[view.buffer]) {
      throw new Error(`GLB buffer ${view.buffer} not found.`);
    }
    const byteOffset = (view.byteOffset || 0) + (acc.byteOffset || 0);
    const Ctor = CTOR[acc.componentType];
    if (!Ctor) throw new Error(`GLB unknown component type ${acc.componentType}.`);
    const compCount = COMPONENTS[acc.type] || 1;
    const bin = binBytes || new Uint8Array(0);
    const elemSize = Ctor === Float32Array || Ctor === Uint32Array ? 4 : Ctor === Uint16Array ? 2 : 1;
    const neededBytes = bin.byteOffset + byteOffset + acc.count * compCount * elemSize;
    if (!bin.buffer || neededBytes > bin.buffer.byteLength) {
      throw new Error(`GLB binary data too small for accessor ${accIdx} (need ${neededBytes} bytes, have ${bin.buffer ? bin.buffer.byteLength : 0}).`);
    }
    return new Ctor(bin.buffer, bin.byteOffset + byteOffset, acc.count * compCount);
  }

  // Find geometry: scan all primitives for Draco compression first,
  // then fall back to a regular POSITION attribute with a bufferView.
  let name = 'GLB Statue', dracoExt = null, dracoPrimitive = null;
  let posAcc = null, idxAcc = null;

  for (const m of gltf.meshes || []) {
    if (m.name) name = m.name;
    for (const p of m.primitives || []) {
      // Check for Draco compression (both extension names)
      const draco = p.extensions && (
        p.extensions.EXT_mesh_gltf_draco ||
        p.extensions.KHR_draco_mesh_compression
      );
      if (draco) {
        dracoExt = draco;
        dracoPrimitive = p;
        break;
      }
      // Remember first regular POSITION attribute as fallback
      if (posAcc === null && p.attributes && p.attributes.POSITION !== undefined) {
        posAcc = p.attributes.POSITION;
        idxAcc = p.indices !== undefined ? p.indices : null;
      }
    }
    if (dracoExt) break;
  }

  // Draco-compressed mesh (either extension name)
  if (dracoExt) {
    const bvIndex = dracoExt.bufferView;
    if (bvIndex == null) {
      throw new Error('Draco extension has no bufferView reference.');
    }
    if (!gltf.bufferViews || !gltf.bufferViews[bvIndex]) {
      throw new Error(`Draco extension references missing bufferView ${bvIndex}.`);
    }
    const bv = gltf.bufferViews[bvIndex];
    if (!gltf.buffers || !gltf.buffers[bv.buffer]) {
      throw new Error(`Draco bufferView ${bvIndex} references missing buffer ${bv.buffer}.`);
    }
    const byteOffset = bv.byteOffset || 0;
    const bufferViewBytes = new Uint8Array(binBytes.buffer, binBytes.byteOffset + byteOffset, bv.byteLength);
    const decoded = await decodeDracoMesh(bufferViewBytes, gltf, dracoExt);
    return {objects: [{name, vertices: decoded.vertices, faces: decoded.faces}]};
  }

  // Regular (non-Draco) mesh
  if (posAcc === null) {
    throw new Error('GLB has no mesh with a POSITION attribute or Draco extension.');
  }

  if (gltf.accessors[posAcc].bufferView == null) {
    throw new Error(`GLB accessor ${posAcc} has no bufferView and no Draco compression extension was found. This file may use an unsupported compression format or be corrupted.`);
  }

  // Vertex positions
  const posRaw = accessorData(posAcc);
  const posComp = COMPONENTS[gltf.accessors[posAcc].type] || 3;
  const vertices = [];
  for (let i = 0; i < posRaw.length; i += posComp) {
    vertices.push([posRaw[i], posRaw[i + 1], posRaw[i + 2]]);
  }

  // Face indices (triangles)
  const faces = [];
  if (idxAcc !== null) {
    const idxRaw = accessorData(idxAcc);
    for (let i = 0; i < idxRaw.length; i += 3) {
      faces.push([idxRaw[i], idxRaw[i + 1], idxRaw[i + 2]]);
    }
  } else {
    for (let i = 0; i < vertices.length; i += 3) {
      faces.push([i, i + 1, i + 2]);
    }
  }

  return {objects: [{name, vertices, faces}]};
}

function statueById(id) { return statues.find(statue => statue.id === id) || null; }
function selectedStatue() { return statueById(selectedStatueId) || null; }
const keyController = SkeletonFitCamera.createKeyController(camera, {
  onToggle: () => toggleFreecamMode(),
  onDraw: draw
});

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
  if (sourceCache[sex]) return sourceCache[sex];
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
const templateUI = createTemplateUI({
  $, selectedBody: () => selectedBody(), sourceCache, loadSource,
  refreshBodiesForSexes, getWritable: () => serverWritable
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
  syncJointSliders();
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
  if (match?.names.length) setBoneSelection(match.body, match.names, additive);
}
function drawSelectionBox(x1, y1, x2, y2) {
  const box = $('selectionBox'), rect = canvas.getBoundingClientRect();
  box.hidden = false;
  box.style.left = `${Math.min(x1, x2) - rect.left}px`;
  box.style.top = `${Math.min(y1, y2) - rect.top}px`;
  box.style.width = `${Math.abs(x2 - x1)}px`;
  box.style.height = `${Math.abs(y2 - y1)}px`;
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
  if (freecam) {
    $('viewHelp').textContent = selectionMode
      ? 'Freecam (F exit) · Right drag: look · Left drag: box select · WASD/Space/Ctrl: move · Shift: fast · Scroll: step'
      : 'Freecam (F exit) · Drag: look · WASD: move · Space/Ctrl: up/down · Shift: fast · Scroll: step · Click: select';
  } else {
    $('viewHelp').textContent = selectionMode
      ? 'Click: select · Drag: box select · Shift: add/remove · Right drag: orbit · Middle drag: pan · F: freecam'
      : 'Click mesh: select · Shift-click: add · Drag: orbit · Shift-drag: pan · Wheel: zoom · F: freecam';
  }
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
  if (!bodies.length && !statues.length) return;
  const boxes = [...bodies.map(worldBounds), ...statues.map(worldBounds)];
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
    const remove = document.createElement('button');
    remove.className = 'body-x'; remove.title = 'Remove this body'; remove.textContent = '×';
    remove.addEventListener('click', () => removeBody(body.id));
    card.append(pick, remove); $('bodyList').append(card);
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
  bodies = bodies.filter(item => item.id !== id);
  if (selectedId === id) selectedId = bodies[0]?.id ?? null;
  renderBodyList(); syncSelectedControls(); updateTargets(); draw();
}
function renderStatueOptions() {
  const select = $('statuePick');
  select.replaceChildren(...statueIndex.map(spec => new Option(`${spec.label} (${spec.culture}, ${spec.era}) · ${spec.gender}`, spec.key)));
}

async function loadStatueIndex() {
  if (statuesLoaded) return statueIndex;
  statueIndex = [];

  // Auto-index any statues the user dropped into statues/ (plain .obj files
  // directly in the statues folder).
  try {
    const resp = await fetch('/api/user-statues');
    if (resp.ok) {
      const specs = await resp.json();
      if (Array.isArray(specs)) {
        for (const s of specs) {
          // API returns plain filenames like 'Athena.obj'; viewer fetches
          // 'statues/' + file, so no prefixing needed here.
          if (!statueIndex.find(existing => existing.key === s.key)) {
            statueIndex.push(s);
          }
        }
      }
    }
  } catch (error) {
    // Statues are optional; don't block the whole app if the endpoint
    // isn't available (e.g. opening the HTML file directly).
    console.warn('Could not load statues:', error);
  }

  statuesLoaded = true;
  renderStatueOptions();
  return statueIndex;
}

async function addStatue(key) {
  const spec = statueIndex.find(spec => spec.key === key);
  if (!spec) { $('fitStatus').className = 'status error'; $('fitStatus').textContent = 'Unknown statue.'; return; }
  $('headerStatus').textContent = `Loading ${spec.label} scan…`;
  try {
    const isGlb = spec.file.toLowerCase().endsWith('.glb');
    const response = await fetch(`statues/${spec.file}`);
    if (!response.ok) throw new Error(`Could not load ${spec.file}.`);
    const data = isGlb ? await response.arrayBuffer() : await response.text();
    const statue = await createStatue(spec, data, isGlb);
    // Spawn at natural scale beside the skeleton so it is immediately visible.
    // Camera looks toward -Z, so offset in X keeps the statue inside the frustum.
    const s = spec.spawnScale ?? spec.spawn_scale ?? 1;
    statue.scaleX = s; statue.scaleY = s; statue.scaleZ = s;
    statue.worldX = 1.0 + statues.length * 1.8;
    // Vertices are centered in the buffer (uploadStatue subtracts center),
    // so worldY = center height puts the statue's base on the ground.
    statue.worldY = statue.center ? statue.center[1] : 0;
    statue.worldZ = 0;
    statue.rotX = 0; statue.rotY = 0; statue.rotZ = 0;
    uploadStatue(statue);
    statues.push(statue);
    selectedStatueId = statue.id;
    renderStatueList(); syncStatueControls(); draw(); updateSceneLabel();
    // Frame both skeleton and statue so the new scan is immediately visible.
    fitAllBodies();
    $('headerStatus').textContent = `${statues.length} statue${statues.length === 1 ? '' : 's'} in scene`;
  } catch (error) {
    $('headerStatus').textContent = `Statue load failed: ${error.message}`;
    $('fitStatus').className = 'status error'; $('fitStatus').textContent = error.message;
    console.error('addStatue failed:', error);
  }
}

function selectStatue(id) {
  selectedStatueId = id;
  renderStatueList(); syncStatueControls(); draw(); updateSceneLabel();
}

function removeStatue(id) {
  const statue = statueById(id);
  if (!statue) return;
  disposeStatue(statue);
  statues = statues.filter(item => item.id !== id);
  if (selectedStatueId === id) selectedStatueId = statues[0]?.id ?? null;
  renderStatueList(); syncStatueControls(); draw(); updateSceneLabel();
}

function renderStatueList() {
  $('statueCount').textContent = statues.length;
  $('statueList').innerHTML = '';
  for (const statue of statues) {
    const card = document.createElement('div');
    card.className = `body-card${statue.id === selectedStatueId ? ' selected' : ''}`;
    const pick = document.createElement('button');
    pick.className = 'body-pick';
    pick.innerHTML = `<strong>${statue.label}</strong><small>${statue.culture} · ${statue.era} · ${statue.gender} · scan height ${(statue.height_m || 0).toFixed(2)} m</small>`;
    pick.addEventListener('click', () => selectStatue(statue.id));
    const remove = document.createElement('button');
    remove.className = 'body-x'; remove.title = 'Remove this statue'; remove.textContent = '×';
    remove.addEventListener('click', () => removeStatue(statue.id));
    card.append(pick, remove); $('statueList').append(card);
  }
  $('removeStatue').disabled = !statues.length;
  const select = $('cmpStatue');
  select.replaceChildren(...statues.map(statue => new Option(`${statue.label} (statue ${statues.indexOf(statue) + 1})`, String(statue.id))));
  if (statues.length && !statues.some(statue => String(statue.id) === $('cmpStatue').value)) $('cmpStatue').value = String(statues[0].id);
}

function syncStatueControls() {
  const statue = selectedStatue(), disabled = !statue;
  const uniform = statue && statue.uniformScale;
  for (const id of ['statueWorldX','statueWorldY','statueWorldZ','statueRotX','statueRotY','statueRotZ','statueScaleX','statueScaleY','statueScaleZ','removeStatue']) $(id).disabled = disabled;
  $('statueUniformScale').disabled = disabled;
  $('statueUniformScale').checked = uniform;
  if (!statue) return;
  $('statueWorldX').value = statue.worldX.toFixed(2);
  $('statueWorldY').value = statue.worldY.toFixed(2);
  $('statueWorldZ').value = statue.worldZ.toFixed(2);
  $('statueRotX').value = statue.rotX.toFixed(0);
  $('statueRotY').value = statue.rotY.toFixed(0);
  $('statueRotZ').value = statue.rotZ.toFixed(0);
  $('statueScaleX').value = statue.scaleX.toFixed(2);
  $('statueScaleY').value = statue.scaleY.toFixed(2);
  $('statueScaleZ').value = statue.scaleZ.toFixed(2);
  $('statueScaleY').disabled = disabled || uniform;
  $('statueScaleZ').disabled = disabled || uniform;
  if (uniform) {
    $('statueScaleY').value = statue.scaleX.toFixed(2);
    $('statueScaleZ').value = statue.scaleX.toFixed(2);
  }
}

function setStatue(field, prop, lo, hi) {
  const statue = selectedStatue(); if (!statue) return;
  statue[prop] = clamp(Number($(field).value) || 0, lo, hi);
  // When uniform scale is on, changing Scale X locks Y and Z together.
  if (statue.uniformScale && field === 'statueScaleX') {
    statue.scaleY = statue.scaleX;
    statue.scaleZ = statue.scaleX;
  }
  updateGroundHeight(statue);
  uploadStatue(statue);
  renderStatueList(); updateSceneLabel(); syncStatueControls(); draw();
}

async function measureGap() {
  const body = selectedBody();
  const statue = selectedStatue();
  if (!body || !statue) { $('cmpResult').textContent = 'Select a skeleton and a statue first.'; return; }
  $('cmpResult').textContent = 'Measuring surface gap…';
  try {
    const gap = await Promise.resolve(SkeletonFitRig.surfaceGapBetween(body, statue));
    const bodyHeight = body.meshBounds ? body.meshBounds.max[1] - body.meshBounds.min[1] : 0;
    const statueHeight = statue.meshBounds ? (statue.meshBounds.max[1] - statue.meshBounds.min[1]) * statue.scaleY : 0;
    const result = $('cmpResult');
    result.className = 'status';
    result.innerHTML = `<strong>Nearest surface gap: ${gap.toFixed(3)} m</strong><br>` +
      `Skeleton height: ${bodyHeight.toFixed(2)} m · statue height: ${statueHeight.toFixed(2)} m · ` +
      `gap is ${(gap / Math.max(bodyHeight, 0.001) * 100).toFixed(1)}% of skeleton height`;
  } catch (error) {
    $('cmpResult').className = 'status error'; $('cmpResult').textContent = error.message;
  }
}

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
  for (const id of ['bodyHeight', 'bodyHeightRange', 'bodySex', 'worldX', 'worldZ', 'worldYaw', 'worldTilt', 'jointSelect', 'jointX', 'jointY', 'jointZ', 'posePreset', 'applyPose', 'resetJoint', 'resetPose', 'boneSelect', 'boneSymmetry', 'resetBone', ...BONE_FIELDS.map(key => `bone${key}`)]) $(id).disabled = disabled;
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
  syncJointSliders(); syncBoneControls(); updateSceneLabel();
}
function updateSceneLabel() {
  const bits = [];
  if (bodies.length) bits.push(`${bodies.length} ${bodies.length === 1 ? 'skeleton' : 'skeletons'}`);
  if (statues.length) bits.push(`${statues.length} ${statues.length === 1 ? 'statue' : 'statues'}`);
  $('sceneLabel').textContent = `${bits.join(' · ')} · ${bodies.reduce((n, b) => n + b.meshes.length, 0) + statues.reduce((n, s) => n + s.meshes.length, 0)} meshes`;
  const sel = selectedBody() || selectedStatue();
  if (sel) {
    const kind = sel.key ? 'statue' : 'skeleton';
    $('sceneSub').textContent = `Selected: ${sel.label || sel.sex} · ${kind} · ${(sel.height_m || sel.height).toFixed(2)} m`;
  } else $('sceneSub').textContent = bodies.length || statues.length ? 'Click a mesh or list entry to select' : 'Spawn a body or statue to start a comparison';
}
function updateFitSummary() {
  const body = selectedBody();
  if (!body) return;
  const status = $('fitStatus');
  status.className = `status ${body.fit.blended ? '' : 'good'}`;
  status.textContent = body.fit.blended ? 'A safe head / neck / pelvis blend was used. See the fitted column for the achieved values.' : 'Formula fit ready. The preview uses proportion-specific transforms, not one uniform body scale.';
  updateSceneLabel();
}
function updateTargets() {
  const body = selectedBody();
  if (!body) { $('targets').innerHTML = ''; return; }
  const fit = body.fit;
  $('targets').innerHTML = `<div class="measurement-grid"><style>.measurement-grid{display:grid;grid-template-columns:1fr auto auto;gap:4px 10px;font-size:11px}.measurement-grid b{text-align:right;font-variant-numeric:tabular-nums}.measurement-grid .muted{color:#8190a0}</style><span class="muted">Measure (m)</span><span class="muted">Target</span><span class="muted">Fitted</span>${TARGET_NAMES.map((name, i) => `<span>${name}</span><b>${fit.requestedArray[i].toFixed(3)}</b><b>${fit.fittedArray[i].toFixed(3)}</b>`).join('')}</div>`;
}
function syncJointSliders() {
  const body = selectedBody();
  if (!body) return;
  const angles = body.joints[$('jointSelect').value];
  for (let i = 0; i < 3; i++) { const axis = 'XYZ'[i]; $(`joint${axis}`).value = angles[i]; $(`joint${axis}Val`).textContent = `${angles[i]}°`; }
  uploadBody(body); draw();
}
function updateJointFromUI() {
  const body = selectedBody(); if (!body) return;
  body.joints[$('jointSelect').value] = ['X', 'Y', 'Z'].map(axis => Number($(`joint${axis}`).value));
  for (const axis of ['X', 'Y', 'Z']) $(`joint${axis}Val`).textContent = `${$(`joint${axis}`).value}°`;
  uploadBody(body); draw();
}
function syncBoneControls() {
  const body = selectedBody(), select = $('boneSelect');
  if (!body) { select.replaceChildren(); return; }
  const names = body.meshes.map(mesh => mesh.name);
  if (!names.includes(body.selectedBone)) body.selectedBone = names[0];
  if (select.options.length !== names.length || select.options[0]?.value !== names[0]) select.replaceChildren(...names.map(name => new Option(name, name)));
  select.value = body.selectedBone;
  $('boneSymmetry').checked = body.symmetry;
  const count = body.selectedBones.size;
  $('boneSelectionCount').textContent = count ? `${count} mesh${count === 1 ? '' : 'es'} selected · ${count === 1 ? 'absolute offsets' : 'relative group edits'}` : 'Click a bone in the 3D view to select it.';
  const labels = [...body.selectedBones];
  $('selectedBones').textContent = labels.slice(0, 5).join(' · ') + (labels.length > 5 ? ` · +${labels.length - 5} more` : '');
  const value = count === 1 ? body.boneTransforms[body.selectedBone] || SkeletonFitBones.zero() : SkeletonFitBones.zero();
  [...value.translation, ...value.rotation].forEach((number, i) => { $(`bone${BONE_FIELDS[i]}`).value = number; });
  const allMidline = body.symmetry && count > 0 && [...body.selectedBones].every(name => !SkeletonFitBones.counterpart(name));
  for (const key of BONE_FIELDS) $(`bone${key}`).disabled = !count || (allMidline && ['TX', 'RY', 'RZ'].includes(key));
  $('resetBone').disabled = !count;
}
function editBone(event) {
  const body = selectedBody();
  if (applyBoneEdit(body, event.target.id, id => $(id).value, syncBoneControls)) {
    syncBoneControls(); uploadBody(body); draw();
  }
}
function setBoneSelection(body, names, additive = false, toggle = false) {
  if (!body) return;
  if (!additive) body.selectedBones.clear();
  for (const name of names) {
    if (toggle && body.selectedBones.has(name)) body.selectedBones.delete(name);
    else body.selectedBones.add(name);
  }
  if (names.length && body.selectedBones.size) body.selectedBone = body.selectedBones.has(names[0]) ? names[0] : [...body.selectedBones][0];
  selectedId = body.id;
  renderBodyList(); syncSelectedControls(); draw();
}
function applyPose(body, preset) {
  applyPosePreset(body, preset);
  $('worldTilt').value = body.tilt.toFixed(0);
  uploadBody(body); syncJointSliders();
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
  if (next.updatedTemplates) SkeletonFitTemplates.saveTemplatesToStorage(localStorage, sourceCache);
  bodies.forEach(disposeBody);
  bodies = next.bodies;
  selectedId = next.selectedId;
  templateUI.syncTemplateControls(); renderBodyList(); syncSelectedControls(); updateTargets(); updateFitSummary(); draw();
}
const storageUI = createStorageUI({
  $, getBodies: () => bodies, getSelectedId: () => selectedId, sourceCache, loadSceneFn: loadScene
});
function setWorld(field, prop, lo, hi) {
  const body = selectedBody(); if (!body) return;
  body[prop] = clamp(Number($(field).value) || 0, lo, hi);
  updateGroundHeight(body);
  renderBodyList(); updateSceneLabel(); draw();
}
function bindUI() {
  $('spawnBody').addEventListener('click', () => addBody($('spawnSex').value, Number($('spawnHeight').value)));
  $('spawnStatue').addEventListener('click', async () => {
    try { await loadStatueIndex(); await addStatue($('statuePick').value); } catch (error) { $('fitStatus').className = 'status error'; $('fitStatus').textContent = error.message; }
  });
  $('statueWorldX').addEventListener('change', () => setStatue('statueWorldX', 'worldX', -10, 10));
  $('statueWorldY').addEventListener('change', () => setStatue('statueWorldY', 'worldY', -10, 10));
  $('statueWorldZ').addEventListener('change', () => setStatue('statueWorldZ', 'worldZ', -10, 10));
  $('statueRotX').addEventListener('change', () => setStatue('statueRotX', 'rotX', -180, 180));
  $('statueRotY').addEventListener('change', () => setStatue('statueRotY', 'rotY', -180, 180));
  $('statueRotZ').addEventListener('change', () => setStatue('statueRotZ', 'rotZ', -180, 180));
  $('statueScaleX').addEventListener('change', () => setStatue('statueScaleX', 'scaleX', 0.01, 20));
  $('statueScaleY').addEventListener('change', () => setStatue('statueScaleY', 'scaleY', 0.01, 20));
  $('statueScaleZ').addEventListener('change', () => setStatue('statueScaleZ', 'scaleZ', 0.01, 20));
  $('statueUniformScale').addEventListener('change', () => {
    const statue = selectedStatue(); if (!statue) return;
    statue.uniformScale = $('statueUniformScale').checked;
    syncStatueControls();
    draw();
  });
  $('removeStatue').addEventListener('click', () => { if (selectedStatue()) removeStatue(selectedStatueId); });
  $('measureGap').addEventListener('click', measureGap);
  $('removeBody').addEventListener('click', () => { if (selectedBody()) removeBody(selectedId); });
  $('arrangeBodies').addEventListener('click', arrangeBodies);
  $('bodyHeight').addEventListener('change', () => changeHeight(Number($('bodyHeight').value)));
  $('bodyHeightRange').addEventListener('input', () => { $('bodyHeight').value = Number($('bodyHeightRange').value).toFixed(2); changeHeight(Number($('bodyHeightRange').value)); });
  $('bodySex').addEventListener('change', () => changeBodySex(selectedBody(), $('bodySex').value));
  $('worldX').addEventListener('change', () => setWorld('worldX', 'worldX', -10, 10));
  $('worldZ').addEventListener('change', () => setWorld('worldZ', 'worldZ', -10, 10));
  $('worldYaw').addEventListener('change', () => setWorld('worldYaw', 'yaw', -180, 180));
  $('worldTilt').addEventListener('change', () => setWorld('worldTilt', 'tilt', -90, 90));
  $('jointSelect').addEventListener('change', syncJointSliders);
  for (const axis of ['X', 'Y', 'Z']) $(`joint${axis}`).addEventListener('input', updateJointFromUI);
  $('resetJoint').addEventListener('click', () => { const body = selectedBody(); if (!body) return; body.joints[$('jointSelect').value] = [0, 0, 0]; syncJointSliders(); });
  $('resetPose').addEventListener('click', () => { const body = selectedBody(); if (!body) return; resetPose(body); uploadBody(body); syncJointSliders(); });
  $('applyPose').addEventListener('click', () => { const body = selectedBody(); if (body) applyPose(body, $('posePreset').value); });
  $('editBone').addEventListener('click', () => {
    selectionMode = !selectionMode;
    $('editBone').setAttribute('aria-pressed', String(selectionMode));
    canvas.style.cursor = selectionMode ? 'crosshair' : 'grab';
    canvas.focus({ preventScroll: true });
    updateCameraUI();
  });
  $('freecamToggle').addEventListener('click', toggleFreecamMode);
  $('boneSelect').addEventListener('change', () => { const body = selectedBody(); if (body) setBoneSelection(body, [$('boneSelect').value]); });
  for (const key of BONE_FIELDS) $(`bone${key}`).addEventListener('change', editBone);
  $('boneSymmetry').addEventListener('change', () => {
    const body = selectedBody(); if (!body) return;
    body.symmetry = $('boneSymmetry').checked;
    if (body.symmetry) SkeletonFitBones.enforceSymmetry(body.boneTransforms, body.meshes.map(mesh => mesh.name), body.selectedBones);
    syncBoneControls(); uploadBody(body); draw();
  });
  $('resetBone').addEventListener('click', () => {
    const body = selectedBody(); if (!body) return;
    for (const name of body.selectedBones) SkeletonFitBones.setTransform(body.boneTransforms, name, SkeletonFitBones.zero(), body.meshes.map(mesh => mesh.name), body.symmetry);
    syncBoneControls(); uploadBody(body); draw();
  });
  templateUI.bind();
  storageUI.bind();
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
  canvas.addEventListener('contextmenu', event => event.preventDefault());
  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0 && event.button !== 1 && event.button !== 2) return;
    event.preventDefault();
    canvas.focus({ preventScroll: true });
    const mode = event.button === 1 || (!camera.freecam && !selectionMode && event.shiftKey && event.button === 0)
      ? 'pan' : selectionMode && event.button === 0 ? 'select' : 'orbit';
    drag = { x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY, button: event.button, mode, additive: event.shiftKey, moved: false };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (!drag) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    drag.x = event.clientX; drag.y = event.clientY;
    if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) >= 4) drag.moved = true;
    if (drag.mode === 'select') { if (drag.moved) drawSelectionBox(drag.startX, drag.startY, drag.x, drag.y); return; }
    if (drag.mode === 'orbit') SkeletonFitCamera.dragRotate(camera, dx, dy);
    else SkeletonFitCamera.dragPan(camera, dx, dy, canvas.clientHeight);
    draw();
  });
  canvas.addEventListener('pointerup', event => {
    if (!drag) return;
    $('selectionBox').hidden = true;
    if (drag.button === 0) {
      if (drag.mode === 'select' && drag.moved) selectBonesInBox(drag.startX, drag.startY, event.clientX, event.clientY, drag.additive);
      else if (!drag.moved && !selectMarkerAt(event.clientX, event.clientY)) {
        const hit = hitBone(event.clientX, event.clientY);
        if (hit) setBoneSelection(hit.body, [hit.name], drag.additive, drag.additive);
        else if (!drag.additive) {
          const statueHit = hitRay(statues, SkeletonFitCamera.screenRay(event.clientX, event.clientY, canvas.getBoundingClientRect()));
          if (statueHit) selectStatue(statueHit.body.id);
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
  window.addEventListener('keydown', keyController.handleKeyDown);
  window.addEventListener('keyup', keyController.handleKeyUp);
  window.addEventListener('blur', keyController.clear);
  document.addEventListener('visibilitychange', () => { if (document.hidden) keyController.clear(); });
  window.addEventListener('resize', draw);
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
  $('headerStatus').textContent = 'Loading original OBJ skeletons…';
  try {
    renderer.init();
    await Promise.all([loadSource('male'), loadSource('female')]);
    try {
      const stored = SkeletonFitTemplates.loadTemplatesFromStorage(localStorage, sourceCache);
      if (stored) for (const [sex, spec] of Object.entries(stored)) SkeletonFitTemplates.applyTemplateToSource(sourceCache[sex], spec.offsets, spec.symmetry);
    } catch (_) {}
    fetch('api/skeleton-files').then(r => r.ok ? r.json() : null).then(info => {
      if (info?.writable) { serverWritable = true; templateUI.syncTemplateControls(); }
    }).catch(() => {});
    $('headerStatus').textContent = 'Both source skeletons ready';
    try { await loadStatueIndex(); renderStatueList(); syncStatueControls(); } catch (error) { $('fitStatus').className = 'status error'; $('fitStatus').textContent = 'Could not load statue index: ' + error.message; }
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
