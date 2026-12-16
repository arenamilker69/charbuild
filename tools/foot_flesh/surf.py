import numpy as np
from raycast import ray_hits, face_normals

def unit(a):
    a = np.asarray(a, dtype=float)
    return a / (np.linalg.norm(a) + 1e-30)

class Surf:
    def __init__(self, v, f):
        self.v = np.asarray(v, dtype=float)
        self.f = np.asarray(f, dtype=np.int64)
        self.n = face_normals(self.v, self.f)

    def hits(self, o, d, tmin=0.0, tmax=0.3, facing=0):
        d = unit(d)
        t, idx, _ = ray_hits(np.asarray(o, dtype=float), d, self.v, self.f, tmin, tmax)
        if facing:
            keep = (self.n[idx] @ d) * facing > 0.02
            t = t[keep]
        return t

def boundary_edges(f):
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]])
    key = np.sort(e, axis=1)
    _, inv, cnt = np.unique(key, axis=0, return_inverse=True, return_counts=True)
    return e[cnt[inv.reshape(-1)] == 1]

def with_ground(v, f, sole, band=0.016, size=0.5):
    v = np.asarray(v, dtype=float)
    edges = boundary_edges(f)
    low = (v[edges[:, 0], 1] < sole + band) & (v[edges[:, 1], 1] < sole + band)
    edges = edges[low]
    used = np.unique(edges)
    remap = {int(i): len(v) + k for k, i in enumerate(used)}
    drop = v[used].copy()
    drop[:, 1] = sole - 0.002
    skirt = []
    for a, b in edges:
        skirt.append([b, a, remap[int(a)]])
        skirt.append([b, remap[int(a)], remap[int(b)]])
    c = v.mean(0)
    n0 = len(v) + len(drop)
    plane = np.array([[c[0] - size, sole, c[2] - size], [c[0] + size, sole, c[2] - size], [c[0] + size, sole, c[2] + size], [c[0] - size, sole, c[2] + size]])
    pf = [[n0, n0 + 1, n0 + 2], [n0, n0 + 2, n0 + 3]]
    vv = np.vstack([v, drop, plane])
    ff = np.vstack([f, np.array(skirt, dtype=np.int64).reshape(-1, 3), np.array(pf, dtype=np.int64)])
    return Surf(vv, ff)
