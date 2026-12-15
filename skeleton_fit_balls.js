'use strict';

const SkeletonFitBalls = (() => {
  const JOINTS = {
    shoulder: { ball: ['Humerus'], cups: ['Scapula'] },
    elbow: { ball: ['Humerus'], cups: ['Ulna', 'Radius'], axis: [0, 0, 1], range: [-150, 0] },
    wrist: { ball: ['HandScaphoid', 'HandLuna', 'HandTriquetrum'], cups: ['Radius', 'Ulna'] },
    hip: { ball: ['Femur'], cups: ['Pelvis'] },
    knee: { ball: ['Femur'], cups: ['Tibia'], axis: [1, 0, 0], range: [-35, 150] },
    ankle: { ball: ['Tal'], cups: ['Tibia', 'Fibula'] }
  };
  const MARGIN = 0.0035, CAP = -0.34, BAND = 0.12, STEPS = 6, SAMPLES = 120, END = 0.25;
  const DIGIT = ['Meta', 'ProxP', 'MidP', 'DistP'];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const mean = points => { const m = [0, 0, 0]; for (const p of points) for (let i = 0; i < 3; i++) m[i] += p[i] / points.length; return m; };
  const across = (v, axis) => { const s = dot(v, axis); return [v[0] - axis[0] * s, v[1] - axis[1] * s, v[2] - axis[2] * s]; };

  function solve(A, b) {
    const n = b.length, M = A.map((row, i) => row.concat([b[i]]));
    for (let c = 0; c < n; c++) {
      let p = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      if (Math.abs(M[p][c]) < 1e-18) return null;
      [M[c], M[p]] = [M[p], M[c]];
      for (let r = 0; r < n; r++) {
        if (r === c) continue;
        const f = M[r][c] / M[c][c];
        for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
      }
    }
    const out = M.map((row, i) => row[n] / row[i]);
    return out.every(Number.isFinite) ? out : null;
  }
  function sphereFit(points) {
    if (points.length < 6) return null;
    const m = mean(points), A = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], rhs = [0, 0, 0, 0];
    for (const p of points) {
      const q = [p[0] - m[0], p[1] - m[1], p[2] - m[2], 1], w = q[0] * q[0] + q[1] * q[1] + q[2] * q[2];
      for (let i = 0; i < 4; i++) { rhs[i] += q[i] * w; for (let j = 0; j < 4; j++) A[i][j] += q[i] * q[j]; }
    }
    const s = solve(A, rhs);
    if (!s) return null;
    const c = [s[0] / 2, s[1] / 2, s[2] / 2], r2 = s[3] + dot(c, c);
    return r2 > 0 ? { centre: [c[0] + m[0], c[1] + m[1], c[2] + m[2]], radius: Math.sqrt(r2) } : null;
  }
  function finder(points, limit) {
    const at = v => Math.floor(v / limit), key = (x, y, z) => (x * 73856093) ^ (y * 19349663) ^ (z * 83492791), cells = new Map(), max = limit * limit;
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    points.forEach((q, i) => {
      const k = key(at(q[0]), at(q[1]), at(q[2])), list = cells.get(k);
      if (list) list.push(i); else cells.set(k, [i]);
      for (let a = 0; a < 3; a++) { if (q[a] - limit < lo[a]) lo[a] = q[a] - limit; if (q[a] + limit > hi[a]) hi[a] = q[a] + limit; }
    });
    return (px, py, pz) => {
      if (px < lo[0] || px > hi[0] || py < lo[1] || py > hi[1] || pz < lo[2] || pz > hi[2]) return -1;
      const cx = at(px), cy = at(py), cz = at(pz);
      let best = max, found = -1;
      for (let x = cx - 1; x <= cx + 1; x++) for (let y = cy - 1; y <= cy + 1; y++) for (let z = cz - 1; z <= cz + 1; z++) {
        const list = cells.get(key(x, y, z));
        if (!list) continue;
        for (let n = 0; n < list.length; n++) { const q = points[list[n]], dx = px - q[0], dy = py - q[1], dz = pz - q[2], d = dx * dx + dy * dy + dz * dz; if (d < best) { best = d; found = list[n]; } }
      }
      return found;
    };
  }
  function facing(points, others, margin) {
    const keep = new Set();
    for (const other of others) {
      const near = finder(other, margin * 2);
      const reach = points.map(p => { const i = near(p[0], p[1], p[2]); return i < 0 ? Infinity : Math.hypot(p[0] - other[i][0], p[1] - other[i][1], p[2] - other[i][2]); });
      let gap = Infinity;
      for (const d of reach) if (d < gap) gap = d;
      if (Number.isFinite(gap)) reach.forEach((d, i) => { if (d <= gap + margin) keep.add(i); });
    }
    return keep;
  }
  function sphere(points, seed) {
    let fit = sphereFit(seed);
    if (!fit) return null;
    const middle = mean(seed);
    for (let round = 0; round < 4; round++) {
      const c = fit.centre, r = fit.radius, out = sub(middle, c), size = Math.hypot(...out) || 1;
      const next = sphereFit(points.filter(p => { const v = sub(p, c), l = Math.hypot(...v); return Math.abs(l - r) <= BAND * r && dot(v, out) >= CAP * l * size; }));
      if (!next) break;
      fit = next;
    }
    return fit;
  }
  function axle(mesh, picked, axis) {
    const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], rhs = [0, 0, 0], V = mesh.vertices;
    let total = 0, lo = Infinity, hi = -Infinity, count = 0;
    for (const i of picked) { const s = dot(V[i], axis); if (s < lo) lo = s; if (s > hi) hi = s; }
    for (const face of mesh.faces) {
      if (!picked.has(face[0]) && !picked.has(face[1]) && !picked.has(face[2])) continue;
      const a = V[face[0]], b = V[face[1]], c = V[face[2]], raw = cross(sub(b, a), sub(c, a)), size = Math.hypot(...raw);
      if (!(size > 0)) continue;
      const p = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3], m = cross(raw, axis), k = dot(m, p) / size;
      for (let i = 0; i < 3; i++) { rhs[i] += m[i] * k; for (let j = 0; j < 3; j++) A[i][j] += m[i] * m[j] / size; }
      total += size; count++;
    }
    if (count < 6) return null;
    for (let i = 0; i < 3; i++) { rhs[i] += axis[i] * (lo + hi) * 0.5 * total; for (let j = 0; j < 3; j++) A[i][j] += axis[i] * axis[j] * total; }
    return solve(A, rhs);
  }
  function vertexNormals(mesh) {
    const V = mesh.vertices, out = V.map(() => [0, 0, 0]);
    for (const face of mesh.faces) {
      const raw = cross(sub(V[face[1]], V[face[0]]), sub(V[face[2]], V[face[0]]));
      for (const i of face) { out[i][0] += raw[0]; out[i][1] += raw[1]; out[i][2] += raw[2]; }
    }
    for (const n of out) { const size = Math.hypot(...n) || 1; n[0] /= size; n[1] /= size; n[2] /= size; }
    return out;
  }
  function hinge(mesh, cups, picked, axis, range, margin) {
    const V = mesh.vertices, start = axle(mesh, picked, axis);
    if (!start) return null;
    const spread = c => { let sum = 0; for (const i of picked) sum += Math.hypot(...across(sub(V[i], c), axis)); return sum / picked.size; };
    const size = spread(start), limit = margin * 2, near = finder(V, limit), normals = vertexNormals(mesh), patch = [];
    for (const cup of cups) for (const i of facing(cup.vertices, [V], limit)) patch.push(cup.vertices[i]);
    const stride = Math.max(1, Math.ceil(patch.length / SAMPLES)), points = patch.filter((p, i) => i % stride === 0);
    if (points.length < 6 || !(size > 0)) return { centre: start, radius: size };
    const depth = (x, y, z) => {
      const i = near(x, y, z);
      if (i < 0) return limit;
      const v = V[i], n = normals[i], d = (x - v[0]) * n[0] + (y - v[1]) * n[1] + (z - v[2]) * n[2];
      return d > limit ? limit : d < -limit ? -limit : d;
    };
    const rest = points.map(p => depth(p[0], p[1], p[2])), turns = [];
    for (let k = 0; k < STEPS; k++) {
      const m = SkeletonFitPose.axisMatrix(axis, range[0] + (range[1] - range[0]) * (k + 0.5) / STEPS);
      turns.push({ m, at: points.map(q => [m[0] * q[0] + m[1] * q[1] + m[2] * q[2], m[3] * q[0] + m[4] * q[1] + m[5] * q[2], m[6] * q[0] + m[7] * q[1] + m[8] * q[2]]) });
    }
    const slip = c => {
      let sum = 0;
      for (const { m, at } of turns) {
        const tx = c[0] - m[0] * c[0] - m[1] * c[1] - m[2] * c[2], ty = c[1] - m[3] * c[0] - m[4] * c[1] - m[5] * c[2], tz = c[2] - m[6] * c[0] - m[7] * c[1] - m[8] * c[2];
        for (let i = 0; i < at.length; i++) sum += Math.abs(depth(at[i][0] + tx, at[i][1] + ty, at[i][2] + tz) - rest[i]);
      }
      return sum;
    };
    const seed = Math.abs(axis[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], e1 = cross(axis, seed), l1 = Math.hypot(...e1), u = e1.map(v => v / l1), w = cross(axis, u);
    const ways = [u, u.map(v => -v), w, w.map(v => -v)];
    let best = start, least = slip(start), step = size * 0.25, back = -1;
    for (let round = 0; round < 60 && step > size * 0.02; round++) {
      let pick = -1, low = least, next = null;
      for (let k = 0; k < 4; k++) {
        if (k === back) continue;
        const d = ways[k], c = [best[0] + d[0] * step, best[1] + d[1] * step, best[2] + d[2] * step];
        if (Math.hypot(...sub(c, start)) > size * 0.8) continue;
        const value = slip(c);
        if (value < low) { low = value; pick = k; next = c; }
      }
      if (pick < 0) { step *= 0.5; back = -1; } else { best = next; least = low; back = pick ^ 1; }
    }
    return { centre: best, radius: spread(best) };
  }
  function join(meshes) {
    if (meshes.length === 1) return meshes[0];
    const vertices = [], faces = [];
    for (const mesh of meshes) {
      const base = vertices.length;
      for (const v of mesh.vertices) vertices.push(v);
      for (const f of mesh.faces) faces.push([f[0] + base, f[1] + base, f[2] + base]);
    }
    return { vertices, faces };
  }
  function centre(balls, cups, margin, axis, range) {
    const mesh = join(balls), picked = facing(mesh.vertices, cups.map(cup => cup.vertices), margin);
    if (picked.size < 6) return null;
    const found = axis ? hinge(mesh, cups, picked, axis, range, margin) : sphere(mesh.vertices, [...picked].map(i => mesh.vertices[i]));
    return found && found.radius > 0 && found.radius <= margin * 12 && found.centre.every(Number.isFinite) ? found : null;
  }
  function standard(byName, height) {
    const out = {}, margin = MARGIN * height;
    for (const side of ['L', 'R']) for (const [part, spec] of Object.entries(JOINTS)) {
      const balls = spec.ball.map(name => byName.get(`${name}_${side}`)), cups = spec.cups.map(name => byName.get(`${name}_${side}`));
      const axis = spec.axis && side === 'R' ? [spec.axis[0], -spec.axis[1], -spec.axis[2]] : spec.axis;
      const found = balls.every(Boolean) && cups.every(Boolean) ? centre(balls, cups, margin, axis, spec.range) : null;
      if (found) out[`${part}${side}`] = { point: found.centre, bone: balls[0].name, radius: found.radius };
    }
    return out;
  }

  const known = new WeakMap();
  function forBody(body) {
    const G = SkeletonFitGeometry, source = body.sourceMesh;
    if (!source || !body.meta || !body.fit) return standard(new Map(body.meshes.map(mesh => [mesh.name, mesh])), body.height);
    const base = G.makeBaseFit(body.meta), out = {};
    let found = known.get(source);
    if (!found) { found = standard(new Map(source.objects.map(mesh => [mesh.name, mesh])), base.height); known.set(source, found); }
    for (const [id, ball] of Object.entries(found)) {
      const point = G.transformToFit({ objects: [{ name: ball.bone, vertices: [ball.point] }] }, base, body.fit)[0].vertices[0];
      out[id] = { point, bone: ball.bone, radius: ball.radius * body.height / base.height };
    }
    return out;
  }
  function tip(ball, cup, margin) {
    const V = ball.vertices, picked = facing(V, [cup.vertices], margin);
    if (picked.size < 3) return null;
    const from = mean([...picked].map(i => V[i])), raw = sub(mean(V), from), length = Math.hypot(...raw);
    if (!(length > 0)) return null;
    const along = raw.map(v => v / length), reach = V.map(p => dot(sub(p, from), along));
    let lo = Infinity, hi = -Infinity;
    for (const s of reach) { if (s < lo) lo = s; if (s > hi) hi = s; }
    const end = V.filter((p, i) => reach[i] - lo <= (hi - lo) * END).map(p => across(sub(p, from), along));
    if (end.length < 6) return null;
    const middle = mean(end);
    let radius = 0;
    for (const p of end) radius += Math.hypot(...sub(p, middle)) / end.length;
    const centre = [0, 1, 2].map(i => from[i] + middle[i] + along[i] * (lo + radius));
    return radius > 0 && centre.every(Number.isFinite) ? { centre, radius } : null;
  }
  function forBone(body, name) {
    const found = /^(Hand|Foot)(ProxP|MidP|DistP)(\d)(_[LR])$/.exec(name), cup = found && body.meshes.find(mesh => mesh.name === name);
    for (let k = cup ? DIGIT.indexOf(found[2]) - 1 : -1; k >= 0; k--) {
      const ball = body.meshes.find(mesh => mesh.name === `${found[1]}${DIGIT[k]}${found[3]}${found[4]}`);
      if (!ball) continue;
      const hit = tip(ball, cup, MARGIN * body.height);
      return hit ? { point: hit.centre, bone: ball.name, radius: hit.radius } : null;
    }
    return null;
  }

  return { JOINTS, MARGIN, sphereFit, finder, facing, sphere, centre, tip, standard, forBody, forBone };
})();

if (typeof module !== 'undefined') module.exports = SkeletonFitBalls;
