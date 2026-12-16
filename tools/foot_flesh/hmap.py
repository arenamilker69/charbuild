import os, sys
import numpy as np
import paths, render
from scipy.ndimage import gaussian_filter1d

def heightmap(v, f, view='top', xr=(-0.3, 0.3), zr=(-0.05, 1.05), res=0.002):
    cx, cz = (xr[0] + xr[1]) / 2, (zr[0] + zr[1]) / 2
    half = max(xr[1] - xr[0], zr[1] - zr[0]) / 2
    width = int(round(2 * half / res))
    d = [0, 1, 0] if view == 'top' else [0, -1, 0]
    cv = render.Canvas(render.camera(d, [0, 0, 1]), [cx, 0.0, cz], half, width)
    cv.mesh(v, f)
    dep = cv.depth.reshape(cv.h, cv.w)
    H = np.where(np.isfinite(dep), dep if view == 'top' else -dep, np.nan)
    cols = np.arange(cv.w); rows = np.arange(cv.h)
    xs = cx - (cols + 0.5 - cv.w / 2) / cv.scale if view == 'top' else cx + (cols + 0.5 - cv.w / 2) / cv.scale
    zs = cz + (cv.h / 2 - rows - 0.5) / cv.scale
    return H, xs, zs

def extrema(vals, xs, sigma=2.0, kind='max'):
    ok = np.isfinite(vals)
    if ok.sum() < 5: return []
    idx = np.where(ok)[0]
    seg = vals[idx[0]:idx[-1] + 1].copy()
    bad = ~np.isfinite(seg)
    if bad.any():
        seg[bad] = np.interp(np.where(bad)[0], np.where(~bad)[0], seg[~bad])
    sm = gaussian_filter1d(seg, sigma)
    out = []
    for i in range(1, len(sm) - 1):
        if kind == 'max' and sm[i] > sm[i - 1] and sm[i] >= sm[i + 1]: out.append((xs[idx[0] + i], sm[i]))
        if kind == 'min' and sm[i] < sm[i - 1] and sm[i] <= sm[i + 1]: out.append((xs[idx[0] + i], sm[i]))
    return out

if __name__ == '__main__':
    key = sys.argv[1]
    d = np.load(os.path.join(paths.REF, f'{key}_clean.npz'))
    v, f = d['v'], d['f']
    keep = (v[f][:, :, 1].max(1) > 0.012) & (v[f][:, :, 1].min(1) < 0.30)
    f = f[keep]
    H, xs, zs = heightmap(v, f)
    print(key, 'heightmap', H.shape)
    print('front outline (max z per x):')
    zmax = np.array([zs[np.where(np.isfinite(H[:, c]))[0][0]] if np.isfinite(H[:, c]).any() else np.nan for c in range(H.shape[1])])
    for x, zz in extrema(zmax, xs, sigma=3, kind='max'): print('   tip   x %.3f z %.3f' % (x, zz))
    for x, zz in extrema(zmax, xs, sigma=3, kind='min'): print('   cleft x %.3f z %.3f' % (x, zz))
    print('rows (z): ridges R(x,h) and grooves G(x,h)')
    for z in np.arange(0.66, 1.0, 0.02):
        r = np.argmin(np.abs(zs - z))
        row = np.nanmean(H[r - 1:r + 2], axis=0) if r > 0 else H[r]
        mx = extrema(row, xs, sigma=4, kind='max'); mn = extrema(row, xs, sigma=4, kind='min')
        ok = np.isfinite(row)
        if ok.sum() < 3: continue
        xl, xr_ = xs[ok].min(), xs[ok].max()
        print('  z %.2f x %.3f..%.3f  R %s  G %s' % (z, xl, xr_, ' '.join('(%.3f,%.3f)' % p for p in mx), ' '.join('(%.3f,%.3f)' % p for p in mn)))
