import os, sys, json, numpy as np
from maps import Hand, unit, paths, HERE
from PIL import Image, ImageDraw

PLAN = json.load(open(os.path.join(HERE, 'hands.json')))
BONES = json.load(open(paths.work('hand_bones.json')))
FINGERS = ['index', 'middle', 'ring', 'little']
F = [0.02, 0.05, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0]
U = [round(0.1 * i, 1) for i in range(11)]
EDGE = 0.06

def trace(h, tip, base):
    tip, base = np.array(tip, float), np.array(base, float)
    for _ in range(3):
        d = unit(tip - base)
        n, mids = np.array([-d[1], d[0]]), []
        for s in np.arange(0.15, 0.95, 0.02) * np.linalg.norm(tip - base):
            p = base + d * s
            if h.at(*p) is None: continue
            r = [h.reach(p, n, 3.0), h.reach(p, -n, 3.0)]
            if max(r) < 1.6: mids.append(p + n * (r[0] - r[1]) / 2)
        mids = np.array(mids)
        c = mids.mean(0)
        way = np.linalg.svd(mids - c)[2][0]
        if way @ d < 0: way = -way
        base, tip = c + way * ((base - c) @ way), c + way * ((tip - c) @ way)
    d, s = unit(tip - base), 0.0
    while h.at(*(tip + d * s)) is not None: s += h.res * 0.5
    while h.at(*(tip + d * s)) is None: s -= h.res * 0.5
    return tip + d * s, d

def march(h, tip, d):
    def centre(s):
        p = tip - d * s
        t = h.at(*p)
        return np.array([p[0], p[1], (t[0] + t[1]) / 2])
    def cut(p, way):
        flat, e1, e2 = h.section(p, way)
        if flat is None: return None
        lo, hi = flat.min(0), flat.max(0)
        mid = (lo + hi) / 2
        size = np.sort(np.ptp((flat - mid) @ np.linalg.svd(flat - mid)[2].T, axis=0))[::-1]
        return p + e1 * mid[0] + e2 * mid[1], size
    a = centre(0.5)
    way = unit(centre(1.1) - a)
    end, rows = a - way * 0.5, []
    for s in (0.1, 0.2, 0.35):
        got = cut(end + way * s, way)
        if got: rows.append((s, got[1]))
    p, s, step, mids, bad = a, 0.5, 0.15, [], 0
    while s < 9 and bad < 3:
        got = cut(p, way)
        if got is None or (len(mids) > 4 and got[1].max() > 1.4 * np.median([r[1].max() for r in rows[-8:]])):
            bad, p, s = bad + 1, p + way * step, s + step
            continue
        bad = 0
        rows.append((s, got[1]))
        mids.append(got[0])
        if len(mids) > 3: way = unit(way + unit(mids[-1] - mids[-4]))
        p, s = got[0] + way * step, s + step
    return rows[-1][0] + step / 2, rows, end, mids

def measure(key):
    e = PLAN[key]
    h = Hand(e)
    to3 = lambda p: h.c + np.array([p[0], p[1], 0.0]) @ h.B
    guess = {name: [to3(tip), to3(base)] for name, (tip, base) in e['fingers'].items()}
    wrist = to3([e['wrist'], 0])
    flat = lambda p: ((p - h.c) @ h.B.T)[:2]
    def look():
        lines = {name: trace(h, flat(tip), flat(base)) for name, (tip, base) in guess.items()}
        return lines, {name: march(h, tip, d) for name, (tip, d) in lines.items()}
    lines, got = look()
    pts = np.concatenate([np.array(got[name][3]) for name in FINGERS])
    normal = np.linalg.svd(pts - pts.mean(0))[2][2]
    print(key, 'palm normal turned by %.1f deg' % np.degrees(np.arccos(abs(normal[2]))))
    h.frame(h.B[0], (normal if normal[2] > 0 else -normal) @ h.B)
    lines, got = look()
    mids, ratio = got['thumb'][3], BONES[e['sex']]['digits']['thumb']
    way = unit(mids[-1] - mids[-4])
    line = np.array([got['thumb'][2]] + mids + [mids[-1] + way * s for s in np.arange(0.15, got['thumb'][0] * (ratio['total'] / ratio['free'] - 1), 0.15)])
    near = np.min(np.linalg.norm(h.q[:, None, :] - line[None, :, :], axis=2), axis=1) < e.get('thumb off', 0.7) * max(r[1].max() for r in got['thumb'][1])
    h.f = h.f[~near[h.f].any(1)]
    h.frame(h.B[0], h.B[2])
    aw = flat(wrist)[0]
    web = {name: lines[name][0] - lines[name][1] * got[name][0] for name in got}
    span = np.linalg.norm(web['index'] - web['little'])
    scale = e['scale'] if isinstance(e['scale'], (int, float)) else span / (BONES[e['sex']]['span'] / 1000)
    mm = 1000 / scale
    digits = {}
    for name, (free, rows, end, mids) in got.items():
        s = np.array([r[0] for r in rows])
        size = np.array([r[1] for r in rows])
        digits[name] = {'free': round(float(free * mm), 1), 'f': F, 'width': [round(float(np.interp(f * free, s, size[:, 0]) * mm), 1) for f in F], 'depth': [round(float(np.interp(f * free, s, size[:, 1]) * mm), 1) for f in F]}
    radial = np.sign(lines['thumb'][0][1] - lines['middle'][0][1])
    col = int((aw + h.half) / h.res)
    rows_in = np.where(h.mask[:, col])[0]
    b = sorted([rows_in.min() * h.res - h.half, (rows_in.max() + 1) * h.res - h.half], reverse=bool(radial > 0))
    side = np.array([0, radial])
    K = np.array([web['index'] + side * digits['index']['width'][-1] / mm / 2] + [web[n] for n in FINGERS] + [web['little'] - side * digits['little']['width'][-1] / mm / 2])
    run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(K, axis=0), axis=1))])
    run /= run[-1]
    place = lambda u, v: (lambda w, k: w + (k - w) * u)(np.array([aw, b[0] + (b[1] - b[0]) * v]), np.array([np.interp(v, run, K[:, 0]), np.interp(v, run, K[:, 1])]) if 0 <= v <= 1 else K[0 if v < 0 else 5] + (K[5] - K[0]) * (v if v < 0 else v - 1))
    def sample(p):
        box = [h.at(p[0] + i * h.res, p[1] + j * h.res) for i in (-1, 0, 1) for j in (-1, 0, 1)]
        box = [t for t in box if t is not None]
        return (float(np.median([t[0] for t in box])), float(np.median([t[0] - t[1] for t in box]))) if len(box) > 4 else None
    def edge(u, way):
        v = float(run[1] if way < 0 else run[4])
        while abs(v - 0.5) < 1.0 and sample(place(u, v + way * 0.005)) is not None: v += way * 0.005
        return v
    top, thick, out = [], [], []
    for u in U:
        lo, hi = edge(u, -1), edge(u, 1)
        at = [lo + (hi - lo) * EDGE] + [float(run[i + 1]) for i in range(4)] + [hi - (hi - lo) * EDGE]
        row = [sample(place(u, v)) for v in at]
        high = max(t[0] for t in (sample(place(u, v)) for v in np.linspace(lo, hi, 40)) if t)
        wide = np.linalg.norm(place(u, 1) - place(u, 0))
        top.append([(high - t[0]) * mm if t else None for t in row])
        thick.append([t[1] * mm if t and t[1] > 0.1 else None for t in row])
        out.append([round(float(-lo * wide * mm), 1), round(float((hi - 1) * wide * mm), 1)])
    for grid in (top, thick):
        for c in range(6):
            ok = [i for i in range(len(U)) if grid[i][c] is not None]
            for i in range(len(U)): grid[i][c] = round(float(np.interp(i, ok, [grid[k][c] for k in ok])), 1)
    for row in thick: row[:3] = [min(t, row[3]) for t in row[:3]]
    across = [t[0] - t[1] for t in (h.at(aw, y) for y in np.arange(min(b), max(b), h.res)) if t]
    out_ = {'statue': e['statue'], 'units per metre': round(float(scale), 2), 'hand': round(float((lines['middle'][0][0] - aw) * mm), 1), 'span': round(float(span * mm), 1), 'wrist': {'width': round(float(abs(b[1] - b[0]) * mm), 1), 'thick': round(float(max(across) * mm), 1)}, 'webs': {name: round(float(run[i + 1]), 3) for i, name in enumerate(FINGERS)}, 'digits': digits, 'palm': {'u': U, 'edge': EDGE, 'top': top, 'thick': thick, 'out': out}}
    picture(h, key, lines, got, K, place)
    return out_

def picture(h, key, lines, got, K, place):
    shade = np.nan_to_num((h.top - np.nanmin(np.where(h.mask, h.top, np.nan))) / 6, nan=1.0, neginf=1.0)
    img = Image.fromarray((np.clip(0.25 + shade * 0.75, 0, 1) * 255).astype(np.uint8)).convert('RGB').resize((800, 800))
    draw, px = ImageDraw.Draw(img), lambda p: tuple((np.array(p[:2]) + h.half) / (2 * h.half) * 800)
    for name, (tip, d) in lines.items():
        draw.line([px(tip), px(tip - d * got[name][0])], fill=(0, 160, 0), width=2)
        draw.text(px(tip), name, fill=(200, 0, 0))
    for u in (0, 0.5, 1): draw.line([px(place(u, v)) for v in np.linspace(0, 1, 21)], fill=(220, 0, 0), width=1)
    for v in (0, 0.25, 0.5, 0.75, 1): draw.line([px(place(0, v)), px(place(1, v))], fill=(0, 0, 220), width=1)
    for p in K[1:5]: draw.ellipse([px(p)[0] - 3, px(p)[1] - 3, px(p)[0] + 3, px(p)[1] + 3], fill=(230, 120, 0))
    img.save(paths.out('hand_%s.png' % key))

if __name__ == '__main__':
    table = {}
    for key in sys.argv[1:] or list(PLAN):
        table[PLAN[key]['sex']] = measure(key)
        t = table[PLAN[key]['sex']]
        print(key, 'units per metre', t['units per metre'], 'hand', t['hand'], 'span', t['span'], 'wrist', t['wrist'])
        for name, d in t['digits'].items(): print('  %-6s free %5.1f width %s depth %s' % (name, d['free'], d['width'], d['depth']))
        for u, a, b, c in zip(U, t['palm']['top'], t['palm']['thick'], t['palm']['out']): print('  u %4.1f top %s thick %s out %s' % (u, a, b, c))
    if len(table) == 2: json.dump(table, open(os.path.join(HERE, '..', 'outline.json'), 'w'), indent=1)
