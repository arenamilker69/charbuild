import numpy as np
from skel import Skel

def ext(v, axis, sign, mask=None):
    w = v if mask is None else v[mask]
    return w[np.argmax(sign * w[:, axis])]

def model_landmarks(S):
    B = lambda n: S.bones[n + '_R'][0]
    cal, tib, fib, tal, nav = B('Cal'), B('Tibia'), B('Fibula'), B('Tal'), B('Nav')
    L = {}
    L['cal_back'] = ext(cal, 2, -1)
    L['cal_bottom'] = ext(cal, 1, -1)
    tuber = cal[:, 2] < cal[:, 2].min() + 0.030
    L['cal_med'] = ext(cal, 0, 1, tuber)
    L['cal_lat'] = ext(cal, 0, -1, tuber)
    L['cal_top_back'] = ext(cal, 1, 1, cal[:, 2] < cal[:, 2].min() + 0.018)
    dist_t = tib[:, 1] < tib[:, 1].min() + 0.035
    L['mall_med'] = ext(tib, 0, 1, dist_t)
    L['tib_low'] = ext(tib, 1, -1)
    L['tib_front'] = ext(tib, 2, 1, dist_t)
    L['tib_back'] = ext(tib, 2, -1, dist_t)
    dist_f = fib[:, 1] < fib[:, 1].min() + 0.035
    L['mall_lat'] = ext(fib, 0, -1, dist_f)
    L['fib_low'] = ext(fib, 1, -1)
    L['fib_back'] = ext(fib, 2, -1, dist_f)
    L['tal_top'] = ext(tal, 1, 1)
    L['tal_front'] = ext(tal, 2, 1)
    L['nav_top'] = ext(nav, 1, 1)
    L['nav_med'] = ext(nav, 0, 1)
    for n in ['MedCun', 'InterCun', 'LatCun', 'Cub']:
        L[n.lower() + '_top'] = ext(B(n), 1, 1)
    L['medcun_med'] = ext(B('MedCun'), 0, 1)
    L['cub_lat'] = ext(B('Cub'), 0, -1)
    L['cub_bottom'] = ext(B('Cub'), 1, -1)
    for k in range(1, 6):
        m = B(f'FootMeta{k}')
        z0, z1 = m[:, 2].min(), m[:, 2].max()
        head = m[:, 2] > z1 - 0.28 * (z1 - z0)
        base = m[:, 2] < z0 + 0.28 * (z1 - z0)
        L[f'mt{k}_head_top'] = ext(m, 1, 1, head)
        L[f'mt{k}_head_bottom'] = ext(m, 1, -1, head)
        L[f'mt{k}_head_med'] = ext(m, 0, 1, head)
        L[f'mt{k}_head_lat'] = ext(m, 0, -1, head)
        L[f'mt{k}_head_front'] = ext(m, 2, 1)
        L[f'mt{k}_base_top'] = ext(m, 1, 1, base)
        L[f'mt{k}_base_lat'] = ext(m, 0, -1, base)
        L[f'mt{k}_base_med'] = ext(m, 0, 1, base)
        L[f'mtp{k}'] = S.pivots[f'toe{k}MtpR']
        d = B(f'FootDistP{k}')
        L[f'tip{k}'] = ext(d, 2, 1)
        L[f'dist{k}_bottom'] = ext(d, 1, -1)
        p = B(f'FootProxP{k}')
        L[f'prox{k}_c'] = p.mean(0)
    L['sesa_bottom'] = min(ext(B('FootSesaMed'), 1, -1), ext(B('FootSesaLat'), 1, -1), key=lambda p: p[1])
    L['ankle'] = S.pivots['ankleR']
    return {k: np.asarray(v, dtype=float) for k, v in L.items()}

if __name__ == '__main__':
    for sex in ['male', 'female']:
        S = Skel(sex)
        L = model_landmarks(S)
        print('==', sex)
        for k, v in L.items():
            print('  %-16s %7.1f %7.1f %7.1f' % (k, *(v * 1000)))
        allv = np.concatenate([S.bones[n][0] for n in S.names('R', leg=False)])
        i = allv[:, 1].argmin()
        for n in S.names('R', leg=False):
            v = S.bones[n][0]
            if abs(v[:, 1].min() - allv[i, 1]) < 1e-9: print('  lowest bone', n, np.round(allv[i] * 1000, 1))
        for h in [0.10, 0.12, 0.14]:
            t = S.bones['Tibia_R'][0]; f = S.bones['Fibula_R'][0]
            ts = t[np.abs(t[:, 1] - h) < 0.004]; fs = f[np.abs(f[:, 1] - h) < 0.004]
            print('  leg section y=%.2f tibia x %.1f..%.1f z %.1f..%.1f | fibula x %.1f..%.1f z %.1f..%.1f' % (h, ts[:, 0].min()*1000, ts[:, 0].max()*1000, ts[:, 2].min()*1000, ts[:, 2].max()*1000, fs[:, 0].min()*1000, fs[:, 0].max()*1000, fs[:, 2].min()*1000, fs[:, 2].max()*1000))
        print('  tibia y range', np.round(S.bones['Tibia_R'][0][:, 1].min() * 1000, 1), np.round(S.bones['Tibia_R'][0][:, 1].max() * 1000, 1))
