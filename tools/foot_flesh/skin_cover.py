import numpy as np
from skin_core import orient, vertex_normals, closest_on_mesh, inside

THICK = [('Tibia', 0.0025), ('Fibula', 0.0025), ('Cal', 0.004), ('Tal', 0.003), ('Nav', 0.003), ('Cub', 0.003), ('MedCun', 0.003), ('InterCun', 0.003), ('LatCun', 0.003),
         ('FootMeta', 0.003), ('FootSesa', 0.003), ('FootProxP', 0.0015), ('FootMidP', 0.0015), ('FootDistP', 0.0015)]

def bone_points(S, y_top, step=1):
    pts, need, owner = [], [], []
    for name in S.names('R'):
        v = S.bones[name][0]
        v = v[v[:, 1] < y_top - 0.004][::step]
        t = [val for key, val in THICK if name.startswith(key)][0]
        pts.append(v)
        need.append(np.full(len(v), t))
        owner += [name] * len(v)
    return np.vstack(pts), np.concatenate(need), np.array(owner)

def capped(v, f, rim):
    c = v[rim].mean(0)
    vv = np.vstack([v, c])
    extra = [[rim[i], rim[(i + 1) % len(rim)], len(v)] for i in range(len(rim))]
    ff, border, bad = orient(vv, np.vstack([f, np.array(extra, dtype=np.int64)]))
    if border or bad:
        raise RuntimeError(f'skin is not closed: {len(border)} open edges, {len(bad)} bad edges')
    return vv, ff

def depths(pts, v, f, rim):
    d, q, face = closest_on_mesh(pts, v, f)
    vv, ff = capped(v, f, rim)
    ins = inside(pts, vv, ff)
    return np.where(ins, d, -d), face

def cover(mesh, S, sole, y_top, rim_names, iters=14, cap=0.004, total=0.008, verbose=True, fixed=(), upright=(), limit=None):
    pts, need, owner = bone_points(S, y_top)
    v, f = mesh.arrays()
    f, border, bad = orient(v, f)
    rim = [mesh.index[n] for n in rim_names]
    locked = np.array([mesh.index[n] for n in fixed], dtype=np.int64)
    plumb = np.array([mesh.index[n] for n in upright], dtype=np.int64)
    start, before = v.copy(), None
    for it in range(iters):
        depth, face = depths(pts, v, f, rim)
        lack = need - depth
        bad_pts = np.where(lack > 1e-4)[0]
        now = (len(bad_pts), round(float(lack.max()), 5))
        if now == before:
            break
        before = now
        if verbose:
            worst = {}
            for i in bad_pts:
                worst[owner[i]] = max(worst.get(owner[i], 0), lack[i])
            print(f'cover {it}: {len(bad_pts)} bone points too shallow', {str(k): round(float(val) * 1000, 1) for k, val in sorted(worst.items(), key=lambda kv: -kv[1])[:8]})
        if not len(bad_pts):
            break
        vn = vertex_normals(v, f)
        push = np.zeros(len(v))
        for i in bad_pts:
            tri = f[face[i]]
            dist = np.linalg.norm(v[tri] - pts[i], axis=1)
            w = 1.0 / (dist + 0.004)
            w = w / w.max()
            np.maximum.at(push, tri, lack[i] * (0.55 + 0.45 * w))
        push[locked] = 0
        if len(plumb):
            vn[plumb] = np.sign(vn[plumb, 1])[:, None] * np.array([0.0, 1.0, 0.0])
        room = np.clip(total - np.linalg.norm(v - start, axis=1), 0, None)
        v = v + vn * np.minimum(np.minimum(push, cap), room)[:, None]
        v[:, 1] = np.maximum(v[:, 1], sole)
        if limit:
            v = limit(v)
    moved = np.linalg.norm(v - start, axis=1)
    for i, p in enumerate(v):
        mesh.pos[i] = p
    return f, moved
