import numpy as np

def ray_hits(o, d, v, f, tmin=-np.inf, tmax=np.inf):
    """All hits of the line o + t d with triangles. Returns (t, face index, barycentric (u, v)) sorted by t."""
    a = v[f[:, 0]]; e1 = v[f[:, 1]] - a; e2 = v[f[:, 2]] - a
    h = np.cross(d, e2)
    det = np.einsum('ij,ij->i', e1, h)
    ok = np.abs(det) > 1e-14
    inv = np.where(ok, 1.0 / np.where(ok, det, 1.0), 0.0)
    s = o - a
    u = np.einsum('ij,ij->i', s, h) * inv
    q = np.cross(s, e1)
    w = (q @ d) * inv
    t = np.einsum('ij,ij->i', e2, q) * inv
    hit = ok & (u >= -1e-9) & (w >= -1e-9) & (u + w <= 1 + 1e-9) & (t >= tmin) & (t <= tmax)
    idx = np.where(hit)[0]
    order = np.argsort(t[idx])
    idx = idx[order]
    return t[idx], idx, np.stack([u[idx], w[idx]], axis=1)

def face_normals(v, f):
    n = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    return n / (np.linalg.norm(n, axis=1)[:, None] + 1e-30)
