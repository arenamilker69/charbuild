'use strict';

const SkeletonFitBalls = (() => {
  const { PARTS } = SkeletonFitJointTable;
  const MARGIN = 0.0035, CAP = -0.34, BAND = 0.12, STEPS = 6, SAMPLES = 120, END = 0.25, WIDE = 0.12, REACH = 0.01, KNOB = 2.5;
  const HEAD = 1.6, SWEEP = 35, ARC = 120, FAN = 5;
  const DIGIT = ['Meta', 'ProxP', 'MidP', 'DistP'];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const mean = points => { const m = [0, 0, 0]; for (const p of points) for (let i = 0; i < 3; i++) m[i] += p[i] / points.length; return m; };
  const across = (v, axis) => { const s = dot(v, axis); return [v[0] - axis[0] * s, v[1] - axis[1] * s, v[2] - axis[2] * s]; };
  const unit = v => { const n = Math.hypot(...v); return n > 1e-12 ? v.map(x => x / n) : null; };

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
  const patch = (mesh, other, margin) => [...facing(mesh.vertices, [other.vertices], margin)].map(i => mesh.vertices[i]);
  const far = (mesh, from) => mesh.vertices.reduce((best, p) => (Math.hypot(...sub(p, from)) > Math.hypot(...sub(best, from)) ? p : best));
  function ends(ball, cup, margin, part) {
    const V = ball.vertices, seen = patch(ball, cup, margin);
    if (seen.length < 3) return null;
    const from = mean(seen), along = unit(sub(mean(V), from));
    if (!along) return null;
    const reach = V.map(p => dot(sub(p, from), along));
    let lo = Infinity, hi = -Infinity;
    for (const s of reach) { if (s < lo) lo = s; if (s > hi) hi = s; }
    const flat = V.filter((p, i) => reach[i] - lo <= (hi - lo) * part).map(p => across(sub(p, from), along));
    return flat.length < 6 ? null : { from, along, lo, flat };
  }
  function tip(ball, cup, margin) {
    const end = ends(ball, cup, margin, END);
    if (!end) return null;
    const middle = mean(end.flat);
    let radius = 0;
    for (const p of end.flat) radius += Math.hypot(...sub(p, middle)) / end.flat.length;
    const centre = [0, 1, 2].map(i => end.from[i] + middle[i] + end.along[i] * (end.lo + radius));
    return radius > 0 && centre.every(Number.isFinite) ? { centre, radius } : null;
  }
  function round(ball, cup, axis, range, rough) {
    const to = unit(across(sub(mean(cup.vertices), rough.centre), axis));
    if (!to) return null;
    const side = cross(axis, to), V = ball.vertices, reach = rough.radius * HEAD, A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], rhs = [0, 0, 0];
    let far = -Infinity, rows = 0, lo = Infinity, hi = -Infinity;
    for (const p of V) far = Math.max(far, dot(p, to));
    const head = V.filter(p => far - dot(p, to) <= reach), more = V.filter(p => far - dot(p, to) <= reach * 1.5);
    if (head.length < 6) return null;
    for (let deg = Math.max(-ARC, range[0] - SWEEP); deg <= Math.min(ARC, range[1] + SWEEP); deg += FAN) {
      const m = SkeletonFitPose.axisMatrix(axis, deg), d = [m[0] * to[0] + m[1] * to[1] + m[2] * to[2], m[3] * to[0] + m[4] * to[1] + m[5] * to[2], m[6] * to[0] + m[7] * to[1] + m[8] * to[2]];
      let top = -Infinity, beyond = -Infinity;
      for (const p of head) top = Math.max(top, dot(p, d));
      for (const p of more) beyond = Math.max(beyond, dot(p, d));
      if (beyond > top + rough.radius * 0.02) continue;
      const row = [dot(d, to), dot(d, side), 1];
      for (let i = 0; i < 3; i++) { rhs[i] += row[i] * top; for (let j = 0; j < 3; j++) A[i][j] += row[i] * row[j]; }
      rows++;
    }
    const fit = rows >= 6 ? solve(A, rhs) : null;
    if (!fit || !(fit[2] > 0) || fit[2] > rough.radius * 2) return null;
    for (const p of head) { const s = dot(p, axis); if (s < lo) lo = s; if (s > hi) hi = s; }
    const centre = [0, 1, 2].map(i => to[i] * fit[0] + side[i] * fit[1] + axis[i] * (lo + hi) / 2);
    return Math.hypot(...sub(centre, rough.centre)) <= rough.radius ? { centre, radius: fit[2] } : null;
  }
  function wide(ball, cup, margin) {
    const end = ends(ball, cup, margin, WIDE);
    if (!end) return null;
    const middle = mean(end.flat), C = [0, 0, 0, 0, 0, 0];
    for (const p of end.flat) { const d = sub(p, middle); C[0] += d[0] * d[0]; C[1] += d[0] * d[1]; C[2] += d[0] * d[2]; C[3] += d[1] * d[1]; C[4] += d[1] * d[2]; C[5] += d[2] * d[2]; }
    let v = unit(cross(end.along, Math.abs(end.along[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]));
    for (let round = 0; round < 80 && v; round++) v = unit([C[0] * v[0] + C[1] * v[1] + C[2] * v[2], C[1] * v[0] + C[3] * v[1] + C[4] * v[2], C[2] * v[0] + C[4] * v[1] + C[5] * v[2]]);
    return v;
  }
  function seam(a, b, margin) {
    const pa = patch(a, b, margin), pb = patch(b, a, margin);
    if (pa.length < 3 || pb.length < 3) return null;
    const ma = mean(pa), mb = mean(pb);
    return { centre: [(ma[0] + mb[0]) / 2, (ma[1] + mb[1]) / 2, (ma[2] + mb[2]) / 2], radius: Math.max(Math.hypot(...sub(ma, mb)) / 2, margin * 0.25) };
  }
  function side(get, margin) {
    const out = {}, has = (...names) => names.every(get), range = part => { const l = PARTS[part].meta.limits; return [l.min[0], l.max[0]]; };
    const put = (part, found, bone, axis) => {
      if (found && found.radius > 0 && found.centre.every(Number.isFinite)) out[part] = { point: found.centre, bone, radius: found.radius, ...(axis && axis.every(Number.isFinite) ? { axis } : {}) };
    };
    if (has('Humerus', 'Scapula')) put('shoulder', centre([get('Humerus')], [get('Scapula')], margin), 'Humerus');
    if (has('Humerus', 'Ulna', 'Radius')) {
      const lateral = sub(mean(patch(get('Radius'), get('Humerus'), margin)), mean(patch(get('Ulna'), get('Humerus'), margin)));
      let axis = wide(get('Humerus'), get('Ulna'), margin);
      if (axis && dot(axis, lateral) > 0) axis = axis.map(v => -v);
      if (axis) put('elbow', centre([get('Humerus')], [get('Ulna'), get('Radius')], margin, axis, range('elbow')), 'Humerus', axis);
      const carpals = ['HandLuna', 'HandTriquetrum', 'HandScaphoid'].map(get).filter(Boolean);
      const head = tip(get('Radius'), get('Humerus'), margin), foot = carpals.length ? tip(get('Ulna'), join(carpals), margin) : null;
      if (head && foot) put('forearm', head, 'Radius', unit(sub(foot.centre, head.centre)));
    }
    if (has('HandScaphoid', 'HandLuna', 'HandTriquetrum', 'Radius', 'Ulna')) put('wrist', centre(['HandScaphoid', 'HandLuna', 'HandTriquetrum'].map(get), [get('Radius'), get('Ulna')], margin), 'HandScaphoid');
    if (has('Femur', 'Pelvis')) put('hip', centre([get('Femur')], [get('Pelvis')], margin), 'Femur');
    if (has('Femur', 'Tibia')) put('knee', centre([get('Femur')], [get('Tibia')], margin, PARTS.knee.meta.axis, range('knee')), 'Femur');
    if (has('Tal', 'Tibia', 'Fibula')) put('ankle', centre([get('Tal')], [get('Tibia'), get('Fibula')], margin), 'Tal');
    if (has('Tal', 'Nav', 'Cal')) {
      const head = centre([get('Tal')], [get('Nav')], margin);
      if (head) put('subtalar', head, 'Tal', unit(sub(head.centre, far(get('Cal'), head.centre))));
    }
    const digits = Object.entries(PARTS).filter(([, spec]) => spec.digit), at = {};
    for (const [part, { digit }] of digits) if (has(digit.ball, digit.cup)) at[part] = digit.saddle ? seam(get(digit.ball), get(digit.cup), margin) : tip(get(digit.ball), get(digit.cup), margin);
    const knuckle = (kind, k) => { const hit = digits.find(([, spec]) => spec.digit.kind === kind && spec.digit.k === k && spec.digit.ball.includes('Meta')); return hit ? at[hit[0]] : null; };
    const flat = (kind, base) => {
      const first = knuckle(kind, 2), last = knuckle(kind, 5), normal = first && last && base ? unit(cross(sub(first.centre, base), sub(last.centre, base))) : null;
      return normal ? normal.map(v => -v) : null;
    };
    const heel = get('Cal') && knuckle('Foot', 2) && knuckle('Foot', 5) ? far(get('Cal'), mean([knuckle('Foot', 2).centre, knuckle('Foot', 5).centre])) : null;
    const pad = { Hand: flat('Hand', out.wrist ? out.wrist.point : null), Foot: flat('Foot', heel) };
    for (const [part, spec] of digits) {
      const here = at[part], { kind, k, ball, cup } = spec.digit;
      if (!here) continue;
      const next = digits.find(([, other]) => other.up === part), along = unit(sub(next && at[next[0]] ? at[next[0]].centre : far(get(cup), here.centre), here.centre));
      const little = kind === 'Hand' && k === 1 ? knuckle('Hand', 5) : null, to = little && along ? unit(across(sub(little.centre, here.centre), along)) : pad[kind];
      const turns = spec.meta.type === 'hinge', axis = turns && along && to ? unit(cross(along, to)) : null, l = spec.meta.limits;
      const bend = turns ? 0 : [1, 2].reduce((best, i) => (l.max[i] - l.min[i] > l.max[best] - l.min[best] ? i : best), 0);
      const about = turns ? axis : [0, 1, 2].map(i => (i === bend ? 1 : 0));
      put(part, (!spec.digit.saddle && about && round(get(ball), get(cup), about, [l.min[bend], l.max[bend]], here)) || here, ball, axis);
    }
    return out;
  }
  function knobs(mesh, margin) {
    const found = [];
    for (const way of [1, -1]) {
      const half = mesh.vertices.filter(p => p[0] * way > 0).map(p => [p[0] * way, p[1], p[2]]);
      if (!half.length) return null;
      const top = half.reduce((best, p) => (p[1] - p[2] > best[1] - best[2] ? p : best)), reach = margin * KNOB;
      const cap = half.filter(p => Math.hypot(...sub(p, top)) <= reach), fit = sphereFit(cap);
      const round = fit && Math.hypot(...sub(fit.centre, top)) <= reach, c = round ? fit.centre : mean(cap);
      found.push({ centre: [c[0] * way, c[1], c[2]], radius: round ? fit.radius : reach * 0.5 });
    }
    const axis = unit(sub(found[0].centre, found[1].centre));
    return axis ? { point: mean([found[0].centre, found[1].centre]), bone: mesh.name, radius: (found[0].radius + found[1].radius) * 0.5, axis, width: Math.hypot(...sub(found[0].centre, found[1].centre)) } : null;
  }
  function standard(byName, height) {
    const margin = MARGIN * height, jaw = byName.get('Jaw'), hinge = jaw ? knobs(jaw, margin) : null;
    const out = SkeletonFitSpine.points(name => byName.get(name), (ball, cup) => centre([ball], [cup], margin));
    if (hinge) out.jaw = hinge;
    for (const flip of [false, true]) {
      const letter = flip ? 'R' : 'L', seen = new Map();
      const get = name => {
        if (!seen.has(name)) {
          const mesh = byName.get(`${name}_${letter}`);
          seen.set(name, mesh && flip ? { name: mesh.name, vertices: mesh.vertices.map(p => [-p[0], p[1], p[2]]), faces: (mesh.faces || []).map(f => [f[0], f[2], f[1]]) } : mesh);
        }
        return seen.get(name);
      };
      for (const [part, found] of Object.entries(side(get, margin))) {
        const p = found.point, a = found.axis;
        out[part + letter] = { point: flip ? [-p[0], p[1], p[2]] : p, bone: `${found.bone}_${letter}`, radius: found.radius, ...(a ? { axis: flip ? [a[0], -a[1], -a[2]] : a } : {}) };
      }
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
    const ids = Object.keys(found), ahead = ({ point, axis }) => [point[0] + axis[0] * REACH, point[1] + axis[1] * REACH, point[2] + axis[2] * REACH];
    const knob = ({ point, axis, width }) => [point[0] + axis[0] * width / 2, point[1] + axis[1] * width / 2, point[2] + axis[2] * width / 2];
    const moved = G.transformToFit({ objects: ids.map(id => ({ name: found[id].bone, vertices: found[id].axis ? [found[id].point, ahead(found[id]), ...(found[id].width ? [knob(found[id])] : [])] : [found[id].point] })) }, base, body.fit);
    ids.forEach((id, i) => {
      const [point, tipPoint, side] = moved[i].vertices, axis = tipPoint ? unit(sub(tipPoint, point)) : null;
      out[id] = { point, bone: found[id].bone, radius: found[id].radius * body.height / base.height, ...(axis ? { axis } : {}), ...(side ? { width: Math.hypot(...sub(side, point)) * 2 } : {}) };
    });
    return out;
  }
  function forBone(body, name) {
    const found = /^(Hand|Foot)(ProxP|MidP|DistP)(\d)(_[LR])$/.exec(name), cup = found && body.meshes.find(mesh => mesh.name === name);
    const part = found && Object.keys(PARTS).find(key => PARTS[key].digit && PARTS[key].digit.cup === found[1] + found[2] + found[3]), stock = part && body.stockBalls && body.stockBalls[part + found[4].slice(1)];
    if (stock) return { point: stock.point.slice(), bone: stock.bone, radius: stock.radius };
    for (let k = cup ? DIGIT.indexOf(found[2]) - 1 : -1; k >= 0; k--) {
      const ball = body.meshes.find(mesh => mesh.name === `${found[1]}${DIGIT[k]}${found[3]}${found[4]}`);
      if (!ball) continue;
      const hit = tip(ball, cup, MARGIN * body.height);
      return hit ? { point: hit.centre, bone: ball.name, radius: hit.radius } : null;
    }
    return null;
  }

  return { MARGIN, sphereFit, finder, facing, sphere, centre, tip, round, wide, seam, knobs, standard, forBody, forBone };
})();

if (typeof module !== 'undefined') module.exports = SkeletonFitBalls;
