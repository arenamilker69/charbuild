#!/usr/bin/env python3
"""Decimate statue scans into web-friendly OBJ meshes.

Sources: photogrammetry scans from the British Museum digital-humanities
repos (github.com/BritishMuseumDH). Raw scans are huge (tens of MB, hundreds
of thousands of triangles) and use arbitrary export units. This script:

  1. loads each scan (OBJ / STL / PLY, possibly a multi-object scene),
  2. guesses units (vertical extent > 10 units => millimetres -> metres),
  3. decimates with grid vertex-clustering to a triangle budget
     (finest grid that still meets the budget),
  4. picks a spawn scale so each statue is 1.7 m tall at load time, making
     statues and skeletons comparable 1:1 in the viewer (users can resize
     statues freely afterwards),
  5. writes a Wavefront OBJ the skeleton viewer can load directly.

Run:  python3 tools/decimate_statues.py
"""
import glob
import json
import os
import time

import numpy as np
import trimesh

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(REPO, 'statues', 'raw')
OUT = os.path.join(REPO, 'statues')
REPORT = os.path.join(OUT, '_conversion_report.json')

TARGET_FACES = 60_000          # triangle budget per statue
MM_HEIGHT_THRESHOLD = 10.0     # extent above this is treated as millimetres
SPAWN_HEIGHT_M = 1.7           # initial statue height in the viewer
CELL_COUNTS = [512, 256, 192, 128, 96, 64, 48, 32, 24, 16, 12, 10, 8, 6, 4]


def read_obj(path):
    """Minimal OBJ reader: vertices and triangulated faces, no material deps."""
    verts, faces = [], []
    with open(path, 'r', encoding='utf-8', errors='ignore') as f:
        for raw in f:
            line = raw.strip()
            if not line or line.startswith('#'):
                continue
            p = line.split()
            if p[0] == 'v' and len(p) >= 4:
                verts.append([float(p[1]), float(p[2]), float(p[3])])
            elif p[0] == 'f':
                ids = []
                for tok in p[1:]:
                    n = tok.split('/')[0]
                    if n:
                        ids.append(int(n))
                if len(ids) >= 3:
                    base = ids[0]
                    for i in range(1, len(ids) - 1):
                        faces.append([base, ids[i], ids[i + 1]])
    if not verts or not faces:
        raise ValueError(f'{path}: no geometry found')
    return np.asarray(verts, dtype=np.float64), np.asarray(faces, dtype=np.int64) - 1


def load_mesh(path):
    ext = os.path.splitext(path)[1].lower()
    if ext == '.obj':
        verts, faces = read_obj(path)
        return trimesh.Trimesh(vertices=verts, faces=faces, process=False)
    data = trimesh.load(path, force='mesh')
    if isinstance(data, trimesh.Scene):
        parts = [m for m in data.geometry.values() if len(m.faces)]
        if not parts:
            raise ValueError(f'{path}: scene contains no geometry')
        data = trimesh.util.concatenate(parts)
    return data


def write_obj(path, name, vertices, faces):
    with open(path, 'w') as f:
        f.write(f'o {name}\n')
        for v in vertices:
            f.write(f'v {v[0]:.6f} {v[1]:.6f} {v[2]:.6f}\n')
        for face in faces:
            f.write(f'f {int(face[0]) + 1} {int(face[1]) + 1} {int(face[2]) + 1}\n')


def decimate(vertices, faces, target_faces):
    """Grid vertex clustering; returns (new_vertices, new_faces).

    Tries finer-to-coarser grids and stops at the first grid that meets the
    triangle budget, keeping as much detail as possible under budget.
    """
    verts = np.asarray(vertices, dtype=np.float64)
    faces = np.asarray(faces, dtype=np.int64)
    lo = verts.min(axis=0)
    hi = verts.max(axis=0)
    extent = hi - lo

    best = None
    for cells in CELL_COUNTS:
        cell = np.maximum(extent / cells, 1e-9)
        keys = np.floor((verts - lo) / cell).astype(np.int64)
        uniq, inverse = np.unique(keys, axis=0, return_inverse=True)
        new_verts = np.zeros((len(uniq), 3), dtype=np.float64)
        counts = np.zeros(len(uniq), dtype=np.float64)
        np.add.at(new_verts, inverse, verts)
        np.add.at(counts, inverse, 1.0)
        new_verts /= counts[:, None]

        f2 = inverse[faces]
        valid = (f2[:, 0] != f2[:, 1]) & (f2[:, 1] != f2[:, 2]) & (f2[:, 0] != f2[:, 2])
        f2 = f2[valid]
        if len(f2) == 0:
            continue
        a = new_verts[f2[:, 0]]; b = new_verts[f2[:, 1]]; c = new_verts[f2[:, 2]]
        area = np.cross(b - a, c - a)
        f2 = f2[(area * area).sum(axis=1) > 1e-18]
        nf = len(f2)
        if best is None or nf < best[0]:
            best = (nf, new_verts, f2)
        if nf <= target_faces:
            break

    if best is None:
        raise ValueError('decimation produced no faces')
    _, nv, nf = best
    return nv, nf


def convert(src, dst, name):
    t0 = time.time()
    mesh = load_mesh(src)
    in_verts, in_faces = len(mesh.vertices), len(mesh.faces)

    verts = np.asarray(mesh.vertices, dtype=np.float64)
    height = float(verts[:, 1].max() - verts[:, 1].min())
    scale = 0.001 if height > MM_HEIGHT_THRESHOLD else 1.0
    if scale != 1.0:
        verts *= scale
        height *= scale

    out_verts, out_faces = decimate(verts, mesh.faces, TARGET_FACES)

    spawn_scale = SPAWN_HEIGHT_M / height if height > 0 else 1.0

    os.makedirs(os.path.dirname(dst), exist_ok=True)
    write_obj(dst, name, out_verts, out_faces)

    size_mb = os.path.getsize(dst) / 1e6
    elapsed = time.time() - t0
    return {
        'source': src,
        'output': dst,
        'name': name,
        'in_verts': int(in_verts),
        'in_faces': int(in_faces),
        'out_verts': int(len(out_verts)),
        'out_faces': int(len(out_faces)),
        'size_mb': round(size_mb, 2),
        'scale_to_metres': scale,
        'height_m': round(height, 4),
        'spawn_scale': round(spawn_scale, 6),
        'seconds': round(elapsed, 1),
    }


def main():
    results = []
    for src in sorted(glob.glob(os.path.join(RAW, '*'))):
        ext = os.path.splitext(src)[1].lower()
        if ext not in ('.obj', '.stl', '.ply'):
            print(f'skip {src}')
            continue
        stem = os.path.splitext(os.path.basename(src))[0]
        dst = os.path.join(OUT, f'{stem}.obj')
        name = stem.replace('_', ' ').title()
        print(f'converting {os.path.basename(src)} -> {dst}', flush=True)
        try:
            results.append(convert(src, dst, name))
        except Exception as exc:
            print(f'  FAILED {src}: {exc}', flush=True)
    with open(REPORT, 'w') as f:
        json.dump(results, f, indent=2)
    print(json.dumps(results, indent=2))


if __name__ == '__main__':
    main()
