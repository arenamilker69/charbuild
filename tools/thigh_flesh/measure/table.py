import os, sys, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', '..', 'shin_flesh', 'measure'))
import paths
from geo import slice_mesh, radial
from place import load

LEVELS = np.round(np.arange(-0.15, 1.0001, 0.025), 3)
HEIGHTS = np.round(np.arange(-0.16, 0.2401, 0.01), 3)
ANGLES = np.radians(np.arange(0, 360, 5.0))
HALF = np.radians(np.arange(0, 180.01, 5.0))

def smooth(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)

def warp(v, knee, K, H, twist, blend=(0.8, 1.15)):
    length, u = np.linalg.norm(H - knee), (H - knee) / np.linalg.norm(H - knee)
    e2 = np.array([0, 0, 1.0]) - u[2] * u
    e2 /= np.linalg.norm(e2)
    e1 = -np.cross(u, e2)
    if e1[0] < 0: e1 = -e1
    q = v - knee
    t = (q @ u) / length
    d1, d2 = q @ e1, q @ e2
    a = -twist * (1 - np.clip(t, 0, 1))
    x, z = d1 * np.cos(a) + d2 * np.sin(a), -d1 * np.sin(a) + d2 * np.cos(a)
    leg = np.stack([K[0] + x, K[1] + t * (H[1] - K[1]), K[2] + z], 1)
    w = 1 - smooth((t - blend[0]) / (blend[1] - blend[0]))
    return v * (1 - w[:, None]) + leg * w[:, None]

class Tables:
    def __init__(self, key):
        d = np.load(paths.work(f'stand_{key}.npz'), allow_pickle=True)
        self.key, self.sex, self.f = key, str(d['sex']), d['f']
        J = load(self.sex)[1]
        self.K, self.H = np.array(J['kneeR']), np.array(J['hipR'])
        self.v = warp(d['v'], d['knee'], self.K, self.H, float(d['twist']))
        self.length = self.H[1] - self.K[1]

    def thigh(self):
        out = np.full((len(LEVELS), len(ANGLES)), np.nan)
        c = np.array([self.K[0], 0, self.K[2]])
        cap = np.where(np.sin(ANGLES) > 1e-6, -self.K[0] / np.maximum(np.sin(ANGLES), 1e-6), np.inf)
        for i, t in enumerate(LEVELS):
            P0, P1, _ = slice_mesh(self.v, self.f, self.K[1] + t * self.length, 1)
            if len(P0): out[i] = np.fmin(radial(P0 - c, P1 - c, ANGLES)[0], cap)
        return out

    def hips(self):
        out = np.full((len(HEIGHTS), len(HALF)), np.nan)
        c = np.array([0, 0, self.H[2]])
        for i, dy in enumerate(HEIGHTS):
            P0, P1, _ = slice_mesh(self.v, self.f, self.H[1] + dy, 1)
            if len(P0): out[i] = radial(P0 - c, P1 - c, -HALF)[0]
        return out

if __name__ == '__main__':
    import json
    plan = json.load(open(os.path.join(HERE, 'stand.json')))
    for key in sys.argv[1:] or list(plan['stands']):
        T = Tables(key)
        thigh, hips = T.thigh(), T.hips()
        np.savez(paths.work(f'table_{key}.npz'), thigh=thigh, hips=hips, sex=T.sex)
        show = lambda a: ' '.join('%4.0f' % (x * 1000) if np.isfinite(x) else '   .' for x in a)
        print(key, T.sex, 'thigh (mm): level | front inner back outer')
        for i in range(0, len(LEVELS), 3): print('  %5.2f | %s' % (LEVELS[i], show(thigh[i][[0, 18, 36, 54]])))
        print('  hips (mm): height above the hip joint | front, 45, side, 135, back')
        for i in range(0, len(HEIGHTS), 3): print('  %5.2f | %s' % (HEIGHTS[i], show(hips[i][[0, 9, 18, 27, 36]])))
