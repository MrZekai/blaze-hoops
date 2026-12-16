"""Bake an adult, fully weighted athletic body. Keep the existing G1R BVH calibration."""
from pathlib import Path
import bpy, json, runpy, hashlib
out = Path("Arcade2/athletes-v5")
base = runpy.run_path("Arcade2/g1r/retarget.py")
rig, old = base["rig"], base["mesh"]
# Rebuild the continuous core surface without the framing model's painted clothes.
HS = base["HS"]
body = HS.create_human(macro_detail_dict=base["macro"])
second = HS.add_builtin_rig(body,"game_engine")
body.name="BK_Athlete"
base["activate"](body)
if body.data.shape_keys:
    bpy.ops.object.shape_key_remove(all=True,apply_mix=True)
for mod in list(body.modifiers):
    if mod.type=="MASK": bpy.ops.object.modifier_apply(modifier=mod.name)
    elif mod.type=="ARMATURE": mod.object=rig
body.parent=rig
body.data.materials.clear()
body.data.materials.append(base["materials"][0])
valid={b.name for b in rig.data.bones}
for g in list(body.vertex_groups):
    if g.name not in valid:body.vertex_groups.remove(g)
for v in body.data.vertices:
    weights=sorted([(g.group,g.weight) for g in v.groups if g.weight>1e-6],key=lambda q:q[1],reverse=True)
    for i,w in weights[4:]:body.vertex_groups[i].remove([v.index])
    top=weights[:4];total=sum(w for _,w in top)
    if total:
        for i,w in top:body.vertex_groups[i].add([v.index],w/total,"REPLACE")
    else:body.vertex_groups["pelvis"].add([v.index],1,"REPLACE")
for p in body.data.polygons:p.use_smooth=True
body.data.update()
body.data.calc_loop_triangles()
bpy.data.objects.remove(old,do_unlink=True)
bpy.data.objects.remove(second,do_unlink=True)
bpy.ops.object.select_all(action="DESELECT")
rig.select_set(True);body.select_set(True);bpy.context.view_layer.objects.active=rig
assert len(rig.data.bones)>=53 and any(m.type=="ARMATURE" and m.object==rig for m in body.modifiers)
asset=out/"Brooklyn.glb"
bpy.ops.export_scene.gltf(filepath=str(asset),export_format="GLB",use_selection=True,export_animations=True,export_animation_mode="NLA_TRACKS",export_apply=False,export_all_influences=False,export_texcoords=False)
info=base['report']
meta=dict(bones=info["bones"],triangles=len(body.data.loop_triangles),sha256=hashlib.sha256(asset.read_bytes()).hexdigest(),clips=[{k:v for k,v in c.items() if k not in ["measurements","minSoleM","maxSoleM","maxRootStepM"]} for c in info["clips"]],credit=base['manifest']['acknowledgment'])
(out/"bake.json").write_text(json.dumps(meta,indent=2))

