'use strict';
const R = require('../shin_flesh/rings');
const A = require('../shin_flesh/ankle');
const K = require('../shin_flesh/bend');
const { hull } = require('../foot_flesh/join');
const rad = x => x * Math.PI / 180;
const flat = { from: c => c, to: p => p };
const aim = (turn, drop) => [Math.sin(rad(turn)) * Math.cos(rad(drop)), -Math.sin(rad(drop)), Math.cos(rad(turn)) * Math.cos(rad(drop))];
const sides = t => [[t[0], t[1]], [t[1], t[2]], [t[2], t[0]]];

function wrap(centre, rims, marks, name) {
  const pts = [...rims.flat(), ...marks], sizes = rims.map(rim => rim.length), tris = A.mesh(centre, pts);
  if (!A.whole(tris, sizes)) throw new Error(`The ${name} skin does not keep its rims.`);
  const rim = i => { let from = 0; for (let k = 0; k < sizes.length; k++) { if (i < from + sizes[k]) return k; from += sizes[k]; } return -1; };
  const out = t => { const [a, b, c] = t.map(i => pts[i].c); return R.dot(R.cross(R.sub(b, a), R.sub(c, a)), R.sub(a, centre)) < 0 ? [t[0], t[2], t[1]] : t; };
  return { pts, rim, faces: tris.map(f => out(f.t)).filter(t => rim(t[0]) < 0 || t.some(i => rim(i) !== rim(t[0]))) };
}
function need(sheet, pairs) {
  for (const [p, q] of pairs) {
    const a = sheet.pts.indexOf(p), b = sheet.pts.indexOf(q);
    if (sheet.faces.some(t => t.includes(a) && t.includes(b))) continue;
    const turn = (t, i) => { const k = t.indexOf(i); return [t[k], t[(k + 1) % 3], t[(k + 2) % 3]]; };
    const one = sheet.faces.findIndex(t => t.includes(a) && sheet.faces.some(u => u.includes(b) && turn(t, a)[1] === turn(u, b)[2] && turn(t, a)[2] === turn(u, b)[1]));
    if (one < 0) throw new Error(`The skin cannot link "${p.name}" and "${q.name}".`);
    const [, x, y] = turn(sheet.faces[one], a), two = sheet.faces.findIndex(u => u.includes(b) && turn(u, b)[2] === x && turn(u, b)[1] === y);
    sheet.faces[one] = [a, x, b];
    sheet.faces[two] = [a, b, y];
  }
  return sheet;
}
function outward(pts, faces, centre) {
  return faces.map(t => { const [a, b, c] = t.map(i => pts[i].c); return R.dot(R.cross(R.sub(b, a), R.sub(c, a)), R.sub(a, centre)) < 0 ? [t[0], t[2], t[1]] : t; });
}
function stage(env, centre, home, bones, poses, more) {
  const hard = bones.map(b => ({ name: b.name, bone: env.named(b.name), keep: env.bone(b.name).map(b.keep) }));
  const scenes = [null, ...poses].map(set => {
    const at = env.pose(set), mid = at(centre, home), ray = (v, bone) => { const size = A.far(v, mid); return { dir: R.mul(R.sub(v, mid), 1 / (size || 1)), size, bone }; };
    const rays = hard.flatMap(b => env.bonePosed(b.name).filter((_, i) => b.keep[i]).map(v => ray(v, b.bone)));
    return { set, mid, rays: [...rays, ...(more || []).map(q => ray(at(q.c, q.bone), q.bone))] };
  });
  env.pose(null);
  return scenes;
}
function judge(data, faces, list, ray, loose, gap) {
  let layers = 1, last = null, next = null;
  for (const h of list.sort((a, b) => a.t - b.t)) {
    const j = h.face * 9, nx = data[j + 4] * data[j + 8] - data[j + 5] * data[j + 7], ny = data[j + 5] * data[j + 6] - data[j + 3] * data[j + 8], nz = data[j + 3] * data[j + 7] - data[j + 4] * data[j + 6];
    const leaves = nx * ray.dir[0] + ny * ray.dir[1] + nz * ray.dir[2] > 0;
    if (h.t <= ray.size) { layers += leaves ? -1 : 1; if (leaves) last = h; } else if (!next) next = leaves ? h : { t: Infinity };
  }
  const hit = layers < 1 ? last : layers === 1 && next && next.face !== undefined ? next : null;
  if (!hit) return { short: 0 };
  const open = faces[hit.face].reduce((sum, i, k) => sum + (loose[i] ? hit.w[k] : 0), 0);
  return { hit, short: open < 0.05 ? 0 : Math.max(0, ray.size + gap * open - hit.t) };
}
function best(data, faces, look, scene, ray, loose, gap, seen) {
  let least = null;
  for (const only of seen ? seen(ray.bone) : [undefined]) {
    const got = judge(data, faces, look.hits(data, scene, ray, only), ray, loose, gap);
    if (!least || got.short < least.short) least = got;
  }
  return least;
}
function settle(env, centre, scenes, pts, faces, gap, most, name, seen) {
  const loose = pts.map(q => Boolean(q.loose)), look = K.probe(faces, loose, gap), start = pts.map(q => q.c);
  for (let pass = 0; pass < 300; pass++) {
    const where = K.place(env, flat, scenes, pts, [null]), need = new Map();
    let worst = 0;
    scenes.forEach((scene, s) => {
      const data = K.pack(faces, i => where[s][0][i]);
      for (const ray of scene.rays) {
        const { hit, short } = best(data, faces, look, scene, ray, loose, gap, seen);
        if (short <= 1e-6) continue;
        const share = faces[hit.face].map((i, k) => (loose[i] && (pts[i].still || pts[i].bone === ray.bone) ? hit.w[k] : 0)), all = share.reduce((sum, w) => sum + w * w, 0);
        if (all < 0.01) continue;
        worst = Math.max(worst, short);
        faces[hit.face].forEach((i, k) => { if (share[k] > 0) need.set(i, Math.max(need.get(i) || 0, short * share[k] / all)); });
      }
    });
    if (!need.size) return { passes: pass, lifted: pts.map((q, i) => A.far(q.c, start[i])) };
    for (const [i, push] of need) {
      const room = most - A.far(pts[i].c, start[i]);
      if (room <= 0) throw new Error(`The ${name} does not clear the bones: "${pts[i].name || i}" would have to move more than ${(most * 1000).toFixed(0)} mm.`);
      pts[i].c = R.add(pts[i].c, R.mul(pts[i].lift || R.unit(R.sub(pts[i].c, centre)), Math.min(push, worst, room)));
    }
  }
  throw new Error(`The ${name} does not clear the bones.`);
}
function bare(env, scenes, pts, faces, gap, seen) {
  const all = pts.map(() => true), look = K.probe(faces, all, gap), where = K.place(env, flat, scenes, pts, [null]);
  return scenes.map((scene, s) => {
    const data = K.pack(faces, i => where[s][0][i]);
    let worst = 0, count = 0, face = null;
    for (const ray of scene.rays) { const { hit, short } = best(data, faces, look, scene, ray, all, gap, seen); if (short > 1e-6) { count++; if (short > worst) { worst = short; face = faces[hit.face]; } } }
    return { count, worst, face };
  });
}
function border(sheet, home) {
  const edges = new Map(), mine = sheet.pts.map(home);
  for (const t of sheet.faces) {
    const whole = t.every(i => mine[i]);
    for (const [a, b] of sides(t)) if (mine[a] && mine[b]) { const k = Math.min(a, b) + ',' + Math.max(a, b), e = edges.get(k) || { a, b, own: 0, mixed: 0 }; if (whole) e.own++; else e.mixed++; edges.set(k, e); }
  }
  const next = new Map(), tie = (a, b) => { if (!next.has(a)) next.set(a, []); next.get(a).push(b); };
  for (const e of edges.values()) if (e.mixed === 1 && e.own <= 1) { tie(e.a, e.b); tie(e.b, e.a); }
  if (!next.size || [...next.values()].some(list => list.length !== 2)) throw new Error('The skin has no clean border between two bones.');
  const first = next.keys().next().value, loop = [first];
  for (let before = -1, at = first; ;) { const to = next.get(at).find(i => i !== before); if (to === first) break; loop.push(to); before = at; at = to; if (loop.length > next.size) throw new Error('The border between two bones is not one loop.'); }
  if (loop.length !== next.size) throw new Error('The border between two bones is not one loop.');
  return loop.map(i => sheet.pts[i]);
}
function cap(loop, marks, axis, name) {
  const pts = [...loop, ...marks], up = R.unit(axis), u = R.unit(R.cross(up, Math.abs(up[0]) < 0.9 ? [1, 0, 0] : [0, 0, 1])), v = R.cross(up, u);
  const mid = [0, 1, 2].map(k => pts.reduce((sum, q) => sum + q.c[k], 0) / pts.length), flatten = q => [R.dot(R.sub(q.c, mid), u) * 10, R.dot(R.sub(q.c, mid), v) * 10], P2 = pts.map(flatten);
  const within = p => { let odd = false; for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) { const a = P2[i], b = P2[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < a[0] + (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1])) odd = !odd; } return odd; };
  const faces = hull(P2.map(p => ({ p: [p[0], p[1], p[0] * p[0] + p[1] * p[1]] }))).tris.filter(f => f.n[2] < -1e-9).map(f => f.t).filter(t => within([0, 1].map(k => (P2[t[0]][k] + P2[t[1]][k] + P2[t[2]][k]) / 3)));
  const have = new Set(faces.flatMap(t => sides(t).map(([a, b]) => Math.min(a, b) + ',' + Math.max(a, b))));
  if (loop.some((_, i) => !have.has(Math.min(i, (i + 1) % loop.length) + ',' + Math.max(i, (i + 1) % loop.length)))) throw new Error(`The ${name} does not close its rim.`);
  const out = t => { const [a, b, c] = t.map(i => pts[i].c); return R.dot(R.cross(R.sub(b, a), R.sub(c, a)), up) < 0 ? [t[0], t[2], t[1]] : t; };
  return { pts, faces: faces.map(out) };
}
function fan(loop, mark, axis, open) {
  const pts = [...loop, mark], n = loop.length, up = R.unit(axis);
  const out = t => { const [a, b, c] = t.map(i => pts[i].c); return R.dot(R.cross(R.sub(b, a), R.sub(c, a)), up) < 0 ? [t[0], t[2], t[1]] : t; };
  return { pts, faces: loop.slice(open ? 1 : 0).map((_, i) => out([i, (i + 1) % n, n])) };
}
function ridge(loop, pair, axis) {
  const pts = [...loop, ...pair], n = loop.length, up = R.unit(axis), mid = i => R.mul(R.add(loop[i].c, loop[(i + 1) % n].c), 0.5);
  const side = loop.map((_, i) => (A.far(mid(i), pair[0].c) <= A.far(mid(i), pair[1].c) ? 0 : 1)), faces = loop.map((_, i) => [i, (i + 1) % n, n + side[i]]);
  loop.forEach((_, i) => { if (side[(i + n - 1) % n] !== side[i]) faces.push([i, n, n + 1]); });
  if (faces.length !== n + 2) throw new Error('The two inner marks do not share the rim.');
  const out = t => { const [a, b, c] = t.map(i => pts[i].c); return R.dot(R.cross(R.sub(b, a), R.sub(c, a)), up) < 0 ? [t[0], t[2], t[1]] : t; };
  return { pts, faces: faces.map(out) };
}
function layers(sheets) {
  const pts = [...new Set(sheets.flatMap(sheet => sheet.pts))], at = new Map(pts.map((q, i) => [q, i])), found = new Map();
  sheets.forEach((sheet, n) => sheet.faces.forEach(t => {
    const face = t.map(i => at.get(sheet.pts[i])), key = face.slice().sort((a, b) => a - b).join();
    if (found.has(key)) found.get(key).on.push(n); else found.set(key, { face, on: [n] });
  }));
  const all = [...found.values()], faces = all.map(f => f.face);
  return { pts, faces, only: sheets.map((_, n) => all.map((f, i) => (f.on.includes(n) ? i : -1)).filter(i => i >= 0)) };
}
function folds(env, scenes, pts, faces) {
  return K.folds(K.place(env, flat, scenes, pts, [null]).map(scene => scene[0]), faces);
}
function cliques(edges) {
  const near = new Map(), out = [];
  const tie = (a, b) => { if (!near.has(a)) near.set(a, new Set()); near.get(a).add(b); };
  for (const [a, b] of edges) { tie(a, b); tie(b, a); }
  for (const [a, b] of edges) { const lo = Math.min(a, b), hi = Math.max(a, b); for (const c of near.get(lo)) if (c > hi && near.get(hi).has(c)) out.push([lo, hi, c]); }
  return out;
}
module.exports = { flat, aim, sides, wrap, need, outward, stage, settle, bare, border, cap, fan, ridge, layers, folds, cliques };
