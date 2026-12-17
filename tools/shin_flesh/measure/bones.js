'use strict';
const fs = require('fs'), path = require('path');
const H = require('../../foot_flesh/load');
const { SEXES, HEIGHT } = require('../../foot_flesh/link');
const work = process.env.SHIN_WORK || path.join(__dirname, 'work');
fs.mkdirSync(work, { recursive: true });
for (const sex of SEXES) {
  const ctx = H.makeContext(), body = H.makeBody(ctx, H.loadSource(ctx, sex), sex, HEIGHT), bones = {};
  for (const name of ['Tibia', 'Fibula']) {
    const mesh = body.meshes.find(m => m.name === name + '_R');
    bones[name] = { v: mesh.vertices.map(p => p.map(x => +x.toFixed(6))), f: mesh.faces };
  }
  fs.writeFileSync(path.join(work, `leg_${sex}.json`), JSON.stringify({ bones }));
  console.log(sex, Object.entries(bones).map(([name, b]) => `${name} ${b.v.length} points`).join(', '));
}
