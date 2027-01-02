'use strict';
const { design, faces, SIDES } = require('./shape');
const { cover } = require('./cover');
const { MM } = require('./frame');
const key = (a, b) => (a < b ? a + ',' + b : b + ',' + a);

function links(model) {
  const have = new Set(), edges = [], count = {};
  for (const piece of model.pieces) {
    const list = faces(piece);
    count[piece.name] = list.length;
    for (const t of list) for (const [i, j] of SIDES) {
      const a = model.id.get(piece.pts[t[i]]), b = model.id.get(piece.pts[t[j]]);
      if (!have.has(key(a, b))) { have.add(key(a, b)); edges.push([a, b]); }
    }
  }
  return { edges, count };
}
function build(env, plan, outline, sex, palm, report = () => {}) {
  const model = design(env, plan, outline, sex, palm);
  cover(env, model, plan, report);
  model.id = new Map([...model.points.map((q, i) => [q, i + 1]), ...model.hand.map(q => [q, -q.hand])]);
  const { edges, count } = links(model), moved = model.points.filter(q => q.moved > 1e-9).sort((a, b) => b.moved - a.moved);
  report(`  moved outward to cover the bones: ${moved.map(q => `${q.name} ${(q.moved / MM).toFixed(1)}`).join(', ') || 'none'}`);
  report(`  faces: ${Object.entries(count).map(([name, n]) => `${name} ${n}`).join(', ')}`);
  return { model, points: model.points.map((q, i) => ({ id: i + 1, bone: q.bone + '_R', local: env.local(q.bone + '_R', q.p) })), edges };
}
module.exports = { build };
