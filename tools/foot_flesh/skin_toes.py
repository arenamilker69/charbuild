import numpy as np
from surf import unit

class Toes:
    def __init__(self, foot, gap=0.0008):
        self.F = foot
        self.gap = gap
        P = foot.S.pivots
        self.toe = {}
        for k in range(1, 6):
            mtp = np.asarray(P[f'toe{k}MtpR'], dtype=float)
            mid = np.asarray(P['toe1IpR' if k == 1 else f'toe{k}PipR'], dtype=float)
            names = [f'FootProxP{k}_R', f'FootDistP{k}_R'] + ([f'FootMidP{k}_R'] if k > 1 else [])
            own = np.vstack([foot.S.bones[n][0] for n in names])
            tip = own[np.argmax(own[:, 2])]
            far = np.asarray(P[f'toe{k}DipR'], dtype=float) if k > 1 else mid + 0.55 * (tip - mid)
            u = unit([tip[0] - mtp[0], 0.0, tip[2] - mtp[2]])
            self.toe[k] = dict(mtp=mtp, mid=mid, far=far, tip=tip, u=u, med=np.array([u[2], 0.0, -u[0]]), line=[mtp, mid, far, tip] if k > 1 else [mtp, mid, tip], own=own)
        for k in range(1, 6):
            t = self.toe[k]
            ax = np.array([self.axis(k, z) for z in t['own'][:, 2]])
            t['side'] = (t['own'] - ax) @ t['med']
        zt = lambda k: self.toe[k]['mtp'][2] + 0.34 * (self.toe[k]['tip'][2] - self.toe[k]['mtp'][2])
        self.web = {}
        self.margin = {}
        for k in range(1, 5):
            z0 = (zt(k) + zt(k + 1)) / 2
            a, b = self.toe[k]['own'], self.toe[k + 1]['own']
            rows = []
            for z in np.arange(z0, min(self.toe[k]['tip'][2], self.toe[k + 1]['tip'][2]), 0.0015):
                sa, sb = a[(a[:, 2] >= z) & (a[:, 2] < z + 0.0015)], b[(b[:, 2] >= z) & (b[:, 2] < z + 0.0015)]
                if len(sa) and len(sb):
                    rows.append((z + 0.00075, sa[:, 0].min(), sb[:, 0].max()))
            rows = np.array(rows)
            mid, wide = (rows[:, 1] + rows[:, 2]) / 2, np.maximum(rows[:, 1] - rows[:, 2], 0.0005)
            w = 1.0 / wide ** 2
            A = np.stack([np.ones(len(rows)), rows[:, 0] - z0], axis=1)
            p0, p1 = np.linalg.lstsq(A * w[:, None], mid * w, rcond=None)[0]
            line = p0 + p1 * (rows[:, 0] - z0)
            self.margin[k] = (float((rows[:, 1] - line).min()), float((line - rows[:, 2]).min()))
            self.web[k] = dict(p=np.array([p0, 0.0, z0]), u=unit([p1, 0.0, 1.0]))

    def axis(self, k, z):
        line = self.toe[k]['line']
        for i in range(len(line) - 1):
            a, b = line[i], line[i + 1]
            if z <= b[2] or i == len(line) - 2:
                return a + (z - a[2]) / (b[2] - a[2]) * (b - a)

    def span(self, k, z, half):
        t = self.toe[k]
        return (t['own'][:, 2] > z - half) & (t['own'][:, 2] < z + half)

    def bone_side(self, k, z, side, half=0.006):
        t, m = self.toe[k], self.span(k, z, half)
        return float(np.max(side * t['side'][m])) if m.any() else 0.0

    def between(self, k, z):
        a, b = self.axis(k, z), self.axis(k + 1, z)
        return ((a[0] - self.bone_side(k, z, -1)) + (b[0] + self.bone_side(k + 1, z, 1))) / 2

    def reach(self, k, c, side):
        t = self.toe[k]
        other = k - 1 if side > 0 else k + 1
        if 1 <= other <= 5:
            w = self.web[min(k, other)]
            n = np.array([w['u'][2], 0.0, -w['u'][0]])
            return abs((c - w['p']) @ n) - self.gap / 2
        try:
            wide = np.linalg.norm((self.F.out(c, side * t['med'], thick=0.003, tmax=0.04) - c)[[0, 2]])
        except TypeError:
            wide = 0.0
        return max(wide, self.bone_side(k, c[2], side) + 0.0028)

    def top(self, k, c, width, half=0.006):
        F, t, best = self.F, self.toe[k], -1.0
        for off in (0.0, 0.3, -0.3):
            hit = F.surf.hits(c + t['med'] * off * width, [0, 1, 0], 0.0, 0.05, facing=1)
            if len(hit):
                best = max(best, c[1] + hit[0])
        m = self.span(k, c[2], half)
        if m.any():
            best = max(best, t['own'][m, 1].max() + 0.0028)
        return best

    def ring(self, k, c, bottom, bone, tag, scale=1.0, half=0.006):
        F, m, t = self.F, self.F.mesh, self.toe[k]
        wm, wl = self.reach(k, c, 1) * scale, self.reach(k, c, -1) * scale
        y_top = self.top(k, c, min(wm, wl), half)
        sel = self.span(k, c[2], half)
        if sel.any():
            bottom = min(bottom, t['own'][sel, 1].min() - 0.003)
        bottom = max(bottom, F.sole)
        h = y_top - bottom
        base = np.array([c[0], 0.0, c[2]])
        pts = [base + [0, y_top, 0], base + t['med'] * wm * 0.94 + [0, bottom + 0.72 * h, 0], base + t['med'] * wm + [0, bottom + 0.28 * h, 0],
               base + [0, bottom, 0], base - t['med'] * wl + [0, bottom + 0.28 * h, 0], base - t['med'] * wl * 0.94 + [0, bottom + 0.72 * h, 0]]
        names = [f't{k}{tag}_{n}' for n in ['T', 'UM', 'LM', 'B', 'LL', 'UL']]
        for n, p in zip(names, pts):
            m.add(n, p, bone)
        margin = (wm / scale - self.bone_side(k, c[2], 1, half), wl / scale - self.bone_side(k, c[2], -1, half))
        return names, h, (wm, wl), margin

    def build(self):
        F, m, sole, size = self.F, self.F.mesh, self.F.sole, self.F.size
        zb = {k: (self.web[k - 1]['p'][2] + self.web[k]['p'][2]) / 2 for k in range(2, 5)}
        zb[1] = self.web[1]['p'][2] - 0.004 * size
        zb[5] = self.web[4]['p'][2] - 0.004 * size
        tops = {}
        for k in range(1, 6):
            c = self.axis(k, zb[k])
            tops[k] = self.top(k, c, 0.004)
            m.add(f'w_T{k}', [c[0], tops[k], c[2]], f'FootProxP{k}_R')
            m.add(f'w_B{k}', [c[0], sole + 0.0035 * size, c[2]], f'FootProxP{k}_R')
        for k in range(1, 5):
            w = self.web[k]['p']
            h = (tops[k] + tops[k + 1]) / 2 - sole
            m.add(f'w_WT{k}', [w[0], sole + 0.64 * h, w[2]], f'FootProxP{k + 1}_R')
            m.add(f'w_WB{k}', [w[0], sole + 0.30 * h, w[2]], f'FootProxP{k + 1}_R')
        for tag, k, side in (('M', 1, 1), ('L', 5, -1)):
            c = self.axis(k, zb[k] - 0.006 * size)
            wide = self.reach(k, c, side)
            h = tops[k] - sole
            base = np.array([c[0], 0.0, c[2]]) + side * self.toe[k]['med'] * wide
            m.add(f'w_{tag}T', base + [0, sole + 0.68 * h, 0], f'FootProxP{k}_R')
            m.add(f'w_{tag}B', base + [0, sole + 0.24 * h, 0], f'FootProxP{k}_R')
        ring = ['w_MT', 'w_T1', 'w_WT1', 'w_T2', 'w_WT2', 'w_T3', 'w_WT3', 'w_T4', 'w_WT4', 'w_T5', 'w_LT', 'w_LB', 'w_B5', 'w_WB4', 'w_B4', 'w_WB3', 'w_B3', 'w_WB2', 'w_B2', 'w_WB1', 'w_B1', 'w_MB']
        m.stitch(F.ball_ring, ring)
        self.report, self.tubes = {}, {}
        for k in range(1, 6):
            t = self.toe[k]
            med = ['w_MT', 'w_MB'] if k == 1 else [f'w_WT{k - 1}', f'w_WB{k - 1}']
            lat = ['w_LB', 'w_LT'] if k == 5 else [f'w_WB{k}', f'w_WT{k}']
            base_ring = [f'w_T{k}'] + med + [f'w_B{k}'] + lat
            za = max(t['mid'][2], zb[k] + 0.006 * size)
            a, ha, wa, ma = self.ring(k, self.axis(k, za), sole + 0.002 * size, f'FootProxP{k}_R', 'a', half=0.008)
            cb = t['far'] + (0.6 if k > 1 else 0.38) * (t['tip'] - t['far'])
            b, hb, wb, mb = self.ring(k, cb, sole, f'FootDistP{k}_R', 'b', scale=0.94)
            skin = 0.004 if k == 1 else 0.0035
            end = t['tip'] + t['u'] * (skin - 0.0012)
            low = m.p(b[3])[1]
            zt = t['tip'][2] - 0.003
            em = max(0.55 * wb[0], self.bone_side(k, zt, 1, 0.003) + 0.002)
            el = max(0.55 * wb[1], self.bone_side(k, zt, -1, 0.003) + 0.002)
            sel = self.span(k, zt, 0.003)
            hi = max(low + 0.74 * hb, t['own'][sel, 1].max() + 0.0022)
            lo = min(low + 0.16 * hb, t['own'][sel, 1].min() - 0.0022)
            mid_y = low + 0.44 * hb
            base = np.array([end[0], 0.0, end[2]])
            tip = [f't{k}e_{n}' for n in ['T', 'M', 'B', 'L']]
            for n, p in zip(tip, [base + [0, hi, -0.001], base + t['med'] * em + [0, mid_y, -0.0015], base + [0, max(lo, sole), 0], base - t['med'] * el + [0, mid_y, -0.0015]]):
                m.add(n, p, f'FootDistP{k}_R')
            m.stitch(base_ring, a)
            m.stitch(a, b)
            m.stitch(b, tip)
            m.tri(tip[0], tip[1], tip[2])
            m.tri(tip[0], tip[2], tip[3])
            self.tubes[k] = a + b + tip
            self.report[k] = dict(za=za, zb=cb[2], ha=ha, hb=hb, wa=wa, wb=wb, margin_a=ma, margin_b=mb)
        return m

    def limit(self, v):
        m = self.F.mesh
        for k in range(1, 6):
            for name in self.tubes[k]:
                i = m.index[name]
                for web, sign in ((k - 1, 1), (k, -1)):
                    if not 1 <= web <= 4:
                        continue
                    w = self.web[web]
                    n = np.array([w['u'][2], 0.0, -w['u'][0]])
                    d = (v[i] - w['p']) @ n
                    over = sign * d + self.gap / 2
                    if over > 0:
                        v[i] = v[i] - n * sign * over
        return v
