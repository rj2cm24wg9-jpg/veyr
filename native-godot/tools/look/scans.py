# CC0 scans (Poly Haven, ambientCG) to the sheets the native game's look is drawn with: art/look/<sheet>_{color,relief}.
#   python3 -I scans.py CACHE ART [sheet ...]     CACHE keeps the downloads, ART is native-godot/art/look
#   python3 -I scans.py CACHE ART painted RAW     packs what run.mjs painted: RAW is its OUT/raw
# A sheet is a column of square layers, one under the other; Godot imports it as an array of textures.
#   color   .webp, RGB the colour graded to Painted Dusk, A the height of the surface (0 low, 1 proud; not in fabric)
#   relief  .jpg without colour subsampling: R, G the normal (green up the picture), B the roughness
# `mean` grades a layer to a colour of the art bible. Without it the layer averages middle grey (MID), and the shader paints it.
# `web` is the browser game's own grade of the same scan, step for step (tools/asset-pipeline/building-scans.py).
import io, json, os, sys, urllib.request, zipfile
import numpy as np
from PIL import Image

CACHE, ART = sys.argv[1:3]
N = 1024
MID = 0.36

SHEETS = {
    # the scans of tools/look/village.ts
    "fabric": [
        dict(name="masonry", ph="medieval_blocks_05", mean=(188, 177, 156), con=.8, chroma=.55, paint=.5, flat=.7, web=True),
        dict(name="ashlar", ph="medieval_blocks_03", mean=(146, 143, 134), con=.95, chroma=.5, paint=.5, flat=.5, web=True),
        dict(name="thatch", ph="thatch_roof_angled", mean=(150, 124, 80), con=.85, chroma=.25, paint=.3, flat=.6, web=True),
        dict(name="shingle", ph="roof_slates_02", mean=(104, 94, 82), con=.8, chroma=.5, paint=.35, flat=.6, web=True),
        dict(name="boards", ph="brown_planks_03", mean=(122, 96, 68), con=.85, chroma=.3, paint=.35, flat=.5, web=True),
        dict(name="timber", ph="rough_wood", mean=(188, 184, 178), con=.75, chroma=.5, paint=.35, flat=.75, web=True),
        dict(name="plaster", ph="plastered_stone_wall", mean=(214, 203, 183), con=.42, chroma=.3, paint=.35, flat=.5, web=True),
        dict(name="flags", ph="monastery_stone_floor", mean=(140, 130, 114), con=.9, chroma=.5, paint=.4, flat=.5, web=True),
        dict(name="bark", acg="Bark007", mean=(118, 100, 82), con=.9, chroma=.45, paint=.3, flat=.5),
    ],
    "ground": [
        dict(name="grass", ph="forrest_ground_01", con=1.1, chroma=.3, paint=.25, flat=.7, bump=1.2),
        dict(name="litter", ph="leaves_forest_ground", con=.8, chroma=.35, paint=.3, flat=.7),
        dict(name="dirt", ph="forest_ground_04", con=1.15, chroma=.3, paint=.25, flat=.7, bump=1.2),
        dict(name="mud", ph="brown_mud_03", con=1.1, chroma=.3, paint=.25, flat=.7),
        dict(name="cobble", ph="cobblestone_floor_04", con=1., chroma=.3, paint=.3, flat=.5),
        dict(name="rock", acg="Rock030", con=1.1, chroma=.3, paint=.35, flat=.7),
        dict(name="moss", acg="Moss002", con=1., chroma=.3, paint=.25, flat=.4),
        dict(name="cliff", ph="aerial_rocks_02", con=1.1, chroma=.25, paint=.35, flat=.7),
    ],
    # skins 1 to 4 of tools/look/shapes.ts
    "wood": [
        dict(name="oak", acg="Bark007", con=1.1, chroma=.25, paint=.25, flat=.6, bump=1.2),
        dict(name="pine", ph="pine_bark", con=1., chroma=.25, paint=.25, flat=.6, bump=1.2),
        dict(name="birch", ph="japanese_sycamore", con=.8, chroma=.2, paint=.25, flat=.6),
        dict(name="rock", acg="Rock030", con=1.1, chroma=.2, paint=.35, flat=.7, bump=1.2),
    ],
}

def fetch(url, file):
    if not os.path.exists(file):
        os.makedirs(os.path.dirname(file), exist_ok=True)
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "curl/8"}), timeout=120) as r: data = r.read()
        with open(file + ".part", "wb") as f: f.write(data)
        os.rename(file + ".part", file)
    return file

def scan(layer):
    """the scan's pictures: diff, nor, rough, disp, ao"""
    got = {}
    if "ph" in layer:
        id = layer["ph"]
        files = json.load(open(fetch(f"https://api.polyhaven.com/files/{id}", f"{CACHE}/{id}/files.json")))
        for part, names in dict(diff=["Diffuse", "diff", "Diff"], nor=["nor_gl"], rough=["Rough", "rough"], disp=["Displacement", "disp"], ao=["AO", "ao"]).items():
            key = next((n for n in names if n in files), None)
            if key: got[part] = Image.open(fetch(files[key]["1k"]["jpg"]["url"], f"{CACHE}/{id}/{part}.jpg"))
    else:
        id = layer["acg"]
        z = zipfile.ZipFile(fetch(f"https://ambientcg.com/get?file={id}_1K-JPG.zip", f"{CACHE}/{id}/{id}.zip"))
        for part, end in dict(diff="_Color.jpg", nor="_NormalGL.jpg", rough="_Roughness.jpg", disp="_Displacement.jpg", ao="_AmbientOcclusion.jpg").items():
            name = next((n for n in z.namelist() if n.endswith(end)), None)
            if name: got[part] = Image.open(io.BytesIO(z.read(name)))
    if not {"diff", "nor", "rough"} <= set(got): raise SystemExit(f"{layer['name']}: the scan {id} has only {sorted(got)}")
    return got

lin = lambda a: np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
srgb = lambda a: (lambda b: np.where(b <= .0031308, b * 12.92, 1.055 * b ** (1 / 2.4) - .055))(np.clip(a, 0, 1))
def pixels(img, mode): 
    a = np.asarray(img.convert("I") if mode == "L" and img.mode.startswith("I") else img.convert(mode), float)
    a = a / (65535. if a.max() > 255 else 255.)
    im = [Image.fromarray(c.astype("float32")).resize((N, N), Image.LANCZOS) for c in (a[..., k] if a.ndim == 3 else a for k in range(a.shape[2] if a.ndim == 3 else 1))]
    out = np.clip(np.stack([np.asarray(c, float) for c in im], -1), 0, 1)
    return out if mode == "RGB" else out[..., 0]
def blur(a, r):  # a box three times over, wrapped: the tile stays a tile
    for _ in range(3):
        for ax in (0, 1):
            n = a.shape[ax]
            c = np.cumsum(np.concatenate([np.take(a, range(-r - 1, 0), ax), a, np.take(a, range(0, r), ax)], ax), ax)
            a = (np.take(c, range(2 * r + 1, 2 * r + 1 + n), ax) - np.take(c, range(0, n), ax)) / (2 * r + 1)
    return a
def brushed(a, r=3):  # each pixel takes the calmest of the four squares it is a corner of: strokes, not noise
    l = a.mean(-1, keepdims=True)
    def box(x): return sum(np.roll(x, (dy, dx), (0, 1)) for dy in range(r + 1) for dx in range(r + 1)) / (r + 1) ** 2
    ma, ml = box(a), box(l); va = box(l * l) - ml * ml
    at = [(sy, sx) for sy in (0, -r) for sx in (0, -r)]
    k = np.argmin(np.stack([np.roll(va, s, (0, 1)) for s in at]), 0)
    return np.take_along_axis(np.stack([np.roll(ma, s, (0, 1)) for s in at]), k[None], 0)[0]

def layer_of(s):
    got, web = scan(s), "web" in s
    a = lin(pixels(got["diff"], "RGB")); l = a @ np.array([.2126, .7152, .0722]); L = np.log(l + .003)
    L = L - blur(L, N // (10 if web else 12)) * s["flat"]; L -= L.mean()
    tone = a / (l[..., None] + 1e-4); tm = tone.reshape(-1, 3).mean(0)
    tone = 1 + (tone / tm - 1) * s["chroma"]
    o = np.exp(L * s["con"])[..., None] * tone
    if "ao" in got and not web: o = o * (.55 + .45 * pixels(got["ao"], "L"))[..., None]
    want = lin(np.array(s["mean"]) / 255.) if "mean" in s else MID * (1 + (tm / tm.mean() - 1) * .3)
    o = o / o.reshape(-1, 3).mean(0) * want
    o = o * (1 - s["paint"]) + brushed(o) * s["paint"]
    if not web:
        o = np.where(o < .6, o, .6 + .4 * (1 - np.exp(-(o - .6) / .4)))  # a soft shoulder: nothing is clipped white
        o = o / o.reshape(-1, 3).mean(0) * want
    h = pixels(got["disp"], "L") if "disp" in got else l
    lo, hi = np.percentile(h, 1), np.percentile(h, 99); h = np.clip((h - lo) / max(hi - lo, 1e-3), 0, 1)
    n = np.clip(.5 + (pixels(got["nor"], "RGB")[..., :2] - .5) * s.get("bump", 1.), 0, 1)
    r = pixels(got["rough"], "L"); r = np.clip(.84 + (r - r.mean()) * 1.1, .5 if web else .35, 1)
    print(f"  {s['name']}: {s.get('ph') or s.get('acg')}, mean {np.round(srgb(o.reshape(-1, 3).mean(0)) * 255).astype(int).tolist()}, height {lo:.2f} to {hi:.2f}", flush=True)
    by = lambda x: (np.clip(x, 0, 1) * 255 + .5).astype("uint8")
    return by(np.dstack([srgb(o), np.maximum(h, 1 / 255)])), by(np.dstack([n, r]))

def painted(raw):
    for name in ("leaves", "fern"):
        Image.open(f"{raw}/{name}.png").save(f"{ART}/{name}.webp", quality=88, alpha_quality=95, method=5, exact=True)
    Image.open(f"{raw}/signs.png").save(f"{ART}/signs.png", optimize=True)  # lettering: nothing may blur it
    for file in sorted(os.listdir(raw)):  # bare bytes: name.raw is square, name.WxH.raw is not
        if not file.endswith(".raw"): continue
        name, *size = file[:-4].split("."); a = np.fromfile(f"{raw}/{file}", "uint8")
        w, h = map(int, size[0].split("x")) if size else (int((len(a) / 4) ** .5),) * 2
        a = a.reshape(h, w) if len(a) == w * h else a.reshape(h, w, -1)
        Image.fromarray(a).save(f"{ART}/{name}.png", optimize=True)
        print(name, a.shape, os.path.getsize(f"{ART}/{name}.png") // 1024, "kB")

if __name__ == "__main__":
    from concurrent.futures import ProcessPoolExecutor
    os.makedirs(ART, exist_ok=True)
    if sys.argv[3:4] == ["painted"]: sys.exit(painted(sys.argv[4]))
    for sheet in sys.argv[3:] or SHEETS:
        print(sheet, flush=True)
        with ProcessPoolExecutor(4) as pool: layers = list(pool.map(layer_of, SHEETS[sheet]))
        # nothing asks how high a wall's stones stand: without that its sheet takes half the memory
        Image.fromarray(np.concatenate([c[..., :3] if sheet == "fabric" else c for c, _ in layers])).save(f"{ART}/{sheet}_color.webp", quality=88, alpha_quality=80, method=5, exact=True)
        Image.fromarray(np.concatenate([r for _, r in layers])).save(f"{ART}/{sheet}_relief.jpg", quality=88, subsampling=0, optimize=True)
        for part in ("color.webp", "relief.jpg"): print("  ", part, os.path.getsize(f"{ART}/{sheet}_{part}") // 1024, "kB")
