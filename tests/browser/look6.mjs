import { start, sleep } from './lib.mjs';
const spec = JSON.parse(process.argv[2]);
const c = await start(undefined, { width: spec.w || 1700, height: spec.h || 900 });
const { page, errors } = c;
if (spec.sex) { await page.select('#bodySex', spec.sex); await sleep(1500); }
if (spec.joints !== false) { await page.keyboard.press('j'); await sleep(300); }
for (const shot of spec.shots || []) {
  const info = await page.evaluate(shot => {
    const b = selectedBody(), J = SkeletonFitJoints; SkeletonFitRig.resetPose(b);
    for (const [id, v] of Object.entries(shot.set || {})) J.setValue(b, id, Array.isArray(v) ? v : [v, 0, 0]);
    for (const [region, v] of Object.entries(shot.bend || {})) v.forEach((deg, axis) => { if (deg) SkeletonFitSpine.bend(b, region, axis, deg); });
    commitBody(b); draw();
    return { alerts: b.jointAlerts ? [...b.jointAlerts] : [], n: SkeletonFitPose.JOINT_NAMES.length, list: document.querySelectorAll('#jointList option').length, status: document.querySelector('.joints-msg span') ? document.querySelector('.joints-msg span').textContent : '' };
  }, shot);
  if (shot.pick) await c.pickJoint(shot.pick);
  if (shot.at) { const t = await page.evaluate(id => { const b = selectedBody(); return SkeletonFitRig.transformLocalToWorld(b, SkeletonFitPose.jointPoint(b, id)); }, shot.at); await c.view(shot.view[0], shot.view[1], shot.view[2], t); } else await c.view(...shot.view);
  await sleep(250);
  await c.shot(shot.name, shot.clip);
  console.log(shot.name, JSON.stringify(info).slice(0, 300));
}
console.log('errors', JSON.stringify(errors).slice(0, 600));
await c.browser.close();
