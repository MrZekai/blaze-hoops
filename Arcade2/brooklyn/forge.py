"""Blender 4.5 source. Local coordinates (east, up, street) in metres.
Build one reusable mesh per assembly with no duplicate internal stair treads.
Run from the root of the project, in a factory-startup background session.
"""
from pathlib import Path
from math import sin, cos, tau
from mathutils import Vector
import bpy

bpy.ops.wm.read_factory_settings(use_empty=True)
out = Path(__file__).parent / 'art'
out.mkdir(exist_ok=True)
palette = {}
def metal(key, col, metallic, rough):
    m = bpy.data.materials.new(key)
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*col, 1)
    b.inputs['Metallic'].default_value = metallic
    b.inputs['Roughness'].default_value = rough
    palette[key] = m

metal('Iron', (.047,.055,.07), .45,.55)
metal('Capped', (.21,.22,.21), .46,.46)
metal('Cedar', (.32,.125,.054), .05,.83)
metal('OldCedar', (.19,.069,.032), .05,.83)
metal('Amber', (1,.82,.59), 0,.26)
metal('Sandstone', (.42,.30,.23), 0,.81)
verts, faces, slots = [], [], []
def solid(rings, key='Iron'):
    n = len(rings[0])
    start = len(verts)
    for ring in rings:
        verts.extend([(x,-z,y) for x,y,z in ring])
    f = [list(range(start+n-1,start-1,-1))]
    for j in range(len(rings)-1):
        a = start+j*n
        for i in range(n):
            x,y = a+i,a+(i+1)%n
            f.append([x,y,y+n,x+n])
    last = start+(len(rings)-1)*n
    f.append(list(range(last,last+n)))
    faces.extend(f)
    slots.extend([key]*len(f))

def beam(p,q,w,d=None,key='Iron',rounds=0):
    p,q = Vector(p),Vector(q)
    v = (q-p).normalized()
    u = v.cross(Vector((0,0,1)) if abs(v.z)<.99 else Vector((0,1,0))).normalized()
    r = v.cross(u)
    pairs = [(cos(tau*i/rounds),sin(tau*i/rounds)) for i in range(rounds)] if rounds else [(-1,-1),(1,-1),(1,1),(-1,1)]
    solid([[c+a*w*.5*u+b*(d or w)*.5*r for a,b in pairs] for c in (p,q)],key)

def turn(profile,key,n=20,z=0):
    solid([[(r*cos(i*tau/n),y,z-r*sin(i*tau/n)) for i in range(n)] for y,r in profile],key)

def finish(name):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    keys = sorted(set(slots))
    for k in keys:
        mesh.materials.append(palette[k])
    for f,m in zip(mesh.polygons,slots):
        f.material_index = keys.index(m)
    mesh.validate()
    mesh.update()
    o = bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(o)
    verts.clear()
    faces.clear()
    slots.clear()

# Four landings, stepped dog-leg silhouette, hand rail and retractable ladder.
for i in range(4):
    y = .48+i*3.1
    for z in (.12,.93):
        beam((-1.94,y,z),(1.94,y,z),.106,.094)
    for x in (-1.88,-.72,.72,1.88):
        beam((x,y-.76,.02),(x,y,.9),.052)
        beam((x,y,0),(x,y,1),.072)
        beam((x,y,.93),(x,y+.97,.93),.052)
    for h in (.2,.94):
        beam((-1.91,y+h,.93),(1.91,y+h,.93),.047)
        for x in (-1.88,1.88):
            beam((x,y+h,.02),(x,y+h,.93),.043)
    for m in range(24):
        x = -1.84+m*.16
        beam((x,y,.93),(x,y+.94,.93),.023)
        if i==0 or abs(x)>1.21:
            beam((x,y,.09),(x,y,.92),.032,.087)
    if i==3:
        break
    sign = (-1)**i
    def step(t,h,z):
        return ((t-.5)*2.65*sign,y+3.1*t+h,z)
    for z in (.22,.77):
        for h in (0,.86):
            beam(step(0,h,z),step(1,h,z),.059 if not h else .036)
        for j in range(1,6):
            beam(step(j/6,0,z),step(j/6,.86,z),.032)
    for j in range(13):
        beam(step(j/13,0,.19),step(j/13,0,.8),.19,.042)
for x in (1.21,1.72):
    beam((x,-1.94,1.02),(x,1.44,1.02),.05)
for i in range(11):
    beam((1.21,-1.87+i*.31,1.02),(1.72,-1.87+i*.31,1.02),.03)
finish('Escape')

# Elevated cedar cistern with conical zinc cap, seams and hoop bands.
for s in (-1,1):
    for k in (-1,1):
        beam((s*1.25,0,k*1.25),(s*1.06,2.1,k*1.06),.17)
        beam((s*1.22,.16,k*1.22),(-s*1.06,2,k*1.06),.058)
        beam((s*1.22,.16,k*1.22),(s*1.06,2,-k*1.06),.058)
    beam((s*1.08,2,-1.38),(s*1.08,2,1.38),.21)
turn([(2.06,1.51),(5.16,1.51)],'Cedar',32)
for i in range(32):
    x,z=1.51*cos(i*tau/32),1.51*sin(i*tau/32)
    beam((x,2.08,z),(x,5.13,z),.039,.044,'OldCedar')
for i in range(7):
    y=2.14+i*.48
    turn([(y,1.536),(y+.05,1.536)],'Iron',32)
turn([(5.15,1.69),(5.22,1.69),(6.03,.06),(6.16,.038)],'Capped',32)
finish('Cistern')

# Fluted park light standard and arched bracket.
turn([(0,.185),(.09,.185),(.14,.14),(.76,.125),(.84,.087),(.9,.075),(4.9,.05),(4.95,.069),(5.06,.049)],'Iron',12)
for h in (.83,3.98,4.76):
    turn([(h,.084),(h+.052,.084)],'Capped',12)
beam((0,4.83,0),(0,4.83,1.03),.088)
beam((0,4.08,0),(0,4.83,.77),.047)
turn([(4.55,.305),(4.61,.3),(4.75,.122),(4.86,.079)],'Iron',20,1.03)
turn([(4.45,.102),(4.5,.185),(4.56,.225)],'Amber',16,1.03)
finish('ArcLight')

# Moulded roof parapet, with projecting cornice and stone dentils.
for i,(y,h,z) in enumerate([(0,.15,.15),(.12,.22,.21),(.31,.075,.29),(.52,.12,.43),(.63,.08,.51)]):
    beam((-6.35,y,0),(6.35,y,0),h,z*2,'Sandstone' if i in (0,2,4) else 'Iron')
for i in range(36):
    x=-6.12+i*.35
    beam((x,.39,0),(x,.39,.39),.16,.21,'Sandstone')
finish('Cornice')

bpy.ops.export_scene.gltf(filepath=str(out/'forge.glb'), export_format='GLB', export_yup=True, export_animations=False, export_texcoords=False, export_tangents=False,export_cameras=False)

