import json, os, sys, time
from collections import Counter
import numpy as np
import paths, warp
from skin_foot import Foot
from skin_toes import Toes
from skin_cover import cover
from skin_core import edges_of
from skin_view import views, report

def build(sex):
    W = warp.build(sex, verbose=False)
    F = Foot(W)
    m = F.build()
    T = Toes(F)
    T.build()
    print(sex, 'room beside the lines between the toes (mm):', {k: tuple(round(x * 1000, 2) for x in v) for k, v in T.margin.items()})
    v, f = m.arrays()
    f = report(v, f, m.names)
    t0 = time.time()
    f, moved = cover(m, W.S, F.sole, F.y_top, F.rim, limit=T.limit, upright=[n for n in m.names if n.startswith('w_W')])
    v, _ = m.arrays()
    print(sex, 'cover took', round(time.time() - t0, 1), 's; moved more than 3 mm:', {m.names[i]: round(float(moved[i]) * 1000, 1) for i in np.argsort(-moved) if moved[i] > 0.003})
    print(sex, 'moved to another bone to stay within 20 points:', F.balance())
    print(sex, len(m.names), 'points', sorted(Counter(m.bone).items()))
    np.savez(paths.skin(sex), v=v, f=f, names=np.array(m.names), bones=np.array(m.bone))
    views(W, v, f, os.path.join(paths.OUT, f'skin_{sex}.png'))
    return W, v, f, m

def store(W, v, f, m):
    points = []
    for i, (p, bone) in enumerate(zip(v, m.bone)):
        box = W.S.bounds[bone]
        centre = np.array(box['center'])
        half = np.maximum(1e-4, (np.array(box['max']) - np.array(box['min'])) / 2)
        local = (p - centre) / half
        if np.abs(local).max() > 50:
            raise SystemExit(f'{m.names[i]} is too far from {bone}')
        points.append({'id': i + 1, 'bone': bone, 'local': [round(float(x), 4) for x in local]})
    edges = [[int(a) + 1, int(b) + 1] for a, b in edges_of(f)]
    return {'nextId': len(points) + 1, 'points': points, 'edges': edges}

if __name__ == '__main__':
    out = {sex: store(*build(sex)) for sex in ('male', 'female')}
    text = json.dumps(out, separators=(',', ':'))
    text = text.replace('{"id"', '\n{"id"').replace('"edges":[', '\n"edges":[').replace('},"female"', '},\n"female"')
    target = sys.argv[1] if len(sys.argv) > 1 else os.path.join(paths.ROOT, 'standard_flesh.json')
    open(target, 'w').write(text + '\n')
    print('wrote', target)
