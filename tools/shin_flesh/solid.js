'use strict';
const BIG = 1e12;

function grid(lo, hi, cell) {
  const n = [0, 1, 2].map(k => Math.ceil((hi[k] - lo[k]) / cell));
  return { lo, cell, n, size: n[0] * n[1] * n[2] };
}
function scan(g, test, from, to) {
  const [nx, ny, nz] = g.n, out = new Uint8Array(g.size);
  const first = k => (from ? Math.max(0, Math.floor((from[k] - g.lo[k]) / g.cell)) : 0), last = k => (to ? Math.min(g.n[k], Math.ceil((to[k] - g.lo[k]) / g.cell)) : g.n[k]);
  for (let i = first(0); i < last(0); i++) {
    const x = g.lo[0] + (i + 0.5) * g.cell;
    for (let j = first(1); j < last(1); j++) {
      const y = g.lo[1] + (j + 0.5) * g.cell;
      for (let k = first(2), at = (i * ny + j) * nz + k; k < last(2); k++, at++) if (test(x, y, g.lo[2] + (k + 0.5) * g.cell)) out[at] = 1;
    }
  }
  return out;
}
function mark(g, pts) {
  const [nx, ny, nz] = g.n, out = new Uint8Array(g.size);
  for (const p of pts) {
    const i = Math.floor((p[0] - g.lo[0]) / g.cell), j = Math.floor((p[1] - g.lo[1]) / g.cell), k = Math.floor((p[2] - g.lo[2]) / g.cell);
    if (i >= 0 && i < nx && j >= 0 && j < ny && k >= 0 && k < nz) out[(i * ny + j) * nz + k] = 1;
  }
  return out;
}
function skin(verts, faces, step) {
  const out = verts.slice(), far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  for (const f of faces) {
    const a = verts[f[0]], b = verts[f[1]], c = verts[f[2]], n = Math.max(1, Math.ceil(Math.max(far(a, b), far(b, c), far(a, c)) / step));
    for (let i = 0; i <= n; i++) for (let j = 0; i + j <= n; j++) {
      const u = i / n, v = j / n, w = 1 - u - v;
      out.push([a[0] * w + b[0] * u + c[0] * v, a[1] * w + b[1] * u + c[1] * v, a[2] * w + b[2] * u + c[2] * v]);
    }
  }
  return out;
}
function lines(g, fn) {
  const [nx, ny, nz] = g.n;
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) fn((i * ny + j) * nz, 1, nz);
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) fn(i * ny * nz + k, nz, ny);
  for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) fn(j * nz + k, ny * nz, nx);
}
function spread(g, mask) {
  const d = new Float32Array(g.size), most = Math.max(...g.n), f = new Float64Array(most), v = new Int32Array(most), z = new Float64Array(most + 1);
  for (let i = 0; i < g.size; i++) d[i] = mask[i] ? 0 : BIG;
  lines(g, (start, step, n) => {
    for (let q = 0; q < n; q++) f[q] = d[start + q * step];
    let k = 0;
    v[0] = 0; z[0] = -BIG; z[1] = BIG;
    for (let q = 1; q < n; q++) {
      let s;
      for (;;) { const p = v[k]; s = (f[q] + q * q - f[p] - p * p) / (2 * (q - p)); if (s > z[k]) break; k--; }
      k++; v[k] = q; z[k] = s; z[k + 1] = BIG;
    }
    k = 0;
    for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; const p = v[k]; d[start + q * step] = (q - p) * (q - p) + f[p]; }
  });
  return d;
}
function near(g, mask, r) {
  const d = spread(g, mask), most = (r / g.cell) ** 2, out = new Uint8Array(g.size);
  for (let i = 0; i < g.size; i++) if (d[i] <= most) out[i] = 1;
  return out;
}
function flip(mask) {
  const out = new Uint8Array(mask.length);
  for (let i = 0; i < mask.length; i++) out[i] = mask[i] ? 0 : 1;
  return out;
}
const close = (g, mask, r) => flip(near(g, flip(near(g, mask, r)), r));
const open = (g, mask, r) => near(g, flip(near(g, flip(mask), r)), r);
function join(into, more) {
  for (let i = 0; i < into.length; i++) if (more[i]) into[i] = 1;
  return into;
}
function blur(g, f, sigma) {
  const r = Math.ceil(3 * sigma), w = [], buf = new Float32Array(Math.max(...g.n));
  for (let i = -r; i <= r; i++) w.push(Math.exp(-i * i / (2 * sigma * sigma)));
  const sum = w.reduce((a, b) => a + b, 0);
  lines(g, (start, step, n) => {
    for (let q = 0; q < n; q++) buf[q] = f[start + q * step];
    for (let q = 0; q < n; q++) {
      let s = 0;
      for (let i = -r; i <= r; i++) s += w[i + r] * buf[Math.min(n - 1, Math.max(0, q + i))];
      f[start + q * step] = s / sum;
    }
  });
  return f;
}
function depth(g, mask, soft) {
  const out = spread(g, mask), inn = spread(g, flip(mask)), f = new Float32Array(g.size);
  for (let i = 0; i < g.size; i++) f[i] = (Math.sqrt(out[i]) - Math.sqrt(inn[i])) * g.cell;
  return soft > 0 ? blur(g, f, soft / g.cell) : f;
}
function probe(g, f) {
  const [nx, ny, nz] = g.n, pin = (x, n) => Math.min(n - 1.000001, Math.max(0, x));
  return p => {
    const x = pin((p[0] - g.lo[0]) / g.cell - 0.5, nx), y = pin((p[1] - g.lo[1]) / g.cell - 0.5, ny), z = pin((p[2] - g.lo[2]) / g.cell - 0.5, nz);
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), fx = x - i, fy = y - j, fz = z - k, at = (i * ny + j) * nz + k, row = nz, slab = ny * nz;
    const a = f[at] * (1 - fz) + f[at + 1] * fz, b = f[at + row] * (1 - fz) + f[at + row + 1] * fz;
    const c = f[at + slab] * (1 - fz) + f[at + slab + 1] * fz, d = f[at + slab + row] * (1 - fz) + f[at + slab + row + 1] * fz;
    return (a * (1 - fy) + b * fy) * (1 - fx) + (c * (1 - fy) + d * fy) * fx;
  };
}
function reach(at, from, dir, far, step) {
  const spot = t => [from[0] + dir[0] * t, from[1] + dir[1] * t, from[2] + dir[2] * t];
  let before = at(spot(far));
  if (before < 0) return far;
  for (let t = far - step; t > 0; t -= step) {
    const now = at(spot(t));
    if (now < 0) return t + step * now / (now - before);
    before = now;
  }
  return 0;
}
module.exports = { grid, scan, mark, skin, near, flip, close, open, join, depth, probe, reach };
