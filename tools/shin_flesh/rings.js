'use strict';
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

function frame(tibia, fibula, femur) {
  const lowest = verts => Math.min(...verts.map(v => v[1]));
  const top = Math.max(...tibia.map(v => v[1])), plate = tibia.filter(v => v[1] > top - 0.02);
  const mid = k => (Math.min(...plate.map(v => v[k])) + Math.max(...plate.map(v => v[k]))) / 2;
  const knee = [mid(0), top, mid(2)];
  const inner = tibia.filter(v => v[1] < lowest(tibia) + 0.03).reduce((a, b) => (b[0] > a[0] ? b : a));
  const outer = fibula.filter(v => v[1] < lowest(fibula) + 0.035).reduce((a, b) => (b[0] < a[0] ? b : a));
  const ankle = mul(add(inner, outer), 0.5), up = unit(sub(knee, ankle)), length = Math.hypot(...sub(knee, ankle));
  const front = unit(sub([0, 0, 1], mul(up, up[2])));
  let medial = unit(cross(up, front));
  if (medial[0] < 0) medial = mul(medial, -1);
  const to = p => { const q = sub(p, ankle); return [dot(q, medial), dot(q, up), dot(q, front)]; };
  const from = c => add(ankle, add(mul(medial, c[0]), add(mul(up, c[1]), mul(front, c[2]))));
  const tip = verts => to(verts.reduce((a, b) => (b[1] < a[1] ? b : a)));
  const low = [tip(tibia), tip(fibula)], tilt = (low[0][1] - low[1][1]) / (low[0][0] - low[1][0]);
  const thigh = femur.map(to), floor = Math.min(...thigh.map(v => v[1])), end = thigh.filter(v => v[1] < floor + 0.04).map(v => v[0]);
  return { length, to, from, tips: { tilt, at: (low[0][1] - tilt * low[0][0]) / length }, bone: [...tibia, ...fibula].map(to), knee: thigh, lean: (Math.min(...end) + Math.max(...end)) / 2 };
}
function radius(table, rows, level, deg) {
  const levels = table.levels, angles = table.angles;
  const x = clamp((level - levels[0]) / (levels[1] - levels[0]), 0, levels.length - 1.000001), i = Math.floor(x), fx = x - i;
  const a = (((deg % 360) + 360) % 360) / (angles[1] - angles[0]), j = Math.floor(a) % angles.length, fa = a - Math.floor(a), k = (j + 1) % angles.length;
  const at = row => rows[row][j] * (1 - fa) + rows[row][k] * fa;
  return (at(i) * (1 - fx) + at(i + 1) * fx) / 1000;
}
function shadow(F, spec, gap) {
  const out = new Array(144).fill(0);
  for (const [m, h, f] of [...F.bone, ...(spec.knee ? F.knee : []), ...(spec.more || [])]) {
    if (Math.abs(h - spec.at * F.length - spec.tilt * m) > (spec.hold || 0) / 1000) continue;
    const bin = Math.round((Math.atan2(m, f) * 180 / Math.PI + 360) / 2.5) % 144;
    out[bin] = Math.max(out[bin], Math.hypot(m, f) + gap / 1000);
  }
  return out;
}
function reachOf(poly, u) {
  let best = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], ex = b[0] - a[0], ey = b[1] - a[1], den = u[0] * ey - u[1] * ex;
    if (Math.abs(den) < 1e-12) continue;
    const r = (a[0] * ey - a[1] * ex) / den, s = (a[0] * u[1] - a[1] * u[0]) / den;
    if (r > 0 && s >= -1e-9 && s <= 1 + 1e-9) best = Math.max(best, r);
  }
  return best;
}
function outline(F, table, rows, spec, gap) {
  const out = [], need = [], tilt = spec.tilt, held = shadow(F, spec, gap), shift = F.lean * clamp(spec.at, 0, 1);
  held.forEach((r, i) => { if (r) need.push([r * Math.sin(i * 2.5 * Math.PI / 180), r * Math.cos(i * 2.5 * Math.PI / 180)]); });
  const core = spec.front ? hull2(need) : null;
  for (let deg = 0; deg < 360; deg += 2.5) {
    const s = Math.sin(deg * Math.PI / 180), c = Math.cos(deg * Math.PI / 180), off = Math.min(deg, 360 - deg), aside = Math.min(Math.abs(deg - 90), Math.abs(deg - 270));
    const keep = spec.front ? clamp((off - spec.front.inside) / (spec.front.outside - spec.front.inside), 0, 1) : 1;
    if (spec.bones && !(aside <= spec.sides)) continue;
    const cap = core ? reachOf(core, [s, c]) + (spec.front.pad - gap) / 1000 : 0;
    let r = 0;
    for (let k = 0; k < 4; k++) { const wide = radius(table, rows, spec.at + tilt * r * s / F.length, deg); r = keep * wide + (1 - keep) * Math.min(wide, cap); }
    out.push([shift + r * s, r * c]);
  }
  const own = [];
  shadow(F, Object.assign({}, spec, { more: [] }), gap).forEach((r, i) => { if (r) own.push([r * Math.sin(i * 2.5 * Math.PI / 180), r * Math.cos(i * 2.5 * Math.PI / 180)]); });
  return { out: [...out, ...need], need, own };
}
function hull2(P) {
  const order = P.map((_, i) => i).sort((a, b) => P[a][0] - P[b][0] || P[a][1] - P[b][1]);
  const turn = (o, a, b) => (P[a][0] - P[o][0]) * (P[b][1] - P[o][1]) - (P[a][1] - P[o][1]) * (P[b][0] - P[o][0]);
  const chain = list => { const out = []; for (const i of list) { while (out.length > 1 && turn(out[out.length - 2], out[out.length - 1], i) <= 0) out.pop(); out.push(i); } out.pop(); return out; };
  return [...chain(order), ...chain(order.slice().reverse())].map(i => P[i]);
}
function centre(P) {
  let s = 0, x = 0, y = 0;
  for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], w = a[0] * b[1] - a[1] * b[0]; s += w; x += (a[0] + b[0]) * w; y += (a[1] + b[1]) * w; }
  return [x / (3 * s), y / (3 * s)];
}
function fine(P, step) {
  const out = [];
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let k = 0; k < n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
  }
  return out;
}
function strain(curve, need, idx) {
  const n = curve.length;
  return idx.reduce((sum, i, at) => {
    const j = idx[(at + 1) % idx.length], a = curve[i], b = curve[j], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
    let sag = 0, poke = 0;
    for (let k = (i + 1) % n; k !== j; k = (k + 1) % n) sag = Math.max(sag, Math.abs((curve[k][0] - a[0]) * dy - (curve[k][1] - a[1]) * dx) / len);
    for (const p of need) poke = Math.max(poke, ((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / len);
    return [sum[0] + sag ** 4 + poke ** 2, Math.max(sum[1], poke)];
  }, [0, 0]);
}
function spread(curve, count, need) {
  const n = curve.length;
  let best = null;
  for (let phase = 0; phase < Math.ceil(n / count); phase += 2) {
    let idx = Array.from({ length: count }, (_, i) => Math.round(phase + i * n / count) % n).sort((a, b) => a - b), now = strain(curve, need, idx);
    for (let moved = true; moved;) {
      moved = false;
      for (let i = 0; i < count; i++) for (const step of [-9, -3, -1, 1, 3, 9]) {
        const next = idx.slice();
        next[i] = (next[i] + step + n) % n;
        if (new Set(next).size < count) continue;
        next.sort((a, b) => a - b);
        const c = strain(curve, need, next);
        if (c[0] < now[0] - 1e-24) { idx = next; now = c; moved = true; }
      }
    }
    if (!best || now[0] < best.cost[0]) best = { idx, cost: now };
  }
  return { idx: best.idx, poke: best.cost[1] };
}
function evenly(curve, mid, need, own, spec) {
  const turn = p => Math.atan2(p[0] - mid[0], p[1] - mid[1]) * 180 / Math.PI, far = p => Math.hypot(p[0] - mid[0], p[1] - mid[1]);
  const bump = side => turn(own.filter(p => (p[0] - mid[0]) * side > 0).reduce((a, b) => (far(b) > far(a) ? b : a)));
  const back = 180 - spec.gap, marks = [-back, bump(-1), bump(1), back], turns = [];
  for (let i = 0; i + 1 < marks.length; i++) {
    const n = Math.max(1, Math.round((marks[i + 1] - marks[i]) / spec.step));
    for (let k = 0; k < n; k++) turns.push(marks[i] + (marks[i + 1] - marks[i]) * k / n);
  }
  turns.push(back);
  const idx = turns.map(t => curve.reduce((best, p, i) => { const off = Math.abs(((turn(p) - t + 540) % 360) - 180); return off < best.off ? { off, i } : best; }, { off: Infinity, i: 0 }).i);
  let poke = 0;
  for (let at = 0; at + 1 < idx.length; at++) {
    const a = curve[idx[at]], b = curve[idx[at + 1]], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1, side = Math.sign((mid[0] - a[0]) * dy - (mid[1] - a[1]) * dx) || 1;
    for (const p of need) {
      const along = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (len * len);
      if (along >= 0 && along <= 1) poke = Math.max(poke, -side * ((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / len);
    }
  }
  return { idx, poke };
}
function ring(F, table, rows, plan, gap) {
  const spec = Object.assign({ tilt: 0 }, plan, plan.at === 'tips' ? { tilt: F.tips.tilt, at: F.tips.at + (plan.above || 0) / 1000 / F.length } : {}), lift = m => spec.at * F.length + spec.tilt * m;
  const { out, need, own } = outline(F, table, rows, spec, gap), round = fine(hull2(out), 0.0015), mid = centre(round);
  let curve = round, got = null;
  for (let grow = 1; grow < 1.4; grow += 0.01) {
    curve = round.map(p => [mid[0] + (p[0] - mid[0]) * grow, mid[1] + (p[1] - mid[1]) * grow]);
    got = spec.step ? evenly(curve, mid, need, own, spec) : spread(curve, spec.points, need);
    if (got.poke < 1e-5) break;
  }
  return got.idx.map(k => { const c = [curve[k][0], lift(curve[k][0]), curve[k][1]]; return { c, p: F.from(c), mid: [mid[0], lift(mid[0]), mid[1]] }; });
}
module.exports = { frame, ring, radius, outline, sub, add, mul, dot, cross, unit };
