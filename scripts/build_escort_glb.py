#!/usr/bin/env python3
"""
Blender 5.3 高精度硬表面前掠翼护卫舰 (escort_hero.glb) 自动化建模脚本
导出标准 glTF Y-up (-Z 舰首、+Y 舰桥、+Z 四联引擎)，根节点命名为 THE_EMPIRE_SHIP_ROOT
"""
import math
import os
import bpy
import bmesh
from mathutils import Vector, Matrix

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_FRONTEND = os.path.join(ROOT, "frontend", "models", "escort_hero.glb")
OUT_PUBLIC = os.path.join(ROOT, "public", "models", "escort_hero.glb")


def make_mat(name, color, metallic=0.88, roughness=0.28, emission=None, em_str=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = color
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = emission
        bsdf.inputs["Emission Strength"].default_value = em_str
    return m


def add_part(bm, center, size, rot_deg=(0, 0, 0), bevel=0.02, taper_y=1.0):
    sub = bmesh.new()
    bmesh.ops.create_cube(sub, size=1.0)
    sx, sy, sz = size
    rot = Matrix.Identity(4)
    rot = Matrix.Rotation(math.radians(rot_deg[2]), 4, 'Z') @ Matrix.Rotation(math.radians(rot_deg[1]), 4, 'Y') @ Matrix.Rotation(math.radians(rot_deg[0]), 4, 'X')
    for v in sub.verts:
        x, y, z = v.co.x * sx, v.co.y * sy, v.co.z * sz
        if y > 0:  # Blender +Y = Forward (-Z in glTF Y-up!)
            x *= taper_y
            z *= (0.45 + 0.55 * taper_y)
        v.co = (rot @ Vector((x, y, z))) + Vector(center)
    if bevel > 0:
        bmesh.ops.bevel(sub, geom=list(sub.edges), offset=bevel, segments=2, affect='EDGES', clamp_overlap=True)
    vmap = {v: bm.verts.new(v.co) for v in sub.verts}
    for f in sub.faces:
        try:
            bm.faces.new([vmap[v] for v in f.verts])
        except ValueError:
            pass
    sub.free()


def add_cyl(bm, center, r1, r2, depth, segs=20, axis='Y'):
    sub = bmesh.new()
    bmesh.ops.create_cone(sub, cap_ends=True, cap_tris=False, segments=segs, radius1=r1, radius2=r2, depth=depth)
    rot = Matrix.Rotation(math.pi * 0.5, 4, 'X') if axis == 'Y' else Matrix.Identity(4)
    for v in sub.verts:
        v.co = (rot @ v.co) + Vector(center)
    vmap = {v: bm.verts.new(v.co) for v in sub.verts}
    for f in sub.faces:
        try:
            bm.faces.new([vmap[v] for v in f.verts])
        except ValueError:
            pass
    sub.free()


def bm_to_obj(bm, name, mat, parent):
    me = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    obj.parent = parent
    return obj


def build_escort():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    root = bpy.data.objects.new("THE_EMPIRE_SHIP_ROOT", None)
    bpy.context.collection.objects.link(root)

    mat_dark = make_mat("hull_dark_metal", (0.10, 0.13, 0.18, 1.0), metallic=0.88, roughness=0.30)
    mat_trim = make_mat("hull_trim",       (0.28, 0.35, 0.45, 1.0), metallic=0.86, roughness=0.24)
    mat_win  = make_mat("windows_emissive",(0.16, 0.32, 0.48, 1.0), metallic=0.10, roughness=0.15,
                        emission=(0.65, 0.90, 1.0, 1.0), em_str=1.9)
    mat_eng  = make_mat("engine_core",     (0.08, 0.24, 0.42, 1.0), metallic=0.05, roughness=0.10,
                        emission=(0.24, 0.78, 1.0, 1.0), em_str=3.6)

    bm_dark, bm_trim, bm_win, bm_eng = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()

    # Blender +Y = Forward (-Z in glTF), +Z = Up (+Y in glTF), -Y = Stern (+Z in glTF)
    # 1. Slender interceptor fuselage & needle prow
    add_part(bm_dark, (0,  0.10, 0.00), (0.72, 3.60, 0.34), bevel=0.03, taper_y=0.28)
    add_part(bm_trim, (0,  0.55, 0.16), (0.42, 2.25, 0.14), bevel=0.02, taper_y=0.22)
    # Twin forward sensor lance blades
    for s in (-1, 1):
        add_part(bm_dark, (s * 0.24, 1.95, -0.02), (0.11, 1.45, 0.12), bevel=0.015, taper_y=0.18)
        add_part(bm_trim, (s * 0.24, 1.85,  0.06), (0.06, 1.15, 0.05), bevel=0.01, taper_y=0.25)

    # 2. Dramatic forward-swept twin armor wings (EVE Vanguard Frigate signature)
    for s in (-1, 1):
        add_part(bm_dark, (s * 1.15,  0.05, -0.02), (1.75, 0.92, 0.14), rot_deg=(0, s * -6, s * -24), bevel=0.02, taper_y=0.65)
        add_part(bm_trim, (s * 1.28,  0.22,  0.06), (1.42, 0.34, 0.06), rot_deg=(0, s * -6, s * -24), bevel=0.015, taper_y=0.72)
        # Wingtip railgun pods
        add_part(bm_dark, (s * 1.95,  0.52, -0.05), (0.18, 1.25, 0.16), bevel=0.02, taper_y=0.45)
        add_cyl(bm_trim,  (s * 1.95,  1.25, -0.05), 0.035, 0.025, 0.65, segs=12, axis='Y')
        # Secondary rear stabilizers
        add_part(bm_dark, (s * 0.85, -1.25,  0.14), (0.95, 0.52, 0.08), rot_deg=(0, s * 16, s * 18), bevel=0.015, taper_y=0.7)

    # 3. Sleek armored cockpit canopy & dorsal fin
    add_part(bm_dark, (0, -0.35, 0.26), (0.38, 1.15, 0.22), bevel=0.025, taper_y=0.42)
    add_part(bm_win,  (0,  0.12, 0.30), (0.28, 0.44, 0.09), bevel=0.01, taper_y=0.55)
    add_part(bm_trim, (0, -1.05, 0.42), (0.08, 0.72, 0.34), bevel=0.012, taper_y=0.55)

    # 4. Recessed quad ion thruster nacelles aligned at stern (-Y ≈ -1.95 -> glTF +Z ≈ +1.95)
    for ex, ez in ((-0.44, 0.08), (0.44, 0.08), (-0.44, -0.14), (0.44, -0.14)):
        add_cyl(bm_dark, (ex, -1.65, ez), 0.22, 0.19, 0.72, segs=18, axis='Y')
        add_cyl(bm_trim, (ex, -1.98, ez), 0.20, 0.17, 0.12, segs=18, axis='Y')
        add_cyl(bm_eng,  (ex, -2.02, ez), 0.14, 0.14, 0.08, segs=16, axis='Y')

    # Micro viewport strips along fuselage flanks
    for s in (-1, 1):
        for k in range(5):
            add_part(bm_win, (s * 0.34, -0.6 + k * 0.32, 0.05), (0.04, 0.12, 0.04), bevel=0.0)

    bm_to_obj(bm_dark, "EscortHullDark", mat_dark, root)
    bm_to_obj(bm_trim, "EscortHullTrim", mat_trim, root)
    bm_to_obj(bm_win,  "EscortWindows",  mat_win,  root)
    bm_to_obj(bm_eng,  "EscortEngines",  mat_eng,  root)

    for out_path in (OUT_FRONTEND, OUT_PUBLIC):
        os.makedirs(os.path.dirname(out_path), exist_ok=True)
        bpy.ops.export_scene.gltf(
            filepath=out_path,
            export_format="GLB",
            export_yup=True,
            export_apply=True,
            export_texcoords=True,
            export_normals=True,
            export_materials="EXPORT",
        )
        print(f"[OK] Exported escort_hero.glb -> {out_path} ({os.path.getsize(out_path):,} bytes)")


if __name__ == "__main__":
    build_escort()
