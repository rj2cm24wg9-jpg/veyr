class_name Moves
## What each weapon family does with a swing: how long it takes, how far and wide it reaches, what it costs and how hard
## it lands. The numbers are the web game's (data/hero.json); a family without its own set uses the plain chain below.

const PLAIN := {
	"light": [{"stamina": 1.0, "dmgMul": 1.0, "poise": 1, "reach": 0.7, "arc": 1.2}, {"stamina": 1.0, "dmgMul": 1.0, "poise": 1, "reach": 0.7, "arc": 1.2}, {"stamina": 1.0, "dmgMul": 1.2, "poise": 2, "reach": 0.7, "arc": 1.2}],
	"heavy": {"stamina": 1.0, "dmgMul": 1.0, "poise": 4, "reach": 0.9, "arc": 1.7},
}
const PLAIN_TIME := {"light": [0.38, 0.38, 0.5], "heavy": 0.62}
const SPEED := {"fists": 0.85}
## when in the swing the blow lands
const LANDS := {"light1": 0.36, "light2": 0.36, "light3": 0.42, "heavy": 0.3, "cast": 0.3}
const PICK_TIME := 0.42

static var _table: Dictionary = {}


static func table() -> Dictionary:
	if _table.is_empty():
		_table = GameData.table("hero")
	return _table


## `kind`: "" for the plain blow, "run" for one struck out of a run.
static func of(family: String, slot: String, kind := "") -> Dictionary:
	if kind:
		return table().specials[family][kind]
	var m: Dictionary = table().families.get(family, PLAIN)
	return m.heavy if slot == "heavy" else m.light[_step(slot)]


static func has(family: String, kind: String) -> bool:
	return table().specials.get(family, {}).has(kind)


static func seconds(family: String, slot: String, kind := "") -> float:
	if kind:
		return float(of(family, slot, kind).dur)
	if family == "pick":
		return PICK_TIME
	var m: Variant = table().families.get(family, {}).get("tempo")
	var t: Dictionary = m if m is Dictionary else PLAIN_TIME
	return float(t.heavy if slot == "heavy" else t.light[_step(slot)]) * float(SPEED.get(family, 1.0))


static func cost(w: Dictionary, slot: String, kind := "") -> float:
	if w.family == "pick":
		return float(w.stamLight) * 0.5
	var own := float(w.stamHeavy) * 1.3 if slot == "heavy" else float(w.stamLight) * 1.4
	return roundf(own * float(of(w.family, slot, kind).stamina) + 2.0)


## How long the world holds its breath when the blow connects.
static func hold(family: String, slot: String, crit: bool) -> float:
	var t: Dictionary = table()
	var s := float(t.hitStop.get(family, 0.055))
	if slot == "heavy":
		s *= float(t.heavyStop)
	return minf(HeroFeel.LONGEST, s + (float(t.critStop) if crit else 0.0))


static func _step(slot: String) -> int:
	return 0 if slot == "light1" else (1 if slot == "light2" else 2)
