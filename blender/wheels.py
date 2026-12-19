"""Felgen aus fremden Modellen für den Felgentausch aufbereiten, jede mit eigenem Reifen.

blender -b --factory-startup --python-exit-code 1 --python blender/wheels.py -- <ordner mit glb> <ausgabe> [id ...]

Ergebnis: <id>.glb und <id>_low.glb, Nabe im Ursprung, Außenseite nach +x, Reifenradius 0.32 m.
Werkstoffe nach Rolle: rim (färbbar), chrome (polierter Rand), bolt (Muttern), tyre, black (Nabendeckel).
Schriftzüge und Markenzeichen fliegen raus. Quellen und Lizenzen: public/models/CREDITS.md
"""
import bpy, bmesh, sys, os, glob, math
from mathutils import Vector, Matrix

src, out, *ids = sys.argv[sys.argv.index("--") + 1:]
RIM, TYRE = 0.244, 0.32  # Felgenrand und Reifen in m
# axis = Achse und Richtung der Außenseite, keep = nur diese Netze, drop = weglassen, roles = Werkstoff oder Netz -> Rolle, cap = Deckelradius
W = {
    "sechs": dict(file="044c3aac", axis="+x", roles=[("Metal|Face", "rim")]),
    "stern": dict(file="014a2475", axis="+x", roles=[("Material.001", "chrome"), ("Material.004", "bolt"), ("", "rim")]),
    "tief5": dict(file="7205c04f", axis="-y", roles=[("", "rim")]),
    "gitter": dict(file="93fbcf56", axis="+x", drop="Object_6$|Object_9$", roles=[("Material.003", "rim"), ("Object_4$|Object_8$", "chrome"), ("Material.005", "bolt")]),
    "zwanzig": dict(file="6d31c565", axis="-y", drop="CenterCaps_03|Nt03m_02", roles=[("CenterCaps", "black"), ("", "rim")]),
    "fuenf": dict(file="069b86d4", axis="-y", keep="LowPolySpoon", roles=[("", "rim")]),
    "renn7": dict(file="3efc6a0c", axis="-y", keep="Mugen", roles=[("Nuts", "bolt"), ("", "rim")]),
    "netz": dict(file="4e50d45e", axis="+x", drop="D2Logo|Tire|Material.001|Textures", roles=[("SeconadryColor", "bolt"), ("", "rim")]),
    "retro4": dict(file="e6a0a569", axis="-y", drop="logo|airvalve", roles=[("^Circle_002_chrome|Material$", "chrome"), ("bolts", "bolt"), ("", "rim")]),
    "zehn": dict(file="1fb3d996", axis="-y", roles=[("LUG", "bolt"), ("", "rim")]),
}
import re
LOOK = {"rim": (.75, .55, .3, 1), "chrome": (.85, .85, .88, 1), "bolt": (.4, .4, .45, 1), "tyre": (.06, .06, .06, 1), "black": (.1, .1, .12, 1)}


def mat(n):
    m = bpy.data.materials.get(n) or bpy.data.materials.new(n)
    m.diffuse_color = LOOK[n]
    return m


def tyre(xi, xo, seg, low):
    """Reifen als Drehkörper: Wulst, bauchige Flanke mit Schutzleiste, runde Schulter, Rillen in der Lauffläche."""
    m, h = (xi + xo) / 2, (xo - xi) / 2
    t = h * 0.93  # halbe Lauffläche
    R, F = TYRE, RIM
    side = [(h * .93, F - .012), (h * 1.0, F - .002), (h * 1.04, F + .008), (h * 1.07, F + .022), (h * 1.075, F + .036), (h * 1.065, F + .038), (h * 1.055, R - .024), (h * 1.035, R - .0135), (h * .99, R - .006), (h * .93, R - .0015)]
    if low:
        side = [side[i] for i in (0, 2, 4, 7, 9)]
    g, d = .0045, .008
    tread = [] if low else [(t * .52 + g, R), (t * .52 + g * .6, R - d), (t * .52 - g * .6, R - d), (t * .52 - g, R), (t * .16 + g, R), (t * .16 + g * .6, R - d), (t * .16 - g * .6, R - d), (t * .16 - g, R)]
    half = side + tread
    prof = [(m + x, r) for x, r in half] + [(m - x, r) for x, r in reversed(half)]
    bm = bmesh.new()
    rings = []
    for s in range(seg):
        a = 2 * math.pi * s / seg
        ring = []
        for i, (x, r) in enumerate(prof):
            ring.append(bm.verts.new((x, -math.sin(a) * r, math.cos(a) * r)))
        rings.append(ring)
    for s in range(seg):
        p, q = rings[s], rings[(s + 1) % seg]
        for i in range(len(prof) - 1):
            bm.faces.new((p[i], p[i + 1], q[i + 1], q[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new("tyre")
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat("tyre"))
    o = bpy.data.objects.new("tyre", me)
    bpy.context.scene.collection.objects.link(o)
    shade(o, 38)
    return o


def shade(o, deg):
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(deg))


def tris(o):
    o.data.calc_loop_triangles()
    return len(o.data.loop_triangles)


def thin(o, n):
    k = tris(o)
    if k > n:
        d = o.modifiers.new("d", "DECIMATE")
        d.ratio = n / k
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.modifier_apply(modifier="d")


def save(name, q, l):
    bpy.ops.object.select_all(action="DESELECT")
    for o in l:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(os.path.abspath(out), name), export_format="GLB", use_selection=True, export_yup=True, export_apply=True, export_animations=False, export_texcoords=False, export_image_format="NONE",
                              export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6, export_draco_position_quantization=q, export_draco_normal_quantization=10)


def look(name, l):
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_WORKBENCH"
    sc.display.shading.light = "STUDIO"
    sc.display.shading.color_type = "MATERIAL"
    sc.display.shading.show_cavity = True
    sc.render.resolution_x = sc.render.resolution_y = 260
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.type, cam.data.ortho_scale = "ORTHO", .72
    for i, d in enumerate([(1, 0, 0), (1, -.9, .25), (0, -1, 0)]):
        d = Vector(d).normalized()
        cam.location, cam.rotation_euler = d * 3, d.to_track_quat("Z", "Y").to_euler()
        sc.render.filepath = os.path.join(os.path.abspath(out), f"{name}_{i}.png")
        bpy.ops.render.render(write_still=True)


os.makedirs(out, exist_ok=True)
for id_ in ids or W:
    c = W[id_]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=glob.glob(os.path.join(src, c["file"] + "*.glb"))[0])
    turn = {"+x": Matrix.Identity(4), "-y": Matrix.Rotation(math.pi / 2, 4, "Z")}[c["axis"]]
    by = {}
    for o in [o for o in bpy.context.scene.objects if o.type == "MESH"]:
        key = o.name + " " + " ".join(m.name for m in o.data.materials if m)
        tag = lambda rx: re.search(rx, o.name) or any(re.search(rx, m.name) for m in o.data.materials if m)
        if (c.get("drop") and tag(c["drop"])) or (c.get("keep") and not tag(c["keep"])):
            continue
        me = o.data.copy()
        me.transform(turn @ o.matrix_world)
        if o.matrix_world.determinant() < 0:
            me.flip_normals()
        r = next(r for rx, r in c["roles"] if tag(rx))
        me.materials.clear()
        me.materials.append(mat(r))
        for p in me.polygons:
            p.material_index = 0
        by.setdefault(r, []).append(me)
    for o in list(bpy.context.scene.objects):
        bpy.data.objects.remove(o)
    P = [v.co for l in by.values() for me in l for v in me.vertices]
    lo, hi = [min(v[i] for v in P) for i in range(3)], [max(v[i] for v in P) for i in range(3)]
    R = max(hi[1] - lo[1], hi[2] - lo[2]) / 2
    k = RIM / R
    mid = Vector(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2))
    half = min(max((hi[0] - lo[0]) / 2 * k, .105), .128)
    fit = Matrix.Diagonal((half / ((hi[0] - lo[0]) / 2), k, k, 1)) @ Matrix.Translation(-mid)
    parts = []
    total = sum(len(me.polygons) for l in by.values() for me in l)
    for r, l in by.items():
        bm = bmesh.new()
        for me in l:
            me.transform(fit)
            bm.from_mesh(me)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        me = bpy.data.meshes.new(r)
        bm.to_mesh(me)
        bm.free()
        me.materials.append(mat(r))
        o = bpy.data.objects.new(r, me)
        bpy.context.scene.collection.objects.link(o)
        parts.append(o)
    full = sum(tris(o) for o in parts)
    for o in parts:
        thin(o, max(300, 11000 * tris(o) / full))
        shade(o, 35)
    t = tyre(-half, half, 72, False)
    look(id_, parts + [t])
    print("RAD", id_, "Dreiecke", full, "->", sum(tris(o) for o in parts), "+", tris(t), "halbe Breite", round(half, 3), {o.name: tris(o) for o in parts})

    def join(l, name):
        bpy.ops.object.select_all(action="DESELECT")
        for o in l:
            o.select_set(True)
        bpy.context.view_layer.objects.active = l[0]
        bpy.ops.object.join()
        l[0].name = "wheel_r"
        return l[0]
    cop = []
    for o in parts:
        n = o.copy()
        n.data = o.data.copy()
        bpy.context.scene.collection.objects.link(n)
        cop.append(n)
    one = join(parts + [t], id_)
    save(id_ + ".glb", 14, [one])
    bpy.data.objects.remove(one)
    for o in cop:
        thin(o, max(80, 2600 * tris(o) / 11000))
        shade(o, 40)
    one = join(cop + [tyre(-half, half, 28, True)], id_)
    save(id_ + "_low.glb", 13, [one])
