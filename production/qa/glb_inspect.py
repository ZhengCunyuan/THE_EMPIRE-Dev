#!/usr/bin/env python3
# Pure-python GLB (glTF 2.0 binary) inspector. No third-party parsers.
# Reads header + JSON chunk + BIN chunk, then reports scene/mesh/material/
# animation counts, vertex/triangle budgets and POSITION bounds.
import json, struct, sys, os

GLB_MAGIC = 0x46546C67          # 'glTF'
CHUNK_JSON = 0x4E4F534A         # 'JSON'
CHUNK_BIN  = 0x004E4942         # 'BIN\0'

COMPONENT_SIZES = {5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4}
COMPONENT_NAMES = {5120: 'int8', 5121: 'uint8', 5122: 'int16', 5123: 'uint16',
                   5125: 'uint32', 5126: 'float32'}
TYPE_COMPONENTS = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16, 'MAT2': 4, 'MAT3': 9}
PRIMITIVE_MODES = {0: 'POINTS', 1: 'LINES', 2: 'LINE_LOOP', 3: 'LINE_STRIP',
                   4: 'TRIANGLES', 5: 'TRIANGLE_STRIP', 6: 'TRIANGLE_FAN'}

def parse_glb(path):
    with open(path, 'rb') as f:
        data = f.read()
    if len(data) < 12:
        raise ValueError('file too small')
    magic, version, length = struct.unpack_from('<III', data, 0)
    if magic != GLB_MAGIC:
        raise ValueError('not a GLB (bad magic %#x)' % magic)
    if length != len(data):
        raise ValueError('declared length %d != actual %d' % (length, len(data)))
    off = 12
    json_bytes = None
    bin_bytes = None
    chunks = []
    while off + 8 <= len(data):
        clen, ctype = struct.unpack_from('<II', data, off)
        off += 8
        if off + clen > len(data):
            raise ValueError('chunk overruns file')
        body = data[off:off + clen]
        chunks.append({'type': hex(ctype), 'length': clen})
        if ctype == CHUNK_JSON:
            json_bytes = body
        elif ctype == CHUNK_BIN:
            bin_bytes = body
        off += clen
    if json_bytes is None:
        raise ValueError('missing JSON chunk')
    gltf = json.loads(json_bytes.decode('utf-8'))
    return gltf, bin_bytes, {'magic': hex(magic), 'version': version,
                             'length': length, 'chunks': chunks}

def accessor_bounds(gltf, bin_bytes, idx):
    acc = gltf['accessors'][idx]
    if 'min' in acc and 'max' in acc:
        return list(acc['min']), list(acc['max'])
    if acc.get('type') != 'VEC3' or 'bufferView' not in acc:
        return None, None
    comp = acc.get('componentType', 5126)
    csize = COMPONENT_SIZES.get(comp)
    if csize is None:
        return None, None
    bv = gltf['bufferViews'][acc['bufferView']]
    stride = bv.get('byteStride', csize * 3)
    base = bv.get('byteOffset', 0) + acc.get('byteOffset', 0)
    count = acc.get('count', 0)
    fmt = {5120: 'b', 5121: 'B', 5122: 'h', 5123: 'H', 5125: 'I', 5126: 'f'}[comp]
    mn = [None, None, None]
    mx = [None, None, None]
    for i in range(count):
        off = base + i * stride
        for k in range(3):
            v = struct.unpack_from('<' + fmt, bin_bytes, off + k * csize)[0]
            if mn[k] is None or v < mn[k]:
                mn[k] = v
            if mx[k] is None or v > mx[k]:
                mx[k] = v
    return mn, mx

def summarize(gltf, bin_bytes):
    s = {}
    s['gltf_version'] = gltf.get('asset', {}).get('version')
    s['generator'] = gltf.get('asset', {}).get('generator')
    s['extensions_used'] = gltf.get('extensionsUsed', [])
    s['extensions_required'] = gltf.get('extensionsRequired', [])
    s['scene_count'] = len(gltf.get('scenes', []))
    s['default_scene'] = gltf.get('scene')
    s['node_count'] = len(gltf.get('nodes', []))
    s['mesh_count'] = len(gltf.get('meshes', []))
    s['material_count'] = len(gltf.get('materials', []))
    s['texture_count'] = len(gltf.get('textures', []))
    s['image_count'] = len(gltf.get('images', []))
    s['accessor_count'] = len(gltf.get('accessors', []))
    s['bufferView_count'] = len(gltf.get('bufferViews', []))
    s['buffer_count'] = len(gltf.get('buffers', []))
    s['animation_count'] = len(gltf.get('animations', []))
    s['skin_count'] = len(gltf.get('skins', []))
    s['camera_count'] = len(gltf.get('cameras', []))
    s['light_count'] = sum(1 for n in gltf.get('nodes', []) if 'extensions' in n and 'KHR_lights_punctual' in n.get('extensions', {}))

    anims = []
    for a in gltf.get('animations', []):
        anims.append({'name': a.get('name'), 'channels': len(a.get('channels', [])),
                      'samplers': len(a.get('samplers', []))})
    s['animations_detail'] = anims

    mats = []
    for m in gltf.get('materials', []):
        pbr = m.get('pbrMetallicRoughness', {})
        mats.append({'name': m.get('name'),
                     'baseColorFactor': pbr.get('baseColorFactor'),
                     'metallicFactor': pbr.get('metallicFactor'),
                     'roughnessFactor': pbr.get('roughnessFactor'),
                     'alphaMode': m.get('alphaMode', 'OPAQUE'),
                     'doubleSided': m.get('doubleSided', False),
                     'emissiveFactor': m.get('emissiveFactor')})
    s['materials_detail'] = mats

    total_verts = total_tris = 0
    mesh_detail = []
    for mi, mesh in enumerate(gltf.get('meshes', [])):
        mv = mt = 0
        prims = []
        for pi, prim in enumerate(mesh.get('primitives', [])):
            pv = pt = 0
            mode = prim.get('mode', 4)
            if 'attributes' in prim and 'POSITION' in prim['attributes']:
                acc = gltf['accessors'][prim['attributes']['POSITION']]
                pv = acc.get('count', 0)
            if 'indices' in prim:
                iacc = gltf['accessors'][prim['indices']]
                ic = iacc.get('count', 0)
                if mode == 4:
                    pt = ic // 3
                elif mode == 5:
                    pt = max(0, ic - 2)
                elif mode == 6:
                    pt = max(0, ic - 2)
            else:
                if mode == 4:
                    pt = pv // 3
            mn, mx = None, None
            if 'attributes' in prim and 'POSITION' in prim['attributes']:
                mn, mx = accessor_bounds(gltf, bin_bytes, prim['attributes']['POSITION'])
            prims.append({'primitive': pi, 'mode': PRIMITIVE_MODES.get(mode, mode),
                          'vertices': pv, 'triangles': pt,
                          'material': prim.get('material'), 'min': mn, 'max': mx})
            mv += pv
            mt += pt
        total_verts += mv
        total_tris += mt
        mesh_detail.append({'mesh': mi, 'name': mesh.get('name'), 'primitive_count': len(mesh.get('primitives', [])),
                            'vertices': mv, 'triangles': mt, 'primitives': prims})
    s['total_vertices'] = total_verts
    s['total_triangles'] = total_tris
    s['meshes_detail'] = mesh_detail
    return s

def main(paths):
    out = {}
    for path in paths:
        try:
            gltf, bin_bytes, header = parse_glb(path)
            summ = summarize(gltf, bin_bytes)
            summ['header'] = header
            summ['file_size'] = os.path.getsize(path)
            summ['has_bin'] = bin_bytes is not None
            summ['bin_size'] = len(bin_bytes) if bin_bytes is not None else 0
            out[path] = {'ok': True, **summ}
        except Exception as e:
            out[path] = {'ok': False, 'error': '%s: %s' % (type(e).__name__, e)}
    return out

if __name__ == '__main__':
    args = sys.argv[1:]
    out_path = None
    if '--out' in args:
        i = args.index('--out')
        out_path = args[i + 1]
        args = args[:i] + args[i + 2:]
    result = main(args)
    text = json.dumps(result, indent=2, ensure_ascii=False)
    if out_path:
        with open(out_path, 'w', encoding='utf-8', newline='\n') as f:
            f.write(text)
    else:
        print(text)
