'use strict';

// Hack flesh: points pinned to bone-local frames, connected into lines and
// membranes. Points carry a normalised offset inside their bone's box, so they
// follow the bone (offset, joint chain, world transform) and scale with it.
const SkeletonFitFlesh = (() => {
  const SEXES = ['male', 'female'];
  const MAX_POINTS = 500;
  // offsets are fractions of the bone's box, so -1..1 is the box surface
  const LIMIT = 4;
  const SKIN = [0.93, 0.63, 0.55];
  const MEMBRANE = [0.95, 0.72, 0.62];
  const LINE = [0.55, 0.20, 0.22];
  const DOT = [0.86, 0.24, 0.30];
  const DOT_ACTIVE = [0.20, 0.52, 0.92];
  const DOT_TWIN = [0.86, 0.24, 0.30];
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const emptyStore = () => ({ points: [], edges: [], nextId: 1 });
  const counterpart = name => SkeletonFitBones.counterpart(name);

  function findPoint(store, id) {
    return store.points.find(point => point.id === id) || null;
  }
  function boneFrame(body, name) {
    const box = body.partBounds?.get(name);
    if (!box) return null;
    return {
    center: box.center.slice(), half: [0, 1, 2].map(i => Math.max(1e-4, (box.max[i] - box.min[i]) * 0.5)) };
  }
  function toFitted(point, body) {
    const frame = boneFrame(body, point.bone);
    if (!frame) return null;
    // relative to the bone: 0,0,0 is the middle of the bone and 1 is its surface,
    // so the point keeps its place on the bone at any body size
    return [0, 1, 2].map(i => frame.center[i] + point.local[i] * frame.half[i]);
  }
  function mirroredPosed(point, body) {
    const twin = twinBoneOf(point.bone, body);
    return posedPoint({ bone: twin, local: mirrorLocal(point.local, body, point.bone, twin) }, body);
  }
  function mirroredWorld(point, body) {
    const local = mirroredPosed(point, body);
    return local ? SkeletonFitRig.transformLocalToWorld(body, local) : null;
  }
  function posedPoint(point, body) {
    const fitted = toFitted(point, body);
    return fitted ? SkeletonFitRig.posedBonePoint(fitted, body, point.bone) : null;
  }
  function worldPoint(point, body) {
    const local = posedPoint(point, body);
    return local ? SkeletonFitRig.transformLocalToWorld(body, local) : null;
  }
  function undoBoneOffset(point, body, name) {
    const frame = boneFrame(body, name);
    const value = body.boneTransforms?.[name];
    if (!value || !frame) return point.slice();
    return SkeletonFitTemplates.invertTransformPoint(point, frame.center, value);
  }
  function unrotatePoint(point, pivot, degrees) {
    let [x, y, z] = point.map((n, i) => n - pivot[i]);
    const rx = degrees[0] * Math.PI / 180, ry = degrees[1] * Math.PI / 180, rz = degrees[2] * Math.PI / 180;
    let c = Math.cos(rz), s = Math.sin(rz); [x, y] = [x * c + y * s, -x * s + y * c];
    c = Math.cos(ry); s = Math.sin(ry); [x, z] = [x * c - z * s, x * s + z * c];
    c = Math.cos(rx); s = Math.sin(rx); [y, z] = [y * c + z * s, -y * s + z * c];
    return [x + pivot[0], y + pivot[1], z + pivot[2]];
  }
  function undoJointChain(point, body, chain) {
    if (!chain.length) return point.slice();
    const nodes = [];
    for (const id of chain) {
      let pivot = body.pivots[id].slice();
      for (const prior of nodes) pivot = SkeletonFitCamera.rotatePoint(pivot, prior.pivot, prior.angles);
      nodes.push({ pivot, angles: body.joints[id] });
    }
    let result = point.slice();
    for (const node of [...nodes].reverse()) result = unrotatePoint(result, node.pivot, node.angles);
    return result;
  }
  function worldToBoneLocal(world, body, name) {
    if (!body.pivots || !body.joints) return null;
    const p = world.map((n, i) => n - [body.worldX, body.worldY, body.worldZ][i]);
    const local = SkeletonFitCamera.rotatePoint(SkeletonFitCamera.rotatePoint(p, [0, 0, 0], [0, -body.yaw, 0]), [0, 0, 0], [-body.tilt, 0, 0]);
    const fitted = undoBoneOffset(undoJointChain(local, body, SkeletonFitRig.boneChain(name)), body, name);
    // stored coordinates are relative to the bone: a fraction of its box
    const frame = boneFrame(body, name);
    return frame ? fitted.map((v, i) => (v - frame.center[i]) / frame.half[i]) : fitted;
  }
  const twinBoneOf = (bone, body) => {
    const other = counterpart(bone);
    if (other && body?.partBounds?.get(other)) return other;
    return bone;
  };
  // "Humerus_L" and "Humerus_R" are the same flesh bone, shown as "Humerus".
  // A side the mesh has but the body does not read as one bone on its own.
  const paired = (bone, body) => {
    const other = counterpart(bone);
    return Boolean(other) && Boolean(boneFrame(body, bone)) && Boolean(boneFrame(body, other));
  };
  const fleshBoneOf = (bone, body) => (paired(bone, body) && /_L$/.test(bone) ? counterpart(bone) : bone);
  const isFleshBone = (bone, body) => paired(bone, body) ? /_R$/.test(bone) : true;
  const fleshBoneLabel = name => String(name || '').replace(/_[LR]$/, '');
  // reflect across world x = 0, then express the result in the twin bone's frame
  function mirrorLocal(local, body, bone, twinBone) {
    const to = twinBone || twinBoneOf(bone, body);
    const target = boneFrame(body, to);
    const from = boneFrame(body, bone);
    if (!target || !from) return [-local[0], local[1], local[2]];
    const worldX = from.center[0] + local[0] * from.half[0];
    return [(-worldX - target.center[0]) / target.half[0], local[1], local[2]];
  }
  function pushPoint(store, bone, local) {
    const point = {
      id: store.nextId++, bone,
      local: local.map(n => clamp(Number(n) || 0, -LIMIT, LIMIT))
    };
    store.points.push(point);
    return point;
  }
  // Every point is mirrored by construction: it owns its reflected copy, so one
  // entry in the list is both sides at once.
  function addPoint(store, body, bone, local) {
    if (store.points.length >= MAX_POINTS) throw new Error(`Flesh is capped at ${MAX_POINTS} points.`);
    if (!body.meshes.some(mesh => mesh.name === bone)) throw new Error('Select a bone in the 3D view first.');
    const point = pushPoint(store, fleshBoneOf(bone, body), local);
    return { id: point.id };
  }
  function movePoint(store, id, local, body) {
    const point = findPoint(store, id);
    if (!point) return;
    point.local = [0, 1, 2].map(i => clamp(Number(local?.[i]) || 0, -LIMIT, LIMIT));
  }
  function hasEdge(store, a, b) {
    return store.edges.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
  }
  function addEdge(store, a, b) {
    if (a === b || hasEdge(store, a, b)) return false;
    store.edges.push([a, b]);
    return true;
  }
  function connect(store, ids) {
    const unique = [...new Set(ids)].filter(id => findPoint(store, id));
    if (unique.length < 2) throw new Error('Select at least two flesh points to connect.');
    let made = 0;
    for (let i = 0; i < unique.length; i++) for (let j = i + 1; j < unique.length; j++) {
      if (addEdge(store, unique[i], unique[j])) made++;
    }
    return made;
  }
  function disconnect(store, ids) {
    const set = new Set(ids);
    const before = store.edges.length;
    store.edges = store.edges.filter(([a, b]) => !(set.has(a) && set.has(b)));
    return before - store.edges.length;
  }
  function deletePoints(store, ids) {
    const doomed = new Set(ids);
    store.points = store.points.filter(point => !doomed.has(point.id));
    store.edges = store.edges.filter(([a, b]) => !doomed.has(a) && !doomed.has(b));
    return doomed.size;
  }
  function clearStore(store) {
    store.points = [];
    store.edges = [];
  }
  function trianglesFor(store) {
    const neighbours = new Map();
    for (const point of store.points) neighbours.set(point.id, new Set());
    for (const [a, b] of store.edges) {
      neighbours.get(a)?.add(b);
      neighbours.get(b)?.add(a);
    }
    const out = [];
    for (const [a, b] of store.edges) {
      const lo = Math.min(a, b), hi = Math.max(a, b);
      const shared = [...(neighbours.get(lo) || [])].filter(id => id > hi && neighbours.get(hi).has(id));
      for (const c of shared) out.push([lo, hi, c]);
    }
    return out;
  }
  // closest point on a triangle (Ericson, Real-Time Collision Detection)
  function closestOnTriangle(p, a, b, c) {
    const sub = (x, y) => [x[0] - y[0], x[1] - y[1], x[2] - y[2]];
    const dot = (x, y) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2];
    const add = (x, y, k) => [x[0] + y[0] * k, x[1] + y[1] * k, x[2] + y[2] * k];
    const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a);
    const d1 = dot(ab, ap), d2 = dot(ac, ap);
    if (d1 <= 0 && d2 <= 0) return a.slice();
    const bp = sub(p, b);
    const d3 = dot(ab, bp), d4 = dot(ac, bp);
    if (d3 >= 0 && d4 <= d3) return b.slice();
    const vc = d1 * d4 - d3 * d2;
    if (vc <= 0 && d1 >= 0 && d3 <= 0) return add(a, ab, d1 / (d1 - d3));
    const cp = sub(p, c);
    const d5 = dot(ab, cp), d6 = dot(ac, cp);
    if (d6 >= 0 && d5 <= d6) return c.slice();
    const vb = d5 * d2 - d1 * d6;
    if (vb <= 0 && d2 >= 0 && d6 <= 0) return add(a, ac, d2 / (d2 - d6));
    const va = d3 * d6 - d5 * d4;
    if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) return add(b, sub(c, b), (d4 - d3) / ((d4 - d3) + (d5 - d6)));
    const denom = 1 / (va + vb + vc);
    const v = vb * denom, w = vc * denom;
    return [a[0] + ab[0] * v + ac[0] * w, a[1] + ab[1] * v + ac[1] * w, a[2] + ab[2] * v + ac[2] * w];
  }
  // nearest point on the actual surface, so snapping does not fall into the inside
  function closestOnMesh(mesh, p) {
    let best = null, bestDistance = Infinity;
    const tri = [0, 0, 0];
    for (const face of mesh.faces) {
      const q = face.map(index => mesh.vertices[index]);
      if (q.length < 3) continue;
      const hit = closestOnTriangle(p, q[0], q[1], q[2]);
      const d = (hit[0] - p[0]) ** 2 + (hit[1] - p[1]) ** 2 + (hit[2] - p[2]) ** 2;
      if (d < bestDistance) { bestDistance = d; best = hit; }
    }
    return best;
  }
  function triangleNormal(a, b, c) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const length = Math.hypot(n[0], n[1], n[2]) || 1;
    return n.map(x => x / length);
  }
  function buildDrawData(body, store, activeIds) {
    if (!store || !store.points.length) return null;
    // Every point is drawn twice, once per side, and every triangle and link
    // with it, so the flesh is one mirrored surface rather than dots that drift.
    const posed = new Map(), mirrored = new Map();
    for (const point of store.points) {
      const q = posedPoint(point, body);
      if (q) posed.set(point.id, q);
      const m = mirroredPosed(point, body);
      if (m) mirrored.set(point.id, m);
    }
    const active = new Set(activeIds || []);
    const tris = trianglesFor(store).filter(tri => tri.every(id => posed.has(id)));
    const triPositions = new Float32Array(tris.length * 18);
    const triNormals = new Float32Array(tris.length * 18);
    const triColors = new Float32Array(tris.length * 18);
    let cursor = 0, triCursor = 0;
    for (const tri of tris) {
      for (const side of [[posed, 1], [mirrored, -1]]) {
        const q = tri.map(id => side[0].get(id));
        if (q.some(p => !p)) continue;
        const n = triangleNormal(q[0], q[1], q[2]).map((v, i) => i === 0 ? v * side[1] : v);
        for (const p of q) {
          triPositions.set(p, cursor);
          triNormals.set(n, cursor);
          triColors.set(MEMBRANE, cursor);
          cursor += 3;
        }
      }
    }
    triCursor = cursor;
    let lineCursor = 0;
    const lines = store.edges.filter(([a, b]) => posed.has(a) && posed.has(b));
    const linePositions = new Float32Array(lines.length * 12);
    const lineNormals = new Float32Array(lines.length * 12);
    const lineColors = new Float32Array(lines.length * 12);
    for (const [a, b] of lines) {
      // Opposite-side pair: the two dots are already distinct places, so this is
      // one link. Mirroring it would draw a second line back through the body.
      const pa = findPoint(store, a), pb = findPoint(store, b);
      const crossSide = pa && pb && pa.bone !== pb.bone && twinBoneOf(pa.bone, body) === pb.bone && !paired(pa.bone, body);
      for (const side of crossSide ? [posed] : [posed, mirrored]) {
        const q = [side.get(a), side.get(b)];
        if (q.some(p => !p)) continue;
        for (const p of q) {
          linePositions.set(p, lineCursor);
          lineNormals.set([0, 1, 0], lineCursor);
          lineColors.set(LINE, lineCursor);
          lineCursor += 3;
        }
      }
    }
    const visible = store.points.filter(point => posed.has(point.id));
    const dots = [];
    for (const point of visible) {
      dots.push({ p: posed.get(point.id), on: active.has(point.id), twin: false });
      const twin = mirrored.get(point.id);
      if (twin) dots.push({ p: twin, on: active.has(point.id), twin: true });
    }
    const dotPositions = new Float32Array(dots.length * 3);
    const dotNormals = new Float32Array(dots.length * 3);
    const dotColors = new Float32Array(dots.length * 3);
    let dotCursor = 0;
    for (const dot of dots) {
      if (!dot.p) continue;
      dotPositions.set(dot.p, dotCursor);
      dotNormals.set([0, 1, 0], dotCursor);
      dotColors.set(dot.on ? DOT_ACTIVE : dot.twin ? DOT_TWIN : DOT, dotCursor);
      dotCursor += 3;
    }
    return {
      triPositions, triNormals, triColors, triCount: triCursor / 3,
      linePositions, lineNormals, lineColors, lineCount: lineCursor / 3,
      dotPositions, dotNormals, dotColors, dotCount: dotCursor / 3
    };
  }
  function cleanStore(raw, names) {
    const store = emptyStore();
    if (!raw || typeof raw !== 'object') return store;
    let maxId = 0;
    const seen = new Set();
    for (const item of Array.isArray(raw.points) ? raw.points.slice(0, MAX_POINTS) : []) {
      if (!item || typeof item !== 'object') continue;
      const id = Number(item.id);
      if (!Number.isFinite(id) || id <= 0 || seen.has(id) || !names.includes(item.bone)) continue;
      const local = item.local;
      if (!Array.isArray(local) || local.length !== 3 || local.some(n => typeof n !== 'number' || !Number.isFinite(n))) continue;
      seen.add(id);
      maxId = Math.max(maxId, id);
      store.points.push({ id, bone: item.bone, local: local.map(n => clamp(n, -LIMIT, LIMIT)) });
    }
    const ids = new Set(store.points.map(point => point.id));
    const edges = Array.isArray(raw.edges) ? raw.edges : [];
    for (const [a, b] of edges.slice(0, MAX_POINTS * 4)) {
      const x = Number(a), y = Number(b);
      if (x === y || !ids.has(x) || !ids.has(y) || hasEdge(store, x, y)) continue;
      store.edges.push([x, y]);
    }
    store.nextId = Math.max(Number(raw.nextId) || 1, maxId + 1);
    return store;
  }
  function validateStore(raw, namesBySex) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Invalid flesh data.');
    const out = {};
    for (const sex of SEXES) out[sex] = cleanStore(raw[sex], namesBySex[sex] || []);
    return out;
  }
  function newStoreForSexes() {
    return { male: emptyStore(), female: emptyStore() };
  }
  function summary(store) {
    if (!store) return 'no flesh';
    return `${store.points.length} pts · ${store.edges.length} links · ${trianglesFor(store).length} faces`;
  }
  function serialize(store) {
    const out = {};
    for (const sex of SEXES) {
      const entry = store?.[sex] || emptyStore();
      out[sex] = {
        nextId: entry.nextId,
        points: entry.points.map(point => ({ id: point.id, bone: point.bone, local: point.local.slice() })),
        edges: entry.edges.map(edge => edge.slice())
      };
    }
    return out;
  }
  function mainAxis(frame, midline) {
    const h = frame?.half || [1, 1, 1];
    let a = 1;
    if (h[0] >= h[1] && h[0] >= h[2]) a = 0;
    else if (h[2] >= h[0] && h[2] >= h[1]) a = 2;
    if (midline && a === 0) a = h[1] >= h[2] ? 1 : 2;
    return a;
  }
  function wrapBuild(frame, midline, ts) {
    const axis = mainAxis(frame, midline);
    const u = (axis + 1) % 3, w = (axis + 2) % 3;
    const dirs = [];
    for (const t of ts) {
      for (const [su, sw] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
        const d = [0,0,0]; d[axis] = t; d[u] = su; d[w] = sw;
        if (midline && d[0] < 0) d[0] = 0;
        dirs.push(d);
      }
    }
    const faces = [];
    const last = (ts.length - 1) * 4;
    faces.push([0,3,2,1]);
    faces.push([last, last+1, last+2, last+3]);
    for (let r = 0; r < ts.length - 1; r++) {
      const a = r * 4, b = a + 4;
      for (let i = 0; i < 4; i++) faces.push([a+i, a+((i+1)%4), b+((i+1)%4), b+i]);
    }
    const keep = midline ? faces.filter(f => !f.every(i => dirs[i][0] === 0)) : faces;
    return { dirs, faces: keep };
  }
  const SHAPES = {
    wrap8: {
      label: 'Bone wrap (8 pts)',
      build: (frame, midline) => wrapBuild(frame, midline, [-0.8, 0.8])
    },
    capsule: {
      label: 'Fitted capsule (12 pts)',
      build: (frame, midline) => wrapBuild(frame, midline, [-0.85, 0, 0.85])
    },
    hexahedron: {
      label: 'Irregular hexahedron',
      directions: [[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]],
      faces: [[0,1,2,3],[4,7,6,5],[0,4,5,1],[3,2,6,7],[0,3,7,4],[1,5,6,2]],
      midlineDirections: [[0,-1,-1],[1,-1,-1],[1,1,-1],[0,1,-1],[0,-1,1],[1,-1,1],[1,1,1],[0,1,1]],
      midlineFaces: [[0,1,2,3],[4,7,6,5],[0,4,5,1],[3,2,6,7],[1,5,6,2]]
    },
    octahedron: {
      label: 'Irregular octahedron',
      directions: [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]],
      faces: [[0,2,4],[0,4,3],[0,3,5],[0,5,2],[1,4,2],[1,3,4],[1,5,3],[1,2,5]],
      midlineDirections: [[1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]],
      midlineFaces: [[0,1,3],[0,3,2],[0,2,4],[0,4,1]]
    }
  };
  function shapeSpec(spec, frame, midline) {
    if (spec.build) return spec.build(frame || { half: [1,1,1] }, midline);
    const dirs = midline ? (spec.midlineDirections || spec.directions) : spec.directions;
    const faces = (midline && spec.midlineFaces) ? spec.midlineFaces : spec.faces;
    return { dirs, faces };
  }
  function shapeLocals(body, boneName, dirs, scale, midline) {
    const mesh = body.meshes.find(m => m.name === boneName);
    const frame = boneFrame(body, boneName);
    if (!mesh || !frame) return dirs.map(dir => dir.map(v => v * scale));
    const center = frame.center;
    return dirs.map(dir => {
      const len = Math.hypot(dir[0], dir[1], dir[2]) || 1;
      const nd = [dir[0] / len, dir[1] / len, dir[2] / len];
      let best = null, bestScore = -Infinity;
      for (const v of mesh.vertices) {
        const dx = v[0] - center[0], dy = v[1] - center[1], dz = v[2] - center[2];
        const proj = dx * nd[0] + dy * nd[1] + dz * nd[2];
        if (proj > bestScore) { bestScore = proj; best = v; }
      }
      if (!best) best = [center[0] + nd[0] * frame.half[0], center[1] + nd[1] * frame.half[1], center[2] + nd[2] * frame.half[2]];
      const out = [0, 1, 2].map(i => ((best[i] - center[i]) * scale) / frame.half[i]);
      if (midline && dir[0] === 0) out[0] = clamp(-center[0] / frame.half[0], -LIMIT, LIMIT);
      return out.map(v => clamp(v, -LIMIT, LIMIT));
    });
  }
  function addShape(store, body, bone, shapeId, paddingPct) {
    const spec = SHAPES[shapeId];
    if (!spec) throw new Error('Unknown flesh shape.');
    const raw = 1 + (Number(paddingPct) || 0) / 100;
    const s = Math.max(0.05, Math.min(LIMIT, raw));
    const boneName = fleshBoneOf(bone, body);
    if (!body.meshes.some(mesh => mesh.name === boneName)) throw new Error('Select a bone in the 3D view first.');
    const midline = twinBoneOf(boneName, body) === boneName;
    const frame = boneFrame(body, boneName);
    const { dirs, faces } = shapeSpec(spec, frame, midline);
    const locals = shapeLocals(body, boneName, dirs, s, midline);
    if (store.points.length + locals.length > MAX_POINTS) throw new Error(`Flesh is capped at ${MAX_POINTS} points.`);
    const ids = locals.map(local => pushPoint(store, boneName, local).id);
    for (const face of faces) {
      for (let i = 0; i < face.length; i++) addEdge(store, ids[face[i]], ids[face[(i + 1) % face.length]]);
      if (face.length === 4) addEdge(store, ids[face[0]], ids[face[2]]);
    }
    return ids;
  }

  return {
    SEXES, MAX_POINTS, LIMIT, emptyStore, newStoreForSexes,
    fleshBoneOf, isFleshBone, fleshBoneLabel,
    findPoint, boneFrame, toFitted, posedPoint, mirroredPosed, mirroredWorld, worldPoint, mirrorLocal, twinBoneOf, addPoint,
    movePoint, connect, disconnect, deletePoints, clearStore, trianglesFor, closestOnMesh,
    buildDrawData, cleanStore, validateStore, summary, serialize,
    worldToBoneLocal, undoJointChain, undoBoneOffset,
    SHAPES, addShape
  };
})();

if (typeof module !== 'undefined') module.exports = SkeletonFitFlesh;
