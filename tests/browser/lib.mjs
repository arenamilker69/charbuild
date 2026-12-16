import fs from 'fs';
import { open, sleep } from './driver.mjs';
fs.mkdirSync('out', { recursive: true });
export { sleep };
export async function start(url = 'http://127.0.0.1:8000/skeleton_fit.html', size) {
  const ctx = await open(url, size);
  const { page } = ctx;
  ctx.shot = async (name, clip) => page.screenshot({ path: `out/${name}.png`, ...(clip ? { clip } : {}) });
  ctx.screenOf = (bone, local = [0, 0, 0]) => page.evaluate((bone, local) => {
    const body = selectedBody(), box = body.partBounds.get(bone), rect = canvas.getBoundingClientRect();
    const half = [0, 1, 2].map(i => (box.max[i] - box.min[i]) / 2);
    const fitted = [0, 1, 2].map(i => box.center[i] + local[i] * half[i]);
    const p = SkeletonFitRig.posedBonePoint(fitted, body, bone);
    return SkeletonFitCamera.projectPoint(camera, SkeletonFitRig.transformLocalToWorld(body, p), rect);
  }, bone, local);
  ctx.jointScreen = id => page.evaluate(id => {
    const body = selectedBody(), rect = canvas.getBoundingClientRect();
    return SkeletonFitCamera.projectPoint(camera, SkeletonFitRig.transformLocalToWorld(body, SkeletonFitPose.jointPoint(body, id)), rect);
  }, id);
  ctx.pointOn = async (bone, bias = [0, 0]) => {
    const found = await page.evaluate((bone, bias) => {
      const body = selectedBody(), rect = canvas.getBoundingClientRect(), mesh = body.pickMeshes.find(m => m.name === bone);
      let lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
      for (let i = 0; i < mesh.vertices.length; i += 7) {
        const s = SkeletonFitCamera.projectPoint(camera, SkeletonFitRig.transformLocalToWorld(body, mesh.vertices[i]), rect);
        if (!s) continue;
        for (const k of [0, 1]) { lo[k] = Math.min(lo[k], s[k]); hi[k] = Math.max(hi[k], s[k]); }
      }
      const cx = (lo[0] + hi[0]) / 2 + bias[0] * (hi[0] - lo[0]) / 2, cy = (lo[1] + hi[1]) / 2 + bias[1] * (hi[1] - lo[1]) / 2;
      let best = null;
      for (let gx = 0; gx <= 24; gx++) for (let gy = 0; gy <= 24; gy++) {
        const x = lo[0] + (hi[0] - lo[0]) * gx / 24, y = lo[1] + (hi[1] - lo[1]) * gy / 24;
        if (x < rect.left + 2 || x > rect.right - 2 || y < rect.top + 2 || y > rect.bottom - 2) continue;
        const el = document.elementFromPoint(x, y);
        if (el !== canvas) continue;
        const hit = worldHit(x, y);
        if (!hit || hit.bone !== bone || hit.body !== body) continue;
        const d = Math.hypot(x - cx, y - cy);
        if (!best || d < best.d) best = { x, y, d };
      }
      return best;
    }, bone, bias);
    if (!found) throw new Error('no visible point on ' + bone);
    return [found.x, found.y];
  };
  ctx.click = async (x, y) => { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.up(); await sleep(150); };
  ctx.status = () => page.$eval('.joints-msg span', n => n.textContent);
  ctx.pickJoint = async id => { await page.select('#jointList', id); await sleep(150); };
  ctx.view = async (yaw, pitch, distance, target) => { await page.evaluate((yaw, pitch, distance, target) => { camera.yaw = yaw; camera.pitch = pitch; camera.distance = distance; if (target) camera.target = target; camera.position = SkeletonFitCamera.orbitEye(camera); updateCameraUI(); draw(); }, yaw, pitch, distance, target); await sleep(120); };
  ctx.btn = async text => { const ok = await page.evaluate(text => { const b = [...document.querySelectorAll('.joints-card button')].find(n => n.textContent.trim() === text && !n.hidden); if (!b) return false; b.click(); return true; }, text); await sleep(150); return ok; };
  ctx.setRange = async (index, value) => { await page.evaluate((index, value) => { const r = document.querySelectorAll('.joints-range input[type=range]')[index]; r.value = String(value); r.dispatchEvent(new Event('input', { bubbles: true })); }, index, value); await sleep(150); };
  ctx.setNum = async (selector, index, value) => { await page.evaluate((selector, index, value) => { const r = document.querySelectorAll(selector)[index]; r.value = String(value); r.dispatchEvent(new Event('change', { bubbles: true })); }, selector, index, value); await sleep(150); };
  return ctx;
}
