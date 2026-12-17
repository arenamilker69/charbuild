import json
import numpy as np
from scipy.ndimage import gaussian_filter
import paths
from radii import T, ANG, NT, NA, PLAN

SETS, BENT = PLAN['sets'], set(PLAN['bent'])

def patch(row, jump=0.008):
    n, r = len(row), row.copy()
    bad = np.isnan(r)
    d = np.roll(r, -1) - r
    for i in [i for i in range(n) if d[i] > jump]:
        j, steps = (i + 1) % n, 0
        while steps < n // 3 and not (r[j] - r[(j + 1) % n] > jump):
            bad[j] = True
            j, steps = (j + 1) % n, steps + 1
        bad[j] = True
    for i in [i for i in range(n) if d[i] < -jump]:
        if bad[i]:
            continue
        j, steps = i, 0
        while steps < n // 3 and not (r[j] - r[(j - 1) % n] > jump):
            bad[j] = True
            j, steps = (j - 1) % n, steps + 1
        bad[j] = True
    if bad.all() or not bad.any():
        return r
    good = np.where(~bad)[0]
    r[bad] = np.interp(np.where(bad)[0], np.concatenate([good - n, good, good + n]), np.concatenate([r[good]] * 3))
    return r

def weights(key):
    if key not in BENT:
        return np.ones((NT, NA))
    fade_back, fade_all = np.clip((0.86 - T) / 0.14, 0, 1), np.clip((0.98 - T) / 0.10, 0, 1)
    back = 1 - np.clip((np.abs(np.degrees(ANG) - 180) - 75) / 30, 0, 1)
    return back[None, :] * fade_back[:, None] + (1 - back[None, :]) * fade_all[:, None]

def average(sex):
    keys = [k for g in SETS[sex] for k in g]
    stack = np.stack([np.stack([patch(row) for row in np.load(paths.work(f'radii_{k}.npy'))]) for k in keys])
    num, den, i = np.zeros((NT, NA)), np.zeros((NT, NA)), 0
    for g in SETS[sex]:
        gn, gd = np.zeros((NT, NA)), np.zeros((NT, NA))
        for k in g:
            w = weights(k) * ~np.isnan(stack[i])
            gn += w * np.nan_to_num(stack[i])
            gd += w
            i += 1
        gw = np.minimum(gd, 1.0)
        num += gw * gn / np.maximum(gd, 1e-9)
        den += gw
    return keys, stack, gaussian_filter(num / np.maximum(den, 1e-9), sigma=[2.0, 2.0], mode=['nearest', 'wrap'])

if __name__ == '__main__':
    table = {'levels': [round(-0.10 + 0.025 * i, 3) for i in range(49)], 'angles': list(range(0, 360, 5))}
    for sex in SETS:
        keys, stack, smooth = average(sex)
        rows = []
        for t in table['levels']:
            level = np.array([np.interp(t, T, smooth[:, a]) for a in range(NA)])
            rows.append([round(float(np.interp(np.radians(a), np.concatenate([ANG, [2 * np.pi]]), np.concatenate([level, level[:1]]))) * 1000, 1) for a in table['angles']])
        table[sex] = rows
        print(sex, keys, 'radius', np.min(rows), 'to', np.max(rows), 'mm')
    open(paths.TABLE, 'w').write(json.dumps(table, separators=(',', ':')))
    print('wrote', paths.TABLE)
