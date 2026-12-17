import sys
import numpy as np
import paths
from geo import slice_mesh, radial
from legskel import Leg

NT, NA = 121, 144
T = np.linspace(-0.10, 1.10, NT)
ANG = np.linspace(0, 2 * np.pi, NA, endpoint=False)
PLAN = paths.plan()
LEGS = PLAN['legs']

def radial_map(key):
    d = np.load(paths.work(f'fit_{key}.npz'))
    length = Leg(LEGS[key]['sex']).L
    R = np.full((NT, NA), np.nan)
    for i, t in enumerate(T):
        P0, P1, _ = slice_mesh(d['v'], d['f'], t * length, 1)
        R[i], _ = radial(P0, P1, ANG)
    return R

if __name__ == '__main__':
    for key in sys.argv[1:] or paths.used(PLAN):
        R = radial_map(key)
        np.save(paths.work(f'radii_{key}.npy'), R)
        row = R[int(np.argmin(np.abs(T - 0.6)))] * 1000
        print(key, 'at 0.6 of the shin: front %.0f, inner %.0f, back %.0f, outer %.0f mm' % (row[0], row[NA // 4], row[NA // 2], row[3 * NA // 4]), flush=True)
