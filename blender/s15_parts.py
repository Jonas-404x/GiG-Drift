"""Baut die Anbauteile für den S15 passend auf die Karosserie.
Aufruf: blender -b --factory-startup --python blender/s15_parts.py -- public/models/s15.glb public/models/s15_parts.glb

Alle Konturen werden am Blech abgetastet, nicht geraten. Knotenname = Teil, Materialname = Rolle:
part (Wagenfarbe, Carbon oder Schwarz), metal, titan, soot, led_l, led_r, strap, banner. Koordinaten wie im Spiel: l = links, f = vorn, z = oben."""
import os, sys
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "kit_tools.py"), encoding="utf8").read())

# ---------- Front ----------
A = math.radians(64)
C = contour(0.105, -A, A, 72)
N = outward(C)
lip = Mesh("front_lip")
def lipprof(i, t):
    e = 1 - abs(2 * t - 1)
    o = 0.028 + 0.034 * sm(e * 5)
    return [(-0.07, 0.062), (o - 0.004, 0.058), (o, 0.062), (o, 0.068), (o - 0.005, 0.072), (-0.004, 0.08), (-0.07, 0.08)]
blade(lip, C, N, lipprof)
# Zugstreben
for sd in (-1, 1):
    i = min(range(len(C)), key=lambda k: abs(C[k].x - sd * 0.42))
    p, n = C[i], N[i]
    up = front(p.x, 0.235)
    lip.tube([(p.x + n.x * 0.045, p.y + n.y * 0.045, 0.07), (up.x, up.y - 0.004, up.z)], 0.0045, "metal", 8)
# Race-Splitter: weiter vorn, mit hochgezogenen Enden
race = Mesh("front_race")
def raceprof(i, t):
    e = 1 - abs(2 * t - 1)
    o = 0.05 + 0.05 * sm(e * 4)
    k = 0.05 * (1 - sm(e * 7))
    return [(-0.07, 0.056), (o - 0.004, 0.053 + k * 0.4), (o, 0.056 + k), (o, 0.061 + k), (o - 0.006, 0.065 + k), (-0.004, 0.08), (-0.07, 0.08)]
blade(race, C, N, raceprof)
for sd in (-1, 1):
    for x in (0.28, 0.52):
        i = min(range(len(C)), key=lambda k: abs(C[k].x - sd * x))
        p, n = C[i], N[i]
        up = front(p.x, 0.24)
        race.tube([(p.x + n.x * 0.08, p.y + n.y * 0.08, 0.063), (up.x, up.y - 0.004, up.z)], 0.0045, "metal", 8)

can = Mesh("canards")
for sd in (-1, 1):
    for z0, w in ((0.215, 0.085), (0.335, 0.07)):
        a = [math.radians(lerp(38, 62, k / 14)) * sd for k in range(15)]
        P = contour(z0, a[0], a[-1], 14)
        n = outward(P)
        def prof(i, t, w=w, z0=z0):
            z, o = z0 + 0.075 * t * t, w * math.sin(math.pi * min(1, 0.08 + t * 0.62)) + 0.004
            return [(-0.012, z - 0.003), (o, z - 0.003 + 0.012 * t), (o + 0.002, z + 0.012 * t), (o, z + 0.003 + 0.012 * t), (-0.012, z + 0.003)]
        blade(can, P, n, prof)

# ---------- Seiten ----------
side = Mesh("side_blade")
for sd in (-1, 1):
    fs = [lerp(0.80, -0.84, i / 40) for i in range(41)]
    ls = []
    for f in fs:
        h = cast(V(sd * 2, f, 0.075), Vector((-sd, 0, 0)))
        ls.append(abs(h.x) if h else 0.835)
    for _ in range(8):
        ls = [ls[0]] + [(ls[i - 1] + 2 * ls[i] + ls[i + 1]) / 4 for i in range(1, 40)] + [ls[-1]]
    rows = []
    for i, f in enumerate(fs):
        t = i / 40
        o = 0.012 + 0.052 * sm(t * 6)
        k = 0.075 * sm((t - 0.86) / 0.14)
        sec = [(-0.05, 0.05), (o - 0.004, 0.046), (o, 0.05 + k), (o, 0.056 + k), (o - 0.005, 0.06 + k), (0.006, 0.064 + k * 0.25), (0.002, 0.092), (-0.05, 0.075)]
        rows.append([(sd * (ls[i] + a), f, z) for a, z in sec])
    side.grid(rows, "part")

# ---------- Heck ----------
diff = Mesh("diffuser")
def bottom(t):
    return lerp(-1.74, -2.175, t), 0.095 + 0.085 * t * t
W = 0.235
diff.grid([[(sd * W, bottom(t)[0], bottom(t)[1] + dz) for t, dz in [(k / 10, 0) for k in range(11)] + [(1 - k / 10, 0.008) for k in range(11)]] for sd in (-1, 1)], "part")
def fin(l, f0, f1, lo, hi0, hi1, tilt=0):
    diff.plate([(l, f0, hi0), (l + tilt, f0 - 0.03, lo + 0.012), (l + tilt, f1 + 0.03, lo + 0.028), (l + tilt * 0.9, f1 - 0.006, lo + 0.05), (l, f1, hi1)], (1, 0, 0), 0.007, "part")
for l in (-0.225, -0.075, 0.075, 0.225):
    fin(l, -1.78, -2.185, 0.055, 0.1, 0.178)

# ---------- Heckflügel ----------
gt = Mesh("wing_gt")
S1, S2 = foil(0.27, 0.11, 0.055), foil(0.1, 0.1, 0.05)
gt.grid([station(l, -1.78, 1.135 - 0.012 * (abs(l) / 0.8) ** 2, S1, math.radians(7 - 3 * abs(l))) for l in [lerp(-0.8, 0.8, i / 32) for i in range(33)]], "part")
gt.grid([station(l, -2.022, 1.19 - 0.012 * (abs(l) / 0.8) ** 2, S2, math.radians(27)) for l in [lerp(-0.8, 0.8, i / 32) for i in range(33)]], "part")
for sd in (-1, 1):
    gt.plate(rounded(-1.75, -2.13, 1.045, 1.265, 0.035, sd * 0.804), (1, 0, 0), 0.006, "part")
    stand(gt, sd * 0.4, -1.86, 1.122, -1.66, -1.84)
    gt.box((sd * 0.4, -1.88, 1.118), (0.011, 0.05, 0.008), "metal")

arch = Mesh("wing_arch")
S3 = foil(0.17, 0.15, 0.03)
rows = []
for i in range(49):
    u = lerp(-1, 1, i / 48)
    e = abs(u)
    l = u * 0.74
    # Enden laufen rund in die Kotflügelkante
    h = 0.15 * (1 - max(0, (e - 0.78) / 0.22) ** 2.2)
    f = -1.83 + 0.09 * e ** 3
    g = top(max(-0.7, min(0.7, l)), f - 0.07)
    z = (g.z if g else 0.79) - 0.01 + h + 0.008
    rows.append(station(l, f, z, S3, math.radians(8)))
arch.grid(rows, "part")
for sd in (-1, 1):
    l, f = sd * 0.3, -1.91
    g = top(l, f)
    arch.grid([[(l + i * 0.012, f + a, zz) for a, zz in ((0.05, g.z - 0.005), (0.035, g.z + 0.15), (-0.035, g.z + 0.15), (-0.045, g.z - 0.012))] for i in (-1, 1)], "part")

duck = Mesh("wing_duck")
rows = []
def edge(l):
    """Hinterkante des Deckels: wo die Fläche steil nach unten abkippt"""
    last = None
    for i in range(60):
        f = -1.80 - i * 0.006
        h = top(l, f)
        if not h or h.z < 0.7 or (last and last.z - h.z > 0.012):
            return last
        last = h
    return last
ls = [lerp(-0.7, 0.7, i / 40) for i in range(41)]
E_ = [edge(l) for l in ls]
for _ in range(10):
    E_ = [E_[0]] + [(E_[i - 1] + 2 * E_[i] + E_[i + 1]) / 4 for i in range(1, 40)] + [E_[-1]]
for l, e in zip(ls, E_):
    k = 1 - sm((abs(l) - 0.5) / 0.2) * 0.75
    sec = []
    for j in range(9):
        t = j / 8
        f = e.y + 0.17 * (1 - t) - 0.028 * k * t
        g = top(l, max(f, e.y + 0.004))
        if not g or g.z < e.z - 0.01:
            g = e
        sec.append((l, f, g.z + 0.002 + 0.078 * k * t ** 2.1))
    tip_ = sec[-1]
    sec += [(l, tip_[1] - 0.005, tip_[2] - 0.004), (l, tip_[1] - 0.002, tip_[2] - 0.011), (l, e.y - 0.002, e.z + 0.012 * k), (l, e.y + 0.006, e.z - 0.02)]
    g = top(l, e.y + 0.15)
    sec += [(l, e.y + 0.15, g.z - 0.015)]
    rows.append(sec)
duck.grid(rows, "part")

# ---------- Auspuff ----------
twin = Mesh("exhaust_twin")
for l in (0.335, 0.465):
    tip(twin, l, 0.15, 0.052, -1.80, -2.235, 0.012, "titan")
twin.tube([(0.4, -1.72, 0.15), (0.4, -1.82, 0.15)], 0.075, "metal", 28)
twin.tube([(0.4, -1.45, 0.14), (0.4, -1.73, 0.15)], 0.032, "metal", 20)
gun = Mesh("exhaust_cannon")
tip(gun, 0.41, 0.145, 0.078, -1.62, -2.27, 0.035, "titan")
gun.tube([(0.41, -1.4, 0.14), (0.41, -1.63, 0.145)], 0.034, "metal", 20)

# ---------- Kleinteile ----------
tow = Mesh("tow_hook")
p = front(-0.47, 0.205)
tow.tube([(p.x, p.y - 0.08, p.z), (p.x, p.y + 0.035, p.z)], 0.008, "metal", 12)
ring = [(p.x + math.cos(a) * 0.034, p.y + 0.066, p.z + math.sin(a) * 0.034) for a in (k * math.tau / 28 for k in range(28))]
rows = []
for k in range(28):
    a = k * math.tau / 28
    rows.append([(p.x + math.cos(a) * q, p.y + 0.066 + y, p.z + math.sin(a) * q) for q, y in ((0.025, -0.006), (0.042, -0.006), (0.045, 0), (0.042, 0.006), (0.025, 0.006), (0.023, 0))])
rows.append(rows[0])
tow.grid(rows, "strap", True, False)
tow.tube([(p.x, p.y + 0.02, p.z), (p.x, p.y + 0.045, p.z)], 0.013, "strap", 14)

ban = Mesh("banner")
# Streifen folgt der Scheibe: oben der Glaskante samt runder Ecken, seitlich den A-Säulen.
# Kanten und Wölbung kommen aus Ausgleichskurven durch die Messpunkte, deshalb gibt es keine Zacken.
def pane(l, z):
    h = cast(V(l, 3, z), Vector((0, 1, 0)), GLASS)
    return h if h and -0.1 < h.y < 1.2 else None
tops = [(l, max((z for z in (0.95 + k * 0.001 for k in range(160)) if pane(l, z)), default=None)) for l in (k * 0.01 for k in range(-45, 46))]
tops = [t for t in tops if t[1]]
ct, _ = clean_fit([[1, l * l] for l, _ in tops], [z for _, z in tops])
side_ = [(z, max(l for l in (k * 0.002 for k in range(200, 360)) if pane(l, z) and pane(-l, z))) for z in (0.90 + k * 0.005 for k in range(28))]
cs, _ = clean_fit([[1, z] for z, _ in side_], [l for _, l in side_])
area = [(l, z, pane(l, z)) for l in (k * 0.02 for k in range(-27, 28)) for z in (0.94 + j * 0.01 for j in range(14))]
area = [(l, z, h.y) for l, z, h in area if h]
bow = lambda l, z: [1, z, z * z, l * l, l * l * z, l ** 4]
cy, off = clean_fit([bow(l, z) for l, z, _ in area], [y for *_, y in area])
print("STREIFEN oben", ct, "seitlich", cs, "Abweichung %.4f" % off)
edge_l = lambda z: cs[0] + cs[1] * z - 0.012
edge_z = lambda l: ct[0] + ct[1] * l * l - 0.008
n, m_, TALL, RC = 96, 10, 0.098, 0.05
rows = []
for i in range(n + 1):
    u = -1 + 2 * i / n
    r = []
    for j in range(m_ + 1):
        l = u * 0.57
        for _ in range(6):
            z = edge_z(l) - TALL * j / m_
            l = u * edge_l(z)
        # Runde obere Ecken wie beim Glas
        d = edge_l(z) - abs(l)
        if d < RC:
            z = min(z, edge_z(l) - RC + math.sqrt(max(0, RC * RC - (RC - d) ** 2)))
        r.append((l, float(np.dot(cy, bow(l, z))) + min(off, 0.004) + 0.0025, z + 0.001))
    rows.append(r)
ban.grid(rows, "banner", False, False, lambda i, j: (1 - i / n, 1 - j / m_))

bay = Mesh("strobe_bay")
for sd in (-1, 1):
    for f in (1.0, 1.5):
        bay.box((sd * 0.5, f, 0.6), (0.012, 0.075, 0.012), "metal")
        bay.box((sd * 0.5 - sd * 0.004, f, 0.613), (0.008, 0.068, 0.003), "led_l" if sd > 0 else "led_r")
gr = Mesh("strobe_grill")
for sd in (-1, 1):
    h = cast(V(sd * 0.2, 4, 0.3), Vector((0, 1, 0)))
    f = h.y - 0.005 if h and h.y > 1.9 else 2.06
    gr.box((sd * 0.2, f, 0.29), (0.075, 0.012, 0.014), "metal")
    gr.box((sd * 0.2, f + 0.012, 0.29), (0.068, 0.003, 0.009), "led_l" if sd > 0 else "led_r")

finish()
