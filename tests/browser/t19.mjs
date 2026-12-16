import { start, sleep } from './lib.mjs';
for (const [w, h] of [[1000, 600], [700, 560], [420, 760]]) {
  const c = await start('http://127.0.0.1:8000/skeleton_fit.html', { width: w, height: h });
  const { page, errors } = c;
  await page.click('#jointsToggle'); await sleep(300);
  await c.pickJoint('kneeL');
  const info = await page.evaluate(() => { const card = document.querySelector('.joints-card').getBoundingClientRect(); const seen = text => { const n = [...document.querySelectorAll('.joints-card button')].find(x => x.textContent === text); const r = n.getBoundingClientRect(); const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return e === n && r.bottom <= Math.min(card.bottom, innerHeight) + 1; }; return { card: [card.left, card.top, card.width, card.height].map(Math.round), move: seen('Click a spot'), bones: seen('Click bones') }; });
  console.log(w + 'x' + h, JSON.stringify(info), JSON.stringify(errors));
  await c.shot(`small_${w}x${h}`);
  await c.browser.close();
}
