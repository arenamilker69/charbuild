'use strict';
const fs = require('fs'), path = require('path');
const { makeEnv, SEXES } = require('../foot_flesh/link');
const { hull } = require('../foot_flesh/join');
const { shapes } = require('./shapes');
const { PALM, chains, sub, add, dot, cross, unit, mean } = require('./chain');
const MM = 0.001;
function at(xs, ys, x) {
  if (x <= xs[0]) return ys[0];
  for (let i = 1; i < xs.length; i++) if (x <= xs[i]) return ys[i - 1] + (ys[i] - ys[i - 1]) * (x - xs[i - 1]) / (xs[i] - xs[i - 1]);
  return ys[ys.length - 1];
}
const web = chain => add(chain.segments[0].from, chain.segments[0].axis, chain.hidden * chain.segments[0].length);
const pointsOf = (env, store, bone) => store.points.filter(p => p.bone === bone + '_R').map(p => env.rest(p));

function section(pts, t) {
  const cut = [];
  for (const f of hull(pts.map(p => ({ p }))).tris) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) {
    const p = pts[f.t[a]], q = pts[f.t[b]];
    if ((p[0] - t) * (q[0] - t) < 0) { const k = (t - p[0]) / (q[0] - p[0]); cut.push([p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k]); }
  }
  const size = k => Math.max(...cut.map(c => c[k])) - Math.min(...cut.map(c => c[k]));
  return [size(0), size(1)];
}
function digits(env, store, table, opt) {
  const out = new Map(), rows = [];
  for (const chain of chains(env, opt.skin * MM)) chain.segments.forEach((seg, i) => {
    const inFrame = v => { const q = sub(v, seg.from); return [dot(q, seg.axis), dot(q, seg.side), dot(q, seg.palm)]; };
    const along = env.bone(seg.bone).map(v => inFrame(v)[0]), end = Math.max(...along), middle = (Math.min(...along) + end) / 2, f = Math.min(1, (seg.tip - middle) / chain.free);
    const pts = pointsOf(env, store, seg.bone).map(inFrame), tight = section(pts, middle).map(x => x / MM), d = table.digits[chain.name], statue = [at(d.f, d.width, f), at(d.f, d.depth, f)];
    const wanted = Math.round(Math.max(0, Math.sqrt(statue[0] * statue[1] / (tight[0] * tight[1])) - 1) * 100), centre = mean(pts)[0];
    const most = i < 2 ? Infinity : Math.max(0, Math.floor(((end + opt.tip * MM - centre) / (Math.max(...pts.map(p => p[0])) - centre) - 1) * 100)), percent = Math.min(wanted, most);
    out.set(seg.bone, percent);
    rows.push(`  ${seg.bone.padEnd(11)} at ${f.toFixed(2)} of the free length: shape ${tight[0].toFixed(1)} x ${tight[1].toFixed(1)} mm, statue ${statue[0].toFixed(1)} x ${statue[1].toFixed(1)} mm, Flesh % ${percent}${percent < wanted ? ` (${wanted} by the statue, held back by the fingertip)` : ''}`);
  });
  return { out, rows };
}
function frame(env, table, skin) {
  const fingers = chains(env, skin).slice(1), origin = env.joint('wristR'), N = unit(mean(fingers.map(c => c.segments[0].palm)));
  const toward = sub(web(fingers[1]), origin), X = unit(add(toward, N, -dot(toward, N)));
  let Y = cross(N, X);
  if (dot(Y, sub(web(fingers[0]), web(fingers[3]))) < 0) Y = Y.map(x => -x);
  const flat = p => { const q = sub(p, origin); return [dot(q, X), dot(q, Y), dot(q, N)]; };
  const arm = [...env.bone('Radius'), ...env.bone('Ulna')].map(flat), x0 = Math.max(...env.bone('Radius').map(v => flat(v)[0])), near = arm.filter(a => a[0] > x0 - 0.02).map(a => a[1]);
  const middle = (Math.min(...near) + Math.max(...near)) / 2, half = table.wrist.width * MM / 2, webs = fingers.map(c => flat(web(c))), wide = name => at(table.digits[name].f, table.digits[name].width, 1) * MM / 2;
  const K = [[webs[0][0], webs[0][1] + wide('index')], ...webs.map(w => [w[0], w[1]]), [webs[3][0], webs[3][1] - wide('little')]], run = [0];
  for (let i = 1; i < 6; i++) run.push(run[i - 1] + Math.hypot(K[i][0] - K[i - 1][0], K[i][1] - K[i - 1][1]));
  const r = run.map(x => x / run[5]), past = (v, k) => K[k ? 5 : 0].map((x, i) => x + (K[5][i] - K[0][i]) * (v - k));
  const far = v => { if (v <= 0) return past(v, 0); if (v >= 1) return past(v, 1); let i = 1; while (r[i] < v) i++; const k = (v - r[i - 1]) / (r[i] - r[i - 1]); return K[i].map((x, j) => K[i - 1][j] + (x - K[i - 1][j]) * k); };
  const place = (u, v) => { const k = far(v); return [x0 + (k[0] - x0) * u, middle + half - 2 * half * v + (k[1] - middle - half + 2 * half * v) * u]; };
  return { flat, place, r, bones: PALM.flatMap(b => env.bone(b)).map(flat) };
}
function probe(solid, xy) {
  let low = -Infinity, high = Infinity;
  for (const f of solid.tris) {
    const a = f.n[2], b = f.d - f.n[0] * xy[0] - f.n[1] * xy[1];
    if (Math.abs(a) < 1e-12) { if (b < 0) return null; } else if (a > 0) high = Math.min(high, b / a); else low = Math.max(low, b / a);
  }
  return low < high ? [low, high] : null;
}
function measure(F, solid, inset, rows) {
  return rows.map(u => {
    if (!probe(solid, F.place(u, F.r[1])) || !probe(solid, F.place(u, F.r[4]))) return null;
    const edge = way => { let v = way < 0 ? F.r[1] : F.r[4]; while (Math.abs(v - 0.5) < 1.5 && probe(solid, F.place(u, v + way * 0.005))) v += way * 0.005; return v; };
    const lo = edge(-1), hi = edge(1), span = Math.hypot(...[0, 1].map(k => F.place(u, 1)[k] - F.place(u, 0)[k]));
    return { cells: [lo + (hi - lo) * inset, F.r[1], F.r[2], F.r[3], F.r[4], hi - (hi - lo) * inset].map(v => probe(solid, F.place(u, v))), out: (hi - 1) * span };
  });
}
function palm(env, store, table, opt) {
  const F = frame(env, table, opt.skin * MM), P = table.palm, rows = opt.rows;
  const want = rows.map(u => {
    const x = F.place(u, 0.5)[0], band = F.bones.filter(b => Math.abs(b[0] - x) < opt.band * MM), high = Math.min(...band.map(b => b[2])), k = P.u.indexOf(u);
    return { top: P.top[k].map(d => high + d * MM), under: P.top[k].map((d, c) => high + (d + P.thick[k][c]) * MM), out: P.out[k][1] * MM };
  });
  const tight = PALM.map(bone => { const pts = pointsOf(env, store, bone).map(F.flat); return { pts, c: mean(pts) }; });
  const solid = percents => hull(tight.flatMap((s, i) => s.pts.map(p => ({ p: add(s.c, sub(p, s.c), 1 + percents[i] / 100) }))));
  const cost = percents => {
    let sum = percents.reduce((s, p) => s + opt.weight * p * p, 0);
    measure(F, solid(percents), P.edge, rows).forEach((row, k) => {
      if (!row) { sum += 11 * opt.miss * opt.miss; return; }
      row.cells.forEach((cell, c) => { if (c) sum += ((cell[0] - want[k].top[c]) / MM) ** 2 + ((cell[1] - want[k].under[c]) / MM) ** 2; });
      sum += ((row.out - want[k].out) / MM) ** 2;
    });
    return sum;
  };
  let percents = PALM.map(() => 0), best = cost(percents);
  for (let pass = 0, changed = true; changed && pass < 10; pass++) {
    changed = false;
    PALM.forEach((_, i) => { for (const p of opt.steps) { const trial = percents.slice(); trial[i] = p; const c = cost(trial); if (c < best - 1e-6) { best = c; percents = trial; changed = true; } } });
  }
  const got = measure(F, solid(percents), P.edge, rows), text = (row, k) => row.cells.map(cell => ((cell[1] - cell[0]) / MM).toFixed(0)).join(' ') + ' | statue ' + P.thick[P.u.indexOf(rows[k])].map(x => x.toFixed(0)).join(' ');
  return { out: new Map(PALM.map((bone, i) => [bone, percents[i]])), rows: got.map((row, k) => `  palm at ${rows[k].toFixed(1)}: thick ${row ? text(row, k) : 'not reached'}`) };
}
if (require.main === module) {
  const file = path.join(__dirname, 'plan.json'), plan = JSON.parse(fs.readFileSync(file, 'utf8')), table = JSON.parse(fs.readFileSync(path.join(__dirname, 'outline.json'), 'utf8'));
  for (const sex of SEXES) {
    const env = makeEnv(sex), store = shapes(sex, plan.shapes[sex].map(([bone, points]) => [bone, points, 0]));
    const one = digits(env, store, table[sex], plan.fit), two = palm(env, store, table[sex], plan.fit);
    plan.shapes[sex] = plan.shapes[sex].map(([bone, points]) => [bone, points, one.out.has(bone) ? one.out.get(bone) : two.out.get(bone)]);
    console.log(`${sex}, ${table[sex].statue}:\n${[...one.rows, ...two.rows].join('\n')}\n  palm bones: ${PALM.map(bone => bone.replace('Hand', '') + ' ' + two.out.get(bone)).join(', ')}`);
  }
  fs.writeFileSync(file, JSON.stringify(plan, null, 1).replace(/\[\n\s+([^[\]{}]+?)\n\s+\]/g, (all, inner) => '[' + inner.split(/,\n\s+/).join(', ') + ']') + '\n');
  console.log('wrote ' + file);
}
module.exports = { digits, palm };
