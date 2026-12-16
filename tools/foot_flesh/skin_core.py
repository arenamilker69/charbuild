import numpy as np
from surf import Surf, unit

class Mesh:
    def __init__(self):
        self.names = []
        self.index = {}
        self.pos = []
        self.bone = []
        self.faces = []

    def add(self, name, p, bone):
        if name in self.index:
            raise ValueError('duplicate ' + name)
        self.index[name] = len(self.names)
        self.names.append(name)
        self.pos.append(np.asarray(p, dtype=float))
        self.bone.append(bone)
        return name

    def p(self, name):
        return self.pos[self.index[name]]

    def tri(self, a, b, c):
        if len({a, b, c}) == 3:
            self.faces.append((self.index[a], self.index[b], self.index[c]))

    def quad(self, a, b, c, d):
        if np.linalg.norm(self.p(a) - self.p(c)) <= np.linalg.norm(self.p(b) - self.p(d)):
            self.tri(a, b, c)
            self.tri(a, c, d)
        else:
            self.tri(a, b, d)
            self.tri(b, c, d)

    def stitch(self, A, B, closed=True):
        n, m = len(A), len(B)
        A2 = A + [A[0]] if closed else A
        B2 = B + [B[0]] if closed else B
        i = j = 0
        while i < len(A2) - 1 or j < len(B2) - 1:
            can_a, can_b = i < len(A2) - 1, j < len(B2) - 1
            if can_a and can_b:
                da = np.linalg.norm(self.p(A2[i + 1]) - self.p(B2[j]))
                db = np.linalg.norm(self.p(A2[i]) - self.p(B2[j + 1]))
                step_a = da <= db
            else:
                step_a = can_a
            if step_a:
                self.tri(A2[i], A2[i + 1], B2[j])
                i += 1
            else:
                self.tri(A2[i], B2[j + 1], B2[j])
                j += 1

    def fan(self, apex, ring, closed=True):
        r = ring + [ring[0]] if closed else ring
        for a, b in zip(r[:-1], r[1:]):
            self.tri(apex, a, b)

    def arrays(self):
        return np.array(self.pos), np.array(self.faces, dtype=np.int64)

def edges_of(f):
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]])
    return np.unique(np.sort(e, axis=1), axis=0)

def cliques(n, edges):
    nb = [set() for _ in range(n)]
    for a, b in edges:
        nb[a].add(b)
        nb[b].add(a)
    out = set()
    for a, b in edges:
        for c in nb[a] & nb[b]:
            out.add(tuple(sorted((int(a), int(b), int(c)))))
    return out

def orient(v, f):
    f = f.copy()
    edge_faces = {}
    for i, t in enumerate(f):
        for k in range(3):
            edge_faces.setdefault(tuple(sorted((int(t[k]), int(t[(k + 1) % 3])))), []).append(i)
    bad = {e: fs for e, fs in edge_faces.items() if len(fs) > 2}
    seen = np.zeros(len(f), dtype=bool)
    for start in range(len(f)):
        if seen[start]:
            continue
        seen[start] = True
        stack = [start]
        while stack:
            i = stack.pop()
            t = f[i]
            for k in range(3):
                a, b = int(t[k]), int(t[(k + 1) % 3])
                for j in edge_faces[tuple(sorted((a, b)))]:
                    if seen[j]:
                        continue
                    u = [int(x) for x in f[j]]
                    ia = u.index(a)
                    if u[(ia + 1) % 3] == b:
                        f[j] = f[j][::-1]
                    seen[j] = True
                    stack.append(j)
    c = v.mean(0)
    vol = np.sum(np.einsum('ij,ij->i', v[f[:, 0]] - c, np.cross(v[f[:, 1]] - c, v[f[:, 2]] - c)))
    if vol < 0:
        f = f[:, ::-1]
    border = [e for e, fs in edge_faces.items() if len(fs) == 1]
    return f, border, bad

def vertex_normals(v, f):
    n = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    out = np.zeros_like(v)
    for k in range(3):
        np.add.at(out, f[:, k], n)
    return out / (np.linalg.norm(out, axis=1)[:, None] + 1e-30)

def point_tri_distance(p, a, b, c):
    ab, ac, ap = b - a, c - a, p - a
    d1, d2 = np.einsum('ij,ij->i', ab, ap), np.einsum('ij,ij->i', ac, ap)
    bp = p - b
    d3, d4 = np.einsum('ij,ij->i', ab, bp), np.einsum('ij,ij->i', ac, bp)
    cp = p - c
    d5, d6 = np.einsum('ij,ij->i', ab, cp), np.einsum('ij,ij->i', ac, cp)
    va, vb, vc = d3 * d6 - d5 * d4, d5 * d2 - d1 * d6, d1 * d4 - d3 * d2
    out = np.empty_like(p)
    done = np.zeros(len(p), dtype=bool)
    def put(mask, val):
        m = mask & ~done
        out[m] = val[m]
        done[m] = True
    put((d1 <= 0) & (d2 <= 0), a)
    put((d3 >= 0) & (d4 <= d3), b)
    put((d6 >= 0) & (d5 <= d6), c)
    with np.errstate(divide='ignore', invalid='ignore'):
        put((vc <= 0) & (d1 >= 0) & (d3 <= 0), a + ab * (d1 / (d1 - d3))[:, None])
        put((vb <= 0) & (d2 >= 0) & (d6 <= 0), a + ac * (d2 / (d2 - d6))[:, None])
        put((va <= 0) & (d4 - d3 >= 0) & (d5 - d6 >= 0), b + (c - b) * ((d4 - d3) / ((d4 - d3) + (d5 - d6)))[:, None])
        denom = 1.0 / (va + vb + vc)
        put(np.ones(len(p), dtype=bool), a + ab * (vb * denom)[:, None] + ac * (vc * denom)[:, None])
    return out

def closest_on_mesh(points, v, f):
    best = np.full(len(points), np.inf)
    where = np.zeros((len(points), 3))
    face = np.zeros(len(points), dtype=np.int64)
    for i, t in enumerate(f):
        q = point_tri_distance(points, np.broadcast_to(v[t[0]], points.shape), np.broadcast_to(v[t[1]], points.shape), np.broadcast_to(v[t[2]], points.shape))
        d = np.linalg.norm(points - q, axis=1)
        m = d < best
        best[m] = d[m]
        where[m] = q[m]
        face[m] = i
    return best, where, face

def winding(points, v, f, chunk=4000):
    out = np.zeros(len(points))
    a0, b0, c0 = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
    for s in range(0, len(points), chunk):
        p = points[s:s + chunk][:, None, :]
        a, b, c = a0[None] - p, b0[None] - p, c0[None] - p
        la, lb, lc = np.linalg.norm(a, axis=2), np.linalg.norm(b, axis=2), np.linalg.norm(c, axis=2)
        det = np.einsum('ijk,ijk->ij', a, np.cross(b, c))
        den = la * lb * lc + np.einsum('ijk,ijk->ij', a, b) * lc + np.einsum('ijk,ijk->ij', b, c) * la + np.einsum('ijk,ijk->ij', c, a) * lb
        out[s:s + chunk] = np.sum(2.0 * np.arctan2(det, den), axis=1) / (4.0 * np.pi)
    return out

def inside(points, v, f):
    return winding(points, v, f) > 0.5
