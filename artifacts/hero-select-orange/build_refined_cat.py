"""Reference-led stylized cat; Blender 5.2, self-contained mesh/morph GLB."""
import bpy, math, os
from mathutils import Vector
from math import sin, cos, pi, sqrt, exp

OUT = os.path.dirname(os.path.abspath(__file__))
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.frame_start, scene.frame_end, scene.render.fps = 1, 97, 24

def material(name, color, rough=.65, painted=False):
    m=bpy.data.materials.new(name); m.diffuse_color=(*color,1); m.use_nodes=True
    bs=m.node_tree.nodes.get('Principled BSDF')
    if bs is None:
        bs=m.node_tree.nodes.new('ShaderNodeBsdfPrincipled')
        out=m.node_tree.nodes.new('ShaderNodeOutputMaterial')
        m.node_tree.links.new(bs.outputs['BSDF'],out.inputs['Surface'])
    bs.inputs['Base Color'].default_value=(*color,1)
    bs.inputs['Roughness'].default_value=rough
    if painted:
        col=m.node_tree.nodes.new('ShaderNodeVertexColor'); col.layer_name='CatColor'
        m.node_tree.links.new(col.outputs['Color'],bs.inputs['Base Color'])
    return m

ORANGE=(.83,.36,.075); CREAM=(.98,.81,.48); STRIPE=(.40,.16,.040)
fur=material('Orange tabby - painted fur',ORANGE,painted=True)
orange=material('Warm ginger fur',ORANGE)
cream=material('Cream muzzle and paws',CREAM)
pink=material('Soft coral inner ears',(.75,.24,.20))
nosemat=material('Rose nose',(.47,.11,.10),.5)
dark=material('Chocolate eyes and smile',(.035,.009,.004),.29)
iris=material('Warm amber iris',(.27,.092,.015),.29)
eyeWhite=material('Ivory eye whites',(.99,.90,.66),.36)
glint=material('Eye highlights',(.99,.99,.97),.15)
red=material('Crimson woven scarf',(.48,.020,.030),.77)
redlight=material('Scarf fold highlights',(.61,.038,.050),.8)
tongue=material('Smile tongue',(.8,.17,.20),.6)

def parent(o,p):
    if p:
        bpy.context.view_layer.update()
        w=o.matrix_world.copy(); o.parent=p; o.matrix_world=w
    return o

def empty(name,loc=(0,0,0),p=None):
    o=bpy.data.objects.new(name,None); scene.collection.objects.link(o); o.location=loc
    return parent(o,p)

root=empty('CAT_IDLE_ROOT')
torso=empty('Idle chest pivot',(0,0,1.0),root)
headrig=empty('Idle head pivot',(0,0,2.25),torso)

def mesh(name,verts,faces,mat,p=None):
    data=bpy.data.meshes.new(name); data.from_pydata(verts,[],faces); data.update()
    o=bpy.data.objects.new(name,data); scene.collection.objects.link(o)
    data.materials.append(mat)
    for poly in data.polygons: poly.use_smooth=True
    return parent(o,p)

def sphere(name,loc,scale,mat=orange,p=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48,ring_count=32,location=loc)
    o=bpy.context.object; o.name=name; o.scale=scale
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    o.data.materials.append(mat)
    for poly in o.data.polygons: poly.use_smooth=True
    return parent(o,p)

def fused(name,parts,mat,p=None,voxel=.035):
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts:o.select_set(True)
    bpy.context.view_layer.objects.active=parts[0]; bpy.ops.object.join()
    o=parts[0];o.name=name
    bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    rem=o.modifiers.new('Continuous sculpted surface','REMESH');rem.mode='VOXEL';rem.voxel_size=voxel
    bpy.ops.object.modifier_apply(modifier=rem.name)
    sm=o.modifiers.new('Soften sculpt','SMOOTH');sm.factor=1.1;sm.iterations=5
    bpy.ops.object.modifier_apply(modifier=sm.name)
    sub=o.modifiers.new('Silhouette subdivision','SUBSURF');sub.levels=1
    bpy.ops.object.modifier_apply(modifier=sub.name)
    o.data.materials.clear();o.data.materials.append(mat)
    for poly in o.data.polygons:poly.use_smooth=True
    return parent(o,p)

def mix(a,b,t):return tuple(a[i]*(1-t)+b[i]*t for i in range(3))
def smoothstep(a,b,x):
    t=max(0,min(1,(x-a)/(b-a)));return t*t*(3-2*t)
def paint(o,fn):
    attr=o.data.color_attributes.new(name='CatColor',type='FLOAT_COLOR',domain='POINT')
    # All sculpted parts are in world coordinates before parenting.
    bpy.context.view_layer.update()
    for v in o.data.vertices:
        x,y,z=o.matrix_world@v.co;attr.data[v.index].color=(*fn(x,y,z),1)

def curve(name,pts,r,mat,p=None):
    d=bpy.data.curves.new(name,'CURVE');d.dimensions='3D';d.resolution_u=16
    d.bevel_depth=r;d.bevel_resolution=3
    sp=d.splines.new('BEZIER');sp.bezier_points.add(len(pts)-1)
    for bp,co in zip(sp.bezier_points,pts):
        bp.co=co;bp.handle_left_type='AUTO';bp.handle_right_type='AUTO'
    o=bpy.data.objects.new(name,d);scene.collection.objects.link(o);d.materials.append(mat)
    bpy.context.view_layer.objects.active=o;o.select_set(True)
    bpy.ops.object.convert(target='MESH');o=bpy.context.object;o.select_set(False)
    return parent(o,p)

# Broad cheeks and a slightly tapered forehead reproduce the reference silhouette.
def head_width(z):return 1.0+.10*exp(-((z-2.42)/.33)**2)-.025*max(0,z-2.9)
def head_front(x,z):
    t=(z-2.68)/.86
    return -.03-.67*sqrt(max(.018,1-(x/head_width(z))**2-t*t))
bpy.ops.mesh.primitive_uv_sphere_add(segments=80,ring_count=56,location=(0,-.03,2.68))
h=bpy.context.object;h.name='Wide cheek head'
for v in h.data.vertices:
    z=2.68+v.co.z*.86;v.co.x*=head_width(z);v.co.y*=.67;v.co.z*=.86

# Rounded triangular ear volumes, joined into the head rather than floating cones.
def ear_volume(side):
    points=[(.40,-.005,3.24),(1.00,.04,3.12),(.96,.06,3.91)]
    verts=[]
    for depth in (-.15,.17):
        verts.extend([(side*x,y+depth,z) for x,y,z in points])
    o=mesh('Ear volume',verts,[(0,2,1),(3,4,5),(0,1,4,3),(1,2,5,4),(2,0,3,5)],orange)
    be=o.modifiers.new('Rounded ear edges','BEVEL');be.width=.12;be.segments=4
    bpy.context.view_layer.objects.active=o;bpy.ops.object.modifier_apply(modifier=be.name)
    return o
head=fused('Sculpted head and ears',[h,ear_volume(-1),ear_volume(1)],fur,headrig,.025)

def head_color(x,y,z):
    base=ORANGE
    # Large continuous ivory lower face, with the narrow bridge rising to the nose.
    cream_top=2.25+.41*exp(-(x/.24)**2)+.11*exp(-((abs(x)-.55)/.3)**2)
    mask=(1-smoothstep(cream_top-.025,cream_top+.025,z))*(1-smoothstep(-.26,-.08,y))
    base=mix(base,CREAM,mask)
    if y<.04 and z>2.93:
        for center,low,width in [(0,2.99,.105),(-.28,3.10,.068),(.28,3.10,.068)]:
            w=width*sqrt(max(0,min(1,(z-low)/.37)))
            line=center+(.03*sin((z-3)*4) if center else 0)
            base=mix(base,STRIPE,.90*(1-smoothstep(w-.012,w+.012,abs(x-line))))
    if abs(x)>.66 and 2.35<z<2.81:
        stripez=2.51+.10*(abs(x)-.75)+.16*round((z-2.51)/.16)
        w=.027*(abs(x)-.48)/.5
        base=mix(base,STRIPE,1-smoothstep(w-.009,w+.009,abs(z-stripez)))
    return base
paint(head,head_color)
for s in (-1,1):
    # Insets follow the actual broad triangular ear, with rounded edges.
    o=mesh('Pink inner ear',[(s*.58,-.165,3.32),(s*.87,-.145,3.27),(s*.91,-.13,3.77)],[(0,1,2)],pink)
    so=o.modifiers.new('Ear inset thickness','SOLIDIFY');so.thickness=.026
    be=o.modifiers.new('Soft inner rim','BEVEL');be.width=.04;be.segments=4
    bpy.context.view_layer.objects.active=o
    for mod in list(o.modifiers):bpy.ops.object.modifier_apply(modifier=mod.name)
    parent(o,headrig)

# Flat cream patch is painted into the sculpt; small muzzle lobes only gently project.
for s in (-1,1):sphere('Soft muzzle',(.17*s,-.602,2.345),(.25,.075,.13),cream,headrig)
# Open cheerful mouth and rose triangular nose retain the recognizable expression.
sphere('Open smile',(0,-.70,2.235),(.175,.027,.143),dark,headrig)
sphere('Tongue',(0,-.735,2.163),(.103,.013,.047),tongue,headrig)
curve('Smile left',[(-.25,-.656,2.36),(-.17,-.724,2.295),(0,-.741,2.35)],.014,dark,headrig)
curve('Smile right',[(0,-.741,2.35),(.17,-.724,2.295),(.25,-.656,2.36)],.014,dark,headrig)
n=mesh('Heart shaped pink nose',[(-.10,-.72,2.42),(.10,-.72,2.42),(0,-.79,2.33),(0,-.83,2.405)],[(0,1,3),(1,2,3),(2,0,3),(0,2,1)],nosemat)
be=n.modifiers.new('Round nose','BEVEL');be.width=.031;be.segments=4
bpy.context.view_layer.objects.active=n;bpy.ops.object.modifier_apply(modifier=be.name);parent(n,headrig)
curve('Nose to smile',[(0,-.752,2.34),(0,-.747,2.30)],.014,dark,headrig)

eyes=[]
for s in (-1,1):
    x=s*.43;z=2.72;y=head_front(x,z)-.015
    er=empty('Blink eye '+str(s),(x,y,z),headrig);eyes.append(er)
    sphere('Ivory eye surround',(x,y,z),(.265,.048,.267),eyeWhite,er)
    sphere('Amber eye',(x+s*.025,y-.040,z-.014),(.207,.030,.234),iris,er)
    sphere('Chocolate pupil',(x+s*.013,y-.068,z+.026),(.154,.017,.182),dark,er)
    sphere('Main eye sparkle',(x-.047,y-.09,z+.103),(.052,.010,.063),glint,er)
    sphere('Small eye sparkle',(x+.083,y-.079,z-.125),(.025,.009,.031),cream,er)
    curve('Upper eyelid',[(x-.235,y-.006,z+.11),(x-.16,y-.027,z+.232),(x+.055,y-.023,z+.262),(x+.232,y,z+.11)],.023,dark,er)
    er.rotation_euler.z=s*.30
    for k in range(3):
        zz=2.31+k*.09
        curve('Fine whisker',[(s*.80,-.40,zz),(s*1.035,-.42,zz+.025),(s*1.18,-.40,zz+.045-(k*.03))],.007,dark,headrig)

# Single continuous torso/hips/feet sculpt eliminates the old cylinder joins.
parts=[sphere('Torso',(0,.05,1.10),(.58,.39,.74))]
for s in (-1,1):
    parts.extend([sphere('Haunch',(s*.37,.035,.51),(.31,.32,.41)),
                  sphere('Lower leg',(s*.47,-.025,.265),(.215,.255,.27)),
                  sphere('Toes',(s*.48,-.15,.135),(.24,.325,.14))])
body=fused('Body hips and short feet',parts,fur,root,.028)
def body_color(x,y,z):
    base=ORANGE
    belly=(x/.355)**2+((z-1.13)/.53)**2
    if y<-.18:base=mix(base,CREAM,1-smoothstep(.88,1.04,belly))
    if z<.19 and y<-.08:base=CREAM
    if z>.28 and abs(x)>.39 and abs(y)<.29:
        phase=(z+.055*sin(x*6))*19
        if y>-.28:base=mix(base,STRIPE,smoothstep(.78,.95,sin(phase)))
    if y>.28 and .55<z<1.7:base=mix(base,STRIPE,smoothstep(.72,.92,sin(z*17)))
    return base
paint(body,body_color)
# Breathing is gentle volumetric deformation of the chest, with feet anchored.
body.shape_key_add(name='Basis');br=body.shape_key_add(name='Chest breath')
for v in br.data:
    x,y,z=v.co;weight=exp(-((z-1.38)/.46)**2)
    v.co.x+=x*.025*weight;v.co.y+=y*.055*weight;v.co.z+=.018*weight
for f,val in [(1,0),(25,1),(49,0),(73,1),(97,0)]:br.value=val;br.keyframe_insert('value',frame=f)

arms=[]
for s in (-1,1):
    ar=empty('Shoulder '+str(s),(s*.49,0,1.58),torso);arms.append(ar)
    parts=[sphere('Upper arm',(s*.59,-.02,1.43),(.20,.23,.29)),
           sphere('Elbow',(s*.65,-.18,1.30),(.235,.24,.225)),
           sphere('Raised forearm',(s*.61,-.30,1.45),(.22,.225,.285)),
           sphere('Closed paw',(s*.56,-.36,1.66),(.217,.24,.225)),
           sphere('Thumb',(s*.405,-.43,1.59),(.085,.13,.125))]
    arm=fused('Rounded arm and fist '+str(s),parts,fur,ar,.022)
    def arm_color(x,y,z):
        if y>-.38 and 1.27<z<1.5 and sin(z*32+x*4)>.68:return STRIPE
        return ORANGE
    paint(arm,arm_color)
    for k in range(2):
        z=1.65+k*.105
        curve('Paw finger crease',[(s*.60,-.58,z),(s*.52,-.602,z+.025),(s*.455,-.578,z+.02)],.009,material('Paw crease '+str(s)+str(k),STRIPE),ar)
    for k in (-1,1):
        x=s*.48+k*.08
        curve('Toe crease',[(x,-.438,.12),(x,-.436,.18)],.008,material('Toe crease '+str(s)+str(k),STRIPE),root)

# One continuous tapered tail, smoothly curling up beside the body.
def catmull(points,t):
    n=len(points)-1;q=min(n-1,int(t*n));u=t*n-q
    a=Vector(points[max(0,q-1)]);b=Vector(points[q]);c=Vector(points[q+1]);d=Vector(points[min(n,q+2)])
    return (2*b+(-a+c)*u+(2*a-5*b+4*c-d)*u*u+(-a+3*b-3*c+d)*u*u*u)*.5
tailpts=[(.34,.26,.64),(.70,.25,.57),(1.02,.22,.66),(1.26,.16,.91),(1.35,.12,1.19),(1.30,.10,1.36)]
verts=[];faces=[];steps=64;rings=16
for i in range(steps+1):
    t=i/steps;c=catmull(tailpts,t);tangent=(catmull(tailpts,min(1,t+.005))-catmull(tailpts,max(0,t-.005))).normalized()
    a=Vector((0,1,0));b=tangent.cross(a).normalized();a=b.cross(tangent).normalized()
    radius=.14*(1-.12*t)*sqrt(max(.005,1-smoothstep(.89,1,t)))
    for j in range(rings):verts.append(tuple(c+radius*(a*cos(j*2*pi/rings)+b*sin(j*2*pi/rings))))
for i in range(steps):
    for j in range(rings):a=i*rings+j;b=i*rings+(j+1)%rings;faces.append((a,b,b+rings,a+rings))
faces.extend([tuple(reversed(range(rings))),tuple(steps*rings+j for j in range(rings))])
tail=mesh('Continuous curled striped tail',verts,faces,fur,root)
attr=tail.data.color_attributes.new(name='CatColor',type='FLOAT_COLOR',domain='POINT')
for v in tail.data.vertices:
    t=(v.index//rings)/steps;c=CREAM if t>.87 else STRIPE if sin(t*38)>.40 else ORANGE
    attr.data[v.index].color=(*c,1)
tail.shape_key_add(name='Basis');ta=tail.shape_key_add(name='Tail follow through')
for i,v in enumerate(ta.data):
    t=(i//rings)/steps;v.co.y+=.13*t*t;v.co.z+=.055*t*t
for f,val in [(1,0),(25,.9),(49,0),(73,-.7),(97,0)]:ta.value=val;ta.slider_min=-1;ta.keyframe_insert('value',frame=f)

# Draped collar with a sagging front edge; no rigid torus or block-shaped ribbon.
verts=[];faces=[];N=96;M=10
for i in range(N):
    a=2*pi*i/N;front=max(0,-sin(a))
    for j in range(M+1):
        v=j/M;r=.50+.035*sin(v*pi)+.014*sin(a*5+v*5)
        z=1.945-v*(.15+.18*front)+.012*sin(a*3+v*5)
        verts.append((r*cos(a),.015+r*.78*sin(a)-.01*front,z))
for i in range(N):
    for j in range(M):a=i*(M+1)+j;b=((i+1)%N)*(M+1)+j;faces.append((a,b,b+1,a+1))
collar=mesh('Draped crimson neck scarf',verts,faces,red,torso)
sol=collar.modifiers.new('Cloth thickness','SOLIDIFY');sol.thickness=.028
bpy.context.view_layer.objects.active=collar;bpy.ops.object.modifier_apply(modifier=sol.name)
curve('Collar fold',[(-.42,-.245,1.90),(0,-.421,1.84),(.42,-.245,1.9)],.014,redlight,torso)
sphere('Soft tied knot',(.43,.09,1.91),(.16,.14,.145),red,torso)

def ribbon(name,lower=False):
    verts=[];faces=[];U=60;V=8
    def point(t,v,phase=0):
        x=.44+1.67*t
        z=1.96+(.60 if not lower else .15)*sin(t*pi*.63)+.09*sin(t*2*pi)
        if lower:z-=.19*t
        y=.16+.12*sin(t*pi)+(.045 if lower else 0)
        width=(.055+.22*sin(min(1,t*1.35)*pi*.70))*(.9 if lower else 1)
        z+=v*width
        # A tailored swallow-tail edge rather than a square cutoff.
        x-=.18*(1-v*v)*smoothstep(.86,1,t)
        z+=.11*t*sin(t*2*pi-phase)+.025*t*v*sin(t*8-phase)
        y+=.11*t*sin(t*5-phase+.8)+.035*sin(v*pi)*sin(t*pi)
        return (x,y,z)
    for i in range(U+1):
        for j in range(V+1):verts.append(point(i/U,2*j/V-1))
    for i in range(U):
        for j in range(V):a=i*(V+1)+j;faces.append((a,a+V+1,a+V+2,a+1))
    o=mesh(name,verts,faces,red,torso)
    o.shape_key_add(name='Basis')
    # Eight distinct traveling-wave shapes, interpolation closes the exact 4s loop.
    keys=[]
    for k in range(1,8):
        key=o.shape_key_add(name='Wind phase '+str(k));keys.append(key)
        for i,p in enumerate(key.data):p.co=point((i//(V+1))/U,2*(i%(V+1))/V-1,2*pi*k/8)
    for f in range(1,98,12):
        phase=((f-1)//12)%8
        for k,key in enumerate(keys,1):key.value=1 if phase==k else 0;key.keyframe_insert('value',frame=f)
    # Double-sided glTF material plus solidify gives an unbroken, thin fabric edge.
    red.use_backface_culling=False
    return o
ribbon('Upper flowing scarf ribbon');ribbon('Lower flowing scarf ribbon',True)

# Whole head follows chest motion subtly, while feet stay planted.
for f in range(1,98,12):
    t=(f-1)/96*2*pi
    torso.location.z=1+.014*sin(t*2);torso.rotation_euler.y=.012*sin(t)
    torso.keyframe_insert('location',frame=f);torso.keyframe_insert('rotation_euler',frame=f)
    headrig.rotation_euler=(.012*sin(t*2-.3),.015*sin(t+.3),.018*sin(t))
    headrig.keyframe_insert('rotation_euler',frame=f)
    for i,ar in enumerate(arms):ar.rotation_euler.y=(1 if i else -1)*.017*sin(t*2+.3);ar.keyframe_insert('rotation_euler',frame=f)
for er in eyes:
    for f,s in [(1,1),(54,1),(57,.07),(60,1),(97,1)]:er.scale.z=s;er.keyframe_insert('scale',frame=f)

# Give the exported model a restrained three-quarter presentation.
root.rotation_euler.z=math.radians(-9)
scene.frame_set(1)
scene.render.engine='CYCLES';scene.cycles.samples=32
scene.cycles.use_denoising=True
scene.render.resolution_x=980;scene.render.resolution_y=980;scene.render.resolution_percentage=100
scene.render.film_transparent=True
scene.world=bpy.data.worlds.new('Studio');scene.world.use_nodes=True
scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.72,.78,.9,1)
scene.world.node_tree.nodes['Background'].inputs[1].default_value=.45
scene.view_settings.view_transform='AgX'
def area(name,loc,power,size,color):
    d=bpy.data.lights.new(name,'AREA');d.energy=power;d.shape='DISK';d.size=size;d.color=color
    o=bpy.data.objects.new(name,d);scene.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector((0,0,2))-o.location).to_track_quat('-Z','Y').to_euler()
area('Large soft key',(-3,-4,6),450,5,(1,.91,.80));area('Cool fill',(4,-2,4),230,4,(.78,.87,1));area('Warm edge',(2,3,5),450,3,(1,.70,.44))
camd=bpy.data.cameras.new('Reference review camera');cam=bpy.data.objects.new('Reference review camera',camd);scene.collection.objects.link(cam)
cam.location=(.25,-9.5,3.0);target=Vector((.28,0,2.0));cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler();camd.type='ORTHO';camd.ortho_scale=4.65;scene.camera=cam

bpy.ops.object.select_all(action='DESELECT')
def select_tree(o):
    o.select_set(True)
    for c in o.children:select_tree(c)
select_tree(root)
bpy.context.view_layer.objects.active=root
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT,'orange-cat-refined.glb'),export_format='GLB',use_selection=True,export_animations=True,export_frame_range=True,export_force_sampling=True,export_yup=True,export_morph=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT,'orange-cat-refined.blend'))
scene.render.filepath=os.path.join(OUT,'orange-cat-refined-front.png');bpy.ops.render.render(write_still=True)
cam.location=(6,-9,3.4);cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler()
scene.frame_set(25);scene.render.filepath=os.path.join(OUT,'orange-cat-refined-side.png');bpy.ops.render.render(write_still=True)
print('REFINED_CAT_DONE')
