import bpy,json
from mathutils import Vector
for o in bpy.data.objects:
    if o.type not in ('MESH','EMPTY'):continue
    coords=[o.matrix_world@Vector(c) for c in o.bound_box]
    print(json.dumps({'name':o.name,'type':o.type,'collections':[c.name for c in o.users_collection],
        'location':list(o.location),'rotation':list(o.rotation_euler),'scale':list(o.scale),
        'bounds':[[min(c[i] for c in coords) for i in range(3)],[max(c[i] for c in coords) for i in range(3)]],
        'hide':o.hide_get(),'hide_viewport':o.hide_viewport,'hide_render':o.hide_render,
        'modifiers':[(m.name,m.type) for m in o.modifiers]},ensure_ascii=False))
