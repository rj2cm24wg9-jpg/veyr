"""Shared helpers: make one MakeHuman (MPFB) person from a people.json entry. Run inside Blender with the MPFB add-on."""
import bpy, glob, json, os, sys
from bl_ext.user_default.mpfb.services import HumanService, LocationService, TargetService

DATA = LocationService.get_user_data()
TARGETS = os.path.join(LocationService.get_mpfb_data(), "targets")


def quiet():
    import logging
    logging.disable(logging.INFO)


def target_files(name):
    """'cheek/cheek-bones-incr' -> its file, or the left and right pair when the control has two sides."""
    folder, stem = name.split("/")
    one = os.path.join(TARGETS, folder, stem + ".target.gz")
    if os.path.exists(one):
        return [one]
    pair = [os.path.join(TARGETS, folder, s + stem + ".target.gz") for s in ("l-", "r-")]
    if not all(os.path.exists(p) for p in pair):
        raise SystemExit(f"no such target: {name}")
    return pair


def asset(kind, name, ext="mhclo"):
    hits = sorted(glob.glob(os.path.join(DATA, kind, name, "*." + ext)))
    if not hits:
        raise SystemExit(f"no {kind}/{name}")
    return hits[0]


def make_person(spec, skin_type="MAKESKIN", dress=()):
    macro = TargetService.get_default_macro_info_dict()
    macro.update({k: v for k, v in spec["macro"].items() if k != "race"})
    macro["race"] = dict(spec["macro"]["race"])
    base = HumanService.create_human(mask_helpers=True, detailed_helpers=True, extra_vertex_groups=True, feet_on_ground=True, scale=0.1, macro_detail_dict=macro)
    for t, w in spec.get("targets", {}).items():
        if w:
            for f in target_files(t):
                TargetService.load_target(base, f, weight=w)
    rig = HumanService.add_builtin_rig(base, "mixamo")
    HumanService.set_character_skin(asset("skins", spec["skin"], "mhmat"), base, skin_type=skin_type, material_instances=False)
    got = {"base": base, "rig": rig}
    add = lambda kind, name, t: HumanService.add_mhclo_asset(asset(kind, name), base, asset_type=t, subdiv_levels=0, material_type="MAKESKIN")
    got["eyes"] = add("eyes", "high-poly", "Eyes")
    got["eyebrows"] = add("eyebrows", spec["eyebrows"], "Eyebrows")
    got["eyelashes"] = add("eyelashes", spec.get("eyelashes", "eyelashes01"), "Eyelashes")
    if spec.get("hair"):
        got["hair"] = add("hair", spec["hair"], "Hair")
    if spec.get("beard"):
        got["beard"] = add("clothes", spec["beard"], "Clothes")
    for c in dress:
        got[c] = add("clothes", c, "Clothes")
    return got
