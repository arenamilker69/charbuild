import os, sys, json, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', '..', 'shin_flesh', 'measure'))
import paths, scans, fit as FIT
from legskel import Leg
from geo import vertex_normals
from scipy.spatial import cKDTree
from scipy.optimize import least_squares

PLAN = json.load(open(os.path.join(HERE, 'stand.json')))
FIT.LEGS.update(PLAN['legs'])
HEIGHT = 1.722
DEPTH = {'male': {'asis': 9, 'psis': 12, 'crest': 16, 'pubis': 24, 'ischium': 50, 'sacrum': 11}, 'female': {'asis': 12, 'psis': 16, 'crest': 20, 'pubis': 30, 'ischium': 55, 'sacrum': 15}}

def yaw(a):
    c, s = np.cos(a), np.sin(a)
    return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])

def load(sex):
    d = json.load(open(paths.work(f'bones_{sex}.json')))
    return {k: np.array(b['v'], float) for k, b in d['bones'].items()}, d['joints']

def near(v, p, r):
    return v[np.linalg.norm(v - p, axis=1) < r]

def landmarks(sex):
    bones, joints = load(sex)
    hip = np.array(joints['hipR'])
    out = []
    for side in ('R', 'L'):
        v = bones['Pelvis_' + side]
        hi = v[v[:, 1] > hip[1] + 0.06]
        out.append(('asis ' + side, near(v, hi[hi[:, 2].argmax()], 0.012), 1.5))
        out.append(('psis ' + side, near(v, hi[hi[:, 2].argmin()], 0.012), 1.0))
        out.append(('crest ' + side, v[v[:, 1] > v[:, 1].max() - 0.010], 1.0))
        mid = v[np.abs(v[:, 0]) < 0.025]
        out.append(('pubis ' + side, near(v, mid[mid[:, 2].argmax()], 0.012), 1.0))
        out.append(('ischium ' + side, v[v[:, 1] < v[:, 1].min() + 0.010], 0.25))
    s = bones['Sacrum']
    back = s[(np.abs(s[:, 0]) < 0.012) & (s[:, 1] > s[:, 1].mean())]
    out.append(('sacrum back', back[back[:, 2] < back[:, 2].min() + 0.012], 1.5))
    return joints, out, np.concatenate([bones[n][::4] for n in ('Pelvis_R', 'Pelvis_L', 'Sacrum')])

def register(key):
    f = FIT.Fit(key)
    f.solve()
    e, leg = f.e, Leg(f.e['sex'])
    R, origin = f.turn(f.x)
    B = np.stack([leg.e_m, leg.u, leg.e_f])
    back = lambda p: origin + f.s * (R @ (B @ (np.asarray(p, float) - leg.ankle)))
    J = load(e['sex'])[1]
    return dict(sex=e['sex'], statue=e['statue'], side=e['side'], scale=f.s, kscan=back(J['kneeR']), ascan=back(J['ankleR']), front=R @ (B @ np.array([0, 0, 1.0])))

class Stand:
    def __init__(self, key):
        e = PLAN['stands'][key]
        r = register(e['leg'])
        self.key, self.e, self.sex = key, e, r['sex']
        v, f = scans.std(scans.find(r['statue']))
        if r['side'] == 'L': v, f = v * np.array([-1.0, 1, 1]), f[:, ::-1]
        self.scan, self.f = v, f
        self.joints, sets, self.allb = landmarks(self.sex)
        self.K = np.array(self.joints['kneeR'])
        self.kscan, self.front = r['kscan'], r['front']
        self.top = e.get('top', v[:, 1].max())
        self.sole = e.get('sole', r['ascan'][1] - self.joints['ankleR'][1] * r['scale'])
        self.s = e.get('scale', (self.top - self.sole) / HEIGHT)
        self.yaw = np.radians(e.get('yaw', np.degrees(-np.arctan2(r['front'][0], r['front'][2]))))
        self.mid = self.kscan[[0, 2]] - self.s * (yaw(-self.yaw) @ np.array([self.K[0], 0, self.K[2]]))[[0, 2]]
        self.sets = [(n, p, DEPTH[self.sex][n.split()[0]], w) for n, p, w in sets]

    def to_model(self, p, x=None):
        turn, mid = (self.yaw, self.mid) if x is None else (x[2], x[:2])
        wide = [1, 1, 1] if x is None or len(x) < 5 else [x[3], 1, x[4]]
        return (((np.asarray(p, float) - [mid[0], self.sole, mid[1]]) / self.s) @ yaw(turn).T) * wide

    def prepare(self):
        v = self.to_model(self.scan)
        c = v[self.f].mean(1)
        keep = (c[:, 1] > 0.3) & (c[:, 1] < 1.35) & (np.abs(c[:, 0]) < 0.6) & (np.abs(c[:, 2]) < 0.6)
        f = self.f[keep]
        used = np.unique(f)
        remap = np.full(len(v), -1)
        remap[used] = np.arange(len(used))
        self.cut_scan, self.cut_f, self._x = self.scan[used], remap[f], None
        self.lm = np.concatenate([p for _, p, _, _ in self.sets])
        self.depth = np.concatenate([np.full(len(p), d) for _, p, d, _ in self.sets])
        self.weight = np.concatenate([np.full(len(p), w / np.sqrt(len(p))) for _, p, _, w in self.sets])

    def residuals(self, x, parts=False):
        v = self.to_model(self.cut_scan, x)
        if self._x is None or not np.allclose(self._x, x):
            band = (v[:, 1] > 0.72) & (v[:, 1] < 1.15)
            self._tree, self._pts, self._n, self._x = cKDTree(v[band]), v[band], vertex_normals(v, self.cut_f)[band], np.array(x)
        def inside(q):
            _, i = self._tree.query(q)
            return np.einsum('ij,ij->i', q - self._pts[i], self._n[i])
        a = inside(self.lm) * 1000 + self.depth
        b = np.maximum(0, inside(self.allb) * 1000 + 4.0)
        return (a, b) if parts else np.concatenate([a * self.weight * 3, b * 0.1])

    def report(self, x, tag):
        a, b = self.residuals(x, parts=True)
        k, line = 0, []
        for name, p, depth, _ in self.sets:
            seg = a[k:k + len(p)]
            k += len(p)
            line.append('%s %.0f/%.0f' % (name, depth - seg.mean(), depth))
        print('  %s yaw %.1f wide %s | depth found/assumed: %s | bone points outside %d of %d, worst %.1f mm' % (tag, np.degrees(x[2]), np.round(x[3:], 3).tolist(), ', '.join(line), (b > 4).sum(), len(b), b.max() - 4), flush=True)

if __name__ == '__main__':
    for key in sys.argv[1:] or list(PLAN['stands']):
        S = Stand(key)
        S.prepare()
        x = x0 = np.array([S.mid[0], S.mid[1], S.yaw, 1.0, 1.0])
        print(key, S.sex, 'scale %.2f units/m, sole %.1f, top %.1f' % (S.s, S.sole, S.top))
        S.report(x0, 'start  ')
        if not S.e.get('fixed'):
            x = least_squares(S.residuals, x0, bounds=(x0 - [3, 3, 0.2, 0.25, 0.25], x0 + [3, 3, 0.2, 0.1, 0.1]), loss='soft_l1', f_scale=3.0, diff_step=[2e-3, 2e-3, 2e-2, 1e-2, 1e-2], max_nfev=80).x
            S.report(x, 'refined')
        if 'wide' in S.e:
            x = np.array([x[0], x[1], x[2]] + list(S.e['wide']))
            S.report(x, 'used   ')
        front = S.front @ yaw(x[2]).T
        twist = np.arctan2(front[0], front[2])
        np.savez(paths.work(f'stand_{key}.npz'), v=S.to_model(S.cut_scan, x), f=S.cut_f, sex=S.sex, knee=S.to_model(S.kscan, x), twist=twist)
        print('  knee of the statue at %s; the shin faces %.1f deg off the front of the hips' % (np.round(S.to_model(S.kscan, x), 3).tolist(), np.degrees(twist)))
