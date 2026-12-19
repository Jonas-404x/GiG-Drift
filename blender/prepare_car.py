"""Bereitet ein geladenes Automodell fürs Spiel auf.
Aufruf: blender -b --factory-startup --python blender/prepare_car.py -- <auto-id> <quelle.glb> <zielordner>

Ergebnis je Auto: <id>.glb (Garage, eigenes Auto), <id>_low.glb (Gegner, schwache Rechner), <id>.json (Maße, Drehpunkte).
Knoten: body, door_l, door_r, hood, trunk, steer, wheel_f, wheel_r, brake_f, brake_r, je nach Auto plate, exhaust, dice_a, dice_b.
Dazu wheels/<id>.glb: ein Rad allein, für den Felgentausch.
Anbauteile aus der Quelle (splitParts mit kit_…) landen in <id>_kit.glb, daraus baut <id>_parts.py den Teilesatz.
Die leichte Fassung hat dieselbe Form wie die volle: es fehlt nur, was man von außen und vom Fahrersitz nie sieht.
Räder sind das linke Rad um den Nabenmittelpunkt, gerade gestellt: Drehachse = x. Der Sturz des Modells steht als camber in der json.
Materialien mit bekannter Rolle (paint, glass, rim …) bekommen ihr Aussehen erst im Spiel, der Rest behält seine Texturen.
Maße in cars.json beziehen sich auf ein auf 4.45 m Länge normiertes Auto: f = nach vorn, l = nach links, z = nach oben."""
import bpy, bmesh, json, math, os, re, sys
import numpy as np
from mathutils import Matrix, Vector

cid, src, out = sys.argv[sys.argv.index("--") + 1:][:3]
cfg = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "cars.json"), encoding="utf8"))[cid]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
sc = bpy.context.scene
objs = [o for o in sc.objects if o.type == "MESH"]
rx = lambda k: re.compile(cfg[k]) if cfg.get(k) else None
tag = lambda o, m: o.name + "|" + (m.name if m else "-")

drop = rx("drop")
def thin(o, ratio):
    """Ausdünnen ohne Löcher: erst die an Nähten doppelten Punkte verschweißen, sonst reißt das Netz dort auf."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    if not bm.verts:
        return bm.free()
    box = [(min(v.co[i] for v in bm.verts), max(v.co[i] for v in bm.verts)) for i in range(3)]
    big = max(b - a for a, b in box)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=big * 2e-5)
    bm.to_mesh(o.data)
    bm.free()
    if o.data.has_custom_normals:
        with bpy.context.temp_override(object=o, active_object=o, selected_objects=[o]):
            bpy.ops.mesh.customdata_custom_splitnormals_clear()
    d = o.modifiers.new("thin", "DECIMATE")
    d.ratio = ratio
    d.use_collapse_triangulate = True
    bpy.context.view_layer.objects.active = o
    with bpy.context.temp_override(object=o, active_object=o, selected_objects=[o], selected_editable_objects=[o]):
        bpy.ops.object.modifier_apply(modifier="thin")
        # Beim Ausdünnen schießt selten ein Punkt weit hinaus: zurück in den ursprünglichen Umfang
        for v in o.data.vertices:
            v.co = [min(b, max(a, c)) for c, (a, b) in zip(v.co, box)]
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(38))
# Sehr feine Netze ausdünnen: cars.json "thin" = {Muster: Anteil}
for o in objs:
    for pat, f in cfg.get("thin", {}).items():
        if re.search(pat, tag(o, o.data.materials[0] if o.data.materials else None)):
            if o.data.users > 1:
                o.data = o.data.copy()
            thin(o, f)
            break
# Echtes Glas mit Lichtbrechung kostet im Browser ein zweites Bild der Szene: weglassen
for m in bpy.data.materials:
    for n in list(m.node_tree.nodes) if m.node_tree else []:
        # Reine Werkstoff-Farben: "plain" wirft die Texturen dieser Materialien weg
        if n.type == "TEX_IMAGE" and cfg.get("plain") and re.search(cfg["plain"], m.name):
            m.node_tree.nodes.remove(n)
            continue
        if n.type == "BSDF_PRINCIPLED":
            for k in ("Transmission Weight", "Transmission"):
                if k in n.inputs:
                    n.inputs[k].default_value = 0
                    for l in list(n.inputs[k].links):
                        m.node_tree.links.remove(l)
pts = [o.matrix_world @ Vector(c) for o in objs if not any(drop and drop.search(tag(o, m)) for m in o.data.materials) or not cfg.get("boundsSkipDropped") for c in ([v.co for v in o.data.vertices] if cfg.get("tight") else o.bound_box)]
lo = [min(p[i] for p in pts) for i in range(3)]
hi = [max(p[i] for p in pts) for i in range(3)]
ax = 0 if hi[0] - lo[0] > hi[1] - lo[1] else 1
k = 4.45 / (hi[ax] - lo[ax])
ctr = Vector(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]))
# Nase nach -Y (wird in glTF zu +Z), links = +X
turn = {(1, -1): 0, (1, 1): math.pi, (0, 1): -math.pi / 2, (0, -1): math.pi / 2}[(ax, cfg["front"])]
norm = Matrix.Rotation(turn, 4, "Z") @ Matrix.Scale(k, 4) @ Matrix.Translation(-ctr)
for o in objs:
    if o.data.users > 1:
        o.data = o.data.copy()
    o.data.transform(norm @ o.matrix_world)
    if (norm @ o.matrix_world).determinant() < 0:
        o.data.flip_normals()
    o.parent = None
    o.matrix_world = Matrix.Identity(4)

# Winzige Bilder sind nur Farbflächen: als feste Farbe übernehmen
for m in bpy.data.materials:
    if not m.node_tree:
        continue
    for n in [n for n in m.node_tree.nodes if n.type == "TEX_IMAGE" and n.image and 0 < max(n.image.size) <= 16]:
        px = list(n.image.pixels)
        c = [sum(px[i::4]) / (len(px) // 4) for i in range(3)]
        lin = [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c]
        for o in n.outputs:
            for l in list(o.links):
                to = l.to_socket
                m.node_tree.links.remove(l)
                if to.type == "RGBA":
                    to.default_value = (*lin, 1)
        m.node_tree.nodes.remove(n)

# ---------- Rollen ----------
roles = [(re.compile(p), r) for p, r in cfg["roles"]]
made = {}
def role(m, o):
    n = tag(o, m)
    for p, r in roles:
        if p.search(n):
            if r == "keep":
                break
            if r not in made:
                made[r] = bpy.data.materials.new(r)
            return made[r]
    for p, r in cfg.get("rename", []):
        if m and re.search(p, n):
            if r not in made:
                made[r] = m.copy()
                made[r].name = r
            return made[r]
    if m and not m.name.startswith("k_"):
        m.name = "k_" + m.name
    return m

# ---------- Teile bestimmen ----------
wheels = {}
def islands(me):
    key, idx = {}, []
    for i, v in enumerate(me.vertices):
        idx.append(key.setdefault((round(v.co.x, 4), round(v.co.y, 4), round(v.co.z, 4)), i))
    par = list(range(len(idx)))
    def f(x):
        while par[x] != x:
            par[x] = par[par[x]]
            x = par[x]
        return x
    for p in me.polygons:
        v = [f(idx[i]) for i in p.vertices]
        for w in v[1:]:
            par[f(w)] = f(v[0])
    g = {}
    for p in me.polygons:
        g.setdefault((f(idx[p.vertices[0]]), p.material_index), []).append(p.index)
    # Zusammenhang gilt über Materialgrenzen hinweg, deshalb Maße je Insel, nicht je Material
    box = {}
    for (r, _), ps in g.items():
        b = box.setdefault(r, [9, -9, 9, -9, 9, -9])
        for pi in ps:
            for i in me.polygons[pi].vertices:
                c = me.vertices[i].co
                for a, v in enumerate((-c.y, c.x, c.z)):
                    b[a * 2] = min(b[a * 2], v)
                    b[a * 2 + 1] = max(b[a * 2 + 1], v)
    return g, box

doorR, doorB = rx("doorParts"), cfg.get("doorBox")
hoodR, hoodB = rx("hoodParts"), cfg.get("hoodBox")
trunkR, trunkB = rx("trunkParts"), cfg.get("trunkBox")
bodyR, wheelR, brakeR, steerR = rx("bodyParts"), rx("wheelParts"), rx("brakeParts"), rx("steerParts")
inside = lambda b, q: b[0] >= q[0] and b[1] <= q[1] and b[4] >= q[2] and b[5] <= q[3]
WF, WR, WY = cfg["wheelF"], cfg["wheelR"], cfg["wheelL"]
def place(n, b):
    """-> Knotenname oder None (weglassen)"""
    for p, t in cfg.get("splitParts", {}).items():
        if re.search(p, n):
            # Einzeln austauschbare oder bewegliche Teile; Würfel am Spiegel je einer
            return (t + ("_a" if b[2] + b[3] < 0 else "_b")) if t == "dice" else t
    q = cfg.get("pop")
    if q and re.search(q["parts"], n) and inside(b, q["box"]) and min(abs(b[2]), abs(b[3])) > 0.3 and b[2] * b[3] > 0:
        return "pop_l" if b[2] > 0 else "pop_r"
    mf, ml, mz = (b[0] + b[1]) / 2, (b[2] + b[3]) / 2, (b[4] + b[5]) / 2
    if wheelR and wheelR.search(n) and abs(ml) > WY - 0.28:
        front = mf > 0
        if ml < 0 or (front and cfg.get("frontFromRear")):
            return None
        ax_, c = ("f" if front else "r"), (WF if front else WR)
        if brakeR and brakeR.search(n):
            return "brake_" + ax_
        off = math.hypot(mf - c, mz - cfg["wheelZ"])
        if cfg.get("caliperByOffset") and off > 0.1:
            return "brake_" + ax_
        return "wheel_" + ax_
    q = cfg.get("steerBox")
    if steerR and steerR.search(n) or q and inside(b, q) and b[2] >= q[4] and b[3] <= q[5]:
        return "steer"
    if bodyR and bodyR.search(n):
        return "body"
    side = "l" if ml > 0 else "r"
    if doorR and doorR.search(n) or doorB and inside(b, doorB) and min(abs(b[2]), abs(b[3])) > doorB[4] and b[2] * b[3] > 0:
        return "door_" + side
    if hoodR and hoodR.search(n) or hoodB and inside(b, hoodB):
        return "hood"
    if trunkR and trunkR.search(n) or trunkB and inside(b, trunkB) and max(-b[2], b[3]) < trunkB[4]:
        return "trunk"
    return "body"

nodes = {}
for o in objs:
    me = o.data
    g, box = islands(me)
    want = {}
    for (r, mi), ps in g.items():
        m = me.materials[mi] if me.materials else None
        n = tag(o, m)
        if drop and drop.search(n):
            continue
        b = box[r]
        if any(inside(b, q) and b[2] >= q[4] and b[3] <= q[5] and (len(q) < 7 or re.search(q[6], n)) for q in cfg.get("dropBoxes", [])):
            continue
        at = place(n, b)
        cut = cfg.get("doorCut")
        if cut and at == "body" and re.search(cut[0], n):
            # Leisten, die über die Tür hinaus durchlaufen: nur das Stück im Türfeld mitnehmen
            rest = []
            for pi in ps:
                c = me.polygons[pi].center
                if cut[1] < -c.y < cut[2] and cut[3] < c.z < cut[4] and abs(c.x) > cut[5]:
                    want.setdefault(("door_" + ("l" if c.x > 0 else "r"), None), set()).add(pi)
                else:
                    rest.append(pi)
            ps = rest
        auto = None
        if at and cfg.get("wheelAutoRoles") and at[:5] in ("wheel", "brake"):
            # Ein einziges Material für das ganze Rad: Rolle aus der Form ableiten
            h, w = b[5] - b[4], b[3] - b[2]
            auto = "caliper" if at[0] == "b" else "tyre" if h > 0.65 else "disc" if h > 0.25 and w < 0.08 else "rim"
        if at:
            want.setdefault((at, auto), set()).update(ps)
    for (at, auto), keep in want.items():
        c = me.copy()
        if len(keep) < len(me.polygons):
            bm = bmesh.new()
            bm.from_mesh(c)
            bm.faces.ensure_lookup_table()
            bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.index not in keep], context="FACES")
            bm.to_mesh(c)
            bm.free()
        for i, m in enumerate(c.materials):
            c.materials[i] = made.setdefault(auto, None) or made.__setitem__(auto, bpy.data.materials.new(auto)) or made[auto] if auto else role(m, o)
        # ohne Textur braucht es keine UV, außer bei Rollen mit eigenem Muster
        n = bpy.data.objects.new(at, c)
        sc.collection.objects.link(n)
        nodes.setdefault(at, []).append(n)
def pop_lamp(q):
    """Lampe unter einem geschlossenen Klappdeckel bauen: Gehäuse, Spiegel, zwei Leuchten, Glas. Gezeichnet im offenen
    Zustand (vorn, seitlich, hoch), danach um den Drehpunkt in die geschlossene Lage gedreht."""
    f0, f1, l0, l1, z0, z1 = q["lamp"]
    shut = Matrix.Translation((0, -q["pivot"][0], q["pivot"][1])) @ Matrix.Rotation(math.radians(q["open"]), 4, "X") @ Matrix.Translation((0, q["pivot"][0], -q["pivot"][1]))
    mats = {r: made.get(r) or made.setdefault(r, bpy.data.materials.new(r)) for r in ("interior", "chrome", "lens", "k_poplamp")}
    b = mats["k_poplamp"].node_tree or (setattr(mats["k_poplamp"], "use_nodes", True) or mats["k_poplamp"].node_tree)
    b.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.82, 0.85, 0.88, 1)
    b.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.15
    def plate(w, h, r, f, l, z, n=6):
        """Abgerundetes Rechteck als Punktkette"""
        o_ = []
        for cx, cz, a in ((1, 1, 0), (-1, 1, 1), (-1, -1, 2), (1, -1, 3)):
            for i in range(n + 1):
                t = (a + i / n) * math.pi / 2
                o_.append((l + cx * (w / 2 - r) + math.cos(t) * r, -f, z + cz * (h / 2 - r) + math.sin(t) * r))
        return o_
    for sd in (1, -1):
        jobs = []
        lm, zm, w, h = (l0 + l1) / 2, (z0 + z1) / 2, l1 - l0, z1 - z0
        jobs.append(("interior", [plate(w, h, 0.02, f0, lm, zm), plate(w, h, 0.02, f1, lm, zm), plate(w - 0.022, h - 0.022, 0.014, f1, lm, zm), plate(w - 0.026, h - 0.026, 0.014, f1 - 0.02, lm, zm)], True, False))
        jobs.append(("chrome", [plate(w - 0.026, h - 0.026, 0.014, f1 - 0.02, lm, zm), plate(w - 0.034, h - 0.034, 0.012, f1 - 0.045, lm, zm)], False, True))
        for k, rr in ((0.245, 0.4), (-0.245, 0.4)):
            d_ = (h - 0.034) * 0.98
            jobs.append(("k_poplamp", [plate(d_, d_, d_ / 2 - 1e-4, f1 - 0.030, lm + k * w, zm), plate(d_ * 0.7, d_ * 0.7, d_ * 0.35 - 1e-4, f1 - 0.018, lm + k * w, zm), plate(d_ * 0.3, d_ * 0.3, d_ * 0.15 - 1e-4, f1 - 0.013, lm + k * w, zm)], False, True))
        jobs.append(("lens", [plate(w - 0.023, h - 0.023, 0.014, f1 - 0.006, lm, zm), plate((w - 0.023) * 0.5, (h - 0.023) * 0.5, 0.01, f1 + 0.004, lm, zm)], False, True))
        for r, rings, back, front in jobs:
            bm = bmesh.new()
            R = [[bm.verts.new((x * sd, y, z)) for x, y, z in ring] for ring in rings]
            for a, c in zip(R, R[1:]):
                for i in range(len(a)):
                    bm.faces.new((a[i], a[(i + 1) % len(a)], c[(i + 1) % len(a)], c[i]))
            if back:
                bm.faces.new(R[0])
            if front:
                bm.faces.new(R[-1])
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            # Offene Schalen: Außenseite zeigt nach vorn
            if front and sum(f.normal.y * f.calc_area() for f in bm.faces) > 0:
                bmesh.ops.reverse_faces(bm, faces=bm.faces)
            me = bpy.data.meshes.new(r)
            bm.to_mesh(me)
            bm.free()
            me.transform(shut)
            me.materials.append(mats[r])
            n = bpy.data.objects.new("poplamp", me)
            sc.collection.objects.link(n)
            bpy.ops.object.select_all(action="DESELECT")
            n.select_set(True)
            bpy.context.view_layer.objects.active = n
            bpy.ops.object.shade_smooth_by_angle(angle=math.radians(38))
            nodes["pop_l" if sd > 0 else "pop_r"].append(n)
for o in objs:
    bpy.data.objects.remove(o, do_unlink=True)
if cfg.get("pop", {}).get("lamp"):
    pop_lamp(cfg["pop"])
for o in [o for o in sc.objects if o.type != "MESH"]:
    bpy.data.objects.remove(o, do_unlink=True)

final = {}
for at, l in nodes.items():
    for n in l:
        while len(n.data.uv_layers) > 1:
            n.data.uv_layers.remove(n.data.uv_layers[-1])
        if n.data.uv_layers:
            n.data.uv_layers[0].name = "UVMap"
        for a in [a.name for a in n.data.color_attributes]:
            n.data.color_attributes.remove(n.data.color_attributes[a])
    bpy.ops.object.select_all(action="DESELECT")
    for n in l:
        n.select_set(True)
    bpy.context.view_layer.objects.active = l[0]
    if len(l) > 1:
        bpy.ops.object.join()
    final[at] = bpy.context.view_layer.objects.active
    final[at].name = at

# ---------- Maßstab und Drehpunkte ----------
s = cfg["length"] / 4.45
def bb(o):
    v = [x.co for x in o.data.vertices]
    return [f(c[a] for c in v) for a in range(3) for f in (min, max)]
info = {"length": cfg["length"], "pivots": {}, "wheels": {}}
def axle(o, names=None):
    """Drehachse und Mitte eines runden Teils: Achse = Richtung der kleinsten Streuung, Mitte aus dem Umriss quer dazu."""
    me = o.data
    ok = {i for i, m in enumerate(me.materials) if not names or m and m.name in names}
    ps = [p for p in me.polygons if p.material_index in ok]
    w = np.array([p.area for p in ps]); q = np.array([p.center for p in ps])
    m = (q * w[:, None]).sum(0) / w.sum()
    val, vec = np.linalg.eigh(((q - m) * w[:, None]).T @ (q - m) / w.sum())
    ax = vec[:, 0]
    pts = np.array([me.vertices[i].co for p in ps for i in p.vertices])
    if names:
        # Reifen sind Drehkörper: alle Flächennormalen schneiden die Drehachse. Das trifft die Achse auf Hundertstelgrad,
        # auch wenn das Rad im Modell eingeschlagen steht (Schwerpunkte allein lagen bis zu 1 Grad daneben: das Rad eierte).
        nrm = np.array([p.normal for p in ps]); r0 = q - m; ok_ = np.ones(len(ps), bool)
        for _ in range(4):
            M = np.concatenate([np.cross(r0, nrm), nrm], 1) * np.sqrt(w)[:, None]
            A = M[ok_].T @ M[ok_]
            # kleinster Fehler bei |Richtung| = 1
            X, Y, Z = A[:3, :3], A[:3, 3:], A[3:, 3:]
            Zi = np.linalg.pinv(Z)
            ev, eV = np.linalg.eigh(X - Y @ Zi @ Y.T)
            a_ = eV[:, 0]; mo = -Zi @ Y.T @ a_
            res = np.abs(np.cross(r0, nrm) @ a_ + nrm @ mo)
            ok_ = res < max(1e-5, 3 * np.median(res[ok_]))
        if abs(a_ @ ax) > 0.97:
            ax = a_ * np.sign(a_ @ ax)
    e = np.cross(ax, [0, 0, 1.0]); e /= np.linalg.norm(e)
    g = np.cross(ax, e)
    a, b, d = pts @ e, pts @ g, pts @ ax
    th = np.linspace(0, math.pi, 90, endpoint=False)
    # Stützbreiten in viele Richtungen, daraus die Mitte als Ausgleichslösung
    hi_ = np.array([(a * math.cos(t) + b * math.sin(t)).max() for t in th]); lo_ = np.array([(a * math.cos(t) + b * math.sin(t)).min() for t in th])
    (ca, cb), *_ = np.linalg.lstsq(np.stack([np.cos(th), np.sin(th)], 1), (hi_ + lo_) / 2, rcond=None)
    rad = np.concatenate([hi_ - ca * np.cos(th) - cb * np.sin(th), -(lo_ - ca * np.cos(th) - cb * np.sin(th))])
    dm = (d.min() + d.max()) / 2
    return ax, e * ca + g * cb + ax * dm, rad, d.max() - d.min()
hubs = {}
for at, o in final.items():
    if not at.startswith("wheel"):
        continue
    ax, ctr, rad, wid = axle(o, {"tyre"})
    if ax[0] < 0:
        ax = -ax
    hubs[at[-1]] = {"p": Vector(ctr), "r": float(rad.mean()), "w": float(wid), "camber": math.atan2(ax[2], ax[0]), "turn": Vector(ax).rotation_difference(Vector((1, 0, 0))).to_matrix().to_4x4()}
    print("RAD", cid, at, "Sturz %.2f° Vorspur %.2f° r %.4f Unrundheit %.4f" % (math.degrees(math.atan2(ax[2], ax[0])), math.degrees(math.atan2(ax[1], ax[0])), rad.mean(), rad.max() - rad.min()))
for at, o in final.items():
    p = Vector((0, 0, 0))
    if at.startswith("wheel") or at.startswith("brake"):
        w = hubs[at[-1]]
        p = w["p"]
        if at.startswith("wheel"):
            o.data.transform(Matrix.Translation(p) @ w["turn"] @ Matrix.Translation(-p))
            # Manche Modelle liefern den Reifen mit nach innen gedrehten Flächen: im Spiel wäre er unsichtbar
            tyre = [q for q in o.data.polygons if o.data.materials[q.material_index].name == "tyre"]
            if sum(q.area * (q.normal.y * (q.center.y - p.y) + q.normal.z * (q.center.z - p.z)) for q in tyre) < 0:
                print("REIFEN", cid, at, "umgedreht")
                bm = bmesh.new()
                bm.from_mesh(o.data)
                bm.faces.ensure_lookup_table()
                bmesh.ops.reverse_faces(bm, faces=[bm.faces[q.index] for q in tyre])
                bm.to_mesh(o.data)
                bm.free()
            # Höhe der Nabe, bei der das schräge Rad den Boden berührt
            c = abs(w["camber"])
            info["wheels"][at[-1]] = {"x": round(p.x * s, 4), "z": round(-p.y * s, 4), "r": round(w["r"] * s, 4), "w": round(w["w"] * s, 4), "camber": round(w["camber"], 4),
                                      "y": round((w["r"] * math.cos(c) + w["w"] * 0.4 * math.sin(c)) * s, 4), "was": round(p.z * s, 4)}
    elif at == "steer":
        ax, ctr, rad, _ = axle(o)
        if ax[1] < 0:
            ax = -ax  # zum Fahrer hin
        p = Vector(ctr)
        info["steer"] = [round(float(v), 4) for v in (ax[0], ax[2], -ax[1])]
        print("LENKRAD", cid, info["steer"], "r %.3f" % rad.mean(), "Unrundheit %.3f" % (rad.max() - rad.min()))
    elif at.startswith("door"):
        sg = 1 if at.endswith("l") else -1
        p = Vector((sg * (cfg.get("hingeL", 0.78)), -cfg["doorHinge"], 0.6))
    elif at == "hood":
        p = Vector((0, -cfg["hoodHinge"][0], cfg["hoodHinge"][1]))
    elif at == "trunk":
        p = Vector((0, -cfg["trunkHinge"][0], cfg["trunkHinge"][1]))
    elif at.startswith("pop"):
        p = Vector((0, -cfg["pop"]["pivot"][0], cfg["pop"]["pivot"][1]))
        # Winkel in Grad: shut = so weit senken, open = so weit heben (je nachdem, wie das Modell geliefert wird)
        info["pop"] = {k: cfg["pop"][k] for k in ("shut", "open") if k in cfg["pop"]}
    elif at.startswith("dice"):
        b = bb(o)
        p = Vector(((b[0] + b[1]) / 2, (b[2] + b[3]) / 2, (b[4] + b[5]) / 2))
    o.data.transform(Matrix.Scale(s, 4) @ Matrix.Translation(-p))
    o.location = p * s if at[:5] not in ("wheel", "brake") else (0, 0, 0)
    info["pivots"][at] = [round(p.x * s, 4), round(p.z * s, 4), round(-p.y * s, 4)]
if "wheel_f" not in final:
    w = info["wheels"]["r"]
    info["wheels"]["f"] = {**w, "x": round(cfg["wheelL"] * s, 4), "z": round(WF * s, 4)}
else:
    info["wheels"]["f"].setdefault("x", cfg["wheelL"] * s)
info["tris"] = sum(len(p.vertices) - 2 for o in final.values() for p in o.data.polygons)

# ---------- Schriftzüge und Logos aus den Texturen nehmen ----------
def wipe(img, jobs):
    """jobs: [Art, x0, y0, x1, y1, ...], Anteile der Bildgröße von oben links.
    fill = zwischen linkem und rechtem Rand verlaufen lassen, flat + Grauwert, copy + dx, dy, ink = helle Schrift auf Farbe + r, g, b"""
    w, h = img.size
    px = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(h, w, 4)[::-1].copy()
    for kind, x0, y0, x1, y1, *more in jobs:
        a, b, c, d = int(x0 * w), int(y0 * h), min(w, int(x1 * w) + 1), min(h, int(y1 * h) + 1)
        part = px[b:d, a:c]
        if kind == "fill":
            t = np.linspace(0, 1, c - a)[None, :, None]
            part[:] = px[b:d, max(0, a - 1)][:, None] * (1 - t) + px[b:d, min(w - 1, c)][:, None] * t
        elif kind == "flat":
            part[..., :3] = more[0]
        elif kind == "copy":
            dx, dy = round(more[0] * w), round(more[1] * h)
            part[:] = px[b + dy:d + dy, a + dx:c + dx].copy()
        elif kind == "ink":
            part[part[..., 1] > 0.12, :3] = more
    img.pixels.foreach_set(px[::-1].ravel())
    img.update()
    img.pack()
for pat, jobs in cfg.get("wipe", {}).items():
    hit = {n.image for m in bpy.data.materials if m.node_tree and re.search(pat, m.name) for n in m.node_tree.nodes if n.type == "TEX_IMAGE" and n.image}
    assert hit, "wipe ohne Treffer: " + pat
    for img in hit:
        wipe(img, jobs)

for img in bpy.data.images:
    if img.size[0] > 1024 or img.size[1] > 1024:
        f = 1024 / max(img.size)
        img.scale(max(1, int(img.size[0] * f)), max(1, int(img.size[1] * f)))

kit = [at for at in final if at.startswith("kit_")]
if cfg.get("pipes"):
    info["pipes"] = [[round(v * s, 3) for v in p] for p in cfg["pipes"]]
def export(name, q, only=None):
    for o in sc.objects:
        o.select_set(o in only if only else not o.name.startswith("kit_"))
    bpy.ops.export_scene.gltf(filepath=os.path.join(out, name), export_format="GLB", use_selection=True, export_yup=True, export_apply=True, export_animations=False,
                              export_image_format="WEBP", export_image_quality=82, export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6,
                              export_draco_position_quantization=q, export_draco_normal_quantization=10, export_draco_texcoord_quantization=12)
export(cid + ".glb", 15)
# Ein Rad einzeln, damit jede Felge auf jedes Auto passt
rad = final.get(cfg.get("swapWheel", "wheel_r")) or final["wheel_f"]
os.makedirs(os.path.join(out, "wheels"), exist_ok=True)
export("wheels/" + cid + ".glb", 14, [rad])
if kit:
    export(cid + "_kit.glb", 15, [final[k] for k in kit])
# ---------- Leichte Fassung: gleiche Form, nur Verborgenes fehlt ----------
from mathutils.bvhtree import BVHTree
SEE = re.compile("^(glass|lens)$")
def through(m):
    if not m or SEE.match(m.name.split(".")[0]):
        return True
    b = next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None) if m.node_tree else None
    return bool(b and (b.inputs["Alpha"].links or b.inputs["Alpha"].default_value < 0.95))
def solid(l, all_=False):
    v, f = [], []
    for o in l:
        n = len(v)
        v += [o.matrix_world @ x.co for x in o.data.vertices]
        clear = [not all_ and through(m) for m in o.data.materials] or [False]
        f += [[n + i for i in p.vertices] for p in o.data.polygons if not clear[p.material_index]]
    return BVHTree.FromPolygons(v, f)
bpy.context.view_layer.update()
DIRS = []
for i in range(90):
    z = 1 - (i + 0.5) / 90 * 1.3  # auch leicht von unten
    r_, t_ = math.sqrt(max(0, 1 - z * z)), i * 2.399963
    DIRS.append(Vector((math.cos(t_) * r_, math.sin(t_) * r_, z)))
EYE = [Vector((sd * 0.35, 0.4, z)) for sd in (-1, 1) for z in (1.0, 1.08)]
def cull(o, tree, eyes):
    me = o.data
    key, at, seen = {}, [], set()
    for v in me.vertices:
        at.append(key.setdefault(tuple(round(c, 4) for c in v.co), len(key)))
    last = 0
    for p in me.polygons:
        c = o.matrix_world @ p.center
        spots = [c] if p.area < 0.002 else [c] + [c.lerp(o.matrix_world @ me.vertices[i].co, 0.85) for i in p.vertices]
        hit = False
        for q in spots:
            for k in range(len(DIRS)):
                d = DIRS[(k + last) % len(DIRS)]
                if tree.ray_cast(q + d * 0.0025, d)[0] is None:
                    last, hit = (k + last) % len(DIRS), True
                    break
            if not hit and eyes and c.z > 0.4:
                for e in EYE:
                    d = e - q
                    n = d.length
                    if n < 1.9 and tree.ray_cast(q + d / n * 0.0025, d / n, n - 0.02)[0] is None:
                        hit = True
                        break
            if hit:
                break
        if hit:
            seen.add(p.index)
    # Eine Reihe Nachbarn mitnehmen, damit nirgends ein Spalt bleibt
    for _ in range(1):
        pts = {at[i] for p in me.polygons if p.index in seen for i in p.vertices}
        seen |= {p.index for p in me.polygons if any(at[i] in pts for i in p.vertices)}
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.index not in seen], context="FACES")
    bm.to_mesh(me)
    bm.free()
count = lambda l: sum(len(p.vertices) - 2 for o in l for p in o.data.polygons)
shell = [o for at, o in final.items() if at[:5] not in ("wheel", "brake") and not at.startswith("kit_")]
disks = [o for at, o in final.items() if at[:5] in ("wheel", "brake")]
for o in shell + disks:
    o.data = o.data.copy()
T = solid(shell)
for at, o in final.items():
    # Klappscheinwerfer bewegen sich: dort darf nichts als verdeckt gelten
    if o in shell and not at.startswith("pop"):
        cull(o, T, True)
for o in disks:
    cull(o, solid([o]), False)
# Kleinkram (Motor, Sitze, Gitter) wird bei Bedarf gröber. Blech nur, wenn es weit feiner ist, als man je sieht.
def split(o):
    """Material für Material einzeln, damit jedes sein eigenes Maß bekommt"""
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    if len(o.data.materials) > 1:
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.mesh.separate(type="MATERIAL")
        bpy.ops.object.mode_set(mode="OBJECT")
    return list(bpy.context.selected_objects)
full, seen_ = info["tris"], count(shell + disks)
rest = cfg.get("low", 60000)
bits = {at: split(o) for at, o in final.items() if not at.startswith("kit_")}
skin = lambda o: o.data.materials and o.data.materials[0] and re.match("(paint|glass|lens|tyre|bonnet|lamp)", o.data.materials[0].name)
small = [o for l in bits.values() for o in l if not skin(o)]
sheet = [o for l in bits.values() for o in l if o.data.materials and o.data.materials[0] and re.match("(paint|bonnet)", o.data.materials[0].name)]
many = count(sheet)
if many > 90000:
    for o in sheet:
        if count([o]) > 3000:
            thin(o, max(0.4, 90000 / many))
f_ = rest / max(1, count(small))
if f_ < 1:
    for o in small:
        if count([o]) > 1500:
            thin(o, max(0.12, f_))
for at, l in bits.items():
    bpy.ops.object.select_all(action="DESELECT")
    for o in l:
        o.select_set(True)
    bpy.context.view_layer.objects.active = l[0]
    if len(l) > 1:
        bpy.ops.object.join()
    final[at] = bpy.context.view_layer.objects.active
    final[at].name = at
rad = final.get(cfg.get("swapWheel", "wheel_r")) or final["wheel_f"]
print("LEICHT", cid, "voll", full, "sichtbar", seen_, "fertig", count([o for at, o in final.items() if not at.startswith("kit_")]))
for img in bpy.data.images:
    if max(img.size) > 512 and img.size[0]:
        f = 512 / max(img.size)
        img.scale(max(1, int(img.size[0] * f)), max(1, int(img.size[1] * f)))
export(cid + "_low.glb", 13)
export("wheels/" + cid + "_low.glb", 13, [rad])
json.dump(info, open(os.path.join(out, cid + ".json"), "w"), indent=1)
print("OK", cid, info["tris"], json.dumps(info["wheels"]), sorted(final), "Materialien:", sorted({m.name for o in final.values() for m in o.data.materials if m}))

# ---------- Fernfassung für andere Autos in einiger Entfernung: kein Innenraum, wenige Flächen ----------
bpy.context.view_layer.update()
shell = [o for at, o in final.items() if at[:5] not in ("wheel", "brake") and not at.startswith("kit_")]
T = solid(shell, True)
for at, o in final.items():
    if o in shell and not at.startswith("pop"):
        cull(o, T, False)
bits = {at: split(o) for at, o in final.items() if not at.startswith("kit_")}
for at, l in bits.items():
    goal, n = {"whe": 2200, "bra": 150}.get(at[:3], 0), count(l)
    for o in l:
        hull = bool(o.data.materials and o.data.materials[0] and re.match("(paint|bonnet)", o.data.materials[0].name))
        if goal:
            f_ = goal / max(1, n)
        else:
            big = max(1, count([q for at_, l_ in bits.items() if at_[:3] not in ("whe", "bra") for q in l_ if bool(q.data.materials and q.data.materials[0] and re.match("(paint|bonnet)", q.data.materials[0].name)) == hull]))
            f_ = (13000 if hull else 6000) / big
        if f_ < 1 and count([o]) > 60:
            thin(o, max(0.015, f_))
for at, l in bits.items():
    l = [o for o in l if len(o.data.polygons)]
    if not l:
        continue
    bpy.ops.object.select_all(action="DESELECT")
    for o in l:
        o.select_set(True)
    bpy.context.view_layer.objects.active = l[0]
    if len(l) > 1:
        bpy.ops.object.join()
    final[at] = bpy.context.view_layer.objects.active
    final[at].name = at
for img in bpy.data.images:
    if max(img.size) > 128 and img.size[0]:
        q = 128 / max(img.size)
        img.scale(max(1, int(img.size[0] * q)), max(1, int(img.size[1] * q)))
export(cid + "_far.glb", 12)
print("FERN", cid, count([o for at, o in final.items() if not at.startswith("kit_")]))
