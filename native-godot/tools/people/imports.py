"""Sets how Godot takes the pictures beside a body or a place: kept in the console's own compressed kinds, with smaller copies for afar.

python3 native-godot/tools/people/imports.py native-godot/art/people   (after the first import, then import again; then art/places)
"""
import pathlib, re, sys
for p in sorted(pathlib.Path(sys.argv[1]).rglob("*.webp.import")):
    kind = p.name.split(".")[0].rsplit("_", 1)[-1]; t = p.read_text()
    for k, v in {"compress/mode": 2, "compress/high_quality": "true" if kind == "coat" else "false", "compress/normal_map": 1 if kind == "relief" else 2, "mipmaps/generate": "true", "detect_3d/compress_to": 0}.items(): t = re.sub(rf"(?m)^{re.escape(k)}=.*$", f"{k}={v}", t)
    p.write_text(t)
