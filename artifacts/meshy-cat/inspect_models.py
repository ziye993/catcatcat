import bpy, json, os
from mathutils import Vector
ROOT=os.path.dirname(os.path.abspath(__file__))
for filename in ['selection-rigged-source.glb','beast-rigged-source.glb']:
    path=os.path.join(ROOT,filename)
    if not os.path.exists(path): continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    print('MODEL',filename)
    for ob in bpy.context.scene.objects:
        print('OBJECT',ob.name,ob.type,'bounds',list(ob.dimensions),'rotation',list(ob.rotation_euler))
        if ob.type=='ARMATURE':
            print('BONES',json.dumps([{ 'name':b.name,'head':list(b.head_local),'tail':list(b.tail_local),'parent':b.parent.name if b.parent else None} for b in ob.data.bones]))
    print('ACTIONS',[(a.name,list(a.frame_range)) for a in bpy.data.actions])
