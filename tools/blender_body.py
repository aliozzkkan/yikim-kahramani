"""Shared bind coordinates, surfacing, weights and action exporter for hero scenes."""
import bpy, bmesh, json, sys, random
from pathlib import Path
from math import cos, sin, pi, radians
from mathutils import Vector, Euler

folder, source = sys.argv[-2:]
out = Path(folder)
joints = json.loads((out / 'rig.json').read_text())
at = {j['name']:Vector(j['at']) for j in joints}
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 30
rng = random.Random(461)
def xyz(p):
    return Vector((p[0],-p[2],p[1]))*.001

title,rig_name=sys.argv[-4:-2]
arm = bpy.data.armatures.new(title)
rig = bpy.data.objects.new(rig_name,arm)
scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active=rig
rig.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
for j in joints:
    b=arm.edit_bones.new(j['name'])
    b.head=xyz(j['at'])
    b.tail=b.head+Vector((0,0,.045))
    if j['parent']:
        b.parent=arm.edit_bones[j['parent']]
bpy.ops.object.mode_set(mode='OBJECT')
arm.display_type='STICK'

mats={}
def surface(name, rgb, rough, metal, heat=0):
    m=bpy.data.materials.new(name)
    mats[name]=m
    m.use_nodes=True
    m.diffuse_color=(*rgb,1)
    p=m.node_tree.nodes.get('Principled BSDF').inputs
    p['Base Color'].default_value=(*rgb,1)
    p['Roughness'].default_value=rough
    p['Metallic'].default_value=metal
    if heat:
        p['Emission Color'].default_value=(*rgb,1)
        p['Emission Strength'].default_value=heat
    return name
verts=[]
faces=[]
weights=[]
facespec=[]
def point(j,p,mix=None):
    verts.append(xyz(at[j]+Vector(p)))
    weights.append([(j,1.)] if mix is None else [(j,1-mix[1]),mix])
    return len(verts)-1

def poly(indices,mat,smooth=False):
    faces.append(indices)
    facespec.append((list(mats).index(mat),smooth))

def sweep(j,mat,rings,smooth=False,trim=None,mix=None):
    n=len(rings[0])
    rows=[[point(j,p,mix(i) if mix else None) for p in row] for i,row in enumerate(rings)]
    poly(rows[0],mat)
    for k,(a,b) in enumerate(zip(rows,rows[1:])):
        for i in range(n):
            u=(i+1)%n
            poly((a[i],a[u],b[u],b[i]),trim if trim and k==len(rows)-2 else mat,smooth)
    poly(rows[-1][::-1],mat)

def loft(j,mat,profile,n=12,power=.79,chip=0,mix=None,smooth=True):
    def curve(x):
        return abs(x)**power*(1 if x>0 else -1)
    rows=[]
    for y,w,d,*offset in profile:
        x,z=(offset+[0,0])[:2]
        row=[]
        for i in range(n):
            a=2*pi*i/n
            k=1+chip*rng.uniform(-1,1)
            row.append((x+w*curve(cos(a))*k,y+chip*w*rng.uniform(-.4,.4),z+d*curve(sin(a))*k))
        rows.append(row)
    sweep(j,mat,rows,smooth,mix=mix)

def plate(j,mat,pts,depth,trim=None,bevel=.13):
    # Rim and faceted boundary follow the slanted front plane.
    pts=[Vector(p) for p in pts]
    c=sum(pts,Vector())/len(pts)
    v=Vector((0,0,depth))
    sweep(j,mat,[[p+v for p in pts],[p+v*.22 for p in pts],
                 [p.lerp(c,bevel) for p in pts]],trim=trim)

def pipe(j,mat,r,*points,n=6):
    for p,q in zip(points,points[1:]):
        p,q=Vector(p),Vector(q)
        axis=(q-p).normalized()
        x=axis.orthogonal().normalized()*r
        z=axis.cross(x)
        ring=[x*cos(t*2*pi/n)+z*sin(t*2*pi/n) for t in range(n)]
        sweep(j,mat,[[a+b for a in ring] for b in (p,q)],True)

def collar(j,mat,y,r,d,h,x=0,z=0,n=14):
    loft(j,mat,[(y+h*t,r*k,d*k,x,z) for t,k in [(-.5,.94),(-.32,1),(.32,1),(.5,.94)]],n,.82)


def assemble():
    # Single weighted surface. Recalculate disconnected shells independently.
    mesh=bpy.data.meshes.new(title)
    mesh.from_pydata(verts,[],faces)
    for mat in mats.values():
        mesh.materials.append(mat)
    for f,(index,smooth) in zip(mesh.polygons,facespec):
        f.material_index=index
        f.use_smooth=smooth
    bm=bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:])
    bm.to_mesh(mesh)
    bm.free()
    obj=bpy.data.objects.new(title,mesh)
    scene.collection.objects.link(obj)
    obj.parent=rig
    for j in joints:
        obj.vertex_groups.new(name=j['name'])
    for i,row in enumerate(weights):
        for name,value in row:
            obj.vertex_groups[name].add([i],value,'REPLACE')
    obj.modifiers.new('Rig','ARMATURE').object=rig

    rig.animation_data_create()

def take(label,frames):
    action=bpy.data.actions.new(label)
    action.use_fake_user=True
    rig.animation_data.action=action
    for b in rig.pose.bones:
        b.rotation_mode='QUATERNION'
        b.rotation_quaternion.identity()
    for t,values in frames:
        for name,angles in values.items():
            b=rig.pose.bones[name]
            q=Euler(tuple(map(radians,angles)),'XYZ').to_quaternion()
            if q.dot(b.rotation_quaternion)<0:q.negate()
            b.rotation_quaternion=q
            b.keyframe_insert('rotation_quaternion',frame=t,group=name)
    for curve in action.fcurves:
        for k in curve.keyframe_points:
            k.interpolation='BEZIER'
            k.handle_left_type=k.handle_right_type='AUTO_CLAMPED'
    rig.animation_data.action=None

def export(end):
    scene.frame_start=0
    scene.frame_end=end
    rig.animation_data.action=bpy.data.actions['Breath']
    scene.frame_set(0)
    if source:
        bpy.ops.wm.save_as_mainfile(filepath=str(Path(source).resolve()))
    bpy.ops.export_scene.gltf(filepath=str(out/(title.lower()+'.glb')),export_format='GLB',export_animations=True,
        export_animation_mode='ACTIONS',export_force_sampling=True,export_optimize_animation_size=True,
        export_def_bones=True,export_skins=True,export_yup=True)
