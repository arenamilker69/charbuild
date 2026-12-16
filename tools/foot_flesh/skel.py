import json
import numpy as np
import paths

class Skel:
    def __init__(self, sex, path=None):
        d = json.load(open(path or paths.bones(sex)))
        self.sex = sex
        self.height = d['height']
        self.bones = {n: (np.array(b['v'], dtype=np.float64), np.array(b['f'], dtype=np.int64)) for n, b in d['bones'].items()}
        self.pivots = {k: np.array(v) for k, v in d['pivots'].items()}
        self.meta = d['meta']
        self.bounds = d['bounds']

    def names(self, side='R', leg=True):
        out = [n for n in self.bones if n.endswith('_' + side)]
        return out if leg else [n for n in out if not n.startswith(('Tibia', 'Fibula'))]

    def merged(self, names):
        vs, fs, owner, off = [], [], [], 0
        for k, n in enumerate(names):
            v, f = self.bones[n]
            vs.append(v); fs.append(f + off); owner.append(np.full(len(f), k)); off += len(v)
        return np.concatenate(vs), np.concatenate(fs), np.concatenate(owner)

PALETTE = np.array([[214, 201, 170], [200, 170, 150], [170, 190, 210], [190, 210, 170], [220, 190, 140], [180, 170, 210], [210, 170, 190], [160, 200, 200]], dtype=np.float64)

def bone_color(name):
    base = name.split('_')[0]
    if base.startswith('FootMeta'): return PALETTE[2]
    if base.startswith('FootProxP'): return PALETTE[3]
    if base.startswith('FootMidP'): return PALETTE[4]
    if base.startswith('FootDistP'): return PALETTE[5]
    if base in ('Cal',): return PALETTE[1]
    if base in ('Tal',): return PALETTE[6]
    if base in ('Tibia', 'Fibula'): return PALETTE[0]
    return PALETTE[7]
