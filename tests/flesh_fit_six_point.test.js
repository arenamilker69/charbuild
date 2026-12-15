'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const fit = require('../skeleton_fit_flesh_fit.js');
const geom = require('../skeleton_fit_flesh_fit_geom.js');

function readMeshes(names) {
  const wanted = new Set(names), out = {};
  let current = null, globalVertex = 0;
  for (const line of fs.readFileSync(path.join(__dirname, '..', 'standard_blue_male.obj'), 'utf8').split(/\r?\n/)) {
    const parts = line.trim().split(/\s+/);
    if (parts[0] === 'o') {
      current = wanted.has(parts[1]) ? (out[parts[1]] = { vertices: [], faces: [], start: globalVertex }) : null;
    } else if (parts[0] === 'v') {
      if (current) current.vertices.push(parts.slice(1, 4).map(Number));
      globalVertex++;
    } else if (parts[0] === 'f' && current) {
      const ids = parts.slice(1).map(x => Number(x.split('/')[0]) - 1 - current.start);
      for (let i = 1; i + 1 < ids.length; i++) current.faces.push([ids[0], ids[i], ids[i + 1]]);
    }
  }
  return out;
}

for (const name of ['Tibia_R', 'Femur_R', 'Humerus_R', 'Pelvis_R']) {
  test(`${name} returns six contained points near the triangle surface`, async () => {
    const mesh = readMeshes([name])[name];
    const points = await fit.fitHexParallel(mesh.vertices, false, 0, 6, mesh.faces);
    const topo = geom.topoFor(points, false);
    const nearest = geom.buildNearestIndex(mesh.vertices, mesh.faces);
    const violation = geom.maxViolation(points, mesh.vertices, topo.tris);
    const ranges = [0, 1, 2].map(k => Math.max(...mesh.vertices.map(p => p[k])) - Math.min(...mesh.vertices.map(p => p[k])));
    const distanceLimit = Math.hypot(...ranges) * 0.1;
    assert.equal(points.length, 6);
    assert.ok(violation <= 1e-5, `full-mesh containment violation: ${violation}`);
    const distances = points.map(point => nearest(point).distance);
    assert.ok(distances.every(Number.isFinite), 'surface distances must be finite');
    const meanDistance = distances.reduce((sum, distance) => sum + distance, 0) / distances.length;
    assert.ok(meanDistance <= distanceLimit * 1.2, `mean surface distance ${meanDistance} is not sufficiently close to the mesh`);
  });
}
