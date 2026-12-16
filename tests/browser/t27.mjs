import { start, sleep } from './lib.mjs';
const c = await start('http://127.0.0.1:8000/skeleton_fit.html', { width: 1500, height: 1400 });
const { page, errors } = c;
let fails = 0, checks = 0;
const ok = (cond, label, extra = '') => { checks++; if (!cond) { fails++; console.log('FAIL', label, extra); } else console.log('ok  ', label); };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;
const sum = list => list.reduce((a, b) => a + b, 0);
const st = () => page.evaluate(() => { const b = selectedBody(), J = SkeletonFitJoints, T = SkeletonFitJointTable; const box = b.partBounds.get('Head'), R = SkeletonFitRig;
  return { v: Object.fromEntries(T.SPINE.map(id => [id, J.value(b, id)])), meta: JSON.parse(JSON.stringify(Object.fromEntries(T.SPINE.map(id => [id, b.jointMeta[id]])))), alerts: b.jointAlerts ? [...b.jointAlerts] : [], tint: [...(b.jointTint || [])],
    nose: R.posedBonePoint([0, box.center[1], box.max[2]], b, 'Head'), top: R.posedBonePoint([0, box.max[1], box.center[2]], b, 'Head'), noseRest: [0, box.center[1], box.max[2]], topRest: [0, box.max[1], box.center[2]],
    at: Object.fromEntries(['Head', 'C4', 'C7', 'T1', 'T6', 'Rib6_L', 'Sternum', 'T12', 'L3', 'L5', 'Sacrum', 'Pelvis_L', 'Humerus_L', 'Femur_L'].map(n => [n, R.posedBonePoint(b.partBounds.get(n).center, b, n)])) }; });
const ui = () => page.evaluate(() => { const q = k => document.querySelector(k), grids = [...document.querySelectorAll('.joints-range')], own = grids[0], whole = grids[1]; const text = n => (n ? n.textContent : '');
  return { sel: q('#jointList').value, bone: q('select[data-k="bone"]').value, auto: q('select[data-k="parent"]').options[0].textContent, chips: [...document.querySelectorAll('.joints-chip')].map(n => n.firstChild.textContent),
    names: own ? [...own.querySelectorAll('.jr-axis')].map(text) : [], nums: own ? [...own.querySelectorAll('input[type=number]')].map(n => Number(n.value)) : [], outs: own ? [...own.querySelectorAll('output')].map(text) : [],
    heading: text(q('.joints-sub')), region: whole ? { names: [...whole.querySelectorAll('.jr-axis')].map(text), ends: [...whole.querySelectorAll('input[type=number]')].map(n => Number(n.value)), heads: [...whole.querySelectorAll('.jr-h')].map(text), ks: [...whole.querySelectorAll('input[type=number]')].map(n => n.dataset.k), locked: [...whole.querySelectorAll('input[type=number]')].map(n => n.disabled), outs: [...whole.querySelectorAll('output')].map(text), keys: [...whole.querySelectorAll('input[type=range]')].map(n => n.dataset.k), values: [...whole.querySelectorAll('input[type=range]')].map(n => Number(n.value)), off: [...whole.querySelectorAll('input[type=range]')].map(n => n.disabled) } : null,
    buttons: [...document.querySelectorAll('.joints-editor > .joints-set:last-of-type .joints-actions button, .joints-editor .joints-set .joints-actions button')].map(text).filter(t => !/^Add selected|^Clear$/.test(t)), notes: [...document.querySelectorAll('.joints-set .small')].map(text).join(' | '), info: [...document.querySelectorAll('.joints-readonly')].map(text).join(' | '), status: text(q('.joints-msg span')), undo: [...document.querySelectorAll('.joints-card button')].some(n => n.textContent.trim() === 'Undo' && !n.hidden), grids: grids.length }; });
const region = async (i, v) => { await page.evaluate((i, v) => { const n = document.querySelector(`.joints-range input[data-k="region${i}"]`); n.value = String(v); n.dispatchEvent(new Event('input', { bubbles: true })); }, i, v); await sleep(200); };
const typeSelect = async v => { await page.evaluate(v => { const n = [...document.querySelectorAll('.joints-set select')].find(s => [...s.options].some(o => o.value === 'ball') && [...s.options].some(o => o.value === 'hinge')); n.value = v; n.dispatchEvent(new Event('change', { bubbles: true })); }, v); await sleep(250); };
const NECK = ['c0c1', 'c1c2', 'c2c3', 'c3c4', 'c4c5', 'c5c6', 'c6c7', 'c7t1'], CHEST = ['t1t2', 't2t3', 't3t4', 't4t5', 't5t6', 't6t7', 't7t8', 't8t9', 't9t10', 't10t11', 't11t12', 't12l1'], BACK = ['l1l2', 'l2l3', 'l3l4', 'l4l5', 'l5s1'];

await page.keyboard.press('j'); await sleep(250);
await c.pickJoint('c3c4');
let u = await ui(), s = await st();
const rest = s;
ok(u.sel === 'c3c4' && u.bone === 'C4' && u.auto === 'Automatic: Neck C4–C5' && u.chips.join() === 'C3' && /It also carries Neck C2–C3\. 5 bones move in total/.test(u.notes) && /on the midline, so it has no other side/.test(u.info), 'C3–C4: point on C4, carried by C4–C5, moves C3, carries the joint above; five bones in total', JSON.stringify([u.bone, u.auto, u.chips, u.notes.slice(0, 400)]));
ok(u.names.join() === 'Bend,Turn,Tilt' && u.nums.join() === '-6.1,8.8,-4,4,-6.2,6.2' && u.outs.join() === '0°,0°,0°', 'its rows are Bend, Turn and Tilt with the limits of the table', JSON.stringify([u.names, u.nums, u.outs]));
ok(u.heading === 'Whole neck: all 8 joints together' && u.region.names.join() === 'Bend,Turn,Tilt' && u.region.ends.join() === '-58.3,57.2,-61.8,61.8,-34.3,34.3' && u.region.heads.join() === 'Min,Move to test,Max' && u.region.ks.join() === 'regionmin0,regionmax0,regionmin1,regionmax1,regionmin2,regionmax2' && u.region.locked.every(x => !x) && u.region.keys.join() === 'region0,region1,region2' && u.region.outs.join() === '0°,0°,0°' && u.region.off.every(x => !x), 'the whole-neck sliders show the sums of the eight joints', JSON.stringify([u.heading, u.region]));
ok(u.buttons.join('|') === 'Straighten the neck|Restore neck limits|Reset joint|Restore defaults' && /Change a Min or Max here and the limits of all these joints change in proportion/.test(u.notes) && /Bend is forward \(\+\) and back \(−\), Turn is to the left \(\+\) and right \(−\), Tilt is to the right \(\+\) and left \(−\)/.test(u.notes) && /Every joint takes the share of the movement that its own range allows/.test(u.notes), 'buttons and the two notes', JSON.stringify([u.buttons, u.notes.slice(-300)]));
ok(s.tint.slice().sort().join() === 'C1,C2,C3,Head,Jaw', 'the five moved bones are tinted', s.tint.join());

await c.setRange(0, 5); s = await st(); u = await ui();
ok(s.v.c3c4.join() === '5,0,0' && s.nose[2] > rest.nose[2] && s.top[2] - rest.top[2] > 0.005 && s.nose[1] < rest.nose[1] && dist(s.at.C4, rest.at.C4) === 0 && dist(s.at.Head, rest.at.Head) > 0.003 && u.outs[0] === '5°' && u.region.outs[0] === '5°' && s.alerts.length === 0, 'Bend +5 at one joint tips the head forward; the vertebra below stays; the whole-neck readout follows', JSON.stringify([s.v.c3c4, u.outs, u.region.outs]));
await c.setRange(0, 0);

await region(0, 30); s = await st(); u = await ui();
const share = 30 / 57.2, forward = { c0c1: 3.5, c1c2: 8.1, c2c3: 5.6, c3c4: 8.8, c4c5: 11.4, c5c6: 10.1, c6c7: 7.3, c7t1: 2.4 };
ok(NECK.every(id => near(s.v[id][0], share * s.meta[id].limits.max[0], 1e-5) && s.v[id][1] === 0 && s.v[id][2] === 0) && near(sum(NECK.map(id => s.v[id][0])), 30, 1e-4) && NECK.every(id => s.meta[id].limits.max[0] === forward[id]) && [...CHEST, ...BACK].every(id => s.v[id].join() === '0,0,0'), 'whole neck Bend 30: every joint takes the same share of its own forward limit, the sum is 30, chest and lower back stay', JSON.stringify(NECK.map(id => s.v[id][0])));
ok(u.region.outs[0] === '30°' && u.outs[0] === `${Math.round(share * 8.8 * 10) / 10}°` && s.top[2] - rest.top[2] > 0.08 && s.top[1] < rest.top[1] && near(s.top[0], 0, 1e-9) && dist(s.at.T1, rest.at.T1) === 0 && s.alerts.length === 0, 'the head goes forward and down, nothing sideways, T1 stays', JSON.stringify([u.region.outs, u.outs, (s.top[2] - rest.top[2]) * 1000]));
await c.view(-1.35, 0.05, 1.1, await page.evaluate(() => { const b = selectedBody(); return SkeletonFitRig.transformLocalToWorld(b, SkeletonFitPose.jointPoint(b, 'c4c5')); })); await sleep(300);
await c.shot('t27_neck_forward');
await region(0, -58.3); s = await st(); u = await ui();
ok(NECK.every(id => near(s.v[id][0], s.meta[id].limits.min[0], 1e-6)) && u.region.outs[0] === '-58.3°' && s.top[2] < rest.top[2] - 0.1 && s.alerts.length === 0, 'whole neck Bend at its lowest: every joint at its backward limit', JSON.stringify(NECK.map(id => s.v[id][0])));
await region(0, 0);
await region(1, 40); s = await st(); u = await ui();
ok(near(sum(NECK.map(id => s.v[id][1])), 40, 1e-4) && near(s.v.c1c2[1], 40 / 61.8 * 38.5, 1e-5) && s.nose[0] > 0.03 && u.region.outs[1] === '40°' && NECK.every(id => s.v[id][0] === 0 && s.v[id][2] === 0), 'whole neck Turn +40: the face turns to the body\'s left (+x); most of it comes from C1–C2', JSON.stringify([NECK.map(id => s.v[id][1]), s.nose]));
await region(1, -40); s = await st();
ok(near(sum(NECK.map(id => s.v[id][1])), -40, 1e-4) && s.nose[0] < -0.03, 'Turn −40: to the right', JSON.stringify(s.nose));
await region(1, 0);
await region(2, 20); s = await st(); u = await ui();
ok(near(sum(NECK.map(id => s.v[id][2])), 20, 1e-4) && s.top[0] < -0.02 && u.region.outs[2] === '20°', 'whole neck Tilt +20: the top of the head goes to the body\'s right (−x)', JSON.stringify(s.top));
await region(0, 25); await region(1, 30); s = await st(); u = await ui();
ok(near(sum(NECK.map(id => s.v[id][0])), 25, 1e-4) && near(sum(NECK.map(id => s.v[id][1])), 30, 1e-4) && near(sum(NECK.map(id => s.v[id][2])), 20, 1e-4) && u.region.outs.join() === '25°,30°,20°' && s.alerts.length === 0, 'the three whole-neck sliders work together', JSON.stringify(u.region.outs));
await c.shot('t27_neck_mixed');

await c.pickJoint('t6t7'); u = await ui();
ok(u.bone === 'T7' && u.auto === 'Automatic: Chest T7–T8' && u.chips.slice().sort().join() === 'Rib6_L,Rib6_R,T6' && u.heading === 'Whole chest: all 12 joints together' && u.region.ends.join() === '-14.3,17.4,-21.4,21.4,-17.8,17.8' && u.nums.join() === '-0.9,1.2,-1.9,1.9,-1.1,1.1' && u.buttons[0] === 'Straighten the chest', 'T6–T7 moves T6 with its rib pair; whole-chest sums 17.4 / 14.3, 21.4, 17.8', JSON.stringify([u.bone, u.auto, u.chips, u.heading, u.region.ends, u.nums]));
await c.pickJoint('t4t5'); u = await ui();
ok(u.chips.slice().sort().join() === 'Rib4_L,Rib4_R,Sternum,T4' && u.bone === 'T5', 'T4–T5 also moves the breastbone', u.chips.join());
await region(1, 21.4); s = await st();
ok(CHEST.every(id => near(s.v[id][1], s.meta[id].limits.max[1], 1e-6)) && near(sum(NECK.map(id => s.v[id][0])), 25, 1e-4) && dist(s.at.L3, rest.at.L3) === 0 && dist(s.at.T12, rest.at.T12) > 1e-6 && dist(s.at.Sternum, rest.at.Sternum) > 0.005 && dist(s.at.Humerus_L, rest.at.Humerus_L) > 0.02 && s.alerts.length === 0, 'whole chest Turn at its limit: every chest joint at its limit, ribs, breastbone and arms go along, the neck keeps its pose, the lower back stays', JSON.stringify(CHEST.map(id => s.v[id][1])));

await c.pickJoint('l3l4'); u = await ui();
ok(u.bone === 'L4' && u.auto === 'Automatic: Lower back L4–L5' && u.chips.join() === 'L3' && u.heading === 'Whole lower back: all 5 joints together' && u.region.ends.join() === '-16,52,-6,6,-19.5,19.5' && u.nums.join() === '-1,12,-1.5,1.5,-5,5' && u.buttons[0] === 'Straighten the lower back', 'L3–L4: whole-lower-back sums 52 / 16, 6, 19.5', JSON.stringify([u.bone, u.auto, u.chips, u.heading, u.region.ends, u.nums]));
await region(0, 52); s = await st();
ok(BACK.every(id => near(s.v[id][0], s.meta[id].limits.max[0], 1e-6)) && dist(s.at.Sacrum, rest.at.Sacrum) === 0 && dist(s.at.Pelvis_L, rest.at.Pelvis_L) === 0 && dist(s.at.Femur_L, rest.at.Femur_L) === 0 && s.at.Head[2] - rest.at.Head[2] > 0.3 && s.alerts.length === 0, 'whole lower back Bend 52: the trunk bends forward over a pelvis and legs that stay', JSON.stringify([(s.at.Head[2] - rest.at.Head[2]) * 1000]));
await c.view(-1.35, 0.05, 2.9); await sleep(300);
await c.shot('t27_all_bent');
await c.btn('Straighten the lower back'); s = await st(); u = await ui();
ok(BACK.every(id => s.v[id].join() === '0,0,0') && CHEST.every(id => near(s.v[id][1], s.meta[id].limits.max[1], 1e-6)) && near(sum(NECK.map(id => s.v[id][0])), 25, 1e-4) && u.region.outs.join() === '0°,0°,0°', 'Straighten the lower back resets its five joints and leaves chest and neck as they are', JSON.stringify(BACK.map(id => s.v[id])));
await c.pickJoint('t6t7'); await c.btn('Straighten the chest'); await c.pickJoint('c3c4'); await c.btn('Straighten the neck'); s = await st();
ok([...NECK, ...CHEST, ...BACK].every(id => s.v[id].join() === '0,0,0') && dist(s.at.Head, rest.at.Head) < 1e-12 && dist(s.top, rest.top) < 1e-12, 'all three straightened: the body is back in its rest pose');

await c.setNum('.joints-range input[type=number]', 1, 10); s = await st(); u = await ui();
ok(s.meta.c3c4.limits.max[0] === 10 && u.region.ends[1] === 58.4 && u.undo && !/mirrored/.test(u.status), 'a wider forward limit on C3–C4 (8.8 to 10) raises the whole-neck sum to 58.4 and offers Undo; no mirroring', JSON.stringify([u.region.ends, u.status]));
await region(0, 58.4); s = await st();
ok(near(s.v.c3c4[0], 10, 1e-6) && near(sum(NECK.map(id => s.v[id][0])), 58.4, 1e-4), 'and the whole-neck slider uses it', JSON.stringify(NECK.map(id => s.v[id][0])));
await c.btn('Restore defaults'); s = await st(); u = await ui();
ok(s.meta.c3c4.limits.max[0] === 8.8 && u.region.ends[1] === 57.2 && near(s.v.c3c4[0], 8.8, 1e-6) && s.alerts.length === 0 && /Neck C3–C4 is back to its default/.test(u.status), 'Restore defaults brings 8.8 back and pulls the joint into it', JSON.stringify([s.v.c3c4, u.status]));
await c.btn('Straighten the neck');
await typeSelect('fixed'); s = await st(); u = await ui();
ok(s.meta.c3c4.type === 'fixed' && u.grids === 0 && !u.heading && !u.buttons.includes('Straighten the neck'), 'a locked spine joint has no rows and no whole-neck sliders', JSON.stringify([u.grids, u.buttons]));
await c.pickJoint('c4c5'); u = await ui();
ok(u.region.ends.join() === '-52.2,48.4,-57.8,57.8,-28.1,28.1', 'the other neck joints share what is left: the sums drop by the locked joint (8.8, 6.1, 4, 6.2)', JSON.stringify(u.region.ends));
await region(0, 48.4); s = await st();
ok(s.v.c3c4.join() === '0,0,0' && near(sum(NECK.map(id => s.v[id][0])), 48.4, 1e-4) && s.alerts.length === 0, 'the locked joint stays at rest while the others bend', JSON.stringify(NECK.map(id => s.v[id][0])));
await c.btn('Straighten the neck');
await c.pickJoint('c3c4'); await c.btn('Restore defaults'); s = await st(); u = await ui();
ok(s.meta.c3c4.type === 'ball' && u.region.ends[1] === 57.2, 'Restore defaults makes it a ball joint again');

await c.pickJoint('kneeL');
await c.view(-1.5708, 0.0, 0.9, await page.evaluate(() => { const b = selectedBody(); return SkeletonFitRig.transformLocalToWorld(b, SkeletonFitPose.jointPoint(b, 'c4c5')); })); await sleep(300);
const marks = await page.evaluate(() => { const b = selectedBody(), rect = canvas.getBoundingClientRect(); return Object.fromEntries(SkeletonFitJointTable.SPINE.slice(0, 9).map(id => [id, SkeletonFitCamera.projectPoint(camera, SkeletonFitRig.transformLocalToWorld(b, SkeletonFitPose.jointPoint(b, id)), rect)])); });
const gaps = NECK.slice(0, 7).map((id, i) => Math.hypot(marks[id][0] - marks[NECK[i + 1]][0], marks[id][1] - marks[NECK[i + 1]][1]));
console.log('   neck marker spacing on screen (px):', gaps.map(g => g.toFixed(0)).join(' '));
for (const id of ['c5c6', 'c2c3', 'c7t1']) {
  await c.click(marks[id][0], marks[id][1]); u = await ui();
  ok(u.sel === id, `a click on the ${id} marker selects it`, u.sel);
}
await c.shot('t27_markers');
await page.select('#posePreset', 'sitting'); await region(0, 30); await c.btn('Apply pose'); s = await st();
ok([...NECK, ...CHEST, ...BACK].every(id => s.v[id].join() === '0,0,0') && s.alerts.length === 0, 'a pose preset resets the spine: presets do not bend it');
await c.btn('Undo'); s = await st();
ok(near(sum(NECK.map(id => s.v[id][0])), 30, 1e-4), 'Undo of the preset brings the bent neck back', JSON.stringify(NECK.map(id => s.v[id][0])));
const reach = async (limb, target) => { await page.select('#reachLimb', limb); await page.select('#reachTarget', target); await page.click('#checkReach'); await sleep(200); return page.$eval('#reachResult', n => n.textContent.replace(/\s+/g, ' ').trim()); };
await c.btn('Straighten the neck');
const reachRest = { neck: await reach('handL', 'neck'), head: await reach('handL', 'head'), chest: await reach('handL', 'chest'), pelvis: await reach('footL', 'pelvis') };
await page.evaluate(() => { const b = selectedBody(); SkeletonFitSpine.bend(b, 'neck', 0, 57.2); SkeletonFitSpine.bend(b, 'chest', 1, 21.4); SkeletonFitSpine.bend(b, 'back', 2, 19.5); commitBody(b); draw(); });
const reachBent = { neck: await reach('handL', 'neck'), head: await reach('handL', 'head'), chest: await reach('handL', 'chest'), pelvis: await reach('footL', 'pelvis') };
console.log('   reach check at rest:', JSON.stringify(reachRest).slice(0, 700));
console.log('   reach check bent   :', JSON.stringify(reachBent).slice(0, 700));
ok(Object.values(reachRest).concat(Object.values(reachBent)).every(t => /\d/.test(t) && !/NaN|undefined|Choose a limb/.test(t)) && reachBent.head !== reachRest.head && reachBent.pelvis === reachRest.pelvis, 'the reach check answers for head, neck, chest and pelvis on a straight and on a bent spine; the pelvis answer does not change', '');
await c.pickJoint('t6t7'); await c.btn('Straighten the chest'); await c.pickJoint('l3l4'); await c.btn('Straighten the lower back'); await c.pickJoint('c3c4'); await c.btn('Straighten the neck');
await page.evaluate(() => { const n = document.querySelector('input[data-k="region0"]'); n.value = '30'; n.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(200);
await page.evaluate(() => { const n = document.querySelector('input[data-k="region1"]'); n.value = '-20'; n.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(200);
s = await st(); const bentNeck = NECK.map(id => s.v[id].join());
await c.btn('Straighten the neck'); await sleep(200); s = await st();
ok(NECK.every(id => s.v[id].join() === '0,0,0') && /The neck is straight again\./.test(await c.status()), 'Straighten the neck says so in the status line', await c.status());
ok(await c.btn('Undo'), 'and offers Undo'); await sleep(300); s = await st();
ok(NECK.map(id => s.v[id].join()).join('|') === bentNeck.join('|') && near(sum(NECK.map(id => s.v[id][0])), 30, 1e-4) && near(sum(NECK.map(id => s.v[id][1])), -20, 1e-4), 'Undo bends the neck back exactly as it was', JSON.stringify(NECK.map(id => s.v[id])));
const setEnd = async (key, v) => { await page.evaluate((key, v) => { const n = document.querySelector(`input[data-k="${key}"]`); n.value = String(v); n.dispatchEvent(new Event('change', { bubbles: true })); }, key, v); await sleep(300); };
const stock = () => page.evaluate(() => { const b = selectedBody(), J = SkeletonFitJoints; return SkeletonFitJointTable.SPINE.filter(id => J.sameMeta(b.jointMeta[id], J.defaultMeta(b, id))); });
const slider = i => page.evaluate(i => { const n = document.querySelector(`input[data-k="region${i}"]`); return [Number(n.min), Number(n.max), Number(n.value)]; }, i);
const lim = (s, ids, side, axis) => ids.map(id => s.meta[id].limits[side][axis]);
const USUAL = { fwd: [3.5, 8.1, 5.6, 8.8, 11.4, 10.1, 7.3, 2.4] };
ok((await stock()).length === 25, 'before the first change every spine joint has its default limits');
await setEnd('regionmax0', 40); s = await st(); u = await ui();
let now = lim(s, NECK, 'max', 0);
ok(near(sum(now), 40, 1e-9) && now.every((n, i) => near(n, USUAL.fwd[i] * 40 / 57.2, 0.0101) && near(n * 100, Math.round(n * 100), 1e-9)), 'typing 40 as the forward limit of the whole neck: the eight limits add up to 40, each joint keeps its share', JSON.stringify(now));
ok(u.status === 'Bend of the whole neck is now -58.3° to 40°, shared by 8 joints in proportion.' && u.undo && u.region.ends.join() === '-58.3,40,-61.8,61.8,-34.3,34.3' && u.nums[1] === s.meta.c3c4.limits.max[0] && near(u.nums[1], 6.15, 0.011) && u.nums[0] === -6.1, 'the status says so, Undo is offered, the field keeps 40 and the selected joint shows its new limit', JSON.stringify([u.status, u.region.ends, u.nums]));
ok(near((await slider(0))[0], -58.3, 1e-9) && near((await slider(0))[1], 40, 1e-9) && near((await slider(0))[2], 30, 1e-4) && near(sum(NECK.map(id => s.v[id][0])), 30, 1e-4) && near(sum(NECK.map(id => s.v[id][1])), -20, 1e-4) && s.alerts.length === 0 && lim(s, NECK, 'min', 0).join() === '-21,-5.6,-3.9,-6.1,-8,-7,-5,-1.7' && lim(s, CHEST, 'max', 0).join() === '2.1,1.4,0.7,0.5,0.8,1.2,1,1.5,1.8,2,2.1,2.3',
  'the slider now ends at 40, the neck stays bent at 30, and the back limit and the chest are untouched', JSON.stringify([await slider(0), lim(s, NECK, 'min', 0)]));
const headAt30 = s.at.Head;
await setEnd('regionmax0', 20); s = await st(); u = await ui();
ok(near(sum(lim(s, NECK, 'max', 0)), 20, 1e-9) && near(sum(NECK.map(id => s.v[id][0])), 20, 1e-9) && NECK.every(id => s.v[id][0] === s.meta[id].limits.max[0]) && s.alerts.length === 0 && dist(s.at.Head, headAt30) > 0.01 && u.region.outs[0] === '20°' && /is now -58\.3° to 20°/.test(u.status),
  'a limit of 20 is below the bend of 30: the neck comes along to 20, nothing is flagged', JSON.stringify([sum(NECK.map(id => s.v[id][0])), u.region.outs, u.status]));
await c.btn('Undo'); await sleep(300); s = await st(); u = await ui();
ok(near(sum(lim(s, NECK, 'max', 0)), 40, 1e-9) && near(sum(NECK.map(id => s.v[id][0])), 30, 1e-4) && dist(s.at.Head, headAt30) < 1e-9 && u.region.ends[1] === 40, 'Undo: the limit is 40 again and the neck is back at 30', JSON.stringify([u.region.ends, sum(NECK.map(id => s.v[id][0]))]));
await setEnd('regionmin0', 25); s = await st(); u = await ui();
ok(near(sum(lim(s, NECK, 'min', 0)), -25, 1e-9) && lim(s, NECK, 'min', 0).every(n => n < 0) && u.region.ends[0] === -25 && /is now -25° to 40°/.test(u.status), 'a Min typed as 25 is taken as 25 back and shown as -25', JSON.stringify([lim(s, NECK, 'min', 0), u.status]));
await page.focus('input[data-k="regionmax1"]'); await page.keyboard.down('Control'); await page.keyboard.press('a'); await page.keyboard.up('Control'); await page.keyboard.type('45'); await page.keyboard.press('Enter'); await sleep(300); s = await st(); u = await ui();
ok(near(sum(lim(s, NECK, 'max', 1)), 45, 1e-9) && u.status === 'Turn of the whole neck is now -61.8° to 45°, shared by 8 joints in proportion.' && u.region.ends.join() === '-25,40,-61.8,45,-34.3,34.3', 'typed with the keyboard and Enter: the whole neck turns 45 to the left at most', JSON.stringify([u.status, u.region.ends]));
await c.shot('t27_region_limits');
ok((await stock()).filter(id => NECK.includes(id)).length === 0 && (await stock()).length === 17, 'all eight neck joints count as edited, the 17 others do not');
await c.btn('Restore neck limits'); await sleep(300); s = await st(); u = await ui();
ok((await stock()).length === 25 && u.status === 'Every joint of the neck has its default limits again.' && u.undo && u.region.ends.join() === '-58.3,57.2,-61.8,61.8,-34.3,34.3' && u.nums.join() === '-6.1,8.8,-4,4,-6.2,6.2' && near(sum(NECK.map(id => s.v[id][0])), 30, 1e-4),
  'Restore neck limits: every neck joint has its default limits again, the pose stays, Undo is offered', JSON.stringify([u.status, u.region.ends, u.nums]));
await c.btn('Undo'); await sleep(300); u = await ui();
ok(u.region.ends.join() === '-25,40,-61.8,45,-34.3,34.3' && (await stock()).length === 17, 'Undo brings the changed limits back', JSON.stringify(u.region.ends));
await c.btn('Restore neck limits'); await sleep(300);
await setEnd('regionmax0', 40); await setEnd('regionmax0', 57.2);
ok((await stock()).length === 25, 'typing the usual 57.2 again gives exactly the default limits');
await c.pickJoint('t6t7'); await setEnd('regionmax2', 10); s = await st(); u = await ui();
ok(near(sum(lim(s, CHEST, 'max', 2)), 10, 1e-9) && near(sum(lim(s, CHEST, 'min', 2)), -17.8, 1e-9) && u.status === 'Tilt of the whole chest is now -17.8° to 10°, shared by 12 joints in proportion.' && lim(s, NECK, 'max', 2).join() === '0.95,3.8,5.65,6.2,4.9,5,5.3,2.5',
  'the chest: 12 joints share a tilt of 10 to the right; the neck is untouched', JSON.stringify([lim(s, CHEST, 'max', 2), u.status]));
await c.pickJoint('l3l4'); await setEnd('regionmin1', 3); await setEnd('regionmax1', 3); s = await st(); u = await ui();
ok(near(sum(lim(s, BACK, 'max', 1)), 3, 1e-9) && near(sum(lim(s, BACK, 'min', 1)), -3, 1e-9) && u.status === 'Turn of the whole lower back is now -3° to 3°, shared by 5 joints in proportion.' && u.buttons.join('|') === 'Straighten the lower back|Restore lower back limits|Reset joint|Restore defaults', 'the lower back: a turn of 3 to each side', JSON.stringify([lim(s, BACK, 'max', 1), u.status, u.buttons]));
await c.btn('Restore lower back limits'); await c.pickJoint('t6t7'); await c.btn('Restore chest limits'); await sleep(200);
ok((await stock()).length === 25, 'both restored: every spine joint is at its defaults again');
await c.pickJoint('c3c4'); await typeSelect('fixed'); await sleep(200);
const fixedMeta = JSON.stringify((await st()).meta.c3c4);
await c.pickJoint('c4c5'); await setEnd('regionmax1', 30); s = await st(); u = await ui();
const seven = NECK.filter(id => id !== 'c3c4');
ok(near(sum(lim(s, seven, 'max', 1)), 30, 1e-9) && JSON.stringify(s.meta.c3c4) === fixedMeta && u.status === 'Turn of the whole neck is now -57.8° to 30°, shared by 7 joints in proportion.' && u.region.ends[3] === 30, 'with C3–C4 fixed, the seven other neck joints share a turn of 30 and the fixed joint is left alone', JSON.stringify([lim(s, seven, 'max', 1), u.status]));
await c.btn('Restore neck limits'); await sleep(200); s = await st();
ok((await stock()).length === 24 && JSON.stringify(s.meta.c3c4) === fixedMeta && /Every joint of the neck has its default limits again/.test(await c.status()), 'Restore neck limits restores the seven and leaves the fixed joint fixed');
await c.pickJoint('c3c4'); await c.btn('Restore defaults'); await sleep(300);
ok((await stock()).length === 25, 'Restore defaults on C3–C4: all 25 spine joints are at their defaults');
await c.pickJoint('c1c2'); await setEnd('regionmax1', 360); s = await st(); u = await ui();
ok(near(sum(lim(s, NECK, 'max', 1)), 360, 1e-9) && s.meta.c1c2.limits.max[1] === 180 && u.nums[3] === 180 && u.status === 'Turn of the whole neck is now -61.8° to 360°, shared by 8 joints in proportion.', 'a turn of 360 for the whole neck: C1–C2 stops at 180 and the others make up the rest', JSON.stringify([lim(s, NECK, 'max', 1), u.status]));
await setEnd('regionmax1', 61.8);
ok((await stock()).length === 25, 'typing 61.8 again gives the default limits back');
await c.pickJoint('c3c4'); await c.setNum('.joints-range input[type=number]', 0, 2); await sleep(200); s = await st();
ok(s.meta.c3c4.limits.min[0] === 2 && near(sum(lim(s, NECK, 'min', 0)), -50.2, 1e-9), 'C3–C4 gets a Min of +2 of its own');
await setEnd('regionmin0', 30); s = await st(); u = await ui();
ok(near(sum(lim(s, NECK, 'min', 0)), -30, 1e-9) && s.meta.c3c4.limits.min[0] === 2 && u.nums[0] === 2 && u.region.ends[0] === -30 && u.status === 'Bend of the whole neck is now -30° to 57.2°, shared by 7 joints in proportion.', 'a whole-neck Min of 30: C3–C4 keeps its own Min, the seven others make up the total', JSON.stringify([lim(s, NECK, 'min', 0), u.status]));
await c.btn('Restore neck limits'); await sleep(200);
ok((await stock()).length === 25, 'Restore neck limits: all 25 spine joints are at their defaults again');
console.log('checks', checks, 'fails', fails, 'errors', JSON.stringify(errors));
await c.browser.close();
