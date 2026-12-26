class_name Haul
## The stops on the Lanternvein rails, what a haul of ore comes to on the scales, and what to work for next
## (web world/seam-halts.ts and world/seam-purse.ts). Only sums and words: nothing here changes the bag or the purse.

static var HALTS: Array = GameData.table("world_places").seam_halts.HALTS
static var BUYER: Dictionary = GameData.table("world_places").seam_halts.BUYER
static var CALLED: Dictionary = GameData.table("world_places").seam_halts.CALLED
static var PULL: float = GameData.table("world_places").seam_halts.PULL
static var HOP: float = GameData.table("world_places").seam_halts.HOP
## A tubful: as many seams' ore waiting call their miner to the scales.
static var LOADS := int(GameData.table("world_places").seam_halts.LOADS)
const FANG := "wpn_fangbreaker"
const SOUL := "wpn_soulbreaker_pick"
const SWORD := "wpn_blackiron_sword"
const BLADES: Array[String] = ["wpn_blackiron_sword", "wpn_blackiron_mace"]
static var KING: Dictionary = GameData.table("world_places").seam_purse.KING


static func called(ore: String) -> String:
	return CALLED.get(ore, ore)


static func tier_of(ore: String) -> int:
	return int(GameData.ores[ore].tier)


static func name_of(item: String) -> String:
	return GameData.item(item).name


static func short(pick: String) -> String:
	return pick if pick.ends_with("'s Pickaxe") else pick.replace(" Pickaxe", "")


static func an(what: String, first := false) -> String:
	return "%s%s %s" % ["A" if first else "a", "n" if what[0] in "AEIOU" else "", what]


static func listed(all: Array) -> String:
	return "%s and %s" % [", ".join(all.slice(0, -1)), all[-1]] if all.size() > 1 else str(all[0])


static func crowns(n: int) -> String:
	return "%d crown%s" % [n, "" if n == 1 else "s"]


static func _upper(s: String) -> String:
	return s[0].to_upper() + s.substr(1)


# ------------------------------------------------------------------ the stops

static func near_halt(z: float) -> int:
	var n := 0
	for i in HALTS.size():
		if absf(HALTS[i].z - z) < absf(HALTS[n].z - z):
			n = i
	return n


## The stop a tub at `z` will make, going that way at `v`: the first it can brake for, and further off than `least`.
static func halt_after(z: float, way: float, v := 0.0, least := 0.0) -> int:
	var go := maxf(0.0, v * way)
	var room := maxf(least, go * go / (2.0 * PULL) + (0.3 if go else 0.05))
	var ahead: Array[int] = []
	for i in HALTS.size():
		if (HALTS[i].z - z) * way >= room:
			ahead.append(i)
	if way > 0:
		return ahead[0] if ahead else HALTS.size() - 1
	return ahead[-1] if ahead else 0


## The one somebody getting on there would be taken to.
static func halt_from(z: float, way: float) -> int:
	return halt_after(z, way, 0.0, HOP)


## The ore a stop's pick is for.
static func top_ores(i: int) -> Array:
	return HALTS[i].ores.filter(func(o: String) -> bool: return tier_of(o) == int(HALTS[i].tier)).map(called)


## The deepest hall whose best ore a pick of tier `to` breaks and one of tier `from` did not, or -1.
static func halls(from: int, to: int) -> int:
	var out := -1
	for i in HALTS.size():
		if int(HALTS[i].tier) > from and int(HALTS[i].tier) <= to:
			out = i
	return out


## What to tell whoever rides there with a pick of that tier in hand. `wait`: minutes until its best ore is back, or 0.
static func tidings(i: int, tier: int, wait := 0) -> String:
	var h: Dictionary = HALTS[i]
	var what := _upper(listed(top_ores(i)))
	if wait and tier >= int(h.tier):
		return "Next stop: the %s. %s: worked out, back in %d min." % [h.name, what, wait]
	var need := "you need %s" % ("the " + h.pick if int(h.tier) >= 6 else an(h.pick))
	return "Next stop: the %s. %s: %s." % [h.name, what, "your pick will do" if tier >= int(h.tier) else need]


# ------------------------------------------------------------------ the scales

static func worth(ore: String) -> int:
	return int(float(GameData.item(GameData.ores[ore].item).value) * float(BUYER.rate) + 1e-9)


## What that many broken seams of each ore gave, the dearest first, and what it is worth: {ores: [[ore, n]], crowns}.
static func weigh(broken: Dictionary) -> Dictionary:
	var ores: Array = broken.keys().filter(func(o: String) -> bool: return GameData.ores.has(o) and int(broken[o]) > 0)
	var place := broken.keys()
	ores.sort_custom(func(a: String, b: String) -> bool: return worth(a) > worth(b) if worth(a) != worth(b) else place.find(a) < place.find(b))
	var out := {"ores": ores.map(func(o: String) -> Array: return [o, int(GameData.ores[o]["yield"]) * int(broken[o])]), "crowns": 0}
	for one: Array in out.ores:
		out.crowns += worth(one[0]) * int(one[1])
	return out


## Whoever has the Fangbreaker and no blade of black iron yet keeps what the blade takes: it is worth more on the anvil.
static func keep_back(haul: Dictionary, bag: Inventory) -> void:
	var has := has_of(bag)
	if has.own != int(GameData.item(FANG).tier) or has.blade:
		return
	var n := 0
	for one: Array in haul.ores:
		if one[0] == "blackiron":
			n = one[1]
	var black := need(SWORD, "mat_black_iron")
	var kept := mini(n, maxi(0, black - (int(has.black) - n)))
	if kept > 0:
		haul.crowns -= worth("blackiron") * kept
		haul.keep = "%d of %d for the %s" % [mini(has.black, black), black, name_of(SWORD)]


## Told when it is weighed. `before`: what an earlier haul still to be sold is worth; `where`: who else pays that, today.
static func reckoning(haul: Dictionary, tier: int, before: int, have: int, aim: Dictionary, where := "") -> String:
	var sum: int = have + before + int(haul.crowns)
	var makes := ""
	if haul.crowns:
		var of := ""
		if aim.get("price", 0):
			of = "%s for %s" % [", enough" if sum >= aim.price else " of the %d" % aim.price, aim.what]
		makes = " With your %d%s that makes %d%s." % [have, " and %d from before" % before if before else "", sum, of]
	if haul.has("keep"):
		return "Haul weighed. Keep the black iron: %s.%s" % [haul.keep, " The rest is worth %s at %s.%s" % [crowns(haul.crowns), BUYER.name, makes] if haul.crowns else ""]
	var can := tier
	for one: Array in haul.ores:
		can = maxi(can, tier_of(one[0]))
	var next := ""
	for h: Dictionary in HALTS:
		if int(h.tier) > can:
			if not str(h.pick).replace(" Pickaxe", "") in makes:
				next = " Next pick: %s." % h.pick
			break
	return ("Haul weighed: worth %s at %s in Harrenvale.%s%s" % [crowns(haul.crowns), BUYER.name, where, makes] if haul.crowns else "Haul weighed: nobody buys it raw. Keep it for the forge.") + next


# ------------------------------------------------------------------ what to work for

## How many of an item a recipe that makes `out` takes.
static func need(out: String, item: String) -> int:
	for r: Dictionary in GameData.rows("recipes"):
		if r.out == out:
			for i: Dictionary in r.inputs:
				if i.id == item:
					return int(i.n)
	return 0


static func has_of(bag: Inventory) -> Dictionary:
	var own := 0
	for s in bag.stacks:
		var d := GameData.item(s.def)
		if d.get("family", "") == "pick":
			own = maxi(own, int(d.tier))
	return {"own": own, "steel": bag.count_of("mat_steel"), "fang": bag.count_of("mat_boe_fang") > 0, "black": bag.count_of("mat_black_iron"),
		"hide": bag.count_of("mat_leather") > 0, "blade": BLADES.any(func(b: String) -> bool: return bag.count_of(b) > 0)}


## The smith's pick for whoever has none as good, then the Fangbreaker, then a blade of the ore it breaks, and the last,
## which is won: {pick, stop, price, what, foot, tally?, tell?}, or {} with nothing left to want.
static func aim_of(has: Dictionary, level: int) -> Dictionary:
	var pick := GameData.item(BUYER.pick)
	var fang := GameData.item(FANG)
	var soul := GameData.item(SOUL)
	var own: int = has.own
	var steel_need := need(FANG, "mat_steel")
	var more: int = steel_need - int(has.steel)
	if own < int(pick.tier):
		return {"pick": pick.name, "stop": halls(0, int(pick.tier)), "price": int(pick.value), "what": an(pick.name), "foot": pick.name}
	if own >= int(soul.tier):
		return {}
	if own == int(fang.tier) and not has.blade:
		var of := 1
		for r: Dictionary in GameData.rows("recipes"):
			if r.out == SWORD:
				of = int(r.get("level", 1))
		var name := name_of(SWORD)
		var black := need(SWORD, "mat_black_iron")
		var all := mini(has.black, black)
		var to := {"pick": name, "stop": halls(int(pick.tier), int(fang.tier)), "price": 0, "tell": "Holt forges it at level %d" % of}
		if all < black:
			to.merge({"foot": "%s: %d of %d" % [name, all, black], "what": "%d more black iron" % (black - all), "tally": [all, black]})
		elif more > 0:
			to.merge({"foot": "%s: steel %d of %d" % [name, has.steel, steel_need], "what": "the sword's %s steel" % ("last" if more == 1 else str(more)), "price": more * int(BUYER.steel)}, true)
		elif level < of:
			to.merge({"foot": "%s: level %d of %d" % [name, level, of], "what": "reach level %d" % of})
		elif not has.hide:
			to.merge({"foot": name + ": wants leather", "what": "leather at the Market"})
		else:
			to.merge({"foot": name + ": ready to forge", "what": "Holt's anvil"})
		return to
	if own >= int(fang.tier):
		var last := short(soul.name)
		return {"pick": last, "stop": halls(int(fang.tier), int(soul.tier)), "price": 0, "what": KING.where, "foot": "%s: %s's" % [last, KING.name]}
	var next := short(fang.name)
	var out := {"pick": next, "stop": halls(int(pick.tier), int(fang.tier)), "price": 0, "foot": "%s: steel %d of %d" % [next, mini(has.steel, steel_need), steel_need]}
	if more > 0:
		out.price = more * int(BUYER.steel)
		out.what = "the %s's %s steel" % [next, "last" if more == 1 else str(more)]
	else:
		out.what = "forge it at Holt's" if has.fang else name_of("mat_boe_fang")
	return out


## Of a new pick, and whether it is in their hand.
static func newly(stop: int, pick: String, held: bool) -> String:
	return "Your %s opens the %s: %s. %s" % [pick, HALTS[stop].name, listed(top_ores(stop)), "Follow the lanterns." if held else "Put it in your hand."]
