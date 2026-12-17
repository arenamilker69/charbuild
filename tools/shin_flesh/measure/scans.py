import glob, os, sys
import numpy as np
import paths

UP_Z = {'Bacchus', 'Capitoline Venus', 'Crouching Venus (Vatican Type)', 'David-Apollo', 'Dying Gaul (Dying Gladiator)', "Lely's Venus (Crouching Aphrodite)", 'Zeus or Poseidon from Cape Artemision (Artemision Bronze)'}

def unpack(wanted):
    import py7zr
    for archive in sorted(glob.glob(os.path.join(paths.ARCHIVES, '*.7z'))):
        name = os.path.basename(archive)[:-3]
        if not any(w.lower() in name.lower() for w in wanted):
            continue
        folder = os.path.join(paths.SCANS, name)
        if os.path.isdir(folder) and os.listdir(folder):
            print('have', name)
            continue
        os.makedirs(folder, exist_ok=True)
        with py7zr.SevenZipFile(archive, 'r') as z:
            z.extractall(folder)
        print('unpacked', name)

def names():
    return sorted(os.listdir(paths.SCANS))

def find(part):
    return [n for n in names() if part.lower() in n.lower()][0]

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
    return v, np.array(toks, dtype=np.int64).reshape(-1, 3) - 1

def weld(v, f):
    key = np.round(v * 1e5).astype(np.int64)
    _, first, inverse = np.unique(key, axis=0, return_index=True, return_inverse=True)
    f2 = inverse.reshape(-1)[f]
    good = (f2[:, 0] != f2[:, 1]) & (f2[:, 1] != f2[:, 2]) & (f2[:, 0] != f2[:, 2])
    return v[first], f2[good]

def load(name):
    os.makedirs(paths.CACHE, exist_ok=True)
    cache = os.path.join(paths.CACHE, name + '.npz')
    if os.path.exists(cache):
        d = np.load(cache)
        return d['v'], d['f']
    v, f = weld(*parse_obj(os.path.join(paths.SCANS, name, name + '.obj')))
    np.savez(cache, v=v.astype(np.float32), f=f.astype(np.int32))
    print(name, len(v), 'points', len(f), 'faces', flush=True)
    return v.astype(np.float32), f.astype(np.int32)

def std(name):
    v, f = load(name)
    v = v.astype(np.float64)
    if name in UP_Z:
        v = np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1)
    return v, f.astype(np.int64)

if __name__ == '__main__':
    plan = paths.plan()
    unpack(sys.argv[1:] or sorted({plan['legs'][key]['statue'] for key in paths.used(plan)}))
