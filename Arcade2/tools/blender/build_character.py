import bpy, sys, importlib, json, math, pathlib
from mathutils import Vector, Matrix
from math import radians
OUT=pathlib.Path("Arcade2/assets"); OUT.mkdir(parents=True,exist_ok=True)
bpy.ops.object.select_all(action="SELECT"); bpy.ops.object.delete(use_global=False)
bpy.ops.preferences.addon_enable(module="bl_ext.user_default.mpfb")
mod=next(n for n in sys.modules if n.endswith("mpfb.services.humanservice"))
HS=importlib.import_module(mod).HumanService
TS=importlib.import_module(mod.rsplit(".",1)[0]+".targetservice").TargetService
macro=TS.get_default_macro_info_dict()
macro.update(gender=.95,age=.47,muscle=.94,weight=.51,proportions=.57,height=.65)
mesh=HS.create_human(macro_detail_dict=macro)
rig=HS.add_builtin_rig(mesh,"game_engine")
mesh.name="P01_Athletic"; rig.name="P01_Rig"
def activate(obj):
    bpy.ops.object.select_all(action="DESELECT"); obj.select_set(True); bpy.context.view_layer.objects.active=obj
activate(mesh)
if mesh.data.shape_keys: bpy.ops.object.shape_key_remove(all=True,apply_mix=True)
for m in list(mesh.modifiers):
    if m.type=="MASK": bpy.ops.object.modifier_apply(modifier=m.name)
bpy.context.view_layer.update()
# Core anatomical surface; clothing regions derive from the same weighted topology.
zs=[v.co.z for v in mesh.data.vertices]; z0=min(zs); h=max(zs)-z0
assert h>1.0, h
def mat(name,col):
    m=bpy.data.materials.new(name); m.diffuse_color=(*col,1); m.use_nodes=True
    p=m.node_tree.nodes.get("Principled BSDF"); p.inputs["Base Color"].default_value=(*col,1); p.inputs["Roughness"].default_value=.82
    return m
materials=[mat("Skin",(.48,.235,.125)),mat("Jersey teal",(.015,.32,.32)),mat("Shorts ink",(.025,.062,.105)),mat("Cream trim",(.82,.78,.62)),mat("Sneakers",(.78,.82,.77)),mat("Hair",(.025,.014,.012))]
mesh.data.materials.clear()
for m in materials:mesh.data.materials.append(m)
for p in mesh.data.polygons:
    q=p.center; z=(q.z-z0)/h; x=abs(q.x)/h; y=q.y/h
    index=0
    if .405<=z<.60 and x<.19: index=2
    if .60<=z<.79 and x<.134: index=1
    if .585<=z<.60 and x<.14:index=3
    if .75<z<.79 and .112<x<.134:index=3
    if .405<z<.42 and x<.19:index=3
    if z<.075:index=4 if z<.045 else 3
    if z>.958 or (z>.91 and y>.01):index=5
    p.material_index=index
    p.use_smooth=True
# Add subtle physical fabric thickness through shared vertex offset on garment interiors.
adj=[set() for _ in mesh.data.vertices]
for p in mesh.data.polygons:
    for i in p.vertices:adj[i].add(p.material_index)
for v in mesh.data.vertices:
    z=(v.co.z-z0)/h
    if adj[v.index] and adj[v.index].issubset({1,2,3}):
        v.co+=v.normal*(.013 if z>.60 else .024)
    elif adj[v.index]=={4}:v.co+=v.normal*.009
mesh.data.update()
# Merge finger skin influences into the hand; remove only the redundant finger bones.
finger=("index_","middle_","ring_","pinky_","thumb_")
finger_names={b.name for b in rig.data.bones if b.name.startswith(finger) and b.name.endswith("_l")}
for v in mesh.data.vertices:
    for side in ("l","r"):
        dest=mesh.vertex_groups.get("hand_"+side)
        if dest is None:continue
        w=sum(g.weight for g in v.groups if mesh.vertex_groups[g.group].name in finger_names and mesh.vertex_groups[g.group].name.endswith("_"+side))
        if w>0:
            old=next((g.weight for g in v.groups if g.group==dest.index),0)
            dest.add([v.index],min(1,w+old),"REPLACE")
for n in sorted(finger_names):
    g=mesh.vertex_groups.get(n)
    if g:mesh.vertex_groups.remove(g)
activate(rig);bpy.ops.object.mode_set(mode="EDIT")
for n in sorted(finger_names):
    b=rig.data.edit_bones.get(n)
    if b:rig.data.edit_bones.remove(b)
bpy.ops.object.mode_set(mode="OBJECT")
# Keep the four strongest real deform weights, discard helper groups.
valid={b.name for b in rig.data.bones}
for g in list(mesh.vertex_groups):
    if g.name not in valid:mesh.vertex_groups.remove(g)
activate(mesh);mesh.data.calc_loop_triangles()
d=mesh.modifiers.new("Mobile topology","DECIMATE");d.ratio=min(1,8500/max(1,len(mesh.data.loop_triangles)));d.use_collapse_triangulate=True
# Decimate rest geometry before armature evaluation.
while mesh.modifiers.find(d.name)>0:bpy.ops.object.modifier_move_up(modifier=d.name)
bpy.ops.object.modifier_apply(modifier=d.name)
for v in mesh.data.vertices:
    weights=sorted([(g.group,g.weight) for g in v.groups if g.weight>1e-6],key=lambda q:q[1],reverse=True)
    for i,w in weights[4:]:mesh.vertex_groups[i].remove([v.index])
    top=weights[:4];total=sum(w for _,w in top)
    if total:
        for i,w in top:mesh.vertex_groups[i].add([v.index],w/total,"REPLACE")
    else:mesh.vertex_groups.get("pelvis").add([v.index],1,"REPLACE")
mesh.data.calc_loop_triangles()
# Aim each bone in model coordinates; use parent-first world pose directions.
activate(rig); bpy.context.view_layer.update()
for p in rig.pose.bones:p.rotation_mode="QUATERNION"
names=["spine_01","spine_02","spine_03","head","upperarm_l","lowerarm_l","hand_l","upperarm_r","lowerarm_r","hand_r","thigh_l","calf_l","foot_l","thigh_r","calf_r","foot_r"]
def aim(n,d):
    p=rig.pose.bones.get(n)
    if not p:return
    bpy.context.view_layer.update()
    v=p.tail-p.head
    if v.length<1e-5:return
    rot=v.normalized().rotation_difference(Vector(d).normalized())
    head=p.head.copy()
    p.matrix=Matrix.Translation(head)@rot.to_matrix().to_4x4()@Matrix.Translation(-head)@p.matrix
    bpy.context.view_layer.update()
def pose(arms,legs,lean):
    for p in rig.pose.bones:p.matrix_basis=Matrix.Identity(4)
    bpy.context.view_layer.update()
    for n in ("spine_01","spine_02","spine_03"):aim(n,(0,lean,1))
    for s,a in zip(("l","r"),arms):
        for n,d in zip(("upperarm","lowerarm","hand"),a):aim(n+"_"+s,d)
    for s,a in zip(("l","r"),legs):
        for n,d in zip(("thigh","calf","foot"),a):aim(n+"_"+s,d)
# Blender front -Y. Separate actions with actual articulated poses.
idle=[[(.18,-.13,-1),(.1,-.35,-1),(0,-.3,-1)],[(-.18,-.13,-1),(-.1,-.35,-1),(0,-.3,-1)]]
gather=[[(.20,-.55,-.65),(-.2,-.8,.7),(0,-1,.3)],[(-.20,-.65,-.65),(.2,-.7,.8),(0,-1,.4)]]
shot=[[(.16,-.48,.85),(-.12,-.3,1),(0,-.8,.6)],[(-.13,-.42,.9),(.1,-.12,1),(0,-.9,.45)]]
follow=[[(.2,-.38,.8),(0,-.2,1),(0,-1,-.2)],[(-.14,-.38,.9),(0,-.2,1),(0,-1,-.4)]]
dunk=[[(.8,.12,-.55),(.8,-.25,-.6),(0,-.4,-1)],[(-.12,-.26,1),(0,-.14,1),(0,-.4,1)]]
slam=[[(.7,.3,-.6),(.6,-.3,-.7),(0,-.5,-1)],[(-.08,-.75,.65),(0,-.9,.45),(0,-1,-.5)]]
straight=[[(.05,0,-1),(0,.03,-1),(0,-1,-.3)],[(-.05,0,-1),(0,.03,-1),(0,-1,-.3)]]
bend=[[(.08,-.7,-.7),(0,.68,-.72),(0,-1,-.2)],[(-.08,-.7,-.7),(0,.68,-.72),(0,-1,-.2)]]
runL=[[(.06,-.8,-.6),(0,.78,-.62),(0,-1,-.35)],[(-.05,.45,-.9),(0,.75,-.65),(0,-1,-.3)]]
runR=[runL[1],runL[0]]
air=[[(.12,-.7,-.7),(0,.8,-.45),(0,-.8,-.6)],[(-.1,.35,-.9),(0,.8,-.45),(0,-.8,-.6)]]
def clip(name,keys):
    rig.animation_data_clear()
    for frame,arms,legs,lean in keys:
        bpy.context.scene.frame_set(frame)
        pose(arms,legs,lean)
        for n in names:
            p=rig.pose.bones[n];p.keyframe_insert(data_path="rotation_quaternion",frame=frame,group=n)
    act=rig.animation_data.action;act.name=name
    # Push independent action to NLA for glTF export.
    track=rig.animation_data.nla_tracks.new();track.name=name;track.strips.new(name,1,act)
    rig.animation_data.action=None
    return act
# Do not clear existing NLA tracks while building the next clip.
def addclip(name,keys):
    if rig.animation_data is None:rig.animation_data_create()
    rig.animation_data.action=bpy.data.actions.new(name)
    for frame,arms,legs,lean in keys:
        bpy.context.scene.frame_set(frame);pose(arms,legs,lean)
        for n in names:rig.pose.bones[n].keyframe_insert(data_path="rotation_quaternion",frame=frame,group=n)
    act=rig.animation_data.action;rig.animation_data.action=None
    tr=rig.animation_data.nla_tracks.new();tr.name=name;tr.strips.new(name,1,act);tr.mute=True
bpy.context.scene.render.fps=60
addclip("Jumpshot",[(1,idle,straight,0),(12,gather,bend,-.1),(26,shot,straight,0),(34,follow,straight,0),(50,follow,bend,-.08),(66,idle,straight,0)])
addclip("OneHandDunk",[(1,idle,runL,-.16),(12,idle,runR,-.16),(22,gather,bend,-.15),(40,dunk,air,.03),(47,slam,air,-.1),(62,slam,bend,-.12),(78,idle,straight,0)])
for tr in rig.animation_data.nla_tracks:tr.mute=False
bpy.context.scene.frame_set(1)
bpy.ops.object.select_all(action="DESELECT");mesh.select_set(True);rig.select_set(True);bpy.context.view_layer.objects.active=rig
bpy.ops.export_scene.gltf(filepath=str(OUT/"P01.glb"),export_format="GLB",use_selection=True,export_animations=True,export_animation_mode="NLA_TRACKS",export_apply=False,export_all_influences=False)
report={"triangles":len(mesh.data.loop_triangles),"bones":len(rig.data.bones),"materials":len(mesh.data.materials),"glb_bytes":(OUT/"P01.glb").stat().st_size,"source_height_m":h,"source":"MPFB CC0 macro body","style":"same approved body and kit; articulated right hand for rim grip","visual_acceptance":False}
pathlib.Path("Arcade2/evidence").mkdir(exist_ok=True)
pathlib.Path("Arcade2/evidence/model.json").write_text(json.dumps(report,indent=2))
print("G1 MODEL",json.dumps(report))
assert report["triangles"]<=9000 and report["bones"]<=38
