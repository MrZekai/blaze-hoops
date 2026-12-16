"""Use G1R's calibration and FK with the full, continuous MPFB core mesh."""
from pathlib import Path
import os, traceback
# The bpy wheel can hang during interpreter shutdown after an add-on error.
# Flush files and surface the original traceback to the runner immediately.
def fail(t, value, tb):
    traceback.print_exception(t, value, tb)
    sys.stderr.flush()
    os._exit(1)
import sys
sys.excepthook=fail
import bpy, json, hashlib
print("Blender", bpy.app.version)
sys.path.insert(0,str(Path(".mpfb/src").resolve()))
import mpfb
# An unpacked source add-on has no registered extension repository.
user=Path("/tmp/blaze-user/mpfb")
user.mkdir(parents=True,exist_ok=True)
original_path=bpy.utils.extension_path_user
bpy.utils.extension_path_user=lambda package, **kw: str(user) if package=="mpfb" else original_path(package,**kw)
bpy.context.preferences.addons.new().module="mpfb"
mpfb.register()
print("MPFB registered")
out=Path("Arcade2/athletes-v5")
src=Path("Arcade2/g1r/retarget.py").read_text()
src=src.replace('bpy.ops.preferences.addon_enable(module="bl_ext.user_default.mpfb")','')
src=src[:src.index("for m in materials:mesh")] + """
mesh.data.materials.append(materials[0])
for p in mesh.data.polygons:p.use_smooth=True
mesh.data.update()
""" + src[src.index("# Merge finger skin"):]
src=src[:src.index("d=mesh.modifiers.new")] + src[src.index("for v in mesh.data.vertices:",src.index("d=mesh.modifiers.new")):]
# The previous mesh identified the shoe by material slot. Use the same height
# range so the continuous skin rig is calibrated against its real toes.
src=src.replace("if poly.material_index!=4:continue","if poly.center.z>z0+.045*h:continue")
Path("Arcade2/g1r/evidence").mkdir(exist_ok=True)
base={"__name__":"__main__"}
# Use an actual module namespace for imports performed by the add-on.
src=src.replace("mesh=HS.create_human","print('Creating body');mesh=HS.create_human").replace("rig=HS.add_builtin_rig","print('Skinning');rig=HS.add_builtin_rig")
exec(compile(src,"Arcade2/g1r/retarget.py","exec"),base)
rig,body=base["rig"],base["mesh"]
assert len(rig.data.bones)>=53
asset=out/"Brooklyn.glb"
asset.write_bytes((base["OUT"]/"P01_mocap.glb").read_bytes())
info=base['report']
meta=dict(bones=info["bones"],triangles=len(body.data.loop_triangles),sha256=hashlib.sha256(asset.read_bytes()).hexdigest(),clips=[{k:v for k,v in c.items() if k not in ["measurements","minSoleM","maxSoleM","maxRootStepM"]} for c in info["clips"]],credit=base['manifest']['acknowledgment'])
(out/"bake.json").write_text(json.dumps(meta,indent=2))
sys.stdout.flush()
os._exit(0)
