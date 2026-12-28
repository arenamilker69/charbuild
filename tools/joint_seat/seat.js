'use strict';
const fs = require('fs'), path = require('path');
const H = require('../foot_flesh/load'), G = require('./geom'), W = require('./write');
const { sub, add, scale, dot, cross, len, unit, mean } = G;
const SPACE = 0.12, TOUCH = 0.04, ROUNDS = 8, DONE = 0.00002, PARTS = [0.25, 0.5, 0.75, 1], ACROSS = { Hand: true, Foot: false }, LEVEL = { Hand: false, Foot: true };
const check = process.argv[2] === '--check', inDir = H.ROOT, outDir = check ? null : (process.argv[2] || H.ROOT);
const ctx = H.makeContext();
const T = H.get(ctx, 'SkeletonFitTemplates'), B = H.get(ctx, 'SkeletonFitBones'), J = H.get(ctx, 'SkeletonFitJoints'), P = H.get(ctx, 'SkeletonFitPose'), R = H.get(ctx, 'SkeletonFitRig'), Q = H.get(ctx, 'SkeletonFitJointTable');
const IDS = Q.NAMES.filter(id => Q.sideOf(id) === 'R' && Q.PARTS[Q.partOf(id)].digit && !Q.PARTS[Q.partOf(id)].digit.saddle).sort((a, b) => Q.STANDARD_PATH[a].length - Q.STANDARD_PATH[b].length);
const mm = x => (x * 1000).toFixed(2);
function poses(meta) {
  const out = [{ values: [0, 0, 0], m: [1, 0, 0, 0, 1, 0, 0, 0, 1], rest: true }];
  for (let i = 0; i < J.DOF[meta.type]; i++) for (const part of PARTS) for (const end of ['min', 'max']) {
    if (!meta.limits[end][i]) continue;
    const values = [0, 0, 0];
    values[i] = meta.limits[end][i] * part;
    out.push({ values, m: meta.type === 'hinge' ? P.axisMatrix(meta.axis, values[0]) : P.eulerMatrix(values) });
  }
  return out;
}
function joint(body, id) {
  const { digit } = Q.PARTS[Q.partOf(id)], ball = body.namedObjects.get(`${digit.ball}_R`), cup = body.namedObjects.get(`${digit.cup}_R`), stock = body.stockBalls[id], meta = J.meta(body, id);
  const C = stock.point, radius = stock.radius, order = (a, b) => len(sub(a, C)) - len(sub(b, C));
  const span = [0, 1, 2].map(i => meta.limits.max[i] - meta.limits.min[i]), bend = span.indexOf(Math.max(...span));
  return {
    id, digit, ball, cup, C, radius, meta, list: poses(meta), axis: meta.type === 'hinge' ? unit(meta.axis) : [0, 1, 2].map(i => (i === bend ? 1 : 0)),
    fixed: G.solid(ball), moving: G.solid(cup), head: G.samples(ball).filter(p => len(sub(p, C)) <= radius * 2.5).sort(order), base: G.samples(cup).filter(p => len(sub(p, C)) <= radius * 3.5).sort(order)
  };
}
function tight(j, move, rest, touch) {
  for (const pose of j.list) {
    const need = pose.rest ? rest : touch;
    for (const p of j.base) if (j.fixed.gap(add(j.C, G.turned(pose.m, sub(add(p, move), j.C))), need) < need) return true;
    for (const p of j.head) if (j.moving.gap(sub(add(j.C, G.back(pose.m, sub(p, j.C))), move), need) < need) return true;
  }
  return false;
}
function seat(j) {
  const V = j.cup.vertices, along = G.long(V, sub(mean(V), j.C)), way = LEVEL[j.digit.kind] ? unit([along[0], 0, along[2]]) : along;
  const up = unit(cross(way, j.axis)), wide = cross(up, way), s = V.map(p => dot(p, way)), lo = Math.min(...s), hi = Math.max(...s);
  let part = 0.3, end = [];
  while (end.length < 6 && part <= 1) { end = V.filter((p, i) => s[i] - lo <= (hi - lo) * part); part += 0.1; }
  const middle = dir => { const x = end.map(p => dot(p, dir)); return (Math.max(...x) + Math.min(...x)) / 2; };
  const across = ACROSS[j.digit.kind] ? add(scale(wide, dot(j.C, wide) - middle(wide)), scale(up, dot(j.C, up) - middle(up))) : [0, 0, 0];
  let near = -j.radius * 3, far = j.radius * 3;
  for (let i = 0; i < 18; i++) { const depth = (near + far) / 2; if (tight(j, add(across, scale(way, depth)), SPACE * j.radius, TOUCH * j.radius)) near = depth; else far = depth; }
  return add(across, scale(way, far));
}
function gaps(body, id) {
  const { digit } = Q.PARTS[Q.partOf(id)], meta = J.meta(body, id), names = [`${digit.ball}_R`, `${digit.cup}_R`], out = [];
  for (const { values } of poses(meta)) {
    J.resetValues(body); J.setValue(body, id, values); J.sync(body);
    const [ball, cup] = names.map(name => { const mesh = body.namedObjects.get(name); return { vertices: mesh.vertices.map(p => R.posedBonePoint(p, body, name)), faces: mesh.faces }; });
    const pivot = P.jointPoint(body, id), reach = body.stockBalls[id].radius * 3.5, a = G.solid(ball), b = G.solid(cup);
    let least = reach;
    for (const p of G.samples(cup)) if (len(sub(p, pivot)) <= reach) least = Math.min(least, a.gap(p, least));
    for (const p of G.samples(ball)) if (len(sub(p, pivot)) <= reach) least = Math.min(least, b.gap(p, least));
    out.push(least);
  }
  J.resetValues(body); J.sync(body);
  return { rest: out[0], least: Math.min(...out), most: Math.max(...out) };
}
function report(sex, body, title) {
  console.log(`${sex}: ${title}: gap between the two bones of a joint in mm: at rest, smallest and widest over its range`);
  let worst = Infinity;
  for (const id of IDS) { const g = gaps(body, id); worst = Math.min(worst, g.least); console.log(`  ${id.padEnd(11)} ${mm(g.rest).padStart(6)} ${mm(g.least).padStart(6)} ${mm(g.most).padStart(6)}`); }
  return worst;
}
for (const sex of ['male', 'female']) {
  const src = H.loadSource(ctx, sex, inDir), height = src.rawMeta.default_height_m, touched = new Set();
  let body = H.makeBody(ctx, src, sex, height);
  J.sync(body);
  report(sex, body, 'as loaded');
  if (check) continue;
  for (let round = 0; round < ROUNDS; round++) {
    const names = body.meshes.map(m => m.name), total = {};
    let most = 0;
    for (const id of IDS) {
      const j = joint(body, id), move = seat(j), before = total[`${j.digit.ball}_R`] || [0, 0, 0];
      most = Math.max(most, len(move));
      total[`${j.digit.cup}_R`] = add(before, move);
    }
    console.log(`${sex}: round ${round + 1}: largest move of a bone against the bone before it ${mm(most)} mm`);
    if (most < DONE) break;
    for (const [name, move] of Object.entries(total)) {
      if (len(move) < 1e-9) continue;
      B.setTransform(body.boneTransforms, name, { translation: move, rotation: [0, 0, 0] }, names, true);
      touched.add(name); touched.add(name.replace(/_R$/, '_L'));
    }
    T.applyTemplateToSource(src, T.bakeBodyIntoTemplate(src, body), true);
    body = H.makeBody(ctx, src, sex, height);
    J.sync(body);
  }
  if (!touched.size) { console.log(`${sex}: nothing to move`); continue; }
  const out = T.buildBaselineExport(src);
  fs.mkdirSync(outDir, { recursive: true });
  const obj = W.minimalObj(fs.readFileSync(path.join(inDir, out.objName), 'utf8'), out.objText);
  fs.writeFileSync(path.join(outDir, out.objName), obj.text);
  fs.writeFileSync(path.join(outDir, out.jsonName), W.minimalJson(fs.readFileSync(path.join(inDir, out.jsonName), 'utf8'), out.meta, [...touched]));
  console.log(`${sex}: wrote ${out.objName} and ${out.jsonName}, changed OBJ lines ${obj.changed}`);
  const again = H.makeBody(ctx, H.loadSource(ctx, sex, outDir), sex, height);
  J.sync(again);
  report(sex, again, 'as written');
}
