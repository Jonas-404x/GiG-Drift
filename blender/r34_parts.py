"""Baut die Anbauteile für den R34. Flügel und Splitter stammen aus der Quelle (r34_kit.glb), der Rest wird am Blech abgetastet.
Aufruf: blender -b --factory-startup --python blender/r34_parts.py -- public/models/r34.glb public/models/r34_parts.glb <r34_kit.glb>
Knoten- und Materialnamen wie in s15_parts.py."""
import os, sys
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "kit_tools.py"), encoding="utf8").read())
kitfile = sys.argv[sys.argv.index("--") + 3]

# ---------- Front: schmale Lippe unter der Schürze ----------
A = math.radians(50)
C = contour(0.262, -A, A, 72)
N = outward(C)
lip = Mesh("front_lip")
def lipprof(i, t):
    e = 1 - abs(2 * t - 1)
    o = 0.012 + 0.04 * sm(e * 5)
    return [(-0.08, 0.196), (o - 0.004, 0.19), (o, 0.194), (o, 0.201), (o - 0.006, 0.206), (-0.002, 0.25), (-0.08, 0.25)]
blade(lip, C, N, lipprof)

can = Mesh("canards")
for sd in (-1, 1):
    for z0, w in ((0.33, 0.085), (0.45, 0.07)):
        a = [math.radians(lerp(36, 58, k / 14)) * sd for k in range(15)]
        P = contour(z0, a[0], a[-1], 14)
        n = outward(P)
        def prof(i, t, w=w, z0=z0):
            z, o = z0 + 0.07 * t * t, w * math.sin(math.pi * min(1, 0.08 + t * 0.62)) + 0.004
            return [(-0.012, z - 0.003), (o, z - 0.003 + 0.012 * t), (o + 0.002, z + 0.012 * t), (o, z + 0.003 + 0.012 * t), (-0.012, z + 0.003)]
        blade(can, P, n, prof)

# ---------- Seiten ----------
side = Mesh("side_blade")
for sd in (-1, 1):
    fs = [lerp(0.90, -0.80, i / 40) for i in range(41)]
    ls = []
    for f in fs:
        h = cast(V(sd * 2, f, 0.19), Vector((-sd, 0, 0)))
        ls.append(abs(h.x) if h and abs(h.x) > 0.6 else None)
    good = [l for l in ls if l]
    ls = [l or sum(good) / len(good) for l in ls]
    for _ in range(10):
        ls = [ls[0]] + [(ls[i - 1] + 2 * ls[i] + ls[i + 1]) / 4 for i in range(1, 40)] + [ls[-1]]
    rows = []
    for i, f in enumerate(fs):
        t = i / 40
        o = 0.012 + 0.055 * sm(t * 6)
        k = 0.08 * sm((t - 0.86) / 0.14)
        sec = [(-0.06, 0.118), (o - 0.004, 0.114), (o, 0.118 + k), (o, 0.125 + k), (o - 0.005, 0.129 + k), (0.006, 0.134 + k * 0.25), (0.003, 0.185), (-0.06, 0.165)]
        rows.append([(sd * (ls[i] + a), f, z) for a, z in sec])
    side.grid(rows, "part")

# ---------- Entenbürzel ----------
duck = Mesh("wing_duck")
def edge(l):
    last = None
    for i in range(80):
        h = top(l, -1.85 - i * 0.005)
        if not h or h.z < 0.75 or (last and last.z - h.z > 0.012):
            return last
        last = h
    return last
ls = [lerp(-0.66, 0.66, i / 40) for i in range(41)]
E_ = [edge(l) for l in ls]
for _ in range(10):
    E_ = [E_[0]] + [(E_[i - 1] + 2 * E_[i] + E_[i + 1]) / 4 for i in range(1, 40)] + [E_[-1]]
rows = []
for l, e in zip(ls, E_):
    k = 1 - sm((abs(l) - 0.46) / 0.2) * 0.8
    sec = []
    for j in range(9):
        t = j / 8
        f = e.y + 0.17 * (1 - t) - 0.026 * k * t
        g = top(l, max(f, e.y + 0.004))
        if not g or g.z < e.z - 0.01:
            g = e
        sec.append((l, f, g.z + 0.002 + 0.075 * k * t ** 2.1))
    tip_ = sec[-1]
    sec += [(l, tip_[1] - 0.005, tip_[2] - 0.004), (l, tip_[1] - 0.002, tip_[2] - 0.011), (l, e.y - 0.002, e.z + 0.012 * k), (l, e.y + 0.006, e.z - 0.02)]
    g = top(l, e.y + 0.15)
    rows.append(sec + [(l, e.y + 0.15, g.z - 0.015)])
duck.grid(rows, "part")

# ---------- Auspuff: ein großes Rohr statt der zwei kleinen ----------
gun = Mesh("exhaust_cannon")
tip(gun, 0.4, 0.315, 0.074, -1.8, -2.36, 0.03, "titan")
gun.tube([(0.4, -1.5, 0.3), (0.4, -1.81, 0.315)], 0.034, "metal", 20)

# ---------- Abschlepphaken ----------
tow = Mesh("tow_hook")
p = front(-0.5, 0.34)
tow.tube([(p.x, p.y - 0.08, p.z), (p.x, p.y + 0.035, p.z)], 0.008, "metal", 12)
rows = []
for k in range(28):
    a = k * math.tau / 28
    rows.append([(p.x + math.cos(a) * q, p.y + 0.066 + y, p.z + math.sin(a) * q) for q, y in ((0.025, -0.006), (0.042, -0.006), (0.045, 0), (0.042, 0.006), (0.025, 0.006), (0.023, 0))])
rows.append(rows[0])
tow.grid(rows, "strap", True, False)
tow.tube([(p.x, p.y + 0.02, p.z), (p.x, p.y + 0.045, p.z)], 0.013, "strap", 14)

# ---------- Scheibenstreifen: folgt der gemessenen Wölbung ----------
ban = Mesh("banner")
def pane(l, z):
    h = cast(V(l, 3, z), Vector((0, 1, 0)), GLASS)
    return h if h and -0.2 < h.y < 1.2 else None
tops = [(l, max((z for z in (1.0 + k * 0.002 for k in range(150)) if pane(l, z)), default=None)) for l in (k * 0.02 for k in range(-22, 23))]
tops = [t for t in tops if t[1]]
ct, _ = clean_fit([[1, l * l] for l, _ in tops], [z for _, z in tops])
zt = ct[0]
side_ = [(z, max((l for l in (k * 0.004 for k in range(80, 200)) if pane(l, z) and pane(-l, z)), default=0.5)) for z in (zt - 0.16 + k * 0.005 for k in range(26))]
cs, _ = clean_fit([[1, z] for z, _ in side_], [l for _, l in side_])
area = [(l, z, pane(l, z)) for l in (k * 0.025 for k in range(-22, 23)) for z in (zt - 0.15 + j * 0.01 for j in range(14))]
area = [(l, z, h.y) for l, z, h in area if h]
bow = lambda l, z: [1, z, z * z, l * l, l * l * z, l ** 4]
cy, off = clean_fit([bow(l, z) for l, z, _ in area], [y for *_, y in area])
print("STREIFEN oben", ct, "seitlich", cs, "Abweichung %.4f" % off)
n, m_, TALL = 96, 10, 0.1
rows = []
for i in range(n + 1):
    u = -1 + 2 * i / n
    r = []
    for j in range(m_ + 1):
        l = u * 0.55
        for _ in range(6):
            z = ct[0] + ct[1] * l * l - 0.012 - TALL * j / m_
            l = u * (cs[0] + cs[1] * z - 0.02)
        r.append((l, float(np.dot(cy, bow(l, z))) + min(off, 0.004) + 0.003, z))
    rows.append(r)
ban.grid(rows, "banner", False, False, lambda i, j: (1 - i / n, 1 - j / m_))

gr = Mesh("strobe_grill")
for sd in (-1, 1):
    h = cast(V(sd * 0.34, 4, 0.4), Vector((0, 1, 0)))
    f = h.y - 0.01 if h and h.y > 1.9 else 2.1
    gr.box((sd * 0.22, f, 0.4), (0.075, 0.012, 0.014), "metal")
    gr.box((sd * 0.22, f + 0.012, 0.4), (0.068, 0.003, 0.009), "led_l" if sd > 0 else "led_r")

# Teile aus der Quelle dazuholen
bpy.ops.import_scene.gltf(filepath=kitfile)
for o in list(bpy.context.scene.objects):
    if o.type == "MESH" and o.name.startswith("kit_"):
        o.name = o.name[4:]
        for i, m in enumerate(o.data.materials):
            o.data.materials[i] = mat("part")
        if not o.data.uv_layers:
            o.data.uv_layers.new(name="UVMap")
        uv = o.data.uv_layers[0].data
        for lp in o.data.loops:
            c = o.matrix_world @ o.data.vertices[lp.vertex_index].co
            uv[lp.index].uv = (c.x + c.z * 0.7, c.y + c.z * 0.7)
finish()
