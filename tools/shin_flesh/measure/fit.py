import sys
import numpy as np
from scipy.optimize import least_squares
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation
import paths
from geo import unit, slice_mesh, radial, face_normals
from legskel import Leg
from scans import std, find

PLAN = paths.plan()
LEGS = PLAN['legs']

def loop_centre(v, f, y, seed):
    P0, P1, _ = slice_mesh(v, f, y, 1)
    keys, parent = {}, list(range(len(P0)))
    def root(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i
    for i, (a, b) in enumerate(zip(P0, P1)):
        for p in (a, b):
            k = (round(p[0], 3), round(p[2], 3))
            if k in keys:
                parent[root(i)] = root(keys[k])
            else:
                keys[k] = i
    groups = {}
    for i in range(len(P0)):
        groups.setdefault(root(i), []).append(i)
    best = None
    for g in groups.values():
        pts = np.concatenate([P0[g], P1[g]])
        lo, hi = pts.min(0), pts.max(0)
        c = (lo + hi) / 2
        if hi[0] - lo[0] < 1.5 or hi[2] - lo[2] < 1.5:
            continue
        dist = np.hypot(c[0] - seed[0], c[2] - seed[1])
        if best is None or dist < best[0]:
            best = (dist, c)
    return best[1]

def statue_leg(key):
    e = LEGS[key]
    v, f = std(find(e['statue']))
    hint = np.array(e['front'], float)
    A, K = loop_centre(v, f, e['ankle'], e['ankle_near']), loop_centre(v, f, e['knee'], e['knee_near'])
    if e['side'] == 'L':
        v, f = v * np.array([-1.0, 1, 1]), f[:, ::-1]
        K[0], A[0], hint[0] = -K[0], -A[0], -hint[0]
    L, U = np.linalg.norm(K - A), unit(K - A)
    c = v[f].mean(1)
    t = (c - A) @ U
    rad = np.linalg.norm((c - A) - np.outer(t, U), axis=1)
    f = f[(t > -0.3 * L) & (t < 1.3 * L) & (rad < 0.55 * L)]
    used = np.unique(f)
    remap = np.full(len(v), -1)
    remap[used] = np.arange(len(used))
    return v[used], remap[f], K, A, hint, e

def start_frame(K, A, hint):
    U = unit(K - A)
    F = unit(hint - (hint @ U) * U)
    return np.stack([np.cross(U, F), U, F], axis=1)

def skin_cloud(v, f, K, A, hint, levels=140, nang=120, lo=-0.25, hi=1.25):
    R0 = start_frame(K, A, hint)
    w = (v - A) @ R0
    n = face_normals(w, f)
    L = np.linalg.norm(K - A)
    ang = np.linspace(0, 2 * np.pi, nang, endpoint=False)
    pts, nrm = [], []
    for lev in np.linspace(lo * L, hi * L, levels):
        P0, P1, idx = slice_mesh(w, f, lev, 1)
        r, which = radial(P0, P1, ang)
        ok = ~np.isnan(r)
        pts.append(np.stack([np.sin(ang[ok]) * r[ok], np.full(ok.sum(), lev), np.cos(ang[ok]) * r[ok]], 1))
        nrm.append(n[idx[which[ok]]])
    p, nn = np.concatenate(pts), np.concatenate(nrm)
    inward = np.einsum('ij,ij->i', nn, p * np.array([1, 0, 1.0])) < 0
    nn[inward] = -nn[inward]
    return p @ R0.T + A, nn @ R0.T

class Fit:
    def __init__(self, key):
        self.key = key
        self.v, self.f, self.K, self.A, self.hint, self.e = statue_leg(key)
        leg = self.leg = Leg(self.e['sex'])
        self.cloud, self.cn = skin_cloud(self.v, self.f, self.K, self.A, self.hint)
        self.tree = cKDTree(self.cloud)
        self.sets = leg.landmarks()
        self.lm = np.concatenate([leg.frame(leg.bones[b][0][idx]) for _, b, idx, d, w in self.sets])
        self.depth = np.concatenate([np.full(len(idx), d) for _, b, idx, d, w in self.sets])
        self.weight = np.concatenate([np.full(len(idx), w / np.sqrt(len(idx))) for _, b, idx, d, w in self.sets])
        self.allb = np.concatenate([leg.frame(leg.bones['Tibia'][0][::3]), leg.frame(leg.bones['Fibula'][0][::3])])
        self.R0 = start_frame(self.K, self.A, self.hint)
        self.s0 = np.linalg.norm(self.K - self.A) / leg.L

    def scales(self, x):
        return self.s0 * np.exp(x[6]), self.s0 * np.exp(x[7])

    def place(self, x, c):
        R = Rotation.from_rotvec(x[:3]).as_matrix() @ self.R0
        along, across = self.scales(x)
        return (c * np.array([across, along, across])) @ R.T + self.A + x[3:6] * self.s0 * 0.01

    def to_leg(self, q):
        x = self.x
        R = Rotation.from_rotvec(x[:3]).as_matrix() @ self.R0
        along, across = self.scales(x)
        return ((q - self.A - x[3:6] * self.s0 * 0.01) @ R) / np.array([across, along, across])

    def inside(self, q):
        _, i = self.tree.query(q)
        return np.einsum('ij,ij->i', q - self.cloud[i], self.cn[i])

    def residuals(self, x, parts=False):
        across = self.scales(x)[1]
        a = self.inside(self.place(x, self.lm)) / across * 1000 + self.depth
        b = np.maximum(0, self.inside(self.place(x, self.allb)) / across * 1000 + 2.0)
        if parts:
            return a, b
        return np.concatenate([a * self.weight * 3, b * 0.15, [x[6] * 20, (x[7] - x[6]) * 10]])

    def solve(self, twists=(-40, -20, 0, 20, 40)):
        best = None
        for tw in twists:
            x0 = np.zeros(8)
            x0[:3] = Rotation.from_rotvec(np.radians(tw) * unit(self.K - self.A)).as_rotvec()
            r = least_squares(self.residuals, x0, loss='soft_l1', f_scale=1.0, diff_step=1e-3, max_nfev=300)
            if best is None or r.cost < best.cost:
                best = r
        self.x = best.x
        return best

if __name__ == '__main__':
    for key in sys.argv[1:] or paths.used(PLAN):
        fit = Fit(key)
        best = fit.solve()
        a, b = fit.residuals(fit.x, parts=True)
        along, across = fit.scales(fit.x)
        print(key, 'cost', round(best.cost, 1), 'scan units per metre along', round(along, 2), 'across', round(across, 2))
        k = 0
        for name, bone, idx, d, w in fit.sets:
            seg = a[k:k + len(idx)]
            k += len(idx)
            print('   %-24s %4.1f mm under the skin, %4.1f mm wanted' % (name, d - seg.mean(), d))
        print('   bone points less than 2 mm under the skin: %d of %d, the worst %.1f mm outside it' % ((b > 0).sum(), len(b), b.max() - 2), flush=True)
        np.savez(paths.work(f'fit_{key}.npz'), v=fit.to_leg(fit.v), f=fit.f)
