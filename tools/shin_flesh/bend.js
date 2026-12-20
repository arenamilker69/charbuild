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
    const rays = bones.flatMap(b => env.bonePosed(b.name).filter((_, i) => b.keep[i])).map(v => { const size = far(v, mid); return { dir: R.mul(R.sub(v, mid), 1 / (size || 1)), size }; });
    return { set, mid, rays };
  });
  env.pose(null);
  return scenes;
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
function settle(scenes, where, faces, loose, kind, room, allow, gap, fold) {
  const look = probe(faces, loose, gap), around = loose.map(() => []), sq = x => x * x;
  faces.forEach((f, n) => f.forEach(i => around[i].push(n)));
  const joins = seams(faces), beside = loose.map((_, i) => joins.filter(j => around[i].includes(j[0]) || around[i].includes(j[1])));
  const crease = (data, list) => list.reduce((sum, j) => sum + sq(Math.max(0, turn(data, j) - fold[0]) * fold[1]), 0);
  const state = scenes.map((scene, s) => {
    const data = pack(faces, i => where[s][kind[i]][i]), hits = scene.rays.map(ray => look.hits(data, scene, ray));
    return { data, hits, short: hits.map((list, r) => look.judge(list, scene.rays[r]).short) };
  });
  const attempt = (i, k) => {
    const mine = new Set(around[i]);
    let gain = 0;
    const next = scenes.map((scene, s) => {
      const data = pack(faces, j => where[s][j === i ? k : kind[j]][j], state[s].data.slice(), around[i]), short = state[s].short.slice();
      const hits = scene.rays.map((ray, r) => {
        const list = look.hits(data, scene, ray, around[i], state[s].hits[r].filter(h => !mine.has(h.face)));
        short[r] = look.judge(list, ray).short;
        gain += sq(short[r]) - sq(state[s].short[r]);
        return list;
      });
      gain += crease(data, beside[i]) - crease(state[s].data, beside[i]);
      return { data, hits, short };
    });
    return { gain, next };
  };
  let moves = 0;
  for (let sweep = 0; sweep < 6; sweep++) {
    let changed = false;
    const bare = new Set();
    state.forEach((st, s) => st.short.forEach((x, r) => { if (x > 0) for (const h of st.hits[r]) bare.add(h.face); }));
    for (const st of state) for (const j of joins) if (turn(st.data, j) > fold[0]) { bare.add(j[0]); bare.add(j[1]); }
    for (let i = 0; i < loose.length; i++) {
      if (!loose[i] || !around[i].some(n => bare.has(n))) continue;
      let best = null;
      for (let k = 0; k < room.length; k++) {
        if (k === kind[i] || room[k] < 1 || !allow(i, k)) continue;
        const got = attempt(i, k);
        if (got.gain < -1e-10 && (!best || got.gain < best.gain)) best = Object.assign(got, { k });
      }
      if (!best) continue;
      room[kind[i]]++; room[best.k]--; kind[i] = best.k;
      best.next.forEach((st, s) => { state[s] = st; });
      changed = true; moves++;
    }
    if (!changed) break;
  }
  return { moves, worst: Math.max(...state.map(st => Math.max(...st.short))), folds: state.map(st => Math.max(...joins.map(j => turn(st.data, j)))) };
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
module.exports = { stage, place, settle, hold };
