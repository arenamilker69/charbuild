import numpy as np
from surf import Surf, unit, with_ground
from skin_core import Mesh

LEG = ['F', 'FM', 'M', 'BM', 'B', 'BL', 'L', 'FL']
LEG_ANGLE = {'M': 0, 'FM': 45, 'F': 90, 'FL': 135, 'L': 180, 'BL': 225, 'B': 270, 'BM': 315}
LEG_BONE = {'F': 'Tibia_R', 'FM': 'Tibia_R', 'M': 'Tibia_R', 'BM': 'Tibia_R', 'B': 'Tibia_R', 'BL': 'Fibula_R', 'L': 'Fibula_R', 'FL': 'Fibula_R'}
X, Y, Z = np.eye(3)

class Foot:
    def __init__(self, W, inset=0.005, tol=0.002, dent=0.004):
        self.W, self.S, self.M, self.sole = W, W.S, W.M, W.cfg['sole']
        self.surf = with_ground(W.V, W.f, self.sole)
        bv, bf, owner = W.S.merged(W.S.names('R'))
        self.bones = Surf(bv, bf)
        self.mesh = Mesh()
        self.inset, self.tol, self.dent = inset, tol, dent
        self.size = (self.M['tip1'][2] - self.M['cal_back'][2]) / 0.2547
        self.frames()

    def out(self, o, d, thick=0.003, tmax=0.15, slack=0.012, shifts=((0, 0, 0),)):
        o = np.asarray(o, dtype=float)
        d = unit(d)
        ts = self.surf.hits(o, d, 0.0, tmax, facing=1)
        t_s = ts[0] if len(ts) else None
        t_b = None
        for s in shifts:
            tb = self.bones.hits(o + np.asarray(s, dtype=float), d, 0.0, (t_s if t_s is not None else tmax) + slack)
            if len(tb):
                t_b = max(t_b or 0.0, tb[-1] + thick)
        got = [x for x in (t_s, t_b) if x is not None]
        if not got:
            return None
        p = o + d * max(got)
        p[1] = max(p[1], self.sole)
        return p

    def edge(self, o, d, lift=0.0):
        o = np.array([o[0], self.sole + 0.005, o[2]])
        d = unit([d[0], 0.0, d[2]])
        p = self.out(o, d, thick=0.004)
        p = p - d * (self.inset + 0.6 * lift)
        p[1] = self.sole + lift
        return p

    def arc(self, c, e1, e2, roles, thick, spread, step=7.5, bridge=None):
        lo, hi = roles[0][1], roles[-1][1]
        n = int(round((hi - lo) / step))
        angles = np.linspace(lo, hi, n + 1)
        normal = np.cross(e1, e2)
        shifts = [normal * s for s in (-spread, 0.0, spread)]
        pts = []
        for a in angles:
            d = np.cos(np.radians(a)) * e1 + np.sin(np.radians(a)) * e2
            pts.append(self.out(c, d, thick=thick, shifts=shifts))
        known = [i for i, p in enumerate(pts) if p is not None]
        for i, p in enumerate(pts):
            if p is None:
                j = min(known, key=lambda q: abs(q - i))
                r = np.linalg.norm(pts[j] - c)
                d = np.cos(np.radians(angles[i])) * e1 + np.sin(np.radians(angles[i])) * e2
                pts[i] = c + d * r
        flat = np.array([[(p - c) @ e1, (p - c) @ e2] for p in pts])
        if bridge:
            ids = [i for i, a in enumerate(angles) if bridge[0] <= a <= bridge[1]]
            turn = lambda i, j, k: (flat[j][0] - flat[i][0]) * (flat[k][1] - flat[i][1]) - (flat[j][1] - flat[i][1]) * (flat[k][0] - flat[i][0])
            hull = []
            for i in ids:
                while len(hull) >= 2 and turn(hull[-2], hull[-1], i) <= 0:
                    hull.pop()
                hull.append(i)
            for a, b2 in zip(hull[:-1], hull[1:]):
                edge = flat[b2] - flat[a]
                for i in range(a + 1, b2):
                    d = np.array([np.cos(np.radians(angles[i])), np.sin(np.radians(angles[i]))])
                    t = (flat[a][0] * edge[1] - flat[a][1] * edge[0]) / (d[0] * edge[1] - d[1] * edge[0])
                    flat[i] = d * t
                    pts[i] = c + e1 * flat[i][0] + e2 * flat[i][1]
        picked = sorted({int(np.argmin(np.abs(angles - a))) for _, a in roles})
        names = {int(np.argmin(np.abs(angles - a))): name for name, a in roles}
        while True:
            worst, where = 0.0, None
            for i, k in zip(picked[:-1], picked[1:]):
                if k - i < 2:
                    continue
                chord = flat[k] - flat[i]
                rel = flat[i + 1:k] - flat[i]
                dev = -(chord[0] * rel[:, 1] - chord[1] * rel[:, 0]) / (np.linalg.norm(chord) + 1e-12)
                score = np.where(dev > 0, dev / self.tol, -dev / self.dent)
                j = int(np.argmax(score))
                if score[j] > max(worst, 1.0):
                    worst, where = score[j], i + 1 + j
            if where is None:
                break
            picked = sorted(picked + [where])
        out, extra, last = [], 0, None
        for i in picked:
            if i in names:
                last, extra = names[i], 0
                out.append((names[i], pts[i], names[i]))
            else:
                extra += 1
                nxt = next(names[j] for j in picked if j > i and j in names)
                near = last if (i - [j for j in picked if j in names and j < i][-1]) <= ([j for j in picked if j in names and j > i][0] - i) else nxt
                out.append((f'{last}{extra}', pts[i], near))
        return out

    def leg_center(self, y):
        pts = np.vstack([self.S.bones['Tibia_R'][0], self.S.bones['Fibula_R'][0]])
        band = pts[np.abs(pts[:, 1] - y) < 0.006]
        lo, hi = band.min(0), band.max(0)
        return np.array([(lo[0] + hi[0]) / 2, y, (lo[2] + hi[2]) / 2])

    def frames(self):
        M, sole = self.M, self.sole
        yM, yL = M['mall_med'][1], M['mall_lat'][1]
        yF = max(yM, yL) + 0.008
        yB = (yM + yL) / 2 + 0.004
        self.levelA = {'F': yF, 'FM': (yF + yM) / 2, 'M': yM, 'BM': (yB + yM) / 2, 'B': yB, 'BL': (yB + yL) / 2, 'L': yL, 'FL': (yF + yL) / 2}
        self.y_top = self.W.ring['y'] - 0.002
        self.y_mid = (yF + self.y_top) / 2
        self.cA = self.leg_center((yM + yL) / 2)
        heel_w = (M['cal_med'][0] - M['cal_lat'][0]) + 0.016
        self.heel = np.array([(M['cal_med'][0] + M['cal_lat'][0]) / 2, sole, M['cal_back'][2] - self.W.cfg['heel_skin'] + heel_w / 2])
        self.yB = yB
        self.y_h1 = sole + 0.58 * (yB - sole)
        self.y_h2 = sole + 0.24 * (yB - sole)
        self.front = np.array([(M['mtp2'][0] + M['mtp3'][0]) / 2, sole, (M['mtp2'][2] + M['mtp3'][2]) / 2])
        self.z1 = M['tib_front'][2] + 0.018
        z_m = self.heel_axis(self.y_h2)[2]
        self.z0 = z_m + 0.45 * (self.z1 - z_m)
        self.ball = (M['mtp1'], M['mtp5'])

    def heel_axis(self, y):
        t = np.clip((y - self.sole) / (self.yB - self.sole), 0, 1)
        return np.array([self.heel[0] + t * (self.cA[0] - self.heel[0]), y, self.heel[2] + t * (self.cA[2] - self.heel[2])])

    def axis_x(self, z):
        t = (z - self.heel[2]) / (self.front[2] - self.heel[2])
        return self.heel[0] + t * (self.front[0] - self.heel[0])

    def ball_z(self, x):
        a, b = self.ball
        return b[2] + (x - b[0]) / (a[0] - b[0]) * (a[2] - b[2])

    def ring_plane(self, s):
        a, b = self.ball
        h = unit([a[0] - b[0], 0.0, s * (a[2] - b[2])])
        z = self.z1
        for _ in range(4):
            x = self.axis_x(z)
            z = self.z1 + s * (self.ball_z(x) - self.z1)
        return np.array([self.axis_x(z), 0.0, z]), h

    def put(self, tag, items, bone_of):
        names = []
        for name, p, role in items:
            names.append(self.mesh.add(f'{tag}_{name}', p, bone_of(role)))
        return names

    def build_leg(self):
        m = self.mesh
        roles = [(k, LEG_ANGLE[k]) for k in ['M', 'FM', 'F', 'FL', 'L', 'BL', 'B', 'BM']] + [('M', 360)]
        self.leg_rows = []
        for tag, y in (('top', self.y_top), ('mid', self.y_mid)):
            c = self.leg_center(y)
            items = self.arc(c, X, Z, roles, 0.0035, 0.006)[:-1]
            self.leg_rows.append(self.put(tag, items, lambda r: LEG_BONE[r]))
        row = []
        for k in ['M', 'FM', 'F', 'FL', 'L', 'BL', 'B', 'BM']:
            y = self.levelA[k]
            c = self.leg_center(y)
            a = np.radians(LEG_ANGLE[k])
            d = np.cos(a) * X + np.sin(a) * Z
            if k == 'M':
                d = [self.M['mall_med'][0] - c[0], 0, self.M['mall_med'][2] - c[2]]
            if k == 'L':
                d = [self.M['mall_lat'][0] - c[0], 0, self.M['mall_lat'][2] - c[2]]
            row.append(m.add(f'A_{k}', self.out(c, d, thick=0.003, shifts=[(0, -0.004, 0), (0, 0, 0), (0, 0.004, 0)]), LEG_BONE[k]))
        self.leg_rows.append(row)
        self.rim = self.leg_rows[0]
        for a, b in zip(self.leg_rows[:-1], self.leg_rows[1:]):
            m.stitch(a, b)

    def build_heel(self):
        m = self.mesh
        roles = [('L', 180), ('BL', 225), ('B', 270), ('BM', 315), ('M', 360)]
        rows = [['A_L', 'A_BL', 'A_B', 'A_BM', 'A_M']]
        for tag, y in (('h1', self.y_h1), ('h2', self.y_h2)):
            rows.append(self.put(tag, self.arc(self.heel_axis(y), X, Z, roles, 0.005, 0.008), lambda r: 'Cal_R'))
        c = self.heel_axis(self.sole)
        row = []
        for k, a in roles:
            a = np.radians(a)
            row.append(m.add(f'e_{k}', self.edge(c, np.cos(a) * X + np.sin(a) * Z), 'Cal_R'))
        rows.append(row)
        m.add('Hc', c, 'Cal_R')
        for a, b in zip(rows[:-1], rows[1:]):
            m.stitch(a, b, closed=False)
        m.fan('Hc', rows[-1], closed=False)

    def build_rings(self):
        m, M, sole, k = self.mesh, self.M, self.sole, self.size
        x0 = self.axis_x(self.z0)
        m.add('r0_UM', self.out([x0, self.y_h1, self.z0], X, thick=0.004), 'Nav_R')
        m.add('r0_UL', self.out([x0, self.y_h1, self.z0], -X, thick=0.004), 'Cub_R')
        m.add('r0_SM', self.out([x0, self.y_h2, self.z0], X), 'Nav_R')
        m.add('r0_EM', self.edge([x0, 0, self.z0], X, lift=0.002 * k), 'Nav_R')
        m.add('r0_Bc', [x0, sole, self.z0], 'Cal_R')
        m.add('r0_EL', self.edge([x0, 0, self.z0], -X), 'Cub_R')
        m.add('r0_SL', self.out([x0, self.y_h2, self.z0], -X), 'Cub_R')
        tarsal = {'SM': 'Nav_R', 'TM': 'Nav_R', 'T': 'Nav_R', 'EM': 'Nav_R', 'TL': 'Cub_R', 'SL': 'Cub_R', 'EL': 'Cub_R', 'Bc': 'Cub_R'}
        meta = {'SM': 'FootMeta1_R', 'TM': 'FootMeta1_R', 'T': 'FootMeta2_R', 'EM': 'FootMeta1_R', 'TL': 'FootMeta4_R', 'SL': 'FootMeta5_R', 'EL': 'FootMeta5_R', 'Bc': 'FootMeta3_R'}
        roles = [('SM', 0), ('TM', 45), ('T', 90), ('TL', 135), ('SL', 180)]
        self.rings, self.tops = [], []
        specs = (('r1', 0.0, tarsal, 0.007, 0.0025), ('r2', 0.27, tarsal, 0.008, 0.003), ('r3', 0.52, meta, 0.006, 0.0025), ('r4', 0.77, meta, 0.0025, 0.001))
        for tag, s, bones, lift_e, lift_c in specs:
            c, h = self.ring_plane(s)
            top = self.out([c[0], sole + 0.02, c[2]], Y, thick=0.004)
            cc = np.array([c[0], sole + 0.32 * (top[1] - sole), c[2]])
            upper = self.put(tag, self.arc(cc, h, Y, roles, 0.004, 0.008, bridge=(22, 158)), lambda r: bones[r])
            m.add(f'{tag}_EL', self.edge(c, -h), bones['EL'])
            m.add(f'{tag}_Bc', [c[0], sole + lift_c * k, c[2]], bones['Bc'])
            m.add(f'{tag}_EM', self.edge(c, h, lift=lift_e * k), bones['EM'])
            self.tops.append(upper)
            self.rings.append(upper + [f'{tag}_EL', f'{tag}_Bc', f'{tag}_EM'])
        c, h = self.ring_plane(1.0)
        tops = {j: self.out(M[f'mtp{j}'], Y, thick=0.004, shifts=[(0, 0, -0.005), (0, 0, 0), (0, 0, 0.005)]) for j in range(1, 6)}
        ball = []
        o = M['mtp1']
        side = self.arc(np.array([o[0], sole + 0.42 * (tops[1][1] - sole), o[2]]), h, Y, [('SM', 0), ('T1', 90)], 0.004, 0.007)
        ball += self.put('b', side[:-1], lambda r: 'FootMeta1_R')
        for j in range(1, 6):
            ball.append(m.add(f'b_T{j}', tops[j], f'FootMeta{j}_R'))
        o = M['mtp5']
        side = self.arc(np.array([o[0], sole + 0.42 * (tops[5][1] - sole), o[2]]), h, Y, [('T5', 90), ('SL', 180)], 0.004, 0.007)
        ball += self.put('b', side[1:], lambda r: 'FootMeta5_R')
        m.add('b_EL', self.edge(M['mtp5'], -h), 'FootMeta5_R')
        m.add('b_Bc', [M['mtp3'][0], sole, M['mtp3'][2]], 'FootMeta3_R')
        m.add('b_EM', self.edge(M['mtp1'], h), 'FootMeta1_R')
        self.ball_ring = ball + ['b_EL', 'b_Bc', 'b_EM']
        for a, b in zip(self.rings, self.rings[1:] + [self.ball_ring]):
            m.stitch(a, b)
        m.stitch(['r0_SM', 'r0_UM', 'A_M', 'A_FM', 'A_F', 'A_FL', 'A_L', 'r0_UL', 'r0_SL'], self.tops[0], closed=False)
        m.quad('h2_M', 'e_M', 'r0_EM', 'r0_SM')
        m.quad('h1_M', 'h2_M', 'r0_SM', 'r0_UM')
        m.tri('A_M', 'h1_M', 'r0_UM')
        m.quad('e_M', 'Hc', 'r0_Bc', 'r0_EM')
        m.quad('r0_SM', 'r0_EM', 'r1_EM', 'r1_SM')
        m.tri('A_L', 'r0_UL', 'h1_L')
        m.quad('h1_L', 'r0_UL', 'r0_SL', 'h2_L')
        m.quad('h2_L', 'r0_SL', 'r0_EL', 'e_L')
        m.quad('r0_SL', 'r1_SL', 'r1_EL', 'r0_EL')
        m.quad('e_L', 'r0_EL', 'r0_Bc', 'Hc')
        m.quad('r0_EM', 'r0_Bc', 'r1_Bc', 'r1_EM')
        m.quad('r0_Bc', 'r0_EL', 'r1_EL', 'r1_Bc')

    def balance(self, least=6, most=20):
        from scipy.spatial import cKDTree
        m, moved = self.mesh, []
        groups = [['Tibia_R', 'Fibula_R'], ['Cal_R', 'Nav_R', 'Cub_R'] + [f'FootMeta{j}_R' for j in range(1, 6)]]
        for group in groups:
            trees = {name: cKDTree(self.S.bones[name][0]) for name in group}
            for _ in range(400):
                count = {name: m.bone.count(name) for name in group}
                over = [name for name in group if count[name] > most]
                under = [name for name in group if 0 < count[name] < least]
                if not over and not under:
                    break
                best = None
                for i, bone in enumerate(m.bone):
                    if bone not in group:
                        continue
                    own = trees[bone].query(m.pos[i])[0]
                    if over and bone == over[0]:
                        targets = [name for name in group if name != bone and least <= count[name] < most]
                    elif not over and count[bone] > least:
                        targets = [under[0]]
                    else:
                        targets = []
                    for name in targets:
                        cost = trees[name].query(m.pos[i])[0] - (own if over else 0.0)
                        if best is None or cost < best[0]:
                            best = (cost, i, name)
                if best is None:
                    raise RuntimeError(f'cannot balance {over or under}')
                moved.append((m.names[best[1]], m.bone[best[1]], best[2]))
                m.bone[best[1]] = best[2]
        return moved

    def build(self):
        self.build_leg()
        self.build_heel()
        self.build_rings()
        return self.mesh
