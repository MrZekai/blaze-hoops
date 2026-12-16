"""Use G1R's calibration and FK with the full, continuous MPFB core mesh."""
from pathlib import Path
import bpy, json, hashlib, sys, addon_utils, faulthandler
faulthandler.dump_traceback_later(120, repeat=True)
sys.path.insert(0,str(Path(".mpfb/src").resolve()))
addon_utils.enable("mpfb",default_set=True)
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
exec(compile(src,"Arcade2/g1r/retarget.py","exec"),base)
rig,body=base["rig"],base["mesh"]
assert len(rig.data.bones)>=53
asset=out/"Brooklyn.glb"
asset.write_bytes((base["OUT"]/"P01_mocap.glb").read_bytes())
info=base['report']
meta=dict(bones=info["bones"],triangles=len(body.data.loop_triangles),sha256=hashlib.sha256(asset.read_bytes()).hexdigest(),clips=[{k:v for k,v in c.items() if k not in ["measurements","minSoleM","maxSoleM","maxRootStepM"]} for c in info["clips"]],credit=base['manifest']['acknowledgment'])
(out/"bake.json").write_text(json.dumps(meta,indent=2))
faulthandler.cancel_dump_traceback_later()
