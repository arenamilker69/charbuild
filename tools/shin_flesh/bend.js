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
  return (data, scene, ray, only, seen) => {
    let best = seen || { face: -1, t: 0, short: 0 };
    for (const n of only || faces.keys()) {
      const t = strike(data, n * 9, scene.mid, ray.dir, uv);
      if (t <= best.t) continue;
      const w = [1 - uv[0] - uv[1], uv[0], uv[1]], open = faces[n].reduce((sum, i, k) => sum + (loose[i] ? w[k] : 0), 0);
      best = { face: n, t, w, open, short: open < 0.05 ? 0 : Math.max(0, ray.size + gap * open - t) };
    }
    return best;
  };
}
function settle(scenes, where, faces, loose, kind, room, gap) {
  const look = probe(faces, loose, gap), around = loose.map(() => []), sq = x => x * x;
  faces.forEach((f, n) => f.forEach(i => around[i].push(n)));
  const state = scenes.map((scene, s) => { const data = pack(faces, i => where[s][kind[i]][i]); return { data, hits: scene.rays.map(ray => look(data, scene, ray)) }; });
  const attempt = (i, k) => {
    const mine = new Set(around[i]);
    let gain = 0;
    const next = scenes.map((scene, s) => {
      const data = pack(faces, j => where[s][j === i ? k : kind[j]][j], state[s].data.slice(), around[i]);
      const hits = scene.rays.map((ray, r) => { const old = state[s].hits[r], now = mine.has(old.face) ? look(data, scene, ray) : look(data, scene, ray, around[i], old); gain += sq(now.short) - sq(old.short); return now; });
      return { data, hits };
    });
    return { gain, next };
  };
  let moves = 0;
  for (let sweep = 0; sweep < 6; sweep++) {
    let changed = false;
    for (let i = 0; i < loose.length; i++) {
      if (!loose[i] || !around[i].some(n => state.some(st => st.hits.some(h => h.face === n && h.short > 0)))) continue;
      let best = null;
      for (let k = 0; k < room.length; k++) {
        if (k === kind[i] || room[k] < 1) continue;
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
  return { moves, left: Math.sqrt(state.reduce((sum, st) => sum + st.hits.reduce((x, h) => x + sq(h.short), 0), 0)), worst: Math.max(...state.map(st => Math.max(...st.hits.map(h => h.short)))) };
}
function hold(env, F, centre, scenes, pts, faces, loose, gap, most) {
  const look = probe(faces, loose, gap), start = pts.map(q => q.c);
  for (let pass = 0; pass < 200; pass++) {
    const where = place(env, F, scenes, pts, [null]), need = new Map();
    let worst = 0;
    scenes.forEach((scene, s) => {
      const data = pack(faces, i => where[s][0][i]);
      for (const ray of scene.rays) {
        const hit = look(data, scene, ray);
        if (hit.short <= 1e-6) continue;
        const share = faces[hit.face].map((i, k) => (loose[i] ? hit.w[k] : 0)), all = share.reduce((sum, w) => sum + w * w, 0);
        if (process.env.SHOW && pass === 0 && hit.short > 0.003) console.log('   short', (hit.short * 1000).toFixed(1), 'scene', s, 'vertex', F.to(R.add(scene.mid, R.mul(ray.dir, ray.size))).map(x => (x * 1000).toFixed(0)).join(','), 'open', hit.open.toFixed(2), 'face', faces[hit.face].map(i => pts[i].bone.replace('_R', '') + '(' + pts[i].c.map(x => (x * 1000).toFixed(0)).join(',') + ')' + (loose[i] ? '' : '*')).join(' '));
        worst = Math.max(worst, hit.short);
        faces[hit.face].forEach((i, k) => { if (share[k] > 0) need.set(i, Math.max(need.get(i) || 0, hit.short * share[k] / all)); });
      }
    });
    if (!need.size || (process.env.SHOW && pass > 40)) return { passes: pass, lifted: pts.map((q, i) => far(q.c, start[i])) };
    for (const [i, push] of need) {
      const room = most - far(pts[i].c, start[i]);
      if (room <= 0 && process.env.SHOW) { console.log('   stuck', pts[i].bone, pts[i].c.map(x => (x * 1000).toFixed(0)).join(','), 'push', (push * 1000).toFixed(1)); continue; }
      if (room <= 0) throw new Error(`The ankle does not clear the bones: a point would have to move more than ${(most * 1000).toFixed(0)} mm.`);
      pts[i].c = R.add(pts[i].c, R.mul(R.unit(R.sub(pts[i].c, centre)), Math.min(push, worst, room)));
    }
  }
  throw new Error('The ankle does not clear the bones.');
}
module.exports = { stage, place, settle, hold };
