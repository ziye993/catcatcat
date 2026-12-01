import bpy, os, math, json
from mathutils import Vector,Quaternion,Matrix
ROOT=os.path.dirname(os.path.abspath(__file__))
PUBLIC=os.path.abspath(os.path.join(ROOT,'../../apps/web/public/assets/cats/orange-cat/meshy-v1'))
def rotate_world(arm,p,axis,angle):
    basis=(arm.matrix_world.to_3x3()@p.bone.matrix_local.to_3x3()).normalized()
    p.rotation_mode='QUATERNION'
    p.rotation_quaternion=Quaternion(basis.inverted()@Vector(axis),angle)
def key(p,f):
    p.keyframe_insert('rotation_quaternion',frame=f)
    p.keyframe_insert('location',frame=f)
    p.keyframe_insert('scale',frame=f)
def make(kind):
    bpy.ops.wm.open_mainfile(filepath=os.path.join(ROOT,kind+'-clean.blend'))
    scene=bpy.context.scene;scene.render.fps=30
    arm=next(o for o in scene.objects if o.type=='ARMATURE')
    mesh=next(o for o in scene.objects if o.type=='MESH')
    for a in list(bpy.data.actions):bpy.data.actions.remove(a)
    arm.animation_data_create()
    arm.animation_data.action=bpy.data.actions.new('Idle' if kind=='selection' else 'Run')
    end=120 if kind=='selection' else 24
    scene.frame_start=0;scene.frame_end=end
    bones=arm.pose.bones
    for f in range(end+1):
        phase=2*math.pi*f/end
        for p in bones:p.matrix_basis=Matrix.Identity(4)
        if kind=='selection':
            # Feet stay planted; breath and a restrained head/arm sway preserve the reference stance.
            for name,amount in [('mixamorig:Spine',.008),('mixamorig:Spine1',.01),('mixamorig:Neck',-.012)]:
                rotate_world(arm,bones[name],(1,0,0),amount*math.sin(phase))
            bones['mixamorig:Spine1'].scale=(1+.008*math.sin(phase),1+.009*math.sin(phase),1+.008*math.sin(phase))
            rotate_world(arm,bones['mixamorig:Head'],(0,0,1),.014*math.sin(phase))
            for name in ['mixamorig:LeftArm','mixamorig:RightArm']:
                rotate_world(arm,bones[name],(1,0,0),.022*math.sin(phase+.3))
        else:
            # Diagonal pairs form a quick running trot, with two suspension phases per cycle.
            for prefix,offset in [('frontleg',0),('R_frontleg',math.pi),('backleg',math.pi),('R_backleg',0)]:
                t=phase+offset
                rotate_world(arm,bones[prefix],(1,0,0),.48*math.sin(t))
                rotate_world(arm,bones[prefix+'0'],(1,0,0),-.38*max(0,math.cos(t)))
                rotate_world(arm,bones[prefix+'1'],(1,0,0),.25*max(0,math.cos(t)))
                rotate_world(arm,bones[prefix+'2'],(1,0,0),-.13*math.sin(t))
            root=bones['Hips']
            # Convert vertical world displacement into the root bone's local space.
            root.location=(arm.matrix_world.to_3x3()@root.bone.matrix_local.to_3x3()).inverted()@Vector((0,0,.035+.035*math.cos(2*phase)))
            rotate_world(arm,bones['chest'],(1,0,0),.025*math.sin(2*phase))
            rotate_world(arm,bones['head'],(1,0,0),-.035*math.sin(2*phase))
            for name in ['tail','tailstart','tail1','tail2','tail3']:
                rotate_world(arm,bones[name],(0,0,1),.025*math.sin(phase+.3))
        for p in bones:key(p,f)
    run_action=arm.animation_data.action
    if kind=='beast':
        arm.animation_data.action=bpy.data.actions.new('Idle')
        for p in bones:
            p.matrix_basis=Matrix.Identity(4)
            key(p,0);key(p,30)
        arm.animation_data.action=run_action
    scene.frame_set(0)
    bpy.ops.object.select_all(action='DESELECT');arm.select_set(True);mesh.select_set(True);bpy.context.view_layer.objects.active=arm
    filename='selection-idle.glb' if kind=='selection' else 'beast-run.glb'
    bpy.ops.export_scene.gltf(filepath=os.path.join(PUBLIC,filename),export_format='GLB',use_selection=True,export_animations=True,export_animation_mode='ACTIONS',export_frame_range=False,export_force_sampling=True,export_skins=True,export_materials='EXPORT',export_yup=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT,kind+'-animated.blend'))
    # Side view exposes limb travel; front view preserves the character-select silhouette.
    if kind=='beast':
        scene.camera.location=(3,-2,1.8)
        scene.camera.rotation_euler=(Vector((0,0,.6))-scene.camera.location).to_track_quat('-Z','Y').to_euler()
    scene.render.resolution_x=384;scene.render.resolution_y=384;scene.cycles.samples=16
    for i,f in enumerate(range(0,end,max(1,end//8))):
        scene.frame_set(f);scene.render.filepath=os.path.join(ROOT,f'{kind}-review-{i}.png');bpy.ops.render.render(write_still=True)
    print('EXPORTED',filename, 'triangles',sum(len(p.vertices)-2 for p in mesh.data.polygons))
for kind in ['selection','beast']:make(kind)
