"""blender -b --factory-startup -P tools/boulder.py -- /tmp/boulder.glb"""
import bpy, random, sys
from mathutils import Vector

rng = random.Random(269)
bpy.ops.wm.read_factory_settings(use_empty=True)
# Broken basalt plates, bevels expose the glowing core in the gaps.
def stone(name, rgb, heat=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    inputs = m.node_tree.nodes.get('Principled BSDF').inputs
    inputs['Base Color'].default_value = (*rgb,1)
    inputs['Roughness'].default_value = .88
    if heat:
        inputs['Emission Color'].default_value = (1,.16,.008,1)
        inputs['Emission Strength'].default_value = heat
    return m

lava = stone('Kor',(.42,.06,.01),2.4)
basalt = stone('Bazalt',(.105,.079,.071))
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1)
core = bpy.context.object
core.data.materials.append(lava)
vertices = [v.co * rng.uniform(.84,1.03) for v in core.data.vertices]
for v,p in zip(core.data.vertices,vertices):
    v.co = p*.92
verts, faces = [], []
for poly in core.data.polygons:
    tri = [vertices[i] for i in poly.vertices]
    c = sum(tri,Vector()) / 3
    depth = rng.uniform(.99,1.13)
    base = len(verts)
    for scale, shrink in ((.88,.95),(depth,rng.uniform(.87,.97))):
        verts.extend([(c+(p-c)*shrink)*scale for p in tri])
    faces.append((base+3,base+4,base+5))
    for j in range(3):
        a,b=base+j,base+(j+1)%3
        faces.append((a,b,b+3,a+3))
geo=bpy.data.meshes.new('Kırık levhalar')
geo.from_pydata(verts,[],faces)
geo.materials.append(basalt)
shell=bpy.data.objects.new('Lav kabuğu',geo)
bpy.context.collection.objects.link(shell)
edge=shell.modifiers.new('Kesit','BEVEL')
edge.width=.013
edge.segments=1
bpy.ops.export_scene.gltf(filepath=sys.argv[-1], export_format='GLB',
                          export_apply=True, export_animations=False)
