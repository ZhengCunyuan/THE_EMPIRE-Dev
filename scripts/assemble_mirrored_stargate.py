"""
将 Tripo3D 生成的「原版模板左翼星门」(stargate_left_wing_raw.glb) 减面、定向并严格镜像对称装配为
完整的双钳工业星门巨构 (stargate_hero.glb)，1:1 忠实还原原版 stargate_clean_bg.jpg 的经典轮廓与比例。
"""

import argparse
import math
import os
import sys
import bpy
from mathutils import Vector


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def get_mesh_objects():
    return [obj for obj in bpy.context.scene.objects if obj.type == 'MESH']


def count_tris(meshes):
    total = 0
    for obj in meshes:
        mesh = obj.data
        mesh.calc_loop_triangles()
        total += len(mesh.loop_triangles)
    return total


def calibrate_industrial_steel(mat):
    if not mat or not mat.node_tree:
        return
    nt = mat.node_tree
    bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if not bsdf:
        return

    base_inp = bsdf.inputs.get('Base Color')
    if base_inp and base_inp.is_linked:
        link = base_inp.links[0]
        from_sock = link.from_socket
        nt.links.remove(link)

        hsv = nt.nodes.new('ShaderNodeHueSaturation')
        hsv.inputs['Saturation'].default_value = 0.85
        hsv.inputs['Value'].default_value = 0.78
        nt.links.new(from_sock, hsv.inputs['Color'])

        mix = nt.nodes.new('ShaderNodeMix')
        mix.data_type = 'RGBA'
        mix.blend_type = 'MULTIPLY'
        mix.inputs['Factor'].default_value = 0.30
        mix.inputs[7].default_value = (0.72, 0.78, 0.90, 1.0)
        nt.links.new(hsv.outputs['Color'], mix.inputs[6])
        nt.links.new(mix.outputs[2], base_inp)
    elif base_inp:
        c = base_inp.default_value
        base_inp.default_value = (c[0] * 0.65, c[1] * 0.68, c[2] * 0.76, 1.0)

    rough = bsdf.inputs.get('Roughness')
    if rough and not rough.is_linked:
        rough.default_value = max(0.55, float(rough.default_value))
    metal = bsdf.inputs.get('Metallic')
    if metal and not metal.is_linked:
        metal.default_value = min(0.70, max(0.45, float(metal.default_value)))


def main():
    argv = sys.argv
    argv = argv[argv.index("--") + 1:] if "--" in argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True)
    parser.add_argument("--out-public", required=True)
    parser.add_argument("--out-frontend", required=True)
    parser.add_argument("--max-wing-tris", type=int, default=16000)
    parser.add_argument("--wing-width", type=float, default=7.2)
    parser.add_argument("--center-gap", type=float, default=4.8)
    args = parser.parse_args(argv)

    clear_scene()
    print(f"[Blender-Stargate] 导入原版左翼星门: {args.input}")
    bpy.ops.import_scene.gltf(filepath=args.input)

    meshes = get_mesh_objects()
    if not meshes:
        raise RuntimeError("未找到网格对象")

    # 1. 合并左翼为单一 Mesh 并应用变换
    bpy.ops.object.select_all(action='DESELECT')
    for obj in meshes:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    left_wing = bpy.context.view_layer.objects.active
    left_wing.name = "Stargate_Wing_Left"
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # 2. 减面至目标上限
    orig_tris = count_tris([left_wing])
    print(f"[Blender-Stargate] 左翼原始面数: {orig_tris:,} (单翼上限: {args.max_wing_tris:,})")
    if orig_tris > args.max_wing_tris:
        ratio = max(0.03, (args.max_wing_tris / float(orig_tris)) * 0.94)
        mod = left_wing.modifiers.new(name="DecimateWing", type='DECIMATE')
        mod.decimate_type = 'COLLAPSE'
        mod.ratio = ratio
        bpy.ops.object.modifier_apply(modifier=mod.name)
    print(f"[Blender-Stargate] 左翼减面后: {count_tris([left_wing]):,} 三角面")

    # 3. 检查包围盒并归中（Blender 中 Z 为上下高度，X/Y 为水平平面）
    deps = bpy.context.evaluated_depsgraph_get()
    pts = [left_wing.matrix_world @ Vector(c) for c in left_wing.bound_box]
    min_v = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    max_v = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    size = max_v - min_v
    print(f"[Blender-Stargate] 左翼原始包围盒 (X,Y,Z) = ({size.x:.3f}, {size.y:.3f}, {size.z:.3f})")

    # 如果 Y 明显宽于 X，先旋转 90° 让翼展沿 X 轴
    if size.y > size.x * 1.15:
        left_wing.rotation_euler.z += math.radians(90.0)
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)

    # 经四向正视图 (0/90/180/270°) 精确验证：270° 才是原版方形隧道左翼的 1:1 正视图（C 形方形钳口精准朝内 +X，水平臂朝外 -X）！
    left_wing.rotation_mode = 'XYZ'
    left_wing.rotation_euler = (0.0, 0.0, math.radians(270.0))
    bpy.ops.object.select_all(action='DESELECT')
    left_wing.select_set(True)
    bpy.context.view_layer.objects.active = left_wing
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)

    pts = [left_wing.matrix_world @ Vector(c) for c in left_wing.bound_box]
    min_v = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    max_v = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    size = max_v - min_v
    print(f"[Blender-Stargate] 最终定向包围盒 (X,Y,Z) = ({size.x:.3f}, {size.y:.3f}, {size.z:.3f})")

    # 将左翼缩放到目标翼宽 wing_width
    scale_f = args.wing_width / max(0.001, size.x)
    left_wing.scale = (scale_f, scale_f, scale_f)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)

    # 重新测量，把左翼最右端（星门内钳口端）精准摆放到 x = -center_gap / 2
    pts = [left_wing.matrix_world @ Vector(c) for c in left_wing.bound_box]
    min_v = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    max_v = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    center_yz = Vector((0.0, (min_v.y + max_v.y) * 0.5, (min_v.z + max_v.z) * 0.5))
    shift_x = -args.center_gap * 0.5 - max_v.x
    left_wing.location = Vector((shift_x, -center_yz.y, -center_yz.z))
    bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)

    # 4. 校准哑光暗黑工业钢材质
    for mat in left_wing.data.materials:
        calibrate_industrial_steel(mat)

    # 5. 严格沿 X=0 镜像复制出右翼，并对左右双翼统一重算外法线（彻底杜绝镜像发亮/反面渲染）
    right_wing = left_wing.copy()
    right_wing.data = left_wing.data.copy()
    right_wing.name = "Stargate_Wing_Right"
    bpy.context.collection.objects.link(right_wing)
    right_wing.scale = (-1.0, 1.0, 1.0)
    bpy.ops.object.select_all(action='DESELECT')
    right_wing.select_set(True)
    bpy.context.view_layer.objects.active = right_wing
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)

    for wing_obj in [left_wing, right_wing]:
        bpy.ops.object.select_all(action='DESELECT')
        wing_obj.select_set(True)
        bpy.context.view_layer.objects.active = wing_obj
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.mesh.normals_make_consistent(inside=False)
        bpy.ops.object.mode_set(mode='OBJECT')

    total_tris = count_tris([left_wing, right_wing])
    print(f"[Blender-Stargate] 双翼镜像装配完成！总面数: {total_tris:,} 三角面")

    for out_path in [args.out_public, args.out_frontend]:
        os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
        bpy.ops.export_scene.gltf(
            filepath=out_path,
            export_format='GLB',
            use_selection=False,
            export_apply=True,
            export_materials='EXPORT',
            export_texcoords=True,
            export_normals=True,
        )
        print(f"[Blender-Stargate] 已导出对称真 3D 星门: {out_path} ({os.path.getsize(out_path):,} bytes)")


if __name__ == "__main__":
    main()
