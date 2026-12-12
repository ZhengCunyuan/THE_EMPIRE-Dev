#!/usr/bin/env python3
"""
《帝国余烬：暗林法则》Blender 自动化 3D 飞船后处理脚本
兼容：
  1. 命令行无头调用（由 scripts/gen_3d_ship.py 自动触发）：
     blender --background --python scripts/optimize_3d_ship_blender.py -- --input raw.glb --out-public public/models/flagship_hero.glb --out-frontend frontend/models/flagship_hero.glb --max-tris 25000
  2. blender-mcp 实时会话调用：import optimize_3d_ship_blender; optimize_ship_glb(...)

处理流程：
  - 减面优化（旗舰 <= 25,000 三角面 / 护卫舰 <= 8,000 三角面，保留 UV 与贴图）
  - 几何原点居中到包围盒中心
  - 舰体最长水平轴对齐至舰首 -Z 方向（Blender 中 +Y 朝前 -> 导出 glTF Y-up 自动映射为 -Z 舰首、+Y 舰桥）
  - 归一化舰体尺寸以无缝匹配 Three.js 开场与战场比例
  - 材质暗黑星门 PBR 校准（压暗过亮 AI 贴图 Value 0.62，增强硬表面金属度与清晰粗糙度）
"""

import argparse
import math
import os
import sys
import bpy
from mathutils import Vector


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def count_tris(mesh_objs) -> int:
    total = 0
    depsgraph = bpy.context.evaluated_depsgraph_get()
    for obj in mesh_objs:
        eval_obj = obj.evaluated_get(depsgraph)
        me = eval_obj.to_mesh()
        me.calc_loop_triangles()
        total += len(me.loop_triangles)
        eval_obj.to_mesh_clear()
    return total


def calibrate_material_for_dark_stargate(mat):
    """在 Principled BSDF 的 Base Color 前插入 HSV 降亮节点，并校准金属度/粗糙度匹配暗黑星门"""
    if not mat or not mat.use_nodes or not mat.node_tree:
        return
    nt = mat.node_tree
    bsdf = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if not bsdf:
        return

    base_input = bsdf.inputs.get("Base Color")
    if base_input:
        if base_input.is_linked:
            src_socket = base_input.links[0].from_socket
            nt.links.remove(base_input.links[0])
            hsv = nt.nodes.new("ShaderNodeHueSaturation")
            hsv.inputs["Hue"].default_value = 0.5
            hsv.inputs["Saturation"].default_value = 0.88
            hsv.inputs["Value"].default_value = 0.62  # 压暗过亮 AI 贴图，融入暗黑星门
            nt.links.new(src_socket, hsv.inputs["Color"])
            nt.links.new(hsv.outputs["Color"], base_input)
        else:
            r, g, b, a = base_input.default_value
            base_input.default_value = (r * 0.58, g * 0.60, b * 0.66, a)

    metal_in = bsdf.inputs.get("Metallic")
    if metal_in and not metal_in.is_linked:
        metal_in.default_value = max(0.75, float(metal_in.default_value))

    rough_in = bsdf.inputs.get("Roughness")
    if rough_in and not rough_in.is_linked:
        rough_in.default_value = min(0.42, max(0.24, float(rough_in.default_value)))


def optimize_ship_glb(
    input_glb: str,
    out_public: str,
    out_frontend: str = "",
    max_tris: int = 25000,
    target_length: float = 4.6,
    yaw_deg: float = 0.0,
    no_auto_yaw: bool = False,
):
    clear_scene()
    print(f"[Blender] 导入原始模型: {input_glb}")
    bpy.ops.import_scene.gltf(filepath=input_glb)

    mesh_objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    if not mesh_objs:
        raise RuntimeError("导入的 GLB 中不包含任何 Mesh 对象")

    # 1. 解除父级并保留世界变换，统一合并或批量处理
    bpy.ops.object.select_all(action="DESELECT")
    for o in mesh_objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = mesh_objs[0]
    bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # 2. 计算当前总三角面数并按预算减面
    before_tris = count_tris(mesh_objs)
    print(f"[Blender] 原始总三角面数: {before_tris:,} (目标上限: {max_tris:,})")
    if before_tris > max_tris and before_tris > 0:
        ratio = max(0.05, min(0.98, (max_tris * 0.96) / float(before_tris)))
        for o in mesh_objs:
            bpy.ops.object.select_all(action="DESELECT")
            o.select_set(True)
            bpy.context.view_layer.objects.active = o
            mod = o.modifiers.new(name="EmpireDecimate", type="DECIMATE")
            mod.decimate_type = "COLLAPSE"
            mod.ratio = ratio
            mod.use_collapse_triangulate = True
            bpy.ops.object.modifier_apply(modifier=mod.name)
        after_tris = count_tris(mesh_objs)
        print(f"[Blender] 减面完成: {before_tris:,} -> {after_tris:,} 三角面 (ratio={ratio:.3f})")

    # 3. 合并到统一父级节点 THE_EMPIRE_SHIP_ROOT（供前端识别为标准 glTF -Z 舰首坐标系）
    root = bpy.data.objects.new("THE_EMPIRE_SHIP_ROOT", None)
    bpy.context.collection.objects.link(root)

    # 计算整体包围盒
    min_v = Vector((1e9, 1e9, 1e9))
    max_v = Vector((-1e9, -1e9, -1e9))
    for o in mesh_objs:
        for corner in o.bound_box:
            wc = o.matrix_world @ Vector(corner)
            min_v.x = min(min_v.x, wc.x)
            min_v.y = min(min_v.y, wc.y)
            min_v.z = min(min_v.z, wc.z)
            max_v.x = max(max_v.x, wc.x)
            max_v.y = max(max_v.y, wc.y)
            max_v.z = max(max_v.z, wc.z)

    center = (min_v + max_v) * 0.5
    dims = max_v - min_v
    print(f"[Blender] 包围盒尺寸 (X,Y,Z) = ({dims.x:.3f}, {dims.y:.3f}, {dims.z:.3f})")

    # 原点居中：将所有网格平移至世界原点 (0, 0, 0)
    for o in mesh_objs:
        o.location -= center
        o.parent = root

    # 4. 舰首对齐 -Z（若传 --no-auto-yaw 则保持原始朝向，适用于对称正对镜头的星门巨构）
    auto_yaw = 0.0 if no_auto_yaw else (90.0 if dims.x > dims.y * 1.15 else 0.0)
    total_yaw_rad = math.radians(auto_yaw + yaw_deg)
    root.rotation_euler = (0.0, 0.0, total_yaw_rad)

    # 归一化舰体长度到 target_length（约 4.6 单位，匹配 Three.js 开场黄金构图）
    longest = max(dims.x, dims.y, dims.z, 1e-4)
    scale_factor = target_length / longest
    root.scale = (scale_factor, scale_factor, scale_factor)

    # 5. 校准全部 PBR 材质亮度以融合暗黑星门环境
    seen_mats = set()
    for o in mesh_objs:
        for mat in o.data.materials:
            if mat and mat.name not in seen_mats:
                seen_mats.add(mat.name)
                calibrate_material_for_dark_stargate(mat)
    print(f"[Blender] 已完成 {len(seen_mats)} 个 PBR 材质的暗黑星门亮度校准")

    # 6. 导出至 public/models/ 与 frontend/models/
    targets = [p for p in [out_public, out_frontend] if p]
    for out_path in targets:
        os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
        bpy.ops.export_scene.gltf(
            filepath=out_path,
            export_format="GLB",
            export_yup=True,
            export_apply=True,
            export_texcoords=True,
            export_normals=True,
            export_materials="EXPORT",
        )
        print(f"[Blender] 已导出优化模型: {out_path} ({os.path.getsize(out_path):,} bytes)")


def main():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1:]
    else:
        argv = []

    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True)
    parser.add_argument("--out-public", required=True)
    parser.add_argument("--out-frontend", default="")
    parser.add_argument("--max-tris", type=int, default=25000)
    parser.add_argument("--target-length", type=float, default=4.6)
    parser.add_argument("--yaw-deg", type=float, default=0.0)
    parser.add_argument("--no-auto-yaw", action="store_true")
    args = parser.parse_args(argv)

    optimize_ship_glb(
        input_glb=args.input,
        out_public=args.out_public,
        out_frontend=args.out_frontend,
        max_tris=args.max_tris,
        target_length=args.target_length,
        yaw_deg=args.yaw_deg,
        no_auto_yaw=args.no_auto_yaw,
    )


if __name__ == "__main__":
    main()
