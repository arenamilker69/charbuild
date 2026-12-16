import { start, sleep } from './lib.mjs';
const c = await start('http://127.0.0.1:8000/skeleton_fit.html', { width: 600, height: 900 });
const { page, errors } = c;
await page.click('#jointsToggle'); await sleep(300);
await c.pickJoint('elbowL'); await c.setRange(0, -80);
await c.shot('mob1');
console.log(await page.evaluate(() => { const r = document.querySelector('.joints-card').getBoundingClientRect(), s = document.getElementById('stage').getBoundingClientRect(); return JSON.stringify({ card: [r.left, r.top, r.width, r.height], stage: [s.left, s.top, s.width, s.height] }); }));
console.log(JSON.stringify(errors));
await c.browser.close();
