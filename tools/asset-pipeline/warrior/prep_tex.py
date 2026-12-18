# usage: python3 -I prep_tex.py <pbr dir> <humanoids Humans dir> <out dir>
# Tinted PBR textures for the warrior (inputs: Drive CC0 sets + humanoids pack masks)
import sys, os
from PIL import Image, ImageOps, ImageEnhance, ImageChops
P = sys.argv[1]; H = sys.argv[2] + "/Textures"
O = sys.argv[3]; os.makedirs(O, exist_ok=True)
def tint(img, rgb, keep=0.35):
    g = ImageOps.grayscale(img).convert("RGB")
    t = Image.new("RGB", img.size, rgb)
    out = ImageChops.multiply(g, t)
    out = ImageEnhance.Brightness(out).enhance(1.6)
    return Image.blend(out, img.convert("RGB"), keep)
def sz(im, n): return im.resize((n, n), Image.LANCZOS)
# Game light: the scene environment is weak (scene.environmentIntensity 0.18, see web/src/game/engine/ibl.ts), so a
# fully metallic, dark surface has almost nothing to reflect and renders black. Metals here are dark steel by eye, not
# by albedo: mid-grey colour (sRGB ~150), metalness ~0.8 on clean metal so some sunlight is diffused, as the
# procedural armour does (metalness 0.85 in engine/materials.ts).
# dark steel: rusty metal desaturated, mostly clean with worn edges
d = Image.open(f"{P}/rusty/rusty_metal_02_diff_1k.jpg").convert("RGB")
steel = ImageEnhance.Color(d).enhance(0.18); steel = ImageEnhance.Brightness(steel).enhance(1.0); steel = ImageEnhance.Contrast(steel).enhance(0.75)
sz(steel, 1024).save(f"{O}/steel_c.png")
r = Image.open(f"{P}/rusty/rusty_metal_02_rough_1k.jpg").convert("L"); r = r.point(lambda v: int(v * 0.55 + 40))
m = r.point(lambda v: 205 if v < 150 else 100)  # clean metal ~0.8, rougher rust patches less metallic
orm = Image.merge("RGB", (Image.open(f"{P}/rusty/rusty_metal_02_ao_1k.jpg").convert("L"), r, m))
sz(orm, 512).save(f"{O}/steel_orm.png"); sz(Image.open(f"{P}/rusty/rusty_metal_02_nor_gl_1k.jpg").convert("RGB"), 512).save(f"{O}/steel_n.png")
# chain mail
c = Image.open(f"{P}/mail/Chainmail001_1K-JPG_Color.jpg").convert("RGB"); c = ImageEnhance.Brightness(ImageEnhance.Color(c).enhance(0.3)).enhance(1.75)
sz(c, 512).save(f"{O}/mail_c.png")
mr = Image.open(f"{P}/mail/Chainmail001_1K-JPG_Roughness.jpg").convert("L"); mm = Image.open(f"{P}/mail/Chainmail001_1K-JPG_Metalness.jpg").convert("L")
sz(Image.merge("RGB", (Image.new("L", mr.size, 255), mr, mm.point(lambda v: int(v * 0.8)))), 256).save(f"{O}/mail_orm.png")
sz(Image.open(f"{P}/mail/Chainmail001_1K-JPG_NormalGL.jpg").convert("RGB"), 256).save(f"{O}/mail_n.png")
# leather: dark brown
l = Image.open(f"{P}/leather/leather_red_02_coll1_1k.jpg").convert("RGB")
sz(ImageEnhance.Brightness(tint(l, (92, 60, 38), 0.15)).enhance(1.9), 512).save(f"{O}/leather_c.png")  # was sRGB ~36/22/13: black in game
lr = Image.open(f"{P}/leather/leather_red_02_rough_1k.jpg").convert("L"); la = Image.open(f"{P}/leather/leather_red_02_ao_1k.jpg").convert("L")
sz(Image.merge("RGB", (la, lr, Image.new("L", lr.size, 0))), 256).save(f"{O}/leather_orm.png")
sz(Image.open(f"{P}/leather/leather_red_02_nor_gl_1k.jpg").convert("RGB"), 256).save(f"{O}/leather_n.png")
# fur: dark grey-brown
f = Image.open(f"{P}/fur/faux_fur_geometric_diff_1k.jpg").convert("RGB")
pf = Image.open(f"{H}/T_Cloth_Fur.png").convert("RGB").resize((512, 512))
ImageEnhance.Brightness(tint(pf, (88, 70, 52), 0.0)).enhance(0.85).save(f"{O}/fur_c.png")
fr = Image.open(f"{P}/fur/faux_fur_geometric_rough_1k.jpg").convert("L")
sz(Image.merge("RGB", (Image.new("L", fr.size, 255), fr, Image.new("L", fr.size, 0))), 256).save(f"{O}/fur_orm.png")
sz(Image.open(f"{P}/fur/faux_fur_geometric_nor_gl_1k.jpg").convert("RGB"), 256).save(f"{O}/fur_n.png")
# pack tiling textures -> tinted colour (cloak weave, quilt)
def packtile(name, rgb, out, n=256):
    im = Image.open(f"{H}/{name}").convert("RGB"); tint(im, rgb, 0.0).resize((n, n)).save(f"{O}/{out}")
packtile("T_Cloth_Weave.png", (52, 46, 40), "cloak_c.png")
packtile("T_Cloth_Quilt.png", (70, 50, 40), "quilt_c.png")
# hair cards: tint colour, keep alpha
hc = Image.open(f"{H}/T_Hair_Cards.png").convert("RGBA"); a = hc.split()[3]
col = ImageChops.multiply(hc.convert("RGB"), Image.new("RGB", hc.size, (70, 50, 36)))
col = ImageEnhance.Brightness(col).enhance(1.3); col.putalpha(a); col.save(f"{O}/hair_c.png")
print("ok")
# eyes: sclera, iris and pupil from the pack's eye mask (R iris, G pupil)
em = Image.open(f"{H}/T_Eye_Mask.png").convert("RGBA"); er, eg = em.split()[0], em.split()[1]
eo = Image.composite(Image.new("RGB", em.size, (58, 74, 70)), Image.new("RGB", em.size, (214, 205, 192)), er)
Image.composite(Image.new("RGB", em.size, (8, 8, 8)), eo, eg).save(f"{O}/eye_c.png")
print("eyes ok")
