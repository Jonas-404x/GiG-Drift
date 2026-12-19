"""Verkehrsautos: blender -b --factory-startup --python blender/prepare_traffic.py -- <id> <quelle.glb> <zielordner>
Ergebnis je Auto: <id>.glb mit den Knoten near_<rolle>, far_<rolle>, wheel_<rolle> und <id>.json mit Maßen und Achsen.
Rollen: paint (Lack, wird im Spiel eingefärbt), trim (Textur), glass, lamp (leuchtet vorn weiß, hinten rot), rim.
Vorn ist im Spiel +z, links +x."""
import bpy, bmesh, json, math, sys
import numpy as np
from mathutils import Matrix, Vector

ID, SRC, OUT = sys.argv[sys.argv.index("--") + 1:][:3]
# Länge in Metern, Werkstoffe je Rolle, was wegfällt (innen und unter dem Auto sieht es niemand)
CARS = {
    "kiri10": dict(len=4.42, paint="solar_body", lamp="solar_headlights", drop=r"void", tex=512),
    "kiri86": dict(len=4.4, paint="Bodycolor", lamp="krmlgtbdy85_headlights", drop=r"GEN4DR|Material_26|BADGES", dropobj=r"Engine|Suspension|Seats|inner|Inner|Exhaust", tex=512),
    "milano": dict(len=3.95, paint="body", lamp="krmlgtbdy85_headlights", drop=r"GEN4DR|BADGES", dropobj=r"Engine|Suspension|Seats|Door_inner|Hood_inner|Exhaust|Trunkdoor_inner", tex=512),
    "compact": dict(len=2.75, paint="w451_body", lamp="w451_lights", drop=r"void", dropobj=r"suspension", tex=512),
    "lct": dict(len=6.1, paint="BODY", lamp="LIGHT$", drop=r"VOID|LIGHTS_GLASS", tex=512),
    "kei": dict(len=3.39, paint=None, lamp=None, drop=r"^$", tex=1024),
}
import re
C = CARS[ID]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
bpy.context.view_layer.update()
obs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
lo = Vector([min((o.matrix_world @ Vector(c))[i] for o in obs for c in o.bound_box) for i in range(3)])
hi = Vector([max((o.matrix_world @ Vector(c))[i] for o in obs for c in o.bound_box) for i in range(3)])
k = C["len"] / (hi.x - lo.x)
mid = (lo + hi) / 2
# Vorn war −x, soll −y werden; Boden auf 0
fix = Matrix.Rotation(math.pi / 2, 4, "Z") @ Matrix.Scale(k, 4) @ Matrix.Translation((-mid.x, -mid.y, -lo.z))

def lum_of(mat):
    """Bildpunkte der Farbtextur, für die Zuordnung der Lampen"""
    n = next((n for n in mat.node_tree.nodes if n.type == "TEX_IMAGE" and n.image), None) if mat.node_tree else None
    if not n: return None
    w, h = n.image.size
    a = np.empty(w * h * 4, np.float32); n.image.pixels.foreach_get(a)
    return a.reshape(h, w, 4)

def role(o, m):
    n = re.sub(r"\.\d+$", "", m.name)
    if re.search(C["drop"], n) or re.search(C.get("dropobj", r"^$"), o.name): return None
    if C["paint"] and re.match(C["paint"] + "$", n): return "paint"
    if C["lamp"] and re.match(C["lamp"], n): return "lamp"
    if re.search(r"glass", n, re.I): return "glass"
    return "trim"

# Alles in eine Sammlung je (Rolle, Werkstoff)
bm_all = {}
mats = {}
wheels = []
for o in obs:
    me = o.data
    M = fix @ o.matrix_world
    flip = M.determinant() < 0
    bm = bmesh.new(); bm.from_mesh(me); bm.transform(M)
    if flip: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    uv = bm.loops.layers.uv.active
    # zusammenhängende Teile finden: Räder erkennt man an Höhe und Lage
    seen = set()
    iswheel = re.search(r"wheel|tire|(?<!t)rim", o.name, re.I)
    for f0 in bm.faces:
        if f0 in seen: continue
        part, todo = [], [f0]; seen.add(f0)
        while todo:
            f = todo.pop(); part.append(f)
            for e in f.edges:
                for g in e.link_faces:
                    if g not in seen: seen.add(g); todo.append(g)
        P = [v.co for f in part for v in f.verts]
        a = Vector([min(p[i] for p in P) for i in range(3)]); b = Vector([max(p[i] for p in P) for i in range(3)]); c = (a + b) / 2; d = b - a
        w = iswheel and d.z < 1.0 and abs(c.x) > .35
        if ID == "kei": w = abs(c.x) > .4 and c.z < .42 and d.z < .62 and d.y < .62 and abs(d.y - d.z) < .07 and d.z > .12 and d.x < .4
        for f in part:
            m = me.materials[f.material_index]
            r = role(o, m)
            if not r: continue
            T = [(v.co.copy(), l[uv].uv.copy() if uv else Vector((0, 0)), (l.vert.normal if f.smooth else f.normal).copy()) for v, l in zip(f.verts, f.loops)]
            if w: wheels.append((c, d, ("rim" if r in ("trim", "paint") else r), m, T))
            else: bm_all.setdefault((r, m.name), []).append(T)
            mats[m.name] = m
    bm.free()

if ID == "kei":
    # Ein einziger Werkstoff: Lampen und Scheiben über Lage und Farbe herauslösen
    (key, faces), = bm_all.items(); m = mats[key[1]]; px = lum_of(m); h, w = px.shape[:2]
    out = {}
    for T in faces:
        c = sum((t[0] for t in T), Vector()) / len(T); u = sum((t[1] for t in T), Vector((0, 0))) / len(T)
        x = px[int(u.y % 1 * h) % h, int(u.x % 1 * w) % w]
        red = x[0] - max(x[1], x[2])
        lamp = (c.y > C["len"] / 2 - .2 and abs(c.x) > .42 and red > .12) or (c.y < -C["len"] / 2 + .35 and abs(c.x) > .42 and .55 < c.z < .92 and x[:3].max() < .62)
        out.setdefault(("lamp" if lamp else "trim", key[1]), []).append(T)
    bm_all = out

def build(name, faces, mat, dec=1.0, off=Vector()):
    vs, ix, us, ns = [], [], [], []
    for T in faces:
        ix.append(list(range(len(vs), len(vs) + len(T))))
        for p, u, n in T: vs.append(p - off); us.append(u); ns.append(n)
    me = bpy.data.meshes.new(name); me.from_pydata(vs, [], ix); me.update()
    l = me.uv_layers.new(name="UVMap"); l.data.foreach_set("uv", [c for u in us for c in u])
    me.materials.append(mat)
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.0008)
    # Räder: in manchen Vorlagen zeigen die Reifenflächen nach innen
    if "rim" in name or name.startswith("wheel"): bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    if dec < 1:
        d = o.modifiers.new("d", "DECIMATE"); d.ratio = dec; bpy.ops.object.modifier_apply(modifier="d")
    me.shade_smooth()
    e = o.modifiers.new("e", "EDGE_SPLIT"); e.split_angle = math.radians(38); bpy.ops.object.modifier_apply(modifier="e")
    o.select_set(False)
    return o

for o in obs: bpy.data.objects.remove(o)
tex = {}
def clean(m, r):
    """Schlichter Werkstoff: nur Farbe und Textur, verkleinert"""
    if (m.name, r) in tex: return tex[m.name, r]
    n = bpy.data.materials.new(f"{r}_{m.name}"); n.use_nodes = True; n.use_backface_culling = r not in ("glass", "rim")
    b = n.node_tree.nodes["Principled BSDF"]; src = next((x for x in m.node_tree.nodes if x.type == "BSDF_PRINCIPLED"), None)
    col = next((x.links[0].from_node for x in [src.inputs["Base Color"]] if x.links), None) if src else None
    while col and col.type != "TEX_IMAGE": col = next((i.links[0].from_node for i in col.inputs if i.links), None)
    if r == "paint": b.inputs["Base Color"].default_value = (1, 1, 1, 1)
    elif r == "glass": b.inputs["Base Color"].default_value = (.012, .016, .02, 1)
    elif re.search(r"tier|tire", m.name, re.I): b.inputs["Base Color"].default_value = (.018, .018, .02, 1)
    elif col and col.image:
        im = col.image
        if max(im.size) > C["tex"]: im.scale(C["tex"], C["tex"])
        t = n.node_tree.nodes.new("ShaderNodeTexImage"); t.image = im; n.node_tree.links.new(t.outputs["Color"], b.inputs["Base Color"])
    elif src: b.inputs["Base Color"].default_value = src.inputs["Base Color"].default_value
    b.inputs["Roughness"].default_value = {"paint": .35, "glass": .06, "lamp": .2}.get(r, .65); b.inputs["Metallic"].default_value = 0
    tex[m.name, r] = n
    return n

# LKW-Aufbau: seine Lackfläche hat eine Textur, die soll bleiben
info = dict(id=ID, len=C["len"], tris={})
def count(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)
total = sum(len(T) - 2 for F in bm_all.values() for T in F)
for lod, goal in (("near", 1e9), ("far", 1100)):
    for (r, mn), F in bm_all.items():
        m = clean(mats[mn], "trim" if r == "paint" and ID == "lct" else r)
        o = build(f"{lod}_{r}_{len(info['tris'])}", F, m, min(1, goal / total) if r != "lamp" else 1 if lod == "near" else .6)
        info["tris"][o.name] = count(o)
        o["role"] = r
# Räder: je Ecke bündeln, das vordere linke dient als Vorlage für alle vier
groups = {}
for c, d, r, m, T in wheels: groups.setdefault((c.x > 0, c.y < 0), []).append((c, d, r, m, T))
W = {}
for key, G in groups.items():
    P = [t[0] for g in G for t in g[4]]
    a = Vector([min(p[i] for p in P) for i in range(3)]); b = Vector([max(p[i] for p in P) for i in range(3)])
    W[key] = (a, b, G)
print("RAD", {str(k): [[round(v, 3) for v in e] for e in w[:2]] for k, w in W.items()})
# Manche Vorlagen haben eingeschlagene oder schräge Räder: jede Ecke gerade stellen, sonst eiern sie beim Drehen
for key, (a, b, G) in list(W.items()):
    c = (a + b) / 2
    Q, A = [], []
    for _, _, r, m, T in G:
        for i in range(1, len(T) - 1):
            p, q, s = T[0][0], T[i][0], T[i + 1][0]
            Q.append((p + q + s) / 3); A.append((q - p).cross(s - p).length)
    Q, A = np.array(Q), np.array(A); m0 = (Q * A[:, None]).sum(0) / A.sum()
    ax = Vector(np.linalg.eigh(((Q - m0) * A[:, None]).T @ (Q - m0))[1][:, 0])
    if ax.x < 0: ax = -ax
    R = Matrix.Translation(c) @ ax.rotation_difference(Vector((1, 0, 0))).to_matrix().to_4x4() @ Matrix.Translation(-c)
    print("GERADE", key, round(math.degrees(ax.angle(Vector((1, 0, 0)))), 1))
    G = [(g[0], g[1], g[2], g[3], [(R @ p, u, R.to_3x3() @ n) for p, u, n in g[4]]) for g in G]
    P = [t[0] for g in G for t in g[4]]
    W[key] = (Vector([min(p[i] for p in P) for i in range(3)]), Vector([max(p[i] for p in P) for i in range(3)]), G)
a, b, G = W[(True, True)]
c = (a + b) / 2
byMat = {}
for _, _, r, m, T in G: byMat.setdefault(m.name, []).append(T)
for i, (mn, F) in enumerate(byMat.items()):
    n = sum(len(T) - 2 for T in F)
    o = build(f"wheel_{i}", F, clean(mats[mn], "rim"), min(1, 900 / n), c); info["tris"][o.name] = count(o)
for lod_i, (key, (a1, b1, G1)) in enumerate(W.items()):
    byM = {}
    for _, _, r, m, T in G1: byM.setdefault(m.name, []).append(T)
    for mn, F in byM.items():
        n = sum(len(T) - 2 for T in F)
        o = build(f"far_rim_{lod_i}_{mn}", F, clean(mats[mn], "rim"), min(1, 90 / n)); info["tris"][o.name] = count(o)
rear = W[(True, False)]; rc = (rear[0] + rear[1]) / 2
info["r"] = round((b.z - a.z) / 2, 3)
info["axle"] = [[round(c.x, 3), round(c.z, 3), round(-c.y, 3)], [round(rc.x, 3), round(rc.z, 3), round(-rc.y, 3)]]
P = [t[0] for F in bm_all.values() for T in F for t in T]
info["w"] = round(max(p.x for p in P) - min(p.x for p in P), 2); info["h"] = round(max(p.z for p in P), 2)
L = [t[0] for (r, _), F in bm_all.items() if r == "lamp" for T in F for t in T if t[0].y < 0 and t[0].x > .2]
info["eye"] = [round(sum(p.x for p in L) / len(L), 2), round(sum(p.z for p in L) / len(L), 2), round(-min(p.y for p in L), 2)] if L else None
bpy.ops.export_scene.gltf(filepath=f"{OUT}/{ID}.glb", export_format="GLB", export_image_format="WEBP", export_image_quality=80, export_yup=True, export_extras=False, export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6, export_materials="EXPORT")
json.dump(info, open(f"{OUT}/{ID}.json", "w"))
print("OK", json.dumps(info))
