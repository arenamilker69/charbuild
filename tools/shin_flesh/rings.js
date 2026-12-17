'use strict';
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

function frame(tibia, fibula) {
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
  return { length, to, from, tips: { tilt, at: (low[0][1] - tilt * low[0][0]) / length }, bone: [...tibia, ...fibula].map(to) };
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
  for (const [m, h, f] of F.bone) {
    if (Math.abs(h - spec.at * F.length - spec.tilt * m) > (spec.hold || 0) / 1000) continue;
    const bin = Math.round((Math.atan2(m, f) * 180 / Math.PI + 360) / 2.5) % 144;
    out[bin] = Math.max(out[bin], Math.hypot(m, f) + gap / 1000);
  }
  return out;
}
function outline(F, table, rows, spec, gap) {
  const out = [], tilt = spec.tilt, held = shadow(F, spec, gap);
  for (let deg = 0; deg < 360; deg += 2.5) {
    const s = Math.sin(deg * Math.PI / 180), c = Math.cos(deg * Math.PI / 180), off = Math.min(deg, 360 - deg);
    const keep = spec.front ? clamp((off - spec.front.inside) / (spec.front.outside - spec.front.inside), 0, 1) : 1;
    let r = 0;
    for (let k = 0; k < 4; k++) r = keep * radius(table, rows, spec.at + tilt * r * s / F.length, deg) + (1 - keep) * (spec.front ? radius(table, rows, spec.front.at, deg) : 0);
    r = Math.max(r, held[deg / 2.5]);
    out.push([r * s, r * c]);
  }
  return out;
}
function hull2(P) {
  const order = P.map((_, i) => i).sort((a, b) => P[a][0] - P[b][0] || P[a][1] - P[b][1]);
  const turn = (o, a, b) => (P[a][0] - P[o][0]) * (P[b][1] - P[o][1]) - (P[a][1] - P[o][1]) * (P[b][0] - P[o][0]);
  const chain = list => { const out = []; for (const i of list) { while (out.length > 1 && turn(out[out.length - 2], out[out.length - 1], i) <= 0) out.pop(); out.push(i); } out.pop(); return out; };
  return [...chain(order), ...chain(order.slice().reverse())].map(i => P[i]);
}
function area(P) {
  let s = 0;
  for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; s += a[0] * b[1] - a[1] * b[0]; }
  return Math.abs(s) / 2;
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
function spread(curve, count) {
  const n = curve.length;
  const sag = (i, j) => {
    const a = curve[i], b = curve[j], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
    let worst = 0;
    for (let k = (i + 1) % n; k !== j; k = (k + 1) % n) worst = Math.max(worst, Math.abs((curve[k][0] - a[0]) * dy - (curve[k][1] - a[1]) * dx) / len);
    return worst;
  };
  const cost = idx => idx.reduce((sum, v, i) => sum + sag(v, idx[(i + 1) % count]) ** 4, 0);
  let best = null;
  for (let phase = 0; phase < Math.ceil(n / count); phase++) {
    let idx = Array.from({ length: count }, (_, i) => Math.round(phase + i * n / count) % n).sort((a, b) => a - b), now = cost(idx);
    for (let moved = true; moved;) {
      moved = false;
      for (let i = 0; i < count; i++) for (const step of [-1, 1]) {
        const next = idx.slice();
        next[i] = (next[i] + step + n) % n;
        if (new Set(next).size < count) continue;
        next.sort((a, b) => a - b);
        const c = cost(next);
        if (c < now - 1e-24) { idx = next; now = c; moved = true; }
      }
    }
    if (!best || now < best.cost) best = { idx, cost: now };
  }
  return best.idx.map(i => curve[i]);
}
function ring(F, table, rows, plan, gap) {
  const spec = Object.assign({ tilt: 0 }, plan, plan.at === 'tips' ? { tilt: F.tips.tilt, at: F.tips.at - (plan.below || 0) / 1000 / F.length } : {}), height = m => spec.at * F.length + spec.tilt * m;
  const round = fine(hull2(outline(F, table, rows, spec, gap)), 0.0015), mid = centre(round), poly = spread(round, spec.points), grow = Math.sqrt(area(round) / area(poly));
  return poly.map(q => {
    const m = mid[0] + (q[0] - mid[0]) * grow, f = mid[1] + (q[1] - mid[1]) * grow;
    return { c: [m, height(m), f], mid: [mid[0], height(mid[0]), mid[1]] };
  });
}
module.exports = { frame, ring, radius, outline, sub, add, mul, dot, cross, unit };
