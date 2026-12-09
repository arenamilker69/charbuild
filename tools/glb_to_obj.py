#!/usr/bin/env python3
"""
Convert GLB (binary glTF 2.0) statues to OBJ format using trimesh + DracoPy.

Usage:
    python tools/glb_to_obj.py [statues_dir]

Scans the statues directory for .glb files and converts them to .obj files
alongside the originals. Handles both regular and Draco-compressed GLBs
(v1.x and v2.x) via trimesh + DracoPy.

Each output .obj gets a matching .meta.json sidecar with basic metadata.
"""

import DracoPy
import json
import os
import sys
import trimesh


def convert_glb_to_obj(glb_path, obj_path, meta_path):
    """Convert a single GLB file to OBJ + sidecar meta.json."""
    # Load the GLB with trimesh (handles Draco compression via DracoPy)
    scene = trimesh.load(glb_path)

    # trimesh.load may return a Scene or a single Mesh
    if isinstance(scene, trimesh.Scene):
        meshes = list(scene.geometry.values())
    else:
        meshes = [scene]

    if not meshes:
        raise ValueError('No meshes found in GLB')

    # Merge all meshes into one
    combined = trimesh.util.concatenate(meshes)

    vertices = combined.vertices
    faces = combined.faces

    if len(vertices) == 0:
        raise ValueError('No vertex data found in GLB')

    # Write OBJ
    with open(obj_path, 'w', encoding='utf-8') as f:
        f.write(f'o {os.path.splitext(os.path.basename(obj_path))[0]}\n')
        f.write(f'# Converted from {os.path.basename(glb_path)}\n')
        for v in vertices:
            f.write(f'v {v[0]:.6f} {v[1]:.6f} {v[2]:.6f}\n')
        f.write('\n')
        for face in faces:
            f.write(f'f {face[0]+1} {face[1]+1} {face[2]+1}\n')  # OBJ is 1-indexed

    # Write sidecar meta.json
    meta = {
        'label': os.path.splitext(os.path.basename(glb_path))[0].replace('_', ' ').title(),
        'culture': 'custom',
        'era': 'user upload',
        'gender': 'unknown',
        'description': f'Converted from {os.path.basename(glb_path)}',
        'source': 'GLB conversion',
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

    glb_files = sorted(
        f for f in os.listdir(statues_dir)
        if f.lower().endswith('.glb')
    )

    if not glb_files:
        print(f'No .glb files found in {statues_dir}/')
        return

    print(f'Found {len(glb_files)} .glb file(s) in {statues_dir}/')
    print()

    for fname in glb_files:
        glb_path = os.path.join(statues_dir, fname)
        base = fname[:-4]  # strip .glb
        obj_path = os.path.join(statues_dir, base + '.obj')
        meta_path = os.path.join(statues_dir, base + '.meta.json')

        print(f'Converting: {fname}')
        try:
            nv, nf = convert_glb_to_obj(glb_path, obj_path, meta_path)
            print(f'  -> {base}.obj  ({nv} vertices, {nf} faces)')
            print(f'  -> {base}.meta.json')
        except Exception as e:
            print(f'  ERROR: {e}')
        print()


if __name__ == '__main__':
    main()
