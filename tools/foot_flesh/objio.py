import os, time
import numpy as np
import paths

ROOT = paths.SCANS
CACHE = paths.CACHE

def names():
    return sorted(os.listdir(ROOT))

def parse_obj(path):
    vs, fs = [], []
    with open(path, 'rb') as f:
        for line in f:
            if line[:2] == b'v ':
                vs.append(line[2:])
            elif line[:2] == b'f ':
                fs.append(line[2:])
    v = np.array(b' '.join(vs).split(), dtype=np.float64).reshape(-1, 3)
    toks = b' '.join(fs).split()
    if toks and b'/' in toks[0]:
        toks = [t.split(b'/')[0] for t in toks]
    f = np.array(toks, dtype=np.int64).reshape(-1, 3) - 1
    return v, f

def weld(v, f):
    key = np.round(v * 1e5).astype(np.int64)
    _, first, inverse = np.unique(key, axis=0, return_index=True, return_inverse=True)
    inverse = inverse.reshape(-1)
    v2 = v[first]
    f2 = inverse[f]
    good = (f2[:, 0] != f2[:, 1]) & (f2[:, 1] != f2[:, 2]) & (f2[:, 0] != f2[:, 2])
    return v2, f2[good]

def load(name):
    os.makedirs(CACHE, exist_ok=True)
    cache = os.path.join(CACHE, name + '.npz')
    if os.path.exists(cache):
        d = np.load(cache)
        return d['v'], d['f']
    path = os.path.join(ROOT, name, name + '.obj')
    t = time.time()
    v, f = parse_obj(path)
    n0 = len(v)
    v, f = weld(v, f)
    np.savez(cache, v=v.astype(np.float32), f=f.astype(np.int32))
    print(f'{name}: {n0} -> {len(v)} verts, {len(f)} faces, {time.time()-t:.1f}s', flush=True)
    return v.astype(np.float32), f.astype(np.int32)

if __name__ == '__main__':
    for n in names():
        v, f = load(n)
        lo, hi = v.min(0), v.max(0)
        print(n[:40].ljust(40), len(v), len(f), 'size', np.round(hi - lo, 2), 'lo', np.round(lo, 2), flush=True)
