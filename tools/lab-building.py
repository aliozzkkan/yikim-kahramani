"""Koru 24 · rebuild with Blender 4.3 from the repository root.
blender -b -t 4 --factory-startup -P tools/lab-building.py [-- /tmp/koru.png]
Editable asset library and reference elevations. Rooms are placed by lab-rooms.js.
"""
from math import pi, sin, cos
from pathlib import Path
import random
import sys

import bpy
from mathutils import Vector

root = Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'


def collection(name):
    col = bpy.data.collections.new(name)
    scene.collection.children.link(col)
    return col


def xyz(x, y, z):
    # Author in engine coordinates. glTF's Y-up export undoes this conversion.
    return x, -z, y


def linear(hexcode):
    def channel(n):
        c = n / 255
        return c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
    return tuple(channel((hexcode >> s) & 255) for s in (16, 8, 0)) + (1,)


def material(name):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    return mat, mat.node_tree.nodes.get('Principled BSDF')


paint, shader = material('Koru 24 · taş, ahşap ve demir')
paint.use_backface_culling = True
shader.inputs['Roughness'].default_value = .71
node = paint.node_tree.nodes.new('ShaderNodeVertexColor')
node.layer_name = 'Tint'
paint.node_tree.links.new(node.outputs['Color'], shader.inputs['Base Color'])
class Mesh:
    """Flat-shaded solids and relief in metres with per-face sRGB pigments."""
    def __init__(self):
        self.points, self.faces, self.colors = [], [], []

    def points_at(self, points):
        first = len(self.points)
        self.points.extend(xyz(*p) for p in points)
        return tuple(range(first, len(self.points)))

    def polygon(self, c, ids):
        self.faces.append(ids)
        self.colors.append(c)

    def face(self, c, *points):
        self.polygon(c, self.points_at(points))

    def prism(self, c, xy, back, front, omit=()):
        a = self.points_at((x,y,back) for x,y in xy)
        b = self.points_at((x,y,front) for x,y in xy)
        self.polygon(c, b)
        self.polygon(c, a[::-1])
        for i in range(len(a)):
            if i not in omit:
                self.polygon(c, (a[i-1], a[i], b[i], b[i-1]))

    def box(self, c, x, y, w, h, back, front, omit=()):
        l, r, b, t = x - w/2, x + w/2, y - h/2, y + h/2
        self.prism(c, [(l,b), (r,b), (r,t), (l,t)], back, front, omit)

    def band(self, w, profile, x=0):
        """Extrude a moulding, profile ordered from underside to top."""
        a = self.points_at((x-w/2, y, z) for y, z, _ in profile)
        b = self.points_at((x+w/2, y, z) for y, z, _ in profile)
        self.polygon(profile[0][2], a)
        self.polygon(profile[0][2], b[::-1])
        for i, (_, _, c) in enumerate(profile):
            self.polygon(c, (a[i-1], b[i-1], b[i], a[i]))

    def line(self, c, p, q, thickness, back, front):
        x, y = p
        u, v = q
        d = thickness / (2*((x-u)**2 + (y-v)**2)**.5)
        a, b = d*(y-v), d*(u-x)
        pts = [(x-a,y-b), (u-a,v-b), (u+a,v+b), (x+a,y+b)]
        if back == front:  # cast iron ribbon
            self.face(c, *((i,j,front) for i,j in pts))
            self.face(c, *((i,j,back) for i,j in reversed(pts)))
        elif back is None:  # brass inlay flush against a solid panel
            self.face(c, *((i, j, front) for i, j in pts))
        else:
            self.prism(c, pts, back, front)

    def data(self, name):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.points, [], self.faces)
        mesh.materials.append(paint)
        tint = mesh.color_attributes.new(name='Tint', type='BYTE_COLOR', domain='CORNER')
        for f, c in zip(mesh.polygons, self.colors):
            value = linear(c)
            for i in f.loop_indices:
                tint.data[i].color = value
        mesh.update()
        assert not mesh.validate(), name
        return mesh


# Bay origin at threshold, positive depth faces the street.
stone, cream, sand, shadow = 0xD7D2C5, 0xF6F4EA, 0xB4ADA1, 0x726D64
iron, night, zinc, ash = 0x243039, 0x12191E, 0x69757A, 0x434C50
oak, teak, brass, light = 0xAB7044, 0x71422A, 0xD4AB6A, 0xFFE5A3
red = 0xD32332

# Convert the Blender font outlines into front-facing, indexed triangles.
def letters(m, word, y, z, height, ink):
    text = bpy.data.curves.new('Enamel', 'FONT')
    text.body, text.align_x, text.align_y = word, 'CENTER', 'CENTER'
    text.space_character, text.resolution_u = 1.17, 4
    obj = bpy.data.objects.new('Enamel',text)
    scene.collection.objects.link(obj)
    bpy.context.view_layer.update()
    mesh = obj.to_mesh()
    verts = [v.co for v in mesh.vertices]
    top, bottom = max(v.y for v in verts), min(v.y for v in verts)
    scale = min(height/(top-bottom),3.63/(2*max(abs(v.x) for v in verts)))
    for tri in mesh.loop_triangles:
        if tri.normal.z > .99 and tri.area > .000001:
            m.face(ink,*((v.x*scale,y+(v.y-(top+bottom)*.5)*scale,z) for v in (verts[k] for k in tri.vertices)))
    obj.to_mesh_clear()
    bpy.data.objects.remove(obj,do_unlink=True)
    bpy.data.curves.remove(text)


def lintel(m):
    m.band(4, [(2.71,.14,shadow),(2.71,.36,shadow),(2.78,.39,sand),
               (3.15,.39,cream),(3.15,.33,stone),(3.2,.33,iron),(3.2,.14,sand)])
    for s in (-1,1):
        m.box(stone, s*1.853, 1.355, .294, 2.71, .18, .318)
        m.box(sand, s*1.684, 1.355, .04, 2.71, .14, .287)


def upper(door=False, fins=False):
    m = Mesh()
    lintel(m)
    lo, hi = (.11,2.365) if door else (.66,2.2)
    y, h = (hi+lo)/2, hi-lo
    m.box(night, 0, y, .055, h, -.07, .117)
    # Silikon fitil, damlalık, menteşe ve panjur yuvası
    for s in (-1,1):
        m.box(night,s*.795,y,.026,h-.06,.135,.177)
        for level in [lo+.24,hi-.54]:
            m.box(ash,s*.8,level,.066,.122,.177,.226)
            m.box(zinc,s*.8,level,.031,.081,.226,.245)
    m.box(ash,0,hi+.057,1.98,.032,.201,.313)
    m.box(zinc,0,lo-.105,1.952,.02,.331,.356)
    m.box(zinc, .017, y, .013, h, .117, .121)
    m.box(iron, 0, hi-.325, 1.724, .044, -.054, .109)
    m.box(iron, 0, hi, 1.88, .102, -.08, .199)
    m.box(iron, 0, lo, 1.91, .088, -.08, .215)
    m.box(sand, 0, lo-.066, 1.98, .069, .122, .357)
    m.box(cream, 0, hi+.102, 2, .089, .124, .36)
    for s in (-1,1):
        m.box(iron, s*.865, y, .097, h, -.085, .195)
        m.box(zinc, s*.828, y, .012, h, .195, .20)
        m.box(brass, s*.087, 1.19, .026, .153, .04, .139)
        m.box(shadow, s*.957, y, .085, h+.09, .127, .275)
        if fins or door:
            m.box(night, s*1.322, 1.355, .636, 2.71, .126, .174)
            for i in range(6):
                m.box((oak,teak,0x975B39)[i%3],s*(1.052+i*.107),1.355,.076,2.708,.174,.278)
        else:
            for i in range(3):
                m.box((stone,cream,stone)[i], s*1.314, .45+.903*i, .62, .893, .128, .196)
    if not door:
        m.box(iron, 0, .123, 1.94, .246, .126, .21)
        for i in range(4):
            m.box(ash, 0, .035+i*.055, 1.89, .019, .21, .233)
    return m


def terrace():
    m = Mesh()
    m.band(3.94,[(-.22,-.72,shadow),(-.22,.69,sand),(-.18,.745,stone),
                 (-.032,.745,cream),(-.032,.72,iron),(0,.72,ash),(0,-.72,sand)])
    for s in (-1,1):
        for y in (.095,1.075):
            m.box(iron,s*1.89,y,.063,.066,-.683,.593)
        for i in range(9):
            z = -.628+i*.14
            m.box(iron,s*1.89,.54,.029,1.08,z,z+.03)
    return m


def rail():
    m=Mesh()
    for y in (.095,1.075):
        m.box(iron, 0, y, 3.84, .065, -.045, .034)
    for i in range(27):
        m.box(ash,(i-13)*.145,.54,.026,1.08,-.01,.017)
    for x in (-1.74,-.58,.58,1.74):
        m.box(iron,x,.044,.094,.088,-.049,.046)
        m.box(zinc,x,.047,.042,.033,.046,.05)
    m.box(teak,0,1.124,3.85,.038,-.05,.05)
    return m


def planter():
    m = Mesh()
    m.box(0x8E5842,0,.128,.96,.256,-.172,.172)
    m.box(0xB87251,0,.243,1,.05,-.19,.19)
    m.box(0x342829,0,.271,.91,.016,-.14,.14)
    rand = random.Random(24)
    for i in range(36):
        a, b, t = rand.uniform(-.42,.42),rand.uniform(-.115,.115),rand.uniform(0,6.28)
        x,z = a+.13*sin(t),b+.1*cos(t)
        height=rand.uniform(.35,.72)
        c = rand.choice([0x426443,0x73974E,0x51794B,0x90A451])
        tip=(x,height,z)
        pts=[(a,.27,b),(x-.06,height-.11,z+.04),tip,(x+.06,height-.09,z-.02)]
        for tri in ((0,1,2),(2,3,0)):
            m.face(c,*(pts[k] for k in tri))
            m.face(c,*(pts[k] for k in reversed(tri)))
        if i%5==0:
            m.box(0xCA3F39,x,height,.073,.055,z,z+.05)
    return m


def shop(brand='',emblem=False):
    m = Mesh()
    ink, fascia = (red,cream) if brand=='ECZANE' else (light,teak) if brand else (brass,iron)
    for s in (-1,1):
        m.box(ash, s*1.85, 1.21, .3, 2.42, .13, .311)
        m.box(iron, s*1.68, 1.21, .097, 2.42, -.09, .215)
        m.box(iron, s*.794, 1.28, .057, 2.26, -.065, .13)
        m.box(brass, s*1.785, 1.21, .019, 2.42, .311, .323)
    for y in (.22,2.057,2.405):
        m.box(iron, 0, y, 3.45, .061, -.06, .167)
    m.box(ash, 0, .102, 3.44,.204,.126,.247)
    m.box(fascia,0,2.78,4,.71,.124,.412)
    m.box(ink,0,3.128,4,.055,.414,.495)
    m.box(iron,0,2.42,3.996,.083,.17,.91)
    m.box(ink,0,2.374,3.87,.023,.825,.87)
    if emblem:
        if brand=='ECZANE':
            m.box(red,0,2.764,.49,.488,.414,.44)
            letters(m,'E',2.769,.446,.372,cream)
        else:
            m.prism(cream,[(-.16,2.592),(.16,2.592),(.26,2.844),(-.26,2.844)],.413,.438)
            m.box(brass,0,2.552,.63,.042,.414,.436)
            for i in (-1,0,1):
                m.line(cream,(i*.109-.024,2.882),(i*.109+.036,3.023),.029,None,.44)
        for sign in (-1,1):
            m.box(ink,sign*1.1,2.762,1.31,.021,.414,.426)
    elif brand:
        letters(m,brand,2.738,.423,.364,ink)
    else:
        for i in range(14):
            m.box(ash,(i-6.5)*.264,2.775,.221,.541,.412,.439)
    return m


def entry():
    m = Mesh()
    for s in (-1,1):
        m.box(ash,s*1.61,1.195,.78,2.39,-.24,.347)
        m.box(night,s*1.222,1.19,.095,2.38,-.27,.381)
        m.box(light,s*1.818,1.215,.038,1.87,.347,.36)
        for i in range(5):
            m.box(oak,s*(1.317+i*.1),1.19,.071,2.38,.347,.398)
    m.box(night,1.446,1.336,.285,.54,.398,.434)
    m.box(zinc,1.446,1.43,.216,.183,.434,.443)
    for i in range(5):
        m.box(brass,1.446,1.115+i*.043,.154,.016,.434,.45)
    m.box(iron,0,2.786,4,.811,.14,.551)
    m.box(night,0,2.402,3.86,.15,.01,1.36)
    m.box(brass,0,2.417,3.865,.069,1.36,1.384)
    m.box(light,0,2.318,2.729,.012,1.203,1.259)
    letters(m,'KORU 24',2.812,.562,.415,light)
    return m


def drape():
    m=Mesh()
    m.box(brass,0,2.508,2.256,.042,-.278,-.241)
    for sign in (-1,1):
        for i in range(10):
            x=sign*(.643+.048*i)
            z=-.261+.058*(i%2)
            a=(x,.112,z)
            b=(x+sign*.048,.108,-.464-z)
            t=(x+sign*.048,2.501,-.464-z)
            u=(x,2.501,z)
            c=cream if i%2 else sand
            m.face(c,a,b,t,u)
            m.face(c,u,t,b,a)
    return m


def cap():
    m=Mesh()
    m.box(stone,0,.268,4,.536,-.19,.281)
    m.box(iron,0,.556,4,.058,-.232,.344)
    m.box(zinc,0,.592,4,.026,-.25,.346)
    return m


def cushion(m,c,x,y,w,h,b,f):
    r = min(.065,h*.23)
    a,l,d,u = x-w/2,x+w/2,y-h/2,y+h/2
    m.prism(c,[(a+r,d),(l-r,d),(l,d+r),(l,u-r),(l-r,u),(a+r,u),(a,u-r),(a,d+r)],b,f)


def sofa():
    m=Mesh()
    for s in (-1,1):
        for z in (-.386,.299):
            m.box(teak,s*.941,.098,.089,.196,z,z+.09)
        cushion(m,0x3E6D69,s*1.021,.418,.227,.503,-.46,.46)
        cushion(m,0x668C83,s*.452,.409,.892,.197,-.214,.454)
        cushion(m,0x517C75,s*.452,.68,.886,.53,-.445,-.201)
        cushion(m,0xE0A058 if s>0 else 0xDCCDB0,s*.668,.682,.388,.374,-.183,.034)
    cushion(m,0x345550,0,.267,2.05,.219,-.443,.442)
    return m


def bed():
    m=Mesh()
    m.box(teak,0,.159,1.745,.318,-1.022,1.022)
    cushion(m,oak,0,.512,1.814,1.024,-1.107,-.961)
    cushion(m,cream,0,.45,1.71,.262,-.96,1.025)
    cushion(m,0x637D93,0,.521,1.752,.246,-.328,1.064)
    cushion(m,0xD5A466,0,.617,1.77,.116,.631,.926)
    for s in (-1,1):
        cushion(m,0xEEEADD,s*.43,.65,.718,.157,-.93,-.411)
    return m


def kitchen():
    m=Mesh()
    m.box(ash,0,.44,3,.88,-.338,.314)
    m.box(cream,0,.924,3.06,.093,-.34,.348)
    m.box(sand,0,1.31,3,.68,-.332,-.281)
    for i in range(5):
        x = (i-2)*.599
        m.box(oak,x,.471,.581,.788,.314,.338)
        m.box(stone,x,1.986,.579,.76,-.33,.014)
        m.box(iron,x,.791,.207,.026,.338,.376)
    m.box(night,-1.19,.467,.555,.564,.338,.38)
    m.box(iron,-1.19,.978,.599,.019,-.241,.29)
    m.box(zinc,.592,.978,.719,.019,-.253,.28)
    m.box(zinc,.586,1.093,.036,.262,-.19,-.15)
    m.box(zinc,.586,1.218,.036,.031,-.15,.076)
    return m


def shelf():
    m=Mesh()
    m.box(teak,0,1.075,1.56,2.15,-.212,-.15)
    for x in (-.76,.76):
        m.box(oak,x,1.075,.048,2.15,-.157,.22)
    for i in range(6):
        y=.085+i*.394
        m.box(oak,0,y,1.49,.052,-.147,.215)
        for k in range(5 if i<5 else 0):
            if (i+k)%6==1:
                continue
            h=.251+(i*k%4)*.026
            m.box([0x556875,cream,0xB35742,brass,0x39716B][(k+i)%5], (k-2)*.287, y+.026+h/2,.252,h,-.105,.171)
            x = (k-2)*.287
            for offset in (-.06,.03,.084):
                m.line(teak,(x+offset,y+.026),(x+offset,y+h+.026),.007,None,.175)
            m.line(brass,(x-.123,y+h-.042),(x+.123,y+h-.042),.013,None,.18)
    return m


def hvac():
    m=Mesh()
    for x in (-.77,.77):
        m.box(iron,x,.112,.154,.224,-.66,.66)
    m.box(sand,0,.804,2.195,1.16,-.59,.59)
    m.box(cream,0,1.413,2.28,.088,-.636,.636)
    for i in range(13):
        m.box(ash,0,.312+i*.079,1.824,.039,.59,.628)
    for x in (-.581,.581):
        m.box(iron,x,1.465,.972,.025,-.486,.49)
        for i in range(7):
            m.box(zinc,x-.411+i*.137,1.49,.026,.025,-.48,.48)
    return m


def table():
    m=Mesh()
    for x in (-.625,.625):
        for z in (-.352,.275):
            m.box(iron,x,.361,.067,.722,z,z+.07)
    m.box(oak,0,.746,1.487,.075,-.43,.43)
    m.box(cream,.282,.811,.32,.055,-.15,.174)
    m.box(0x5D7685,.297,.86,.29,.042,-.128,.162)
    return m


def place(col, name, data, center=(0,0,0), angle=0):
    obj = bpy.data.objects.new(name, data)
    col.objects.link(obj)
    obj.location = xyz(*center)
    obj.rotation_euler.z = angle
    return obj


source = collection('01 · GLB kaynakları')
modules = {}
for name, model in [('labWindow',upper(False)), ('labBalcony',upper(True)),
                    ('labShop',shop()), ('labFins',upper(fins=True)), ('labDeck',terrace()),
                    ('labCafe',shop('KAHVE')), ('labRx',shop('ECZANE')),
                    ('labRail',rail()), ('labDrape',drape()),
                    ('labCup',shop('KAHVE',True)), ('labCross',shop('ECZANE',True)),
                    ('labPlant',planter()), ('labSofa',sofa()), ('labBed',bed()),
                    ('labKitchen',kitchen()), ('labShelf',shelf()), ('labTable',table()),
                    ('labHvac',hvac()), ('labEntry',entry()), ('labCap',cap())]:
    data = model.data(name)
    print(name, len(data.loop_triangles), 'tris')
    modules[name] = data
    place(source, name, data).select_set(True)
bpy.ops.export_scene.gltf(filepath=str(root/'assets/lab.glb'), export_format='GLB',
                          use_selection=True, export_animations=False,
                          export_vertex_color='ACTIVE', export_texcoords=False)
(root/'assets/lab.glb').chmod(0o644)
source.hide_render = True
source.hide_viewport = True


# The remaining collections only exist in Lab.blend. Instances share their
# source so editing an individual motif updates all four façades.
shell = collection('02 · Oyun taşıyıcı sistemi / referans')
skin = collection('03 · Cephe ve çatı')
studio = collection('04 · Gün ışığı ve kamera')
glass, glass_shader = material('Cam / referans')
glass_shader.inputs['Base Color'].default_value = linear(0x48606B)
glass_shader.inputs['Roughness'].default_value = .16
glass_shader.inputs['Metallic'].default_value = .57
glass_shader.inputs['Transmission Weight'].default_value = .29


def frame(ground,door=False):
    wall, panes = Mesh(), Mesh()
    mid, high = (.22,2.42) if ground else (.11,2.365) if door else (.66,2.2)
    radius = 1.725 if ground else .8625
    plaster = 0xE6E1D7
    wall.box(plaster, 0, mid/2, 3.45, mid, -.125, .125)
    wall.box(plaster, 0, (2.75+high)/2, 3.45, 2.75-high, -.125, .125)
    if not ground:
        for sign in (-1,1):
            wall.box(plaster, sign*1.29375, (mid+high)/2, .8625, high-mid, -.125, .125)
    panes.box(0x49616B, 0, (mid+high)/2, 2*radius, high-mid, -.03, .03)
    pane = panes.data('Cam')
    pane.materials[0] = glass
    return wall.data('Dolgu'), pane


upper_wall, shop_wall = frame(False), frame(True)
door_wall = frame(False,True)
struct = Mesh()
for x in range(-10,11,4):
    for z in range(-8,9,4):
        struct.box(sand, x, 9.6, .55, 19.2, z-.275, z+.275)
for level in range(1,7):
    height = level*3.2
    struct.box(0xAD9482, 0, height-.085, 20, .17, -8, 8)
    for x in range(-10,11,4):
        struct.box(shadow, x, height-.225, .45, .45, -8, 8)
    for z in range(-8,9,4):
        struct.box(shadow, 0, height-.225, 20, .45, z-.225, z+.225)
place(shell,'Kolon, döşeme ve kirişler',struct.data('Betonarme'))
for side in range(4):
    longitudinal = side%2 == 0
    count = 5 if longitudinal else 4
    depth, angle = 8 if longitudinal else 10, side*pi/2
    for bay in range(count):
        along = (bay-(count-1)/2)*4
        x = along*cos(angle)+depth*sin(angle)
        z = depth*cos(angle)-along*sin(angle)
        for level in range(6):
            center = x, level*3.2, z
            entrance = longitudinal and bay == 2 and level == 0
            balcony = bay in (1,3) if longitudinal else bay in (1,2) and level%2
            if entrance:
                kind = 'labEntry'
            else:
                for data in (door_wall if level and balcony else upper_wall if level else shop_wall):
                    place(shell, data.name, data, center, angle)
                if not level:
                    kind = ('labCafe','labCup',None,'labCross','labRx')[bay] if side == 0 else 'labShop'
                elif balcony:
                    kind = 'labBalcony'
                    deck = x+.94*sin(angle),level*3.2,z+.94*cos(angle)
                    place(skin, 'Balkon', modules['labDeck'], deck, angle)
                    guard = x+1.57*sin(angle),level*3.2,z+1.57*cos(angle)
                    place(skin, 'Korkuluk', modules['labRail'], guard, angle)
                else:
                    kind = 'labFins' if longitudinal and bay == 2 else 'labWindow'
            if level and (level+bay)%3:
                place(skin, 'Perde', modules['labDrape'], center, angle)
            place(skin, kind, modules[kind], center, angle)
        place(skin,'Saçak',modules['labCap'],(x,19.2,z),angle)


floor = Mesh()
floor.box(0xB19F8B, 0, -.11, 500, .22, -250, 250)
place(studio, 'Zemin', floor.data('Zemin'))
sun = place(studio, 'İkindi', bpy.data.lights.new('İkindi','SUN'), (-13,30,24))
sun.rotation_euler = (-sun.location).to_track_quat('-Z','Y').to_euler()
sun.data.energy = 3.6
sun.data.angle = .109
sun.data.color = (1.0,.89,.76)
scene.world = bpy.data.worlds.new('Gökyüzü')
scene.world.use_nodes = True
sky = scene.world.node_tree.nodes.get('Background')
sky.inputs[0].default_value = (.54,.72,1,1)
sky.inputs[1].default_value = .75
camera = place(studio, 'Pera', bpy.data.cameras.new('Pera'), (21,11.5,43))
camera.rotation_euler = (Vector(xyz(0,8,0))-camera.location).to_track_quat('-Z','Y').to_euler()
camera.data.lens = 46
scene.camera = camera
scene.render.engine = 'CYCLES'
scene.cycles.use_denoising = False
scene.cycles.samples = 12
scene.cycles.max_bounces = 3
scene.render.resolution_x, scene.render.resolution_y = 1152,864
scene.render.resolution_percentage = 100
scene.view_settings.look = 'AgX - Medium High Contrast'
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == 'VIEW_3D':
            view = area.spaces.active
            view.region_3d.view_perspective = 'CAMERA'
            view.overlay.show_overlays = False
            view.shading.color_type = 'VERTEX'
            view.shading.show_cavity = True
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(root/'tools/Lab.blend'), compress=True)
if '--' in sys.argv:
    scene.render.filepath = sys.argv[sys.argv.index('--')+1]
    bpy.ops.render.render(write_still=True)
