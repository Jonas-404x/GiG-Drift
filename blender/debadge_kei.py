"""Nimmt Markenzeichen und Schriftzüge aus der Textur des Kei-Trucks. Nach prepare_traffic.py aufrufen:
   python blender/debadge_kei.py public/models/traffic/kei.glb   (braucht Pillow)"""
import io, json, struct, sys
from PIL import Image
path = sys.argv[1]
raw = open(path, "rb").read()
n = struct.unpack_from("<I", raw, 12)[0]
doc, data = json.loads(raw[20:20 + n]), raw[28 + n:]
views = doc["bufferViews"]
at = doc["images"][0]["bufferView"]
parts = [data[v.get("byteOffset", 0):v.get("byteOffset", 0) + v["byteLength"]] for v in views]
im = Image.open(io.BytesIO(parts[at])).convert("RGB")
# Ziel (x0, y0, x1, y1), Verschiebung zur sauberen Fläche daneben
for (x0, y0, x1, y1), (dx, dy) in [((238, 176, 274, 214), (-60, 0)), ((10, 594, 64, 611), (80, 0)), ((236, 592, 288, 612), (-90, 0))]:
    im.paste(im.crop((x0 + dx, y0 + dy, x1 + dx, y1 + dy)), (x0, y0))
out = io.BytesIO()
im.save(out, "WEBP", quality=86)
parts[at] = out.getvalue()
blob = b""
for v, p in zip(views, parts):
    blob += b"\0" * (-len(blob) % 4)
    v["byteOffset"], v["byteLength"] = len(blob), len(p)
    blob += p
blob += b"\0" * (-len(blob) % 4)
doc["buffers"][0]["byteLength"] = len(blob)
head = json.dumps(doc, separators=(",", ":")).encode()
head += b" " * (-len(head) % 4)
open(path, "wb").write(struct.pack("<4sII", b"glTF", 2, 28 + len(head) + len(blob)) + struct.pack("<I4s", len(head), b"JSON") + head + struct.pack("<I4s", len(blob), b"BIN\0") + blob)
