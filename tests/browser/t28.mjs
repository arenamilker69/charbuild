import { start, sleep } from './lib.mjs';
const c = await start('http://127.0.0.1:8000/skeleton_fit.html', { width: 1500, height: 1400 });
const { page, errors } = c;
let fails = 0, checks = 0;
const ok = (cond, label, extra = '') => { checks++; if (!cond) { fails++; console.log('FAIL', label, extra); } else console.log('ok  ', label); };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;
const st = index => page.evaluate(index => {
  const b = index === undefined ? selectedBody() : bodies[index], J = SkeletonFitJoints, pick = ['jaw', 'c3c4', 'c1c2', 't6t7', 'l3l4', 'elbowL', 'elbowR', 'kneeL'];
  return { id: b.id, sex: b.sex, height: b.height, v: Object.fromEntries(pick.map(id => [id, J.value(b, id)])), meta: Object.fromEntries(pick.map(id => [id, JSON.parse(JSON.stringify(b.jointMeta[id]))])), usual: JSON.parse(JSON.stringify(J.defaultMeta(b, 'jaw'))),
    alerts: b.jointAlerts ? [...b.jointAlerts] : [], slide: JSON.parse(JSON.stringify(b.jointSlide)), customs: b.customJoints.map(j => ({ id: j.id, name: j.name, bone: j.bone, twin: j.twin, type: j.type, value: j.value })),
    at: Object.fromEntries(['Head', 'Jaw', 'Ulna_L', 'T1', 'Femur_L'].map(n => [n, SkeletonFitRig.posedBonePoint(b.partBounds.get(n).center, b, n)])) };
}, index);
const ui = () => page.evaluate(() => { const text = n => n.textContent.replace(/\s+/g, ' ').trim(); return {
  sel: document.querySelector('#jointList').value, status: text(document.querySelector('.joints-msg span')),
  buttons: [...document.querySelectorAll('.joints-card button')].filter(n => !n.hidden && n.offsetParent !== null).map(text),
  alert: [...document.querySelectorAll('.joints-card *')].filter(n => !n.hidden && n.offsetParent !== null && n.children.length === 0 && /outside the limits/.test(n.textContent)).map(text).join(' | '),
  nums: [...document.querySelectorAll('.joints-range')[0].querySelectorAll('input[type=number]')].map(n => Number(n.value)), track: [...document.querySelectorAll('.joints-track input')].map(n => Number(n.value)) }; });
const track = async (i, v) => { await page.evaluate((i, v) => { const n = document.querySelector(`.joints-track input[data-k="track${i}"]`); n.value = v; n.dispatchEvent(new Event('change', { bubbles: true })); }, i, String(v)); await sleep(200); };
const region = async (i, v) => { await page.evaluate((i, v) => { const n = document.querySelector(`input[data-k="region${i}"]`); n.value = v; n.dispatchEvent(new Event('input', { bubbles: true })); }, i, String(v)); await sleep(200); };
const body = async i => { await page.evaluate(i => document.querySelectorAll('.body-pick')[i].click(), i); await sleep(500); };

await page.keyboard.press('j'); await sleep(250);
let u = await ui();
ok(!u.buttons.includes('Copy to other bodies'), 'one body: no copy button', JSON.stringify(u.buttons));
await page.select('#spawnSex', 'female'); await page.$eval('#spawnHeight', n => { n.value = '1.60'; });
await page.click('#spawnBody'); await page.waitForFunction(() => bodies.length === 2, { timeout: 60000 }); await sleep(700);
let s = await st(); u = await ui();
ok(s.sex === 'female' && near(s.height, 1.6) && u.buttons.includes('Copy to other bodies'), 'a second, female body of 1.60 m is selected and the copy button is there', JSON.stringify([s.sex, s.height, u.buttons]));

await c.pickJoint('jaw'); await c.setRange(0, 10); await c.setRange(1, 5); await c.setRange(2, -2);
await c.pickJoint('c3c4'); await region(0, 30); await region(1, -20);
await c.pickJoint('t6t7'); await region(2, 8);
await c.pickJoint('l3l4'); await region(0, 25);
await c.pickJoint('elbowL'); await c.setRange(0, 120);
const posed = await st();
ok(posed.v.jaw.join() === '10,0.005,-0.002' && near(posed.v.elbowL[0], 120, 1e-6) && posed.v.c3c4[0] > 3 && posed.v.c1c2[1] < -5 && posed.v.t6t7[2] > 0.3 && posed.v.l3l4[0] > 5 && posed.alerts.length === 0, 'she is posed: jaw open and slid, neck, chest and lower back bent, left elbow at 120', JSON.stringify(posed.v));

await body(0); s = await st(); u = await ui();
ok(s.sex === 'male' && s.v.jaw.join() === '0,0,0' && s.v.elbowL[0] === 0, 'back on the first body, which stands straight', JSON.stringify(s.v));
await c.pickJoint('jaw'); await c.setNum('.joints-range input[type=number]', 1, 25); await c.setNum('.joints-range input[type=number]', 3, 3); await track(2, 12);
await c.pickJoint('c3c4'); await c.setNum('.joints-range input[type=number]', 1, 2);
await c.pickJoint('elbowL'); await c.setNum('.joints-range input[type=number]', 1, 90);
await c.pickJoint('kneeL'); await c.setNum('.joints-range input[type=number]', 1, 100);
const mine = await st();
ok(mine.meta.jaw.limits.max.join() === '25,0.003,0.01' && mine.meta.jaw.track.join() === '0.015,40,12,0.1065' && mine.meta.c3c4.limits.max[0] === 2 && mine.meta.elbowL.limits.max[0] === 90 && mine.meta.elbowR.limits.min[0] === -90 && mine.meta.kneeL.limits.max[0] === 100, 'his setup is edited: jaw, a neck joint, both elbows, both knees', JSON.stringify([mine.meta.jaw, mine.meta.c3c4.limits, mine.meta.elbowL.limits, mine.meta.elbowR.limits, mine.meta.kneeL.limits]));
await c.btn('Copy to other bodies'); await sleep(400);
u = await ui();
ok(/Copied this joint setup to 1 other body\. Their poses were kept\./.test(u.status), 'status of the copy', u.status);
const hers = await st(1), k = hers.usual.track[3] / mine.usual.track[3];
ok(hers.meta.jaw.limits.max[0] === 25 && hers.meta.jaw.track[2] === 12 && hers.meta.jaw.track[0] === hers.usual.track[0] && hers.meta.jaw.track[3] === hers.usual.track[3] && hers.meta.jaw.limits.max[2] === hers.usual.limits.max[2] && hers.meta.jaw.limits.min[1] === hers.usual.limits.min[1] && k < 0.97 && hers.meta.jaw.track[3] < 0.1,
  'her jaw has the edited opening and inward angle, and lengths in her own size', JSON.stringify([hers.meta.jaw, hers.usual, k]));
ok(near(hers.meta.jaw.limits.max[1], 0.003 * hers.usual.limits.max[1] / mine.usual.limits.max[1], 1e-6), 'the edited forward limit of 3 mm arrives in proportion', String(hers.meta.jaw.limits.max[1]));
ok(hers.meta.c3c4.limits.max[0] === 2 && hers.meta.elbowL.limits.max[0] === 90 && hers.meta.elbowR.limits.min[0] === -90 && hers.meta.kneeL.limits.max[0] === 100 && JSON.stringify(hers.meta.elbowL.axis) !== JSON.stringify(mine.meta.elbowL.axis), 'the other edited limits arrive as they are, on her own hinge axes', JSON.stringify([hers.meta.c3c4.limits, hers.meta.elbowL.limits]));
ok(hers.v.jaw.join() === '10,0.005,-0.002' && ['c3c4', 'c1c2', 't6t7', 'l3l4', 'elbowL'].every(id => hers.v[id].every((n, i) => near(n, posed.v[id][i], 1e-9))),
  'her pose is kept: every angle and both slides of the jaw as they were', JSON.stringify(hers.v));
ok(dist(hers.at.Ulna_L, posed.at.Ulna_L) < 1e-12 && dist(hers.at.Head, posed.at.Head) < 1e-12 && dist(hers.at.T1, posed.at.T1) < 1e-12 && near(dist(hers.at.Jaw, posed.at.Jaw), hers.usual.track[0] * 10 * (1 / 25 - 1 / 33), 3e-5), 'arm, head and chest have not moved; the jaw shifts 1.3 mm along its track, because 10 degrees is a larger share of an opening limit of 25 than of 33', JSON.stringify([dist(hers.at.Jaw, posed.at.Jaw), hers.usual.track[0] * 10 * (1 / 25 - 1 / 33)]));
ok(hers.alerts.slice().sort().join() === 'c3c4,elbowL,jaw', 'her joints that are now outside the limits are flagged: the neck joint, the left elbow and the jaw', JSON.stringify(hers.alerts));
const his = await st(0);
ok(JSON.stringify(his.meta) === JSON.stringify(mine.meta) && JSON.stringify(his.v) === JSON.stringify(mine.v), 'the first body is unchanged by the copy');

await body(1); u = await ui(); s = await st();
ok(s.sex === 'female' && /3 joints are outside the limits \(red markers\): /.test(u.alert) && ['Neck C3–C4', 'Left elbow', 'Jaw'].every(name => u.alert.includes(name)) && u.buttons.includes('Pull into range'), 'on her the popup lists the three joints and offers to pull them in', JSON.stringify([u.alert, u.buttons]));
await c.shot('t28_flagged');
await c.btn('Pull into range'); await sleep(300); s = await st(); u = await ui();
ok(s.alerts.length === 0 && near(s.v.elbowL[0], 90, 1e-6) && near(s.v.c3c4[0], 2, 1e-6) && /Every joint is back inside its limits/.test(u.status) && !u.buttons.includes('Pull into range') && s.v.jaw[0] === 10 && near(s.v.jaw[1], s.meta.jaw.limits.max[1], 1e-9) && s.v.jaw[2] === -0.002, 'Pull into range: elbow at 90, the neck joint at 2, the jaw at its forward limit, nothing flagged', JSON.stringify([s.v.elbowL, s.v.c3c4, s.v.jaw, u.status]));
await c.btn('Undo'); await sleep(300); s = await st();
ok(near(s.v.elbowL[0], 120, 1e-6) && s.v.jaw.join() === '10,0.005,-0.002' && s.alerts.length === 3 && s.meta.elbowL.limits.max[0] === 90, 'Undo takes back the pull, not the copy', JSON.stringify([s.v.elbowL, s.v.jaw, s.alerts, s.meta.elbowL.limits]));
await c.pickJoint('jaw'); u = await ui();
ok(u.nums.join() === [0, 25, Math.round(s.meta.jaw.limits.min[1] * 10000) / 10, Math.round(s.meta.jaw.limits.max[1] * 100000) / 100, Math.round(s.meta.jaw.limits.min[2] * 10000) / 10, Math.round(s.meta.jaw.limits.max[2] * 10000) / 10].join() && u.track[2] === 12 && u.track[3] === Math.round(s.usual.track[3] * 10000) / 10, 'her popup shows the copied jaw in her millimetres', JSON.stringify([u.nums, u.track]));
await c.btn('Restore defaults'); await sleep(300); s = await st();
ok(JSON.stringify(s.meta.jaw) === JSON.stringify(s.usual) && s.v.jaw[0] === 10, 'Restore defaults gives her own jaw back', JSON.stringify(s.meta.jaw));
const full = index => page.evaluate(i => { const b = bodies[i], J = SkeletonFitJoints; return { data: JSON.stringify(J.serialize(b)), joints: JSON.stringify(b.joints), tilt: b.tilt, alerts: b.jointAlerts ? [...b.jointAlerts].sort().join() : '', own: b.customJoints.map(j => [j.name, j.bone, J.value(b, j.id)[0]]) }; }, index);
await page.evaluate(() => { const b = selectedBody(), J = SkeletonFitJoints, id = J.add(b, { bone: 'Femur_L', local: [0, 0.2, 0] }); J.setValue(b, id, [25, 0, 0]); J.setValue(b, 'kneeR', [-40, 0, 0]); commitBody(b); draw(); });
await sleep(300);
const herBefore = await full(1), hisBefore = await full(0), herAt = (await st(1)).at;
ok(herBefore.own.length === 2 && herBefore.own.some(o => o[2] === 25) && herBefore.alerts.includes('elbowL'), 'she gets a joint of her own with a twin, bent to 25; her elbow is still flagged', JSON.stringify([herBefore.own, herBefore.alerts]));
await body(0); await c.btn('Copy to other bodies'); await sleep(400); u = await ui();
const herCopied = await full(1);
ok(/Copied this joint setup to 1 other body/.test(u.status) && u.buttons.includes('Undo') && herCopied.own.length === 0 && herCopied.data !== herBefore.data, 'a second copy replaces her setup, her own joints included, and now offers Undo', JSON.stringify([u.status, u.buttons, herCopied.own]));
await c.btn('Undo'); await sleep(400); u = await ui();
const herBack = await full(1), hisBack = await full(0), herAtBack = (await st(1)).at;
ok(/Undone/.test(u.status) && !u.buttons.includes('Undo') && herBack.data === herBefore.data && herBack.joints === herBefore.joints && herBack.tilt === herBefore.tilt && herBack.alerts === herBefore.alerts, 'Undo gives her setup, her own joints and her pose back exactly', JSON.stringify([u.status, herBack.own, herBack.alerts, herBack.data === herBefore.data, herBack.joints === herBefore.joints]));
ok(Object.keys(herAt).every(n => dist(herAt[n], herAtBack[n]) < 1e-12) && hisBack.data === hisBefore.data && hisBack.joints === hisBefore.joints, 'none of her bones has moved and the first body is as it was');
await c.btn('Copy to other bodies'); await sleep(400);
await page.evaluate(() => { window.__blobs = []; const orig = URL.createObjectURL; URL.createObjectURL = blob => { window.__blobs.push(blob); return orig.call(URL, blob); }; });
const redBefore = await full(1), redAt = (await st(1)).at, redJaw = (await st(1)).v.jaw;
ok(redBefore.alerts === 'c3c4,elbowL,jaw' && redJaw.join() === '10,0.005,-0.002', 'copied once more: her jaw, elbow and neck joint are flagged again', JSON.stringify([redBefore.alerts, redJaw]));
await page.click('#exportScene'); await sleep(500);
const sceneText = await page.evaluate(async () => await window.__blobs[window.__blobs.length - 1].text());
(await import('fs')).writeFileSync('out/t28_scene.json', sceneText);
const scene = JSON.parse(sceneText);
ok(scene.version === 4 && scene.bodies.length === 2 && scene.bodies[1].jointConfig.standard.jaw.value.join() === '10,0.005,-0.002', 'the scene stores her flagged jaw with the slide it has', JSON.stringify(scene.bodies[1].jointConfig.standard.jaw.value));
await page.evaluate(() => { for (const b of bodies) { SkeletonFitRig.resetPose(b); commitBody(b); } draw(); }); await sleep(300);
await (await page.$('#sceneFile')).uploadFile('out/t28_scene.json');
await page.waitForFunction(() => /Scene loaded|Could not|failed|Invalid|Unsupported/i.test(document.getElementById('storageStatus').textContent), { timeout: 60000 }); await sleep(700);
const loaded = await page.$eval('#storageStatus', n => n.textContent), redBack = await full(1), redAtBack = (await st(1)).at, hisScene = await full(0);
ok(/Scene loaded/.test(loaded) && redBack.data === redBefore.data && redBack.joints === redBefore.joints && redBack.alerts === 'c3c4,elbowL,jaw' && Object.keys(redAt).every(n => dist(redAt[n], redAtBack[n]) < 1e-9), 'the scene loads and she comes back exactly: the same setup, the same pose, the same three joints flagged, nothing pulled in', JSON.stringify([loaded, redBack.alerts, redBack.data === redBefore.data, redBack.joints === redBefore.joints]));
ok(hisScene.data === hisBefore.data && hisScene.joints === hisBefore.joints, 'and so does the first body');
console.log('checks', checks, 'fails', fails, 'errors', JSON.stringify(errors));
await c.browser.close();
