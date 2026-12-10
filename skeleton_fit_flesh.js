'use strict';

// Hack flesh: points pinned to bone-local frames, connected into lines and
// membranes. Points carry a normalised offset inside their bone's box, so they
// follow the bone (offset, joint chain, world transform) and scale with it.
const SkeletonFitFlesh = (() => {
  const SEXES = ['male', 'female'];
  const MAX_POINTS = 500;
  const LIMIT = 4;
  const SKIN = [0.93, 0.63, 0.55];
  const MEMBRANE = [0.95, 0.72, 0.62];
  const LINE = [0.55, 0.20, 0.22];
  const DOT = [0.86, 0.24, 0.30];
  const DOT_ACTIVE = [0.20, 0.52, 0.92];
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const emptyStore = () => ({ points: [], edges: [], nextId: 1 });
  const counterpart = name => SkeletonFitBones.counterpart(name);

  function findPoint(store, id) {
    return store.points.find(point => point.id === id) || null;
  }
  function boneFrame(body, name) {
    const box = body.partBounds?.get(name);
    if (!box) return null;
    return { center: box.center.slice(), half: [0, 1, 2].map(i => Math.max(1e-4, (box.max[i] - box.min[i]) * 0.5)) };
  }
  function toFitted(point, body) {
    const frame = boneFrame(body, point.bone);
    if (!frame) return null;
    return [0, 1, 2].map(i => frame.center[i] + point.local[i] * frame.half[i]);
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
    return undoBoneOffset(undoJointChain(local, body, SkeletonFitRig.boneChain(name)), body, name);
  }
  function mirrorId(store, id) {
    const point = findPoint(store, id);
    if (!point) return null;
    if (point.pair != null && findPoint(store, point.pair)) return point.pair;
    return counterpart(point.bone) ? null : id;
  }
  function pairIds(store) {
    const map = new Map();
    for (const point of store.points) if (point.pair != null) map.set(point.id, point.pair);
    return map;
  }
  function pushPoint(store, bone, local, pair) {
    const point = { id: store.nextId++, bone, local: local.map(n => clamp(Number(n) || 0, -LIMIT, LIMIT)), pair: pair ?? null };
    store.points.push(point);
    return point;
  }
  function mirrorTwinLocal(local, body, fromBone, toBone) {
    const a = boneFrame(body, fromBone), b = boneFrame(body, toBone);
    if (!a || !b) return [-local[0], local[1], local[2]];
    const worldX = a.center[0] + local[0] * a.half[0];
    return [(-worldX - b.center[0]) / b.half[0], local[1], local[2]];
  }
  function twinFor(store, point, body) {
    if (point.pair != null) return findPoint(store, point.pair);
    const other = counterpart(point.bone);
    return other ? store.points.find(item => item.bone === other && Math.abs(item.local[0] + point.local[0]) < 1e-6) || null : null;
  }
  function addPoint(store, body, bone, local, mirror) {
    if (store.points.length + 1 >= MAX_POINTS) throw new Error(`Flesh is capped at ${MAX_POINTS} points.`);
    const names = body.meshes.map(mesh => mesh.name);
    if (!names.includes(bone)) throw new Error('Select a bone in the 3D view first.');
    const offset = [0, 1, 2].map(i => clamp(Number(local?.[i]) || 0, -LIMIT, LIMIT));
    const point = pushPoint(store, bone, offset, null);
    const other = counterpart(bone);
    // a midline bone mirrors onto itself, so the reflection is still an exact half-swap
    const twinBone = other && names.includes(other) ? other : (!other && names.includes(bone) ? bone : null);
    if (mirror && twinBone) {
      const twinLocal = mirrorTwinLocal(offset, body, bone, twinBone);
      const distinct = twinBone !== bone || Math.abs(twinLocal[0] - offset[0]) > 1e-6;
      if (distinct && store.points.length < MAX_POINTS) {
        const twin = pushPoint(store, twinBone, twinLocal, point.id);
        point.pair = twin.id;
      }
    }
    return { id: point.id, pair: point.pair };
  }
  function movePoint(store, id, local, mirror, body) {
    const point = findPoint(store, id);
    if (!point) return;
    const offset = [0, 1, 2].map(i => clamp(Number(local?.[i]) || 0, -LIMIT, LIMIT));
    point.local = offset;
    if (mirror && point.pair != null) {
      const twin = findPoint(store, point.pair);
      if (twin) twin.local = mirrorTwinLocal(offset, body, point.bone, twin.bone);
    }
  }
  function hasEdge(store, a, b) {
    return store.edges.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
  }
  function addEdge(store, a, b) {
    if (a === b || hasEdge(store, a, b)) return false;
    store.edges.push([a, b]);
    return true;
  }
  function connect(store, ids, mirror) {
    const unique = [...new Set(ids)].filter(id => findPoint(store, id));
    if (unique.length < 2) throw new Error('Select at least two flesh points to connect.');
    let made = 0;
    for (let i = 0; i < unique.length; i++) for (let j = i + 1; j < unique.length; j++) {
      if (addEdge(store, unique[i], unique[j])) made++;
      const a = mirror ? mirrorId(store, unique[i]) : null;
      const b = mirror ? mirrorId(store, unique[j]) : null;
      if (a != null && b != null && addEdge(store, a, b)) made++;
    }
    return made;
  }
  function disconnect(store, ids) {
    const set = new Set(ids);
    const before = store.edges.length;
    store.edges = store.edges.filter(([a, b]) => !(set.has(a) && set.has(b)));
    return before - store.edges.length;
  }
  function deletePoints(store, ids, mirror) {
    const doomed = new Set(ids);
    if (mirror) for (const id of ids) { const twin = mirrorId(store, id); if (twin != null) doomed.add(twin); }
    store.points = store.points.filter(point => !doomed.has(point.id));
    store.edges = store.edges.filter(([a, b]) => !doomed.has(a) && !doomed.has(b));
    for (const point of store.points) if (doomed.has(point.pair)) point.pair = null;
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
      const shared = [...(neighbours.get(a) || [])].filter(id => id > b && neighbours.get(b).has(id));
      for (const c of shared) out.push([a, b, c]);
    }
    return out;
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
    const posed = new Map();
    for (const point of store.points) {
      const q = posedPoint(point, body);
      if (q) posed.set(point.id, q);
    }
    const active = new Set(activeIds || []);
    const tris = trianglesFor(store).filter(tri => tri.every(id => posed.has(id)));
    const triPositions = new Float32Array(tris.length * 9);
    const triNormals = new Float32Array(tris.length * 9);
    const triColors = new Float32Array(tris.length * 9);
    let cursor = 0;
    for (const tri of tris) {
      const q = tri.map(id => posed.get(id));
      const n = triangleNormal(q[0], q[1], q[2]);
      for (const p of q) {
        triPositions.set(p, cursor);
        triNormals.set(n, cursor);
        triColors.set(MEMBRANE, cursor);
        cursor += 3;
      }
    }
    const lines = store.edges.filter(([a, b]) => posed.has(a) && posed.has(b));
    const linePositions = new Float32Array(lines.length * 6);
    const lineNormals = new Float32Array(lines.length * 6);
    const lineColors = new Float32Array(lines.length * 6);
    cursor = 0;
    for (const [a, b] of lines) {
      for (const p of [posed.get(a), posed.get(b)]) {
        linePositions.set(p, cursor);
        lineNormals.set([0, 1, 0], cursor);
        lineColors.set(LINE, cursor);
        cursor += 3;
      }
    }
    const visible = store.points.filter(point => posed.has(point.id));
    const dotPositions = new Float32Array(visible.length * 3);
    const dotNormals = new Float32Array(visible.length * 3);
    const dotColors = new Float32Array(visible.length * 3);
    cursor = 0;
    for (const point of visible) {
      dotPositions.set(posed.get(point.id), cursor);
      dotNormals.set([0, 1, 0], cursor);
      dotColors.set(active.has(point.id) ? DOT_ACTIVE : (point.pair != null ? DOT : SKIN), cursor);
      cursor += 3;
    }
    return {
      triPositions, triNormals, triColors, triCount: tris.length * 3,
      linePositions, lineNormals, lineColors, lineCount: lines.length * 2,
      dotPositions, dotNormals, dotColors, dotCount: visible.length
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
      store.points.push({ id, bone: item.bone, local: local.map(n => clamp(n, -LIMIT, LIMIT)), pair: null });
    }
    const ids = new Set(store.points.map(point => point.id));
    for (const item of store.points) {
      const rawPoint = raw.points.find(candidate => Number(candidate?.id) === item.id);
      const pair = Number(rawPoint?.pair);
      if (Number.isFinite(pair) && pair !== item.id && ids.has(pair)) item.pair = pair;
    }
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
        points: entry.points.map(point => ({ id: point.id, bone: point.bone, local: point.local.slice(), pair: point.pair })),
        edges: entry.edges.map(edge => edge.slice())
      };
    }
    return out;
  }

  return {
    SEXES, MAX_POINTS, LIMIT, emptyStore, newStoreForSexes,
    findPoint, boneFrame, toFitted, posedPoint, worldPoint, mirrorId, addPoint,
    movePoint, connect, disconnect, deletePoints, clearStore, trianglesFor,
    buildDrawData, cleanStore, validateStore, summary, serialize,
    worldToBoneLocal, undoJointChain, undoBoneOffset, mirrorTwinLocal, twinFor
  };
})();

if (typeof module !== 'undefined') module.exports = SkeletonFitFlesh;
