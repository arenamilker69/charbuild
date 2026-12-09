#!/usr/bin/env python3
"""
Convert GLB (binary glTF 2.0) statues to OBJ format.

Usage:
    python tools/glb_to_obj.py [statues_dir]

Scans the statues directory for .glb files and converts them to .obj files
alongside the originals. Non-Draco GLBs are fully converted. Draco-compressed
GLBs are reported as unsupported (the available Draco decoder only supports
v1.x; many web GLBs use v2.x).

Each output .obj gets a matching .meta.json sidecar with basic metadata.
"""

import json
import os
import struct
import sys


# glTF component type -> struct format character and size
COMPONENT_TYPES = {
    5120: ('b', 1),   # INT8
    5121: ('B', 1),   # UINT8
    5122: ('h', 2),   # INT16
    5123: ('H', 2),   # UINT16
    5125: ('I', 4),   # UINT32
    5126: ('f', 4),   # FLOAT32
}

# glTF type -> number of components
TYPE_COMPONENTS = {
    'SCALAR': 1,
    'VEC2': 2,
    'VEC3': 3,
    'VEC4': 4,
}


def parse_glb(glb_path):
    """Parse a GLB file and return (gltf_json, bin_bytes)."""
    with open(glb_path, 'rb') as f:
        data = f.read()

    # GLB header
    if len(data) < 12:
        raise ValueError('File too small to be a GLB')
    magic = data[0:4]
    if magic != b'glTF':
        raise ValueError(f'Not a GLB file (magic={magic!r})')
    version = struct.unpack_from('<I', data, 4)[0]
    if version != 2:
        raise ValueError(f'Unsupported glTF version: {version}')
    total_length = struct.unpack_from('<I', data, 8)[0]
    if total_length != len(data):
        raise ValueError(f'GLB length mismatch: header={total_length}, file={len(data)}')

    # Walk chunks
    json_text = None
    bin_bytes = None
    offset = 12
    while offset + 8 <= len(data):
        chunk_len = struct.unpack_from('<I', data, offset)[0]
        chunk_type = struct.unpack_from('<I', data, offset + 4)[0]
        start = offset + 8
        end = start + chunk_len
        if end > len(data):
            raise ValueError('GLB chunk extends beyond file')

        if chunk_type == 0x4E4F534A:  # "JSON"
            json_text = data[start:end].decode('utf-8').rstrip('\x00')
        elif chunk_type == 0x004E4942:  # "BIN"
            bin_bytes = data[start:end]

        offset = end
        # 4-byte alignment
        offset = (offset + 3) & ~3

    if json_text is None:
        raise ValueError('GLB has no JSON chunk')

    gltf = json.loads(json_text)
    return gltf, bin_bytes


def get_accessor_data(gltf, bin_bytes, acc_idx):
    """Extract typed array data from a glTF accessor."""
    acc = gltf['accessors'][acc_idx]
    if acc.get('bufferView') is None:
        raise ValueError(f'Accessor {acc_idx} has no bufferView (may be Draco-compressed)')

    view = gltf['bufferViews'][acc['bufferView']]
    byte_offset = (view.get('byteOffset', 0)) + (acc.get('byteOffset', 0))

    comp_fmt, comp_size = COMPONENT_TYPES[acc['componentType']]
    comp_count = TYPE_COMPONENTS[acc['type']]
    count = acc['count']

    if bin_bytes is None:
        raise ValueError(f'Accessor {acc_idx} references bufferView but no BIN chunk exists')

    start = byte_offset
    end = start + count * comp_count * comp_size
    if end > len(bin_bytes):
        raise ValueError(f'Accessor {acc_idx} data extends beyond BIN chunk')

    raw = bin_bytes[start:end]
    fmt = f'<{count * comp_count}{comp_fmt}'
    values = struct.unpack(fmt, raw)
    return values, comp_count


def convert_glb_to_obj(glb_path, obj_path, meta_path):
    """Convert a single GLB file to OBJ + sidecar meta.json."""
    gltf, bin_bytes = parse_glb(glb_path)

    mesh_name = 'GLB Statue'
    all_vertices = []
    all_faces = []
    vertex_offset = 0

    meshes = gltf.get('meshes', [])
    if not meshes:
        raise ValueError('GLB has no meshes')

    for mi, mesh in enumerate(meshes):
        if mesh.get('name'):
            mesh_name = mesh['name']

        for prim in mesh.get('primitives', []):
            # Check for Draco compression
            extensions = prim.get('extensions', {})
            draco = extensions.get('EXT_mesh_gltf_draco') or extensions.get('KHR_draco_mesh_compression')
            if draco:
                raise ValueError(
                    f'Mesh {mi} uses Draco mesh compression. '
                    f'The available Draco decoder (v1.x) does not support Draco v2.x files. '
                    f'Convert this GLB to OBJ using Blender or an online converter instead.'
                )

            # POSITION attribute
            attrs = prim.get('attributes', {})
            pos_acc_idx = attrs.get('POSITION')
            if pos_acc_idx is None:
                continue  # skip primitives without position data

            pos_values, pos_comp = get_accessor_data(gltf, bin_bytes, pos_acc_idx)
            if pos_comp < 3:
                raise ValueError(f'POSITION accessor has {pos_comp} components, expected >= 3')

            # Vertex positions
            num_points = len(pos_values) // pos_comp
            for i in range(num_points):
                x = pos_values[i * pos_comp]
                y = pos_values[i * pos_comp + 1]
                z = pos_values[i * pos_comp + 2]
                all_vertices.append((x, y, z))

            # Face indices
            indices_acc_idx = prim.get('indices')
            if indices_acc_idx is not None:
                idx_values, idx_comp = get_accessor_data(gltf, bin_bytes, indices_acc_idx)
                if idx_comp != 1:
                    raise ValueError(f'Index accessor has {idx_comp} components, expected 1')
                num_faces = len(idx_values) // 3
                for i in range(num_faces):
                    i0 = idx_values[i * 3] + vertex_offset
                    i1 = idx_values[i * 3 + 1] + vertex_offset
                    i2 = idx_values[i * 3 + 2] + vertex_offset
                    all_faces.append((i0 + 1, i1 + 1, i2 + 1))  # OBJ is 1-indexed
            else:
                # Unindexed: every 3 vertices form a triangle
                num_faces = num_points // 3
                for i in range(num_faces):
                    i0 = i * 3 + vertex_offset
                    i1 = i * 3 + 1 + vertex_offset
                    i2 = i * 3 + 2 + vertex_offset
                    all_faces.append((i0 + 1, i1 + 1, i2 + 1))

            vertex_offset += num_points

    if not all_vertices:
        raise ValueError('No vertex data found in GLB')

    # Write OBJ
    with open(obj_path, 'w', encoding='utf-8') as f:
        f.write(f'o {os.path.splitext(os.path.basename(obj_path))[0]}\n')
        f.write(f'# Converted from {os.path.basename(glb_path)}\n')
        for v in all_vertices:
            f.write(f'v {v[0]} {v[1]} {v[2]}\n')
        f.write('\n')
        for face in all_faces:
            f.write(f'f {face[0]} {face[1]} {face[2]}\n')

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

    return len(all_vertices), len(all_faces)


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
        except ValueError as e:
            print(f'  SKIPPED: {e}')
        except Exception as e:
            print(f'  ERROR: {e}')
        print()


if __name__ == '__main__':
    main()
