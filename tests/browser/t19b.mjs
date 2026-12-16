import { start, sleep } from './lib.mjs';
for (const [w, h] of [[1000, 600], [1280, 720], [420, 760]]) {
  const c = await start('http://127.0.0.1:8000/skeleton_fit.html', { width: w, height: h });
  await c.page.keyboard.press('j'); await sleep(250);
  await c.pickJoint('kneeL');
  const seen = await c.page.evaluate(() => Object.fromEntries(['select[data-k="bone"]', 'button[data-k="pivot"]', 'select[data-k="parent"]', 'select[data-k="more"]', 'button[data-k="bones"]'].map(sel => { const n = document.querySelector(sel), r = n.getBoundingClientRect(), e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return [sel, e === n || n.contains(e)]; })));
  console.log(w + 'x' + h, JSON.stringify(seen), JSON.stringify(c.errors));
  await c.shot('s_' + w + 'x' + h);
  await c.browser.close();
}
