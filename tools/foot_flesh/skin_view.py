import numpy as np
import render
from skel import bone_color
from skin_core import orient, edges_of, cliques

def views(W, v, f, fn, width=620, alpha=1.0, statue=False, wire=True, labels=None, which=None):
    S = W.S
    names = S.names('R')
    bv, bf, owner = S.merged(names)
    cols = np.array([bone_color(n) for n in names])[owner]
    lo = np.minimum(v.min(0), [0, 0, 0] + v.min(0)); hi = v.max(0)
    c = (lo + hi) / 2
    half = max(hi - lo) / 2 * 1.06
    keep = bv[bf][:, :, 1].min(1) < hi[1] + 0.03
    ims = []
    allviews = [('top', [0, 1, 0], [0, 0, 1]), ('medial', [1, 0, 0], [0, 1, 0]), ('lateral', [-1, 0, 0], [0, 1, 0]), ('front', [0, 0, 1], [0, 1, 0]), ('back', [0, 0, -1], [0, 1, 0]), ('bottom', [0, -1, 0], [0, 0, 1]),
                ('front-medial', [0.75, 0.45, 0.6], [0, 1, 0]), ('front-lateral', [-0.75, 0.45, 0.6], [0, 1, 0]), ('back-medial', [0.7, 0.35, -0.7], [0, 1, 0])]
    for label, d, u in allviews:
        if which and label not in which:
            continue
        cv = render.Canvas(render.camera(d, u), c, half, width)
        cv.mesh(bv, bf[keep], face_colors=cols[keep])
        if statue:
            cv.mesh(W.V, W.f, color=(150, 190, 235), alpha=0.35)
        cv.mesh(v, f, color=(242, 184, 158), alpha=alpha)
        img = cv.image()
        if wire:
            e = edges_of(f)
            segs = []
            s = cv.project(v)
            depth = cv.depth
            for a, b in e:
                mid = (s[a] + s[b]) / 2
                xi, yi = int(mid[0]), int(mid[1])
                if 0 <= xi < cv.w and 0 <= yi < cv.h and depth[yi * cv.w + xi] > mid[2] + 0.003:
                    continue
                segs.append((v[a], v[b]))
            cv.lines(img, segs, color=(120, 60, 60), width=1)
        if labels:
            cv.points(img, v, color=(200, 0, 0), r=2, labels=labels)
        ims.append(render.label(img, f'{W.sex} skin {label}'))
    render.grid(ims, 3).save(fn)

def report(v, f, names=None):
    f2, border, bad = orient(v, f)
    e = edges_of(f2)
    cl = cliques(len(v), e)
    faces = {tuple(sorted(int(x) for x in t)) for t in f2}
    print(f'vertices {len(v)} faces {len(f2)} edges {len(e)} border edges {len(border)} non-manifold edges {len(bad)} cliques {len(cl)} extra cliques {len(cl - faces)} missing {len(faces - cl)}')
    if names is not None:
        for t in sorted(cl - faces):
            print('   extra clique', [names[i] for i in t])
        for ed in bad:
            print('   non-manifold edge', [names[i] for i in ed])
        loops = sorted({names[i] for ed in border for i in ed})
        print('   border vertices', loops)
    return f2
