import fs from 'fs';
import { start, sleep } from './lib.mjs';
const c = await start('http://127.0.0.1:8000/skeleton_fit.html', { width: 1500, height: 1400 });
const { page, errors } = c;
let fails = 0, checks = 0;
const ok = (cond, label, extra = '') => { checks++; if (!cond) { fails++; console.log('FAIL', label, extra); } else console.log('ok  ', label); };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;
const st = index => page.evaluate(index => {
  const b = index === undefined ? selectedBody() : bodies[index], J = SkeletonFitJoints, pick = ['jaw', 'elbowL', 'elbowR', 'kneeL', 'kneeR'], copy = o => JSON.parse(JSON.stringify(o));
  return { sex: b.sex, height: b.height, v: Object.fromEntries(pick.map(id => [id, J.value(b, id)])), meta: Object.fromEntries(pick.map(id => [id, copy(b.jointMeta[id])])), usual: Object.fromEntries(pick.map(id => [id, copy(J.defaultMeta(b, id))])),
    alerts: b.jointAlerts ? [...b.jointAlerts].sort() : [], fits: Object.fromEntries(pick.map(id => [id, J.conforms(b, id)])), own: b.customJoints.map(j => [j.name, j.bone, J.value(b, j.id)[0]]),
    allStock: SkeletonFitPose.JOINT_NAMES.every(id => J.sameMeta(b.jointMeta[id], J.defaultMeta(b, id))), joints: JSON.stringify(b.joints),
    at: Object.fromEntries(['Tibia_L', 'Tibia_R', 'Ulna_L', 'Jaw', 'Head'].map(n => [n, SkeletonFitRig.posedBonePoint(b.partBounds.get(n).center, b, n)])) };
}, index);
const ui = () => page.evaluate(() => { const text = n => n.textContent.replace(/\s+/g, ' ').trim(); return {
  sel: document.querySelector('#jointList').value, status: text(document.querySelector('.joints-msg span')), kind: document.querySelector('.joints-msg').className,
  buttons: [...document.querySelectorAll('.joints-card button')].filter(n => !n.hidden && n.offsetParent !== null).map(text),
  axis: [...document.querySelectorAll('.joints-three input[aria-label^="Axis"]')].map(n => Number(n.value)),
  nums: document.querySelectorAll('.joints-range').length ? [...document.querySelectorAll('.joints-range')[0].querySelectorAll('input[type=number]')].map(n => Number(n.value)) : [],
  track: [...document.querySelectorAll('.joints-track input')].map(n => Number(n.value)) }; });
const typeAxis = async v => { await page.evaluate(v => { const a = document.querySelectorAll('.joints-three input[aria-label^="Axis"]'); v.forEach((n, i) => { a[i].value = String(n); }); a[2].dispatchEvent(new Event('change', { bubbles: true })); }, v); await sleep(250); };
const track = async (i, v) => { await page.evaluate((i, v) => { const n = document.querySelector(`.joints-track input[data-k="track${i}"]`); n.value = v; n.dispatchEvent(new Event('change', { bubbles: true })); }, i, String(v)); await sleep(200); };

await page.keyboard.press('j'); await sleep(250);
await c.pickJoint('kneeL');
const rest = (await st()).at.Tibia_L;
await c.setRange(0, 40);
let s = await st(), u = await ui();
const measured = s.meta.kneeL.axis.slice(), bent = s.at.Tibia_L;
ok(near(s.v.kneeL[0], 40, 1e-6) && u.axis.length === 3 && u.axis.every((n, i) => near(n, measured[i], 6e-4)) && ['X', 'Y', 'Z', 'Flip'].every(t => u.buttons.includes(t)), 'the knee is bent to 40 and the editor shows its measured axis with the X, Y, Z and Flip buttons', JSON.stringify([u.axis, measured]));
await c.btn('X'); s = await st(); u = await ui();
ok(s.meta.kneeL.axis.join() === '1,0,0' && u.axis.join() === '1,0,0' && near(s.v.kneeL[0], 40, 1e-6) && s.fits.kneeL && s.alerts.length === 0 && /Right knee was mirrored/.test(u.status) && u.buttons.includes('Undo'), 'X: the axis is 1, 0, 0, the knee keeps its 40 and Undo is offered', JSON.stringify([s.meta.kneeL.axis, u.axis, s.v.kneeL, u.status]));
ok(Math.abs(s.meta.kneeR.axis[0]) === 1 && s.meta.kneeR.axis[1] === 0 && s.meta.kneeR.axis[2] === 0 && Math.max(Math.abs(s.meta.kneeR.limits.min[0]), Math.abs(s.meta.kneeR.limits.max[0])) === 135, 'the right knee has the mirrored axis and its range of 135', JSON.stringify(s.meta.kneeR));
const atX = s.at.Tibia_L;
await c.btn('Y'); s = await st(); u = await ui();
ok(s.meta.kneeL.axis.join() === '0,1,0' && u.axis.join() === '0,1,0' && near(s.v.kneeL[0], 40, 1e-6) && dist(s.at.Tibia_L, atX) > 0.01, 'Y: the axis is 0, 1, 0 and the shin swings another way', JSON.stringify([s.meta.kneeL.axis, dist(s.at.Tibia_L, atX)]));
await c.btn('Z'); s = await st(); u = await ui();
const atZ = s.at.Tibia_L;
ok(s.meta.kneeL.axis.join() === '0,0,1' && u.axis.join() === '0,0,1' && near(s.v.kneeL[0], 40, 1e-6), 'Z: the axis is 0, 0, 1', JSON.stringify(s.meta.kneeL.axis));
await c.btn('Flip'); s = await st(); u = await ui();
ok(s.meta.kneeL.axis.join() === '0,0,-1' && u.axis.join() === '0,0,-1' && near(s.v.kneeL[0], 40, 1e-6) && dist(s.at.Tibia_L, atZ) > 0.01 && near(dist(s.at.Tibia_L, rest), dist(atZ, rest), 1e-9), 'Flip: the axis is reversed, the shin is as far from rest on the other side', JSON.stringify([s.meta.kneeL.axis, dist(s.at.Tibia_L, atZ), dist(s.at.Tibia_L, rest), dist(atZ, rest)]));
ok(near(s.meta.kneeR.axis[2], 1, 1e-9) || near(s.meta.kneeR.axis[2], -1, 1e-9), 'the right knee followed', JSON.stringify(s.meta.kneeR.axis));
await typeAxis([3, 4, 0]); s = await st(); u = await ui();
ok(s.meta.kneeL.axis.join() === '0.6,0.8,0' && u.axis.join() === '0.6,0.8,0' && near(s.v.kneeL[0], 40, 1e-6) && s.fits.kneeL && s.alerts.length === 0, 'a typed axis of 3, 4, 0 becomes 0.6, 0.8, 0', JSON.stringify([s.meta.kneeL.axis, u.axis]));
const saved = await page.evaluate(() => JSON.parse(JSON.stringify(SkeletonFitJoints.serialize(selectedBody(), false).standard.kneeL)));
ok(saved.ownAxis === undefined && saved.stock === undefined && saved.axis.join() === '0.6,0.8,0', 'a joints file stores it as a typed axis', JSON.stringify(saved));
await c.btn('Undo'); s = await st(); u = await ui();
ok(s.meta.kneeL.axis.join() === '0,0,-1' && u.axis.join() === '0,0,-1' && near(s.v.kneeL[0], 40, 1e-6) && /Undone/.test(u.status), 'Undo takes the typed axis back', JSON.stringify([s.meta.kneeL.axis, u.status]));
await typeAxis([0, 0, 0]); s = await st(); u = await ui();
ok(s.meta.kneeL.axis.join() === '0,0,-1' && /cannot be all zeros/.test(u.status) && /err/.test(u.kind) && u.axis.join() === '0,0,-1', 'an axis of all zeros is refused with a message and the fields show the axis again', JSON.stringify([u.status, u.kind, u.axis]));
await c.btn('Restore defaults'); s = await st(); u = await ui();
ok(s.meta.kneeL.axis.join() === measured.join() && s.meta.kneeR.axis.join() === s.usual.kneeR.axis.join() && s.allStock && near(s.v.kneeL[0], 40, 1e-6) && dist(s.at.Tibia_L, bent) < 1e-9, 'Restore defaults brings the measured axes of both knees back; the knee is bent 40 about its own line again', JSON.stringify([s.meta.kneeL.axis, s.v.kneeL, dist(s.at.Tibia_L, bent)]));
await c.setRange(0, 0);

await c.pickJoint('jaw'); await c.setNum('.joints-range input[type=number]', 3, 3); await track(2, 12);
await c.pickJoint('elbowL'); await c.setNum('.joints-range input[type=number]', 1, 140);
await page.evaluate(() => { const b = selectedBody(), J = SkeletonFitJoints; J.add(b, { bone: 'Femur_L', local: [0, 0.2, 0], name: 'Mid thigh' }); commitBody(b); draw(); }); await sleep(300);
const his = await st();
const text = await page.evaluate(() => JSON.stringify(SkeletonFitJoints.serialize(selectedBody(), false), null, 2));
fs.writeFileSync('out/t29_joints.json', text + '\n');
const file = JSON.parse(text);
ok(file.version === 3 && near(file.jawWidth, 0.1065, 6e-5) && file.standard.jaw.value === undefined && file.standard.elbowL.ownAxis === true && file.standard.elbowR.ownAxis === true && file.standard.kneeL.stock === true && file.custom.length === 2 && his.meta.jaw.limits.max[1] === 0.003 && his.meta.jaw.track[2] === 12,
  'his joints file: version 3, his jaw width, no pose, edited elbows on their measured axes, an untouched knee marked stock, two own joints', JSON.stringify([file.version, file.jawWidth, file.standard.jaw, file.standard.elbowL, file.custom.length]));

await page.select('#spawnSex', 'female'); await page.$eval('#spawnHeight', n => { n.value = '1.60'; });
await page.click('#spawnBody'); await page.waitForFunction(() => bodies.length === 2, { timeout: 60000 }); await sleep(700);
await c.pickJoint('jaw'); await c.setRange(0, 10); await c.setRange(1, 5); await c.setRange(2, -2);
await c.pickJoint('elbowL'); await c.setRange(0, 100);
await c.pickJoint('kneeR'); s = await st();
await c.setRange(0, s.meta.kneeR.limits.min[0] < 0 ? -60 : 60);
const posed = await st();
ok(posed.sex === 'female' && near(posed.height, 1.6) && posed.v.jaw.join() === '10,0.005,-0.002' && near(posed.v.elbowL[0], 100, 1e-6) && near(Math.abs(posed.v.kneeR[0]), 60, 1e-6) && posed.alerts.length === 0 && posed.allStock && posed.own.length === 0, 'a female body of 1.60 m is posed: jaw open and slid, left elbow 100, right knee 60', JSON.stringify(posed.v));
const input = await page.$('.joints-body input[type=file]');
await input.uploadFile('out/t29_joints.json'); await sleep(900);
u = await ui(); const hers = await st();
ok(/Loaded 2 custom joints and the body joint settings from t29_joints\.json\./.test(u.status) && u.buttons.includes('Undo'), 'the file loads through the Load joints file button and offers Undo', u.status);
ok(near(hers.meta.jaw.limits.max[1], 0.003 * hers.usual.jaw.limits.max[1] / his.usual.jaw.limits.max[1], 1e-6) && hers.meta.jaw.track[2] === 12 && hers.meta.jaw.track[0] === hers.usual.jaw.track[0] && hers.meta.jaw.track[3] === hers.usual.jaw.track[3] && hers.meta.jaw.track[3] < his.meta.jaw.track[3] * 0.95 && hers.meta.jaw.limits.max[2] === hers.usual.jaw.limits.max[2] && hers.meta.jaw.axis.join() === hers.usual.jaw.axis.join(),
  'his edited jaw arrives in her size: the forward limit in proportion, the inward angle as typed, every other length hers', JSON.stringify([hers.meta.jaw, hers.usual.jaw]));
ok(hers.meta.elbowL.limits.max[0] === 140 && hers.meta.elbowL.axis.join() === hers.usual.elbowL.axis.join() && hers.meta.elbowL.axis.join() !== his.meta.elbowL.axis.join() && hers.meta.elbowR.axis.join() === hers.usual.elbowR.axis.join() && JSON.stringify(hers.meta.kneeL) === JSON.stringify(hers.usual.kneeL),
  'the elbow limit of 140 arrives on her own hinge axis; untouched joints are her defaults', JSON.stringify([hers.meta.elbowL, his.meta.elbowL.axis]));
ok(hers.joints === posed.joints && hers.v.jaw.join() === '10,0.005,-0.002' && near(hers.v.elbowL[0], 100, 1e-6) && near(hers.v.kneeR[0], posed.v.kneeR[0], 1e-9) && ['Tibia_R', 'Ulna_L', 'Head'].every(n => dist(hers.at[n], posed.at[n]) < 1e-12),
  'her pose is kept exactly: the same angles, the same slide, no arm, leg or head bone has moved', JSON.stringify([hers.v]));
ok(dist(hers.at.Jaw, posed.at.Jaw) > 2e-5 && dist(hers.at.Jaw, posed.at.Jaw) < 2e-4, 'the jaw shifts by 0.1 mm: its side slide of 2 mm now runs at an inward angle of 12 instead of 8 degrees', String(dist(hers.at.Jaw, posed.at.Jaw)));
ok(hers.alerts.join() === 'jaw' && hers.fits.elbowL && hers.fits.kneeR, 'only the jaw is flagged: its forward slide of 5 mm is beyond the loaded limit', JSON.stringify(hers.alerts));
ok(hers.own.length === 2 && hers.own.every(o => o[2] === 0) && hers.own.some(o => o[1] === 'Femur_L') && hers.own.some(o => o[1] === 'Femur_R'), 'both own joints of the file are on her, at rest', JSON.stringify(hers.own));
await c.btn('Undo'); await sleep(300); s = await st(); u = await ui();
ok(s.allStock && s.own.length === 0 && s.alerts.length === 0 && s.joints === posed.joints && s.v.jaw.join() === '10,0.005,-0.002' && ['Tibia_R', 'Ulna_L', 'Head', 'Jaw'].every(n => dist(s.at[n], posed.at[n]) < 1e-12), 'Undo: her default setup is back, the own joints are gone, the pose is unchanged', JSON.stringify([s.allStock, s.own, s.alerts, u.status]));

for (const height of [900, 700]) {
  await page.setViewport({ width: 1300, height }); await sleep(500);
  await c.pickJoint('c3c4'); await sleep(250);
  const box = await page.evaluate(() => {
    const card = document.querySelector('.joints-card').getBoundingClientRect(), body = document.querySelector('.joints-body'), bodyBox = body.getBoundingClientRect();
    const last = document.querySelector('input[data-k="region2"]'); last.scrollIntoView({ block: 'center' });
    const seen = last.getBoundingClientRect(), msg = document.querySelector('.joints-msg').getBoundingClientRect(), list = document.querySelector('#jointList').getBoundingClientRect();
    const hit = document.elementFromPoint(seen.left + seen.width / 2, seen.top + seen.height / 2);
    return { card: [card.top, card.bottom, card.height], body: [bodyBox.top, bodyBox.bottom], scroll: [body.scrollHeight, body.clientHeight, getComputedStyle(body).overflowY], last: [seen.top, seen.bottom], hit: hit === last, msg: [msg.top, msg.bottom], list: [list.top, list.bottom], vh: innerHeight };
  });
  ok(box.card[1] <= box.vh && box.card[0] >= 0 && box.scroll[0] > box.scroll[1] && /auto|scroll/.test(box.scroll[2]) && box.last[0] >= box.body[0] - 1 && box.last[1] <= box.body[1] + 1 && box.hit, `window ${height} px high: the popup stays inside the window, its body scrolls and the last whole-region slider can be reached`, JSON.stringify(box));
  ok(box.msg[0] >= box.card[0] && box.msg[1] <= box.card[1] + 1 && box.msg[1] <= box.vh, `window ${height} px high: the status line stays in view`, JSON.stringify(box.msg));
  await c.shot(`t29_h${height}`);
  const p = await page.evaluate(() => { const n = document.querySelector('input[data-k="region2"]'), r = n.getBoundingClientRect(); return { x: r.left + r.width * 0.75, y: r.top + r.height / 2, min: Number(n.min), max: Number(n.max) }; });
  await page.mouse.click(p.x, p.y); await sleep(300);
  const tilt = await page.evaluate(() => SkeletonFitSpine.total(selectedBody(), 'neck', 2));
  ok(tilt > 0.3 * p.max && tilt < 0.7 * p.max, `window ${height} px high: a real click on the whole-neck tilt slider tilts the neck`, JSON.stringify([tilt, p]));
  await c.btn('Straighten the neck'); await sleep(200);
}
console.log('checks', checks, 'fails', fails, 'errors', JSON.stringify(errors));
await c.browser.close();
