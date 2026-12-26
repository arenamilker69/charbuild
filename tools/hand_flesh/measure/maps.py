import os, sys, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', '..', 'shin_flesh', 'measure'))
import scans, paths
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

def unit(a):
    a = np.asarray(a, float)
    return a / np.linalg.norm(a)

def crop(v, f, centre, radius, seed):
    near = np.linalg.norm(v - centre, axis=1) < radius
    f = f[near[f].all(1)]
    used = np.unique(f)
    index = np.full(len(v), -1)
    index[used] = np.arange(len(used))
    v, f = v[used], index[f]
    graph = coo_matrix((np.ones(len(f) * 3), (f.ravel(), np.roll(f, 1, axis=1).ravel())), shape=(len(v), len(v)))
    label = connected_components(graph, directed=False)[1]
    return v, f[label[f[:, 0]] == label[np.argmin(np.linalg.norm(v - seed, axis=1))]]

def raster(q, f, half, res):
    n = int(round(2 * half / res))
    top, bot = np.full((n, n), -np.inf), np.full((n, n), np.inf)
    P = q[f]
    X, Y, Z = (P[:, :, 0] + half) / res, (P[:, :, 1] + half) / res, P[:, :, 2]
    for x, y, z in zip(X, Y, Z):
        x0, x1 = max(int(np.floor(x.min())), 0), min(int(np.ceil(x.max())), n - 1)
        y0, y1 = max(int(np.floor(y.min())), 0), min(int(np.ceil(y.max())), n - 1)
        d = (y[1] - y[2]) * (x[0] - x[2]) + (x[2] - x[1]) * (y[0] - y[2])
        if x1 < x0 or y1 < y0 or abs(d) < 1e-12: continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        a = ((y[1] - y[2]) * (gx - x[2]) + (x[2] - x[1]) * (gy - y[2])) / d
        b = ((y[2] - y[0]) * (gx - x[2]) + (x[0] - x[2]) * (gy - y[2])) / d
        inside = (a >= -1e-9) & (b >= -1e-9) & (a + b <= 1 + 1e-9)
        if not inside.any(): continue
        height = a * z[0] + b * z[1] + (1 - a - b) * z[2]
        t, u = top[y0:y1 + 1, x0:x1 + 1], bot[y0:y1 + 1, x0:x1 + 1]
        t[inside], u[inside] = np.maximum(t[inside], height[inside]), np.minimum(u[inside], height[inside])
    return top, bot

def loops(v, f, origin, normal):
    d = (v - origin) @ normal
    up = d[f] > 0
    link, place = {}, {}
    for tri in f[up.any(1) & ~up.all(1)]:
        ends = []
        for i in range(3):
            a, b = int(tri[i]), int(tri[(i + 1) % 3])
            if (d[a] > 0) != (d[b] > 0):
                key = (min(a, b), max(a, b))
                place[key] = v[a] + (v[b] - v[a]) * (d[a] / (d[a] - d[b]))
                ends.append(key)
        if len(ends) == 2:
            link.setdefault(ends[0], []).append(ends[1])
            link.setdefault(ends[1], []).append(ends[0])
    out, seen = [], set()
    for start in link:
        if start in seen: continue
        loop, last, here = [start], None, start
        seen.add(start)
        while True:
            onward = [k for k in link[here] if k != last and k not in seen]
            if not onward: break
            last, here = here, onward[0]
            loop.append(here)
            seen.add(here)
        if len(loop) > 5: out.append(np.array([place[k] for k in loop]))
    return out

def holds(loop, p):
    x, y = loop[:, 0], loop[:, 1]
    x2, y2 = np.roll(x, -1), np.roll(y, -1)
    cross = (y > p[1]) != (y2 > p[1])
    at = x + (p[1] - y) / np.where(y2 == y, 1e-30, y2 - y) * (x2 - x)
    return (cross & (at > p[0])).sum() % 2 == 1

class Hand:
    def __init__(self, e):
        v, f = scans.load(scans.find(e['statue']))
        self.e, self.c = e, np.array(e['centre'], float)
        self.v, self.f = crop(np.asarray(v, float), np.asarray(f), self.c, e['radius'], np.array(e.get('seed', e['centre']), float))
        self.half, self.res = e.get('half', 10.0), e.get('res', 0.05)
        self.frame(e['along'], e['normal'])

    def frame(self, along, normal):
        z = unit(normal)
        x = unit(np.asarray(along, float) - z * (np.asarray(along, float) @ z))
        self.B = np.stack([x, np.cross(z, x), z])
        self.q = (self.v - self.c) @ self.B.T
        self.top, self.bot = raster(self.q, self.f, self.half, self.res)
        self.mask = np.isfinite(self.top) & np.isfinite(self.bot)

    def at(self, a, b):
        i, j = int(np.floor((a + self.half) / self.res)), int(np.floor((b + self.half) / self.res))
        n = len(self.top)
        if i < 0 or j < 0 or i >= n or j >= n or not self.mask[j, i]: return None
        return self.top[j, i], self.bot[j, i]

    def reach(self, p, n, limit):
        step, k = self.res * 0.5, 0
        while k * step < limit and self.at(*(p + n * (k + 1) * step)) is not None: k += 1
        return k * step

    def section(self, p, d):
        e1 = unit(np.cross([0, 0, 1.0], d))
        e2 = np.cross(d, e1)
        best = None
        for loop in loops(self.q, self.f, p, d):
            flat = np.stack([(loop - p) @ e1, (loop - p) @ e2], 1)
            if holds(flat, (0, 0)) and (best is None or np.ptp(flat[:, 0]) < np.ptp(best[:, 0])): best = flat
        return best, e1, e2
