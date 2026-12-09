#!/usr/bin/env python3
"""
Convert STL (binary or ASCII) statues to OBJ format using trimesh.

Usage:
    python tools/stl_to_obj.py [statues_dir]

Scans the statues directory for .stl files and converts them to .obj files
alongside the originals.

Each output .obj gets a matching .meta.json sidecar with basic metadata.
"""

import json
import os
import sys
import trimesh


def convert_stl_to_obj(stl_path, obj_path, meta_path):
    """Convert a single STL file to OBJ + sidecar meta.json."""
    mesh = trimesh.load(stl_path)

    if isinstance(mesh, trimesh.Scene):
        meshes = list(mesh.geometry.values())
    else:
        meshes = [mesh]

    if not meshes:
        raise ValueError('No meshes found in STL')

    combined = trimesh.util.concatenate(meshes)

    vertices = combined.vertices
    faces = combined.faces

    if len(vertices) == 0:
        raise ValueError('No vertex data found in STL')

    # Write OBJ
    with open(obj_path, 'w', encoding='utf-8') as f:
        f.write(f'o {os.path.splitext(os.path.basename(obj_path))[0]}\n')
        f.write(f'# Converted from {os.path.basename(stl_path)}\n')
        for v in vertices:
            f.write(f'v {v[0]:.6f} {v[1]:.6f} {v[2]:.6f}\n')
        f.write('\n')
        for face in faces:
            f.write(f'f {face[0]+1} {face[1]+1} {face[2]+1}\n')  # OBJ is 1-indexed

    # Write sidecar meta.json
    meta = {
        'label': os.path.splitext(os.path.basename(stl_path))[0].replace('_', ' ').title(),
        'culture': 'custom',
        'era': 'user upload',
        'gender': 'unknown',
        'description': f'Converted from {os.path.basename(stl_path)}',
        'source': 'STL conversion',
        'sourceUrl': '',
        'height_m': 1.7,
        'spawn_scale': 1.0,
    }
    with open(meta_path, 'w', encoding='utf-8') as f:
        json.dump(meta, f, indent=2)

    return len(vertices), len(faces)


def main():
    # Default to statues/ next to this script's parent (repo root)
    default_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'statues')
    statues_dir = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else default_dir)

    if not os.path.isdir(statues_dir):
        print(f'Error: directory not found: {statues_dir}', file=sys.stderr)
        sys.exit(1)

    stl_files = sorted(
        f for f in os.listdir(statues_dir)
        if f.lower().endswith('.stl')
    )

    if not stl_files:
        print(f'No .stl files found in {statues_dir}/')
        return

    print(f'Found {len(stl_files)} .stl file(s) in {statues_dir}/')
    print()

    for fname in stl_files:
        stl_path = os.path.join(statues_dir, fname)
        base = fname[:-4]  # strip .stl
        obj_path = os.path.join(statues_dir, base + '.obj')
        meta_path = os.path.join(statues_dir, base + '.meta.json')

        print(f'Converting: {fname}')
        try:
            nv, nf = convert_stl_to_obj(stl_path, obj_path, meta_path)
            print(f'  -> {base}.obj  ({nv} vertices, {nf} faces)')
            print(f'  -> {base}.meta.json')
        except Exception as e:
            print(f'  ERROR: {e}')
        print()


if __name__ == '__main__':
    main()
