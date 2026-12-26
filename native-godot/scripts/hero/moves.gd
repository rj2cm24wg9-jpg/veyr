class_name Moves
## The swings of each weapon family: how long, how far, how wide, how hard. Ported from systems/combat/movesets.ts,
## dagger.ts and bow.ts with the features the shipped game has on (movesets, daggers, bows).

## Fractions of a swing at which the blow lands.
const LANDS := {"light1": 0.36, "light2": 0.36, "light3": 0.42, "heavy": 0.3, "cast": 0.3}
const PACE := {"dagger": 0.82, "fists": 0.85, "sword": 1.0, "spear": 1.05, "mace": 1.1, "axe": 1.12, "greatsword": 1.28, "pick": 1.0}
## Families that borrow another's swings.
const BORROWS := {"greatsword": "mace", "axe": "mace"}

static var _made: Dictionary = {}


## {dur, reach, arc, mul, stamina, poise} for a family and slot (light1, light2, light3, heavy).
static func of(family: String, slot: String) -> Dictionary:
	var key := family + slot
	if not _made.has(key):
		_made[key] = _make(family, slot)
	return _made[key]


static func _make(family: String, slot: String) -> Dictionary:
	var c: Dictionary = GameData.table("combat")
	var heavy := slot == "heavy"
	var n := 0 if heavy else int(slot.right(1)) - 1
	var out := {"dur": (0.62 if heavy else 0.5 if n == 2 else 0.38) * float(PACE.get(family, 1.0)), "reach": 0.9 if heavy else 0.7,
		"arc": 1.7 if heavy else 1.2, "mul": 1.2 if n == 2 else 1.0, "stamina": 1.0, "poise": 4.0 if heavy else 1.0}
	var def: Dictionary = {}
	var tempo: Dictionary = {}
	if family == "bow":
		def = GameData.table("archery")["bow"]["BOW"]
	elif family == "dagger":
		def = c["dagger"]["DAGGER"]
		tempo = c["dagger"]["TEMPO"]
	else:
		var from: String = BORROWS.get(family, family)
		def = c["movesets"]["MOVESETS"].get(from, {})
		tempo = c["movesets"]["TEMPO"].get(from, {})
	if def:
		var a: Dictionary = def["heavy"] if heavy else def["light"][n]
		out.merge({"reach": a["reach"], "arc": a["arc"], "mul": a["dmgMul"], "stamina": a["stamina"], "poise": a["poise"]}, true)
	if tempo:
		out["dur"] = float(tempo["heavy"] if heavy else tempo["light"][n]) * (1.0 if family == "dagger" else float(c["movesets"]["SPEED_OF"].get(family, 1.0)))
	return out
