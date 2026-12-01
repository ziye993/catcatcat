import bpy, os
out=os.path.dirname(os.path.abspath(__file__))
bpy.ops.wm.open_mainfile(filepath=os.path.join(out,'orange-cat-refined.blend'))
scene=bpy.context.scene
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            area.spaces.active.shading.type='MATERIAL'
            area.spaces.active.overlay.show_overlays=False
            area.spaces.active.region_3d.view_perspective='CAMERA'
scene.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out,'orange-cat-refined.blend'))
scene.render.resolution_x=640
scene.render.resolution_y=640
scene.cycles.samples=12
scene.render.film_transparent=False
scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.84,.76,.64,1)
frames=os.path.join(out,'refined-review-frames');os.makedirs(frames,exist_ok=True)
scene.frame_end=96;scene.frame_step=2
scene.render.filepath=os.path.join(frames,'frame-')
bpy.ops.render.render(animation=True)
print('REVIEW_RENDER_COMPLETE')
