"""Reduce topology on the bind mesh, before armature evaluation."""
import bpy,sys
for obj in list(bpy.context.scene.objects):
    if obj.type!='MESH':continue
    bpy.context.view_layer.objects.active=obj
    m=obj.modifiers.new('Distance','DECIMATE')
    m.ratio=.32
    m.use_collapse_triangulate=True
    bpy.ops.object.modifier_move_to_index(modifier=m.name,index=0)
    bpy.ops.object.modifier_apply(modifier=m.name)
    obj.data.validate()
    # Share normals inside curved shells while preserving the bevels.
    for face in obj.data.polygons:face.use_smooth=True
    obj.data.set_sharp_from_angle(angle=1.12)
    bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL',limit=4)
    bpy.ops.object.vertex_group_normalize_all(lock_active=False)
bpy.ops.export_scene.gltf(filepath=sys.argv[-1],export_format='GLB',export_animations=True,
    export_animation_mode='ACTIONS',export_force_sampling=True,export_optimize_animation_size=True,
    export_def_bones=True,export_skins=True,export_yup=True)
