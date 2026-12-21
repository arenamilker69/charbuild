'use strict';
const R = require('./rings');
const S = require('./solid');
const K = require('./bend');
const FAR = 0.25;
const mm = x => x / 1000, rad = x => x * Math.PI / 180;
const aim = ([turn, drop]) => [Math.sin(rad(turn)) * Math.cos(rad(drop)), -Math.sin(rad(drop)), Math.cos(rad(turn)) * Math.cos(rad(drop))];
const angles = dir => [Math.atan2(dir[0], dir[2]) * 180 / Math.PI, -Math.asin(Math.max(-1, Math.min(1, dir[1]))) * 180 / Math.PI];

function rays(n) {
  const out = [], turn = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + 0.5) / n, r = Math.sqrt(1 - y * y); out.push([r * Math.cos(turn * i), y, r * Math.sin(turn * i)]); }
  return out;
}
function sample(target, centre, n, inside) {
  const out = [];
  for (const dir of rays(n)) {
    const r = S.reach(target.at, centre, dir, FAR, target.cell / 2);
    if (r > 0 && r < FAR && inside(R.add(centre, R.mul(dir, r)))) out.push({ dir, r });
  }
  return out;
}
function plane(a, b, c) {
  const n = R.cross(R.sub(b, a), R.sub(c, a));
  return { a, n, size: Math.hypot(...n) || 1, edges: [R.cross(a, b), R.cross(b, c), R.cross(c, a)] };
}
function cross(planes, dir) {
  for (const f of planes) {
    if (f.edges[0][0] * dir[0] + f.edges[0][1] * dir[1] + f.edges[0][2] * dir[2] < -1e-12) continue;
    if (f.edges[1][0] * dir[0] + f.edges[1][1] * dir[1] + f.edges[1][2] * dir[2] < -1e-12) continue;
    if (f.edges[2][0] * dir[0] + f.edges[2][1] * dir[1] + f.edges[2][2] * dir[2] < -1e-12) continue;
    const slope = R.dot(f.n, dir), r = R.dot(f.n, f.a) / slope;
    if (r > 0 && Number.isFinite(r)) return { r, tilt: Math.abs(slope) / f.size };
  }
  return null;
}
function home(mark, centre, verts) {
  if (!mark.tip) return mark.at;
  const tip = verts(mark.bone).reduce((a, b) => (R.dot(b, mark.tip) > R.dot(a, mark.tip) ? b : a));
  return angles(R.unit(R.sub(tip, centre)));
}
function tune(job) {
  const { centre, target, fixed, marks, scenes, rig, faces: first, locked, inside, spec } = job;
  const want = sample(target, centre, spec.rays, inside), weight = scenes.map((_, s) => (s ? 1 : spec.rest));
  const spot = st => { const dir = aim(st.at), r = S.reach(target.at, centre, dir, FAR, target.cell / 2); return r > 0 && r < FAR ? R.add(centre, R.mul(dir, r + mm(st.out))) : null; };
  const state = marks.map(m => ({ at: m.home.slice(), out: m.out || 0 }));
  const pts = [...fixed.map(q => ({ c: q.c, bone: q.bone })), ...marks.map((m, i) => ({ c: spot(state[i]), bone: m.bone }))];
  marks.forEach((m, i) => { if (!pts[fixed.length + i].c) throw new Error(`The mark "${m.name}" misses the target form.`); });
  const loose = pts.map((_, i) => i >= fixed.length), gap = mm(spec.clear);
  let faces = first, watch = null;
  const posed = () => scenes.map((_, s) => pts.map(q => rig[s].get(q.bone)(q.c)));
  const parts = (list, at) => {
    const joins = K.seams(list), look = K.probe(list, loose, gap);
    let fold = 0, bare = 0, off = 0, hit = 0, tip = 0;
    at.forEach((where, s) => {
      const data = K.pack(list, i => where[i]), spread = pts.map(() => 0);
      for (const j of joins) fold += weight[s] * (K.turn(data, j) / spec.soft) ** spec.power;
      for (const ray of watch[s]) bare += (look.judge(look.hits(data, scenes[s], ray), ray).short / mm(1)) ** 2;
      for (const t of list) for (let k = 0; k < 3; k++) {
        if (!loose[t[k]]) continue;
        const o = where[t[k]], a = R.unit(R.sub(where[t[(k + 1) % 3]], o)), b = R.unit(R.sub(where[t[(k + 2) % 3]], o));
        spread[t[k]] += Math.acos(Math.max(-1, Math.min(1, R.dot(a, b)))) * 180 / Math.PI;
      }
      spread.forEach((sum, i) => { if (loose[i]) tip += weight[s] * ((360 - sum) / spec.sharp) ** 2; });
    });
    const planes = list.map(t => plane(...t.map(i => R.sub(pts[i].c, centre))));
    for (const w of want) { const got = cross(planes, w.dir); if (got) { off += ((w.r - got.r) * got.tilt / mm(spec.near)) ** 2; hit++; } }
    return { fold, tip, bare, off: off / (hit || 1) };
  };
  const cost = list => { const p = parts(list, posed()); return p.fold + p.tip + spec.cover * p.bare + spec.form * p.off; };
  const select = () => {
    const at = posed(), look = K.probe(faces, loose, gap);
    watch = scenes.map((scene, s) => {
      const data = K.pack(faces, i => at[s][i]);
      return scene.rays.filter(ray => { const { hit } = look.judge(look.hits(data, scene, ray), ray); return hit && hit.t - ray.size < mm(spec.watch); });
    });
  };
  const sound = i => faces.every(t => !t.includes(i) || R.dot(R.sub(pts[t[0]].c, centre), R.cross(R.sub(pts[t[1]].c, centre), R.sub(pts[t[2]].c, centre))) > 1e-12);
  const moves = step => [[step, 0, 0], [-step, 0, 0], [0, step, 0], [0, -step, 0], [0, 0, 1], [0, 0, -1]];
  let rounds = 0, turned = 0;
  select();
  let now = cost(faces);
  for (const step of spec.steps) {
    for (let round = 0; round < spec.rounds; round++) {
      let better = false;
      marks.forEach((m, k) => {
        const i = fixed.length + k, st = state[k];
        for (const [turn, drop, out] of moves(step)) {
          const next = { at: [st.at[0] + turn / Math.max(0.2, Math.cos(rad(st.at[1]))), st.at[1] + drop], out: st.out + out };
          if (next.out < spec.out[0] || next.out > spec.out[1] || Math.abs(next.at[1]) > 88) continue;
          if (R.dot(aim(next.at), aim(m.home)) < Math.cos(rad(m.roam === undefined ? spec.roam : m.roam))) continue;
          const c = spot(next), keep = pts[i].c;
          if (!c || !inside(c)) continue;
          pts[i].c = c;
          const value = sound(i) ? cost(faces) : Infinity;
          if (value < now - 1e-9) { now = value; st.at = next.at; st.out = next.out; better = true; } else pts[i].c = keep;
        }
      });
      const eased = K.ease(faces, pts.map(q => q.c), centre, locked, cost, now);
      if (eased.flips) { faces = eased.faces; now = eased.cost; turned += eased.flips; better = true; }
      rounds++;
      select();
      now = cost(faces);
      if (!better) break;
    }
  }
  const last = parts(faces, posed());
  return { pts: pts.map(q => q.c), faces, state, rounds, turned, cost: now, parts: last, watched: watch.reduce((sum, list) => sum + list.length, 0), samples: want.length };
}
module.exports = { tune, home, aim };
