'use strict';
const R = require('../shin_flesh/rings');
const { hull } = require('../foot_flesh/join');
const { sub, add, mul, dot, cross, unit } = R;
const MM = 0.001, AXES = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], DEG = Math.PI / 180;

function motion(at, bone) {
  const o = at([0, 0, 0], bone), axes = AXES.map(e => sub(at(e, bone), o));
  const turn = n => add(mul(axes[0], n[0]), add(mul(axes[1], n[1]), mul(axes[2], n[2])));
  return { to: p => add(o, turn(p)), back: q => axes.map(e => dot(e, sub(q, o))), turn, unturn: n => axes.map(e => dot(e, n)) };
}
function moved(env, set, bone) {
  const m = motion(env.pose(set), bone);
  env.pose(null);
  return m;
}
function segment(start, end, crook) {
  const along = unit(sub(end, start)), front = unit(sub(crook, mul(along, dot(crook, along)))), outer = cross(along, front);
  const to = p => { const q = sub(p, start); return [dot(q, outer), dot(q, along), dot(q, front)]; };
  const from = c => add(start, add(mul(outer, c[0]), add(mul(along, c[1]), mul(front, c[2]))));
  return { start, along, crook: front, outer, length: Math.hypot(...sub(end, start)), to, from };
}
function cut(points, faces, origin, normal) {
  const out = [];
  for (const f of faces) for (const [i, j] of [[0, 1], [1, 2], [2, 0]]) {
    const a = points[f.t[i]], b = points[f.t[j]], da = dot(sub(a, origin), normal), db = dot(sub(b, origin), normal);
    if ((da > 0) !== (db > 0)) out.push(add(a, mul(sub(b, a), da / (da - db))));
  }
  return out;
}
function widest(flat) {
  const mid = [0, 1].map(k => flat.reduce((s, p) => s + p[k], 0) / flat.length);
  let re = 0, im = 0;
  for (let deg = 0; deg < 180; deg += 5) {
    const reach = flat.map(p => (p[0] - mid[0]) * Math.sin(deg * DEG) + (p[1] - mid[1]) * Math.cos(deg * DEG)), width = Math.max(...reach) - Math.min(...reach);
    re += width * width * Math.cos(2 * deg * DEG);
    im += width * width * Math.sin(2 * deg * DEG);
  }
  return Math.atan2(im, re) / 2 / DEG;
}
function seat(table, twist, need, plan) {
  const size = deg => { const x = (((deg + twist) % 360) + 360) % 360 / (360 / table.length), j = Math.floor(x) % table.length; return (table[j] * (1 - x + Math.floor(x)) + table[(j + 1) % table.length] * (x - Math.floor(x))) * MM; };
  const fill = c => Math.max(plan.wrist.fill, ...need.map(p => (Math.hypot(p[0] - c[0], p[1] - c[1]) + plan.clear * MM) / size(Math.atan2(p[0] - c[0], p[1] - c[1]) / DEG)));
  let best = null;
  for (let x = -plan.wrist.shift; x <= plan.wrist.shift; x++) for (let z = -plan.wrist.shift; z <= plan.wrist.shift; z++) {
    const c = [x * MM, z * MM], cost = fill(c) * 1000 + Math.hypot(x, z);
    if (!best || cost < best.cost) best = { c, cost };
  }
  return best.c;
}
function border(tris) {
  const count = new Map(), next = new Map();
  for (const t of tris) for (const [i, j] of [[0, 1], [1, 2], [2, 0]]) { const k = Math.min(t[i], t[j]) + ',' + Math.max(t[i], t[j]); count.set(k, (count.get(k) || 0) + 1); }
  for (const [k, n] of count) if (n === 1) { const [a, b] = k.split(',').map(Number); next.set(a, [...(next.get(a) || []), b]); next.set(b, [...(next.get(b) || []), a]); }
  if (!next.size || [...next.values()].some(list => list.length !== 2)) throw new Error('The end of the hand toward the wrist has no clean rim.');
  const first = next.keys().next().value, loop = [first];
  for (let before = -1, at = first; ;) { const to = next.get(at).find(i => i !== before); if (to === first) break; loop.push(to); before = at; at = to; if (loop.length > next.size) break; }
  if (loop.length !== next.size) throw new Error('The rim of the hand toward the wrist is not one loop.');
  return loop;
}
function frame(env, plan, palm, outline) {
  const S = env.joint('shoulderR'), E = env.joint('elbowR'), W = env.joint('wristR');
  const m = AXES.map(moved(env, { elbowR: [-90, 0, 0] }, 'Ulna_R').turn);
  const first = segment(E, W, sub(moved(env, { elbowR: [-2, 0, 0] }, 'Ulna_R').to(W), W));
  let hinge = unit([m[1][2] - m[2][1], m[2][0] - m[0][2], m[0][1] - m[1][0]]);
  if (dot(hinge, first.outer) < 0) hinge = mul(hinge, -1);
  const places = palm.map(q => q.p), wrap = hull(places.map(p => ({ p }))).tris;
  const end = wrap.filter(f => -dot(f.n, first.along) > plan.wrist.facing), wall = [...new Set(end.flatMap(f => f.t))].map(i => palm[i]), rim = border(end.map(f => f.t)).map(i => palm[i]);
  const across = cut(places, wrap, W, first.along).map(first.to), mid = k => (Math.min(...across.map(c => c[k])) + Math.max(...across.map(c => c[k]))) / 2;
  const Ec = add(E, mul(first.crook, plan.elbow.forward * MM)), humerus = env.bone('Humerus'), ulna = env.bone('Ulna'), radius = env.bone('Radius');
  const turns = plan.turn.hold.map(a => moved(env, { forearmR: [a, 0, 0] }, 'Radius_R')), carried = [...radius, ...ulna, ...turns.flatMap(T => ulna.map(T.back))];
  const line = Wc => {
    const fore = segment(Ec, Wc, first.crook);
    fore.length = Math.min(...wall.map(q => fore.to(q.p)[1]));
    const ends = verts => verts.map(fore.to).filter(c => c[1] > fore.length - plan.wrist.ends * MM).map(c => [c[0], c[2]]);
    const centre = flat => [0, 1].map(k => flat.reduce((s, p) => s + p[k], 0) / flat.length), side = sub([...centre(ends(radius)), 0], [...centre(ends(ulna)), 0]);
    let thumb = widest([...ends(radius), ...ends(ulna)]);
    if (side[0] * Math.sin(thumb * DEG) + side[1] * Math.cos(thumb * DEG) < 0) thumb -= 180;
    return { fore, thumb, ends };
  };
  const rough = line(first.from([mid(0), first.length, mid(2)])), shift = seat(outline.table, outline.thumb - rough.thumb, rough.ends(carried), plan);
  const { fore, thumb } = line(rough.fore.from([shift[0], rough.fore.length, shift[1]])), upper = segment(S, Ec, first.crook);
  const solid = (seg, verts) => ({ length: seg.length, from: seg.from, bone: verts.map(seg.to), knee: [], lean: 0 });
  return {
    S, E, W, Ec, hinge, upper, fore, thumb, shift, rim,
    on: {
      Humerus: solid(upper, humerus),
      Ulna: solid(fore, [...ulna, ...radius, ...turns.flatMap(T => radius.map(T.to))]),
      Radius: solid(fore, carried)
    },
    last: Math.max(...radius.map(v => fore.to(v)[1]))
  };
}
module.exports = { frame, motion, MM };
