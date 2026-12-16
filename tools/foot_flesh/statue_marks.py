import os, sys
import numpy as np
import paths, render
from scipy.ndimage import gaussian_filter

def load_ref(key):
    d = np.load(os.path.join(paths.REF, f'{key}_clean.npz'))
    return d['v'].astype(float), d['f'].astype(np.int64)

def sidemap(v, f, side, yr=(-0.02, 0.62), zr=(-0.12, 0.62), res=0.004):
    cy, cz = (yr[0] + yr[1]) / 2, (zr[0] + zr[1]) / 2
    half = max(yr[1] - yr[0], zr[1] - zr[0]) / 2
    width = int(round(2 * half / res))
    d = [1, 0, 0] if side == 'medial' else [-1, 0, 0]
    cv = render.Canvas(render.camera(d, [0, 1, 0]), [0.0, cy, cz], half, width)
    cv.mesh(v, f)
    dep = cv.depth.reshape(cv.h, cv.w)
    X = np.where(np.isfinite(dep), dep if side == 'medial' else -dep, np.nan)
    cols = np.arange(cv.w); rows = np.arange(cv.h)
    zs = cz - (cols + 0.5 - cv.w / 2) / cv.scale if side == 'medial' else cz + (cols + 0.5 - cv.w / 2) / cv.scale
    ys = cy + (cv.h / 2 - rows - 0.5) / cv.scale
    return X, ys, zs

def bump(X, ys, zs, side, ywin, zwin, sigma=0.05, res=0.004):
    ok = np.isfinite(X)
    filled = np.where(ok, X, 0.0)
    w = gaussian_filter(ok.astype(float), sigma / res)
    sm = gaussian_filter(filled, sigma / res) / np.maximum(w, 1e-6)
    resid = (X - sm) * (1 if side == 'medial' else -1)
    resid[~ok] = -np.inf
    my = (ys >= ywin[0]) & (ys <= ywin[1]); mz = (zs >= zwin[0]) & (zs <= zwin[1])
    sub = resid[np.ix_(my, mz)]
    i, j = np.unravel_index(np.argmax(sub), sub.shape)
    y, z = ys[my][i], zs[mz][j]
    x = X[np.where(my)[0][i], np.where(mz)[0][j]]
    return np.array([x, y, z]), sub[i, j]

def pick(v, axis, sign, x=(-9, 9), y=(-9, 9), z=(-9, 9)):
    m = (v[:, 0] >= x[0]) & (v[:, 0] <= x[1]) & (v[:, 1] >= y[0]) & (v[:, 1] <= y[1]) & (v[:, 2] >= z[0]) & (v[:, 2] <= z[1])
    w = v[m]
    return w[np.argmax(sign * w[:, axis])]

if __name__ == '__main__':
    key = sys.argv[1]
    v, f = load_ref(key)
    for side in ['medial', 'lateral']:
        X, ys, zs = sidemap(v, f, side)
        for ywin, zwin in [((0.16, 0.42), (0.06, 0.36))]:
            p, h = bump(X, ys, zs, side, ywin, zwin)
            print(key, side, 'malleolus bump at', np.round(p, 3), 'height', round(float(h), 4))
        for y in np.arange(0.06, 0.6, 0.04):
            r = np.argmin(np.abs(ys - y))
            row = X[r]; ok = np.isfinite(row)
            if ok.sum() < 3: continue
            j = np.nanargmax(row * (1 if side == 'medial' else -1))
            print('   y %.2f extreme x %.3f at z %.3f | z range %.3f..%.3f' % (y, row[j], zs[j], zs[ok].min(), zs[ok].max()))
