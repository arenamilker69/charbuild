import json
import numpy as np
import paths
from geo import unit, vertex_normals

class Leg:
    def __init__(self, sex):
        d = json.load(open(paths.work(f'leg_{sex}.json')))
        self.sex = sex
        self.bones = {k: (np.array(b['v'], float), np.array(b['f'], np.int64)) for k, b in d['bones'].items()}
        tv, tf = self.bones['Tibia']
        fv, ff = self.bones['Fibula']
        self.tn, self.fn = vertex_normals(tv, tf), vertex_normals(fv, ff)
        if np.mean(np.einsum('ij,ij->i', self.tn, tv - tv.mean(0))) < 0:
            self.tn = -self.tn
        if np.mean(np.einsum('ij,ij->i', self.fn, fv - fv.mean(0))) < 0:
            self.fn = -self.fn
        self.top, self.bot = tv[:, 1].max(), tv[:, 1].min()
        plate = tv[tv[:, 1] > self.top - 0.02]
        self.knee = np.array([(plate[:, 0].min() + plate[:, 0].max()) / 2, self.top, (plate[:, 2].min() + plate[:, 2].max()) / 2])
        lowt, lowf = tv[tv[:, 1] < self.bot + 0.03], fv[fv[:, 1] < fv[:, 1].min() + 0.035]
        self.ankle = (lowt[lowt[:, 0].argmax()] + lowf[lowf[:, 0].argmin()]) / 2
        self.u = unit(self.knee - self.ankle)
        self.L = float(np.linalg.norm(self.knee - self.ankle))
        f0 = np.array([0, 0, 1.0])
        self.e_f = unit(f0 - (f0 @ self.u) * self.u)
        self.e_m = unit(np.cross(self.u, self.e_f))
        if self.e_m[0] < 0:
            self.e_m = -self.e_m

    def frame(self, p):
        q = np.asarray(p, float) - self.ankle
        return np.stack([q @ self.e_m, q @ self.u, q @ self.e_f], axis=-1)

    def landmarks(self):
        tv, _ = self.bones['Tibia']
        fv, _ = self.bones['Fibula']
        tn, fn = self.tn, self.fn
        ty = (self.top - tv[:, 1]) / (self.top - self.bot)
        fy = fv[:, 1]
        az = np.degrees(np.arctan2(tn @ self.e_m, tn @ self.e_f))
        thick = 1.0 if self.sex == 'male' else 1.4
        return [
            ('shin face', 'Tibia', np.where((ty > 0.27) & (ty < 0.86) & (az > -5) & (az < 105) & (np.abs(tn @ self.u) < 0.5))[0], 3.5 * thick, 1.0),
            ('inner ankle bump', 'Tibia', np.where((tv[:, 1] < self.bot + 0.028) & (tn @ self.e_m > 0.6))[0], 3.0 * thick, 1.5),
            ('inner side of the head', 'Tibia', np.where((ty > 0.02) & (ty < 0.09) & (tn @ self.e_m > 0.75))[0], 7.0 * thick, 0.7),
            ('outer side of the head', 'Tibia', np.where((ty > 0.02) & (ty < 0.07) & (tn @ self.e_m < -0.75))[0], 8.0 * thick, 0.7),
            ('under the kneecap', 'Tibia', np.where((ty > 0.08) & (ty < 0.17) & (tn @ self.e_f > 0.85))[0], 6.0 * thick, 0.7),
            ('outer ankle bump', 'Fibula', np.where((fy < fy.min() + 0.035) & (fn @ self.e_m < -0.6))[0], 3.0 * thick, 1.5),
            ('head of the fibula', 'Fibula', np.where((fy > fy.max() - 0.025) & (fn @ self.e_m < -0.5))[0], 5.0 * thick, 0.7),
        ]
