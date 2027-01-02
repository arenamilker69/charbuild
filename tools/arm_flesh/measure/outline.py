import json, os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', '..', 'shin_flesh', 'measure'))
import scans, paths
from geo import unit

PLAN = json.load(open(os.path.join(HERE, 'arms.json')))
LEVELS = [round(PLAN['levels']['from'] + PLAN['levels']['step'] * i, 3) for i in range(PLAN['levels']['count'])]
ANGLES = list(range(0, 360, PLAN['angles']))
TABLE = os.path.join(os.path.dirname(HERE), 'outline.json')

def loops(v, f, origin, normal):
    d = (v - origin) @ normal
    up = d[f] > 0
    link, place = {}, {}
    for tri in f[up.any(1) & ~up.all(1)]:
        ends = []
        for i in range(3):
            a, b = int(tri[i]), int(tri[(i + 1) % 3])
            if (d[a] > 0) != (d[b] > 0):
                key = (min(a, b), max(a, b))
                place[key] = v[a] + (v[b] - v[a]) * (d[a] / (d[a] - d[b]))
                ends.append(key)
        if len(ends) == 2:
            link.setdefault(ends[0], []).append(ends[1])
            link.setdefault(ends[1], []).append(ends[0])
    out, seen = [], set()
    for start in link:
        if start in seen:
            continue
        loop, last, here = [start], None, start
        seen.add(start)
        while True:
            onward = [k for k in link[here] if k != last and k not in seen]
            if not onward:
                break
            last, here = here, onward[0]
            loop.append(here)
            seen.add(here)
        if len(loop) > 5 and start in link[here]:
            out.append(np.array([place[k] for k in loop]))
    return out

def frame(arm, part):
    a = unit(np.array(arm[part[1]], float) - np.array(arm[part[0]], float))
    if 'back' in arm:
        back = np.array(arm['back'], float)
    else:
        up, down = [unit(np.array(arm[q], float) - np.array(arm[p], float)) for p, q in [('shoulder', 'elbow'), ('elbow', 'wrist')]]
        back = up - down
    crook = unit(-back + a * np.dot(back, a))
    return a, crook, np.cross(crook, a) if arm['side'] == 'L' else np.cross(a, crook)

def section(v, f, origin, a, u, w):
    best = None
    for loop in loops(v, f, origin, a):
        q = np.stack([(loop - origin) @ u, (loop - origin) @ w], 1)
        x, y, x2, y2 = q[:, 0], q[:, 1], np.roll(q[:, 0], -1), np.roll(q[:, 1], -1)
        cuts = (y > 0) != (y2 > 0)
        at = x + (0 - y) / np.where(y2 == y, 1e-30, y2 - y) * (x2 - x)
        if (cuts & (at > 0)).sum() % 2 == 1 and (best is None or len(q) < len(best)):
            best = q
    return best

def centre(q):
    x, y, x2, y2 = q[:, 0], q[:, 1], np.roll(q[:, 0], -1), np.roll(q[:, 1], -1)
    w = x * y2 - x2 * y
    return np.array([((x + x2) * w).sum(), ((y + y2) * w).sum()]) / (3 * w.sum()), abs(w.sum()) / 2

def reach(q, degrees):
    x, y, x2, y2 = q[:, 0], q[:, 1], np.roll(q[:, 0], -1), np.roll(q[:, 1], -1)
    out = []
    for deg in degrees:
        c, s = np.cos(np.radians(deg)), np.sin(np.radians(deg))
        den = c * (y2 - y) - s * (x2 - x)
        ok = np.abs(den) > 1e-14
        t = np.where(ok, (c * y - s * x) / np.where(ok, -den, 1.0), -1.0)
        r = np.where(ok, (x * (y2 - y) - y * (x2 - x)) / np.where(ok, den, 1.0), -1.0)
        hit = ok & (t >= -1e-9) & (t <= 1 + 1e-9) & (r > 1e-9)
        out.append(r[hit].min() if hit.any() else np.nan)
    return np.array(out)

def outlines(v, f, start, a, crook, outer, length, units):
    rows, mids = {}, {}
    middle = min(range(len(LEVELS)), key=lambda i: abs(LEVELS[i] - 0.6))
    for way in [range(middle, len(LEVELS)), range(middle - 1, -1, -1)]:
        base = None
        for i in way:
            q = section(v, f, start + a * length * LEVELS[i], a, crook, outer)
            if q is None:
                break
            row = reach(q, ANGLES) * 1000 / units
            if base is not None:
                ok = row <= base * PLAN['joined']['grow']
                if np.isnan(row).any() or ok.mean() < PLAN['joined']['least']:
                    break
                mids[i] = None if ok.all() else ok.mean()
                row = np.where(ok, row, base * np.median(row[ok] / base[ok]))
            if base is None or ok.all():
                mids[i] = (centre(q)[0] * 1000 / units, centre(q)[1] * 1e6 / units ** 2)
            rows[i] = base = row
    return [rows.get(i) for i in range(len(LEVELS))], [mids.get(i) for i in range(len(LEVELS))]

def axis(row):
    t, r = np.radians(ANGLES), np.asarray(row, float)
    area = (r ** 2 / 2).sum()
    cx, cy = (r ** 3 / 3 * np.cos(t)).sum() / area, (r ** 3 / 3 * np.sin(t)).sum() / area
    xx = (r ** 4 / 4 * np.cos(t) ** 2).sum() - area * cx * cx
    yy = (r ** 4 / 4 * np.sin(t) ** 2).sum() - area * cy * cy
    xy = (r ** 4 / 4 * np.sin(t) * np.cos(t)).sum() - area * cx * cy
    mid, half = (xx + yy) / 2, np.hypot((xx - yy) / 2, xy)
    return float(np.degrees(np.arctan2(2 * xy, xx - yy)) / 2 % 180), float(np.sqrt((mid + half) / (mid - half)))

def measure(sex, report=print):
    arm = PLAN['arms'][sex]
    v, f = scans.std(scans.find(arm['statue']))
    out = {'statue': scans.find(arm['statue'])}
    for name, part in [('upper', ('shoulder', 'elbow')), ('fore', ('elbow', 'wrist'))]:
        start, end = np.array(arm[part[0]], float), np.array(arm[part[1]], float)
        a, crook, outer = frame(arm, part)
        length = np.linalg.norm(end - start)
        rows, mids = outlines(v, f, start, a, crook, outer, length, arm['units'])
        if any(row is None for row in rows):
            raise SystemExit('The outline has a gap between its levels.')
        out[name], out[name + ' length'] = np.array(rows), length * 1000 / arm['units']
        for t, row, mid in zip(LEVELS, rows, mids):
            sizes = 'crook %5.1f outer %5.1f back %5.1f inner %5.1f mm; widest at %3.0f degrees, %.2f times the narrowest' % (tuple(row[k // PLAN['angles']] for k in (0, 90, 180, 270)) + axis(row))
            if isinstance(mid, tuple):
                report('%s %s %5.2f  %s; centre %5.1f to the crook, %5.1f outward; area %6.0f mm2' % (sex, name, t, sizes, mid[0][0], mid[0][1], mid[1]))
            else:
                report('%s %s %5.2f  %s; joined to the body, %.0f%% of the outline measured' % (sex, name, t, sizes, 100 * mid))
    given = np.array(arm['thumb'], float)
    found = [axis(out['fore'][LEVELS.index(t)]) for t in PLAN['wrist']]
    wide = np.degrees(np.angle(sum((long - 1) * np.exp(2j * np.radians(angle)) for angle, long in found))) / 2
    out['rough'] = float(np.degrees(np.arctan2(given @ outer, given @ crook)))
    out['thumb'] = float(min([wide - 180, wide, wide + 180], key=lambda x: abs(x - out['rough'])))
    out['bend'] = float(np.degrees(np.arccos(np.clip(frame(arm, ('shoulder', 'elbow'))[0] @ a, -1, 1))))
    return out

def smooth(rows):
    from scipy.ndimage import gaussian_filter
    good = ~np.isnan(rows).any(1)
    out = rows.copy()
    if good.sum() > 1:
        first, last = np.where(good)[0][[0, -1]]
        if not good[first:last + 1].all():
            raise SystemExit('The outline has a gap between its levels.')
        out[first:last + 1] = gaussian_filter(rows[first:last + 1], sigma=PLAN['smooth'], mode=['nearest', 'wrap'])
    return out

if __name__ == '__main__':
    table = {'levels': LEVELS, 'angles': ANGLES}
    for sex in PLAN['arms']:
        got = measure(sex)
        table[sex] = {'statue': got['statue'], 'thumb': round(got['thumb'], 1), 'bend': round(got['bend'], 1)}
        for name in ['upper', 'fore']:
            table[sex][name] = [[round(float(x), 1) for x in row] for row in smooth(got[name])]
            table[sex][name + ' length'] = round(got[name + ' length'], 1)
        print(sex, got['statue'], 'elbow bent %.0f degrees; the wrist is widest toward the thumb at %.0f degrees from the crook (given by hand: %.0f)' % (got['bend'], got['thumb'], got['rough']))
    if '--dry' not in sys.argv:
        open(TABLE, 'w').write(json.dumps(table, separators=(',', ':')))
        print('wrote', TABLE)
