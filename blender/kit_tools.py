"""Werkzeug für die Teilesätze (s15_parts.py, r34_parts.py): Blech abtasten, Profile ziehen, ausgeben. Wird dort mit exec geladen."""
import bpy, bmesh, math, sys
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

src, out = sys.argv[sys.argv.index("--") + 1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
def tree(test):
    bm = bmesh.new()
    for o in bpy.context.scene.objects:
        if o.type != "MESH" or o.name.split(".")[0].startswith(("wheel", "brake")) or not test(o):
            continue
        t = bmesh.new()
        t.from_mesh(o.data)
        bad = [f for f in t.faces if not any(k in o.data.materials[f.material_index].name for k in test.mats)]
        bmesh.ops.delete(t, geom=bad, context="FACES")
        t.transform(o.matrix_world)
        me = bpy.data.meshes.new("t")
        t.to_mesh(me)
        bm.from_mesh(me)
        t.free()
    return BVHTree.FromBMesh(bm)
def only(*mats):
    f = lambda o: True
    f.mats = mats
    return f
SKIN, GLASS = tree(only("paint")), tree(only("glass"))
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)
V = lambda l, f, z: Vector((l, -f, z))
def cast(p, d, t=SKIN):
    h = t.ray_cast(p, d.normalized())[0]
    return h and Vector((h.x, -h.y, h.z))  # -> (l, f, z)
top = lambda l, f, t=SKIN: cast(V(l, f, 3), Vector((0, 0, -1)), t)

def front(l, z, span=0.12):
    """Erste Stelle der Frontschürze bei l, möglichst nah an Höhe z; Öffnungen werden übersprungen"""
    for i in range(int(span / 0.005)):
        for q in (z + i * 0.005, z - i * 0.005):
            h = cast(V(l, 4, q), Vector((0, 1, 0)))
            if h and h.y > 1.8:
                return h
    raise SystemExit("Keine Front bei %.2f %.2f" % (l, z))

mats = {}
def mat(n):
    return mats.setdefault(n, bpy.data.materials.new(n))
made = {}
class Mesh:
    """Sammelt Flächen; Eckpunkte als (l, f, z), UV in Metern"""
    def __init__(s, name):
        s.name, s.bm = name, bmesh.new()
        s.uv = s.bm.loops.layers.uv.new("UVMap")
        s.m = []
        made[name] = s
    def mi(s, m):
        if m not in s.m:
            s.m.append(m)
        return s.m.index(m)
    def face(s, vs, m, uv=None):
        try:
            f = s.bm.faces.new(vs)
        except ValueError:
            return
        f.material_index = s.mi(m)
        f.smooth = True
        for i, l in enumerate(f.loops):
            c = l.vert.co
            l[s.uv].uv = uv[i] if uv else (c.x + c.z * 0.7, c.y + c.z * 0.7)
    def grid(s, rows, m, closed=True, caps=True, uv=None):
        """rows: Querschnitte mit gleich vielen Punkten"""
        R = [[s.bm.verts.new(V(*p)) for p in r] for r in rows]
        n = len(rows[0])
        for i in range(len(R) - 1):
            for j in range(n if closed else n - 1):
                k = (j + 1) % n
                s.face([R[i][j], R[i + 1][j], R[i + 1][k], R[i][k]], m, uv and [uv(i, j), uv(i + 1, j), uv(i + 1, j + 1), uv(i, j + 1)])
        if closed and caps:
            s.face(R[0], m)
            s.face(R[-1][::-1], m)
    def tube(s, path, r, m, n=20, caps=True, uv=None):
        """Rohr entlang path; r = Zahl oder je Punkt"""
        rows = []
        for i, p in enumerate(path):
            p = Vector(p)
            d = (Vector(path[min(i + 1, len(path) - 1)]) - Vector(path[max(i - 1, 0)])).normalized()
            a = d.cross(Vector((0, 0, 1)) if abs(d.z) < 0.9 else Vector((1, 0, 0))).normalized()
            b = d.cross(a)
            # Kehrt das Rohr um (nach innen gestülpter Rand), laufen die Ringe trotzdem gleich herum weiter
            if i and a.dot(last) < 0:
                a = -a
            if i and b.dot(lastb) < 0:
                b = -b
            last, lastb = a, b
            q = r[i] if isinstance(r, (list, tuple)) else r
            rows.append([p + (a * math.cos(t) + b * math.sin(t)) * q for t in (j * math.tau / n for j in range(n))])
        s.grid(rows, m, True, caps, uv)
    def box(s, c, h, m):
        l, f, z = c
        a, b, d = h
        s.grid([[(l + i * a, f - b, z - d), (l + i * a, f + b, z - d), (l + i * a, f + b, z + d), (l + i * a, f - b, z + d)] for i in (-1, 1)], m)
    def plate(s, pts, n, t, m):
        """Ebene Platte: Umriss pts, Dicke t entlang n"""
        n = Vector(n) * t / 2
        s.grid([[Vector(p) + n for p in pts], [Vector(p) - n for p in pts]], m)

lerp = lambda a, b, t: a + (b - a) * t
sm = lambda t: (lambda t: t * t * (3 - 2 * t))(min(1, max(0, t)))

# ---------- Kontur der Frontschürze ----------
def contour(z, a0, a1, n, cf=1.25):
    """Punkte auf dem Blech in Höhe z, vom Punkt (0, cf) aus nach außen gesehen; a = Winkel ab Fahrtrichtung"""
    pts = []
    for i in range(n + 1):
        a = lerp(a0, a1, i / n)
        d = Vector((math.sin(a), math.cos(a)))
        for dz in (0, 0.006, -0.006, 0.014, 0.024, 0.036):
            h = cast(V(d.x * 2.4, cf + d.y * 2.4, z + dz), Vector((-d.x, d.y, 0)))
            if h and h.y > 1.5:
                pts.append(Vector((h.x, h.y)))
                break
        else:
            pts.append(None)
    # Lücken und Ausreißer glätten
    for i, p in enumerate(pts):
        if p is None:
            near = [(abs(i - j), q) for j, q in enumerate(pts) if q]
            pts[i] = min(near, key=lambda e: e[0])[1].copy()
    for _ in range(6):
        pts = [pts[0]] + [(pts[i - 1] + pts[i] * 2 + pts[i + 1]) / 4 for i in range(1, len(pts) - 1)] + [pts[-1]]
    return pts
def outward(pts):
    N = []
    for i in range(len(pts)):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)])
        t = t.normalized() if t.length > 1e-6 else Vector((1, 0))
        N.append(Vector((-t.y, t.x)) if (Vector((-t.y, t.x)).dot(pts[i] - Vector((0, 1.25))) > 0) else Vector((t.y, -t.x)))
    return N
def blade(m, pts, N, prof, mat="part"):
    """prof(i, t) -> Querschnitt [(Abstand nach außen, z)]"""
    m.grid([[(p.x + n.x * o, p.y + n.y * o, z) for o, z in prof(i, i / (len(pts) - 1))] for i, (p, n) in enumerate(zip(pts, N))], mat)

# ---------- Heckflügel ----------
def foil(c, th, camber, n=12):
    """Profil: Nase bei 0, Hinterkante bei c, gewölbt nach unten (Abtrieb)"""
    up, lo = [], []
    for i in range(n + 1):
        x = (1 - math.cos(math.pi * i / n)) / 2
        y = 5 * th * (0.2969 * math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1015 * x ** 4) + 0.004 * x
        k = -camber * 4 * x * (1 - x)
        up.append((x * c, (k + y) * c))
        lo.append((x * c, (k - y) * c))
    return up + lo[::-1][:-1] if abs(up[0][1] - lo[0][1]) < 1e-6 else up + lo[::-1]
def station(l, f, z, sec, ang):
    ca, sa = math.cos(ang), math.sin(ang)
    return [(l, f - (x * ca - y * sa), z + x * sa + y * ca) for x, y in sec]
def rounded(f0, f1, z0, z1, r, l, n=5):
    P = []
    for cf, cz, a0 in ((f0 - r, z1 - r, 0), (f1 + r, z1 - r, 90), (f1 + r, z0 + r, 180), (f0 - r, z0 + r, 270)):
        for k in range(n + 1):
            a = math.radians(a0 + 90 * k / n)
            P.append((l, cf + math.cos(a) * r, cz + math.sin(a) * r))
    return P
def stand(m, l, wf, wz, f0, f1, mt="metal"):
    a, b = top(l, f0), top(l, f1)
    n = 8
    pts = []
    for k in range(n + 1):  # Vorderkante, geschwungen
        t = k / n
        pts.append((l, lerp(f0, wf + 0.035, sm(t)), lerp(a.z - 0.006, wz, t)))
    for k in range(n + 1):
        t = 1 - k / n
        pts.append((l, lerp(f1, wf - 0.075, sm(t) ** 1.0), lerp(b.z - 0.006, wz, t)))
    m.plate(pts, (1, 0, 0), 0.009, mt)
    # Fuß auf dem Kofferraumdeckel
    r = []
    for i in (-1, 1):
        r.append([(l + i * 0.022, f, top(l + i * 0.022, f).z + dz) for f, dz in ((f0 + 0.02, -0.004), (f0 + 0.02, 0.005), (f1 - 0.02, 0.005), (f1 - 0.02, -0.004))])
    m.grid(r, mt)
    for f in (f0 + 0.01, f1 - 0.01):
        for i in (-1, 1):
            z = top(l + i * 0.015, f).z + 0.005
            m.tube([(l + i * 0.015, f, z), (l + i * 0.015, f, z + 0.005)], 0.005, "metal", 8)

def tip(m, l, z, r, f0, f1, dz, mt):
    p0, p1 = Vector((l, f0, z)), Vector((l, f1, z + dz))
    n = 14
    m.tube([p0.lerp(p1, k / n) for k in range(n + 1)] + [p1 + Vector((0, 0.002, 0)), p1 + Vector((0, 0.03, 0))], [r] * (n + 1) + [r - 0.004, r - 0.005], mt, 36, False, lambda i, j: (j / 36, min(1, i / n)))
    # Innen hohl: Rohrwand bis weit nach vorn, erst ganz hinten im Dunkeln ein Abschluss
    deep = min(0.4, (f0 - f1) - 0.04)
    q = lambda t: p1.lerp(p0, t / (f0 - f1))
    m.tube([q(0.028), q(0.09)], r - 0.005, "metal", 36, False)
    m.tube([q(0.09), q(deep)], r - 0.005, "soot", 36, False)
    m.tube([q(deep), q(deep + 0.004)], r - 0.0045, "soot", 36, True)
def clean_fit(A, b):
    """Kleinste Quadrate, Ausreißer fliegen in drei Durchgängen raus"""
    A, b = np.array(A), np.array(b)
    ok = np.ones(len(b), bool)
    for _ in range(3):
        c = np.linalg.lstsq(A[ok], b[ok], rcond=None)[0]
        e = np.abs(A @ c - b)
        ok = e < max(0.002, 2.5 * np.median(e[ok]))
    return c, float(e[ok].max())

def finish():
    tris = 0
    for n_, m in made.items():
        bmesh.ops.remove_doubles(m.bm, verts=m.bm.verts, dist=1e-5)
        bmesh.ops.recalc_face_normals(m.bm, faces=m.bm.faces)
        me = bpy.data.meshes.new(n_)
        m.bm.to_mesh(me)
        for k in m.m:
            me.materials.append(mat(k))
        o = bpy.data.objects.new(n_, me)
        bpy.context.scene.collection.objects.link(o)
        # Kanten ab 32 Grad bleiben hart
        for e in me.edges:
            e.use_edge_sharp = False
        bpy.context.view_layer.objects.active = o
        o.select_set(True)
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(32))
        o.select_set(False)
        t = sum(len(p.vertices) - 2 for p in me.polygons)
        tris += t
        c = [v.co for v in me.vertices]
        print("TEIL", n_, t, "l %.2f..%.2f f %.2f..%.2f z %.3f..%.3f" % (min(v.x for v in c), max(v.x for v in c), min(-v.y for v in c), max(-v.y for v in c), min(v.z for v in c), max(v.z for v in c)))
    for o in bpy.context.scene.objects:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", use_selection=True, export_yup=True, export_apply=True, export_animations=False, export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6, export_draco_position_quantization=14, export_draco_normal_quantization=10, export_draco_texcoord_quantization=12)
    print("OK", tris)
