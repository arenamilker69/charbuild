import os, sys
import numpy as np
import paths, render
from footcut import std, find, face_normals
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from PIL import ImageDraw

REFS = {
    'cesarini': dict(statue='Cesarini', box=((15.0, 34.0), (-26.2, -18.2)), ground=11.334, plane=None, eps=0.05, top=13.0, fwd=(1, 0), left=True, cut=0.004),
    'ares': dict(statue='Ares', box=((-24.5, -10.5), (1.5, 19.5)), ground=None, plane=(2.4, 3.45), eps=0.10, top=13.0, fwd=(-0.6, 0.8), left=False, cut=0.028),
}

def rot_to_up(n):
    n = n / np.linalg.norm(n)
    up = np.array([0.0, 1.0, 0.0])
    ax = np.cross(n, up); s = np.linalg.norm(ax); c = n @ up
    if s < 1e-12: return np.eye(3)
    ax /= s
    K = np.array([[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]])
    return np.eye(3) + s * K + (1 - c) * K @ K

def largest_component(v, f):
    n = len(v)
    a = np.concatenate([f[:, 0], f[:, 1], f[:, 2]])
    b = np.concatenate([f[:, 1], f[:, 2], f[:, 0]])
    g = coo_matrix((np.ones(len(a)), (a, b)), shape=(n, n))
    k, lab = connected_components(g, directed=False)
    used = np.zeros(n, bool); used[np.unique(f)] = True
    counts = np.bincount(lab[used], minlength=k)
    best = counts.argmax()
    keep = lab[f[:, 0]] == best
    return f[keep], counts[best], np.sort(counts)[::-1][:5]

def compact(v, f):
    used = np.unique(f)
    remap = np.full(len(v), -1); remap[used] = np.arange(len(used))
    return v[used], remap[f]

def extract(key, verbose=True):
    r = REFS[key]
    name = find(r['statue'])
    v, f = std(name)
    (x0, x1), (z0, z1) = r['box']
    c = v[f].mean(1)
    keep = (c[:, 0] >= x0) & (c[:, 0] <= x1) & (c[:, 2] >= z0) & (c[:, 2] <= z1)
    f2 = f[keep]
    v2, f2 = compact(v, f2)
    ground = r['ground']
    if r['plane'] is not None:
        n, a = face_normals(v2, f2)
        cy = v2[f2].mean(1)
        sel = (n[:, 1] > 0.9) & (cy[:, 1] >= r['plane'][0]) & (cy[:, 1] <= r['plane'][1])
        pts = cy[sel]; w = a[sel]
        A = np.stack([pts[:, 0], pts[:, 2], np.ones(len(pts))], 1)
        coef = np.linalg.lstsq(A * w[:, None], pts[:, 1] * w, rcond=None)[0]
        nrm = np.array([-coef[0], 1.0, -coef[1]])
        R = rot_to_up(nrm)
        centre = np.array([pts[:, 0].mean(), 0, pts[:, 2].mean()]); centre[1] = coef[0] * centre[0] + coef[1] * centre[2] + coef[2]
        v2 = (v2 - centre) @ R.T + centre
        ground = centre[1]
        res = (v2[f2].mean(1)[sel][:, 1] - ground)
        if verbose: print('  plane tilt deg', np.degrees(np.arccos(nrm[1] / np.linalg.norm(nrm))).round(2), 'ground', round(ground, 3), 'residual p5/p50/p95', np.round(np.percentile(res, [5, 50, 95]), 3))
    ymax = v2[f2][:, :, 1].max(1)
    keep = (ymax > ground + r['eps']) & (v2[f2].mean(1)[:, 1] <= ground + r['top'])
    f2 = f2[keep]
    f2, cnt, top5 = largest_component(v2, f2)
    v2, f2 = compact(v2, f2)
    if verbose:
        print(key, name, 'faces', len(f2), 'component sizes', top5, 'bbox', np.round(v2.min(0), 2), np.round(v2.max(0), 2), 'ground', round(ground, 3))
    return v2, f2, r, ground

def normalise(v, f, r, ground):
    fwd = np.array([r['fwd'][0], 0.0, r['fwd'][1]]); fwd /= np.linalg.norm(fwd)
    low = v[(v[:, 1] < ground + 0.25 * (v[:, 1].max() - ground))]
    h = low[:, [0, 2]] - low[:, [0, 2]].mean(0)
    w, e = np.linalg.eigh(h.T @ h)
    a = e[:, -1]
    a3 = np.array([a[0], 0.0, a[1]])
    if a3 @ fwd < 0: a3 = -a3
    up = np.array([0.0, 1.0, 0.0])
    X = np.cross(up, a3)
    R = np.stack([X, up, a3])
    q = v @ R.T
    if r['left']:
        q[:, 0] = -q[:, 0]
        f = f[:, ::-1]
    lowq = q[q[:, 1] < ground + 0.25 * (q[:, 1].max() - ground)]
    z0, z1 = lowq[:, 2].min(), lowq[:, 2].max()
    L = z1 - z0
    heel = lowq[lowq[:, 2] < z0 + 0.06 * L]
    x0 = heel[:, 0].mean()
    q = (q - np.array([x0, ground, z0])) / L
    return q, f, L, a3

def views(q, f, title, fn, half=0.62, width=560, extra=None):
    c = np.array([0.0, 0.25, 0.5])
    ims = []
    for label, d, u in [('top (toes up, medial=+X)', [0, 1, 0], [0, 0, 1]), ('medial side (from +X)', [1, 0, 0], [0, 1, 0]), ('lateral side (from -X)', [-1, 0, 0], [0, 1, 0]),
                        ('front (from toes)', [0, 0, 1], [0, 1, 0]), ('back (from heel)', [0, 0, -1], [0, 1, 0]), ('front-medial 3/4', [0.7, 0.45, 0.7], [0, 1, 0])]:
        cv = render.Canvas(render.camera(d, u), c, half, width)
        cv.mesh(q, f)
        if extra: extra(cv, label)
        img = cv.image()
        dr = ImageDraw.Draw(img)
        for k in range(-6, 13):
            t = k / 10
            for axis in range(3):
                p0 = c.copy(); p1 = c.copy()
                other = [i for i in range(3) if i != axis]
                for o in other:
                    a = c.copy(); b = c.copy()
                    a[axis] = t; b[axis] = t
                    a[o] -= half; b[o] += half
                    s = cv.project(np.array([a, b]))
                    if abs(s[0, 0] - s[1, 0]) + abs(s[0, 1] - s[1, 1]) < 2: continue
                    col = [(150, 150, 235), (150, 215, 150), (235, 150, 150)][axis]
                    if k % 5 == 0: col = tuple(int(x * 0.6) for x in col)
                    if label.startswith('front-medial'): continue
                    dr.line([s[0, 0], s[0, 1], s[1, 0], s[1, 1]], fill=col, width=1)
        render.label(img, f'{title} {label}')
        ims.append(img)
    render.grid(ims, 3).save(fn)

def clean(q, f, cut):
    keep = q[f][:, :, 1].max(1) > cut
    f2, count, top = largest_component(q, f[keep])
    return compact(q, f2)

if __name__ == '__main__':
    for key in sys.argv[1:] or list(REFS):
        v, f, r, ground = extract(key)
        q, f2, L, a3 = normalise(v, f, r, ground)
        print('  length (scan units)', round(L, 3), 'axis', np.round(a3, 3), 'norm bbox', np.round(q.min(0), 3), np.round(q.max(0), 3))
        q, f2 = clean(q, f2, r['cut'])
        np.savez(os.path.join(paths.REF, f'{key}_clean.npz'), v=q, f=f2, L=L)
        views(q, f2, key, os.path.join(paths.OUT, f'ref_{key}.png'))
