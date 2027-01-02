'use strict';
const { design, solid } = require('./shape');
const { cover } = require('./cover');
const { MM } = require('./frame');
const key = (a, b) => (a < b ? a + ',' + b : b + ',' + a);

function links(env, model) {
  const have = new Set(), edges = [];
  for (const piece of model.pieces) for (const set of piece.poses) {
    const at = env.pose(set), made = solid(piece, q => at(q.p, q.bone + '_R'));
    for (const f of made.faces) if (!f.inner) for (const [i, j] of [[0, 1], [1, 2], [2, 0]]) {
      const a = model.id.get(piece.pts[f.t[i]]), b = model.id.get(piece.pts[f.t[j]]);
      if (!have.has(key(a, b))) { have.add(key(a, b)); edges.push([a, b]); }
    }
  }
  env.pose(null);
  return edges;
}
function build(env, plan, outline, sex, palm, report = () => {}) {
  const model = design(env, plan, outline, sex, palm);
  cover(env, model, plan, report);
  model.id = new Map([...model.points.map((q, i) => [q, i + 1]), ...model.hand.map(q => [q, -q.hand])]);
  const edges = links(env, model), moved = model.points.filter(q => q.moved > 1e-9).sort((a, b) => b.moved - a.moved);
  report(`  moved outward to cover the bones: ${moved.map(q => `${q.name} ${(q.moved / MM).toFixed(1)}`).join(', ') || 'none'}`);
  report(`  wrist: joined to ${model.hand.length} points of the hand`);
  return { model, points: model.points.map((q, i) => ({ id: i + 1, bone: q.bone + '_R', local: env.local(q.bone + '_R', q.p) })), edges };
}
module.exports = { build };
