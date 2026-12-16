import numpy as np
import objio

UP_Z = {'Bacchus', 'Capitoline Venus', 'Crouching Venus (Vatican Type)', 'David-Apollo', 'Dying Gaul (Dying Gladiator)', "Lely's Venus (Crouching Aphrodite)", 'Zeus or Poseidon from Cape Artemision (Artemision Bronze)'}

def find(part):
    return [n for n in objio.names() if part.lower() in n.lower()][0]

def std(name):
    v, f = objio.load(name)
    v = v.astype(np.float64)
    if name in UP_Z:
        v = np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1)
    return v, f.astype(np.int64)

def face_normals(v, f):
    n = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    a = np.linalg.norm(n, axis=1)
    return n / (a[:, None] + 1e-30), a / 2
