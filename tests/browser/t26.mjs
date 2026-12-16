import { start, sleep } from './lib.mjs';
import fs from 'fs';
const c = await start('http://127.0.0.1:8000/skeleton_fit.html', { width: 1500, height: 1400 });
const { page, errors } = c;
let fails = 0, checks = 0;
const ok = (cond, label, extra = '') => { checks++; if (!cond) { fails++; console.log('FAIL', label, extra); } else console.log('ok  ', label); };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;
const st = () => page.evaluate(() => { const b = selectedBody(), J = SkeletonFitJoints; return { value: J.value(b, 'jaw'), slide: b.jointSlide.jaw || null, euler: b.joints.jaw, meta: JSON.parse(JSON.stringify(b.jointMeta.jaw)), alerts: b.jointAlerts ? [...b.jointAlerts] : [], sex: b.sex, height: b.height, pivot: b.pivots.jaw }; });
const centres = names => page.evaluate(names => { const b = selectedBody(); return Object.fromEntries(names.map(n => [n, SkeletonFitRig.posedBonePoint(b.partBounds.get(n).center, b, n)])); }, names);
const ui = () => page.evaluate(() => { const q = k => document.querySelector(k); const rows = [...document.querySelectorAll('.joints-range')][0]; return {
  sel: q('#jointList').value, type: q('.joints-set select[aria-label="Joint type"]') ? q('.joints-set select[aria-label="Joint type"]').value : [...document.querySelectorAll('.joints-set select')].map(n => n.value).join(),
  names: [...rows.querySelectorAll('.jr-axis')].map(n => n.textContent), nums: [...rows.querySelectorAll('input[type=number]')].map(n => Number(n.value)),
  ranges: [...rows.querySelectorAll('input[type=range]')].map(n => ({ min: Number(n.min), max: Number(n.max), value: Number(n.value), off: n.disabled })), outs: [...rows.querySelectorAll('output')].map(n => n.textContent), bad: [...rows.querySelectorAll('output.bad')].length,
  track: [...document.querySelectorAll('.joints-track input')].map(n => Number(n.value)), trackText: [...document.querySelectorAll('.joints-track span')].map(n => n.textContent), keys: [...document.querySelectorAll('.joints-track input')].map(n => n.dataset.k),
  notes: [...document.querySelectorAll('.joints-set .small')].map(n => n.textContent).join(' | '), info: [...document.querySelectorAll('.joints-readonly')].map(n => n.textContent).join(' | '), status: q('.joints-msg span').textContent, undo: [...document.querySelectorAll('.joints-card button')].some(n => n.textContent.trim() === 'Undo' && !n.hidden),
  axisLabel: [...document.querySelectorAll('.joints-set label, .joints-set .field-label, .joints-set span, .joints-set b')].map(n => n.textContent).find(t => /Opens about this axis/.test(t)) || '' }; });
const track = async (i, v) => { await page.evaluate((i, v) => { const n = document.querySelector(`.joints-track input[data-k="track${i}"]`); n.value = v; n.dispatchEvent(new Event('change', { bubbles: true })); }, i, String(v)); await sleep(200); };
const typeSelect = async v => { await page.evaluate(v => { const n = [...document.querySelectorAll('.joints-set select')].find(s => [...s.options].some(o => o.value === 'jaw') && [...s.options].some(o => o.value === 'hinge')); n.value = v; n.dispatchEvent(new Event('change', { bubbles: true })); }, v); await sleep(250); };

await page.keyboard.press('j'); await sleep(250);
await c.pickJoint('jaw');
let u = await ui(), s = await st();
ok(u.sel === 'jaw' && u.names.join() === 'Open,Forward,Side' && u.nums.join() === '0,33,-1,11,-10,10' && u.outs.join() === '0°,0 mm,0 mm' && u.bad === 0, 'jaw rows: Open in degrees, Forward and Side in millimetres, with the table limits', JSON.stringify([u.names, u.nums, u.outs]));
ok(u.track.join() === '15,40,8,106.5' && u.keys.join() === 'track0,track1,track2,track3' && /Knob slide of a fully open jaw \(mm\)/.test(u.trackText[0]) && /Slope of the slide, down from level \(°\)/.test(u.trackText[1]) && /Inward turn of a side slide \(°\)/.test(u.trackText[2]) && /Distance between the knobs \(mm\)/.test(u.trackText[3]), 'four track fields with their units', JSON.stringify([u.track, u.trackText]));
ok(/opening wide leaves no room to go forward or sideways/.test(u.notes) && /Jaw joint|jaw/.test(u.type) && /on the midline, so it has no other side/.test(u.info) && /Opens about this axis, which runs through both knobs/.test(u.axisLabel), 'the editor explains the sliding and names the axis', JSON.stringify([u.type, u.axisLabel, u.notes.slice(-200)]));
ok(u.ranges[0].min === 0 && u.ranges[0].max === 33 && u.ranges[1].min === -1 && u.ranges[1].max === 11 && u.ranges[2].min === -10 && u.ranges[2].max === 10 && u.ranges.every(r => !r.off), 'closed mouth: every test slider has its whole range', JSON.stringify(u.ranges));

const rest = await centres(['Jaw', 'Head']);
await c.setRange(1, 5); s = await st(); u = await ui();
let now = await centres(['Jaw', 'Head']);
const d = [0, 1, 2].map(i => (now.Jaw[i] - rest.Jaw[i]) * 1000), cs = Math.cos(40 * Math.PI / 180), sn = Math.sin(40 * Math.PI / 180);
ok(s.value.join() === '0,0.005,0' && JSON.stringify(s.slide) === '[0.005,0]' && s.euler.join() === '0,0,0' && near(d[0], 0, 1e-6) && near(d[1], -5 * sn, 1e-6) && near(d[2], 5 * cs, 1e-6) && dist(now.Head, rest.Head) === 0 && s.alerts.length === 0, 'Forward 5 mm: the jaw slides 5 mm along the track, 40° down from level, the skull stays', JSON.stringify([s.value, d]));
ok(u.outs.join() === '0°,5 mm,0 mm' && near(u.ranges[2].min, -10, 1e-9) && near(u.ranges[2].max, 10, 1e-9), 'the readout shows 5 mm; the side slider still has its limits (10 mm of room left)', JSON.stringify([u.outs, u.ranges[2]]));
await c.setRange(1, 11); await c.setRange(2, 10); s = await st(); u = await ui();
ok(s.value.join() === '0,0.011,0.004' && near(u.ranges[2].min, -4, 1e-9) && near(u.ranges[2].max, 4, 1e-9) && u.outs[2] === '4 mm', 'Forward 11 mm leaves 4 mm of room, so Side stops at 4 mm', JSON.stringify([s.value, u.ranges[2], u.outs]));
await c.setRange(1, 0); await c.setRange(2, 0);
await c.setRange(2, 6); s = await st(); now = await centres(['Jaw', 'Head']);
const side = [0, 1, 2].map(i => (now.Jaw[i] - rest.Jaw[i]) * 1000);
ok(s.value.join() === '0,0,0.006' && side[0] > 1 && Math.abs(side[1]) < 6 && dist(now.Head, rest.Head) === 0, 'Side +6 mm swings the jaw toward +x (the body\'s left)', JSON.stringify(side));
await c.setRange(2, -6); s = await st(); now = await centres(['Jaw', 'Head']);
const other = [0, 1, 2].map(i => (now.Jaw[i] - rest.Jaw[i]) * 1000);
ok(s.value.join() === '0,0,-0.006' && near(other[0], -side[0], 1e-6) && near(other[1], side[1], 1e-6) && near(other[2], side[2], 1e-6), 'Side −6 mm is its mirror image', JSON.stringify([side, other]));
await c.setRange(2, 0);

await c.setRange(1, 4); await c.setRange(2, 2); await c.setRange(0, 33); s = await st(); u = await ui();
ok(s.value.join() === '33,0,0' && s.slide === null && u.ranges[2].off && u.ranges[1].max === 0 && u.ranges[1].min === -1 && !u.ranges[1].off && u.outs.join() === '33°,0 mm,0 mm', 'opening fully takes the slide away: Side is locked and Forward can only go back', JSON.stringify([s.value, u.ranges, u.outs]));
const wide = await centres(['Jaw', 'Head']);
ok(rest.Jaw[1] - wide.Jaw[1] > 0.02 && wide.Jaw[2] - rest.Jaw[2] > -0.03 && dist(wide.Head, rest.Head) === 0, 'the open jaw hangs lower', JSON.stringify([rest.Jaw, wide.Jaw]));
await c.view(-1.5708, 0.02, 0.55, await page.evaluate(() => { const b = selectedBody(); return SkeletonFitRig.transformLocalToWorld(b, SkeletonFitPose.jointPoint(b, 'jaw')); })); await sleep(300);
await c.shot('t26_open');
await c.setRange(0, 20); await c.setRange(1, 3); await c.setRange(2, 1); s = await st();
ok(s.value.join() === '20,0.003,0.001' && s.alerts.length === 0, 'half open with a forward and a side slide', JSON.stringify(s.value));
await c.shot('t26_half');
const posed = await centres(['Jaw']);

await c.setNum('.joints-range input[type=number]', 3, 2); s = await st(); u = await ui();
ok(s.meta.limits.max[1] === 0.002 && s.value.join() === '20,0.002,0.001' && u.undo && u.nums[3] === 2 && !/mirrored/.test(u.status), 'a tighter Forward limit pulls the slide back to it and offers Undo; nothing is mirrored', JSON.stringify([s.meta.limits, s.value, u.status]));
await c.btn('Undo'); s = await st(); u = await ui(); now = await centres(['Jaw']);
ok(s.meta.limits.max[1] === 0.011 && s.value.join() === '20,0.003,0.001' && dist(now.Jaw, posed.Jaw) < 1e-12 && u.nums[3] === 11 && /Undone/.test(u.status), 'Undo brings back the limit, the opening and both slides', JSON.stringify([s.meta.limits, s.value, u.status]));

await track(0, 6); s = await st(); u = await ui();
ok(s.meta.track[0] === 0.006 && near(s.value[1], 0.006 * (1 - 20 / 33), 1e-6) && s.value[2] === 0 && s.value[0] === 20 && u.undo && u.track[0] === 6, 'a shorter knob slide leaves less room: Forward is cut, Side goes to zero', JSON.stringify([s.meta.track, s.value]));
await c.btn('Undo'); s = await st(); now = await centres(['Jaw']);
ok(s.meta.track[0] === 0.015 && s.value.join() === '20,0.003,0.001' && dist(now.Jaw, posed.Jaw) < 1e-12, 'Undo of a track edit restores track and pose', JSON.stringify([s.meta.track, s.value]));
await track(1, 0); s = await st(); now = await centres(['Jaw']);
ok(s.meta.track[1] === 0 && s.value.join() === '20,0.003,0.001' && now.Jaw[1] > posed.Jaw[1] + 0.003, 'slope 0: the knobs slide level, the jaw sits higher', JSON.stringify([s.meta.track, (now.Jaw[1] - posed.Jaw[1]) * 1000]));
await track(1, 95); s = await st(); u = await ui();
ok(s.meta.track[1] === 80 && u.track[1] === 80, 'a slope past 80° is cut to 80°', JSON.stringify(s.meta.track));
await track(2, 60); await track(3, 5); await track(0, 80); s = await st(); u = await ui();
ok(s.meta.track.join() === '0.05,80,45,0.02' && u.track.join() === '50,80,45,20', 'the other track fields are cut to their spans too', JSON.stringify(s.meta.track));
await track(3, ''); s = await st(); u = await ui();
ok(s.meta.track[3] === 0.02 && u.track[3] === 20, 'an emptied field keeps the old number', JSON.stringify([s.meta.track, u.track]));
await c.btn('Restore defaults'); s = await st(); u = await ui();
ok(s.meta.track.join() === '0.015,40,8,0.1065' && s.meta.limits.max.join() === '33,0.011,0.01' && s.meta.limits.min.join() === '0,-0.001,-0.01' && u.track.join() === '15,40,8,106.5' && /Jaw is back to its default/.test(u.status) && s.value.join() === '20,0.003,0.001', 'Restore defaults puts track and limits back and keeps the pose', JSON.stringify([s.meta, s.value, u.status]));

await typeSelect('hinge'); s = await st(); u = await ui();
ok(s.meta.type === 'hinge' && s.slide === null && s.value.join() === '20,0,0' && u.names.join() === '' && u.track.length === 0 && u.nums.length === 2, 'as a plain hinge the jaw keeps its opening and loses the slide and the track fields', JSON.stringify([s.meta, s.value, u.nums]));
await typeSelect('jaw'); s = await st(); u = await ui();
ok(s.meta.type === 'jaw' && s.meta.track.join() === '0.015,40,8,0.1065' && s.meta.limits.max.join() === '33,0.011,0.01' && s.value.join() === '20,0,0' && u.track.length === 4 && u.names.join() === 'Open,Forward,Side', 'back to a jaw joint: the track and the limits return', JSON.stringify([s.meta, s.value]));
await c.btn('Undo'); await c.btn('Restore defaults');

await page.evaluate(() => { window.__blobs = []; const orig = URL.createObjectURL; URL.createObjectURL = blob => { window.__blobs.push(blob); return orig.call(URL, blob); }; });
await c.setRange(0, 10); await c.setRange(1, 6); await c.setRange(2, -3);
await track(2, 20);
await c.btn('Save joints file'); await sleep(400);
const file = JSON.parse(await page.evaluate(async () => await window.__blobs[window.__blobs.length - 1].text()));
fs.writeFileSync('out/joints_track.json', JSON.stringify(file));
ok(file.version === 3 && file.standard.jaw.track.join() === '0.015,40,20,0.1065' && file.standard.jaw.value === undefined && !file.standard.jaw.stock && file.standard.jaw.type === 'jaw', 'the joints file carries the track and no pose', JSON.stringify(file.standard.jaw));
ok(typeof file.jawWidth === 'number' && Math.abs(file.jawWidth - 0.1065) < 6e-5, 'and the knob distance of the body it was saved from', String(file.jawWidth));
const keep = await centres(['Jaw']);
await c.btn('Restore defaults'); s = await st();
ok(s.meta.track[2] === 8 && s.value.join() === '10,0.006,-0.003', 'defaults restored, pose kept', JSON.stringify([s.meta.track, s.value]));
await (await page.$('.joints-body input[type=file]')).uploadFile('out/joints_track.json'); await sleep(500); s = await st(); now = await centres(['Jaw']);
ok(s.meta.track.join() === '0.015,40,20,0.1065' && s.value.join() === '10,0.006,-0.003' && dist(now.Jaw, keep.Jaw) < 1e-12 && /Loaded 0 custom joints/.test(await c.status()), 'loading the file brings the track back and keeps opening and slide', JSON.stringify([s.meta.track, s.value, await c.status()]));
await c.btn('Undo'); s = await st();
ok(s.meta.track[2] === 8 && s.value.join() === '10,0.006,-0.003', 'Undo of the load restores the setup and the pose', JSON.stringify([s.meta.track, s.value]));
const bad = JSON.parse(JSON.stringify(file)); bad.standard.jaw.track = [0.015, 40, 'x', 0.1]; fs.writeFileSync('out/joints_badtrack.json', JSON.stringify(bad));
await (await page.$('.joints-body input[type=file]')).uploadFile('out/joints_badtrack.json'); await sleep(500); s = await st();
ok(/Joints file: jaw has an invalid slide\./.test(await c.status()) && s.meta.track[2] === 8, 'a file with a broken track is refused and nothing changes', await c.status());

const slid = await centres(['Jaw']);
await page.click('#exportScene'); await sleep(400);
const scene = JSON.parse(await page.evaluate(async () => await window.__blobs[window.__blobs.length - 1].text()));
fs.writeFileSync('out/scene_slide.json', JSON.stringify(scene));
ok(scene.version === 4 && scene.bodies[0].jointConfig.standard.jaw.value.join() === '10,0.006,-0.003' && scene.bodies[0].joints.jaw.join() === '10,0,0', 'the scene stores the opening as the joint angle and the slide in the joint setup', JSON.stringify([scene.bodies[0].joints.jaw, scene.bodies[0].jointConfig.standard.jaw]));
await page.evaluate(() => { const b = selectedBody(); SkeletonFitRig.resetPose(b); commitBody(b); draw(); });
await (await page.$('#sceneFile')).uploadFile('out/scene_slide.json');
await page.waitForFunction(() => /Scene loaded/.test(document.getElementById('storageStatus').textContent), { timeout: 60000 }); await sleep(600);
s = await st(); now = await centres(['Jaw']);
ok(s.value.join() === '10,0.006,-0.003' && dist(now.Jaw, slid.Jaw) < 1e-12 && dist(slid.Jaw, keep.Jaw) > 1e-5 && s.alerts.length === 0, 'and the scene comes back with the same slid jaw', JSON.stringify([s.value, dist(now.Jaw, slid.Jaw)]));

await page.select('#bodySex', 'female'); await sleep(1500); s = await st(); u = await ui();
const k = s.meta.track[3] / 0.1065, mm = v => Math.round(v * k * 10) / 10;
ok(s.sex === 'female' && u.track.join() === [mm(15), 40, 8, Math.round(s.meta.track[3] * 10000) / 10].join() && u.nums.join() === [0, 33, -mm(1), mm(11), -mm(10), mm(10)].join() && k < 1 && s.alerts.length === 0, 'on the female body the track and the slide limits are scaled to her jaw', JSON.stringify([u.track, u.nums, s.value]));
console.log('   female value after the change of profile:', JSON.stringify(s.value));
ok(Math.abs(s.value[0] - 10) < 1e-6 && Math.abs(s.value[1] - 0.006 * s.meta.track[3] / 0.1065) < 2e-6 && Math.abs(s.value[2] + 0.003 * s.meta.track[3] / 0.1065) < 2e-6, 'the opening stays and the slide shrinks with the jaw', JSON.stringify(s.value));
const usual = JSON.parse(JSON.stringify(s.meta));
await c.setNum('.joints-range input[type=number]', 1, 25); await track(1, 35); s = await st();
ok(s.meta.limits.max[0] === 25 && s.meta.track[1] === 35 && s.meta.track[0] === usual.track[0] && s.meta.track[3] === usual.track[3], 'edit on the female body: opening limit 25, slope 35', JSON.stringify(s.meta));
await page.select('#bodySex', 'male'); await sleep(1500); s = await st(); u = await ui();
ok(s.sex === 'male' && s.meta.limits.max[0] === 25 && s.meta.track.join() === '0.015,35,8,0.1065' && s.meta.limits.max.slice(1).join() === '0.011,0.01' && s.meta.limits.min.slice(1).join() === '-0.001,-0.01' && u.track.join() === '15,35,8,106.5' && u.nums.join() === '0,25,-1,11,-10,10' && s.alerts.length === 0, 'back on the male body the edited jaw keeps 25 and 35 and has his lengths again', JSON.stringify([s.meta, u.track, u.nums]));
const h = async v => { await page.evaluate(v => { const n = document.getElementById('bodyHeight'); n.value = v; n.dispatchEvent(new Event('input', { bubbles: true })); n.dispatchEvent(new Event('change', { bubbles: true })); }, String(v)); await sleep(900); };
await h(1.3); s = await st(); u = await ui();
const def13 = await page.evaluate(() => SkeletonFitJoints.defaultMeta(selectedBody(), 'jaw'));
ok(Math.abs(s.height - 1.3) < 1e-9 && s.meta.limits.max[0] === 25 && s.meta.track[1] === 35 && s.meta.track[0] === def13.track[0] && s.meta.track[3] === def13.track[3] && s.meta.limits.max[1] === def13.limits.max[1] && s.meta.limits.max[2] === def13.limits.max[2] && def13.track[3] < 0.1 && u.track[3] === Math.round(def13.track[3] * 10000) / 10 && s.alerts.length === 0, 'at 1.30 m the edited jaw has the lengths of that body', JSON.stringify([s.meta, def13, u.track]));
const point13 = await page.evaluate(() => [...document.querySelectorAll('.joints-xyz input')].map(n => Number(n.value)));
await h(1.72); s = await st(); u = await ui();
const def172 = await page.evaluate(() => SkeletonFitJoints.defaultMeta(selectedBody(), 'jaw')), point172 = await page.evaluate(() => [...document.querySelectorAll('.joints-xyz input')].map(n => Number(n.value)));
ok(s.meta.track.join() === [def172.track[0], 35, 8, def172.track[3]].join() && s.meta.limits.max.join() === [25, def172.limits.max[1], def172.limits.max[2]].join() && Math.abs(def172.track[3] - 0.1065) < 2e-4 && u.track[3] === Math.round(def172.track[3] * 10000) / 10, 'and at 1.72 m the lengths of that height again', JSON.stringify([s.meta, def172]));
ok(point13.length === 3 && point172.length === 3 && point172[1] - point13[1] > 20 && Math.abs(point172[1] - (await page.evaluate(() => selectedBody().pivots.jaw[1] * 100))) < 0.006, 'the popup follows a height change: the point of the joint is shown where it is now', JSON.stringify([point13, point172]));
const pose = () => page.evaluate(() => { const b = selectedBody(), J = SkeletonFitJoints; return { sex: b.sex, elbow: J.value(b, 'elbowL'), thumb: J.value(b, 'thumbMcpL'), jaw: J.value(b, 'jaw'), limit: b.jointMeta.elbowL.limits.max[0], axis: b.jointMeta.elbowL.axis, usual: J.defaultMeta(b, 'elbowL').axis, alerts: b.jointAlerts ? [...b.jointAlerts] : [] }; });
await c.pickJoint('jaw'); await c.setRange(0, 10); await c.setRange(1, 4);
await c.pickJoint('thumbMcpL'); await c.setRange(0, 20);
await c.pickJoint('elbowL'); await c.setRange(0, 90); await c.setNum('.joints-range input[type=number]', 1, 140);
let p0 = await pose();
ok(p0.sex === 'male' && Math.abs(p0.elbow[0] - 90) < 1e-6 && Math.abs(p0.thumb[0] - 20) < 1e-6 && p0.limit === 140 && p0.jaw.slice(0, 2).join() === '10,0.004' && p0.alerts.length === 0, 'male body posed, elbow limit edited to 140', JSON.stringify(p0));
await page.select('#bodySex', 'female'); await sleep(1500);
let p1 = await pose();
ok(p1.sex === 'female' && Math.abs(p1.elbow[0] - 90) < 1e-5 && Math.abs(p1.thumb[0] - 20) < 1e-5 && p1.limit === 140 && p1.axis.join() === p1.usual.join() && p1.axis.join() !== p0.axis.join() && p1.alerts.length === 0, 'as a female body: the same hinge angles on her own axes, the edited limit kept, nothing flagged', JSON.stringify(p1));
ok(await c.btn('Undo'), 'Undo is still offered after the change of profile');
await sleep(400);
let p2 = await pose();
ok(p2.sex === 'female' && p2.limit === 150 && Math.abs(p2.elbow[0] - 90) < 1e-5 && Math.abs(p2.thumb[0] - 20) < 1e-5 && p2.jaw[0] === 10 && Math.abs(p2.jaw[1] - p1.jaw[1]) < 2e-6 && p2.axis.join() === p2.usual.join() && p2.alerts.length === 0, 'Undo takes back the limit and leaves the pose on her axes, nothing flagged', JSON.stringify(p2));
console.log('checks', checks, 'fails', fails, 'errors', JSON.stringify(errors));
await c.browser.close();
