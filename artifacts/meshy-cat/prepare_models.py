import bpy, os, json, math
from mathutils import Vector, Matrix, Quaternion
ROOT=os.path.dirname(os.path.abspath(__file__))
PUBLIC=os.path.abspath(os.path.join(ROOT,'../../apps/web/public/assets/cats/orange-cat/meshy-v1'))
os.makedirs(PUBLIC,exist_ok=True)
def load(kind):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT,kind+'-rigged-source.glb'))
    arm=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
    mesh=next(o for o in bpy.context.scene.objects if o.type=='MESH' and o.find_armature()==arm)
    for o in list(bpy.context.scene.objects):
        if o not in [arm,mesh]: bpy.data.objects.remove(o,do_unlink=True)
    for o in [arm,mesh]: o.animation_data_clear()
    for p in arm.pose.bones: p.matrix_basis=Matrix.Identity(4)
    if kind=='beast': arm.scale*=100
    bpy.context.view_layer.update()
    verts=[mesh.matrix_world@v.co for v in mesh.data.vertices]
    print('REST',kind,'bounds',[[min(v[i] for v in verts),max(v[i] for v in verts)] for i in range(3)])
    print('WORLD_BONES',kind,json.dumps({b.name:list(arm.matrix_world@b.head_local) for b in arm.data.bones}))
    mat=bpy.data.materials.new('White clay');mat.use_nodes=True
    bs=next(n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    bs.inputs['Base Color'].default_value=(.8,.81,.82,1);bs.inputs['Roughness'].default_value=.82
    mesh.data.materials.clear();mesh.data.materials.append(mat)
    for p in mesh.data.polygons:p.use_smooth=True
    return arm,mesh
def render(kind,arm,mesh):
    scene=bpy.context.scene
    scene.render.engine='CYCLES';scene.cycles.samples=24
    scene.render.resolution_x=640;scene.render.resolution_y=640;scene.render.resolution_percentage=100
    scene.render.film_transparent=True
    verts=[mesh.matrix_world@v.co for v in mesh.data.vertices]
    lo=Vector([min(v[i] for v in verts) for i in range(3)]);hi=Vector([max(v[i] for v in verts) for i in range(3)])
    center=(lo+hi)/2; size=max(hi-lo)
    camdata=bpy.data.cameras.new('Review');cam=bpy.data.objects.new('Review',camdata);scene.collection.objects.link(cam);scene.camera=cam
    camdata.type='ORTHO';camdata.ortho_scale=size*1.25
    cam.location=center+Vector((.15,-3,1.1))*size;cam.rotation_euler=(center-cam.location).to_track_quat('-Z','Y').to_euler()
    scene.world=bpy.data.worlds.new('Studio');scene.world.color=(.25,.25,.25)
    for name,pos,power in [('Key',(-3,-4,5),650),('Fill',(4,-1,3),400),('Rim',(0,3,4),600)]:
        d=bpy.data.lights.new(name,'AREA');o=bpy.data.objects.new(name,d);scene.collection.objects.link(o);o.location=center+Vector(pos)*size*.6;d.energy=power*size*size;d.shape='DISK';d.size=size*3;o.rotation_euler=(center-o.location).to_track_quat('-Z','Y').to_euler()
    scene.render.filepath=os.path.join(ROOT,kind+'-rest.png');bpy.ops.render.render(write_still=True)
for kind in ['selection','beast']:
    arm,mesh=load(kind)
    render(kind,arm,mesh)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT,kind+'-clean.blend'))
