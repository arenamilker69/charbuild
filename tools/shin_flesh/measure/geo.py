import numpy as np

def unit(a):
    a = np.asarray(a, float)
    return a / (np.linalg.norm(a) + 1e-30)

def face_normals(v, f):
    n = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-30)

def vertex_normals(v, f):
    n = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    out = np.zeros_like(v)
    for k in range(3):
        np.add.at(out, f[:, k], n)
    return out / (np.linalg.norm(out, axis=1, keepdims=True) + 1e-30)

def slice_mesh(v, f, level, axis=1):
    d = v[:, axis] - level
    df = d[f]
    side = df > 0
    idx = np.where(side.any(1) & ~side.all(1))[0]
    if not len(idx):
        return np.zeros((0, 3)), np.zeros((0, 3)), idx
    tri, dt = f[idx], df[idx]
    P0, P1, got = np.zeros((len(idx), 3)), np.zeros((len(idx), 3)), np.zeros(len(idx), int)
    for a, b in [(0, 1), (1, 2), (2, 0)]:
        da, db = dt[:, a], dt[:, b]
        ok = (da > 0) != (db > 0)
        t = np.where(ok, da / np.where(ok, da - db, 1.0), 0.0)
        p = v[tri[:, a]] + (v[tri[:, b]] - v[tri[:, a]]) * t[:, None]
        first, second = ok & (got == 0), ok & (got == 1)
        P0[first] = p[first]
        P1[second] = p[second]
        got[ok] += 1
    return P0, P1, idx

def radial(P0, P1, angles, others=(0, 2)):
    a0, b0, a1, b1 = P0[:, others[0]], P0[:, others[1]], P1[:, others[0]], P1[:, others[1]]
    out, which = np.full(len(angles), np.nan), np.full(len(angles), -1)
    if not len(a0):
        return out, which
    ex, ey = a1 - a0, b1 - b0
    for k, th in enumerate(angles):
        dx, dy = np.sin(th), np.cos(th)
        den = dx * ey - dy * ex
        ok = np.abs(den) > 1e-14
        s = np.where(ok, (a0 * dy - b0 * dx) / np.where(ok, den, 1.0), -1.0)
        r = np.where(ok, (a0 * ey - b0 * ex) / np.where(ok, den, 1.0), -1.0)
        hit = ok & (s >= -1e-9) & (s <= 1 + 1e-9) & (r > 1e-9)
        if hit.any():
            j = np.where(hit)[0][np.argmin(r[hit])]
            out[k], which[k] = r[j], j
    return out, which
