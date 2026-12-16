import numpy as np
from PIL import Image, ImageDraw

def unit(a):
    a = np.asarray(a, dtype=np.float64)
    return a / (np.linalg.norm(a) + 1e-30)

def camera(view_from, up):
    z = unit(view_from)
    x = unit(np.cross(up, z))
    y = np.cross(z, x)
    return np.stack([x, y, z])

class Canvas:
    def __init__(self, cam, center, half, width=900, bg=(246, 248, 250)):
        self.cam = np.asarray(cam, dtype=np.float64)
        self.center = np.asarray(center, dtype=np.float64)
        self.half = float(half)
        self.w = int(width)
        self.h = int(width)
        self.scale = self.w / (2 * self.half)
        self.depth = np.full(self.w * self.h, -np.inf)
        self.color = np.tile(np.array(bg, dtype=np.float64), (self.w * self.h, 1))

    def project(self, p):
        q = (np.asarray(p, dtype=np.float64) - self.center) @ self.cam.T
        return np.stack([q[:, 0] * self.scale + self.w / 2, self.h / 2 - q[:, 1] * self.scale, q[:, 2]], axis=1)

    def mesh(self, v, f, color=(200, 190, 170), light=(-0.35, 0.72, 0.62), ambient=0.42, alpha=1.0, bias=0.0, face_colors=None):
        v = np.asarray(v, dtype=np.float64)
        f = np.asarray(f)
        if not len(f):
            return
        s = self.project(v)
        t = s[f]
        lo = t[:, :, :2].min(1)
        hi = t[:, :, :2].max(1)
        keep = (hi[:, 0] >= 0) & (lo[:, 0] < self.w) & (hi[:, 1] >= 0) & (lo[:, 1] < self.h)
        t = t[keep]
        if not len(t):
            return
        tri3 = v[f[keep]]
        n = np.cross(tri3[:, 1] - tri3[:, 0], tri3[:, 2] - tri3[:, 0])
        n /= (np.linalg.norm(n, axis=1, keepdims=True) + 1e-30)
        ncam = n @ self.cam.T
        flip = np.where(ncam[:, 2] < 0, -1.0, 1.0)[:, None]
        ncam = ncam * flip
        l = unit(light)
        shade = ambient + (1 - ambient) * np.clip(ncam @ l, 0, 1)
        base = np.asarray(color, dtype=np.float64)
        cols = (np.asarray(face_colors, dtype=np.float64)[keep] if face_colors is not None else np.tile(base, (len(t), 1))) * shade[:, None]
        e = np.maximum(np.maximum(np.linalg.norm(t[:, 0, :2] - t[:, 1, :2], axis=1), np.linalg.norm(t[:, 1, :2] - t[:, 2, :2], axis=1)), np.linalg.norm(t[:, 2, :2] - t[:, 0, :2], axis=1))
        owner = np.arange(len(t))
        for _ in range(12):
            big = e > 40
            if not big.any():
                break
            tb = t[big]
            m01, m12, m20 = (tb[:, 0] + tb[:, 1]) / 2, (tb[:, 1] + tb[:, 2]) / 2, (tb[:, 2] + tb[:, 0]) / 2
            parts = np.concatenate([np.stack([tb[:, 0], m01, m20], 1), np.stack([m01, tb[:, 1], m12], 1), np.stack([m20, m12, tb[:, 2]], 1), np.stack([m01, m12, m20], 1)])
            t = np.concatenate([t[~big], parts])
            owner = np.concatenate([owner[~big], np.tile(owner[big], 4)])
            lo2, hi2 = t[:, :, :2].min(1), t[:, :, :2].max(1)
            vis = (hi2[:, 0] >= 0) & (lo2[:, 0] < self.w) & (hi2[:, 1] >= 0) & (lo2[:, 1] < self.h)
            t, owner = t[vis], owner[vis]
            e = np.maximum(np.maximum(np.linalg.norm(t[:, 0, :2] - t[:, 1, :2], axis=1), np.linalg.norm(t[:, 1, :2] - t[:, 2, :2], axis=1)), np.linalg.norm(t[:, 2, :2] - t[:, 0, :2], axis=1))
        level = np.clip(np.ceil(e / 0.7).astype(int), 1, 60)
        for n_sub in np.unique(level):
            sel_all = np.where(level == n_sub)[0]
            i, j = np.meshgrid(np.arange(n_sub + 1), np.arange(n_sub + 1), indexing='ij')
            ok = (i + j) <= n_sub
            a = (i[ok] / n_sub)[None, :]
            b = (j[ok] / n_sub)[None, :]
            c = 1 - a - b
            step = max(1, 1500000 // a.shape[1])
            for k0 in range(0, len(sel_all), step):
                sel = sel_all[k0:k0 + step]
                tt = t[sel]
                x = tt[:, 0, 0:1] * a + tt[:, 1, 0:1] * b + tt[:, 2, 0:1] * c
                y = tt[:, 0, 1:2] * a + tt[:, 1, 1:2] * b + tt[:, 2, 1:2] * c
                z = tt[:, 0, 2:3] * a + tt[:, 1, 2:3] * b + tt[:, 2, 2:3] * c + bias
                xi = np.floor(x).astype(np.int64)
                yi = np.floor(y).astype(np.int64)
                good = (xi >= 0) & (xi < self.w) & (yi >= 0) & (yi < self.h)
                ci = np.broadcast_to(owner[sel][:, None], xi.shape)[good]
                pix = yi[good] * self.w + xi[good]
                z = z[good]
                if not len(pix):
                    continue
                order = np.lexsort((-z, pix))
                pix, z, ci = pix[order], z[order], ci[order]
                first = np.ones(len(pix), dtype=bool)
                first[1:] = pix[1:] != pix[:-1]
                pix, z, ci = pix[first], z[first], ci[first]
                win = z > self.depth[pix]
                pix, z, ci = pix[win], z[win], ci[win]
                if alpha >= 1:
                    self.color[pix] = cols[ci]
                    self.depth[pix] = z
                else:
                    self.color[pix] = self.color[pix] * (1 - alpha) + cols[ci] * alpha

    def image(self):
        return Image.fromarray(np.clip(self.color, 0, 255).astype(np.uint8).reshape(self.h, self.w, 3))

    def points(self, img, pts, color=(220, 40, 60), r=3, labels=None, depth_test=False):
        d = ImageDraw.Draw(img)
        s = self.project(np.asarray(pts, dtype=np.float64).reshape(-1, 3))
        for k, (x, y, z) in enumerate(s):
            if depth_test:
                xi, yi = int(x), int(y)
                if 0 <= xi < self.w and 0 <= yi < self.h and self.depth[yi * self.w + xi] > z + 1e-3 * self.half:
                    continue
            d.ellipse([x - r, y - r, x + r, y + r], fill=color)
            if labels is not None:
                d.text((x + r + 1, y - r - 2), str(labels[k]), fill=color)
        return img

    def lines(self, img, segs, color=(60, 60, 200), width=1):
        d = ImageDraw.Draw(img)
        for a, b in segs:
            s = self.project(np.array([a, b], dtype=np.float64))
            d.line([s[0, 0], s[0, 1], s[1, 0], s[1, 1]], fill=color, width=width)
        return img

def grid(images, cols, pad=4, bg=(255, 255, 255)):
    rows = (len(images) + cols - 1) // cols
    w = max(i.width for i in images)
    h = max(i.height for i in images)
    out = Image.new('RGB', (cols * w + (cols + 1) * pad, rows * h + (rows + 1) * pad), bg)
    for k, im in enumerate(images):
        out.paste(im, (pad + (k % cols) * (w + pad), pad + (k // cols) * (h + pad)))
    return out

def label(img, text, color=(20, 20, 20)):
    ImageDraw.Draw(img).text((6, 4), text, fill=color)
    return img
