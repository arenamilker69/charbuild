import numpy as np
from skel import Skel
from landmarks_model import model_landmarks
from statue_marks import load_ref, sidemap, bump, pick
from raycast import ray_hits, face_normals

class TPS:
    def __init__(self, pts, vals, lam=0.0):
        self.p = np.asarray(pts, dtype=float); v = np.asarray(vals, dtype=float)
        n = len(self.p)
        K = np.linalg.norm(self.p[:, None] - self.p[None], axis=2) + lam * np.eye(n)
        P = np.hstack([np.ones((n, 1)), self.p])
        A = np.zeros((n + 4, n + 4)); A[:n, :n] = K; A[:n, n:] = P; A[n:, :n] = P.T
        sol = np.linalg.lstsq(A, np.concatenate([v, np.zeros(4)]), rcond=None)[0]
        self.w, self.a = sol[:n], sol[n:]
    def __call__(self, q):
        q = np.asarray(q, dtype=float).reshape(-1, 3)
        out = np.empty(len(q))
        for s in range(0, len(q), 20000):
            c = q[s:s + 20000]
            out[s:s + 20000] = np.linalg.norm(c[:, None] - self.p[None], axis=2) @ self.w + self.a[0] + c @ self.a[1:]
        return out

CFG = {
    'male': dict(ref='ares', sole=-0.004, heel_skin=0.007, ring_s=0.47, s_true=0.962,
                 webs=[(0.10, 0.07, 0.815), (0.02, 0.07, 0.80), (-0.058, 0.07, 0.79), (-0.125, 0.06, 0.75)],
                 tips=[(0.12, 0.05, 1.0), (0.045, 0.05, 0.98), (-0.03, 0.05, 0.955), (-0.09, 0.045, 0.905), (-0.15, 0.04, 0.85)]),
    'female': dict(ref='cesarini', sole=-0.0085, heel_skin=0.006, ring_s=0.50, s_true=1.0,
                   webs=[(0.058, 0.07, 0.845), (-0.03, 0.07, 0.895), (-0.098, 0.07, 0.86), (-0.153, 0.06, 0.79)],
                   tips=[(0.12, 0.05, 0.998), (0.005, 0.05, 0.99), (-0.07, 0.05, 0.972), (-0.135, 0.045, 0.905), (-0.18, 0.04, 0.825)]),
}

def vertex_normals(v, f):
    n = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    out = np.zeros_like(v)
    for k in range(3): np.add.at(out, f[:, k], n)
    out /= (np.linalg.norm(out, axis=1)[:, None] + 1e-30)
    return out

class Warp:
    def __init__(self, sex, lam=2e-3, verbose=True):
        self.sex = sex; self.cfg = c = CFG[sex]; self.lam = lam
        self.S = Skel(sex); self.M = model_landmarks(self.S)
        self.v, self.f = load_ref(c['ref'])
        self.vn = vertex_normals(self.v, self.f)
        cen = self.v.mean(0)
        if np.mean(np.sum((self.v - cen) * self.vn, axis=1)) < 0:
            self.f = self.f[:, ::-1]; self.vn = -self.vn
        self.cons = {0: [], 1: [], 2: []}
        self.log = []
        self.statue_marks()
        self.base_constraints()
        self.fit()
        self.height_constraints()
        if verbose:
            for line in self.log: print(line)

    def add(self, axis, p, val, why=''):
        self.cons[axis].append((np.asarray(p, dtype=float), float(val), why))

    def statue_marks(self):
        v, f = self.v, self.f
        Sm = {}
        Sm['heel_back'] = pick(v, 2, -1, y=(0.05, 0.2))
        zb = Sm['heel_back'][2]
        a = pick(v, 0, 1, y=(0.03, 0.12), z=(zb + 0.05, zb + 0.20)); b = pick(v, 0, -1, y=(0.03, 0.12), z=(zb + 0.05, zb + 0.20))
        Sm['heel_med'], Sm['heel_lat'] = a, b
        Sm['heel_c'] = np.array([(a[0] + b[0]) / 2, 0.08, zb + 0.12])
        for side in ['medial', 'lateral']:
            X, ys, zs = sidemap(v, f, side)
            p, h = bump(X, ys, zs, side, (0.16, 0.42), (0.06, 0.36))
            Sm['mall_med' if side == 'medial' else 'mall_lat'] = p
        Sm['ball_med'] = pick(v, 0, 1, y=(0.03, 0.14), z=(0.62, 0.80))
        Sm['ball_lat'] = pick(v, 0, -1, y=(0.03, 0.12), z=(0.55, 0.75))
        ys_ = self.cfg['ring_s']
        Sm['ring_front'] = pick(v, 2, 1, y=(ys_ - 0.012, ys_ + 0.012))
        Sm['ring_back'] = pick(v, 2, -1, y=(ys_ - 0.012, ys_ + 0.012))
        Sm['ring_med'] = pick(v, 0, 1, y=(ys_ - 0.012, ys_ + 0.012))
        Sm['ring_lat'] = pick(v, 0, -1, y=(ys_ - 0.012, ys_ + 0.012))
        for k, w in enumerate(self.cfg['webs']): Sm[f'web{k + 1}'] = np.array(w)
        for k, t in enumerate(self.cfg['tips']): Sm[f'tip{k + 1}'] = np.array(t)
        self.Sm = Sm
        self.log.append('statue marks: ' + ' | '.join(f'{k} {np.round(p, 3)}' for k, p in Sm.items()))

    def base_constraints(self):
        Sm, M, c = self.Sm, self.M, self.cfg
        self.scale = (M['tip1'][2] + 0.004 - (M['cal_back'][2] - c['heel_skin'])) / c['s_true']
        s = self.scale
        self.log.append(f'scale {s:.4f} m per unit')
        self.add(2, Sm['heel_back'], M['cal_back'][2] - c['heel_skin'], 'heel back')
        self.add(2, Sm['mall_med'], M['mall_med'][2], 'mall med z')
        self.add(2, Sm['mall_lat'], M['mall_lat'][2], 'mall lat z')
        self.add(2, Sm['ball_med'], M['mt1_head_med'][2], 'ball med z')
        self.add(2, Sm['ball_lat'], M['mt5_head_lat'][2], 'ball lat z')
        cal_c = (M['cal_med'][0] + M['cal_lat'][0]) / 2
        self.add(0, Sm['heel_c'], cal_c, 'heel centre x')
        self.add(0, Sm['mall_med'], M['mall_med'][0] + 0.0035, 'mall med x')
        self.add(0, Sm['mall_lat'], M['mall_lat'][0] - 0.0035, 'mall lat x')
        self.add(0, Sm['ball_med'], M['mt1_head_med'][0] + 0.005, 'ball med x')
        self.add(0, Sm['ball_lat'], M['mt5_head_lat'][0] - 0.005, 'ball lat x')
        webx = [(M[f'mt{k}_head_lat'][0] + M[f'mt{k + 1}_head_med'][0]) / 2 for k in range(1, 5)]
        for k in range(4): self.add(0, Sm[f'web{k + 1}'], webx[k], f'web{k + 1} x')
        zt = lambda k: M[f'mtp{k}'][2] + 0.34 * (M[f'tip{k}'][2] - M[f'mtp{k}'][2])
        self.webz = [(zt(k) + zt(k + 1)) / 2 for k in range(1, 5)]
        for k in range(4): self.add(2, Sm[f'web{k + 1}'], self.webz[k], f'web{k + 1} z')
        for k in range(1, 6):
            self.add(2, Sm[f'tip{k}'], M[f'tip{k}'][2] + (0.004 if k == 1 else 0.0035), f'tip{k} z')
            self.add(0, Sm[f'tip{k}'], M[f'tip{k}'][0] + (0.0 if k > 1 else -0.002), f'tip{k} x')
        tib, fib = self.S.bones['Tibia_R'][0], self.S.bones['Fibula_R'][0]
        self.ring_y = (M['mall_med'][1] + M['mall_lat'][1]) / 2 + (c['ring_s'] - (Sm['mall_med'][1] + Sm['mall_lat'][1]) / 2) * s
        ts = tib[np.abs(tib[:, 1] - self.ring_y) < 0.006]; fs = fib[np.abs(fib[:, 1] - self.ring_y) < 0.006]
        xm, xl, zf = ts[:, 0].max() + 0.004, fs[:, 0].min() - 0.008, ts[:, 2].max() + 0.003
        depth = 1.4 * (xm - xl)
        self.ring = dict(y=self.ring_y, xm=xm, xl=xl, zf=zf, zb=zf - depth)
        self.log.append(f'ring y {self.ring_y * 1000:.1f} x {xl * 1000:.1f}..{xm * 1000:.1f} z {(zf - depth) * 1000:.1f}..{zf * 1000:.1f}')
        self.add(0, Sm['ring_med'], xm, 'ring med'); self.add(0, Sm['ring_lat'], xl, 'ring lat')
        self.add(0, Sm['ring_front'], (xm + xl) / 2, 'ring front x'); self.add(0, Sm['ring_back'], (xm + xl) / 2 - 0.002, 'ring back x')
        self.add(2, Sm['ring_front'], zf, 'ring front'); self.add(2, Sm['ring_back'], zf - depth, 'ring back')
        self.add(2, Sm['ring_med'], zf - depth * 0.45, 'ring med z'); self.add(2, Sm['ring_lat'], zf - depth * 0.55, 'ring lat z')
        for x in [-0.2, 0.0, 0.2]:
            for z in [0.0, 0.25, 0.5, 0.75, 1.0]:
                self.add(1, [x, 0.0, z], c['sole'], 'ground')
        for k in ['ring_front', 'ring_back', 'ring_med', 'ring_lat']: self.add(1, Sm[k], self.ring_y, 'ring y')
        self.add(1, Sm['mall_med'], M['mall_med'][1], 'mall med y')
        self.add(1, Sm['mall_lat'], M['mall_lat'][1], 'mall lat y')

    def fit(self):
        self.W = [TPS([p for p, _, _ in self.cons[a]], [val for _, val, _ in self.cons[a]], self.lam) for a in range(3)]
        self.V = self.apply(self.v)
        self.VN = vertex_normals(self.V, self.f)

    def apply(self, q):
        q = np.asarray(q, dtype=float).reshape(-1, 3)
        return np.stack([self.W[0](q), self.W[1](q), self.W[2](q)], axis=1)

    TARGETS = [
        ('nav_top', (0, 0.8, 0.6), 4.5), ('tib_front', (0, 0.25, 1), 5.0),
        ('medcun_top', (0.3, 1, 0), 4.0), ('intercun_top', (0, 1, 0), 4.0), ('latcun_top', (0, 1, 0), 4.0), ('cub_top', (-0.4, 1, 0), 4.5),
        ('mt1_base_top', (0.2, 1, 0), 4.0), ('mt2_base_top', (0, 1, 0), 4.0), ('mt3_base_top', (0, 1, 0), 4.0), ('mt4_base_top', (-0.2, 1, 0), 4.0), ('mt5_base_top', (-0.5, 1, 0), 4.5),
        ('mt1_head_top', (0.2, 1, 0), 5.0), ('mt2_head_top', (0, 1, 0), 5.0), ('mt3_head_top', (0, 1, 0), 5.0), ('mt4_head_top', (0, 1, 0), 5.0), ('mt5_head_top', (-0.4, 1, 0), 5.0),
        ('mt5_base_lat', (-1, 0.2, 0), 4.5), ('nav_med', (1, 0.3, 0), 4.5), ('medcun_med', (1, 0.2, 0), 5.0), ('cub_lat', (-1, 0.2, 0), 6.0),
        ('cal_top_back', (0, 0.3, -1), 7.0),
    ]

    def height_constraints(self, iters=3):
        M = self.M
        for it in range(iters):
            for a in range(3): self.cons[a] = [c for c in self.cons[a] if not c[2].startswith('thick:')]
            fn = face_normals(self.V, self.f)
            for name, d, t in self.TARGETS:
                m = M[name]; d = np.asarray(d, dtype=float); d /= np.linalg.norm(d)
                ts, idx, uv = ray_hits(m, d, self.V, self.f, -0.04, 0.08)
                good = [k for k in range(len(ts)) if fn[idx[k]] @ d > 0.1]
                if not good:
                    if it == iters - 1: self.log.append(f'  thick {name}: no skin along ray'); continue
                    continue
                k = min(good, key=lambda k: abs(ts[k]))
                tri = self.f[idx[k]]; u, w = uv[k]
                ps = self.v[tri[0]] * (1 - u - w) + self.v[tri[1]] * u + self.v[tri[2]] * w
                target = m + d * t * 0.001
                if it == iters - 1: self.log.append(f'  thick {name}: skin was {ts[k] * 1000:.1f} mm, target {t}')
                for a in range(3): self.add(a, ps, target[a], 'thick:' + name)
            self.fit()

def build(sex, verbose=True):
    return Warp(sex, verbose=verbose)
