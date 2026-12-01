"""Continue the user's actual mirrored head from 01.blend and its image guides."""
import bpy, os, math
from mathutils import Vector, Matrix
OUT=os.path.dirname(os.path.abspath(__file__))
SOURCE=r'C:\Users\ziye993\Desktop\lerning\blender\01.blend'
REFERENCE=r'C:\Users\ziye993\Downloads\Gemini_Generated_Image_ohywr9ohywr9ohyw.jpg'

# Reuse only the already completed body, cloth geometry and idle rig.
base=os.path.join(OUT,'build_refined_cat.py')
with open(base,encoding='utf-8') as handle: source=handle.read()
exec(compile(source.split('# Give the exported model')[0],base,'exec'))
scene.frame_set(1)
for child in list(headrig.children_recursive):bpy.data.objects.remove(child,do_unlink=True)

with bpy.data.libraries.load(SOURCE,link=False) as (available,requested):
    requested.objects=['立方体.007']
user_head=requested.objects[0];scene.collection.objects.link(user_head)
user_head.name='Your original head - mirror and subdivision'
for mod in user_head.modifiers:
    if mod.type=='SUBSURF':mod.levels=3;mod.render_levels=3
scale=1.95
alignment=Matrix(((0,scale,0,0),(-scale,0,0,0),(0,0,scale,1.95),(0,0,0,1)))
user_head.matrix_world=alignment
bpy.context.view_layer.update()
evaluated=user_head.evaluated_get(bpy.context.evaluated_depsgraph_get())
data=bpy.data.meshes.new_from_object(evaluated)
cat_head=bpy.data.objects.new('Reference aligned head from your mesh',data)
scene.collection.objects.link(cat_head)
cat_head.matrix_world=alignment
for p in data.polygons:p.use_smooth=True

# Retain the user's editable control cage in the working .blend, outside export.
archive=bpy.data.collections.new('Original head control cage - preserved')
scene.collection.children.link(archive)
scene.collection.objects.unlink(user_head);archive.objects.link(user_head)
archive.hide_render=True;archive.hide_viewport=True

# The source view is projected onto the actual user mesh, so the eye spacing,
# markings and muzzle come from the provided drawing rather than invented parts.
image=bpy.data.images.load(REFERENCE,check_existing=True)
image.pack()
mat=bpy.data.materials.new('Original three-view painting');mat.use_nodes=True
bs=mat.node_tree.nodes.get('Principled BSDF');bs.inputs['Roughness'].default_value=.86
bs.inputs['Specular IOR Level'].default_value=.16
tex=mat.node_tree.nodes.new('ShaderNodeTexImage');tex.image=image;tex.interpolation='Linear'
mat.node_tree.links.new(tex.outputs['Color'],bs.inputs['Base Color'])
data.materials.clear();data.materials.append(mat)
uv=data.uv_layers.new(name='Reference view projection')
uv.active_render=True
uvnode=mat.node_tree.nodes.new('ShaderNodeUVMap');uvnode.uv_map=uv.name
mat.node_tree.links.new(uvnode.outputs['UV'],tex.inputs['Vector'])
for poly in data.polygons:
    # Front and rear retain complete expressions; flanks use the side drawing.
    normal=poly.normal
    center=sum((data.vertices[i].co for i in poly.vertices),Vector())/len(poly.vertices)
    view='front' if center.x>0 or normal.x>.05 else 'back' if normal.x<-.40 else 'side'
    for li in poly.loop_indices:
        x,y,z=data.vertices[data.loops[li].vertex_index].co
        pixel_x=205.7+252.8*y if view=='front' else 1058-252.8*y if view=='back' else 638-252.8*x
        pixel_y=421.5-252.8*z
        uv.data[li].uv=(pixel_x/1264,1-pixel_y/843)
parent(cat_head,headrig)

# Remove paper-white outside the drawing when it meets the mesh silhouette.
sep=mat.node_tree.nodes.new('ShaderNodeSeparateColor')
mat.node_tree.links.new(tex.outputs['Color'],sep.inputs['Color'])
minimum=mat.node_tree.nodes.new('ShaderNodeMath');minimum.operation='MINIMUM'
mat.node_tree.links.new(sep.outputs['Red'],minimum.inputs[0]);mat.node_tree.links.new(sep.outputs['Green'],minimum.inputs[1])
minimum2=mat.node_tree.nodes.new('ShaderNodeMath');minimum2.operation='MINIMUM'
mat.node_tree.links.new(minimum.outputs[0],minimum2.inputs[0]);mat.node_tree.links.new(sep.outputs['Blue'],minimum2.inputs[1])
white=mat.node_tree.nodes.new('ShaderNodeMath');white.operation='GREATER_THAN';white.inputs[1].default_value=.90
mat.node_tree.links.new(minimum2.outputs[0],white.inputs[0])
paper_mask=data.color_attributes.new(name='Outside drawing mask',type='FLOAT_COLOR',domain='POINT')
for v in data.vertices:
    x,y,z=v.co;value=1 if z>.62 or abs(y)>.43 or x<0 else 0
    paper_mask.data[v.index].color=(value,value,value,1)
mask_node=mat.node_tree.nodes.new('ShaderNodeVertexColor');mask_node.layer_name='Outside drawing mask'
masked_white=mat.node_tree.nodes.new('ShaderNodeMath');masked_white.operation='MULTIPLY'
mat.node_tree.links.new(white.outputs[0],masked_white.inputs[0]);mat.node_tree.links.new(mask_node.outputs['Color'],masked_white.inputs[1])
clean=mat.node_tree.nodes.new('ShaderNodeMixRGB');clean.inputs[2].default_value=(*ORANGE,1)
mat.node_tree.links.new(masked_white.outputs[0],clean.inputs[0]);mat.node_tree.links.new(tex.outputs['Color'],clean.inputs[1])
mat.node_tree.links.new(clean.outputs[0],bs.inputs['Base Color'])

# Bake the reference paint into portable UVs for GLB, preserving the source UVs.
scene.render.engine='CYCLES';scene.cycles.samples=4
bpy.ops.object.select_all(action='DESELECT');cat_head.select_set(True);bpy.context.view_layer.objects.active=cat_head
bake_uv=data.uv_layers.new(name='Game texture atlas');data.uv_layers.active=bake_uv;bake_uv.active_render=True
bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=1.15,island_margin=.015);bpy.ops.object.mode_set(mode='OBJECT')
data=cat_head.data
bake_uv=data.uv_layers['Game texture atlas'];data.uv_layers.active=bake_uv;bake_uv.active_render=True
baked=bpy.data.images.new('Cat head reference paint',width=2048,height=2048,alpha=False)
target_tex=mat.node_tree.nodes.new('ShaderNodeTexImage');target_tex.image=baked;mat.node_tree.nodes.active=target_tex
scene.render.bake.use_pass_direct=False;scene.render.bake.use_pass_indirect=False;scene.render.bake.use_pass_color=True
scene.render.bake.margin=12
bpy.ops.object.bake(type='DIFFUSE')
baked.pack()
game_mat=material('Reference painted head - game',ORANGE,.85)
game_bs=game_mat.node_tree.nodes.get('Principled BSDF');game_bs.inputs['Specular IOR Level'].default_value=.16
game_tex=game_mat.node_tree.nodes.new('ShaderNodeTexImage');game_tex.image=baked
game_uv=game_mat.node_tree.nodes.new('ShaderNodeUVMap');game_uv.uv_map='Game texture atlas'
game_mat.node_tree.links.new(game_uv.outputs['UV'],game_tex.inputs['Vector'])
game_mat.node_tree.links.new(game_tex.outputs['Color'],game_bs.inputs['Base Color'])
data.materials.clear();data.materials.append(game_mat);bake_uv.active_render=True
for attribute in list(data.color_attributes):data.color_attributes.remove(attribute)

# Display the same three-view sheet behind the model in Blender, never in GLB.
guide=bpy.data.objects.new('Original FRONT SIDE BACK guide',None);scene.collection.objects.link(guide)
guide.empty_display_type='IMAGE';guide.data=image;guide.empty_display_size=5*scale
guide.empty_image_depth='BACK';guide.color[3]=.38
guide.rotation_euler=(math.pi/2,0,0);guide.location=(1.6863433122634888*scale,.9,1.95)
guide.hide_render=True

# Head and body scale share the foot, chin and ear landmarks on the image.
root.rotation_euler.z=0
scene.render.engine='CYCLES';scene.cycles.samples=32;scene.cycles.use_denoising=True
scene.render.resolution_x=1000;scene.render.resolution_y=1000;scene.render.resolution_percentage=100
scene.render.film_transparent=True
scene.world=bpy.data.worlds.new('Soft reference studio');scene.world.use_nodes=True
scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.9,.86,.8,1)
scene.world.node_tree.nodes['Background'].inputs[1].default_value=.65
scene.view_settings.view_transform='Standard'
def area(name,loc,power,size):
    d=bpy.data.lights.new(name,'AREA');d.energy=power;d.shape='DISK';d.size=size
    o=bpy.data.objects.new(name,d);scene.collection.objects.link(o);o.location=loc
    o.rotation_euler=(Vector((0,0,2))-o.location).to_track_quat('-Z','Y').to_euler()
area('Broad soft key',(-3,-4,6),220,5);area('Fill',(4,-2,4),100,4)
camd=bpy.data.cameras.new('Front comparison');cam=bpy.data.objects.new('Front comparison',camd)
scene.collection.objects.link(cam);cam.location=(.3,-10,2)
cam.rotation_euler=(Vector((.3,0,2))-cam.location).to_track_quat('-Z','Y').to_euler()
camd.type='ORTHO';camd.ortho_scale=4.6;scene.camera=cam
scene.render.filepath=os.path.join(OUT,'user-head-front-review.png')
bpy.ops.render.render(write_still=True)
cam.location=(7,-9,2.7);cam.rotation_euler=(Vector((.3,0,2))-cam.location).to_track_quat('-Z','Y').to_euler()
scene.render.filepath=os.path.join(OUT,'user-head-side-review.png')
bpy.ops.render.render(write_still=True)
cam.location=(0,10,2);cam.rotation_euler=(Vector((0,0,2))-cam.location).to_track_quat('-Z','Y').to_euler()
scene.render.filepath=os.path.join(OUT,'user-head-back-review.png');bpy.ops.render.render(write_still=True)
cam.location=(.3,-10,2);cam.rotation_euler=(Vector((.3,0,2))-cam.location).to_track_quat('-Z','Y').to_euler()
scene.frame_set(1)
bpy.ops.object.select_all(action='DESELECT')
for obj in [root,*root.children_recursive]:obj.select_set(True)
bpy.context.view_layer.objects.active=root
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT,'orange-cat-user-head.glb'),export_format='GLB',use_selection=True,export_animations=True,export_frame_range=True,export_force_sampling=True,export_yup=True,export_morph=True)
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            area.spaces.active.shading.type='MATERIAL'
            area.spaces.active.region_3d.view_perspective='CAMERA'
            area.spaces.active.overlay.show_overlays=True
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT,'orange-cat-user-head.blend'))
print('USER_HEAD_REVIEW_READY')
