import bpy, sys, time

SRC = r"C:\Users\35596\Desktop\THE_EMPIRE_Main\frontend\models\gate_v37.glb"

# fresh scene
bpy.ops.wm.read_factory_settings(use_empty=True)

t0 = time.time()
bpy.ops.import_scene.gltf(filepath=SRC)
dt = time.time() - t0

objs = [o for o in bpy.data.objects if o.type == 'MESH']
# unique mesh data blocks (dedup by datablock)
datas = {}
for o in objs:
    datas[o.data.name] = o.data

total_verts = sum(len(d.vertices) for d in datas.values())
total_tris = sum(len(d.polygons) for d in datas.values())
obj_total_tris = sum(len(o.data.polygons) for o in objs)

all_objs = bpy.data.objects
print("IMPORT_SECONDS=%.3f" % dt)
print("ALL_OBJECTS=%d" % len(all_objs))
print("MESH_OBJECTS=%d" % len(objs))
print("UNIQUE_MESH_DATA=%d" % len(datas))
print("TOTAL_VERTS_UNIQUE_DATA=%d" % total_verts)
print("TOTAL_TRIS_UNIQUE_DATA=%d" % total_tris)
print("TOTAL_TRIS_ALL_OBJECTS=%d" % obj_total_tris)
print("--- unique mesh data blocks ---")
for name, d in sorted(datas.items()):
    print("%s | verts=%d tris=%d" % (name, len(d.vertices), len(d.polygons)))
print("--- all mesh objects (name -> data tris) ---")
for o in objs:
    print("obj=%s data=%s tris=%d" % (o.name, o.data.name, len(o.data.polygons)))
