import bpy, math, os
from mathutils import Vector

OUT_DIR = r"C:\Users\ziye993\Desktop\workshop\catcatcat\artifacts\hero-select-orange"
BACKUP = os.path.join(OUT_DIR, "user-progress-backup.blend")
BLEND = os.path.join(OUT_DIR, "orange-cat-idle.blend")
GLB = os.path.join(OUT_DIR, "orange-cat-idle.glb")

os.makedirs(OUT_DIR, exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=BACKUP)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)

def mat(name, color, metallic=0.0, roughness=0.72):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*color, 1.0)
    m.use_nodes = True
    nodes = m.node_tree.nodes
    bs = next((n for n in nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if bs is None:
        bs = nodes.new('ShaderNodeBsdfPrincipled')
        out = next((n for n in nodes if n.type == 'OUTPUT_MATERIAL'), None) or nodes.new('ShaderNodeOutputMaterial')
        m.node_tree.links.new(bs.outputs['BSDF'], out.inputs['Surface'])
    bs.inputs['Base Color'].default_value = (*color, 1.0)
    bs.inputs['Roughness'].default_value = roughness
    bs.inputs['Metallic'].default_value = metallic
    return m

WHITE = mat('White Clay', (0.82, 0.84, 0.86), 0.0, 0.82)
LIGHT = mat('Light Clay', (0.96, 0.96, 0.94), 0.0, 0.78)
DARK = mat('Eye Charcoal', (0.025, 0.03, 0.035), 0.0, 0.4)
RED = mat('Scarf Red', (0.55, 0.018, 0.025), 0.0, 0.58)

def smooth(obj, bevel=0.0):
    if obj.type == 'MESH':
        for p in obj.data.polygons: p.use_smooth = True
        if bevel:
            mod = obj.modifiers.new('Soft edges', 'BEVEL')
            mod.width = bevel
            mod.segments = 3
    return obj

def parent_keep_world(obj, parent):
    if parent is None:
        return
    world = obj.matrix_world.copy()
    obj.parent = parent
    obj.matrix_world = world

def uv(name, loc, scale, material=WHITE, parent=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=20, location=loc)
    o=bpy.context.object; o.name=name; o.scale=scale; bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.data.materials.append(material); smooth(o); parent_keep_world(o, parent)
    return o

def cube(name, loc, scale, material=WHITE, parent=None, rot=(0,0,0), bevel=.12):
    bpy.ops.mesh.primitive_cube_add(location=loc, rotation=rot)
    o=bpy.context.object; o.name=name; o.scale=scale; bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.data.materials.append(material); smooth(o, bevel); parent_keep_world(o, parent)
    return o

def cyl(name, loc, radius, depth, material=WHITE, parent=None, rot=(0,0,0)):
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=radius, depth=depth, location=loc, rotation=rot)
    o=bpy.context.object; o.name=name; o.data.materials.append(material); smooth(o, .06); parent_keep_world(o, parent)
    return o

root=bpy.data.objects.new('CAT_IDLE_ROOT', None); bpy.context.collection.objects.link(root)
body=uv('Body', (0,0,1.45), (.78,.58,1.08), WHITE, root)
belly=uv('Belly', (0,-.53,1.35), (.48,.12,.67), LIGHT, body)
head=uv('Head', (0,-.03,2.82), (1.00,.82,.91), WHITE, root)

# ears
for x,sgn in [(-.62,-1),(.62,1)]:
    bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=.48, radius2=.06, depth=.9, location=(x,-.02,3.55), rotation=(0,0,math.radians(45)))
    ear=bpy.context.object; ear.name='Ear.L' if x<0 else 'Ear.R'; ear.scale=(.75,.45,1); bpy.ops.object.transform_apply(location=False,rotation=False,scale=True); ear.data.materials.append(WHITE); smooth(ear,.06); parent_keep_world(ear, head)

# face
for x in (-.38,.38):
    uv('Eye.L' if x<0 else 'Eye.R',(x,-.765,2.98),(.24,.075,.31),DARK,head)
    uv('EyeGlow.L' if x<0 else 'EyeGlow.R',(x-.055,-.838,3.08),(.055,.022,.07),LIGHT,head)
for x in (-.22,.22): uv('Muzzle', (x,-.79,2.58),(.29,.11,.23),LIGHT,head)
uv('Nose',(0,-.92,2.68),(.105,.055,.075),DARK,head)

# legs and feet remain independent from bobbing body
for x in (-.42,.42):
    cyl('Leg.L' if x<0 else 'Leg.R',(x,0,.62),.27,.72,WHITE,root)
    uv('Foot.L' if x<0 else 'Foot.R',(x,-.18,.27),(.39,.48,.23),LIGHT,root)

# guarded arms
armL=cyl('Arm.L',(-.58,-.42,1.63),.22,.85,WHITE,body,(0,math.radians(-28),math.radians(-25)))
armR=cyl('Arm.R',(.58,-.42,1.63),.22,.85,WHITE,body,(0,math.radians(28),math.radians(25)))
uv('Paw.L',(-.34,-.72,1.86),(.30,.24,.30),LIGHT,armL)
uv('Paw.R',(.34,-.72,1.86),(.30,.24,.30),LIGHT,armR)

# tail: soft linked capsules, rising on the viewer's right
tail_pts=[(.63,.18,.85),(.98,.20,.92),(1.28,.20,1.12),(1.42,.19,1.42),(1.35,.18,1.70)]
for i,(x,y,z) in enumerate(tail_pts):
    s=.28-i*.025
    uv(f'Tail.{i:02d}',(x,y,z),(s,.22,s*1.15),WHITE,root)

# scarf collar
bpy.ops.mesh.primitive_torus_add(major_radius=.66,minor_radius=.13,major_segments=40,minor_segments=12,location=(0,-.02,2.08))
collar=bpy.context.object; collar.name='Scarf Collar'; collar.scale=(1,.78,1); bpy.ops.object.transform_apply(location=False,rotation=False,scale=True); collar.data.materials.append(RED); smooth(collar); collar.parent=root

# scarf tails: overlapping tapered rounded segments, swept to viewer left
scarf=[]
scarf_data=[(-.70,.10,2.18,.48,.18,-8),(-1.12,.13,2.27,.48,.17,5),(-1.55,.16,2.22,.50,.15,-5),(-1.98,.19,2.31,.48,.13,8),(-2.38,.22,2.25,.42,.10,-3)]
for i,(x,y,z,sx,sz,ang) in enumerate(scarf_data):
    o=cube(f'ScarfTail.{i:02d}',(x,y,z),(sx,.065,sz),RED,root,(0,math.radians(ang),math.radians(ang)),.10)
    scarf.append(o)

# animation: coherent in-place idle, 3 seconds at 24 fps
scene=bpy.context.scene; scene.frame_start=1; scene.frame_end=72; scene.render.fps=24

def kf(obj, frame, loc=None, rot=None, scale=None):
    if loc is not None: obj.location=loc; obj.keyframe_insert('location',frame=frame)
    if rot is not None: obj.rotation_euler=rot; obj.keyframe_insert('rotation_euler',frame=frame)
    if scale is not None: obj.scale=scale; obj.keyframe_insert('scale',frame=frame)

base_body=body.location.copy(); base_head=head.location.copy()
for f,z,lean in [(1,0,0),(18,.035,-.012),(36,-.025,.016),(54,.025,-.010),(72,0,0)]:
    kf(body,f,base_body+Vector((0,0,z)),(lean,0,-lean*.6))
    kf(head,f,base_head+Vector((0,0,z*.55)),(-lean*.35,0,lean*.7))
for arm,side in [(armL,-1),(armR,1)]:
    base=arm.rotation_euler.copy()
    for f,a in [(1,0),(18,.018),(36,-.014),(54,.012),(72,0)]:
        kf(arm,f,rot=(base.x,base.y,base.z+side*a))

# tail counter-motion
for i in range(5):
    o=bpy.data.objects[f'Tail.{i:02d}']; base=o.location.copy()
    for f,dy,dz in [(1,0,0),(18,.012,.02),(36,-.014,-.01),(54,.01,.015),(72,0,0)]:
        kf(o,f,base+Vector((0,dy*(i+1),dz*(i+1))))

# steady wind wave across scarf, loop-compatible with phase offsets
for i,o in enumerate(scarf):
    base=o.rotation_euler.copy(); amp=math.radians(5+2*i)
    for f in (1,13,25,37,49,61,72):
        phase=2*math.pi*(f-1)/71 - i*.72
        o.rotation_euler=(base.x+math.sin(phase)*amp*.28, base.y+math.cos(phase)*amp*.22, base.z+math.sin(phase)*amp)
        o.location.z=scarf_data[i][2]+math.sin(phase)*(.035+.012*i)
        o.keyframe_insert('rotation_euler',frame=f); o.keyframe_insert('location',frame=f)

# blink via eye scale, one restrained blink per loop
for eye_name in ('Eye.L','Eye.R','EyeGlow.L','EyeGlow.R'):
    o=bpy.data.objects[eye_name]; base=o.scale.copy()
    for f,s in [(1,1),(38,1),(40,.08),(42,1),(72,1)]:
        kf(o,f,scale=(base.x,base.y,base.z*s))

# pleasant studio viewport and export
scene.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath=BLEND)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=GLB,export_format='GLB',export_animations=True,export_frame_range=True,export_force_sampling=True,export_yup=True)
scene.frame_set(24)
bpy.ops.wm.save_as_mainfile(filepath=BLEND)
print('CAT_MODEL_DONE',GLB)
