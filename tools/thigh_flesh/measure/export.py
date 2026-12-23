import os, sys, json, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', '..', 'shin_flesh', 'measure'))
import paths, table as TB
from place import load
from scipy.spatial import ConvexHull

PLAN = json.load(open(os.path.join(HERE, 'stand.json')))

def inner(tab, levels, angles, spec, reach):
    tab = tab.copy()
    a0, a1 = spec['angles']
    cols = np.where((angles > a0) & (angles < a1))[0]
    k0, k1 = int(np.argmin(np.abs(angles - a0))), int(np.argmin(np.abs(angles - a1)))
    ref = int(np.argmin(np.abs(levels - spec['free'])))
    free = [int(np.argmin(np.abs(angles - a))) for a in (0, 180, 270)]
    base, e0 = np.mean(tab[ref, free]), tab[ref, int(np.argmin(np.abs(angles - 90)))]
    for i in np.where((levels >= spec['from'] - 1e-9) & (levels <= spec['to'] + 1e-9))[0]:
        want = min(reach, e0 * np.mean(tab[i, free]) / base)
        s = (angles[cols] - a0) / (a1 - a0)
        line = tab[i, k0] * (1 - s) + tab[i, k1] * s
        mid = 0.5 * (tab[i, k0] + tab[i, k1]) * np.sin(np.radians(0.5 * (a0 + a1)))
        tab[i, cols] = line * (1 + max(0.0, want / mid - 1) * np.sin(np.pi * s))
    return tab

def rounded(tab, levels, angles, upto):
    tab, a = tab.copy(), np.radians(angles)
    for i in np.where(levels <= upto + 1e-9)[0]:
        pts = np.stack([tab[i] * np.sin(a), tab[i] * np.cos(a)], 1)
        p = pts[ConvexHull(pts).vertices]
        e = np.roll(p, -1, 0) - p
        for k, th in enumerate(a):
            d = np.array([np.sin(th), np.cos(th)])
            den = d[0] * e[:, 1] - d[1] * e[:, 0]
            ok = np.abs(den) > 1e-12
            t = np.where(ok, (p[:, 0] * e[:, 1] - p[:, 1] * e[:, 0]) / np.where(ok, den, 1), -1)
            u = np.where(ok, (p[:, 0] * d[1] - p[:, 1] * d[0]) / np.where(ok, den, 1), -1)
            hit = ok & (t > 0) & (u >= -1e-9) & (u <= 1 + 1e-9)
            if hit.any(): tab[i, k] = t[hit].max()
    return tab

def cap(tab, angles, reach):
    lim = np.where(np.sin(np.radians(angles)) > 1e-6, reach / np.maximum(np.sin(np.radians(angles)), 1e-6), np.inf)
    return np.minimum(tab, lim[None, :])

def fill(tab, levels, angles, boxes):
    tab = tab.copy()
    for lo, hi, a0, a1 in boxes:
        rows = np.where((levels >= lo - 1e-9) & (levels <= hi + 1e-9))[0]
        cols = np.where((angles >= a0) & (angles <= a1))[0]
        free = np.setdiff1d(np.arange(len(angles)), cols)
        i0, i1 = max(rows[0] - 1, 0), min(rows[-1] + 1, len(levels) - 1)
        for i in rows:
            w = (levels[i] - levels[i0]) / (levels[i1] - levels[i0]) if i1 > i0 else 0
            line = tab[i0] * (1 - w) + tab[i1] * w
            ok = free[np.isfinite(tab[i, free]) & np.isfinite(line[free])]
            tab[i, cols] = line[cols] * (np.median(tab[i, ok] / line[ok]) if len(ok) else 1.0)
    return tab

def centred(tab, levels, angles, spec):
    out, a = tab.copy(), np.radians(angles)
    ramp = np.clip((angles - spec['from']) / (spec['at'] - spec['from']), 0, 1)
    k = int(np.argmin(np.abs(angles - spec['at'])))
    for i, level in enumerate(levels):
        w = np.clip((spec['none'] - level) / (spec['none'] - spec['full']), 0, 1)
        x, z = tab[i] * np.sin(a) - tab[i, k] * np.sin(a[k]) * w * ramp, tab[i] * np.cos(a)
        turn, far = np.degrees(np.arctan2(x, z)) % 360, np.hypot(x, z)
        keep = np.concatenate([[True], np.diff(np.maximum.accumulate(turn)) > 1e-9])
        out[i] = np.interp(angles, turn[keep], far[keep])
    return out

def soften(tab):
    pad = np.pad(tab, ((1, 1), (0, 0)), mode='edge')
    return 0.25 * pad[:-2] + 0.5 * pad[1:-1] + 0.25 * pad[2:]

def around(tab, wrap):
    if wrap: return (np.roll(tab, 1, 1) + 2 * tab + np.roll(tab, -1, 1)) / 4
    pad = np.pad(tab, ((0, 0), (1, 1)), mode='edge')
    return (pad[:, :-2] + 2 * pad[:, 1:-1] + pad[:, 2:]) / 4

def mend(tab):
    for j in range(tab.shape[1]):
        col = tab[:, j]
        bad = ~np.isfinite(col)
        if bad.any() and (~bad).any(): col[bad] = np.interp(np.where(bad)[0], np.where(~bad)[0], col[~bad])
    return tab

if __name__ == '__main__':
    ring, half = np.degrees(TB.ANGLES), np.degrees(TB.HALF)
    out = {'thigh': {'levels': TB.LEVELS.tolist(), 'angles': ring.round(1).tolist()}, 'hips': {'levels': TB.HEIGHTS.tolist(), 'angles': half.round(1).tolist()}}
    for sex, keys in PLAN['source'].items():
        reach = -load(sex)[1]['kneeR'][0] - PLAN['gap']
        thigh, hips = [], []
        for key in keys:
            d = np.load(paths.work(f'table_{key}.npz'), allow_pickle=True)
            one = fill(d['thigh'], TB.LEVELS, ring, PLAN['bridged'][key]['thigh'])
            if key in PLAN['inner']: one = inner(one, TB.LEVELS, ring, PLAN['inner'][key], reach)
            thigh.append(cap(one, ring, reach))
            back = fill(d['hips'], TB.HEIGHTS, half, PLAN['bridged'][key]['hips'])
            hips.append(centred(mend(back), TB.HEIGHTS, half, PLAN['cleft'][key]) if key in PLAN['cleft'] else back)
        thigh, hips = around(soften(mend(np.nanmean(thigh, 0))), True), around(soften(mend(np.nanmean(hips, 0))), False)
        thigh = cap(rounded(thigh, TB.LEVELS, ring, PLAN['rounded']), ring, reach)
        out['thigh'][sex] = (thigh * 1000).round(1).tolist()
        out['hips'][sex] = (hips * 1000).round(1).tolist()
        print(sex, 'thigh at 0.45: front %.0f inner %.0f back %.0f outer %.0f; hips at the joint: front %.0f side %.0f back %.0f' % (*[1000 * thigh[24][k] for k in (0, 18, 36, 54)], *[1000 * hips[16][k] for k in (0, 18, 36)]))
    target = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'outline.json')
    json.dump(out, open(target, 'w'), separators=(',', ':'))
    print('wrote', target)
