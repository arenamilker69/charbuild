'use strict';
const { PALM, chains, sub, add, dot, cross, unit, mean } = require('./chain');
const MM = 0.001;
const clamp = (x, low, high) => Math.min(high, Math.max(low, x));
function at(xs, ys, x) {
  if (x <= xs[0]) return ys[0];
  for (let i = 1; i < xs.length; i++) if (x <= xs[i]) return ys[i - 1] + (ys[i] - ys[i - 1]) * (x - xs[i - 1]) / (xs[i] - xs[i - 1]);
  return ys[ys.length - 1];
}
const grid = (us, vs, rows, u, v) => at(us, rows.map(row => at(vs, row, v)), u);
function reach(verts, seg, dir) {
  const ends = [-Infinity, -Infinity];
  for (const v of verts) {
    const q = sub(v, seg.from), t = dot(q, seg.axis), x = dot(q, dir);
    if (t < seg.length / 3) ends[0] = Math.max(ends[0], x);
    if (t > seg.length * 2 / 3) ends[1] = Math.max(ends[1], x);
  }
  return t => ends[0] + (ends[1] - ends[0]) * clamp(t / seg.length, 0, 1);
}
function digit(env, chain, table, opt, pointsOf, move) {
  const d = table.digits[chain.name], first = d.f[0] * chain.free;
  const size = s => {
    const f = s / chain.free, round = s < first ? Math.sqrt(Math.max(0, s) / first) : 1;
    return [at(d.f, d.width, f) * MM * round, at(d.f, d.depth, f) * MM * round];
  };
  chain.segments.forEach((seg, k) => {
    const verts = env.bone(seg.bone), flip = v => v.map(x => -x);
    const back = reach(verts, seg, flip(seg.palm)), front = reach(verts, seg, seg.palm), right = reach(verts, seg, seg.side), left = reach(verts, seg, flip(seg.side));
    for (const p of pointsOf([seg.bone])) {
      const q = sub(p.at, seg.from), t = dot(q, seg.axis), y = dot(q, seg.side), z = dot(q, seg.palm), r = Math.hypot(y, z);
      const radius = s => {
        const [wide, deep] = size(s), a = Math.max(wide / 2, s < first ? 0 : Math.max(right(t), left(t)) + opt.cover);
        const up = s < first ? deep / 2 : back(t) + opt.back, down = s < first ? deep / 2 : Math.max(deep - up, front(t) + opt.cover);
        return r < 1e-9 ? Math.min(a, up, down) : 1 / Math.hypot(y / r / a, z / r / (z > 0 ? down : up));
      };
      const s = seg.tip - t, full = radius(s);
      if (k === 2 && t > seg.length * 0.85 && r < 0.45 * full) {
        let low = 0, high = Math.max(s, first);
        for (let i = 0; i < 40; i++) { const mid = (low + high) / 2; if (radius(mid) > r) high = mid; else low = mid; }
        move(p, add(add(add(seg.from, seg.axis, seg.tip - low), seg.side, y), seg.palm, z));
      } else if (r > 1e-9) move(p, add(add(add(seg.from, seg.axis, t), seg.side, y * full / r), seg.palm, z * full / r));
    }
  });
}
function palm(env, list, table, opt, pointsOf, move) {
  const fingers = list.slice(1), origin = env.joint('wristR'), N = unit(mean(fingers.map(c => c.segments[0].palm)));
  const web = c => add(c.segments[0].from, c.segments[0].axis, c.hidden * c.segments[0].length);
  const toward = sub(web(fingers[1]), origin), X = unit(add(toward, N, -dot(toward, N)));
  let Y = cross(N, X);
  if (dot(Y, sub(web(fingers[0]), web(fingers[3]))) < 0) Y = Y.map(x => -x);
  const flat = p => { const q = sub(p, origin); return [dot(q, X), dot(q, Y), dot(q, N)]; };
  const bones = PALM.flatMap(b => env.bone(b)).map(flat), radius = env.bone('Radius').map(flat), arm = [...radius, ...env.bone('Ulna').map(flat)];
  const xw = Math.max(...radius.map(v => v[0])), end = arm.filter(v => v[0] > xw - 0.02).map(v => v[1]), lowY = Math.min(...end), highY = Math.max(...end);
  const half = Math.max(table.wrist.width * MM / 2, (highY - lowY) / 2 + opt.cover), midY = (lowY + highY) / 2, W = [[xw, midY + half], [xw, midY - half]];
  const wide = c => table.digits[c.name].width[table.digits[c.name].width.length - 1] * MM, webs = fingers.map(c => flat(web(c)));
  const K = [[webs[0][0], webs[0][1] + wide(fingers[0]) / 2], ...webs.map(w => [w[0], w[1]]), [webs[3][0], webs[3][1] - wide(fingers[3]) / 2]], run = [0];
  for (let i = 1; i < 6; i++) run.push(run[i - 1] + Math.hypot(K[i][0] - K[i - 1][0], K[i][1] - K[i - 1][1]));
  for (let i = 0; i < 6; i++) run[i] /= run[5];
  const statue = [0, table.webs.index, table.webs.middle, table.webs.ring, table.webs.little, 1];
  const onK = v => {
    let i = 1;
    while (i < 5 && v > run[i]) i++;
    const f = (v - run[i - 1]) / (run[i] - run[i - 1]);
    return [K[i - 1][0] + (K[i][0] - K[i - 1][0]) * f, K[i - 1][1] + (K[i][1] - K[i - 1][1]) * f];
  };
  const onW = v => [W[0][0] + (W[1][0] - W[0][0]) * v, W[0][1] + (W[1][1] - W[0][1]) * v];
  const spot = (u, v) => { const w = onW(v), k = onK(v); return [w[0] + (k[0] - w[0]) * u, w[1] + (k[1] - w[1]) * u]; };
  const uv = P => {
    const turn = v => { const w = onW(v), k = onK(v); return (k[0] - w[0]) * (P[1] - w[1]) - (k[1] - w[1]) * (P[0] - w[0]); };
    let low = -1, high = 2;
    const sign = turn(low);
    for (let i = 0; i < 40; i++) { const mid = (low + high) / 2; if (turn(mid) * sign > 0) low = mid; else high = mid; }
    const v = (low + high) / 2, w = onW(v), k = onK(v), d = [k[0] - w[0], k[1] - w[1]];
    return [((P[0] - w[0]) * d[0] + (P[1] - w[1]) * d[1]) / (d[0] * d[0] + d[1] * d[1]), v];
  };
  const where = bones.map(uv), us = where.map(x => x[0]), span = [Math.min(...us), Math.max(...us)], slices = new Map();
  const slice = u => {
    const key = Math.round(clamp(u, span[0], span[1]) * 50);
    if (!slices.has(key)) {
      const near = bones.map((b, i) => [b, where[i]]).filter(([, x]) => Math.abs(x[0] - key / 50) < 0.08), vs = near.map(([, x]) => x[1]);
      slices.set(key, { top: Math.min(...near.map(([b]) => b[2])), from: Math.min(...vs), to: Math.max(...vs) });
    }
    return slices.get(key);
  };
  const T = table.palm;
  for (const bone of PALM) {
    const middle = mean(env.bone(bone).map(flat))[2];
    for (const p of pointsOf([bone])) {
      const q = flat(p.at), [u, v] = uv(q), here = slice(u), across = clamp(0.02 + 0.96 * (v - here.from) / (here.to - here.from), 0.02, 0.98);
      const [x, y] = spot(u, across), look = clamp(u, T.u[0], T.u[T.u.length - 1]), vs = at(run, statue, across);
      let top = here.top - opt.hand + grid(T.u, T.v, T.drop, look, vs) * MM, under = top + grid(T.u, T.v, T.thick, look, vs) * MM;
      const close = bones.filter(b => Math.hypot(b[0] - x, b[1] - y) < 0.006).map(b => b[2]);
      if (close.length) { top = Math.min(top, Math.min(...close) - opt.cover); under = Math.max(under, Math.max(...close) + opt.cover); }
      move(p, add(add(add(origin, X, x), Y, y), N, q[2] < middle ? top : under));
    }
  }
}
function fit(env, store, plan, table) {
  const opt = Object.fromEntries(Object.entries(plan.statue).map(([k, v]) => [k, v * MM])), name = p => p.bone.replace(/_R$/, '');
  const points = store.points.map(p => Object.assign({}, p, { at: env.rest(p) })), moved = new Map(), far = [];
  const pointsOf = bones => points.filter(p => bones.includes(name(p)));
  const move = (p, to) => { far.push(Math.hypot(...sub(to, p.at)) * 1000); moved.set(p.id, env.local(p.bone, to)); };
  const list = chains(env, opt.skin);
  for (const chain of list) digit(env, chain, table, opt, pointsOf, move);
  palm(env, list, table, opt, pointsOf, move);
  far.sort((a, b) => a - b);
  return { store: { nextId: store.nextId, points: store.points.map(p => (moved.has(p.id) ? { id: p.id, bone: p.bone, local: moved.get(p.id) } : p)), edges: store.edges }, moved: { points: far.length, middle: far[far.length >> 1], most: far[far.length - 1] } };
}
module.exports = { fit };
