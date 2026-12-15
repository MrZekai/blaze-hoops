import bpy, sys, importlib, json, math, pathlib
from mathutils import Vector, Matrix
from math import radians
OUT=pathlib.Path("Arcade2/g1r/private"); OUT.mkdir(parents=True,exist_ok=True)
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
finger_names=set()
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
d=mesh.modifiers.new("Mobile topology","DECIMATE");d.ratio=min(1,16000/max(1,len(mesh.data.loop_triangles)));d.use_collapse_triangulate=True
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

# BVH decoder: calibrated frame zero is not animation. All raw input stays temporary.
import hashlib,re
from mathutils import Quaternion
manifest=json.loads(pathlib.Path("Arcade2/g1r/mocap-manifest.json").read_text())
bpy.context.scene.render.fps=60
rig.animation_data_clear()
def load_bvh(path,expected):
    raw=path.read_bytes()
    assert hashlib.sha1(("blob "+str(len(raw))+"\0").encode()+raw).hexdigest()==expected
    header,motion=raw.decode().split("MOTION",1)
    tokens=iter(re.findall(r"[{}]|[^\s{}]+",header))
    assert next(tokens)=="HIERARCHY" and next(tokens)=="ROOT"
    joints=[]
    def joint(name,parent):
        idx=len(joints);joints.append({"name":name,"parent":parent,"offset":None,"channels":[]})
        assert next(tokens)=="{"
        while True:
            tok=next(tokens)
            if tok=="}":break
            if tok=="OFFSET":joints[idx]["offset"]=Vector([float(next(tokens)) for _ in range(3)])
            elif tok=="CHANNELS":joints[idx]["channels"]=[next(tokens) for _ in range(int(next(tokens)))]
            elif tok=="JOINT":joint(next(tokens),idx)
            elif tok=="End":
                assert next(tokens)=="Site" and next(tokens)=="{" and next(tokens)=="OFFSET"
                for _ in range(3):next(tokens)
                assert next(tokens)=="}"
            else:raise ValueError(tok)
    joint(next(tokens),-1)
    lines=motion.strip().splitlines();count=int(lines[0].split(":")[1]);dt=float(lines[1].split(":")[1])
    rows=[[float(v) for v in x.split()] for x in lines[2:] if x.strip()]
    assert len(rows)==count and all(len(r)==sum(len(j["channels"]) for j in joints) for r in rows)
    return joints,rows,dt
def fk(joints,row):
    result={};world=[];i=0
    for j in joints:
        p=j["offset"].copy();R=Matrix.Identity(3)
        for channel in j["channels"]:
            value=row[i];i+=1
            if channel.endswith("position"):p["XYZ".index(channel[0])]+=value
            elif channel.endswith("rotation"):R=R@Matrix.Rotation(radians(value),3,channel[0])
        local=R.to_4x4();local.translation=p
        m=local if j["parent"]<0 else world[j["parent"]]@local
        world.append(m);result[j["name"]]=m
    return result
mapping={"pelvis":"Hips","spine_01":"LowerBack","spine_02":"Spine","spine_03":"Spine1","neck_01":"Neck","head":"Head"}
for side,src in (("l","Left"),("r","Right")):
    mapping.update({f"clavicle_{side}":src+"Shoulder",f"upperarm_{side}":src+"Arm",f"lowerarm_{side}":src+"ForeArm",f"hand_{side}":src+"Hand",f"thigh_{side}":src+"UpLeg",f"calf_{side}":src+"Leg",f"foot_{side}":src+"Foot",f"ball_{side}":src+"ToeBase"})
rest={b.name:b.matrix_local.to_3x3() for b in rig.data.bones}
ordered=sorted(rig.data.bones,key=lambda b:len(b.parent_recursive))
for b in rig.pose.bones:b.rotation_mode="QUATERNION"
root=rig.pose.bones["Root"]
def apply_pose(m,T,A,scale,origin,z_offset=0):
    for pb in rig.pose.bones:pb.matrix_basis=Matrix.Identity(4)
    rotations={}
    for b in ordered:
        name=b.name;par=b.parent.name if b.parent else None;local=rest[par].inverted()@rest[name] if par else rest[name];parent=rotations[par] if par else Matrix.Identity(3)
        if name in mapping:
            key=mapping[name];d=m[key].to_3x3()@T[key].to_3x3().inverted()
            wanted=A@d@A.inverted()@rest[name]
            q=(local.inverted()@parent.inverted()@wanted).to_quaternion()
            rig.pose.bones[name].rotation_quaternion=q
            rotations[name]=parent@local@q.to_matrix()
        else:rotations[name]=parent@local
    tr=A@(m["Hips"].translation-origin)*scale;tr.z+=z_offset
    root.location=rest["Root"].inverted()@tr
    bpy.context.view_layer.update()
# Find actual weighted shoe surface points rather than remeasure the IK target.
foot_indices={"l":set(),"r":set()}
for poly in mesh.data.polygons:
    if poly.material_index!=4:continue
    for vi in poly.vertices:
        v=mesh.data.vertices[vi];side="l" if v.co.x>0 else "r";foot_indices[side].add(vi)
assert all(foot_indices.values())
def sole_points():
    obj=mesh.evaluated_get(bpy.context.evaluated_depsgraph_get());data=obj.to_mesh()
    out={}
    for side,ids in foot_indices.items():
        vs=[obj.matrix_world@data.vertices[i].co for i in ids];vs.sort(key=lambda v:v.z);n=max(1,len(vs)//8)
        out[side]=sum(vs[:n],Vector((0,0,0)))/n
    obj.to_mesh_clear();return out
report={"source":"CMU BVH, pinned hashes; no raw or reusable motion files saved to public Git","triangles":len(mesh.data.loop_triangles),"bones":len(rig.data.bones),"leftFingers":sum(b.name.startswith(finger) and b.name.endswith("_l") for b in rig.data.bones),"rightFingers":sum(b.name.startswith(finger) and b.name.endswith("_r") for b in rig.data.bones),"clips":[],"motionAccepted":False}
for clip in manifest["clips"]:
    path=pathlib.Path("/tmp/blaze-cmu")/clip["path"];joints,rows,dt=load_bvh(path,clip["blob"]);T=fk(joints,rows[0]);actual=[fk(joints,r) for r in rows[1::2]]
    # Calibration uses both hips and true world up; source +Z forward becomes Blender -Y.
    xx=(T["LeftUpLeg"].translation-T["RightUpLeg"].translation);xx.y=0;xx.normalize()
    zz=Vector((0,1,0));yy=zz.cross(xx).normalized()
    basis=Matrix((xx,yy,zz)).transposed();A=basis.transposed()
    src_leg=(T["LeftLeg"].translation-T["LeftUpLeg"].translation).length+(T["LeftFoot"].translation-T["LeftLeg"].translation).length
    target_leg=(rig.data.bones["calf_l"].head_local-rig.data.bones["thigh_l"].head_local).length+(rig.data.bones["foot_l"].head_local-rig.data.bones["calf_l"].head_local).length
    scale=target_leg/src_leg;origin=actual[0]["Hips"].translation.copy()
    # Restrict first preview to useful bounded candidates, without pretending semantic segmentation is final.
    label=clip["path"].split("/")[-1].split(".")[0]
    if label in ("124_05","124_06"):
        peak=max(range(len(actual)),key=lambda i:max(actual[i]["LeftHand"].translation.y,actual[i]["RightHand"].translation.y))
        start=max(0,peak-60);end=min(len(actual),peak+65)
    elif label=="127_21":
        peak=max(range(len(actual)),key=lambda i:actual[i]["Hips"].translation.y)
        start=max(0,peak-75);end=min(len(actual),peak+65)
    else:start=0;end=min(len(actual),150)
    # Ground reference is a one-time translation only. No per-frame root snapping.
    apply_pose(actual[0],T,A,scale,origin)
    feet=sole_points();ground=-min(v.z for v in feet.values())
    rig.animation_data_create();act=bpy.data.actions.new("CMU_"+label);rig.animation_data.action=act
    records=[];prev=None;quat_prev={}
    for k,i in enumerate(range(start,end),1):
        m=actual[i];apply_pose(m,T,A,scale,origin,ground)
        for name in mapping:
            pb=rig.pose.bones[name];q=pb.rotation_quaternion.copy()
            if name in quat_prev and quat_prev[name].dot(q)<0:q.negate();pb.rotation_quaternion=q
            quat_prev[name]=q.copy();pb.keyframe_insert(data_path="rotation_quaternion",frame=k,group=name)
        root.keyframe_insert(data_path="location",frame=k,group="Root")
        feet=sole_points();rp=rig.matrix_world@root.head
        row={"frame":k,"sourceFrame":1+2*i,"root":list(rp),"soles":{s:list(v) for s,v in feet.items()}}
        if prev is not None:row["rootStep"]=(rp-Vector(prev["root"])).length
        records.append(row);prev=row
    rig.animation_data.action=None
    tr=rig.animation_data.nla_tracks.new();tr.name="CMU_"+label;tr.strips.new(tr.name,1,act);tr.mute=True
    report["clips"].append({"name":tr.name,"label":clip["label"],"sourceFrames":len(rows),"outputFrames":len(records),"scale":scale,"groundOffset":ground,"maxRootStepM":max([r.get("rootStep",0) for r in records]),"minSoleM":min(v[2] for r in records for v in r["soles"].values()),"maxSoleM":max(v[2] for r in records for v in r["soles"].values()),"measurements":records})
    print("MOCAP",label,len(records),scale)
for t in rig.animation_data.nla_tracks:t.mute=False
bpy.ops.object.select_all(action="DESELECT");mesh.select_set(True);rig.select_set(True);bpy.context.view_layer.objects.active=rig
bpy.ops.export_scene.gltf(filepath=str(OUT/"P01_mocap.glb"),export_format="GLB",use_selection=True,export_animations=True,export_animation_mode="NLA_TRACKS",export_apply=False,export_all_influences=False)
assert report["leftFingers"]==15 and report["rightFingers"]==15
pathlib.Path("Arcade2/g1r/evidence/mocap-retarget.json").write_text(json.dumps(report,indent=2))
print("RIG",report["bones"],report["triangles"])
