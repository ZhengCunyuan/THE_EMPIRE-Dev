#!/usr/bin/env python3
"""
从真实 Tripo3D/Blender 优化后的 .glb 飞船模型，在 Blender 5.3 中直接渲染高精度透明背景顶视战舰贴图
（供 frontend/renderer.js 2.5D 俯视角实战直接使用，确保开场 3D 舰队与实战舰队 100% 同一套 3D 建模！）

坐标系对齐：
  renderer.js 中 drawShip3D 期望贴图舰首朝向 +X（画面右侧，rotation=0 时指向右方）。
  我们的优化 .glb 舰首为 glTF -Z（导入 Blender Z-up 后为 +Y 轴）。
  因此顶视相机从 +Z 向下看，并将相机绕 Z 轴旋转 -90°（或将船体绕 Z 轴旋转 -90° 使舰首指向 +X），
  渲染 512x512 RGBA 透明背景 PNG。
"""

import argparse
import math
import os
import sys
import bpy
from mathutils import Vector


def render_topdown(glb_path: str, out_png: str, tint_rgb=(0.45, 0.80, 1.0), size: int = 512):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=glb_path)

    mesh_objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    if not mesh_objs:
        raise RuntimeError(f"未在 {glb_path} 中找到 Mesh")

    # 旋转根节点使舰首（Blender +Y）指向 +X（画面右侧，与 renderer.js 朝向完全一致）
    roots = [o for o in bpy.context.scene.objects if o.parent is None]
    for r in roots:
        r.rotation_euler.z -= math.pi * 0.5
    bpy.context.view_layer.update()

    # 计算世界包围盒以自动适配正交相机视野
    min_v = Vector((1e9, 1e9, 1e9))
    max_v = Vector((-1e9, -1e9, -1e9))
    for o in mesh_objs:
        for c in o.bound_box:
            wc = o.matrix_world @ Vector(c)
            min_v.x = min(min_v.x, wc.x); min_v.y = min(min_v.y, wc.y); min_v.z = min(min_v.z, wc.z)
            max_v.x = max(max_v.x, wc.x); max_v.y = max(max_v.y, wc.y); max_v.z = max(max_v.z, wc.z)
    center = (min_v + max_v) * 0.5
    span = max(max_v.x - min_v.x, max_v.y - min_v.y, 1.0)

    # 配置正交顶视相机
    cam_data = bpy.data.cameras.new("TopCam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = span * 1.18
    cam_obj = bpy.data.objects.new("TopCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    cam_obj.location = (center.x, center.y, max_v.z + 10.0)
    cam_obj.rotation_euler = (0.0, 0.0, 0.0)
    bpy.context.scene.camera = cam_obj

    # 三点硬表面科幻战舰布光（左上冷白主光 + 阵营色轮廓补光 + 柔和底光）
    def add_sun(name, energy, color, rot_deg):
        ld = bpy.data.lights.new(name, type="SUN")
        ld.energy = energy
        ld.color = color
        lo = bpy.data.objects.new(name, ld)
        bpy.context.collection.objects.link(lo)
        lo.rotation_euler = tuple(math.radians(a) for a in rot_deg)

    add_sun("KeySun", 4.5, (0.92, 0.96, 1.0), (35, -28, 18))
    add_sun("RimSun", 2.2, tint_rgb, (-40, 35, -30))
    add_sun("FillSun", 1.2, (0.55, 0.65, 0.85), (15, 18, 120))

    # 暗深空环境光（让金属贴图有自然反射）
    world = bpy.data.worlds.new("ShipStudioWorld")
    bpy.context.scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.06, 0.09, 0.14, 1.0)
        bg.inputs["Strength"].default_value = 1.6

    scene = bpy.context.scene
    # Blender 5.3 默认 EEVEE（BLENDER_EEVEE / BLENDER_EEVEE_NEXT）透明背景渲染
    for eng in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT", "CYCLES"):
        try:
            scene.render.engine = eng
            break
        except Exception:
            continue

    scene.render.film_transparent = True
    scene.render.resolution_x = size
    scene.render.resolution_y = size
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.view_settings.view_transform = "AgX"

    os.makedirs(os.path.dirname(os.path.abspath(out_png)), exist_ok=True)
    scene.render.filepath = os.path.abspath(out_png)
    bpy.ops.render.render(write_still=True)
    print(f"[TopDownRender] 已导出实机 3D 顶视战舰贴图: {out_png}")


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--glb", required=True)
    p.add_argument("--out", required=True)
    p.add_argument("--tint", default="0.45,0.82,1.0")
    p.add_argument("--size", type=int, default=512)
    args = p.parse_args(argv)
    tint = tuple(float(x) for x in args.tint.split(","))
    render_topdown(args.glb, args.out, tint_rgb=tint, size=args.size)


if __name__ == "__main__":
    main()
