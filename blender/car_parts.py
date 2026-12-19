"""Baut Anbauteile für jedes Auto: alles wird am Blech des jeweiligen Modells abgetastet.
Aufruf: blender -b --factory-startup --python blender/car_parts.py -- public/models/<auto>.glb public/models/<auto>_parts.glb <auto> [vorhandene Teile]
Mit vorhandenen Teilen (S15, R34) bleiben deren Formen, nur was dort fehlt, kommt dazu.
Knotenname = Teil, Materialname = Rolle, siehe s15_parts.py."""
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
exec(open(os.path.join(HERE, "kit_tools.py"), encoding="utf8").read())
args = sys.argv[sys.argv.index("--") + 1:]
car, have = args[2], args[3] if len(args) > 3 else None
info = json.load(open(os.path.join(os.path.dirname(os.path.abspath(args[0])), car + ".json"), encoding="utf8"))
WF, WR = info["wheels"]["f"], info["wheels"]["r"]

# Serienflügel zählen nicht zum Blech: (Objekt, Hinterkante höchstens, Höhe mindestens), siehe STOCK in car.js
STOCK = {"sx180": ("trunk", -1.88, 0.9), "rx7": ("trunk", -1.5, 0.98), "lp770": ("body", -2.07, 0.88)}
# Auspuff: [(l, z, Radius)] für Doppelrohr und Kanone; fehlt er, passt dort nichts hin
PIPE = {"sx180": ([(0.425, 0.17, 0.05), (0.555, 0.17, 0.05)], [(0.49, 0.175, 0.078)]),
        "ae86": ([(0.405, 0.235, 0.045), (0.515, 0.235, 0.045)], [(0.46, 0.235, 0.068)]),
        "rx7": ([(-0.46, 0.25, 0.052), (-0.59, 0.25, 0.052)], [(-0.525, 0.25, 0.08)]),
        "m3": ([(0.287, 0.27, 0.06), (-0.287, 0.27, 0.06)], [(0.29, 0.275, 0.085), (-0.29, 0.275, 0.085)])}

bpy.ops.import_scene.gltf(filepath=args[0])
def hull():
    bm = bmesh.new()
    for o in bpy.context.scene.objects:
        if o.type != "MESH" or o.name.split(".")[0].startswith(("wheel", "brake", "pop", "steer", "dice", "plate")):
            continue
        t = bmesh.new()
        t.from_mesh(o.data)
        t.transform(o.matrix_world)
        bad = [f for f in t.faces if any(k in o.data.materials[f.material_index].name.lower() for k in ("glass", "lens", "interior", "seat", "belt"))]
        bmesh.ops.delete(t, geom=bad, context="FACES")
        S = STOCK.get(car)
        if S and o.name.split(".")[0] == S[0]:
            bmesh.ops.remove_doubles(t, verts=t.verts, dist=1e-4)
            t.verts.ensure_lookup_table()
            seen, kill = set(), []
            for v in t.verts:
                if v in seen:
                    continue
                st, c = [v], []
                seen.add(v)
                while st:
                    x = st.pop()
                    c.append(x)
                    for e in x.link_edges:
                        w = e.other_vert(x)
                        if w not in seen:
                            seen.add(w)
                            st.append(w)
                if max(-x.co.y for x in c) < S[1] and max(x.co.z for x in c) > S[2]:
                    kill += c
            bmesh.ops.delete(t, geom=kill, context="VERTS")
        me = bpy.data.meshes.new("t")
        t.to_mesh(me)
        bm.from_mesh(me)
        t.free()
    return BVHTree.FromBMesh(bm)
SKIN = hull()
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)
def cast(p, d, t=None):
    h = (t or SKIN).ray_cast(p, d.normalized())[0]
    return h and Vector((h.x, -h.y, h.z))
def top(l, f, t=None):
    return cast(V(l, f, 3), Vector((0, 0, -1)), t)
def front(l, z, span=0.12):
    for i in range(int(span / 0.005)):
        for q in (z + i * 0.005, z - i * 0.005):
            h = cast(V(l, 4, q), Vector((0, 1, 0)))
            if h and h.y > 1.7:
                return h
    raise SystemExit("Keine Front bei %.2f %.2f" % (l, z))
ahead = lambda l, z: cast(V(l, 4, z), Vector((0, 1, 0)))
back = lambda l, z: cast(V(l, -4, z), Vector((0, -1, 0)))
flank = lambda sd, f, z: cast(V(sd * 2, f, z), Vector((-sd, 0, 0)))
scan = lambda test, a, b, s=0.005: next((a + i * s for i in range(int((b - a) / s)) if test(a + i * s)), None)
def smooth(a, n=8):
    for _ in range(n):
        a = [a[0]] + [(a[i - 1] + 2 * a[i] + a[i + 1]) / 4 for i in range(1, len(a) - 1)] + [a[-1]]
    return a
NOSE = max(h.y for h in (ahead(0, z * 0.02) for z in range(5, 40)) if h)
zb = max(scan(lambda z: (lambda h: h and h.y > NOSE - 0.25)(ahead(l, z)), 0.03, 0.5) or 0 for l in (0, 0.25, 0.45, -0.3))
TAIL = min(h.y for h in (back(0.2, z * 0.02) for z in range(8, 45)) if h)
zr = max(scan(lambda z: (lambda h: h and h.y < TAIL + 0.22)(back(l, z)), 0.05, 0.6) or 0 for l in (0, 0.2, 0.3))
zs = max(scan(lambda z: (lambda h: h and abs(h.x) > 0.6)(flank(1, f, z)), 0.03, 0.5) or 0 for f in (0.4, 0, -0.4))
print("MASSE", car, "Nase %.3f unten %.3f Heck %.3f unten %.3f Schweller %.3f" % (NOSE, zb, TAIL, zr, zs))
CF = WF["z"]

# ---------- Front ----------
A = math.radians(58)
# Je Richtung zählt die am weitesten vorstehende Stelle der unteren Schürze
C = [max(ps, key=lambda p: (p - Vector((0, CF))).length) for ps in zip(*(contour(zb + dz, -A, A, 72, CF) for dz in (0.015, 0.035, 0.06, 0.085)))]
N = outward(C)
lip, race = Mesh("front_lip"), Mesh("front_race")
# Der Lambo trägt ab Werk einen Splitter, darunter passt nichts mehr
if car == "lp770":
    made.pop("front_lip"), made.pop("front_race")
def lipprof(i, t):
    e = 1 - abs(2 * t - 1)
    o = 0.022 + 0.034 * sm(e * 5)
    return [(-0.07, zb - 0.012), (o - 0.004, zb - 0.016), (o, zb - 0.012), (o, zb - 0.005), (o - 0.005, zb), (-0.003, zb + 0.012), (-0.07, zb + 0.012)]
def raceprof(i, t):
    e = 1 - abs(2 * t - 1)
    o, k = 0.05 + 0.055 * sm(e * 4), 0.055 * (1 - sm(e * 7))
    return [(-0.07, zb - 0.018), (o - 0.004, zb - 0.021 + k * 0.4), (o, zb - 0.018 + k), (o, zb - 0.012 + k), (o - 0.006, zb - 0.008 + k), (-0.004, zb + 0.008), (-0.07, zb + 0.008)]
blade(lip, C, N, lipprof)
blade(race, C, N, raceprof)
for sd in (-1, 1):
    for x in (0.26, 0.5):
        i = min(range(len(C)), key=lambda k: abs(C[k].x - sd * x))
        p, n = C[i], N[i]
        up = front(p.x, zb + 0.17)
        race.tube([(p.x + n.x * 0.08, p.y + n.y * 0.08, zb - 0.01), (up.x, up.y - 0.004, up.z)], 0.0045, "metal", 8)
can = Mesh("canards")
for sd in (-1, 1):
    for z0, w in ((zb + 0.1, 0.085), (zb + 0.22, 0.07)):
        a = [math.radians(lerp(40, 60, k / 14)) * sd for k in range(15)]
        P = contour(z0, a[0], a[-1], 14, CF)
        n = outward(P)
        def prof(i, t, w=w, z0=z0):
            z, o = z0 + 0.07 * t * t, w * math.sin(math.pi * min(1, 0.08 + t * 0.62)) + 0.004
            return [(-0.012, z - 0.003), (o, z - 0.003 + 0.012 * t), (o + 0.002, z + 0.012 * t), (o, z + 0.003 + 0.012 * t), (-0.012, z + 0.003)]
        blade(can, P, n, prof)

# ---------- Seiten ----------
side = Mesh("side_blade")
for sd in (-1, 1):
    fs = [lerp(WF["z"] - WF["r"] - 0.1, WR["z"] + WR["r"] + 0.08, i / 40) for i in range(41)]
    ls = [abs(h.x) if h and abs(h.x) > 0.6 else None for h in (flank(sd, f, zs + 0.025) for f in fs)]
    mid = sorted(l for l in ls if l)
    ls = smooth([l if l and abs(l - mid[len(mid) // 2]) < 0.12 else mid[len(mid) // 2] for l in ls], 10)
    rows = []
    for i, f in enumerate(fs):
        t = i / 40
        o, k = 0.012 + 0.053 * sm(t * 6), 0.075 * sm((t - 0.86) / 0.14)
        rows.append([(sd * (ls[i] + a), f, zs + z) for a, z in [(-0.05, -0.016), (o - 0.004, -0.02), (o, -0.016 + k), (o, -0.01 + k), (o - 0.005, -0.006 + k), (0.006, k * 0.25), (0.002, 0.028), (-0.05, 0.012)]])
    side.grid(rows, "part")

# ---------- Verbreiterungen, aufgeschraubt ----------
# Die Radläufe des Lambos sind eckig und laufen in Luftschächte aus: dort hält nichts
flare = Mesh("flares") if car != "lp770" else None
for W, name in ((WF, "f"), (WR, "r")) if flare else ():
    cy = W["y"] - (sum(info["wheels"][k]["y"] - info["wheels"][k].get("was", info["wheels"][k]["y"]) for k in "fr") / 2)
    for sd in (-1, 1):
        ang, R0 = [math.radians(a) for a in range(-14, 195, 4)], []
        hit = lambda a, q: (lambda h: h and abs(h.x) > W["x"] - 0.03 and abs(h.x))(flank(sd, W["z"] + math.cos(a) * q, cy + math.sin(a) * q))
        for a in ang:
            R0.append(next((q for q in (W["r"] * 0.9 + i * 0.004 for i in range(60)) if hit(a, q) and hit(a, q + 0.012)), None))
        keep = [(a, r) for a, r in zip(ang, R0) if r and cy + math.sin(a) * r > zs - 0.005 and hit(a, r + 0.09)]
        r_ = smooth([r for _, r in keep], 4)
        x0 = smooth([hit(a, r + 0.012) for a, r in keep], 4)
        x1 = smooth([hit(a, r + 0.09) for a, r in keep], 4)
        rows = []
        for i, (a, _) in enumerate(keep):
            t = i / (len(keep) - 1)
            e = 0.35 + 0.65 * sm((1 - abs(2 * t - 1)) * 4)
            r, X, Y = r_[i], max(x0[i], x1[i] - 0.03), x1[i]
            sec = [(r + 0.09, Y - 0.012), (r + 0.09, Y + 0.004), (r + 0.064, Y + 0.008 + 0.004 * e), (r + 0.05, lerp(X, Y, 0.5) + 0.034 * e + 0.004), (r + 0.016, X + 0.055 * e), (r - 0.004, X + 0.058 * e), (r - 0.012, X + 0.05 * e), (r - 0.004, X - 0.03)]
            rows.append([(sd * x, W["z"] + math.cos(a) * q, cy + math.sin(a) * q) for q, x in sec])
        flare.grid(rows, "part")
        for i in range(3, len(keep) - 2, 5):
            a, q = keep[i][0], r_[i] + 0.077
            p = lambda x: (sd * x, W["z"] + math.cos(a) * q, cy + math.sin(a) * q)
            flare.tube([p(x1[i]), p(x1[i] + 0.011)], 0.0075, "metal", 8)

# ---------- Diffusor ----------
if car != "lp770":
    diff = Mesh("diffuser")
    W_ = 0.31
    low = lambda t: (lerp(TAIL + 0.4, TAIL + 0.02, t), zr - 0.055 + 0.07 * t * t)
    diff.grid([[(sd * W_, low(t)[0], low(t)[1] + dz) for t, dz in [(k / 10, 0) for k in range(11)] + [(1 - k / 10, 0.008) for k in range(11)]] for sd in (-1, 1)], "part")
    for l in (-0.3, -0.18, -0.06, 0.06, 0.18, 0.3):
        diff.plate([(l, TAIL + 0.38, zr - 0.05), (l, TAIL + 0.34, zr - 0.085), (l, TAIL + 0.02, zr - 0.06), (l, TAIL - 0.02, zr - 0.035), (l, TAIL - 0.012, zr + 0.018)], (1, 0, 0), 0.007, "part")

# ---------- Heckflügel ----------
def edge(l):
    """Hinterkante des Deckels: wo die Fläche steil nach unten abkippt"""
    if car == "ae86":
        # Glas reicht fast bis zur Kante: von hinten suchen, wo der Deckel flach wird
        for i in range(80):
            h, g = top(l, TAIL + 0.02 + i * 0.005), top(l, TAIL + 0.04 + i * 0.005)
            if h and g and h.z > 0.7 and abs(g.z - h.z) < 0.012:
                return h
    last = None
    for i in range(110):
        h = top(l, TAIL + 0.4 - i * 0.005)
        if not h or h.z < 0.6 or (last and last.z - h.z > 0.012):
            if last and last.y < TAIL + 0.36:
                return last
            if not h:
                return last
        last = h
    return last
EL = {sd: edge(sd * 0.4) for sd in (-1, 1)}
E0 = edge(0.0)
e, zd = min(EL[1].y, E0.y + 0.03), max(EL[1].z, EL[-1].z)
print("DECKEL Kante %.3f Höhe %.3f" % (e, zd))
def pylon(m, l, wf, wz, f0, f1, over=False):
    a, b = top(l, f0), top(l, f1)
    n, pts = 10, []
    for k in range(n + 1):
        t = k / n
        pts.append((l, lerp(f0, wf + 0.04, sm(t)), lerp(a.z - 0.008, wz, t)))
    for k in range(n + 1):
        t = 1 - k / n
        pts.append((l, lerp(f1, wf - 0.07, sm(t)), lerp(b.z - 0.008, wz, t)))
    m.plate(pts, (1, 0, 0), 0.009, "metal")
    m.grid([[(l + i * 0.022, f, top(l, f).z + dz) for f, dz in ((f0 + 0.015, -0.006), (f0 + 0.015, 0.005), (f1 - 0.015, 0.005), (f1 - 0.015, -0.006))] for i in (-1, 1)], "metal")
gt = Mesh("wing_gt")
z = zd + 0.3
S1, S2 = foil(0.27, 0.11, 0.055), foil(0.1, 0.1, 0.05)
us = [lerp(-0.8, 0.8, i / 32) for i in range(33)]
gt.grid([station(l, e + 0.16, z - 0.012 * (abs(l) / 0.8) ** 2, S1, math.radians(7 - 3 * abs(l))) for l in us], "part")
gt.grid([station(l, e - 0.082, z + 0.055 - 0.012 * (abs(l) / 0.8) ** 2, S2, math.radians(27)) for l in us], "part")
for sd in (-1, 1):
    gt.plate(rounded(e + 0.19, e - 0.19, z - 0.09, z + 0.13, 0.035, sd * 0.804), (1, 0, 0), 0.006, "part")
    pylon(gt, sd * 0.4, e + 0.08, z - 0.013, e + 0.2, e + 0.05)
# Schwanenhals: große Fläche, von oben gehalten
swan = Mesh("wing_swan")
z = zd + 0.4
S3 = foil(0.34, 0.1, 0.06)
us = [lerp(-0.88, 0.88, i / 36) for i in range(37)]
swan.grid([station(l, e + 0.15, z, S3, math.radians(9)) for l in us], "part")
swan.grid([[(l, e - 0.182, z + 0.045), (l, e - 0.188, z + 0.045), (l, e - 0.188, z + 0.078), (l, e - 0.182, z + 0.078)] for l in (-0.88, 0.88)], "part")
for sd in (-1, 1):
    P = rounded(e + 0.2, e - 0.25, z - 0.19, z + 0.12, 0.03, sd * 0.884)
    swan.plate(P, (1, 0, 0), 0.006, "part")
    l, f0, f1 = sd * 0.42, e + 0.22, e + 0.08
    a, b = top(l, f0), top(l, f1)
    # Vorderkante steigt vor dem Flügel hoch und greift von oben auf die Fläche
    neck = [(l, f1, b.z - 0.008), (l, e + 0.16, zd + 0.13), (l, e + 0.185, z - 0.05), (l, e + 0.175, z + 0.03), (l, e + 0.12, z + 0.052), (l, e - 0.04, z + 0.048), (l, e - 0.04, z + 0.068), (l, e + 0.1, z + 0.1), (l, e + 0.2, z + 0.085), (l, e + 0.245, z + 0.02), (l, e + 0.25, z - 0.08), (l, e + 0.235, zd + 0.1), (l, f0 + 0.01, a.z - 0.008)]
    swan.plate(neck, (1, 0, 0), 0.01, "metal")
    swan.grid([[(l + i * 0.024, f, top(l, f).z + dz) for f, dz in ((f0 + 0.02, -0.006), (f0 + 0.02, 0.006), (f1 - 0.02, 0.006), (f1 - 0.02, -0.006))] for i in (-1, 1)], "metal")
if car != "lp770":
    duck = Mesh("wing_duck")
    LW = 0.62 if car in ("rx7", "m3") else 0.68
    ls = [lerp(-LW, LW, i / 40) for i in range(41)]
    E_ = [edge(l) or E0 for l in ls]
    print("KANTE", " ".join("%.2f:%.3f/%.3f" % (l, q.y, q.z) for l, q in list(zip(ls, E_))[20::2]))
    # Ausgleichskurve durch die Kante: Wischer, Schlösser und Fugen machen sonst Wellen
    cf_, _ = clean_fit([[1, l * l, l ** 4] for l in ls], [q.y for q in E_])
    cz_, _ = clean_fit([[1, l * l, l ** 4] for l in ls], [q.z for q in E_])
    E_ = [Vector((l, float(np.dot(cf_, [1, l * l, l ** 4])), float(np.dot(cz_, [1, l * l, l ** 4])))) for l in ls]
    rows = []
    for l, q in zip(ls, E_):
        k = 1 - sm((abs(l) - LW + 0.2) / 0.2) * 0.8
        sec = []
        for j in range(9):
            t = j / 8
            f = q.y + 0.15 * (1 - t) - 0.026 * k * t
            g = top(l, max(f, q.y + 0.004))
            if not g or not q.z - 0.012 < g.z < q.z + 0.07:
                g = q
            sec.append((l, f, g.z + 0.002 + 0.078 * k * t ** 2.1))
        a = sec[-1]
        sec += [(l, a[1] - 0.005, a[2] - 0.004), (l, a[1] - 0.002, a[2] - 0.011), (l, q.y - 0.002, q.z + 0.012 * k), (l, q.y + 0.006, q.z - 0.02)]
        rows.append(sec + [(l, q.y + 0.13, min(max((top(l, q.y + 0.13) or q).z, q.z), q.z + 0.05) - 0.015)])
    duck.grid(rows, "part")

# ---------- Lamellen über der Heckscheibe ----------
pane_ = lambda l, f: (lambda h: h if h and h.z > 0.7 and (lambda s: not s or s.z < h.z + 0.02)(top(l, f)) else None)(top(l, f, GLASS))
fs = [f for f in (-0.35 - i * 0.01 for i in range(170)) if pane_(0.12, f)]
if car not in ("lp770", "rx7") and len(fs) > 25:
    f0, f1 = max(fs), min(fs)
    lou = Mesh("louver")
    cnt = max(5, round((f0 - f1) / 0.115))
    ends = {-1: [], 1: []}
    for i in range(cnt):
        f = lerp(f0 - 0.03, f1 + 0.05, i / (cnt - 1))
        half = next((l for l in (0.2 + k * 0.01 for k in range(60)) if not (pane_(l, f) and pane_(-l, f))), 0.7) - 0.035
        rows = []
        for j in range(17):
            l = lerp(-half, half, j / 16)
            h = next((h for h in (pane_(l * k, f + d) for d in (0, 0.02, -0.02, 0.05, -0.05) for k in (1, 0.97, 0.9, 0.8, 0.6, -0.9, -0.6)) if h), None) or pane_(0.12, f) or h
            rows.append([(l, f + 0.02, h.z + 0.012), (l, f - 0.085, h.z + 0.034), (l, f - 0.085, h.z + 0.04), (l, f + 0.02, h.z + 0.019)])
        for sd in (-1, 1):
            ends[sd].append(Vector(rows[0 if sd < 0 else -1][0]) + Vector((-sd * 0.012, 0, 0)))
        lou.grid(rows, "part")
    for sd in (-1, 1):
        lou.tube([p + Vector((0, 0, 0.004)) for p in ends[sd]], 0.009, "part", 8)

# ---------- Dach ----------
fr = scan(lambda q: not pane_(0.0, -q) and top(0.0, -q).z > 1.0 and not top(0.0, -q, GLASS), -1.2, 0.6, 0.01)
glass_top = next((f for f in (1.2 - i * 0.01 for i in range(160)) if top(0, f) and top(0, f).z > 1.0 and (lambda g: not g or g.z < top(0, f).z - 0.002)(top(0, f, GLASS))), 0.2)
print("DACH vorn %.2f" % glass_top)
sc = Mesh("roof_scoop")
a, rows, inner = glass_top - 0.14, [], []
for i in range(17):
    t = i / 16
    f, w, h = a - 0.34 * t, 0.15 * (1 - 0.55 * t * t), 0.075 * (1 - t) ** 0.8 + 0.002
    g = lambda l: top(l, f).z
    rows.append([(l, f, g(l) + (h if k else -0.006)) for l, k in [(-w, 0), (-w * 0.86, 1), (-w * 0.5, 1), (0, 1), (w * 0.5, 1), (w * 0.86, 1), (w, 0)]])
sc.grid(rows, "part", True, False)
R0 = rows[0]
m0 = sum((Vector(p) for p in R0), Vector()) / len(R0)
sc.grid([[Vector(p) + Vector((0, 0.0005, 0)) for p in R0], [m0 + (Vector(p) - m0) * 0.86 + Vector((0, 0.0005, 0)) for p in R0], [m0 + (Vector(p) - m0) * 0.8 + Vector((0, -0.06, 0)) for p in R0]], "part", True, False)
sc.face([sc.bm.verts.new(V(*(m0 + (Vector(p) - m0) * 0.8 + Vector((0, -0.06, 0))))) for p in R0], "soot")
rack = Mesh("roof_rack")
b0, b1 = glass_top - 0.12, glass_top - (0.72 if car != "lp770" else 0.55)
hw = 0.42
zt = max(top(l, f).z for l in (0, hw) for f in (b0, (b0 + b1) / 2, b1)) + 0.07
ring_ = lambda z, w, r: [rack.tube([(w * x, lerp(b0, b1, y), z) for x, y in p], r, "black", 10) for p in ([(-1, 0), (1, 0)], [(1, 0), (1, 1)], [(1, 1), (-1, 1)], [(-1, 1), (-1, 0)])]
ring_(zt, hw, 0.011)
ring_(zt + 0.085, hw, 0.011)
for i in range(1, 8):
    f = lerp(b0, b1, i / 8)
    rack.tube([(-hw, f, zt), (hw, f, zt)], 0.007, "black", 8)
for sd in (-1, 1):
    for y in (0, 0.33, 0.67, 1):
        f = lerp(b0, b1, y)
        rack.tube([(sd * hw, f, zt), (sd * hw, f, zt + 0.085)], 0.008, "black", 8)
    for y in (0.12, 0.88):
        f = lerp(b0, b1, y)
        rack.tube([(sd * hw, f, zt), (sd * (hw + 0.02), f, top(sd * (hw + 0.02), f).z - 0.004)], 0.011, "black", 8)
for x in (-0.27, -0.09, 0.09, 0.27):
    rack.tube([(x, b0 + 0.012, zt + 0.045), (x, b0 + 0.05, zt + 0.045)], 0.05, "black", 20)
    rack.tube([(x, b0 + 0.05, zt + 0.045), (x, b0 + 0.053, zt + 0.045)], 0.043, "metal", 20)

# ---------- Auspuff ----------
if car in PIPE:
    for name, list_ in zip(("exhaust_twin", "exhaust_cannon"), PIPE[car]):
        m = Mesh(name)
        for l, z, r in list_:
            tip(m, l, z, r, TAIL + 0.4, TAIL - 0.07, 0.012, "titan")
            m.tube([(l, TAIL + 0.6, z), (l, TAIL + 0.39, z)], r * 0.55, "metal", 20)

# ---------- Abschlepphaken und Grillblitzer ----------
tow = Mesh("tow_hook")
p = front(-0.5, zb + 0.12)
tow.tube([(p.x, p.y - 0.08, p.z), (p.x, p.y + 0.035, p.z)], 0.008, "metal", 12)
rows = []
for k in range(28):
    a = k * math.tau / 28
    rows.append([(p.x + math.cos(a) * q, p.y + 0.066 + y, p.z + math.sin(a) * q) for q, y in ((0.025, -0.006), (0.042, -0.006), (0.045, 0), (0.042, 0.006), (0.025, 0.006), (0.023, 0))])
rows.append(rows[0])
tow.grid(rows, "strap", True, False)
tow.tube([(p.x, p.y + 0.02, p.z), (p.x, p.y + 0.045, p.z)], 0.013, "strap", 14)
gr = Mesh("strobe_grill")
for sd in (-1, 1):
    h = front(sd * 0.22, zb + 0.14)
    gr.box((sd * 0.22, h.y + 0.004, h.z), (0.075, 0.012, 0.014), "metal")
    gr.box((sd * 0.22, h.y + 0.016, h.z), (0.068, 0.003, 0.009), "led_l" if sd > 0 else "led_r")

# ---------- Scheibenstreifen ----------
def banner():
    def pane(l, z):
        h = cast(V(l, 3, z), Vector((0, 1, 0)), GLASS)
        return h if h and -0.4 < h.y < 1.4 else None
    tops = [(l, max((z for z in (0.85 + k * 0.002 for k in range(260)) if pane(l, z)), default=None)) for l in (k * 0.02 for k in range(-22, 23))]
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
    # Flache Scheiben: gleiche Breite auf dem Glas, nicht in der Höhe
    slope = abs(float(np.dot(cy, bow(0, zt - 0.03))) - float(np.dot(cy, bow(0, zt - 0.08)))) / 0.05
    n, m_, TALL = 96, 10, 0.16 / math.sqrt(1 + slope * slope) if slope > 1.2 else 0.1
    rows = []
    for i in range(n + 1):
        u, r = -1 + 2 * i / n, []
        for j in range(m_ + 1):
            l = u * 0.55
            for _ in range(6):
                z = ct[0] + ct[1] * l * l - 0.012 - TALL * j / m_
                l = u * (cs[0] + cs[1] * z - 0.02)
            r.append((l, float(np.dot(cy, bow(l, z))) + min(off, 0.004) + 0.004, z))
        rows.append(r)
    Mesh("banner").grid(rows, "banner", False, False, lambda i, j: (1 - i / n, 1 - j / m_))
banner()

# Kennzeichen hinten: Lage messen, wird in car.js eingetragen
for z in [0.3 + 0.04 * i for i in range(15)]:
    a, b = back(0, z - 0.05), back(0, z + 0.05)
    if a and b:
        print("SCHILD %.2f f %.3f %.3f Neigung %.2f" % (z, a.y, b.y, math.atan2(b.y - a.y, 0.1)))

if have:
    bpy.ops.import_scene.gltf(filepath=have)
    for o in list(bpy.context.scene.objects):
        made.pop(o.name, None)
        for i, m in enumerate(o.data.materials):
            o.data.materials[i] = mat(m.name.split(".")[0])
finish()
