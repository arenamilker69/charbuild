'use strict';
const R = require('./rings');
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

function pack(faces, at, into, only) {
  const data = into || new Float64Array(faces.length * 9);
  for (const n of only || faces.keys()) {
    const a = at(faces[n][0]), b = at(faces[n][1]), c = at(faces[n][2]);
    data.set([a[0], a[1], a[2], b[0] - a[0], b[1] - a[1], b[2] - a[2], c[0] - a[0], c[1] - a[1], c[2] - a[2]], n * 9);
  }
  return data;
}
function strike(data, j, o, d, uv) {
  const e1x = data[j + 3], e1y = data[j + 4], e1z = data[j + 5], e2x = data[j + 6], e2y = data[j + 7], e2z = data[j + 8];
  const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x, det = e1x * px + e1y * py + e1z * pz;
  if (det > -1e-18 && det < 1e-18) return 0;
  const inv = 1 / det, tx = o[0] - data[j], ty = o[1] - data[j + 1], tz = o[2] - data[j + 2], u = (tx * px + ty * py + tz * pz) * inv;
  if (u < 0 || u > 1) return 0;
  const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (d[0] * qx + d[1] * qy + d[2] * qz) * inv;
  if (v < 0 || u + v > 1) return 0;
  const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
  if (t <= 0) return 0;
  uv[0] = u; uv[1] = v;
  return t;
}
function stage(env, F, centre, home, bones, poses) {
  const scenes = [null, ...poses].map(set => {
    const at = env.pose(set), mid = at(F.from(centre), home);
    const rays = bones.flatMap(b => env.bonePosed(b.name).filter((_, i) => b.keep[i]).map(v => { const size = far(v, mid); return { dir: R.mul(R.sub(v, mid), 1 / (size || 1)), size }; }));
    return { set, mid, rays };
  });
  env.pose(null);
  return scenes;
}
function rigs(env, F, scenes, bones) {
  const out = scenes.map(scene => {
    const at = env.pose(scene.set);
    return new Map(bones.map(bone => {
      const o = at(F.from([0, 0, 0]), bone), axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(e => R.sub(at(F.from(e), bone), o));
      return [bone, c => [0, 1, 2].map(i => o[i] + c[0] * axes[0][i] + c[1] * axes[1][i] + c[2] * axes[2][i])];
    }));
  });
  env.pose(null);
  return out;
}
function place(env, F, scenes, pts, bones) {
  const out = scenes.map(scene => { const at = env.pose(scene.set); return bones.map(bone => pts.map(q => at(F.from(q.c), bone || q.bone))); });
  env.pose(null);
  return out;
}
function probe(faces, loose, gap) {
  const uv = [0, 0];
  const hits = (data, scene, ray, only, kept) => {
    const out = kept || [];
    for (const n of only || faces.keys()) {
      const t = strike(data, n * 9, scene.mid, ray.dir, uv);
      if (t > 0) out.push({ face: n, t, w: [1 - uv[0] - uv[1], uv[0], uv[1]] });
    }
    return out;
  };
  const judge = (list, ray) => {
    let over = 0, next = null, last = null;
    for (const h of list) {
      if (h.t > ray.size) { over++; if (!next || h.t < next.t) next = h; } else if (!last || h.t > last.t) last = h;
    }
    const hit = over % 2 ? next : last;
    if (!hit) return { short: 0 };
    const open = faces[hit.face].reduce((sum, i, k) => sum + (loose[i] ? hit.w[k] : 0), 0);
    return { hit, short: open < 0.05 ? 0 : Math.max(0, ray.size + gap * open - hit.t) };
  };
  return { hits, judge };
}
function seams(faces) {
  const seen = new Map(), out = [];
  faces.forEach((f, n) => f.forEach((a, j) => {
    const b = f[(j + 1) % 3], k = Math.min(a, b) + ',' + Math.max(a, b), mate = seen.get(k);
    if (!mate) seen.set(k, { n, a });
    else out.push([mate.n, n, mate.a === a ? -1 : 1]);
  }));
  return out;
}
function turn(data, [m, n, sign]) {
  const i = m * 9, j = n * 9;
  const ax = data[i + 4] * data[i + 8] - data[i + 5] * data[i + 7], ay = data[i + 5] * data[i + 6] - data[i + 3] * data[i + 8], az = data[i + 3] * data[i + 7] - data[i + 4] * data[i + 6];
  const bx = data[j + 4] * data[j + 8] - data[j + 5] * data[j + 7], by = data[j + 5] * data[j + 6] - data[j + 3] * data[j + 8], bz = data[j + 3] * data[j + 7] - data[j + 4] * data[j + 6];
  const size = Math.hypot(ax, ay, az) * Math.hypot(bx, by, bz);
  return size ? Math.acos(Math.max(-1, Math.min(1, sign * (ax * bx + ay * by + az * bz) / size))) * 180 / Math.PI : 0;
}
function ease(faces, rest, mid, locked, cost, start) {
  const sides = t => [[t[0], t[1]], [t[1], t[2]], [t[2], t[0]]], key = (a, b) => Math.min(a, b) + ',' + Math.max(a, b);
  const faced = t => { const [a, b, c] = t.map(i => R.sub(rest[i], mid)); return R.dot(a, R.cross(b, c)); };
  let now = start === undefined ? cost(faces) : start, flips = 0;
  for (;;) {
    const linked = new Map(), across = new Map();
    const tie = (a, b) => { if (!linked.has(a)) linked.set(a, new Set()); linked.get(a).add(b); };
    faces.forEach((t, n) => sides(t).forEach(([a, b], k) => { tie(a, b); tie(b, a); const list = across.get(key(a, b)) || []; list.push({ n, a, b, c: t[(k + 2) % 3] }); across.set(key(a, b), list); }));
    let best = null;
    for (const pair of across.values()) {
      if (pair.length !== 2) continue;
      const { n, a, b, c } = pair[0], m = pair[1].n, d = pair[1].c;
      if (locked(a, b) || linked.get(c).has(d)) continue;
      if ([...linked.get(c)].some(x => x !== a && x !== b && linked.get(d).has(x))) continue;
      const made = [[a, d, c], [d, b, c]];
      if (made.some(t => faced(t) <= 1e-12)) continue;
      const next = faces.map((t, i) => (i === n ? made[0] : i === m ? made[1] : t)), value = cost(next);
      if (value < now - 1e-9 && (!best || value < best.value)) best = { next, value };
    }
    if (!best) return { faces, flips, cost: now };
    faces = best.next; now = best.value; flips++;
  }
}
function stray(faces) {
  const linked = new Map(), have = new Set(faces.map(t => t.slice().sort((x, y) => x - y).join())), out = [];
  const tie = (a, b) => { if (!linked.has(a)) linked.set(a, new Set()); linked.get(a).add(b); };
  for (const t of faces) for (let k = 0; k < 3; k++) { tie(t[k], t[(k + 1) % 3]); tie(t[(k + 1) % 3], t[k]); }
  for (const [a, set] of linked) for (const b of set) for (const c of set) if (a < b && b < c && linked.get(b).has(c) && !have.has([a, b, c].join())) out.push([a, b, c]);
  return out;
}
function folds(where, faces) {
  const joins = seams(faces);
  return where.map(at => { const data = pack(faces, i => at[i]); return joins.map(j => ({ turn: turn(data, j), ends: faces[j[0]].filter(i => faces[j[1]].includes(i)) })).sort((x, y) => y.turn - x.turn); });
}
function hold(env, F, centre, scenes, pts, faces, loose, gap, most) {
  const look = probe(faces, loose, gap), start = pts.map(q => q.c);
  for (let pass = 0; pass < 200; pass++) {
    const where = place(env, F, scenes, pts, [null]), need = new Map();
    let worst = 0;
    scenes.forEach((scene, s) => {
      const data = pack(faces, i => where[s][0][i]);
      for (const ray of scene.rays) {
        const { hit, short } = look.judge(look.hits(data, scene, ray), ray);
        if (short <= 1e-6) continue;
        const share = faces[hit.face].map((i, k) => (loose[i] ? hit.w[k] : 0)), all = share.reduce((sum, w) => sum + w * w, 0);
        worst = Math.max(worst, short);
        faces[hit.face].forEach((i, k) => { if (share[k] > 0) need.set(i, Math.max(need.get(i) || 0, short * share[k] / all)); });
      }
    });
    if (!need.size) return { passes: pass, lifted: pts.map((q, i) => far(q.c, start[i])) };
    for (const [i, push] of need) {
      const room = most - far(pts[i].c, start[i]);
      if (room <= 0) throw new Error(`The ankle does not clear the bones: a point would have to move more than ${(most * 1000).toFixed(0)} mm.`);
      pts[i].c = R.add(pts[i].c, R.mul(R.unit(R.sub(pts[i].c, centre)), Math.min(push, worst, room)));
    }
  }
  throw new Error('The ankle does not clear the bones.');
}
module.exports = { pack, seams, turn, probe, stage, place, rigs, ease, stray, folds, hold };
