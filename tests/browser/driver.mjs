import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
process.env.LD_LIBRARY_PATH = '/tmp/al2023/lib';
process.env.FONTCONFIG_PATH = '/tmp/fonts';
export async function open(url, { width = 1500, height = 950 } = {}) {
  chromium.setGraphicsMode = true;
  const browser = await puppeteer.launch({
    args: [...chromium.args, '--no-sandbox', '--disable-setuid-sandbox'],
    executablePath: await chromium.executablePath(), headless: 'shell', defaultViewport: { width, height }
  });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + (e.stack || e.message || e)));
  page.on('console', m => { if (m.type() === 'error') errors.push('console.error: ' + m.text()); });
  page.on('requestfailed', r => errors.push('requestfailed: ' + r.url() + ' ' + (r.failure() || {}).errorText));
  page.on('response', r => { if (r.status() >= 400) errors.push('http ' + r.status() + ': ' + r.url()); });
  if (process.env.SEAMS) {
    await page.setRequestInterception(true);
    page.on('request', async r => {
      if (!r.url().endsWith('/skeleton_fit_balls.js')) return r.continue();
      const text = await (await fetch(r.url())).text();
      r.respond({ status: 200, contentType: 'application/javascript', body: text + '\n;SkeletonFitBalls.forBody = () => ({});\n' });
    });
  }
  await page.goto(url, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => /bone meshes|Could not|failed/i.test(document.getElementById('headerStatus')?.textContent || ''), { timeout: 120000 });
  await new Promise(r => setTimeout(r, 400));
  return { browser, page, errors };
}
export const sleep = ms => new Promise(r => setTimeout(r, ms));
