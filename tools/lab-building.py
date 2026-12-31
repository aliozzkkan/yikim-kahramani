"""Pera apartmanı. Rebuild with Blender 4.3 from the repository root:
blender -b -t 4 --factory-startup -P tools/lab-building.py [-- /tmp/pera.png]
The five GLB meshes are local trim only. The .blend also contains the editable
building assembly and a separate proxy of the game's destructible shell.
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


paint, shader = material('Pera · taş, ahşap ve demir')
paint.use_backface_culling = True
shader.inputs['Roughness'].default_value = .71
node = paint.node_tree.nodes.new('ShaderNodeVertexColor')
node.layer_name = 'Tint'
paint.node_tree.links.new(node.outputs['Color'], shader.inputs['Base Color'])
stone, cream, sand, shadow = 0xE3C59F, 0xF6E2C0, 0xCDA77F, 0x8E684F
iron, green, jade, copper = 0x17292B, 0x1B4245, 0x336260, 0x55877C
walnut, honey, brass, gilt = 0x4E3023, 0x815035, 0xBD884F, 0xF1C97F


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


def belt(m, shop=False):
    # Continuous stringcourse covers the structural beam, split per bay.
    m.band(4, [(2.91,.184,sand), (2.91,.31,shadow), (2.965,.31,sand),
               (3.035,.41,stone), (3.12,.41,cream), (3.12,.345,stone),
               (3.18,.345,sand), (3.18,.184,stone)])
    for sign in (-1, 1):
        x = 1.8625*sign
        m.box(stone, x, 1.46, .275, 2.915, .15, .30)
        m.box(sand, x, .18, .275, .36, .29, .365)
        m.box(cream, x, .4, .275, .08, .29, .39)
        m.box(cream, x, 2.81, .275, .18, .295, .385)
        if shop:
            for k in range(7):
                m.box([sand,stone,stone][k%3], x, .595+.30*k, .275, .285, .299, .357)
        else:
            m.box(sand, x, 1.59, .107, 2.045, .297, .306)


def fanlight(m):
    # Segmental eyebrow with radiating glazing bars and a projecting key.
    def arc(k, rx, ry):
        a = pi*k/10
        return rx*cos(a), 2.22 + ry*sin(a)
    center = (0, 2.22)
    for k in range(10):
        lo, hi = arc(k,.89,.32), arc(k+1,.89,.32)
        m.face([green, jade, green, 0x204E52][k % 4],
               (*center,.166), (*lo,.166), (*hi,.166))
        if k and k != 5:
            m.line(brass, center, lo, .018, None, .175)
        m.prism(stone if k%3 else 0xEBD2AB,
                [lo, arc(k,1.065,.47), arc(k+1,1.065,.47), hi], .12, .253, omit=(1,3))
    m.prism(cream, [(-.104,2.49),(.104,2.49),(.166,2.745),(-.166,2.745)], .126, .332)
    m.prism(sand, [(0,2.516),(.083,2.634),(0,2.717),(-.083,2.634)], .331, .35)
    m.box(gilt, 0, 2.26, .16, .11, .164, .252)


def upper(balcony):
    m = Mesh()
    belt(m)
    fanlight(m)
    for sign in (-1, 1):
        m.box(stone, .955*sign, 1.424, .188, 1.61, .108, .238)
        m.box(cream, .885*sign, 1.425, .064, 1.593, .229, .265)
        m.box(cream, .965*sign, 2.194, .285, .102, .123, .309)
        m.box(walnut, .83*sign, 1.433, .083, 1.552, -.038, .149)
        if not balcony:
            # Hinges and louvres of the open timber shutters.
            x = 1.393 * sign
            m.box(green, x, 1.432, .472, 1.565, .13, .192)
            for k in range(14):
                y = .788 + k*.098
                m.face(jade if k%3 else 0x396866, (x-.191,y,.198), (x+.191,y,.198),
                       (x+.191,y+.072,.193), (x-.191,y+.072,.193))
            for y in (.763,1.43,2.092):
                m.box(iron, x-sign*.153, y, .223, .04, .188, .213)
            m.box(cream, .805*sign, .426, .18, .238, .116, .302)
        m.box(honey, .397*sign, 1.992, .034, .335, .034, .128)
    m.box(walnut, 0, 1.433, .069, 1.53, -.042, .152)
    for y in (.688, 1.824, 2.181):
        m.box(walnut, 0, y, 1.721, .071, -.038, .156)
    m.box(brass, 0, 1.795, 1.68, .018, .152, .17)
    if balcony:
        loggia(m)
    else:
        m.band(2.338, [(.476,.112,sand), (.476,.249,shadow), (.546,.382,stone),
                       (.634,.382,cream), (.654,.112,stone)])
        m.box(sand, 0, .266, 1.312, .244, .11, .141)
        m.box(stone, 0, .272, 1.208, .165, .14, .162)
    return m


def loggia(m):
    m.band(2.552, [(.296,.08,sand), (.296,.923,sand), (.379,.923,stone),
                   (.461,1.045,cream), (.509,1.045,stone), (.519,.08,cream)])
    for s in (-1, 1):
        m.band(.187, [(.014,.114,sand), (.014,.302,sand), (.184,.626,stone),
                      (.225,.852,cream), (.296,.852,stone), (.296,.114,sand)], s*.854)
        m.box(iron, s*1.167, 1.32, .065, .068, .12, 1.01)
        m.box(iron, s*1.167, .60, .04, .045, .12, .97)
        for z in (.35,.561,.768):
            m.box(green, s*1.167, .951, .036, .704, z-.017, z+.017, omit=(1,3))
    m.box(iron, 0, 1.302, 2.395, .076, .914, 1.012)
    m.box(brass, 0, 1.343, 2.398, .022, .92, 1.009)
    m.box(green, 0, .593, 2.382, .048, .927, .976)
    # Rhythmic lozenges in wrought iron. Flowers stagger along one half.
    for i in range(7):
        x = (i-3)*.389
        m.box(iron, x, .909, .038, .819, .925, .978, omit=(1,3))
        if i%3 == 0:
            m.box(brass, x, .943, .067, .085, .912, .99)
        if i < 6:
            vertices = [(x+.1945,.623),(x+.356,.937),(x+.1945,1.264),(x+.033,.937)]
            for j in range(4):
                m.line(green, vertices[j-1], vertices[j], .037, .962, .962)
    m.box(0x994832, .493, 1.177, 1.045, .203, .671, .907)
    m.box(0xCB6941, .493, 1.274, 1.109, .061, .643, .919)
    rng = random.Random(1913)
    for i in range(9):
        x, z = rng.uniform(-.073,1.031), rng.uniform(.701,.88)
        y = rng.uniform(1.422,1.571)
        tip = (x,y,z)
        root = (.49+(x-.49)*.82,1.28,.803)
        ring = [(x-.11,y-.107,z+.009),(x,y-.154,z+.165),
                (x+.119,y-.084,z),(x,y-.063,z-.135)]
        for k in range(4):
            m.face(0x345333, root,ring[k],ring[k-1])
            m.face([0x698740,0x436435,0x577540][(i+k)%3], tip,ring[k-1],ring[k])
        if i%2:
            m.box(0xE95043 if i%3 else 0xFFAC80, x, y, .094, .081, z-.052, z+.052)


def awning(m):
    m.box(green, 0, 2.704, 3.525, .149, .152, .338)
    m.box(brass, 0, 2.778, 3.551, .04, .287, .36)
    for i in range(13):
        c = 0xF3E3BD if i%2 else 0x174448
        l, r = (i-6.5)*.263, (i-5.5)*.263
        # Curved stretched fabric with scalloped valance.
        profile = [(2.66,.27),(2.556,.527),(2.427,.987),(2.342,1.33),(2.23,1.33)]
        for j in range(1,len(profile)):
            a, b = profile[j-1], profile[j]
            p = [(l,*a),(l,*b),(r,*b),(r,*a)]
            m.face(c,*p)
            m.face(c,*reversed(p))
        p = [(l,2.23,1.33),(l+.05,2.18,1.33),(r-.05,2.18,1.33),
             (r,2.23,1.33)]
        m.face(c,*p)
        m.face(c,*reversed(p))
    for x in (-1.565, 1.565):
        m.band(.036, [(1.918,.122,iron),(2.298,1.278,iron),
                      (2.342,1.278,iron),(1.964,.122,iron)], x)
    m.box(iron, 0, 2.314, 3.34, .035, 1.265, 1.306)


def shop():
    m = Mesh()
    belt(m, True)
    awning(m)
    for i in range(-2,3):
        x = i*.841
        m.box(green, x, 1.405, .091, 2.386, -.061, .176, omit=(1,3))
        m.box(brass, x, 1.15, .024, 1.559, .172, .182)
    for y in (.271,1.986,2.399):
        m.box(green, 0, y, 3.445, .092, -.06, .189)
        m.box(brass, 0, y-.036, 3.445, .022, .184, .201)
    for i in (-1.5,-.5,.5,1.5):
        x = i*.841
        for s in (-1, 1):
            m.line(honey, (x-.377,2.194+s*.164), (x+.377,2.194-s*.164), .027, .034, .118)
        m.box(gilt, x, 2.194, .131, .071, .116, .135)
    m.box(green, 0, .147, 3.45, .28, .102, .217)
    for i in (-1.5,-.5,.5,1.5):
        m.box(jade, i*.841, .14, .724, .161, .211, .243)
    return m


def entry():
    m = Mesh()
    belt(m, True)
    for s in (-1,1):
        x = s*1.514
        m.box(stone, x, 1.237, .418, 2.474, -.252, .354)
        m.box(sand, x, 1.35, .276, 1.863, .337, .375)
        m.box(cream, x, 1.35, .206, 1.774, .372, .399)
        m.box(sand, x, .145, .511, .29, -.281, .469)
        m.box(cream, x, .32, .523, .117, -.29, .467)
        m.box(cream, x, 2.328, .532, .122, -.278, .459)
        # Copper and opal lanterns.
        m.box(green, x, 1.83, .147, .324, .394, .423)
        m.box(iron, x, 1.667, .063, .06, .421, .606)
        m.box(gilt, x, 1.914, .187, .299, .524, .718)
        for t in (-1,1):
            m.box(brass, x+t*.09, 1.918, .019, .308, .704, .734)
        m.box(green, x, 1.72, .244, .104, .49, .751)
        m.box(green, x, 2.081, .293, .064, .453, .792)
        m.prism(jade, [(x-.148,2.112),(x+.148,2.112),(x,2.253)], .52, .74)
    m.box(stone, 0, 2.643, 3.45, .51, -.284, .37)
    m.box(green, 0, 2.63, 3.082, .347, .36, .415)
    for y in (2.488,2.773):
        m.box(gilt, 0, y, 3.024, .017, .412, .431)
    # Eight-pointed rosette, picked out in brass along the lintel.
    for i in range(-4,5):
        x = i*.333
        points = []
        for k in range(16):
            t = k*pi/8
            r = .119 if k%2 else .063
            points.append((x+r*cos(t),2.63+r*sin(t),.43))
        for k in range(16):
            m.face(brass if k%2 else gilt, (x,2.63,.466), points[k-1],points[k])
    m.band(3.532, [(2.812,.357,sand),(2.812,.433,sand),(2.883,.576,stone),
                   (2.936,.576,cream),(2.936,.357,sand)])
    return m


def cap():
    m = Mesh()
    m.band(4, [(-.07,-.221,sand),(-.07,.32,shadow),(.152,.34,sand),
               (.195,.533,stone),(.28,.628,cream),(.34,.628,stone),
               (.34,.31,cream),(.762,.31,sand),(.762,-.221,stone)])
    m.band(4, [(.702,-.29,green),(.702,.39,green),(.743,.39,jade),
               (.823,.449,copper),(.873,.449,jade),(.851,-.29,copper)])
    m.box(cream, 0, .531, 3.513, .266, .301, .336)
    m.box(jade, 0, .53, 3.39, .183, .335, .348)
    for i in range(-5,6):
        x = i*.301
        m.prism(copper, [(x,.449),(x+.105,.53),(x,.611),(x-.105,.53)], .345, .377)
    for i in range(9):
        m.band(.215, [(-.028,.28,sand),(-.028,.397,sand),(.126,.484,stone),
                      (.198,.484,cream),(.198,.28,sand)], (i-4)*.443)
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
                    ('labShop',shop()), ('labEntry',entry()), ('labCap',cap())]:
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


def frame(ground):
    wall, panes = Mesh(), Mesh()
    mid, high = (.22,2.42) if ground else (.66,2.2)
    radius = 1.725 if ground else .8625
    plaster = 0xBF7850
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
struct = Mesh()
for x in range(-10,11,4):
    for z in range(-8,9,4):
        struct.box(sand, x, 8, .55, 16, z-.275, z+.275)
for level in range(1,6):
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
        for level in range(5):
            center = x, level*3.2, z
            entrance = longitudinal and bay == 2 and level == 0
            balcony = bay in (1,3) if longitudinal else bay in (1,2) and level%2
            if entrance:
                kind = 'labEntry'
            else:
                for data in (upper_wall if level else shop_wall):
                    place(shell, data.name, data, center, angle)
                kind = 'labShop' if not level else 'labBalcony' if balcony else 'labWindow'
            place(skin, kind, modules[kind], center, angle)
        place(skin,'Saçak',modules['labCap'],(x,16,z),angle)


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
