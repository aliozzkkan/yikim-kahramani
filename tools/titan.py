"""Titan / Ocak muhafızı. Run with sh tools/titan.sh [destination.blend]."""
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

arm = bpy.data.armatures.new('Titan')
rig = bpy.data.objects.new('Ocak',arm)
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
coal=surface('Coal',(.022,.017,.021),.88,.08)
basalt=surface('Basalt',(.079,.064,.066),.76,.13)
slate=surface('Slate',(.135,.124,.121),.69,.19)
steel=surface('Gunmetal',(.061,.073,.09),.32,.78)
bronze=surface('Bronze',(.43,.158,.047),.39,.78)
edge=surface('Edge',(.74,.373,.112),.29,.71)
ember=surface('Ember',(1,.103,.004),.32,.04,3.7)
hot=surface('Core',(1,.55,.122),.25,.04,5.3)
leather=surface('Leather',(.095,.02,.016),.73,.09)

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

def stone(j,mat,x,y,z,w,h,d,tilt=0,n=9):
    loft(j,mat,[(y+h*t,w*k,d*k,x+tilt*t,z+t*6) for t,k in
                [(-1,.42),(-.67,.86),(-.12,1),(.64,.92),(1,.54)]],n,.72,.098,smooth=False)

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

def seal(j,x,y,z,r,front):
    # An inset volcanic vent, carried by the sternum or spine.
    for i,(size,mat) in enumerate([(1,steel),(.93,bronze),(.83,coal),(.69,ember),(.52,hot)]):
        pts=[(x+cos(a*pi/3)*r*size,y+sin(a*pi/3)*r*size,z+front*i*6) for a in range(6)]
        plate(j,mat,pts,-front*14,edge if i==1 else None,.1)
    for a in (0,2,4):
        pipe(j,steel,r*.08,(x,y,z+front*31),(x+r*cos(a*pi/3),y+r*sin(a*pi/3),z+front*31))

# Pelvis, load-bearing core and individually overlapping obliques.
loft('root',coal,[(-74,117,90),(2,209,153),(110,215,144),(152,188,122)],16)
loft('torso',coal,[(95,178,125),(173,186,122),(269,207,140),(378,278,165),
                  (482,326,177),(553,294,148),(612,190,115),(656,102,92)],20,.87,.024,
     mix=lambda i:('waist',(.94,.72,.32,.1)[i]) if i<4 else None)
collar('waist',leather,-13,221,157,82)
for i in (-1,1):
    collar('waist',bronze,-13+i*32,222,158,11)
plate('waist',steel,[(-76,28,-161),(76,28,-161),(67,-44,-165),(0,-73,-171),(-67,-44,-165)],31,bronze)
plate('waist',ember,[(-35,4,-169),(0,-16,-183),(35,4,-169),(0,-43,-180)],8)
loft('neck',basalt,[(-48,129,111),(26,102,98),(107,95,100)],12,chip=.05)
# Crown and a single recessed visor, no human face.
loft('head',coal,[(-126,65,79,0,-25),(-66,115,106,0,-17),(42,123,124),(102,98,103),(134,56,64)],12,.68,.038)
plate('head',steel,[(-66,-18,-136),(0,-5,-164),(66,-18,-136),(49,-103,-123),(0,-135,-142),(-49,-103,-123)],54,bronze)
for s in (-1,1):
    def side(j,mat,pts,depth=28,trim=None):
        plate(j,mat,[(s*x,y,z) for x,y,z in pts],depth,trim)
    side('head',slate,[(2,15,-152),(105,44,-96),(94,96,-93),(22,128,-96)],72,basalt)
    side('head',bronze,[(0,16,-158),(116,48,-103),(122,21,-92),(32,0,-154)],24,edge)
    side('head',hot,[(14,-3,-151),(91,17,-117),(69,-5,-134),(28,-15,-153)],10)
    side('head',basalt,[(77,-9,-137),(122,3,-93),(110,-66,-80),(58,-110,-130)],47,steel)
    stone('head',slate,s*91,64,34,38,72,78,-s*21)
    for u in (19,38):
        pipe('head',coal,5,(s*u,-36,-161+u*.32),(s*u*.82,-94,-153+u*.29))
    # Pectoral and scapular masses, collarbones and vein channels.
    stone('clavicle'+str(s),basalt,s*118,5,31,151,111,128,-44*s,12)
    for i in range(3):
        stone('torso',basalt if i%2 else slate,s*78,223+i*61,-127,70+i*5,40,48,s*11,10)
        stone('torso',basalt,s*(157+i*20),221+i*56,-21,66,61,107,s*32)
        stone('torso',basalt,s*(103+i*12),242+i*54,108,98,57,64,s*24)
    for front in (-1,1):
        side('torso',basalt if front<0 else slate,[(11,534,front*195),(106,590,front*171),
            (264,556,front*129),(309,482,front*118),(262,402,front*169),(116,381,front*199),
            (22,411,front*204)],-front*105,slate if front<0 else basalt)
        side('torso',steel,[(26,530,front*207),(199,598,front*163),(263,568,front*154),
            (64,472,front*224)],-front*33,bronze)
        pipe('torso',ember,5,(s*45,438,front*212),(s*107,399,front*208),
             (s*183,428,front*192),(s*210,425,front*190),(s*253,467,front*171))
        for i in range(3):
            side('torso',bronze,[(25,329-i*60,front*174),(134,361-i*60,front*165),
                (120,346-i*60,front*164),(15,305-i*60,front*177)],-front*17,edge)
    # Arm and hand. One shoulder has bronze armour over its natural basalt ridge.
    armj='arm'+str(s)
    elbow='elbow'+str(s)
    hand='hand'+str(s)
    kit='kit'+str(s)
    loft(armj,coal,[(-334,75,81),(-250,104,104),(-143,121,131),(-23,142,140),(65,132,125),(111,95,97)],14)
    stone(armj,basalt,s*17,-162,-73,100,119,78,s*11,11)
    stone(armj,slate,s*38,-146,66,82,142,83,s*24)
    stone(armj,basalt,s*33,20,0,167,148,179,s*12,12)
    collar(armj,steel,-239,111,114,41)
    collar(armj,bronze,-249,114,116,9)
    for i in range(3):
        stone(kit,slate if i==1 else basalt,s*(i*53-44),12-i*28,(i-1)*56,78,97+i*8,93,s*(22+i*16))
    if s==1:
        loft(kit,steel,[(-149,139,165),(-104,168,202),(-24,161,199),(33,124,166),(95,65,91)],12,.71)
        collar(kit,bronze,-105,173,208,29,n=12)
        collar(kit,edge,-96,174,209,7,n=12)
        for z in (-108,0,108):
            stone(kit,bronze,33,33,z,59,86,48,39,7)
    else:
        for z in (-105,30,116):
            stone(kit,basalt,-38,40,z,75,110,67,-65)
    for face in (-1,1):
        pipe(kit,ember,6,(s*8,-65,face*202),(s*45,-56,face*197),(s*64,-14,face*183),(s*97,8,face*162))
    loft(elbow,coal,[(-277,65,71),(-215,91,94),(-139,116,127),(-58,125,125),(24,85,93)],13)
    stone(elbow,basalt,s*51,-111,1,97,135,132,-16*s)
    for face in (-1,1):
        side(elbow,steel if s<0 else basalt,[(-43,-57,face*128),(108,-28,face*107),
             (136,-86,face*81),(75,-219,face*78),(-32,-195,face*97)],-face*55,bronze)
        pipe(elbow,ember,6,(s*83,-59,face*119),(s*17,-105,face*136),(s*60,-140,face*116),(s*34,-185,face*104))
    for y,w in [(-214,99),(-241,90)]:
        collar(elbow,bronze,y,w,w,24)
        collar(elbow,edge,y+6,w+2,w+2,5)
    loft(hand,basalt,[(-126,42,76),(-75,64,87),(-18,60,88),(17,59,69)],12,.62)
    stone(hand,steel,s*49,-55,0,32,58,78)
    for i,lens in enumerate(((73,46,34),(78,50,38),(73,48,36),(59,38,32))):
        for k,size in enumerate(lens):
            digit=f'digit{s}_{i}_{k}'
            loft(digit,slate if k==0 else basalt,[(-size-5,15,14),(-size*.66,21,19),(-6,21,20),(9,15,16)],8,.63)
            if k==0:
                stone(digit,bronze,s*17,-16,0,13,25,19,0,7)
    for key,l in [('thumb',69),('thumbTip',52)]:
        loft(key+str(s),basalt,[(-l,19,17),(-l*.5,32,28),(9,27,29)],9)
    leg='leg'+str(s)
    knee='knee'+str(s)
    foot='ankle'+str(s)
    loft(leg,coal,[(-441,63,66),(-346,98,99),(-213,127,130),(-102,126,133),(36,107,119)],15)
    stone(leg,basalt,s*25,-199,-62,101,166,89,s*27,12)
    stone(leg,slate,s*61,-137,39,91,144,100,s*11,11)
    side(leg,steel,[(27,-21,-135),(146,-57,-96),(129,-208,-88),(74,-243,-138)],57,bronze)
    collar(leg,leather,-309,114,126,48)
    loft(knee,coal,[(-413,69,74),(-313,79,95),(-115,109,113),(34,77,78)],12)
    stone(knee,slate,0,-135,54,103,125,79)
    plate(knee,basalt,[(-82,21,-84),(0,73,-121),(82,21,-84),(67,-80,-109),
          (40,-303,-99),(0,-349,-118),(-54,-304,-101),(-90,-70,-111)],82,steel)
    pipe(knee,ember,5,(s*53,-61,-124),(s*16,-98,-134),(s*33,-136,-126),(s*9,-214,-123))
    collar(knee,bronze,-343,92,106,32)
    loft(foot,basalt,[(-83,99,98,-0,-20),(-48,106,106,0,-14),(19,84,80),(48,69,71)],12,.57)
    collar(foot,steel,-75,107,107,24,z=-15)
    loft('toe'+str(s),slate,[(-35,102,58,0,-40),(-14,108,64,0,-41),(10,98,57,0,-36),(39,82,38,0,-26)],12,.54)
    collar('toe'+str(s),steel,-24,109,62,21,z=-41)
seal('torso',0,463,-222,77,-1)
seal('torso',0,479,214,66,1)
plate('head',steel,[(0,149,-63),(28,105,-126),(17,27,-157),(0,3,-167),(-17,27,-157),(-28,105,-126)],46,bronze)
# Single weighted surface. Recalculate disconnected shells independently.
mesh=bpy.data.meshes.new('Titan')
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
obj=bpy.data.objects.new('Titan',mesh)
scene.collection.objects.link(obj)
obj.parent=rig
for j in joints:
    obj.vertex_groups.new(name=j['name'])
for i,row in enumerate(weights):
    for name,value in row:
        obj.vertex_groups[name].add([i],value,'REPLACE')
obj.modifiers.new('Rig','ARMATURE').object=rig

# Each take uses the same bind axes. Values are local degrees in XYZ order.
# Opposing rotations of pelvis, chest and head keep the line of sight steady.
rig.animation_data_create()
def pose(chest,lead,off=None,legs=None):
    d={'torso':chest,'head':(-chest[0]*.74,-chest[1]*.64,-chest[2]*.8)}
    for s,v in ((1,lead),(-1,off if off else lead)):
        lift,spread,bend,twist=v
        d['arm'+str(s)]=(lift,s*twist,s*spread)
        d['elbow'+str(s)]=(bend,-s*twist*.63,-s*5)
        d['kit'+str(s)]=(-lift*.13,0,-s*spread*.46)
        d['hand'+str(s)]=(-.19*bend,s*twist*.24,-s*6)
        if legs:
            a,b=legs[int(s<0)]
            d['leg'+str(s)]=(a,-s*6,s*9)
            d['knee'+str(s)]=(b,0,0)
    return d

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

idle=pose((-10,5,-2),(-13,20,43,8),(-6,17,50,13))
take('Breath',[(0,idle),(38,pose((-5,7,1),(-17,23,48,11),(-7,18,55,15))),
               (64,pose((-8,2,-2),(-15,21,45,8),(-4,18,47,10))),(92,idle)])
step=pose((-22,16,5),(32,18,53,8),(-56,19,39,2))
take('Stride',[(0,step),(6,pose((-26,0,0),(-8,25,63,6),(-18,23,65,7))),
               (12,pose((-22,-16,-5),(-56,19,39,2),(32,18,53,8))),
               (18,pose((-26,0,0),(-18,23,65,7),(-8,25,63,6))),(24,step)])
take('Hammer',[(0,idle),(2,pose((-7,-29,9),(-38,53,99,18),(38,13,72,21))),
               (4,pose((-19,30,-9),(104,11,3,15),(-32,26,67,14))),
               (6,pose((-26,38,-11),(94,13,17,13),(-53,26,62,14))),
               (9,pose((-14,17,1),(4,16,65,22),(-23,26,80,15))),(12,idle)])
take('Cast',[(0,idle),(2,pose((13,-15,6),(137,41,58,14),(88,31,32,6))),
             (4,pose((7,1,0),(151,28,29,12),(129,33,17,21))),
             (6,pose((-29,16,-7),(111,9,7,14),(94,22,21,16))),
             (8,pose((-34,21,-6),(64,32,24,21),(45,27,44,18))),(11,idle)])
take('Fault',[(0,idle),(4,pose((16,0,0),(144,39,31,15))),
              (5,pose((-7,0,0),(121,42,16,19))),
              (7,pose((-56,0,0),(64,21,4,8))),
              (10,pose((-42,0,0),(32,35,18,6))),
              (14,pose((-19,0,0),(-18,58,42,7))),(18,idle)])
take('Leap',[(0,pose((-22,-18,8),(139,21,19,0),(-61,32,45,16),((63,-86),(-29,-13)))),
             (12,pose((-12,-11,3),(118,38,30,5),(-27,51,43,12),((71,-112),(25,-68)))),
             (23,pose((-24,3,-1),(57,61,40,5),(24,64,45,11),((33,-56),(16,-29))))])
take('Brace',[(0,pose((-21,0,0),(22,32,24,7))),(3,pose((-43,0,0),(31,51,52,4))),
              (8,pose((-17,2,4),(-13,28,30,11))),(13,idle)])
take('Ram',[(0,idle),(3,pose((-39,31,-21),(-24,32,123,25),(-57,19,24,11))),
            (8,pose((-34,25,-17),(-14,29,111,31),(-38,28,55,5))),(12,idle)])
scene.frame_start=0
scene.frame_end=92
rig.animation_data.action=bpy.data.actions['Breath']
scene.frame_set(0)
if source:
    bpy.ops.wm.save_as_mainfile(filepath=str(Path(source).resolve()))
bpy.ops.export_scene.gltf(filepath=str(out/'titan.glb'),export_format='GLB',export_animations=True,
    export_animation_mode='ACTIONS',export_force_sampling=True,export_optimize_animation_size=True,
    export_def_bones=True,export_skins=True,export_yup=True)
