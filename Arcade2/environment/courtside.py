"""Blender 4.5 shared sideline asset library. Dimensions are metres.
X is right, -Y towards the foreground and Z up. Exported as glTF +Y up.
"""
from pathlib import Path
from math import sin, cos, pi
import bpy
bpy.ops.wm.read_factory_settings(use_empty=True)
materials = {}
for key, rgb, rough, metallic in [
    ('Midnight', (.018,.025,.047),.65,.05),('Ballistic',(.055,.058,.07),.52,.1),
    ('Powdercoat',(.048,.05,.058),.32,.41),('Edge',(.28,.29,.30),.32,.61),
    ('Orange',(.93,.188,.021),.56,.02),('Bone',(.81,.76,.64),.47,.05),
    ('Teak',(.38,.152,.056),.61,.12),('Cedar',(.29,.109,.032),.66,.08),
    ('Dress',(.049,.194,.217),.6,.02),('Haze',(.119,.176,.221),.44,.05),
    ('FoamPad',(.025,.034,.044),.52,.05)]:
    m=bpy.data.materials.new(key)
    m.use_nodes=True
    v=m.node_tree.nodes.get('Principled BSDF').inputs
    v['Base Color'].default_value=(*rgb,1)
    v['Roughness'].default_value=rough
    v['Metallic'].default_value=metallic
    materials[key]=m
built=[]
def record(obj,mat):
    obj.data.materials.append(materials[mat])
    built.append(obj)
def rounded(x,y,z,w,d,h,b,mat,tilt=0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=(x,y,z))
    o=bpy.context.object
    o.dimensions=(w,d,h)
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    if b:
        m=o.modifiers.new('Rounded seam','BEVEL')
        m.width=b
        m.segments=2
        bpy.ops.object.modifier_apply(modifier=m.name)
    o.rotation_euler.x=tilt
    record(o,mat)
def rod(points,r,mat):
    curve=bpy.data.curves.new('Bent tube','CURVE')
    curve.dimensions='3D'
    curve.bevel_depth=r
    curve.bevel_resolution=1
    curve.resolution_u=3
    c=curve.splines.new('BEZIER')
    c.bezier_points.add(len(points)-1)
    for p,q in zip(c.bezier_points,points):
        p.co=q
        p.handle_left_type=p.handle_right_type='AUTO'
    o=bpy.data.objects.new('Bent tube',curve)
    bpy.context.collection.objects.link(o)
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active=o
    o.select_set(True)
    bpy.ops.object.convert(target='MESH')
    record(o,mat)
def lathe(x,y,z,r,h,mat):
    bpy.ops.mesh.primitive_cylinder_add(vertices=16,radius=r,depth=h,location=(x,y,z))
    record(bpy.context.object,mat)
def finish(name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in built:
        o.select_set(True)
    bpy.context.view_layer.objects.active=built[0]
    bpy.ops.object.join()
    o=bpy.context.object
    bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    o.name=name
    built.clear()
# A weekend pickup player's bag, shoulder webbing, top zip and water flask.
rounded(0,0,.151,.621,.325,.302,.099,'Midnight')
rounded(0,-.153,.14,.322,.07,.159,.033,'Ballistic')
rounded(0,-.19,.151,.11,.008,.024,.002,'Orange')
rounded(0,0,.302,.457,.028,.012,.004,'Edge')
for k in [-1,1]:
    rounded(k*.213,0,.154,.034,.344,.312,.014,'Ballistic')
    rod([(-.217,k*.11,.249),(-.109,k*.076,.411),(.077,k*.068,.432),(.212,k*.12,.25)],.015,'Ballistic')
lathe(.42,.012,.113,.046,.221,'Bone')
lathe(.42,.012,.219,.049,.043,'Orange')
lathe(.42,.012,.254,.023,.032,'Powdercoat')
finish('KitBag')
# Iron framed public bench. Seat surface 455 mm.
for k in [-1,1]:
    x=k*1.229
    rod([(x,-.217,.041),(x,-.236,.33),(x,-.175,.394),(x,.136,.394),(x,.242,.292),(x,.242,.029)],.037,'Powdercoat')
    rod([(x,.14,.36),(x,.259,.772),(x,.306,.947)],.031,'Powdercoat')
    for t in [-1,1]:
        rounded(x,t*.23,.024,.172,.151,.048,.019,'Powdercoat')
    rod([(x,-.2,.37),(x,-.192,.657),(x,.18,.664),(x,.215,.571)],.027,'Powdercoat')
for i in range(5):
    rounded(0,(i-2)*.103,.429,3.54,.092,.057,.011,'Cedar' if i%2 else 'Teak')
for i in range(4):
    rounded(0,.179+i*.026,.57+i*.106,3.54,.051,.094,.009,'Teak' if i%2 else 'Cedar',-.21)
finish('Bleacher')
# Segmented safety sleeve around the steel post. Front is local -Y.
rounded(0,0,.971,.418,.421,1.708,.046,'FoamPad')
for z in [.185,.751,1.73]:
    rounded(0,0,z,.424,.428,.071,.016,'Ballistic')
for s in [-1,1]:
    rod([(s*.176,-.191,.16),(s*.177,-.201,.71),(s*.176,-.201,1.16),(s*.176,-.191,1.77)],.006,'Haze')
    for z in [.336,1.232]:
        rounded(s*.213,.05,z,.014,.15,.051,.004,'Powdercoat')
finish('SafetyPad')
# Planted terrace basket. Louvres are real facets.
rounded(0,0,.25,1.51,.76,.5,.036,'Haze')
for j in range(5):
    rounded(0,0,.09+j*.081,1.536,.793,.065,.011,'Powdercoat')
rounded(0,0,.506,1.58,.81,.061,.018,'Edge')
rounded(0,0,.547,1.51,.731,.041,.006,'Ballistic')
finish('Trough')
# Hinged breakaway bracket, twin side plates, cross pin, return springs.
# Local origin is the centre of the visual backboard mount, front -Y.
rounded(0,-.009,0,.217,.018,.155,.006,'Orange')
for s in [-1,1]:
    rounded(.061*s,-.073,-.018,.018,.111,.066,.007,'Orange')
    for z in [-.049,.049]:
        rounded(.086*s,-.024,z,.017,.017,.017,.006,'Edge')
    rod([(.034*s+.011*cos(i*pi/4),-.027-i*.00195,-.023+.011*sin(i*pi/4)) for i in range(42)],.0032,'Edge')
rod([(-.091,-.109,-.011),(.091,-.109,-.011)],.012,'Powdercoat')
finish('FlexMount')
out=Path(__file__).parent/'art'
out.mkdir(exist_ok=True)
bpy.ops.export_scene.gltf(filepath=str(out/'courtside.glb'), export_format='GLB', export_yup=True,export_animations=False,export_texcoords=False,export_tangents=False,export_cameras=False)

