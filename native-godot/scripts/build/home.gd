class_name Home
extends RefCounted
## The hero's own homestead: what stands, what is in the chests, which bed they wake in, and the recipes and pieces they have
## had everything for. The rules are the Realm's (rules/realm_home.gd); here they are paid from the bag the game is played with.
## Positions are the web game's (x, z).

signal changed

const NO_ITEM := "You are not carrying a storable item of that type."

var plot: Dictionary = Realm._empty_plot()
## Keys of the recipes, and "piece:" + kind, whose materials have all been in hand once (web/src/game/systems/recipe-book.ts).
var book: Array[String] = []

static var _realm: Realm


static func rules() -> Realm:
	if _realm == null:
		_realm = Realm.new()
	return _realm


static func pieces() -> Dictionary:
	return GameData.table("homestead_pieces")


static func kinds() -> Array:
	return pieces().keys()


static func reach() -> float:
	return rules().content.solo["plot"]["reach"]


static func beside() -> float:
	return rules().content.solo["station_reach"]


## The piece nearest a point, on the grid.
func snap(kind: String, x: float, z: float, turn: int) -> Dictionary:
	return rules().snap_piece(kind, x, z, turn)


func key(p: Dictionary) -> String:
	return rules().piece_key(p)


func at(key_: String) -> Dictionary:
	for p: Dictionary in plot.pieces:
		if key(p) == key_:
			return p
	return {}


## Pieces within `far` of a place, the nearest first.
func around(web: Vector2, far: float, kind := "") -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	for p: Dictionary in plot.pieces:
		if (kind == "" or p.kind == kind) and web.distance_to(Vector2(p.x, p.z)) <= far:
			out.append(p)
	out.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return web.distance_squared_to(Vector2(a.x, a.z)) < web.distance_squared_to(Vector2(b.x, b.z)))
	return out


## The best tier of a station within reach of a place, 0 when there is none.
func tier_near(kind: String, web: Vector2) -> int:
	var best := 0
	for p in around(web, beside(), kind):
		best = maxi(best, int(p.get("tier", 1)))
	return best


# ------------------------------------------------------------------ building

## Why this may not stand there, or "". What the ground and whatever stands on it say is the Builder's to ask.
func issue(p: Dictionary, bag: Inventory) -> String:
	var why := rules().placement_issue(plot, p)
	return why if why or _carries(bag, pieces()[p.kind].cost) else "Not enough materials."


func place(p: Dictionary, bag: Inventory, heights: Array) -> String:
	var why := issue(p, bag)
	if why == "":
		why = rules().ground_issue(p.kind, heights)
	if why:
		return why
	_pay(bag, pieces()[p.kind].cost)
	(plot.pieces as Array).append(p.duplicate())
	changed.emit()
	return ""


func salvage_issue(p: Dictionary) -> String:
	return rules()._removal_issue(plot, p)


func salvage(p: Dictionary, bag: Inventory) -> String:
	var mine := at(key(p))
	if mine.is_empty():
		return "That piece is no longer there."
	var why := salvage_issue(mine)
	if why:
		return why
	(plot.pieces as Array).erase(mine)
	(plot.chests as Dictionary).erase(key(mine))
	if plot.bed == key(mine):
		plot.bed = null
	for paid in price(mine.kind, true):
		bag.add(paid[0], paid[1])
	changed.emit()
	return ""


## What a piece costs, or gives back: [[item, how many]...].
static func price(kind: String, back := false) -> Array:
	var out := []
	for c: Array in pieces()[kind].cost:
		@warning_ignore("integer_division")
		var n := int(c[1]) / 2 if back else int(c[1])
		if n > 0:
			out.append([c[0], n])
	return out


func rest(p: Dictionary) -> void:
	plot.bed = key(p)
	changed.emit()


## Where the hero wakes, or {}.
func bed() -> Dictionary:
	var p: Dictionary = at(plot.bed) if plot.bed is String else {}
	return p if p.get("kind", "") == "bed" else {}


# ------------------------------------------------------------------ stations

## The row of a station by its piece: {id, name, cost, upgrade}, or {}.
static func station(kind: String) -> Dictionary:
	var all: Dictionary = GameData.table("station_rules").base_stations.BASE_STATIONS
	for id: String in all:
		if all[id].kind == kind:
			return (all[id] as Dictionary).merged({"id": id})
	return {}


func improve(p: Dictionary, bag: Inventory) -> String:
	var mine := at(key(p))
	var def := station(mine.get("kind", ""))
	if def.is_empty():
		return "That piece can't be upgraded."
	if int(mine.get("tier", 1)) >= 2:
		return "This station is already at tier 2."
	if not _carries(bag, def.upgrade):
		return "Not enough upgrade materials."
	_pay(bag, def.upgrade)
	mine.tier = 2
	changed.emit()
	return ""


## Makes what only a homestead's stations make. What the bag lacks comes out of the chests. "" or why not.
func craft(r: Dictionary, bag: Inventory, web: Vector2) -> String:
	var def: Dictionary = GameData.table("station_rules").base_stations.BASE_STATIONS[r.station]
	if tier_near(def.kind, web) < int(r.stationTier):
		return "Requires %s · Tier %d" % [def.name, int(r.stationTier)]
	return spend(r, bag)


func spend(r: Dictionary, bag: Inventory) -> String:
	for need: Dictionary in r.inputs:
		if bag.count_of(need.id) + stored(need.id) < int(need.n):
			return "Missing materials."
	var bag_was := bag.to_data()
	var chests_were: Dictionary = plot.chests.duplicate(true)
	for need: Dictionary in r.inputs:
		var left := int(need.n)
		var carried := mini(left, bag.count_of(need.id))
		bag.take(need.id, carried)
		left -= carried
		var keys: Array = plot.chests.keys()
		keys.sort()
		for k: String in keys:
			for s: Dictionary in (plot.chests[k] as Array).duplicate():
				if s.id == need.id and left > 0:
					var used := mini(int(s.n), left)
					left -= used
					s.n -= used
					if s.n == 0:
						(plot.chests[k] as Array).erase(s)
	var n := many(r)
	if bag.room_for(r.out) < n:
		bag.from_data(bag_was)
		plot.chests = chests_were
		return "No room for that in your pack."
	bag.add(r.out, n)
	if GameData.item(r.out).slot != "none":
		bag.equip(bag.stacks.find_custom(func(s: Dictionary) -> bool: return s.def == r.out))
	changed.emit()
	return ""


static func many(r: Dictionary) -> int:
	return int(r.n) if r.get("n") != null else 1


static func level_of(r: Dictionary) -> int:
	return int(r.level) if r.get("level") != null else 1


## A copy to try things on.
func twin() -> Home:
	var h := Home.new()
	h.plot = plot.duplicate(true)
	return h


# ------------------------------------------------------------------ chests

func stored(id: String) -> int:
	var n := 0
	for k: String in plot.chests:
		for s: Dictionary in plot.chests[k]:
			if s.id == id:
				n += int(s.n)
	return n


static func holds(p: Dictionary) -> int:
	return int(pieces()[p.kind].get("storage", 0)) if not p.is_empty() else 0


## What of a bag may go into a chest: a chest counts things alike, so a modified piece stays out (as in rules/realm_home.gd).
static func storable(bag: Inventory) -> Array[String]:
	var out: Array[String] = []
	for s in bag.stacks:
		var d := GameData.item(s.def)
		if not s.equipped and not s.has("mod") and not d.is_empty() and not d.soulbound and d.kind != "key" and not out.has(s.def):
			out.append(s.def)
	return out


## One thing between the bag and a chest. "" or why not.
func move(chest: String, id: String, putting: bool, bag: Inventory) -> String:
	var slots := holds(at(chest))
	if slots <= 0:
		return "That is not a chest."
	if not plot.chests.has(chest):
		plot.chests[chest] = []
	var stock: Array = plot.chests[chest]
	var i := stock.find_custom(func(s: Dictionary) -> bool: return s.id == id)
	if putting:
		var from := bag.stacks.find_custom(func(s: Dictionary) -> bool: return s.def == id and not s.equipped and not s.has("mod"))
		if from < 0:
			return NO_ITEM
		if not storable(bag).has(id):
			return "Key items and heirlooms stay with you."
		if (int(stock[i].n) >= Realm.CHEST_STACK) if i >= 0 else (stock.size() >= slots):
			return "No room in this chest."
		bag.stacks[from].count -= 1
		if bag.stacks[from].count == 0:
			bag.stacks.remove_at(from)
		if i >= 0:
			stock[i].n += 1
		else:
			stock.append({"id": id, "n": 1})
		bag.changed.emit()
	else:
		if i < 0:
			return "That item is no longer in the chest."
		if bag.add(id, 1) != 1:
			return "Your bag has no room for that item."
		stock[i].n -= 1
		if stock[i].n == 0:
			stock.remove_at(i)
	changed.emit()
	return ""


# ------------------------------------------------------------------ camp and village

static func foods() -> Array:
	return GameData.table("hunger").hunger.FOODS.keys()


## What this homestead has become, -1 to begin with, and what the next one still wants: {tier, name, next, needs}.
func ledger() -> Dictionary:
	var table: Dictionary = GameData.table("settlement")
	var out := {"tier": -1, "name": table.unsettled, "next": "", "needs": []}
	for t: Dictionary in table.tiers:
		var needs: Array = t.needs.map(func(n: Dictionary) -> Dictionary: return {"label": n.label, "have": _count(n.counts), "need": int(n.need)})
		if not needs.all(func(n: Dictionary) -> bool: return n.have >= n.need):
			out.next = t.name
			out.needs = needs
			break
		out.tier = int(t.tier)
		out.name = t.name
	return out


func _count(what: String) -> int:
	if what == "food":
		return foods().reduce(func(n: int, id: String) -> int: return n + stored(id), 0)
	return plot.pieces.filter(func(p: Dictionary) -> bool: return p.kind == what).size()


# ------------------------------------------------------------------ the book

func knows(key_: String) -> bool:
	return book.has(key_)


## Writes down every recipe and piece whose materials are all in the bag or the chests now, and returns the new recipes' names.
func learn(bag: Inventory) -> Array[String]:
	var here := {}
	for s in bag.stacks:
		here[s.def] = true
	for k: String in plot.chests:
		for s: Dictionary in plot.chests[k]:
			here[s.id] = true
	var fresh: Array[String] = []
	for list: String in ["recipes", "base_recipes"]:
		for r: Dictionary in GameData.rows(list):
			if not book.has(r.id) and r.inputs.all(func(i: Dictionary) -> bool: return here.has(i.id)):
				book.append(r.id)
				fresh.append(r.name)
	for kind: String in pieces():
		if not book.has("piece:" + kind) and pieces()[kind].cost.all(func(c: Array) -> bool: return here.has(c[0])):
			book.append("piece:" + kind)
			fresh.append(pieces()[kind].name)
	return fresh


# ------------------------------------------------------------------ saving

func to_data() -> Dictionary:
	return plot.duplicate(true).merged({"rc": book.duplicate()})


## Every piece is checked again: what this build does not know is left out.
func from_data(d: Variant) -> void:
	plot = rules().read_plot(_whole(d))
	book.clear()
	if d is Dictionary and d.get("rc") is Array:
		for k: Variant in d.rc:
			if k is String and not book.has(k):
				book.append(k)
	changed.emit()


## JSON has only decimals, and the rules count in whole numbers.
static func _whole(v: Variant) -> Variant:
	if v is float and v == floorf(v) and absf(v) < 1e9:
		return int(v)
	if v is Array:
		return v.map(_whole)
	if v is Dictionary:
		var out := {}
		for k: Variant in v:
			out[k] = _whole(v[k])
		return out
	return v


static func _carries(bag: Inventory, cost: Array) -> bool:
	return cost.all(func(c: Array) -> bool: return bag.count_of(c[0]) >= int(c[1]))


static func _pay(bag: Inventory, cost: Array) -> void:
	for c: Array in cost:
		bag.take(c[0], int(c[1]))
