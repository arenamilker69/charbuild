'use strict';

// Skeleton Studio: browser-only WebGL viewer for the real fitted bone meshes.
const $ = id => document.getElementById(id);
const { TARGET_NAMES, formulaTargets, parseOBJ, fitVertical, makeBaseFit, transformToFit } = window.SkeletonFitGeometry;
const JOINT_NAMES = ['neck', 'girdleL', 'shoulderL', 'elbowL', 'wristL', 'girdleR', 'shoulderR', 'elbowR', 'wristR', 'hipL', 'kneeL', 'ankleL', 'hipR', 'kneeR', 'ankleR'];
const MAX_BODIES = 4;
const BONE_FIELDS = ['TX', 'TY', 'TZ', 'RX', 'RY', 'RZ'];
const JOINT_MARKERS = [
  ['neck', 'neck', []],
  ['girdleL', 'girdleL', []], ['shoulderL', 'shoulderL', ['girdleL']], ['elbowL', 'elbowL', ['girdleL', 'shoulderL']], ['wristL', 'wristL', ['girdleL', 'shoulderL', 'elbowL']],
  ['girdleR', 'girdleR', []], ['shoulderR', 'shoulderR', ['girdleR']], ['elbowR', 'elbowR', ['girdleR', 'shoulderR']], ['wristR', 'wristR', ['girdleR', 'shoulderR', 'elbowR']],
  ['hipL', 'hipL', []], ['kneeL', 'kneeL', ['hipL']], ['ankleL', 'ankleL', ['hipL', 'kneeL']],
  ['hipR', 'hipR', []], ['kneeR', 'kneeR', ['hipR']], ['ankleR', 'ankleR', ['hipR', 'kneeR']]
];
const COLORS = {
  head: [0.82, 0.69, 0.48], neck: [0.89, 0.76, 0.56], torso: [0.78, 0.80, 0.77],
  arm: [0.89, 0.77, 0.58], leg: [0.76, 0.72, 0.61], hip: [0.70, 0.78, 0.82], shoulder: [0.76, 0.80, 0.77]
};
const canvas = $('view');
const gl = canvas.getContext('webgl', { antialias: true, alpha: false, powerPreference: 'high-performance' });
let program = null, attribs = null, uniform = null, gridBuffers = null;
let bodies = [], selectedId = null, idCounter = 1, drag = null, sourceCache = {}, selectionMode = false;
const camera = { yaw: 0.16, pitch: 0.10, distance: 4.1, target: [0, 0.86, 0], start: [0.16, 0.10, 4.1, 0, 0.86, 0] };
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
function rotatePoint(point, pivot, degrees) {
  let x = point[0] - pivot[0], y = point[1] - pivot[1], z = point[2] - pivot[2];
  const rx = degrees[0] * Math.PI / 180, ry = degrees[1] * Math.PI / 180, rz = degrees[2] * Math.PI / 180;
  let c = Math.cos(rx), s = Math.sin(rx); [y, z] = [y * c - z * s, y * s + z * c];
  c = Math.cos(ry); s = Math.sin(ry); [x, z] = [x * c + z * s, -x * s + z * c];
  c = Math.cos(rz); s = Math.sin(rz); [x, y] = [x * c - y * s, x * s + y * c];
  return [x + pivot[0], y + pivot[1], z + pivot[2]];
}
function transformJointChain(point, body, chain) {
  const nodes = [];
  for (const id of chain) {
    let pivot = body.pivots[id].slice();
    for (const prior of nodes) pivot = rotatePoint(pivot, prior.pivot, prior.angles);
    nodes.push({ pivot, angles: body.joints[id] });
  }
  let result = point.slice();
  for (const node of nodes) result = rotatePoint(result, node.pivot, node.angles);
  return result;
}
function isFootBone(name) {
  return /^Foot/.test(name) || /^(Tal|Cal|Cub|Nav|InterCun|LatCun|MedCun)_/.test(name);
}
function boneChain(name) {
  if (['Head', 'Jaw', 'C1'].includes(name) || /^C[2-7]$/.test(name)) return ['neck'];
  const side = name.endsWith('_L') ? 'L' : 'R';
  if (name.startsWith('Scapula_') || name.startsWith('Clavicula_')) return [`girdle${side}`];
  if (name.startsWith('Humerus_')) return [`girdle${side}`, `shoulder${side}`];
  if (name.startsWith('Radius_')) return [`girdle${side}`, `shoulder${side}`, `elbow${side}`];
  if (name.startsWith('Hand')) return [`girdle${side}`, `shoulder${side}`, `elbow${side}`, `wrist${side}`];
  if (name.startsWith('Femur_')) return [`hip${side}`];
  if (name.startsWith('Patella_') || name.startsWith('Tibia_')) return [`hip${side}`, `knee${side}`];
  if (isFootBone(name)) return [`hip${side}`, `knee${side}`, `ankle${side}`];
  return [];
}

function bounds(vertices) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const p of vertices) for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i], p[i]); max[i] = Math.max(max[i], p[i]); }
  return { min, max, center: min.map((v, i) => (v + max[i]) * .5) };
}
function localBoxCorners(box) {
  const points = [];
  for (const x of [box.min[0], box.max[0]]) for (const y of [box.min[1], box.max[1]]) for (const z of [box.min[2], box.max[2]]) points.push([x, y, z]);
  return points;
}
function updateGroundHeight(body) {
  if (!body.meshBounds) return;
  const floor = Math.min(...localBoxCorners(body.meshBounds).map(p => rotatePoint(p, [0, 0, 0], [body.tilt, body.yaw, 0])[1]));
  body.worldY = -floor;
}
function worldBounds(body) {
  const points = localBoxCorners(body.meshBounds).map(p => {
    const q = rotatePoint(p, [0, 0, 0], [body.tilt, body.yaw, 0]);
    return [q[0] + body.worldX, q[1] + body.worldY, q[2] + body.worldZ];
  });
  const min = [0, 1, 2].map(i => Math.min(...points.map(p => p[i])));
  const max = [0, 1, 2].map(i => Math.max(...points.map(p => p[i])));
  return { min, max };
}
function mergedBounds(meshes, predicate) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const obj of meshes) if (predicate(obj.name)) for (const p of obj.vertices) for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i], p[i]); max[i] = Math.max(max[i], p[i]); }
  if (!Number.isFinite(min[0])) return { min: [0, 0, 0], max: [0, 0, 0], center: [0, 0, 0] };
  return { min, max, center: min.map((v, i) => (v + max[i]) * .5) };
}
function createJointState() { return Object.fromEntries(JOINT_NAMES.map(name => [name, [0, 0, 0]])); }
function closestSurfaceMidpoint(verticesA, verticesB) {
  const cellSize = .035;
  const key = (x, y, z) => `${x},${y},${z}`;
  const buckets = new Map();
  for (const p of verticesB) {
    const k = key(Math.floor(p[0] / cellSize), Math.floor(p[1] / cellSize), Math.floor(p[2] / cellSize));
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k).push(p);
  }
  let bestDistance = Infinity, bestA = verticesA[0], bestB = verticesB[0];
  for (const p of verticesA) {
    const cx = Math.floor(p[0] / cellSize), cy = Math.floor(p[1] / cellSize), cz = Math.floor(p[2] / cellSize);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
      const candidates = buckets.get(key(cx + dx, cy + dy, cz + dz));
      if (!candidates) continue;
      for (const q of candidates) {
        const x = p[0] - q[0], y = p[1] - q[1], z = p[2] - q[2], d = x * x + y * y + z * z;
        if (d < bestDistance) { bestDistance = d; bestA = p; bestB = q; }
      }
    }
  }
  if (!Number.isFinite(bestDistance)) throw new Error('Could not locate a connected joint seam in the source meshes.');
  return bestA.map((value, i) => (value + bestB[i]) * .5);
}
function buildPivots(body) {
  const meshes = body.meshes;
  const byName = new Map(meshes.map(obj => [obj.name, obj]));
  const partBounds = new Map(meshes.map(obj => [obj.name, bounds(obj.vertices)]));
  const bone = name => byName.get(name);
  const handVertices = side => meshes.filter(obj => obj.name.startsWith('Hand') && obj.name.endsWith(`_${side}`)).flatMap(obj => obj.vertices);
  const sidePivots = side => {
    const humerus = bone(`Humerus_${side}`), radius = bone(`Radius_${side}`);
    const pelvis = bone(`Pelvis_${side}`), femur = bone(`Femur_${side}`);
    const tibia = bone(`Tibia_${side}`), talus = bone(`Tal_${side}`);
    const clavicle = bone(`Clavicula_${side}`), scapula = bone(`Scapula_${side}`);
    const hand = handVertices(side);
    if (![humerus, radius, pelvis, femur, tibia, talus, clavicle, scapula, bone('Sternum')].every(Boolean) || !hand.length) throw new Error(`Missing source bones needed to rig side ${side}.`);
    return {
      [`girdle${side}`]: closestSurfaceMidpoint(bone('Sternum').vertices, clavicle.vertices),
      [`shoulder${side}`]: closestSurfaceMidpoint(scapula.vertices, humerus.vertices),
      [`elbow${side}`]: closestSurfaceMidpoint(humerus.vertices, radius.vertices),
      [`wrist${side}`]: closestSurfaceMidpoint(radius.vertices, hand),
      [`hip${side}`]: closestSurfaceMidpoint(pelvis.vertices, femur.vertices),
      [`knee${side}`]: closestSurfaceMidpoint(femur.vertices, tibia.vertices),
      [`ankle${side}`]: closestSurfaceMidpoint(tibia.vertices, talus.vertices)
    };
  };
  body.partBounds = partBounds;
  body.pivots = { neck: closestSurfaceMidpoint(bone('C7').vertices, bone('T1').vertices), ...sidePivots('L'), ...sidePivots('R') };
  body.meshBounds = mergedBounds(meshes, () => true);
  body.namedObjects = byName;
}

function createFitBody(sex, height) {
  const source = awaitSource(sex);
  const fit = fitVertical(source.meta, height, formulaTargets(sex, height));
  const meshes = transformToFit(source.mesh, makeBaseFit(source.meta), fit);
  const body = {
    id: idCounter++, sex, height, meta: source.meta, sourceMesh: source.mesh,
    fit, meshes, joints: createJointState(), boneTransforms: {}, symmetry: true, selectedBone: 'Head', selectedBones: new Set(['Head']), pickMeshes: [], worldX: 0, worldY: 0, worldZ: 0, yaw: 0, tilt: 0,
    buffers: null, markerBuffers: null, drawCount: 0, markerCount: 0, partBounds: null, pivots: null, meshBounds: null
  };
  buildPivots(body);
  updateGroundHeight(body);
  uploadBody(body);
  return body;
}
function awaitSource(sex) {
  const value = sourceCache[sex];
  if (!value) throw new Error(`The ${sex} mesh has not finished loading yet.`);
  return value;
}
async function loadSource(sex) {
  if (sourceCache[sex]) return sourceCache[sex];
  const [objResponse, jsonResponse] = await Promise.all([
    fetch(`standard_blue_${sex}.obj`), fetch(`standard_blue_${sex}.json`)
  ]);
  if (!objResponse.ok || !jsonResponse.ok) throw new Error('Could not load the source OBJ and JSON. Open this page from the repository root through a local web server.');
  const [objText, meta] = await Promise.all([objResponse.text(), jsonResponse.json()]);
  const mesh = parseOBJ(objText);
  sourceCache[sex] = { mesh, meta };
  return sourceCache[sex];
}

function transformBonePoint(point, body, name) {
  const value = body.boneTransforms[name];
  return value ? SkeletonFitBones.transformPoint(point, body.partBounds.get(name).center, value) : point;
}
function posedBonePoint(point, body, name) {
  return transformJointChain(transformBonePoint(point, body, name), body, boneChain(name));
}
function packGeometry(body) {
  let vertexCount = 0;
  for (const obj of body.meshes) vertexCount += obj.faces.length * 3;
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const colors = new Float32Array(vertexCount * 3);
  let cursor = 0;
  body.pickMeshes = [];
  for (const obj of body.meshes) {
    const selected = body.selectedBones.has(obj.name);
    const color = selected ? [1, .52, .12] : (COLORS[obj.category] || [.80, .77, .68]);
    // One posed vertex per OBJ vertex is shared by picking, box selection and rendering.
    const vertices = obj.vertices.map(point => posedBonePoint(point, body, obj.name));
    body.pickMeshes.push({ name: obj.name, vertices, faces: obj.faces, box: bounds(vertices) });
    for (const face of obj.faces) {
      const q = face.map(index => vertices[index]);
      const a = q[0], b = q[1], c = q[2];
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const length = Math.hypot(nx, ny, nz) || 1;
      nx /= length; ny /= length; nz /= length;
      for (const p of q) {
        positions[cursor] = p[0]; normals[cursor] = nx; colors[cursor++] = color[0];
        positions[cursor] = p[1]; normals[cursor] = ny; colors[cursor++] = color[1];
        positions[cursor] = p[2]; normals[cursor] = nz; colors[cursor++] = color[2];
      }
    }
  }
  return { positions, normals, colors, vertexCount };
}
function jointMarkerPoints(body) {
  const entries = JOINT_MARKERS;
  const positions = new Float32Array(entries.length * 3);
  const normals = new Float32Array(entries.length * 3);
  const colors = new Float32Array(entries.length * 3);
  let n = 0;
  for (const [label, pivotId, chain] of entries) {
    const p = transformJointChain(body.pivots[pivotId], body, chain);
    const selected = label === $('jointSelect').value;
    positions.set(p, n);
    normals.set([0, 1, 0], n);
    colors.set(selected ? [0.88, 0.48, 0.08] : [0.45, 0.53, 0.59], n);
    n += 3;
  }
  return { positions, normals, colors, count: entries.length };
}
function uploadBody(body) {
  const packed = packGeometry(body);
  if (!body.buffers) body.buffers = { position: gl.createBuffer(), normal: gl.createBuffer(), color: gl.createBuffer() };
  const items = [['position', packed.positions], ['normal', packed.normals], ['color', packed.colors]];
  for (const [name, data] of items) {
    gl.bindBuffer(gl.ARRAY_BUFFER, body.buffers[name]);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  }
  // Include individual offsets and joint poses in grounding and Fit all bounds.
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < packed.positions.length; i += 3) for (let axis = 0; axis < 3; axis++) {
    min[axis] = Math.min(min[axis], packed.positions[i + axis]);
    max[axis] = Math.max(max[axis], packed.positions[i + axis]);
  }
  body.meshBounds = { min, max };
  updateGroundHeight(body);
  body.drawCount = packed.vertexCount;
  const marker = jointMarkerPoints(body);
  if (!body.markerBuffers) body.markerBuffers = { position: gl.createBuffer(), normal: gl.createBuffer(), color: gl.createBuffer() };
  for (const [name, data] of [['position', marker.positions], ['normal', marker.normals], ['color', marker.colors]]) {
    gl.bindBuffer(gl.ARRAY_BUFFER, body.markerBuffers[name]);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  }
  body.markerCount = marker.count;
}
function refreshBodyGeometry(body) {
  body.fit = fitVertical(body.meta, body.height, formulaTargets(body.sex, body.height));
  body.meshes = transformToFit(body.sourceMesh, makeBaseFit(body.meta), body.fit);
  buildPivots(body);
  updateGroundHeight(body);
  uploadBody(body);
}

function shader(type, source) {
  const result = gl.createShader(type);
  gl.shaderSource(result, source);
  gl.compileShader(result);
  if (!gl.getShaderParameter(result, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(result));
  return result;
}
function initGL() {
  if (!gl) throw new Error('This browser could not create a WebGL context. Try a browser with hardware acceleration enabled.');
  const vertex = shader(gl.VERTEX_SHADER, `
    attribute vec3 aPosition; attribute vec3 aNormal; attribute vec3 aColor;
    uniform mat4 uMvp; uniform mat4 uModel; uniform vec3 uTint; uniform float uPointSize;
    varying vec3 vNormal; varying vec3 vColor;
    void main(){ gl_Position=uMvp*vec4(aPosition,1.0); gl_PointSize=uPointSize; vNormal=mat3(uModel)*aNormal; vColor=aColor*uTint; }
  `);
  const fragment = shader(gl.FRAGMENT_SHADER, `
    precision mediump float; varying vec3 vNormal; varying vec3 vColor; uniform float uRoundPoints;
    void main(){
      vec3 n=normalize(vNormal); if(!gl_FrontFacing)n=-n;
      vec3 light=normalize(vec3(-0.35,0.72,0.62));
      float diffuse=max(dot(n,light),0.0);
      float shade=0.73+0.27*diffuse;
      if(uRoundPoints>0.5){ vec2 q=gl_PointCoord-vec2(0.5); if(dot(q,q)>0.25) discard; }
      gl_FragColor=vec4(vColor*shade,1.0);
    }
  `);
  program = gl.createProgram();
  gl.attachShader(program, vertex); gl.attachShader(program, fragment); gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  attribs = { position: gl.getAttribLocation(program, 'aPosition'), normal: gl.getAttribLocation(program, 'aNormal'), color: gl.getAttribLocation(program, 'aColor') };
  uniform = {
    mvp: gl.getUniformLocation(program, 'uMvp'), model: gl.getUniformLocation(program, 'uModel'),
    tint: gl.getUniformLocation(program, 'uTint'), pointSize: gl.getUniformLocation(program, 'uPointSize'), roundPoints: gl.getUniformLocation(program, 'uRoundPoints')
  };
  gl.enable(gl.DEPTH_TEST);
  gl.disable(gl.CULL_FACE);
  gl.clearColor(.965, .976, .986, 1);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  createGroundGrid();
}
function createGroundGrid() {
  const positions = [], normals = [], colors = [];
  const extent = 12;
  const addLine = (a, b, color) => {
    positions.push(...a, ...b);
    normals.push(0, 1, 0, 0, 1, 0);
    colors.push(...color, ...color);
  };
  for (let i = -extent; i <= extent; i++) {
    const color = i === 0 ? [.61, .71, .80] : [.84, .87, .89];
    addLine([-extent, -.006, i], [extent, -.006, i], color);
    addLine([i, -.006, -extent], [i, -.006, extent], color);
  }
  gridBuffers = { position: gl.createBuffer(), normal: gl.createBuffer(), color: gl.createBuffer(), count: positions.length / 3 };
  for (const [name, data] of [['position', positions], ['normal', normals], ['color', colors]]) {
    gl.bindBuffer(gl.ARRAY_BUFFER, gridBuffers[name]);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
  }
}

function identity() { return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; }
function multiply(a, b) {
  const out = new Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) out[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return out;
}
function translate(x, y, z) { const m = identity(); m[12] = x; m[13] = y; m[14] = z; return m; }
function rotateX(a) { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]; }
function rotateY(a) { const c = Math.cos(a), s = Math.sin(a); return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]; }
function rotateZ(a) { const c = Math.cos(a), s = Math.sin(a); return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; }
function perspective(fov, aspect, near, far) {
  const f = 1 / Math.tan(fov * .5), nf = 1 / (near - far);
  return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0];
}
function lookAt(eye, center, up) {
  const normalize = v => { const d = Math.hypot(...v) || 1; return v.map(x => x / d); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const z = normalize(eye.map((v, i) => v - center[i]));
  const x = normalize(cross(up, z));
  const y = cross(z, x);
  return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0,
    -x.reduce((s, v, i) => s + v * eye[i], 0), -y.reduce((s, v, i) => s + v * eye[i], 0), -z.reduce((s, v, i) => s + v * eye[i], 0), 1];
}
function bodyMatrix(body) {
  const yaw = body.yaw * Math.PI / 180, tilt = body.tilt * Math.PI / 180;
  return multiply(translate(body.worldX, body.worldY, body.worldZ), multiply(rotateY(yaw), rotateX(tilt)));
}
function bindAttributes(positionBuffer, normalBuffer, colorBuffer) {
  for (const [location, buffer] of [[attribs.position, positionBuffer], [attribs.normal, normalBuffer], [attribs.color, colorBuffer]]) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, 3, gl.FLOAT, false, 0, 0);
  }
}
function draw() {
  if (!gl || !program) return;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const width = Math.max(1, Math.floor(canvas.clientWidth * ratio));
  const height = Math.max(1, Math.floor(canvas.clientHeight * ratio));
  if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
  gl.viewport(0, 0, width, height);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  const projection = perspective(.67, width / height, .05, 100);
  const cp = Math.cos(camera.pitch), sp = Math.sin(camera.pitch);
  const offset = [camera.distance * cp * Math.sin(camera.yaw), camera.distance * sp, camera.distance * cp * Math.cos(camera.yaw)];
  const eye = camera.target.map((v, i) => v + offset[i]);
  const view = lookAt(eye, camera.target, [0, 1, 0]);
  gl.useProgram(program);
  const gridModel = identity();
  gl.uniformMatrix4fv(uniform.model, false, new Float32Array(gridModel));
  gl.uniformMatrix4fv(uniform.mvp, false, new Float32Array(multiply(projection, view)));
  gl.uniform3f(uniform.tint, 1, 1, 1);
  gl.uniform1f(uniform.pointSize, 1);
  gl.uniform1f(uniform.roundPoints, 0);
  bindAttributes(gridBuffers.position, gridBuffers.normal, gridBuffers.color);
  gl.drawArrays(gl.LINES, 0, gridBuffers.count);
  for (const body of bodies) {
    if (!body.drawCount) continue;
    const model = bodyMatrix(body);
    gl.uniformMatrix4fv(uniform.model, false, new Float32Array(model));
    gl.uniformMatrix4fv(uniform.mvp, false, new Float32Array(multiply(projection, multiply(view, model))));
    const tint = body.id === selectedId ? [1, 1, 1] : [.79, .84, .88];
    gl.uniform3f(uniform.tint, ...tint);
    gl.uniform1f(uniform.pointSize, body.id === selectedId ? 9 : 7);
    gl.uniform1f(uniform.roundPoints, 0);
    bindAttributes(body.buffers.position, body.buffers.normal, body.buffers.color);
    gl.drawArrays(gl.TRIANGLES, 0, body.drawCount);
    if (body.id === selectedId && $('showJoints').checked && body.markerCount) {
      gl.uniform1f(uniform.roundPoints, 1);
      bindAttributes(body.markerBuffers.position, body.markerBuffers.normal, body.markerBuffers.color);
      gl.drawArrays(gl.POINTS, 0, body.markerCount);
    }
  }
}

function projectWorldPoint(point, rect) {
  const aspect = rect.width / Math.max(1, rect.height);
  const projection = perspective(.67, aspect, .05, 100);
  const cp = Math.cos(camera.pitch), sp = Math.sin(camera.pitch);
  const offset = [camera.distance * cp * Math.sin(camera.yaw), camera.distance * sp, camera.distance * cp * Math.cos(camera.yaw)];
  const eye = camera.target.map((value, index) => value + offset[index]);
  const view = lookAt(eye, camera.target, [0, 1, 0]);
  const matrix = multiply(projection, view);
  const x = point[0], y = point[1], z = point[2];
  const clipX = matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12];
  const clipY = matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13];
  const clipW = matrix[3] * x + matrix[7] * y + matrix[11] * z + matrix[15];
  if (clipW <= 0) return null;
  return [rect.left + (clipX / clipW + 1) * .5 * rect.width, rect.top + (1 - clipY / clipW) * .5 * rect.height];
}
function selectMarkerAt(clientX, clientY) {
  if (!$('showJoints').checked) return false;
  const rect = canvas.getBoundingClientRect();
  let nearest = null;
  for (const body of bodies) for (const [label, pivotId, chain] of JOINT_MARKERS) {
    const local = transformJointChain(body.pivots[pivotId], body, chain);
    const screen = projectWorldPoint(transformLocalToWorld(body, local), rect);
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

function cameraRay(x, y) {
  const rect = canvas.getBoundingClientRect();
  const cp = Math.cos(camera.pitch), sp = Math.sin(camera.pitch);
  const eye = camera.target.map((n, i) => n + camera.distance * [cp * Math.sin(camera.yaw), sp, cp * Math.cos(camera.yaw)][i]);
  const forward = camera.target.map((n, i) => (n - eye[i]) / camera.distance);
  const right = [Math.cos(camera.yaw), 0, -Math.sin(camera.yaw)];
  const up = [right[1] * forward[2] - right[2] * forward[1], right[2] * forward[0] - right[0] * forward[2], right[0] * forward[1] - right[1] * forward[0]];
  const nx = (2 * (x - rect.left) / rect.width - 1) * Math.tan(.67 / 2) * rect.width / rect.height;
  const ny = (1 - 2 * (y - rect.top) / rect.height) * Math.tan(.67 / 2);
  const dir = forward.map((n, i) => n + nx * right[i] + ny * up[i]);
  const length = Math.hypot(...dir);
  return { eye, dir: dir.map(n => n / length) };
}
function localRay(body, ray) {
  const undo = point => rotatePoint(rotatePoint(point, [0, 0, 0], [0, -body.yaw, 0]), [0, 0, 0], [-body.tilt, 0, 0]);
  return { eye: undo(ray.eye.map((n, i) => n - [body.worldX, body.worldY, body.worldZ][i])), dir: undo(ray.dir) };
}
function rayBox(ray, box, maximum) {
  let near = 0, far = maximum;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(ray.dir[i]) < 1e-10) {
      if (ray.eye[i] < box.min[i] || ray.eye[i] > box.max[i]) return false;
      continue;
    }
    let a = (box.min[i] - ray.eye[i]) / ray.dir[i], b = (box.max[i] - ray.eye[i]) / ray.dir[i];
    if (a > b) [a, b] = [b, a];
    near = Math.max(near, a); far = Math.min(far, b);
    if (far < near) return false;
  }
  return true;
}
function rayTriangle(ray, a, b, c) {
  const edge1 = b.map((n, i) => n - a[i]), edge2 = c.map((n, i) => n - a[i]);
  const cross = [ray.dir[1] * edge2[2] - ray.dir[2] * edge2[1], ray.dir[2] * edge2[0] - ray.dir[0] * edge2[2], ray.dir[0] * edge2[1] - ray.dir[1] * edge2[0]];
  const det = edge1.reduce((sum, n, i) => sum + n * cross[i], 0);
  if (Math.abs(det) < 1e-12) return Infinity;
  const tvec = a.map((n, i) => ray.eye[i] - n);
  const u = tvec.reduce((sum, n, i) => sum + n * cross[i], 0) / det;
  if (u < 0 || u > 1) return Infinity;
  const q = [tvec[1] * edge1[2] - tvec[2] * edge1[1], tvec[2] * edge1[0] - tvec[0] * edge1[2], tvec[0] * edge1[1] - tvec[1] * edge1[0]];
  const v = ray.dir.reduce((sum, n, i) => sum + n * q[i], 0) / det;
  if (v < 0 || u + v > 1) return Infinity;
  const t = edge2.reduce((sum, n, i) => sum + n * q[i], 0) / det;
  return t > 1e-6 ? t : Infinity;
}
function hitBone(x, y) {
  const worldRay = cameraRay(x, y);
  let best = null, nearest = Infinity;
  for (const body of bodies) {
    const ray = localRay(body, worldRay);
    for (const mesh of body.pickMeshes) {
      if (!rayBox(ray, mesh.box, nearest)) continue;
      for (const [a, b, c] of mesh.faces) {
        const t = rayTriangle(ray, mesh.vertices[a], mesh.vertices[b], mesh.vertices[c]);
        if (t < nearest) { nearest = t; best = { body, name: mesh.name }; }
      }
    }
  }
  return best;
}
function selectBonesInBox(x1, y1, x2, y2, additive) {
  const rect = canvas.getBoundingClientRect();
  const left = Math.min(x1, x2), right = Math.max(x1, x2), top = Math.min(y1, y2), bottom = Math.max(y1, y2);
  const groups = bodies.map(body => ({ body, names: body.pickMeshes.filter(mesh => {
    const p = projectWorldPoint(transformLocalToWorld(body, mesh.box.center), rect);
    return p && p[0] >= left && p[0] <= right && p[1] >= top && p[1] <= bottom;
  }).map(mesh => mesh.name) }));
  const match = groups.find(group => group.body.id === selectedId && group.names.length) || groups.reduce((best, group) => group.names.length > (best?.names.length || 0) ? group : best, null);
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
function disposeBody(body) {
  if (!gl || !body.buffers) return;
  gl.deleteBuffer(body.buffers.position); gl.deleteBuffer(body.buffers.normal); gl.deleteBuffer(body.buffers.color);
  if (body.markerBuffers) {
    gl.deleteBuffer(body.markerBuffers.position); gl.deleteBuffer(body.markerBuffers.normal); gl.deleteBuffer(body.markerBuffers.color);
  }
}
function fitAllBodies() {
  if (!bodies.length) return;
  const boxes = bodies.map(worldBounds);
  const min = [0, 1, 2].map(axis => Math.min(...boxes.map(box => box.min[axis])));
  const max = [0, 1, 2].map(axis => Math.max(...boxes.map(box => box.max[axis])));
  const spans = max.map((value, axis) => value - min[axis]);
  camera.target = min.map((value, axis) => (value + max[axis]) * .5);
  const aspect = Math.max(.5, canvas.clientWidth / Math.max(1, canvas.clientHeight));
  const tan = Math.tan(.67 * .5);
  const projectedWidth = Math.abs(Math.cos(camera.yaw)) * spans[0] + Math.abs(Math.sin(camera.yaw)) * spans[2];
  const projectedHeight = Math.abs(Math.cos(camera.pitch)) * spans[1] + Math.abs(Math.sin(camera.pitch)) * spans[2];
  const horizontal = projectedWidth / (2 * tan * aspect);
  const vertical = projectedHeight / (2 * tan);
  camera.distance = clamp(Math.max(2.4, horizontal, vertical) * 1.2, 1.5, 12);
  $('zoomRange').value = camera.distance;
  updateZoomText();
  draw();
}
function resetCamera() {
  [camera.yaw, camera.pitch, camera.distance, camera.target[0], camera.target[1], camera.target[2]] = camera.start;
  $('zoomRange').value = camera.distance;
  updateZoomText();
  draw();
}
function updateZoomText() { $('zoomValue').textContent = `${camera.distance.toFixed(2)} m`; }
function zoomBy(factor) {
  camera.distance = clamp(camera.distance * factor, 1.5, 12);
  $('zoomRange').value = camera.distance;
  updateZoomText(); draw();
}

function arrangeBodies() {
  bodies.forEach((body, index) => { body.worldX = (index - (bodies.length - 1) * .5) * 2.25; });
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
  if (bodies.length && !bodies.some(body => String(body.id) === $('reachTargetBody').value)) $('reachTargetBody').value = String(bodies[0].id);
}
function selectBody(id) {
  selectedId = id;
  renderBodyList(); syncSelectedControls(); draw();
}
function selectedBody() { return bodies.find(body => body.id === selectedId) || null; }
function removeBody(id) {
  const body = bodies.find(item => item.id === id);
  if (!body) return;
  disposeBody(body);
  bodies = bodies.filter(item => item.id !== id);
  if (selectedId === id) selectedId = bodies[0]?.id ?? null;
  renderBodyList(); syncSelectedControls(); updateTargets(); draw();
}
async function addBody(sex, height, arranged = true) {
  if (bodies.length >= MAX_BODIES) return;
  $('headerStatus').textContent = `Loading ${sex} source mesh…`;
  $('fitStatus').textContent = 'Loading and fitting the source bone geometry…';
  try {
    await loadSource(sex);
    const body = createFitBody(sex, clamp(Number(height) || 1.72, .5, 2.5));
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
    const old = { id: body.id, worldX: body.worldX, worldZ: body.worldZ, yaw: body.yaw, tilt: body.tilt,
      joints: body.joints, boneTransforms: body.boneTransforms, symmetry: body.symmetry, selectedBone: body.selectedBone, selectedBones: body.selectedBones };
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
  const body = selectedBody();
  const disabled = !body;
  for (const id of ['bodyHeight', 'bodyHeightRange', 'bodySex', 'worldX', 'worldZ', 'worldYaw', 'worldTilt', 'jointSelect', 'jointX', 'jointY', 'jointZ', 'posePreset', 'applyPose', 'resetJoint', 'resetPose', 'boneSelect', 'boneSymmetry', 'resetBone', ...BONE_FIELDS.map(key => `bone${key}`)]) $(id).disabled = disabled;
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
  $('sceneLabel').textContent = `${bodies.length} ${bodies.length === 1 ? 'skeleton' : 'skeletons'} · ${bodies.reduce((n, b) => n + b.meshes.length, 0)} bone meshes`;
  $('sceneSub').textContent = selectedBody() ? `Selected: ${selectedBody().sex} · ${selectedBody().height.toFixed(2)} m · actual source geometry` : 'Spawn a body to start a comparison';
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
function boneLabel(name) {
  if (/^Radius_[LR]$/.test(name)) return `${name} — radius + ulna (fused)`;
  if (/^Tibia_[LR]$/.test(name)) return `${name} — tibia + fibula (fused)`;
  return name;
}
function syncBoneControls() {
  const body = selectedBody();
  const select = $('boneSelect');
  if (!body) { select.replaceChildren(); return; }
  const names = body.meshes.map(mesh => mesh.name);
  if (!names.includes(body.selectedBone)) body.selectedBone = names[0];
  if (select.options.length !== names.length || select.options[0]?.value !== names[0]) {
    select.replaceChildren(...names.map(name => new Option(boneLabel(name), name)));
  }
  select.value = body.selectedBone;
  $('boneSymmetry').checked = body.symmetry;
  const count = body.selectedBones.size;
  $('boneSelectionCount').textContent = count ? `${count} mesh${count === 1 ? '' : 'es'} selected · ${count === 1 ? 'absolute offsets' : 'relative group edits'}` : 'Click a bone in the 3D view to select it.';
  const labels = [...body.selectedBones].map(boneLabel);
  $('selectedBones').textContent = labels.slice(0, 5).join(' · ') + (labels.length > 5 ? ` · +${labels.length - 5} more` : '');
  const value = count === 1 ? body.boneTransforms[body.selectedBone] || SkeletonFitBones.zero() : SkeletonFitBones.zero();
  [...value.translation, ...value.rotation].forEach((number, i) => { $(`bone${BONE_FIELDS[i]}`).value = number; });
  const midline = body.symmetry && count === 1 && !SkeletonFitBones.counterpart(body.selectedBone);
  for (const key of BONE_FIELDS) $(`bone${key}`).disabled = !count || (midline && ['TX', 'RY', 'RZ'].includes(key));
  $('resetBone').disabled = !count;
}
function editBone(event) {
  const body = selectedBody(); if (!body || !body.selectedBones.size) return;
  const names = body.meshes.map(mesh => mesh.name);
  if (body.selectedBones.size === 1) {
    const numbers = BONE_FIELDS.map(key => Number($(`bone${key}`).value));
    if (numbers.some(n => !Number.isFinite(n))) { syncBoneControls(); return; }
    const value = { translation: numbers.slice(0, 3).map(n => clamp(n, -1, 1)), rotation: numbers.slice(3).map(n => clamp(n, -180, 180)) };
    SkeletonFitBones.setTransform(body.boneTransforms, body.selectedBone, value, names, body.symmetry);
  } else {
    // Group fields are deltas: retain each bone's existing independent offset.
    const key = event.target.id.slice(-2), axis = 'XYZ'.indexOf(key[1]);
    const delta = Number(event.target.value);
    if (!Number.isFinite(delta) || delta === 0) { syncBoneControls(); return; }
    const chosen = [body.selectedBone, ...body.selectedBones].filter((name, i, all) => body.selectedBones.has(name) && all.indexOf(name) === i);
    const seen = new Set(), sources = chosen.filter(name => {
      if (seen.has(name)) return false;
      seen.add(name);
      if (body.symmetry) seen.add(SkeletonFitBones.counterpart(name));
      return true;
    });
    const pivot = [0, 1, 2].map(i => sources.reduce((sum, name) => sum + body.partBounds.get(name).center[i] + (body.boneTransforms[name]?.translation[i] || 0), 0) / sources.length);
    for (const name of sources) {
      const old = body.boneTransforms[name] || SkeletonFitBones.zero();
      const next = { translation: old.translation.slice(), rotation: old.rotation.slice() };
      if (key[0] === 'T') next.translation[axis] = clamp(next.translation[axis] + delta, -1, 1);
      else {
        const angles = [0, 0, 0]; angles[axis] = delta;
        const center = body.partBounds.get(name).center;
        const moved = rotatePoint(center.map((n, i) => n + next.translation[i]), pivot, angles);
        next.translation = moved.map((n, i) => clamp(n - center[i], -1, 1));
        next.rotation[axis] = clamp(next.rotation[axis] + delta, -180, 180);
      }
      SkeletonFitBones.setTransform(body.boneTransforms, name, next, names, body.symmetry);
    }
  }
  syncBoneControls(); uploadBody(body); draw();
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
function resetPose(body) { body.joints = createJointState(); }
function applyPose(body, preset) {
  resetPose(body);
  body.tilt = 0;
  const set = (key, values) => { body.joints[key] = values.slice(); };
  if (preset === 'sitting') {
    set('hipL', [-78, 0, 0]); set('hipR', [-78, 0, 0]);
    set('kneeL', [78, 0, 0]); set('kneeR', [78, 0, 0]);
    set('shoulderL', [0, 0, -22]); set('shoulderR', [0, 0, 22]);
  } else if (preset === 'squatting') {
    set('hipL', [-55, 0, -12]); set('hipR', [-55, 0, 12]);
    set('kneeL', [100, 0, 0]); set('kneeR', [100, 0, 0]);
    set('ankleL', [-38, 0, 0]); set('ankleR', [-38, 0, 0]);
    set('shoulderL', [0, 0, -35]); set('shoulderR', [0, 0, 35]);
  } else if (preset === 'kneeling') {
    set('hipL', [-25, 0, -8]); set('hipR', [-25, 0, 8]);
    set('kneeL', [125, 0, 0]); set('kneeR', [125, 0, 0]);
    set('ankleL', [-95, 0, 0]); set('ankleR', [-95, 0, 0]);
  } else if (preset === 'allfours') {
    set('hipL', [-72, 0, -10]); set('hipR', [-72, 0, 10]);
    set('kneeL', [95, 0, 0]); set('kneeR', [95, 0, 0]);
    set('shoulderL', [0, 0, -58]); set('shoulderR', [0, 0, 58]);
    set('elbowL', [0, 0, -18]); set('elbowR', [0, 0, 18]);
  } else if (preset === 'elbowsKnees') {
    set('hipL', [-68, 0, -8]); set('hipR', [-68, 0, 8]);
    set('kneeL', [100, 0, 0]); set('kneeR', [100, 0, 0]);
    set('shoulderL', [0, 0, -62]); set('shoulderR', [0, 0, 62]);
    set('elbowL', [0, 0, -82]); set('elbowR', [0, 0, 82]);
  } else if (preset === 'onBelly') {
    body.tilt = 90;
    set('hipL', [-8, 0, -8]); set('hipR', [-8, 0, 8]);
    set('kneeL', [28, 0, 0]); set('kneeR', [28, 0, 0]);
  } else if (preset === 'onBack') {
    body.tilt = -90;
    set('hipL', [12, 0, -8]); set('hipR', [12, 0, 8]);
    set('kneeL', [-32, 0, 0]); set('kneeR', [-32, 0, 0]);
  } else if (preset === 'armsRaised') {
    set('shoulderL', [0, 0, 145]); set('shoulderR', [0, 0, -145]);
  }
  updateGroundHeight(body);
  $('worldTilt').value = body.tilt.toFixed(0);
  uploadBody(body); syncJointSliders();
}

function transformLocalToWorld(body, p) {
  const q = rotatePoint(p, [0, 0, 0], [body.tilt, body.yaw, 0]);
  return [q[0] + body.worldX, q[1] + body.worldY, q[2] + body.worldZ];
}
function boneCenter(body, predicate) { return mergedBounds(body.meshes, predicate).center; }
function footTip(body, side) {
  const box = mergedBounds(body.meshes, name => isFootBone(name) && name.endsWith(`_${side}`));
  return [box.center[0], box.center[1], box.max[2]];
}
function distance3(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }
function targetLocalPoint(body, target) {
  const pivot = id => body.pivots[id];
  const joint = (name, chain = []) => transformJointChain(pivot(name), body, chain);
  switch (target) {
    case 'head': return posedBonePoint(body.partBounds.get('Head').center, body, 'Head');
    case 'neck': return pivot('neck');
    case 'chest': return boneCenter(body, name => /^T\d+$|^Rib|^Sternum$/.test(name));
    case 'pelvis': return boneCenter(body, name => /^Pelvis_|^Sacrum$/.test(name));
    case 'shoulderL': return joint('shoulderL', ['girdleL']); case 'shoulderR': return joint('shoulderR', ['girdleR']);
    case 'elbowL': return joint('elbowL', ['girdleL', 'shoulderL']); case 'elbowR': return joint('elbowR', ['girdleR', 'shoulderR']);
    case 'handL': return posedBonePoint(body.partBounds.get('HandDistP3_L').center, body, 'HandDistP3_L');
    case 'handR': return posedBonePoint(body.partBounds.get('HandDistP3_R').center, body, 'HandDistP3_R');
    case 'hipL': return pivot('hipL'); case 'hipR': return pivot('hipR');
    case 'kneeL': return joint('kneeL', ['hipL']); case 'kneeR': return joint('kneeR', ['hipR']);
    case 'footL': return transformJointChain(footTip(body, 'L'), body, ['hipL', 'kneeL', 'ankleL']);
    case 'footR': return transformJointChain(footTip(body, 'R'), body, ['hipR', 'kneeR', 'ankleR']);
    default: return [0, 0, 0];
  }
}
function limbReach(body, limb) {
  const side = limb.endsWith('L') ? 'L' : 'R';
  const isArm = limb.startsWith('hand');
  if (isArm) {
    const girdle = `girdle${side}`, shoulderId = `shoulder${side}`, elbowId = `elbow${side}`, wristId = `wrist${side}`;
    const shoulder = transformJointChain(body.pivots[shoulderId], body, [girdle]);
    const elbow = transformJointChain(body.pivots[elbowId], body, [girdle, shoulderId]);
    const wrist = transformJointChain(body.pivots[wristId], body, [girdle, shoulderId, elbowId]);
    const tip = body.partBounds.get(`HandDistP3_${side}`).center;
    const endpoint = posedBonePoint(tip, body, `HandDistP3_${side}`);
    return { base: shoulder, endpoint, maximum: distance3(shoulder, elbow) + distance3(elbow, wrist) + distance3(wrist, endpoint) };
  }
  const hip = body.pivots[`hip${side}`];
  const knee = body.pivots[`knee${side}`];
  const ankle = body.pivots[`ankle${side}`];
  const tip = footTip(body, side);
  const chain = [`hip${side}`, `knee${side}`, `ankle${side}`];
  return {
    base: hip,
    endpoint: transformJointChain(tip, body, chain),
    maximum: distance3(hip, knee) + distance3(knee, ankle) + distance3(ankle, tip)
  };
}
function targetRadius(target) {
  if (target === 'head') return .105;
  if (target === 'chest') return .17;
  if (target === 'pelvis') return .13;
  if (target.startsWith('hand')) return .045;
  if (target.startsWith('foot')) return .065;
  if (target.startsWith('shoulder') || target.startsWith('hip')) return .065;
  if (target.startsWith('elbow') || target.startsWith('knee') || target === 'neck') return .045;
  return .05;
}
function checkReach() {
  const source = selectedBody();
  const target = bodies.find(body => String(body.id) === $('reachTargetBody').value);
  if (!source || !target) { $('reachResult').textContent = 'Spawn a body first.'; return; }
  const limbName = $('reachLimb').value;
  const targetName = $('reachTarget').value;
  const limb = limbReach(source, limbName);
  const base = transformLocalToWorld(source, limb.base);
  const endpoint = transformLocalToWorld(source, limb.endpoint);
  const targetPoint = transformLocalToWorld(target, targetLocalPoint(target, targetName));
  const centerDistance = distance3(base, targetPoint);
  const surfaceGap = Math.max(0, centerDistance - targetRadius(targetName));
  const endpointGap = Math.max(0, distance3(endpoint, targetPoint) - targetRadius(targetName));
  const tolerance = Number($('reachTolerance').value);
  const reachable = surfaceGap <= limb.maximum + tolerance;
  const inContact = endpointGap <= tolerance;
  const result = $('reachResult');
  result.className = `status ${reachable ? 'good' : 'error'}`;
  result.innerHTML = `<strong>${reachable ? 'Reachable from this limb' : 'Beyond this limb’s reach'}</strong><br>` +
    `Target surface gap: ${surfaceGap.toFixed(3)} m · available reach: ${limb.maximum.toFixed(3)} m<br>` +
    `Current endpoint gap: ${endpointGap.toFixed(3)} m · contact tolerance: ${tolerance.toFixed(2)} m · ${inContact ? 'in contact' : 'not in contact'}`;
}

function serializeOBJ(meshes, body) {
  const output = ['# Fitted Blue skeleton; units m; axes X right, Y up, Z forward.', 'mtllib standard_blue.mtl', 'usemtl standard_blue'];
  let index = 1;
  for (const obj of meshes) {
    output.push('', `o ${obj.name}`, `g ${obj.name}`);
    for (const v of obj.vertices) { const p = posedBonePoint(v, body, obj.name); output.push(`v ${p[0].toFixed(10)} ${p[1].toFixed(10)} ${p[2].toFixed(10)}`); }
    for (const face of obj.faces) output.push(`f ${face.map(i => i + index).join(' ')}`);
    index += obj.vertices.length;
  }
  return output.join('\n') + '\n';
}
function saveText(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = name; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function downloadObj() {
  const body = selectedBody(); if (!body) return;
  saveText(`standard_blue_${body.sex}_${body.height.toFixed(2)}m_pose.obj`, serializeOBJ(body.meshes, body), 'text/plain');
}
function downloadJson() {
  const body = selectedBody(); if (!body) return;
  const jointPoints = Object.fromEntries(Object.entries(body.pivots).map(([key, point]) => [key, point]));
  const data = {
    name: `standard_blue_${body.sex}_${body.height.toFixed(2)}m`, sex: body.sex, license: 'CC BY 4.0', units: 'm',
    axes: { x: 'right', y: 'up', z: 'forward' }, profile_height_m: body.height,
    mesh_objects: body.meshes.length, mesh_vertices: body.sourceMesh.vertexCount,
    mesh_bounds_m: body.meshBounds, target_measurements_m: { names: TARGET_NAMES, requested: body.fit.requestedArray, fitted: body.fit.fittedArray },
    vertical_map_source_y_m: body.fit.sourceY, vertical_map_target_y_m: body.fit.targetY,
    transform_parameters: { height_scale: body.fit.heightScale, head_scale: body.fit.headScale, hip_scale: body.fit.hipScale, shoulder_scale: body.fit.shoulderScale, arm_scale: body.fit.armScale },
    joint_pivots_m: jointPoints, joint_angles_degrees: body.joints, bone_transforms: body.boneTransforms, bilateral_symmetry: body.symmetry,
    world_transform: { x_m: body.worldX, y_m: body.worldY, z_m: body.worldZ, yaw_degrees: body.yaw, tilt_degrees: body.tilt }
  };
  saveText(`${data.name}.json`, JSON.stringify(data, null, 2) + '\n', 'application/json');
}

function sceneData() {
  return { version: 1, selectedIndex: bodies.findIndex(body => body.id === selectedId), bodies: bodies.map(body => ({
    sex: body.sex, height: body.height,
    world: { x: body.worldX, z: body.worldZ, yaw: body.yaw, tilt: body.tilt },
    joints: body.joints, bones: body.boneTransforms, symmetry: body.symmetry
  })) };
}
function storageMessage(message, good) {
  $('storageStatus').className = `status ${good ? 'good' : 'error'}`;
  $('storageStatus').textContent = message;
}
function saveScene() {
  try {
    localStorage.setItem(SkeletonFitBones.STORAGE_KEY, JSON.stringify(sceneData()));
    storageMessage('Scene saved in this browser.', true);
  } catch (error) { storageMessage(`Could not save scene: ${error.message}`, false); }
}
async function restoreSavedScene() {
  try {
    const saved = localStorage.getItem(SkeletonFitBones.STORAGE_KEY);
    if (!saved) throw new Error('No saved scene in this browser yet.');
    await loadScene(JSON.parse(saved));
    storageMessage('Saved scene restored.', true);
  } catch (error) { storageMessage(`Could not restore scene: ${error.message}`, false); }
}
async function loadScene(raw) {
  // Validate first; a failed import must leave the current scene intact.
  const namesBySex = {};
  for (const sex of ['male', 'female']) {
    await loadSource(sex);
    namesBySex[sex] = sourceCache[sex].mesh.objects.map(obj => obj.name);
  }
  const scene = SkeletonFitBones.validateScene(raw, namesBySex, JOINT_NAMES);
  const incoming = [];
  try {
    for (const item of scene.bodies) {
      const body = createFitBody(item.sex, item.height);
      body.worldX = item.world.x; body.worldZ = item.world.z; body.yaw = item.world.yaw; body.tilt = item.world.tilt;
      body.joints = item.joints; body.boneTransforms = item.bones; body.symmetry = item.symmetry;
      uploadBody(body);
      incoming.push(body);
    }
  } catch (error) { incoming.forEach(disposeBody); throw error; }
  bodies.forEach(disposeBody);
  bodies = incoming;
  selectedId = incoming[scene.selectedIndex]?.id ?? null;
  renderBodyList(); syncSelectedControls(); updateTargets(); updateFitSummary(); draw();
}
function setWorld(field, prop, lo, hi) {
  const body = selectedBody(); if (!body) return;
  body[prop] = clamp(Number($(field).value) || 0, lo, hi);
  updateGroundHeight(body);
  renderBodyList(); updateSceneLabel(); draw();
}
function bindUI() {
  $('spawnBody').addEventListener('click', () => addBody($('spawnSex').value, Number($('spawnHeight').value)));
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
    $('viewHelp').textContent = selectionMode ? 'Click: select · Drag: box select · Shift: add/remove · Right drag: orbit · Middle drag: pan' : 'Click mesh: select · Shift-click: add · Drag: orbit · Shift-drag: pan · Wheel: zoom';
    canvas.style.cursor = selectionMode ? 'crosshair' : 'grab';
  });
  $('boneSelect').addEventListener('change', () => { const body = selectedBody(); if (body) setBoneSelection(body, [$('boneSelect').value]); });
  for (const key of BONE_FIELDS) $(`bone${key}`).addEventListener('change', editBone);
  $('boneSymmetry').addEventListener('change', () => {
    const body = selectedBody(); if (!body) return;
    body.symmetry = $('boneSymmetry').checked;
    if (body.symmetry) SkeletonFitBones.enforceSymmetry(body.boneTransforms, body.meshes.map(mesh => mesh.name), body.selectedBone);
    syncBoneControls(); uploadBody(body); draw();
  });
  $('resetBone').addEventListener('click', () => {
    const body = selectedBody(); if (!body) return;
    for (const name of body.selectedBones) SkeletonFitBones.setTransform(body.boneTransforms, name, SkeletonFitBones.zero(), body.meshes.map(mesh => mesh.name), body.symmetry);
    syncBoneControls(); uploadBody(body); draw();
  });
  $('saveScene').addEventListener('click', saveScene);
  $('restoreScene').addEventListener('click', restoreSavedScene);
  $('exportScene').addEventListener('click', () => saveText('skeleton_studio_scene.json', JSON.stringify(sceneData(), null, 2) + '\n', 'application/json'));
  $('importScene').addEventListener('click', () => $('sceneFile').click());
  $('sceneFile').addEventListener('change', async event => {
    const file = event.target.files[0]; if (!file) return;
    try { await loadScene(JSON.parse(await file.text())); storageMessage('Scene loaded from JSON. Save in browser to keep it here.', true); }
    catch (error) { storageMessage(error.message, false); }
    event.target.value = '';
  });
  $('showJoints').addEventListener('change', draw);
  $('reachTolerance').addEventListener('input', () => { $('toleranceValue').textContent = `${Number($('reachTolerance').value).toFixed(2)} m`; });
  $('checkReach').addEventListener('click', checkReach);
  $('downloadObj').addEventListener('click', downloadObj);
  $('downloadJson').addEventListener('click', downloadJson);
  $('fitView').addEventListener('click', fitAllBodies);
  $('resetView').addEventListener('click', resetCamera);
  $('zoomIn').addEventListener('click', () => zoomBy(.84));
  $('zoomOut').addEventListener('click', () => zoomBy(1.19));
  $('zoomRange').addEventListener('input', () => { camera.distance = Number($('zoomRange').value); updateZoomText(); draw(); });
  canvas.addEventListener('contextmenu', event => event.preventDefault());
  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0 && event.button !== 1 && event.button !== 2) return;
    event.preventDefault();
    const mode = event.button === 1 || (!selectionMode && event.shiftKey && event.button === 0) ? 'pan' : selectionMode && event.button === 0 ? 'select' : 'orbit';
    drag = { x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY, button: event.button, mode, additive: event.shiftKey, moved: false };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (!drag) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    drag.x = event.clientX; drag.y = event.clientY;
    if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) >= 4) drag.moved = true;
    if (drag.mode === 'select') { if (drag.moved) drawSelectionBox(drag.startX, drag.startY, drag.x, drag.y); return; }
    if (drag.mode === 'orbit') {
      camera.yaw -= dx * .008;
      camera.pitch = clamp(camera.pitch + dy * .006, -1.35, 1.35);
    } else {
      const scale = camera.distance / Math.max(200, canvas.clientHeight);
      camera.target[0] -= dx * scale * Math.cos(camera.yaw);
      camera.target[2] += dx * scale * Math.sin(camera.yaw);
      camera.target[1] += dy * scale;
    }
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
      }
    }
    drag = null;
  });
  canvas.addEventListener('pointercancel', () => { $('selectionBox').hidden = true; drag = null; });
  canvas.addEventListener('wheel', event => {
    event.preventDefault();
    camera.distance = clamp(camera.distance * Math.exp(event.deltaY * .001), 1.5, 12);
    $('zoomRange').value = camera.distance; updateZoomText(); draw();
  }, { passive: false });
  window.addEventListener('resize', draw);
}
async function changeHeight(value) {
  const body = selectedBody(); if (!body) return;
  const height = clamp(Number(value) || .5, .5, 2.5);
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
    initGL();
    await Promise.all([loadSource('male'), loadSource('female')]);
    $('headerStatus').textContent = 'Both source skeletons ready';
    await addBody('male', 1.722, false);
    camera.start = [camera.yaw, camera.pitch, camera.distance, camera.target[0], camera.target[1], camera.target[2]];
    $('zoomRange').value = camera.distance; updateZoomText(); draw();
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
